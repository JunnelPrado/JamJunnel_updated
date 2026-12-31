import type { CapsuleMusicMood } from '../types';

export interface CapsuleMoodMeta {
  id: CapsuleMusicMood;
  label: string;
  description: string;
  searchQuery: string;
}

export const CAPSULE_MUSIC_MOODS: ReadonlyArray<CapsuleMoodMeta> = [
  { id: 'none', label: 'Quiet', description: 'No ambient sound', searchQuery: '' },
  {
    id: 'acoustic',
    label: 'Acoustic Guitar',
    description: 'Warm fingerpicked chords',
    searchQuery: 'acoustic guitar love song',
  },
  {
    id: 'rain',
    label: 'Gentle Rain',
    description: 'Soft rainfall & warm hush',
    searchQuery: 'soft rain ambient relaxing',
  },
  {
    id: 'lofi',
    label: 'Lo-Fi Romance',
    description: 'Dreamy Rhodes & vinyl warmth',
    searchQuery: 'lofi chill romance instrumental',
  },
  {
    id: 'piano',
    label: 'Warm Piano',
    description: 'Slow tender keys',
    searchQuery: 'soft romantic piano instrumental',
  },
  {
    id: 'musicbox',
    label: 'Music Box',
    description: 'Delicate chime melody',
    searchQuery: 'music box lullaby instrumental',
  },
];

export const AMBIENT_PREF_STORAGE_KEY = 'jam_junnel_capsule_ambient_v1';

export const MAX_VOICE_NOTE_BYTES = 480 * 1024;
export const MAX_VOICE_NOTE_DATA_URL_LENGTH = 740000;
export const MAX_VOICE_NOTE_SECONDS = 30;

export function normalizeCapsuleMusicMood(raw: unknown): CapsuleMusicMood {
  if (raw === 'acoustic' || raw === 'rain' || raw === 'lofi' || raw === 'piano' || raw === 'musicbox') {
    return raw;
  }
  return 'none';
}

export function getMoodMeta(mood: CapsuleMusicMood): CapsuleMoodMeta {
  return CAPSULE_MUSIC_MOODS.find((m) => m.id === mood) || CAPSULE_MUSIC_MOODS[0];
}

export function getMoodViralSearchQuery(mood: CapsuleMusicMood): string {
  const meta = getMoodMeta(mood);
  return meta.searchQuery || 'acoustic love song viral';
}

export function clampVolume(value: number, fallback = 0.55): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(1, value));
}

