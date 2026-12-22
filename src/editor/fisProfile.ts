// Modern plan, step A: a jumping-hill profile computed from FIS-style parameters in METRES (grid scale from K: src/sim/hill/scale.ts)
// and written as the profile SVG of the hill pack (blue inrun, red take-off stroke, black landing + run-out), so the game and the
// art generator read it like a hand-drawn profile. Pure (no DOM), deterministic.
//
// Source of the formulas: FIS "Jumping Hills – Construction Norm 2018" (H.-H. Gasser, edition November 2018), cited below as
// "Norm 2018 §x". What the norm leaves to the JUMP-3.5 program (flight simulation: v0, β at K, L from the equivalent landing
// height) is replaced by OWN ESTIMATES, marked `est` in the code and listed in docs/09_GENERATOR_PROFILU.md.
// Coordinates: x right, y DOWN, origin = take-off edge T (like HillDefinition.profile). Angles in degrees, slope angle > 0 = downhill.

import { metersPerUnitForK } from '../sim/hill/scale';
import { geomSvg, type GeomSvg, type GeomSvgOptions, type ProfileGeom, type Pt } from '../sim/hillgen/profileGeom';

export type { Pt } from '../sim/hillgen/profileGeom';
export { MARK_COLOR } from '../sim/hillgen/profileGeom';
const G = 9.81;
const rad = (d: number): number => (d * Math.PI) / 180;
const deg = (r: number): number => (r * 180) / Math.PI;

/** SJ3: length of the horizontal flat before the edge, m, measured on the 20 originals (src/testdata/hills-v1/*.json) */
export const SJ3_FLAT_M = { otepaa: 6.7, garmisch: 6.9, chamonix: 7.2, lahti: 7.8, planica: 9.0, kuopio: 9.1, vikersund: 10.3, lillehammer: 11.9 } as const;
/** median of the 20 originals (6.7 … 11.9 m) */
export const SJ3_FLAT_MEDIAN = 8.45;

/** what lies above the highest gate (matters for the graphics behind the bar) */
export type TopKind = 'cut' | 'extend' | 'platform';

/**
 * The recipe: every `null` is "auto" (norm formula or estimate, see `resolveFis`). Saved as-is in the pack JSON (`recipe.params`).
 * Distances are FIS hill distances (w = 1.005 × chord, Norm 2018 §6.4).
 */
export interface FisParams {
  name: string;
  // ---- landing hill ----
  /** w: distance of the K point, m */
  w: number;
  /** HS: distance of L, m */
  hs: number;
  /** P distance, m (null: from l1 or estimate 0.75·w) */
  p: number | null;
  /** h/n (null: middle of the norm band) */
  hn: number | null;
  /** K coordinates from a certificate (both set: they win over w and h/n) */
  h: number | null;
  n: number | null;
  /** β at K, βP at P, βL at L, β0 at the base of the table (knoll start), degrees */
  beta: number | null;
  betaP: number | null;
  betaL: number | null;
  beta0: number | null;
  /** radius of the circular landing area P–L; set = one circle (βP, βL follow from it), null = two arcs from βP/β/βL */
  rL: number | null;
  /** arc lengths P–K and K–L (null: solved from the P and HS distances) */
  l1: number | null;
  l2: number | null;
  /** s: height of the table above the knoll at T, m */
  s: number | null;
  // ---- inrun ----
  /** γ inrun angle, α table angle (degrees), t table length, r1 radius at the end of the transition (E2), m */
  gamma: number | null;
  alpha: number | null;
  t: number | null;
  /**
   * SJ3 table (default true): a HORIZONTAL flat of `flatLen` m before the edge instead of the FIS table (t at α). Arcade decision of the
   * user: with the downhill FIS table the take-off is too hard (SJ3 originals: 6.7 m Otepää … 7.2 m Chamonix … 11.9 m Lillehammer).
   */
  tableFlat: boolean;
  /** length of the horizontal flat before the edge, m (null: 8.45 m, the median of the 20 SJ3 originals) */
  flatLen: number | null;
  r1: number | null;
  /** transition E1–E2: 0 = circle, 1 = curvature growing linearly from 0 (clothoid); null = the most clothoid-like that keeps the gates on the straight */
  r1Shape: number | null;
  /** e: inrun length highest gate → T, es: start zone (lowest → highest gate), gate spacing along the track, m */
  e: number | null;
  es: number | null;
  gateStep: number | null;
  /** above the highest gate: cut, the straight extended (tower / stairs) or a flat platform, `topLen` m long */
  top: TopKind;
  topLen: number;
  // ---- transition and run-out ----
  /** radius of the transition L–U at L and at U, m */
  r2L: number | null;
  r2: number | null;
  /** run-out after U: angle (> 0 downhill, < 0 uphill) and length a (null: Norm 2018 §6.4 braking steps) */
  outrunDeg: number;
  a: number | null;
  /** take-off speed, m/s (null: estimate); only used for the auto values t, r1, r2, a */
  v0: number | null;
}

