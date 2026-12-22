// The conditions of a competition besides the wind: the time of day, what falls and how full the stands are. All of it follows
// from the seed, so it is drawn once, when a season starts, and a replayed competition looks the same.
// Pure: no DOM, no Math.random. The picture (src/game/render) turns it into a lighting style of the hill's season.

export type CompTime = 'morning' | 'day' | 'dusk' | 'night';

/** in the order of the day */
export const COMP_TIMES: readonly CompTime[] = ['morning', 'day', 'dusk', 'night'];

export const isCompTime = (v: unknown): v is CompTime => COMP_TIMES.includes(v as CompTime);

/** how often each time comes up when nothing is given: most World Cup competitions are in the day or under floodlights */
const SHARE: readonly [CompTime, number][] = [['morning', 0.1], ['day', 0.35], ['dusk', 0.22], ['night', 0.33]];

/** an integer hash (mulberry32 step) of the seed and the event index, as 0..1 */
function unit(seed: number, index: number): number {
  let t = ((seed >>> 0) + Math.imul(index + 1, 0x9e3779b9)) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** the time of day drawn from the seed (the n-th competition of a season, 0 for a single one) */
export function timeFromSeed(seed: number, index = 0): CompTime {
  const u = unit(seed, index);
  let acc = 0;
  for (const [time, share] of SHARE) {
    acc += share;
    if (u < acc) return time;
  }
  return 'night';
}

/** the qualification is often held one time of day earlier than the competition, but not always */
export function qualiTime(time: CompTime, seed: number): CompTime {
  return unit(seed, 7001) < 0.6 ? (COMP_TIMES[COMP_TIMES.indexOf(time) - 1] ?? time) : time;
}

/** what falls during a competition: 0 nothing, 1 a little, 2 a lot (snow in winter, rain in summer) */
export function precipFromSeed(seed: number, index = 0): 0 | 1 | 2 {
  const u = unit(seed ^ 0x5a0f, index);
  return u < 0.7 ? 0 : u < 0.88 ? 1 : 2;
}

export type CompCrowd = 'empty' | 'few' | 'full';

/** how full the stands are: a qualification draws fewer people than the competition, a lower league fewer than the World Cup */
export function crowdFromSeed(seed: number, quali: boolean, lower: boolean): CompCrowd {
  const u = unit(seed, quali ? 7002 : 7003);
  const [empty, few] = lower ? (quali ? [0.7, 1] : [0.25, 0.9]) : quali ? [0.15, 0.85] : [0, 0.15];
  return u < empty! ? 'empty' : u < few! ? 'few' : 'full';
}
