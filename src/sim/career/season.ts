// The loop of the career (docs/23 §9): start a season of the level, jump its competitions (and championships), close it with
// promotion or relegation. Pure: every step returns the new career.
import {
  addEvent, inCup, newSeason, seasonAthletes, seasonCompetitionOptions, seasonOver,
  type AnyCompetitionOptions, type CalendarDef, type CompetitionOptions, type EventEntry, type HillInfo, type SeasonState, type SharedQuali,
} from '../competition';
import type { ModernMods } from '../modern';
import { championshipSeed, championshipsFor, scheduleChampionships, FLYING_SERIES } from './championships';
import { ageDelay, coachMult, declineSlow, longevityHead, nextContracts } from './coaches';
import { SET_FATIGUE, gearBonus, setTier, wornItems } from './equipment';
import { ageInnovations, disqualify, isDisqualified, offerInnovation, withInnovations } from './innovations';
import {
  CAREER_LEVELS, CHAMPIONSHIP_SIZES, JUNIOR_SEASONS, RETIRE_AGE, RETIRE_AGE_LONGEVITY, careerSeasonSeed,
  type CareerLevel, type CareerState, type ScheduledEvent, type SeasonOutcome, type SeasonRecord,
} from './model';
import { prize, sponsor } from './money';
import { careerMods } from './skills';
import { BREAK_PT, EVENT_PT, ageFactor, decline, formFactor, nextFatigue, placeFactor, train } from './training';

export const CAREER_CALENDAR: Record<CareerLevel, string> = { jun: 'career-jun', fis: 'career-fis', coc: 'career-coc', wc: 'world-cup' };
/** decision 10 */
export const SHORT_WC_CALENDAR = 'career-wc-short';
export const calendarIdFor = (c: CareerState): string => (c.level === 'wc' && c.shortWorldCup ? SHORT_WC_CALENDAR : CAREER_CALENDAR[c.level]);

/** the summer cup before a World Cup season (switched off when the career is made) */
export const SUMMER_CALENDAR = 'career-summer';
export const hasSummer = (c: CareerState): boolean => c.level === 'wc' && c.summerCup !== false;

export function startSeason(c: CareerState, calendar: CalendarDef, hills: ReadonlyMap<string, HillInfo>): CareerState {
  if (c.retired || c.season) throw new Error('career: no season can start now');
  const season = newSeason({
    seed: careerSeasonSeed(c), difficulty: { level: c.level, strength: c.strength }, players: [c.player], calendar, hills,
    // docs/23 §2: everybody qualifies at the lower levels
    qualiRule: c.level === 'jun' || c.level === 'fis' ? 'fis' : 'top10',
  });
  const schedule = scheduleChampionships(c.seasonYear, calendar, hills, championshipsFor(c));
  return offerInnovation({ ...c, season, schedule }, 0);
}

/** the modifiers of the player's jump on a hill of size `hs`; `round` 0 = qualification */
export const jumpMods = (c: CareerState, round: number): ModernMods =>
  withInnovations(c, careerMods(c.skills, gearBonus(wornItems(c)), { fatigue: c.fatigue, late: round >= 2 }));

export function careerCompetitionOptions(c: CareerState): CompetitionOptions {
  const s = c.season as SeasonState;
  return { ...seasonCompetitionOptions(s), humanMods: (_id, round) => jumpMods(c, round) };
}

export function championshipOptions(c: CareerState, e: ScheduledEvent): AnyCompetitionOptions {
  const s = c.season as SeasonState;
  return {
    seed: championshipSeed(c, e), difficulty: { level: e.kind === 'juniors' ? 'jun' : 'wc', strength: c.strength }, players: [c.player], athletes: seasonAthletes(s),
    ...(e.size === 'team' ? { team: { country: c.player.country, seed: s.seed } } : {}),
    ...(e.size === 'flying' ? { series: FLYING_SERIES } : {}),
    humanMods: (_id, round) => jumpMods(c, round),
  };
}

/** the place of the player in a result (shared on equal points); null: not in the final list */
export function placeIn(result: readonly EventEntry[]): number | null {
  const me = result.find((e) => e.id === 0);
  return me ? 1 + result.filter((e) => e.points > me.points).length : null;
}

