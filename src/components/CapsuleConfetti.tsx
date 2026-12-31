import { useEffect, useRef } from 'react';
import type { CapsuleSealColor } from '../types';
import {
  generateConfettiParticles,
  stepConfettiParticle,
  type CapsuleCelebrationMode,
} from '../utils/capsuleCelebration';

interface CapsuleConfettiProps {
  /** Incrementing numeric key to trigger a fresh burst. `0` stays idle. */
  burstKey: number;
  mode: CapsuleCelebrationMode;
  sealColor: CapsuleSealColor;
}

export function CapsuleConfetti({ burstKey, mode, sealColor }: CapsuleConfettiProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (burstKey <= 0) return undefined;
    if (typeof window === 'undefined') return undefined;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return undefined;
    }

    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let width = window.innerWidth;
    let height = window.innerHeight;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    let particles = generateConfettiParticles({
      mode,
      width,
      height,
      sealColor,
      seed: Date.now() + burstKey * 997,
    });

    let rafId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;

      ctx.clearRect(0, 0, width, height);

      particles = particles.filter((p) => {
        const alive = stepConfettiParticle(p, dt);
        if (!alive) return false;

        const progress = p.life / p.maxLife;
        const alpha = progress > 0.68 ? Math.max(0, 1 - (progress - 0.68) / 0.32) : 1;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        // Simulate paper flutter flipping around its axis
        const wobble = Math.cos(p.tilt);
        ctx.scale(1, Math.max(0.22, Math.abs(wobble)));
        ctx.fillStyle = p.color;

        if (p.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.65, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const rw = p.size * 1.45;
          const rh = p.size * 1.45 * p.aspect;
          ctx.fillRect(-rw / 2, -rh / 2, rw, rh);
        }

        ctx.restore();
        return p.y < height + 60;
      });

      if (particles.length > 0) {
        rafId = window.requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      ctx.clearRect(0, 0, width, height);
    };
  }, [burstKey, mode, sealColor]);

  if (burstKey <= 0) return null;

  return (
    <canvas
      ref={canvasRef}
      data-testid="capsule-confetti-canvas"
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[70]"
    />
  );
}
