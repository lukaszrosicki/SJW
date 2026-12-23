// The screens of the career (docs/23 §9) as full pages (careerView.ts): slots, the hub with the athlete's panel, training,
// the equipment shop and the coaches. main.ts gives the competition and the tables.
import { coachPortrait, itemSvg } from './careerArt';
import { formSvg, seasonsHtml, totalsHtml } from './careerStatsPage';
import { flagSvg } from './flags';
import { planFrom, planHtml, planOf } from './seasonPlan';
import { jumperTile, POSE } from './jumperArt';
import { hillPicture } from './menuBackdrop';
import { MODEL, CLUB_BOOTS, CLUB_KITS, clubLook, colorOf, colorways, gearLook } from '../game/careerLook';
import { esc, type CareerCard, type CareerMenuHost, type CareerPage, type CareerSection, type CareerTab } from './careerView';
import {
  CAREER_LEVELS, CAREER_START, SKILL_POINTS, SKILL_POINTS_MAX, SKILL_STEP, championshipsFor, scheduleChampionships, skillFloor, skillsFrom, CHAMPIONSHIP_NAME, ITEM_TYPES, LEVEL_MULT, LICENCE, SIZE_NAME, SKILLS, SLOTS, TIERS, TOP_TIER, TRAIT_NAME, CONTRACT_MAX, NATION_QUOTA, PROMOTE_TOP, RELEGATE_FROM,
  SUMMER_CALENDAR, buy, calendarIdFor, hasSummer, championshipDue, coachMarket, dismiss, dqRisk, finishSeason, hire, innovationById, itemById, itemId, newCareer,
  nationRank, placeIn, qualifiesForChampionship, retire, salaryOf, seasonDone, seasonRank, setTier, SET_FATIGUE, startSeason, toggleInnovation, wear, whyNotBuy, wornItems,
  type CareerLevel, type CareerState, type Coach, type EquipmentSlot, type Item, type SkillId, type StaffRole, type Trait,
} from '../sim/career';
import { COUNTRY_NAME, LEVEL_NAME, PRESET_STRENGTH, countryName, cupStandings, validateCalendar, withSummer, type Athlete, type CalendarDef, type Preset } from '../sim/competition';
import { calendarById, type hillInfos } from '../game/calendars';
import { EVENT_SHORT, SKILL_NAME, hallOfFameViews, money as cash, seasonSummaryView } from '../game/careerGame';
import { careerStats } from '../game/careerStats';
import { gearMetres } from '../game/gearPreview';
import { careerSlots, clearCareer, readSlot, saveCareer } from '../game/careerStore';
import { allClassifications, type ResultsView } from '../game/results';
import type { KeyValueStore } from '../game/session';

export interface CareerHost {
  menu: CareerMenuHost;
  store: KeyValueStore | null;
  infos: ReturnType<typeof hillInfos>;
  /** the profiles a new career can take */
  athletes(): Athlete[];
  seed(): number;
  /** tables, then `done` */
  show(views: ResultsView[], done: () => void): void;
  /** play the next competition or championship of the career */
  play(slot: number, career: CareerState): void;
  /** the next one without the player: suspended or not qualified */
  skip(slot: number, career: CareerState): void;
  /** the hill the shop measures the equipment on: the next one of the career; null = none */
  testHill(career: CareerState): (Parameters<typeof gearMetres>[2] & { name: string; k: number }) | null;
  countryOf(hillId: string): string | undefined;
  back(): void;
}

const PRESET_NAME: Record<Preset, string> = { easy: 'łatwy', medium: 'średni', hard: 'trudny' };
const PRESETS: readonly Preset[] = ['easy', 'medium', 'hard'];
const SLOT_NAME: Record<EquipmentSlot, string> = { skis: 'Narty', suit: 'Kombinezon', helmet: 'Kask', boots: 'Buty' };
const TRAIT_TEXT: Record<Trait, string> = {
  mentor: 'Prowadził wielu juniorów. Zawodnik do 24 lat trenuje u niego o połowę szybciej, potem zostaje zwykły efekt poziomu trenera.',
  technician: 'Rozkłada skok na klatki. Wybicie i lądowanie rosną o 30% szybciej, kosztem rozbiegu i kondycji (15% wolniej).',
  physio: 'Siłownia, dieta i sen. Rozbieg i kondycja rosną o 30% szybciej, a spadek formy z wiekiem jest o 40% wolniejszy.',
  innovator: 'Szuka przewagi w sprzęcie. Co 4 konkursy proponuje innowację: realny zysk i ryzyko dyskwalifikacji. Tylko w Pucharze Świata.',
  longevity: 'Gra na lata. Po 3 sezonach razem opóźnia starzenie o 3 lata, a jako główny pozwala skakać do 45 lat. Przed 25. rokiem trening 10% słabszy.',
};
const cycle = <T>(list: readonly T[], at: T, dir: 1 | -1): T => list[(list.indexOf(at) + dir + list.length) % list.length] as T;
const percent = (v: number): string => `${Math.round(v * 100)}%`;

const text = (title: string, note = ''): string => `<span class="cv-text"><b>${esc(title)}</b>${note ? `<small>${esc(note)}</small>` : ''}</span>`;
const arrows = (inner: string): string => `<span class="cv-arrows"><i data-side="-1">‹</i>${inner}<i data-side="1">›</i></span>`;
const bar = (label: string, value: number, shown: string, cls = ''): string =>
  `<div class="cv-bar ${cls}"><span>${esc(label)}</span><i><u style="width:${Math.max(0, Math.min(100, value))}%"></u></i><b>${esc(shown)}</b></div>`;
