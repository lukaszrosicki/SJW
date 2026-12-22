// Table models of a competition (start list, results after a round). Pure data; ui/results.ts draws them.
import {
  KING_LEVELS, KingCompetition, TEAMS_ROUND2, TeamCompetition, cupStandings, eventsOf, inCup, ownSummer, summerStandings, flyingStandings, isHuman, nextEvent, seasonAthletes, seasonName, seasonOver, tourOf, tourStandings,
  type ClassRow, type CompTime, type QualiRule, type Competition, type JumpRecord, type Ranked, type SeasonState,
} from '../sim/competition';
import type { WatchMode } from './competitionGame';
import { placesOf, statsViews } from './stats';

export interface ResultsRow {
  cells: string[];
  player: boolean;
  /** goes on to the next round */
  q: boolean;
  /** the cut line runs under this row */
  cut: boolean;
  /** a team over its jumpers */
  head?: boolean;
  /** extra classes per cell: p1–p3 (medal), zero (muted) */
  cls?: (string | undefined)[];
}

export interface ResultsColumn {
  label: string;
  num?: boolean;
  /** tooltip of the head */
  title?: string;
  /** classes of the head and the cells: stick (stays while scrolling sideways), ev (a competition), latest */
  cls?: string;
}

export interface ResultsView {
  kind: 'start' | 'table';
  title: string;
  subtitle: string;
  /** header cells; `num` columns are right aligned */
  columns: ResultsColumn[];
  rows: ResultsRow[];
  /** start screen: the watch choice */
  watch?: WatchMode;
  /** what Enter does */
  next: string;
  /** what N does; null = nothing */
  skip: string | null;
}

const f1 = (x10: number): string => (x10 / 10).toFixed(1);
const signed = (x10: number): string => (x10 > 0 ? '+' : '') + f1(x10);
const dist = (j: JumpRecord | undefined): string => (j ? `${f1(j.distanceDm)}${j.fall ? ' U' : ''}` : '—');

/** hot-seat: "ŁUKASZ 12. · BRAT 30." (one human: just the place) */
function humansLine(c: Competition, place: (id: number) => string | null): string {
  const parts = c.humans.map((id) => [c.entrant(id).name, place(id)] as const);
  if (parts.length === 1) return parts[0]?.[1] ?? '';
  return parts.map(([name, p]) => `${name} ${p ?? '—'}`).join(' · ');
}

export function startView(c: Competition, hill: string, watch: WatchMode): ResultsView {
  if (c instanceof KingCompetition) {
    return {
      kind: 'start',
      title: 'KRÓL SKOCZNI',
      subtitle: `${hill} · ${KING_LEVELS[c.level]!.name} · w każdej rundzie odpada najsłabszy`,
      columns: [{ label: 'nr', num: true }, { label: 'zawodnik' }, { label: 'kraj' }],
      rows: c.entrants.map((e) => ({ cells: [String(e.bib), e.name, e.country], player: isHuman(e.id), q: false, cut: false })),
      watch, next: 'Start', skip: null,
    };
  }
  if (c instanceof TeamCompetition) {
    return {
      kind: 'start',
      title: 'KONKURS DRUŻYNOWY',
      subtitle: `${hill} · dwie serie po czterech skoczków, do 2. serii wchodzi ${TEAMS_ROUND2} drużyn`,
      columns: [{ label: 'nr', num: true }, { label: 'drużyna' }, ...[1, 2, 3, 4].map((g) => ({ label: `grupa ${g}` }))],
      rows: c.order.slice(0, c.teams.length).map((id, i) => {
        const team = c.teams[c.teamOf(id)]!;
        return { cells: [String(i + 1), team.name, ...team.ids.map((x) => c.entrant(x).name)], player: c.teamOf(id) === 0, q: false, cut: false };
      }),
      watch, next: 'Start', skip: null,
    };
  }
  return {
    kind: 'start',
    title: 'LISTA STARTOWA',
    subtitle: c.qualiShared
      ? `${hill} · kwalifikacje wspólne z poprzednim konkursem, w 1. serii ${c.advanced(0).length}`
      : `${hill} · kwalifikacje: ${c.order.length} zawodników, awansuje ${c.cutSize}${c.prequalified.length ? ` + ${c.prequalified.length} z PŚ ${c.ko ? 'z pewnym awansem' : 'bez kwalifikacji'}` : ''}${c.ko ? ' · potem system KO: 25 par' : ''}`,
    columns: [{ label: 'nr', num: true }, { label: 'zawodnik' }, { label: 'kraj' }],
    rows: c.entrants.map((e) => ({ cells: [String(e.bib), e.name, e.country], player: isHuman(e.id), q: c.prequalified.includes(e.id) && !c.ko, cut: false })),
    watch,
    next: 'Start',
    skip: null,
  };
}

