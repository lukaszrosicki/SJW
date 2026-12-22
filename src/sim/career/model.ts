// Career mode (docs/23): the athlete's state across seasons. Pure data (plain JSON, saved between the competitions); every
// season is an ordinary SeasonState of the level's calendar.
import { Rng } from '../core';
import type { Coach } from './coaches';
import { START_MONEY } from './money';
import { clampStrength, jumpSeed, type Athlete, type Level, type SeasonState } from '../competition';

export const CAREER_VERSION = 3;
export const CAREER_SLOTS = 3;

/** docs/23 §2, from the bottom to the top */
export type CareerLevel = Level;
export const CAREER_LEVELS: readonly CareerLevel[] = ['jun', 'fis', 'coc', 'wc'];

export const START_AGE = 16;
/** docs/23 §3: after this many junior seasons the athlete moves up whatever the place */
export const JUNIOR_SEASONS = 3;
/** decision 9: the career ends at the latest after the season jumped at this age */
export const RETIRE_AGE = 40;
/** decision 8: with the longevity school */
export const RETIRE_AGE_LONGEVITY = 45;
/** a season is numbered by the year it ends in (2026/27 → 2027) */
export const START_YEAR = 2027;

export const SKILLS = ['inrun', 'takeoff', 'flight', 'landing', 'stamina'] as const;
export type SkillId = (typeof SKILLS)[number];
/** 0…100 */
export type Skills = Record<SkillId, number>;
export const SKILL_MAX = 100;

export interface TrainingPlan {
  main: SkillId;
  second: SkillId;
}

export const SLOTS = ['skis', 'suit', 'helmet', 'boots'] as const;
export type EquipmentSlot = (typeof SLOTS)[number];

export interface Equipment {
  /** item ids bought so far */
  owned: string[];
  /** the item worn in each slot; an empty slot is the basic kit */
  worn: Partial<Record<EquipmentSlot, string>>;
  /** the colour of the worn item per slot (render only; missing in saves from before it) */
  colors?: Partial<Record<EquipmentSlot, string>>;
}

export interface CoachContract {
  /** a copy of the coach from the market of the season it was signed in */
  coach: Coach;
  /** seasons left, the running one included */
  seasons: number;
  /** seasons together so far */
  together: number;
}

export interface Staff {
  head: CoachContract | null;
  assistant: CoachContract | null;
}

export interface ActiveInnovation {
  id: string;
  /** competitions left */
  left: number;
  /** the player can switch it off before a competition (decision 7) */
  on: boolean;
}

export type SeasonOutcome = 'up' | 'stay' | 'down';

export interface SeasonRecord {
  year: number;
  age: number;
  level: CareerLevel;
  /** place in the overall classification of the season */
  rank: number;
  points: number;
  wins: number;
  outcome: SeasonOutcome;
  /** the competitions of the season (no championships); missing in saves from before the statistics */
  starts?: number;
  podiums?: number;
  top10?: number;
  bestPlace?: number;
  /** one decimal */
  avgPlace?: number;
  /** longest jump without a fall, dm */
  bestJump?: number;
}

export type CareerEventKind = 'worlds' | 'olympics' | 'flying' | 'juniors';

/** the hill, or the team competition (on the large hill; juniors: the normal one) */
export type ChampionshipSize = 'normal' | 'large' | 'flying' | 'team';
export const CHAMPIONSHIP_SIZES: readonly ChampionshipSize[] = ['normal', 'large', 'flying', 'team'];

/** a championship in the running season, resolved when it starts */
export interface ScheduledEvent {
  kind: CareerEventKind;
  size: ChampionshipSize;
  hill: string;
  name: string;
  k: number;
  hs: number;
  /** held after this many competitions of the season */
  after: number;
}

export interface CareerEventResult {
  year: number;
  kind: CareerEventKind;
  size: ChampionshipSize;
  hill: string;
  /** 0 = did not start (not qualified or disqualified) */
  place: number;
  winner: { name: string; country: string };
}

export interface CareerRecords {
  wins: number;
  podiums: number;
  competitions: number;
}

