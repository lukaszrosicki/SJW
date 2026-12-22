// Career mode in the game (docs/23 §9): the competitions with the career's modifiers and the tables of the career. No DOM.
import {
  CHAMPIONSHIP_NAME, PROMOTE_TOP, RELEGATE_FROM, SIZE_NAME, SKILLS, careerCompetitionOptions, championshipDue, championshipOptions, finishChampionship,
  finishCompetition, qualifiesForChampionship, type CareerState, type CompetitionReport, type ScheduledEvent, type SeasonRecord, type SkillId,
} from '../sim/career';
import {
  Competition, LEVEL_NAME, TeamCompetition, createCompetition, eventResult, tourOf, type CompetitionHill, type EventEntry,
} from '../sim/competition';
import { eventConditions, type CompetitionGameOptions, WatchMode } from './competitionGame';
import { resultsView, seasonViews, type ResultsView } from './results';
import { careerOutfit } from './careerLook';

export const SKILL_NAME: Record<SkillId, string> = { inrun: 'Rozbieg', takeoff: 'Wybicie', flight: 'Lot', landing: 'Lądowanie', stamina: 'Kondycja' };
export const OUTCOME_NAME = { up: 'AWANS', stay: 'utrzymanie', down: 'SPADEK' } as const;
const MEDAL = ['złoto', 'srebro', 'brąz'];

/** 12500 → "12 500 zł" */
export const money = (v: number): string => `${String(Math.round(v)).replace(/\B(?=(\d{3})+$)/g, '\u00a0')} zł`;

/** a two column table of facts */
export function factsView(title: string, subtitle: string, rows: readonly (readonly [string, string])[], next = 'Dalej'): ResultsView {
  return {
    kind: 'table', title, subtitle, next, skip: null,
    columns: [{ label: '' }, { label: '' }],
    rows: rows.map(([a, b]) => ({ cells: [a, b], player: false, q: false, cut: false })),
  };
}

function reportView(c: CareerState, report: CompetitionReport, title: string): ResultsView {
  const place = report.disqualified ? 'dyskwalifikacja (kontrola sprzętu)' : report.suspended ? 'zawieszenie' : report.place ? `${report.place}.` : 'poza 1. serią';
  return factsView(title, c.player.name, [
    ['Miejsce', place],
    ['Nagroda', report.prize ? `+${money(report.prize)}` : '—'],
    ['Kasa', money(c.money)],
    ...SKILLS.map((s) => [SKILL_NAME[s], c.skills[s].toFixed(1)] as const),
  ]);
}

export interface CareerPlay {
  watch: WatchMode;
  autoHumans?: boolean;
}

/** the competition of the season the career is at; `done` gets the career as soon as it is over */
export function careerEvent(c: CareerState, play: CareerPlay, done: (next: CareerState) => void): CompetitionGameOptions {
  const s = c.season!;
  const index = s.events.length;
  const ev = s.calendar[index]!;
  const tour = tourOf(s, ev.tour);
  const label = `${LEVEL_NAME[c.level]} ${c.seasonYear}, konkurs ${index + 1}/${s.calendar.length}${tour ? ` · ${tour.name}` : ''} · `;
  return {
    ...careerCompetitionOptions(c),
    // on the hill the athlete wears the equipment of the career
    players: [{ ...c.player, look: careerOutfit(c) }],
    watch: play.watch,
    autoHumans: play.autoHumans,
    conditions: eventConditions(ev),
    cup: index > 0,
    label,
    banner: `${index + 1}/${s.calendar.length} · `,
    after: (comp) => {
      const { career, report } = finishCompetition(c, eventResult(comp), comp.sharedQuali());
      done(career);
      return [reportView(career, report, 'PO KONKURSIE'), ...seasonViews(career.season!).map((v) => (v.next === 'Następny konkurs' || v.next === 'Koniec sezonu' ? { ...v, next: 'Kariera' } : v))];
    },
  };
}

export const EVENT_SHORT = { worlds: 'MŚ', olympics: 'IO', flying: 'MŚ W LOTACH', juniors: 'MŚJ' } as const;
const championshipTitle = (e: ScheduledEvent): string => `${CHAMPIONSHIP_NAME[e.kind]}, ${SIZE_NAME[e.size]}`;

function winnerOf(comp: Competition): { name: string; country: string } {
  if (comp instanceof TeamCompetition) {
    const t = comp.teams[comp.teamResult()[0]!.id]!;
    return { name: t.name, country: t.country };
  }
  const w = comp.entrant(eventResult(comp)[0]!.id);
  return { name: w.name, country: w.country };
}
const resultOf = (comp: Competition): EventEntry[] => (comp instanceof TeamCompetition ? comp.teamResult() : eventResult(comp));

/** the championship the player qualified for */
export function championshipEvent(c: CareerState, play: CareerPlay, done: (next: CareerState) => void): CompetitionGameOptions {
  const e = championshipDue(c)!;
  const options = championshipOptions(c, e);
  return {
    ...options,
    players: [{ ...c.player, look: careerOutfit(c) }],
    watch: play.watch,
    autoHumans: play.autoHumans,
    championship: true,
    conditions: { lower: e.kind === 'juniors' },
    label: `${championshipTitle(e)} · `,
    banner: `${EVENT_SHORT[e.kind]} · `,
    after: (comp) => {
      const { career, report } = finishChampionship(c, e, resultOf(comp), winnerOf(comp), true);
      done(career);
      const medal = report.place && report.place <= 3 ? ` · medal: ${MEDAL[report.place - 1]}` : '';
      return [{ ...reportView(career, report, `${championshipTitle(e).toUpperCase()}${medal}`), next: 'Kariera' }];
    },
  };
}

