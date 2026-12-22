// Modern A2: the DEFAULT profile generator — the shape of the SJ3 originals with a few simple parameters (the FIS generator,
// fisProfile.ts, stays as the advanced mode). Every auto value is a median of the 20 originals (src/testdata/hills-v1/*.json, measured by
// classicMeasure.ts, numbers in docs/09 §6), expressed either relative to K (landing hill: it scales with the hill) or in grid
// units (inrun, step, flat before the edge: the arcade feel of SJ3, where every inrun is ~270 units long). The grid scale comes
// from K (src/sim/hill/scale.ts). Pure (no DOM), deterministic.
// Coordinates: x right, y DOWN, origin = take-off edge T. Slope angle > 0 = downhill.
import { metersPerUnitForK } from '../hill/scale';
import { geomSvg, type GeomSvg, type GeomSvgOptions, type ProfileGeom, type Pt } from './profileGeom';

export type { Pt } from './profileGeom';
export type ClassicTop = 'cut' | 'extend' | 'platform';

/** the recipe: `null` = auto (median of the SJ3 originals scaled to K) */
export interface ClassicParams {
  name: string;
  /** K point, m (hill distance = chord from the edge, as the game measures it) */
  k: number;
  /** HS, m (auto: round(1.2 · K) as the SJ3 landing zone) and P, m (auto: 2/3 · K as in SJ3); marks only */
  hs: number | null;
  p: number | null;
  /** horizontal length of the knoll: from the edge to where the hill reaches ~90 % of its steepness, m (auto 0.52 · K) */
  knollLen: number | null;
  /** steepness of the landing hill, degrees (auto 36°) */
  slopeDeg: number | null;
  /** hill distance (chord) where the landing hill starts to flatten strongly, m (auto 1.09 · K) */
  flattenAt: number | null;
  /** horizontal length of the flattening down to the run-out angle, m (auto 0.42 · K) */
  tailLen: number | null;
  /** run-out after the flattening: length (m, auto 0.3 · K + 100 units) and angle (> 0 downhill, < 0 uphill) */
  outrunLen: number | null;
  outrunDeg: number;
  /** drop under the edge, m (auto 10 grid units: the SJ3 median is 7, Classic plays safer with more, docs/09 §6) */
  step: number | null;
  /** horizontal flat before the edge, m (auto 36.5 grid units) */
  flatLen: number | null;
  /** inrun: horizontal length from the top gate to the edge, m (auto 268 units) and the angle of its straight part (auto: the SJ3 height of 104 units) */
  inrunLen: number | null;
  inrunDeg: number | null;
  /** above the inrun start: cut, the straight extended (tower / stairs) or a flat platform, `topLen` m */
  top: ClassicTop;
  topLen: number;
  /** m per grid unit; null = the rule from K (scale.ts). Set only to rebuild an original at its own scale */
  mPerUnit: number | null;
}

/** medians of the 20 SJ3 originals (classicMeasure.ts; checked by classicProfile.test.ts) */
export const SJ3_MEDIANS = {
  /** landing hill, relative to K */
  knollPerK: 0.52,
  slopeDeg: 36,
  flattenPerK: 1.09,
  tailPerK: 0.42,
  /** grid units */
  stepUnits: 7,
  /** the default step: with a smaller one Classic jumps may touch the flat start of the knoll right after the edge (docs/09 §6) */
  stepDefaultUnits: 10,
  flatUnits: 36.5,
  inrunUnits: 268,
  inrunHeightUnits: 104,
  /** radius of the inrun transition, grid units */
  inrunRadiusUnits: 168,
} as const;