export interface CareerState {
  version: 3;
  /** the plain kit of the club the athlete starts in, an index of CLUB_KITS (render only); missing = the first one */
  club?: number;
  seed: number;
  /** CPU strength chosen at the start, % of SJ3 (docs/23 §2) */
  strength: number;
  player: Athlete;
  age: number;
  level: CareerLevel;
  /** seasons spent at the junior level, the running one not counted */
  juniorSeasons: number;
  seasonYear: number;
  skills: Skills;
  /** the training goals of the season (docs/23 §5.2) */
  plan: TrainingPlan;
  /** 0 = fresh … 1; grows with the competitions, stamina takes it away (docs/23 §5.1) */
  fatigue: number;
  equipment: Equipment;
  staff: Staff;
  innovations: ActiveInnovation[];
  money: number;
  /** disqualifications of the running season */
  dqCount: number;
  /** after the second disqualification the next competition is missed (docs/23 §7.1) */
  suspended: boolean;
  /** decision 10: a World Cup of 20 competitions instead of 30 */
  shortWorldCup: boolean;
  /** a summer cup before every World Cup season; missing = yes */
  summerCup?: boolean;
  /** the running season; null between the seasons */
  season: SeasonState | null;
  /** the championships of the running season */
  schedule: ScheduledEvent[];
  history: SeasonRecord[];
  events: CareerEventResult[];
  records: CareerRecords;
  retired: boolean;
}

export interface NewCareer {
  seed: number;
  strength: number;
  player: Athlete;
  shortWorldCup?: boolean;
  club?: number;
  /** where the career begins; missing = with the juniors */
  level?: CareerLevel;
  /** the skills the player gave out; missing = drawn round the average of the league */
  skills?: Skills;
  /** false = no summer cup before the World Cup seasons */
  summerCup?: boolean;
}

/** docs/23 §2: who starts higher is older, better and has the money for a set of the league */
export const CAREER_START: Readonly<Record<CareerLevel, { age: number; skill: number; money: number }>> = {
  jun: { age: START_AGE, skill: 30, money: START_MONEY },
  fis: { age: 18, skill: 42, money: 10000 },
  coc: { age: 20, skill: 54, money: 18000 },
  wc: { age: 22, skill: 66, money: 32000 },
};
/** the skill points of a new athlete: everybody has the floor of the league, the rest is given out in steps */
export const SKILL_POINTS = 50;
export const SKILL_STEP = 5;
/** at most this much of it in one skill */
export const SKILL_POINTS_MAX = 25;
export const skillFloor = (level: CareerLevel): number => CAREER_START[level].skill - SKILL_POINTS / SKILLS.length;
/** the skills for the points given out; what is left goes evenly to all */
export function skillsFrom(level: CareerLevel, points: Readonly<Record<SkillId, number>>): Skills {
  const left = Math.max(0, SKILL_POINTS - SKILLS.reduce((a, s) => a + points[s], 0)) / SKILLS.length;
  return Object.fromEntries(SKILLS.map((s) => [s, skillFloor(level) + points[s] + left])) as Skills;
}

/** docs/23 §5.1: a junior starts with 25–35 per skill */
export function startSkills(seed: number, level: CareerLevel = 'jun'): Skills {
  const rng = new Rng((seed ^ 0x5c111) >>> 0);
  return Object.fromEntries(SKILLS.map((s) => [s, CAREER_START[level].skill - 5 + rng.rand(11)])) as Skills;
}

export function newCareer(o: NewCareer): CareerState {
  const seed = o.seed >>> 0;
  const level = o.level ?? 'jun';
  const start = CAREER_START[level];
  return {
    version: CAREER_VERSION, seed, strength: clampStrength(o.strength), player: { ...o.player },
    age: start.age, level, juniorSeasons: 0, seasonYear: START_YEAR,
    skills: o.skills ? { ...o.skills } : startSkills(seed, level), plan: { main: 'flight', second: 'takeoff' }, fatigue: 0,
    equipment: { owned: [], worn: {} }, staff: { head: null, assistant: null }, innovations: [],
    money: start.money, dqCount: 0, suspended: false, shortWorldCup: o.shortWorldCup ?? false,
    ...(o.club ? { club: o.club } : {}),
    ...(o.summerCup === false ? { summerCup: false } : {}),
    season: null, schedule: [], history: [], events: [], records: { wins: 0, podiums: 0, competitions: 0 }, retired: false,
  };
}

/** the seed of the season of a year: other CPU names, wind and jumps every season */
export const careerSeasonSeed = (c: CareerState, year: number = c.seasonYear): number => jumpSeed(c.seed, 500, year);
