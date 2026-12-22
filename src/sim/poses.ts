// SJ3: SJ3TABLE.PAS — animation / risk tables. Pure functions; ponnphase and bar-animation
// counters are passed in (renderer owns them). Frame numbers are 1-based ANIM.SKI indices.

/** SJ3: jumprisk — landing risk in permille for a slope index. */
export function jumprisk(slopeIdx: number): number {
  const table: Record<number, number> = {
    31: 1, 30: 2, 29: 4, 28: 7, 27: 12, 26: 19, 25: 29, 24: 41, 23: 54, 22: 70, 21: 90, 20: 120,
    19: 200, 18: 300, 17: 500, 16: 700,
  };
  let temp = 1;
  const v = table[slopeIdx];
  if (v !== undefined) temp += v;
  else if (slopeIdx <= 15) temp += 950;
  return temp;
}

/** SJ3: FindLanding — CPU landing threshold (px) for a slope index. */
export function findLanding(slopeIdx: number): number {
  if (slopeIdx <= 24) return 50;
  switch (slopeIdx) {
    case 25: return 48;
    case 26: return 45;
    case 27: return 40;
    case 28: return 36;
    case 29: return 32;
    case 30: return 28;
    case 31: return 24;
    case 32: return 22;
  }
  if (slopeIdx <= 39) return 20;
  if (slopeIdx <= 60) return 15;
  return 25;
}

type Range = readonly [number, number, number];

function lookup(v: number, ranges: readonly Range[], fallback = 0): number {
  for (const [lo, hi, val] of ranges) if (v >= lo && v <= hi) return val;
  return fallback;
}

const SKI_ON_SLOPE: readonly Range[] = [
  [4, 6, 1], [7, 9, 2], [10, 12, 3], [13, 16, 4], [17, 19, 5], [20, 24, 6],
  [25, 28, 7], [29, 33, 8], [34, 39, 9], [40, 48, 10], [49, 64, 11], [65, 90, 12],
];

/** SJ3: SuksiLaskussa — ski frame (71..83) from slope index. */
export function skiOnSlope(slopeIdx: number): number {
  return lookup(slopeIdx, SKI_ON_SLOPE) + 71;
}

/** SJ3 lays the skis flat on a run-out that rises; here they follow it: frames 84..95 are 72..83 turned upwards. */
export function skiOnGround(slopeIdx: number): number {
  const up = slopeIdx < 0 ? skiOnSlope(-slopeIdx) : 71;
  return up > 71 ? up + 12 : skiOnSlope(slopeIdx);
}

const SKI_IN_FLIGHT: readonly Range[] = [
  [-900, -258, 19], [-257, -216, 18], [-215, -176, 17], [-175, -136, 16], [-135, -97, 15],
  [-96, -59, 14], [-58, -20, 13], [20, 58, 1], [59, 96, 2], [97, 135, 3], [136, 175, 4],
  [176, 215, 5], [216, 257, 6],
];

/** SJ3: SuksiLennossa — ski frame (71..90) from skiPitch (kulmas). */
export function skiInFlight(skiPitch: number): number {
  return lookup(skiPitch, SKI_IN_FLIGHT) + 71;
}

/** SJ3: LaskuAsento — jumper frame on the inrun from the ski frame. */
export function inrunPose(skiFrame: number): number {
  const s = skiFrame - 71;
  let v = 0;
  if (s >= 2 && s <= 4) v = 1;
  else if (s >= 5 && s <= 6) v = 2;
  else if (s >= 7 && s <= 9) v = 3;
  else if (s >= 10 && s <= 12) v = 4;
  return v + 101;
}

/** SJ3: LaskuAnim — jumper frame in the outrun; style 2 = two-footed (+6). */
export function outrunPose(skiFrameOrIdx: number, style: number): number {
  let k = skiFrameOrIdx;
  if (k > 70) k -= 71;
  let v = 127;
  if (k >= 0 && k <= 4) v = 127;
  else if (k >= 5 && k <= 6) v = 126;
  else if (k === 7) v = 125;
  else if (k >= 8 && k <= 12) v = 124;
  if (style === 2) v += 6;
  return v;
}

const TAKEOFF_POSE: readonly Range[] = [
  [4, 6, 118], [7, 9, 119], [10, 13, 120], [14, 17, 121], [18, 20, 122], [21, 23, 123], [24, 50, 112],
];

/** SJ3: PonnAnim — take-off pose for a given ponnphase counter (the caller increments it). */
export function takeoffPose(ponnPhase: number): number {
  return lookup(ponnPhase, TAKEOFF_POSE, 117);
}

const FLIGHT_POSE: readonly Range[] = [
  [50, 61, 1], [62, 76, 2], [77, 95, 3], [96, 119, 4], [120, 149, 5], [150, 186, 6], [187, 100000, 7],
];

/** SJ3: LentoAnim — flight pose 107..113 from bodyAngle (107 = sweet spot 50..61). */
export function flightPose(bodyAngle: number): number {
  return lookup(bodyAngle, FLIGHT_POSE) + 106;
}

const BAR_SEQ: readonly Range[] = [
  [1000, 1012, 169], [1013, 1033, 170], [1034, 1046, 169], [1047, 1059, 164], [1060, 1072, 171],
  [1073, 1093, 172], [1094, 1106, 171],
  [2000, 2012, 173], [2013, 2025, 174], [2026, 2036, 175], [2037, 2047, 174], [2048, 2058, 175],
  [2059, 2071, 174], [2072, 2082, 173],
  [3000, 3024, 176], [3025, 3037, 177], [3038, 3200, 164],
];

/** SJ3: ParruAnim — bar idle animation frame for counter k; `done` = the original resets the counter. */
export function barPose(k: number): { frame: number; done: boolean } {
  const done = k === 1107 || k === 2083 || k === 3201;
  return { frame: done ? 164 : lookup(k, BAR_SEQ, 164), done };
}
