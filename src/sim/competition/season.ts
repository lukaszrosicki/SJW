// World Cup season (docs/19): a calendar of single competitions with the same athletes, the overall classification,
// built-in tours (the Four Hills Tournament, knockout) and the ski flying classification. Pure data: the state is plain
// JSON (saved between the competitions); the same seed and jumps give the same season.
import { MAX_HUMANS, humanId, isHuman, jumpSeed, type CompetitionOptions, type SharedQuali } from './competition';
import { isCompTime, precipFromSeed, timeFromSeed, type CompTime } from './timeOfDay';
import type { Difficulty } from './difficulty';
import { FIELD_SIZE, FLYING_HS, rank, type Ranked } from './format';
import { countryName, generateAthletes, type Athlete } from './names';
import { teamsAsAthletes, type TeamOptions } from './teams';
import type { EventEntry } from './tournament';

export const SEASON_VERSION = 1;
/** SJ3: sija < 11 — the top 10 of the cup (ties included) skip the qualification from the second competition on */
export const PREQUALIFIED_TOP = 10;

/**
 * Who skips the qualification (chosen when a season starts):
 * - `fis`: nobody, everyone qualifies (FIS today);
 * - `top10` / `top15`: the top 10 / 15 of the cup in every competition (SJ3 qual=2 is `top10`);
 * - `top10-tcs` / `top15-tcs`: the same, but only in a knockout tour (the Four Hills); elsewhere everyone qualifies.
 */
export type QualiRule = 'fis' | 'top10' | 'top15' | 'top10-tcs' | 'top15-tcs';
export const QUALI_RULES: readonly QualiRule[] = ['fis', 'top10', 'top15', 'top10-tcs', 'top15-tcs'];
export const isQualiRule = (v: unknown): v is QualiRule => QUALI_RULES.includes(v as QualiRule);
/** saves from before the choice: the SJ3 rule */
export const DEFAULT_QUALI_RULE: QualiRule = 'top10';

/** a tour inside the calendar (its competitions follow each other) */
export interface TourDef {
  name: string;
  /** knockout pairs in round 1 (SJ3 dokosystem) */
  ko?: boolean;
  /** one qualification for all competitions of the tour (Planica, step 4b) */
  sharedQuali?: boolean;
}

/** a calendar file, content/calendars/*.json */
export interface CalendarDef {
  version: 1;
  id: string;
  name: string;
  note?: string;
  /** the competitions in order; `hill` is a hill definition id, `tour` a key of `tours` */
  events: { hill: string; tour?: string; /** fixed; without it the season draws one */ time?: CompTime; /** on the plastic, outside the cup of a mixed season */ summer?: boolean }[];
  /** every competition is a summer one */
  summer?: boolean;
  tours?: Record<string, TourDef>;
  /** career (docs/23 §4): the championships are held after this many competitions */
  championships?: Partial<Record<'worlds' | 'olympics' | 'flying' | 'juniors', number>>;
}

/** what the season needs to know of a hill */
export interface HillInfo {
  id: string;
  name: string;
  k: number;
  hs: number;
}

/** a competition of the season, resolved when the season starts (a save does not depend on the calendar file) */
export interface SeasonEvent {
  hill: string;
  name: string;
  k: number;
  hs: number;
  tour: string | null;
  flying: boolean;
  /** the time of day (the calendar's, else from the seed); missing in saves from before it: the day */
  time?: CompTime;
  /** snow, in summer rain (precipFromSeed); missing in saves from before it: none */
  precip?: 0 | 1 | 2;
  /** jumped in summer */
  summer?: boolean;
}

export interface SeasonTour {
  id: string;
  name: string;
  ko: boolean;
  /** one qualification for all its competitions (missing in saves from before step 4b) */
  sharedQuali?: boolean;
}

