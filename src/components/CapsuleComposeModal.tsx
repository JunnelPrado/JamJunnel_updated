import { useEffect, useRef, useState } from 'react';
import { Check, Loader2, Mic, Music, Play, RefreshCw, Sparkles, Square, Trash2, Upload, VolumeX, X } from 'lucide-react';
import type {
  CapsuleDraft,
  CapsuleMessageLanguage,
  CapsuleMusicMood,
  CapsulePaperTone,
  CapsuleSealColor,
  Memory,
  MemoryCapsule,
} from '../types';
import { formatShortDate } from '../utils/archive';
import { getLocalDateIso } from '../utils/timeMachine';
import {
  CAPSULE_LANGUAGES,
  PAPER_STYLES,
  SEAL_STYLES,
  addDaysIso,
  applyCapsuleMessageSuggestion,
  getUnlockPresets,
  validateCapsuleDraft,
} from '../utils/capsules';
import {
  CAPSULE_MUSIC_MOODS,
  MAX_VOICE_NOTE_BYTES,
  MAX_VOICE_NOTE_DATA_URL_LENGTH,
  MAX_VOICE_NOTE_SECONDS,
  formatVoiceDuration,
  startAmbientMood,
  type AmbientPlayerHandle,
} from '../utils/capsuleAudio';
import { MemoryMedia } from './MemoryMedia';

interface CapsuleComposeModalProps {
  open: boolean;
  editingCapsule: MemoryCapsule | null;
  items: Array<{ memory: Memory; isPrivateOwned: boolean }>;
  userUid?: string | null;
  onClose: () => void;
  onSave: (draft: CapsuleDraft, existingId?: string) => void;
}

const AUTHORS = ['Jamaica & Junnel', 'Jamaica', 'Junnel'];
const SEAL_KEYS: CapsuleSealColor[] = ['cobalt', 'burgundy', 'forest', 'amber', 'slate'];
const PAPER_KEYS: CapsulePaperTone[] = ['ivory', 'white', 'midnight'];