const pips = (n: number, color = '#c25e0a'): string =>
  `<span class="cv-pips">${[1, 2, 3, 4, 5].map((i) => `<i${i <= n ? ` style="background:${color}"` : ''}></i>`).join('')}</span>`;
const figure = (c: CareerState, pose?: number, over?: { item: Item; color: string }): string => {
  const others = wornItems(c).filter((x) => x.type.slot !== over?.item.type.slot);
  const set = setTier(over ? [...others, over.item] : others);
  return jumperTile(gearLook(c, over).look, pose).replace(/<\/div>$/, () => (set ? `<span class="cv-set">komplet T${set}</span></div>` : '</div>'));
};
/** docs/23 §6: what a full set of one tier adds */
const SET_TEXT = `Komplet to cztery rzeczy ze sklepu: najsłabsze z nich działają wtedy o pół poziomu lepiej, a konkurs męczy o ${Math.round((1 - SET_FATIGUE) * 100)}% mniej.`;
const clubColor = (c: CareerState, slot: EquipmentSlot): string => (slot === 'boots' ? CLUB_BOOTS : clubLook(c)[slot]);
const LOCK = '<svg class="cv-lock" viewBox="0 0 20 20" aria-hidden="true"><path d="M6 9V6a4 4 0 0 1 8 0v3h2v9H4V9zm2 0h4V6a2 2 0 0 0-4 0z"/></svg>';

const skillBars = (c: CareerState): string =>
  SKILLS.map((s) => bar(SKILL_NAME[s], c.skills[s], c.skills[s].toFixed(0), s === c.plan.main ? 'main' : s === c.plan.second ? 'second' : '')).join('');

/** the athlete's panel: look, skills, form, equipment and staff */
function panel(c: CareerState): string {
  const gear = SLOTS.map((slot) => {
    const item = wornItems(c).find((x) => x.type.slot === slot);
    return `<span>${itemSvg(slot, item ? colorOf(c, item) : clubColor(c, slot))}${item ? `T${item.tier}` : 'klubowe'}</span>`;
  }).join('');
  const staff = (['head', 'assistant'] as const).map((role) => {
    const x = c.staff[role];
    const name = role === 'head' ? 'Trener' : 'Asystent';
    if (!x) return `<div class="cv-coach">${name}: brak</div>`;
    return `<div class="cv-coach">${coachPortrait(x.coach.name + x.coach.country, x.coach.trait)}<span>${name}: <b>${esc(x.coach.name)}</b><br>${esc(TRAIT_NAME[x.coach.trait])}</span></div>`;
  }).join('');
  return figure(c)
    + `<div class="cv-name">${flagSvg(c.player.country)} ${esc(c.player.name)}</div><div class="cv-sub">${c.age} lat · ${esc(LEVEL_NAME[c.level])}</div>`
    + `<h3>Umiejętności</h3>${skillBars(c)}${bar('Zmęczenie', c.fatigue * 100, percent(c.fatigue), 'tired')}`
    + `<h3>Sprzęt</h3><div class="cv-slots">${gear}</div><h3>Sztab</h3>${staff}`;
}

const chips = (c: CareerState): [string, string][] => {
  const out: [string, string][] = [['Liga', LEVEL_NAME[c.level]], ['Sezon', String(c.seasonYear)]];
  const preset = PRESETS.find((p) => PRESET_STRENGTH[p] === c.strength);
  if (preset) out.push(['Poziom', PRESET_NAME[preset]]);
  if (c.season?.events.length) out.push(['Miejsce', `${seasonRank(c.season).rank}.`]);
  return out;
};

/** the competitions of the season: the places so far and the next one */
function seasonStrip(c: CareerState): string {
  const s = c.season;
  if (!s) return '';
  const events = (after: number): string => c.schedule.filter((e) => e.after === after).map((e) => {
    const r = c.events.find((x) => x.year === c.seasonYear && x.kind === e.kind && x.size === e.size);
    const cls = r && r.place > 0 && r.place <= 3 ? `p${r.place}` : r ? '' : championshipDue(c) === e ? 'next' : '';
    return `<i class="event ${cls}" title="${esc(`${CHAMPIONSHIP_NAME[e.kind]}: ${SIZE_NAME[e.size]}, ${e.name}`)}">${r ? (r.place ? r.place : '–') : EVENT_SHORT[e.kind].slice(0, 3)}</i>`;
  }).join('');
  const due = championshipDue(c);
  const cells = s.calendar.map((e, i) => {
    const result = s.events[i];
    const place = result ? placeIn(result) : null;
    const cls = !result ? (i === s.events.length && !due ? 'next' : '') : place === null ? '' : place <= 3 ? `p${place}` : place <= 30 ? 'top' : '';
    return `${events(i)}<i class="${cls}" title="${esc(e.name)} K${e.k}">${result ? place ?? '–' : i + 1}</i>`;
  });
  return `<div class="cv-season">${cells.join('')}${events(s.calendar.length)}</div>`;
}

