import { useMemo, useState } from 'react';
import { BookHeart, Printer, X } from 'lucide-react';
import type { Album, Memory } from '../types';
import { formatShortDate } from '../utils/archive';
import { buildKeepsakeChapters, type KeepsakeScope } from '../utils/archiveOrganizer';
import { MemoryMedia } from './MemoryMedia';

type BookLayout = 'storybook' | 'polaroid' | 'editorial';

interface KeepsakeBookModalProps {
  open: boolean;
  isAuthorizedAdmin?: boolean;
  initialScope?: KeepsakeScope;
  memories: Memory[];
  albums: Album[];
  privateVaultUid?: string | null;
  hideLocation?: boolean;
  onClose: () => void;
}

export function KeepsakeBookModal({
  open,
  isAuthorizedAdmin = false,
  initialScope = 'all',
  memories,
  albums,
  privateVaultUid = null,
  hideLocation = false,
  onClose,
}: KeepsakeBookModalProps) {
  const [scope, setScope] = useState<KeepsakeScope>(initialScope);
  const [bookTitle, setBookTitle] = useState('Jamaica & Junnel — Our Memory Book');
  const [dedication, setDedication] = useState(
    'For every quiet morning, shared laugh, and gentle season we get to keep together.'
  );
  const [layout, setLayout] = useState<BookLayout>('storybook');
  const [showDates, setShowDates] = useState(true);
  const [showCaptions, setShowCaptions] = useState(true);
  const [showLocations, setShowLocations] = useState(!hideLocation);

  const chapters = useMemo(
    () => buildKeepsakeChapters(memories, albums, scope),
    [memories, albums, scope]
  );

  const totalPagesCount = useMemo(
    () => chapters.reduce((sum, ch) => sum + ch.memories.length, 0),
    [chapters]
  );

  if (!open || !isAuthorizedAdmin) return null;

  const yearSpan = (() => {
    const years = chapters
      .flatMap((c) => c.memories.map((m) => (m.capturedAt || '').slice(0, 4)))
      .filter((y) => /^\d{4}$/.test(y))
      .sort();
    if (years.length === 0) return '2026';
    return years[0] === years[years.length - 1] ? years[0] : `${years[0]} – ${years[years.length - 1]}`;
  })();

  const handlePrint = () => {
    if (!isAuthorizedAdmin) return;
    window.print();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Printable Keepsake Memory Book"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A0F14]/70 p-2 sm:p-5 backdrop-blur-sm animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-in flex h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-rose-200/70 bg-[#FAF5F2] shadow-2xl dark:border-rose-500/25 dark:bg-[#171016]"
      >
        {/* Top Toolbar (hidden on print) */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-rose-200/70 bg-white/95 px-4 py-3 sm:px-6 dark:border-rose-500/20 dark:bg-[#1E141D]">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-[#BE185D] dark:bg-rose-500/20 dark:text-rose-300">
              <BookHeart className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2 className="font-[family-name:var(--font-display)] text-base sm:text-lg font-semibold text-[#26191D] dark:text-[#FBF4F6] truncate">
                Keepsake Memory Book
              </h2>
              <p className="text-[11.5px] text-[#7A5B66] dark:text-[#CDBAC1] tabular-nums">
                {chapters.length} {chapters.length === 1 ? 'chapter' : 'chapters'} · {totalPagesCount}{' '}
                {totalPagesCount === 1 ? 'memory' : 'memories'} ready to print or save as PDF
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              disabled={totalPagesCount === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#BE185D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#9D174D] disabled:opacity-50 dark:bg-[#E11D48] dark:hover:bg-[#BE123C]"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print / Save PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close memory book"
              className="rounded-lg p-1.5 text-[#8A6D77] hover:bg-rose-50 hover:text-[#26191D] dark:hover:bg-rose-500/15 dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex flex-1 flex-col lg:flex-row overflow-hidden">
          {/* Controls Sidebar (hidden on print) */}
          <aside className="no-print w-full lg:w-72 shrink-0 border-b lg:border-b-0 lg:border-r border-rose-200/70 bg-white/80 p-4 sm:p-5 overflow-y-auto space-y-4 dark:border-rose-500/20 dark:bg-[#1A1219]">
            <div>
              <label
                htmlFor="keepsake-scope"
                className="block text-[11px] font-semibold uppercase tracking-[0.07em] text-[#84626E] dark:text-[#C4AEBA] mb-1.5"
              >
                Include
              </label>
              <select
                id="keepsake-scope"
                value={scope}
                onChange={(e) => setScope(e.target.value)}
                className="w-full rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs font-medium text-[#26191D] focus:border-[#BE185D] focus:outline-none dark:border-rose-500/25 dark:bg-[#241923] dark:text-[#FBF4F6]"
              >
                <option value="all">Full Archive</option>
                <option value="favorites">Starred Favorites Only</option>
                {albums.map((a) => (
                  <option key={a.id} value={a.id}>
                    Album: {a.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="keepsake-title"
                className="block text-[11px] font-semibold uppercase tracking-[0.07em] text-[#84626E] dark:text-[#C4AEBA] mb-1.5"
              >
                Cover Title
              </label>
              <input
                id="keepsake-title"
                type="text"
                value={bookTitle}
                onChange={(e) => setBookTitle(e.target.value)}
                maxLength={80}
                className="w-full rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs text-[#26191D] focus:border-[#BE185D] focus:outline-none dark:border-rose-500/25 dark:bg-[#241923] dark:text-[#FBF4F6]"
              />
            </div>

            <div>
              <label
                htmlFor="keepsake-dedication"
                className="block text-[11px] font-semibold uppercase tracking-[0.07em] text-[#84626E] dark:text-[#C4AEBA] mb-1.5"
              >
                Dedication Note
              </label>
              <textarea
                id="keepsake-dedication"
                rows={3}
                value={dedication}
                onChange={(e) => setDedication(e.target.value)}
                maxLength={240}
                className="w-full rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs leading-relaxed text-[#26191D] focus:border-[#BE185D] focus:outline-none dark:border-rose-500/25 dark:bg-[#241923] dark:text-[#FBF4F6]"
              />
            </div>

            <div>
              <span className="block text-[11px] font-semibold uppercase tracking-[0.07em] text-[#84626E] dark:text-[#C4AEBA] mb-1.5">
                Page Style
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'storybook', label: 'Story' },
                    { id: 'polaroid', label: 'Polaroid' },
                    { id: 'editorial', label: 'Editorial' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setLayout(opt.id)}
                    className={`rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                      layout === opt.id
                        ? 'border-[#BE185D] bg-[#BE185D] text-white dark:bg-[#E11D48] dark:border-[#E11D48]'
                        : 'border-rose-200 bg-white text-[#5C3D47] hover:bg-rose-50 dark:border-rose-500/25 dark:bg-[#241923] dark:text-rose-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-rose-100 dark:border-rose-500/15">
              <label className="flex items-center gap-2 text-xs text-[#4A303A] dark:text-[#E5D5DA] cursor-pointer">
                <input
                  type="checkbox"
                  checked={showDates}
                  onChange={(e) => setShowDates(e.target.checked)}
                  className="rounded border-rose-300 text-[#BE185D] focus:ring-[#BE185D]"
                />
                <span>Include dates</span>
              </label>
              <label className="flex items-center gap-2 text-xs text-[#4A303A] dark:text-[#E5D5DA] cursor-pointer">
                <input
                  type="checkbox"
                  checked={showCaptions}
                  onChange={(e) => setShowCaptions(e.target.checked)}
                  className="rounded border-rose-300 text-[#BE185D] focus:ring-[#BE185D]"
                />
                <span>Include captions &amp; stories</span>
              </label>
              {!hideLocation && (
                <label className="flex items-center gap-2 text-xs text-[#4A303A] dark:text-[#E5D5DA] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showLocations}
                    onChange={(e) => setShowLocations(e.target.checked)}
                    className="rounded border-rose-300 text-[#BE185D] focus:ring-[#BE185D]"
                  />
                  <span>Include locations</span>
                </label>
              )}
            </div>
          </aside>

          {/* Printable Preview Sheet */}
          <div className="flex-1 overflow-y-auto bg-[#F2EAE6] p-4 sm:p-8 dark:bg-[#120C11]">
            <article className="keepsake-print-sheet mx-auto max-w-3xl rounded-2xl border border-rose-200/70 bg-[#FFFDFB] p-8 sm:p-12 text-[#291C20] shadow-lg space-y-12">
              {/* Cover Page */}
              <header className="keepsake-avoid-break flex flex-col items-center text-center py-10 sm:py-16 border-b border-rose-200/80 space-y-5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#BE185D]">
                  Keepsake Edition · {yearSpan}
                </p>
                <h1 className="font-[family-name:var(--font-display)] text-3xl sm:text-5xl font-semibold tracking-tight text-[#291C20] leading-tight max-w-xl">
                  {bookTitle || 'Our Memory Book'}
                </h1>
                <div className="h-px w-20 bg-rose-300" aria-hidden="true" />
                {dedication.trim() && (
                  <p className="max-w-md font-[family-name:var(--font-display)] italic text-base sm:text-lg leading-relaxed text-[#6E4D57]">
                    “{dedication.trim()}”
                  </p>
                )}
                <p className="pt-4 text-xs text-[#8D6E78] tabular-nums">
                  {totalPagesCount} treasured {totalPagesCount === 1 ? 'memory' : 'memories'} across{' '}
                  {chapters.length} {chapters.length === 1 ? 'chapter' : 'chapters'}
                </p>
              </header>

              {/* Chapters */}
              {chapters.length === 0 ? (
                <div className="py-16 text-center text-sm text-[#84626E]">
                  No memories match this selection yet. Try switching to Full Archive.
                </div>
              ) : (
                chapters.map((chapter, chIdx) => (
                  <section
                    key={chapter.id}
                    className={`${chIdx > 0 ? 'keepsake-page-break pt-8 border-t border-rose-100' : ''} space-y-7`}
                  >
                    <div className="text-center space-y-1.5 keepsake-avoid-break">
                      <p className="text-[10.5px] font-semibold uppercase tracking-[0.2em] text-[#BE185D]">
                        Chapter {chIdx + 1}
                      </p>
                      <h2 className="font-[family-name:var(--font-display)] text-2xl sm:text-3xl font-semibold text-[#291C20]">
                        {chapter.title}
                      </h2>
                      {chapter.subtitle && (
                        <p className="text-xs sm:text-sm text-[#7A5B66] max-w-lg mx-auto">
                          {chapter.subtitle}
                        </p>
                      )}
                    </div>

                    {layout === 'polaroid' ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                        {chapter.memories.map((m) => (
                          <figure
                            key={m.id}
                            className="keepsake-avoid-break rounded-sm border border-stone-200 bg-white p-3 pb-5 shadow-sm"
                          >
                            <MemoryMedia
                              memory={m}
                              privateVaultUid={privateVaultUid}
                              className="aspect-[4/3] w-full rounded-[2px]"
                              showBadge={false}
                            />
                            <figcaption className="mt-3 text-center space-y-1 px-1">
                              <div className="font-[family-name:var(--font-display)] text-base font-semibold text-[#291C20]">
                                {m.title}
                              </div>
                              {(showDates || (showLocations && m.location)) && (
                                <div className="text-[11px] text-[#8D6E78]">
                                  {[
                                    showDates ? formatShortDate(m.capturedAt) : '',
                                    showLocations && m.location ? m.location : '',
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </div>
                              )}
                              {showCaptions && m.caption && (
                                <p className="text-xs leading-relaxed text-[#5E414B]">
                                  {m.caption}
                                </p>
                              )}
                            </figcaption>
                          </figure>
                        ))}
                      </div>
                    ) : layout === 'editorial' ? (
                      <div className="space-y-8">
                        {chapter.memories.map((m, i) => (
                          <figure
                            key={m.id}
                            className="keepsake-avoid-break grid grid-cols-1 sm:grid-cols-12 gap-5 items-center"
                          >
                            <div
                              className={`sm:col-span-7 overflow-hidden rounded-xl border border-rose-100 ${
                                i % 2 === 1 ? 'sm:order-2' : ''
                              }`}
                            >
                              <MemoryMedia
                                memory={m}
                                privateVaultUid={privateVaultUid}
                                className="aspect-[4/3] w-full"
                                showBadge={false}
                              />
                            </div>
                            <figcaption
                              className={`sm:col-span-5 space-y-2 ${
                                i % 2 === 1 ? 'sm:order-1 sm:text-right' : ''
                              }`}
                            >
                              {(showDates || (showLocations && m.location)) && (
                                <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#BE185D]">
                                  {[
                                    showDates ? formatShortDate(m.capturedAt) : '',
                                    showLocations && m.location ? m.location : '',
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </p>
                              )}
                              <h3 className="font-[family-name:var(--font-display)] text-xl font-semibold text-[#291C20] leading-snug">
                                {m.title}
                              </h3>
                              {showCaptions && (
                                <p className="text-xs sm:text-sm leading-relaxed text-[#5E414B]">
                                  {m.caption || 'A moment worth holding onto.'}
                                </p>
                              )}
                            </figcaption>
                          </figure>
                        ))}
                      </div>
                    ) : (
                      <div className="space-y-10">
                        {chapter.memories.map((m) => (
                          <figure key={m.id} className="keepsake-avoid-break space-y-3">
                            <div className="overflow-hidden rounded-xl border border-rose-100/90 bg-stone-50">
                              <MemoryMedia
                                memory={m}
                                privateVaultUid={privateVaultUid}
                                className="aspect-[16/10] w-full"
                                showBadge={false}
                              />
                            </div>
                            <figcaption className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 pt-1">
                              <div className="space-y-1">
                                <h3 className="font-[family-name:var(--font-display)] text-lg font-semibold text-[#291C20]">
                                  {m.title}
                                </h3>
                                {showCaptions && m.caption && (
                                  <p className="text-xs sm:text-sm leading-relaxed text-[#5E414B] max-w-xl">
                                    {m.caption}
                                  </p>
                                )}
                              </div>
                              {(showDates || (showLocations && m.location)) && (
                                <p className="text-[11px] font-mono text-[#8D6E78] shrink-0 whitespace-nowrap">
                                  {[
                                    showDates ? formatShortDate(m.capturedAt) : '',
                                    showLocations && m.location ? m.location : '',
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </p>
                              )}
                            </figcaption>
                          </figure>
                        ))}
                      </div>
                    )}
                  </section>
                ))
              )}

              {/* Colophon */}
              <footer className="keepsake-avoid-break border-t border-rose-200/80 pt-8 text-center space-y-1">
                <p className="font-[family-name:var(--font-display)] italic text-base text-[#6E4D57]">
                  Made with love · Jamaica &amp; Junnel
                </p>
                <p className="text-[10.5px] uppercase tracking-[0.18em] text-[#9A7C86]">
                  Private Memories Archive · {yearSpan}
                </p>
              </footer>
            </article>
          </div>
        </div>
      </div>
    </div>
  );
}
