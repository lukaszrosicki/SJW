// A season in the game (docs/19): the content calendars, the knockout tour, Planica with one qualification, the tables and
// the save. The hills are the Modern fixtures (no pack hill is assumed: step 3 replaces them all).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  Competition, FLYING_HS, PLAYER_ID, addEvent, cupStandings, eventResult, humanId, newSeason, seasonOver, tourStandings,
  type CalendarDef, type HillInfo, type SeasonState,
} from '../sim/competition';
import { fixture, MODERN_HILLS } from '../sim/modern/fixtures';
import { CALENDARS, calendarById, hillInfos, seasonCalendars } from './calendars';
import { allClassifications, calendarView, pairsView, resultsView, seasonIntro, seasonViews } from './results';
import { loadAnySeason, loadSeason, saveSeason, seasonCompetition, SEASON_KEY } from './seasonGame';
import { modernTrack, type KeyValueStore, type TrainingHill } from './session';

const hills: TrainingHill[] = MODERN_HILLS.filter((h) => ['k90', 'k120', 'k185'].includes(h.id)).map((h) => {
  const f = fixture(h.id, h.params);
  return { def: f.def, profile: f.profile, modernDeg: f.track.takeoffDeg };
});
const infos = hillInfos(hills);
const hill = (id: string): TrainingHill => hills.find((h) => h.def.id === id) as TrainingHill;
const id = (k: string): string => hills.find((h) => h.def.id.includes(k))!.def.id;

const memory = (): KeyValueStore => {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
};

const ME = { name: 'ŁUKASZ', country: 'POL' };
const BRO = { name: 'BRAT', country: 'POL' };
/** a short season: the Four Hills (knockout), then Planica (two flying competitions, one qualification) */
const SHORT: CalendarDef = {
  version: 1, id: 'short', name: 'Sezon skrócony',
  tours: { 'four-hills': { name: 'Turniej Czterech Skoczni', ko: true }, planica: { name: 'Planica', sharedQuali: true } },
  events: [
    { hill: 'k120', tour: 'four-hills' }, { hill: 'k90', tour: 'four-hills' }, { hill: 'k90', tour: 'four-hills' }, { hill: 'k120', tour: 'four-hills' },
    { hill: 'k185', tour: 'planica' }, { hill: 'k185', tour: 'planica' },
  ].map((e) => ({ ...e, hill: id(e.hill) })),
};
const short = (players = [ME, BRO], seed = 11): SeasonState =>
  newSeason({ seed, difficulty: { level: 'wc', strength: 100 }, players, calendar: SHORT, hills: infos });

/** the 18 hills of docs/19 with K and HS (the table) */
function docHills(): Map<string, HillInfo> {
  const out = new Map<string, HillInfo>();
  for (const line of readFileSync('docs/19_KALENDARZ_PS.md', 'utf8').split(/\r?\n/)) {
    const c = line.split('|').map((x) => x.trim());
    if (c.length > 7 && /^\d+$/.test(c[1] ?? '')) out.set(`pack-${c[3]}`, { id: `pack-${c[3]}`, name: c[2] ?? '', k: Number(c[4]), hs: Number(c[5]) });
  }
  return out;
}

/** the next competition of the season, everybody simulated (the humans too) */
function play(s: SeasonState): { next: SeasonState; comp: Competition; views: ReturnType<typeof seasonViews> } {
  const h = hill(s.calendar[s.events.length]!.hill);
  let next = s;
  const opts = seasonCompetition(s, { watch: 'none' }, (n) => (next = n));
  const comp = new Competition({ profile: h.profile, track: modernTrack(h), hs: h.def.hs }, opts);
  comp.simulateRest();
  const views = opts.after!(comp);
  return { next, comp, views };
}