/** what the season is about: the place needed, the place held, the championships ahead */
function goal(c: CareerState): string {
  const s = c.season;
  const up = PROMOTE_TOP[c.level];
  const down = RELEGATE_FROM[c.level];
  const next = CAREER_LEVELS[CAREER_LEVELS.indexOf(c.level) + 1];
  const rows: string[] = [];
  const rank = s?.events.length ? seasonRank(s) : null;
  if (up !== null) {
    const line = s && rank ? cupStandings(s)[up - 1] : undefined;
    const gap = line && rank ? line.points - rank.points : 0;
    const state = !rank ? '' : rank.rank <= up ? `<b class="good">Teraz ${rank.rank}. — awansujesz</b>` : `<b>Teraz ${rank.rank}.${gap > 0 ? `, brakuje ${gap} pkt` : ''}</b>`;
    rows.push(`<span>Cel sezonu: <b>miejsce 1–${up}</b>${next ? ` daje awans: ${esc(LEVEL_NAME[next])}` : ''}</span>${state}`);
  } else {
    rows.push(`<span>Cel sezonu: <b>Kryształowa Kula</b></span>${rank ? `<b>Teraz ${rank.rank}. (${rank.points} pkt)</b>` : ''}`);
  }
  if (down !== null && rank && rank.rank > down - 15) rows.push(`<span class="${rank.rank >= down ? 'bad' : ''}">Spadek od ${down}. miejsca</span>`);
  const ahead = c.schedule.filter((e) => !c.events.some((r) => r.year === c.seasonYear && r.kind === e.kind && r.size === e.size));
  const at = s?.events.length ? nationRank(c) : null;
  for (const kind of new Set(ahead.map((e) => e.kind))) {
    const list = ahead.filter((e) => e.kind === kind);
    const left = list[0]!.after - (s?.events.length ?? 0);
    const squad = at === null ? '' : at <= NATION_QUOTA ? `<b class="good">jesteś w kadrze (${at}. w kraju)</b>` : `<b>${at}. w kraju, jadą ${NATION_QUOTA} najlepsi</b>`;
    rows.push(`<span>${esc(CHAMPIONSHIP_NAME[kind])}: ${esc([...new Set(list.map((e) => e.name))].join(', '))}, ${left > 0 ? `za ${left} konk.` : 'teraz'}</span>${squad}`);
  }
  return `<div class="cv-goal">${rows.map((r) => `<div>${r}</div>`).join('')}</div>`;
}

