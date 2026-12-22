// Jumper HD: the remaining poses, each described as a skeleton read off its ANIM.SKI frame (docs/spikes/jumper/POSES.md).
// Coordinates are ORIGINAL pixels of the frame (a pixel's centre = x + 0.5); fig() draws the character with the same parts
// as the key poses in poses.ts (torso with bib, limbs, rimmed arms, flat boots, head) and grows the frame where the
// drawing sticks out (whole pixels, the pivot moves with it).
import type { Pivots } from './common';
import type { LayerId, Pose } from './art';
import { type Op, eachExtent, recolourOp, shiftOp } from './ops';
import { arm, boot, head, leg, neck, torso } from './poses';
import { type SkiVariant, footAnchor, skiVariantFor } from './skiArt';

type P = readonly [number, number];
type Bone = readonly P[];

export interface Fig {
  /** original frame size (pixels) */
  size: readonly [number, number];
  /** hip → shoulder */
  torso: readonly [P, P];
  /** helmet centre */
  head: P;
  tilt?: number;
  back?: boolean;
  /** near legs hip → (knee) → ankle */
  legs: readonly Bone[];
  /** far legs (darker) */
  far?: readonly Bone[];
  /** heel → toe */
  boots: readonly (readonly [P, P])[];
  farBoots?: readonly (readonly [P, P])[];
  /** near arms shoulder → (elbow) → hand (centre of the glove) */
  arms: readonly Bone[];
  farArms?: readonly Bone[];
  /** spit droplet (SJ3 177) */
  spit?: P;
  /** skis carried in the hands (tail → tip, a pair side by side), drawn between the torso and the near arm */
  carry?: readonly [P, P];
}

const S = 3;
/** the far limbs lie in the shade of the body: every suit tone one step darker */
const FAR_TONES = { '1': '2', '2': '3', '3': '4' } as const;
const c = (p: P): [number, number] => [p[0] * S, p[1] * S];
const cb = (b: Bone): [number, number][] => b.map(c);

/** two-footed: the second leg a hair behind the first */
export const pair = (b: Bone, dx = -0.3): Bone[] => [b.map(([x, y]) => [x + dx, y] as P)];

/** expected ski angle (degrees) for a jumper frame — only places the feet (the real angle comes from the ski frame) */
export function expectedSkiAngle(n: number): number {
  const t: Record<number, number> = { 101: 3, 102: 12, 103: 23, 104: 34, 105: 50, 106: 0, 107: 3, 108: 8, 109: 12, 110: 16, 111: 22, 112: 26, 113: 32, 114: 30, 115: 30, 124: 40, 125: 31, 126: 23, 127: 8, 130: 40, 131: 31, 132: 23, 133: 8 };
  if (t[n] !== undefined) return t[n] as number;
  if (n >= 117 && n <= 123) return 5;
  if (n >= 164) return 28;
  return 5;
}

export interface FigOptions {
  /** ski variant the feet are anchored to (default: of the frame number) */
  variant?: SkiVariant;
  /** ski angle (degrees) the feet are anchored to (default: expected for the frame number) */
  angle?: number;
}

export function fig(n: number, label: string, f: Fig, orig: { pivotX: number; pivotY: number }, opts: FigOptions = {}): Pose {
  const [hip, sh] = f.torso;
  const hc = c(f.head);
  const shc = c(sh);
  const neckEnd: [number, number] = [shc[0] + (hc[0] - shc[0]) * 0.55, shc[1] + (hc[1] - shc[1]) * 0.55];
  // feet: on the skis (the boots are drawn by the ski sprite, skiArt.ts) — the legs end at the ankle above the boot;
  // in falls the skis come off and the body keeps its own boots
  const variant = opts.variant ?? skiVariantFor(n);
  const angle = opts.angle ?? expectedSkiAngle(n);
  const at = (foot: 'one' | 'front' | 'rear' | 'flight', dx = 0): P => {
    const a = footAnchor(angle, foot);
    return [orig.pivotX + a[0] + dx, orig.pivotY + a[1]];
  };
  const toFoot = (b: Bone, p: P): Bone => [...b.slice(0, -1), p];
  const nearFoot = variant === 'tele' ? at('front') : variant === 'v' ? at('flight') : at('one');
  const farFoot = variant === 'tele' ? at('rear') : variant === 'v' ? at('flight', -0.3) : at('one', -0.3);
  const legs = variant === 'bare' ? f.legs : f.legs.map((b) => toFoot(b, nearFoot));
  const far = variant === 'bare' ? (f.far ?? []) : (f.far ?? []).map((b) => toFoot(b, farFoot));
  const boots = variant === 'bare' ? [...(f.farBoots ?? []), ...f.boots] : [];
  const layers: { id: LayerId; ops: Op[] }[] = [];
  const farLegs = far.flatMap((b) => leg(cb(b), 0.93)).map((op) => recolourOp(op, FAR_TONES));
  const farArms = (f.farArms ?? []).flatMap((b) => arm(cb(b), 0.93)).map((op) => recolourOp(op, FAR_TONES));
  layers.push({ id: 'legs', ops: [...farLegs, ...legs.flatMap((b) => leg(cb(b)))] });
  if (boots.length) layers.push({ id: 'boots', ops: boots.flatMap(([h, t]) => boot(c(h), c(t))) });
  if (farArms.length) layers.push({ id: 'arms', ops: farArms });
  layers.push({ id: 'torso', ops: [...neck(shc, neckEnd), ...torso(c(hip), shc)] });
  if (f.carry) layers.push({ id: 'skis', ops: carriedSkis(c(f.carry[0]), c(f.carry[1])) });
  layers.push({ id: 'arms', ops: f.arms.flatMap((b) => arm(cb(b))) });
  layers.push(...head(hc[0], hc[1], f.tilt ?? 0, f.back ?? false));
  if (f.spit) layers.push({ id: 'spit', ops: [['set', f.spit[0] * S, f.spit[1] * S, 'e']] });

  // frame: the original box, grown by whole pixels where the drawing (+ outline) sticks out
  let x0 = 0;
  let y0 = 0;
  let x1 = f.size[0] * S;
  let y1 = f.size[1] * S;
  const grow = (x: number, y: number, r: number): void => {
    x0 = Math.min(x0, x - r);
    y0 = Math.min(y0, y - r);
    x1 = Math.max(x1, x + r);
    y1 = Math.max(y1, y + r);
  };
  for (const l of layers) for (const op of l.ops) eachExtent(op, grow);
  const padL = Math.max(0, Math.ceil(-x0 / S - 1e-6));
  const padT = Math.max(0, Math.ceil(-y0 / S - 1e-6));
  const W = (Math.ceil(x1 / S - 1e-6) + padL) * S;
  const H = (Math.ceil(y1 / S - 1e-6) + padT) * S;
  const dx = padL * S;
  const dy = padT * S;
  const shift = (op: Op): Op => shiftOp(op, dx, dy);
  return { n, label, W, H, padL, padT, layers: layers.map((l) => ({ id: l.id, ops: l.ops.map(shift) })) };
}

