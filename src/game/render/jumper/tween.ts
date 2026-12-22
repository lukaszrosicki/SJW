// Jumper HD: in-between poses. SJ3 picks the flight pose from 7 bodyAngle ranges (LentoAnim) and the take-off pose from
// 8 ponnphase ranges (PonnAnim), so the jumper jumps from pose to pose. Here the skeletons of neighbouring poses
// (figures.ts SPECS) are interpolated into extra frames, and the renderer picks a position on the chain from the
// CONTINUOUS values (bodyAngle, ponnphase) — the 7 flight poses become 25 positions, the take-off 8 become 22.
// Frame ids: FLIGHT_ID + pair*10 + k, TAKEOFF_ID + pair*10 + k (k = 1..K-1); k = 0 is the original frame.
// Pure functions (no DOM); the sprite generator (sets.ts) and the planner (stage.ts) share the numbering.
import type { Pivots } from './common';
import type { Pose } from './art';
import { extraOrig, extraSpecOf } from './extra';
import { type Fig, expectedSkiAngle, fig, SPECS } from './figures';
import * as I from './ids';
import { type SkiVariant, skiVariantFor } from './skiArt';

type P = readonly [number, number];
type Bone = readonly P[];

/**
 * SJ3 LentoAnim 107..113 (kulma1 ranges: 50–61, 62–76, 77–95, 96–119, 120–149, 150–186, ≥187). Below 50 (SJ3 106, the
 * jumper starts losing lift) there is no chain: the HD set shows ONE over-rotated pose (ids.ts OVER, head between the
 * skis) — a clear step, not a gradual slide (stage.ts bodyFrameId).
 */
export const FLIGHT_FRAMES: readonly number[] = [107, 108, 109, 110, 111, 112, 113];
/** centre of every pose's kulma1 range (113 = "above 187": anchored just outside) */
const FLIGHT_CENTRES: readonly number[] = [55.5, 69, 86, 107.5, 134.5, 168, 205];
export const FLIGHT_K = 4;
/** SJ3 PonnAnim: 117 (ponnphase 0–3), 118 (4–6), 119 (7–9), 120 (10–13), 121 (14–17), 122 (18–20), 123 (21–23), 112 (24) */
export const TAKEOFF_FRAMES: readonly number[] = [117, 118, 119, 120, 121, 122, 123, 112];
const TAKEOFF_CENTRES: readonly number[] = [1.5, 5, 8, 11.5, 15.5, 19, 22, 24];
export const TAKEOFF_K = 3;
export const FLIGHT_ID = 10000;
export const TAKEOFF_ID = 10100;
/** flight ticks over which the pose moves from the end of the take-off (112) to the pose the body angle asks for */
export const BLEND_TICKS = 12;
/** position of 112 on the flight chain */
const FLIGHT_Q_112 = FLIGHT_FRAMES.indexOf(112) * FLIGHT_K;

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

/** float index (0..7) on a chain of pose centres */
function indexOn(centres: readonly number[], v: number): number {
  if (v <= (centres[0] as number)) return 0;
  for (let i = 1; i < centres.length; i++) {
    const a = centres[i - 1] as number;
    const b = centres[i] as number;
    if (v <= b) return i - 1 + (v - a) / (b - a);
  }
  return centres.length - 1;
}

/** flight chain position q (0..28) asked for by a body angle */
export function flightQTarget(bodyAngle: number): number {
  return Math.round(indexOn(FLIGHT_CENTRES, bodyAngle) * FLIGHT_K);
}

/** flight chain position: the take-off ends in 112, then the pose blends to the one the body angle asks for */
export function flightQ(bodyAngle: number, airTicks: number): number {
  const target = flightQTarget(bodyAngle);
  const s = clamp01(airTicks / BLEND_TICKS);
  const ease = s * s * (3 - 2 * s);
  return Math.round(FLIGHT_Q_112 + (target - FLIGHT_Q_112) * ease);
}

/** take-off chain position q2 (0..21) for a ponnphase 0..24 */
export function takeoffQ(ponn: number): number {
  return Math.round(indexOn(TAKEOFF_CENTRES, ponn) * TAKEOFF_K);
}