export function formatVoiceDuration(sec: number | undefined): string {
  const safe = Math.max(0, Math.round(Number.isFinite(sec) ? Number(sec) : 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function makeCapsuleHeartDocId(capsuleId: string, visitorId: string): string {
  const safeCap = capsuleId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 60);
  const safeVis = visitorId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 60);
  return `${safeCap}__${safeVis}`;
}

export interface AmbientPlayerHandle {
  setVolume: (volume: number) => void;
  stop: () => void;
}

/**
 * Pure Web Audio API ambient mood synthesizer — zero external URLs, works offline,
 * fades smoothly on start, volume changes, and stop.
 */
export function startAmbientMood(
  mood: CapsuleMusicMood,
  initialVolume = 0.55
): AmbientPlayerHandle {
  if (mood === 'none' || typeof window === 'undefined') {
    return { setVolume: () => {}, stop: () => {} };
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return { setVolume: () => {}, stop: () => {} };

  const ctx = new AudioCtx();
  const master = ctx.createGain();
  const gainScale = mood === 'rain' ? 0.24 : 0.16;
  const targetGain = (v: number) => Math.max(0.0001, clampVolume(v) * gainScale);

  master.gain.setValueAtTime(0.0001, ctx.currentTime);
  master.gain.exponentialRampToValueAtTime(targetGain(initialVolume), ctx.currentTime + 0.9);
  master.connect(ctx.destination);

  const timers: number[] = [];
  const activeNodes: AudioNode[] = [];
  let stopped = false;

  const scheduleTone = (
    freq: number,
    duration: number,
    type: OscillatorType,
    peakGain: number,
    attack = 0.06,
    detuneCents = 0,
    lowpassHz?: number
  ) => {
    if (stopped) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (detuneCents) osc.detune.setValueAtTime(detuneCents, now);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(peakGain, now + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    if (lowpassHz) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(lowpassHz, now);
      osc.connect(filter);
      filter.connect(env);
    } else {
      osc.connect(env);
    }
    env.connect(master);
    osc.start(now);
    osc.stop(now + duration + 0.08);
  };

  if (mood === 'acoustic') {
    // Warm fingerpicked acoustic guitar progression: Gmaj7 - Em7 - Cmaj7 - D6
    const patterns = [
      [196.0, 246.94, 293.66, 369.99, 293.66, 246.94],
      [164.81, 246.94, 293.66, 329.63, 293.66, 246.94],
      [130.81, 196.0, 246.94, 329.63, 246.94, 196.0],
      [146.83, 220.0, 246.94, 293.66, 220.0, 185.0],
    ];
    let chordIdx = 0;
    const playBar = () => {
      if (stopped) return;
      const notes = patterns[chordIdx % patterns.length];
      chordIdx += 1;
      notes.forEach((f, i) => {
        const t = window.setTimeout(() => {
          scheduleTone(f, 2.2, 'triangle', 0.28, 0.018, 0, 1650);
          scheduleTone(f * 2, 0.9, 'sine', 0.06, 0.01, 4, 2400);
        }, i * 380);
        timers.push(t);
      });
    };
    playBar();
    timers.push(window.setInterval(playBar, 2400));
  } else if (mood === 'rain') {
    // Layered gentle pink-noise rainfall with subtle soft roof resonance
    const bufferSize = ctx.sampleRate * 3;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < bufferSize; i += 1) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.035) * 0.72;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(1050, ctx.currentTime);

    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.setValueAtTime(180, ctx.currentTime);

    noise.connect(highpass);
    highpass.connect(lowpass);
    lowpass.connect(master);
    noise.start();
    activeNodes.push(noise, highpass, lowpass);
  } else if (mood === 'lofi') {
    // Soft Rhodes-style dreamy chords + gentle bass warmth + subtle vinyl crackle
    const chords = [
      { bass: 130.81, keys: [246.94, 293.66, 329.63, 392.0] }, // Cmaj9
      { bass: 110.0, keys: [196.0, 246.94, 261.63, 329.63] }, // Am9
      { bass: 87.31, keys: [174.61, 220.0, 261.63, 329.63] }, // Fmaj7
      { bass: 98.0, keys: [196.0, 220.0, 293.66, 329.63] }, // G11
    ];
    let idx = 0;
    const playChord = () => {
      if (stopped) return;
      const c = chords[idx % chords.length];
      idx += 1;
      scheduleTone(c.bass, 3.6, 'sine', 0.24, 0.25, 0, 320);
      c.keys.forEach((f, i) => {
        const t = window.setTimeout(() => {
          scheduleTone(f, 3.3, 'triangle', 0.14, 0.14, (i % 2 === 0 ? -5 : 5), 980);
        }, i * 110);
        timers.push(t);
      });
    };
    playChord();
    timers.push(window.setInterval(playChord, 3800));

    // Gentle lo-fi vinyl texture
    const crackleLen = ctx.sampleRate * 2;
    const crackleBuf = ctx.createBuffer(1, crackleLen, ctx.sampleRate);
    const cd = crackleBuf.getChannelData(0);
    for (let i = 0; i < crackleLen; i += 1) {
      cd[i] = Math.random() > 0.9985 ? (Math.random() * 2 - 1) * 0.22 : (Math.random() * 2 - 1) * 0.008;
    }
    const crackle = ctx.createBufferSource();
    crackle.buffer = crackleBuf;
    crackle.loop = true;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(2200, ctx.currentTime);
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.08, ctx.currentTime);
    crackle.connect(hp);
    hp.connect(cg);
    cg.connect(master);
    crackle.start();
    activeNodes.push(crackle, hp, cg);
  } else if (mood === 'piano') {
    const chords = [
      [261.63, 329.63, 392.0, 493.88],
      [220.0, 261.63, 329.63, 392.0],
      [174.61, 220.0, 261.63, 329.63],
      [196.0, 246.94, 293.66, 392.0],
    ];
    let chordIdx = 0;
    const trigger = () => {
      if (stopped) return;
      const chord = chords[chordIdx % chords.length];
      chordIdx += 1;
      chord.forEach((f, i) => {
        const t = window.setTimeout(
          () => scheduleTone(f, 3.8, 'triangle', 0.2, 0.12, 0, 1400),
          i * 320
        );
        timers.push(t);
      });
    };
    trigger();
    timers.push(window.setInterval(trigger, 4400));
  } else if (mood === 'musicbox') {
    const melody = [523.25, 659.25, 783.99, 659.25, 880.0, 783.99, 659.25, 587.33];
    let step = 0;
    const trigger = () => {
      if (stopped) return;
      const freq = melody[step % melody.length];
      step += 1;
      scheduleTone(freq, 2.2, 'sine', 0.24, 0.015);
      scheduleTone(freq * 2, 1.1, 'sine', 0.06, 0.01);
    };
    trigger();
    timers.push(window.setInterval(trigger, 1150));
  }

  return {
    setVolume: (volume: number) => {
      if (stopped) return;
      try {
        const now = ctx.currentTime;
        master.gain.cancelScheduledValues(now);
        master.gain.setTargetAtTime(targetGain(volume), now, 0.08);
      } catch {
        // ignore audio context volume error
      }
    },
    stop: () => {
      if (stopped) return;
      stopped = true;
      timers.forEach((t) => {
        window.clearTimeout(t);
        window.clearInterval(t);
      });
      try {
        const now = ctx.currentTime;
        master.gain.cancelScheduledValues(now);
        master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), now);
        master.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
      } catch {
        // ignore audio context shutdown error
      }
      window.setTimeout(() => {
        activeNodes.forEach((node) => {
          try {
            if ('stop' in node && typeof (node as AudioBufferSourceNode).stop === 'function') {
              (node as AudioBufferSourceNode).stop();
            }
            node.disconnect();
          } catch {
            // ignore
          }
        });
        ctx.close().catch(() => {});
      }, 420);
    },
  };
}

