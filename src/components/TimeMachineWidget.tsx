import { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Film,
  Image as ImageIcon,
  Layers,
  Sparkles,
  Star,
} from 'lucide-react';
import type { Memory } from '../types';
import {
  MONTH_FULL_NAMES,
  MONTH_SHORT_NAMES,
  buildTimeMachineSnapshot,
  filterTimeMachineMemories,
  formatCalendarDayLabel,
  getMonthCalendarGrid,
  getTimeMachineFilterCounts,
  parseMemoryDate,
  type TimeMachineMediaFilter,
} from '../utils/timeMachine';
import { formatBytes } from '../utils/archive';
import { MemoryMedia } from './MemoryMedia';

interface TimeMachineWidgetProps {
  memories: Memory[];
  onOpenMemory: (memory: Memory) => void;
  compact?: boolean;
  resolvePrivateVaultUid?: (memory: Memory) => string | null;
}

type TimeMachineTab = 'years' | 'calendar' | 'anniversaries';
type SlideDirection = 'right' | 'left';

const TAB_ORDER: readonly TimeMachineTab[] = ['years', 'calendar', 'anniversaries'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export function TimeMachineWidget({
  memories,
  onOpenMemory,
  compact = false,
  resolvePrivateVaultUid,
}: TimeMachineWidgetProps) {
  const [mediaFilter, setMediaFilter] = useState<TimeMachineMediaFilter>('all');

  const filterCounts = useMemo(() => getTimeMachineFilterCounts(memories), [memories]);
  const filteredMemories = useMemo(
    () => filterTimeMachineMemories(memories, mediaFilter),
    [memories, mediaFilter]
  );
  const snapshot = useMemo(
    () => buildTimeMachineSnapshot(filteredMemories),
    [filteredMemories]
  );

  const [tab, setTab] = useState<TimeMachineTab>('years');
  const [tabDir, setTabDir] = useState<SlideDirection>('right');
  const [selectedYear, setSelectedYear] = useState<number>(
    () => snapshot.latestYear ?? snapshot.referenceDate.year
  );
  const [yearDir, setYearDir] = useState<SlideDirection | null>(null);
  const [calYear, setCalYear] = useState<number>(
    () => snapshot.latestYear ?? snapshot.referenceDate.year
  );
  const [calMonth, setCalMonth] = useState<number>(() => {
    const newest = snapshot.years[0];
    if (!newest) return snapshot.referenceDate.month;
    const latestMonth = [...newest.months].reverse().find((m) => m.count > 0);
    return latestMonth?.month ?? snapshot.referenceDate.month;
  });
  const [monthDir, setMonthDir] = useState<SlideDirection | null>(null);
  const [selectedDayIso, setSelectedDayIso] = useState<string>('');
  const [hasInteracted, setHasInteracted] = useState(false);

  const switchTab = (next: TimeMachineTab) => {
    if (next === tab) return;
    const fromIdx = TAB_ORDER.indexOf(tab);
    const toIdx = TAB_ORDER.indexOf(next);
    setTabDir(toIdx >= fromIdx ? 'right' : 'left');
    setYearDir(null);
    setMonthDir(null);
    setHasInteracted(true);
    setTab(next);
  };

  const selectYear = (nextYear: number) => {
    if (nextYear === selectedYear) return;
    // Years rail is newest -> oldest (left -> right)
    setYearDir(nextYear < selectedYear ? 'right' : 'left');
    setHasInteracted(true);
    setSelectedYear(nextYear);
  };

  // Keep selectedYear valid when memories load or change
  useEffect(() => {
    if (snapshot.years.length === 0) return;
    if (!snapshot.years.some((y) => y.year === selectedYear)) {
      const latest = snapshot.years[0];
      setSelectedYear(latest.year);
      setCalYear(latest.year);
      const latestMonth = [...latest.months].reverse().find((m) => m.count > 0);
      if (latestMonth) setCalMonth(latestMonth.month);
    }
  }, [snapshot.years, selectedYear]);

  const activeYearGroup = useMemo(
    () => snapshot.years.find((y) => y.year === selectedYear) || snapshot.years[0] || null,
    [snapshot.years, selectedYear]
  );

  const calYearGroup = useMemo(
    () => snapshot.years.find((y) => y.year === calYear) || null,
    [snapshot.years, calYear]
  );

  const calendarGrid = useMemo(
    () => getMonthCalendarGrid(calYear, calMonth),
    [calYear, calMonth]
  );

  // Build map of MM-DD -> prior/other year memories for anniversary markers on calendar
  const anniversaryMmddSet = useMemo(() => {
    const set = new Set<string>();
    const byMmdd = new Map<string, Set<number>>();
    for (const mem of filteredMemories) {
      const p = parseMemoryDate(mem.capturedAt);
      if (!p) continue;
      if (!byMmdd.has(p.mmdd)) byMmdd.set(p.mmdd, new Set());
      byMmdd.get(p.mmdd)!.add(p.year);
    }
    for (const [mmdd, yearsSet] of byMmdd.entries()) {
      if (yearsSet.size >= 2) set.add(mmdd);
    }
    set.add(snapshot.referenceDate.mmdd);
    return set;
  }, [filteredMemories, snapshot.referenceDate.mmdd]);

  const activeCalendarMonthMemories = useMemo(() => {
    if (!calYearGroup) return [];
    return calYearGroup.months[calMonth - 1]?.memories || [];
  }, [calYearGroup, calMonth]);

  const selectedDayMemories = useMemo(() => {
    if (!selectedDayIso) return activeCalendarMonthMemories;
    const p = parseMemoryDate(selectedDayIso);
    if (!p || p.year !== calYear || p.month !== calMonth) {
      return activeCalendarMonthMemories;
    }
    return calYearGroup?.daysMap[p.mmdd] || [];
  }, [selectedDayIso, calYear, calMonth, calYearGroup, activeCalendarMonthMemories]);

  const jumpToMonthCalendar = (year: number, month: number) => {
    setCalYear(year);
    setCalMonth(month);
    const group = snapshot.years.find((y) => y.year === year);
    const monthBucket = group?.months[month - 1];
    if (monthBucket && monthBucket.memories.length > 0) {
      setSelectedDayIso(monthBucket.memories[0].capturedAt);
    } else {
      setSelectedDayIso('');
    }
    setTabDir('right');
    setMonthDir(year * 12 + month >= calYear * 12 + calMonth ? 'right' : 'left');
    setHasInteracted(true);
    setTab('calendar');
  };

  const stepCalendarMonth = (delta: number) => {
    const d = new Date(Date.UTC(calYear, calMonth - 1 + delta, 1));
    const nextYear = d.getUTCFullYear();
    const nextMonth = d.getUTCMonth() + 1;
    setMonthDir(delta >= 0 ? 'right' : 'left');
    setHasInteracted(true);
    setCalYear(nextYear);
    setCalMonth(nextMonth);
    setSelectedDayIso('');
  };

  const anniversaryCount =
    snapshot.onThisDay.reduce((sum, g) => sum + g.memories.length, 0) +
    snapshot.upcomingAnniversaries.length;

  const filterPills: ReadonlyArray<{
    key: TimeMachineMediaFilter;
    label: string;
    count: number;
    icon: typeof Layers;
  }> = [
    { key: 'all', label: 'All', count: filterCounts.all, icon: Layers },
    { key: 'photo', label: 'Photos', count: filterCounts.photo, icon: ImageIcon },
    { key: 'video', label: 'Videos', count: filterCounts.video, icon: Film },
    { key: 'favorites', label: 'Starred', count: filterCounts.favorites, icon: Star },
  ];

  const handleSelectFilter = (next: TimeMachineMediaFilter) => {
    if (next === mediaFilter) return;
    setMediaFilter(next);
    setSelectedDayIso('');
    setHasInteracted(true);
  };

  if (filterCounts.all === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 py-10 px-4 text-center dark:border-slate-800">
        <Calendar className="h-7 w-7 text-slate-400" />
        <h3 className="mt-2.5 text-sm font-medium text-slate-900 dark:text-slate-100">
          No dated memories yet
        </h3>
        <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
          Upload photos or videos with capture dates to unlock year-by-year exploration and anniversary reminders.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Quick-Filter Bar */}
      <div
        role="group"
        aria-label="Filter Time Machine by media type"
        className="flex flex-wrap items-center gap-2 pb-0.5"
      >
        {filterPills.map((pill) => {
          const Icon = pill.icon;
          const active = mediaFilter === pill.key;
          const isFav = pill.key === 'favorites';
          return (
            <button
              key={pill.key}
              type="button"
              aria-pressed={active}
              onClick={() => handleSelectFilter(pill.key)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-all duration-200 whitespace-nowrap ${
                active
                  ? isFav
                    ? 'border-amber-500 bg-amber-500 text-white shadow-sm dark:border-amber-400 dark:bg-amber-500 dark:text-slate-950'
                    : 'border-[#1E40AF] bg-[#1E40AF] text-white shadow-sm dark:border-[#60A5FA] dark:bg-[#2563EB]'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-300 dark:hover:border-slate-700 dark:hover:text-slate-100'
              }`}
            >
              <Icon
                className={`h-3.5 w-3.5 shrink-0 ${
                  isFav && !active
                    ? 'text-amber-500 dark:text-amber-400'
                    : isFav && active
                    ? 'fill-current'
                    : ''
                }`}
              />
              <span>{pill.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] leading-none tabular-nums ${
                  active
                    ? 'bg-white/20 text-white dark:bg-slate-950/20'
                    : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                }`}
              >
                {pill.count}
              </span>
            </button>
          );
        })}
      </div>

      {snapshot.years.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 py-9 px-4 text-center dark:border-slate-800">
          {mediaFilter === 'favorites' ? (
            <Star className="h-6 w-6 text-amber-400" />
          ) : mediaFilter === 'video' ? (
            <Film className="h-6 w-6 text-slate-400" />
          ) : (
            <ImageIcon className="h-6 w-6 text-slate-400" />
          )}
          <p className="mt-2 text-sm font-medium text-slate-900 dark:text-slate-100">
            No {mediaFilter === 'favorites' ? 'starred favorites' : `${mediaFilter}s`} in this timeline yet
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Try switching filters or star your favorite memories to find them quickly here.
          </p>
          <button
            type="button"
            onClick={() => handleSelectFilter('all')}
            className="mt-3 rounded-lg bg-[#1E40AF] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#1E3A8A] dark:bg-[#2563EB]"
          >
            Show all ({filterCounts.all})
          </button>
        </div>
      ) : (
        <>
      {/* Top control strip: span summary + mode switcher */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
            <Clock className="h-3.5 w-3.5 text-[#1E40AF] dark:text-[#60A5FA]" />
            <span className="font-mono tabular-nums">{snapshot.spanLabel}</span>
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            {snapshot.years.length} {snapshot.years.length === 1 ? 'year' : 'years'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            {snapshot.totalActiveDays} active {snapshot.totalActiveDays === 1 ? 'day' : 'days'}
          </span>
        </div>

        <div
          role="tablist"
          aria-label="Time Machine view mode"
          className="inline-flex w-full sm:w-auto rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-800 dark:bg-slate-900/70"
        >
          {(
            [
              { key: 'years', label: 'Years' },
              { key: 'calendar', label: 'Calendar' },
              {
                key: 'anniversaries',
                label: anniversaryCount > 0 ? `Anniversaries (${anniversaryCount})` : 'Anniversaries',
              },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={tab === item.key}
              onClick={() => switchTab(item.key)}
              className={`flex-1 sm:flex-none rounded-md px-2.5 py-1 text-xs font-medium transition-all duration-200 whitespace-nowrap ${
                tab === item.key
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Slide-animated panel stage */}
      <div className="overflow-hidden">
      {/* MODE 1: YEARS */}
      {tab === 'years' && activeYearGroup && (
        <div
          key="tm-tab-years"
          className={`space-y-4 ${
            hasInteracted
              ? tabDir === 'right'
                ? 'animate-tm-slide-right'
                : 'animate-tm-slide-left'
              : ''
          }`}
        >
          {/* Interactive Year Scrubber Rail */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {snapshot.years.map((y) => {
              const isSelected = y.year === activeYearGroup.year;
              const isCurrentCalYear = y.year === snapshot.referenceDate.year;
              return (
                <button
                  key={y.year}
                  type="button"
                  onClick={() => selectYear(y.year)}
                  className={`group flex shrink-0 items-center gap-2 rounded-lg border px-3 py-2 text-left transition-all duration-200 ${
                    isSelected
                      ? 'border-[#1E40AF] bg-[#1E40AF]/5 text-slate-900 dark:border-[#60A5FA] dark:bg-[#60A5FA]/10 dark:text-slate-50'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <span className="font-mono text-sm font-semibold tabular-nums">{y.year}</span>
                  <span
                    className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] tabular-nums transition-colors ${
                      isSelected
                        ? 'bg-[#1E40AF] text-white dark:bg-[#2563EB]'
                        : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    {y.count}
                  </span>
                  {isCurrentCalYear && (
                    <span className="text-[10px] font-medium text-amber-600 dark:text-amber-400">
                      Now
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Year Summary + 12-Month Calendar Density Heatmap */}
          <div
            key={`tm-year-panel-${activeYearGroup.year}`}
            className={`space-y-4 ${
              yearDir === 'right'
                ? 'animate-tm-slide-right'
                : yearDir === 'left'
                ? 'animate-tm-slide-left'
                : ''
            }`}
          >
          <div className="rounded-xl border border-slate-200/90 bg-slate-50/60 p-3.5 sm:p-4 dark:border-slate-800 dark:bg-slate-900/40 space-y-3.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-2.5">
                <span className="font-[family-name:var(--font-display)] text-2xl font-semibold text-slate-900 dark:text-slate-50 tabular-nums">
                  {activeYearGroup.year}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {activeYearGroup.photoCount} photos · {activeYearGroup.videoCount} videos
                  {activeYearGroup.favoriteCount > 0 ? ` · ${activeYearGroup.favoriteCount} starred` : ''}
                </span>
              </div>
              <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                {formatBytes(activeYearGroup.totalBytes)}
              </span>
            </div>

            <div className="grid grid-cols-6 sm:grid-cols-12 gap-1.5">
              {activeYearGroup.months.map((m) => {
                const maxMonth = Math.max(1, ...activeYearGroup.months.map((x) => x.count));
                const intensity = m.count === 0 ? 0 : Math.max(0.24, m.count / maxMonth);
                const isThisMonth =
                  activeYearGroup.year === snapshot.referenceDate.year &&
                  m.month === snapshot.referenceDate.month;
                return (
                  <button
                    key={m.month}
                    type="button"
                    onClick={() => jumpToMonthCalendar(activeYearGroup.year, m.month)}
                    title={`${m.fullLabel} ${activeYearGroup.year}: ${m.count} ${m.count === 1 ? 'memory' : 'memories'}`}
                    className={`flex flex-col items-center gap-1 rounded-md border p-1.5 transition-colors hover:border-[#1E40AF] dark:hover:border-[#60A5FA] ${
                      isThisMonth
                        ? 'border-amber-400/80 dark:border-amber-500/60'
                        : 'border-slate-200/80 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex h-9 w-full items-end overflow-hidden rounded-sm bg-slate-200/70 dark:bg-slate-800">
                      {m.count > 0 && (
                        <div
                          className="w-full rounded-sm bg-[#1E40AF] transition-all dark:bg-[#60A5FA]"
                          style={{ height: `${Math.round(intensity * 100)}%` }}
                        />
                      )}
                    </div>
                    <span className="text-[10px] font-medium text-slate-600 dark:text-slate-400">
                      {m.label}
                    </span>
                    <span className="font-mono text-[10px] leading-none text-slate-400 dark:text-slate-500 tabular-nums">
                      {m.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Year Memories Strip */}
          <div
            className={`grid gap-3 ${
              compact ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'
            }`}
          >
            {activeYearGroup.memories.slice(0, compact ? 4 : 10).map((mem) => (
              <button
                key={mem.id}
                type="button"
                onClick={() => onOpenMemory(mem)}
                className="group flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white text-left transition-all hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/50 dark:hover:border-slate-700"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                  <MemoryMedia
                    memory={mem}
                    privateVaultUid={resolvePrivateVaultUid ? resolvePrivateVaultUid(mem) : null}
                    className="h-full w-full transition-transform duration-300 group-hover:scale-105"
                  />
                  {mem.isFavorite && (
                    <span className="absolute left-1.5 top-1.5 inline-flex items-center rounded bg-slate-950/70 p-1 text-amber-400">
                      <Star className="h-2.5 w-2.5 fill-amber-400" />
                    </span>
                  )}
                </div>
                <div className="p-2 min-w-0">
                  <div className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                    {mem.title}
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {formatCalendarDayLabel(mem.capturedAt)}
                  </div>
                </div>
              </button>
            ))}
          </div>

          {activeYearGroup.memories.length > (compact ? 4 : 10) && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  const firstActiveMonth =
                    [...activeYearGroup.months].reverse().find((m) => m.count > 0)?.month || 1;
                  jumpToMonthCalendar(activeYearGroup.year, firstActiveMonth);
                }}
                className="text-xs font-medium text-[#1E40AF] hover:underline dark:text-[#60A5FA]"
              >
                Explore all {activeYearGroup.memories.length} memories in {activeYearGroup.year} calendar →
              </button>
            </div>
          )}
          </div>
        </div>
      )}

      {/* MODE 2: CALENDAR */}
      {tab === 'calendar' && (
        <div
          key="tm-tab-calendar"
          className={`grid gap-4 ${compact ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-12'} ${
            tabDir === 'right' ? 'animate-tm-slide-right' : 'animate-tm-slide-left'
          }`}
        >
          <div className={compact ? '' : 'lg:col-span-6'}>
            <div className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
              {/* Calendar Header */}
              <div className="mb-3 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => stepCalendarMonth(-1)}
                  aria-label="Previous month"
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Select month"
                    value={calMonth}
                    onChange={(e) => {
                      setCalMonth(Number(e.target.value));
                      setSelectedDayIso('');
                    }}
                    className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    {MONTH_FULL_NAMES.map((name, idx) => (
                      <option key={name} value={idx + 1}>
                        {name}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Select year"
                    value={calYear}
                    onChange={(e) => {
                      setCalYear(Number(e.target.value));
                      setSelectedDayIso('');
                    }}
                    className="rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 tabular-nums"
                  >
                    {[...new Set([calYear, snapshot.referenceDate.year, ...snapshot.years.map((y) => y.year)])]
                      .sort((a, b) => b - a)
                      .map((yr) => (
                        <option key={yr} value={yr}>
                          {yr}
                        </option>
                      ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => stepCalendarMonth(1)}
                  aria-label="Next month"
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              {/* Weekday Labels */}
              <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold uppercase tracking-[0.06em] text-slate-400 dark:text-slate-500 mb-1">
                {WEEKDAYS.map((day) => (
                  <div key={day} className="py-1">
                    {day}
                  </div>
                ))}
              </div>

              {/* Days Grid */}
              <div
                key={`tm-cal-${calYear}-${calMonth}`}
                className={`grid grid-cols-7 gap-1 ${
                  monthDir === 'right'
                    ? 'animate-tm-slide-right'
                    : monthDir === 'left'
                    ? 'animate-tm-slide-left'
                    : ''
                }`}
              >
                {calendarGrid.map((cell, idx) => {
                  if (cell.day === null) {
                    return <div key={`empty-${idx}`} className="h-10" />;
                  }
                  const dayMemories = calYearGroup?.daysMap[cell.mmdd] || [];
                  const hasMemories = dayMemories.length > 0;
                  const isToday = cell.dateIso === snapshot.referenceDate.iso;
                  const isAnniversary = anniversaryMmddSet.has(cell.mmdd) && hasMemories;
                  const isSelected = selectedDayIso === cell.dateIso;

                  return (
                    <button
                      key={cell.dateIso}
                      type="button"
                      onClick={() => setSelectedDayIso(isSelected ? '' : cell.dateIso)}
                      className={`relative flex h-10 flex-col items-center justify-center rounded-lg border text-xs transition-colors tabular-nums ${
                        isSelected
                          ? 'border-[#1E40AF] bg-[#1E40AF] font-semibold text-white dark:border-[#60A5FA] dark:bg-[#2563EB]'
                          : hasMemories
                          ? 'border-blue-200 bg-blue-50/70 font-semibold text-[#1E40AF] hover:border-[#1E40AF] dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-[#93C5FD]'
                          : isToday
                          ? 'border-amber-300 bg-amber-50/60 font-medium text-amber-700 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300'
                          : 'border-transparent text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800/70'
                      }`}
                    >
                      <span>{cell.day}</span>
                      {(hasMemories || isToday) && (
                        <span className="mt-0.5 flex items-center gap-0.5">
                          {hasMemories && (
                            <span
                              className={`h-1 w-1 rounded-full ${
                                isSelected ? 'bg-white' : 'bg-[#1E40AF] dark:bg-[#60A5FA]'
                              }`}
                            />
                          )}
                          {isAnniversary && (
                            <span
                              className={`h-1 w-1 rounded-full ${
                                isSelected ? 'bg-amber-200' : 'bg-amber-500'
                              }`}
                            />
                          )}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-[#1E40AF] dark:bg-[#60A5FA]" />
                    Memories
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-amber-500" />
                    Anniversary / Today
                  </span>
                </div>
                {selectedDayIso && (
                  <button
                    type="button"
                    onClick={() => setSelectedDayIso('')}
                    className="font-medium text-[#1E40AF] hover:underline dark:text-[#60A5FA]"
                  >
                    Show whole month
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Right Panel: Selected Day or Whole Month Memories */}
          <div className={compact ? '' : 'lg:col-span-6'}>
            <div className="flex h-full flex-col rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 dark:border-slate-800 dark:bg-slate-900/30">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {selectedDayIso
                      ? formatCalendarDayLabel(selectedDayIso)
                      : `${MONTH_FULL_NAMES[calMonth - 1]} ${calYear}`}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {selectedDayMemories.length}{' '}
                    {selectedDayMemories.length === 1 ? 'memory' : 'memories'} captured
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCalYear(snapshot.referenceDate.year);
                    setCalMonth(snapshot.referenceDate.month);
                    setSelectedDayIso(snapshot.referenceDate.iso);
                  }}
                  className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                >
                  Today
                </button>
              </div>

              {selectedDayMemories.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
                  <Calendar className="h-6 w-6 text-slate-400" />
                  <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                    No memories recorded for this {selectedDayIso ? 'day' : 'month'}.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-[300px] overflow-y-auto pr-0.5">
                  {selectedDayMemories.map((mem) => (
                    <button
                      key={mem.id}
                      type="button"
                      onClick={() => onOpenMemory(mem)}
                      className="group overflow-hidden rounded-lg border border-slate-200 bg-white text-left transition-colors hover:border-[#1E40AF] dark:border-slate-800 dark:bg-slate-900 dark:hover:border-[#60A5FA]"
                    >
                      <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                        <MemoryMedia
                          memory={mem}
                          privateVaultUid={resolvePrivateVaultUid ? resolvePrivateVaultUid(mem) : null}
                          className="h-full w-full transition-transform duration-300 group-hover:scale-105"
                        />
                      </div>
                      <div className="p-2">
                        <div className="truncate text-[11px] font-medium text-slate-900 dark:text-slate-100">
                          {mem.title}
                        </div>
                        <div className="mt-0.5 font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {MONTH_SHORT_NAMES[Number(mem.capturedAt.slice(5, 7)) - 1]}{' '}
                          {Number(mem.capturedAt.slice(8, 10))}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODE 3: ANNIVERSARIES */}
      {tab === 'anniversaries' && (
        <div
          key="tm-tab-anniversaries"
          className={`space-y-4 ${
            tabDir === 'right' ? 'animate-tm-slide-right' : 'animate-tm-slide-left'
          }`}
        >
          {/* On This Day */}
          <div className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-4 dark:border-amber-500/25 dark:bg-amber-500/5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  On This Day · {MONTH_FULL_NAMES[snapshot.referenceDate.month - 1]}{' '}
                  {snapshot.referenceDate.day}
                </h3>
              </div>
              <span className="font-mono text-[11px] text-amber-700 dark:text-amber-300 tabular-nums">
                {snapshot.onThisDay.length > 0
                  ? `${snapshot.onThisDay.length} past ${snapshot.onThisDay.length === 1 ? 'year' : 'years'}`
                  : snapshot.todayMemories.length > 0
                  ? `${snapshot.todayMemories.length} captured today`
                  : 'Watching for anniversaries'}
              </span>
            </div>

            {snapshot.onThisDay.length > 0 ? (
              <div className="space-y-3">
                {snapshot.onThisDay.map((group) => (
                  <div key={group.year} className="space-y-2">
                    <div className="flex items-baseline gap-2">
                      <span className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                        {group.year}
                      </span>
                      <span className="text-xs font-medium text-amber-700 dark:text-amber-300">
                        {group.label}
                      </span>
                    </div>
                    <div className={`grid gap-2.5 ${compact ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'}`}>
                      {group.memories.map((mem) => (
                        <button
                          key={mem.id}
                          type="button"
                          onClick={() => onOpenMemory(mem)}
                          className="group overflow-hidden rounded-lg border border-amber-200/80 bg-white text-left dark:border-amber-500/20 dark:bg-slate-900"
                        >
                          <div className="aspect-[4/3] w-full overflow-hidden">
                            <MemoryMedia
                              memory={mem}
                              privateVaultUid={resolvePrivateVaultUid ? resolvePrivateVaultUid(mem) : null}
                              className="h-full w-full transition-transform duration-300 group-hover:scale-105"
                            />
                          </div>
                          <div className="p-2">
                            <div className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                              {mem.title}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : snapshot.todayMemories.length > 0 ? (
              <div className="space-y-2">
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  No prior-year matches yet—here is what you saved today. Next year on{' '}
                  {MONTH_SHORT_NAMES[snapshot.referenceDate.month - 1]} {snapshot.referenceDate.day}, these become your first anniversary!
                </p>
                <div className={`grid gap-2.5 ${compact ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'}`}>
                  {snapshot.todayMemories.map((mem) => (
                    <button
                      key={mem.id}
                      type="button"
                      onClick={() => onOpenMemory(mem)}
                      className="group overflow-hidden rounded-lg border border-amber-200/80 bg-white text-left dark:border-amber-500/20 dark:bg-slate-900"
                    >
                      <div className="aspect-[4/3] w-full overflow-hidden">
                        <MemoryMedia
                          memory={mem}
                          privateVaultUid={resolvePrivateVaultUid ? resolvePrivateVaultUid(mem) : null}
                          className="h-full w-full transition-transform duration-300 group-hover:scale-105"
                        />
                      </div>
                      <div className="p-2">
                        <div className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                          {mem.title}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-600 dark:text-slate-400">
                No memories were captured on {MONTH_FULL_NAMES[snapshot.referenceDate.month - 1]}{' '}
                {snapshot.referenceDate.day} in earlier years yet. As your archive spans multiple years, exact anniversaries will automatically appear here.
              </p>
            )}
          </div>

          {/* Upcoming 30-Day Anniversaries */}
          {snapshot.upcomingAnniversaries.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">
                Upcoming Anniversaries (Next 30 Days)
              </h4>
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                {snapshot.upcomingAnniversaries.slice(0, 6).map((item) => (
                  <button
                    key={`${item.memory.id}-${item.nextDateIso}`}
                    type="button"
                    onClick={() => onOpenMemory(item.memory)}
                    className="flex w-full items-center gap-3 p-2.5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  >
                    <div className="h-11 w-14 shrink-0 overflow-hidden rounded-md bg-slate-100 dark:bg-slate-800">
                      <MemoryMedia
                        memory={item.memory}
                        privateVaultUid={resolvePrivateVaultUid ? resolvePrivateVaultUid(item.memory) : null}
                        className="h-full w-full"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                        {item.memory.title}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {formatCalendarDayLabel(item.memory.capturedAt)} · {item.yearsAgo}{' '}
                        {item.yearsAgo === 1 ? 'year' : 'years'} milestone
                      </div>
                    </div>
                    <span className="shrink-0 rounded-md bg-amber-100 px-2 py-1 font-mono text-[11px] font-medium text-amber-800 dark:bg-amber-500/20 dark:text-amber-300 tabular-nums">
                      {item.label}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Same Month Across Earlier Years */}
          {snapshot.onThisDay.length === 0 && snapshot.sameMonthOtherYears.length > 0 && (
            <div className="space-y-2.5">
              <h4 className="text-xs font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">
                Earlier {MONTH_FULL_NAMES[snapshot.referenceDate.month - 1]} Memories
              </h4>
              {snapshot.sameMonthOtherYears.map((group) => (
                <div key={group.year} className="space-y-2">
                  <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {group.label}
                  </div>
                  <div className={`grid gap-2.5 ${compact ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'}`}>
                    {group.memories.slice(0, 4).map((mem) => (
                      <button
                        key={mem.id}
                        type="button"
                        onClick={() => onOpenMemory(mem)}
                        className="group overflow-hidden rounded-lg border border-slate-200 bg-white text-left dark:border-slate-800 dark:bg-slate-900"
                      >
                        <div className="aspect-[4/3] w-full overflow-hidden">
                          <MemoryMedia
                            memory={mem}
                            privateVaultUid={resolvePrivateVaultUid ? resolvePrivateVaultUid(mem) : null}
                            className="h-full w-full transition-transform duration-300 group-hover:scale-105"
                          />
                        </div>
                        <div className="p-2">
                          <div className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                            {mem.title}
                          </div>
                          <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {formatCalendarDayLabel(mem.capturedAt)}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      </div>
        </>
      )}
    </div>
  );
}