/** the shape of the slope angle (fraction of slopeDeg) along the knoll / steep part / flattening (fit of the originals' medians) */
// (the median of the originals fits t^1.6; 1.3 makes the start of the knoll a little rounder, which removes the Classic "knoll
// contact" regime where a slightly slower jump touches the knoll right after the edge and dies — docs/09 §6)
export const KNOLL_EXP = 1.3;
export const knollShape = (t: number): number => 0.91 * Math.pow(Math.max(0, Math.min(1, t)), KNOLL_EXP);
export function steepShape(t: number): number {
  const u = Math.max(0, Math.min(1, t));
  if (u < 0.2) return 0.91 + (0.09 * u) / 0.2;
  if (u > 0.8) return 1 - (0.09 * (u - 0.8)) / 0.2;
  return 1;
}
export const tailShape = (t: number): number => Math.pow(1 - Math.max(0, Math.min(1, t)), 1.1);

export const CLASSIC_DEFAULTS: ClassicParams = {
  name: 'Nowa skocznia',
  k: 120, hs: null, p: null, knollLen: null, slopeDeg: null, flattenAt: null, tailLen: null, outrunLen: null, outrunDeg: 0,
  step: null, flatLen: null, inrunLen: null, inrunDeg: null, top: 'platform', topLen: 0, mPerUnit: null,
};

export type ClassicSource = 'input' | 'sj3' | 'derived';

export interface ClassicResolved {
  k: number; hs: number; p: number; knollLen: number; slopeDeg: number; flattenAt: number; tailLen: number; outrunLen: number; outrunDeg: number;
  step: number; flatLen: number; inrunLen: number; inrunDeg: number; inrunRadius: number; topLen: number;
  /** m per grid unit (scale.ts) */
  mPerUnit: number;
  src: Partial<Record<keyof ClassicResolved, ClassicSource>>;
}

export interface ClassicNote {
  level: 'info' | 'warn' | 'bad';
  text: string;
}

export interface ClassicResult {
  params: ClassicParams;
  r: ClassicResolved;
  inrun: Pt[];
  landing: Pt[];
  pts: { T: Pt; base: Pt; knoll: Pt; flatten: Pt; flatEnd: Pt; end: Pt; inrunStart: Pt; E1: Pt; E2: Pt; P: Pt | null; K: Pt | null; HS: Pt | null; top: Pt };
  start: Pt;
  gates: Pt[];
  /** height of the inrun start above the edge, m; chord of the end of the steep part */
  check: { inrunHeight: number; flattenDist: number; slopeAtK: number | null; landingEndX: number };
  notes: ClassicNote[];
}

const rad = (d: number): number => (d * Math.PI) / 180;
const deg = (r: number): number => (r * 180) / Math.PI;

/** first point of a polyline whose chord from T reaches d (linear between points); null when it never does */
export function atChord(pts: readonly Pt[], d: number): Pt | null {
  let prev: Pt | null = null;
  for (const q of pts) {
    const c = Math.hypot(q[0], q[1]);
    if (c >= d) {
      if (!prev) return q;
      const c0 = Math.hypot(prev[0], prev[1]);
      const t = c - c0 > 1e-9 ? (d - c0) / (c - c0) : 0;
      return [prev[0] + (q[0] - prev[0]) * t, prev[1] + (q[1] - prev[1]) * t];
    }
    prev = q;
  }
  return null;
}

/** SJ3 inrun height H for straight angle γ: straight, a circular transition of radius R down to 0°, the flat F; horizontal length X */
const inrunHeight = (X: number, F: number, R: number, g: number): number => (X - F - R * Math.sin(g)) * Math.tan(g) + R * (1 - Math.cos(g));