export type Source = 'input' | 'norm' | 'est' | 'derived';

/** every parameter as a number, with where it came from */
export interface FisResolved {
  w: number; hs: number; p: number; hn: number; h: number; n: number;
  beta: number; betaP: number; betaL: number; beta0: number; rL: number | null; l1: number; l2: number; s: number;
  gamma: number; alpha: number; t: number; tableFlat: boolean; flatLen: number; tableDeg: number; tableLen: number; r1: number; r1Shape: number; e: number; es: number; gateStep: number; gates: number;
  r2L: number; r2: number; outrunDeg: number; a: number; v0: number;
  src: Partial<Record<keyof FisResolved, Source>>;
}

export interface FisNote {
  level: 'info' | 'warn' | 'bad';
  text: string;
}

export interface FisResult {
  params: FisParams;
  r: FisResolved;
  /** the whole profile in metres (T at 0,0): inrun from its top to T, then the landing from the base of the table */
  inrun: Pt[];
  landing: Pt[];
  /** named points, metres */
  pts: { T: Pt; base: Pt; E2: Pt; E1: Pt; A: Pt; B: Pt; P: Pt; K: Pt; L: Pt; U: Pt; end: Pt; top: Pt };
  /** gate positions on the track (lowest first), metres */
  gates: Pt[];
  /** where the jumper sits (middle gate), metres */
  start: Pt;
  /** measured back on the built profile */
  check: { pDist: number; kDist: number; hsDist: number; zU: number; hn: number; landingLen: number; inrunStraight: number; inrunCurveLen: number; transitionLen: number };
  notes: FisNote[];
}

export const FIS_DEFAULTS: FisParams = {
  name: 'Nowa skocznia',
  w: 120, hs: 133, p: null, hn: null, h: null, n: null,
  beta: null, betaP: null, betaL: null, beta0: null, rL: null, l1: null, l2: null, s: null,
  gamma: null, alpha: null, t: null, tableFlat: true, flatLen: null, r1: null, r1Shape: null, e: null, es: null, gateStep: null, top: 'platform', topLen: 4,
  r2L: null, r2: null, outrunDeg: 0, a: null, v0: null,
};

/** FIS distance of a point (Norm 2018 §6.4: w = 1.005·[T–P], the oblique distance) */
export const fisDist = (p: Pt): number => 1.005 * Math.hypot(p[0], p[1]);

/** displacement along an arc whose slope angle goes linearly from a0 to a1 (radians) over length len (a circle, or a straight line) */
function arcDisp(a0: number, a1: number, len: number): Pt {
  if (Math.abs(a1 - a0) < 1e-9) return [len * Math.cos(a0), len * Math.sin(a0)];
  const R = len / (a1 - a0);
  return [R * (Math.sin(a1) - Math.sin(a0)), R * (Math.cos(a0) - Math.cos(a1))];
}

/** points along such an arc from `from` (forward, x growing) */
function arcPts(from: Pt, a0: number, a1: number, len: number, step = 0.5): Pt[] {
  const n = Math.max(1, Math.ceil(len / step));
  const out: Pt[] = [];
  for (let i = 1; i <= n; i++) {
    const d = arcDisp(a0, a0 + ((a1 - a0) * i) / n, (len * i) / n);
    out.push([from[0] + d[0], from[1] + d[1]]);
  }
  return out;
}

