import { useEffect, useRef, useState } from 'react';
import { Download, Heart, Loader2, Lock, MailOpen, Mic, Music, Trash2, VolumeX, X } from 'lucide-react';
import type { CapsuleHeartSummary, CapsuleMusicMood, Memory, MemoryCapsule } from '../types';
import { getLocalDateIso } from '../utils/timeMachine';
import {
  PAPER_STYLES,
  SEAL_STYLES,
  addDaysIso,
  formatLongDate,
  getAuthorInitials,
  getCapsuleStatus,
} from '../utils/capsules';
import {
  formatVoiceDuration,
  getMoodMeta,
  playCapsuleOpenSound,
  playCapsuleUnsealSound,
  startAmbientMood,
  type AmbientPlayerHandle,
} from '../utils/capsuleAudio';
import type { CapsuleCelebrationMode } from '../utils/capsuleCelebration';
import { loadCapsuleVoiceNote } from '../lib/firebase';
import { exportCapsuleKeepsakePng } from '../utils/capsuleExporter';
import { CapsuleConfetti } from './CapsuleConfetti';
import { MemoryMedia } from './MemoryMedia';

interface CapsuleReaderModalProps {
  capsule: MemoryCapsule | null;
  heart?: CapsuleHeartSummary;
  items: Array<{ memory: Memory; isPrivateOwned: boolean }>;
  userUid?: string | null;
  isAuthorizedAdmin: boolean;
  sharedMood?: CapsuleMusicMood;
  sharedTrackActive?: boolean;
  isSharedPlaying?: boolean;
  soundVolume?: number;
  onSelectSharedMood?: (mood: CapsuleMusicMood) => void;
  onToggleSharedPlay?: () => void;
  onClose: () => void;
  onConfirmUnseal: (capsuleId: string) => void;
  onResealCapsule: (capsuleId: string, nextUnlockDate: string) => void;
  onDeleteCapsule: (capsuleId: string) => void;
  onToggleHeart?: (capsuleId: string) => void;
  onOpenMemory: (memory: Memory, isPrivateOwned: boolean) => void;
}

