// The overview of a season: what is ahead and what has been, in the order it is held. Blocks follow the calendar: the summer cup,
// the World Cup, the tour inside it, ski flying, and the championships between them. For the career and for every cup. Markup only.
import { flagSvg } from './flags';
import { esc } from './careerView';
import { CHAMPIONSHIP_NAME, SIZE_NAME, type CareerEventResult, type ScheduledEvent } from '../sim/career';
import { FLYING_HS, isHuman, type CalendarDef, type CompTime, type HillInfo, type SeasonState } from '../sim/competition';
import { TIME_LABEL } from '../game/results';

export interface PlanStop {
  hill: string;
  name: string;
  k: number;
  hs: number;
  tour?: string | null;
  time?: CompTime;
  summer?: boolean;
  /** places of the players, when it has been held */
  places?: string;
}
export interface PlanBlock {
  kind: 'summer' | 'cup' | 'tour' | 'flying' | 'event';
  title: string;
  stops: (PlanStop & { nr?: number; next?: boolean; note?: string })[];
}
export interface SeasonPlan {
  name: string;
  stops: readonly PlanStop[];
  tours: ReadonlyMap<string, string>;
  /** competitions held so far; −1 = the season has not begun */
  done: number;
  events?: readonly (ScheduledEvent & { result?: CareerEventResult })[];
}

/** a season that runs */
export function planOf(s: SeasonState): SeasonPlan {
  return {
    name: s.name, done: s.events.length, tours: new Map(s.tours.map((t) => [t.id, t.name])),
    stops: s.calendar.map((e, i) => {
      const r = s.events[i];
      const places = r?.filter((x) => isHuman(x.id)).map((x) => `${1 + r.filter((y) => y.points > x.points).length}.`).join(' ');
      return { ...e, ...(r ? { places: places || '–' } : {}) };
    }),
  };
}

/** a season before its start */
export function planFrom(c: CalendarDef, hills: ReadonlyMap<string, HillInfo>): SeasonPlan {
  return {
    name: c.name, done: -1, tours: new Map(Object.entries(c.tours ?? {}).map(([id, t]) => [id, t.name])),
    stops: c.events.flatMap((e) => {
      const h = hills.get(e.hill);
      return h ? [{ hill: e.hill, name: h.name, k: h.k, hs: h.hs, tour: e.tour ?? null, time: e.time, summer: e.summer }] : [];
    }),
  };
}

export function seasonBlocks(p: SeasonPlan): PlanBlock[] {
  const out: PlanBlock[] = [];
  const due = (p.events ?? []).filter((e) => !e.result);
  // the championship that waits comes before the next competition
  const eventNext = p.done >= 0 ? due.find((e) => e.after <= p.done) : undefined;
  const championships = (after: number): void => {
    for (const e of (p.events ?? []).filter((x) => x.after === after)) {
      const title = CHAMPIONSHIP_NAME[e.kind];
      const stop = { ...e, note: SIZE_NAME[e.size], next: e === eventNext, ...(e.result ? { places: e.result.place ? `${e.result.place}.` : '–' } : {}) };
      const last = out.at(-1);
      if (last?.kind === 'event' && last.title === title) last.stops.push(stop);
      else out.push({ kind: 'event', title, stops: [stop] });
    }
  };
  const mixed = p.stops.some((e) => !e.summer);
  const allFlying = p.stops.every((e) => e.hs >= FLYING_HS);
  p.stops.forEach((e, i) => {
    championships(i);
    const [kind, title]: [PlanBlock['kind'], string] = e.summer && mixed ? ['summer', 'Puchar Letni']
      : e.tour && p.tours.has(e.tour) ? ['tour', p.tours.get(e.tour)!]
        : e.hs >= FLYING_HS && !allFlying ? ['flying', 'Loty narciarskie'] : ['cup', p.name];
    const last = out.at(-1);
    const stop = { ...e, nr: i + 1, next: i === p.done && !eventNext };
    if (last && last.kind === kind && last.title === title) last.stops.push(stop);
    else out.push({ kind, title, stops: [stop] });
  });
  championships(p.stops.length);
  return out;
}

export function planHtml(p: SeasonPlan, countryOf: (hill: string) => string | undefined): string {
  const blocks = seasonBlocks(p);
  const count = (kind: PlanBlock['kind']): number => blocks.filter((b) => b.kind === kind).reduce((a, b) => a + b.stops.length, 0);
  const facts: [string, number][] = [['konkursów', p.stops.length], ['letnich', count('summer')], ['lotów', count('flying')], ['mistrzowskich', count('event')]];
  const row = (s: PlanBlock['stops'][number]): string => {
    const cls = [s.next ? 'next' : '', s.places ? 'done' : '', s.places === '1.' ? 'p1' : s.places === '2.' ? 'p2' : s.places === '3.' ? 'p3' : ''].join(' ');
    const what = [s.note, s.time ? TIME_LABEL[s.time] : ''].filter(Boolean).join(' · ');
    return `<li class="${cls}"><i>${s.nr ?? '★'}</i>${flagSvg(countryOf(s.hill))}<span>${esc(s.name)}${what ? `<small>${esc(what)}</small>` : ''}</span><em>K${s.k}</em><b>${s.places ? esc(s.places) : s.next ? '▶' : ''}</b></li>`;
  };
  return `<div class="plan-facts">${facts.filter(([, n]) => n).map(([l, n]) => `<span><b>${n}</b> ${l}</span>`).join('')}${p.done < 0 ? '<span>pory dnia i pogodę losujemy na starcie sezonu</span>' : ''}</div>`
    + `<div class="plan">${blocks.map((b) => `<section class="${b.kind}"><h3>${esc(b.title)}</h3><ol>${b.stops.map(row).join('')}</ol></section>`).join('')}</div>`;
}
