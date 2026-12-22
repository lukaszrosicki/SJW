// Single competition format (docs/17 §1, docs/01 §10): sizes, ranking with shared places, cuts and start orders. Pure.

/** SJ3: NumPl */
export const FIELD_SIZE = 75;
/** hills of this size or larger are ski flying hills */
export const FLYING_HS = 185;
export const ROUND2_SIZE = 30;

export const qualifiersFor = (hs: number): number => (hs >= FLYING_HS ? 40 : 50);

export interface Standing {
  id: number;
  /** points x10 */
  points: number;
}

export interface Ranked extends Standing {
  /** shared on equal points (SJ3: sija) */
  rank: number;
}

/** SJ3 knockout (4 hills): 50 from the qualification in 25 pairs, the winners and 5 lucky losers go on */
export const KO_FIELD = 50;
export const KO_LUCKY = 5;

/** a knockout pair: `high` placed better in the qualification and jumps second */
export interface KoPair {
  high: number;
  low: number;
}

/**
 * SJ3: dokosystem. Pairs 25–26, 24–27 … 1–50 of the qualification, in the order they jump. Exactly 50 take part (a tie on
 * the 50th place is cut by the order of the list).
 */
export function koPairs(quali: readonly Ranked[]): KoPair[] {
  const seeds = quali.slice(0, KO_FIELD).map((r) => r.id);
  const out: KoPair[] = [];
  for (let t = Math.floor(seeds.length / 2); t >= 1; t--) out.push({ high: seeds[t - 1] as number, low: seeds[seeds.length - t] as number });
  return out;
}

/** SJ3: the winner of each pair (the better qualifier on equal points) and the best 5 of the losers */
export function koAdvancing(pairs: readonly KoPair[], round1: readonly Ranked[]): { winners: number[]; lucky: number[] } {
  const points = new Map(round1.map((r) => [r.id, r.points]));
  const winners = pairs.map((p) => ((points.get(p.high) ?? 0) >= (points.get(p.low) ?? 0) ? p.high : p.low));
  const won = new Set(winners);
  return { winners, lucky: round1.filter((r) => !won.has(r.id)).slice(0, KO_LUCKY).map((r) => r.id) };
}

/** best first; equal points share the place and are listed by id */
export function rank(list: readonly Standing[]): Ranked[] {
  const sorted = [...list].sort((a, b) => b.points - a.points || a.id - b.id);
  const out: Ranked[] = [];
  sorted.forEach((s, i) => {
    const prev = out[i - 1];
    out.push({ ...s, rank: prev && prev.points === s.points ? prev.rank : i + 1 });
  });
  return out;
}

/** SJ3: qualified when sija <= limit, so ties on the last place all go through */
export const advancing = (ranked: readonly Ranked[], limit: number): number[] => ranked.filter((r) => r.rank <= limit).map((r) => r.id);

/** the next round starts in the reverse order of the standings */
export const reverseOrder = (ranked: readonly Ranked[], ids: readonly number[]): number[] => {
  const keep = new Set(ids);
  return ranked.filter((r) => keep.has(r.id)).map((r) => r.id).reverse();
};
