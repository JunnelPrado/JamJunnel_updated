import { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, Pin, Plus, Trash2, X } from 'lucide-react';
import type { PersonalAnniversary } from '../types';
import {
  computePersonalCountdown,
  formatPersonalCompact,
  loadPersonalAnniversaries,
  savePersonalAnniversaries,
  selectPersonalFeatured,
} from '../utils/personalAnniversaries';
import { makeId } from '../utils/archive';
import { getLocalDateIso, parseMemoryDate } from '../utils/timeMachine';

interface PersonalAnniversaryWidgetProps {
  userUid: string;
}

/**
 * Completely isolated personal countdown widget for signed-in non-admin users.
 * Never accesses Jamaica & Junnel's public or admin anniversary milestones.
 */
export function PersonalAnniversaryWidget({ userUid }: PersonalAnniversaryWidgetProps) {
  const [items, setItems] = useState<PersonalAnniversary[]>(() => loadPersonalAnniversaries(userUid));
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState<Date>(() => new Date());
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(() => getLocalDateIso());
  const [recurring, setRecurring] = useState(true);
  const [formErr, setFormErr] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setItems(loadPersonalAnniversaries(userUid));
  }, [userUid]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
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

  const featured = useMemo(() => selectPersonalFeatured(items, now), [items, now]);

  const updateList = (next: PersonalAnniversary[]) => {
    setItems(next);
    savePersonalAnniversaries(userUid, next);
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = title.trim();
    if (!clean) {
      setFormErr('Enter a title for your personal date.');
      return;
    }
    if (!parseMemoryDate(date)) {
      setFormErr('Choose a valid date.');
      return;
    }
    setFormErr(null);
    const created: PersonalAnniversary = {
      id: makeId('p_ms'),
      title: clean.slice(0, 80),
      date,
      recurring,
      pinned: items.length === 0,
      createdAtMs: Date.now(),
    };
    updateList([...items, created]);
    setTitle('');
  };

  const handlePin = (id: string) => {
    updateList(items.map((x) => ({ ...x, pinned: x.id === id })));
  };

  const handleDelete = (id: string) => {
    updateList(items.filter((x) => x.id !== id));
  };

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="My personal countdown dates"
        className="inline-flex h-8 sm:h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 sm:px-2.5 text-left transition-colors hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
      >
        <Calendar className="h-3.5 w-3.5 text-[#1E40AF] dark:text-[#60A5FA]" />
        {featured ? (
          <span className="hidden sm:inline font-mono text-[11px] font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {formatPersonalCompact(featured.countdown)}
          </span>
        ) : (
          <span className="hidden xl:inline text-[11px] font-medium text-slate-600 dark:text-slate-300">
            My Dates
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="My Personal Countdown"
          className="animate-modal-in fixed inset-x-3 top-[68px] z-50 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[320px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-[#111827]"
        >
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                My Personal Countdown
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Private to your account only
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close personal countdown"
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="max-h-52 divide-y divide-slate-100 overflow-y-auto px-4 dark:divide-slate-800">
            {items.length === 0 ? (
              <p className="py-5 text-center text-xs text-slate-500 dark:text-slate-400">
                Add your own birthday, trip, or anniversary below.
              </p>
            ) : (
              items.map((item) => {
                const cd = computePersonalCountdown(item, now);
                return (
                  <div key={item.id} className="flex items-center justify-between gap-2 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                        {item.title}
                      </p>
                      <p className="font-mono text-[10.5px] tabular-nums text-slate-500 dark:text-slate-400">
                        {item.date} · {formatPersonalCompact(cd)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      {!item.pinned && (
                        <button
                          type="button"
                          onClick={() => handlePin(item.id)}
                          aria-label={`Pin ${item.title}`}
                          className="rounded p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white"
                        >
                          <Pin className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        aria-label={`Delete ${item.title}`}
                        className="rounded p-1 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <form
            onSubmit={handleAdd}
            className="space-y-2 border-t border-slate-100 bg-slate-50/70 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/50"
          >
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Milestone title"
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#1E40AF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="flex-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 font-mono text-xs text-slate-900 focus:border-[#1E40AF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-lg bg-[#1E40AF] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-[#1E3A8A]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add</span>
              </button>
            </div>
            <label className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400">
              <input
                type="checkbox"
                checked={recurring}
                onChange={(e) => setRecurring(e.target.checked)}
                className="accent-[#1E40AF]"
              />
              <span>Repeats yearly</span>
            </label>
            {formErr && <p className="text-[11px] text-rose-600 dark:text-rose-400">{formErr}</p>}
          </form>
        </div>
      )}
    </div>
  );
}
