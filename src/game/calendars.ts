// World Cup calendars (docs/19): content/calendars/*.json, bundled. The hills are hill definition ids.
import type { CalendarDef, HillInfo } from '../sim/competition';
import type { TrainingHill } from './session';

const files = import.meta.glob<CalendarDef>('../../content/calendars/*.json', { eager: true, import: 'default' });

/** the stand-alone Four Hills Tournament is a calendar of its own */
export const FOUR_HILLS_ID = 'four-hills';
/** the cup of the flying hills and the team cup: modes of their own as well */
export const FLYING_ID = 'ski-flying';
export const TEAM_CUP_ID = 'team-cup';
export const SUMMER_ID = 'summer-cup';
const ORDER = ['world-cup', 'short-test', FOUR_HILLS_ID, FLYING_ID, TEAM_CUP_ID, SUMMER_ID];
const OWN_MODE = [FOUR_HILLS_ID, FLYING_ID, TEAM_CUP_ID, SUMMER_ID];

export const CALENDARS: CalendarDef[] = Object.values(files).sort((a, b) => {
  const at = (c: CalendarDef): number => (ORDER.includes(c.id) ? ORDER.indexOf(c.id) : ORDER.length);
  return at(a) - at(b) || a.id.localeCompare(b.id);
});

export const calendarById = (id: string): CalendarDef | undefined => CALENDARS.find((c) => c.id === id);

/** the season calendars (the menu "Puchar Świata"), without those that are modes of their own and the career's */
export const seasonCalendars = (): CalendarDef[] => CALENDARS.filter((c) => !OWN_MODE.includes(c.id) && !c.id.startsWith('career-'));

/** what a season needs of the hills the game can play */
export const hillInfos = (hills: readonly TrainingHill[]): Map<string, HillInfo> =>
  new Map(hills.map((h) => [h.def.id, { id: h.def.id, name: h.def.name, k: h.def.kr, hs: h.def.hs }]));
