import type { Memory, WidgetConfig } from '../types.ts';

export interface ParsedCalendarDate {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
  mmdd: string; // e.g. '12-30'
  iso: string; // e.g. '2026-12-30'
}

export interface TimeMachineMonthBucket {
  month: number; // 1..12
  label: string; // e.g. 'Jan'
  fullLabel: string; // e.g. 'January'
  count: number;
  photoCount: number;
  videoCount: number;
  favoriteCount: number;
  memories: Memory[];
}

export interface TimeMachineYearGroup {
  year: number;
  count: number;
  photoCount: number;
  videoCount: number;
  favoriteCount: number;
  totalBytes: number;
  coverMemory: Memory | null;
  months: TimeMachineMonthBucket[];
  memories: Memory[];
  daysMap: Record<string, Memory[]>; // keyed by 'MM-DD'
}

export interface AnniversaryGroup {
  year: number;
  yearsAgo: number;
  label: string;
  mmdd: string;
  memories: Memory[];
}

export interface UpcomingAnniversary {
  memory: Memory;
  originalYear: number;
  yearsAgo: number;
  nextDateIso: string;
  mmdd: string;
  daysAway: number;
  label: string;
}

export interface TimeMachineSnapshot {
  referenceDate: ParsedCalendarDate;
  years: TimeMachineYearGroup[];
  onThisDay: AnniversaryGroup[];
  todayMemories: Memory[];
  sameMonthOtherYears: AnniversaryGroup[];
  upcomingAnniversaries: UpcomingAnniversary[];
  totalMemories: number;
  totalActiveDays: number;
  earliestYear: number | null;
  latestYear: number | null;
  spanLabel: string;
}

export interface CalendarGridCell {
  day: number | null;
  mmdd: string;
  dateIso: string;
}

export const MONTH_SHORT_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export const MONTH_FULL_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function getLocalDateIso(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

export function parseMemoryDate(dateStr: string | undefined | null): ParsedCalendarDate | null {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const match = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!Number.isInteger(year) || year < 1900 || year > 2200) return null;
  if (!Number.isInteger(month) || month < 1 || month > 12) return null;
  const maxDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (!Number.isInteger(day) || day < 1 || day > maxDay) return null;
  const mmdd = `${pad2(month)}-${pad2(day)}`;
  return {
    year,
    month,
    day,
    mmdd,
    iso: `${year}-${mmdd}`,
  };
}

export function formatCalendarDayLabel(dateIso: string): string {
  const parsed = parseMemoryDate(dateIso);
  if (!parsed) return dateIso;
  return `${MONTH_SHORT_NAMES[parsed.month - 1]} ${parsed.day}, ${parsed.year}`;
}

export function formatAnniversaryLabel(yearsAgo: number, daysAway = 0): string {
  if (daysAway === 0) {
    if (yearsAgo <= 0) return 'Today';
    return yearsAgo === 1 ? '1 year ago today' : `${yearsAgo} years ago today`;
  }
  if (daysAway === 1) return 'Tomorrow';
  return `In ${daysAway} days`;
}

function pickYearCover(memories: Memory[]): Memory | null {
  if (memories.length === 0) return null;
  const score = (m: Memory) => {
    let s = 0;
    if (m.mediaType === 'photo') s += 100;
    if (m.isFavorite) s += 30;
    if (m.width && m.height && m.width >= m.height) s += 10;
    return s;
  };
  return [...memories].sort((a, b) => score(b) - score(a) || b.createdAtMs - a.createdAtMs)[0] || null;
}

function daysBetweenUtc(from: ParsedCalendarDate, toYear: number, toMonth: number, toDay: number): number {
  const a = Date.UTC(from.year, from.month - 1, from.day);
  const b = Date.UTC(toYear, toMonth - 1, toDay);
  return Math.round((b - a) / 86_400_000);
}

function resolveOccurrenceInYear(month: number, day: number, targetYear: number): { month: number; day: number } {
  const maxDay = new Date(Date.UTC(targetYear, month, 0)).getUTCDate();
  return { month, day: Math.min(day, maxDay) };
}

