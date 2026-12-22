import { describe, expect, it } from 'vitest';
import { newCareer, type CareerState, type SeasonRecord } from '../sim/career';
import type { EventEntry } from '../sim/competition';
import { careerStats } from './careerStats';

const make = (): CareerState => newCareer({ seed: 5, strength: 100, player: { name: 'A', country: 'POL' } });
const rec = (o: Partial<SeasonRecord>): SeasonRecord => ({ year: 2027, age: 16, level: 'jun', rank: 20, points: 0, wins: 0, outcome: 'stay', ...o });

describe('career statistics', () => {
  it('is empty at the start', () => {
    const s = careerStats(make());
    expect(s.seasons).toEqual([]);
    expect(s.form).toEqual([]);
    expect(s.totals).toMatchObject({ starts: 0, wins: 0, titles: 0, bestJump: null, medals: { gold: 0, silver: 0, bronze: 0 } });
  });

  it('adds up the history, the championships and the running season', () => {
    // second, then not in the final list
    const events: EventEntry[][] = [
      [{ id: 1, points: 200, wc: 100 }, { id: 0, points: 190, wc: 80, best: 912 }],
      [{ id: 1, points: 200, wc: 100 }],
    ];
    const c: CareerState = {
      ...make(),
      history: [rec({ rank: 1, outcome: 'up', top10: 4, bestJump: 880 }), rec({ year: 2028 })],
      season: { ...({} as NonNullable<CareerState['season']>), seed: 1, players: [], difficulty: { level: 'fis', strength: 100 }, events },
      events: [{ year: 2028, kind: 'worlds', size: 'large', hill: 'h', place: 3, winner: { name: 'B', country: 'NOR' } }],
      records: { wins: 2, podiums: 5, competitions: 17 },
    };
    const s = careerStats(c);
    expect(s.form).toEqual([2, null]);
    expect(s.seasons.map((x) => x.running)).toEqual([false, false, true]);
    expect(s.seasons[2]).toMatchObject({ points: 80, wins: 0, starts: 1, podiums: 1, bestPlace: 2, avgPlace: 2, bestJump: 912 });
    expect(s.totals).toEqual({
      starts: 17, wins: 2, podiums: 5, top10: 6, titles: 1, promotions: 1, bestJump: 912, medals: { gold: 0, silver: 0, bronze: 1 },
    });
  });
});