/** places of the player in the competitions of the season so far */
const places = (s: SeasonState): (number | null)[] => s.events.map(placeIn);

function trained(c: CareerState, pt: number, recent: readonly (number | null)[]): CareerState {
  const age = ageFactor(c.age, ageDelay(c)) * formFactor(recent);
  return { ...c, skills: train(c.skills, c.plan, pt, (s) => coachMult(c, s) * age) };
}

export interface CompetitionReport {
  place: number | null;
  prize: number;
  disqualified: boolean;
  /** missed after the second disqualification */
  suspended: boolean;
}

/** books one competition of whatever kind: money, training, tiredness, records */
function book(c: CareerState, place: number | null, recent: readonly (number | null)[], jumped: boolean): CareerState {
  const next = trained(c, EVENT_PT[c.level] * placeFactor(place), recent);
  return {
    ...next,
    money: c.money + prize(c.level, place),
    fatigue: jumped ? nextFatigue(c.fatigue, c.skills.stamina, setTier(wornItems(c)) ? SET_FATIGUE : 1) : Math.round(c.fatigue * 500) / 1000,
    records: {
      wins: c.records.wins + (place === 1 ? 1 : 0),
      podiums: c.records.podiums + (place !== null && place <= 3 ? 1 : 0),
      competitions: c.records.competitions + (jumped ? 1 : 0),
    },
  };
}

/** the competition of the season is over; `result` = eventResult of it */
export function finishCompetition(c: CareerState, result: EventEntry[], quali?: SharedQuali): { career: CareerState; report: CompetitionReport } {
  const s = c.season;
  if (!s || seasonOver(s)) throw new Error('career: no competition to finish');
  const index = s.events.length;
  const suspended = c.suspended;
  const dq = !suspended && isDisqualified(c, index);
  const official = suspended || dq ? disqualify(result, 0) : result;
  const place = placeIn(official);
  const season = addEvent(s, official, quali);
  let next = book(c, place, places(season), !suspended);
  const dqCount = c.dqCount + (dq ? 1 : 0);
  next = { ...next, season, dqCount, suspended: dq && dqCount === 2 };
  next = offerInnovation(ageInnovations(next), index + 1);
  return { career: next, report: { place, prize: prize(c.level, place), disqualified: dq, suspended } };
}

/** `result` = the final list of the championship; `starts` = the player qualified for it */
export function finishChampionship(
  c: CareerState, e: ScheduledEvent, result: EventEntry[], winner: { name: string; country: string }, starts: boolean,
): { career: CareerState; report: CompetitionReport } {
  const dq = starts && isDisqualified(c, 100 + CHAMPIONSHIP_SIZES.indexOf(e.size), true);
  const place = starts && !dq ? placeIn(result) : null;
  const record = { year: c.seasonYear, kind: e.kind, size: e.size, hill: e.name, place: place ?? 0, winner };
  let next: CareerState = starts ? book(c, place, places(c.season as SeasonState), true) : c;
  if (dq) next = { ...next, dqCount: c.dqCount + 1, suspended: c.dqCount + 1 === 2 };
  return { career: { ...next, events: [...next.events, record] }, report: { place, prize: starts ? prize(c.level, place) : 0, disqualified: dq, suspended: false } };
}

/**
 * The place in the overall classification of the season: cup points, then the points of all jumps (so that those without
 * cup points are ordered too). Nothing at all = the last place.
 */
export function seasonRank(s: SeasonState): { rank: number; points: number; wins: number; field: number } {
  const total = new Map<number, { cup: number; jumps: number }>();
  let wins = 0;
  const counts = inCup(s);
  for (const [i, result] of s.events.entries()) {
    if (s.calendar?.[i] && !counts(s.calendar[i]!)) continue;
    for (const e of result) {
      const t = total.get(e.id) ?? { cup: 0, jumps: 0 };
      total.set(e.id, { cup: t.cup + e.wc, jumps: t.jumps + e.points });
    }
    if (placeIn(result) === 1) wins += 1;
  }
  const field = seasonAthletes(s).length + 1;
  const me = total.get(0);
  if (!me || (me.cup === 0 && me.jumps === 0)) return { rank: field, points: 0, wins, field };
  const rank = 1 + [...total.values()].filter((t) => t.cup > me.cup || (t.cup === me.cup && t.jumps > me.jumps)).length;
  return { rank, points: me.cup, wins, field };
}