export interface SeasonState {
  version: 1;
  seed: number;
  difficulty: Difficulty;
  calendarId: string;
  name: string;
  /** the humans (hot-seat), ids 0, −1, −2 … */
  players: Athlete[];
  calendar: SeasonEvent[];
  tours: SeasonTour[];
  /** results of the competitions held so far */
  events: EventEntry[][];
  /** the qualification kept for the next competition of a tour with `sharedQuali` */
  quali?: SharedQuali | null;
  /** who skips the qualification; missing in saves from before the choice: `top10` */
  qualiRule?: QualiRule;
  /** a team cup: the country of the humans. Its lines are teams: id 0 the humans' one, the others 1.. (teams.ts) */
  team?: string;
}

/** what is wrong with a calendar (empty = fine) */
export function validateCalendar(def: CalendarDef, hills: ReadonlyMap<string, HillInfo>): string[] {
  const out: string[] = [];
  if (def.version !== 1) out.push(`version ${String(def.version)} is not 1`);
  if (!def.id || !def.name) out.push('id and name are required');
  if (!Array.isArray(def.events) || def.events.length === 0) return [...out, 'no events'];
  const seen = new Set<string>();
  def.events.forEach((e, i) => {
    if (!hills.has(e.hill)) out.push(`event ${i + 1}: unknown hill ${e.hill}`);
    if (e.time !== undefined && !isCompTime(e.time)) out.push(`event ${i + 1}: unknown time ${String(e.time)}`);
    if (e.tour === undefined) return;
    if (!def.tours?.[e.tour]) out.push(`event ${i + 1}: unknown tour ${e.tour}`);
    // a tour is a run of consecutive competitions
    if (seen.has(e.tour) && def.events[i - 1]?.tour !== e.tour) out.push(`event ${i + 1}: tour ${e.tour} is not consecutive`);
    seen.add(e.tour);
  });
  return out;
}

export interface NewSeason {
  seed: number;
  difficulty: Difficulty;
  players: readonly Athlete[];
  calendar: CalendarDef;
  hills: ReadonlyMap<string, HillInfo>;
  /** who skips the qualification (default `top10`, as SJ3) */
  qualiRule?: QualiRule;
  /** a team cup for this country */
  team?: string;
}

export function newSeason(o: NewSeason): SeasonState {
  const errors = validateCalendar(o.calendar, o.hills);
  if (errors.length) throw new Error(`calendar ${o.calendar.id}: ${errors.join('; ')}`);
  if (o.players.length < 1 || o.players.length > MAX_HUMANS) throw new Error(`season: 1..${MAX_HUMANS} players`);
  const calendar = o.calendar.events.map((e, i): SeasonEvent => {
    const h = o.hills.get(e.hill) as HillInfo;
    const time = e.time ?? timeFromSeed(o.seed, i);
    return {
      hill: h.id, name: h.name, k: h.k, hs: h.hs, tour: e.tour ?? null, flying: h.hs >= FLYING_HS, time, precip: precipFromSeed(o.seed, i),
      ...(o.calendar.summer || e.summer ? { summer: true } : {}),
    };
  });
  const used = new Set(calendar.map((e) => e.tour).filter((t): t is string => t !== null));
  const tours = [...used].map((id) => ({
    id, name: o.calendar.tours?.[id]?.name ?? id, ko: o.calendar.tours?.[id]?.ko ?? false, sharedQuali: o.calendar.tours?.[id]?.sharedQuali ?? false,
  }));
  return {
    version: SEASON_VERSION, seed: o.seed >>> 0, difficulty: o.difficulty, calendarId: o.calendar.id, name: o.calendar.name,
    players: o.players.map((p) => ({ ...p })), calendar, tours, events: [], qualiRule: o.qualiRule ?? DEFAULT_QUALI_RULE,
    ...(o.team ? { team: o.team } : {}),
  };
}

export const seasonOver = (s: SeasonState): boolean => s.events.length >= s.calendar.length;

/** the competition to be held next (undefined when the season is over) */
export const nextEvent = (s: SeasonState): SeasonEvent | undefined => s.calendar[s.events.length];