export function resolveClassic(p: ClassicParams): ClassicResolved {
  if (!(p.k > 0)) throw new Error('K musi być dodatnie');
  const k = p.k;
  const src: ClassicResolved['src'] = {};
  const u = p.mPerUnit ?? metersPerUnitForK(k);
  src.mPerUnit = p.mPerUnit === null ? 'derived' : 'input';
  const pick = (key: keyof ClassicResolved, v: number | null, auto: () => number, kind: ClassicSource = 'sj3'): number => {
    src[key] = v === null ? kind : 'input';
    return v === null ? auto() : v;
  };
  const M = SJ3_MEDIANS;
  const hs = pick('hs', p.hs, () => Math.round(1.2 * k));
  const pp = pick('p', p.p, () => Math.round(((2 / 3) * k) * 10) / 10);
  const knollLen = pick('knollLen', p.knollLen, () => M.knollPerK * k);
  const slopeDeg = pick('slopeDeg', p.slopeDeg, () => M.slopeDeg);
  const flattenAt = pick('flattenAt', p.flattenAt, () => M.flattenPerK * k);
  const tailLen = pick('tailLen', p.tailLen, () => M.tailPerK * k);
  const outrunLen = pick('outrunLen', p.outrunLen, () => 0.3 * k + 100 * u);
  const step = pick('step', p.step, () => M.stepDefaultUnits * u);
  const flatLen = pick('flatLen', p.flatLen, () => M.flatUnits * u);
  const inrunLen = pick('inrunLen', p.inrunLen, () => M.inrunUnits * u);
  const inrunRadius = M.inrunRadiusUnits * u;
  src.inrunRadius = 'sj3';
  // auto γ: the angle that gives the SJ3 inrun height (104 units) with this length, flat and radius
  const inrunDeg = pick('inrunDeg', p.inrunDeg, () => {
    const H = M.inrunHeightUnits * u;
    let lo = 5;
    let hi = 45;
    for (let i = 0; i < 60; i++) {
      const mid = (lo + hi) / 2;
      if (inrunHeight(inrunLen, flatLen, inrunRadius, rad(mid)) < H) lo = mid;
      else hi = mid;
    }
    return Math.round(((lo + hi) / 2) * 100) / 100;
  });
  const topLen = p.topLen;
  return { k, hs, p: pp, knollLen, slopeDeg, flattenAt, tailLen, outrunLen, outrunDeg: p.outrunDeg, step, flatLen, inrunLen, inrunDeg, inrunRadius, topLen, mPerUnit: u, src };
}

