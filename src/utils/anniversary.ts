import type {
  AnniversaryAccent,
  AnniversaryConfig,
  AnniversaryCountdownParts,
  AnniversaryMilestone,
} from '../types';
import { MONTH_FULL_NAMES, parseMemoryDate } from './timeMachine';

export const ANNIVERSARIES_STORAGE_KEY = 'jam_junnel_anniversaries_v1';
export const MAX_ANNIVERSARY_MILESTONES = 20;

export const ANNIVERSARY_ACCENTS: Record<
  AnniversaryAccent,
  { label: string; badgeBg: string; dotBg: string; text: string; hex: string }
> = {
  cobalt: {
    label: 'Cobalt',
    badgeBg: 'bg-[#1E40AF]/10 dark:bg-[#60A5FA]/15',
    dotBg: 'bg-[#1E40AF] dark:bg-[#60A5FA]',
    text: 'text-[#1E40AF] dark:text-[#93C5FD]',
    hex: '#1E40AF',
  },
  rose: {
    label: 'Rose',
    badgeBg: 'bg-rose-500/10 dark:bg-rose-400/15',
    dotBg: 'bg-rose-600 dark:bg-rose-400',
    text: 'text-rose-700 dark:text-rose-300',
    hex: '#E11D48',
  },
  amber: {
    label: 'Gold',
    badgeBg: 'bg-amber-500/15 dark:bg-amber-400/15',
    dotBg: 'bg-amber-600 dark:bg-amber-400',
    text: 'text-amber-700 dark:text-amber-300',
    hex: '#D97706',
  },
  emerald: {
    label: 'Sage',
    badgeBg: 'bg-emerald-500/10 dark:bg-emerald-400/15',
    dotBg: 'bg-emerald-600 dark:bg-emerald-400',
    text: 'text-emerald-700 dark:text-emerald-300',
    hex: '#059669',
  },
};

export function getDefaultAnniversaryConfig(nowMs: number = Date.now()): AnniversaryConfig {
  const year = new Date(nowMs).getFullYear();
  const nextYear = year + 1;
  return {
    enabled: true,
    coupleLabel: 'Jamaica & Junnel',
    milestones: [
      {
        id: 'jj_new_year',
        title: 'New Year Together',
        date: `${nextYear}-01-01`,
        recurring: true,
        note: 'Counting down to a bright new year of shared memories.',
        accent: 'rose',
        pinned: true,
      },
    ],
    updatedAtMs: nowMs,
  };
}

function normalizeAccent(raw: unknown): AnniversaryAccent {
  if (raw === 'rose' || raw === 'amber' || raw === 'emerald' || raw === 'cobalt') return raw;
  return 'rose';
}

export function normalizeAnniversaryMilestone(raw: unknown): AnniversaryMilestone | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<AnniversaryMilestone>;
  const id = typeof obj.id === 'string' ? obj.id.trim().slice(0, 80) : '';
  const title = typeof obj.title === 'string' ? obj.title.trim().slice(0, 80) : '';
  const date = typeof obj.date === 'string' ? obj.date.trim() : '';
  if (!id || !title || !parseMemoryDate(date)) return null;
  return {
    id,
    title,
    date,
    recurring: obj.recurring !== false,
    note: typeof obj.note === 'string' && obj.note.trim() ? obj.note.trim().slice(0, 220) : undefined,
    accent: normalizeAccent(obj.accent),
    pinned: Boolean(obj.pinned),
  };
}

export function normalizeAnniversaryConfig(
  raw: (Partial<AnniversaryConfig> & { milestonesJson?: string }) | null | undefined
): AnniversaryConfig {
  if (!raw || typeof raw !== 'object') return getDefaultAnniversaryConfig();

  let list: unknown[] = [];
  if (Array.isArray(raw.milestones)) {
    list = raw.milestones;
  } else if (typeof raw.milestonesJson === 'string') {
    try {
      const parsed = JSON.parse(raw.milestonesJson);
      if (Array.isArray(parsed)) list = parsed;
    } catch {
      list = [];
    }
  }

  const normalizedList: AnniversaryMilestone[] = [];
  const seen = new Set<string>();
  for (const item of list) {
    const clean = normalizeAnniversaryMilestone(item);
    if (!clean || seen.has(clean.id)) continue;
    seen.add(clean.id);
    normalizedList.push(clean);
    if (normalizedList.length >= MAX_ANNIVERSARY_MILESTONES) break;
  }

  return {
    enabled: raw.enabled !== false,
    coupleLabel:
      typeof raw.coupleLabel === 'string' && raw.coupleLabel.trim()
        ? raw.coupleLabel.trim().slice(0, 80)
        : 'Jamaica & Junnel',
    milestones: normalizedList,
    updatedAtMs:
      typeof raw.updatedAtMs === 'number' && Number.isFinite(raw.updatedAtMs)
        ? raw.updatedAtMs
        : Date.now(),
  };
}

export function validateAnniversaryMilestone(draft: {
  title: string;
  date: string;
  note?: string;
}): string | null {
  if (!draft.title.trim()) return 'Enter a title for this milestone.';
  if (draft.title.trim().length > 80) return 'Keep the title under 80 characters.';
  if (!parseMemoryDate(draft.date)) return 'Choose a valid milestone date.';
  if (draft.note && draft.note.length > 220) return 'Keep the note under 220 characters.';
  return null;
}

