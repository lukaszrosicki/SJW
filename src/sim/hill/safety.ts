// H2: slope and fall-risk strip along the landing hill (docs/01 §7: jumprisk(MakiKulma)), the take-off drop and table checks.
// Pure; reads the physics profile (sim grid) and never changes it. All thresholds live in SAFETY (one place, documented in docs/06 §H2).
import { slope, ground, type HillProfile } from './profile';
import { jumprisk } from '../poses';

export const SAFETY = {
  /** fall risk (permille, jumprisk) up to which the strip is green / yellow; above = red */
  riskOkMax: 20,
  riskWarnMax: 70,
  /** SJ3: from this slope index on jumprisk = 1 (permille); below it the risk grows */
  safeIdx: 32,
  /** at HS the slope index below this means a flat run-out at HS */
  flatHsIdx: 22,
  /** the physics detects the take-off by a drop of more than this many grid px between two columns */
  dropPx: 3,
  /** the table (14 columns before the edge) may differ by this many px before it is called not horizontal */
  tableTolPx: 1,
};

export type RiskLevel = 'ok' | 'warn' | 'bad';

export interface SlopeSample {
  /** sim column */
  col: number;
  /** metres from the edge (x) and below it (y, down) */
  x: number;
  y: number;
  /** MakiKulma index (SJ3) and the angle in degrees */
  idx: number;
  deg: number;
  /** jumprisk, permille */
  risk: number;
  level: RiskLevel;
}

export const riskLevel = (risk: number): RiskLevel => (risk <= SAFETY.riskOkMax ? 'ok' : risk <= SAFETY.riskWarnMax ? 'warn' : 'bad');

/** MakiKulma index -> degrees (idx ≈ 44·tan θ on the square grid) */
export const idxToDeg = (idx: number): number => (Math.atan(idx / 44) * 180) / Math.PI;

export function sampleAt(h: HillProfile, col: number): SlopeSample {
  const s = h.pk / 4;
  const idx = slope(h, col);
  const x = (col - h.takeoffEdgeX) * s;
  const y = (ground(h, col) - h.takeoffEdgeY) * s;
  // docs/01 §7: a landing shorter than 2/3 K carries no risk (SJ3: if dm < 20/3·kr then risk = 1)
  const risk = Math.hypot(x, y) < (2 / 3) * h.kr ? 1 : jumprisk(idx);
  return { col, x, y, idx, deg: idxToDeg(idx), risk, level: riskLevel(risk) };
}

/** every column from the edge to the end of the playable run-out */
export function slopeStrip(h: HillProfile): SlopeSample[] {
  const end = Math.min(h.groundY.length - 2, (h.width ?? 1024) - 30);
  const out: SlopeSample[] = [];
  for (let c = h.takeoffEdgeX + 1; c <= end; c++) out.push(sampleAt(h, c));
  return out;
}

/** column whose chord from the edge reaches `d` metres (the same rule as the sim's distance, SJ3 distanceDm without rounding) */
export function colAtChord(h: HillProfile, d: number): number | null {
  const s = h.pk / 4;
  for (let c = h.takeoffEdgeX; c < h.groundY.length - 1; c++) {
    if (Math.hypot((c - h.takeoffEdgeX) * s, (ground(h, c) - h.takeoffEdgeY) * s) >= d) return c;
  }
  return null;
}

export interface SafetyReport {
  /** grid px the ground falls at the columns right behind the edge (the largest 1-column drop within 3 columns) */
  dropPx: number;
  dropOk: boolean;
  /** columns where the ground falls by more than 3 px (the physics takes the LAST as the edge) */
  dropCols: number[];
  /** height difference over the 14 columns of the table, px */
  tablePx: number;
  tableFlat: boolean;
  P: SlopeSample | null;
  K: SlopeSample | null;
  HS: SlopeSample | null;
  warnings: string[];
}

/** checks the physics profile; P / HS in metres of chord (information only) */
export function checkSafety(h: HillProfile, marks: { p: number; k: number; hs: number }): SafetyReport {
  const warnings: string[] = [];
  const e = h.takeoffEdgeX;
  const dropCols: number[] = [];
  for (let c = 1; c < h.groundY.length - 1; c++) if ((h.groundY[c] as number) - (h.groundY[c - 1] as number) > SAFETY.dropPx) dropCols.push(c);
  let dropPx = 0;
  for (let c = e; c <= e + 3; c++) dropPx = Math.max(dropPx, ground(h, c + 1) - ground(h, c));
  const dropOk = dropCols.includes(e + 1);
  if (!dropOk) {
    warnings.push(`brak uskoku pod progiem: spadek ${dropPx} px < ${SAFETY.dropPx + 1} px tuż za krawędzią (fizyka wykrywa próg po spadku > ${SAFETY.dropPx} px)`);
  } else if (dropCols[dropCols.length - 1] !== e + 1) {
    warnings.push(`drugi uskok > ${SAFETY.dropPx} px dalej na profilu (kolumna ${dropCols[dropCols.length - 1]}): to on byłby progiem w oryginale (ostatni wygrywa)`);
  }
  const tablePx = Math.abs(ground(h, e) - ground(h, e - 14));
  const tableFlat = tablePx <= SAFETY.tableTolPx;
  if (!tableFlat) warnings.push(`stół nie jest poziomy: ${tablePx} px różnicy na 14 kolumnach przed progiem (fizyka i tak liczy tam nachylenie 0)`);

  const at = (d: number): SlopeSample | null => {
    const c = colAtChord(h, d);
    return c === null ? null : sampleAt(h, c);
  };
  const P = at(marks.p);
  const K = at(marks.k);
  const HS = at(marks.hs);
  if (!K) warnings.push(`profil jest za krótki, by osiągnąć K = ${marks.k} m`);
  else if (K.idx < SAFETY.safeIdx) warnings.push(`nachylenie przy K < ${SAFETY.safeIdx} (indeks ${K.idx}, ${K.deg.toFixed(1)}°) → ryzyko upadku rośnie (${K.risk}‰ wobec 1‰)`);
  if (!HS) warnings.push(`profil jest za krótki, by osiągnąć HS = ${marks.hs} m`);
  else {
    if (HS.idx < SAFETY.flatHsIdx) warnings.push(`HS na wypłaszczeniu (indeks ${HS.idx}, ${HS.deg.toFixed(1)}°): ryzyko ${HS.risk}‰, skoki za HS będą często upadać`);
    if (K && HS.idx > K.idx) warnings.push(`przy HS (${HS.idx}) jest bardziej stromo niż przy K (${K.idx}): zeskok powinien się wypłaszczać`);
  }
  const bad = slopeStrip(h).filter((s) => s.x > 0 && s.x <= marks.k && s.level === 'bad');
  if (bad.length) warnings.push(`czerwony odcinek przed K: x ${bad[0]!.x.toFixed(0)}…${bad[bad.length - 1]!.x.toFixed(0)} m (ryzyko > ${SAFETY.riskWarnMax}‰), skoki krótsze też mogą upadać`);
  return { dropPx, dropOk, dropCols, tablePx, tableFlat, P, K, HS, warnings };
}