export function buildClassic(params: ClassicParams): ClassicResult {
  const r = resolveClassic(params);
  const notes: ClassicNote[] = [];
  const u = r.mPerUnit;
  const ds = Math.min(0.25, u); // integration step, m
  const S = r.slopeDeg;

  // ---- landing: step, knoll, steep part (until the chord reaches flattenAt), flattening to the run-out angle, run-out ----
  const knoll: Pt[] = [];
  {
    let x = 0;
    let y = r.step;
    const n = Math.max(4, Math.ceil(r.knollLen / ds));
    const h = r.knollLen / n;
    for (let i = 0; i < n; i++) {
      const th = rad(S * knollShape((i + 0.5) / n));
      x += h;
      y += Math.tan(th) * h;
      knoll.push([x, y]);
    }
  }
  const kEnd = knoll[knoll.length - 1] as Pt;
  const steepFrom = (len: number): Pt[] => {
    const out: Pt[] = [];
    let [x, y] = kEnd;
    const n = Math.max(1, Math.ceil(len / ds));
    const h = len / n;
    for (let i = 0; i < n; i++) {
      x += h;
      y += Math.tan(rad(S * steepShape((i + 0.5) / n))) * h;
      out.push([x, y]);
    }
    return out;
  };
  let steepLen = 0;
  if (Math.hypot(kEnd[0], kEnd[1]) >= r.flattenAt) notes.push({ level: 'warn', text: 'Wypłaszczenie zaczyna się już na buli (zwiększ „wypłaszczenie od” albo skróć bulę).' });
  else {
    let lo = 0;
    let hi = 6 * r.k;
    for (let i = 0; i < 50; i++) {
      const mid = (lo + hi) / 2;
      const e = steepFrom(mid);
      const q = e[e.length - 1] as Pt;
      if (Math.hypot(q[0], q[1]) < r.flattenAt) lo = mid;
      else hi = mid;
    }
    steepLen = (lo + hi) / 2;
  }
  const steep = steepLen > 0 ? steepFrom(steepLen) : [];
  const fStart = (steep[steep.length - 1] ?? kEnd) as Pt;
  const tail: Pt[] = [];
  {
    let [x, y] = fStart;
    const th0 = S * steepShape(1); // = 0.91 · S, continuous with the steep part
    const n = Math.max(4, Math.ceil(r.tailLen / ds));
    const h = r.tailLen / n;
    for (let i = 0; i < n; i++) {
      const th = r.outrunDeg + (th0 - r.outrunDeg) * tailShape((i + 0.5) / n);
      x += h;
      y += Math.tan(rad(th)) * h;
      tail.push([x, y]);
    }
  }
  const fEnd = (tail[tail.length - 1] ?? fStart) as Pt;
  const o = rad(r.outrunDeg);
  const end: Pt = [fEnd[0] + r.outrunLen * Math.cos(o), fEnd[1] + r.outrunLen * Math.sin(o)];
  // the landing polyline starts one grid unit right of T (the physics takes the drop column as edge + 1); resample to ~1 unit
  const raw: Pt[] = [[0, r.step], ...knoll, ...steep, ...tail];
  const landing: Pt[] = [];
  let nextX = u;
  for (let i = 1; i < raw.length; i++) {
    const a = raw[i - 1] as Pt;
    const b = raw[i] as Pt;
    while (nextX <= b[0] + 1e-9) {
      const t = (nextX - a[0]) / (b[0] - a[0]);
      landing.push([nextX, a[1] + (b[1] - a[1]) * t]);
      nextX += u;
    }
  }
  if ((landing[landing.length - 1] as Pt)[0] < fEnd[0] - 1e-6) landing.push(fEnd);
  landing.push(end);

  // ---- inrun, built backwards from T: flat (0°) → circular transition of radius R up to γ → straight to the start ----
  const g = rad(r.inrunDeg);
  const R = r.inrunRadius;
  const E2: Pt = [-r.flatLen, 0];
  const arc: Pt[] = [];
  const nArc = Math.max(4, Math.ceil((R * g) / ds));
  for (let i = 1; i <= nArc; i++) {
    const phi = (g * i) / nArc; // slope angle reached
    arc.push([E2[0] - R * Math.sin(phi), E2[1] - R * (1 - Math.cos(phi))]);
  }
  const E1 = (arc[arc.length - 1] ?? E2) as Pt;
  let straightX = r.inrunLen + E1[0]; // horizontal length of the straight part
  if (straightX < 0) {
    notes.push({ level: 'bad', text: `Rozbieg za krótki na wypłaszczenie i łuk (potrzeba ≥ ${(-E1[0]).toFixed(1)} m w poziomie).` });
    straightX = 0;
  }
  const S0: Pt = [E1[0] - straightX, E1[1] - straightX * Math.tan(g)];
  let top = S0;
  if (params.top === 'extend' && r.topLen > 0) top = [S0[0] - r.topLen * Math.cos(g), S0[1] - r.topLen * Math.sin(g)];
  if (params.top === 'platform' && r.topLen > 0) top = [S0[0] - r.topLen, S0[1]];
  const inrun: Pt[] = [];
  if (top !== S0) inrun.push(top);
  inrun.push(S0);
  for (let i = arc.length - 1; i >= 0; i--) inrun.push(arc[i] as Pt);
  inrun.push(E2, [0, 0]);
  // SJ3: the jumper sits 10 units after the start of the inrun; 30 gates do not move him (Classic: the gate only changes the speed)
  const start: Pt = [S0[0] + 10 * u, S0[1] + 10 * u * Math.tan(g)];
  const gates: Pt[] = [start];

  // ---- marks and checks ----
  const land = [[0, 0] as Pt, ...landing];
  const P = atChord(land, r.p);
  const K = atChord(land, r.k);
  const HS = atChord(land, r.hs);
  let slopeAtK: number | null = null;
  if (K) {
    const i = landing.findIndex((q) => q[0] >= K[0]);
    const a = landing[Math.max(0, i - 2)] as Pt;
    const b = landing[Math.min(landing.length - 1, i + 2)] as Pt;
    slopeAtK = deg(Math.atan2(b[1] - a[1], b[0] - a[0]));
  }
  if (!K) notes.push({ level: 'bad', text: 'Profil nie sięga K.' });
  if (!HS) notes.push({ level: 'warn', text: 'Profil nie sięga HS (wydłuż wypłaszczenie albo wybieg).' });
  if (K && Math.hypot(K[0], K[1]) > r.flattenAt + 1e-6) notes.push({ level: 'warn', text: 'K leży już na wypłaszczeniu (ustaw „wypłaszczenie od” za K).' });
  if (K && Math.hypot(fStart[0], fStart[1]) < r.k * 0.95) notes.push({ level: 'info', text: 'Wypłaszczenie zaczyna się przed K: skoki będą krótsze, ryzyko upadku za K większe.' });
  if (r.step / u > 3 && r.step / u < 8 - 1e-6) notes.push({ level: 'warn', text: `Uskok ${(r.step / u).toFixed(1)} jednostki (< 8): w fizyce Classic skoczek może zahaczyć o początek buli tuż za progiem i skakać o połowę krócej.` });
  if (r.step / u <= 3) notes.push({ level: 'bad', text: `Uskok ${r.step.toFixed(2)} m to ${(r.step / u).toFixed(1)} jednostki siatki: gra wykrywa próg tylko przy uskoku > 3 jednostek (> ${(3 * u).toFixed(2)} m).` });
  if (r.slopeDeg > 40) notes.push({ level: 'warn', text: `Stok ${r.slopeDeg}° jest bardzo stromy (SJ3: 33–38°).` });
  if (r.slopeDeg < 30) notes.push({ level: 'warn', text: `Stok ${r.slopeDeg}° jest łagodny (SJ3: 33–38°): ryzyko upadku przy lądowaniu w fizyce Classic jest niskie, loty długie.` });
  return {
    params,
    r,
    inrun,
    landing,
    pts: { T: [0, 0], base: [0, r.step], knoll: kEnd, flatten: fStart, flatEnd: fEnd, end, inrunStart: S0, E1, E2, P, K, HS, top },
    start,
    gates,
    check: { inrunHeight: -S0[1], flattenDist: Math.hypot(fStart[0], fStart[1]), slopeAtK, landingEndX: fEnd[0] },
    notes,
  };
}