function getAudioContextCtor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext ||
    null
  );
}

/**
 * Plays a gentle paper-flap rustle + warm two-note bell chime when opening an already-unlocked capsule.
 */
export function playCapsuleOpenSound(volume = 0.55): void {
  const safeVol = clampVolume(volume, 0.55);
  if (safeVol <= 0.001) return;
  const AudioCtx = getAudioContextCtor();
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(safeVol * 0.22, now);
    master.connect(ctx.destination);

    // Subtle soft paper envelope whoosh
    const noiseLen = Math.floor(ctx.sampleRate * 0.16);
    const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < noiseLen; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / noiseLen);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(2200, now + 0.14);
    filter.Q.setValueAtTime(0.9, now);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, now);
    ng.gain.exponentialRampToValueAtTime(0.28, now + 0.03);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    noise.connect(filter);
    filter.connect(ng);
    ng.connect(master);
    noise.start(now);

    // Gentle warm two-note chime (G5 -> D6)
    const notes = [
      { freq: 783.99, delay: 0.04, dur: 0.9, gain: 0.34 },
      { freq: 1174.66, delay: 0.16, dur: 1.15, gain: 0.26 },
    ];
    notes.forEach(({ freq, delay, dur, gain }) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + delay);
      env.gain.setValueAtTime(0.0001, now + delay);
      env.gain.exponentialRampToValueAtTime(gain, now + delay + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, now + delay + dur);
      osc.connect(env);
      env.connect(master);
      osc.start(now + delay);
      osc.stop(now + delay + dur + 0.05);
    });

    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1500);
  } catch {
    // Gracefully skip SFX if audio is blocked
  }
}

