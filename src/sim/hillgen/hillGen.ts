// SPDX-License-Identifier: GPL-3.0-or-later
// Step 3 (docs/18): the hill generator. A hill is a name, K, HS, a scenery style, a seed and a few words of "character" (long or
// short inrun, low or high flight, a pronounced knoll, a steep landing...). The character becomes the parameters of the classic
// (SJ3-shaped) profile generator (classicProfile.ts): every word scales or sets one of its automatic values; the seed moves the
// lengths a few per cent, so two hills with the same words still differ. Then a simplified check against the FIS norms
// (docs/21_GENERATOR_SKOCZNI.md). Pure (no DOM), deterministic: the same spec always gives the same profile.
import { realSpeedKmh } from '../modern/track';
import { atChord, buildClassic, CLASSIC_DEFAULTS, resolveClassic, type ClassicParams, type ClassicResult, type Pt } from './classicProfile';

export type InrunWord = 'long' | 'very-long' | 'short';
export type InrunAngleWord = 'gentle' | 'steep';
export type TakeoffWord = 'strong' | 'short';
export type FlightWord = 'low' | 'high';
export type KnollWord = 'pronounced';
export type LandingWord = 'steep' | 'gentle' | 'long' | 'very-long' | 'quick-flatten';
export type OutrunWord = 'long' | 'short' | 'bowl';
/** the run-out climbs: a little, or like in Wisła and Innsbruck, where it runs up the opposite slope */
export type OutrunSlopeWord = 'rise' | 'uphill';
export type TowerWord = 'tall';

/** the character of a profile: hints for the generator (docs/19 "Charakter profilu"), not a copy of the real hill */
export interface HillCharacter {
  inrun?: InrunWord;
  inrunAngle?: InrunAngleWord;
  takeoff?: TakeoffWord;
  flight?: FlightWord;
  knoll?: KnollWord;
  landing?: LandingWord[];
  outrun?: OutrunWord;
  outrunSlope?: OutrunSlopeWord;
  tower?: TowerWord;
  /** steel inrun without supports (the graphics only) */
  noInrunSupports?: boolean;
  /** km/h over the typical speed of K shown to the player (the physics calibrates itself, docs/10 §3) */
  speed?: number;
}

/** one hill of the list (content/hills/*.json) */
export interface HillSpec {
  id: string;
  name: string;
  k: number;
  hs: number;
  /** scenery style (src/vector/scenery/styles.ts), or a layered one, public/styles/<id>.json */
  style: string;
  /** scenery styles: how the hill is built (vector/scenery/kit.ts HillBuild) */
  build?: Record<string, unknown>;
  seed: number;
  character?: HillCharacter;
}

export interface GenNote {
  level: 'info' | 'warn' | 'bad';
  text: string;
}

export interface GeneratedProfile {
  spec: HillSpec;
  params: ClassicParams;
  res: ClassicResult;
  /** the real target speed from the default gate, km/h (PackConfig.modernSpeedKmh) */
  speedKmh: number;
  /** the norm check and the generator's own notes */
  notes: GenNote[];
  fis: FisReport;
}

export interface FisReport {
  hsPerK: number;
  inrunDeg: number;
  slopeAtK: number | null;
  slopeAtHs: number | null;
  inrunHeight: number;
  /** horizontal length of the table (flat before the edge), m */
  tableLen: number;
  /** no 'bad' note */
  ok: boolean;
}

/** a flying hill (FIS: HS ≥ 185) */
export const isFlying = (hs: number): boolean => hs >= 185;

/** mulberry32: a small deterministic generator for the seed's variations */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** the inrun angle the generator keeps to (FIS: 30–37°) */
export const INRUN_DEG: readonly [number, number] = [30, 37];

const round = (v: number, d = 2): number => Math.round(v * 10 ** d) / 10 ** d;

