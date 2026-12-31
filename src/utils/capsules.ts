import type {
  CapsuleDraft,
  CapsuleFilter,
  CapsuleMessageLanguage,
  CapsulePaperTone,
  CapsuleSealColor,
  CapsuleStatus,
  MemoryCapsule,
} from '../types';
import { makeId } from './archive';
import { MONTH_FULL_NAMES, getLocalDateIso, parseMemoryDate } from './timeMachine';

export const CAPSULE_LANGUAGES: ReadonlyArray<{
  id: CapsuleMessageLanguage;
  label: string;
  nativeLabel: string;
}> = [
  { id: 'english', label: 'English', nativeLabel: 'English' },
  { id: 'korean', label: 'Korean', nativeLabel: '한국어' },
  { id: 'tagalog', label: 'Tagalog', nativeLabel: 'Tagalog' },
  { id: 'bisaya', label: 'Bisaya', nativeLabel: 'Bisaya' },
];

export function canManageCapsules(isAuthorizedAdmin: boolean | null | undefined): boolean {
  return Boolean(isAuthorizedAdmin);
}

export function normalizeCapsuleLanguage(raw: unknown): CapsuleMessageLanguage {
  if (raw === 'korean' || raw === 'tagalog' || raw === 'bisaya' || raw === 'english') {
    return raw;
  }
  return 'english';
}

export function applyCapsuleMessageSuggestion(
  existingMessage: string,
  suggestion: string,
  mode: 'replace' | 'append' = 'replace'
): string {
  const clean = suggestion.trim();
  if (!clean) return existingMessage;
  if (mode === 'append' && existingMessage.trim().length > 0) {
    return `${existingMessage.trim()}\n\n${clean}`;
  }
  return clean;
}

export function formatLongDate(dateStr: string): string {
  const parsed = parseMemoryDate(dateStr);
  if (!parsed) return dateStr;
  return `${MONTH_FULL_NAMES[parsed.month - 1]} ${parsed.day}, ${parsed.year}`;
}

export const CAPSULES_STORAGE_KEY = 'jam_junnel_memory_capsules_v1';

export const SEAL_STYLES: Record<
  CapsuleSealColor,
  { label: string; bg: string; ring: string; hex: string }
> = {
  cobalt: {
    label: 'Cobalt',
    bg: 'bg-[#1E40AF]',
    ring: 'ring-[#1E40AF]/25',
    hex: '#1E40AF',
  },
  burgundy: {
    label: 'Burgundy',
    bg: 'bg-[#881337]',
    ring: 'ring-[#881337]/25',
    hex: '#881337',
  },
  forest: {
    label: 'Forest',
    bg: 'bg-[#14532D]',
    ring: 'ring-[#14532D]/25',
    hex: '#14532D',
  },
  amber: {
    label: 'Ochre',
    bg: 'bg-[#92400E]',
    ring: 'ring-[#92400E]/25',
    hex: '#92400E',
  },
  slate: {
    label: 'Graphite',
    bg: 'bg-[#334155]',
    ring: 'ring-[#334155]/25',
    hex: '#334155',
  },
};

export const PAPER_STYLES: Record<
  CapsulePaperTone,
  { label: string; surface: string; ink: string; muted: string; hexBg: string; hexInk: string }
> = {
  white: {
    label: 'Crisp White',
    surface: 'bg-white text-slate-900 border-slate-200 dark:bg-[#131926] dark:text-slate-100 dark:border-slate-700',
    ink: 'text-slate-900 dark:text-slate-100',
    muted: 'text-slate-500 dark:text-slate-400',
    hexBg: '#FFFFFF',
    hexInk: '#111827',
  },
  ivory: {
    label: 'Archival Linen',
    surface: 'bg-[#F8F6F1] text-[#1C1917] border-[#E5DFD3] dark:bg-[#1A1816] dark:text-[#F5F2EB] dark:border-[#3A352E]',
    ink: 'text-[#1C1917] dark:text-[#F5F2EB]',
    muted: 'text-[#6B6256] dark:text-[#B3A897]',
    hexBg: '#F8F6F1',
    hexInk: '#1C1917',
  },
  midnight: {
    label: 'Deep Slate',
    surface: 'bg-[#0F172A] text-[#F1F5F9] border-[#263248]',
    ink: 'text-[#F1F5F9]',
    muted: 'text-[#94A3B8]',
    hexBg: '#0F172A',
    hexInk: '#F1F5F9',
  },
};

