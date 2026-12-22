// Jumper HD: frame ids of the poses that have no SJ3 frame (step D: over-rotation, far-landing crouch, braking, taking the
// skis off, knee slapping on the bar, joy variants). Kept free of imports so skiArt.ts, tween.ts and stage.ts can share
// them without import cycles. Drawings: extra.ts.

/** over-rotated flight (SJ3 106, bodyAngle < 50 — the jumper starts losing lift): ONE pose, head between the skis */
export const OVER = 12001;
/** deep crouch after a far landing: telemark, two-footed */
export const LAND_DEEP_TELE = 12010;
export const LAND_DEEP_TWO = 12011;
/** braking on the run-out: starting, full */
export const BRAKE_1 = 12020;
export const BRAKE_2 = 12021;
/** taking the skis off after the stop: bends to the binding, steps out, skis on the shoulder */
export const SKIS_OFF_1 = 12030;
export const SKIS_OFF_2 = 12031;
export const SKIS_OFF_3 = 12032;
/** bar idle: hands up, hands slap the knees */
export const KNEES_1 = 12040;
export const KNEES_2 = 12041;
/** joy variants: fist pump (ready, pump), both arms (wide V, crossed above the head) */
export const JOY_PUMP_1 = 12050;
export const JOY_PUMP_2 = 12051;
export const JOY_ARMS_1 = 12052;
export const JOY_ARMS_2 = 12053;

export const EXTRA_FIRST = 12000;
export const EXTRA_LAST = 12999;
export const isExtra = (n: number): boolean => n >= EXTRA_FIRST && n <= EXTRA_LAST;

/** which ski sprite goes with an extra pose ('none' = the skis are part of the body drawing or not drawn) */
export type ExtraSki = 'v' | 'tele' | 'boots' | 'bare' | 'none';
export function extraSki(n: number): ExtraSki {
  if (n === OVER) return 'v';
  if (n === LAND_DEEP_TELE) return 'tele';
  if (n === SKIS_OFF_2) return 'bare';
  if (n === SKIS_OFF_3) return 'none';
  return 'boots';
}