/** smallest x in [lo, hi] with f(x) = 0 by bisection (f monotonic) */
function solve(f: (x: number) => number, lo: number, hi: number): number {
  let flo = f(lo);
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    const fm = f(mid);
    if (Math.sign(fm) === Math.sign(flo)) {
      lo = mid;
      flo = fm;
    } else hi = mid;
  }
  return (lo + hi) / 2;
}

/** the Norm 2018 §6.4 braking steps for the run-out length, with the speed at U given */
export function outrunLength(vU: number, outrunDeg: number): number {
  // 1. one second with a mean deceleration of 0.003·v²
  let v = vU;
  let d = 0;
  const dt = 0.01;
  for (let t = 0; t < 1; t += dt) {
    const dec = 0.003 * v * v;
    d += v * dt;
    v = Math.max(0, v - dec * dt);
  }
  // 2. 4.8 m/s² plus the slope (downhill accelerates, uphill brakes) until 18 m/s
  const acc = -4.8 + G * Math.sin(rad(outrunDeg));
  if (v > 18 && acc < 0) d += (18 * 18 - v * v) / (2 * acc);
  else if (v > 18) d += 400; // a downhill run-out that does not brake: no finite length, show a huge number
  // 3. hockey stop: 20 m;  4. a >= 45 m
  return Math.max(45, d + 20);
}

