import { useState } from 'react';
import { CalendarHeart, Check, Loader2, Pin, Plus, Trash2 } from 'lucide-react';
import type { AnniversaryAccent, AnniversaryConfig, AnniversaryMilestone } from '../types';
import {
  ANNIVERSARY_ACCENTS,
  MAX_ANNIVERSARY_MILESTONES,
  computeMilestoneCountdown,
  formatCompactCountdown,
  formatMilestoneDate,
  validateAnniversaryMilestone,
} from '../utils/anniversary';
import { makeId } from '../utils/archive';
import { getLocalDateIso } from '../utils/timeMachine';

interface AnniversaryAdminPanelProps {
  config: AnniversaryConfig;
  isCloudSynced: boolean;
  onSave: (nextConfig: AnniversaryConfig) => Promise<void>;
}

const ACCENT_OPTIONS: ReadonlyArray<AnniversaryAccent> = ['rose', 'cobalt', 'amber', 'emerald'];

export function AnniversaryAdminPanel({
  config,
  isCloudSynced,
  onSave,
}: AnniversaryAdminPanelProps) {
  const [enabled, setEnabled] = useState(config.enabled);
  const [coupleLabel, setCoupleLabel] = useState(config.coupleLabel);
  const [milestones, setMilestones] = useState<AnniversaryMilestone[]>(config.milestones);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(() => getLocalDateIso());
  const [recurring, setRecurring] = useState(true);
  const [accent, setAccent] = useState<AnniversaryAccent>('rose');
  const [note, setNote] = useState('');
  const [pinned, setPinned] = useState(false);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setDate(getLocalDateIso());
    setRecurring(true);
    setAccent('rose');
    setNote('');
    setPinned(false);
  };

  const handleEditRow = (m: AnniversaryMilestone) => {
    setEditingId(m.id);
    setTitle(m.title);
    setDate(m.date);
    setRecurring(m.recurring);
    setAccent(m.accent || 'rose');
    setNote(m.note || '');
    setPinned(Boolean(m.pinned));
    setErrorMsg(null);
  };

  const handleStageMilestone = () => {
    const err = validateAnniversaryMilestone({ title, date, note });
    if (err) {
      setErrorMsg(err);
      return;
    }
    setErrorMsg(null);

    if (editingId) {
      setMilestones((prev) =>
        prev.map((item) => {
          if (item.id === editingId) {
            return {
              ...item,
              title: title.trim(),
              date,
              recurring,
              accent,
              note: note.trim() || undefined,
              pinned,
            };
          }
          return pinned ? { ...item, pinned: false } : item;
        })
      );
    } else {
      if (milestones.length >= MAX_ANNIVERSARY_MILESTONES) {
        setErrorMsg(`Maximum of ${MAX_ANNIVERSARY_MILESTONES} milestones reached.`);
        return;
      }
      const next: AnniversaryMilestone = {
        id: makeId('ms'),
        title: title.trim(),
        date,
        recurring,
        accent,
        note: note.trim() || undefined,
        pinned: pinned || milestones.length === 0,
      };
      setMilestones((prev) =>
        (next.pinned ? prev.map((p) => ({ ...p, pinned: false })) : prev).concat(next)
      );
    }
    resetForm();
  };

  const handlePin = (id: string) => {
    setMilestones((prev) => prev.map((m) => ({ ...m, pinned: m.id === id })));
  };

  const handleDelete = (id: string) => {
    setMilestones((prev) => prev.filter((m) => m.id !== id));
    if (editingId === id) resetForm();
  };

  const handlePublish = async () => {
    setSaving(true);
    setErrorMsg(null);
    setSavedMsg(null);
    try {
      await onSave({
        enabled,
        coupleLabel: coupleLabel.trim() || 'Jamaica & Junnel',
        milestones,
        updatedAtMs: Date.now(),
      });
      setSavedMsg(
        isCloudSynced
          ? 'Published to the public header countdown.'
          : 'Saved in this browser. Deploy updated firestore.rules for live sync.'
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not publish countdown right now.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="flex items-center gap-2 font-[family-name:var(--font-display)] text-2xl font-semibold text-slate-900 dark:text-slate-100">
            <CalendarHeart className="h-5 w-5 text-rose-500" />
            <span>Anniversary Countdown</span>
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Only authorized admins can edit and publish Jamaica &amp; Junnel&apos;s public header milestone dates.
          </p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={() => void handlePublish()}
          className="inline-flex items-center gap-2 rounded-lg bg-[#1E40AF] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#1E3A8A] disabled:opacity-60 dark:bg-[#2563EB]"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
          <span>Save &amp; Publish</span>
        </button>
      </div>

      {savedMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300">
          {savedMsg}
        </div>
      )}
      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300"
        >
          {errorMsg}
        </div>
      )}

      <div className="grid gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-2 dark:border-slate-800 dark:bg-[#111827]">
        <div>
          <label
            htmlFor="anniv-couple-label"
            className="text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            Header Label
          </label>
          <input
            id="anniv-couple-label"
            type="text"
            value={coupleLabel}
            maxLength={80}
            onChange={(e) => setCoupleLabel(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#1E40AF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>
        <div className="flex items-end">
          <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="h-4 w-4 accent-[#1E40AF]"
            />
            <span>Show countdown widget in public header</span>
          </label>
        </div>
      </div>

      {/* Add / Edit Milestone Form */}
      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {editingId ? 'Edit Milestone' : 'Add Milestone Date'}
        </h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="ms-title" className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Milestone Title
            </label>
            <input
              id="ms-title"
              type="text"
              value={title}
              maxLength={80}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Our Anniversary"
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#1E40AF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label htmlFor="ms-date" className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Milestone Date
            </label>
            <input
              id="ms-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-[#1E40AF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div>
          <label htmlFor="ms-note" className="text-xs font-medium text-slate-600 dark:text-slate-400">
            Short Note (optional)
          </label>
          <input
            id="ms-note"
            type="text"
            value={note}
            maxLength={220}
            onChange={(e) => setNote(e.target.value)}
            placeholder="A short message shown when visitors open the countdown"
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#1E40AF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={recurring}
                onChange={(e) => setRecurring(e.target.checked)}
                className="accent-[#1E40AF]"
              />
              <span>Repeats yearly</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={pinned}
                onChange={(e) => setPinned(e.target.checked)}
                className="accent-[#1E40AF]"
              />
              <span>Pin to header</span>
            </label>
            <div className="flex items-center gap-1.5">
              {ACCENT_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setAccent(opt)}
                  aria-label={`Color ${ANNIVERSARY_ACCENTS[opt].label}`}
                  aria-pressed={accent === opt}
                  className={`h-5 w-5 rounded-full transition-transform ${ANNIVERSARY_ACCENTS[opt].dotBg} ${
                    accent === opt ? 'scale-110 ring-2 ring-slate-900 ring-offset-2 dark:ring-white' : ''
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
            )}
            <button
              type="button"
              onClick={handleStageMilestone}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{editingId ? 'Update Milestone' : 'Add Milestone'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Posted Milestones List */}
      <div className="space-y-2.5">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          Scheduled Milestones ({milestones.length})
        </h3>
        {milestones.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 px-6 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
            No milestone dates yet. Add one above and click Save &amp; Publish.
          </div>
        ) : (
          <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-[#111827]">
            {milestones.map((m) => {
              const parts = computeMilestoneCountdown(m);
              const mAccent = ANNIVERSARY_ACCENTS[m.accent || 'rose'];
              return (
                <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 text-sm font-medium text-slate-900 dark:text-slate-100">
                      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${mAccent.dotBg}`} />
                      <span className="truncate">{m.title}</span>
                      {m.pinned && (
                        <span className="text-[11px] font-medium text-[#1E40AF] dark:text-[#60A5FA]">
                          Pinned
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {formatMilestoneDate(m.date)} · {m.recurring ? 'Yearly' : 'One-time'} ·{' '}
                      <span className="font-mono font-medium tabular-nums text-slate-700 dark:text-slate-300">
                        {formatCompactCountdown(parts)}
                      </span>
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {!m.pinned && (
                      <button
                        type="button"
                        onClick={() => handlePin(m.id)}
                        title="Pin to header"
                        aria-label={`Pin ${m.title}`}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white"
                      >
                        <Pin className="h-4 w-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleEditRow(m)}
                      className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(m.id)}
                      aria-label={`Delete ${m.title}`}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
