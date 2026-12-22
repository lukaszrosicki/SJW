import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { calendarById } from '../game/calendars';
import { scheduleChampionships } from '../sim/career';
import { withSummer, type HillInfo } from '../sim/competition';
import { planFrom, planHtml, seasonBlocks } from './seasonPlan';

const ids = (JSON.parse(readFileSync('public/hills/pack/index.json', 'utf8')) as { hills: string[] }).hills;
const hills = new Map<string, HillInfo>(ids.map((id) => {
  const c = JSON.parse(readFileSync(`public/hills/pack/${id}.json`, 'utf8')) as { name: string; base: { kr: number; hs: number } };
  return [`pack-${id}`, { id: `pack-${id}`, name: c.name, k: c.base.kr, hs: c.base.hs }];
}));

it('a World Cup year: the summer cup first, then the cup with the tour, flying and the championships in between', () => {
  const calendar = withSummer(calendarById('world-cup')!, calendarById('career-summer')!);
  const events = scheduleChampionships(2030, calendar, hills);
  const plan = { ...planFrom(calendar, hills), events };
  const blocks = seasonBlocks(plan);
  expect(blocks[0]!.kind).toBe('summer');
  expect(blocks.filter((b) => b.kind === 'event').map((b) => b.title)).toEqual(['Igrzyska olimpijskie', 'MŚ w lotach']);
  expect(blocks.filter((b) => b.kind === 'tour')[0]!.stops).toHaveLength(4);
  expect(blocks.some((b) => b.kind === 'flying')).toBe(true);
  // every competition once, in order
  expect(blocks.flatMap((b) => b.stops).flatMap((s) => s.nr ?? [])).toEqual(calendar.events.map((_, i) => i + 1));
  // exactly one is next once the season runs, a championship goes before the competition after it
  const after = events[0]!.after;
  const running = seasonBlocks({ ...plan, done: after }).flatMap((b) => b.stops).filter((s) => s.next);
  expect(running).toHaveLength(1);
  expect(running[0]!.nr).toBeUndefined();
  expect(planHtml(plan, () => 'PL')).toContain('Turniej Czterech Skoczni');
});
