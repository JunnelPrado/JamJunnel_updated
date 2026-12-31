import type { Memory } from '../types';
import { getLocalDateIso, MONTH_FULL_NAMES, parseMemoryDate } from './timeMachine';

/**
 * Separate, isolated Time Machine logic for signed-in non-admin users.
 * Operates exclusively on the signed-in user's own private memories, strips
 * location metadata, and never references Jamaica & Junnel's public archive.
 */

export interface PersonalYearBucket {
  year: number;
  total: number;
  photos: number;
  videos: number;
  months: Array<{ month: number; label: string; memories: Memory[] }>;
}

export interface PersonalTimeMachineSnapshot {
  totalDated: number;
  onThisDay: Array<{ memory: Memory; yearsAgo: number }>;
  yearBuckets: PersonalYearBucket[];
  years: number[];
}

export function stripMemoryLocation(memory: Memory): Memory {
  if (!memory.location) return memory;
  return { ...memory, location: '' };
}

export function buildPersonalTimeMachineSnapshot(
  privateMemories: ReadonlyArray<Memory>,
  todayIso: string = getLocalDateIso()
): PersonalTimeMachineSnapshot {
  const today = parseMemoryDate(todayIso);
  const byYear = new Map<number, Map<number, Memory[]>>();
  const onThisDay: Array<{ memory: Memory; yearsAgo: number }> = [];
  let totalDated = 0;

  for (const raw of privateMemories) {
    const parsed = parseMemoryDate(raw.capturedAt);
    if (!parsed) continue;
    const sanitized = stripMemoryLocation(raw);
    totalDated += 1;

    if (today && parsed.month === today.month && parsed.day === today.day && parsed.year < today.year) {
      onThisDay.push({ memory: sanitized, yearsAgo: today.year - parsed.year });
    }

    let monthMap = byYear.get(parsed.year);
    if (!monthMap) {
      monthMap = new Map<number, Memory[]>();
      byYear.set(parsed.year, monthMap);
    }
    const existing = monthMap.get(parsed.month) || [];
    existing.push(sanitized);
    monthMap.set(parsed.month, existing);
  }

  onThisDay.sort((a, b) => a.yearsAgo - b.yearsAgo);

  const years = Array.from(byYear.keys()).sort((a, b) => b - a);
  const yearBuckets: PersonalYearBucket[] = years.map((year) => {
    const monthMap = byYear.get(year)!;
    const monthNums = Array.from(monthMap.keys()).sort((a, b) => b - a);
    let total = 0;
    let photos = 0;
    let videos = 0;

    const months = monthNums.map((m) => {
      const list = (monthMap.get(m) || []).sort((a, b) =>
        b.capturedAt.localeCompare(a.capturedAt)
      );
      total += list.length;
      for (const item of list) {
        if (item.mediaType === 'video') videos += 1;
        else photos += 1;
      }
      return {
        month: m,
        label: MONTH_FULL_NAMES[m - 1] || `Month ${m}`,
        memories: list,
      };
    });

    return { year, total, photos, videos, months };
  });

  return { totalDated, onThisDay, yearBuckets, years };
}

export function shouldHideLocationAndCapsules(options: {
  isAuthorizedAdmin: boolean;
  isSignedInMember: boolean;
}): boolean {
  return options.isSignedInMember && !options.isAuthorizedAdmin;
}
