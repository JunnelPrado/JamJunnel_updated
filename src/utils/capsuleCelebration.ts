import type { CapsuleSealColor } from '../types';
import { SEAL_STYLES } from './capsules';

export type CapsuleCelebrationMode = 'unlock' | 'open';

export type ConfettiShape = 'ribbon' | 'rect' | 'circle';

export interface ConfettiParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  aspect: number;
  color: string;
  rotation: number;
  rotationSpeed: number;
  tilt: number;
  tiltSpeed: number;
  gravity: number;
  drag: number;
  shape: ConfettiShape;
  life: number;
  maxLife: number;
}

const GOLD_ACCENTS = ['#F59E0B', '#FDE68A', '#FFFBEB'] as const;
const SOFT_ACCENTS: Record<CapsuleSealColor, ReadonlyArray<string>> = {
  cobalt: ['#1E40AF', '#3B82F6', '#93C5FD'],
  burgundy: ['#881337', '#E11D48', '#FDA4AF'],
  forest: ['#14532D', '#10B981', '#A7F3D0'],
  amber: ['#92400E', '#F59E0B', '#FCD34D'],
  slate: ['#334155', '#64748B', '#CBD5E1'],
};

export function buildConfettiPalette(sealColor: CapsuleSealColor = 'cobalt'): string[] {
  const sealHex = SEAL_STYLES[sealColor]?.hex || SEAL_STYLES.cobalt.hex;
  const tones = SOFT_ACCENTS[sealColor] || SOFT_ACCENTS.cobalt;
  return Array.from(new Set([sealHex, ...tones, ...GOLD_ACCENTS]));
}

export function getCelebrationParticleCount(mode: CapsuleCelebrationMode): number {
  return mode === 'unlock' ? 96 : 42;
}

export function getCelebrationDurationMs(mode: CapsuleCelebrationMode): number {
  return mode === 'unlock' ? 3200 : 2100;
}

function seededRandom(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function generateConfettiParticles(options: {
  mode: CapsuleCelebrationMode;
  width: number;
  height: number;
  sealColor?: CapsuleSealColor;
  seed?: number;
}): ConfettiParticle[] {
  const { mode, width, height, sealColor = 'cobalt', seed = Date.now() } = options;
  const w = Math.max(320, width);
  const h = Math.max(320, height);
  const rand = seededRandom(seed);
  const palette = buildConfettiPalette(sealColor);
  const count = getCelebrationParticleCount(mode);
  const shapes: ConfettiShape[] = ['ribbon', 'rect', 'circle'];
  const particles: ConfettiParticle[] = [];

  for (let i = 0; i < count; i += 1) {
    const color = palette[Math.floor(rand() * palette.length)];
    const shape = shapes[Math.floor(rand() * shapes.length)];
    const isUnlock = mode === 'unlock';

    let x: number;
    let y: number;
    let angle: number;
    let speed: number;

    if (isUnlock) {
      // Three-point burst: center wax-seal burst + twin celebratory side plumes
      const lane = i % 3;
      if (lane === 0) {
        x = w * 0.5 + (rand() - 0.5) * 40;
        y = h * 0.44 + (rand() - 0.5) * 20;
        angle = -Math.PI + rand() * Math.PI * 2;
        speed = 240 + rand() * 440;
      } else if (lane === 1) {
        x = w * 0.24 + (rand() - 0.5) * 30;
        y = h * 0.58;
        angle = -Math.PI * (0.28 + rand() * 0.24);
        speed = 320 + rand() * 420;
      } else {
        x = w * 0.76 + (rand() - 0.5) * 30;
        y = h * 0.58;
        angle = -Math.PI * (0.48 + rand() * 0.24);
        speed = 320 + rand() * 420;
      }
    } else {
      // Gentle fountain from upper center envelope crease when opening a saved letter
      x = w * 0.5 + (rand() - 0.5) * Math.min(260, w * 0.42);
      y = h * 0.26 + (rand() - 0.5) * 24;
      angle = -Math.PI * (0.2 + rand() * 0.6);
      speed = 130 + rand() * 260;
    }

    const maxLife = isUnlock ? 2.1 + rand() * 1.1 : 1.35 + rand() * 0.75;

    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - (isUnlock ? 90 : 40),
      size: shape === 'circle' ? 4 + rand() * 4 : 6 + rand() * 5,
      aspect: shape === 'ribbon' ? 0.36 : shape === 'rect' ? 0.62 : 1,
      color,
      rotation: rand() * Math.PI * 2,
      rotationSpeed: (rand() - 0.5) * 8,
      tilt: rand() * Math.PI * 2,
      tiltSpeed: 3 + rand() * 6,
      gravity: isUnlock ? 390 + rand() * 160 : 280 + rand() * 120,
      drag: 0.985 - rand() * 0.012,
      shape,
      life: 0,
      maxLife,
    });
  }

  return particles;
}

export function stepConfettiParticle(p: ConfettiParticle, dt: number): boolean {
  const safeDt = Math.max(0, Math.min(dt, 0.05));
  p.life += safeDt;
  if (p.life >= p.maxLife) return false;

  const dragFactor = Math.pow(p.drag, safeDt * 60);
  p.vx *= dragFactor;
  p.vy = p.vy * dragFactor + p.gravity * safeDt;
  // Subtle fluttering sway as paper slows down
  p.x += p.vx * safeDt + Math.sin(p.tilt) * 14 * safeDt;
  p.y += p.vy * safeDt;
  p.rotation += p.rotationSpeed * safeDt;
  p.tilt += p.tiltSpeed * safeDt;
  return true;
}
