// How the CPU field fits a hill (docs/17 §2, §6), measured once per track with the CPU jumpers themselves and cached.
// * The jury gate. SJ3 parity: in SJ3 the best ten of the strength list land on average at K from the gate of the day. The
//   Modern speed of a hill is calibrated for the "good" reference bot at K, so the jury looks for the gate of the CPU top:
//   mean of the positions 1–10 closest to K (a little beyond it where HS is far away), but only as high as their landings
//   stay safe. Where HS is close to K the gate goes down.
// * `ease`: the share of the SJ3 mistakes the field makes here, so that the end of the list is as far behind on every hill.
// * `safe`: the distance from which on a landing is hard.
import { Rng } from '../core';
import type { HillProfile } from '../hill';
import { CALM, createModernState, stepModernState, type ModernJump, type ModernTrack, type WindSetup } from '../modern';
import { cpuInput, createCpuBrain, type CpuBrain } from './cpu';
import { BASE_DIFFICULTY } from './difficulty';

export interface HillTuning {
  /** share of the SJ3 mistakes (late take-off, slow reflex) the CPU field makes on this hill, 0…1; 1 = SJ3 */
  ease: number;
  /** a landing from this distance on is hard, m: the CPU takes it on two feet */
  safe: number;
}

/** first position of the bands the hill is measured with: the top ten and the end of the list */
export const JURY_TOP = 1;
export const JURY_TAIL = 65;
/** jumps per measured gate */
export const JURY_SAMPLES = 40;
/** the top ten aims at K; where HS allows it at this share of HS, but not beyond TOP_AIM_MAX (× K) */
export const TOP_HS_SHARE = 0.9;
export const TOP_AIM_MAX = 1.03;
/** the jury does not go below this top mean (× K), however hard the landings are */
export const TOP_MIN = 0.945;
/** highest mean fall risk of the top ten the jury accepts, over all the winds of windOf (a usual day has less wind and risk) */
export const TOP_RISK = 0.016;
/** where the end of the strength list lands on average (× K), when the SJ3 mistakes would put it shorter */
export const TAIL_AIM = 0.78;
/** a landing is hard from this equivalent height on, m (the risk starts to grow at MODERN.hSafe = 4.5) */
export const HARD_LANDING = 5;
const EASE_MIN = 0.2;
/** the end of the list without its mistakes would land about here (× K) */
const NO_MISTAKES = 1.03;

/** the winds of a competition (competition.ts: mean −1.5…+1.5 m/s), evenly spread over the measured jumps */
const windOf = (i: number): WindSetup => ({ mean: (((i * 7) % JURY_SAMPLES) / (JURY_SAMPLES - 1)) * 3 - 1.5, sigma: 0.2, gustRate: 0.4 });

function fly(profile: HillProfile, track: ModernTrack, gate: number, seed: number, wind: WindSetup, brain: CpuBrain): ModernJump {
  let j = createModernState(profile, track, { gate, seed, wind });
  for (let guard = 0; guard < 70 * 120 && j.phase !== 'finished'; guard++) j = stepModernState(j, cpuInput(j, brain));
  return j.modern;
}

/** the distance of one jump of a CPU jumper in a steady mean wind (compensation.ts) */
export function flyCpu(profile: HillProfile, track: ModernTrack, gate: number, seed: number, wind: number, position: number): number {
  return fly(profile, track, gate, seed, { mean: wind, sigma: 0, gustRate: 0 }, createCpuBrain(position, BASE_DIFFICULTY, seed, hillTuning(profile, track))).distance;
}

/** mean distance (× K) and mean fall risk (0…1) of the ten positions from `first` on */
export function measureBand(profile: HillProfile, track: ModernTrack, gate: number, first: number, tuning: HillTuning): { mean: number; risk: number } {
  const rng = new Rng(0x6a7e);
  let sum = 0;
  let risk = 0;
  for (let i = 0; i < JURY_SAMPLES; i++) {
    const seed = rng.rand(1e9);
    const m = fly(profile, track, gate, seed, windOf(i), createCpuBrain(first + (i % 10), BASE_DIFFICULTY, seed, tuning));
    sum += m.distance;
    risk += m.risk / 1000;
  }
  return { mean: sum / JURY_SAMPLES / kOf(profile, track), risk: risk / JURY_SAMPLES };
}

const kOf = (profile: HillProfile, track: ModernTrack): number => profile.kr || track.K;

/** where the jury wants the top ten on average, × K */
export const topAim = (K: number, hs: number): number => Math.max(1, Math.min(TOP_AIM_MAX, (TOP_HS_SHARE * hs) / K));

/** the shortest clean jump in calm air, gate by gate, that lands hard; never more than HS */
function safeDistance(profile: HillProfile, track: ModernTrack): number {
  const K = kOf(profile, track);
  for (let gate = 1; gate <= track.gateH.length; gate++) {
    const clean: CpuBrain = { skill: 16, reflex: 7, flop: false, rng: new Rng(1), clanding: 0, pressed: false, tuning: { ease: 1, safe: Infinity } };
    const m = fly(profile, track, gate, 1, CALM, clean);
    if (m.distance >= track.HS) break;
    if (m.distance > 0.8 * K && m.hEq > HARD_LANDING) return m.distance;
  }
  return track.HS;
}

/** the gate whose top mean is closest to the aim among the safe ones (no safe one: the lowest that keeps TOP_MIN) */
function juryGate(profile: HillProfile, track: ModernTrack, from: number, tuning: HillTuning): number {
  const aim = topAim(kOf(profile, track), track.HS);
  const clamp = (g: number): number => Math.max(1, Math.min(track.gateH.length, g));
  const at = (g: number) => {
    const b = measureBand(profile, track, g, JURY_TOP, tuning);
    return { mean: b.mean, off: Math.abs(b.mean - aim), safe: b.risk <= TOP_RISK };
  };
  let g = clamp(from);
  let r = at(g);
  const dir = r.safe && r.mean < aim ? 1 : -1;
  for (;;) {
    const next = clamp(g + dir);
    if (next === g) return g;
    const n = at(next);
    if (dir > 0 ? !n.safe || n.off >= r.off : n.mean < TOP_MIN || (r.safe && n.off >= r.off)) return g;
    g = next;
    r = n;
  }
}

const cache = new WeakMap<ModernTrack, HillTuning & { gate: number }>();

/** everything the CPU field needs to know about a hill; deterministic, about 35 ms, once per track */
export function hillTuning(profile: HillProfile, track: ModernTrack): HillTuning & { gate: number } {
  const hit = cache.get(track);
  if (hit) return hit;
  const safe = safeDistance(profile, track);
  const tail = (gate: number, ease: number): number => measureBand(profile, track, gate, JURY_TAIL, { ease, safe }).mean;
  const clampEase = (v: number): number => Math.round(Math.max(EASE_MIN, Math.min(1, v)) * 100) / 100;
  // the distance falls nearly linearly with the mistakes: measured with all of them, then corrected at the final gate
  const start = Math.min(track.gateH.length, track.defaultGate + 2);
  const loss = Math.max(0.05, NO_MISTAKES - tail(start, 1));
  const first = clampEase((NO_MISTAKES - TAIL_AIM) / loss);
  const gate = juryGate(profile, track, start, { ease: first, safe });
  const ease = clampEase(first + (tail(gate, first) - TAIL_AIM) / loss);
  const t = { ease, safe, gate };
  cache.set(track, t);
  return t;
}

/** the jury gate of a hill */
export const juryGateFor = (profile: HillProfile, track: ModernTrack): number => hillTuning(profile, track).gate;
