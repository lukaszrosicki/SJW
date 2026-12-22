// Jumper HD, step D: poses without an SJ3 frame (ids in ids.ts). Same skeleton format as figures.ts SPECS: original pixels
// of a frame whose pivot is `orig` (borrowed from the SJ3 frame the pose grows out of, so the feet land on the same ski
// anchor); the legs end where fig() puts the ankle on the ski. `angle` = ski angle the feet are anchored to.
import type { Pivots } from './common';
import type { Pose } from './art';
import { type Fig, fig, pair } from './figures';
import * as I from './ids';
import type { SkiVariant } from './skiArt';

export interface ExtraSpec {
  n: number;
  label: string;
  fig: Fig;
  /** SJ3 frame whose pivot (and ski anchor) the pose shares */
  from: number;
  angle: number;
}

// shared standing legs (from 136/139): pair of near legs, knees a little bent
const STAND_FAR = pair([[4, 7.8], [3.6, 9.8], [1.6, 12]]);
const STAND_NEAR: Fig['legs'] = [[[4.1, 7.8], [3.7, 9.8], [1.8, 12]]];
// bar legs (164)
const BAR_LEGS: Fig['legs'] = [[[2.2, 7.07], [5, 7.27], [4.2, 9.53]]];

export const EXTRA_SPECS: readonly ExtraSpec[] = [
  // ---------- over-rotation: bodyAngle below 50, one pose with the head down between the skis (flight, V) ----------
  { n: I.OVER, from: 106, angle: 0, label: 'lot: przerotowany (< 50) — głowa między nartami, poniżej', fig: { size: [17, 4], torso: [[6.6, 1.0], [12.5, 2.7]], head: [13.8, 3.8], tilt: 38, legs: [[[6.6, 1.1], [2, 1.2]]], boots: [], arms: [[[12.1, 3.0], [7.6, 2.6]]] } },
  // ---------- far landing: deep crouch ----------
  { n: I.LAND_DEEP_TELE, from: 114, angle: 30, label: 'dalekie lądowanie: głęboki telemark, ręce do równowagi', fig: { size: [15, 9], torso: [[5.0, 5.0], [8.6, 3.0]], head: [10.2, 2.0], tilt: 15, far: [[[4.7, 5.4], [2.6, 5.6], [0, 4.6]]], legs: [[[5.2, 5.4], [7.8, 6.8], [5.6, 9]]], boots: [], farArms: [[[8.2, 3.1], [6.2, 2.4], [4.2, 1.8]]], arms: [[[8.9, 3.4], [10.6, 4.6], [12.2, 5.2]]] } },
  { n: I.LAND_DEEP_TWO, from: 115, angle: 30, label: 'dalekie lądowanie: głęboki przysiad na obu nogach', fig: { size: [13, 9], torso: [[3.6, 5.0], [7.0, 3.2]], head: [8.6, 2.4], tilt: 15, far: pair([[3.4, 5.3], [5.0, 6.4], [0.6, 7.2]]), legs: [[[3.6, 5.3], [5.2, 6.4], [0.6, 7.2]]], boots: [], farArms: [[[6.6, 3.4], [8.0, 4.8], [9.4, 5.6]]], arms: [[[7.2, 3.6], [8.8, 4.8], [10.2, 5.4]]] } },
  // ---------- braking on the run-out (two-footed, hips back, knees forward) ----------
  { n: I.BRAKE_1, from: 133, angle: 8, label: 'wybieg: hamuje — przysiad, biodra do tyłu', fig: { size: [9, 10], torso: [[2.2, 5.6], [4.2, 2.6]], head: [5.6, 1.2], tilt: -5, far: pair([[2.0, 6.0], [4.6, 6.8], [1.1, 9.3]]), legs: [[[2.2, 6.0], [4.8, 6.8], [1.1, 9.3]]], boots: [], farArms: [[[3.8, 3.0], [5.2, 4.2], [6.6, 4.4]]], arms: [[[4.4, 3.2], [6.0, 4.2], [7.6, 4.2]]] } },
  { n: I.BRAKE_2, from: 133, angle: 8, label: 'wybieg: hamuje mocno — nisko, odchylony', fig: { size: [9, 10], torso: [[1.4, 6.4], [2.8, 3.4]], head: [3.9, 1.9], tilt: -8, far: pair([[1.2, 6.8], [4.4, 7.2], [1.1, 9.3]]), legs: [[[1.4, 6.8], [4.6, 7.2], [1.1, 9.3]]], boots: [], farArms: [[[2.6, 3.8], [4.2, 4.8], [5.8, 4.6]]], arms: [[[3.2, 4.0], [5.0, 4.8], [6.8, 4.4]]] } },
  // ---------- after the stop: taking the skis off ----------
  { n: I.SKIS_OFF_1, from: 136, angle: 5, label: 'po zatrzymaniu: schyla się do wiązania', fig: { size: [11, 13], torso: [[2.6, 8.2], [6.0, 6.6]], head: [7.6, 6.6], tilt: 45, far: pair([[2.4, 8.6], [3.6, 10.4], [1.6, 12]]), legs: [[[2.6, 8.6], [3.8, 10.4], [1.8, 12]]], boots: [], farArms: [[[5.6, 7.0], [5.4, 9.2], [5.4, 11.2]]], arms: [[[6.0, 7.2], [4.4, 9.4], [1.4, 11.6]]] } },
  { n: I.SKIS_OFF_2, from: 136, angle: 5, label: 'po zatrzymaniu: wychodzi z nart (buty na śniegu)', fig: { size: [11, 13], torso: [[4.2, 7.6], [5.6, 3.6]], head: [6.6, 1.5], far: [[[4.0, 8.0], [3.0, 10.0], [2.4, 12.2]]], farBoots: [[[1.8, 12.9], [3.9, 12.9]]], legs: [[[4.3, 8.0], [5.0, 10.2], [4.6, 12.2]]], boots: [[[4.0, 12.9], [6.2, 12.9]]], farArms: [[[5.2, 4.0], [4.4, 6.0], [4.2, 7.8]]], arms: [[[5.8, 4.0], [6.4, 6.0], [7.0, 7.6]]] } },
  { n: I.SKIS_OFF_3, from: 136, angle: 5, label: 'po zatrzymaniu: narty na ramieniu', fig: { size: [11, 13], torso: [[4.2, 7.6], [5.4, 3.6]], head: [6.4, 1.5], far: [[[4.0, 8.0], [3.6, 10.0], [3.2, 12.2]]], farBoots: [[[2.6, 12.9], [4.7, 12.9]]], legs: [[[4.3, 8.0], [4.6, 10.2], [4.4, 12.2]]], boots: [[[3.8, 12.9], [6.0, 12.9]]], farArms: [[[5.0, 4.0], [4.0, 5.6], [3.6, 7.6]]], arms: [[[5.8, 4.0], [7.2, 4.4], [6.6, 2.6]]], carry: [[10.6, 9.6], [-1.4, -6.0]] } },
  // ---------- bar idle: slapping the knees ----------
  { n: I.KNEES_1, from: 164, angle: 28, label: 'belka: klepanie kolan — ręce w górze', fig: { size: [6, 11], torso: [[2.4, 6.33], [2.87, 3.53]], head: [3.4, 1.4], tilt: 8, legs: BAR_LEGS, boots: [], farArms: [[[2.7, 3.7], [3.9, 4.5], [4.6, 5.3]]], arms: [[[3.1, 3.7], [4.4, 4.4], [5.3, 5.2]]] } },
  { n: I.KNEES_2, from: 164, angle: 28, label: 'belka: klepanie kolan — ręce na kolanach', fig: { size: [6, 11], torso: [[2.4, 6.33], [2.95, 3.6]], head: [3.6, 1.6], tilt: 18, legs: BAR_LEGS, boots: [], farArms: [[[2.8, 3.8], [3.8, 5.3], [4.4, 6.6]]], arms: [[[3.2, 3.8], [4.3, 5.2], [5.0, 6.6]]] } },
  // ---------- joy variants ----------
  { n: I.JOY_PUMP_1, from: 136, angle: 5, label: 'radość B: pięści przy piersi', fig: { size: [11, 13], torso: [[4.3, 7.4], [7.2, 3.6]], head: [8.5, 1.6], far: STAND_FAR, legs: STAND_NEAR, boots: [], farArms: [[[6.9, 4.0], [8.3, 5.8], [8.9, 4.4]]], arms: [[[7.4, 4.0], [9.0, 5.6], [9.6, 4.1]]] } },
  { n: I.JOY_PUMP_2, from: 136, angle: 5, label: 'radość B: „jest!” — pięści w dół', fig: { size: [11, 13], torso: [[4.0, 8.0], [6.8, 4.4]], head: [8.1, 2.6], tilt: 12, far: pair([[3.8, 8.4], [4.6, 10.2], [1.6, 12]]), legs: [[[3.9, 8.4], [4.7, 10.2], [1.8, 12]]], boots: [], farArms: [[[6.6, 4.8], [5.0, 5.8], [6.0, 7.4]]], arms: [[[7.0, 4.8], [5.4, 6.0], [6.6, 7.6]]] } },
  { n: I.JOY_ARMS_1, from: 136, angle: 5, label: 'radość C: ręce szeroko w górę', fig: { size: [13, 13], torso: [[4.4, 7.3], [7.0, 3.8]], head: [8.2, 1.6], tilt: -10, far: STAND_FAR, legs: STAND_NEAR, boots: [], farArms: [[[6.6, 4.2], [5.4, 2.0], [4.4, -0.2]]], arms: [[[7.2, 4.0], [9.2, 2.0], [10.8, 0.0]]] } },
  { n: I.JOY_ARMS_2, from: 136, angle: 5, label: 'radość C: ręce skrzyżowane nad głową', fig: { size: [13, 13], torso: [[4.4, 7.3], [7.0, 3.8]], head: [8.2, 1.6], tilt: -10, far: STAND_FAR, legs: STAND_NEAR, boots: [], farArms: [[[6.6, 4.2], [6.8, 1.6], [8.6, -0.6]]], arms: [[[7.2, 4.0], [8.0, 1.4], [6.4, -0.6]]] } },
];

export const extraSpecOf = new Map<number, ExtraSpec>(EXTRA_SPECS.map((s) => [s.n, s]));

/** pivot an extra pose is drawn around (the pivot of the SJ3 frame it grows out of) */
export function extraOrig(n: number, anim: Pivots): { pivotX: number; pivotY: number } {
  const s = extraSpecOf.get(n);
  const a = s ? anim[s.from] : undefined;
  if (!s || !a) throw new Error(`extra pose ${n}: unknown`);
  return { pivotX: a.pivotX, pivotY: a.pivotY };
}

/** every extra pose */
export function buildExtras(anim: Pivots, variantOf: (n: number) => SkiVariant): { pose: Pose; orig: { pivotX: number; pivotY: number } }[] {
  return EXTRA_SPECS.map((s) => {
    const orig = extraOrig(s.n, anim);
    return { pose: fig(s.n, s.label, s.fig, orig, { variant: variantOf(s.n), angle: s.angle }), orig };
  });
}
