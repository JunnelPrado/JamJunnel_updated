import type { PersonalAnniversary } from '../types';
import { parseMemoryDate } from './timeMachine';

/**
 * Strictly isolated personal anniversary countdown helpers for signed-in non-admin users.
 * Uses its own per-UID storage namespace and never reads or writes Jamaica & Junnel's
 * public anniversary milestones.
 */

export const MAX_PERSONAL_ANNIVERSARIES = 15;

export function getPersonalAnniversaryStorageKey(userUid: string): string {
  const safeUid = (userUid || 'anon').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return `personal_anniversaries_${safeUid}_v1`;
}

export function loadPersonalAnniversaries(userUid: string | null | undefined): PersonalAnniversary[] {
  if (!userUid) return [];
  try {
    const raw = localStorage.getItem(getPersonalAnniversaryStorageKey(userUid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => normalizePersonalAnniversary(item))
      .filter((x): x is PersonalAnniversary => Boolean(x))
      .slice(0, MAX_PERSONAL_ANNIVERSARIES);
  } catch {
    return [];
  }
}

export function savePersonalAnniversaries(
  userUid: string | null | undefined,
  list: ReadonlyArray<PersonalAnniversary>
): void {
  if (!userUid) return;
  try {
    const clean = list.slice(0, MAX_PERSONAL_ANNIVERSARIES);
    localStorage.setItem(getPersonalAnniversaryStorageKey(userUid), JSON.stringify(clean));
  } catch {
    // ignore storage quota errors
  }
}

export function normalizePersonalAnniversary(raw: unknown): PersonalAnniversary | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<PersonalAnniversary>;
  const id = typeof obj.id === 'string' ? obj.id.trim().slice(0, 80) : '';
  const title = typeof obj.title === 'string' ? obj.title.trim().slice(0, 80) : '';
  const date = typeof obj.date === 'string' ? obj.date.trim() : '';
  if (!id || !title || !parseMemoryDate(date)) return null;
  return {
    id,
    title,
    date,
    recurring: obj.recurring !== false,
    note: typeof obj.note === 'string' && obj.note.trim() ? obj.note.trim().slice(0, 180) : undefined,
    pinned: Boolean(obj.pinned),
    createdAtMs:
      typeof obj.createdAtMs === 'number' && Number.isFinite(obj.createdAtMs)
        ? obj.createdAtMs
        : Date.now(),
  };
}

export interface PersonalCountdownResult {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  isToday: boolean;
  isPast: boolean;
  totalMsRemaining: number;
}

export function computePersonalCountdown(
  item: Pick<PersonalAnniversary, 'date' | 'recurring'>,
  now: Date = new Date()
): PersonalCountdownResult {
  const parsed = parseMemoryDate(item.date);
  if (!parsed) {
    return {
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      isToday: false,
      isPast: true,
      totalMsRemaining: 0,
    };
  }
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const mkDate = (y: number) => {
    const maxDay = new Date(y, parsed.month, 0).getDate();
    return new Date(y, parsed.month - 1, Math.min(parsed.day, maxDay), 0, 0, 0, 0);
  };

  let target = mkDate(parsed.year);
  let isToday = false;
  let isPast = false;

  if (item.recurring) {
    const thisYear = mkDate(now.getFullYear());
    if (thisYear.getTime() === todayStart.getTime()) {
      isToday = true;
      target = thisYear;
    } else if (thisYear.getTime() < todayStart.getTime()) {
      target = mkDate(now.getFullYear() + 1);
    } else {
      target = thisYear;
    }
  } else if (target.getTime() === todayStart.getTime()) {
    isToday = true;
  } else if (target.getTime() < todayStart.getTime()) {
    isPast = true;
  }

  const diffMs = Math.max(0, target.getTime() - now.getTime());
  const totalSec = Math.floor(diffMs / 1000);
  return {
    days: Math.floor(totalSec / 86400),
    hours: Math.floor((totalSec % 86400) / 3600),
    minutes: Math.floor((totalSec % 3600) / 60),
    seconds: totalSec % 60,
    isToday,
    isPast,
    totalMsRemaining: diffMs,
  };
}

export function selectPersonalFeatured(
  list: ReadonlyArray<PersonalAnniversary>,
  now: Date = new Date()
): { item: PersonalAnniversary; countdown: PersonalCountdownResult } | null {
  if (!list.length) return null;
  const enriched = list.map((item) => ({
    item,
    countdown: computePersonalCountdown(item, now),
  }));
  const pinned = enriched.find((e) => e.item.pinned && !e.countdown.isPast);
  if (pinned) return pinned;
  const today = enriched.find((e) => e.countdown.isToday);
  if (today) return today;
  const upcoming = enriched
    .filter((e) => !e.countdown.isPast)
    .sort((a, b) => a.countdown.totalMsRemaining - b.countdown.totalMsRemaining);
  return upcoming[0] || enriched[0];
}

export function formatPersonalCompact(countdown: PersonalCountdownResult): string {
  if (countdown.isToday) return 'Today!';
  if (countdown.isPast) return 'Past';
  const hh = String(countdown.hours).padStart(2, '0');
  const mm = String(countdown.minutes).padStart(2, '0');
  if (countdown.days > 0) return `${countdown.days}d ${hh}h`;
  return `${hh}h ${mm}m`;
}