export type SeasonNumbers = Pick<SeasonRecord, 'starts' | 'podiums' | 'top10' | 'bestPlace' | 'avgPlace' | 'bestJump'>;

/** the player's numbers of the competitions of the season so far; what there is nothing of is left out */
export function seasonNumbers(s: SeasonState): SeasonNumbers {
  const mine = places(s).filter((p): p is number => p !== null);
  const jumps = s.events.flatMap((r) => r.find((e) => e.id === 0)?.best ?? []);
  return {
    starts: mine.length,
    podiums: mine.filter((p) => p <= 3).length,
    top10: mine.filter((p) => p <= 10).length,
    ...(mine.length ? { bestPlace: Math.min(...mine), avgPlace: Math.round((mine.reduce((a, b) => a + b, 0) / mine.length) * 10) / 10 } : {}),
    ...(jumps.length ? { bestJump: Math.max(...jumps) } : {}),
  };
}

/** docs/23 §3: the place needed to move up, and the first place that moves down */
export const PROMOTE_TOP: Record<CareerLevel, number | null> = { jun: 10, fis: 8, coc: 5, wc: null };
export const RELEGATE_FROM: Record<CareerLevel, number | null> = { jun: null, fis: null, coc: 61, wc: 51 };

export function outcomeOf(level: CareerLevel, rank: number, juniorSeasons: number): SeasonOutcome {
  const up = PROMOTE_TOP[level];
  if (up !== null && rank <= up) return 'up';
  // the third junior season moves up whatever the place
  if (level === 'jun' && juniorSeasons + 1 >= JUNIOR_SEASONS) return 'up';
  const down = RELEGATE_FROM[level];
  return down !== null && rank >= down ? 'down' : 'stay';
}

export const levelAfter = (level: CareerLevel, o: SeasonOutcome): CareerLevel =>
  CAREER_LEVELS[CAREER_LEVELS.indexOf(level) + (o === 'up' ? 1 : o === 'down' ? -1 : 0)] ?? level;

export const retireAge = (c: CareerState): number => (longevityHead(c) ? RETIRE_AGE_LONGEVITY : RETIRE_AGE);

/** every competition and championship of the season is done */
export const seasonDone = (c: CareerState): boolean =>
  !!c.season && seasonOver(c.season) && c.schedule.every((e) => c.events.some((r) => r.year === c.seasonYear && r.kind === e.kind && r.size === e.size));

/** closes the season: the place, the level of the next one, a year older, the training camp, sponsor and contracts */
export function finishSeason(c: CareerState): { career: CareerState; record: SeasonRecord } {
  const s = c.season;
  if (!s || !seasonDone(c)) throw new Error('career: the season is not over');
  const { rank, points, wins } = seasonRank(s);
  const outcome = outcomeOf(c.level, rank, c.juniorSeasons);
  const record: SeasonRecord = { year: c.seasonYear, age: c.age, level: c.level, rank, points, wins, outcome, ...seasonNumbers(s) };
  const level = levelAfter(c.level, outcome);
  const worn = { ...c, skills: decline(c.skills, c.age, ageDelay(c), declineSlow(c)) };
  const rested = trained(worn, BREAK_PT, places(s));
  const next = nextContracts({
    ...rested,
    level,
    juniorSeasons: c.juniorSeasons + (c.level === 'jun' ? 1 : 0),
    age: c.age + 1,
    seasonYear: c.seasonYear + 1,
    money: c.money + sponsor(level, rank),
    history: [...c.history, record],
    season: null, schedule: [], innovations: [], fatigue: 0, dqCount: 0, suspended: false,
  });
  return { career: { ...next, retired: c.age >= retireAge(c) }, record };
}

export const retire = (c: CareerState): CareerState => ({ ...c, retired: true });
