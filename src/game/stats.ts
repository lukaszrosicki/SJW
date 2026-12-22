// Season statistics (athletes, nations, the humans' places), computed from the stored results. Pure; ui/results.ts draws the tables.
import { isHuman, seasonAthletes, seasonName, seasonOver, type EventEntry, type SeasonState } from '../sim/competition';
import type { ResultsRow, ResultsView } from './results';

export interface AthleteStats {
  id: number;
  name: string;
  country: string;
  /** competitions with a jump in round 1 */
  starts: number;
  /** World Cup points */
  points: number;
  wins: number;
  podiums: number;
  top10: number;
  /** best final place; null = never started */
  best: number | null;
  average: number | null;
  /** longest run of consecutive competitions won */
  streak: number;
  /** longest jump of the series rounds, dm; null = unknown (old saves) */
  bestDm: number | null;
}

export interface NationStats {
  country: string;
  points: number;
  /** athletes with at least one cup point */
  scorers: number;
  wins: number;
}

export interface SeasonStats {
  /** everyone who started, sorted by wins, podiums, top 10s, cup points; the humans are always listed */
  athletes: AthleteStats[];
  /** by cup points, then wins */
  nations: NationStats[];
  /** per human: the final place in every held competition (null = not in round 1) */
  humans: { id: number; name: string; places: (number | null)[] }[];
}

/**
 * The final places of a stored competition (the entries are in the order of the final list): equal points share a place,
 * but never across the finalists and the rest (only finalists have cup points).
 */
export function placesOf(entries: readonly EventEntry[]): Map<number, number> {
  const out = new Map<number, number>();
  entries.forEach((e, i) => {
    const prev = entries[i - 1];
    const tie = prev && prev.points === e.points && prev.wc > 0 === e.wc > 0;
    out.set(e.id, tie ? (out.get(prev.id) as number) : i + 1);
  });
  return out;
}

const compareAthletes = (a: AthleteStats, b: AthleteStats): number =>
  b.wins - a.wins || b.podiums - a.podiums || b.top10 - a.top10 || b.points - a.points;

export function seasonStats(s: SeasonState): SeasonStats {
  const names = seasonAthletes(s);
  const all = new Map<number, AthleteStats & { run: number; sum: number }>();
  const get = (id: number): AthleteStats & { run: number; sum: number } => {
    let a = all.get(id);
    if (!a) {
      const who = seasonName(s, names, id);
      a = { id, name: who.name, country: who.country, starts: 0, points: 0, wins: 0, podiums: 0, top10: 0, best: null, average: null, streak: 0, bestDm: null, run: 0, sum: 0 };
      all.set(id, a);
    }
    return a;
  };
  const humans = s.players.map((p, i) => ({ id: i ? -i : 0, name: p.name, places: [] as (number | null)[] }));
  for (const h of humans) get(h.id);
  for (const entries of s.events) {
    const places = placesOf(entries);
    for (const e of entries) {
      const a = get(e.id);
      const place = places.get(e.id) as number;
      a.starts++;
      a.points += e.wc;
      a.sum += place;
      if (place === 1) a.wins++;
      if (place <= 3) a.podiums++;
      if (place <= 10) a.top10++;
      a.best = Math.min(a.best ?? place, place);
      if (e.best !== undefined) a.bestDm = Math.max(a.bestDm ?? 0, e.best);
    }
    // a competition without this athlete ends the winning run too
    for (const a of all.values()) {
      a.run = places.get(a.id) === 1 ? a.run + 1 : 0;
      a.streak = Math.max(a.streak, a.run);
    }
    for (const h of humans) h.places.push(places.get(h.id) ?? null);
  }
  const athletes = [...all.values()]
    .map(({ run: _run, sum, ...a }): AthleteStats => ({ ...a, average: a.starts ? sum / a.starts : null }))
    .sort((a, b) => compareAthletes(a, b) || a.id - b.id);

  const nations = new Map<string, NationStats>();
  for (const a of athletes) {
    let n = nations.get(a.country);
    if (!n) nations.set(a.country, (n = { country: a.country, points: 0, scorers: 0, wins: 0 }));
    n.points += a.points;
    n.wins += a.wins;
    if (a.points > 0) n.scorers++;
  }
  return {
    athletes,
    nations: [...nations.values()].sort((a, b) => b.points - a.points || b.wins - a.wins || a.country.localeCompare(b.country)),
    humans,
  };
}

