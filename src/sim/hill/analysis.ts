// K5: measuring a hill given as a polyline in metres (docs/06 §2): chord positions of P/K/HS, slopes, drop under the edge.
// Pure; used by tools/import-profile, the FIS generator tests and the tuner. Nothing here touches the physics.
import type { HillDefinition } from './definition';

export type Pt = [number, number];

/** ground Y (m) at x on a polyline; flat outside (same rule as profileFromMeters). */
export function groundAtM(p: readonly Pt[], x: number): number {
  const first = p[0] as Pt;
  const last = p[p.length - 1] as Pt;
  if (x <= first[0]) return first[1];
  if (x >= last[0]) return last[1];
  let lo = 0;
  let hi = p.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if ((p[mid] as Pt)[0] <= x) lo = mid;
    else hi = mid;
  }
  const a = p[lo] as Pt;
  const b = p[hi] as Pt;
  return b[0] === a[0] ? a[1] : a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
}

/** Slope angle in degrees at x (central difference over ±`w` m; positive = descending). */
export function slopeDeg(p: readonly Pt[], x: number, w = 2): number {
  return (Math.atan2(groundAtM(p, x + w) - groundAtM(p, x - w), 2 * w) * 180) / Math.PI;
}

/** First x ≥ 0 (step 0.05 m) whose chord from the edge (0, 0) reaches `d` metres; null when the profile ends before. */
export function xAtChord(p: readonly Pt[], d: number): number | null {
  const end = (p[p.length - 1] as Pt)[0];
  for (let x = 0; x <= end; x += 0.05) {
    const y = groundAtM(p, x);
    if (Math.hypot(x, y) >= d) return x;
  }
  return null;
}

export interface HillPoint {
  /** metres from the edge */
  x: number;
  y: number;
  chord: number;
  slopeDeg: number;
}

export interface HillReport {
  kr: number;
  hs: number;
  P: HillPoint | null;
  K: HillPoint | null;
  HS: HillPoint | null;
  /** how far the ground falls 1 m behind the edge, m (the physics detects the table as a drop > 3 px ≈ 0.7 m) */
  dropAt1m: number;
  /** x of the first profile point (start of the inrun), m */
  inrunStartX: number;
  /** slope of the inrun at its start and at the end of the table, degrees (≥ 0 = descending towards the edge) */
  inrunDeg: number;
  /** end of the profile, m */
  endX: number;
  lengthM: number;
  warnings: string[];
}

export const MIN_DROP_M = 0.9;
export const MIN_K_SLOPE_DEG = 32;

const point = (p: readonly Pt[], x: number): HillPoint => {
  const y = groundAtM(p, x);
  return { x, y, chord: Math.hypot(x, y), slopeDeg: slopeDeg(p, x) };
};

export function analyzeProfile(profile: readonly Pt[], kr: number, hs: number): HillReport {
  const warnings: string[] = [];
  const at = (d: number): HillPoint | null => {
    const x = xAtChord(profile, d);
    return x === null ? null : point(profile, x);
  };
  const P = at((2 / 3) * kr);
  const K = at(kr);
  const HS = at(hs);
  const first = profile[0] as Pt;
  const last = profile[profile.length - 1] as Pt;
  const dropAt1m = groundAtM(profile, 1) - groundAtM(profile, 0);

  if (profile.some((q, i) => i > 0 && q[0] <= (profile[i - 1] as Pt)[0])) warnings.push('X does not rise strictly along the profile');
  if (Math.abs(groundAtM(profile, 0)) > 1e-6) warnings.push('the profile does not pass through the take-off edge (0, 0)');
  if (dropAt1m < MIN_DROP_M) warnings.push(`drop under the edge ${dropAt1m.toFixed(2)} m < ${MIN_DROP_M} m (the take-off may not be detected)`);
  if (!K) warnings.push(`the profile is too short to reach K = ${kr} m`);
  else if (K.slopeDeg < MIN_K_SLOPE_DEG) warnings.push(`slope at K ${K.slopeDeg.toFixed(1)}° < ${MIN_K_SLOPE_DEG}° (fall risk is low, the hill may fly too far)`);
  if (K && K.slopeDeg > 40) warnings.push(`slope at K ${K.slopeDeg.toFixed(1)}° > 40° (very steep)`);
  if (!HS) warnings.push(`the profile is too short to reach HS = ${hs} m`);
  else if (K && HS.slopeDeg > K.slopeDeg - 3) warnings.push(`slope at HS ${HS.slopeDeg.toFixed(1)}° should be gentler than at K (${K.slopeDeg.toFixed(1)}°)`);
  if (profile.length < 2) warnings.push('the profile has fewer than 2 points');
  if (first[0] > -20) warnings.push(`the inrun is only ${(-first[0]).toFixed(0)} m long`);

  return {
    kr,
    hs,
    P,
    K,
    HS,
    dropAt1m,
    inrunStartX: first[0],
    inrunDeg: slopeDeg(profile, first[0] + 5),
    endX: last[0],
    lengthM: last[0] - first[0],
    warnings,
  };
}

export function analyzeHill(def: Pick<HillDefinition, 'profile' | 'kr' | 'hs'> & Partial<Pick<HillDefinition, 'pk' | 'takeoffEdgeX' | 'mapWidth'>>): HillReport {
  const r = analyzeProfile(def.profile, def.kr, def.hs);
  if (def.pk !== undefined && def.takeoffEdgeX !== undefined) {
    const playableM = ((def.mapWidth ?? 1024) - 30 - def.takeoffEdgeX) * (def.pk / 4);
    if (r.endX > playableM + 10) {
      r.warnings.push(`the profile runs to x ${r.endX.toFixed(0)} m but the run-out stops at ${playableM.toFixed(0)} m: add <line id="outrun-end"> or use --outrun`);
    }
  }
  return r;
}
