import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { DEFAULT_CHOICE, conditionsOf, sourceOf, type Conditions } from './conditions';
import { greetings, placeOf, remarks, welcome } from './welcome';

const hill = { id: 'pack-engelberg', name: 'Engelberg', kr: 125, hs: 140 };
const day: Conditions = { season: 'winter', time: 'day', precip: 0, crowd: 'few' };

it('knows where every hill of the game is', () => {
  const ids = (JSON.parse(readFileSync('public/hills/pack/index.json', 'utf8')) as { hills: string[] }).hills;
  for (const id of ids.filter((x) => !/^k\d/.test(x))) {
    expect(greetings({ hill: { id: `pack-${id}`, name: 'X', kr: 100, hs: 110 }, conditions: day, seed: 1 }).length, id).toBeGreaterThanOrEqual(3);
    expect(placeOf({ id: `pack-${id}`, name: 'X' }), id).not.toContain('skoczni X');
  }
});

it('says what the weather is, and no snow in summer', () => {
  expect(greetings({ hill, conditions: day, seed: 1 })).toContain('Witamy w ten piękny, słoneczny dzień w Engelbergu.');
  const wet = { hill, conditions: { ...day, season: 'summer' as const, precip: 2 as const }, seed: 1 };
  const rain = [...greetings(wet), ...remarks(wet)];
  expect(rain.join()).not.toMatch(/śnie|słon/i);
  expect(welcome({ hill, conditions: day, seed: 5 })).toEqual(welcome({ hill, conditions: day, seed: 5 }));
  expect(new Set(Array.from({ length: 60 }, (_, seed) => welcome({ hill, conditions: day, seed }).line)).size).toBeGreaterThan(3);
  // a training is not a competition
  const calm = Array.from({ length: 60 }, (_, seed) => welcome({ hill: { ...hill, id: 'pack-willingen' }, conditions: day, seed, training: true }));
  expect(calm.every((w) => w.remark === '' && !/zawod|najlepszych/.test(w.line))).toBe(true);
});

it('the qualification may be earlier in the day, a time the player chose is kept', () => {
  const both = Array.from({ length: 80 }, (_, seed) => [conditionsOf({ seed, time: 'night' }, true).time, conditionsOf({ seed, time: 'night' }, false).time]);
  expect(new Set(both.map((b) => b[0]))).toEqual(new Set(['dusk', 'night']));
  expect(both.every((b) => b[1] === 'night')).toBe(true);
  expect(conditionsOf({ ...sourceOf({ ...DEFAULT_CHOICE, time: 'night' }), seed: 3 }, true).time).toBe('night');
});

it('a competition draws more people than its qualification', () => {
  const full = (quali: boolean): number => Array.from({ length: 200 }, (_, seed) => conditionsOf({ seed }, quali).crowd).filter((c) => c === 'full').length;
  expect(full(false)).toBeGreaterThan(full(true) * 3);
});
