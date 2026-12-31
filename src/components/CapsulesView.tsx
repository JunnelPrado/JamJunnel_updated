import { Heart, Lock, MailOpen, Mic, Music, Pencil, Plus, Search, ShieldCheck, Trash2 } from 'lucide-react';
import type { CapsuleFilter, CapsuleHeartSummary, Memory, MemoryCapsule } from '../types';
import { formatShortDate } from '../utils/archive';
import { getLocalDateIso } from '../utils/timeMachine';
import {
  SEAL_STYLES,
  filterAndSortCapsules,
  formatCountdownLabel,
  getAuthorInitials,
  getCapsuleCounts,
  getCapsuleProgressPct,
  getCapsuleStatus,
} from '../utils/capsules';
import { CAPSULE_MUSIC_MOODS } from '../utils/capsuleAudio';
import { MemoryMedia } from './MemoryMedia';

interface CapsulesViewProps {
  capsules: MemoryCapsule[];
  hearts?: Record<string, CapsuleHeartSummary>;
  loading?: boolean;
  items: Array<{ memory: Memory; isPrivateOwned: boolean }>;
  userUid?: string | null;
  isAuthorizedAdmin: boolean;
  onOpenLogin?: () => void;
  filter: CapsuleFilter;
  search: string;
  onFilterChange: (filter: CapsuleFilter) => void;
  onSearchChange: (search: string) => void;
  onOpenCompose: () => void;
  onEditCapsule: (capsule: MemoryCapsule) => void;
  onOpenReader: (capsule: MemoryCapsule) => void;
  onDeleteCapsule: (capsuleId: string) => void;
  onToggleHeart?: (capsuleId: string) => void;
}

const FILTER_OPTIONS: Array<{ id: CapsuleFilter; label: string }> = [
  { id: 'all', label: 'All Capsules' },
  { id: 'ready', label: 'Ready' },
  { id: 'sealed', label: 'Sealed' },
  { id: 'opened', label: 'Opened' },
];

