// Modern (docs/10_FIZYKA_MODERN.md §2): the track the Modern physics rides, straight from a hill's metre profile
// (HillDefinition.profile, generator A). x forward, y DOWN, take-off edge T at (0, 0). No trig: segment directions are
// unit vectors (Math.sqrt), lookups are binary searches.
import { MODERN, G } from './constants';
import { cosDeg, sinDeg } from './dmath';

export type Pt = [number, number];

export interface Polyline {
  pts: Pt[];
  /** cumulative arc length at each point */
  s: number[];
}

export interface ModernTrack {
  id: string;
  /** K point (chord from T), m */
  K: number;
  /** hill size (chord from T), m */
  HS: number;
  /** inrun from its top to T = (0, 0) */
  inrun: Polyline;
  /** landing profile from just behind T to the end of the run-out */
  landing: Polyline;
  /** start gate heights above T, m; index 0 = gate 1 (lowest). Filled by placeGates. */
  gateH: number[];
  /** default gate (1-based) */
  defaultGate: number;
  /**
   * REAL target speed at the edge from the default gate, m/s (docs/10 §3): what the player sees, typical of a real hill of
   * this K (realSpeedKmh) or set in the hill data. Gates, the per-jump spread and the modifiers act on it.
   */
  vTarget: number;
  /** vTarget came from the hill data (km/h set by hand), not from the table */
  speedManual: boolean;
  /**
   * physics speed / real speed of this hill: calibrated once so that the "good" reference jumper flying at the real target
   * speed lands at K. The flight runs on the physics speed; the HUD shows the real one.
   */
  speedScale: number;
  /** design take-off angle α of the hill, degrees (FIS: w/30 + 7.4) and its unit vector (cos α, sin α), y down */
  takeoffDeg: number;
  takeoffDir: Pt;
  /** inrun gravity factor of this hill: MODERN.inrunGravity · (K/120)^inrunExp (rounded, computed once; docs/10 §3) */
  inrunG: number;
}

/** inrun gravity factor for a hill of this K (one power per hill, rounded to 1e-4 so the stored value is exact everywhere) */
export const inrunGForK = (K: number, gain: number = MODERN.inrunGravity, exp: number = MODERN.inrunExp): number =>
  Math.round(gain * Math.pow(K / 120, exp) * 10000) / 10000;

/** FIS Construction Norm 2018 §4.1: table angle of the program JUMP-3.5 (above w = 145 the norm stops; generator A holds it there) */
export const fisTableDeg = (K: number): number => Math.min(K, 145) / 30 + 7.4;

export function polyline(pts: Pt[]): Polyline {
  const s = [0];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1] as Pt;
    const b = pts[i] as Pt;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    s.push((s[i - 1] as number) + Math.sqrt(dx * dx + dy * dy));
  }
  return { pts, s };
}

/** Track from a profile polyline in metres (T at the origin): the points left of T are the inrun, right of it the landing. */
export function trackFromProfile(id: string, profile: readonly Pt[], K: number, HS: number, takeoffDeg = fisTableDeg(K), takeoffAngleMul: number = MODERN.takeoffAngleMul): ModernTrack {
  const inrun: Pt[] = [];
  const landing: Pt[] = [];
  for (const p of profile) {
    if (p[0] <= 0) inrun.push([p[0], p[1]]);
    else landing.push([p[0], p[1]]);
  }
  if (inrun.length < 2 || landing.length < 2) throw new Error(`${id}: profile needs an inrun and a landing around x = 0`);
  // T must end the inrun (generator A puts (0, 0) there; hand-drawn profiles may stop a little before)
  const last = inrun[inrun.length - 1] as Pt;
  if (last[0] < 0) inrun.push([0, last[1]]);
  // drop zero-length and backward steps (a vertical drop under T belongs to neither side)
  const clean = (pts: Pt[]): Pt[] => pts.filter((p, i) => i === 0 || p[0] > (pts[i - 1] as Pt)[0]);
  const a = takeoffDeg * takeoffAngleMul;
  const takeoffDir: Pt = [cosDeg(a), sinDeg(a)];
  return { id, K, HS, inrun: polyline(clean(inrun)), landing: polyline(clean(landing)), gateH: [], defaultGate: 15, vTarget: 0, speedManual: false, speedScale: 1, takeoffDeg, takeoffDir, inrunG: inrunGForK(K) };
}

