import { useEffect, useState } from 'react';
import { Check, Loader2, RefreshCw, Sparkles, Wand2, X } from 'lucide-react';
import type { Memory } from '../types';
import { loadPublicThumbnail } from '../lib/firebase';
import {
  generateFallbackMemoryCopy,
  isRawFilenameTitle,
  type MemoryCopySuggestion,
} from '../utils/archiveOrganizer';
import { MemoryMedia } from './MemoryMedia';

type CopyLanguage = 'english' | 'bisaya' | 'tagalog' | 'korean';

interface MagicCopyModalProps {
  open: boolean;
  memories: Memory[];
  onClose: () => void;
  onApply: (
    updates: Array<{ id: string; title: string; caption: string; tags: string[] }>
  ) => void;
}

const LANGUAGE_OPTIONS: Array<{ value: CopyLanguage; label: string }> = [
  { value: 'english', label: 'English' },
  { value: 'bisaya', label: 'Bisaya' },
  { value: 'tagalog', label: 'Tagalog' },
  { value: 'korean', label: 'Korean' },
];

export function MagicCopyModal({ open, memories, onClose, onApply }: MagicCopyModalProps) {
  const [language, setLanguage] = useState<CopyLanguage>('english');
  const [items, setItems] = useState<MemoryCopySuggestion[]>([]);
  const [generating, setGenerating] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [errorNote, setErrorNote] = useState<string | null>(null);

  const generateAll = async (targetLang: CopyLanguage, sourceMemories: Memory[]) => {
    setGenerating(true);
    setErrorNote(null);
    setProgress({ done: 0, total: sourceMemories.length });
    const next: MemoryCopySuggestion[] = [];
    let usedFallbackCount = 0;

    for (let i = 0; i < sourceMemories.length; i++) {
      const m = sourceMemories[i];
      const fallback = generateFallbackMemoryCopy(m, i);
      let finalTitle = isRawFilenameTitle(m.title) ? fallback.title : m.title;
      let finalCaption = m.caption?.trim() ? m.caption : fallback.caption;
      let finalTags = m.tags.length > 0 ? m.tags : fallback.tags;
      let source: 'ai' | 'smart-fallback' = 'smart-fallback';

      try {
        let imageDataUrl: string | undefined;
        if (m.hasCloudThumb || m.cloudSynced) {
          const thumb = await loadPublicThumbnail(m.id).catch(() => null);
          if (thumb && thumb.startsWith('data:image/')) {
            imageDataUrl = thumb;
          }
        }

        const resp = await fetch('/api/ai/suggest-memory-copy', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            language: targetLang,
            imageDataUrl,
            mediaType: m.mediaType,
            existingTitle: isRawFilenameTitle(m.title) ? '' : m.title,
            capturedAt: m.capturedAt,
            location: m.location,
            mood: m.mood,
          }),
        });

        if (resp.ok) {
          const data = await resp.json();
          const titlePick = Array.isArray(data?.titleSuggestions)
            ? String(data.titleSuggestions[0] || '').trim()
            : '';
          const captionPick = Array.isArray(data?.captionSuggestions)
            ? String(data.captionSuggestions[0] || '').trim()
            : '';
          if (titlePick) finalTitle = titlePick.slice(0, 80);
          if (captionPick) finalCaption = captionPick.slice(0, 280);
          finalTags = m.tags.length > 0 ? m.tags : fallback.tags;
          source = 'ai';
        } else {
          usedFallbackCount += 1;
        }
      } catch {
        usedFallbackCount += 1;
      }

      next.push({
        memoryId: m.id,
        title: finalTitle,
        caption: finalCaption,
        tags: finalTags,
        selected: true,
        source,
      });
      setProgress({ done: i + 1, total: sourceMemories.length });
      setItems([...next]);
    }

    if (usedFallbackCount === sourceMemories.length && sourceMemories.length > 0) {
      setErrorNote(
        'Prepared warm starter copy locally. Add GEMINI_API_KEY in Secrets anytime for photo-aware AI descriptions.'
      );
    }
    setGenerating(false);
  };

  useEffect(() => {
    if (!open || memories.length === 0) return;
    setItems([]);
    void generateAll(language, memories);
    // Intentionally regenerate only when modal opens or memory selection changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, memories.map((m) => m.id).join(',')]);

  if (!open) return null;

  const memoryMap = new Map(memories.map((m) => [m.id, m]));
  const selectedItems = items.filter((item) => item.selected && item.title.trim());

  const updateItem = (id: string, patch: Partial<MemoryCopySuggestion>) => {
    setItems((prev) => prev.map((it) => (it.memoryId === id ? { ...it, ...patch } : it)));
  };

  const handleApply = () => {
    if (selectedItems.length === 0) return;
    onApply(
      selectedItems.map((it) => ({
        id: it.memoryId,
        title: it.title.trim(),
        caption: it.caption.trim(),
        tags: it.tags,
      }))
    );
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Auto-write titles, captions, and tags"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1116]/65 p-3 sm:p-5 backdrop-blur-sm animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-in flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-rose-200/70 bg-[#FFFDFB] shadow-2xl dark:border-rose-500/25 dark:bg-[#1B131A]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rose-100 px-5 py-4 dark:border-rose-500/15">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-[#BE185D] dark:bg-rose-500/20 dark:text-rose-300">
              <Wand2 className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2 className="font-[family-name:var(--font-display)] text-lg sm:text-xl font-semibold text-[#26191D] dark:text-[#FBF4F6] truncate">
                Magic Titles &amp; Captions
              </h2>
              <p className="text-xs text-[#6B4F58] dark:text-[#CDBAC1]">
                Review, tweak, and apply warm storytelling copy for {memories.length}{' '}
                {memories.length === 1 ? 'memory' : 'memories'}.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              aria-label="Copy language"
              value={language}
              disabled={generating}
              onChange={(e) => {
                const nextLang = e.target.value as CopyLanguage;
                setLanguage(nextLang);
                void generateAll(nextLang, memories);
              }}
              className="rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-medium text-[#3B262D] focus:border-[#BE185D] focus:outline-none dark:border-rose-500/25 dark:bg-[#241923] dark:text-[#F5E8EC]"
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void generateAll(language, memories)}
              disabled={generating}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-medium text-[#6B3A4C] hover:bg-rose-50 disabled:opacity-60 dark:border-rose-500/25 dark:bg-[#241923] dark:text-rose-200 dark:hover:bg-rose-500/15"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${generating ? 'animate-spin' : ''}`} />
              <span>Regenerate</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close magic copy modal"
              className="rounded-lg p-1.5 text-[#8A6D77] hover:bg-rose-50 hover:text-[#26191D] dark:hover:bg-rose-500/15 dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {generating && (
            <div className="flex items-center gap-3 rounded-xl border border-rose-200/80 bg-rose-50/70 px-4 py-3 text-xs font-medium text-[#9D174D] dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-200">
              <Loader2 className="h-4 w-4 animate-spin shrink-0" />
              <span>
                Writing friendly titles &amp; captions ({progress.done} of {progress.total})…
              </span>
            </div>
          )}

          {errorNote && !generating && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-2.5 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
              {errorNote}
            </div>
          )}

          {items.map((item) => {
            const mem = memoryMap.get(item.memoryId);
            if (!mem) return null;
            return (
              <div
                key={item.memoryId}
                className={`rounded-xl border p-3.5 sm:p-4 transition-colors ${
                  item.selected
                    ? 'border-rose-200 bg-white dark:border-rose-500/30 dark:bg-[#231822]'
                    : 'border-slate-200/70 bg-slate-50/50 opacity-65 dark:border-slate-800 dark:bg-[#161016]'
                }`}
              >
                <div className="flex flex-col sm:flex-row gap-4">
                  <div className="flex items-start gap-3 shrink-0">
                    <input
                      type="checkbox"
                      checked={item.selected}
                      onChange={(e) => updateItem(item.memoryId, { selected: e.target.checked })}
                      aria-label={`Include ${mem.title}`}
                      className="mt-1 h-4 w-4 rounded border-rose-300 text-[#BE185D] focus:ring-[#BE185D]"
                    />
                    <div className="w-24 sm:w-28 overflow-hidden rounded-lg border border-rose-100 dark:border-rose-500/20">
                      <MemoryMedia memory={mem} className="aspect-[4/3] w-full" showBadge={false} />
                    </div>
                  </div>

                  <div className="flex-1 min-w-0 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#7D616B] dark:text-[#BBA7AE]">
                      <span className="font-mono truncate">Was: {mem.title || 'Untitled'}</span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-medium text-[#9D174D] dark:bg-rose-500/15 dark:text-rose-200">
                        <Sparkles className="h-2.5 w-2.5" />
                        {item.source === 'ai' ? 'AI draft' : 'Smart draft'}
                      </span>
                    </div>
                    <input
                      type="text"
                      value={item.title}
                      onChange={(e) => updateItem(item.memoryId, { title: e.target.value })}
                      placeholder="Memory title"
                      aria-label={`Title for ${mem.title}`}
                      className="w-full rounded-lg border border-rose-200/80 bg-[#FFFCFA] px-3 py-1.5 text-sm font-semibold text-[#26191D] focus:border-[#BE185D] focus:outline-none dark:border-rose-500/25 dark:bg-[#171017] dark:text-[#FBF4F6]"
                    />
                    <textarea
                      rows={2}
                      value={item.caption}
                      onChange={(e) => updateItem(item.memoryId, { caption: e.target.value })}
                      placeholder="Write a warm caption…"
                      aria-label={`Caption for ${mem.title}`}
                      className="w-full rounded-lg border border-rose-200/80 bg-[#FFFCFA] px-3 py-1.5 text-xs leading-relaxed text-[#4E353E] focus:border-[#BE185D] focus:outline-none dark:border-rose-500/25 dark:bg-[#171017] dark:text-[#E5D5DA]"
                    />
                    <input
                      type="text"
                      value={item.tags.join(', ')}
                      onChange={(e) =>
                        updateItem(item.memoryId, {
                          tags: e.target.value
                            .split(',')
                            .map((t) => t.trim().toLowerCase().replace(/^#+/, '').replace(/\s+/g, '-'))
                            .filter(Boolean)
                            .slice(0, 8),
                        })
                      }
                      placeholder="Tags (comma separated)"
                      aria-label={`Tags for ${mem.title}`}
                      className="w-full rounded-lg border border-rose-100 bg-[#FFFCFA] px-3 py-1 text-[11px] text-[#6B4F58] focus:border-[#BE185D] focus:outline-none dark:border-rose-500/20 dark:bg-[#171017] dark:text-[#CDBAC1]"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-rose-100 bg-[#FFF8F5] px-5 py-3.5 dark:border-rose-500/15 dark:bg-[#171016]">
          <span className="text-xs text-[#6B4F58] dark:text-[#CDBAC1] tabular-nums">
            {selectedItems.length} of {items.length} selected to update
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-rose-200 bg-white px-3.5 py-2 text-xs font-medium text-[#523741] hover:bg-rose-50 dark:border-rose-500/25 dark:bg-[#241923] dark:text-rose-100"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApply}
              disabled={generating || selectedItems.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#BE185D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#9D174D] disabled:opacity-50 dark:bg-[#E11D48] dark:hover:bg-[#BE123C]"
            >
              <Check className="h-3.5 w-3.5" />
              <span>Apply to {selectedItems.length} {selectedItems.length === 1 ? 'memory' : 'memories'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