const medal = (place: number): string | undefined => (place >= 1 && place <= 3 ? `p${place}` : undefined);

/** a count, "–" muted when there is none */
const count = (v: number): [string, string | undefined] => (v ? [String(v), undefined] : ['–', 'zero']);

const row = (cells: [string, string | undefined][], player: boolean): ResultsRow => ({
  cells: cells.map((c) => c[0]), cls: cells.map((c) => c[1]), player, q: false, cut: false,
});

/** the tables of the statistics; empty before the first competition. `last` = what Enter does on the last one */
export function statsViews(s: SeasonState, last: string): ResultsView[] {
  if (!s.events.length) return [];
  const stats = seasonStats(s);
  const stage = seasonOver(s) ? 'koniec sezonu' : `po ${s.events.length}/${s.calendar.length} konkursach`;
  const listed = stats.athletes.filter((a) => a.points > 0 || isHuman(a.id));
  const ranks: number[] = [];
  listed.forEach((a, i) => ranks.push(i && compareAthletes(listed[i - 1] as AthleteStats, a) === 0 ? (ranks[i - 1] as number) : i + 1));
  const athletes: ResultsView = {
    kind: 'table',
    title: 'STATYSTYKI · ZAWODNICY',
    subtitle: stage,
    columns: [
      { label: 'm.', num: true }, { label: 'zawodnik' }, { label: 'kraj' }, { label: 'zwyc.', num: true }, { label: 'podia', num: true },
      { label: 'top 10', num: true }, { label: 'najlepsze m.', num: true }, { label: 'śr. miejsce', num: true },
      { label: 'seria zw.', num: true, title: 'najdłuższa seria zwycięstw' }, { label: 'najdłuższy skok', num: true, title: 'm, w seriach konkursowych' },
    ],
    rows: listed.map((a, i) => row([
      [`${ranks[i]}.`, medal(ranks[i] as number)],
      [a.name, undefined],
      [a.country, undefined],
      count(a.wins),
      count(a.podiums),
      count(a.top10),
      a.best === null ? ['–', 'zero'] : [`${a.best}.`, undefined],
      a.average === null ? ['–', 'zero'] : [a.average.toFixed(1), undefined],
      count(a.streak),
      a.bestDm === null ? ['—', 'zero'] : [(a.bestDm / 10).toFixed(1), undefined],
    ], isHuman(a.id))),
    next: 'Dalej',
    skip: null,
  };
  const mine = new Set(s.players.map((p) => p.country));
  const listedNations = stats.nations.filter((n) => n.points > 0 || mine.has(n.country));
  const places: number[] = [];
  listedNations.forEach((n, i) => places.push(i && listedNations[i - 1]?.points === n.points ? (places[i - 1] as number) : i + 1));
  const nations: ResultsView = {
    kind: 'table',
    title: 'PUCHAR NARODÓW',
    subtitle: stage,
    columns: [
      { label: 'm.', num: true }, { label: 'kraj' }, { label: 'punkty', num: true },
      { label: 'zawodnicy z punktami', num: true }, { label: 'zwycięstwa', num: true },
    ],
    rows: listedNations.map((n, i) => row([
      [`${places[i]}.`, medal(places[i] as number)],
      [n.country, undefined],
      count(n.points),
      count(n.scorers),
      count(n.wins),
    ], mine.has(n.country))),
    next: last,
    skip: null,
  };
  return [athletes, nations];
}
