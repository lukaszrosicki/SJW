// A World Cup season (or the stand-alone Four Hills Tournament) in the game: the save between the competitions and the
// options of the next competition. No DOM.
import {
  TeamCompetition, addEvent, cupStandings, eventResult, eventsOf, humanIds, nextEvent, parseSeason, seasonCompetitionOptions, seasonOver, tourOf,
  type SeasonState,
} from '../sim/competition';
import { eventConditions, type CompetitionGameOptions, WatchMode } from './competitionGame';
import { seasonIntro, seasonViews } from './results';
import type { KeyValueStore } from './session';

/** one save slot per kind: a World Cup season and a stand-alone tournament */
export const SEASON_KEY = 'sj2027.season';
/** the qualification rule chosen last for a World Cup season */
export const QUALI_RULE_KEY = 'sj2027.qualiRule';
export const FOUR_HILLS_KEY = 'sj2027.fourhills';
export const FLYING_KEY = 'sj2027.flying';
export const TEAM_CUP_KEY = 'sj2027.teamcup';
export const SUMMER_KEY = 'sj2027.summer';
/** King of the Hill (SJ3 "KOTH level"): the challenges won so far */
export const KING_KEY = 'sj2027.king';

export function loadKing(store: KeyValueStore | null): number[] {
  try {
    const v: unknown = JSON.parse(store?.getItem(KING_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is number => Number.isInteger(x)) : [];
  } catch {
    return [];
  }
}

export function saveKing(store: KeyValueStore | null, level: number): void {
  try {
    store?.setItem(KING_KEY, JSON.stringify([...new Set([...loadKing(store), level])].sort((a, b) => a - b)));
  } catch {
    /* no storage */
  }
}

/** the saved season even when it is over (the menu "Klasyfikacje"), or null */
export function loadAnySeason(store: KeyValueStore | null, key: string = SEASON_KEY): SeasonState | null {
  try {
    return parseSeason(store?.getItem(key) ?? null);
  } catch {
    return null;
  }
}

/** the saved season, or null (none, finished, unreadable, another format version) */
export function loadSeason(store: KeyValueStore | null, key: string = SEASON_KEY): SeasonState | null {
  let text: string | null = null;
  try {
    text = store?.getItem(key) ?? null;
  } catch {
    return null;
  }
  const s = parseSeason(text);
  return s && !seasonOver(s) ? s : null;
}

export function saveSeason(store: KeyValueStore | null, s: SeasonState, key: string = SEASON_KEY): void {
  try {
    store?.setItem(key, JSON.stringify(s));
  } catch {
    /* no storage: the season lives for this visit only */
  }
}

export interface SeasonPlay {
  watch: WatchMode;
  /** show the calendar and the classifications before the start list (starting or resuming from the menu) */
  intro?: boolean;
  /** dev: the CPU brain jumps for the humans */
  autoHumans?: boolean;
}

/**
 * Options of the next competition. `done` gets the season with its result as soon as the competition is over (the result
 * counts even if the tables are left right away).
 */
export function seasonCompetition(s: SeasonState, play: SeasonPlay, done: (next: SeasonState) => void): CompetitionGameOptions {
  const index = s.events.length;
  const ev = nextEvent(s);
  if (!ev) throw new Error('season: over');
  const tour = tourOf(s, ev.tour);
  const tourEvents = tour ? eventsOf(s, (e) => e.tour === tour.id) : [];
  const inTour = tourEvents.indexOf(index) + 1;
  const short = s.team ? 'DRUŻYNY' : s.calendar.every((e) => e.flying) ? 'LOTY' : 'PŚ';
  const single = (s.team || s.players.length === 1) && index > 0 ? cupStandings(s).find((r) => r.id === humanIds(s)[0])?.rank : undefined;
  const label = tour ? `${tour.name}, konkurs ${inTour}/${tourEvents.length} · ` : `${s.name}, konkurs ${index + 1}/${s.calendar.length} · `;
  return {
    ...seasonCompetitionOptions(s),
    watch: play.watch,
    autoHumans: play.autoHumans,
    conditions: eventConditions(ev),
    cup: index > 0,
    label,
    banner: tour ? `${tour.ko ? 'T4S' : tour.name} ${inTour}/${tourEvents.length} · ` : `${short} ${index + 1}/${s.calendar.length} · `,
    bannerNote: single ? ` · w ${s.team ? 'pucharze' : short === 'PŚ' ? 'PŚ' : 'cyklu'} ${single}.` : '',
    before: play.intro ? seasonIntro(s) : undefined,
    after: (c) => {
      // Planica: the qualification of the first competition of the tour is kept for the next one
      const next = c instanceof TeamCompetition ? addEvent(s, c.teamResult()) : addEvent(s, eventResult(c), c.sharedQuali());
      done(next);
      return seasonViews(next);
    },
  };
}