/** a pair of skis held together (tail → tip in cells): two bands, the tips curved towards the body side */
function carriedSkis(a: P, b: P): Op[] {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const u: P = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  const n: P = [-u[1], u[0]];
  const ops: Op[] = [];
  for (const [o, base, hi] of [[-1.2, 'l', 'k'], [0.9, 'k', 'j']] as const) {
    const a2: P = [a[0] + n[0] * o, a[1] + n[1] * o];
    const b2: P = [b[0] + n[0] * o, b[1] + n[1] * o];
    const tip: P = [b2[0] + u[0] * 3 - n[0] * 2.2, b2[1] + u[1] * 3 - n[1] * 2.2];
    ops.push(['line', ...a2, ...b2, 1.0, base], ['line', ...b2, ...tip, 0.85, base]);
    ops.push(['line', a2[0] - n[0] * 0.5, a2[1] - n[1] * 0.5, b2[0] - n[0] * 0.5, b2[1] - n[1] * 0.5, 0.4, hi]);
  }
  return ops;
}

// bar frames share the legs on the bar
const barLegs = (knee: P, ankle: P, hip: P = [2.5, 7.2]): Bone[] => [[hip, knee, ankle]];

/** [frame, label, skeleton] of every drawn pose */
export const SPECS: readonly (readonly [number, string, Fig])[] = [
  // ---------- inrun (LaskuAsento) ----------
  [101, 'rozbieg, płasko: przysiad, tułów poziomo, ręce do tyłu', { size: [11, 6], torso: [[2.3, 1.1], [7.6, 0.9]], head: [9.1, 0.5], legs: [[[2.6, 1.5], [6.5, 2.6], [4.5, 4.8]]], boots: [[[3.6, 5.5], [5.8, 5.5]]], arms: [[[7.3, 1.3], [0.6, 0.5]]] }],
  [102, 'rozbieg, lekki spadek', { size: [11, 6], torso: [[2.2, 1.3], [7.6, 1.9]], head: [9.1, 1.5], tilt: 5, legs: [[[2.6, 1.7], [5.9, 3.2], [3.6, 4.8]]], boots: [[[2.6, 5.4], [4.8, 5.6]]], arms: [[[7, 2.1], [0.6, 0.5]]] }],
  [104, 'rozbieg, stromo', { size: [10, 8], torso: [[2.1, 1.7], [6.4, 4]], head: [8.1, 4.5], tilt: 20, legs: [[[2.6, 2.3], [6.4, 5.5], [2.8, 6.4]]], boots: [[[1.5, 6.5], [3.5, 7.4]]], arms: [[[6, 4.2], [0.6, 0.5]]] }],
  [105, 'rozbieg, najbardziej stromo', { size: [10, 8], torso: [[2.5, 2.6], [6.5, 5]], head: [8.1, 5.5], tilt: 25, legs: [[[2.7, 3.2], [5.8, 5.9], [2, 6.3]]], boots: [[[0.6, 6.4], [2.6, 7.5]]], arms: [[[6, 5.2], [1.5, 1.5], [0.6, 0.5]]] }],
  // ---------- flight (LentoAnim) ----------
  [106, 'lot: przerotowany < 50, całkiem płasko', { size: [17, 2], torso: [[6.5, 1.0], [13.5, 0.4]], head: [15.1, -0.4], tilt: 10, legs: [[[6.5, 1.1], [2, 1.5]]], boots: [[[0.6, 2], [2.8, 2]]], arms: [[[13, 0.9], [7, 1.5]]] }],
  [108, 'lot: kulma1 62–76', { size: [17, 4], torso: [[5.6, 2.3], [13.5, 1.3]], head: [15.1, 0.5], tilt: 10, legs: [[[5.6, 2.5], [2, 3.3]]], boots: [[[0.5, 3.9], [2.7, 3.6]]], arms: [[[13, 1.8], [6.9, 2.7]]] }],
  [109, 'lot: kulma1 77–95', { size: [17, 5], torso: [[6, 2.6], [13.6, 1.4]], head: [15.1, 0.5], tilt: 10, legs: [[[6, 2.9], [1.9, 4.3]]], boots: [[[0.5, 4.9], [2.6, 4.4]]], arms: [[[13, 1.9], [6.7, 2.6]]] }],
  [110, 'lot: kulma1 96–119', { size: [17, 6], torso: [[6.2, 2.9], [13.6, 1.4]], head: [15.1, 0.5], tilt: 10, legs: [[[6.1, 3.3], [1.7, 5.2]]], boots: [[[0.5, 5.8], [2.5, 5.2]]], arms: [[[13, 1.9], [6.7, 3.3]]] }],
  [111, 'lot: kulma1 120–149', { size: [16, 7], torso: [[6, 3.7], [12.6, 1.4]], head: [14.1, 0.5], tilt: 10, legs: [[[5.9, 4], [1.7, 6.2]]], boots: [[[0.5, 6.8], [2.4, 6]]], arms: [[[12, 1.9], [6.7, 3.5]]] }],
  [112, 'lot 150–186 / koniec wybicia', { size: [16, 8], torso: [[6.4, 3.9], [12.6, 1.4]], head: [14.1, 0.5], tilt: 10, legs: [[[6.2, 4.3], [1.8, 7.2]]], boots: [[[0.5, 7.8], [2.3, 6.9]]], arms: [[[12, 1.9], [6.7, 3.6]]] }],
  [113, 'lot: wyprostowany ≥ 187', { size: [15, 9], torso: [[5.6, 4.6], [11.6, 1.4]], head: [13.1, 0.5], tilt: 5, legs: [[[5.2, 5], [1.7, 8.2]]], boots: [[[0.4, 8.8], [2.1, 7.8]]], arms: [[[11, 1.9], [5.6, 4.6]]] }],
  // ---------- before landing ----------
  [114, 'przed lądowaniem: telemark — ręce na boki, wykrok', { size: [15, 9], torso: [[6.5, 3.9], [11.5, 1.6]], head: [13.1, 0.5], tilt: 5, far: [[[6.2, 4.9], [3.8, 5.7], [1.6, 6.2]]], farBoots: [[[0.2, 6.3], [2.1, 6.9]]], legs: [[[6.6, 4.8], [6, 6.3], [5.1, 7.7]]], boots: [[[4.6, 8.4], [6.7, 8.4]]], farArms: [[[10.6, 1.8], [6.6, 1.5]]], arms: [[[11.4, 2.2], [11.6, 3.4], [11.6, 4.5]]] }],
  [115, 'przed lądowaniem: równonóż', { size: [13, 9], torso: [[5, 3.8], [9.5, 1.6]], head: [11.1, 0.5], tilt: 5, far: pair([[5, 4.3], [3.4, 5.8], [1.3, 7.2]]), farBoots: [[[0.1, 7.5], [2.1, 8.1]]], legs: [[[5.1, 4.3], [3.6, 5.8], [1.5, 7.2]]], boots: [[[0.4, 7.6], [2.4, 8.2]]], farArms: [[[8.8, 1.8], [4.6, 1.5]]], arms: [[[9.6, 2.1], [9.7, 3.3], [9.6, 4.5]]] }],
  // ---------- take-off (PonnAnim) ----------
  [117, 'wybicie 1/7: przysiad na progu', { size: [11, 7], torso: [[2.5, 1.3], [7.6, 1]], head: [9.1, 0.5], legs: [[[2.6, 1.8], [6.5, 2.6], [4.4, 5]]], boots: [[[3.5, 6.5], [5.7, 6.5]]], arms: [[[7.3, 1.4], [0.6, 1.5]]] }],
  [118, 'wybicie 2/7: nogi zaczynają się prostować', { size: [11, 8], torso: [[2.2, 2.2], [7.6, 1.6]], head: [9.1, 0.5], legs: [[[2.7, 2.6], [5.9, 3.9], [4.4, 6.5]]], boots: [[[3.5, 7.5], [5.7, 7.5]]], arms: [[[7.2, 2], [0.6, 2.5]]] }],
  [119, 'wybicie 3/7', { size: [11, 9], torso: [[2.2, 2.6], [7.6, 1.6]], head: [9.1, 0.5], legs: [[[3, 3], [4.9, 5], [3.5, 7.6]]], boots: [[[2.6, 8.5], [4.8, 8.5]]], arms: [[[7, 2.2], [0.6, 3.5]]] }],
  [120, 'wybicie 4/7', { size: [11, 10], torso: [[2.6, 2.2], [7.6, 1.6]], head: [9.1, 0.5], legs: [[[3.4, 2.8], [4.5, 5.5], [3.5, 8.6]]], boots: [[[2.6, 9.5], [4.8, 9.5]]], arms: [[[7, 2], [0.6, 2.5]]] }],
  [122, 'wybicie 6/7: całe ciało pochyla się do przodu', { size: [11, 10], torso: [[3.2, 1.8], [7.6, 1.4]], head: [9.1, 0.5], legs: [[[3.5, 2.6], [1.4, 8.6]]], boots: [[[0.5, 9.5], [2.7, 9.5]]], arms: [[[7.2, 2], [0.6, 1.5]]] }],
  [123, 'wybicie 7/7: przejście w lot', { size: [14, 9], torso: [[5, 3], [10.6, 1.5]], head: [12.1, 0.5], tilt: 5, legs: [[[5.3, 3.4], [1.7, 7.7]]], boots: [[[0.4, 8.5], [2.4, 7.9]]], arms: [[[10, 2], [3.6, 2.5]]] }],
  // ---------- outrun: telemark (LaskuAnim) and straightening ----------
  [125, 'zjazd po telemarku, średnio stromo', { size: [14, 9], torso: [[7.5, 4.2], [10.3, 2.2]], head: [12.2, 0.6], far: [[[7, 4.6], [4.5, 5.6], [1.6, 4.7]]], farBoots: [[[0.4, 4.3], [2, 5]]], legs: [[[7.7, 4.6], [7.5, 7.6]]], boots: [[[7.2, 8.4], [9.3, 8.4]]], farArms: [[[9.4, 2], [6.6, 0.6]]], arms: [[[10.4, 2.8], [13.3, 4.4]]] }],
  [126, 'zjazd po telemarku', { size: [13, 10], torso: [[6.8, 5], [9.8, 2]], head: [11.1, 0.6], far: [[[6.5, 5.6], [4, 6.8], [1.2, 6.4]]], farBoots: [[[0.2, 6.2], [1.8, 6.9]]], legs: [[[7.3, 5.6], [8.2, 7.4], [7.4, 8.6]]], boots: [[[6.8, 9.4], [8.9, 9.4]]], farArms: [[[8.5, 2.5], [5.6, 1.5]]], arms: [[[10, 3], [12.4, 4.5]]] }],
  [127, 'zjazd po telemarku, płasko', { size: [12, 10], torso: [[5.6, 5.3], [8.6, 2.3]], head: [10.1, 0.6], far: [[[5, 5.8], [3, 6.9], [1.2, 7.3]]], farBoots: [[[0.2, 7.2], [1.9, 7.8]]], legs: [[[6, 6], [6.3, 7.3], [6.6, 8.5]]], boots: [[[6.3, 9.5], [8.3, 9.5]]], farArms: [[[7.5, 2.3], [4.6, 1.5]]], arms: [[[9, 3], [11.4, 3.5]]] }],
  [128, 'prostowanie po telemarku 1/2', { size: [12, 12], torso: [[6.5, 7], [9, 3.4]], head: [10.2, 1.2], far: [[[6, 7.6], [4, 8.8], [1.6, 9.4]]], farBoots: [[[0.2, 9.2], [1.9, 9.8]]], legs: [[[6.6, 7.6], [6.8, 9.2], [6, 10.6]]], boots: [[[5.5, 11.5], [7.6, 11.5]]], farArms: [[[8, 3.8], [3.6, 4.5]]], arms: [[[9.3, 4], [10.4, 5.4], [11.4, 6.4]]] }],
  [129, 'prostowanie po telemarku 2/2', { size: [11, 13], torso: [[4.8, 7], [8, 3.4]], head: [9.2, 1.2], far: [[[4.3, 7.6], [2.6, 9], [1, 10.8]]], farBoots: [[[0.2, 11.5], [2, 11.5]]], legs: [[[4.9, 7.6], [5, 9.2], [4.8, 11.5]]], boots: [[[4.3, 12.5], [6.4, 12.5]]], farArms: [[[7, 3.8], [4.5, 4.5], [2.6, 5.5]]], arms: [[[8.3, 4], [8.6, 5.3], [9.5, 6.5]]] }],
  // ---------- outrun: two-footed ----------
  [130, 'zjazd po równonóż, stromo', { size: [11, 8], torso: [[4, 3.6], [7.6, 1.8]], head: [9.1, 0.5], far: pair([[4.4, 4], [3.6, 5.4], [1.6, 6.5]]), farBoots: [[[0.1, 6.6], [1.9, 7.6]]], legs: [[[4.5, 4], [3.8, 5.4], [1.8, 6.5]]], boots: [[[0.4, 6.6], [2.2, 7.6]]], farArms: [[[6.5, 2], [3.6, 0.6]]], arms: [[[7.6, 2.8], [8.8, 3.4], [10.3, 4.4]]] }],
  [131, 'zjazd po równonóż', { size: [10, 9], torso: [[3.5, 4.2], [6.6, 1.8]], head: [8.1, 0.5], far: pair([[3.3, 4.6], [3.8, 5.8], [1.6, 7.4]]), farBoots: [[[0.1, 7.6], [2, 8.4]]], legs: [[[3.4, 4.6], [3.9, 5.8], [1.8, 7.4]]], boots: [[[0.4, 7.6], [2.3, 8.4]]], farArms: [[[5.5, 2.2], [2.6, 1.5]]], arms: [[[7, 3], [8, 4], [9.3, 4.5]]] }],
  [132, 'zjazd po równonóż, łagodnie', { size: [9, 9], torso: [[3, 4.3], [5.6, 1.9]], head: [7.1, 0.5], far: pair([[3.2, 4.7], [4, 6.3], [1.6, 8]]), farBoots: [[[0.1, 8.4], [2.1, 8.8]]], legs: [[[3.3, 4.7], [4.1, 6.3], [1.8, 8]]], boots: [[[0.4, 8.4], [2.4, 8.8]]], farArms: [[[4.5, 2.3], [1.6, 1.5]]], arms: [[[6, 2.8], [8.3, 3.5]]] }],
  [133, 'zjazd po równonóż, płasko', { size: [9, 10], torso: [[3.6, 4.6], [6, 1.9]], head: [7.1, 0.5], far: pair([[3.6, 5.2], [5, 6.4], [2.8, 9]]), farBoots: [[[1.2, 9.5], [3.4, 9.5]]], legs: [[[3.7, 5.2], [5.1, 6.4], [3, 9]]], boots: [[[1.5, 9.5], [3.7, 9.5]]], farArms: [[[5, 2.4], [0.6, 2.5]]], arms: [[[6.3, 2.8], [8.3, 3.5]]] }],
  [134, 'prostowanie po równonóż 1/2', { size: [12, 11], torso: [[5.8, 6.5], [9, 3.4]], head: [10.2, 1.2], far: pair([[5.6, 6.8], [5.8, 8], [2.6, 9.9]]), farBoots: [[[1, 10.5], [3.1, 10.5]]], legs: [[[5.7, 6.8], [5.9, 8], [2.8, 9.9]]], boots: [[[1.3, 10.5], [3.4, 10.5]]], farArms: [[[8, 3.8], [3.6, 4.5]]], arms: [[[9.3, 4], [10.4, 5.3], [11.4, 6.4]]] }],
  [135, 'prostowanie po równonóż 2/2', { size: [11, 12], torso: [[4.8, 7], [8, 3.4]], head: [9.2, 1.2], far: pair([[4.3, 7.6], [3, 9], [1.2, 10.8]]), farBoots: [[[0, 11.5], [2.1, 11.5]]], legs: [[[4.4, 7.6], [3.1, 9], [1.4, 10.8]]], boots: [[[0.3, 11.5], [2.4, 11.5]]], farArms: [[[7, 3.8], [4.5, 4.5], [2.6, 5.5]]], arms: [[[8.3, 4], [8.6, 5.3], [9.5, 6.5]]] }],
  // ---------- reactions ----------
  [136, 'stoi, wynik 76–104 % K', { size: [11, 13], torso: [[4.3, 7.4], [7.8, 3.4]], head: [9.2, 1.2], far: pair([[4, 7.8], [3.6, 9.8], [1.6, 12]]), farBoots: [[[0, 12.5], [2.2, 12.5]]], legs: [[[4.1, 7.8], [3.7, 9.8], [1.8, 12]]], boots: [[[0.3, 12.5], [2.5, 12.5]]], arms: [[[7.6, 3.8], [4.7, 7.2]]] }],
  [137, 'rozczarowanie ≤ 75 % K: głowa w dół', { size: [12, 11], torso: [[4, 5.4], [8.2, 1.6]], head: [9.8, 0.5], tilt: 35, far: pair([[3.8, 5.8], [3.4, 7.8], [1.6, 10]]), farBoots: [[[0, 10.5], [2.2, 10.5]]], legs: [[[3.9, 5.8], [3.5, 7.8], [1.8, 10]]], boots: [[[0.3, 10.5], [2.5, 10.5]]], arms: [[[8, 1.9], [4.7, 5.4]]] }],
  [139, 'radość ≥ 105 % K: pięść do przodu', { size: [11, 13], torso: [[4.3, 7.4], [7.8, 3.4]], head: [9.2, 1.2], far: pair([[4, 7.8], [3.6, 9.8], [1.6, 12]]), farBoots: [[[0, 12.5], [2.2, 12.5]]], legs: [[[4.1, 7.8], [3.7, 9.8], [1.8, 12]]], boots: [[[0.3, 12.5], [2.5, 12.5]]], farArms: [[[7.4, 4], [7.3, 6.3], [8.5, 7.5]]], arms: [[[8, 3.8], [9.6, 5], [10.6, 5.4]]] }],
  [140, 'radość 105–114 % K: ręka w górę', { size: [12, 14], torso: [[4.3, 8.4], [7.8, 4.4]], head: [9.2, 2.2], far: pair([[4, 8.8], [3.6, 10.8], [1.6, 13]]), farBoots: [[[0, 13.5], [2.2, 13.5]]], legs: [[[4.1, 8.8], [3.7, 10.8], [1.8, 13]]], boots: [[[0.3, 13.5], [2.5, 13.5]]], farArms: [[[7.4, 5], [7.4, 7], [8.5, 8.5]]], arms: [[[8, 4.6], [10.4, 2], [11.5, 0.6]]] }],
  [141, 'duża radość ≥ 115 % K: obie ręce w górę', { size: [13, 13], torso: [[4.4, 7.3], [8, 4]], head: [9.4, 1.4], far: pair([[4, 7.8], [3.6, 9.8], [1.6, 12]]), farBoots: [[[0, 12.5], [2.2, 12.5]]], legs: [[[4.1, 7.8], [3.7, 9.8], [1.8, 12]]], boots: [[[0.3, 12.5], [2.5, 12.5]]], farArms: [[[7.6, 4.2], [7, 2.6], [7.8, 0.8]]], arms: [[[8.6, 4], [10.8, 2.6], [12.4, 1.4]]] }],
  // ---------- falls without landing / bad angle (kupat 1, 2) ----------
  [142, 'upadek 1: wymachiwanie rękami', { size: [12, 9], torso: [[5, 4], [8.6, 2.3]], head: [10.1, 0.5], tilt: 10, far: pair([[4.8, 4.4], [3.8, 5.6], [1.6, 6.8]]), farBoots: [[[0.1, 6.7], [1.9, 7.7]]], legs: [[[4.9, 4.4], [3.9, 5.6], [1.8, 6.8]]], boots: [[[0.4, 6.7], [2.2, 7.7]]], farArms: [[[7.5, 2.5], [6.5, 1.5], [5.6, 0.5]]], arms: [[[8.5, 3], [10, 3.5], [11.5, 2.6]]] }],
  [143, 'upadek 2: rzuca do przodu', { size: [15, 7], torso: [[6, 4], [11.6, 2.8]], head: [13.1, 1.5], tilt: 30, legs: [[[5.5, 4.6], [4, 5.4], [1.5, 5.7]]], boots: [[[0.3, 5.7], [2.3, 6.3]]], farArms: [[[11.5, 2.5], [13.5, 0.6]]], arms: [[[12, 3.3], [14.5, 3.6]]] }],
  [144, 'upadek 3: na brzuchu, nogi w górze', { size: [17, 6], torso: [[7.5, 3], [12.5, 3.4]], head: [14.1, 2.5], tilt: 15, legs: [[[7.5, 3], [4.5, 2.2], [1.6, 1.3]]], boots: [[[0.6, 1.6], [1.4, -0.1]]], farArms: [[[12.4, 3.8], [13.5, 4.6], [15.3, 5.3]]], arms: [[[12.5, 3.6], [16.3, 3.6]]] }],
  [145, 'upadek 4 / leży, stok 4', { size: [16, 7], torso: [[7, 3.6], [11.5, 4.6]], head: [13.1, 3.5], tilt: 20, legs: [[[6.5, 3.4], [3.5, 2.2], [1.6, 1.2]]], boots: [[[0.6, 1.6], [1.4, -0.1]]], farArms: [[[11.5, 5.2], [13, 6], [14.5, 6.5]]], arms: [[[11.5, 5], [15.4, 5.5]]] }],
  [146, 'leży po upadku, stok 5', { size: [16, 8], torso: [[6.5, 4], [11.5, 5.6]], head: [13.1, 4.5], tilt: 20, legs: [[[5.8, 3.6], [3.5, 2.3], [1.6, 1.2]]], boots: [[[0.6, 1.6], [1.4, -0.1]]], farArms: [[[11.6, 6.2], [13, 7], [14.5, 7.5]]], arms: [[[11.5, 6], [15.4, 6.5]]] }],
  [147, 'leży po upadku, stok 6', { size: [16, 9], torso: [[6.6, 4.6], [11.5, 6.6]], head: [13.1, 5.5], tilt: 20, legs: [[[6, 4.2], [3.6, 2.5], [1.6, 1.2]]], boots: [[[0.6, 1.6], [1.4, -0.1]]], farArms: [[[11.6, 7.2], [13, 8], [14.5, 8.5]]], arms: [[[11.5, 7], [15.4, 7.5]]] }],
  [148, 'leży po upadku, stromo', { size: [15, 10], torso: [[6, 4.4], [10.5, 6.6]], head: [12.1, 5.5], tilt: 25, legs: [[[5.5, 4], [3.5, 2.5], [1.6, 1.2]]], boots: [[[0.6, 1.6], [1.4, -0.1]]], farArms: [[[10.5, 7.2], [11.5, 8.4], [12.5, 9.4]]], arms: [[[10.6, 7], [12, 8], [14.4, 8.5]]] }],
  // ---------- falls after landing (kupat 3) ----------
  [151, 'upadek po lądowaniu 1: rozjeżdżają się nogi', { size: [14, 8], torso: [[8, 3.8], [10.5, 1.8]], head: [12.1, 0.5], far: [[[7.6, 4.4], [4.5, 4.6], [1.5, 3.7]]], farBoots: [[[0.3, 3.4], [1.7, 4.4]]], legs: [[[8.5, 4.5], [9, 5.5], [8.2, 6.8]]], boots: [[[7.4, 7.6], [9.4, 7.6]]], farArms: [[[9.5, 2.2], [7.6, 2.5]]], arms: [[[10.8, 2.8], [11.5, 4], [11.5, 5.4]]] }],
  [152, 'upadek po lądowaniu 2', { size: [13, 7], torso: [[7, 3.5], [9.6, 2]], head: [11.1, 0.5], far: [[[6.6, 3.6], [4, 3.4], [1.5, 2.6]]], farBoots: [[[0.3, 2.4], [1.7, 3.4]]], legs: [[[7.3, 4], [8.8, 5], [8, 6.2]]], boots: [[[7.2, 6.7], [9.2, 6.7]]], farArms: [[[8.5, 2.4], [6.6, 2.5]]], arms: [[[9.8, 2.8], [10.5, 4], [10.5, 5.4]]] }],
  [153, 'upadek po lądowaniu 3: szpagat', { size: [11, 8], torso: [[5.5, 4.6], [8.5, 3.3]], head: [8.2, 1.2], far: [[[5, 4.8], [3, 4.4], [1.3, 4.4]]], farBoots: [[[0.2, 4.2], [1.6, 5]]], legs: [[[5.8, 5.2], [7.6, 6], [7, 7.2]]], boots: [[[6.3, 7.6], [8.2, 7.6]]], farArms: [[[7.5, 3.6], [4.6, 3.5]]], arms: [[[9, 3.8], [9.6, 4.6], [10.4, 5.4]]] }],
  [154, 'upadek po lądowaniu 4: przewraca się', { size: [9, 9], torso: [[3, 4.6], [3.8, 3]], head: [4.2, 1.2], far: [[[3.2, 5.2], [3.6, 5.8], [4.2, 6.2]]], farBoots: [[[3.8, 6.6], [5.4, 6.8]]], legs: [[[3.4, 5], [5.2, 5.8], [7.2, 7.5]]], boots: [[[7, 8.5], [8.8, 8.2]]], farArms: [[[3.5, 3.4], [0.6, 3.5]]], arms: [[[4, 3.6], [5.5, 4.5], [7.4, 4.6]]] }],
  [155, 'upadek po lądowaniu 5: zsuwa się', { size: [11, 11], torso: [[4.6, 6.2], [3.8, 3.4]], head: [4.2, 1.2], legs: [[[5, 6.5], [7, 7.6], [9, 9.2]]], boots: [[[8.6, 10], [10.6, 9.4]]], farArms: [[[3.5, 3.5], [0.6, 3.5]]], arms: [[[4.6, 4.5], [6.5, 5.5]]] }],
  [156, 'upadek po równonóż 1', { size: [9, 8], torso: [[3, 4], [5.6, 1.9]], head: [7.1, 0.5], far: pair([[2.8, 4.3], [2.2, 5.2], [1.2, 6.4]]), farBoots: [[[0, 6.6], [1.6, 7.5]]], legs: [[[2.9, 4.3], [2.3, 5.2], [1.4, 6.4]]], boots: [[[0.3, 6.6], [1.9, 7.5]]], farArms: [[[4.5, 2.3], [2.6, 2.5]]], arms: [[[6, 2.8], [7, 3.8], [8.4, 4.5]]] }],
  [157, 'upadek po równonóż 2', { size: [8, 8], torso: [[2.5, 3.8], [4.6, 1.9]], head: [6.1, 0.5], far: pair([[2.5, 4.3], [3.5, 5], [2.2, 6.4]]), farBoots: [[[1, 6.8], [2.9, 7.5]]], legs: [[[2.6, 4.3], [3.6, 5], [2.4, 6.4]]], boots: [[[1.3, 6.8], [3.2, 7.5]]], farArms: [[[4, 2.3], [1.6, 2.5]]], arms: [[[5, 2.8], [6, 4], [7.4, 4.5]]] }],
  [158, 'upadek po równonóż 3', { size: [7, 10], torso: [[2.5, 5.3], [3.8, 3.3]], head: [4.2, 1.2], far: pair([[2.6, 5.8], [5.5, 6.4], [4, 8]]), farBoots: [[[3, 8.6], [4.7, 9.4]]], legs: [[[2.7, 5.8], [5.6, 6.4], [4.2, 8]]], boots: [[[3.3, 8.6], [5, 9.4]]], farArms: [[[3.2, 3.6], [1.5, 4.5], [0.6, 5.5]]], arms: [[[4, 4], [5, 5], [5.6, 5.6]]] }],
  [159, 'upadek po równonóż 4: na plecy', { size: [8, 10], torso: [[3.5, 5.4], [2.4, 3.4]], head: [3.2, 1.2], far: pair([[4, 5.6], [6.6, 5.8], [6.6, 8.6]]), farBoots: [[[5.9, 9.5], [7.5, 9.5]]], legs: [[[4.1, 5.6], [6.7, 5.8], [6.7, 8.6]]], boots: [[[6.2, 9.5], [7.8, 9.5]]], farArms: [[[2, 3.6], [0.6, 4.5]]], arms: [[[3, 4.4], [2.6, 6.4]]] }],
  // ---------- lying after a kupat 3 fall ----------
  [160, 'leży, stromo', { size: [11, 11], torso: [[4.5, 6], [2, 3.6]], head: [1.4, 1.2], legs: [[[5, 6.4], [7.5, 7.6], [9.2, 9.6]]], boots: [[[8.8, 10.6], [10.6, 10.4]]], arms: [[[2.4, 4], [3, 5.5], [3.6, 6.5]]] }],
  [161, 'leży, stok 5–6', { size: [12, 10], torso: [[5, 5.5], [1.8, 3.6]], head: [1.4, 1.2], legs: [[[5.6, 5.8], [8, 7], [10.2, 8.8]]], boots: [[[9.8, 9.6], [11.6, 9.4]]], farArms: [[[2.5, 4], [5.5, 4.6]]], arms: [[[2.5, 4.4], [4.6, 6.5]]] }],
  [162, 'leży, stok 3–4', { size: [14, 9], torso: [[5.5, 5], [1.8, 3.6]], head: [1.4, 1.2], legs: [[[6, 5.6], [9, 6.4], [12, 7.4]]], boots: [[[12, 8.2], [13.6, 7.6]]], arms: [[[2, 4.2], [4.6, 5.6]]] }],
  [163, 'leży, płasko', { size: [15, 8], torso: [[6.5, 4.6], [2, 3.4]], head: [1.4, 1.2], legs: [[[7, 5], [10, 5.6], [12.6, 6.4]]], boots: [[[12.4, 7.2], [14, 6.8]]], arms: [[[2.5, 4], [5.6, 5.6]]] }],
  // ---------- start: getting off the bar ----------
  [165, 'ruszenie z belki 1: pochyla się, ręce na belce', { size: [7, 11], torso: [[2, 6.8], [3.6, 3.4]], head: [5.2, 1.2], legs: barLegs([5.3, 7.6], [2.4, 9.8]), boots: [[[1.3, 10.5], [3.5, 10.5]]], arms: [[[3.4, 3.8], [2.6, 7.4]]] }],
  [166, 'ruszenie z belki 2: odpycha się', { size: [10, 9], torso: [[2, 5], [6.5, 2.5]], head: [8.2, 1.2], tilt: 10, legs: barLegs([5, 6.4], [2.4, 7.6], [2.6, 5.4]), boots: [[[1.2, 8.5], [3.3, 8.5]]], arms: [[[6, 2.8], [4, 4], [2.6, 5.4]]] }],
  [167, 'ruszenie 3: przysiad', { size: [11, 6], torso: [[2, 2], [7.6, 1.2]], head: [9.1, 0.5], legs: [[[2.4, 2.6], [5.5, 3.4], [2.3, 4.6]]], boots: [[[1.2, 5.5], [3.3, 5.5]]], arms: [[[7, 1.6], [2.6, 2.5]]] }],
  [168, 'ruszenie 4: pozycja dojazdowa', { size: [10, 7], torso: [[2, 2.2], [6.6, 2.3]], head: [8.1, 2.5], tilt: 5, legs: [[[2.6, 3], [5.4, 3.6], [1.9, 5.2]]], boots: [[[0.6, 6], [2.7, 6.4]]], arms: [[[6, 2.6], [0.6, 1.5]]] }],
  // ---------- bar idle (ParruAnim) ----------
  [169, 'belka: pochyla się do przodu', { size: [6, 11], torso: [[2.2, 6.6], [2.9, 3.4]], head: [3.3, 1.3], tilt: 10, legs: barLegs([5.4, 7.6], [2.2, 9.8]), boots: [[[1.1, 10.5], [3.3, 10.5]]], arms: [[[3, 3.6], [2.2, 6], [1.5, 8.4]]] }],
  [170, 'belka: mocno pochylony', { size: [6, 10], torso: [[2, 6], [2.4, 3.2]], head: [2.4, 1.3], tilt: 20, legs: barLegs([5.4, 6.6], [2.2, 8.8], [2.4, 6.4]), boots: [[[1.1, 9.5], [3.3, 9.5]]], arms: [[[2.6, 3.6], [1.2, 6], [0.6, 8.4]]] }],
  [171, 'belka: patrzy do tyłu', { size: [6, 11], torso: [[2.2, 6.6], [2.8, 3.4]], head: [3.3, 1.3], back: true, legs: barLegs([5.4, 7.6], [2.2, 9.8]), boots: [[[1.1, 10.5], [3.3, 10.5]]], arms: [[[3.2, 3.6], [3.6, 5.5], [4.5, 6.6]]] }],
  [172, 'belka: patrzy do tyłu, ręka na belce', { size: [6, 10], torso: [[2, 5.6], [2.4, 3.2]], head: [2.4, 1.3], back: true, legs: barLegs([5.4, 6.6], [2.2, 8.8], [2.4, 6.2]), boots: [[[1.1, 9.5], [3.3, 9.5]]], farArms: [[[2, 3.6], [0.8, 6], [0.6, 8.4]]], arms: [[[2.8, 3.6], [3.6, 5], [4.5, 6.4]]] }],
  [173, 'belka: sięga do gogli 1', { size: [7, 11], torso: [[2.2, 6.6], [2.8, 3.4]], head: [3.4, 1.2], legs: barLegs([5.2, 7.8], [2.2, 9.8]), boots: [[[1.1, 10.5], [3.3, 10.5]]], arms: [[[3, 3.8], [4.6, 5.4], [6.4, 6.2]]] }],
  [174, 'belka: poprawia gogle', { size: [7, 11], torso: [[2.2, 6.6], [2.8, 3.4]], head: [3.4, 1.2], legs: barLegs([5, 7.8], [2.2, 9.8]), boots: [[[1.1, 10.5], [3.3, 10.5]]], arms: [[[3.2, 3.6], [6.4, 3.4], [5.6, 1.6]]] }],
  [175, 'belka: poprawia gogle, ręka przy twarzy', { size: [7, 11], torso: [[2.2, 6.6], [2.8, 3.4]], head: [3.4, 1.2], legs: barLegs([5, 7.8], [2.2, 9.8]), boots: [[[1.1, 10.5], [3.3, 10.5]]], arms: [[[3.2, 3.6], [6.2, 3.6], [5.2, 1.8]]] }],
  [176, 'belka: przed pluciem', { size: [6, 11], torso: [[2.2, 6.8], [2.6, 3.4]], head: [2.8, 1.3], tilt: -5, legs: barLegs([5.4, 7.6], [2.2, 9.8]), boots: [[[1.1, 10.5], [3.3, 10.5]]], arms: [[[2.9, 3.8], [2.6, 7.2]]] }],
  [177, 'belka: plucie (jedna kropelka)', { size: [7, 11], torso: [[2.2, 6.8], [3.2, 3.4]], head: [4, 1.4], tilt: 5, legs: barLegs([5.4, 7.6], [2.2, 9.8]), boots: [[[1.1, 10.5], [3.3, 10.5]]], arms: [[[3.3, 3.8], [2.6, 7.2]]], spit: [6.4, 2.2] }],
  // ---------- key poses (first approved drawings) ----------
  [103, 'rozbieg: przysiad pochylony ze stokiem, ręce wyprostowane do tyłu, głowa nisko z przodu', { size: [11, 7], torso: [[1.83, 2.13], [6.8, 2.93]], head: [8.87, 3.2], legs: [[[1.83, 2.6], [5.8, 4.8], [4.07, 5.8]]], boots: [], arms: [[[6.47, 3.27], [1.1, 1.1]]] }],
  [107, 'lot, optimum: ciało prawie równolegle do nart, ręce przy biodrach, głowa do przodu', { size: [17, 3], torso: [[7, 1.35], [13, 0.5]], head: [15.1, -0.45], legs: [[[7.33, 1.5], [1.53, 2.07]]], boots: [], arms: [[[12.8, 1.3], [8.4, 1.9]]] }],
  [121, 'wybicie, pełny wyprost: nogi wyprostowane, lekko pochylone do przodu, tułów poziomo, ręce do tyłu', { size: [11, 11], torso: [[3.53, 2.13], [7.47, 1.77]], head: [9.27, 1.3], legs: [[[3.73, 2.87], [3.13, 9.47]]], boots: [], arms: [[[7.13, 2.63], [1.43, 2.6]]] }],
  [124, 'zjazd po telemarku, stromo: przednia noga pionowo, tylna ugięta z kolanem nisko, ręce rozłożone', { size: [14, 9], torso: [[7.4, 3.75], [10.2, 2.0]], head: [12.2, 1.3], far: [[[7, 4.27], [4.4, 5.3], [1.2, 4.0]]], legs: [[[7.5, 4.33], [7.0, 7.6]]], boots: [], farArms: [[[9.47, 1.93], [6.85, 0.62]]], arms: [[[10.33, 2.73], [12.95, 3.95]]] }],
  [164, 'belka: siedzi na belce startowej, trzyma ją rękami, kolana do przodu, stopy na nartach', { size: [6, 11], torso: [[2.4, 6.33], [2.87, 3.53]], head: [3.33, 1.4], legs: [[[2.2, 7.07], [5, 7.27], [4.2, 9.53]]], boots: [], arms: [[[3.13, 3.67], [2.83, 6.2]]] }],
];

/** every drawn pose, by frame number */
export function buildFigures(anim: Pivots): Pose[] {
  return [...SPECS].sort((x, y) => x[0] - y[0]).map(([n, label, f]) => fig(n, label, f, anim[n] as { pivotX: number; pivotY: number }));
}
