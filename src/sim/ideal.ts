// K5: the "ideal script" of the sim tests as library code (take-off 17 ticks before the edge, body angle held in 50…61,
// two-footed landing 20 px above the ground). Used by the hill tuner (tools/tune-hill) — the physics is not touched.
import { FALL_NONE } from './scoring';
import { NO_INPUT, createJump, result, step, type JumpInput, type JumpResult } from './jump';
import type { HillProfile } from './hill/profile';

export interface IdealOptions {
  gate?: number;
  /** take-off this many ticks before the edge */
  takeoffBefore?: number;
  angleHi?: number;
  angleLo?: number;
  landBelow?: number;
  /**
   * H2: forced wind in m/s, FIS sign (> 0 = headwind); null / missing = the seed's own wind. Constant like the dev panel's test wind:
   * only the starting WindState of the jump is replaced (the same way TrainingSession does it), the formulas are untouched.
   */
  windMs?: number | null;
}

/** Plays one ideal jump from the bar to the landing; returns the sim result (distance in dm, fall, …). */
export function playIdeal(hill: HillProfile, seed: number, opts: IdealOptions = {}): JumpResult {
  const takeoffBefore = opts.takeoffBefore ?? 17;
  let s = createJump(hill, { gate: opts.gate ?? 15 }, seed);
  if (opts.windMs !== undefined && opts.windMs !== null) {
    const ms = opts.windMs;
    const angle = ms > 0 ? 180 : 0;
    s.wind = { ...s.wind, rangeMin: angle, rangeMax: angle, angle, gustiness: 0, strength: Math.round(Math.abs(ms) * 10), rising: false, value: Math.round(-ms * 10) };
  }
  s = step(s, { ...NO_INPUT, start: true });
  let flightTicks = 0;
  for (let i = 0; i < 5000 && s.phase !== 'finished'; i++) {
    const inp: JumpInput = { ...NO_INPUT };
    if (s.phase === 'inrun' && s.takeoffTicks === 0 && -s.distX <= takeoffBefore * s.speedX * 0.01) inp.takeoff = true;
    if (s.phase === 'flight') {
      flightTicks++;
      if (s.bodyAngle > (opts.angleHi ?? 61)) inp.rotateForward = true;
      else if (s.bodyAngle < (opts.angleLo ?? 50)) inp.rotateBack = true;
      if (s.heightAboveGround <= (opts.landBelow ?? 20) && flightTicks > 100) inp.landTwoFeet = true;
    }
    s = step(s, inp);
  }
  return result(s);
}

export interface IdealStats {
  /** mean distance, m */
  mean: number;
  min: number;
  max: number;
  /** fraction of jumps longer than HS / that ended in a fall */
  overHs: number;
  falls: number;
  n: number;
}

export function idealStats(hill: HillProfile, hs: number, seeds = 30, opts: IdealOptions = {}): IdealStats {
  let sum = 0;
  let min = Infinity;
  let max = 0;
  let over = 0;
  let falls = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    const r = playIdeal(hill, seed, opts);
    const m = r.distanceDm / 10;
    sum += m;
    min = Math.min(min, m);
    max = Math.max(max, m);
    if (m > hs) over++;
    if (r.fall !== FALL_NONE) falls++;
  }
  return { mean: sum / seeds, min, max, overHs: over / seeds, falls: falls / seeds, n: seeds };
}

export type IdealWindMode = { kind: 'off' } | { kind: 'seed' } | { kind: 'range'; from: number; to: number };

/** wind (m/s, FIS) of seed number `i` of `n` for a mode: off = 0, seed = the jump's own, range = evenly spread over from…to */
export function windForSeed(mode: IdealWindMode, i: number, n: number): number | null {
  if (mode.kind === 'off') return 0;
  if (mode.kind === 'seed') return null;
  return n <= 1 ? mode.from : mode.from + ((mode.to - mode.from) * i) / (n - 1);
}

export interface IdealJump {
  seed: number;
  /** m, chord from the edge (as the sim measures it) */
  distance: number;
  fall: boolean;
  /** wind used, m/s FIS (null = the seed's own) */
  windMs: number | null;
}

/** H2: the individual ideal jumps (for the histogram / scatter); `idealStats` is the same thing summed up */
export function idealSeries(hill: HillProfile, seeds: number, mode: IdealWindMode, opts: IdealOptions = {}): IdealJump[] {
  const out: IdealJump[] = [];
  for (let i = 0; i < seeds; i++) {
    const windMs = windForSeed(mode, i, seeds);
    const r = playIdeal(hill, i + 1, { ...opts, windMs });
    out.push({ seed: i + 1, distance: r.distanceDm / 10, fall: r.fall !== FALL_NONE, windMs });
  }
  return out;
}

export function summarize(js: readonly IdealJump[], hs: number): IdealStats {
  const n = js.length;
  const d = js.map((j) => j.distance);
  return {
    mean: d.reduce((a, b) => a + b, 0) / Math.max(1, n),
    min: n ? Math.min(...d) : 0,
    max: n ? Math.max(...d) : 0,
    overHs: js.filter((j) => j.distance > hs).length / Math.max(1, n),
    falls: js.filter((j) => j.fall).length / Math.max(1, n),
    n,
  };
}