/** knockout: who meets whom in round 1, in jumping order, with the qualification places */
export function pairsView(c: Competition): ResultsView {
  const place = new Map(c.standings(0).map((x) => [x.id, x.rank]));
  const side = (id: number): string[] => {
    const e = c.entrant(id);
    return [`${e.bib}. ${e.name}`, e.country, `${place.get(id)}.`];
  };
  const rival = (id: number): string | null => {
    const p = c.pairOf(id);
    if (!p) return null;
    const o = c.entrant(p.high === id ? p.low : p.high);
    return `${o.name} (${o.country})`;
  };
  const one = c.humans.length === 1;
  const subtitle = one
    ? (rival(c.humans[0] as number) ? `Twój rywal: ${rival(c.humans[0] as number)}` : 'odpadłeś w kwalifikacjach')
    : humansLine(c, (id) => (rival(id) ? `– ${rival(id)}` : 'odpadł'));
  const columns = [{ label: 'zawodnik' }, { label: 'kraj' }, { label: 'kwal.', num: true }];
  return {
    kind: 'table',
    title: 'PARY 1. SERII',
    subtitle,
    columns: [{ label: 'para', num: true }, ...columns, ...columns],
    rows: c.pairs().map((p, i) => ({ cells: [String(i + 1), ...side(p.low), ...side(p.high)], player: isHuman(p.low) || isHuman(p.high), q: false, cut: false })),
    next: '1. seria',
    skip: null,
  };
}

/** knockout round 1 as it was decided: pair by pair, the winner first, the lucky losers marked */
export function duelsView(c: Competition): ResultsView {
  const lucky = new Set(c.luckyLosers());
  const total = (id: number): number => c.jumps[1]?.get(id)?.total ?? 0;
  const through = new Set(c.advanced(1));
  const side = (id: number): string[] => [`${c.entrant(id).bib}. ${c.entrant(id).name}`, c.entrant(id).country, dist(c.jumps[1]?.get(id)), f1(total(id))];
  const columns = [{ label: 'kraj' }, { label: 'odl. (m)', num: true }, { label: 'punkty', num: true }];
  const mine = (id: number): string => {
    if (!c.pairOf(id)) return 'odpadł w kwalifikacjach';
    if (lucky.has(id)) return 'przegrana para, awans jako lucky loser';
    return through.has(id) ? 'wygrana para' : 'przegrana para';
  };
  return {
    kind: 'table',
    title: 'WYNIKI PAR · SYSTEM KO',
    subtitle: `${c.humans.length === 1 ? mine(c.humans[0] as number) : humansLine(c, mine)} · dalej 25 zwycięzców i 5 najlepszych przegranych (LL)`,
    columns: [{ label: 'para', num: true }, { label: 'zwycięzca' }, ...columns, { label: 'pokonany' }, ...columns, { label: '' }],
    rows: c.pairs().map((p, i): ResultsRow => {
      const highWins = total(p.high) >= total(p.low);
      const [win, lose] = highWins ? [p.high, p.low] : [p.low, p.high];
      const muted = lucky.has(lose) ? undefined : 'zero';
      return {
        cells: [String(i + 1), ...side(win), ...side(lose), lucky.has(lose) ? 'LL' : ''],
        cls: [undefined, undefined, undefined, undefined, undefined, muted, muted, muted, muted],
        player: isHuman(p.low) || isHuman(p.high), q: lucky.has(lose), cut: false,
      };
    }),
    next: 'Tabela serii',
    skip: null,
  };
}