export function getMonthCalendarGrid(year: number, month: number): CalendarGridCell[] {
  const clampedMonth = Math.min(12, Math.max(1, month));
  const firstWeekday = new Date(Date.UTC(year, clampedMonth - 1, 1)).getUTCDay(); // 0=Sun..6=Sat
  const daysInMonth = new Date(Date.UTC(year, clampedMonth, 0)).getUTCDate();
  const cells: CalendarGridCell[] = [];

  for (let i = 0; i < firstWeekday; i += 1) {
    cells.push({ day: null, mmdd: '', dateIso: '' });
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    const mmdd = `${pad2(clampedMonth)}-${pad2(day)}`;
    cells.push({ day, mmdd, dateIso: `${year}-${mmdd}` });
  }
  while (cells.length % 7 !== 0) {
    cells.push({ day: null, mmdd: '', dateIso: '' });
  }
  return cells;
}

export function buildTimeMachineSnapshot(
  memories: Memory[],
  referenceDateIso: string = getLocalDateIso()
): TimeMachineSnapshot {
  const referenceDate =
    parseMemoryDate(referenceDateIso) ||
    parseMemoryDate(getLocalDateIso()) || {
      year: 2026,
      month: 12,
      day: 30,
      mmdd: '12-30',
      iso: '2026-12-30',
    };

  const yearBuckets = new Map<number, Memory[]>();
  const activeDaySet = new Set<string>();
  const onThisDayMap = new Map<number, Memory[]>();
  const todayMemories: Memory[] = [];
  const sameMonthMap = new Map<number, Memory[]>();
  const upcomingCandidates: UpcomingAnniversary[] = [];

  for (const memory of memories) {
    const parsed = parseMemoryDate(memory.capturedAt);
    if (!parsed) continue;

    activeDaySet.add(parsed.iso);
    const list = yearBuckets.get(parsed.year) || [];
    list.push(memory);
    yearBuckets.set(parsed.year, list);

    if (parsed.mmdd === referenceDate.mmdd) {
      if (parsed.year < referenceDate.year) {
        const yList = onThisDayMap.get(parsed.year) || [];
        yList.push(memory);
        onThisDayMap.set(parsed.year, yList);
      } else if (parsed.year === referenceDate.year) {
        todayMemories.push(memory);
      }
    }

    if (parsed.month === referenceDate.month && parsed.year < referenceDate.year) {
      const mList = sameMonthMap.get(parsed.year) || [];
      mList.push(memory);
      sameMonthMap.set(parsed.year, mList);
    }

    // Upcoming anniversaries within the next 1..30 days (prior years only)
    if (parsed.year < referenceDate.year) {
      let targetYear = referenceDate.year;
      let occ = resolveOccurrenceInYear(parsed.month, parsed.day, targetYear);
      let diff = daysBetweenUtc(referenceDate, targetYear, occ.month, occ.day);
      if (diff < 0) {
        targetYear = referenceDate.year + 1;
        occ = resolveOccurrenceInYear(parsed.month, parsed.day, targetYear);
        diff = daysBetweenUtc(referenceDate, targetYear, occ.month, occ.day);
      }
      if (diff >= 1 && diff <= 30) {
        const yearsAgo = targetYear - parsed.year;
        upcomingCandidates.push({
          memory,
          originalYear: parsed.year,
          yearsAgo,
          nextDateIso: `${targetYear}-${pad2(occ.month)}-${pad2(occ.day)}`,
          mmdd: `${pad2(occ.month)}-${pad2(occ.day)}`,
          daysAway: diff,
          label: formatAnniversaryLabel(yearsAgo, diff),
        });
      }
    }
  }

  const sortedYears = [...yearBuckets.keys()].sort((a, b) => b - a);
  const years: TimeMachineYearGroup[] = sortedYears.map((year) => {
    const groupMemories = [...(yearBuckets.get(year) || [])].sort(
      (a, b) => b.capturedAt.localeCompare(a.capturedAt) || b.createdAtMs - a.createdAtMs
    );
    const months: TimeMachineMonthBucket[] = MONTH_SHORT_NAMES.map((label, idx) => ({
      month: idx + 1,
      label,
      fullLabel: MONTH_FULL_NAMES[idx],
      count: 0,
      photoCount: 0,
      videoCount: 0,
      favoriteCount: 0,
      memories: [],
    }));
    const daysMap: Record<string, Memory[]> = {};

    let photoCount = 0;
    let videoCount = 0;
    let favoriteCount = 0;
    let totalBytes = 0;

    for (const mem of groupMemories) {
      const parsed = parseMemoryDate(mem.capturedAt);
      if (!parsed) continue;
      const bucket = months[parsed.month - 1];
      bucket.count += 1;
      bucket.memories.push(mem);
      if (mem.mediaType === 'video') {
        bucket.videoCount += 1;
        videoCount += 1;
      } else {
        bucket.photoCount += 1;
        photoCount += 1;
      }
      if (mem.isFavorite) {
        bucket.favoriteCount += 1;
        favoriteCount += 1;
      }
      totalBytes += mem.sizeBytes || 0;
      if (!daysMap[parsed.mmdd]) daysMap[parsed.mmdd] = [];
      daysMap[parsed.mmdd].push(mem);
    }

    return {
      year,
      count: groupMemories.length,
      photoCount,
      videoCount,
      favoriteCount,
      totalBytes,
      coverMemory: pickYearCover(groupMemories),
      months,
      memories: groupMemories,
      daysMap,
    };
  });

  const onThisDay: AnniversaryGroup[] = [...onThisDayMap.keys()]
    .sort((a, b) => b - a)
    .map((year) => {
      const yearsAgo = referenceDate.year - year;
      return {
        year,
        yearsAgo,
        label: formatAnniversaryLabel(yearsAgo, 0),
        mmdd: referenceDate.mmdd,
        memories: onThisDayMap.get(year) || [],
      };
    });

  const sameMonthOtherYears: AnniversaryGroup[] = [...sameMonthMap.keys()]
    .sort((a, b) => b - a)
    .map((year) => {
      const yearsAgo = referenceDate.year - year;
      return {
        year,
        yearsAgo,
        label: `${MONTH_FULL_NAMES[referenceDate.month - 1]} ${year} (${yearsAgo === 1 ? '1 yr ago' : `${yearsAgo} yrs ago`})`,
        mmdd: `${pad2(referenceDate.month)}-01`,
        memories: (sameMonthMap.get(year) || []).sort((a, b) => b.capturedAt.localeCompare(a.capturedAt)),
      };
    });

  upcomingCandidates.sort((a, b) => a.daysAway - b.daysAway || a.originalYear - b.originalYear);

  const earliestYear = sortedYears.length > 0 ? sortedYears[sortedYears.length - 1] : null;
  const latestYear = sortedYears.length > 0 ? sortedYears[0] : null;
  const spanLabel =
    earliestYear === null
      ? 'No dated memories'
      : earliestYear === latestYear
      ? String(earliestYear)
      : `${earliestYear} – ${latestYear}`;

  return {
    referenceDate,
    years,
    onThisDay,
    todayMemories: todayMemories.sort((a, b) => b.createdAtMs - a.createdAtMs),
    sameMonthOtherYears,
    upcomingAnniversaries: upcomingCandidates.slice(0, 12),
    totalMemories: memories.filter((m) => parseMemoryDate(m.capturedAt) !== null).length,
    totalActiveDays: activeDaySet.size,
    earliestYear,
    latestYear,
    spanLabel,
  };
}