function chainId(frames: readonly number[], K: number, base: number, q: number): number {
  const qq = Math.max(0, Math.min((frames.length - 1) * K, q));
  const pair = Math.floor(qq / K);
  const k = qq % K;
  return k === 0 ? (frames[pair] as number) : base + pair * 10 + k;
}
export const flightFrameId = (q: number): number => chainId(FLIGHT_FRAMES, FLIGHT_K, FLIGHT_ID, q);
export const takeoffFrameId = (q: number): number => chainId(TAKEOFF_FRAMES, TAKEOFF_K, TAKEOFF_ID, q);

/**
 * Glides: poses that follow each other in a jump without a continuous value between them (the start from the bar, the slope of the
 * inrun, the landing, straightening up, braking, joy). When the pose changes, the renderer shows the frames in between for a few
 * ticks (stage.ts). A pair works in both directions.
 */
export const GLIDES: readonly (readonly [number, number])[] = [
  [164, 165], [165, 166], [166, 167], [167, 168], [168, 101], [168, 102], [168, 103], [168, 104],
  [101, 102], [102, 103], [103, 104], [104, 105], [101, 117], [102, 117], [103, 117],
  [107, 114], [108, 114], [109, 114], [110, 114], [111, 114], [112, 114], [113, 114],
  [107, 115], [108, 115], [109, 115], [110, 115], [111, 115], [112, 115], [113, 115], [107, I.OVER],
  [114, 124], [114, 125], [114, 126], [124, 125], [125, 126], [126, 127], [127, 128], [128, 129], [129, 136],
  [115, 130], [115, 131], [115, 132], [130, 131], [131, 132], [132, 133], [133, 134], [134, 135], [135, 136],
  [114, I.LAND_DEEP_TELE], [I.LAND_DEEP_TELE, 124], [I.LAND_DEEP_TELE, 125], [I.LAND_DEEP_TELE, 126], [I.LAND_DEEP_TELE, 127],
  [115, I.LAND_DEEP_TWO], [I.LAND_DEEP_TWO, 130], [I.LAND_DEEP_TWO, 131], [I.LAND_DEEP_TWO, 132], [I.LAND_DEEP_TWO, 133],
  [136, 137], [136, 139], [136, 140], [136, 141], [136, I.BRAKE_1], [133, I.BRAKE_1], [I.BRAKE_1, I.BRAKE_2], [136, I.SKIS_OFF_1],
  [136, I.JOY_PUMP_1], [I.JOY_PUMP_1, I.JOY_PUMP_2], [136, I.JOY_PUMP_2], [136, I.JOY_ARMS_1], [I.JOY_ARMS_1, I.JOY_ARMS_2], [136, I.JOY_ARMS_2],
  [164, I.KNEES_1], [I.KNEES_1, I.KNEES_2], [164, I.KNEES_2],
];
export const GLIDE_K = 4;
export const GLIDE_ID = 14000;
/** ticks a glide lasts */
export const GLIDE_TICKS = 6;
const glideOf = new Map<string, number>(GLIDES.flatMap(([a, b], i): [string, number][] => [[`${a}>${b}`, i + 1], [`${b}>${a}`, -i - 1]]));

/** the frame `t` ticks after the pose changed from a to b: an in-between one, or b when the pair has none or the time is up */
export function glideFrameId(a: number, b: number, t: number): number {
  const pair = glideOf.get(`${a}>${b}`);
  const k = Math.floor(((t + 1) * GLIDE_K) / GLIDE_TICKS);
  if (!pair || k < 1) return pair ? glideStep(pair, 1) : b;
  return k >= GLIDE_K ? b : glideStep(pair, k);
}
const glideStep = (pair: number, k: number): number => GLIDE_ID + (Math.abs(pair) - 1) * 10 + (pair > 0 ? k : GLIDE_K - k);

/** flight poses with the hands turned out: the jumper steers with them (stage.ts); id = STEER_ID + position on the flight chain */
export const STEER_ID = 15000;

