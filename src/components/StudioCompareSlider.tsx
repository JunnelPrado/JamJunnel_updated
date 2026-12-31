import { useRef, useState } from 'react';
import { MoveHorizontal } from 'lucide-react';

interface StudioCompareSliderProps {
  beforeSrc: string;
  afterSrc: string;
  beforeLabel?: string;
  afterLabel?: string;
  className?: string;
}

export function StudioCompareSlider({
  beforeSrc,
  afterSrc,
  beforeLabel = 'Before',
  afterLabel = 'After',
  className = '',
}: StudioCompareSliderProps) {
  const [splitPct, setSplitPct] = useState(50);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const updateFromClientX = (clientX: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
    setSplitPct(pct);
  };

  return (
    <div
      ref={containerRef}
      data-testid="studio-compare-slider"
      onPointerDown={(e) => {
        draggingRef.current = true;
        updateFromClientX(e.clientX);
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!draggingRef.current) return;
        updateFromClientX(e.clientX);
      }}
      onPointerUp={() => {
        draggingRef.current = false;
      }}
      onPointerCancel={() => {
        draggingRef.current = false;
      }}
      className={`relative select-none overflow-hidden rounded-lg bg-slate-950 touch-none cursor-ew-resize ${className}`}
    >
      {/* After (edited) base layer */}
      <img
        src={afterSrc}
        alt="After editing"
        draggable={false}
        className="block max-h-[64vh] max-w-full w-auto h-auto object-contain pointer-events-none"
      />

      {/* Before (original) clipped layer */}
      <div
        className="pointer-events-none absolute inset-0 overflow-hidden"
        style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
      >
        <img
          src={beforeSrc}
          alt="Before editing"
          draggable={false}
          className="block h-full w-full object-contain pointer-events-none"
        />
      </div>

      {/* Labels */}
      <span className="pointer-events-none absolute left-3 top-3 rounded-md bg-slate-950/75 px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide text-white backdrop-blur-sm">
        {beforeLabel}
      </span>
      <span className="pointer-events-none absolute right-3 top-3 rounded-md bg-[#1E40AF]/90 px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide text-white backdrop-blur-sm">
        {afterLabel}
      </span>

      {/* Divider line & handle */}
      <div
        className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_8px_rgba(0,0,0,0.65)]"
        style={{ left: `${splitPct}%`, transform: 'translateX(-50%)' }}
      >
        <div className="absolute left-1/2 top-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-slate-950/85 text-white shadow-lg">
          <MoveHorizontal className="h-4 w-4" />
        </div>
      </div>

      {/* Accessible range input for keyboard control */}
      <input
        type="range"
        min={0}
        max={100}
        value={Math.round(splitPct)}
        aria-label="Before and after comparison position"
        onChange={(e) => setSplitPct(Number(e.target.value))}
        className="sr-only"
      />
    </div>
  );
}
