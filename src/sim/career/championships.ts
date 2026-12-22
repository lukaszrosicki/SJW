// The championships (docs/23 §4). At the World Cup level: Worlds in the odd years, the Olympics every fourth year from 2030, the
// Ski Flying Worlds in the even years. In the two lower leagues the Junior Worlds every year, up to the age of 20. No cup points:
// a place and maybe a medal. Worlds, Olympics and Junior Worlds end with a team competition.
import {
  FLYING_HS, cupStandings, jumpSeed, seasonAthletes, type Athlete, type CalendarDef, type HillInfo, type SeasonState,
} from '../competition';
import { CHAMPIONSHIP_SIZES, type CareerEventKind, type CareerState, type ChampionshipSize, type ScheduledEvent } from './model';

export const CHAMPIONSHIP_NAME: Record<CareerEventKind, string> = { worlds: 'Mistrzostwa świata', olympics: 'Igrzyska olimpijskie', flying: 'MŚ w lotach', juniors: 'MŚ juniorów' };
export const SIZE_NAME: Record<ChampionshipSize, string> = { normal: 'skocznia normalna', large: 'skocznia duża', flying: 'loty', team: 'konkurs drużynowy' };
/** at most this many of one country (docs/23 §4.1) */
export const NATION_QUOTA = 4;
/** after which competition of the season they are held, when the calendar says nothing */
export const DEFAULT_AFTER: Record<CareerEventKind, number> = { worlds: 22, olympics: 20, flying: 26, juniors: 5 };
/** docs/23 §4: the last age of a junior */
export const JUNIOR_AGE = 20;
/** series of a ski flying championship: the cut to 30 comes after two */
export const FLYING_SERIES = 4;

/** the hills in rotation (definition ids); the first one the game has is taken when the year's one is missing */
export const CHAMPIONSHIP_HILLS: Record<Exclude<ChampionshipSize, 'team'>, readonly string[]> = {
  normal: ['pack-lahti-nh', 'pack-villach', 'pack-falun', 'pack-rovaniemi'],
  large: ['pack-oberstdorf', 'pack-zakopane', 'pack-lahti', 'pack-sapporo', 'pack-lillehammer', 'pack-willingen'],
  flying: ['pack-vikersund', 'pack-kulm', 'pack-planica', 'pack-oberstdorf-loty'],
};

export const isOlympicYear = (year: number): boolean => (year - 2030) % 4 === 0 && year >= 2030;

export function championshipsOf(year: number): CareerEventKind[] {
  const out: CareerEventKind[] = [];
  if (isOlympicYear(year)) out.push('olympics');
  else if (year % 2 === 1) out.push('worlds');
  if (year % 2 === 0) out.push('flying');
  return out;
}

function pickHill(size: Exclude<ChampionshipSize, 'team'>, year: number, hills: ReadonlyMap<string, HillInfo>): HillInfo | null {
  const list = CHAMPIONSHIP_HILLS[size].filter((id) => hills.has(id));
  const id = list[(year - 2027) % list.length];
  if (id) return hills.get(id) as HillInfo;
  // no hill of the rotation: any of the right size
  const fits = (h: HillInfo): boolean => (size === 'flying' ? h.hs >= FLYING_HS : size === 'normal' ? h.k >= 85 && h.k <= 100 : h.k >= 115 && h.hs < FLYING_HS);
  return [...hills.values()].find(fits) ?? null;
}

const SIZES: Record<CareerEventKind, readonly ChampionshipSize[]> = {
  worlds: ['normal', 'large', 'team'], olympics: ['normal', 'large', 'team'], flying: ['flying'], juniors: ['normal', 'team'],
};

/** what the athlete's league and age have this year */
export const championshipsFor = (c: CareerState): CareerEventKind[] =>
  c.level === 'wc' ? championshipsOf(c.seasonYear) : (c.level === 'jun' || c.level === 'fis') && c.age <= JUNIOR_AGE ? ['juniors'] : [];

/** the championships of a season in the order they are held; `kinds`: those of the World Cup level when missing */
export function scheduleChampionships(year: number, calendar: CalendarDef, hills: ReadonlyMap<string, HillInfo>, kinds: readonly CareerEventKind[] = championshipsOf(year)): ScheduledEvent[] {
  const out: ScheduledEvent[] = [];
  for (const kind of kinds) {
    const after = Math.min(calendar.events.length, calendar.championships?.[kind] ?? DEFAULT_AFTER[kind]);
    for (const size of SIZES[kind]) {
      const h = pickHill(size === 'team' ? (kind === 'juniors' ? 'normal' : 'large') : size, year, hills);
      if (h) out.push({ kind, size, hill: h.id, name: h.name, k: h.k, hs: h.hs, after });
    }
  }
  return out.sort((a, b) => a.after - b.after);
}

/** the championship to be held now (before the next competition of the season), or null */
export function championshipDue(c: CareerState): ScheduledEvent | null {
  const s = c.season;
  if (!s) return null;
  const done = (e: ScheduledEvent): boolean => c.events.some((r) => r.year === c.seasonYear && r.kind === e.kind && r.size === e.size);
  return c.schedule.find((e) => e.after <= s.events.length && !done(e)) ?? null;
}

/** the place among the athletes of the own country in the cup of the season */
export function nationRank(c: CareerState, s: SeasonState | null = c.season): number | null {
  if (!s) return null;
  const athletes: Athlete[] = seasonAthletes(s);
  const cup = cupStandings(s);
  const mine = cup.find((r) => r.id === 0)?.points ?? 0;
  const ahead = cup.filter((r) => r.id > 0 && r.points > mine && athletes[r.id - 1]?.country === c.player.country);
  return ahead.length + 1;
}

/** among the best four of the own country in the cup of the season (docs/23 §4.1) */
export function qualifiesForChampionship(c: CareerState, s: SeasonState | null = c.season): boolean {
  return c.level !== 'coc' && (nationRank(c, s) ?? Infinity) <= NATION_QUOTA;
}

export const championshipSeed = (c: CareerState, e: ScheduledEvent): number =>
  jumpSeed(c.seed, 900 + ['worlds', 'olympics', 'flying', 'juniors'].indexOf(e.kind) * 4 + CHAMPIONSHIP_SIZES.indexOf(e.size), c.seasonYear);