/** the original frame a tween id is nearest to (decides the ski variant the feet are anchored to) */
export function nearestFrame(id: number): number {
  if (id >= STEER_ID && id < STEER_ID + 100) return nearestFrame(flightFrameId(id - STEER_ID));
  if (id >= GLIDE_ID && id < GLIDE_ID + 1000) {
    const pair = GLIDES[Math.floor((id - GLIDE_ID) / 10)];
    return pair ? pair[(id - GLIDE_ID) % 10 < GLIDE_K / 2 ? 0 : 1] : id;
  }
  for (const [frames, K, base] of [[FLIGHT_FRAMES, FLIGHT_K, FLIGHT_ID], [TAKEOFF_FRAMES, TAKEOFF_K, TAKEOFF_ID]] as const) {
    if (id >= base && id < base + 100) {
      const pair = Math.floor((id - base) / 10);
      const k = (id - base) % 10;
      return (k / K < 0.5 ? frames[pair] : frames[pair + 1]) as number;
    }
  }
  return id;
}
export const skiVariantForId = (id: number): SkiVariant => skiVariantFor(nearestFrame(id));

// ---------- interpolating skeletons ----------

const lerpP = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** the polyline resampled to n points (equal arc-length steps) */
function resampleBone(b: Bone, n: number): Bone {
  if (b.length === n) return b;
  const len: number[] = [0];
  for (let i = 1; i < b.length; i++) len.push((len[i - 1] as number) + Math.hypot((b[i] as P)[0] - (b[i - 1] as P)[0], (b[i] as P)[1] - (b[i - 1] as P)[1]));
  const total = len[len.length - 1] as number;
  const out: P[] = [];
  for (let k = 0; k < n; k++) {
    const s = (total * k) / (n - 1);
    let i = 1;
    while (i < b.length - 1 && (len[i] as number) < s) i++;
    const seg = (len[i] as number) - (len[i - 1] as number);
    out.push(lerpP(b[i - 1] as P, b[i] as P, seg > 0 ? (s - (len[i - 1] as number)) / seg : 0));
  }
  return out;
}
function lerpBones(a: readonly Bone[] | undefined, b: readonly Bone[] | undefined, t: number): Bone[] {
  const A = a ?? [];
  const B = b ?? [];
  if (A.length !== B.length) throw new Error('tween: poses have a different number of limbs');
  return A.map((x, i) => {
    const y = B[i] as Bone;
    const m = Math.max(x.length, y.length);
    const xa = resampleBone(x, m);
    const ya = resampleBone(y, m);
    return xa.map((p, j) => lerpP(p, ya[j] as P, t));
  });
}

const shiftBones = (b: readonly Bone[] | undefined, d: P): Bone[] => (b ?? []).map((x) => x.map((p): P => [p[0] + d[0], p[1] + d[1]]));
const sh = (p: P, d: P): P => [p[0] + d[0], p[1] + d[1]];

/** interpolated skeleton of two frames (coordinates relative to each frame's pivot), placed on the rounded mean pivot */
export function lerpFig(a: Fig, pa: P, b: Fig, pb: P, t: number): { fig: Fig; pivot: P } {
  const na: P = [-pa[0], -pa[1]];
  const nb: P = [-pb[0], -pb[1]];
  const pivot: P = [Math.round(pa[0] + (pb[0] - pa[0]) * t), Math.round(pa[1] + (pb[1] - pa[1]) * t)];
  // a limb only one of the poses shows (the far one, hidden behind the near one in the other) grows out from behind its pair
  const both = (x: Fig, y: Fig): Fig => ({
    ...x,
    ...(!x.far?.length && y.far?.length ? { far: x.legs } : {}),
    ...(!x.farArms?.length && y.farArms?.length ? { farArms: x.arms } : {}),
  });
  [a, b] = [both(a, b), both(b, a)];
  const rel = (f: Fig, d: P) => ({ torso: [sh(f.torso[0], d), sh(f.torso[1], d)] as const, head: sh(f.head, d), legs: shiftBones(f.legs, d), far: shiftBones(f.far, d), arms: shiftBones(f.arms, d), farArms: shiftBones(f.farArms, d) });
  const A = rel(a, na);
  const B = rel(b, nb);
  const out: Fig = {
    size: [Math.ceil(a.size[0] + (b.size[0] - a.size[0]) * t), Math.ceil(a.size[1] + (b.size[1] - a.size[1]) * t)],
    torso: [sh(lerpP(A.torso[0], B.torso[0], t), pivot), sh(lerpP(A.torso[1], B.torso[1], t), pivot)],
    head: sh(lerpP(A.head, B.head, t), pivot),
    tilt: (a.tilt ?? 0) + ((b.tilt ?? 0) - (a.tilt ?? 0)) * t,
    legs: shiftBones(lerpBones(A.legs, B.legs, t), pivot),
    far: shiftBones(lerpBones(A.far, B.far, t), pivot),
    boots: [],
    arms: shiftBones(lerpBones(A.arms, B.arms, t), pivot),
    farArms: shiftBones(lerpBones(A.farArms, B.farArms, t), pivot),
  };
  return { fig: out, pivot };
}