/** the parameters of the classic generator for a spec: the automatic values, scaled by the character, moved by the seed */
export function paramsOf(spec: HillSpec): ClassicParams {
  const c = spec.character ?? {};
  const auto = resolveClassic({ ...CLASSIC_DEFAULTS, k: spec.k, hs: spec.hs });
  const r = rng(spec.seed);
  /** ± spread around 1 */
  const jitter = (spread: number): number => 1 + (r() * 2 - 1) * spread;
  const landing = new Set(c.landing ?? []);

  const inrunMul: Record<InrunWord, number> = { long: 1.2, 'very-long': 1.35, short: 0.85 };
  const inrunLen = auto.inrunLen * (c.inrun ? inrunMul[c.inrun] : 1) * jitter(0.03);
  // the angle: automatic keeps the SJ3 inrun height for the length; a word sets it
  const inrunDeg = c.inrunAngle === 'steep' ? 36.5 : c.inrunAngle === 'gentle' ? 31.5 : null;

  let slopeDeg = c.flight === 'low' ? 34.5 : c.flight === 'high' ? 37 : auto.slopeDeg;
  if (landing.has('steep')) slopeDeg += 1.2;
  if (landing.has('gentle')) slopeDeg -= 1;
  slopeDeg = Math.max(33, Math.min(38.5, slopeDeg + (r() * 2 - 1) * 0.3));

  let knollLen = auto.knollLen * (c.knoll === 'pronounced' ? 1.12 : 1) * (c.flight === 'low' ? 1.05 : c.flight === 'high' ? 0.95 : 1);
  knollLen *= jitter(0.03);

  // FIS: the landing area ends at HS, the transition curve starts there; a quick flattening starts a little before it
  let flattenAt = spec.hs * (landing.has('quick-flatten') ? 0.96 : 0.985);
  flattenAt = Math.max(flattenAt, spec.k * 1.02);

  let tailLen = auto.tailLen;
  if (landing.has('long')) tailLen *= 1.2;
  if (landing.has('very-long')) tailLen *= 1.35;
  if (landing.has('gentle')) tailLen *= 1.15;
  if (landing.has('quick-flatten')) tailLen *= 0.8;
  tailLen *= jitter(0.05);

  let outrunLen = auto.outrunLen * (c.outrun === 'long' ? 1.3 : c.outrun === 'short' ? 0.8 : 1);
  if (landing.has('long') || landing.has('very-long')) outrunLen *= 1.1;
  outrunLen *= jitter(0.06);
  // < 0 = uphill; −6…−7° is the uphill run-out of the classic presets (Wisła, Innsbruck)
  const outrunDeg = c.outrunSlope === 'uphill' ? -7 : c.outrun === 'bowl' ? -4 : c.outrunSlope === 'rise' ? -2.5 : 0;

  let flatLen = auto.flatLen * (c.takeoff === 'strong' ? 0.85 : c.takeoff === 'short' ? 0.8 : 1);
  flatLen *= jitter(0.03);

  const tall = c.tower === 'tall';
  // the automatic angle keeps the SJ3 inrun height (104 units) whatever the length; a long inrun would get too gentle and a short
  // one too steep for the norm (FIS 30–37°): then the angle is held at the limit and the height follows
  let angle = inrunDeg;
  if (angle === null) {
    const autoDeg = resolveClassic({ ...CLASSIC_DEFAULTS, k: spec.k, hs: spec.hs, inrunLen, flatLen }).inrunDeg;
    if (autoDeg < INRUN_DEG[0]) angle = INRUN_DEG[0];
    else if (autoDeg > INRUN_DEG[1]) angle = INRUN_DEG[1];
  }
  return {
    ...CLASSIC_DEFAULTS,
    name: spec.name,
    k: spec.k,
    hs: spec.hs,
    p: null,
    knollLen: round(knollLen),
    slopeDeg: round(slopeDeg),
    flattenAt: round(flattenAt),
    tailLen: round(tailLen),
    outrunLen: round(outrunLen),
    outrunDeg,
    step: null,
    flatLen: round(flatLen),
    inrunLen: round(inrunLen),
    inrunDeg: angle === null ? null : round(angle),
    top: tall ? 'extend' : 'platform',
    topLen: tall ? round(spec.k * 0.1) : 0,
    mPerUnit: null,
  };
}

