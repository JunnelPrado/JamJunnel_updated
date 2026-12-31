import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  CapsuleDraft,
  CapsuleFilter,
  CapsuleHeartSummary,
  CapsuleMusicMood,
  Memory,
  MemoryCapsule,
} from '../types';
import { getLocalDateIso } from '../utils/timeMachine';
import {
  CAPSULES_STORAGE_KEY,
  canManageCapsules,
  createCapsuleFromDraft,
  getOrCreateVisitorId,
  mergeCapsuleSecrets,
  parseCapsulesStorage,
} from '../utils/capsules';
import {
  AMBIENT_PREF_STORAGE_KEY,
  clampVolume,
  normalizeCapsuleMusicMood,
  startAmbientMood,
  type AmbientPlayerHandle,
} from '../utils/capsuleAudio';
import {
  deleteAdminCapsule,
  isPermissionDeniedError,
  resealAdminCapsule,
  saveAdminCapsule,
  subscribeCapsuleHearts,
  subscribeCapsuleSecrets,
  subscribePublicCapsules,
  toggleCapsuleHeartInCloud,
  unsealAdminCapsule,
} from '../lib/firebase';
import { CapsuleAmbientPlayer, type ViralTrack } from './CapsuleAmbientPlayer';
import { CapsulesView } from './CapsulesView';
import { CapsuleComposeModal } from './CapsuleComposeModal';
import { CapsuleReaderModal } from './CapsuleReaderModal';

interface MemoryCapsulesSectionProps {
  items: Array<{ memory: Memory; isPrivateOwned: boolean }>;
  userUid?: string | null;
  isAuthorizedAdmin: boolean;
  onOpenLogin?: () => void;
  onOpenMemory: (memory: Memory, isPrivateOwned: boolean) => void;
}

const LOCAL_HEARTS_KEY = 'jam_junnel_capsule_hearts_v1';

function loadLocalCapsules(): MemoryCapsule[] {
  try {
    const raw = localStorage.getItem(CAPSULES_STORAGE_KEY);
    return parseCapsulesStorage(raw) || [];
  } catch {
    return [];
  }
}

