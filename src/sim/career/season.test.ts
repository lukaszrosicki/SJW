// The loop of the career on the test hills: seasons, promotion, championships, retirement.
import { describe, expect, it } from 'vitest';
import { Competition, eventResult, type CalendarDef, type CompetitionOptions, type HillInfo } from '../competition';
import { fixture, MODERN_HILLS } from '../modern/fixtures';
import { championshipDue, qualifiesForChampionship } from './championships';
import { newCareer, type CareerState } from './model';
import { parseCareer } from './save';
import {
  careerCompetitionOptions, championshipOptions, finishChampionship, finishCompetition, finishSeason, levelAfter, outcomeOf, seasonDone, seasonNumbers,
  startSeason,
} from './season';

const hills = new Map(['k90', 'k120', 'k185'].map((id) => {
  const f = fixture(id, MODERN_HILLS.find((h) => h.id === id)!.params);
  return [f.def.id, f] as const;
}));
const infos = new Map<string, HillInfo>([...hills].map(([id, f]) => [id, { id, name: id, k: f.def.kr, hs: f.def.hs }]));
const calendar: CalendarDef = { version: 1, id: 'test', name: 'Test', events: [{ hill: 'k90' }, { hill: 'k120' }], championships: { worlds: 1 } };

function run(hill: string, options: CompetitionOptions): Competition {
  const f = hills.get(hill)!;
  const c = new Competition({ profile: f.profile, track: f.track, hs: f.def.hs }, options);
  c.simulateRest();
  return c;
}

/** one season with everything simulated */
function season(c: CareerState): CareerState {
  let s = startSeason(c, calendar, infos);
  while (!seasonDone(s)) {
    const e = championshipDue(s);
    if (e) {
      const comp = run(e.hill, championshipOptions(s, e));
      const result = eventResult(comp);
      const w = comp.entrant(result[0]!.id);
      s = finishChampionship(s, e, result, { name: w.name, country: w.country }, qualifiesForChampionship(s)).career;
    } else {
      const comp = run(s.season!.calendar[s.season!.events.length]!.hill, careerCompetitionOptions(s));
      s = finishCompetition(s, eventResult(comp), comp.sharedQuali()).career;
    }
    expect(parseCareer(JSON.stringify(s))).toEqual(s);
  }
  return finishSeason(s).career;
}

const make = () => newCareer({ seed: 5, strength: 100, player: { name: 'A', country: 'POL' } });

describe('promotion and relegation', () => {
  it('follows docs/23 §3', () => {
    expect([outcomeOf('jun', 10, 0), outcomeOf('jun', 11, 0), outcomeOf('jun', 75, 2)]).toEqual(['up', 'stay', 'up']);
    expect([outcomeOf('fis', 8, 0), outcomeOf('fis', 75, 0)]).toEqual(['up', 'stay']);
    expect([outcomeOf('coc', 5, 0), outcomeOf('coc', 60, 0), outcomeOf('coc', 61, 0)]).toEqual(['up', 'stay', 'down']);
    expect([outcomeOf('wc', 1, 0), outcomeOf('wc', 50, 0), outcomeOf('wc', 51, 0)]).toEqual(['stay', 'stay', 'down']);
    expect([levelAfter('jun', 'up'), levelAfter('wc', 'down')]).toEqual(['fis', 'coc']);
  });
});

describe('career seasons', () => {
  it('a junior season trains, pays and ages; the same career gives the same season', () => {
    const c = make();
    const a = season(c);
    expect([a.age, a.seasonYear, a.history.length, a.season, a.records.competitions]).toEqual([17, 2028, 1, null, 4]);
    expect(a.skills.flight).toBeGreaterThan(c.skills.flight);
    expect(a.money).toBeGreaterThan(c.money);
    expect(season(c)).toEqual(a);
  }, 60000);

  it('a junior season ends with the Junior Worlds, alone and with the team, up to the age of 20', () => {
    expect(season(make()).events.map((e) => [e.kind, e.size])).toEqual([['juniors', 'normal'], ['juniors', 'team']]);
    expect(season({ ...make(), level: 'fis', age: 21 }).events).toEqual([]);
    expect(season({ ...make(), level: 'coc', age: 18 }).events).toEqual([]);
  }, 60000);

  it('a World Cup season holds the championships without cup points', () => {
    const a = season({ ...make(), level: 'wc', age: 24 });
    expect(a.events.map((e) => [e.kind, e.size])).toEqual([['worlds', 'normal'], ['worlds', 'large'], ['worlds', 'team']]);
    expect(a.history[0]!.points).toBe(0);
    expect(a.history[0]!.outcome).toBe('down');
  }, 60000);

  it('the career ends after the season at 40', () => {
    expect(season({ ...make(), level: 'fis', age: 39 }).retired).toBe(false);
    expect(season({ ...make(), level: 'fis', age: 40 }).retired).toBe(true);
  }, 60000);
});

describe('season records', () => {
  it('counts places and the longest jump', () => {
    const s = startSeason(make(), calendar, infos).season!;
    const events = [
      [{ id: 0, points: 250, wc: 100, best: 905 }, { id: 1, points: 200, wc: 80 }],
      [{ id: 1, points: 200, wc: 100 }, { id: 0, points: 150, wc: 80, best: 880 }],
      [{ id: 1, points: 200, wc: 100 }],
    ];
    expect(seasonNumbers({ ...s, events })).toEqual({ starts: 2, podiums: 2, top10: 2, bestPlace: 1, avgPlace: 1.5, bestJump: 905 });
  });

  it('keeps them in the history', () => {
    expect(season(make()).history[0]).toHaveProperty('starts');
  });

  it('leaves out what there is nothing of', () => {
    const s = startSeason(make(), calendar, infos).season!;
    expect(seasonNumbers(s)).toEqual({ starts: 0, podiums: 0, top10: 0 });
  });

  it('loads a history without them', () => {
    const old = { ...make(), history: [{ year: 2027, age: 16, level: 'jun', rank: 20, points: 3, wins: 0, outcome: 'stay' }] };
    expect(parseCareer(JSON.stringify(old))).toEqual(old);
  });
});