describe('calendars (content/calendars)', () => {
  it('use only the hills of docs/19: the 2026/27 World Cup and the stand-alone Four Hills', () => {
    const doc = docHills();
    expect(doc.size).toBe(21);
    const own = CALENDARS.filter((c) => !c.id.startsWith('career-') && !c.summer);
    expect(own.map((c) => c.id).sort()).toEqual(['four-hills', 'ski-flying', 'team-cup', 'world-cup']);
    expect(seasonCalendars().map((c) => c.id)).toEqual(['world-cup']);
    for (const c of own) expect(newSeason({ seed: 1, difficulty: { level: 'wc', strength: 100 }, players: [ME], calendar: c, hills: doc }).calendar.length).toBe(c.events.length);
    const wc = calendarById('world-cup')!;
    const s = newSeason({ seed: 1, difficulty: { level: 'wc', strength: 100 }, players: [ME], calendar: wc, hills: doc });
    expect(s.calendar).toHaveLength(30);
    // two competitions on every hill, one on the Four Hills and both Lahti hills
    const count = new Map<string, number>();
    for (const e of s.calendar) count.set(e.hill, (count.get(e.hill) ?? 0) + 1);
    expect(count.size).toBe(18);
    for (const [h, n] of count) expect(n, h).toBe(['oberstdorf', 'garmisch', 'innsbruck', 'bischofshofen', 'lahti', 'lahti-nh'].map((x) => `pack-${x}`).includes(h) ? 1 : 2);
    expect(s.calendar.filter((e) => e.tour === 'four-hills').map((e) => e.hill)).toEqual(['pack-oberstdorf', 'pack-garmisch', 'pack-innsbruck', 'pack-bischofshofen']);
    expect(s.tours.find((t) => t.id === 'four-hills')?.ko).toBe(true);
    expect(s.calendar.filter((e) => e.tour === 'planica')).toHaveLength(2);
    expect(s.tours.find((t) => t.id === 'planica')?.sharedQuali).toBe(true);
    expect([...new Set(s.calendar.filter((e) => e.flying).map((e) => e.hill))]).toEqual(['pack-vikersund', 'pack-planica']);
    expect(s.calendar.every((e) => e.flying === e.hs >= FLYING_HS)).toBe(true);
  });
});

describe('season with two humans', () => {
  it('runs the short season: knockout in the tour, top 10 prequalified, all four tables, the save', () => {
    const store = memory();
    let s = short();
    saveSeason(store, s);
    expect(loadSeason(store)).toEqual(s);
    expect(seasonIntro(s).map((v) => v.title)).toEqual(['KALENDARZ · SEZON SKRÓCONY']);
    expect(loadAnySeason(store)).toEqual(s);
    const titles: string[][] = [];
    while (!seasonOver(s)) {
      const { next, comp, views } = play(s);
      // the tour is played with knockout pairs, the flying hill without
      expect(comp.ko).toBe(s.calendar[s.events.length]!.tour === 'four-hills');
      // Planica: the second competition takes the qualification of the first over
      expect(comp.qualiShared).toBe(s.events.length === 5);
      // ties on the 10th place included
      expect(comp.prequalified).toHaveLength(s.events.length ? cupStandings(s).filter((r) => r.rank <= 10).length : 0);
      if (s.events.length) expect(comp.prequalified.length).toBeGreaterThanOrEqual(10);
      if (comp.ko) expect(comp.orders[1]).toHaveLength(50);
      titles.push(views.map((v) => v.title));
      for (const v of views) {
        expect(v.rows.every((r) => r.cells.length === v.columns.length), v.title).toBe(true);
        expect(v.rows.filter((r) => r.player).length, v.title).toBeGreaterThanOrEqual(v.title.startsWith('KALENDARZ') ? 0 : v.title === 'PUCHAR NARODÓW' ? 1 : 2);
      }
      s = next;
      saveSeason(store, s);
      if (!seasonOver(s)) expect(loadSeason(store)).toEqual(s);
    }
    expect(titles[0]).toEqual(['PUCHAR ŚWIATA', 'TURNIEJ CZTERECH SKOCZNI', 'KALENDARZ · SEZON SKRÓCONY']);
    expect(titles[3]).toEqual(['PUCHAR ŚWIATA', 'TURNIEJ CZTERECH SKOCZNI · WYNIK KOŃCOWY', 'KALENDARZ · SEZON SKRÓCONY']);
    expect(titles[4]).toEqual(['PUCHAR ŚWIATA', 'PLANICA', 'KLASYFIKACJA LOTÓW', 'KALENDARZ · SEZON SKRÓCONY']);
    // the end of the season: every classification, each cycle with its final table
    const end = ['PUCHAR ŚWIATA · KLASYFIKACJA KOŃCOWA', 'TURNIEJ CZTERECH SKOCZNI · WYNIK KOŃCOWY', 'PLANICA · WYNIK KOŃCOWY', 'KLASYFIKACJA LOTÓW · WYNIK KOŃCOWY', 'STATYSTYKI · ZAWODNICY', 'PUCHAR NARODÓW', 'KALENDARZ · SEZON SKRÓCONY'];
    expect(titles[5]).toEqual(end);
    expect(allClassifications(s).map((v) => v.title)).toEqual(end);
    // a finished season is not offered again, but its tables can be looked through
    expect(loadSeason(store)).toBeNull();
    expect(loadAnySeason(store)).toEqual(s);
    for (const id of [PLAYER_ID, humanId(1)]) {
      expect(cupStandings(s).some((r) => r.id === id)).toBe(true);
      expect(tourStandings(s, 'four-hills').some((r) => r.id === id)).toBe(true);
    }
    expect(calendarView(s, 'x').rows.every((r) => r.cells[5] !== '')).toBe(true);
  }, 180000);

  it('ignores a broken save and one of another version', () => {
    const store = memory();
    store.setItem(SEASON_KEY, '{oops');
    expect(loadSeason(store)).toBeNull();
    store.setItem(SEASON_KEY, JSON.stringify({ ...short(), version: 2 }));
    expect(loadSeason(store)).toBeNull();
  });
});

