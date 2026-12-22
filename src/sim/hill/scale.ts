// The grid scale of a generated hill from its K point (docs/08 D1, rule changed 2026-11-26):
// m per grid unit = 0.25 for K ≥ 120, below that 0.25 · (K/120)^0.4. Big hills share one scale (as D1 first had it), small
// ones get a finer grid, so on screen (fixed jumper size in px, as in SJ3) a K15 does not look tiny next to a K120.
// Data only: the physics formulas do not change; Classic uses pk = 4 · m/unit as always.
// (Math.pow is fine here: the value is computed once when the hill is generated and stored rounded in the hill data.)

/** m per grid unit from K = 120 up, and the exponent of the power law below it */
export const SCALE_RULE = { mPerUnit: 0.25, fromK: 120, exponent: 0.4 } as const;

/** SJ3 pk for a hill with this K (pk = 4 · m per grid unit), rounded to 4 decimals so that the stored data is exact */
export function pkForK(k: number): number {
  if (!(k > 0)) throw new Error(`pkForK: K must be > 0 (got ${k})`);
  const m = k >= SCALE_RULE.fromK ? SCALE_RULE.mPerUnit : SCALE_RULE.mPerUnit * Math.pow(k / SCALE_RULE.fromK, SCALE_RULE.exponent);
  return Math.round(4 * m * 10000) / 10000;
}

/** metres per grid unit (= sim pixel, = SVG px of the profile) for a hill with this K; always exactly pkForK(k) / 4 */
export const metersPerUnitForK = (k: number): number => pkForK(k) / 4;
