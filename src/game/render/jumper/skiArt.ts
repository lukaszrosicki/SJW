// Jumper HD: hand-drawn ski in the same style as the jumper (art.ts) — slightly curved-up tip, dark outline. The BOOTS
// are drawn on the ski (not on the body), so the foot always stands on the ski whatever ski frame the game picks; the
// body's legs end at the ankle right above them (footAnchor). One drawing, rotated around the pivot to the angle of every
// ANIM.SKI ski frame (measured from the original pixels, skis.ts). Frames 84..95 (nose up) are the same ski rotated the
// other way — not mirrored like LoadAnim, so the tip keeps curving UP.
//
// Variants (frame number = variant base + ANIM.SKI ski frame; the renderer picks one from the jumper frame):
//   boots (+0)     one ski, boot on it                     — inrun, take-off, bar, outrun, reactions, two-footed landing
//   bare  (+1000)  ski only, the boots stay on the body   — falls (SJ3 kupat: skis come off)
//   v     (+2000)  near ski + boot                         — flight 106..113
//   tele  (+3000)  front ski a bit ahead + its boot        — telemark 114, 124..129
//   vfar  (+4000)  far ski only, tip opened slightly up (V) — drawn BEFORE the body (behind it), flight 106..113
//   vfar1..3 (+6000, +7000, +8000)  the same far ski opened only 1/4, 2/4, 3/4 of the way — the V opens (and closes before
//                  the landing) over several frames instead of snapping open; level 4 = vfar, level 0 = not drawn
//   tfar  (+5000)  rear ski + rear boot (heel up), shifted back and up — drawn BEFORE the body, telemark. Same colours as the
//                  front ski (the outline separates them)
import { type Pose, vectorSvg } from './art';
import type { HdFrame } from './common';
import { extraSki, isExtra } from './ids';
import { INNER, type Op, eachExtent, mapOp, recolourOp, shiftOp } from './ops';
import { skiFrameAngles } from './skis';

const S = 3;
/** pivot pixel of frame 71 (tail at x = 0); its centre in ski cells */
const PIVOT: readonly [number, number] = [9, 0];
const PC: readonly [number, number] = [PIVOT[0] * S + 1.5, PIVOT[1] * S + 1.5];

export type SkiVariant = 'boots' | 'bare' | 'v' | 'tele' | 'vfar' | 'tfar' | 'vfar1' | 'vfar2' | 'vfar3';
export const VARIANT_BASE: Readonly<Record<SkiVariant, number>> = { boots: 0, bare: 1000, v: 2000, tele: 3000, vfar: 4000, tfar: 5000, vfar1: 6000, vfar2: 7000, vfar3: 8000 };

/** how far the V is open: 0 = closed (far ski hidden under the near one) … 4 = fully open */
export const V_LEVELS = 4;
const FAR_LEVEL: readonly (SkiVariant | null)[] = [null, 'vfar1', 'vfar2', 'vfar3', 'vfar'];

/** the second ski that is drawn BEHIND the body (before the body sprite): far ski of the V at `vLevel`, rear ski in telemark */
export function skiBackFor(variant: SkiVariant, vLevel = V_LEVELS): SkiVariant | null {
  if (variant === 'v') return FAR_LEVEL[Math.max(0, Math.min(V_LEVELS, vLevel))] ?? null;
  return variant === 'tele' ? 'tfar' : null;
}

/** ski variant for a jumper frame (SJ3 frame numbers, docs/spikes/jumper/POSES.md) */
export function skiVariantFor(jumperFrame: number): SkiVariant {
  if (isExtra(jumperFrame)) {
    const e = extraSki(jumperFrame);
    return e === 'none' ? 'bare' : e;
  }
  if (jumperFrame >= 142 && jumperFrame <= 163) return 'bare';
  if (jumperFrame >= 106 && jumperFrame <= 113) return 'v';
  if (jumperFrame === 114 || (jumperFrame >= 124 && jumperFrame <= 129)) return 'tele';
  return 'boots';
}

/** telemark: skis and feet along the ski, cells */
const TELE = { frontSki: 5, rearSki: -7, rearDy: -1.2, frontFoot: 10.5, rearFoot: -12.5 };
/** V style: the far ski opens around the tails by this angle (degrees, negative = tip up) */
const V_OPEN = -3.6;

