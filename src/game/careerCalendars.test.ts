// The career calendars (docs/23 §2, §11) on the hills of the pack.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CAREER_CALENDAR, CAREER_LEVELS, SHORT_WC_CALENDAR, championshipsOf, scheduleChampionships } from '../sim/career';
import { cupStandings, newSeason, summerStandings, validateCalendar, withSummer, type HillInfo } from '../sim/competition';
import { calendarById } from './calendars';

const ids = (JSON.parse(readFileSync('public/hills/pack/index.json', 'utf8')) as { hills: string[] }).hills;
const hills = new Map<string, HillInfo>(ids.map((id) => {
  const c = JSON.parse(readFileSync(`public/hills/pack/${id}.json`, 'utf8')) as { name: string; base: { kr: number; hs: number } };
  return [`pack-${id}`, { id: `pack-${id}`, name: c.name, k: c.base.kr, hs: c.base.hs }];
}));

describe('career calendars', () => {
  it('have 8, 12, 14 and 30 competitions (20 in the short World Cup) on hills of the pack', () => {
    const all = [...CAREER_LEVELS.map((l) => CAREER_CALENDAR[l]), SHORT_WC_CALENDAR].map((id) => calendarById(id)!);
    for (const c of all) expect(validateCalendar(c, hills), c.id).toEqual([]);
    expect(all.map((c) => c.events.length)).toEqual([8, 12, 14, 30, 20]);
    const k = (i: number): number[] => all[i]!.events.map((e) => hills.get(e.hill)!.k);
    expect([Math.min(...k(0)), Math.max(...k(0))]).toEqual([30, 80]);
    expect([Math.min(...k(1)), Math.max(...k(1))]).toEqual([85, 105]);
    expect(Math.max(...k(2))).toBeLessThanOrEqual(125);
  });

  it('the summer cups are on hills of the pack and count apart from the World Cup', () => {
    for (const id of ['summer-cup', 'career-summer']) expect(validateCalendar(calendarById(id)!, hills), id).toEqual([]);
    const wc = calendarById(CAREER_CALENDAR.wc)!;
    const both = withSummer(wc, calendarById('career-summer')!);
    expect(both.events.length).toBe(34);
    expect(both.championships?.worlds).toBe(wc.championships!.worlds! + 4);
    const s = newSeason({ seed: 1, difficulty: { level: 'wc', strength: 100 }, players: [{ name: 'X', country: 'POL' }], calendar: both, hills });
    const won = { ...s, events: s.calendar.slice(0, 4).map(() => [{ id: 0, points: 2500, wc: 100 }]) } as unknown as typeof s;
    expect(cupStandings(won)[0]!.points).toBe(0);
    expect(summerStandings(won)[0]!.points).toBe(400);
  });

  it('the championships of a year: Worlds, Olympics, ski flying', () => {
    expect(championshipsOf(2027)).toEqual(['worlds']);
    expect(championshipsOf(2028)).toEqual(['flying']);
    expect(championshipsOf(2030)).toEqual(['olympics', 'flying']);
    const wc = calendarById(CAREER_CALENDAR.wc)!;
    const s = scheduleChampionships(2030, wc, hills);
    expect(s.map((e) => [e.kind, e.size, e.after])).toEqual([['olympics', 'normal', 20], ['olympics', 'large', 20], ['olympics', 'team', 20], ['flying', 'flying', 26]]);
    expect(s[0]!.k).toBeLessThanOrEqual(100);
    expect(s[3]!.hs).toBeGreaterThanOrEqual(185);
  });
});