export const tourOf = (s: SeasonState, id: string | null): SeasonTour | undefined => s.tours.find((t) => t.id === id);

/**
 * the season with the result of its next competition. `quali`: the qualification of that competition, kept when the next
 * competition belongs to the same tour with one qualification for all (Planica).
 */
export function addEvent(s: SeasonState, result: EventEntry[], quali?: SharedQuali): SeasonState {
  const ev = s.calendar[s.events.length];
  const next = s.calendar[s.events.length + 1];
  const shared = !!ev?.tour && ev.tour === next?.tour && !!tourOf(s, ev.tour)?.sharedQuali;
  return { ...s, events: [...s.events, result], quali: shared ? (s.quali ?? quali ?? null) : null };
}

const cpuAthletes = (s: SeasonState): Athlete[] => generateAthletes(FIELD_SIZE - 1, s.seed, s.difficulty.level);

/** the CPU athletes of the season, the same in every competition (index = id − 1; the weakest drop out for the humans); a team cup: its teams */
export const seasonAthletes = (s: SeasonState): Athlete[] => (s.team ? teamsAsAthletes(cpuAthletes(s), s.seed, s.team) : cpuAthletes(s));

/** seed of competition `index`: wind, jumps and the bibs differ from hill to hill */
export const eventSeed = (s: SeasonState, index: number = s.events.length): number => jumpSeed(s.seed, 100 + index, 0);

/** who is who, without a competition at hand */
export const seasonName = (s: SeasonState, athletes: readonly Athlete[], id: number): Athlete =>
  s.team && id === 0 ? { name: countryName(s.team), country: s.team } : isHuman(id) ? (s.players[-id] as Athlete) : (athletes[id - 1] as Athlete);

export const humanIds = (s: SeasonState): number[] => (s.team ? [0] : s.players.map((_, i) => humanId(i)));

export interface ClassRow extends Ranked {
  /** per competition of the classification; null = not in round 1 */
  per: (number | null)[];
  /** competitions won (first place) */
  wins: number;
}

/** a classification over some competitions of the season; the humans are always listed */
function table(s: SeasonState, indices: readonly number[], value: (e: EventEntry) => number): ClassRow[] {
  const per = new Map<number, (number | null)[]>();
  const wins = new Map<number, number>();
  const row = (id: number): (number | null)[] => {
    let v = per.get(id);
    if (!v) per.set(id, (v = indices.map(() => null)));
    return v;
  };
  for (const id of humanIds(s)) row(id);
  indices.forEach((ev, i) => {
    const entries = s.events[ev] ?? [];
    const best = entries[0]?.points;
    for (const e of entries) {
      row(e.id)[i] = value(e);
      if (e.points === best) wins.set(e.id, (wins.get(e.id) ?? 0) + 1);
    }
  });
  const sum = (v: (number | null)[]): number => v.reduce<number>((a, b) => a + (b ?? 0), 0);
  return rank([...per].map(([id, v]) => ({ id, points: sum(v) }))).map((r) => ({ ...r, per: per.get(r.id) as (number | null)[], wins: wins.get(r.id) ?? 0 }));
}

const held = (s: SeasonState, keep: (e: SeasonEvent) => boolean): number[] =>
  s.events.map((_, i) => i).filter((i) => keep(s.calendar[i] as SeasonEvent));

/** the competitions of a classification in the calendar (held or not) */
export const eventsOf = (s: SeasonState, keep: (e: SeasonEvent) => boolean): number[] =>
  s.calendar.map((_, i) => i).filter((i) => keep(s.calendar[i] as SeasonEvent));

/** the summer competitions of a season with a winter are a cup of their own (the career, docs/23) */
export const ownSummer = (s: SeasonState): boolean => !!s.calendar?.some((e) => e.summer) && !s.calendar.every((e) => e.summer);
export const inCup = (s: SeasonState): ((e: SeasonEvent) => boolean) => (ownSummer(s) ? (e) => !e.summer : () => true);

