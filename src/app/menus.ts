// The start menu and its screens, the season / career / hot-seat state they share, and where a finished competition leads.
import { allClassifications, QUALI_RULE_LABEL, type ResultsView } from '../game/results';
import { saveAthletePack } from '../game/athletePackStore';
import { backupSummary, makeBackup, parseBackup, restoreBackup } from '../game/backup';
import { FLYING_ID, FOUR_HILLS_ID, SUMMER_ID, TEAM_CUP_ID, calendarById, hillInfos, seasonCalendars } from '../game/calendars';
import { careerEvent, championshipEvent, simulateMissed } from '../game/careerGame';
import { readSlot, saveCareer } from '../game/careerStore';
import {
  CROWD_CHOICE, SEASON_CHOICE, TIME_CHOICE, conditionsOf, loadChoice, precipChoice, saveChoice, sourceOf, type ChosenConditions,
} from '../game/conditions';
import type { CompetitionGameOptions, WatchMode } from '../game/competitionGame';
import type { InputQueue } from '../game/input';
import {
  NAME_MAX, PROFILE_SLOTS, athleteOf, cycleSlot, displayName, kitName, loadHotseat, loadProfiles, lookOf, newProfile, pieceName,
  LEVELS, LEVEL_LABEL, levelOf, sameLevel, saveHotseat, saveProfiles, sanitizeProfile, type Profile,
} from '../game/profiles';
import { planFrom, planHtml, planOf } from '../ui/seasonPlan';
import { PIECES, type Slot } from '../game/render/jumper/wardrobe';
import {
  FLYING_KEY, FOUR_HILLS_KEY, QUALI_RULE_KEY, SEASON_KEY, SUMMER_KEY, TEAM_CUP_KEY, loadAnySeason, loadKing, loadSeason, saveKing, saveSeason, seasonCompetition,
} from '../game/seasonGame';
import { modernTrack, type KeyValueStore, type TrainingHill, type TrainingSession } from '../game/session';
import type { Coach } from '../game/coach';
import type { CareerState } from '../sim/career';
import { calendarIdFor, championshipDue } from '../sim/career';
import {
  FLYING_HS, KING_LEVELS, KingCompetition, LEVEL_NAME, MAX_HUMANS, QUALI_RULES, SAMPLE_PACK, getActiveAthletePack, parseAthletePack, setActiveAthletePack, isHuman, isQualiRule, newSeason, seasonOver, validateCalendar, type Athlete, type CalendarDef, type QualiRule, type SeasonState,
  PRESET_STRENGTH,
} from '../sim/competition';
import { createCareerMenu } from '../ui/careerMenu';
import { withCareerPages } from '../ui/careerView';
import type { DevState } from '../ui/devState';
import { calendarSheet, controlsSheet, hillSheet, outfitSheet, textSheet } from '../ui/menuSheets';
import { createMenu, type MenuItem } from '../ui/menu';
import { createResults } from '../ui/results';
import { $, randomSeed } from './dom';
import type { Duel } from './duel';
import type { Challenge } from '../game/challenge';
import type { Play } from './play';
import type { CoachFace } from '../ui/coachPanel';
import type { Screen } from './screen';
import type { SoundControls } from './sound';

export interface MenusContext {
  coach: Coach;
  /** the developer switches of the address bar (empty in the release build) */
  search: string;
  dev: DevState;
  store: KeyValueStore | null;
  hills: TrainingHill[];
  session: TrainingSession;
  input: InputQueue;
  modern: boolean;
  play: Play;
  duel: Duel;
  screen: Screen;
  sound: SoundControls;
  /** the country a hill of the pack lies in */
  countryOf(hillId: string): string | undefined;
}

/** what the players are chosen for: a calendar with its save slot, or something that starts on its own */
interface Plan {
  calendar?: CalendarDef;
  key?: string;
  /** the last item when there is no calendar */
  label?: string;
  note?: string;
  start?(back: () => void): void;
}

/** the groups of the hill list: a name and what it holds (K, HS) */
const HILL_GROUPS: readonly (readonly [string, (k: number, hs: number) => boolean])[] = [
  ['Małe i średnie', (k) => k < 85],
  ['Normalne', (k) => k < 110],
  ['Mamucie', (_, hs) => hs >= 185],
  ['Duże', () => true],
];

export type Menus = ReturnType<typeof createMenus>;