type P = readonly [number, number];
const shiftOps = (ops: readonly Op[], dx: number, dy = 0): Op[] => ops.map((op) => shiftOp(op, dx, dy));
const recolour = (ops: readonly Op[], map: Record<string, string>): Op[] => ops.map((op) => recolourOp(op, map));
/** the far ski: one shade darker */
const FAR = { k: 'l', j: 'k', l: 'B', e: 'j' };

/** the ski in its own cells: 24 px long (72 cells), 1 px thick, tip to the right: base, light top edge, dark base, a lettered field, tail and tip caps */
export const SKI_OPS: readonly Op[] = [
  ['line', 1, 1.5, 61, 1.5, 1.05, 'k'],
  ['line', 1.4, 2.4, 61, 2.4, 0.42, 'l'],
  ['shape', [[59, 0.45], [64, 0.3], [67.6, -0.8], [70.6, -2.8], [71.7, -2.6], [71.6, -1.3], [69, 1], [65.4, 2.4], [59, 2.55]], 'k'],
  ['shape', [[59, 1.9], [64.6, 1.8], [68.4, 0.4], [71.3, -1.8], [71.6, -1.2], [69, 1], [65.4, 2.4], [59, 2.55]], 'l', INNER],
  ['line', 1.4, 0.55, 64, 0.5, 0.4, 'j'],
  // the maker's field in front of the binding and a short mark behind it
  ['line', 41, 1.5, 53, 1.5, 0.62, 'l'],
  ['line', 42.4, 1.45, 44.6, 1.45, 0.3, 'e'],
  ['line', 46, 1.45, 47.2, 1.45, 0.3, 'e'],
  ['line', 48.6, 1.45, 51.6, 1.45, 0.3, 'e'],
  ['line', 8, 1.5, 15, 1.5, 0.55, 'l'],
  ['line', 1, 1.5, 2.6, 1.5, 0.9, 'l'],
];

/** boot on the ski, heel at x (cells): a high soft shaft that leans forward, a stiff sole, two straps, the binding under it; heelUp lifts the heel */
function skiBoot(x: number, heelUp = 0): Op[] {
  const toe = x + 6.8;
  const lift = (u: number): number => heelUp * (1 - u);
  const at = (u: number, up: number): P => [x + 6.8 * u, -up - lift(u)];
  return [
    // the toe piece and the rod to the heel
    ['line', toe - 1.6, 0.35, toe + 1.4, 0.35, 0.5, 'S'],
    ['line', x - 0.4, 0.1 - heelUp * 0.9, x + 2.6, 0.5, 0.3, 'b'],
    ['shape', [at(-0.06, 0.1), at(-0.12, 1.6), at(-0.05, 3.5), at(0.14, 4.1), at(0.42, 3.9), at(0.52, 2.7), at(0.72, 2.0), at(0.98, 1.5), at(1.08, 0.7), at(1.02, 0.05)], 'B'],
    ['shape', [at(-0.04, 1.8), at(0.02, 3.5), at(0.16, 3.7), at(0.2, 2.4), at(0.4, 1.8), at(0.7, 1.55), at(0.92, 1.2), at(0.5, 1.2), at(0.1, 1.3)], 'b', INNER],
    ['line', ...at(0.0, 0.15), ...at(1.0, 0.1), 0.32, 'S'],
    ['line', ...at(0.06, 3.0), ...at(0.46, 3.0), 0.3, 'S'],
    ['line', ...at(0.3, 1.5), ...at(0.62, 2.3), 0.3, 'Y'],
  ];
}
const BOOT_HEEL = 25.4;
/** ankle above a boot whose heel is at BOOT_HEEL + dx (ski cells) */
const ankle = (dx: number, heelUp = 0): P => [BOOT_HEEL + 1.4 + dx, -1.9 - heelUp];