export function mergeDefaultWidgets(stored: WidgetConfig[], defaults: WidgetConfig[]): WidgetConfig[] {
  if (!Array.isArray(stored) || stored.length === 0) return defaults;
  const existingIds = new Set(stored.map((w) => w.id));
  const existingTypes = new Set(stored.map((w) => w.type));
  const missing = defaults.filter((d) => !existingIds.has(d.id) && !existingTypes.has(d.type));
  if (missing.length === 0) return stored;

  const ordered = [...stored].sort((a, b) => a.order - b.order);
  const next = [...ordered];
  for (const widget of missing) {
    const insertAt = Math.min(next.length, Math.max(0, widget.order));
    next.splice(insertAt, 0, widget);
  }
  return next.map((w, idx) => ({ ...w, order: idx }));
}

export type TimeMachineMediaFilter = 'all' | 'photo' | 'video' | 'favorites';

export function filterTimeMachineMemories(
  memories: Memory[],
  filter: TimeMachineMediaFilter
): Memory[] {
  if (filter === 'photo') return memories.filter((m) => m.mediaType === 'photo');
  if (filter === 'video') return memories.filter((m) => m.mediaType === 'video');
  if (filter === 'favorites') return memories.filter((m) => Boolean(m.isFavorite));
  return memories;
}

export function getTimeMachineFilterCounts(
  memories: Memory[]
): Record<TimeMachineMediaFilter, number> {
  let photo = 0;
  let video = 0;
  let favorites = 0;
  let all = 0;

  for (const m of memories) {
    if (!parseMemoryDate(m.capturedAt)) continue;
    all += 1;
    if (m.mediaType === 'video') video += 1;
    else photo += 1;
    if (m.isFavorite) favorites += 1;
  }

  return { all, photo, video, favorites };
}