/** World Cup: the place points of every competition */
export const cupStandings = (s: SeasonState): ClassRow[] => table(s, held(s, inCup(s)), (e) => e.wc);

/** the summer cup of a season with a winter */
export const summerStandings = (s: SeasonState): ClassRow[] => table(s, held(s, (e) => !!e.summer), (e) => e.wc);

/** a tour (the Four Hills): the points of rounds 1 and 2 of its competitions (x10) */
export const tourStandings = (s: SeasonState, tour: string): ClassRow[] => table(s, held(s, (e) => e.tour === tour), (e) => e.points);

/** ski flying: World Cup points of the competitions on flying hills */
export const flyingStandings = (s: SeasonState): ClassRow[] => table(s, held(s, (e) => e.flying), (e) => e.wc);

/** how many of the cup skip the qualification of the next competition under the season's rule (0: everyone qualifies) */
export function prequalifiedTop(s: SeasonState): number {
  const rule = s.qualiRule ?? DEFAULT_QUALI_RULE;
  if (rule === 'fis') return 0;
  if (rule.endsWith('-tcs') && !tourOf(s, nextEvent(s)?.tour ?? null)?.ko) return 0;
  return rule.startsWith('top15') ? 15 : PREQUALIFIED_TOP;
}

/** SJ3 (qual=2): from the second competition the top N of the cup with points, ties on the N-th place included */
export function prequalifiedOf(s: SeasonState): number[] {
  const top = prequalifiedTop(s);
  if (s.events.length === 0 || top === 0) return [];
  return cupStandings(s).filter((r) => r.points > 0 && r.rank <= top).map((r) => r.id);
}

/** the competition options of the next competition (the hill comes from the game) */
export function seasonCompetitionOptions(s: SeasonState): CompetitionOptions & { team?: TeamOptions } {
  const ev = nextEvent(s);
  if (!ev) throw new Error('season: over');
  if (s.team) {
    const names = seasonAthletes(s);
    const cup = s.events.length ? cupStandings(s).filter((r) => r.points > 0).map((r) => seasonName(s, names, r.id).country) : [];
    return { seed: eventSeed(s), difficulty: s.difficulty, players: s.players, athletes: cpuAthletes(s), team: { country: s.team, seed: s.seed, cup } };
  }
  const cup = s.events.length ? cupStandings(s).filter((r) => r.points > 0).map((r) => r.id) : [];
  return {
    seed: eventSeed(s),
    difficulty: s.difficulty,
    players: s.players,
    athletes: seasonAthletes(s),
    ko: tourOf(s, ev.tour)?.ko ?? false,
    cupOrder: cup,
    prequalified: prequalifiedOf(s),
    ...(s.quali ? { sharedQuali: s.quali } : {}),
  };
}

/** the saved season, or null when it is not one (wrong version, broken) */
export function parseSeason(text: string | null): SeasonState | null {
  try {
    const s = JSON.parse(text ?? 'null') as SeasonState | null;
    if (!s || s.version !== SEASON_VERSION || !Number.isFinite(s.seed) || !s.difficulty) return null;
    if (!Array.isArray(s.players) || s.players.length < 1 || s.players.length > MAX_HUMANS) return null;
    if (!Array.isArray(s.calendar) || !s.calendar.length || !Array.isArray(s.events) || !Array.isArray(s.tours)) return null;
    if (s.events.length > s.calendar.length) return null;
    return s;
  } catch {
    return null;
  }
}

/** a calendar with a summer cup before it: its competitions come first and have their own classification */
export function withSummer(calendar: CalendarDef, summer: CalendarDef): CalendarDef {
  const n = summer.events.length;
  const later = Object.entries(calendar.championships ?? {}).map(([kind, after]) => [kind, after + n]);
  return { ...calendar, events: [...summer.events.map((e) => ({ hill: e.hill, summer: true })), ...calendar.events], championships: Object.fromEntries(later) };
}