export function createCareerMenu(host: CareerHost): { slots(): void; hub(slot: number): void } {
  const { menu, store } = host;
  const show = (page: CareerPage): void => menu.showPage({ ...page, beta: 'kariera wymaga jeszcze testów i balansu' });

  const slots = (): void => {
    const cards: CareerCard[] = careerSlots().map((slot) => {
      const x = readSlot(store, slot);
      if (x.state === 'empty') return { cls: 'hero', html: text(`Slot ${slot}`, 'pusty: zacznij nową karierę') + '<span class="cv-go">Nowa</span>', run: () => newScreen(slot) };
      if (x.state === 'broken') {
        return {
          cls: 'hero off', html: text(`Slot ${slot}: nieczytelny zapis`, 'uszkodzony albo z nowszej wersji gry'),
          run: () => {
            if (!window.confirm('Usunąć ten zapis?')) return;
            clearCareer(store, slot);
            slots();
          },
        };
      }
      const c = x.career;
      return {
        cls: 'hero',
        html: figure(c)
          + text(c.player.name, `${LEVEL_NAME[c.level]} · ${c.seasonYear} · ${c.age} lat · zwycięstwa ${c.records.wins}${c.retired ? ' · zakończona' : ''}`)
          + '<span class="cv-go">Graj</span>',
        run: () => hub(slot),
      };
    });
    show({ key: 'slots', title: 'Kariera', sections: [{ cards }], back: host.back });
  };

  const NATIONS = Object.keys(COUNTRY_NAME);
  interface Draft { name: string; country: string; club: number; preset: Preset; short: boolean; level: CareerLevel; summer: boolean; points: Record<SkillId, number> }
  /** a new athlete: a name, a country and a plain club kit; everything better comes from the shop */
  const newScreen = (slot: number, draft?: Draft, at = 0): void => {
    const first = host.athletes()[0];
    const o: Draft = draft ?? { name: first && !/^gracz\b/i.test(first.name) ? first.name : '', country: first?.country ?? 'POL', club: 0, preset: 'medium', short: false, level: 'jun', summer: true, points: { inrun: 10, takeoff: 10, flight: 10, landing: 10, stamina: 10 } };
    const who = (): Athlete => ({ name: o.name.trim() || 'Junior', country: o.country });
    const set = (patch: Partial<Draft>, i: number): void => newScreen(slot, { ...o, ...patch }, i);
    const row = (title: string, note: string, side: (d: 1 | -1) => void, before = ''): CareerCard =>
      ({ html: before + text(title, note) + arrows(''), side, run: () => side(1) });
    const nations = NATIONS.includes(o.country) ? NATIONS : [o.country, ...NATIONS];
    const club = CLUB_KITS[o.club]!;
    const start = CAREER_START[o.level];
    const floor = skillFloor(o.level);
    const left = SKILL_POINTS - SKILLS.reduce((a, s) => a + o.points[s], 0);
    const give = (s: SkillId, d: 1 | -1, i: number): void => {
      const v = o.points[s] + d * SKILL_STEP;
      if (v < 0 || v > SKILL_POINTS_MAX || (d > 0 && left < SKILL_STEP)) return;
      set({ points: { ...o.points, [s]: v } }, i);
    };
    const skill = (s: SkillId, i: number): CareerCard => ({
      html: `<span class="cv-skill"><b>${esc(SKILL_NAME[s])}</b><b>${floor + o.points[s]}</b><u><i style="width:${floor + o.points[s]}%"></i><i style="left:${floor}%;width:${o.points[s]}%"></i></u></span>` + arrows(''),
      side: (d) => give(s, d, i), run: () => give(s, 1, i),
    });
    const go = (): void => {
      saveCareer(store, slot, newCareer({
        seed: host.seed(), strength: PRESET_STRENGTH[o.preset], player: who(), shortWorldCup: o.short, club: o.club, level: o.level, summerCup: o.summer, skills: skillsFrom(o.level, o.points),
      }));
      hub(slot);
    };
    show({
      key: 'new',
      title: 'Nowa kariera',
      back: slots,
      at,
      panel: `${figure({ ...newCareer({ seed: 0, strength: 100, player: who() }), club: o.club }, POSE.inrun)}`
        + `<h3>Na start</h3><p>${start.age} lat, ${esc(LEVEL_NAME[o.level])}, stroje klubowe i ${cash(start.money)}.</p><p>${o.level === 'jun' ? 'Lepszy sprzęt i kolory kupisz w sklepie za nagrody z konkursów.' : 'Za te pieniądze od razu skompletujesz sprzęt w sklepie.'}</p>`,
      sections: [
        {
          title: 'Zawodnik',
          cards: [
            { cls: 'field', html: '<span class="cv-text"><b>Imię i nazwisko</b></span>', input: { value: o.name, max: 24, set: (v) => (o.name = v) }, run: () => set({}, 1) },
            row(countryName(o.country), 'kraj', (d) => set({ country: cycle(nations, o.country, d) }, 1), flagSvg(o.country)),
            row(`Strój klubu: ${club.name}`, 'jednolity kolor na początek', (d) => set({ club: (o.club + d + CLUB_KITS.length) % CLUB_KITS.length }, 2), itemSvg('suit', club.look.suit)),
          ],
        },
        {
          title: 'Od której ligi zaczynasz', columns: 4,
          cards: CAREER_LEVELS.map((l, i): CareerCard => ({
            cls: l === o.level ? 'league current' : 'league', html: text(LEVEL_NAME[l], `${CAREER_START[l].age} lat · umiejętności ok. ${CAREER_START[l].skill}`), run: () => set({ level: l }, 3 + i),
          })),
        },
        {
          title: 'Umiejętności',
          intro: `<span class="cv-points">${left ? `Do rozdania: <b>${left}</b>` : 'Punkty rozdane. ← zabiera punkty, → dodaje.'}</span>`,
          columns: 2,
          cards: SKILLS.map((s, i) => skill(s, 7 + i)),
        },
        {
          title: 'Rozgrywka', columns: 3,
          cards: [
            row(`Poziom: ${PRESET_NAME[o.preset]}`, 'na całą karierę, potem bez zmian', (d) => set({ preset: cycle(PRESETS, o.preset, d) }, 12)),
            row(`Puchar Świata: ${o.short ? '20' : '30'} konkursów`, 'długość najwyższej ligi', () => set({ short: !o.short }, 13)),
            row(`Puchar Letni: ${o.summer ? 'tak' : 'nie'}`, 'cztery konkursy na igielicie przed PŚ', () => set({ summer: !o.summer }, 14)),
          ],
        },
        { cards: [{ cls: 'hero', html: text('Zaczynam karierę', left ? `${left} punktów bez przydziału rozdzielimy równo` : LEVEL_NAME[o.level]) + '<span class="cv-go">Start</span>', run: go }] },
      ],
    });
  };

  const load = (slot: number): CareerState | null => {
    const x = readSlot(store, slot);
    return x.state === 'career' ? x.career : null;
  };
  /** save, then draw the screen again */
  const put = (slot: number, c: CareerState, then: () => void): void => {
    saveCareer(store, slot, c);
    then();
  };

  type Tab = 'hub' | 'season' | 'training' | 'shop' | 'staff' | 'stats';
  const tabsOf = (slot: number, c: CareerState, current: Tab): CareerTab[] => {
    const open: Record<Tab, () => void> = { hub: () => hub(slot), season: () => seasonPage(slot), training: () => training(slot), shop: () => shop(slot), staff: () => staff(slot), stats: () => stats(slot) };
    const names: [Tab, string][] = [['hub', 'Przegląd'], ['season', 'Sezon'], ['training', 'Trening'], ['shop', 'Sklep'], ['staff', 'Trenerzy'], ['stats', 'Statystyki']];
    const g = guide();
    return names.filter(([id]) => !c.retired || id === 'hub' || id === 'stats').map(([id, label]) => ({
      label, current: id === current, run: open[id], dot: !c.retired && !g.off && (id === 'training' || id === 'shop' || id === 'staff') && !g[id],
    }));
  };
  /** the head of every page of a career */
  const frame = (slot: number, c: CareerState, tab: Tab): Pick<CareerPage, 'title' | 'chips' | 'money' | 'tabs'> =>
    ({ title: c.player.name, chips: chips(c), money: cash(c.money), tabs: tabsOf(slot, c, tab) });

  // ---- the first steps: which pages the player has seen (kept in the browser), and what the coach says there ----
  const GUIDE_KEY = 'sj2027.guide';
  interface Guide { training?: boolean; shop?: boolean; staff?: boolean; off?: boolean }
  const guide = (): Guide => {
    try {
      return (JSON.parse(store?.getItem(GUIDE_KEY) ?? '{}') as Guide | null) ?? {};
    } catch {
      return {};
    }
  };
  const learned = (patch: Guide): void => {
    try {
      store?.setItem(GUIDE_KEY, JSON.stringify({ ...guide(), ...patch }));
    } catch {
      /* no storage: the hints stay */
    }
  };
  const says = (c: CareerState, line: string): string => {
    const x = c.staff.head?.coach;
    return `${coachPortrait(x ? x.name + x.country : 'trener klubowy', x?.trait ?? 'mentor')}<p><small>${esc(x ? x.name : 'Trener klubowy')}</small>${esc(line)}</p>`;
  };
  /** the first visit of a page: what it is for */
  const intro = (c: CareerState, page: 'training' | 'shop' | 'staff', line: string): string | undefined => {
    const g = guide();
    if (g.off || g[page]) return undefined;
    learned({ [page]: true });
    return says(c, line);
  };
  /** the best thing in the shop the money is enough for: the biggest gain per slot that is not worn yet */
  const affordable = (c: CareerState): Item | null => {
    const worn = wornItems(c);
    const better = ITEM_TYPES.flatMap((t) => TIERS.map((tier) => itemById(itemId(t.id, tier))!))
      .filter((i) => !whyNotBuy(c, i.id) && i.tier > (worn.find((x) => x.type.slot === i.type.slot)?.tier ?? 0));
    const gain = (i: Item): number => Object.values(i.type.gives).reduce((x, y) => x + y, 0) * (i.tier - (worn.find((x) => x.type.slot === i.type.slot)?.tier ?? 0));
    return better.sort((x, y) => gain(y) - gain(x))[0] ?? null;
  };
  /** one line for the present state of the career */
  const advice = (c: CareerState): string => {
    const buyable = affordable(c);
    if (c.suspended) return 'Druga dyskwalifikacja, więc ten konkurs oglądamy z trybun. Wyłącz ryzykowne innowacje.';
    if (c.fatigue > 0.6) return 'Jesteś zmęczony i skoki będą krótsze. Kondycja w treningu i komplet sprzętu pomagają szybciej wypocząć.';
    if (buyable) return `Stać Cię na nowy sprzęt: ${SLOT_NAME[buyable.type.slot].toLowerCase()} ${MODEL[buyable.type.slot][buyable.tier]} za ${cash(buyable.price)}. Na skoczni to dodatkowe metry.`;
    if (!c.staff.head && c.money >= 500) return 'Z trenerem umiejętności rosną szybciej. Zajrzyj do zakładki Trenerzy.';
    const weak = [...SKILLS].sort((x, y) => c.skills[x] - c.skills[y])[0]!;
    if (c.skills.landing < 45) return 'Sędziowie odejmują punkty za słaby telemark. Popracuj nad lądowaniem, a noty wzrosną.';
    return `Najsłabiej wygląda: ${SKILL_NAME[weak].toLowerCase()}. Możesz ustawić to jako cel treningu.`;
  };

  const hero = (hill: string | null, title: string, note: string, go: string, run: () => void, flag = true): CareerCard =>
    ({ cls: hill ? 'hero next' : 'hero', html: (hill ? hillPicture(hill) : '') + `<span class="cv-text"><b>${hill && flag ? flagSvg(host.countryOf(hill)) : ''}${esc(title)}</b><small>${esc(note)}</small><span class="cv-go">${esc(go)}</span></span>`, run });

  /** the calendar the next season will have: the summer cup goes before the World Cup */
  const calendarOf = (c: CareerState): { calendar: CalendarDef | undefined; summer: boolean } => {
    const cup = calendarById(calendarIdFor(c));
    const summer = hasSummer(c) ? calendarById(SUMMER_CALENDAR) : undefined;
    return { calendar: cup && summer ? withSummer(cup, summer) : cup, summer: !!summer };
  };

  /** what the season holds, in the order it is held */
  const seasonPage = (slot: number): void => {
    const c = load(slot)!;
    const { calendar } = calendarOf(c);
    const schedule = c.season ? c.schedule : calendar ? scheduleChampionships(c.seasonYear, calendar, host.infos, championshipsFor(c)) : [];
    const events = schedule.map((e) => ({ ...e, result: c.events.find((x) => x.year === c.seasonYear && x.kind === e.kind && x.size === e.size) }));
    const plan = c.season ? planOf(c.season) : calendar ? planFrom(calendar, host.infos) : null;
    show({
      key: 'season', reading: true, ...frame(slot, c, 'season'), back: () => hub(slot),
      sections: [
        { title: `Sezon ${c.seasonYear}`, intro: plan ? planHtml({ ...plan, events }, host.countryOf) : '', cards: [] },
        { cards: [{ cls: 'small', html: 'Wróć', run: () => hub(slot) }] },
      ],
    });
  };

  const mainStep = (slot: number, c: CareerState): CareerCard => {
    if (!c.season) {
      const { calendar, summer } = calendarOf(c);
      const first = calendar?.events[0]?.hill ?? null;
      const start = first ? host.infos.get(first) : undefined;
      return hero(start ? first : null, `Sezon ${c.seasonYear}`, calendar ? `${summer ? 'Puchar Letni, ' : ''}${calendar.name} · ${calendar.events.length} konkursów${start ? ` · na początek ${start.name} K${start.k}` : ''}` : 'brak kalendarza', 'Zacznij', () => {
        if (!calendar || validateCalendar(calendar, host.infos).length) {
          window.alert('Brak skoczni z kalendarza tego poziomu.');
          return;
        }
        put(slot, startSeason(c, calendar, host.infos), () => hub(slot));
      }, false);
    }
    if (seasonDone(c)) {
      return hero(null, 'Koniec sezonu', 'klasyfikacja, awans, obóz treningowy', 'Podsumuj', () => {
        const { career, record } = finishSeason(c);
        saveCareer(store, slot, career);
        host.show([seasonSummaryView(c, career, record)], () => hub(slot));
      });
    }
    const risk = (major: boolean): string => (dqRisk(c, major) > 0 ? ` · ryzyko dyskwalifikacji ${percent(dqRisk(c, major))}` : '');
    const e = championshipDue(c);
    if (e) {
      const starts = qualifiesForChampionship(c) && !c.suspended;
      return hero(e.hill, `${CHAMPIONSHIP_NAME[e.kind]}: ${e.name}`,
        `${SIZE_NAME[e.size]} · K${e.k} · ${starts ? `startujesz${risk(true)}` : 'poza kadrą (czołowa czwórka kraju): symulacja'}`,
        starts ? 'Skacz' : 'Symuluj', () => (starts ? host.play(slot, c) : host.skip(slot, c)));
    }
    const next = c.season.calendar[c.season.events.length]!;
    return hero(next.hill, next.name,
      `konkurs ${c.season.events.length + 1}/${c.season.calendar.length} · K${next.k} · ${c.suspended ? 'zawieszenie: symulacja bez Ciebie' : `HS${next.hs}${risk(false)}`}`,
      c.suspended ? 'Symuluj' : 'Skacz', () => (c.suspended ? host.skip(slot, c) : host.play(slot, c)));
  };

  const hub = (slot: number, at = 0): void => {
    const c = load(slot);
    if (!c) {
      slots();
      return;
    }
    const season = c.season;
    const sections: CareerSection[] = [];
    const g = guide();
    // the first season: a list of first steps, each leads to its page and gets a tick
    const steps: [boolean, string, string, () => void][] = [
      [!!g.training, 'Ustaw trening', 'która umiejętność ma rosnąć', () => training(slot)],
      [c.equipment.owned.length > 0, 'Kup pierwszy sprzęt', `masz ${cash(c.money)}`, () => shop(slot)],
      [!!c.staff.head || !!g.staff, 'Poznaj trenerów', 'przyspieszają trening', () => staff(slot)],
      [!!season?.events.length, 'Pierwszy konkurs', 'żółty przycisk niżej', () => hub(slot, 5)],
    ];
    const guided = !c.retired && !g.off && !c.history.length && steps.some(([done]) => !done);
    if (guided) {
      sections.push({
        title: 'Pierwsze kroki', columns: 5, cls: 'cv-steps',
        cards: [
          ...steps.map(([done, label, note, run]): CareerCard => ({ cls: done ? 'step done' : 'step', html: `<i>${done ? '✓' : ''}</i>${text(label, note)}`, run })),
          { cls: 'step hide', html: text('Ukryj', 'znam grę'), run: () => (learned({ off: true }), hub(slot)) },
        ],
      });
    }
    if (!c.retired) {
      const next = [mainStep(slot, c)];
      for (const a of c.innovations) {
        const i = innovationById(a.id);
        if (!i) continue;
        const flip = (): void => put(slot, toggleInnovation(c, a.id, !a.on), () => hub(slot, 1));
        next.push({
          html: text(`Innowacja: ${i.name} (${a.on ? 'włączona' : 'wyłączona'})`, `jeszcze ${a.left} konk. · ryzyko ${percent(i.risk)}, na mistrzostwach ×2`) + arrows(''),
          side: flip, run: flip,
        });
      }
      sections.push({ cards: next });
      sections.push({ title: 'Sezon', intro: goal(c) + seasonStrip(c), cards: [] });
    }
    const more: CareerCard[] = [];
    if (season?.events.length) more.push({ cls: 'small', html: 'Klasyfikacje', run: () => host.show(allClassifications(season, 'Kariera'), () => hub(slot)) });
    if (!c.retired) {
      more.push({
        cls: 'small', html: 'Zakończ karierę',
        run: () => {
          if (window.confirm('Zakończyć karierę? Tego nie da się cofnąć.')) put(slot, retire(c), () => hub(slot));
        },
      });
    }
    more.push({
      cls: 'small', html: 'Usuń karierę',
      run: () => {
        if (!window.confirm(`Usunąć zapis kariery ${c.player.name}?`)) return;
        clearCareer(store, slot);
        slots();
      },
    });
    sections.push({ columns: more.length, cards: more });
    show({
      key: 'hub', ...frame(slot, c, 'hub'), panel: panel(c), sections, back: slots,
      at: at || (guided ? Math.max(0, steps.findIndex(([done]) => !done)) : 0),
      coach: c.retired ? undefined : says(c, guided && !season ? 'Witaj w klubie. Pokażę Ci, od czego zacząć. Zrób po kolei cztery kroki poniżej.' : advice(c)),
    });
  };

  /** what the athlete has done: totals, the form of the season, a row per season */
  const stats = (slot: number): void => {
    const c = load(slot)!;
    const s = careerStats(c);
    const sections: CareerSection[] = [{ title: 'Dorobek', intro: totalsHtml(s), cards: [] }];
    if (c.season && s.form.length) sections.push({ title: `Miejsca w sezonie ${c.seasonYear}`, intro: formSvg(s.form, c.season.calendar.length), cards: [] });
    if (s.seasons.length) sections.push({ title: 'Sezony', intro: seasonsHtml(s), cards: [] });
    const more: CareerCard[] = [];
    const season = c.season;
    const again = (): void => stats(slot);
    if (season?.events.length) more.push({ cls: 'small', html: 'Klasyfikacje sezonu', run: () => host.show(allClassifications(season, 'Kariera'), again) });
    if (c.events.length) more.push({ cls: 'small', html: 'Mistrzostwa', run: () => host.show(hallOfFameViews(c).slice(-1), again) });
    more.push({ cls: 'small', html: 'Wróć', run: () => hub(slot) });
    sections.push({ columns: more.length, cards: more });
    show({ key: 'stats', reading: true, ...frame(slot, c, 'stats'), panel: panel(c), sections, back: () => hub(slot), at: more.length - 1 });
  };

  const training = (slot: number, at = 0): void => {
    const c = load(slot)!;
    const goal = (label: string, key: 'main' | 'second', i: number): CareerCard => {
      const step = (dir: 1 | -1): void => put(slot, { ...c, plan: { ...c.plan, [key]: cycle<SkillId>(SKILLS, c.plan[key], dir) } }, () => training(slot, i));
      return { html: text(SKILL_NAME[c.plan[key]], label) + arrows(''), side: step, run: () => step(1) };
    };
    const coach = intro(c, 'training', 'Tu wybierasz, co ćwiczymy. Na początek polecam lot i wybicie: od nich zależy odległość. Lądowanie podnosi noty sędziów.');
    show({
      key: 'training', ...frame(slot, c, 'training'), coach, panel: panel(c), at, back: () => hub(slot),
      sections: [
        { title: 'Plan na sezon', columns: 2, cards: [goal('cel główny · 50% treningu', 'main', 0), goal('cel poboczny · 30% treningu', 'second', 1)] },
        {
          title: 'Jak to działa', cards: [],
          intro: 'Punkty treningu wpadają po każdym konkursie i na obozie między sezonami. Pomarańczowy pasek to cel główny, zielony poboczny, '
            + 'pozostałe trzy umiejętności dzielą resztę (20%). Im wyższa umiejętność, tym droższy kolejny punkt. Po 31. roku życia forma zaczyna spadać.',
        },
      ],
    });
  };

  /** the shop (as in Skoki 2002): the athlete trying the chosen model on, a grid of models by tier, the categories below */
  let category: EquipmentSlot = 'skis';
  const shop = (slot: number, at?: number): void => {
    const c = load(slot)!;
    const type = ITEM_TYPES.find((t) => t.slot === category)!;
    const wornNow = wornItems(c).find((x) => x.type.slot === category);
    const tabs: CareerCard[] = SLOTS.map((s) => {
      const worn = wornItems(c).find((x) => x.type.slot === s);
      const go = (): void => {
        category = s;
        shop(slot);
      };
      return { cls: s === category ? 'tab current' : 'tab', html: itemSvg(s, worn ? colorOf(c, worn) : clubColor(c, s)) + `<span>${SLOT_NAME[s]}</span>`, run: go };
    });
    const wornSet = setTier(wornItems(c));
    const worn4 = wornSet ? `Masz komplet T${wornSet}.` : `Na sobie: ${SLOTS.map((x) => { const i = wornItems(c).find((y) => y.type.slot === x); return i ? `T${i.tier}` : 'klubowe'; }).join(' · ')}.`;
    const hill = host.testHill(c);
    const metresNow = hill ? gearMetres(c, null, hill) : 0;
    const cells: CareerCard[] = [];
    const shelves: string[] = [];
    let wornAt = 0;
    // a row per tier: the model of the tier in its colourways
    for (const tier of TIERS) {
      const ways = colorways(category, tier);
      const model = itemById(itemId(type.id, tier))!;
      const gain = hill ? gearMetres(c, model, hill) - metresNow : 0;
      const metres = `${gain > 0 ? '+' : gain < 0 ? '−' : '±'}${Math.abs(gain).toFixed(1)} m`;
      const league = CAREER_LEVELS.find((l) => LICENCE[l] >= tier)!;
      const locked = tier > LICENCE[c.level];
      const mine = c.equipment.owned.includes(model.id);
      shelves.push(`<b>${esc(MODEL[category][tier])} <i>T${tier}</i></b>`
        + `<small>${locked ? `od ligi: ${esc(LEVEL_NAME[league])}` : mine ? (wornNow?.id === model.id ? 'na sobie' : 'kupione') : `<u class="${c.money < model.price ? 'poor' : ''}">${cash(model.price)}</u>`}${hill ? ` · <em class="${gain > 0.2 ? 'up' : gain < -0.2 ? 'down' : ''}">${metres}</em>` : ''}</small>`);
      for (const color of ways) {
        const item = model;
        const owned = c.equipment.owned.includes(item.id);
        const worn = wornNow?.id === item.id && colorOf(c, wornNow) === color;
        const why = whyNotBuy(c, item.id);
        const name = `${type.name} ${MODEL[category][tier]}`;
        const index = SLOTS.length + cells.length;
        if (worn) wornAt = cells.length;
        const state = worn ? 'Masz to na sobie' : locked ? `Zablokowane. Dostępne od: ${LEVEL_NAME[league]}`
          : owned ? 'Kupione. Enter lub klik zakłada' : why === 'money' ? `Brakuje ${cash(item.price - c.money)}` : 'Enter lub klik kupuje';
        const effects = SKILLS.filter((s) => type.gives[s] || wornNow?.type.gives[s]).map((s) => {
          const next = ((type.gives[s] ?? 0) * tier) / TOP_TIER;
          const diff = Math.round((next - (wornNow ? ((wornNow.type.gives[s] ?? 0) * wornNow.tier) / TOP_TIER : 0)) * 100);
          return bar(SKILL_NAME[s], next * 100, diff ? `${diff > 0 ? '+' : ''}${diff}` : '=', diff < 0 ? 'tired' : 'gain');
        }).join('');
        cells.push({
          cls: `cell${worn ? ' worn' : owned ? ' owned' : ''}${locked ? ' locked' : why === 'money' ? ' poor' : ''}`,
          html: itemSvg(type.id, color) + (locked ? LOCK : ''),
          detail: figure(c, category === 'boots' ? POSE.inrun : POSE.flight, { item, color })
            + `<h3 class="cv-title">${esc(name)}</h3><div class="cv-price"><span>${owned ? 'Twoje' : 'Cena'}</span><b>${owned ? 'kupione' : cash(item.price)}</b></div>`
            + (hill ? `<div class="cv-gain ${gain > 0.2 ? 'up' : gain < -0.2 ? 'down' : ''}"><b>${metres}</b><small>${esc(hill.name)} K${hill.k}, wobec tego, co masz na sobie</small></div>` : '')
            + `${effects}<div class="cv-state">${esc(state)}</div>`,
          run: () => {
            if (locked) return;
            if (owned) put(slot, wear(c, item.id, color), () => shop(slot, index));
            else if (!why && window.confirm(`Kupić: ${name} za ${cash(item.price)}?`)) put(slot, buy(c, item.id, color), () => shop(slot, index));
          },
        });
      }
    }
    const coach = intro(c, 'shop', 'Wybierz rzecz, a zobaczysz ją na skoczku i dowiesz się, ile metrów daje. Lepsze modele odblokujesz w wyższych ligach.');
    show({
      key: `shop-${category}`, ...frame(slot, c, 'shop'), coach,
      detailFirst: true, at: at ?? SLOTS.length + wornAt, back: () => hub(slot),
      sections: [
        { title: 'Co kupujemy?', cls: 'cv-tabs', columns: SLOTS.length, cards: tabs },
        { title: `${SLOT_NAME[category]}: ${type.note}`, intro: `<b>${worn4}</b> ${SET_TEXT}`, cls: 'cv-shelf', columns: colorways(category, 1).length, cards: cells, rows: shelves },
      ],
    });
  };

  const coachDetail = (coach: Coach, extra: string): string =>
    `${coachPortrait(coach.name + coach.country, coach.trait)}<h3 class="cv-title">${esc(coach.name)}</h3>`
    + `<div class="cv-sub">${flagSvg(coach.country)} ${esc(coach.country)} · ${esc(TRAIT_NAME[coach.trait])}</div><p>${esc(TRAIT_TEXT[coach.trait])}</p>`
    + `<h3>Poziom ${coach.level}</h3>${pips(coach.level)}<p>Trening ×${(LEVEL_MULT[coach.level - 1] as number).toFixed(2)}. `
    + `Jako asystent daje połowę efektu za połowę pensji.</p><p>${esc(extra)}</p>`;
  const coachHtml = (coach: Coach, title: string, note: string): string =>
    coachPortrait(coach.name + coach.country, coach.trait) + `<span class="cv-text"><b>${esc(title)}</b>${pips(coach.level)}<small>${esc(note)}</small></span>`;

  const staff = (slot: number, at = 0): void => {
    const c = load(slot)!;
    const empty: string[] = [];
    const mine: CareerCard[] = (['head', 'assistant'] as const).flatMap((role): CareerCard[] => {
      const x = c.staff[role];
      const name = role === 'head' ? 'Trener główny' : 'Asystent';
      if (!x) {
        empty.push(`${name}: wolne miejsce`);
        return [];
      }
      return [{
        html: coachHtml(x.coach, x.coach.name, `${name.toLowerCase()} · ${TRAIT_NAME[x.coach.trait]}`),
        detail: coachDetail(x.coach, `Kontrakt: jeszcze ${x.seasons} sez. Enter zwalnia (pensja nie wraca).`),
        run: () => {
          if (window.confirm(`Zwolnić: ${x.coach.name}?`)) put(slot, dismiss(c, role), () => staff(slot));
        },
      }];
    });
    const taken = [c.staff.head?.coach.id, c.staff.assistant?.coach.id];
    const market = coachMarket(c).filter((x) => !taken.includes(x.id)).map((coach): CareerCard => ({
      cls: c.money < salaryOf(coach, 'assistant') ? 'off' : '',
      html: coachHtml(coach, coach.name, `${TRAIT_NAME[coach.trait]} · ${cash(coach.salary)} za sezon`),
      detail: coachDetail(coach, `Pensja ${cash(coach.salary)} za sezon jako główny, ${cash(salaryOf(coach, 'assistant'))} jako asystent.`),
      run: () => contract(slot, coach),
    }));
    const coach = intro(c, 'staff', 'Trener przyspiesza trening, a pensję bierze z góry za cały sezon. Na start wystarczy ktoś z niższej półki.');
    show({
      key: 'staff', ...frame(slot, c, 'staff'), coach, at, back: () => hub(slot),
      sections: [{ title: 'Twój sztab', columns: 2, cards: mine, intro: empty.length ? `${empty.join(' · ')}. Wybierz trenera z listy poniżej.` : undefined }, { title: 'Do zatrudnienia w tym sezonie', columns: 2, cards: market }],
    });
  };

  const contract = (slot: number, coach: Coach, seasons = 1, at = 0): void => {
    const c = load(slot)!;
    const step = (dir: 1 | -1): void => contract(slot, coach, ((seasons - 1 + dir + CONTRACT_MAX) % CONTRACT_MAX) + 1, 0);
    const offer = (role: StaffRole, label: string): CareerCard => {
      const cost = salaryOf(coach, role);
      const poor = c.money < cost;
      return {
        cls: poor ? 'off' : '',
        html: text(label, poor ? `${cash(cost)}: za mało kasy` : `pensja ${cash(cost)} za sezon, płatna teraz`) + '<span class="cv-go">Podpisz</span>',
        run: () => {
          if (!poor) put(slot, hire(c, role, coach, seasons), () => staff(slot));
        },
      };
    };
    show({
      key: 'contract', title: 'Kontrakt', money: cash(c.money), at, back: () => staff(slot),
      panel: coachDetail(coach, '').replace('class="cv-portrait"', 'class="cv-portrait big"'),
      sections: [{
        cards: [
          { html: text(`Długość: ${seasons} sez.`, 'od 1 do 3 sezonów') + arrows(''), side: step, run: () => step(1) },
          offer('head', 'Trener główny'),
          offer('assistant', 'Asystent (połowa efektu)'),
        ],
      }],
    });
  };

  return { slots, hub };
}