function kingView(c: KingCompetition): ResultsView {
  const out = c.dropped();
  const over = c.finished;
  const left = c.order.length - 1;
  const mine = c.humans.map((id) => (c.orders[c.roundIndex]?.includes(id) ? (id === out ? 'odpadasz' : 'zostajesz') : null)).filter(Boolean);
  if (over) {
    const list = c.finalStandings();
    const king = c.entrant(c.king as number);
    return {
      kind: 'table',
      title: 'KRÓL SKOCZNI',
      subtitle: `${isHuman(king.id) ? 'Zostajesz królem skoczni!' : `Królem zostaje ${king.name} (${king.country})`} · ${KING_LEVELS[c.level]!.name}`,
      columns: [{ label: 'm.', num: true }, { label: 'zawodnik' }, { label: 'kraj' }, { label: 'odpadł w rundzie' }],
      rows: list.map((r) => ({
        cells: [`${r.rank}.`, c.entrant(r.id).name, c.entrant(r.id).country, r.rank === 1 ? 'KRÓL' : String(c.series + 2 - r.rank)],
        cls: r.rank <= 3 ? [`p${r.rank}`] : [], player: isHuman(r.id), q: r.rank === 1, cut: false,
      })),
      next: 'Koniec', skip: null,
    };
  }
  const table = c.standings();
  return {
    kind: 'table',
    title: `RUNDA ${c.roundIndex} Z ${c.series}`,
    subtitle: `${mine.length === 1 ? `${mine[0]} · ` : ''}odpada ${out === null ? '—' : c.entrant(out).name} · zostaje ${left}`,
    columns: [{ label: 'm.', num: true }, { label: 'zawodnik' }, { label: 'kraj' }, { label: 'odl. (m)', num: true }, { label: 'wiatr', num: true }, { label: 'belka', num: true }, { label: 'punkty', num: true }, { label: '' }],
    rows: table.map((x, i) => {
      const j = c.jumps[c.roundIndex]!.get(x.id)!;
      return {
        cells: [`${x.rank}.`, c.entrant(x.id).name, c.entrant(x.id).country, dist(j), signed(j.windPoints), signed(j.gatePoints), f1(j.total), x.id === out ? 'odpada' : ''],
        player: isHuman(x.id), q: false, cut: i === table.length - 2,
      };
    }),
    next: left === 2 ? 'Finał' : `Runda ${c.roundIndex + 1}`,
    skip: c.humansOut ? 'Dosymuluj do końca' : null,
  };
}

function teamView(c: TeamCompetition): ResultsView {
  const r = c.roundIndex;
  const final = r === c.series;
  const list = c.teamStandings();
  const own = list.find((x) => x.id === 0)!;
  const through = own.rank <= TEAMS_ROUND2;
  const rounds = Array.from({ length: r }, (_, i) => i + 1);
  const rows = list.flatMap((x, i): ResultsRow[] => {
    const team = c.teams[x.id]!;
    const cut = i === TEAMS_ROUND2 - 1;
    return [
      { cells: [`${x.rank}.`, team.name, team.country, ...rounds.map(() => ''), f1(x.points)], cls: final && x.rank <= 3 ? [`p${x.rank}`] : [], player: x.id === 0, q: false, cut: false, head: true },
      ...team.ids.map((id, k): ResultsRow => {
        const jumps = rounds.map((n) => c.jumps[n]?.get(id));
        return { cells: ['', c.entrant(id).name, '', ...jumps.map(dist), f1(jumps.reduce((sum, j) => sum + (j?.total ?? 0), 0))], player: false, q: false, cut: cut && k === team.ids.length - 1 };
      }),
    ];
  });
  return {
    kind: 'table',
    title: final ? 'KONKURS DRUŻYNOWY · WYNIKI KOŃCOWE' : 'KONKURS DRUŻYNOWY · PO 1. SERII',
    subtitle: `${c.teams[0]!.name}: ${own.rank}. miejsce${final ? '' : through ? ', awans do 2. serii' : ', koniec występu'}`,
    columns: [{ label: 'm.', num: true }, { label: 'drużyna' }, { label: 'kraj' }, ...rounds.map((n) => ({ label: `${n}. seria`, num: true })), { label: 'punkty', num: true }],
    rows,
    next: final ? 'Koniec' : '2. seria',
    skip: c.humansOut && !final ? 'Dosymuluj do końca' : null,
  };
}

