import { useEffect, useState } from 'react';
import { Check, Copy, Download, Loader2, Printer, Share2, X } from 'lucide-react';
import type { Album, Memory } from '../types';
import { formatShortDate, resolveAssetKey } from '../utils/archive';
import { sanitizeCropFilename } from '../utils/studio';
import { loadThumbnail } from '../lib/mediaVault';
import { loadPublicThumbnail, loadUserPrivateThumbnail } from '../lib/firebase';
import { MemoryMedia } from './MemoryMedia';

interface AlbumShareModalProps {
  album: Album | null;
  items: Array<{ memory: Memory; isPrivateOwned: boolean }>;
  userUid?: string | null;
  onClose: () => void;
}

function loadHtmlImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number
) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.clip();
  const scale = Math.max(w / (img.naturalWidth || 1), h / (img.naturalHeight || 1));
  const dw = (img.naturalWidth || 1) * scale;
  const dh = (img.naturalHeight || 1) * scale;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  ctx.restore();
}

export function AlbumShareModal({
  album,
  items,
  userUid = null,
  onClose,
}: AlbumShareModalProps) {
  const [cardUrl, setCardUrl] = useState<string | null>(null);
  const [rendering, setRendering] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!album) {
      setCardUrl(null);
      return;
    }
    let active = true;
    setRendering(true);
    setCardUrl(null);

    (async () => {
      try {
        const sample = items.slice(0, 4);
        const imgs: Array<HTMLImageElement | null> = [];
        for (const entry of sample) {
          let src = resolveAssetKey(entry.memory.assetKey, entry.memory.id) || '';
          if (!src) src = (await loadThumbnail(entry.memory.id)) || '';
          if (!src) {
            src =
              (entry.isPrivateOwned && userUid
                ? await loadUserPrivateThumbnail(userUid, entry.memory.id)
                : await loadPublicThumbnail(entry.memory.id)) || '';
          }
          if (!active) return;
          imgs.push(src ? await loadHtmlImage(src) : null);
        }

        const W = 1200;
        const H = 630;
        const canvas = document.createElement('canvas');
        canvas.width = W;
        canvas.height = H;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        // Editorial dark backdrop
        const grad = ctx.createLinearGradient(0, 0, W, H);
        grad.addColorStop(0, '#0B0F17');
        grad.addColorStop(0.6, '#111827');
        grad.addColorStop(1, '#1E293B');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, W, H);

        // Accent vertical stripe
        ctx.fillStyle = '#3B82F6';
        ctx.fillRect(56, 72, 6, 486);

        // Left typography panel
        ctx.fillStyle = '#93C5FD';
        ctx.font = '600 18px system-ui, -apple-system, sans-serif';
        ctx.fillText(
          `${album.category.replace('-', ' ').toUpperCase()}  ·  ${items.length} ${items.length === 1 ? 'MEMORY' : 'MEMORIES'}`,
          86,
          120
        );

        ctx.fillStyle = '#F8FAFC';
        ctx.font = '700 54px Georgia, serif';
        const words = album.title.split(/\s+/);
        let line = '';
        let y = 205;
        for (const word of words) {
          const test = line ? `${line} ${word}` : word;
          if (ctx.measureText(test).width > 430 && line) {
            ctx.fillText(line, 86, y);
            line = word;
            y += 64;
            if (y > 395) break;
          } else {
            line = test;
          }
        }
        if (line && y <= 410) ctx.fillText(line, 86, y);

        if (album.description) {
          ctx.fillStyle = '#CBD5E1';
          ctx.font = '400 22px system-ui, -apple-system, sans-serif';
          const desc =
            album.description.length > 96
              ? `${album.description.slice(0, 93)}…`
              : album.description;
          ctx.fillText(desc, 86, Math.min(460, y + 48), 430);
        }

        const dates = items
          .map((e) => e.memory.capturedAt)
          .filter(Boolean)
          .sort();
        const rangeLabel =
          dates.length > 1
            ? `${formatShortDate(dates[0])} — ${formatShortDate(dates[dates.length - 1])}`
            : dates.length === 1
            ? formatShortDate(dates[0])
            : 'Memories Archive';

        ctx.fillStyle = '#94A3B8';
        ctx.font = '500 18px system-ui, -apple-system, sans-serif';
        ctx.fillText(rangeLabel, 86, 514);
        ctx.fillStyle = '#F1F5F9';
        ctx.font = '600 20px Georgia, serif';
        ctx.fillText('Jamaica & Junnel · Memories Archive', 86, 548);

        // Right collage grid
        const gx = 560;
        const gy = 72;
        const gw = 584;
        const gh = 486;
        const gap = 14;
        const validImgs = imgs.filter((im): im is HTMLImageElement => Boolean(im));
        if (validImgs.length === 1) {
          drawCoverImage(ctx, validImgs[0], gx, gy, gw, gh, 20);
        } else if (validImgs.length === 2) {
          const halfW = (gw - gap) / 2;
          drawCoverImage(ctx, validImgs[0], gx, gy, halfW, gh, 16);
          drawCoverImage(ctx, validImgs[1], gx + halfW + gap, gy, halfW, gh, 16);
        } else if (validImgs.length === 3) {
          const leftW = Math.round((gw - gap) * 0.56);
          const rightW = gw - gap - leftW;
          const halfH = (gh - gap) / 2;
          drawCoverImage(ctx, validImgs[0], gx, gy, leftW, gh, 16);
          drawCoverImage(ctx, validImgs[1], gx + leftW + gap, gy, rightW, halfH, 16);
          drawCoverImage(ctx, validImgs[2], gx + leftW + gap, gy + halfH + gap, rightW, halfH, 16);
        } else if (validImgs.length >= 4) {
          const halfW = (gw - gap) / 2;
          const halfH = (gh - gap) / 2;
          drawCoverImage(ctx, validImgs[0], gx, gy, halfW, halfH, 16);
          drawCoverImage(ctx, validImgs[1], gx + halfW + gap, gy, halfW, halfH, 16);
          drawCoverImage(ctx, validImgs[2], gx, gy + halfH + gap, halfW, halfH, 16);
          drawCoverImage(ctx, validImgs[3], gx + halfW + gap, gy + halfH + gap, halfW, halfH, 16);
        } else {
          ctx.fillStyle = '#1E293B';
          ctx.beginPath();
          ctx.roundRect(gx, gy, gw, gh, 20);
          ctx.fill();
          ctx.fillStyle = '#64748B';
          ctx.font = '500 22px system-ui, -apple-system, sans-serif';
          ctx.fillText('Jamaica & Junnel', gx + 204, gy + gh / 2);
        }

        if (active) setCardUrl(canvas.toDataURL('image/png'));
      } finally {
        if (active) setRendering(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [album, items, userUid]);

  if (!album) return null;

  const handleDownloadCard = () => {
    if (!cardUrl) return;
    const a = document.createElement('a');
    a.href = cardUrl;
    a.download = `${sanitizeCropFilename(album.title)}-share-card.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleShareOrCopy = async () => {
    const shareText = `${album.title} — ${items.length} memories in Jamaica & Junnel Archive`;
    const shareUrl = typeof window !== 'undefined' ? window.location.href : '';
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({ title: album.title, text: shareText, url: shareUrl });
        return;
      }
    } catch {
      // User cancelled share sheet or unsupported; fall back to copy
    }
    try {
      await navigator.clipboard?.writeText(`${shareText}\n${shareUrl}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // ignore clipboard errors
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close share card modal"
        onClick={onClose}
        className="no-print fixed inset-0 bg-slate-950/70 backdrop-blur-sm animate-fade-in"
      />
      <div
        role="dialog"
        aria-label={`Share ${album.title}`}
        className="relative z-10 w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5 dark:border-slate-800 dark:bg-[#0F172A] animate-modal-in"
      >
        <div className="no-print flex items-start justify-between gap-3">
          <div>
            <h2 className="font-[family-name:var(--font-display)] text-2xl font-semibold text-slate-900 dark:text-slate-100">
              Share &amp; Print Album
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {album.title} · {items.length} {items.length === 1 ? 'memory' : 'memories'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="no-print overflow-hidden rounded-xl border border-slate-200 bg-slate-950 dark:border-slate-800 aspect-[1200/630] flex items-center justify-center">
          {rendering ? (
            <div className="flex items-center gap-2 text-xs text-slate-300">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Designing share card…</span>
            </div>
          ) : cardUrl ? (
            <img
              src={cardUrl}
              alt={`${album.title} share card`}
              className="h-full w-full object-contain"
            />
          ) : (
            <span className="text-xs text-slate-400">Preview unavailable</span>
          )}
        </div>

        <div className="no-print flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => void handleShareOrCopy()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : typeof navigator !== 'undefined' && 'share' in navigator ? <Share2 className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Copied Link' : 'Share Album'}</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Print Sheet</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadCard}
            disabled={!cardUrl || rendering}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E40AF] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E3A8A] disabled:opacity-60 dark:bg-[#2563EB]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download Card (PNG)</span>
          </button>
        </div>

        {/* Dedicated Print Contact Sheet (shown on print, subtle preview below) */}
        <div className="album-print-sheet border-t border-slate-200 pt-4 dark:border-slate-800 space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h3 className="font-[family-name:var(--font-display)] text-lg font-semibold text-slate-900 dark:text-slate-100">
                {album.title} — Contact Sheet
              </h3>
              {album.description && (
                <p className="text-xs text-slate-500 dark:text-slate-400">{album.description}</p>
              )}
            </div>
            <span className="text-[11px] font-mono text-slate-400">
              {items.length} items
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {items.map(({ memory: m, isPrivateOwned }) => (
              <div
                key={`${isPrivateOwned ? 'priv' : 'pub'}-${m.id}`}
                className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800"
              >
                <MemoryMedia
                  memory={m}
                  privateVaultUid={isPrivateOwned ? userUid : null}
                  className="aspect-[4/3] w-full"
                  showBadge={false}
                />
                <div className="p-2">
                  <div className="truncate text-[11px] font-semibold text-slate-900 dark:text-slate-100">
                    {m.title}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">
                    {formatShortDate(m.capturedAt)}
                    {m.location ? ` · ${m.location}` : ''}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
