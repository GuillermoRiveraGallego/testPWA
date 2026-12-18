/**
 * Sonidos suaves generados en el momento con Web Audio (sin archivos ni recursos externos).
 * El jugador puede silenciarlos; la preferencia se guarda en este dispositivo.
 *
 * El contexto de audio se crea con el primer sonido, que siempre llega desde un gesto del jugador
 * (los navegadores no dejan sonar nada antes).
 */

export type SoundName =
  | 'tap'
  | 'coin'
  | 'buy'
  | 'eat'
  | 'refuse'
  | 'level'
  | 'splash'
  | 'bubble'
  | 'sparkle'
  | 'plop'
  | 'sleep'
  | 'wake'
  | 'jump'
  | 'flip'
  | 'match'
  | 'catch'
  | 'fail'
  | 'win';

const MUTED_KEY = 'mysterpou:muted';
const MASTER_VOLUME = 0.22;

let context: AudioContext | null = null;
let master: GainNode | null = null;
let noise: AudioBuffer | null = null;
let muted = readMuted();
const listeners = new Set<() => void>();

function readMuted() {
  try {
    return window.localStorage.getItem(MUTED_KEY) === '1';
  } catch {
    return false;
  }
}

function audio(): AudioContext | null {
  if (muted) return null;
  try {
    if (!context) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      context = new Ctor();
      master = context.createGain();
      master.gain.value = MASTER_VOLUME;
      master.connect(context.destination);
    }
    if (context.state === 'suspended') void context.resume();
    return context;
  } catch {
    return null;
  }
}

/** Nota con envolvente suave. `slide` cambia la frecuencia hasta el final. */
function tone(
  ctx: AudioContext,
  {
    freq,
    start = 0,
    duration = 0.15,
    type = 'sine',
    volume = 1,
    slide,
  }: {
    freq: number;
    start?: number;
    duration?: number;
    type?: OscillatorType;
    volume?: number;
    slide?: number;
  },
) {
  const t0 = ctx.currentTime + start;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(slide, t0 + duration);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(volume, t0 + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(gain).connect(master ?? ctx.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

/** Ruido filtrado (mordiscos, agua). */
function hiss(
  ctx: AudioContext,
  {
    start = 0,
    duration = 0.12,
    freq = 1200,
    q = 1,
    volume = 0.6,
  }: {
    start?: number;
    duration?: number;
    freq?: number;
    q?: number;
    volume?: number;
  },
) {
  if (!noise) {
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const t0 = ctx.currentTime + start;
  const source = ctx.createBufferSource();
  source.buffer = noise;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  filter.Q.value = q;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(volume, t0 + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  source
    .connect(filter)
    .connect(gain)
    .connect(master ?? ctx.destination);
  source.start(t0, Math.random() * 0.5);
  source.stop(t0 + duration + 0.02);
}

const SOUNDS: Record<SoundName, (ctx: AudioContext) => void> = {
  tap: (ctx) => tone(ctx, { freq: 660, duration: 0.08, type: 'triangle', volume: 0.5 }),
  coin: (ctx) => {
    tone(ctx, { freq: 988, duration: 0.09, type: 'square', volume: 0.18 });
    tone(ctx, { freq: 1319, start: 0.07, duration: 0.22, type: 'square', volume: 0.18 });
  },
  buy: (ctx) => {
    tone(ctx, { freq: 784, duration: 0.08, type: 'triangle', volume: 0.5 });
    tone(ctx, { freq: 1047, start: 0.08, duration: 0.18, type: 'triangle', volume: 0.5 });
  },
  eat: (ctx) => {
    for (let i = 0; i < 4; i++) hiss(ctx, { start: i * 0.2, duration: 0.09, freq: 900, q: 2 });
  },
  refuse: (ctx) => {
    tone(ctx, { freq: 330, duration: 0.14, type: 'triangle', volume: 0.5, slide: 250 });
    tone(ctx, { freq: 300, start: 0.16, duration: 0.2, type: 'triangle', volume: 0.5, slide: 200 });
  },
  level: (ctx) => {
    [523, 659, 784, 1047].forEach((freq, i) =>
      tone(ctx, { freq, start: i * 0.1, duration: 0.3, type: 'triangle', volume: 0.55 }),
    );
    tone(ctx, { freq: 1319, start: 0.42, duration: 0.5, type: 'sine', volume: 0.4 });
  },
  splash: (ctx) => hiss(ctx, { duration: 0.35, freq: 2500, q: 0.6, volume: 0.35 }),
  bubble: (ctx) =>
    tone(ctx, { freq: 400 + Math.random() * 300, duration: 0.1, volume: 0.35, slide: 1100 }),
  sparkle: (ctx) => {
    [1568, 2093, 2637].forEach((freq, i) =>
      tone(ctx, { freq, start: i * 0.06, duration: 0.25, volume: 0.25 }),
    );
  },
  plop: (ctx) => {
    tone(ctx, { freq: 300, duration: 0.16, volume: 0.5, slide: 90 });
    hiss(ctx, { start: 0.04, duration: 0.08, freq: 500, q: 2, volume: 0.25 });
  },
  sleep: (ctx) => {
    tone(ctx, { freq: 523, duration: 0.4, volume: 0.35, slide: 392 });
    tone(ctx, { freq: 392, start: 0.35, duration: 0.6, volume: 0.3, slide: 262 });
  },
  wake: (ctx) => {
    tone(ctx, { freq: 392, duration: 0.15, type: 'triangle', volume: 0.45, slide: 523 });
    tone(ctx, { freq: 659, start: 0.15, duration: 0.25, type: 'triangle', volume: 0.45 });
  },
  jump: (ctx) => tone(ctx, { freq: 330, duration: 0.18, type: 'square', volume: 0.12, slide: 880 }),
  flip: (ctx) => hiss(ctx, { duration: 0.06, freq: 3000, q: 1.5, volume: 0.3 }),
  match: (ctx) => {
    tone(ctx, { freq: 784, duration: 0.1, type: 'triangle', volume: 0.45 });
    tone(ctx, { freq: 1175, start: 0.09, duration: 0.2, type: 'triangle', volume: 0.45 });
  },
  catch: (ctx) =>
    tone(ctx, { freq: 880, duration: 0.09, type: 'triangle', volume: 0.4, slide: 1320 }),
  fail: (ctx) =>
    tone(ctx, { freq: 220, duration: 0.35, type: 'sawtooth', volume: 0.12, slide: 110 }),
  win: (ctx) => {
    [659, 784, 988, 1319].forEach((freq, i) =>
      tone(ctx, { freq, start: i * 0.09, duration: 0.25, type: 'square', volume: 0.12 }),
    );
  },
};

export const sfx = {
  play(name: SoundName) {
    const ctx = audio();
    if (!ctx) return;
    try {
      SOUNDS[name](ctx);
    } catch {
      // Un sonido nunca debe romper el juego.
    }
  },
  isMuted: () => muted,
  setMuted(value: boolean) {
    muted = value;
    try {
      window.localStorage.setItem(MUTED_KEY, value ? '1' : '0');
    } catch {
      // Sin almacenamiento: dura hasta cerrar la app.
    }
    if (value) void context?.suspend();
    for (const listener of listeners) listener();
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
