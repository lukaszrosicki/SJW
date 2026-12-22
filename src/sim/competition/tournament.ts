// World Cup points and the result lines of a finished competition (docs/01 §10, docs/19). Pure.
import type { Competition } from './competition';
import { ROUND2_SIZE } from './format';

/** SJ3 (docs/01 §10): World Cup points for the places 1..30 */
export const WC_POINTS: readonly number[] = [100, 80, 60, 50, 45, 40, 36, 32, 29, 26, 24, 22, 20, 18, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1];

export const wcPoints = (place: number): number => WC_POINTS[place - 1] ?? 0;

/** one line of a finished competition */
export interface EventEntry {
  id: number;
  /** rounds 1 and 2 together, x10 */
  points: number;
  /** World Cup points of the final place */
  wc: number;
  /** longest jump without a fall of the series rounds, dm; missing in saves from before the statistics */
  best?: number;
}

/** the result lines of a finished competition, in the order of the final list */
export function eventResult(c: Competition): EventEntry[] {
  if (!c.finished) throw new Error('eventResult: the competition is not over');
  // place points only for those who reached the final round (SJ3: the top 30, ties included)
  const finalists = new Set(c.orders[c.series] ?? []);
  return c.finalStandings().map((r) => {
    const stood = c.jumps.slice(1).map((m) => m.get(r.id)).filter((j) => j && !j.fall).map((j) => j!.distanceDm);
    const best = stood.length ? { best: Math.max(...stood) } : {};
    return { id: r.id, points: r.points, wc: finalists.has(r.id) && r.rank <= ROUND2_SIZE ? wcPoints(r.rank) : 0, ...best };
  });
}
