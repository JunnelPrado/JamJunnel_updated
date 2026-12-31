import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarHeart, Heart, Pencil, Pin, X } from 'lucide-react';
import type { AnniversaryConfig } from '../types';
import {
  ANNIVERSARY_ACCENTS,
  canEditPublicAnniversaries,
  formatCompactCountdown,
  formatMilestoneDate,
  formatShortCountdown,
  formatYearsMilestoneLabel,
  selectFeaturedMilestone,
  sortMilestonesByUpcoming,
} from '../utils/anniversary';

interface AnniversaryHeaderWidgetProps {
  config: AnniversaryConfig;
  isAuthorizedAdmin: boolean;
  onOpenEditor: () => void;
}

export function AnniversaryHeaderWidget({
  config,
  isAuthorizedAdmin,
  onOpenEditor,
}: AnniversaryHeaderWidgetProps) {
  const canEdit = canEditPublicAnniversaries(isAuthorizedAdmin);
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState<Date>(() => new Date());
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const featured = useMemo(
    () => selectFeaturedMilestone(config.milestones, now),
    [config.milestones, now]
  );
  const ordered = useMemo(
    () => sortMilestonesByUpcoming(config.milestones, now),
    [config.milestones, now]
  );

  // If disabled by admin, hide from visitors; keep subtle trigger for admin so they can re-enable
  if (!config.enabled && !canEdit) return null;
  if (!featured && !canEdit) return null;

  const accent = ANNIVERSARY_ACCENTS[featured?.milestone.accent || 'rose'];

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={
          featured
            ? `${config.coupleLabel} countdown: ${featured.milestone.title}, ${formatCompactCountdown(featured.parts)}`
            : `${config.coupleLabel} anniversary countdown`
        }
        className="inline-flex h-8 sm:h-9 items-center gap-1.5 sm:gap-2 rounded-lg border border-slate-200 bg-white px-2 sm:px-2.5 text-left transition-colors hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
      >
        <span
          aria-hidden="true"
          className={`flex h-5 w-5 sm:h-6 sm:w-6 shrink-0 items-center justify-center rounded-md ${accent.badgeBg} ${accent.text}`}
        >
          <Heart className="h-3 w-3 sm:h-3.5 sm:w-3.5 fill-current" />
        </span>

        {featured && config.enabled ? (
          <>
            <span className="hidden xl:flex flex-col leading-none">
              <span className="max-w-[118px] truncate text-[10.5px] font-medium text-slate-600 dark:text-slate-300">
                {featured.milestone.title}
              </span>
              <span
                data-testid="anniversary-header-countdown"
                className="mt-0.5 font-mono text-[11px] font-semibold tabular-nums text-slate-900 dark:text-slate-100"
              >
                {formatCompactCountdown(featured.parts)}
              </span>
            </span>
            <span
              className="hidden sm:inline xl:hidden font-mono text-[11px] font-semibold tabular-nums text-slate-900 dark:text-slate-100"
            >
              {formatShortCountdown(featured.parts)}
            </span>
            <span className="sm:hidden font-mono text-[10.5px] font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {featured.parts.isToday
                ? 'Today'
                : featured.parts.isPast
                  ? 'Past'
                  : featured.parts.days > 0
                    ? `${featured.parts.days}d`
                    : featured.parts.hours > 0
                      ? `${featured.parts.hours}h`
                      : `${featured.parts.minutes}m`}
            </span>
          </>
        ) : (
          <span className="hidden sm:inline text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {config.enabled ? 'Set Milestone' : 'Countdown Off'}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={`${config.coupleLabel} Milestone Countdowns`}
          className="animate-modal-in fixed inset-x-3 top-[68px] z-50 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[348px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-[#111827]"
        >
          <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-4 py-3.5 dark:border-slate-800">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <CalendarHeart className="h-3.5 w-3.5 text-rose-500" />
                <span>{config.coupleLabel}</span>
              </p>
              <h3 className="mt-0.5 truncate font-[family-name:var(--font-display)] text-lg font-semibold text-slate-900 dark:text-slate-100">
                {featured ? featured.milestone.title : 'Milestone Countdowns'}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close countdown details"
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {featured && (
            <div className="border-b border-slate-100 bg-slate-50/70 px-4 py-4 dark:border-slate-800 dark:bg-slate-900/50">
              {featured.parts.isToday ? (
                <div className="py-2 text-center">
                  <p className="font-[family-name:var(--font-display)] text-xl font-semibold text-rose-600 dark:text-rose-400">
                    Celebrating Today!
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {featured.milestone.recurring && featured.parts.yearsCompleted > 0
                      ? formatYearsMilestoneLabel(featured.parts.yearsCompleted)
                      : formatMilestoneDate(featured.milestone.date)}
                  </p>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-4 gap-2 text-center">
                    {[
                      { label: 'Days', val: String(featured.parts.days) },
                      { label: 'Hours', val: String(featured.parts.hours).padStart(2, '0') },
                      { label: 'Mins', val: String(featured.parts.minutes).padStart(2, '0') },
                      { label: 'Secs', val: String(featured.parts.seconds).padStart(2, '0') },
                    ].map((unit) => (
                      <div
                        key={unit.label}
                        className="rounded-xl border border-slate-200/80 bg-white px-2 py-2.5 dark:border-slate-700/80 dark:bg-[#111827]"
                      >
                        <div className="font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                          {unit.val}
                        </div>
                        <div className="mt-0.5 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                          {unit.label}
                        </div>
                      </div>
                    ))}
                  </div>
                  <p className="mt-2.5 text-center text-[11px] text-slate-500 dark:text-slate-400">
                    {formatMilestoneDate(featured.parts.nextDateIso)}
                    {featured.milestone.recurring && featured.parts.yearsCompleted > 0
                      ? ` · ${formatYearsMilestoneLabel(featured.parts.yearsCompleted)}`
                      : ''}
                  </p>
                </>
              )}
              {featured.milestone.note && (
                <p className="mt-2.5 text-center text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {featured.milestone.note}
                </p>
              )}
            </div>
          )}

          {ordered.length > 0 && (
            <div className="max-h-56 divide-y divide-slate-100 overflow-y-auto px-4 dark:divide-slate-800/80">
              {ordered.map(({ milestone, parts }) => {
                const mAccent = ANNIVERSARY_ACCENTS[milestone.accent || 'rose'];
                return (
                  <div key={milestone.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                        <span className={`h-2 w-2 shrink-0 rounded-full ${mAccent.dotBg}`} />
                        <span className="truncate">{milestone.title}</span>
                        {milestone.pinned && <Pin className="h-3 w-3 shrink-0 text-slate-400" />}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {formatMilestoneDate(milestone.date)}
                        {milestone.recurring ? ' · Yearly' : ''}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                      {formatShortCountdown(parts)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {canEdit && (
            <div className="border-t border-slate-100 px-4 py-3 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenEditor();
                }}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#1E40AF] px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1E3A8A] dark:bg-[#2563EB]"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>Edit &amp; Post Milestones</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
