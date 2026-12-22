// Wind and gate compensation (docs/17 §5). The metres per m/s of wind and per gate are measured once per hill with the CPU
// jumpers themselves from the jury gate (deterministic), or set by hand in the hill data. Points are metres × the value of a
// metre on the hill (metrePoints). All point values are x10.
import { roundHalfAway } from '../core';
import type { HillProfile } from '../hill';
import type { ModernTrack } from '../modern';
import { metrePoints } from '../scoring';
import { flyCpu, juryGateFor } from './jury';

export interface CompFactors {
  /** metres a 1 m/s headwind adds */
  headwind: number;
  /** metres a 1 m/s tailwind takes */
  tailwind: number;
  /** metres one gate up adds */
  gate: number;
}

/** the winds of the measurement, m/s: an ordinary day (competition.ts: up to 1.5) */
const WIND_PROBE = 1.2;
const GATE_PROBE = 3;
/** who measures: the positions of the strength list that decide a competition, two jumps each */
const PROBES: readonly number[] = [1, 4, 8, 13, 19, 26, 34, 43];

const cache = new WeakMap<ModernTrack, CompFactors>();

const round2 = (v: number): number => Math.round(v * 100) / 100;

/** the middle half of the values: a jumper who fails in one of the winds says nothing of the wind */
function typical(v: number[]): number {
  const s = [...v].sort((x, y) => x - y).slice(Math.floor(v.length / 4), Math.ceil((v.length * 3) / 4));
  return round2(Math.max(0, s.reduce((x, y) => x + y, 0) / s.length));
}

export function measureFactors(profile: HillProfile, t: ModernTrack): CompFactors {
  const hit = cache.get(t);
  if (hit) return hit;
  const jury = juryGateFor(profile, t);
  const up = Math.min(t.gateH.length, jury + GATE_PROBE);
  const low = Math.max(1, up - GATE_PROBE);
  const head: number[] = [];
  const tail: number[] = [];
  const gate: number[] = [];
  for (const [i, position] of [...PROBES, ...PROBES].entries()) {
    const fly = (g: number, wind: number): number => flyCpu(profile, t, g, 1000 + i * 77, wind, position);
    const calm = fly(jury, 0);
    head.push((fly(jury, WIND_PROBE) - calm) / WIND_PROBE);
    tail.push((calm - fly(jury, -WIND_PROBE)) / WIND_PROBE);
    gate.push((fly(up, 0) - (low === jury ? calm : fly(low, 0))) / (up - low));
  }
  const f = { headwind: typical(head), tailwind: typical(tail), gate: typical(gate) };
  cache.set(t, f);
  return f;
}

export const factorsFor = (profile: HillProfile, t: ModernTrack, override: Partial<CompFactors> = {}): CompFactors => ({ ...measureFactors(profile, t), ...override });

/** wind points x10 for the mean wind of a flight (m/s, FIS: + headwind): headwind takes points away */
export function windPoints(wind: number, f: CompFactors, K: number): number {
  const metres = wind * (wind > 0 ? f.headwind : f.tailwind);
  return roundHalfAway(-metres * metrePoints(K) * 10) || 0;
}

/** gate points x10: a higher gate than the jury's takes points away, a lower one adds them */
export function gatePoints(gate: number, juryGate: number, f: CompFactors, K: number): number {
  return roundHalfAway(-(gate - juryGate) * f.gate * metrePoints(K) * 10) || 0;
}

/** FIS: a gate lowered by the athlete's own choice is compensated only for a jump of at least 95% of HS */
export const OWN_GATE_HS_SHARE = 0.95;

/** the distance (dm) a jump from a lowered gate needs for its gate points */
export const ownGateMinDm = (hs: number): number => Math.ceil(hs * OWN_GATE_HS_SHARE * 10);

/**
 * gate points x10 of a jump. `start` = the gate the jury gave this jumper (competition.ts startGate): what lies between it and
 * the jury gate of the competition always counts. Any other gate is the jumper's own choice: a higher one always takes points
 * away, a lower one adds them only when the jump reaches 95% of HS (FIS, docs/17 §5).
 */
export function ownGatePoints(gate: number, start: number, juryGate: number, distanceDm: number, hs: number, f: CompFactors, K: number): number {
  const counts = gate < start && distanceDm < ownGateMinDm(hs) ? start : gate;
  return gatePoints(counts, juryGate, f, K);
}

/** docs/17 §5: the weakest third of a round starts from a gate worth this much of K more, the middle third from half of it */
export const WEAK_GATE_LIFT = 0.05;

/** gates above the jury's for the jumper `index` of `count` in the start order */
export function gateLift(index: number, count: number, f: CompFactors, K: number): number {
  const share = [1, 0.5, 0][Math.min(2, Math.floor((index * 3) / count))]!;
  return f.gate > 0 ? Math.round((share * WEAK_GATE_LIFT * K) / f.gate) : 0;
}