describe('knockout round of the tour', () => {
  it('pairs 25–26 … 1–50, takes the winners and 5 lucky losers and shows the opponent', () => {
    const s = short([ME], 23);
    const h = hill(s.calendar[0]!.hill);
    const comp = new Competition({ profile: h.profile, track: modernTrack(h), hs: h.def.hs }, seasonCompetition(s, { watch: 'none' }, () => {}));
    comp.simulateToHuman();
    comp.submit(comp.simulate(PLAYER_ID));
    comp.simulateToHuman();
    const seeds = comp.standings(0).map((x) => x.id);
    const pairs = comp.pairs();
    expect(pairs).toHaveLength(25);
    expect(pairs[0]).toEqual({ high: seeds[24], low: seeds[25] });
    expect(pairs[24]).toEqual({ high: seeds[0], low: seeds[49] });
    const view = pairsView(comp);
    expect(view.rows).toHaveLength(25);
    expect(view.rows.every((r) => r.cells.length === view.columns.length)).toBe(true);

    comp.nextRound();
    expect(comp.order.slice(0, 2)).toEqual([seeds[25], seeds[24]]);
    expect(comp.order).toHaveLength(50);
    while (comp.current !== null) comp.submit(comp.simulate(comp.current));
    const through = new Set(comp.advanced());
    expect(through.size).toBe(30);
    const lucky = comp.luckyLosers();
    expect(lucky).toHaveLength(5);
    const points = (id: number) => comp.jumps[1]!.get(id)!.total;
    for (const p of pairs) {
      const winner = points(p.high) >= points(p.low) ? p.high : p.low;
      const loser = winner === p.high ? p.low : p.high;
      expect(through.has(winner)).toBe(true);
      expect(through.has(loser)).toBe(lucky.includes(loser));
    }
    expect(resultsView(comp).rows.filter((r) => r.cells.at(-1) === 'LL')).toHaveLength(5);
    comp.nextRound();
    expect(comp.order).toHaveLength(30);
    while (comp.current !== null) comp.submit(comp.simulate(comp.current));
    expect(eventResult(comp).filter((e) => e.wc > 0).length).toBeGreaterThanOrEqual(30);
    expect(addEvent(s, eventResult(comp)).events).toHaveLength(1);
  }, 60000);
});