export function classicGeom(res: ClassicResult): ProfileGeom {
  const { P, K, HS, knoll, flatten, flatEnd, E1, E2, inrunStart } = res.pts;
  const marks: ProfileGeom['marks'] = [];
  if (P) marks.push({ id: 'p', label: `P ${res.r.p}`, pt: P });
  if (K) marks.push({ id: 'k', label: `K ${res.r.k}`, pt: K, len: 20 });
  if (HS) marks.push({ id: 'hs', label: `HS ${res.r.hs}`, pt: HS, len: 20 });
  marks.push(
    { id: 'knoll', label: 'koniec buli', pt: knoll, len: 8 },
    { id: 'flatten', label: 'wypłaszczenie', pt: flatten, len: 8 },
    { id: 'flat-end', label: 'wybieg', pt: flatEnd, len: 8 }, // ids must not match profilePack.classifyName (no 'outrun', 'edge', 'inrun'…)
    { id: 'e1', label: 'E1', pt: E1, len: 8 },
    { id: 'e2', label: 'E2', pt: E2, len: 8 },
    { id: 'start', label: 'start', pt: inrunStart, len: 10 },
  );
  return { name: res.params.name, k: res.r.k, hs: res.r.hs, inrun: res.inrun, landing: res.landing, stepM: res.r.step, marks, gates: res.gates, start: res.start };
}

export const classicSvg = (res: ClassicResult, o: GeomSvgOptions = {}): GeomSvg => geomSvg(classicGeom(res), { generator: 'classic-a2', mPerUnit: res.r.mPerUnit, ...o });