export function resultsView(c: Competition): ResultsView {
  if (c instanceof KingCompetition) return kingView(c);
  if (c instanceof TeamCompetition) return teamView(c);
  const r = c.roundIndex;
  const final = r === c.series;
  const seriesRounds = Array.from({ length: c.series }, (_, i) => i + 1);
  const ranked: Ranked[] = final ? c.finalStandings() : c.standings();
  const through = new Set(final ? [] : c.advanced());
  // knockout round 1: not a cut of the list, so no line; the lucky losers are marked there and in the final list
  const koRound = c.ko && r === 1;
  const lucky = new Set(c.ko && r >= 1 ? c.luckyLosers() : []);
  // knockout qualification: the prequalified jump it, but go on whatever their place
  const sure = new Set(c.ko && r === 0 ? c.prequalified : []);
  const jumped = c.jumps.map((m) => m);
  // the line goes under the last one who goes through; in the final list under the last finalist
  const finalists = new Set(c.orders[c.series] ?? []);
  const inTop = (id: number): boolean => (final ? finalists.has(id) : through.has(id));
  const last = ranked.reduce((at, x, i) => (inTop(x.id) ? i : at), -1);
  const rows: ResultsRow[] = ranked.map((x, i) => {
    const e = c.entrant(x.id);
    const shown = (final ? seriesRounds : [r]).map((i) => jumped[i]?.get(x.id));
    const wind = shown.reduce((sum, j) => sum + (j?.windPoints ?? 0), 0);
    const gate = shown.reduce((sum, j) => sum + (j?.gatePoints ?? 0), 0);
    const q = through.has(x.id);
    const cells = [`${x.rank}.`, String(e.bib), e.name, e.country, ...shown.map(dist), signed(wind), signed(gate), f1(x.points)];
    if (!final) cells.push(lucky.has(x.id) ? 'LL' : sure.has(x.id) ? 'PŚ' : q ? 'Q' : '');
    else if (c.ko) cells.push(lucky.has(x.id) ? 'LL' : '');
    const medal = final && x.rank <= 3 ? { cls: [`p${x.rank}`] } : {};
    return { cells, player: isHuman(x.id), q, cut: !koRound && i === last && i < ranked.length - 1, ...medal };
  });
  // SJ3 "Q WC": the prequalified did not jump the qualification; listed under it
  if (r === 0 && !c.ko) {
    for (const id of c.prequalified) {
      const e = c.entrant(id);
      rows.push({ cells: ['', String(e.bib), e.name, e.country, '—', '', '', '', 'PŚ'], player: isHuman(id), q: true, cut: false });
    }
  }
  const columns = [
    { label: 'm.', num: true }, { label: 'nr', num: true }, { label: 'zawodnik' }, { label: 'kraj' },
    ...(final ? seriesRounds.map((i) => ({ label: `${i}. seria`, num: true })) : [{ label: 'odl. (m)', num: true }]),
    { label: 'wiatr', num: true }, { label: 'belka', num: true }, { label: 'punkty', num: true },
    ...(final && !c.ko ? [] : [{ label: '' }]),
  ];
  const ll = (id: number): string => (lucky.has(id) ? ' LL' : '');
  const placeOf = (id: number): string | null => {
    const me = ranked.find((x) => x.id === id);
    if (r === 0 && c.prequalified.includes(id)) return c.ko ? `pewny awans z PŚ (${me?.rank ?? '—'}.)` : 'bez kwalifikacji';
    if (!me) return null;
    if (final) return `${me.rank}.${ll(id)}`;
    if (r === 1 && lucky.has(id)) return `awans LL (${me.rank}.)`;
    return through.has(id) ? `awans (${me.rank}.)` : `odpada (${me.rank}.)`;
  };
  let status: string;
  if (c.humans.length > 1) status = humansLine(c, (id) => placeOf(id) ?? 'odpadł');
  else {
    const id = c.humans[0] as number;
    const me = ranked.find((x) => x.id === id);
    if (r === 0 && c.prequalified.includes(id)) {
      status = c.ko ? `pewny awans z PŚ (${me?.rank ?? '—'}. w kwalifikacjach)` : 'jesteś w 1. serii bez kwalifikacji';
    } else if (!me) status = 'odpadłeś wcześniej';
    else if (final) status = `Twoje miejsce: ${me.rank}.${ll(id) ? ' (lucky loser)' : ''}`;
    else if (r === 1 && lucky.has(id)) status = `przegrywasz parę, ale awansujesz jako lucky loser (${me.rank}. miejsce)`;
    else status = through.has(id) ? `awansujesz (${me.rank}. miejsce)` : `odpadasz (${me.rank}. miejsce)`;
  }
  return {
    kind: 'table',
    title: r === 0 && c.qualiShared ? 'WYNIKI KWALIFIKACJI (WSPÓLNE)' : (r === 0 ? 'WYNIKI KWALIFIKACJI' : final ? 'WYNIKI KOŃCOWE' : `WYNIKI ${r}. SERII`),
    subtitle: status + (final ? '' : ` · awansuje ${through.size}`),
    columns,
    rows,
    next: final ? 'Koniec' : r === 0 && c.ko ? 'Pary' : `${r + 1}. seria`,
    skip: c.humansOut && !final ? 'Dosymuluj do końca' : null,
  };
}

