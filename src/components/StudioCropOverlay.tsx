import { useRef } from 'react';
import {
  clampCropRect,
  computeStraightenScale,
  getCropAspectRatio,
  type CropAspectPreset,
  type NormalizedCropRect,
} from '../utils/studio';

interface StudioCropOverlayProps {
  src: string;
  aspectPreset: CropAspectPreset;
  crop: NormalizedCropRect;
  straightenDeg: number;
  naturalWidth: number;
  naturalHeight: number;
  onChange: (next: NormalizedCropRect) => void;
}

type DragMode = 'move' | 'nw' | 'ne' | 'sw' | 'se';

export function StudioCropOverlay({
  src,
  aspectPreset,
  crop,
  straightenDeg,
  naturalWidth,
  naturalHeight,
  onChange,
}: StudioCropOverlayProps) {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    mode: DragMode;
    startX: number;
    startY: number;
    startCrop: NormalizedCropRect;
  } | null>(null);

  const imgAspect = naturalHeight > 0 ? naturalWidth / naturalHeight : 1;
  const straightenScale = computeStraightenScale(straightenDeg, imgAspect);
  const targetRatio = getCropAspectRatio(aspectPreset);

  const beginDrag = (mode: DragMode, e: React.PointerEvent) => {
    e.stopPropagation();
    dragRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      startCrop: crop,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handleMove = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    const el = frameRef.current;
    if (!drag || !el) return;
    const bounds = el.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) return;

    const dx = (e.clientX - drag.startX) / bounds.width;
    const dy = (e.clientY - drag.startY) / bounds.height;
    const s = drag.startCrop;

    if (drag.mode === 'move') {
      onChange(clampCropRect({ x: s.x + dx, y: s.y + dy, w: s.w, h: s.h }));
      return;
    }

    let left = s.x;
    let top = s.y;
    let right = s.x + s.w;
    let bottom = s.y + s.h;

    if (drag.mode === 'nw' || drag.mode === 'sw') left = Math.max(0, Math.min(right - 0.12, s.x + dx));
    if (drag.mode === 'ne' || drag.mode === 'se') right = Math.min(1, Math.max(left + 0.12, s.x + s.w + dx));
    if (drag.mode === 'nw' || drag.mode === 'ne') top = Math.max(0, Math.min(bottom - 0.12, s.y + dy));
    if (drag.mode === 'sw' || drag.mode === 'se') bottom = Math.min(1, Math.max(top + 0.12, s.y + s.h + dy));

    let nextW = right - left;
    let nextH = bottom - top;

    if (targetRatio) {
      // Normalized crop ratio = targetRatio / imgAspect
      const normRatio = targetRatio / imgAspect;
      const desiredH = nextW / normRatio;
      if (desiredH <= 1 && (drag.mode === 'ne' || drag.mode === 'nw')) {
        top = Math.max(0, bottom - desiredH);
        nextH = bottom - top;
      } else if (desiredH <= 1) {
        bottom = Math.min(1, top + desiredH);
        nextH = bottom - top;
      } else {
        nextH = Math.min(1, desiredH);
        nextW = Math.min(1, nextH * normRatio);
      }
      if (drag.mode === 'nw' || drag.mode === 'sw') {
        left = Math.max(0, right - nextW);
      }
    }

    onChange(clampCropRect({ x: left, y: top, w: nextW, h: nextH }));
  };

  const endDrag = () => {
    dragRef.current = null;
  };

  const handleStyle =
    'absolute h-4 w-4 rounded-sm border-2 border-white bg-[#1E40AF] shadow-md touch-none';

  return (
    <div
      ref={frameRef}
      data-testid="studio-crop-overlay"
      onPointerMove={handleMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      className="relative inline-block max-h-[64vh] max-w-full overflow-hidden rounded-lg bg-slate-950 select-none"
    >
      <img
        src={src}
        alt="Crop and straighten preview"
        draggable={false}
        className="block max-h-[64vh] max-w-full w-auto h-auto pointer-events-none transition-transform duration-75"
        style={{
          transform: `rotate(${straightenDeg}deg) scale(${straightenScale})`,
        }}
      />

      {/* Dimmed mask outside crop box */}
      <div
        onPointerDown={(e) => beginDrag('move', e)}
        style={{
          left: `${crop.x * 100}%`,
          top: `${crop.y * 100}%`,
          width: `${crop.w * 100}%`,
          height: `${crop.h * 100}%`,
          boxShadow: '0 0 0 9999px rgba(2, 6, 23, 0.62)',
        }}
        className="absolute border-2 border-white cursor-move touch-none"
      >
        {/* Rule of thirds grid */}
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute inset-y-0 left-1/3 w-px bg-white/45" />
          <div className="absolute inset-y-0 left-2/3 w-px bg-white/45" />
          <div className="absolute inset-x-0 top-1/3 h-px bg-white/45" />
          <div className="absolute inset-x-0 top-2/3 h-px bg-white/45" />
        </div>

        {/* 4 Corner handles */}
        <button
          type="button"
          aria-label="Resize crop top left"
          onPointerDown={(e) => beginDrag('nw', e)}
          className={`${handleStyle} -left-2 -top-2 cursor-nwse-resize`}
        />
        <button
          type="button"
          aria-label="Resize crop top right"
          onPointerDown={(e) => beginDrag('ne', e)}
          className={`${handleStyle} -right-2 -top-2 cursor-nesw-resize`}
        />
        <button
          type="button"
          aria-label="Resize crop bottom left"
          onPointerDown={(e) => beginDrag('sw', e)}
          className={`${handleStyle} -left-2 -bottom-2 cursor-nesw-resize`}
        />
        <button
          type="button"
          aria-label="Resize crop bottom right"
          onPointerDown={(e) => beginDrag('se', e)}
          className={`${handleStyle} -right-2 -bottom-2 cursor-nwse-resize`}
        />
      </div>
    </div>
  );
}