export function createMenus({ coach, search, dev, store, hills, session, input, modern, play, duel, screen, sound, countryOf }: MenusContext) {
  const { syncControls, startCompetition, endCompetition } = play;
  /** step 4b: the classifications of the saved season, looked through from the menu (Enter: next, Esc: back) */
  let browse: { views: ResultsView[]; at: number; done?: () => void } | null = null;
  /** the career slot being played (docs/23); null outside the career */
  let careerSlot: number | null = null;
  let careerFace: CoachFace | undefined;
  const browseView = (): ResultsView | null => browse?.views[browse.at] ?? null;
  const closeBrowse = (): void => {
    const done = browse?.done;
    browse = null;
    results.show(null);
    if (done) done();
    else mainMenu();
  };
  const results = createResults($('results'), {
    watch: (m: WatchMode) => play.competition?.setWatch(m),
    next: () => {
      if (browse) {
        if (++browse.at >= browse.views.length) closeBrowse();
        return;
      }
      play.competition?.advance();
      if (play.competition?.closed) competitionClosed(); // also while the loop is paused
    },
    skip: () => play.competition?.skip(),
    quit: () => out.askToLeave(),
  });
  /** the season (or stand-alone tournament) being played and its save slot; where a finished competition leads */
  let season: { state: SeasonState; key: string } | null = null;
  /** dev: the CPU brain jumps for the humans (runs through a season quickly) */
  const autoHumans = new URLSearchParams(search).get('autojump') === '1';
  let fromMenu = false;
  // ---- jumper profiles (step 4b): name, country and outfit, kept in the browser; the hot-seat players are profiles ----
  let profiles = loadProfiles(store);
  if (!profiles.length) {
    // the first visit: one profile (dev: ?name=&nat=)
    const q = new URLSearchParams(search);
    const [first, ...last] = (q.get('name') ?? 'Gracz 1').split(' ');
    profiles = [newProfile([], { first, last: last.join(' '), country: q.get('nat') ?? 'POL' })];
    saveProfiles(store, profiles);
  }
  let hotseat = loadHotseat(store, profiles);
  const profileById = (id: string): Profile | undefined => profiles.find((p) => p.id === id);
  const hotseatAthletes = (): Athlete[] => hotseat.map((id) => profileById(id)).filter((p): p is Profile => !!p).map(athleteOf);
  const playerOf = (): Athlete => hotseatAthletes()[0] ?? athleteOf(profiles[0] as Profile);
  /** the surroundings chosen for training and single competitions */
  let choice = loadChoice(store);
  /** the level belongs to the athlete (a strength of the dev panel goes before it) */
  const difficultyNow = (): { level: typeof dev.level; strength: number } => ({ level: dev.level, strength: dev.strength !== 100 ? dev.strength : PRESET_STRENGTH[levelOf(profileById(hotseat[0] ?? ''))] });
  /** a competition begins: from now on the athletes keep their level */
  const lockLevels = (): void => {
    if (!profiles.some((p) => hotseat.includes(p.id) && !p.locked)) return;
    profiles = profiles.map((p) => (hotseat.includes(p.id) ? { ...p, level: levelOf(p), locked: true } : p));
    saveProfiles(store, profiles);
  };
  const singleCompetition = (): CompetitionGameOptions => (lockLevels(), { seed: dev.compSeed ?? randomSeed(), difficulty: difficultyNow(), players: hotseatAthletes(), conditions: sourceOf(choice) });
  $('compBtn').hidden = !modern;

  // ---- start menu, the World Cup season and the Four Hills Tournament (docs/19) ----
  const menu = withCareerPages(createMenu($('menu')), $('menu'));
  const infos = hillInfos(hills);
  const playable = (c: CalendarDef | undefined): c is CalendarDef => modern && !!c && validateCalendar(c, infos).length === 0;
  const cupCalendars = seasonCalendars().filter(playable);
  const fourHills = calendarById(FOUR_HILLS_ID);
  const selectHill = (i: number): void => {
    session.selectHill(i);
    dev.hill = i === 0 ? null : session.hill.def.id;
    syncControls();
  };
  /** the competition on the season's next hill; the watch choice is carried over */
  const seasonEvent = (watch: WatchMode = 'all', intro = false): void => {
    const run = season;
    if (!run || seasonOver(run.state)) return;
    remember(run.key);
    const at = hills.findIndex((h) => h.def.id === run.state.calendar[run.state.events.length]?.hill);
    if (at < 0) {
      window.alert('Brak skoczni z kalendarza tego sezonu.');
      season = null;
      mainMenu();
      return;
    }
    selectHill(at);
    startCompetition(seasonCompetition(run.state, { watch, intro, autoHumans }, (next) => {
      run.state = next;
      saveSeason(store, next, run.key);
    }));
  };
  /** who skips the qualification in a World Cup season (the last choice is kept) */
  let qualiRule: QualiRule = ((): QualiRule => {
    const v = store?.getItem(QUALI_RULE_KEY);
    return isQualiRule(v) ? v : 'fis';
  })();
  const beginSeason = (calendar: CalendarDef, key: string): void => {
    saveHotseat(store, hotseat);
    // the stand-alone Four Hills keeps the SJ3 rule; the World Cup takes the menu choice
    const rule = key === SEASON_KEY ? qualiRule : undefined;
    const players = hotseatAthletes();
    lockLevels();
    const team = key === TEAM_CUP_KEY ? { team: (players[0] as Athlete).country } : {};
    const state = newSeason({ seed: dev.compSeed ?? randomSeed(), difficulty: difficultyNow(), players, calendar, hills: infos, qualiRule: rule, ...team });
    season = { state, key };
    saveSeason(store, state, key);
    menu.close();
    seasonEvent('all', true);
  };
  /** the colours of an outfit, for the swatches of the menu */
  const lookSwatches = (p: Profile): string[] =>
    PROFILE_SLOTS.map((slot) => {
      const piece = PIECES[slot].find((x) => x.id === lookOf(p)[slot]);
      const stops = piece?.stops ?? [];
      return stops.length > 1 ? `linear-gradient(90deg, ${stops.map(([at, col]) => `${col} ${at * 100}%`).join(', ')})` : (stops[0]?.[1] ?? '#888');
    });
  /** hot-seat: 1..4 players chosen from the profiles, then the start */
  const playersMenu = (plan: Plan, back: () => void, at = -1): void => {
    const { calendar, key = '' } = plan;
    const items: MenuItem[] = [];
    const again = (i: number): void => playersMenu(plan, back, i);
    // the first player is free to choose; the others have to be of the same level
    const free = (except: string | null): Profile[] => profiles.filter((p) => p.id === except || (!hotseat.includes(p.id) && (except === hotseat[0] || levelOf(p) === levelOf(profileById(hotseat[0]!)))));
    const start = (): void => {
      if (!calendar) {
        saveHotseat(store, hotseat);
        plan.start?.(() => playersMenu(plan, back));
        return;
      }
      if (loadSeason(store, key) && !window.confirm('Zacząć od nowa? Zapisany sezon przepadnie.')) return;
      beginSeason(calendar, key);
    };
    hotseat.forEach((id, i) => {
      const p = profileById(id) as Profile;
      const step = (dir: 1 | -1): void => {
        const list = free(id);
        const next = list[(list.findIndex((x) => x.id === id) + dir + list.length) % list.length] as Profile;
        hotseat = sameLevel(hotseat.map((x, k) => (k === i ? next.id : x)), profiles);
        again(i);
      };
      items.push({ label: displayName(p), note: `gracz ${i + 1} · poziom ${LEVEL_LABEL[levelOf(p)]}`, flag: p.country, swatches: lookSwatches(p), side: step, run: () => step(1), sheet: () => outfitSheet(displayName(p), p.country, lookOf(p), kitName(p)) });
    });
    if (hotseat.length < MAX_HUMANS) {
      items.push({
        label: 'Dodaj gracza',
        note: 'hot-seat: skaczecie na zmianę, wszyscy na tym samym poziomie',
        run: () => {
          let p = free(null)[0];
          if (!p) {
            p = newProfile(profiles, { level: levelOf(profileById(hotseat[0]!)) });
            profiles = [...profiles, p];
            saveProfiles(store, profiles);
          }
          hotseat = [...hotseat, p.id];
          again(hotseat.length - 1);
        },
      });
    }
    if (hotseat.length > 1) items.push({ label: 'Usuń ostatniego gracza', run: () => ((hotseat = hotseat.slice(0, -1)), again(0)) });
    items.push({ label: 'Profile skoczków…', note: 'imię, kraj, strój i poziom trudności', run: () => profilesMenu(() => playersMenu(plan, back)) });
    if (calendar && key === SEASON_KEY) {
      const ruleAt = items.length;
      const step = (dir: 1 | -1): void => {
        qualiRule = QUALI_RULES[(QUALI_RULES.indexOf(qualiRule) + dir + QUALI_RULES.length) % QUALI_RULES.length] as QualiRule;
        store?.setItem(QUALI_RULE_KEY, qualiRule);
        again(ruleAt);
      };
      items.push({ label: `Kwalifikacje: ${QUALI_RULE_LABEL[qualiRule].name}`, note: QUALI_RULE_LABEL[qualiRule].note, side: step, run: () => step(1) });
    }
    const startAt = items.length;
    items.push({ group: '\u00a0', label: calendar ? 'Start' : (plan.label ?? 'Wybór skoczni'), note: calendar ? `${calendar.name} · ${calendar.events.length} konkursów` : plan.note, run: start, sheet: calendar ? () => cupSheet(calendar) : undefined });
    menu.show({ title: 'Gracze', items, back, at: at >= 0 ? at : startAt });
  };
  /** the list of profiles: edit one, or make a new one */
  const profilesMenu = (back: () => void, at = 0): void => {
    const items: MenuItem[] = profiles.map((p, i) => ({
      label: displayName(p),
      note: `poziom ${LEVEL_LABEL[levelOf(p)]} · ${kitName(p) ?? 'własny strój'}`,
      flag: p.country,
      swatches: lookSwatches(p),
      sheet: () => outfitSheet(displayName(p), p.country, lookOf(p), kitName(p)),
      run: () => profileEditor(p, () => profilesMenu(back, i)),
    }));
    items.push({
      label: 'Nowy profil',
      run: () => {
        const p = newProfile(profiles);
        profiles = [...profiles, p];
        saveProfiles(store, profiles);
        profileEditor(p, () => profilesMenu(back, profiles.length - 1));
      },
    });
    menu.show({ title: 'Profile skoczków', items, back, at });
  };
  /** one profile: names and country as text fields, the outfit with ←/→ (saved at once) */
  const profileEditor = (start: Profile, back: () => void, at = 0): void => {
    let p = start;
    const put = (next: Profile, i: number): void => {
      p = sanitizeProfile(next);
      profiles = profiles.map((x) => (x.id === p.id ? p : x));
      saveProfiles(store, profiles);
      profileEditor(p, back, i);
    };
    const text = (label: string, key: 'first' | 'last' | 'country', max: number, i: number): MenuItem => ({
      label,
      input: { value: p[key], max, upper: key === 'country', set: (v) => (p = { ...p, [key]: v }) },
      run: () => put(p, i + 1),
    });
    const slot = (label: string, s: Slot | 'kit', i: number, value: string): MenuItem => ({
      label: `${label}: ${value}`,
      swatches: s === 'kit' ? lookSwatches(p) : undefined,
      side: (dir) => put(cycleSlot(p, s, dir), i),
      run: () => put(cycleSlot(p, s, 1), i),
    });
    const items: MenuItem[] = [
      text('Imię', 'first', NAME_MAX, 0),
      text('Nazwisko', 'last', NAME_MAX, 1),
      { ...text('Kraj', 'country', 3, 2), note: 'trzy litery: POL, NOR, AUT…' },
      {
        label: 'Poziom trudności', tag: LEVEL_LABEL[levelOf(p)],
        note: p.locked ? 'ustalony na stałe: ten zawodnik ma już za sobą konkurs' : 'siła rywali; po pierwszym konkursie zostaje na zawsze',
        ...(p.locked ? {} : { side: (dir: 1 | -1) => put({ ...p, level: LEVELS[(LEVELS.indexOf(levelOf(p)) + dir + 3) % 3]! }, 3) }),
        run: () => p.locked || put({ ...p, level: LEVELS[(LEVELS.indexOf(levelOf(p)) + 1) % 3]! }, 3),
      },
      slot('Strój', 'kit', 4, kitName(p) ?? 'własny'),
      slot('Kombinezon', 'suit', 5, pieceName(p, 'suit')),
      slot('Narty', 'skis', 6, pieceName(p, 'skis')),
      slot('Kask', 'helmet', 7, pieceName(p, 'helmet')),
      slot('Rękawice', 'gloves', 8, pieceName(p, 'gloves')),
      { label: 'Zapisz i wróć', run: () => (put(p, 9), back()) },
    ];
    if (profiles.length > 1) {
      items.push({
        label: 'Usuń profil',
        run: () => {
          if (!window.confirm(`Usunąć profil ${displayName(p)}?`)) return;
          profiles = profiles.filter((x) => x.id !== p.id);
          saveProfiles(store, profiles);
          hotseat = hotseat.filter((id) => id !== p.id);
          if (!hotseat.length && profiles[0]) hotseat = [profiles[0].id];
          back();
        },
      });
    }
    for (const item of items) item.sheet = () => outfitSheet(displayName(p), p.country, lookOf(p), kitName(p));
    menu.show({ title: 'Profil skoczka', items, back: () => (put(p, at), back()), at });
  };
  /** the calendar beside the list; with a saved season, the places so far */
  const cupSheet = (c: CalendarDef): string =>
    calendarSheet(c.name, c.events.flatMap((e) => {
      const h = infos.get(e.hill);
      return h ? [{ name: h.name, k: h.k, country: countryOf(e.hill) }] : [];
    }));
  const usable = (s: SeasonState | null): s is SeasonState => !!s && s.calendar.every((e) => infos.has(e.hill));
  const cupMenu = (): void => {
    menu.show({
      title: 'Puchar Świata',
      back: () => mainMenu(),
      items: cupCalendars.map((c) => ({ label: c.name, tag: String(c.events.length), note: c.note, run: () => playersMenu({ calendar: c, key: SEASON_KEY }, cupMenu), sheet: () => cupSheet(c) })),
    });
  };
  const resumeItem = (saved: SeasonState, key: string, label: string): MenuItem => ({
    label,
    tag: `${saved.events.length}/${saved.calendar.length}`,
    note: `następny: ${saved.calendar[saved.events.length]?.name ?? '—'} · ${saved.players.map((p) => p.name).join(', ')}`,
    run: () => {
      menu.close();
      season = { state: saved, key };
      seasonEvent('all', true);
    },
  });
  /** season, time of day, weather and spectators, then the hill opens */
  const conditionsMenu = (hill: number, start: () => void, back: () => void, at = 0): void => {
    const def = hills[hill]!.def;
    const sheet = (): string => hillSheet({ id: def.id, name: def.name, k: def.kr, hs: def.hs, country: countryOf(def.id), record: session.recordOf(hill) });
    const row = <K extends keyof ChosenConditions>(i: number, label: string, key: K, list: readonly (readonly [ChosenConditions[K], string])[]): MenuItem => {
      const now = Math.max(0, list.findIndex(([v]) => v === choice[key]));
      const step = (dir: 1 | -1): void => {
        choice = { ...choice, [key]: list[(now + dir + list.length) % list.length]![0] };
        if (key === 'season') choice = { ...choice, precip: 0 };
        saveChoice(store, choice);
        conditionsMenu(hill, start, back, i);
      };
      return { label, tag: list[now]![1], side: step, run: () => step(1), sheet };
    };
    menu.show({
      title: def.name, back, at,
      items: [
        { label: 'Start', note: 'warunki poniżej, ←/→ zmienia', sheet, run: () => {
          menu.close();
          selectHill(hill);
          input.clearAll();
          start();
        } },
        { ...row(1, 'Pora roku', 'season', SEASON_CHOICE), group: 'Warunki' },
        row(2, 'Pora dnia', 'time', TIME_CHOICE),
        row(3, choice.season === 'summer' ? 'Deszcz' : 'Śnieg', 'precip', precipChoice(choice.season)),
        row(4, 'Kibice', 'crowd', CROWD_CHOICE),
      ],
    });
  };
  const hillMenu = (title: string, start: () => void, back: () => void = () => mainMenu(), only: (h: TrainingHill) => boolean = () => true, random = false, chosen = -1): void => {
    const list = hills.map((h, i) => ({ h, i })).filter(({ h }) => only(h)).sort((a, b) => a.h.def.kr - b.h.def.kr || a.h.def.name.localeCompare(b.h.def.name));
    let group = '';
    const items = list.map(({ h, i }): MenuItem => {
      const own = HILL_GROUPS.find(([, holds]) => holds(h.def.kr, h.def.hs))![0];
      const head = own === group ? undefined : own;
      group = own;
      return {
        label: h.def.name,
        tag: `K${h.def.kr}`,
        group: head,
        flag: countryOf(h.def.id) ?? '',
        sheet: () => hillSheet({ id: h.def.id, name: h.def.name, k: h.def.kr, hs: h.def.hs, country: countryOf(h.def.id), record: session.recordOf(i) }),
        run: () => conditionsMenu(i, start, () => hillMenu(title, start, back, only, random, i)),
      };
    });
    const at = Math.max(0, list.findIndex((x) => x.i === (chosen >= 0 ? chosen : session.hillIndex))) + (random && chosen >= 0 ? 1 : 0);
    // SJ3: kothmaki 0 = any hill
    if (random) items.unshift({ label: 'Losowa skocznia', tag: '?', run: () => items[1 + (randomSeed() % list.length)]?.run() });
    menu.show({ title: `${title}: wybór skoczni`, back, at: random && chosen < 0 ? 0 : at, items });
  };
  /** a cup as a mode of its own: go on, a new one, its tables and whatever else belongs to it */
  const modeMenu = (title: string, calendar: CalendarDef, key: string, more: (back: () => void) => MenuItem[] = () => []): void => {
    const again = (): void => modeMenu(title, calendar, key, more);
    const saved = loadSeason(store, key);
    const tables = loadAnySeason(store, key);
    const items: MenuItem[] = [];
    if (usable(saved)) items.push(resumeItem(saved, key, 'Graj dalej'));
    const extra = more(again);
    items.push({ label: 'Nowy puchar', tag: String(calendar.events.length), note: saved ? 'zapisany przepadnie' : calendar.note, sheet: () => cupSheet(calendar), run: () => playersMenu({ calendar, key }, again) });
    items.push(...extra);
    const plan = tables ? planOf(tables) : planFrom(calendar, infos);
    items.push({
      label: 'Przegląd sezonu', note: 'co po kolei nas czeka, miejsca do tej pory', sheet: () => cupSheet(calendar),
      run: () => menu.showPage({ key: `plan-${key}`, title: plan.name, reading: true, back: again, sections: [{ intro: planHtml(plan, countryOf), cards: [] }, { cards: [{ cls: 'small', html: 'Wróć', run: again }] }] }),
    });
    if (tables?.events.length) {
      items.push({
        label: 'Wyniki i statystyki',
        note: seasonOver(tables) ? 'koniec' : `po ${tables.events.length} z ${tables.calendar.length} konkursów`,
        run: () => showTables(allClassifications(tables, 'Menu'), again),
      });
    }
    menu.show({ title, items, back: () => mainMenu() });
  };
  /** ski flying worlds: one hill, four series, the cut to 30 after two (as in the career) */
  const flyingWorlds = (back: () => void): void =>
    hillMenu('MŚ w lotach', () => startCompetition({ ...singleCompetition(), players: hotseatAthletes(), series: 4, label: 'Mistrzostwa świata w lotach · ', banner: 'MŚ W LOTACH · ' }), back, (h) => h.def.hs >= FLYING_HS);
  const teamEvent = (back: () => void): void =>
    hillMenu('Konkurs drużynowy', () => startCompetition({ ...singleCompetition(), players: hotseatAthletes(), team: { country: hotseatAthletes()[0]!.country } }), back);
  /** King of the Hill (SJ3): the challenge, then the hill */
  const kingMenu = (back: () => void, at?: number): void => {
    const won = loadKing(store);
    const next = KING_LEVELS.findIndex((_, i) => !won.includes(i));
    menu.show({
      title: 'Król skoczni: wyzwanie',
      back,
      at: at ?? Math.max(0, next),
      items: KING_LEVELS.map((level, i) => ({
        label: level.name,
        tag: won.includes(i) ? '♛' : String(level.cpus.length),
        note: `rywale: ${level.cpus.length}, miejsca ${level.cpus[0]}–${level.cpus.at(-1)} na liście światowej${won.includes(i) ? ' · zdobyte' : ''}`,
        sheet: () => textSheet('Król skoczni', ['Skaczą wszyscy. Najsłabszy skok rundy odpada, reszta zaczyna od zera.', 'Kto zostanie ostatni, jest królem skoczni.', `Zdobyte wyzwania: ${won.length} z ${KING_LEVELS.length}.`]),
        run: () => hillMenu('Król skoczni', () => startCompetition({
          ...singleCompetition(), players: hotseatAthletes(), king: i, label: 'Król skoczni · ',
          after: (c) => {
            if (c instanceof KingCompetition && c.king !== null && isHuman(c.king)) saveKing(store, i);
            return [];
          },
        }), () => kingMenu(back, i), undefined, true),
      })),
    });
  };
  // ---- career (docs/23) ----
  const careerHill = (id: string): number => hills.findIndex((h) => h.def.id === id);
  /** the hill of the career's next competition or championship, or −1 */
  const careerNext = (c: CareerState): number => careerHill(championshipDue(c)?.hill ?? c.season?.calendar[c.season.events.length]?.hill ?? '');
  const playCareer = (slot: number, c: CareerState): void => {
    remember(`career.${slot}`);
    const at = careerNext(c);
    if (at < 0) {
      window.alert('Brak skoczni tego konkursu.');
      return;
    }
    menu.close();
    selectHill(at);
    careerSlot = slot;
    const head = c.staff.head?.coach;
    careerFace = head ? { name: head.name, key: head.name + head.country, trait: head.trait } : undefined;
    const options = championshipDue(c) ? championshipEvent : careerEvent;
    startCompetition(options(c, { watch: 'all', autoHumans }, (next) => saveCareer(store, slot, next)));
  };
  const showTables = (views: ResultsView[], done: () => void): void => {
    menu.close();
    browse = { views, at: 0, done };
  };
  const careerUi = createCareerMenu({
    menu,
    store,
    infos,
    athletes: () => profiles.map(athleteOf),
    seed: () => dev.compSeed ?? randomSeed(),
    show: showTables,
    play: playCareer,
    countryOf,
    testHill: (c) => {
      const h = hills[c.season ? careerNext(c) : careerHill(calendarById(calendarIdFor(c))?.events[0]?.hill ?? '')] ?? hills.find((x) => x.def.kr >= 85);
      return h ? { profile: h.profile, track: modernTrack(h), name: h.def.name, k: h.def.kr } : null;
    },
    skip: (slot, c) => {
      const h = hills[careerNext(c)];
      if (!h) return;
      const r = simulateMissed(c, { profile: h.profile, track: modernTrack(h), hs: h.def.hs, factors: h.def.modernComp });
      saveCareer(store, slot, r.career);
      showTables(r.views, () => careerUi.hub(slot));
    },
    back: () => mainMenu(),
  });
  /** the player's own CPU jumpers: import a JSON file (kept in this browser), or back to the fictional ones */
  /** a JSON file chosen by the player, as text */
  const openJson = (then: (text: string) => void): void => {
    const f = document.createElement('input');
    f.type = 'file';
    f.accept = '.json,application/json';
    f.addEventListener('change', () => void f.files?.[0]?.text().then(then));
    f.click();
  };
  const saveJson = (name: string, data: unknown): void => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  /** the saves live only in this browser: a copy in a file, and back */
  const backupMenu = (back: () => void, note = ''): void => {
    const today = new Date().toISOString().slice(0, 10);
    const sheet = (): string => textSheet(note || 'Zapisy są tylko w tej przeglądarce', ['Znikną, gdy wyczyścisz dane strony. Kopię w pliku możesz wczytać tu albo na innym komputerze.', `Teraz masz: ${backupSummary(makeBackup(localStorage, today))}.`]);
    menu.show({
      title: 'Kopia zapisów',
      back,
      items: [
        { label: 'Zapisz kopię do pliku', note: 'plik JSON w pobranych', sheet, run: () => (saveJson(`ski-jump-world-${today}.json`, makeBackup(localStorage, today)), backupMenu(back, 'Kopia zapisana w pobranych plikach.')) },
        { label: 'Wczytaj kopię z pliku…', note: 'zastąpi obecne zapisy, najpierw zapytam', sheet, run: () => openJson((t) => {
          const b = parseBackup(t);
          if ('error' in b) return backupMenu(back, b.error);
          const ask = (): string => textSheet('Obecne zapisy przepadną', [`W kopii${b.saved ? ` z ${b.saved}` : ''}: ${backupSummary(b)}.`, `Teraz masz: ${backupSummary(makeBackup(localStorage, today))}.`]);
          menu.show({
            title: 'Wczytać kopię?',
            back: () => backupMenu(back),
            items: [
              { label: 'Nie, zostaw obecne zapisy', sheet: ask, run: () => backupMenu(back) },
              { label: 'Tak, zastąp obecne zapisy', sheet: ask, run: () => (restoreBackup(localStorage, b) ? window.location.reload() : backupMenu(back, 'Brak miejsca w przeglądarce. Obecne zapisy zostały.')) },
            ],
          });
        }) },
      ],
    });
  };
  const packMenu = (back: () => void, note = ''): void => {
    const cur = getActiveAthletePack();
    const items: MenuItem[] = [
      {
        label: 'Wczytaj plik JSON…',
        note: cur ? `teraz: ${cur.name} (${cur.athletes.length} zawodników)` : 'teraz: zawodnicy fikcyjni (domyślnie)',
        run: () => openJson((t) => {
          let r: ReturnType<typeof parseAthletePack>;
          try {
            r = parseAthletePack(JSON.parse(t));
          } catch {
            r = { error: 'Plik nie jest poprawnym JSON.' };
          }
          if ('error' in r) return packMenu(back, r.error);
          setActiveAthletePack(r.pack);
          saveAthletePack(store, r.pack);
          packMenu(back, `Wczytano „${r.pack.name}”: ${r.pack.athletes.length} zawodników${r.skipped ? `, pominięto błędnych: ${r.skipped}` : ''}.`);
        }),
      },
      {
        label: 'Pobierz wzór paczki',
        note: 'plik do edycji: format {name, country} na zawodnika',
        run: () => saveJson('paczka-zawodnikow.json', SAMPLE_PACK),
      },
    ];
    if (cur) {
      items.push({
        label: 'Wróć do fikcyjnych zawodników',
        note: 'usuwa wczytaną paczkę z tej przeglądarki',
        run: () => {
          setActiveAthletePack(null);
          saveAthletePack(store, null);
          packMenu(back, 'Przywrócono zawodników fikcyjnych.');
        },
      });
    }
    items.push({ label: 'Wstecz', note: note || 'Nowa paczka działa od następnego konkursu lub sezonu.', run: back });
    menu.show({ title: 'Paczka zawodników', items, back, at: note ? items.length - 1 : 0 });
  };
  const settingsMenu = (at = 0): void => {
    const percent = Math.round(sound.volume * 100);
    const volume = (dir: 1 | -1): void => {
      const v = Math.max(0, Math.min(100, percent + dir * 10));
      sound.set({ volume: v / 100, muted: v === 0 });
      settingsMenu(0);
    };
    menu.show({
      title: 'Ustawienia',
      back: () => mainMenu(-1),
      at,
      items: [
        { label: 'Głośność', tag: percent ? `${percent}%` : 'wył.', note: 'M wycisza w każdej chwili', side: volume, run: () => volume(percent >= 100 ? -1 : 1), sheet: controlsSheet },
        {
          label: 'Wygląd tablic', tag: screen.smooth ? 'gładki' : 'retro', note: screen.smooth ? 'pismo i ramki w stylu telewizyjnym' : 'pismo i ramki z pikseli, jak w SJ3',
          side: () => (screen.setSkin(!screen.smooth), settingsMenu(1)), run: () => (screen.setSkin(!screen.smooth), settingsMenu(1)),
        },
        {
          label: 'Trener', tag: coach.on ? 'wł.' : 'wył.', note: 'podpowiedź przed skokiem i ocena po nim',
          side: () => (coach.set(!coach.on), settingsMenu(2)), run: () => (coach.set(!coach.on), settingsMenu(2)),
        },
        { label: 'Rywale z pliku…', note: 'własna lista zawodników (JSON)', run: () => packMenu(() => settingsMenu(3)) },
        ...(store ? [{ label: 'Kopia zapisów…', note: 'kariery, sezon, rekordy i skoczkowie w pliku', run: () => backupMenu(() => settingsMenu(4)) }] : []),
      ],
    });
  };
  /** what was played last and is not over yet: the first item of the menu */
  const LAST_KEY = 'sj2027.last';
  const remember = (what: string): void => {
    try {
      store?.setItem(LAST_KEY, what);
    } catch {
      /* no storage */
    }
  };
  const lastPlayed = (): MenuItem | null => {
    const what = store?.getItem(LAST_KEY) ?? '';
    const slot = /^career\.(\d)$/.exec(what)?.[1];
    if (slot !== undefined) {
      const content = readSlot(store, Number(slot));
      const c = content.state === 'career' ? content.career : null;
      return c && !c.retired ? { label: 'Graj dalej', note: `kariera: ${c.player.name}, ${LEVEL_NAME[c.level]} ${c.seasonYear}`, run: () => careerUi.hub(Number(slot)) } : null;
    }
    const keys = [SEASON_KEY, FOUR_HILLS_KEY, FLYING_KEY, TEAM_CUP_KEY, SUMMER_KEY];
    // a save from before this memory: the first unfinished one
    const key = keys.includes(what) ? what : keys.find((k) => loadSeason(store, k));
    const saved = key ? loadSeason(store, key) : null;
    if (!key || !usable(saved)) return null;
    const item = resumeItem(saved, key, 'Graj dalej');
    return { ...item, note: `${saved.name}, ${item.note}` };
  };
  const mainMenu = (at = 0): void => {
    input.clearAll();
    fromMenu = true;
    const items: MenuItem[] = [];
    const last = lastPlayed();
    if (last) items.push(last);
    if (modern) items.push({ label: 'Kariera', note: 'od juniora na małej skoczni do mistrza świata', run: () => careerUi.slots() });
    const mode = (label: string, note: string, calendar: CalendarDef | undefined, key: string, more?: (back: () => void) => MenuItem[]): void => {
      if (!playable(calendar)) return;
      const saved = loadSeason(store, key);
      items.push({ label, note, ...(usable(saved) ? { tag: `${saved.events.length}/${saved.calendar.length}` } : {}), run: () => modeMenu(label, calendar, key, more) });
    };
    if (cupCalendars.length > 1) items.push({ label: 'Puchar Świata', note: 'cały sezon', run: cupMenu });
    else mode('Puchar Świata', 'cały sezon: konkursy, Turniej Czterech Skoczni, loty · 1–4 graczy', cupCalendars[0], SEASON_KEY);
    mode('Turniej 4 Skoczni', 'cztery konkursy na przełomie roku, pary systemem KO · 1–4 graczy', fourHills, FOUR_HILLS_KEY);
    mode('Puchar Letni', 'osiem konkursów na igielicie · 1–4 graczy', calendarById(SUMMER_ID), SUMMER_KEY);
    mode('Loty narciarskie', 'same mamuty: puchar w lotach albo mistrzostwa świata · 1–4 graczy', calendarById(FLYING_ID), FLYING_KEY, (back) => [
      { label: 'Mistrzostwa świata w lotach', tag: '1', note: 'jedna skocznia, cztery serie', run: () => playersMenu({ note: 'cztery serie, po dwóch zostaje 30 zawodników', start: flyingWorlds }, back) },
    ]);
    mode('Puchar Drużynowy', 'cztery skoki na drużynę, 15 krajów · 1–4 graczy w jednej drużynie', calendarById(TEAM_CUP_ID), TEAM_CUP_KEY, (back) => [
      { label: 'Jeden konkurs', tag: '1', note: 'skocznia do wyboru', run: () => playersMenu({ note: 'gracie w drużynie kraju pierwszego gracza', start: teamEvent }, back) },
    ]);
    if (modern) {
      const won = loadKing(store).length;
      items.push({ label: 'Król skoczni', ...(won ? { tag: `♛ ${won}/${KING_LEVELS.length}` } : {}), note: 'w każdej rundzie odpada najsłabszy, zostaje jeden · 1–4 graczy', run: () => playersMenu({ label: 'Wybór wyzwania', note: 'sześć poziomów rywali', start: kingMenu }, () => mainMenu()) });
      items.push({ label: 'Konkurs', note: 'jeden konkurs na wybranej skoczni · 1–4 graczy', run: () => playersMenu({ note: 'pojedynczy konkurs z kwalifikacjami', start: (back) => hillMenu('Konkurs', () => startCompetition(), back) }, () => mainMenu()) });
    }
    if (modern) items.push({ label: 'Wyzwanie', note: 'jeden skok i link: znajomi skaczą w tych samych warunkach', run: () => challengeMenu(() => mainMenu()) });
    items.push({ label: 'Trening', note: 'spokojne skoki, bez rywali', run: () => trainingMenu(() => mainMenu()) });
    const profilesAt = items.length;
    items.push({ group: '\u00a0', label: 'Skoczkowie', note: 'imię, kraj, strój i poziom trudności', run: () => profilesMenu(() => mainMenu(profilesAt)) });
    items.push({ label: 'Ustawienia', note: 'dźwięk, wygląd, rywale i spis klawiszy', run: () => settingsMenu() });
    menu.show({ title: 'Menu główne', items, at });
  };
  const trainingMenu = (back: () => void): void =>
    hillMenu('Trening', () => {
      fromMenu = false;
      play.startTraining(conditionsOf({ ...sourceOf(choice), seed: randomSeed() }, true));
    }, back);
  /** a jump to be sent to friends (app/duel.ts) */
  const challengeMenu = (back: () => void): void =>
    hillMenu('Wyzwanie', () => {
      fromMenu = false;
      duel.create(conditionsOf({ ...sourceOf(choice), seed: randomSeed() }, true));
    }, back);
  /** a link was opened: who challenges, on what hill */
  const challengeOpened = (c: Challenge | 'bad'): void => {
    const about = c === 'bad' ? null : duel.describe(c);
    if (c === 'bad' || !about) {
      const sheet = (): string => textSheet('Nie da się otworzyć', ['Link jest niepełny albo pochodzi z innej wersji gry.', 'Poproś o przesłanie go jeszcze raz, w całości.']);
      return menu.show({ title: 'Wyzwanie', back: () => mainMenu(), items: [{ label: 'Menu główne', sheet, run: () => mainMenu() }] });
    }
    const sheet = (): string => textSheet(about.lines[0]!, about.lines.slice(1));
    const rivals = (): void => profilesMenu(() => challengeOpened(c));
    menu.show({
      title: about.title, back: () => mainMenu(),
      items: [
        { label: 'Przyjmuję', note: 'ta sama belka i ten sam wiatr', flag: c.country, sheet, run: () => (menu.close(), input.clearAll(), (fromMenu = false), void duel.accept(c), syncControls()) },
        { label: 'Skoczkowie', note: 'skacze ' + playerOf().name, sheet, run: rivals },
        { label: 'Menu główne', sheet, run: () => mainMenu() },
      ],
    });
  };
  /** from the pause of a training */
  const changeTraining = (): void => {
    duel.end();
    if (session.stage !== 'bar') session.restartJump(false);
    trainingMenu(() => mainMenu());
  };
  /** what leaving now costs (the pause says it) */
  const leaveNote = (): string | undefined => {
    const c = play.competition;
    if (!c || c.comp.finished) return undefined;
    return season || careerSlot !== null ? 'ten konkurs zaczniesz od nowa, reszta sezonu zostaje' : 'wyniki tego konkursu przepadną';
  };
  /** leaves whatever runs and shows the menu */
  const leaveToMenu = (): void => {
    duel.end();
    endCompetition();
    season = null;
    careerFace = undefined;
    careerSlot = null;
    play.stopReplay();
    if (session.stage !== 'bar') session.restartJump(false);
    mainMenu();
  };
  /** the last table was closed with Enter */
  const competitionClosed = (): void => {
    const watch = play.competition?.watch ?? 'all';
    endCompetition();
    if (careerSlot !== null) {
      const slot = careerSlot;
      careerSlot = null;
      careerFace = undefined;
      careerUi.hub(slot);
    } else if (season && !seasonOver(season.state)) seasonEvent(watch);
    else if (season || fromMenu) {
      season = null;
      mainMenu();
    }
  };
  $('menuBtn').addEventListener('click', () => {
    $('menuBtn').blur();
    if (!menu.open) out.askToLeave();
  });
  $('compBtn').addEventListener('click', () => {
    if (menu.open) return;
    fromMenu = false;
    if (!play.competition) startCompetition();
    else if (play.competition.view || window.confirm('Przerwać konkurs? Wyniki przepadną.')) {
      endCompetition();
      season = null;
      careerSlot = null;
    }
    $('compBtn').blur();
  });

  const out = {
    menu,
    results,
    /** the pause with the question (keys.ts) */
    askToLeave: leaveToMenu,
    leaveNote,
    changeTraining,
    challengeOpened,
    get browsing(): boolean {
      return browse !== null;
    },
    /** who talks on the radio: the head coach of the career being played, or the club's */
    get coachFace(): CoachFace | undefined {
      return careerFace;
    },
    get season(): SeasonState | null {
      return season?.state ?? null;
    },
    /** the player at the keyboard: name, country and outfit in training */
    get player(): Athlete {
      return playerOf();
    },
    browseView,
    closeBrowse,
    mainMenu,
    leaveToMenu,
    competitionClosed,
    singleCompetition,
  };
  return out;
}