/**
 * Plays a crisp wax-seal pop + ascending celebratory harp/chime sparkle when unlocking a sealed capsule.
 */
export function playCapsuleUnsealSound(volume = 0.55): void {
  const safeVol = clampVolume(volume, 0.55);
  if (safeVol <= 0.001) return;
  const AudioCtx = getAudioContextCtor();
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(safeVol * 0.25, now);
    master.connect(ctx.destination);

    // 1. Tactile wax-seal break pop
    const popOsc = ctx.createOscillator();
    const popEnv = ctx.createGain();
    popOsc.type = 'triangle';
    popOsc.frequency.setValueAtTime(340, now);
    popOsc.frequency.exponentialRampToValueAtTime(95, now + 0.09);
    popEnv.gain.setValueAtTime(0.0001, now);
    popEnv.gain.exponentialRampToValueAtTime(0.45, now + 0.012);
    popEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    popOsc.connect(popEnv);
    popEnv.connect(master);
    popOsc.start(now);
    popOsc.stop(now + 0.12);

    // 2. Crisp paper unfold swoosh
    const noiseLen = Math.floor(ctx.sampleRate * 0.28);
    const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < noiseLen; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / noiseLen);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(750, now + 0.03);
    filter.frequency.exponentialRampToValueAtTime(2800, now + 0.28);
    filter.Q.setValueAtTime(0.75, now + 0.03);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, now + 0.03);
    ng.gain.exponentialRampToValueAtTime(0.32, now + 0.08);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.29);
    noise.connect(filter);
    filter.connect(ng);
    ng.connect(master);
    noise.start(now + 0.03);

    // 3. Ascending celebration arpeggio (Cmaj9 sparkle)
    const arpeggio = [
      { freq: 523.25, delay: 0.06, dur: 1.0, gain: 0.26 }, // C5
      { freq: 659.25, delay: 0.13, dur: 1.0, gain: 0.26 }, // E5
      { freq: 783.99, delay: 0.2, dur: 1.05, gain: 0.28 }, // G5
      { freq: 987.77, delay: 0.28, dur: 1.15, gain: 0.26 }, // B5
      { freq: 1174.66, delay: 0.36, dur: 1.3, gain: 0.24 }, // D6
      { freq: 1318.51, delay: 0.45, dur: 1.45, gain: 0.22 }, // E6
    ];
    arpeggio.forEach(({ freq, delay, dur, gain }) => {
      const osc = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const env = ctx.createGain();
      const ovEnv = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + delay);
      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(freq * 2, now + delay);

      env.gain.setValueAtTime(0.0001, now + delay);
      env.gain.exponentialRampToValueAtTime(gain, now + delay + 0.018);
      env.gain.exponentialRampToValueAtTime(0.0001, now + delay + dur);

      ovEnv.gain.setValueAtTime(0.0001, now + delay);
      ovEnv.gain.exponentialRampToValueAtTime(gain * 0.18, now + delay + 0.015);
      ovEnv.gain.exponentialRampToValueAtTime(0.0001, now + delay + dur * 0.5);

      osc.connect(env);
      overtone.connect(ovEnv);
      env.connect(master);
      ovEnv.connect(master);

      osc.start(now + delay);
      overtone.start(now + delay);
      osc.stop(now + delay + dur + 0.05);
      overtone.stop(now + delay + dur * 0.5 + 0.05);
    });

    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 2200);
  } catch {
    // Gracefully skip SFX if audio is blocked
  }
}