function rotateAbout(ops: readonly Op[], angle: number, cx: number, cy: number): Op[] {
  const a = (angle * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const R = (x: number, y: number): [number, number] => [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c];
  return ops.map((op) => mapOp(op, R));
}

/** all shapes of a variant, unrotated (ski cells) */
export function variantOps(v: SkiVariant): Op[] {
  switch (v) {
    case 'bare':
      return [...SKI_OPS];
    case 'v':
      return [...SKI_OPS, ...skiBoot(BOOT_HEEL, 0.7)];
    case 'vfar':
    case 'vfar1':
    case 'vfar2':
    case 'vfar3': {
      // V style: the far ski opened around the tails, slightly up (by `level`/4 of V_OPEN); drawn behind the body
      const level = v === 'vfar' ? V_LEVELS : Number(v.slice(4));
      return recolour(rotateAbout(SKI_OPS, (V_OPEN * level) / V_LEVELS, 4, 1.5), FAR);
    }
    case 'tele':
      return [...shiftOps(SKI_OPS, TELE.frontSki), ...skiBoot(BOOT_HEEL + TELE.frontFoot)];
    case 'tfar':
      return [...shiftOps(SKI_OPS, TELE.rearSki, TELE.rearDy), ...shiftOps(skiBoot(BOOT_HEEL + TELE.rearFoot, 1.6), 0, TELE.rearDy)];
    default:
      return [...SKI_OPS, ...skiBoot(BOOT_HEEL)];
  }
}

/**
 * Where the body's leg must end (ankle) so the foot sits in the ski's boot, in BODY pixels relative to the body pivot
 * pixel's top-left (the game draws the body at y − 2 and the skis at y − 1, both at the pivot x). `foot` = which boot.
 */
export function footAnchor(angle: number, foot: 'one' | 'front' | 'rear' | 'flight'): P {
  const a = foot === 'front' ? ankle(TELE.frontFoot) : foot === 'rear' ? ankle(TELE.rearFoot, 1.6 - TELE.rearDy) : foot === 'flight' ? ankle(0, 0.7) : ankle(0);
  const r = (angle * Math.PI) / 180;
  const dx = (a[0] - PC[0]) / S;
  const dy = (a[1] - PC[1]) / S;
  return [0.5 + dx * Math.cos(r) - dy * Math.sin(r), 1.5 + dx * Math.sin(r) + dy * Math.cos(r)];
}

/** The variant rotated by `angle` (degrees, + = nose down) around the pivot, framed in whole pixels; pivot in pixels. */
export function skiPose(n: number, angle: number, v: SkiVariant = 'boots'): { pose: Pose; pivotX: number; pivotY: number } {
  const ops = rotateAbout(variantOps(v), angle, PC[0], PC[1]);
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  const grow = (x: number, y: number, r: number): void => {
    x0 = Math.min(x0, x - r);
    y0 = Math.min(y0, y - r);
    x1 = Math.max(x1, x + r);
    y1 = Math.max(y1, y + r);
  };
  for (const op of ops) eachExtent(op, grow);
  // whole pixels left of / above the pivot pixel
  const px = Math.max(0, Math.ceil((PC[0] - 1.5 - x0) / S - 1e-6));
  const py = Math.max(0, Math.ceil((PC[1] - 1.5 - y0) / S - 1e-6));
  const dx = px * S - (PC[0] - 1.5);
  const dy = py * S - (PC[1] - 1.5);
  const W = Math.ceil((x1 + dx) / S - 1e-6) * S;
  const H = Math.ceil((y1 + dy) / S - 1e-6) * S;
  return { pose: { n, label: `narta ${angle.toFixed(1)}° (${v})`, W, H, layers: [{ id: 'skis', ops: shiftOps(ops, dx, dy) }] }, pivotX: px, pivotY: py };
}

/** ski frames 71..95 of every variant */
export function skiArtFrames(): HdFrame[] {
  const angles = skiFrameAngles();
  const frames: HdFrame[] = [];
  for (const v of Object.keys(VARIANT_BASE) as SkiVariant[]) {
    for (let n = 71; n <= 95; n++) {
      const { pose, pivotX, pivotY } = skiPose(VARIANT_BASE[v] + n, angles.get(n) as number, v);
      const o = { w: pose.W / S, h: pose.H / S, pivotX, pivotY };
      frames.push(vectorSvg(pose, o));
    }
  }
  return frames;
}
