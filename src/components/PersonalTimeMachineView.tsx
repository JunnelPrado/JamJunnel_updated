import { useMemo } from 'react';
import { Clock, ImagePlus } from 'lucide-react';
import type { Memory } from '../types';
import { buildPersonalTimeMachineSnapshot } from '../utils/personalTimeMachine';
import { formatShortDate } from '../utils/archive';
import { MemoryMedia } from './MemoryMedia';

interface PersonalTimeMachineViewProps {
  privateMemories: Memory[];
  userUid: string;
  onOpenUpload: () => void;
  onOpenMemory: (memory: Memory, isPrivateOwned: boolean) => void;
}

/**
 * Isolated Personal Time Machine strictly for signed-in non-admin accounts.
 * Uses only the user's own uploaded memories with location data stripped.
 */
export function PersonalTimeMachineView({
  privateMemories,
  userUid,
  onOpenUpload,
  onOpenMemory,
}: PersonalTimeMachineViewProps) {
  const snapshot = useMemo(
    () => buildPersonalTimeMachineSnapshot(privateMemories),
    [privateMemories]
  );

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-[family-name:var(--font-display)] text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            My Time Machine
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Your private timeline organized by year and date—only visible to your account.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenUpload}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E40AF] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1E3A8A] dark:bg-[#2563EB]"
        >
          <ImagePlus className="h-3.5 w-3.5" />
          <span>Post to Gallery</span>
        </button>
      </div>

      {snapshot.totalDated === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center dark:border-slate-700 dark:bg-[#111827]">
          <Clock className="mb-3 h-6 w-6 text-slate-400" />
          <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold text-slate-900 dark:text-slate-100">
            Your personal timeline is empty
          </h2>
          <p className="mt-2 max-w-sm text-sm leading-relaxed text-slate-500 dark:text-slate-400">
            Upload your own photos or videos and they will appear here organized by year and date.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {snapshot.onThisDay.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                On This Day (Your Archive)
              </h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {snapshot.onThisDay.map(({ memory, yearsAgo }) => (
                  <button
                    key={memory.id}
                    type="button"
                    onClick={() => onOpenMemory(memory, true)}
                    className="group overflow-hidden rounded-xl border border-slate-200 text-left dark:border-slate-800"
                  >
                    <MemoryMedia
                      memory={memory}
                      privateVaultUid={userUid}
                      className="aspect-[4/3] w-full group-hover:[&_img]:scale-105"
                    />
                    <div className="p-2.5">
                      <p className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                        {memory.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {yearsAgo} {yearsAgo === 1 ? 'year' : 'years'} ago
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {snapshot.yearBuckets.map((bucket) => (
            <div
              key={bucket.year}
              className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]"
            >
              <div className="flex items-baseline justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
                <h2 className="font-[family-name:var(--font-display)] text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {bucket.year}
                </h2>
                <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                  {bucket.total} {bucket.total === 1 ? 'memory' : 'memories'}
                </span>
              </div>

              <div className="space-y-5">
                {bucket.months.map((month) => (
                  <div key={month.month} className="space-y-2.5">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      {month.label}
                    </h3>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      {month.memories.map((memory) => (
                        <button
                          key={memory.id}
                          type="button"
                          onClick={() => onOpenMemory(memory, true)}
                          className="group overflow-hidden rounded-xl border border-slate-200 text-left dark:border-slate-800"
                        >
                          <MemoryMedia
                            memory={memory}
                            privateVaultUid={userUid}
                            className="aspect-[4/3] w-full group-hover:[&_img]:scale-105"
                          />
                          <div className="p-2.5">
                            <p className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                              {memory.title}
                            </p>
                            <p className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                              {formatShortDate(memory.capturedAt)}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
