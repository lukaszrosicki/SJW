// Motion of a whole layer, set in the editor: drift in a loop (clouds, fog), sway, a wave running along it (a crowd), pulsing
// and blinking (a sun, lights). Render only: time is the clock of the screen, never of the simulation. Pure.

export type Motion =
  /** moves sideways for ever; what leaves one side comes back on the other (the loop is as long as the layer) */
  | { kind: 'drift'; speed: number }
  | { kind: 'sway'; dx: number; dy: number; period: number }
  /** a wave running along the layer: strips of it go up and down one after another */
  | { kind: 'wave'; amp: number; length: number; period: number }
  /** the opacity goes from 1 down to `min` and back */
  | { kind: 'pulse'; min: number; period: number }
  /** on for the part `on` of the period, off for the rest */
  | { kind: 'blink'; on: number; period: number };

export type MotionKind = Motion['kind'];

export const MOTION_KINDS: readonly { id: MotionKind; label: string }[] = [
  { id: 'drift', label: 'przesuw w pętli' },
  { id: 'sway', label: 'kołysanie' },
  { id: 'wave', label: 'falowanie' },
  { id: 'pulse', label: 'pulsowanie' },
  { id: 'blink', label: 'miganie' },
];

export const DEFAULT_MOTIONS: { readonly [K in MotionKind]: Extract<Motion, { kind: K }> } = {
  drift: { kind: 'drift', speed: 3 },
  sway: { kind: 'sway', dx: 1.5, dy: 0, period: 5 },
  wave: { kind: 'wave', amp: 0.8, length: 40, period: 1.6 },
  pulse: { kind: 'pulse', min: 0.7, period: 6 },
  blink: { kind: 'blink', on: 0.5, period: 1 },
};

/** the fields of a motion with their labels and limits (editor and normalising) */
export const MOTION_FIELDS: Record<MotionKind, readonly { key: string; label: string; min: number; max: number; step: number }[]> = {
  drift: [{ key: 'speed', label: 'prędkość, px/s (minus = w lewo)', min: -200, max: 200, step: 0.5 }],
  sway: [
    { key: 'dx', label: 'w bok, px', min: 0, max: 100, step: 0.5 },
    { key: 'dy', label: 'w pionie, px', min: 0, max: 100, step: 0.5 },
    { key: 'period', label: 'okres, s', min: 0.2, max: 120, step: 0.5 },
  ],
  wave: [
    { key: 'amp', label: 'wysokość fali, px', min: 0, max: 20, step: 0.2 },
    { key: 'length', label: 'długość fali, px', min: 8, max: 1000, step: 4 },
    { key: 'period', label: 'okres, s', min: 0.2, max: 60, step: 0.2 },
  ],
  pulse: [
    { key: 'min', label: 'najsłabiej (0–1)', min: 0, max: 1, step: 0.05 },
    { key: 'period', label: 'okres, s', min: 0.2, max: 120, step: 0.5 },
  ],
  blink: [
    { key: 'on', label: 'zapalone przez część okresu (0–1)', min: 0.05, max: 0.95, step: 0.05 },
    { key: 'period', label: 'okres, s', min: 0.1, max: 60, step: 0.1 },
  ],
};

/** a stored motion, clamped; undefined when it cannot be read */
export function normalizeMotion(raw: unknown): Motion | undefined {
  const o = raw as (Record<string, unknown> & { kind?: string }) | undefined;
  const kind = MOTION_KINDS.find((k) => k.id === o?.kind)?.id;
  if (!o || !kind) return undefined;
  const out: Record<string, unknown> = { ...DEFAULT_MOTIONS[kind] };
  for (const f of MOTION_FIELDS[kind]) {
    const v = o[f.key];
    if (typeof v === 'number' && Number.isFinite(v)) out[f.key] = Math.max(f.min, Math.min(f.max, v));
  }
  return out as Motion;
}

/** one copy of the layer to draw: moved by (dx, dy) layer px, with an opacity, optionally only the strip from x0 to x1 */
export interface MotionPart {
  dx: number;
  dy: number;
  alpha: number;
  strip?: [x0: number, x1: number];
}

const STILL: MotionPart = { dx: 0, dy: 0, alpha: 1 };
/** strips per wave length */
const WAVE_STRIPS = 6;

/** what to draw at time t (seconds) for a layer `width` px wide */
export function motionParts(m: Motion | undefined, t: number, width: number): MotionPart[] {
  if (!m) return [STILL];
  switch (m.kind) {
    case 'drift': {
      const at = (((m.speed * t) % width) + width) % width;
      return at === 0 ? [STILL] : [{ dx: at, dy: 0, alpha: 1 }, { dx: at - width, dy: 0, alpha: 1 }];
    }
    case 'sway': {
      const a = (2 * Math.PI * t) / m.period;
      return [{ dx: m.dx * Math.sin(a), dy: m.dy * Math.sin(2 * a), alpha: 1 }];
    }
    case 'wave': {
      const step = Math.max(4, m.length / WAVE_STRIPS);
      const out: MotionPart[] = [];
      for (let x = 0; x < width; x += step) {
        // only up: the bottom edge of the layer never shows a gap above the ground it stands on
        const dy = -m.amp * Math.max(0, Math.sin(2 * Math.PI * (t / m.period - (x + step / 2) / m.length)));
        out.push({ dx: 0, dy, alpha: 1, strip: [x, Math.min(width, x + step)] });
      }
      return out;
    }
    case 'pulse':
      return [{ dx: 0, dy: 0, alpha: m.min + (1 - m.min) * (0.5 + 0.5 * Math.cos((2 * Math.PI * t) / m.period)) }];
    case 'blink':
      return (((t / m.period) % 1) + 1) % 1 < m.on ? [STILL] : [];
  }
}
