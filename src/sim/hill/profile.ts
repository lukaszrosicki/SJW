// SJ3: MAKI.PAS — LaskeLinjat (profile from the FRONT bitmap), Profiili, MakiKulma.
import { roundHalfAway } from '../core';

export interface HillParams {
  /** K point, m (SJ3: kr) */
  kr: number;
  /** length scale (SJ3: pk), HILLBASE value / 100 */
  pk: number;
  /** base fall factor (SJ3: plsave), HILLBASE value / 10000 */
  plsave: number;
  /** max inrun speed (SJ3: vxfinal) */
  vxfinal: number;
}

export interface HillProfile extends HillParams {
  /** SJ3: ProfiiliY[0..1300], integer pixels, Y grows downward */
  groundY: Int16Array;
  /** SJ3: KeulaX — take-off edge column */
  takeoffEdgeX: number;
  /** SJ3: KeulaY = Profiili(KeulaX) */
  takeoffEdgeY: number;
  /** K5: playable width in columns; undefined = 1024 (originals) */
  width?: number;
  /** H1: sim column where the jumper sits on the bar (SJ3: always 10); a hill drawn with a free margin on the left starts at margin + 10 */
  startColumn?: number;
}

const PROFILE_LEN = 1301;

/**
 * SJ3: LaskeLinjat. ground(x) = first row whose rightmost non-zero pixel lies beyond x
 * (rows are scanned top to bottom; if none, the last row). Columns past the bitmap repeat the last one.
 * takeoffEdgeX = last column where the profile drops by more than 3 px, minus 1.
 */
export function buildProfile(
  frontPixels: Uint8Array,
  width = 1024,
  height = 512,
): { groundY: Int16Array; takeoffEdgeX: number } {
  // SJ3: LinjanPituus[y] = index of last non-zero pixel + 1
  const lineLength = new Int32Array(height);
  for (let y = 0; y < height; y++) {
    let len = 0;
    const row = y * width;
    for (let x = 0; x < width; x++) if (frontPixels[row + x] !== 0) len = x + 1;
    lineLength[y] = len;
  }
  const groundY = new Int16Array(PROFILE_LEN);
  for (let x = 0; x < width; x++) {
    let y = 0;
    for (; y < height - 1; y++) if ((lineLength[y] as number) > x) break;
    groundY[x] = y;
  }
  for (let x = width; x < PROFILE_LEN; x++) groundY[x] = groundY[width - 1] as number;

  let edge = 0;
  let former = 0;
  for (let x = 0; x < width; x++) {
    const y = groundY[x] as number;
    if (y - former > 3) edge = x; // the LAST such drop wins (prototype 5 took the first: P3)
    former = y;
  }
  return { groundY, takeoffEdgeX: edge - 1 };
}

/** SJ3: Profiili(x) — 0 outside 1..1299 (Q8). K5: the upper limit is groundY.length − 1 (= 1300 for every original). */
export function ground(h: Pick<HillProfile, 'groundY'>, x: number): number {
  return x > 0 && x < h.groundY.length - 1 ? (h.groundY[x] as number) : 0;
}

/** SJ3: MakiKulma(x) — slope index ≈ 44·tan(θ); 0 on the table (edge-14 < x <= edge). */
export function slope(h: HillProfile, x: number): number {
  const g = (i: number): number => ground(h, x + i);
  const value = g(9) + g(8) + g(7) + g(6) - g(-3) - g(-4) - g(-5) - g(-2);
  if (x > h.takeoffEdgeX - 15 && x <= h.takeoffEdgeX) return 0;
  return value;
}

/** Distance in decimetres (step 5 = 0.5 m): round(sqrt(dx² + dy²)·pk·0.5)·5 */
export function distanceDm(h: HillProfile, distX: number, posY: number): number {
  const dy = posY - h.takeoffEdgeY;
  return roundHalfAway(Math.sqrt(distX * distX + dy * dy) * h.pk * 0.5) * 5;
}

export interface LandingZone {
  /** first column of the marked zone (2/3 K) */
  startX: number;
  /** first column at or beyond K (colour 239 starts here) */
  kX: number;
  /** last column of the zone (1.2 K) */
  endX: number;
}

/** SJ3: LaskeLinjat landing-zone marking (238 before K, 239 behind), 2/3·K .. 1.2·K. */
export function landingZone(h: HillProfile, width = h.width ?? 1024): LandingZone {
  let startX = -1;
  let kX = -1;
  let endX = -1;
  for (let x = h.takeoffEdgeX; x <= width - 10; x++) {
    const hp = distanceDm(h, x - h.takeoffEdgeX, ground(h, x));
    if (hp >= (2 / 3) * h.kr * 10 && hp <= h.kr * 12) {
      if (startX < 0) startX = x;
      if (kX < 0 && hp >= h.kr * 10) kX = x;
      endX = x;
    }
  }
  return { startX, kX, endX };
}