/** a championship without the player, or a competition missed after a disqualification: simulated, its result shown */
export function simulateMissed(c: CareerState, hill: CompetitionHill): { career: CareerState; views: ResultsView[] } {
  const e = championshipDue(c);
  if (e) {
    const starts = qualifiesForChampionship(c) && !c.suspended;
    const comp = createCompetition(hill, { ...championshipOptions(c, e), ...(starts || e.size !== 'team' ? {} : { players: [] }) });
    comp.simulateRest();
    // the simulated athlete is not in the table when not starting
    const { career } = finishChampionship(c, e, resultOf(comp).filter((r) => starts || r.id !== 0), winnerOf(comp), starts);
    return { career, views: [{ ...resultsView(comp), title: championshipTitle(e).toUpperCase(), subtitle: starts ? '' : 'bez Twojego udziału', next: 'Kariera', skip: null }] };
  }
  const comp = new Competition(hill, careerCompetitionOptions(c));
  comp.simulateRest();
  const { career, report } = finishCompetition(c, eventResult(comp), comp.sharedQuali());
  return { career, views: [{ ...reportView(career, report, 'KONKURS BEZ CIEBIE'), next: 'Kariera' }] };
}

/** `before` / `after`: the career at the end of the season and after closing it */
export function seasonSummaryView(before: CareerState, after: CareerState, record: SeasonRecord): ResultsView {
  const up = PROMOTE_TOP[record.level];
  const down = RELEGATE_FROM[record.level];
  const rows: [string, string][] = [
    ['Poziom', LEVEL_NAME[record.level]],
    ['Miejsce w klasyfikacji', `${record.rank}.`],
    ['Punkty / zwycięstwa', `${record.points} / ${record.wins}`],
    ['Wynik sezonu', `${OUTCOME_NAME[record.outcome]}${record.outcome !== 'stay' ? ` → ${LEVEL_NAME[after.level]}` : ''}`],
  ];
  if (up !== null && record.outcome !== 'up') rows.push(['Do awansu', `miejsca 1–${up} (zabrakło ${record.rank - up})`]);
  if (down !== null && record.outcome !== 'down') rows.push(['Spadek', `od ${down}. miejsca`]);
  for (const e of before.events.filter((x) => x.year === record.year)) {
    rows.push([`${CHAMPIONSHIP_NAME[e.kind]} (${SIZE_NAME[e.size]})`, e.place ? `${e.place}.${e.place <= 3 ? ` ${MEDAL[e.place - 1]}` : ''}` : 'bez startu']);
  }
  for (const s of SKILLS) rows.push([SKILL_NAME[s], `${before.skills[s].toFixed(1)} → ${after.skills[s].toFixed(1)}`]);
  rows.push(['Kasa (po sponsorze i pensjach)', `${money(before.money)} → ${money(after.money)}`]);
  const staff = [after.staff.head, after.staff.assistant].filter((x) => x !== null).map((x) => `${x.coach.name} (${x.seasons} sez.)`);
  rows.push(['Sztab', staff.join(', ') || 'brak']);
  if (after.retired) rows.push(['Kariera', 'zakończona']);
  return factsView(`PODSUMOWANIE SEZONU ${record.year}`, `${before.player.name}, ${record.age} lat`, rows, 'Kariera');
}

export function hallOfFameViews(c: CareerState): ResultsView[] {
  const medals = [1, 2, 3].map((p) => c.events.filter((e) => e.place === p).length);
  const facts = factsView('HALL OF FAME', `${c.player.name} · ${c.retired ? 'kariera zakończona' : `${c.age} lat`}`, [
    ['Starty', `${c.records.competitions}`],
    ['Zwycięstwa', `${c.records.wins}`],
    ['Podia', `${c.records.podiums}`],
    ['Medale mistrzostw (zł / sr / br)', medals.join(' / ')],
    ['Sezony', `${c.history.length}`],
  ]);
  const history: ResultsView = {
    kind: 'table', title: 'SEZONY', subtitle: c.player.name, next: c.events.length ? 'Dalej' : 'Kariera', skip: null,
    columns: [{ label: 'sezon', num: true }, { label: 'wiek', num: true }, { label: 'poziom' }, { label: 'm.', num: true }, { label: 'pkt', num: true }, { label: 'zw.', num: true }, { label: '' }],
    rows: c.history.map((h) => ({ cells: [`${h.year}`, `${h.age}`, LEVEL_NAME[h.level], `${h.rank}.`, `${h.points}`, `${h.wins}`, OUTCOME_NAME[h.outcome]], player: false, q: h.outcome === 'up', cut: false })),
  };
  const events: ResultsView = {
    kind: 'table', title: 'MISTRZOSTWA', subtitle: c.player.name, next: 'Kariera', skip: null,
    columns: [{ label: 'rok', num: true }, { label: 'impreza' }, { label: 'skocznia' }, { label: 'm.', num: true }, { label: 'mistrz' }],
    rows: c.events.map((e) => ({ cells: [`${e.year}`, `${CHAMPIONSHIP_NAME[e.kind]} · ${SIZE_NAME[e.size]}`, e.hill, e.place ? `${e.place}.` : '—', `${e.winner.name} (${e.winner.country})`], player: e.place > 0 && e.place <= 3, q: false, cut: false })),
  };
  return c.events.length ? [facts, history, events] : [facts, history];
}
