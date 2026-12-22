// The surroundings of a jump: season, time of day, what falls, how full the stands are. A season draws them when it starts
// (sim/competition/timeOfDay.ts); in training and in a single competition the player chooses. Render and sound only. No DOM.
import type { Attendance } from '../audio/catalogue';
import { crowdFromSeed, isCompTime, precipFromSeed, qualiTime, timeFromSeed } from '../sim/competition';
import { WEATHERS, type SeasonId, type WeatherId } from '../vector/light/styles';
import type { KeyValueStore } from './session';

export type Precip = 0 | 1 | 2 | 3;

export interface Conditions {
  season: SeasonId;
  time: WeatherId;
  precip: Precip;
  crowd: Attendance;
}

export interface ConditionsSource {
  seed: number;
  /** what is not given is drawn from the seed */
  season?: SeasonId;
  time?: WeatherId;
  precip?: Precip;
  crowd?: Attendance;
  /** the time was chosen by the player: the qualification has it too */
  fixed?: boolean;
  /** a league below the World Cup: fewer spectators */
  lower?: boolean;
}

/** the surroundings of the qualification and of the competition itself */
export function conditionsOf(o: ConditionsSource, quali: boolean): Conditions {
  const time = o.time ?? timeFromSeed(o.seed);
  return {
    season: o.season ?? 'winter',
    time: quali && !o.fixed && isCompTime(time) ? qualiTime(time, o.seed) : time,
    precip: o.precip ?? precipFromSeed(o.seed),
    crowd: o.crowd ?? crowdFromSeed(o.seed, quali, !!o.lower),
  };
}

/** what the player chose for training and single competitions; 'any' is drawn */
export interface ChosenConditions {
  season: SeasonId;
  time: WeatherId | 'any';
  precip: Precip | 'any';
  crowd: Attendance | 'any';
}
export const DEFAULT_CHOICE: ChosenConditions = { season: 'winter', time: 'day', precip: 0, crowd: 'any' };
export const CONDITIONS_KEY = 'sj2027.conditions';

export const SEASON_CHOICE = [['winter', 'zima'], ['summer', 'lato, igielit']] as const satisfies readonly (readonly [SeasonId, string])[];
export const TIME_CHOICE: readonly (readonly [WeatherId | 'any', string])[] = [...WEATHERS.map((w) => [w.id, w.label.toLowerCase()] as const), ['any', 'losowa']];
export const CROWD_CHOICE = [['any', 'losowo'], ['empty', 'puste trybuny'], ['few', 'garstka'], ['full', 'komplet']] as const satisfies readonly (readonly [Attendance | 'any', string])[];
export const precipChoice = (season: SeasonId): readonly (readonly [Precip | 'any', string])[] =>
  (season === 'summer' ? [[0, 'bez deszczu'], [1, 'mżawka'], [2, 'deszcz'], ['any', 'losowo']] : [[0, 'bez śniegu'], [1, 'prószy'], [2, 'pada śnieg'], [3, 'śnieżyca'], ['any', 'losowo']]);

const pick = <T>(list: readonly (readonly [T, string])[], v: unknown, d: T): T => list.find(([id]) => id === v)?.[0] ?? d;

export function loadChoice(store: KeyValueStore | null): ChosenConditions {
  let raw: Partial<ChosenConditions> = {};
  try {
    raw = (JSON.parse(store?.getItem(CONDITIONS_KEY) ?? '{}') as Partial<ChosenConditions> | null) ?? {};
  } catch {
    /* unreadable: the default */
  }
  const season = pick<SeasonId>(SEASON_CHOICE, raw.season, DEFAULT_CHOICE.season);
  return {
    season,
    time: pick(TIME_CHOICE, raw.time, DEFAULT_CHOICE.time),
    precip: pick(precipChoice(season), raw.precip, DEFAULT_CHOICE.precip),
    crowd: pick<Attendance | 'any'>(CROWD_CHOICE, raw.crowd, DEFAULT_CHOICE.crowd),
  };
}

export function saveChoice(store: KeyValueStore | null, c: ChosenConditions): void {
  try {
    store?.setItem(CONDITIONS_KEY, JSON.stringify(c));
  } catch {
    /* no storage: the choice lives for this visit only */
  }
}

/** the choice as the surroundings of a competition; 'any' stays open for the seed */
export const sourceOf = (c: ChosenConditions): Omit<ConditionsSource, 'seed'> => ({
  season: c.season, fixed: c.time !== 'any',
  ...(c.time === 'any' ? {} : { time: c.time }), ...(c.precip === 'any' ? {} : { precip: c.precip }), ...(c.crowd === 'any' ? {} : { crowd: c.crowd }),
});