const specOf = new Map<number, Fig>([...SPECS.map(([n, , f]): [number, Fig] => [n, f]), ...[...extraSpecOf.values()].map((e): [number, Fig] => [e.n, e.fig])]);
const skiAngle = (n: number): number => extraSpecOf.get(n)?.angle ?? expectedSkiAngle(n);

/** the hands a little away from the hips, the elbow bent, the chin up */
const steer = (f: Fig): Fig => ({
  ...f,
  tilt: (f.tilt ?? 0) - 3,
  arms: f.arms.map((b) => {
    const from = b[0] as P;
    const to = b[b.length - 1] as P;
    return [from, [(from[0] + to[0]) / 2 + 0.1, (from[1] + to[1]) / 2 + 0.35], [to[0] + 0.25, to[1] + 0.55]];
  }),
});

/** every in-between pose (flight and take-off chains, glides, steering hands) with the pivot it is drawn around */
export function buildTweens(anim: Pivots): { pose: Pose; orig: { pivotX: number; pivotY: number } }[] {
  const out: { pose: Pose; orig: { pivotX: number; pivotY: number } }[] = [];
  const make = (frames: readonly number[], K: number, base: number): void => {
    for (let pair = 0; pair + 1 < frames.length; pair++) {
      const a = frames[pair] as number;
      const b = frames[pair + 1] as number;
      for (let k = 1; k < K; k++) {
        const t = k / K;
        const id = base + pair * 10 + k;
        const sa = anim[a] ?? extraOrig(a, anim);
        const sb = anim[b] ?? extraOrig(b, anim);
        const { fig: f, pivot } = lerpFig(specOf.get(a) as Fig, [sa.pivotX, sa.pivotY], specOf.get(b) as Fig, [sb.pivotX, sb.pivotY], t);
        const angle = skiAngle(a) + (skiAngle(b) - skiAngle(a)) * t;
        const orig = { pivotX: pivot[0], pivotY: pivot[1] };
        out.push({ pose: fig(id, `${a}→${b} ${k}/${K}`, f, orig, { variant: skiVariantForId(id), angle }), orig });
      }
    }
  };
  const between = (id: number, a: number, b: number, t: number, change: (f: Fig) => Fig = (f) => f): void => {
    const sa = anim[a] ?? extraOrig(a, anim);
    const sb = anim[b] ?? extraOrig(b, anim);
    const { fig: f, pivot } = lerpFig(specOf.get(a) as Fig, [sa.pivotX, sa.pivotY], specOf.get(b) as Fig, [sb.pivotX, sb.pivotY], t);
    const orig = { pivotX: pivot[0], pivotY: pivot[1] };
    out.push({ pose: fig(id, `${a}→${b} ${t}`, change(f), orig, { variant: skiVariantForId(id), angle: skiAngle(a) + (skiAngle(b) - skiAngle(a)) * t }), orig });
  };
  GLIDES.forEach(([a, b], i) => {
    for (let k = 1; k < GLIDE_K; k++) between(GLIDE_ID + i * 10 + k, a, b, k / GLIDE_K);
  });
  for (let q = 0; q <= (FLIGHT_FRAMES.length - 1) * FLIGHT_K; q++) {
    const i = Math.min(FLIGHT_FRAMES.length - 2, Math.floor(q / FLIGHT_K));
    between(STEER_ID + q, FLIGHT_FRAMES[i] as number, FLIGHT_FRAMES[i + 1] as number, q / FLIGHT_K - i, steer);
  }
  make(FLIGHT_FRAMES, FLIGHT_K, FLIGHT_ID);
  make(TAKEOFF_FRAMES, TAKEOFF_K, TAKEOFF_ID);
  return out;
}