export function CapsulesView({
  capsules,
  hearts = {},
  loading = false,
  items,
  userUid = null,
  isAuthorizedAdmin,
  onOpenLogin,
  filter,
  search,
  onFilterChange,
  onSearchChange,
  onOpenCompose,
  onEditCapsule,
  onOpenReader,
  onDeleteCapsule,
  onToggleHeart,
}: CapsulesViewProps) {
  const todayIso = getLocalDateIso();
  const counts = getCapsuleCounts(capsules, todayIso);
  const filtered = filterAndSortCapsules(capsules, filter, search, todayIso);
  const itemMap = new Map(items.map((item) => [item.memory.id, item]));

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="max-w-2xl space-y-1.5">
          <h1 className="font-[family-name:var(--font-display)] text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Memory Capsules
          </h1>
          <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">
            {isAuthorizedAdmin
              ? 'Seal a letter to your future selves alongside up to four live archive posts until an anniversary, trip, or milestone date arrives.'
              : 'View sealed envelope countdowns and read opened letters curated by archive administrators.'}
          </p>
        </div>

        {isAuthorizedAdmin ? (
          <button
            type="button"
            onClick={onOpenCompose}
            className="inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-[#1E40AF] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#1E3A8A] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8]"
          >
            <Plus className="h-4 w-4" />
            <span>New Capsule</span>
          </button>
        ) : (
          onOpenLogin && (
            <button
              type="button"
              onClick={onOpenLogin}
              className="inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-[#111827] dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>Admin Sign In</span>
            </button>
          )
        )}
      </div>

      {!isAuthorizedAdmin && (
        <div
          role="note"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-[#111827] dark:text-slate-300"
        >
          <span className="inline-flex items-center gap-2">
            <Lock className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400" />
            <span>
              View-only mode · Only authorized admins can create, edit, unseal, or delete capsules.
            </span>
          </span>
        </div>
      )}

      <div className="flex flex-col gap-3 border-y border-slate-200 py-3.5 md:flex-row md:items-center md:justify-between dark:border-slate-800">
        <div
          role="tablist"
          aria-label="Filter capsules by status"
          className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1 dark:bg-slate-800/80"
        >
          {FILTER_OPTIONS.map((opt) => {
            const active = filter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onFilterChange(opt.id)}
                className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-[#111827] dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {opt.label}{' '}
                <span className="ml-1 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {counts[opt.id]}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search title, author, occasion"
            aria-label="Search capsules"
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1E40AF] focus:outline-none dark:border-slate-700 dark:bg-[#111827] dark:text-slate-100 dark:focus:border-[#60A5FA]"
          />
        </div>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-[#111827] dark:text-slate-400">
          Loading synced memory capsules…
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center dark:border-slate-800 dark:bg-[#111827]">
          <p className="font-[family-name:var(--font-display)] text-xl font-semibold text-slate-900 dark:text-slate-100">
            {capsules.length === 0 ? 'No capsules sealed yet' : 'No capsules match this filter'}
          </p>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            {capsules.length === 0
              ? isAuthorizedAdmin
                ? 'Write a dated note and attach your favorite live archive photos or videos.'
                : 'Check back soon—administrators have not sealed any memory capsules yet.'
              : 'Switch tabs or clear your search term to see all envelopes.'}
          </p>
          {capsules.length === 0 ? (
            isAuthorizedAdmin && (
              <button
                type="button"
                onClick={onOpenCompose}
                className="mt-5 rounded-lg bg-[#1E40AF] px-4 py-2 text-sm font-medium text-white hover:bg-[#1E3A8A] dark:bg-[#2563EB]"
              >
                Seal Your First Capsule
              </button>
            )
          ) : (
            <button
              type="button"
              onClick={() => {
                onFilterChange('all');
                onSearchChange('');
              }}
              className="mt-5 rounded-lg bg-[#1E40AF] px-4 py-2 text-sm font-medium text-white hover:bg-[#1E3A8A] dark:bg-[#2563EB]"
            >
              Show All Capsules
            </button>
          )}
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          {filtered.map((capsule) => {
            const status = getCapsuleStatus(capsule, todayIso);
            const seal = SEAL_STYLES[capsule.sealColor];
            const progress = getCapsuleProgressPct(capsule, todayIso);
            const countdown = formatCountdownLabel(capsule, todayIso);
            const attachedItems = capsule.memoryIds
              .map((id) => itemMap.get(id))
              .filter((x): x is { memory: Memory; isPrivateOwned: boolean } => Boolean(x));

            return (
              <article
                key={capsule.id}
                data-status={status}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]"
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0 space-y-1">
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        <span
                          className={
                            status === 'ready'
                              ? 'font-medium text-[#1E40AF] dark:text-[#60A5FA]'
                              : status === 'opened'
                                ? 'font-medium text-emerald-700 dark:text-emerald-400'
                                : 'font-medium text-slate-700 dark:text-slate-300'
                          }
                        >
                          {status === 'ready'
                            ? 'Ready to unseal'
                            : status === 'opened'
                              ? 'Opened'
                              : 'Sealed'}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span>{capsule.occasion}</span>
                      </p>
                      <h2 className="font-[family-name:var(--font-display)] text-2xl font-semibold leading-snug text-slate-900 dark:text-slate-100">
                        {capsule.title}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        By {capsule.author} ·{' '}
                        <span className="font-mono tabular-nums">
                          Unlocks {formatShortDate(capsule.unlockDate)}
                        </span>
                      </p>
                      {(capsule.hasVoiceNote || (capsule.musicMood && capsule.musicMood !== 'none')) && (
                        <p className="flex flex-wrap items-center gap-3 pt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {capsule.hasVoiceNote && (
                            <span className="inline-flex items-center gap-1">
                              <Mic className="h-3 w-3" />
                              <span>Voice note enclosed</span>
                            </span>
                          )}
                          {capsule.musicMood && capsule.musicMood !== 'none' && (
                            <span className="inline-flex items-center gap-1">
                              <Music className="h-3 w-3" />
                              <span>
                                {CAPSULE_MUSIC_MOODS.find((m) => m.id === capsule.musicMood)?.label || 'Ambient sound'}
                              </span>
                            </span>
                          )}
                        </p>
                      )}
                    </div>

                    <div
                      aria-hidden="true"
                      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full font-[family-name:var(--font-display)] text-sm font-semibold text-white ring-4 ${seal.bg} ${seal.ring}`}
                    >
                      {getAuthorInitials(capsule.author)}
                    </div>
                  </div>

                  {status === 'opened' ? (
                    <p className="line-clamp-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                      {capsule.message}
                    </p>
                  ) : (
                    <div className="rounded-lg bg-slate-50 px-4 py-3 dark:bg-slate-900/70">
                      <p className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                        <Lock className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400" />
                        <span>
                          {status === 'ready'
                            ? isAuthorizedAdmin
                              ? 'The waiting period is complete. Break the seal to read this letter.'
                              : 'Unlock date reached. Waiting for an admin to unseal this capsule.'
                            : 'Letter contents remain sealed until the unlock date.'}
                        </span>
                      </p>
                      {capsule.hint && (
                        <p className="mt-1.5 text-xs italic text-slate-500 dark:text-slate-400">
                          Envelope note: “{capsule.hint}”
                        </p>
                      )}
                    </div>
                  )}

                  {status !== 'opened' && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          Sealed {formatShortDate(capsule.createdDate)}
                        </span>
                        <span
                          className={`font-mono font-medium tabular-nums ${
                            status === 'ready'
                              ? 'text-[#1E40AF] dark:text-[#60A5FA]'
                              : 'text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {countdown}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{ width: `${progress}%`, backgroundColor: seal.hex }}
                        />
                      </div>
                    </div>
                  )}

                  {attachedItems.length > 0 &&
                    (status === 'opened' ? (
                      <div className="flex items-center gap-2">
                        {attachedItems.slice(0, 4).map(({ memory: mem, isPrivateOwned }) => (
                          <MemoryMedia
                            key={mem.id}
                            memory={mem}
                            privateVaultUid={isPrivateOwned ? userUid : null}
                            showBadge={false}
                            className="h-11 w-14 rounded-lg"
                          />
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono tabular-nums">{attachedItems.length}</span>{' '}
                        {attachedItems.length === 1 ? 'memory' : 'memories'} enclosed inside
                      </p>
                    ))}
                </div>

                <div className="mt-5 flex items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                  <div className="flex flex-wrap items-center gap-2">
                    {status === 'ready' ? (
                      isAuthorizedAdmin ? (
                        <button
                          type="button"
                          onClick={() => onOpenReader(capsule)}
                          className="inline-flex items-center gap-2 rounded-lg bg-[#1E40AF] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E3A8A] dark:bg-[#2563EB]"
                        >
                          <MailOpen className="h-3.5 w-3.5" />
                          <span>Unseal Capsule</span>
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                          <Lock className="h-3.5 w-3.5" />
                          <span>Awaiting admin unseal</span>
                        </span>
                      )
                    ) : status === 'opened' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => onOpenReader(capsule)}
                          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
                        >
                          <MailOpen className="h-3.5 w-3.5" />
                          <span>Read Letter</span>
                        </button>
                        {onToggleHeart && (() => {
                          const heart = hearts[capsule.id] || { count: 0, heartedByMe: false };
                          return (
                            <button
                              type="button"
                              onClick={() => onToggleHeart(capsule.id)}
                              aria-pressed={heart.heartedByMe}
                              aria-label={heart.heartedByMe ? 'Remove heart from capsule' : 'Heart this capsule'}
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
                                heart.heartedByMe
                                  ? 'border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-400'
                                  : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                              }`}
                            >
                              <Heart className={`h-3.5 w-3.5 ${heart.heartedByMe ? 'fill-current' : ''}`} />
                              <span className="font-mono tabular-nums">{heart.count}</span>
                            </button>
                          );
                        })()}
                      </>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                        <Lock className="h-3.5 w-3.5" />
                        <span>Unlocks {formatShortDate(capsule.unlockDate)}</span>
                      </span>
                    )}
                  </div>

                  {isAuthorizedAdmin && (
                    <div className="flex items-center gap-1">
                      {status !== 'opened' && (
                        <button
                          type="button"
                          onClick={() => onEditCapsule(capsule)}
                          aria-label={`Edit capsule ${capsule.title}`}
                          className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteCapsule(capsule.id)}
                        aria-label={`Delete capsule ${capsule.title}`}
                        className="rounded-lg p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