/** every auto parameter filled in (norm formula or estimate). The order matters: later values use earlier ones. */
export function resolveFis(p: FisParams): FisResolved {
  const src: FisResolved['src'] = {};
  const pick = <T>(key: keyof FisResolved, v: T | null, auto: () => T, kind: Source): T => {
    src[key] = v === null ? kind : 'input';
    return v === null ? auto() : v;
  };
  const w = p.w;
  const hs = p.hs;
  src.w = 'input';
  src.hs = 'input';
  // est: v0 grows with the hill (Ruka HS142: 24.7 m/s at w 120, Planica HS240 ≈ 29.4 m/s, small hills ≈ 12 m/s)
  const v0 = pick('v0', p.v0, () => 4.4 * Math.pow(w, 0.36), 'est');
  // Norm 2018 §4.1: the program calculates with α = w/30 + 7.4 (the norm is not for flying hills: above w 145 the value at 145, est)
  const alpha = pick('alpha', p.alpha, () => Math.min(w, 145) / 30 + 7.4, 'norm');
  // Norm 2018 §6.4: γ ≤ 35° recommended, ≥ 30° for w ≥ 90, ≥ 25° below, ≤ 32° for w < 30
  const gamma = pick('gamma', p.gamma, () => (w < 30 ? 30 : 35), 'norm');
  // Norm 2018 §4.2: w/800 + 0.400 ≤ h/n ≤ w/1000 + 0.480 → the middle of the band
  // (the band is given for K 20–130 m; flying hills use the band at w = 145, est)
  const wb = Math.min(w, 145);
  let hn = pick('hn', p.hn, () => (wb / 800 + 0.4 + wb / 1000 + 0.48) / 2, 'norm');
  let h: number;
  let n: number;
  if (p.h !== null && p.n !== null) {
    h = p.h;
    n = p.n;
    hn = h / n;
    src.h = src.n = 'input';
    src.hn = 'derived';
  } else {
    const chord = w / 1.005;
    n = chord / Math.sqrt(1 + hn * hn);
    h = hn * n;
    src.h = src.n = 'derived';
  }
  // est: β at K (the norm takes it from the equivalent landing height in JUMP-3.5)
  const beta = pick('beta', p.beta, () => (w >= 166 ? 33.5 : Math.min(35.5, 30 + w / 25)), 'est');
  // Norm 2018 §6.4: βP = β + 0.5·α − 2.5, at most 37°;  β0 = βP / 6
  const betaP = pick('betaP', p.betaP, () => Math.min(37, beta + 0.5 * alpha - 2.5), 'norm');
  const beta0 = pick('beta0', p.beta0, () => betaP / 6, 'norm');
  // est: βL from a K–L arc of radius 0.45·v0² (Ruka: 274 m), solved in buildFis together with l2
  const betaL = pick('betaL', p.betaL, () => NaN, 'est');
  // est: table height (Ruka 3.5 m at w 120), never less than 1 m (the game needs a drop > 3 grid px under the edge)
  const s = pick('s', p.s, () => Math.min(3.5, Math.max(1, 0.03 * w)), 'est');
  // est: table length 0.25·v0 (docs/03 K5); Norm 2018 §6.3: centrifugal force at E2 ≤ 0.7 of the weight → r1 ≥ v0²/(0.7 g), +10 %
  const t = pick('t', p.t, () => 0.25 * v0, 'est');
  // SJ3: median length of the horizontal flat before the edge of the 20 originals (src/testdata/hills-v1/*.json, docs/09 §5)
  const flatLen = pick('flatLen', p.flatLen, () => SJ3_FLAT_MEDIAN, 'est');
  const tableFlat = p.tableFlat !== false;
  const tableDeg = tableFlat ? 0 : alpha;
  const tableLen = tableFlat ? flatLen : t;
  src.tableDeg = src.tableLen = 'derived';
  const r1 = pick('r1', p.r1, () => Math.ceil((1.1 * v0 * v0) / (0.7 * G)), 'norm');
  // est: inrun length and start zone (Ruka: e 98.83, es 31.68 at w 120)
  // (at least long enough that the lowest gate, es = 0.3·e below the top, is still on the straight with a circular transition)
  const e = pick('e', p.e, () => Math.max(0.65 * w + 21, (tableLen + r1 * rad(gamma - tableDeg)) / 0.7 + 1), 'est');
  const es = pick('es', p.es, () => 0.3 * e, 'est');
  // Norm 2018 §4.1: two gates at most 0.40 m apart in height → 0.35 m
  const gateStep = pick('gateStep', p.gateStep, () => 0.35 / Math.sin(rad(gamma)), 'norm');
  const gates = Math.max(1, Math.floor(es / gateStep + 1e-9) + 1);
  src.gates = 'derived';
  // the transition E1–E2: the most clothoid-like shape that keeps the lowest gate on the straight
  const dIn = rad(gamma - tableDeg);
  const fits = (q: number): boolean => e - es - tableLen - (q + 1) * r1 * dIn >= 0;
  const r1Shape = pick('r1Shape', p.r1Shape, () => {
    for (let q = 1; q >= 0; q -= 0.05) if (fits(q)) return Math.round(q * 100) / 100;
    return 0;
  }, 'derived');
  // est: r2 from Ruka (135 m at v0 24.7 → 0.22·v0²)
  const r2 = pick('r2', p.r2, () => Math.round(0.22 * v0 * v0), 'est');
  src.l1 = p.l1 === null ? 'derived' : 'input';
  src.l2 = p.l2 === null ? 'derived' : 'input';
  src.rL = p.rL === null ? 'derived' : 'input';
  src.p = p.p === null ? (p.l1 === null ? 'est' : 'derived') : 'input';
  return {
    w, hs, p: p.p ?? 0.75 * w, hn, h, n, beta, betaP, betaL, beta0, rL: p.rL, l1: p.l1 ?? 0, l2: p.l2 ?? 0, s,
    gamma, alpha, t, tableFlat, flatLen, tableDeg, tableLen, r1, r1Shape, e, es, gateStep, gates, r2L: p.r2L ?? 0, r2, outrunDeg: p.outrunDeg, a: p.a ?? 0, v0, src,
  };
}

