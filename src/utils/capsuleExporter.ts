import type { Memory, MemoryCapsule } from '../types';
import { loadPublicThumbnail, loadUserPrivateThumbnail } from '../lib/firebase';
import { loadThumbnail } from '../lib/mediaVault';
import { resolveAssetKey } from './archive';
import { PAPER_STYLES, SEAL_STYLES, formatLongDate, getAuthorInitials } from './capsules';

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function resolveMemorySrc(
  memory: Memory,
  privateVaultUid?: string | null
): Promise<string> {
  const direct = resolveAssetKey(memory.assetKey, memory.id);
  if (direct) return direct;
  if (privateVaultUid) {
    const priv = await loadUserPrivateThumbnail(privateVaultUid, memory.id);
    if (priv) return priv;
  }
  const local = await loadThumbnail(memory.id);
  if (local) return local;
  const cloud = await loadPublicThumbnail(memory.id);
  return cloud || '';
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const paragraphs = text.split(/\r?\n/);
  const lines: string[] = [];

  for (const paragraph of paragraphs) {
    const trimmed = paragraph.trim();
    if (!trimmed) {
      if (lines.length > 0 && lines.length < maxLines) lines.push('');
      continue;
    }
    const words = trimmed.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = word;
        if (lines.length >= maxLines) return lines;
      }
    }
    if (current) lines.push(current);
    if (lines.length >= maxLines) return lines.slice(0, maxLines);
  }
  return lines.slice(0, maxLines);
}

export async function exportCapsuleKeepsakePng(
  capsule: MemoryCapsule,
  items: Array<{ memory: Memory; isPrivateOwned: boolean }>,
  userUid?: string | null
): Promise<boolean> {
  const width = 1200;
  const height = 1500;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  const paper = PAPER_STYLES[capsule.paperTone];
  const seal = SEAL_STYLES[capsule.sealColor];
  const isDarkPaper = capsule.paperTone === 'midnight';

  ctx.fillStyle = paper.hexBg;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = isDarkPaper ? 'rgba(255,255,255,0.12)' : 'rgba(17,24,39,0.12)';
  ctx.lineWidth = 2;
  ctx.strokeRect(56, 56, width - 112, height - 112);

  ctx.fillStyle = isDarkPaper ? '#94A3B8' : '#64748B';
  ctx.font = '500 20px "JetBrains Mono", ui-monospace, monospace';
  ctx.textBaseline = 'top';
  ctx.fillText('JAMAICA & JUNNEL  ·  MEMORY CAPSULE', 112, 118);

  ctx.beginPath();
  ctx.arc(width - 150, 146, 40, 0, Math.PI * 2);
  ctx.fillStyle = seal.hex;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(width - 150, 146, 32, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '600 22px "Fraunces", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(getAuthorInitials(capsule.author), width - 150, 147);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  ctx.fillStyle = isDarkPaper ? '#93C5FD' : seal.hex;
  ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(capsule.occasion, 112, 198);

  ctx.fillStyle = paper.hexInk;
  ctx.font = '600 58px "Fraunces", Georgia, serif';
  const titleLines = wrapLines(ctx, capsule.title, width - 224, 2);
  let cursorY = 242;
  for (const line of titleLines) {
    ctx.fillText(line, 112, cursorY);
    cursorY += 70;
  }

  cursorY += 20;
  ctx.strokeStyle = isDarkPaper ? 'rgba(255,255,255,0.14)' : 'rgba(17,24,39,0.12)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(112, cursorY);
  ctx.lineTo(width - 112, cursorY);
  ctx.stroke();

  cursorY += 42;
  ctx.fillStyle = isDarkPaper ? '#E2E8F0' : '#1F2937';
  ctx.font = '400 28px "Plus Jakarta Sans", system-ui, sans-serif';
  const maxBodyLines = items.length > 0 ? 11 : 17;
  const bodyLines = wrapLines(ctx, capsule.message, width - 224, maxBodyLines);
  for (const line of bodyLines) {
    if (line === '') {
      cursorY += 22;
    } else {
      ctx.fillText(line, 112, cursorY);
      cursorY += 44;
    }
  }

  if (items.length > 0) {
    const photos = items.slice(0, 2);
    const gap = 24;
    const stripW = width - 224;
    const cardW = photos.length === 1 ? stripW : (stripW - gap) / 2;
    const cardH = 310;
    const stripY = Math.max(cursorY + 34, 960);

    for (let i = 0; i < photos.length; i += 1) {
      const { memory: mem, isPrivateOwned } = photos[i];
      const src = await resolveMemorySrc(mem, isPrivateOwned ? userUid : null);
      const img = src ? await loadImage(src) : null;
      const x = 112 + i * (cardW + gap);
      if (img) {
        const scale = Math.max(cardW / img.width, cardH / img.height);
        const sw = cardW / scale;
        const sh = cardH / scale;
        const sx = (img.width - sw) / 2;
        const sy = (img.height - sh) / 2;
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x, stripY, cardW, cardH, 12);
        ctx.clip();
        ctx.drawImage(img, sx, sy, sw, sh, x, stripY, cardW, cardH);
        ctx.restore();
      } else {
        ctx.fillStyle = isDarkPaper ? '#1E293B' : '#E2E8F0';
        ctx.fillRect(x, stripY, cardW, cardH);
      }
      ctx.fillStyle = isDarkPaper ? '#94A3B8' : '#64748B';
      ctx.font = '500 18px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(mem.title.slice(0, 34), x, stripY + cardH + 14);
    }
  }

  ctx.fillStyle = paper.hexInk;
  ctx.font = '600 28px "Fraunces", Georgia, serif';
  ctx.fillText(`— ${capsule.author}`, 112, height - 156);

  ctx.fillStyle = isDarkPaper ? '#94A3B8' : '#64748B';
  ctx.font = '400 19px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(
    `Sealed ${formatLongDate(capsule.createdDate)}  ·  Unlocks ${formatLongDate(capsule.unlockDate)}`,
    112,
    height - 108
  );

  const safeSlug = capsule.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);

  const link = document.createElement('a');
  link.download = `capsule-${safeSlug || 'keepsake'}.png`;
  link.href = canvas.toDataURL('image/png');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return true;
}
