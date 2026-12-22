// Career statistics across the seasons (docs/23 §9), computed from the career state. Pure.
import {
  placeIn, seasonNumbers, seasonRank,
  type CareerState, type SeasonRecord,
} from '../sim/career';

/** a season of the history, or the running one (no outcome yet; no rank before its first competition) */
export type CareerSeasonStat = Omit<SeasonRecord, 'rank' | 'outcome'> & { rank: number | null; outcome?: SeasonRecord['outcome']; running: boolean };

export interface CareerTotals {
  /** starts, wins and podiums include the championships */
  starts: number;
  wins: number;
  podiums: number;
  /** seasons from before the statistics add nothing */
  top10: number;
  /** finished seasons won */
  titles: number;
  promotions: number;
  /** longest jump of the season competitions, dm */
  bestJump: number | null;
  /** championship medals */
  medals: { gold: number; silver: number; bronze: number };
}

export interface CareerStats {
  /** oldest first, the running season last */
  seasons: CareerSeasonStat[];
  totals: CareerTotals;
  /** places of the player in the competitions of the running season; null = not in the final list */
  form: (number | null)[];
}

export function careerStats(c: CareerState): CareerStats {
  const seasons: CareerSeasonStat[] = c.history.map((h) => ({ ...h, running: false }));
  const s = c.season;
  if (s) {
    const { rank, points, wins } = seasonRank(s);
    seasons.push({ year: c.seasonYear, age: c.age, level: c.level, rank: s.events.length ? rank : null, points, wins, ...seasonNumbers(s), running: true });
  }
  const medal = (place: number): number => c.events.filter((e) => e.place === place).length;
  const jumps = seasons.flatMap((x) => x.bestJump ?? []);
  return {
    seasons,
    totals: {
      starts: c.records.competitions,
      wins: c.records.wins,
      podiums: c.records.podiums,
      top10: seasons.reduce((n, x) => n + (x.top10 ?? 0), 0) + c.events.filter((e) => e.place >= 1 && e.place <= 10).length,
      titles: c.history.filter((h) => h.rank === 1).length,
      promotions: c.history.filter((h) => h.outcome === 'up').length,
      bestJump: jumps.length ? Math.max(...jumps) : null,
      medals: { gold: medal(1), silver: medal(2), bronze: medal(3) },
    },
    form: s ? s.events.map(placeIn) : [],
  };
}