/** the hill from the recipe (throws only on nonsense such as w ≤ 0) */
export function buildFis(params: FisParams): FisResult {
  if (!(params.w > 0) || !(params.hs > 0)) throw new Error('w i HS muszą być dodatnie');
  const r = resolveFis(params);
  /** m per grid unit for this K (scale.ts) */
  const mpu = metersPerUnitForK(r.w);
  const notes: FisNote[] = [];
  const K: Pt = [r.n, r.h];
  const b = rad(r.beta);

  // ---- landing area P–K–L: one circle (rL) or two arcs (βP → β → βL) ----
  const circle = r.rL !== null && r.rL > 0;
  const aP = (l1: number): number => (circle ? b + l1 / (r.rL as number) : rad(r.betaP));
  const rKL = 0.45 * r.v0 * r.v0; // est (see resolveFis)
  const aL = (l2: number): number => (circle ? b - l2 / (r.rL as number) : Number.isNaN(r.betaL) ? b - l2 / rKL : rad(r.betaL));
  const pAt = (l1: number): Pt => {
    const d = arcDisp(aP(l1), b, l1);
    return [K[0] - d[0], K[1] - d[1]];
  };
  const lAt = (l2: number): Pt => {
    const d = arcDisp(b, aL(l2), l2);
    return [K[0] + d[0], K[1] + d[1]];
  };
  let l1 = params.l1 ?? 0;
  if (params.l1 === null) l1 = solve((x) => fisDist(pAt(x)) - r.p, 0.01, 0.95 * r.n);
  let l2 = params.l2 ?? 0;
  if (params.l2 === null) l2 = solve((x) => fisDist(lAt(x)) - r.hs, 0.01, 2 * r.w);
  r.l1 = l1;
  r.l2 = l2;
  r.betaP = deg(aP(l1));
  r.betaL = deg(aL(l2));
  if (circle) {
    r.src.betaP = r.src.betaL = 'derived';
    if (params.beta0 === null) r.beta0 = r.betaP / 6;
  }
  const P = pAt(l1);
  const L = lAt(l2);
  if (params.p !== null && params.l1 !== null) notes.push({ level: 'info', text: 'Podane i P, i l1: l1 wygrywa, P wynika z profilu.' });
  r.p = fisDist(P);
  const radPK = Math.abs(rad(r.betaP) - b) > 1e-9 ? l1 / Math.abs(rad(r.betaP) - b) : Infinity;
  const radKL = Math.abs(b - rad(r.betaL)) > 1e-9 ? l2 / Math.abs(b - rad(r.betaL)) : Infinity;
  if (r.rL === null && Math.abs(radPK - radKL) < 0.5) r.rL = Math.round(radPK);
  // ---- knoll: cubic parabola (Norm 2018 §4.2) from the base of the table (0, s) with β0 to P with βP ----
  const X = P[0];
  if (!(X > 1)) throw new Error(`P leży przed progiem (x = ${X.toFixed(1)} m): zwiększ P albo zmniejsz l1`);
  const a1 = Math.tan(rad(r.beta0));
  const D = Math.tan(rad(r.betaP)) - a1;
  const Y = P[1] - r.s - a1 * X;
  const c3 = (D * X - 2 * Y) / (X * X * X);
  const c2 = (3 * Y - D * X) / (X * X);
  const knoll = (x: number): number => r.s + a1 * x + c2 * x * x + c3 * x * x * x;
  const curv0 = 2 * c2;
  const curvP = 2 * c2 + 6 * c3 * X;
  if (curv0 < -1e-6 || curvP < -1e-6) notes.push({ level: 'warn', text: `Bula nie jest wypukła (krzywizna ${curv0 < 0 ? 'przy progu' : 'przy P'} < 0): zmień β0, βP, s albo P.` });
  if (Y < 0) notes.push({ level: 'bad', text: 'P leży wyżej niż przedłużenie buli: profil zawraca w górę. Zmień s, β0 albo P.' });

  const landing: Pt[] = [];
  // the first point one grid px right of T: the physics takes the drop column as edge + 1 (profilePack.ts)
  for (let x = mpu; x < X - 1e-9; x += mpu) landing.push([x, knoll(x)]);
  landing.push(P);
  landing.push(...arcPts(P, rad(r.betaP), b, l1));
  landing[landing.length - 1] = K;
  landing.push(...arcPts(K, b, rad(r.betaL), l2));
  landing[landing.length - 1] = L;

  // ---- transition L–U (Norm 2018 §4.2, §6.4): from βL at L to 0° at U, radius r2L at L and r2 at U (curvature linear in
  // arc length: a parabola-like curve with both end radii free); then, for a sloped run-out, an arc of radius r2 to the run-out angle ----
  const transition = (r2L: number): { pts: Pt[]; U: Pt; len: number } => {
    const d = rad(r.betaL);
    if (d <= 1e-6) return { pts: [], U: L, len: 0 };
    const kL = 1 / r2L;
    const kU = 1 / r.r2;
    const len = (2 * d) / (kL + kU);
    const steps = Math.max(4, Math.ceil(len / 0.5));
    const ds = len / steps;
    let x = L[0];
    let y = L[1];
    const pts: Pt[] = [];
    for (let i = 0; i < steps; i++) {
      const u = (i + 0.5) * ds; // midpoint rule
      const th = d - (kL * u + ((kU - kL) * u * u) / (2 * len));
      x += Math.cos(th) * ds;
      y += Math.sin(th) * ds;
      pts.push([x, y]);
    }
    return { pts, U: [x, y], len };
  };
  if (params.r2L === null) {
    // Norm 2018 §6.4: r2L = rL on normal and smaller hills; large hills must keep zU ≤ 88 m (not flying hills), so r2L shrinks to fit
    const rLnow = circle ? (r.rL as number) : radKL;
    let r2L = Math.round(Math.min(rLnow, 5000));
    if (r.w < 166 && transition(r2L).U[1] > 88) {
      const lo = Math.max(r.r2 * 0.5, 1);
      if (transition(lo).U[1] <= 88) r2L = Math.ceil(solve((x) => transition(x).U[1] - 88, lo, r2L));
      else r2L = Math.round(lo);
    }
    r.r2L = r2L;
    r.src.r2L = 'norm';
  } else {
    r.r2L = params.r2L;
    r.src.r2L = 'input';
  }
  const tr = transition(r.r2L);
  landing.push(...tr.pts);
  const U = tr.U;
  const transitionLen = tr.len;
  // ---- run-out after U: a plane at outrunDeg (> 0 down, < 0 up), length a measured from U ----
  if (params.a === null) {
    // est: the speed at U ≈ v0 (the norm program simulates it)
    r.a = Math.round(outrunLength(r.v0, r.outrunDeg) * 10) / 10;
    r.src.a = 'norm';
  } else r.src.a = 'input';
  const o = rad(r.outrunDeg);
  let from = U;
  let rest = r.a;
  if (Math.abs(o) > 1e-6) {
    // own addition: no kink at U, an arc of radius r2 into the run-out plane (counts into a)
    const len = Math.min(rest, Math.abs(o) * r.r2);
    const pts = arcPts(U, 0, o * (len / (Math.abs(o) * r.r2)), len);
    landing.push(...pts);
    from = pts[pts.length - 1] as Pt;
    rest -= len;
  }
  const end: Pt = [from[0] + rest * Math.cos(o), from[1] + rest * Math.sin(o)];
  landing.push(end);

  // ---- inrun, built backwards from T: table (α, t) → transition to E1 → straight (γ) to the highest gate A → top ----
  const al = rad(r.tableDeg);
  const ga = rad(r.gamma);
  const tab = r.tableLen;
  const E2: Pt = [-tab * Math.cos(al), -tab * Math.sin(al)];
  const q = r.r1Shape;
  const Lc = (q + 1) * r.r1 * (ga - al);
  // walking back from E2: curvature (1/r1)·(1 − u/Lc)^q, slope angle α + ∫κ
  const back: Pt[] = [E2]; // track distance from T grows along `back`
  const trackAt: number[] = [tab];
  if (Lc > 1e-6) {
    const steps = Math.max(4, Math.ceil(Lc / 0.5));
    const ds = Lc / steps;
    let x = E2[0];
    let y = E2[1];
    for (let i = 0; i < steps; i++) {
      const u = (i + 0.5) * ds;
      const th = al + (Lc / r.r1) * (1 - Math.pow(1 - u / Lc, q + 1)) / (q + 1);
      x -= Math.cos(th) * ds;
      y -= Math.sin(th) * ds;
      back.push([x, y]);
      trackAt.push(tab + (i + 1) * ds);
    }
  }
  const E1 = back[back.length - 1] as Pt;
  let straight = r.e - tab - Lc;
  if (straight < 0) {
    notes.push({ level: 'bad', text: `Rozbieg za krótki: e = ${r.e.toFixed(1)} m < stół + łuk (${(tab + Lc).toFixed(1)} m). Zwiększ e albo zmniejsz r1.` });
    straight = 0;
  }
  const A: Pt = [E1[0] - straight * Math.cos(ga), E1[1] - straight * Math.sin(ga)];
  back.push(A);
  trackAt.push(tab + Lc + straight);
  const eTotal = tab + Lc + straight;
  /** a point on the inrun track at distance d from T */
  const onTrack = (d: number): Pt => {
    if (d <= tab) return [-d * Math.cos(al), -d * Math.sin(al)];
    for (let i = 1; i < back.length; i++) {
      const d0 = trackAt[i - 1] as number;
      const d1 = trackAt[i] as number;
      if (d <= d1 || i === back.length - 1) {
        const f = d1 > d0 ? Math.min(1, (d - d0) / (d1 - d0)) : 0;
        const p0 = back[i - 1] as Pt;
        const p1 = back[i] as Pt;
        return [p0[0] + (p1[0] - p0[0]) * f, p0[1] + (p1[1] - p0[1]) * f];
      }
    }
    return A;
  };
  const gates: Pt[] = [];
  for (let i = 0; i < r.gates; i++) gates.push(onTrack(eTotal - r.es + i * r.gateStep));
  const B = gates[0] as Pt;
  if (eTotal - r.es < tab + Lc - 1e-6) notes.push({ level: 'warn', text: 'Najniższa belka leży na łuku przejściowym, a nie na prostej rozbiegu (zmniejsz es albo r1).' });
  let top = A;
  if (params.top === 'extend' && params.topLen > 0) top = [A[0] - params.topLen * Math.cos(ga), A[1] - params.topLen * Math.sin(ga)];
  if (params.top === 'platform' && params.topLen > 0) top = [A[0] - params.topLen, A[1]];
  const inrun: Pt[] = [];
  if (top !== A) inrun.push(top);
  for (let i = back.length - 1; i >= 0; i--) inrun.push(back[i] as Pt);
  inrun.push([0, 0]);
  const mid = onTrack(eTotal - r.es / 2);

  // ---- checks against the norm (Norm 2018 §3, §4, §6) ----
  const w = r.w;
  if (r.gamma > 37) notes.push({ level: 'bad', text: `γ = ${r.gamma}° > 37° (granica normy).` });
  else if (r.gamma > 35) notes.push({ level: 'warn', text: `γ = ${r.gamma}° > 35° (norma zaleca najwyżej 35°).` });
  if (w >= 90 && r.gamma < 30) notes.push({ level: 'warn', text: `γ < 30° przy w ≥ 90 m.` });
  if (w < 90 && r.gamma < 25) notes.push({ level: 'warn', text: `γ < 25° przy w < 90 m.` });
  if (w < 30 && r.gamma > 32) notes.push({ level: 'warn', text: `γ > 32° na skoczni dla początkujących (w < 30 m).` });
  if (!r.tableFlat && (r.alpha < w / 30 + 6.9 - 1e-6 || r.alpha > w / 30 + 7.9 + 1e-6)) notes.push({ level: w >= 166 ? 'info' : 'warn', text: `α = ${r.alpha.toFixed(1)}° poza zakresem normy ${(w / 30 + 6.9).toFixed(1)}–${(w / 30 + 7.9).toFixed(1)}°.` });
  const hnLo = w / 800 + 0.4;
  const hnHi = w / 1000 + 0.48;
  if (r.hn < hnLo - 1e-4 || r.hn > hnHi + 1e-4) notes.push({ level: w >= 166 ? 'info' : 'warn', text: `h/n = ${r.hn.toFixed(3)} poza pasmem normy ${hnLo.toFixed(3)}–${hnHi.toFixed(3)}${w >= 166 ? ' (pasmo jest dla K 20–130 m)' : ''}.` });
  if (r.betaP > 37 + 1e-6) notes.push({ level: 'warn', text: `βP = ${r.betaP.toFixed(1)}° > 37° (najwyższy dopuszczalny kąt wg normy).` });
  if (Math.abs(r.hs - w / 0.9) > 1.5) notes.push({ level: 'info', text: `Norma: HS = w/0,9 = ${(w / 0.9).toFixed(1)} m (tu ${r.hs} m).` });
  if (w < 166 && U[1] > 88.05) notes.push({ level: 'warn', text: `zU = ${U[1].toFixed(1)} m > 88 m: takiej skoczni nie dopuszcza norma (poza mamutami).` });
  const r1Min = (r.v0 * r.v0) / (0.7 * G);
  if (r.r1 < r1Min) notes.push({ level: 'warn', text: `r1 = ${r.r1} m < v0²/(0,7 g) = ${r1Min.toFixed(0)} m: siła odśrodkowa w E2 ponad 70% ciężaru.` });
  const r2Min = (r.v0 * r.v0) / (0.8 * G);
  if (Math.min(r.r2, r.r2L) < r2Min) notes.push({ level: 'warn', text: `Łuk L–U ciaśniejszy niż v²/(0,8 g) ≈ ${r2Min.toFixed(0)} m (przy v ≈ v0): nacisk ponad 1,8 g.` });
  if (r.a < 45) notes.push({ level: 'warn', text: `Wybieg a = ${r.a} m < 45 m (minimum normy).` });
  const stepH = r.gateStep * Math.sin(ga);
  if (stepH > 0.4 + 1e-6) notes.push({ level: 'warn', text: `Różnica wysokości belek ${stepH.toFixed(2)} m > 0,40 m.` });
  if (r.s / mpu <= 3) notes.push({ level: 'bad', text: `s = ${r.s} m to ${(r.s / mpu).toFixed(1)} px siatki: gra wykrywa próg tylko przy uskoku > 3 px (s > ${(3 * mpu).toFixed(2)} m).` });
  if (r.tableFlat) notes.push({ level: 'info', text: `Stół poziomy jak w SJ3: ${r.flatLen.toFixed(1)} m przed krawędzią (α = ${r.alpha.toFixed(1)}° z normy liczy się tylko do βP).` });
  else if (r.alpha !== 0) notes.push({ level: 'warn', text: `Stół pod kątem ${r.alpha.toFixed(1)}° (SJ3: poziomy). Gra jest strojona pod stół poziomy (wybicie trudniejsze). Fizyka Classic: nachylenie ostatnich 14 kolumn przed progiem i tak liczy się jako 0, a lot zaczyna się bez prędkości pionowej od stołu, więc kąt zmienia tylko wysokość krawędzi względem buli i wygląd (docs/09).` });

  const chk = {
    pDist: fisDist(P),
    kDist: fisDist(K),
    hsDist: fisDist(L),
    zU: U[1],
    hn: K[1] / K[0],
    landingLen: l1 + l2,
    inrunStraight: straight,
    inrunCurveLen: Lc,
    transitionLen,
  };
  return {
    params,
    r,
    inrun,
    landing,
    pts: { T: [0, 0], base: [0, r.s], E2, E1, A, B, P, K, L, U, end, top },
    gates,
    start: mid,
    check: chk,
    notes,
  };
}

