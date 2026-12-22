// How much of the jumper do the layers in front of him hide? (render only, pure). Measured apart from the contrast check:
// that one compares the jumper with what is BEHIND him, this one counts the pixels of the jumper that a front layer lies on.
// Light layers are not counted: they only brighten.
import type { ExtraInfo, JumperView } from '../../session';

/** the landing is the touchdown and this many ticks of the run-out after it (1.5 s) */
export const LANDING_TICKS = 105;
/** a frame counts as covered when at least this share of the jumper is hidden */
export const COVERED_SHARE = 0.25;
/** the warning: more than this share of the frames of a phase are covered ... */
export const WARN_COVERED_FRAMES = 0.1;
/** ... or in some frame at least this much of the jumper is hidden */
export const WARN_MAX_SHARE = 0.5;

export type CoverPhase = 'flight' | 'landing';

/** which phase a frame belongs to, null when it is not measured; `key` names the sim tick so it is counted once */
export function coverPhase(view: Pick<JumperView, 'air'> & { extra?: Pick<ExtraInfo, 't'> }): { phase: CoverPhase; key: string; tick: number } | null {
  const a = view.air;
  if (a) return a.height > 0 || a.ponn >= 25 ? { phase: 'flight', key: `f${a.ponn}:${a.ticks}`, tick: a.ponn + a.ticks } : null;
  const t = view.extra?.t;
  if (t === undefined || t >= LANDING_TICKS) return null;
  // after the flight: the ticks of the run-out go on from far above the flight counters
  return { phase: 'landing', key: `l${t}`, tick: 1e6 + t };
}

/**
 * `jumper` and `front` are RGBA pixels of the same area, each drawn alone on a transparent ground: the share of the jumper's
 * solid pixels under the front layers (a half transparent cover counts half). Null when the area holds no jumper pixel.
 */
export function coveredShare(jumper: ArrayLike<number>, front: ArrayLike<number>): number | null {
  let n = 0;
  let sum = 0;
  for (let i = 3; i < jumper.length; i += 4) {
    if ((jumper[i] as number) < 128) continue;
    n++;
    sum += (front[i] as number) / 255;
  }
  return n ? sum / n : null;
}

export interface PhaseCover {
  frames: number;
  /** frames with at least COVERED_SHARE hidden */
  covered: number;
  mean: number;
  max: number;
}

export interface CoverSummary {
  /** how many layers lie in front of the jumper (light layers left out) */
  layers: number;
  flight: PhaseCover;
  landing: PhaseCover;
  warning: boolean;
}

interface Sum {
  frames: number;
  covered: number;
  sum: number;
  max: number;
}
const empty = (): Sum => ({ frames: 0, covered: 0, sum: 0, max: 0 });
const phaseOf = (s: Sum): PhaseCover => ({ frames: s.frames, covered: s.covered, mean: s.frames ? s.sum / s.frames : 0, max: s.max });
const bad = (p: PhaseCover): boolean => p.max >= WARN_MAX_SHARE || (p.frames > 0 && p.covered / p.frames > WARN_COVERED_FRAMES);

/** collects the frames of one jump */
export class CoverTracker {
  private parts: Record<CoverPhase, Sum> = { flight: empty(), landing: empty() };
  private key = '';
  private tick = 0;

  reset(): void {
    this.parts = { flight: empty(), landing: empty() };
    this.key = '';
    this.tick = 0;
  }

  /** is this sim tick new? (the screen draws faster than the simulation) Counters that went back mean a new jump. */
  wants(key: string, tick: number): boolean {
    if (key === this.key) return false;
    if (tick < this.tick) this.reset();
    this.key = key;
    this.tick = tick;
    return true;
  }

  add(phase: CoverPhase, share: number): void {
    const p = this.parts[phase];
    p.frames++;
    p.sum += share;
    p.max = Math.max(p.max, share);
    if (share >= COVERED_SHARE) p.covered++;
  }

  summary(layers: number): CoverSummary {
    const flight = phaseOf(this.parts.flight);
    const landing = phaseOf(this.parts.landing);
    return { layers, flight, landing, warning: bad(flight) || bad(landing) };
  }
}

const pct = (v: number): string => `${Math.round(v * 100)}%`;

const phaseText = (label: string, p: PhaseCover): string =>
  p.frames ? `${label}: średnio ${pct(p.mean)}, najwięcej ${pct(p.max)}, klatki zasłonięte w ≥ ${pct(COVERED_SHARE)}: ${p.covered}/${p.frames}` : `${label}: jeszcze nie zmierzone`;

/** the report of the test jump (Polish UI) */
export function coverText(s: CoverSummary): string {
  if (!s.layers) return 'zasłanianie skoczka: brak warstw z przodu';
  if (!s.flight.frames && !s.landing.frames) return 'zasłanianie skoczka: zmierzę w locie';
  const head = s.warning ? '⚠ warstwy z przodu ZASŁANIAJĄ skoczka' : '✓ warstwy z przodu prawie nie zasłaniają skoczka';
  return `${head}\n${phaseText('w locie', s.flight)}\n${phaseText('lądowanie', s.landing)}`;
}
