export type ReelMotionPreset = 'zoom-in' | 'pan-right' | 'pull-back' | 'drift';

export interface ReelExportOptions {
  durationSec?: number; // default 5
  fps?: number; // default 30
  preset?: ReelMotionPreset;
  width?: number;
  height?: number;
  onProgress?: (pct: number) => void;
}

export interface ReelExportResult {
  blob: Blob;
  mimeType: string;
  extension: 'mp4' | 'webm';
  durationSec: number;
  width: number;
  height: number;
}

export function pickSupportedReelMimeType(): { mimeType: string; extension: 'mp4' | 'webm' } {
  const fallback = { mimeType: 'video/webm', extension: 'webm' as const };
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return fallback;
  }
  const candidates: Array<{ mimeType: string; extension: 'mp4' | 'webm' }> = [
    { mimeType: 'video/webm;codecs=vp9', extension: 'webm' },
    { mimeType: 'video/webm;codecs=vp8', extension: 'webm' },
    { mimeType: 'video/mp4;codecs=avc1.42E01E', extension: 'mp4' },
    { mimeType: 'video/mp4', extension: 'mp4' },
    { mimeType: 'video/webm', extension: 'webm' },
  ];
  for (const c of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(c.mimeType)) return c;
    } catch {
      // ignore unsupported query error
    }
  }
  return fallback;
}

export function computeReelFrameTransform(
  t: number,
  preset: ReelMotionPreset
): { scale: number; panX: number; panY: number } {
  const p = Math.max(0, Math.min(1, t));
  // Smooth ease-in-out cubic so motion starts and ends gently
  const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
  switch (preset) {
    case 'pan-right':
      return { scale: 1.12, panX: -0.05 + 0.1 * e, panY: 0 };
    case 'pull-back':
      return { scale: Math.max(1, 1.16 - 0.16 * e), panX: 0, panY: 0.01 * (1 - e) };
    case 'drift':
      return {
        scale: 1.06 + 0.08 * e,
        panX: -0.03 + 0.06 * e,
        panY: 0.025 - 0.05 * e,
      };
    case 'zoom-in':
    default:
      return { scale: 1.0 + 0.14 * e, panX: 0, panY: -0.015 * e };
  }
}

export async function exportCanvasAsMotionReel(
  sourceCanvas: HTMLCanvasElement,
  options: ReelExportOptions = {}
): Promise<ReelExportResult> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Video reel export is not supported in this browser.');
  }

  const durationSec = Math.max(3, Math.min(12, Math.round(options.durationSec ?? 5)));
  const fps = Math.max(24, Math.min(60, Math.round(options.fps ?? 30)));
  const preset: ReelMotionPreset = options.preset ?? 'zoom-in';

  // Cap reel resolution cleanly at 1920px long edge with even dimensions for codecs
  const srcW = Math.max(2, sourceCanvas.width);
  const srcH = Math.max(2, sourceCanvas.height);
  const maxLong = 1920;
  const fitScale = Math.min(1, maxLong / Math.max(srcW, srcH));
  const rawW = Math.round((options.width ?? srcW * fitScale) / 2) * 2;
  const rawH = Math.round((options.height ?? srcH * fitScale) / 2) * 2;
  const width = Math.max(320, rawW);
  const height = Math.max(320, rawH);

  const stage = document.createElement('canvas');
  stage.width = width;
  stage.height = height;
  const ctx = stage.getContext('2d');
  if (!ctx) throw new Error('Could not initialize video reel canvas.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const { mimeType, extension } = pickSupportedReelMimeType();
  const stream = stage.captureStream(fps);
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 6_000_000,
  });

  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const stopped = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: mimeType.split(';')[0] || 'video/webm' });
      if (blob.size === 0) {
        reject(new Error('Rendered reel was empty. Try a shorter duration or PNG export.'));
      } else {
        resolve(blob);
      }
    };
    recorder.onerror = () => reject(new Error('Video encoder failed while recording reel.'));
  });

  const renderFrame = (t: number) => {
    const { scale, panX, panY } = computeReelFrameTransform(t, preset);
    ctx.save();
    ctx.fillStyle = '#0B0F17';
    ctx.fillRect(0, 0, width, height);
    const dw = width * scale;
    const dh = height * scale;
    const maxShiftX = (dw - width) / 2;
    const maxShiftY = (dh - height) / 2;
    const dx = (width - dw) / 2 + panX * width * 0.5;
    const dy = (height - dh) / 2 + panY * height * 0.5;
    const clampedX = Math.max(width - dw, Math.min(0, dx));
    const clampedY = Math.max(height - dh, Math.min(0, dy));
    ctx.drawImage(sourceCanvas, clampedX, clampedY, dw, dh);

    // Subtle cinema fade-in (0..0.35s) and fade-out (last 0.4s)
    const fadeIn = Math.min(1, t / 0.08);
    const fadeOut = Math.min(1, (1 - t) / 0.09);
    const alpha = Math.max(0, 1 - Math.min(fadeIn, fadeOut));
    if (alpha > 0.005) {
      ctx.fillStyle = `rgba(11, 15, 23, ${alpha.toFixed(3)})`;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.restore();
    void maxShiftX;
    void maxShiftY;
  };

  renderFrame(0);
  recorder.start(100);

  const totalMs = durationSec * 1000;
  const startMs = performance.now();

  await new Promise<void>((resolve) => {
    const step = () => {
      const elapsed = performance.now() - startMs;
      const t = Math.min(1, elapsed / totalMs);
      renderFrame(t);
      options.onProgress?.(Math.round(t * 100));
      if (t >= 1) {
        resolve();
      } else {
        requestAnimationFrame(step);
      }
    };
    requestAnimationFrame(step);
  });

  if (recorder.state !== 'inactive') {
    recorder.stop();
  }
  stream.getTracks().forEach((tr) => tr.stop());

  const blob = await stopped;
  return {
    blob,
    mimeType: blob.type || mimeType,
    extension,
    durationSec,
    width,
    height,
  };
}