/** slope angle of the landing polyline at a chord from the edge, degrees */
function slopeAt(res: ClassicResult, chord: number): number | null {
  const land: Pt[] = [[0, 0], ...res.landing];
  const p = atChord(land, chord);
  if (!p) return null;
  const i = res.landing.findIndex((q) => q[0] >= p[0]);
  if (i < 0) return null;
  const a = res.landing[Math.max(0, i - 2)] as Pt;
  const b = res.landing[Math.min(res.landing.length - 1, i + 2)] as Pt;
  return (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
}

/**
 * A simplified check against the FIS norms for jumping hills (ICR / "Standards for the construction of jumping hills"): HS against
 * K, the inrun angle, the landing angle at K and that HS still lies on the steep landing area. The classic profile keeps the
 * SJ3 flat table (0°), a known difference from FIS (docs/09, docs/10 §2), so the table angle is not checked.
 */
export function fisCheck(spec: HillSpec, res: ClassicResult): { report: FisReport; notes: GenNote[] } {
  const notes: GenNote[] = res.notes.map((n) => ({ level: n.level, text: n.text }));
  const hsPerK = spec.hs / spec.k;
  const flying = isFlying(spec.hs);
  const [lo, hi] = flying ? [1.15, 1.25] : [1.05, 1.2];
  if (hsPerK < lo - 1e-9 || hsPerK > hi + 1e-9) notes.push({ level: 'warn', text: `HS/K ${hsPerK.toFixed(3)} poza ${lo}–${hi}.` });
  const inrunDeg = res.r.inrunDeg;
  if (inrunDeg < INRUN_DEG[0] - 0.05 || inrunDeg > INRUN_DEG[1] + 0.05) notes.push({ level: 'bad', text: `Kąt najazdu ${inrunDeg.toFixed(1)}° poza ${INRUN_DEG[0]}–${INRUN_DEG[1]}°.` });
  const slopeAtK = res.check.slopeAtK;
  if (slopeAtK === null || slopeAtK < 32 || slopeAtK > 38.5) notes.push({ level: 'bad', text: `Nachylenie w K ${slopeAtK?.toFixed(1) ?? '—'}° poza 32–38,5°.` });
  const slopeAtHs = slopeAt(res, spec.hs);
  if (slopeAtHs === null) notes.push({ level: 'bad', text: 'Profil nie sięga HS.' });
  else if (slopeAtHs < 24) notes.push({ level: 'warn', text: `W HS stok ma już tylko ${slopeAtHs.toFixed(1)}° (HS powinien leżeć na zeskoku).` });
  const flatEnd = Math.hypot(...res.pts.flatEnd);
  if (flatEnd < spec.hs) notes.push({ level: 'bad', text: 'Wypłaszczenie kończy się przed HS.' });
  return {
    report: {
      hsPerK: round(hsPerK, 3),
      inrunDeg: round(inrunDeg, 1),
      slopeAtK: slopeAtK === null ? null : round(slopeAtK, 1),
      slopeAtHs: slopeAtHs === null ? null : round(slopeAtHs, 1),
      inrunHeight: round(res.check.inrunHeight, 1),
      tableLen: round(res.r.flatLen, 1),
      ok: !notes.some((n) => n.level === 'bad'),
    },
    notes,
  };
}

/** a hill's profile from its spec */
export function generateProfile(spec: HillSpec): GeneratedProfile {
  if (!/^[a-z0-9-]+$/.test(spec.id)) throw new Error(`zły id skoczni: ${spec.id}`);
  if (!(spec.k > 0) || !(spec.hs > spec.k)) throw new Error(`${spec.id}: potrzebne K > 0 i HS > K`);
  const params = paramsOf(spec);
  const res = buildClassic(params);
  const { report, notes } = fisCheck(spec, res);
  const speedKmh = round(realSpeedKmh(spec.k) + (spec.character?.speed ?? 0), 1);
  return { spec, params, res, speedKmh, notes, fis: report };
}