export function isoToUtcMs(dateIso: string): number {
  const parsed = parseMemoryDate(dateIso);
  if (!parsed) return Number.NaN;
  return Date.UTC(parsed.year, parsed.month - 1, parsed.day);
}

export function addDaysIso(baseIso: string, days: number): string {
  const start = isoToUtcMs(baseIso);
  if (!Number.isFinite(start)) return baseIso;
  const next = new Date(start + days * 86400000);
  const y = next.getUTCFullYear();
  const m = String(next.getUTCMonth() + 1).padStart(2, '0');
  const d = String(next.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addYearsIso(baseIso: string, years: number): string {
  const parsed = parseMemoryDate(baseIso);
  if (!parsed) return baseIso;
  const targetYear = parsed.year + years;
  const maxDay = new Date(Date.UTC(targetYear, parsed.month, 0)).getUTCDate();
  const day = Math.min(parsed.day, maxDay);
  return `${targetYear}-${String(parsed.month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function getUnlockPresets(todayIso: string = getLocalDateIso()): Array<{
  id: string;
  label: string;
  dateIso: string;
}> {
  const today = parseMemoryDate(todayIso);
  const nextNewYear = today ? `${today.year + 1}-01-01` : addDaysIso(todayIso, 30);
  return [
    { id: 'today', label: 'Ready Today', dateIso: todayIso },
    { id: 'month', label: 'In 1 Month', dateIso: addDaysIso(todayIso, 30) },
    { id: 'half_year', label: 'In 6 Months', dateIso: addDaysIso(todayIso, 182) },
    { id: 'new_year', label: 'Next New Year', dateIso: nextNewYear },
    { id: 'one_year', label: '1 Year Ahead', dateIso: addYearsIso(todayIso, 1) },
  ];
}

export function getDaysRemaining(
  unlockDate: string,
  todayIso: string = getLocalDateIso()
): number {
  const unlockMs = isoToUtcMs(unlockDate);
  const todayMs = isoToUtcMs(todayIso);
  if (!Number.isFinite(unlockMs) || !Number.isFinite(todayMs)) return 0;
  return Math.round((unlockMs - todayMs) / 86400000);
}

export function getCapsuleStatus(
  capsule: Pick<MemoryCapsule, 'unlockDate' | 'openedAtMs'>,
  todayIso: string = getLocalDateIso()
): CapsuleStatus {
  if (capsule.openedAtMs !== null && capsule.openedAtMs > 0) return 'opened';
  const remaining = getDaysRemaining(capsule.unlockDate, todayIso);
  return remaining <= 0 ? 'ready' : 'sealed';
}

export function getCapsuleProgressPct(
  capsule: Pick<MemoryCapsule, 'createdDate' | 'unlockDate' | 'openedAtMs'>,
  todayIso: string = getLocalDateIso()
): number {
  if (capsule.openedAtMs !== null) return 100;
  const startMs = isoToUtcMs(capsule.createdDate);
  const endMs = isoToUtcMs(capsule.unlockDate);
  const nowMs = isoToUtcMs(todayIso);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || !Number.isFinite(nowMs)) return 0;
  if (endMs <= startMs || nowMs >= endMs) return 100;
  if (nowMs <= startMs) return 0;
  return Math.max(0, Math.min(100, Math.round(((nowMs - startMs) / (endMs - startMs)) * 100)));
}

export function formatCountdownLabel(
  capsule: Pick<MemoryCapsule, 'unlockDate' | 'openedAtMs'>,
  todayIso: string = getLocalDateIso()
): string {
  const status = getCapsuleStatus(capsule, todayIso);
  if (status === 'opened') return 'Opened';
  const days = getDaysRemaining(capsule.unlockDate, todayIso);
  if (days <= 0) return 'Ready to unseal';
  if (days === 1) return 'Unlocks tomorrow';
  if (days < 60) return `${days} days left`;
  if (days < 365) {
    const months = Math.floor(days / 30);
    return `${months} ${months === 1 ? 'month' : 'months'} left`;
  }
  const years = Math.floor(days / 365);
  const remDays = days - years * 365;
  const remMonths = Math.floor(remDays / 30);
  if (remMonths === 0) return `${years} ${years === 1 ? 'year' : 'years'} left`;
  return `${years}y ${remMonths}m left`;
}

export function validateCapsuleDraft(draft: CapsuleDraft): string | null {
  if (!draft.title.trim()) return 'Enter a title for this capsule.';
  if (draft.title.trim().length > 80) return 'Keep the title under 80 characters.';
  if (!draft.author.trim()) return 'Enter who is writing this capsule.';
  if (!draft.message.trim()) return 'Write a short letter to seal inside.';
  if (!parseMemoryDate(draft.unlockDate)) return 'Choose a valid unlock date.';
  if (draft.memoryIds.length > 4) return 'Attach up to 4 memories per capsule.';
  return null;
}

export function createCapsuleFromDraft(
  draft: CapsuleDraft,
  options?: { todayIso?: string; nowMs?: number }
): MemoryCapsule {
  const todayIso = options?.todayIso || getLocalDateIso();
  const nowMs = options?.nowMs ?? Date.now();
  return {
    id: makeId('cap'),
    title: draft.title.trim(),
    author: draft.author.trim(),
    occasion: draft.occasion.trim() || 'Future Note',
    message: draft.message.trim(),
    unlockDate: draft.unlockDate,
    createdDate: todayIso,
    sealedAtMs: nowMs,
    openedAtMs: null,
    memoryIds: Array.from(new Set(draft.memoryIds)).slice(0, 4),
    sealColor: draft.sealColor,
    paperTone: draft.paperTone,
    language: normalizeCapsuleLanguage(draft.language),
    musicMood: draft.musicMood || 'none',
    hasVoiceNote: Boolean(draft.voiceNoteDataUrl && !draft.removeVoiceNote),
    voiceNoteDurationSec:
      draft.voiceNoteDataUrl && !draft.removeVoiceNote
        ? Math.max(0, Math.min(120, Math.round(draft.voiceNoteDurationSec || 0)))
        : 0,
    hint: draft.hint?.trim() || undefined,
    updatedAtMs: nowMs,
  };
}

/**
 * Produces the public `/capsules/{id}` Firestore payload.
 * Guarantees sealed letter text is strictly empty (`""`) until `openedAtMs` is set.
 */
export function buildPublicCapsulePayload(
  capsule: MemoryCapsule,
  nowMs: number = Date.now()
): Record<string, unknown> {
  const isOpened = capsule.openedAtMs !== null && capsule.openedAtMs > 0;
  const payload: Record<string, unknown> = {
    id: capsule.id,
    title: capsule.title.trim().slice(0, 100),
    author: capsule.author.trim().slice(0, 120),
    occasion: (capsule.occasion.trim() || 'Future Note').slice(0, 100),
    message: isOpened ? capsule.message.slice(0, 8000) : '',
    unlockDate: capsule.unlockDate.slice(0, 12),
    createdDate: capsule.createdDate.slice(0, 12),
    sealedAtMs: Number.isFinite(capsule.sealedAtMs) ? capsule.sealedAtMs : nowMs,
    openedAtMs: isOpened ? Number(capsule.openedAtMs) : null,
    memoryIds: Array.from(new Set(capsule.memoryIds)).slice(0, 4),
    sealColor: capsule.sealColor,
    paperTone: capsule.paperTone,
    language: normalizeCapsuleLanguage(capsule.language),
    musicMood: capsule.musicMood || 'none',
    hasVoiceNote: Boolean(capsule.hasVoiceNote),
    voiceNoteDurationSec: Math.max(0, Math.min(120, Math.round(capsule.voiceNoteDurationSec || 0))),
    updatedAtMs: nowMs,
  };
  if (capsule.hint && capsule.hint.trim()) {
    payload.hint = capsule.hint.trim().slice(0, 160);
  }
  return payload;
}

/**
 * Merges admin-only sealed secret bodies into public capsule metadata.
 * Non-admin visitors never pass secrets so sealed capsules stay empty.
 */
export function mergeCapsuleSecrets(
  capsules: MemoryCapsule[],
  secrets: Record<string, string>
): MemoryCapsule[] {
  return capsules.map((cap) => {
    const isOpened = cap.openedAtMs !== null && cap.openedAtMs > 0;
    if (isOpened && cap.message) return cap;
    const secret = secrets[cap.id];
    if (typeof secret === 'string' && secret.length > 0) {
      return { ...cap, message: secret };
    }
    return cap;
  });
}

export const VISITOR_ID_STORAGE_KEY = 'jam_junnel_visitor_id_v1';

export function getOrCreateVisitorId(userUid?: string | null): string {
  if (userUid) {
    const safeUid = userUid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
    if (safeUid) return `u_${safeUid}`;
  }
  try {
    const existing = localStorage.getItem(VISITOR_ID_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{6,48}$/.test(existing)) return existing;
    const created = makeId('v').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
    localStorage.setItem(VISITOR_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return makeId('v').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
  }
}

export function getCapsuleCounts(
  capsules: MemoryCapsule[],
  todayIso: string = getLocalDateIso()
): Record<CapsuleFilter, number> {
  const counts: Record<CapsuleFilter, number> = {
    all: capsules.length,
    sealed: 0,
    ready: 0,
    opened: 0,
  };
  for (const cap of capsules) {
    counts[getCapsuleStatus(cap, todayIso)] += 1;
  }
  return counts;
}

export function filterAndSortCapsules(
  capsules: MemoryCapsule[],
  filter: CapsuleFilter,
  search: string = '',
  todayIso: string = getLocalDateIso()
): MemoryCapsule[] {
  const q = search.trim().toLowerCase();
  const rank: Record<CapsuleStatus, number> = {
    ready: 0,
    sealed: 1,
    opened: 2,
  };
  return [...capsules]
    .filter((cap) => {
      const status = getCapsuleStatus(cap, todayIso);
      if (filter !== 'all' && status !== filter) return false;
      if (q) {
        const hay = [cap.title, cap.author, cap.occasion, cap.hint || ''].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const sa = getCapsuleStatus(a, todayIso);
      const sb = getCapsuleStatus(b, todayIso);
      if (rank[sa] !== rank[sb]) return rank[sa] - rank[sb];
      if (sa === 'opened' && sb === 'opened') {
        return (b.openedAtMs || 0) - (a.openedAtMs || 0);
      }
      return a.unlockDate.localeCompare(b.unlockDate);
    });
}

export function parseCapsulesStorage(raw: string | null | undefined): MemoryCapsule[] | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    const valid: MemoryCapsule[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      if (typeof item.id !== 'string' || typeof item.title !== 'string') continue;
      if (typeof item.message !== 'string' || !parseMemoryDate(item.unlockDate)) continue;
      valid.push({
        id: item.id,
        title: item.title,
        author: typeof item.author === 'string' ? item.author : 'Jamaica & Junnel',
        occasion: typeof item.occasion === 'string' ? item.occasion : 'Future Note',
        message: item.message,
        unlockDate: item.unlockDate,
        createdDate: parseMemoryDate(item.createdDate) ? item.createdDate : getLocalDateIso(),
        sealedAtMs: Number.isFinite(item.sealedAtMs) ? Number(item.sealedAtMs) : Date.now(),
        openedAtMs:
          item.openedAtMs !== null && Number.isFinite(item.openedAtMs)
            ? Number(item.openedAtMs)
            : null,
        memoryIds: Array.isArray(item.memoryIds)
          ? item.memoryIds.filter((id: unknown): id is string => typeof id === 'string').slice(0, 4)
          : [],
        sealColor: (['cobalt', 'burgundy', 'forest', 'amber', 'slate'] as const).includes(
          item.sealColor
        )
          ? item.sealColor
          : 'cobalt',
        paperTone: (['white', 'ivory', 'midnight'] as const).includes(item.paperTone)
          ? item.paperTone
          : 'ivory',
        language: normalizeCapsuleLanguage(item.language),
        musicMood: (['none', 'acoustic', 'rain', 'lofi', 'piano', 'musicbox'] as const).includes(
          item.musicMood
        )
          ? item.musicMood
          : 'none',
        hasVoiceNote: Boolean(item.hasVoiceNote),
        voiceNoteDurationSec: Number.isFinite(item.voiceNoteDurationSec)
          ? Math.max(0, Math.min(120, Math.round(Number(item.voiceNoteDurationSec))))
          : 0,
        hint: typeof item.hint === 'string' ? item.hint : undefined,
      });
    }
    return valid;
  } catch {
    return null;
  }
}

export function getAuthorInitials(author: string): string {
  const parts = author
    .replace(/&/g, ' ')
    .split(/\s+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return 'JJ';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}
