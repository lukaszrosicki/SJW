// Modern A2: measures the shape of an SJ3 original (HillDefinition in metres) in the terms of the classic generator
// (classicProfile.ts): knoll length, landing angle, where the landing hill starts to flatten, the step under the edge, the flat
// before the edge, the inrun, the run-out. Pure (no DOM). The medians of the 20 originals are the generator's defaults.
import type { HillDefinition } from '../sim/hill/definition';


export type Pt = [number, number];

/** ground y (m, down) at x (m) on a polyline, flat outside */
export function yAt(p: readonly Pt[], x: number): number {
  if (x <= (p[0] as Pt)[0]) return (p[0] as Pt)[1];
  for (let i = 1; i < p.length; i++) {
    const b = p[i] as Pt;
    if (x <= b[0]) {
      const a = p[i - 1] as Pt;
      return b[0] - a[0] < 1e-9 ? b[1] : a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
    }
  }
  return (p[p.length - 1] as Pt)[1];
}

/** slope angle (degrees, > 0 downhill) at x, from a chord over ±half m (the originals are pixel stairs) */
export const slopeAt = (p: readonly Pt[], x: number, half = 1.5): number => (Math.atan2(yAt(p, x + half) - yAt(p, x - half), 2 * half) * 180) / Math.PI;

export interface ClassicShape {
  k: number;
  /** m per grid unit of the original (pk/4) */
  mPerUnit: number;
  /** largest landing angle (median of the steep part), degrees */
  slopeDeg: number;
  /** horizontal end of the knoll: first x where the slope reaches 90 % of slopeDeg, m (and / K) */
  knollX: number;
  /** last x of the steep part (slope ≥ 90 % of slopeDeg) and its hill distance (chord): where the hill starts to flatten */
  flattenX: number;
  flattenDist: number;
  /** end of the flattening: first x after flattenX with slope ≤ 1°, m */
  flatX: number;
  /** step under the edge (the drop over the first 0.5 m after the edge), m and grid units */
  stepM: number;
  stepUnits: number;
  /** horizontal flat right before the edge, m and grid units */
  flatLenM: number;
  flatLenUnits: number;
  /** the inrun: horizontal length from its start to the edge, its height, and the angle of its steepest 10 m, degrees */
  inrunX: number;
  inrunH: number;
  inrunDeg: number;
  /** run-out: from flatX to the end of the playable map, m */
  outrunM: number;
  /** slope angle (deg) normalised to slopeDeg at fixed fractions of the knoll / steep part / flattening */
  knollCurve: number[];
  steepCurve: number[];
  tailCurve: number[];
}

/** fractions at which the curves are sampled */
export const CURVE_T = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1] as const;

export function measureShape(def: Pick<HillDefinition, 'kr' | 'pk' | 'profile' | 'takeoffEdgeX' | 'mapWidth'>): ClassicShape {
  const p = def.profile as Pt[];
  const mpu = def.pk / 4;
  const land = p.filter((q) => q[0] > 0);
  const xEnd = (land[land.length - 1] as Pt)[0];
  const xs: number[] = [];
  for (let x = 2; x < xEnd - 2; x += 0.25) xs.push(x);
  const th = xs.map((x) => slopeAt(p, x));
  const maxTh = Math.max(...th);
  const steep = th.filter((t) => t >= 0.9 * maxTh);
  const slopeDeg = steep.slice().sort((a, b) => a - b)[steep.length >> 1] as number;
  const iK = th.findIndex((t) => t >= 0.9 * slopeDeg);
  let iF = iK;
  for (let i = iK; i < th.length; i++) if ((th[i] as number) >= 0.9 * slopeDeg) iF = i;
  let iE = th.length - 1;
  for (let i = iF; i < th.length; i++) {
    if ((th[i] as number) <= 1) {
      iE = i;
      break;
    }
  }
  const knollX = xs[iK] as number;
  const flattenX = xs[iF] as number;
  const flatX = xs[iE] as number;
  const curve = (a: number, b: number): number[] => CURVE_T.map((t) => slopeAt(p, a + (b - a) * t) / slopeDeg);
  const yEdge = yAt(p, 0);
  // flat before the edge: walk back while the ground stays at the edge height
  const inr = p.filter((q) => q[0] <= 0).reverse();
  let flatStart = 0;
  for (let i = 1; i < inr.length; i++) {
    if (Math.abs((inr[i - 1] as Pt)[1] - (inr[i] as Pt)[1]) > 1e-6) break;
    flatStart = (inr[i] as Pt)[0];
  }
  const x0 = (p[0] as Pt)[0];
  let inrunDeg = 0;
  for (let x = x0 + 5; x < flatStart - 5; x += 0.5) inrunDeg = Math.max(inrunDeg, (Math.atan2(yAt(p, x + 5) - yAt(p, x - 5), 10) * 180) / Math.PI);
  const mapEndX = ((def.mapWidth ?? 1024) - 30 - def.takeoffEdgeX) * mpu;
  return {
    k: def.kr,
    mPerUnit: mpu,
    slopeDeg,
    knollX,
    flattenX,
    flattenDist: Math.hypot(flattenX, yAt(p, flattenX) - yEdge),
    flatX,
    stepM: yAt(p, 0.5) - yEdge,
    stepUnits: (yAt(p, 0.5) - yEdge) / mpu,
    flatLenM: -flatStart,
    flatLenUnits: -flatStart / mpu,
    inrunX: -x0,
    inrunH: yEdge - (p[0] as Pt)[1],
    inrunDeg,
    outrunM: Math.max(0, mapEndX - flatX),
    knollCurve: curve(0, knollX),
    steepCurve: curve(knollX, flattenX),
    tailCurve: curve(flattenX, flatX),
  };
}

export const median = (v: readonly number[]): number => {
  const s = v.slice().sort((a, b) => a - b);
  const n = s.length;
  return n % 2 ? (s[n >> 1] as number) : ((s[n / 2 - 1] as number) + (s[n / 2] as number)) / 2;
};

/** the classic-generator parameters that rebuild an original's shape, at the original's own grid scale (pk/4) */
export function classicParamsOf(s: ClassicShape, name: string): {
  name: string; k: number; knollLen: number; slopeDeg: number; flattenAt: number; tailLen: number; step: number; flatLen: number; inrunLen: number; inrunDeg: number; mPerUnit: number;
} {
  const r1 = (v: number): number => Math.round(v * 10) / 10;
  return {
    name,
    k: s.k,
    knollLen: r1(s.knollX),
    slopeDeg: r1(s.slopeDeg),
    flattenAt: r1(s.flattenDist),
    tailLen: r1(Math.max(1, s.flatX - s.flattenX)),
    step: Math.round(s.stepM * 1000) / 1000,
    flatLen: r1(s.flatLenM),
    inrunLen: r1(s.inrunX),
    inrunDeg: r1(s.inrunDeg),
    mPerUnit: s.mPerUnit,
  };
}
