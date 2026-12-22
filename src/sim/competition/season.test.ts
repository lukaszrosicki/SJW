// World Cup season (docs/19): points, the prequalified top 10, tour and flying classifications, ties, hot-seat, saves.
import { beforeAll, describe, expect, it } from 'vitest';
import { fixture, MODERN_HILLS, type FixtureHill } from '../modern/fixtures';
import { Competition, PLAYER_ID, humanId, isHuman } from './competition';
import { FIELD_SIZE, KO_FIELD } from './format';
import {
  addEvent, cupStandings, eventSeed, flyingStandings, newSeason, parseSeason, prequalifiedOf, seasonCompetitionOptions,
  seasonOver, tourStandings, validateCalendar, type CalendarDef, type QualiRule, type HillInfo, type SeasonState,
} from './season';
import { WC_POINTS, eventResult, wcPoints, type EventEntry } from './tournament';

const fixtures = new Map<string, FixtureHill>();
const infos = new Map<string, HillInfo>();
beforeAll(() => {
  for (const h of MODERN_HILLS.filter((x) => ['k90', 'k120', 'k185'].includes(x.id))) {
    const f = fixture(h.id, h.params);
    fixtures.set(h.id, f);
    infos.set(h.id, { id: h.id, name: h.params.name, k: f.def.kr, hs: f.def.hs });
  }
});

const SHORT: CalendarDef = {
  version: 1, id: 'short', name: 'Krótki',
  tours: { fh: { name: 'Turniej Czterech Skoczni', ko: true } },
  events: [{ hill: 'k90' }, { hill: 'k120', tour: 'fh' }, { hill: 'k90', tour: 'fh' }, { hill: 'k120', tour: 'fh' }, { hill: 'k90', tour: 'fh' }, { hill: 'k185' }],
};
const DIFF = { level: 'wc', strength: 100 } as const;
const ME = { name: 'ŁUKASZ', country: 'POL' };
const BRO = { name: 'BRAT', country: 'POL' };

const start = (players = [ME], seed = 7): SeasonState => newSeason({ seed, difficulty: DIFF, players, calendar: SHORT, hills: infos });

/** the next competition of the season, everybody simulated (the humans too) */
function play(s: SeasonState): { next: SeasonState; comp: Competition } {
  const ev = s.calendar[s.events.length]!;
  const f = fixtures.get(ev.hill)!;
  const comp = new Competition({ profile: f.profile, track: f.track, hs: f.def.hs }, seasonCompetitionOptions(s));
  comp.simulateRest();
  return { next: addEvent(s, eventResult(comp), comp.sharedQuali()), comp };
}

/** a made-up result: ids in order, rank = position, points descending */
const fake = (ids: number[], tie?: [number, number]): EventEntry[] =>
  ids.map((id, i) => {
    const place = tie && i >= tie[0] && i <= tie[1] ? tie[0] + 1 : i + 1;
    return { id, points: 3000 - place * 10, wc: wcPoints(place) };
  });

describe('calendar', () => {
  it('checks hills, tours and that a tour is consecutive', () => {
    expect(validateCalendar(SHORT, infos)).toEqual([]);
    expect(validateCalendar({ ...SHORT, events: [{ hill: 'nope' }] }, infos)[0]).toContain('unknown hill');
    expect(validateCalendar({ ...SHORT, events: [{ hill: 'k90', tour: 'x' }] }, infos)[0]).toContain('unknown tour');
    const broken = { ...SHORT, events: [{ hill: 'k90', tour: 'fh' }, { hill: 'k90' }, { hill: 'k90', tour: 'fh' }] };
    expect(validateCalendar(broken, infos).join()).toContain('not consecutive');
    expect(() => newSeason({ seed: 1, difficulty: DIFF, players: [ME], calendar: broken, hills: infos })).toThrow();
  });

  it('resolves the hills and marks flying hills (HS ≥ 185)', () => {
    const s = start();
    expect(s.calendar.map((e) => e.flying)).toEqual([false, false, false, false, false, true]);
    expect(s.calendar.filter((e) => e.tour === 'fh')).toHaveLength(4);
    expect(s.tours).toEqual([{ id: 'fh', name: 'Turniej Czterech Skoczni', ko: true, sharedQuali: false }]);
  });
});

