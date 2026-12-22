// Season statistics and the per competition columns of the classifications.
import { describe, expect, it } from 'vitest';
import { newSeason, parseSeason, wcPoints, type CalendarDef, type EventEntry, type HillInfo, type SeasonState } from '../sim/competition';
import { allClassifications, cupView, hillCodes, tourView } from './results';
import { placesOf, seasonStats, statsViews } from './stats';

const HILLS: HillInfo[] = [
  { id: 'lahti', name: 'Lahti', k: 116, hs: 130 },
  { id: 'lahti-nh', name: 'Lahti (normalna)', k: 90, hs: 100 },
  { id: 'wisla', name: 'Wisła', k: 120, hs: 134 },
];
const CALENDAR: CalendarDef = {
  version: 1, id: 'test', name: 'Test',
  tours: { t: { name: 'Turniej' } },
  events: [{ hill: 'lahti-nh' }, { hill: 'wisla', tour: 't' }, { hill: 'lahti', tour: 't' }, { hill: 'wisla' }, ...Array.from({ length: 26 }, () => ({ hill: 'lahti' }))],
};

/** a competition: the ids in the order of the final list, points falling by place */
const result = (ids: number[], best?: number): EventEntry[] =>
  ids.map((id, i) => ({ id, points: 3000 - i * 10, wc: wcPoints(i + 1), ...(best === undefined ? {} : { best: best - i }) }));

function season(events: EventEntry[][]): SeasonState {
  const s = newSeason({
    seed: 5, difficulty: { level: 'wc', strength: 100 }, players: [{ name: 'JA', country: 'POL' }], calendar: CALENDAR,
    hills: new Map(HILLS.map((h) => [h.id, h])),
  });
  return { ...s, events };
}

const three = (): SeasonState => season([result([1, 0, 2], 1300), result([1, 2, 0], 1400), result([2, 1])]);

describe('season statistics', () => {
  it('counts wins, podiums, places, streaks and jumps per athlete and the places of the humans', () => {
    const st = seasonStats(three());
    const by = new Map(st.athletes.map((a) => [a.id, a]));
    expect(by.get(1)).toMatchObject({ starts: 3, points: 280, wins: 2, podiums: 3, top10: 3, best: 1, streak: 2, bestDm: 1400 });
    expect(by.get(1)?.average).toBeCloseTo(4 / 3);
    expect(by.get(2)).toMatchObject({ wins: 1, streak: 1, bestDm: 1399 });
    expect(by.get(0)).toMatchObject({ starts: 2, wins: 0, podiums: 2, best: 2, bestDm: 1398 });
    expect(st.athletes.map((a) => a.id)).toEqual([1, 2, 0]);
    expect(st.humans).toEqual([{ id: 0, name: 'JA', places: [2, 3, null] }]);
    expect(st.nations.reduce((sum, n) => sum + n.points, 0)).toBe(three().events.flat().reduce((sum, e) => sum + e.wc, 0));
    expect(st.nations.reduce((sum, n) => sum + n.wins, 0)).toBe(3);
  });

  it('shares a place on equal points, but not between finalists and the rest', () => {
    const places = placesOf([
      { id: 1, points: 500, wc: 100 }, { id: 2, points: 500, wc: 100 }, { id: 3, points: 400, wc: 60 }, { id: 4, points: 400, wc: 0 },
    ]);
    expect([...places.values()]).toEqual([1, 1, 3, 4]);
  });

  it('shows an old save without distances and accepts it', () => {
    const old = season([result([1, 0])]);
    expect(parseSeason(JSON.stringify(old))).toEqual(old);
    const [athletes, nations] = statsViews(old, 'Menu');
    expect(athletes?.rows.every((r) => r.cells.at(-1) === '—')).toBe(true);
    expect(nations?.next).toBe('Menu');
    for (const v of statsViews(old, 'x')) expect(v.rows.every((r) => r.cells.length === v.columns.length)).toBe(true);
    expect(statsViews(season([]), 'x')).toEqual([]);
    expect(allClassifications(old).map((v) => v.title).slice(-3)).toEqual(['STATYSTYKI · ZAWODNICY', 'PUCHAR NARODÓW', 'KALENDARZ · TEST']);
  });
});

describe('per competition columns', () => {
  it('gives every hill its own 3-letter code', () => {
    const codes = hillCodes(season([]).calendar);
    expect(Object.fromEntries(codes)).toEqual({ lahti: 'LAH', 'lahti-nh': 'LAN', wisla: 'WIS' });
  });

  it('keeps a column for every competition of a 30 competition season', () => {
    const v = cupView(three(), 'x');
    const events = v.columns.filter((c) => c.cls?.startsWith('ev'));
    expect(events).toHaveLength(30);
    expect(events.map((c) => c.label).slice(0, 4)).toEqual(['LAN', 'WIS', 'LAH', 'WIS']);
    expect(events[1]?.title).toBe('2. Wisła K120');
    expect(events.findIndex((c) => c.cls === 'ev latest')).toBe(2);
    expect(v.rows.every((r) => r.cells.length === v.columns.length && r.cls?.length === v.columns.length)).toBe(true);
    const me = v.rows.find((r) => r.player)!;
    const first = v.columns.findIndex((c) => c.cls?.startsWith('ev'));
    expect(me.cells.slice(first, first + 4)).toEqual(['80', '60', '–', '']);
    expect(me.cls?.slice(first, first + 4)).toEqual(['p2', 'p3', 'zero', undefined]);
    expect(me.cells[v.columns.findIndex((c) => c.label === 'razem')]).toBe('140');
  });

  it('shows the points notes in a tour', () => {
    const v = tourView(three(), 't', 'x');
    expect(v.columns.filter((c) => c.cls?.startsWith('ev'))).toHaveLength(2);
    expect(v.rows[0]?.cells.slice(-2)).toEqual(['300.0', '299.0']);
  });
});