// ---- SVG (profileGeom.ts) ----
/** the generic profile geometry of a FIS result (marks, gates, start) */
export function fisGeom(res: FisResult): ProfileGeom {
  const { P, K, L, U, A, B, E1, E2 } = res.pts;
  return {
    name: res.params.name,
    k: res.r.w,
    hs: res.r.hs,
    inrun: res.inrun,
    landing: res.landing,
    stepM: res.r.s,
    marks: [
      { id: 'p', label: `P ${res.check.pDist.toFixed(1)}`, pt: P },
      { id: 'k', label: `K ${res.r.w}`, pt: K, len: 20 },
      { id: 'hs', label: `HS ${res.r.hs}`, pt: L, len: 20 },
      { id: 'u', label: 'U', pt: U },
      { id: 'e1', label: 'E1', pt: E1, len: 8 },
      { id: 'e2', label: 'E2', pt: E2, len: 8 },
      { id: 'gate-a', label: `A (belka ${res.r.gates})`, pt: A, len: 10 },
      { id: 'gate-b', label: 'B (belka 1)', pt: B, len: 10 },
    ],
    gates: res.gates,
    start: res.start,
  };
}

export const fisSvg = (res: FisResult, o: GeomSvgOptions = {}): GeomSvg => geomSvg(fisGeom(res), { generator: 'fis-a2', ...o });