export function CapsuleReaderModal({
  capsule,
  heart,
  items,
  userUid = null,
  isAuthorizedAdmin,
  sharedMood,
  sharedTrackActive = false,
  isSharedPlaying = false,
  soundVolume = 0.55,
  onSelectSharedMood,
  onToggleSharedPlay,
  onClose,
  onConfirmUnseal,
  onResealCapsule,
  onDeleteCapsule,
  onToggleHeart,
  onOpenMemory,
}: CapsuleReaderModalProps) {
  const [breaking, setBreaking] = useState(false);
  const [celebrationKey, setCelebrationKey] = useState(0);
  const [celebrationMode, setCelebrationMode] = useState<CapsuleCelebrationMode>('open');
  const [exporting, setExporting] = useState(false);
  const [showReseal, setShowReseal] = useState(false);
  const [resealDate, setResealDate] = useState('');
  const [moodPlaying, setMoodPlaying] = useState(false);
  const ambientRef = useRef<AmbientPlayerHandle | null>(null);
  const unsealTimerRef = useRef<number | null>(null);
  const openedFxForIdRef = useRef<string | null>(null);
  const [voiceUrl, setVoiceUrl] = useState<string | null>(null);
  const [voiceLoading, setVoiceLoading] = useState(false);

  const stopMood = () => {
    ambientRef.current?.stop();
    ambientRef.current = null;
    setMoodPlaying(false);
  };

  useEffect(() => {
    if (unsealTimerRef.current) {
      window.clearTimeout(unsealTimerRef.current);
      unsealTimerRef.current = null;
    }
    setBreaking(false);
    setShowReseal(false);
    setResealDate(addDaysIso(getLocalDateIso(), 365));
    stopMood();
    setVoiceUrl(null);
    if (!capsule) {
      openedFxForIdRef.current = null;
      setCelebrationKey(0);
      return;
    }
    const nextStatus = getCapsuleStatus(capsule);
    if (nextStatus === 'opened' && openedFxForIdRef.current !== capsule.id) {
      openedFxForIdRef.current = capsule.id;
      setCelebrationMode('open');
      setCelebrationKey((k) => k + 1);
      playCapsuleOpenSound(soundVolume);
    }
  }, [capsule?.id]);

  useEffect(() => {
    return () => {
      if (unsealTimerRef.current) {
        window.clearTimeout(unsealTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!capsule) {
      stopMood();
      return;
    }
    const status = getCapsuleStatus(capsule);
    if (capsule.hasVoiceNote && status === 'opened') {
      let active = true;
      setVoiceLoading(true);
      loadCapsuleVoiceNote(capsule.id)
        .then((note) => {
          if (active && note) setVoiceUrl(note.dataUrl);
        })
        .finally(() => {
          if (active) setVoiceLoading(false);
        });
      return () => {
        active = false;
      };
    }
    return undefined;
  }, [capsule?.id, capsule?.hasVoiceNote, capsule?.openedAtMs]);

  useEffect(() => {
    if (!capsule) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      stopMood();
    };
  }, [capsule, onClose]);

  if (!capsule) return null;

  const status = getCapsuleStatus(capsule);
  const seal = SEAL_STYLES[capsule.sealColor];
  const paper = PAPER_STYLES[capsule.paperTone];
  const attached = items.filter(({ memory }) => capsule.memoryIds.includes(memory.id));
  const isSealedCover = status === 'ready';

  const handleBreakSeal = () => {
    if (!isAuthorizedAdmin || breaking) return;
    setBreaking(true);
    // Mark so transitioning to 'opened' doesn't replay the gentle 'open' chime on top of the grand 'unlock' fanfare
    openedFxForIdRef.current = capsule.id;
    setCelebrationMode('unlock');
    setCelebrationKey((k) => k + 1);
    playCapsuleUnsealSound(soundVolume);
    unsealTimerRef.current = window.setTimeout(() => {
      unsealTimerRef.current = null;
      onConfirmUnseal(capsule.id);
      setBreaking(false);
    }, 560);
  };

  const handleDownloadKeepsake = async () => {
    setExporting(true);
    try {
      await exportCapsuleKeepsakePng(capsule, attached, userUid);
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <CapsuleConfetti
        burstKey={celebrationKey}
        mode={celebrationMode}
        sealColor={capsule.sealColor}
      />
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm animate-fade-in"
        role="dialog"
        aria-modal="true"
        aria-label={`Memory Capsule: ${capsule.title}`}
        onClick={onClose}
      >
        <div
          key={`${capsule.id}-${isSealedCover ? 'sealed' : 'opened'}`}
          onClick={(e) => e.stopPropagation()}
          className={`relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border shadow-2xl ${
            isSealedCover ? 'animate-modal-in' : 'animate-capsule-letter-reveal'
          } ${paper.surface}`}
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Close capsule reader"
            className={`absolute right-4 top-4 z-20 rounded-lg p-2 transition-colors hover:bg-black/10 ${paper.muted}`}
          >
            <X className="h-5 w-5" />
          </button>

          {isSealedCover ? (
            <div className="relative flex flex-col items-center overflow-hidden px-8 py-14 text-center sm:px-12">
              {/* Subtle top envelope flap fold that lifts away when the seal breaks */}
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-x-0 top-0 h-28 border-b border-current/10 bg-black/[0.03] dark:bg-white/[0.03] ${
                  breaking ? 'animate-capsule-flap-open' : ''
                }`}
                style={{ clipPath: 'polygon(0 0, 100% 0, 50% 96%)' }}
              />

              <div className="relative z-10 mb-7 flex h-24 w-24 items-center justify-center">
                {breaking && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-full animate-capsule-ring-pulse"
                    style={{ border: `3px solid ${seal.hex}` }}
                  />
                )}
                <div
                  className={`flex h-24 w-24 items-center justify-center rounded-full font-[family-name:var(--font-display)] text-2xl font-semibold text-white shadow-lg ring-8 ${seal.bg} ${seal.ring} ${
                    breaking ? 'animate-capsule-seal-lift' : 'transition-transform duration-300 hover:scale-105'
                  }`}
                >
                  {getAuthorInitials(capsule.author)}
                </div>
              </div>

              <p className={`relative z-10 text-xs font-medium ${paper.muted}`}>
                {capsule.occasion} · Ready to Unseal
              </p>
              <h2 className={`relative z-10 mt-2 max-w-md font-[family-name:var(--font-display)] text-3xl font-semibold leading-tight ${paper.ink}`}>
                {capsule.title}
              </h2>
              <p className={`relative z-10 mt-3 text-sm ${paper.muted}`}>
                Sealed by {capsule.author} on {formatLongDate(capsule.createdDate)}
              </p>
              {capsule.hint && (
                <p className={`relative z-10 mt-4 max-w-md text-sm italic ${paper.muted}`}>“{capsule.hint}”</p>
              )}
              <p className={`relative z-10 mt-2 font-mono text-xs tabular-nums ${paper.muted}`}>
                {attached.length} {attached.length === 1 ? 'memory' : 'memories'} enclosed
              </p>

              {isAuthorizedAdmin ? (
                <button
                  type="button"
                  onClick={handleBreakSeal}
                  disabled={breaking}
                  className={`relative z-10 mt-8 inline-flex items-center gap-2 rounded-lg px-6 py-3 text-sm font-medium text-white transition-transform hover:scale-[1.02] disabled:opacity-70 ${seal.bg}`}
                >
                  <MailOpen className="h-4 w-4" />
                  <span>{breaking ? 'Unsealing…' : 'Break Seal & Read'}</span>
                </button>
              ) : (
                <p className={`relative z-10 mt-8 inline-flex items-center gap-2 text-xs font-medium ${paper.muted}`}>
                  <Lock className="h-3.5 w-3.5" />
                  <span>Waiting for an authorized admin to break this seal.</span>
                </p>
              )}
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-7 sm:p-10">
                <div className="flex items-start gap-4 pr-10">
                <div
                  aria-hidden="true"
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full font-[family-name:var(--font-display)] text-sm font-semibold text-white ring-4 ${seal.bg} ${seal.ring}`}
                >
                  {getAuthorInitials(capsule.author)}
                </div>
                <div>
                  <p className={`text-xs ${paper.muted}`}>
                    {capsule.occasion} ·{' '}
                    <span className="font-mono tabular-nums">
                      Sealed {formatLongDate(capsule.createdDate)}
                    </span>
                  </p>
                  <h2 className={`mt-1 font-[family-name:var(--font-display)] text-3xl font-semibold leading-tight ${paper.ink}`}>
                    {capsule.title}
                  </h2>
                </div>
              </div>

              {capsule.musicMood && capsule.musicMood !== 'none' && (() => {
                const usingShared = Boolean(onSelectSharedMood);
                const matchesShared =
                  usingShared && !sharedTrackActive && sharedMood === capsule.musicMood;
                const activeNow = usingShared ? matchesShared && isSharedPlaying : moodPlaying;
                return (
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-current/10 px-4 py-2.5">
                    <span className={`inline-flex items-center gap-2 text-xs font-medium ${paper.muted}`}>
                      <Music className="h-3.5 w-3.5" />
                      <span>{getMoodMeta(capsule.musicMood).label}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (usingShared && onSelectSharedMood) {
                          if (matchesShared && onToggleSharedPlay) {
                            onToggleSharedPlay();
                          } else {
                            onSelectSharedMood(capsule.musicMood!);
                          }
                          return;
                        }
                        if (moodPlaying) {
                          stopMood();
                        } else {
                          ambientRef.current = startAmbientMood(capsule.musicMood!);
                          setMoodPlaying(true);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-current/20 px-3 py-1 text-xs font-medium hover:bg-black/5"
                    >
                      {activeNow ? <VolumeX className="h-3.5 w-3.5" /> : <Music className="h-3.5 w-3.5" />}
                      <span>{activeNow ? 'Pause Sound' : 'Play Mood'}</span>
                    </button>
                  </div>
                );
              })()}

              {capsule.hasVoiceNote && (
                <div className="space-y-2 rounded-xl border border-current/10 px-4 py-3">
                  <p className={`inline-flex items-center gap-1.5 text-xs font-medium ${paper.muted}`}>
                    <Mic className="h-3.5 w-3.5" />
                    <span>
                      Voice Note
                      {capsule.voiceNoteDurationSec ? ` · ${formatVoiceDuration(capsule.voiceNoteDurationSec)}` : ''}
                    </span>
                  </p>
                  {voiceLoading ? (
                    <p className={`text-xs ${paper.muted}`}>Loading voice note…</p>
                  ) : voiceUrl ? (
                    <audio controls src={voiceUrl} className="h-9 w-full" />
                  ) : (
                    <p className={`text-xs ${paper.muted}`}>Voice note is unavailable right now.</p>
                  )}
                </div>
              )}

              <div className="animate-capsule-stagger-1 border-y border-current/10 py-6">
                <p className="whitespace-pre-line text-base leading-[1.75]">{capsule.message}</p>
                <p className={`mt-6 font-[family-name:var(--font-display)] text-lg font-semibold ${paper.ink}`}>
                  — {capsule.author}
                </p>
              </div>

              {attached.length > 0 && (
                <div className="animate-capsule-stagger-2 space-y-3">
                  <p className={`text-xs font-medium ${paper.muted}`}>Enclosed Memories</p>
                  <div className="grid grid-cols-2 gap-3">
                    {attached.map(({ memory: mem, isPrivateOwned }) => (
                      <button
                        key={mem.id}
                        type="button"
                        onClick={() => onOpenMemory(mem, isPrivateOwned)}
                        className="group overflow-hidden rounded-xl border border-current/10 text-left"
                      >
                        <MemoryMedia
                          memory={mem}
                          privateVaultUid={isPrivateOwned ? userUid : null}
                          showBadge={false}
                          className="aspect-[4/3] w-full group-hover:[&_img]:scale-105"
                        />
                        <div className="p-2.5">
                          <p className={`truncate text-xs font-medium ${paper.ink}`}>
                            {mem.title}
                          </p>
                          <p className={`font-mono text-[11px] tabular-nums ${paper.muted}`}>
                            {mem.capturedAt}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {isAuthorizedAdmin && showReseal && (
                <div className="flex flex-wrap items-center gap-3 rounded-xl border border-current/15 p-4">
                  <label htmlFor="reseal-date" className="text-xs font-medium">
                    Re-seal until:
                  </label>
                  <input
                    id="reseal-date"
                    type="date"
                    value={resealDate}
                    min={addDaysIso(getLocalDateIso(), 1)}
                    onChange={(e) => setResealDate(e.target.value)}
                    className="rounded-lg border border-current/20 bg-transparent px-3 py-1.5 font-mono text-xs tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!resealDate) return;
                      onResealCapsule(capsule.id, resealDate);
                      setShowReseal(false);
                    }}
                    className="rounded-lg bg-[#1E40AF] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#1E3A8A]"
                  >
                    Confirm Re-seal
                  </button>
                </div>
              )}
            </div>

            <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-current/10 px-7 py-4 sm:px-10">
              <div className="flex flex-wrap items-center gap-2">
                {onToggleHeart && (
                  <button
                    type="button"
                    onClick={() => onToggleHeart(capsule.id)}
                    aria-pressed={Boolean(heart?.heartedByMe)}
                    aria-label={heart?.heartedByMe ? 'Remove heart from capsule' : 'Heart this capsule'}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                      heart?.heartedByMe
                        ? 'border-rose-400/60 bg-rose-500/15 text-rose-600 dark:text-rose-400'
                        : 'border-current/20 hover:bg-black/5'
                    }`}
                  >
                    <Heart className={`h-3.5 w-3.5 ${heart?.heartedByMe ? 'fill-current' : ''}`} />
                    <span className="font-mono tabular-nums">{heart?.count ?? 0}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleDownloadKeepsake}
                  disabled={exporting}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#1E40AF] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E3A8A] disabled:opacity-60"
                >
                  {exporting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  <span>Download Keepsake</span>
                </button>
                {isAuthorizedAdmin && (
                  <button
                    type="button"
                    onClick={() => setShowReseal((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-current/20 px-3.5 py-2 text-xs font-medium hover:bg-black/5"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    <span>Re-seal</span>
                  </button>
                )}
              </div>

              {isAuthorizedAdmin && (
                <button
                  type="button"
                  onClick={() => onDeleteCapsule(capsule.id)}
                  aria-label={`Delete capsule ${capsule.title}`}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete</span>
                </button>
              )}
            </div>
          </div>
        )}
        </div>
      </div>
    </>
  );
}