// ---- season (docs/19): calendar and classifications ----

/**
 * 3-letter codes of the hills of a calendar (Lillehammer LIL, Wisła WIS), by hill id. Two hills never share one: the
 * shorter name keeps it (Lahti LAH, Lahti (normalna) LAN).
 */
export function hillCodes(calendar: readonly { hill: string; name: string }[]): Map<string, string> {
  const hills = [...new Map(calendar.map((e) => [e.hill, e.name]))].sort((a, b) => a[1].length - b[1].length || a[0].localeCompare(b[0]));
  const out = new Map<string, string>();
  const used = new Set<string>();
  for (const [hill, name] of hills) {
    const words = name.replace(/[łŁ]/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);
    const all = words.join('').padEnd(3, 'X');
    const two = all.slice(0, 2);
    const tries = [all.slice(0, 3), ...words.slice(1).map((w) => two + w[0]), ...[...all.slice(3)].map((c) => two + c), ...[...'23456789'].map((c) => two + c)];
    const code = tries.find((c) => !used.has(c)) ?? all.slice(0, 3);
    used.add(code);
    out.set(hill, code);
  }
  return out;
}

const humanNames = (s: SeasonState, rows: readonly ClassRow[]): string => {
  const athletes = seasonAthletes(s);
  const mine = rows.filter((r) => isHuman(r.id));
  if (mine.length === 1) return `Twoje miejsce: ${mine[0]?.rank}.`;
  return mine.map((r) => `${seasonName(s, athletes, r.id).name} ${r.rank}.`).join(' · ');
};

/** where the season stands, for the subtitles */
const seasonStage = (s: SeasonState): string => (seasonOver(s) ? 'koniec sezonu' : `po ${s.events.length}/${s.calendar.length} konkursach`);

/** the qualification rules of a season, as the menu and the calendar name them */
export const QUALI_RULE_LABEL: Readonly<Record<QualiRule, { name: string; short: string; note: string }>> = {
  fis: { name: 'wszyscy', short: 'wszyscy w kwalifikacjach', note: 'jak dziś w Pucharze Świata: każdy skacze w kwalifikacjach (←/→ zmień)' },
  top10: { name: 'bez czołowej 10', short: 'czołowa 10 PŚ bez kwalifikacji', note: 'klasycznie: czołowa 10 PŚ ma pewny awans w każdym konkursie' },
  top15: { name: 'bez czołowej 15', short: 'czołowa 15 PŚ bez kwalifikacji', note: 'czołowa 15 PŚ ma pewny awans w każdym konkursie' },
  'top10-tcs': { name: 'bez czołowej 10 tylko w TCS', short: 'czołowa 10 PŚ bez kwalifikacji tylko w TCS', note: 'w TCS czołowa 10 PŚ ma pewny awans, w innych konkursach kwalifikują się wszyscy' },
  'top15-tcs': { name: 'bez czołowej 15 tylko w TCS', short: 'czołowa 15 PŚ bez kwalifikacji tylko w TCS', note: 'w TCS czołowa 15 PŚ ma pewny awans, w innych konkursach kwalifikują się wszyscy' },
};

/** the time of day as the tables name it */
export const TIME_LABEL: Readonly<Record<CompTime, string>> = { morning: 'rano', day: 'dzień', dusk: 'zmierzch', night: 'wieczór' };