export function CapsuleComposeModal({
  open,
  editingCapsule,
  items,
  userUid = null,
  onClose,
  onSave,
}: CapsuleComposeModalProps) {
  const todayIso = getLocalDateIso();
  const presets = getUnlockPresets(todayIso);

  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('Jamaica & Junnel');
  const [occasion, setOccasion] = useState('Future Note');
  const [message, setMessage] = useState('');
  const [unlockDate, setUnlockDate] = useState(addDaysIso(todayIso, 30));
  const [memoryIds, setMemoryIds] = useState<string[]>([]);
  const [sealColor, setSealColor] = useState<CapsuleSealColor>('cobalt');
  const [paperTone, setPaperTone] = useState<CapsulePaperTone>('ivory');
  const [hint, setHint] = useState('');
  const [error, setError] = useState<string | null>(null);

  // AI inspirational title suggestions
  const [titleLoading, setTitleLoading] = useState(false);
  const [titleSuggestions, setTitleSuggestions] = useState<string[]>([]);
  const [titleAiError, setTitleAiError] = useState<string | null>(null);

  // AI multilingual inspirational message suggestions
  const [msgLang, setMsgLang] = useState<CapsuleMessageLanguage>('english');
  const [msgLoading, setMsgLoading] = useState(false);
  const [msgSuggestions, setMsgSuggestions] = useState<string[]>([]);
  const [msgSuggestionsLang, setMsgSuggestionsLang] = useState<CapsuleMessageLanguage>('english');
  const [msgAiError, setMsgAiError] = useState<string | null>(null);

  // Ambient music mood & voice note
  const [musicMood, setMusicMood] = useState<CapsuleMusicMood>('none');
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const ambientRef = useRef<AmbientPlayerHandle | null>(null);

  const [voiceNoteDataUrl, setVoiceNoteDataUrl] = useState<string | null>(null);
  const [voiceNoteMimeType, setVoiceNoteMimeType] = useState<string | null>(null);
  const [voiceNoteDurationSec, setVoiceNoteDurationSec] = useState<number>(0);
  const [removeExistingVoice, setRemoveExistingVoice] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordTimerRef = useRef<number | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);

  const stopAmbientPreview = () => {
    ambientRef.current?.stop();
    ambientRef.current = null;
    setPreviewPlaying(false);
  };

  const stopRecording = () => {
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    setRecording(false);
  };

  useEffect(() => {
    if (!open) {
      stopAmbientPreview();
      stopRecording();
      return;
    }
    if (editingCapsule) {
      setTitle(editingCapsule.title);
      setAuthor(editingCapsule.author);
      setOccasion(editingCapsule.occasion);
      setMessage(editingCapsule.message);
      setUnlockDate(editingCapsule.unlockDate);
      setMemoryIds(editingCapsule.memoryIds);
      setSealColor(editingCapsule.sealColor);
      setPaperTone(editingCapsule.paperTone);
      setHint(editingCapsule.hint || '');
      setMsgLang(editingCapsule.language || 'english');
      setMusicMood(editingCapsule.musicMood || 'none');
    } else {
      setTitle('');
      setAuthor('Jamaica & Junnel');
      setOccasion('Future Note');
      setMessage('');
      setUnlockDate(addDaysIso(todayIso, 30));
      setMemoryIds([]);
      setSealColor('cobalt');
      setPaperTone('ivory');
      setHint('');
      setMsgLang('english');
      setMusicMood('none');
    }
    setError(null);
    setTitleSuggestions([]);
    setTitleAiError(null);
    setMsgSuggestions([]);
    setMsgAiError(null);
    setVoiceNoteDataUrl(null);
    setVoiceNoteMimeType(null);
    setVoiceNoteDurationSec(editingCapsule?.voiceNoteDurationSec || 0);
    setRemoveExistingVoice(false);
    setVoiceError(null);
    setRecordSec(0);
    stopAmbientPreview();
    stopRecording();
  }, [open, editingCapsule, todayIso]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      stopAmbientPreview();
      stopRecording();
    };
  }, [open, onClose]);

  if (!open) return null;

  const attachedTitles = items
    .filter(({ memory }) => memoryIds.includes(memory.id))
    .map(({ memory }) => memory.title);

  const toggleMemory = (id: string) => {
    setMemoryIds((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= 4) {
        setError('You can attach up to 4 memories per capsule.');
        return prev;
      }
      setError(null);
      return [...prev, id];
    });
  };

  const handleSuggestTitles = async () => {
    setTitleLoading(true);
    setTitleAiError(null);
    try {
      const resp = await fetch('/api/ai/suggest-capsule-titles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          occasion,
          author,
          unlockDate,
          hint,
          existingTitle: title,
          message,
          attachedMemories: attachedTitles,
          avoidTitles: titleSuggestions,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data?.error || 'Could not generate title ideas right now.');
      }
      const list = Array.isArray(data?.suggestions)
        ? data.suggestions.filter((s: unknown): s is string => typeof s === 'string' && s.trim().length > 0)
        : [];
      if (list.length === 0) throw new Error('No title suggestions were returned.');
      setTitleSuggestions(list);
    } catch (err: any) {
      setTitleAiError(err?.message || 'Unable to generate title suggestions right now.');
    } finally {
      setTitleLoading(false);
    }
  };

  const handleSuggestMessages = async (targetLang: CapsuleMessageLanguage = msgLang) => {
    setMsgLoading(true);
    setMsgAiError(null);
    try {
      const resp = await fetch('/api/ai/suggest-capsule-messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          language: targetLang,
          title,
          occasion,
          author,
          unlockDate,
          hint,
          existingMessage: message,
          attachedMemories: attachedTitles,
          avoidMessages:
            msgSuggestionsLang === targetLang
              ? msgSuggestions.map((s) => s.slice(0, 90))
              : [],
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data?.error || 'Could not generate inspirational messages right now.');
      }
      const list = Array.isArray(data?.suggestions)
        ? data.suggestions.filter((s: unknown): s is string => typeof s === 'string' && s.trim().length > 0)
        : [];
      if (list.length === 0) throw new Error('No message suggestions were returned.');
      setMsgSuggestions(list);
      setMsgSuggestionsLang(targetLang);
    } catch (err: any) {
      setMsgAiError(err?.message || 'Unable to generate message suggestions right now.');
    } finally {
      setMsgLoading(false);
    }
  };

  const handleTogglePreviewMood = (nextMood: CapsuleMusicMood = musicMood) => {
    if (previewPlaying && nextMood === musicMood) {
      stopAmbientPreview();
      return;
    }
    stopAmbientPreview();
    if (nextMood === 'none') return;
    ambientRef.current = startAmbientMood(nextMood);
    setPreviewPlaying(true);
  };

  const blobToDataUrl = (blob: Blob): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Could not read audio file.'));
      reader.readAsDataURL(blob);
    });

  const handleStartRecording = async () => {
    setVoiceError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setVoiceError('Microphone recording is not supported in this browser. Try uploading a short audio clip.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : 'audio/webm';
      const recorder = new MediaRecorder(stream, {
        mimeType: preferredMime,
        audioBitsPerSecond: 32000,
      });
      recordChunksRef.current = [];
      setRecordSec(0);
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(recordChunksRef.current, { type: preferredMime.split(';')[0] });
        if (blob.size === 0) return;
        if (blob.size > MAX_VOICE_NOTE_BYTES) {
          setVoiceError('Recording is too large. Please keep voice notes under 30 seconds.');
          return;
        }
        try {
          const dataUrl = await blobToDataUrl(blob);
          if (dataUrl.length > MAX_VOICE_NOTE_DATA_URL_LENGTH) {
            setVoiceError('Voice note exceeds cloud storage size. Try a shorter clip.');
            return;
          }
          setVoiceNoteDataUrl(dataUrl);
          setVoiceNoteMimeType(preferredMime.split(';')[0]);
          setRemoveExistingVoice(false);
        } catch {
          setVoiceError('Could not process the recorded voice note.');
        }
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      let elapsed = 0;
      recordTimerRef.current = window.setInterval(() => {
        elapsed += 1;
        setRecordSec(elapsed);
        setVoiceNoteDurationSec(elapsed);
        if (elapsed >= MAX_VOICE_NOTE_SECONDS) {
          stopRecording();
        }
      }, 1000);
    } catch {
      setVoiceError('Microphone access was declined. You can still upload a short audio clip.');
    }
  };

  const handleUploadAudio = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setVoiceError(null);
    if (!file.type.startsWith('audio/')) {
      setVoiceError('Please select an audio file (MP3, M4A, WAV, or WebM).');
      return;
    }
    if (file.size > MAX_VOICE_NOTE_BYTES) {
      setVoiceError('Audio file is too large. Please keep it under 480 KB.');
      return;
    }
    try {
      const dataUrl = await blobToDataUrl(file);
      if (dataUrl.length > MAX_VOICE_NOTE_DATA_URL_LENGTH) {
        setVoiceError('Audio file exceeds cloud storage size. Please choose a shorter clip.');
        return;
      }
      setVoiceNoteDataUrl(dataUrl);
      setVoiceNoteMimeType(file.type || 'audio/mpeg');
      setVoiceNoteDurationSec(0);
      setRemoveExistingVoice(false);
    } catch {
      setVoiceError('Could not read that audio file.');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const draft: CapsuleDraft = {
      title,
      author,
      occasion,
      message,
      unlockDate,
      memoryIds,
      sealColor,
      paperTone,
      language: msgLang,
      musicMood,
      voiceNoteDataUrl,
      voiceNoteMimeType,
      voiceNoteDurationSec,
      removeVoiceNote: removeExistingVoice,
      hint,
    };
    const validationError = validateCapsuleDraft(draft);
    if (validationError) {
      setError(validationError);
      return;
    }
    stopAmbientPreview();
    stopRecording();
    onSave(draft, editingCapsule?.id);
  };

  const activeLangMeta =
    CAPSULE_LANGUAGES.find((l) => l.id === msgSuggestionsLang) || CAPSULE_LANGUAGES[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={editingCapsule ? 'Edit Memory Capsule' : 'Seal a New Memory Capsule'}
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl animate-modal-in dark:border-slate-800 dark:bg-[#111827]"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div>
            <h2 className="font-[family-name:var(--font-display)] text-2xl font-semibold text-slate-900 dark:text-slate-100">
              {editingCapsule ? 'Edit Capsule' : 'Seal a Memory Capsule'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Admin only · Sealed letters stay tucked away until the unlock date arrives.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close capsule form"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {error && (
            <div
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300"
            >
              {error}
            </div>
          )}

          {/* Title + AI Inspirational Title Suggestions */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="capsule-title"
                className="text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Capsule Title
              </label>
              <button
                type="button"
                onClick={handleSuggestTitles}
                disabled={titleLoading}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-[#1E40AF] transition-colors hover:border-[#1E40AF]/40 hover:bg-blue-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-[#60A5FA] dark:hover:bg-slate-800"
              >
                {titleLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                <span>{titleLoading ? 'Inspiring…' : 'Inspire Title'}</span>
              </button>
            </div>

            <input
              id="capsule-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., To Us on Our Next Anniversary"
              maxLength={80}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1E40AF] focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
            />

            {titleAiError && (
              <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
                {titleAiError}
              </p>
            )}

            {titleSuggestions.length > 0 && (
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-[#0B0F17]/70">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Inspirational title ideas · Click to use
                  </p>
                  <button
                    type="button"
                    onClick={handleSuggestTitles}
                    disabled={titleLoading}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1E40AF] hover:underline disabled:opacity-50 dark:text-[#60A5FA]"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>More ideas</span>
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {titleSuggestions.map((idea) => (
                    <button
                      key={idea}
                      type="button"
                      onClick={() => setTitle(idea)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-left text-xs font-medium text-slate-800 transition-colors hover:border-[#1E40AF] hover:text-[#1E40AF] dark:border-slate-700 dark:bg-[#111827] dark:text-slate-200 dark:hover:border-[#60A5FA] dark:hover:text-[#93C5FD]"
                    >
                      {idea}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="capsule-author"
                className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Written By
              </label>
              <input
                id="capsule-author"
                type="text"
                list="capsule-authors"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-[#1E40AF] focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
              />
              <datalist id="capsule-authors">
                {AUTHORS.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </div>

            <div>
              <label
                htmlFor="capsule-occasion"
                className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Occasion
              </label>
              <input
                id="capsule-occasion"
                type="text"
                value={occasion}
                onChange={(e) => setOccasion(e.target.value)}
                placeholder="e.g., Year-End Reflection"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1E40AF] focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
              />
            </div>
          </div>

          {/* Letter + Multilingual AI Inspirational Message Suggestions */}
          <div className="space-y-2.5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <label
                htmlFor="capsule-message"
                className="text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Letter to Future Selves
              </label>

              <div className="flex flex-wrap items-center gap-2">
                <div
                  role="radiogroup"
                  aria-label="Message suggestion language"
                  className="flex items-center rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800/90"
                >
                  {CAPSULE_LANGUAGES.map((lang) => {
                    const selected = msgLang === lang.id;
                    return (
                      <button
                        key={lang.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => setMsgLang(lang.id)}
                        className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                          selected
                            ? 'bg-white text-slate-900 shadow-sm dark:bg-[#111827] dark:text-slate-100'
                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                        }`}
                      >
                        {lang.label}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => handleSuggestMessages(msgLang)}
                  disabled={msgLoading}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-[#1E40AF] transition-colors hover:border-[#1E40AF]/40 hover:bg-blue-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-[#60A5FA] dark:hover:bg-slate-800"
                >
                  {msgLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  <span>{msgLoading ? 'Writing…' : 'Inspire Message'}</span>
                </button>
              </div>
            </div>

            <textarea
              id="capsule-message"
              rows={5}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Write what you remember today, a promise to keep, or a small detail you hope never fades..."
              className="w-full resize-y rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-[#1E40AF] focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
            />

            {msgAiError && (
              <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
                {msgAiError}
              </p>
            )}

            {msgSuggestions.length > 0 && (
              <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-[#0B0F17]/70">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Inspirational messages · {activeLangMeta.label}
                    {activeLangMeta.nativeLabel !== activeLangMeta.label
                      ? ` (${activeLangMeta.nativeLabel})`
                      : ''}
                  </p>
                  <button
                    type="button"
                    onClick={() => handleSuggestMessages(msgSuggestionsLang)}
                    disabled={msgLoading}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1E40AF] hover:underline disabled:opacity-50 dark:text-[#60A5FA]"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>Refresh</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {msgSuggestions.map((idea, idx) => (
                    <div
                      key={`${msgSuggestionsLang}-${idx}`}
                      className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-[#111827]"
                    >
                      <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                        {idea}
                      </p>
                      <div className="mt-2 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setMessage((prev) => applyCapsuleMessageSuggestion(prev, idea, 'replace'))
                          }
                          className="rounded-md bg-[#1E40AF] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#1E3A8A] dark:bg-[#2563EB]"
                        >
                          Use Message
                        </button>
                        {message.trim().length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setMessage((prev) => applyCapsuleMessageSuggestion(prev, idea, 'append'))
                            }
                            className="rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                          >
                            Append
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-2.5">
            <label
              htmlFor="capsule-unlock-date"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Unlock Date
            </label>
            <div className="flex flex-wrap gap-1.5">
              {presets.map((preset) => {
                const active = unlockDate === preset.dateIso;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setUnlockDate(preset.dateIso)}
                    className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'border-[#1E40AF] bg-[#1E40AF]/10 text-[#1E40AF] dark:border-[#60A5FA] dark:bg-[#60A5FA]/15 dark:text-[#93C5FD]'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
            <input
              id="capsule-unlock-date"
              type="date"
              value={unlockDate}
              onChange={(e) => setUnlockDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-[#1E40AF] focus:outline-none sm:w-56 dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="capsule-hint"
              className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Outside Envelope Note (optional)
            </label>
            <input
              id="capsule-hint"
              type="text"
              value={hint}
              onChange={(e) => setHint(e.target.value)}
              placeholder="A tiny clue visible while sealed"
              maxLength={120}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1E40AF] focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
            />
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <p className="mb-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                Wax Seal Tone
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {SEAL_KEYS.map((key) => {
                  const style = SEAL_STYLES[key];
                  const selected = sealColor === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSealColor(key)}
                      aria-label={`${style.label} seal`}
                      aria-pressed={selected}
                      className={`flex h-9 w-9 items-center justify-center rounded-full text-white transition-transform ${style.bg} ${
                        selected ? `scale-110 ring-4 ${style.ring}` : 'opacity-80 hover:opacity-100'
                      }`}
                    >
                      {selected && <Check className="h-4 w-4" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                Stationery Paper
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {PAPER_KEYS.map((key) => {
                  const style = PAPER_STYLES[key];
                  const selected = paperTone === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setPaperTone(key)}
                      aria-pressed={selected}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        selected
                          ? 'border-[#1E40AF] bg-[#1E40AF]/10 text-[#1E40AF] dark:border-[#60A5FA] dark:bg-[#60A5FA]/15 dark:text-[#93C5FD]'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      {style.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Ambient Music Mood */}
          <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-[#0B0F17]/60">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                <Music className="h-3.5 w-3.5 text-slate-500" />
                <span>Ambient Music Mood (optional)</span>
              </p>
              {musicMood !== 'none' && (
                <button
                  type="button"
                  onClick={() => handleTogglePreviewMood(musicMood)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-[#1E40AF] hover:bg-blue-50 dark:border-slate-700 dark:bg-[#111827] dark:text-[#60A5FA]"
                >
                  {previewPlaying ? <VolumeX className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  <span>{previewPlaying ? 'Stop Preview' : 'Preview Mood'}</span>
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {CAPSULE_MUSIC_MOODS.map((m) => {
                const selected = musicMood === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      stopAmbientPreview();
                      setMusicMood(m.id);
                    }}
                    aria-pressed={selected}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      selected
                        ? 'border-[#1E40AF] bg-[#1E40AF]/10 text-[#1E40AF] dark:border-[#60A5FA] dark:bg-[#60A5FA]/15 dark:text-[#93C5FD]'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#111827] dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Optional Voice Note */}
          <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-[#0B0F17]/60">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                <Mic className="h-3.5 w-3.5 text-slate-500" />
                <span>Voice Note (optional, up to {MAX_VOICE_NOTE_SECONDS}s)</span>
              </p>
              <div className="flex items-center gap-2">
                {recording ? (
                  <button
                    type="button"
                    onClick={stopRecording}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1 text-[11px] font-medium text-white hover:bg-rose-700"
                  >
                    <Square className="h-3 w-3 fill-current" />
                    <span className="font-mono tabular-nums">Stop ({formatVoiceDuration(recordSec)})</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleStartRecording()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#111827] dark:text-slate-200"
                  >
                    <Mic className="h-3.5 w-3.5 text-rose-500" />
                    <span>Record</span>
                  </button>
                )}
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#111827] dark:text-slate-200">
                  <Upload className="h-3.5 w-3.5" />
                  <span>Upload Clip</span>
                  <input
                    type="file"
                    accept="audio/*"
                    className="hidden"
                    onChange={(e) => void handleUploadAudio(e)}
                  />
                </label>
              </div>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Voice notes stay locked in Firestore until an admin breaks the capsule seal.
            </p>
            {voiceError && (
              <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
                {voiceError}
              </p>
            )}
            {voiceNoteDataUrl ? (
              <div className="flex flex-wrap items-center gap-3">
                <audio controls src={voiceNoteDataUrl} className="h-9 flex-1 min-w-[200px]" />
                <button
                  type="button"
                  onClick={() => {
                    setVoiceNoteDataUrl(null);
                    setVoiceNoteMimeType(null);
                    setVoiceNoteDurationSec(0);
                  }}
                  aria-label="Remove recorded voice note"
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Remove</span>
                </button>
              </div>
            ) : editingCapsule?.hasVoiceNote && !removeExistingVoice ? (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600 dark:border-slate-700 dark:bg-[#111827] dark:text-slate-300">
                <span>
                  Existing voice note attached
                  {editingCapsule.voiceNoteDurationSec
                    ? ` (${formatVoiceDuration(editingCapsule.voiceNoteDurationSec)})`
                    : ''}
                </span>
                <button
                  type="button"
                  onClick={() => setRemoveExistingVoice(true)}
                  className="text-rose-600 hover:underline dark:text-rose-400"
                >
                  Remove
                </button>
              </div>
            ) : null}
          </div>

          {items.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Attach Live Archive Memories (optional)
                </p>
                <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                  {memoryIds.length}/4 selected
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
                {items.slice(0, 12).map(({ memory: mem, isPrivateOwned }) => {
                  const selected = memoryIds.includes(mem.id);
                  return (
                    <button
                      key={mem.id}
                      type="button"
                      onClick={() => toggleMemory(mem.id)}
                      aria-pressed={selected}
                      aria-label={`Attach ${mem.title} (${formatShortDate(mem.capturedAt)})`}
                      className={`group relative aspect-square overflow-hidden rounded-lg border-2 transition-all ${
                        selected
                          ? 'border-[#1E40AF] ring-2 ring-[#1E40AF]/25 dark:border-[#60A5FA]'
                          : 'border-transparent opacity-80 hover:opacity-100'
                      }`}
                    >
                      <MemoryMedia
                        memory={mem}
                        privateVaultUid={isPrivateOwned ? userUid : null}
                        showBadge={false}
                        className="h-full w-full"
                      />
                      {selected && (
                        <span className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-[#1E40AF] text-white">
                          <Check className="h-3 w-3" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4 dark:border-slate-800 dark:bg-[#0B0F17]/70">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#111827] dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-lg bg-[#1E40AF] px-5 py-2 text-sm font-medium text-white hover:bg-[#1E3A8A] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8]"
          >
            {editingCapsule ? 'Save Changes' : 'Seal Capsule'}
          </button>
        </div>
      </form>
    </div>
  );
}