describe('points and classifications', () => {
  const ids = Array.from({ length: 50 }, (_, i) => i + 1);

  it('gives the SJ3 points to the top 30 only', () => {
    expect(WC_POINTS).toEqual([100, 80, 60, 50, 45, 40, 36, 32, 29, 26, 24, 22, 20, 18, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
    expect([1, 2, 10, 16, 30, 31, 50].map(wcPoints)).toEqual([100, 80, 26, 15, 1, 0, 0]);
  });

  it('adds up the cup, counts wins and lists the humans even without points', () => {
    let s = start([ME, BRO]);
    s = addEvent(s, fake(ids));
    s = addEvent(s, fake([2, 1, ...ids.slice(2)]));
    const cup = cupStandings(s);
    expect(cup[0]).toMatchObject({ id: 1, points: 180, rank: 1, wins: 1, per: [100, 80] });
    expect(cup[1]).toMatchObject({ id: 2, points: 180, rank: 1, wins: 1 });
    expect(cup.find((r) => r.id === PLAYER_ID)).toMatchObject({ points: 0, per: [null, null] });
    expect(cup.find((r) => r.id === humanId(1))).toBeDefined();
  });

  it('counts only tour competitions in the tour (points of the rounds) and only flying hills in the flying classification', () => {
    let s = start();
    for (let i = 0; i < 6; i++) s = addEvent(s, fake(i === 5 ? [9, ...ids.filter((x) => x !== 9)] : ids));
    const tour = tourStandings(s, 'fh');
    expect(tour[0]!.per).toHaveLength(4);
    expect(tour[0]).toMatchObject({ id: 1, points: 4 * 2990 });
    const fly = flyingStandings(s);
    expect(fly[0]).toMatchObject({ id: 9, points: 100, per: [100] });
    expect(fly.find((r) => r.id === 1)).toMatchObject({ points: 80 });
    expect(seasonOver(s)).toBe(true);
  });

  it('shares places on equal points', () => {
    let s = start();
    s = addEvent(s, fake(ids, [2, 3]));
    const cup = cupStandings(s);
    expect(cup.slice(0, 5).map((r) => r.rank)).toEqual([1, 2, 3, 3, 5]);
    expect(cup[2]!.points).toBe(cup[3]!.points);
  });
});

describe('prequalified (SJ3 qual=2)', () => {
  const ids = Array.from({ length: 50 }, (_, i) => i + 1);

  it('none in the first competition, then the top 10 of the cup, ties on the 10th place included', () => {
    let s = start();
    expect(prequalifiedOf(s)).toEqual([]);
    expect(seasonCompetitionOptions(s).prequalified).toEqual([]);
    s = addEvent(s, fake(ids));
    expect(prequalifiedOf(s)).toEqual(ids.slice(0, 10));
    const tied = addEvent(start(), fake(ids, [9, 10]));
    expect(prequalifiedOf(tied)).toEqual(ids.slice(0, 11));
  });

  it('the season rule (step 4b): FIS nobody, top 15, and top N only in the knockout tour', () => {
    const withRule = (qualiRule: QualiRule): SeasonState => newSeason({ seed: 7, difficulty: DIFF, players: [ME], calendar: SHORT, hills: infos, qualiRule });
    // after the 1st competition the next one is in the Four Hills (knockout); after the 5th it is k185 outside it
    const after = (st: SeasonState, n: number): SeasonState => {
      for (let i = 0; i < n; i++) st = addEvent(st, fake(ids));
      return st;
    };
    expect(start().qualiRule).toBe('top10');
    expect(prequalifiedOf(after(withRule('fis'), 1))).toEqual([]);
    expect(prequalifiedOf(after(withRule('fis'), 5))).toEqual([]);
    expect(prequalifiedOf(after(withRule('top15'), 1))).toEqual(ids.slice(0, 15));
    expect(prequalifiedOf(after(withRule('top15'), 5))).toEqual(ids.slice(0, 15));
    expect(prequalifiedOf(after(withRule('top10-tcs'), 1))).toEqual(ids.slice(0, 10));
    expect(prequalifiedOf(after(withRule('top10-tcs'), 5))).toEqual([]);
    expect(prequalifiedOf(after(withRule('top15-tcs'), 1))).toEqual(ids.slice(0, 15));
    expect(prequalifiedOf(after(withRule('top15-tcs'), 5))).toEqual([]);
    // a save from before the choice keeps the SJ3 rule
    const { qualiRule: _, ...old } = after(start(), 5);
    expect(prequalifiedOf(old as SeasonState)).toEqual(ids.slice(0, 10));
  });

  it('a whole FIS season: nobody is ever prequalified', () => {
    let st = newSeason({ seed: 3, difficulty: DIFF, players: [ME], calendar: SHORT, hills: infos, qualiRule: 'fis' });
    while (!seasonOver(st)) {
      expect(seasonCompetitionOptions(st).prequalified).toEqual([]);
      st = play(st).next;
    }
  });

  it('skip the qualification and fill the 50 (40 on a flying hill) together with the qualifiers', () => {
    let s = addEvent(start(), fake(ids));
    s = { ...s, calendar: s.calendar.map((e) => ({ ...e, tour: null })) }; // no knockout here
    for (const hill of ['k120', 'k185']) {
      const f = fixtures.get(hill)!;
      const c = new Competition({ profile: f.profile, track: f.track, hs: f.def.hs }, seasonCompetitionOptions(s));
      const sure = ids.slice(0, 10);
      expect(c.prequalified).toEqual(sure);
      expect(c.order).toHaveLength(FIELD_SIZE - 10);
      for (const id of sure) expect(c.order).not.toContain(id);
      // the cup leader is the last of the field in the start list
      expect(c.entrants[c.entrants.length - 1]!.id).toBe(1);
      const limit = hill === 'k185' ? 40 : 50;
      expect(c.cutSize).toBe(limit - 10);
      c.simulateRest();
      const first = c.orders[1]!;
      const fromQuali = c.standings(0).filter((r) => r.rank <= limit - 10).length;
      expect(first).toHaveLength(fromQuali + 10);
      // the prequalified jump last, the cup leader at the very end
      expect(first.slice(-10)).toEqual([...sure].reverse());
    }
  });

  it('jump the qualification in a knockout competition and take part in exactly 50 places', () => {
    const s = addEvent(start(), fake(ids));
    const opts = seasonCompetitionOptions(s);
    expect(opts.ko).toBe(true);
    const f = fixtures.get('k120')!;
    const c = new Competition({ profile: f.profile, track: f.track, hs: f.def.hs }, opts);
    expect(c.order).toHaveLength(FIELD_SIZE);
    c.simulateRest();
    const field = c.advanced(0);
    expect(field).toHaveLength(KO_FIELD);
    for (const id of ids.slice(0, 10)) expect(field).toContain(id);
    expect(c.pairs()).toHaveLength(KO_FIELD / 2);
    expect(new Set(c.orders[1])).toEqual(new Set(field));
  });
});

describe('hot-seat', () => {
  it('puts every human in the field of 75, each in the middle of the first start list', () => {
    const f = fixtures.get('k90')!;
    const c = new Competition({ profile: f.profile, track: f.track, hs: f.def.hs }, { seed: 3, players: [ME, BRO, { name: 'C', country: 'GER' }] });
    expect(c.entrants).toHaveLength(FIELD_SIZE);
    expect(c.humans).toEqual([0, -1, -2]);
    expect(c.entrants.filter((e) => isHuman(e.id)).map((e) => e.name)).toEqual(expect.arrayContaining(['ŁUKASZ', 'BRAT', 'C']));
    expect(Math.max(...c.entrants.map((e) => e.id))).toBe(FIELD_SIZE - 3);
    for (const h of c.humans) {
      const at = c.order.indexOf(h);
      expect(at).toBeGreaterThanOrEqual(30);
      expect(at).toBeLessThan(62);
    }
    // the CPU jumps stop at each human
    c.simulateToHuman();
    expect(isHuman(c.current!)).toBe(true);
    c.submit(c.simulate(c.current!));
    c.simulateToHuman();
    expect(isHuman(c.current!)).toBe(true);
    expect(c.humansOut).toBe(false);
  });

  it('plays a whole season with two humans: same result for the same seed, both in every classification', () => {
    const run = (seed: number): SeasonState => {
      let s = start([ME, BRO], seed);
      while (!seasonOver(s)) s = play(s).next;
      return s;
    };
    const a = run(21);
    expect(JSON.stringify(a)).toBe(JSON.stringify(run(21)));
    expect(new Set(a.calendar.map((_, i) => eventSeed(a, i))).size).toBe(6);
    for (const table of [cupStandings(a), tourStandings(a, 'fh'), flyingStandings(a)]) {
      expect(table.some((r) => r.id === PLAYER_ID)).toBe(true);
      expect(table.some((r) => r.id === humanId(1))).toBe(true);
    }
    // every competition gave out the 1..30 points
    for (const e of a.events) expect(e.filter((x) => x.wc > 0).length).toBeGreaterThanOrEqual(30);
  });
});

describe('save', () => {
  it('reads back what it wrote and refuses another version or broken text', () => {
    const s = addEvent(start([ME, BRO]), fake([1, 2, 3]));
    expect(parseSeason(JSON.stringify(s))).toEqual(s);
    expect(parseSeason(JSON.stringify({ ...s, version: 2 }))).toBeNull();
    expect(parseSeason(JSON.stringify({ ...s, players: [] }))).toBeNull();
    expect(parseSeason('{')).toBeNull();
    expect(parseSeason(null)).toBeNull();
  });
});

describe('one qualification for a whole tour (Planica, step 4b)', () => {
  const PLANICA: CalendarDef = {
    version: 1, id: 'pl', name: 'Planica',
    tours: { planica: { name: 'Planica', sharedQuali: true } },
    events: [{ hill: 'k90' }, { hill: 'k185', tour: 'planica' }, { hill: 'k185', tour: 'planica' }, { hill: 'k90' }],
  };
  it('takes the qualification of the first competition over to the second, and the tour adds up the points', () => {
    let s = newSeason({ seed: 3, difficulty: DIFF, players: [ME, BRO], calendar: PLANICA, hills: infos });
    expect(s.tours[0]?.sharedQuali).toBe(true);
    s = play(s).next;
    expect(s.quali ?? null).toBeNull();
    const first = play(s);
    s = first.next;
    expect(s.quali?.jumps.length).toBe(first.comp.jumps[0]!.size);
    // survives the save
    s = parseSeason(JSON.stringify(s))!;
    const o = seasonCompetitionOptions(s);
    expect(o.sharedQuali).toBeDefined();
    const f = fixtures.get('k185')!;
    const second = new Competition({ profile: f.profile, track: f.track, hs: f.def.hs }, o);
    expect(second.qualiShared).toBe(true);
    expect(second.roundIndex).toBe(0);
    expect(second.current).toBeNull();
    expect(second.prequalified).toEqual(first.comp.prequalified);
    expect(second.advanced()).toEqual(first.comp.advanced(0));
    expect(second.entrants.map((e) => e.id)).toEqual(first.comp.entrants.map((e) => e.id));
    second.simulateRest();
    expect(second.orders[1]).toEqual(first.comp.orders[1]);
    s = addEvent(s, eventResult(second), second.sharedQuali());
    expect(s.quali ?? null).toBeNull();
    const tour = tourStandings(s, 'planica');
    const pts = (c: Competition, id: number): number => eventResult(c).find((e) => e.id === id)?.points ?? 0;
    const lead = tour[0]!;
    expect(lead.points).toBe(pts(first.comp, lead.id) + pts(second, lead.id));
    // the next competition (not in the tour) has its own qualification
    expect(seasonCompetitionOptions(s).sharedQuali).toBeUndefined();
  });
});