/** the calendar: done competitions with the winner and the best human, the next one marked */
export function calendarView(s: SeasonState, next: string): ResultsView {
  const athletes = seasonAthletes(s);
  const coming = s.events.length;
  const rows: ResultsRow[] = s.calendar.map((e, i) => {
    const res = s.events[i];
    const winner = res?.[0] ? seasonName(s, athletes, res[0].id) : null;
    const humans = res
      ? res.filter((x) => isHuman(x.id)).map((x) => `${seasonName(s, athletes, x.id).name} ${res.findIndex((y) => y.points === x.points) + 1}.`)
      : [];
    const tour = tourOf(s, e.tour);
    const kind = [tour?.name, e.summer && ownSummer(s) ? 'Puchar Letni' : '', e.flying && ownFlying(s) ? 'loty' : ''].filter(Boolean).join(' · ');
    const status = res ? (winner ? `${winner.name} (${winner.country})` : '—') : i === coming ? '▶ następny' : '';
    return { cells: [`${i + 1}.`, e.name, `K${e.k}`, `HS${e.hs}`, TIME_LABEL[e.time ?? 'day'], kind, status, humans.join(', ')], player: i === coming, q: !!res, cut: false };
  });
  return {
    kind: 'table',
    title: `KALENDARZ · ${s.name.toUpperCase()}`,
    subtitle: (seasonOver(s) ? 'sezon zakończony' : `konkurs ${coming + 1} z ${s.calendar.length}: ${nextEvent(s)?.name ?? ''}`)
      + (s.qualiRule && !s.team ? ` · ${QUALI_RULE_LABEL[s.qualiRule].short}` : ''),
    columns: [
      { label: 'nr', num: true }, { label: 'skocznia' }, { label: 'K', num: true }, { label: 'HS', num: true }, { label: 'pora' }, { label: 'cykl' },
      { label: 'zwycięzca' }, { label: s.team ? 'Twoja drużyna' : 'gracze' },
    ],
    rows,
    next,
    skip: null,
  };
}

/** a classification table with one column per competition (as in "Skoki 2002"): the sum stays in front of them */
function classView(
  s: SeasonState, title: string, all: ClassRow[], events: readonly number[], format: (v: number) => string,
  next: string, extra?: { wins?: boolean; gap?: boolean },
): ResultsView {
  const athletes = seasonAthletes(s);
  const best = all[0]?.points ?? 0;
  const codes = hillCodes(s.calendar);
  const places = events.map((i) => placesOf(s.events[i] ?? []));
  const latest = events.filter((i) => i < s.events.length).length - 1;
  const rows = all.filter((x) => x.points > 0 || isHuman(x.id)).map((x): ResultsRow => {
    const who = seasonName(s, athletes, x.id);
    const cells = [`${x.rank}.`, who.name, who.country, format(x.points)];
    const cls: (string | undefined)[] = [x.points > 0 && x.rank <= 3 ? `p${x.rank}` : undefined, undefined, undefined, undefined];
    const add = (text: string, c?: string): void => {
      cells.push(text);
      cls.push(c);
    };
    if (extra?.gap) add(x.points === best ? '' : `-${format(best - x.points)}`);
    if (extra?.wins) add(x.wins ? String(x.wins) : '');
    events.forEach((ev, i) => {
      if (ev >= s.events.length) return add('');
      const value = x.per[i];
      const place = places[i]?.get(x.id);
      const medal = place !== undefined && place <= 3 ? `p${place}` : undefined;
      return add(value ? format(value) : '–', value ? medal : 'zero');
    });
    return { cells, cls, player: isHuman(x.id), q: false, cut: false };
  });
  return {
    kind: 'table',
    title,
    subtitle: `${seasonStage(s)} · ${humanNames(s, all)}`,
    columns: [
      { label: 'm.', num: true, cls: 'stick' }, { label: s.team ? 'drużyna' : 'zawodnik', cls: 'stick' }, { label: 'kraj', cls: 'stick' },
      { label: 'razem', num: true, cls: 'stick total' },
      ...(extra?.gap ? [{ label: 'strata', num: true, cls: 'stick' }] : []),
      ...(extra?.wins ? [{ label: 'zw.', num: true, title: 'zwycięstwa' }] : []),
      ...events.map((ev, i) => {
        const e = s.calendar[ev] as SeasonState['calendar'][number];
        return { label: codes.get(e.hill) ?? '', num: true, title: `${ev + 1}. ${e.name} K${e.k}`, cls: i === latest ? 'ev latest' : 'ev' };
      }),
    ],
    rows,
    next,
    skip: null,
  };
}

/** the cup of the season: the World Cup, or the calendar's own name (ski flying, teams) */
const cupTitle = (s: SeasonState): string => (s.team || s.calendar.every((e) => e.flying || e.summer) ? s.name.toUpperCase() : 'PUCHAR ŚWIATA');

/** World Cup overall: place points, wins, the gap to the leader */
export const cupView = (s: SeasonState, next: string): ResultsView =>
  classView(s, `${cupTitle(s)}${seasonOver(s) ? ' · KLASYFIKACJA KOŃCOWA' : ''}`, cupStandings(s), eventsOf(s, inCup(s)), String, next, { wins: true, gap: true });