function saveLocalCapsules(list: MemoryCapsule[]): void {
  try {
    localStorage.setItem(CAPSULES_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore storage quota errors
  }
}

function loadLocalHearts(): Record<string, CapsuleHeartSummary> {
  try {
    const raw = localStorage.getItem(LOCAL_HEARTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveLocalHearts(map: Record<string, CapsuleHeartSummary>): void {
  try {
    localStorage.setItem(LOCAL_HEARTS_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

function loadAmbientPrefs(): { mood: CapsuleMusicMood; volume: number } {
  try {
    const raw = localStorage.getItem(AMBIENT_PREF_STORAGE_KEY);
    if (!raw) return { mood: 'none', volume: 0.55 };
    const parsed = JSON.parse(raw);
    return {
      mood: normalizeCapsuleMusicMood(parsed?.mood),
      volume: clampVolume(Number(parsed?.volume), 0.55),
    };
  } catch {
    return { mood: 'none', volume: 0.55 };
  }
}

function saveAmbientPrefs(mood: CapsuleMusicMood, volume: number): void {
  try {
    localStorage.setItem(AMBIENT_PREF_STORAGE_KEY, JSON.stringify({ mood, volume }));
  } catch {
    // ignore storage errors
  }
}

export function MemoryCapsulesSection({
  items,
  userUid = null,
  isAuthorizedAdmin,
  onOpenLogin,
  onOpenMemory,
}: MemoryCapsulesSectionProps) {
  const isAdmin = canManageCapsules(isAuthorizedAdmin);
  const visitorId = useMemo(() => getOrCreateVisitorId(userUid), [userUid]);

  const initialAmbient = useMemo(() => loadAmbientPrefs(), []);
  const [ambientMood, setAmbientMood] = useState<CapsuleMusicMood>(initialAmbient.mood);
  const [ambientVolume, setAmbientVolume] = useState<number>(initialAmbient.volume);
  const [activeTrack, setActiveTrack] = useState<ViralTrack | null>(null);
  const [isMusicPlaying, setIsMusicPlaying] = useState(false);
  const ambientRef = useRef<AmbientPlayerHandle | null>(null);
  const trackAudioRef = useRef<HTMLAudioElement | null>(null);

  const [cloudMode, setCloudMode] = useState<'loading' | 'live' | 'local'>('loading');
  const [cloudCapsules, setCloudCapsules] = useState<MemoryCapsule[]>([]);
  const [localCapsules, setLocalCapsules] = useState<MemoryCapsule[]>(() => loadLocalCapsules());
  const [secrets, setSecrets] = useState<Record<string, string>>({});
  const [hearts, setHearts] = useState<Record<string, CapsuleHeartSummary>>(() => loadLocalHearts());
  const [syncError, setSyncError] = useState<string | null>(null);
  const [migrating, setMigrating] = useState(false);

  const [filter, setFilter] = useState<CapsuleFilter>('all');
  const [search, setSearch] = useState('');
  const [composeOpen, setComposeOpen] = useState(false);
  const [editingCapsule, setEditingCapsule] = useState<MemoryCapsule | null>(null);
  const [readingId, setReadingId] = useState<string | null>(null);

  const stopAmbientSynth = useCallback(() => {
    ambientRef.current?.stop();
    ambientRef.current = null;
  }, []);

  const stopTrackAudio = useCallback(() => {
    const audio = trackAudioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopAmbientSynth();
      stopTrackAudio();
    };
  }, [stopAmbientSynth, stopTrackAudio]);

  const handleSelectAmbientMood = useCallback(
    (nextMood: CapsuleMusicMood) => {
      stopTrackAudio();
      setActiveTrack(null);
      setAmbientMood(nextMood);
      saveAmbientPrefs(nextMood, ambientVolume);

      stopAmbientSynth();
      if (nextMood === 'none') {
        setIsMusicPlaying(false);
        return;
      }
      ambientRef.current = startAmbientMood(nextMood, ambientVolume);
      setIsMusicPlaying(true);
    },
    [ambientVolume, stopAmbientSynth, stopTrackAudio]
  );

  const handleSelectViralTrack = useCallback(
    (track: ViralTrack) => {
      if (!track.previewUrl) return;
      const isSame =
        activeTrack?.previewUrl === track.previewUrl && activeTrack?.title === track.title;
      const audio = trackAudioRef.current;

      if (isSame && audio) {
        if (isMusicPlaying) {
          audio.pause();
          setIsMusicPlaying(false);
        } else {
          audio.volume = ambientVolume;
          audio.play().catch(() => {});
          setIsMusicPlaying(true);
        }
        return;
      }

      stopAmbientSynth();
      setActiveTrack(track);
      if (audio) {
        audio.src = track.previewUrl;
        audio.volume = ambientVolume;
        audio.play().catch(() => {
          setIsMusicPlaying(false);
        });
        setIsMusicPlaying(true);
      }
    },
    [activeTrack, ambientVolume, isMusicPlaying, stopAmbientSynth]
  );

  const handleToggleMusicPlay = useCallback(() => {
    if (activeTrack) {
      const audio = trackAudioRef.current;
      if (!audio) return;
      if (isMusicPlaying) {
        audio.pause();
        setIsMusicPlaying(false);
      } else {
        audio.volume = ambientVolume;
        audio.play().catch(() => {});
        setIsMusicPlaying(true);
      }
      return;
    }

    if (ambientMood === 'none') return;
    if (isMusicPlaying) {
      stopAmbientSynth();
      setIsMusicPlaying(false);
    } else {
      stopAmbientSynth();
      ambientRef.current = startAmbientMood(ambientMood, ambientVolume);
      setIsMusicPlaying(true);
    }
  }, [activeTrack, ambientMood, ambientVolume, isMusicPlaying, stopAmbientSynth]);

  const handleAmbientVolumeChange = useCallback(
    (rawVol: number) => {
      const next = clampVolume(rawVol, 0.55);
      setAmbientVolume(next);
      saveAmbientPrefs(ambientMood, next);
      ambientRef.current?.setVolume(next);
      if (trackAudioRef.current) {
        trackAudioRef.current.volume = next;
      }
    },
    [ambientMood]
  );

  useEffect(() => {
    const unsub = subscribePublicCapsules(
      (list) => {
        setCloudCapsules(list);
        setCloudMode('live');
        setSyncError(null);
      },
      (_err, permissionDenied) => {
        if (permissionDenied) {
          // Rules for /capsules are not deployed on this Firebase project yet.
          // Gracefully operate in local fallback mode with zero error banners for visitors.
          setCloudMode('local');
          setSyncError(null);
        } else {
          setCloudMode('local');
          setSyncError(null);
        }
      }
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!isAdmin) {
      setSecrets({});
      setComposeOpen(false);
      setEditingCapsule(null);
      return;
    }
    if (cloudMode !== 'live') {
      setSecrets({});
      return;
    }
    const unsub = subscribeCapsuleSecrets(
      (map) => setSecrets(map),
      () => {
        // Admin reads fall back gracefully to local/getDoc on edit/unseal
      }
    );
    return () => unsub();
  }, [isAdmin, cloudMode]);

  useEffect(() => {
    if (cloudMode !== 'live') return;
    const unsub = subscribeCapsuleHearts(visitorId, (map) => {
      setHearts(map);
      saveLocalHearts(map);
    });
    return () => unsub();
  }, [visitorId, cloudMode]);

  const capsules = useMemo(() => {
    if (cloudMode === 'live') {
      return isAdmin ? mergeCapsuleSecrets(cloudCapsules, secrets) : cloudCapsules;
    }
    return localCapsules;
  }, [cloudMode, isAdmin, cloudCapsules, secrets, localCapsules]);

  const readingCapsule = readingId ? capsules.find((c) => c.id === readingId) || null : null;

  const updateLocal = (updater: (prev: MemoryCapsule[]) => MemoryCapsule[]) => {
    setLocalCapsules((prev) => {
      const next = updater(prev);
      saveLocalCapsules(next);
      return next;
    });
  };

  const handleSave = async (draft: CapsuleDraft, existingId?: string) => {
    if (!isAdmin) return;
    setSyncError(null);
    const todayIso = getLocalDateIso();

    if (cloudMode === 'live') {
      try {
        if (existingId) {
          const current = capsules.find((c) => c.id === existingId);
          if (!current) return;
          const updated: MemoryCapsule = {
            ...current,
            title: draft.title.trim(),
            author: draft.author.trim(),
            occasion: draft.occasion.trim() || 'Future Note',
            message: draft.message.trim(),
            unlockDate: draft.unlockDate,
            memoryIds: Array.from(new Set(draft.memoryIds)).slice(0, 4),
            sealColor: draft.sealColor,
            paperTone: draft.paperTone,
            language: draft.language || current.language || 'english',
            musicMood: draft.musicMood || 'none',
            hint: draft.hint?.trim() || undefined,
            updatedAtMs: Date.now(),
          };
          await saveAdminCapsule(updated, {
            voiceNoteDataUrl: draft.voiceNoteDataUrl,
            voiceNoteMimeType: draft.voiceNoteMimeType,
            voiceNoteDurationSec: draft.voiceNoteDurationSec,
            removeVoiceNote: draft.removeVoiceNote,
          });
        } else {
          const created = createCapsuleFromDraft(draft, { todayIso });
          await saveAdminCapsule(created, {
            voiceNoteDataUrl: draft.voiceNoteDataUrl,
            voiceNoteMimeType: draft.voiceNoteMimeType,
            voiceNoteDurationSec: draft.voiceNoteDurationSec,
          });
          setFilter('all');
        }
        setComposeOpen(false);
        setEditingCapsule(null);
        return;
      } catch (err) {
        if (!isPermissionDeniedError(err)) {
          setSyncError('Could not save capsule to the cloud archive. Please try again.');
          return;
        }
        setCloudMode('local');
      }
    }

    // Local fallback when Firestore rules for capsules are not yet deployed
    if (existingId) {
      updateLocal((prev) =>
        prev.map((c) =>
          c.id === existingId
            ? {
                ...c,
                title: draft.title.trim(),
                author: draft.author.trim(),
                occasion: draft.occasion.trim() || 'Future Note',
                message: draft.message.trim(),
                unlockDate: draft.unlockDate,
                memoryIds: Array.from(new Set(draft.memoryIds)).slice(0, 4),
                sealColor: draft.sealColor,
                paperTone: draft.paperTone,
                language: draft.language || c.language || 'english',
                musicMood: draft.musicMood || 'none',
                hint: draft.hint?.trim() || undefined,
                updatedAtMs: Date.now(),
              }
            : c
        )
      );
    } else {
      const created = createCapsuleFromDraft(draft, { todayIso });
      updateLocal((prev) => [created, ...prev]);
      setFilter('all');
    }
    setComposeOpen(false);
    setEditingCapsule(null);
  };

  const handleDelete = async (id: string) => {
    if (!isAdmin) return;
    setSyncError(null);
    if (cloudMode === 'live') {
      try {
        await deleteAdminCapsule(id);
        if (readingId === id) setReadingId(null);
        return;
      } catch (err) {
        if (!isPermissionDeniedError(err)) {
          setSyncError('Could not delete this capsule right now.');
          return;
        }
        setCloudMode('local');
      }
    }
    updateLocal((prev) => prev.filter((c) => c.id !== id));
    if (readingId === id) setReadingId(null);
  };

  const handleConfirmUnseal = async (id: string) => {
    if (!isAdmin) return;
    const target = capsules.find((c) => c.id === id);
    if (!target) return;
    setSyncError(null);
    if (cloudMode === 'live') {
      try {
        await unsealAdminCapsule(target, secrets[id]);
        return;
      } catch (err) {
        if (!isPermissionDeniedError(err)) {
          setSyncError('Could not unseal this capsule right now.');
          return;
        }
        setCloudMode('local');
      }
    }
    updateLocal((prev) => prev.map((c) => (c.id === id ? { ...c, openedAtMs: Date.now() } : c)));
  };

  const handleReseal = async (id: string, nextDate: string) => {
    if (!isAdmin) return;
    const target = capsules.find((c) => c.id === id);
    if (!target) return;
    setSyncError(null);
    if (cloudMode === 'live') {
      try {
        await resealAdminCapsule(target, nextDate, getLocalDateIso());
        setReadingId(null);
        return;
      } catch (err) {
        if (!isPermissionDeniedError(err)) {
          setSyncError('Could not re-seal this capsule right now.');
          return;
        }
        setCloudMode('local');
      }
    }
    updateLocal((prev) =>
      prev.map((c) =>
        c.id === id
          ? { ...c, unlockDate: nextDate, openedAtMs: null, createdDate: getLocalDateIso() }
          : c
      )
    );
    setReadingId(null);
  };

  const handleToggleHeart = async (capsuleId: string) => {
    const current = hearts[capsuleId] || { count: 0, heartedByMe: false };
    const optimistic = {
      count: Math.max(0, current.count + (current.heartedByMe ? -1 : 1)),
      heartedByMe: !current.heartedByMe,
    };
    setHearts((prev) => {
      const next = { ...prev, [capsuleId]: optimistic };
      saveLocalHearts(next);
      return next;
    });
    if (cloudMode !== 'live') return;
    try {
      await toggleCapsuleHeartInCloud(capsuleId, visitorId, current.heartedByMe);
    } catch {
      setHearts((prev) => {
        const reverted = { ...prev, [capsuleId]: current };
        saveLocalHearts(reverted);
        return reverted;
      });
    }
  };

  const handleMigrateLegacy = async () => {
    if (!isAdmin || cloudMode !== 'live' || localCapsules.length === 0) return;
    setMigrating(true);
    setSyncError(null);
    try {
      for (const cap of localCapsules) {
        await saveAdminCapsule(cap);
      }
      localStorage.removeItem(CAPSULES_STORAGE_KEY);
      setLocalCapsules([]);
    } catch {
      setSyncError('Could not sync local capsules right now. Please try again.');
    } finally {
      setMigrating(false);
    }
  };

  return (
    <>
      {syncError && (
        <div
          role="alert"
          className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300"
        >
          {syncError}
        </div>
      )}

      {isAdmin && cloudMode === 'local' && (
        <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-[#111827] dark:text-slate-300">
          Capsules are currently saved in this browser. Deploy the updated{' '}
          <span className="font-mono">firestore.rules</span> to enable live cross-device sync and server-side sealed text protection.
        </div>
      )}

      {isAdmin && cloudMode === 'live' && localCapsules.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-200">
          <span>
            Found {localCapsules.length} browser-saved{' '}
            {localCapsules.length === 1 ? 'capsule' : 'capsules'}. Sync them to Firestore so visitors can see them across devices?
          </span>
          <button
            type="button"
            disabled={migrating}
            onClick={() => void handleMigrateLegacy()}
            className="rounded-lg bg-amber-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-800 disabled:opacity-60 dark:bg-amber-500 dark:text-slate-950"
          >
            {migrating ? 'Syncing…' : 'Sync to Cloud'}
          </button>
        </div>
      )}

      <audio ref={trackAudioRef} loop preload="none" className="hidden" />

      <div className="mb-5">
        <CapsuleAmbientPlayer
          activeMood={ambientMood}
          activeTrack={activeTrack}
          isPlaying={isMusicPlaying}
          volume={ambientVolume}
          onSelectMood={handleSelectAmbientMood}
          onSelectTrack={handleSelectViralTrack}
          onTogglePlay={handleToggleMusicPlay}
          onVolumeChange={handleAmbientVolumeChange}
        />
      </div>

      <CapsulesView
        capsules={capsules}
        hearts={hearts}
        loading={cloudMode === 'loading'}
        items={items}
        userUid={userUid}
        isAuthorizedAdmin={isAdmin}
        onOpenLogin={onOpenLogin}
        filter={filter}
        search={search}
        onFilterChange={setFilter}
        onSearchChange={setSearch}
        onOpenCompose={() => {
          if (!isAdmin) return;
          setEditingCapsule(null);
          setComposeOpen(true);
        }}
        onEditCapsule={(cap) => {
          if (!isAdmin) return;
          setEditingCapsule(cap);
          setComposeOpen(true);
        }}
        onOpenReader={(cap) => setReadingId(cap.id)}
        onDeleteCapsule={(id) => void handleDelete(id)}
        onToggleHeart={(id) => void handleToggleHeart(id)}
      />

      {isAdmin && (
        <CapsuleComposeModal
          open={composeOpen}
          editingCapsule={editingCapsule}
          items={items}
          userUid={userUid}
          onClose={() => {
            setComposeOpen(false);
            setEditingCapsule(null);
          }}
          onSave={handleSave}
        />
      )}

      <CapsuleReaderModal
        capsule={readingCapsule}
        heart={readingCapsule ? hearts[readingCapsule.id] : undefined}
        items={items}
        userUid={userUid}
        isAuthorizedAdmin={isAdmin}
        sharedMood={ambientMood}
        sharedTrackActive={Boolean(activeTrack)}
        isSharedPlaying={isMusicPlaying}
        soundVolume={ambientVolume}
        onSelectSharedMood={handleSelectAmbientMood}
        onToggleSharedPlay={handleToggleMusicPlay}
        onClose={() => setReadingId(null)}
        onConfirmUnseal={(id) => void handleConfirmUnseal(id)}
        onResealCapsule={(id, nextDate) => void handleReseal(id, nextDate)}
        onDeleteCapsule={(id) => void handleDelete(id)}
        onToggleHeart={(id) => void handleToggleHeart(id)}
        onOpenMemory={(mem, isPrivateOwned) => {
          setReadingId(null);
          onOpenMemory(mem, isPrivateOwned);
        }}
      />
    </>
  );
}