/** index of the segment [i, i+1] containing x (x-monotone polyline); clamps to the ends */
export function segAtX(p: Polyline, x: number): number {
  const pts = p.pts;
  if (x <= (pts[0] as Pt)[0]) return 0;
  if (x >= (pts[pts.length - 1] as Pt)[0]) return pts.length - 2;
  let lo = 0;
  let hi = pts.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if ((pts[mid] as Pt)[0] <= x) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** ground y (down) on the landing profile at x; flat beyond the ends */
export function groundY(h: ModernTrack, x: number): number {
  const p = h.landing.pts;
  const first = p[0] as Pt;
  const last = p[p.length - 1] as Pt;
  if (x <= first[0]) return first[1];
  if (x >= last[0]) return last[1];
  const i = segAtX(h.landing, x);
  const a = p[i] as Pt;
  const b = p[i + 1] as Pt;
  return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
}

/** unit tangent (forward, y down) of the landing profile at x */
export function groundTangent(h: ModernTrack, x: number): Pt {
  const p = h.landing.pts;
  const i = segAtX(h.landing, x);
  const a = p[i] as Pt;
  const b = p[i + 1] as Pt;
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l = Math.sqrt(dx * dx + dy * dy);
  return [dx / l, dy / l];
}

/** chord distance from T (the K and HS points are defined this way in the game, docs/09 §6) */
export const chord = (x: number, y: number): number => Math.sqrt(x * x + y * y);

/** arc length along the inrun of the first point whose height above T is H (y = −H), scanning from the top */
export function inrunSAtHeight(h: ModernTrack, H: number): number {
  const p = h.inrun.pts;
  const yT = -H;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i] as Pt;
    const b = p[i + 1] as Pt;
    if (a[1] <= yT && b[1] >= yT && b[1] > a[1]) {
      const u = (yT - a[1]) / (b[1] - a[1]);
      return (h.inrun.s[i] as number) + u * ((h.inrun.s[i + 1] as number) - (h.inrun.s[i] as number));
    }
  }
  throw new Error(`gate height ${H} m does not fit the inrun of ${h.id}`);
}

/** point on the inrun at arc length s */
export function inrunPoint(h: ModernTrack, s: number): Pt {
  const S = h.inrun.s;
  const P = h.inrun.pts;
  if (s <= 0) return [(P[0] as Pt)[0], (P[0] as Pt)[1]];
  let lo = 0;
  let hi = S.length - 1;
  if (s >= (S[hi] as number)) return [(P[hi] as Pt)[0], (P[hi] as Pt)[1]];
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if ((S[mid] as number) <= s) lo = mid;
    else hi = mid;
  }
  const a = P[lo] as Pt;
  const b = P[lo + 1] as Pt;
  const u = (s - (S[lo] as number)) / ((S[lo + 1] as number) - (S[lo] as number));
  return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
}

/** height above T of the inrun at x (m from T, ≤ 0); clamped to the ends of the inrun */
export function inrunHeightAt(h: ModernTrack, x: number): number {
  const p = h.inrun.pts;
  const i = segAtX(h.inrun, x);
  const a = p[i] as Pt;
  const b = p[i + 1] as Pt;
  const u = Math.max(0, Math.min(1, (x - a[0]) / (b[0] - a[0])));
  return -(a[1] + (b[1] - a[1]) * u);
}

/** norm spacing of two gates in height, m (≤ 0.40 m) */
export const gateSpacing = (K: number): number => Math.min(0.4, 0.1 + 0.003 * K);

/**
 * typical speed at the edge of a real hill of this K, km/h (approximation of World Cup hills, linear between the points;
 * K90 ≈ 86, K120 ≈ 92, K185 ≈ 101, K240 ≈ 105). The default real target speed.
 */
const REAL_SPEED: readonly [number, number][] = [[15, 56], [40, 72], [60, 78], [90, 86], [120, 92], [140, 95], [185, 101], [240, 105], [300, 108]];
export function realSpeedKmh(K: number): number {
  const p = REAL_SPEED;
  if (K <= (p[0] as [number, number])[0]) return (p[0] as [number, number])[1];
  for (let i = 1; i < p.length; i++) {
    const [k1, v1] = p[i] as [number, number];
    if (K <= k1) {
      const [k0, v0] = p[i - 1] as [number, number];
      return v0 + ((v1 - v0) * (K - k0)) / (k1 - k0);
    }
  }
  return (p[p.length - 1] as [number, number])[1];
}

/**
 * REAL speed at the edge from gate g before the per-jump spread and the modifiers, m/s (docs/10 §3): the target speed of the
 * default gate, and for the other gates the energy of the norm gate spacing (v² ± 2·g·Δh per gate, ≈ 0.5 km/h per gate)
 */
export function gateSpeed(h: ModernTrack, g: number): number {
  const v2 = h.vTarget * h.vTarget + (g - h.defaultGate) * 2 * G * gateSpacing(h.K);
  return Math.sqrt(Math.max(1, v2));
}

/** height of the inrun top above T (the highest point of the inrun) */
export function inrunTopH(h: ModernTrack): number {
  let top = 0;
  for (const p of h.inrun.pts) top = Math.max(top, -p[1]);
  return top;
}