/** a cycle is over when its last competition is held */
const cycleOver = (s: SeasonState, events: readonly number[]): boolean => events.length > 0 && events.every((i) => i < s.events.length);

/** a tour (the Four Hills): the points of the rounds, x10 */
export const tourView = (s: SeasonState, tour: string, next: string): ResultsView => {
  const t = tourOf(s, tour);
  const events = eventsOf(s, (e) => e.tour === tour);
  const done = cycleOver(s, events);
  return classView(s, `${(t?.name ?? tour).toUpperCase()}${done ? ' · WYNIK KOŃCOWY' : ''}`, tourStandings(s, tour), events, f1, next, { gap: true });
};

/** a ski flying classification beside the cup (not when the cup is all flying, nor for teams) */
const ownFlying = (s: SeasonState): boolean => !s.team && !s.calendar.every((e) => e.flying);

/** ski flying: World Cup points of the flying hills */
export const flyingView = (s: SeasonState, next: string): ResultsView => {
  const events = eventsOf(s, (e) => e.flying);
  const done = cycleOver(s, events);
  return classView(s, `KLASYFIKACJA LOTÓW${done ? ' · WYNIK KOŃCOWY' : ''}`, flyingStandings(s), events, String, next, { gap: true });
};

/** the summer cup of a season with a winter */
export const summerView = (s: SeasonState, next: string): ResultsView => {
  const events = eventsOf(s, (e) => !!e.summer);
  return classView(s, `PUCHAR LETNI${cycleOver(s, events) ? ' · WYNIK KOŃCOWY' : ''}`, summerStandings(s), events, String, next, { wins: true, gap: true });
};

/**
 * Every classification of the season, for the end of the season and the menu (step 4b): the World Cup, each tour, the
 * ski flying classification (when the calendar has flying hills), the statistics and the calendar. Only cycles that have
 * begun are listed.
 */
export function allClassifications(s: SeasonState, last = 'Koniec'): ResultsView[] {
  const list: ((next: string) => ResultsView)[] = [(n) => cupView(s, n)];
  for (const t of s.tours) if (s.events.some((_, i) => s.calendar[i]?.tour === t.id)) list.push((n) => tourView(s, t.id, n));
  if (ownFlying(s) && s.events.some((_, i) => s.calendar[i]?.flying)) list.push((n) => flyingView(s, n));
  if (ownSummer(s)) list.push((n) => summerView(s, n));
  list.push((n) => calendarView(s, n));
  const views = list.map((make, i) => make(i === list.length - 1 ? last : 'Dalej'));
  // the statistics go before the calendar
  if (!s.team) views.splice(views.length - 1, 0, ...statsViews(s, 'Dalej'));
  return views;
}

/**
 * The tables after competition `index` (already added to the season): the World Cup, the tour and the flying
 * classification when the competition counted for them, then the calendar.
 */
export function seasonViews(s: SeasonState, index: number = s.events.length - 1): ResultsView[] {
  // step 4b: the end of the season shows every classification
  if (seasonOver(s)) return allClassifications(s, 'Koniec sezonu');
  const ev = s.calendar[index];
  const list: ((next: string) => ResultsView)[] = [];
  list.push((n) => (ev?.summer && ownSummer(s) ? summerView(s, n) : cupView(s, n)));
  if (ev?.tour) list.push((n) => tourView(s, ev.tour as string, n));
  if (ownFlying(s) && ev?.flying) list.push((n) => flyingView(s, n));
  list.push((n) => calendarView(s, n));
  const end = seasonOver(s) ? 'Koniec sezonu' : 'Następny konkurs';
  return list.map((make, i) => make(i === list.length - 1 ? end : 'Dalej'));
}

/** the tables before a competition of a season: the calendar, then the overall classification once there is one */
export function seasonIntro(s: SeasonState): ResultsView[] {
  const out = [calendarView(s, 'Dalej')];
  const ev = nextEvent(s);
  if (s.events.length) out.push(cupView(s, 'Dalej'));
  if (ev?.tour && s.events.some((_, i) => s.calendar[i]?.tour === ev.tour)) out.push(tourView(s, ev.tour, 'Dalej'));
  return out.map((v, i) => (i === out.length - 1 ? { ...v, next: 'Lista startowa' } : v));
}