function buildLocalDate(year: number, month: number, day: number): Date {
  const maxDay = new Date(year, month, 0).getDate();
  return new Date(year, month - 1, Math.min(day, maxDay), 0, 0, 0, 0);
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatMilestoneDate(dateIso: string): string {
  const parsed = parseMemoryDate(dateIso);
  if (!parsed) return dateIso;
  return `${MONTH_FULL_NAMES[parsed.month - 1]} ${parsed.day}, ${parsed.year}`;
}

export function computeMilestoneCountdown(
  milestone: Pick<AnniversaryMilestone, 'date' | 'recurring'>,
  now: Date = new Date()
): AnniversaryCountdownParts {
  const parsed = parseMemoryDate(milestone.date);
  if (!parsed) {
    return {
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      totalMsRemaining: 0,
      isToday: false,
      isPast: true,
      yearsCompleted: 0,
      nextDateIso: milestone.date,
    };
  }

  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  let target = buildLocalDate(parsed.year, parsed.month, parsed.day);
  let isToday = false;
  let isPast = false;

  if (milestone.recurring) {
    let occurrence = buildLocalDate(now.getFullYear(), parsed.month, parsed.day);
    if (occurrence.getTime() === todayStart.getTime()) {
      isToday = true;
      target = occurrence;
    } else if (occurrence.getTime() < todayStart.getTime()) {
      occurrence = buildLocalDate(now.getFullYear() + 1, parsed.month, parsed.day);
      target = occurrence;
    } else {
      target = occurrence;
    }
  } else {
    if (target.getTime() === todayStart.getTime()) {
      isToday = true;
    } else if (target.getTime() < todayStart.getTime()) {
      isPast = true;
    }
  }

  const diffMs = Math.max(0, target.getTime() - now.getTime());
  const totalSec = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;

  const rawYears = target.getFullYear() - parsed.year;
  const yearsCompleted = Math.max(0, rawYears);

  return {
    days,
    hours,
    minutes,
    seconds,
    totalMsRemaining: diffMs,
    isToday,
    isPast,
    yearsCompleted,
    nextDateIso: toIsoDate(target),
  };
}

export function selectFeaturedMilestone(
  milestones: ReadonlyArray<AnniversaryMilestone>,
  now: Date = new Date()
): { milestone: AnniversaryMilestone; parts: AnniversaryCountdownParts } | null {
  if (!milestones.length) return null;
  const scored = milestones.map((milestone) => ({
    milestone,
    parts: computeMilestoneCountdown(milestone, now),
  }));

  // 1. Pinned milestone wins if it isn't permanently past
  const pinned = scored.find((s) => s.milestone.pinned && !s.parts.isPast);
  if (pinned) return pinned;

  // 2. Any milestone happening today
  const todayHit = scored.find((s) => s.parts.isToday);
  if (todayHit) return todayHit;

  // 3. Nearest upcoming milestone
  const upcoming = scored
    .filter((s) => !s.parts.isPast)
    .sort((a, b) => a.parts.totalMsRemaining - b.parts.totalMsRemaining);
  if (upcoming.length > 0) return upcoming[0];

  // 4. Fallback to first milestone even if past
  return scored[0];
}

export function sortMilestonesByUpcoming(
  milestones: ReadonlyArray<AnniversaryMilestone>,
  now: Date = new Date()
): Array<{ milestone: AnniversaryMilestone; parts: AnniversaryCountdownParts }> {
  return milestones
    .map((milestone) => ({
      milestone,
      parts: computeMilestoneCountdown(milestone, now),
    }))
    .sort((a, b) => {
      if (a.milestone.pinned !== b.milestone.pinned) return a.milestone.pinned ? -1 : 1;
      if (a.parts.isToday !== b.parts.isToday) return a.parts.isToday ? -1 : 1;
      if (a.parts.isPast !== b.parts.isPast) return a.parts.isPast ? 1 : -1;
      return a.parts.totalMsRemaining - b.parts.totalMsRemaining;
    });
}

export function formatCompactCountdown(parts: AnniversaryCountdownParts): string {
  if (parts.isToday) return 'Today!';
  if (parts.isPast) return 'Milestone passed';
  const hh = String(parts.hours).padStart(2, '0');
  const mm = String(parts.minutes).padStart(2, '0');
  if (parts.days > 0) return `${parts.days}d ${hh}h ${mm}m`;
  const ss = String(parts.seconds).padStart(2, '0');
  return `${hh}h ${mm}m ${ss}s`;
}

export function formatShortCountdown(parts: AnniversaryCountdownParts): string {
  if (parts.isToday) return 'Today!';
  if (parts.isPast) return 'Past';
  if (parts.days > 0) return `${parts.days}d ${parts.hours}h`;
  return `${parts.hours}h ${parts.minutes}m`;
}

export function canEditPublicAnniversaries(isAuthorizedAdmin: boolean | null | undefined): boolean {
  return Boolean(isAuthorizedAdmin);
}

export function formatYearsMilestoneLabel(yearsCompleted: number): string {
  if (yearsCompleted <= 0) return 'Upcoming milestone';
  return yearsCompleted === 1 ? '1st anniversary' : `${yearsCompleted}${ordinalSuffix(yearsCompleted)} anniversary`;
}

function ordinalSuffix(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return 'th';
  switch (n % 10) {
    case 1:
      return 'st';
    case 2:
      return 'nd';
    case 3:
      return 'rd';
    default:
      return 'th';
  }
}
