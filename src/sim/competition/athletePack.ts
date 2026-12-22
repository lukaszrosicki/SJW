// Custom athlete packs: a player's own list of CPU jumpers (name + country), loaded from a JSON file. The game ships no real
// athletes (legal risk); without a pack the fictional generator in names.ts is used. Pure: no DOM, no storage.
import { Rng } from '../core';
import type { Athlete } from './names';

export const ATHLETE_PACK_FORMAT = 'sjw-athletes';
export const ATHLETE_PACK_VERSION = 1;
export const PACK_NAME_MAX = 24;
export const PACK_MAX_ATHLETES = 500;

export interface AthletePack {
  format: typeof ATHLETE_PACK_FORMAT;
  version: number;
  name: string;
  /** the list goes from the strongest to the weakest: the field keeps about this order. Absent: drawn at random */
  ordered?: true;
  athletes: Athlete[];
}

const clean = (s: unknown, max: number): string => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** Reads a pack from parsed JSON. Bad entries are skipped (counted in `skipped`); `null` when nothing usable is left. */
export function parseAthletePack(raw: unknown): { pack: AthletePack; skipped: number } | { error: string } {
  if (!raw || typeof raw !== 'object') return { error: 'To nie jest paczka zawodników.' };
  const o = raw as Record<string, unknown>;
  if (o.format !== ATHLETE_PACK_FORMAT) return { error: `Brak pola "format": "${ATHLETE_PACK_FORMAT}".` };
  if (typeof o.version !== 'number' || o.version > ATHLETE_PACK_VERSION) return { error: 'Paczka z nowszej wersji gry.' };
  if (!Array.isArray(o.athletes)) return { error: 'Brak listy "athletes".' };
  const seen = new Set<string>();
  const athletes: Athlete[] = [];
  let skipped = 0;
  for (const e of o.athletes.slice(0, PACK_MAX_ATHLETES)) {
    const r = (e ?? {}) as Record<string, unknown>;
    const name = clean(r.name, PACK_NAME_MAX);
    const country = clean(r.country, 3).toUpperCase();
    if (!name || !/^[A-Z]{3}$/.test(country) || seen.has(name.toUpperCase())) {
      skipped++;
      continue;
    }
    seen.add(name.toUpperCase());
    athletes.push({ name, country });
  }
  skipped += Math.max(0, o.athletes.length - PACK_MAX_ATHLETES);
  if (athletes.length === 0) return { error: 'Paczka nie ma żadnego poprawnego zawodnika (potrzebne "name" i 3-literowe "country").' };
  return { pack: { format: ATHLETE_PACK_FORMAT, version: ATHLETE_PACK_VERSION, name: clean(o.name, PACK_NAME_MAX) || 'Własna paczka', ...(o.ordered === true ? { ordered: true as const } : {}), athletes }, skipped };
}

/** an ordered pack: a jumper's form of the season moves them by up to this many places */
const FORM_PLACES = 14;
/** the most fictional names asked for on top of the missing ones, in case some are taken by the pack */
const SPARE = 20;

/** `count` athletes from the pack in a seed-dependent order; the missing ones (small pack) come from `fill`. `skip`: an ordered pack without its best */
export function athletesFromPack(pack: AthletePack, count: number, seed: number, fill: (n: number) => Athlete[], skip = 0): Athlete[] {
  const rng = new Rng((seed ^ 0x9ac4) >>> 0);
  if (pack.ordered) {
    const form = pack.athletes.slice(skip).map((a, i) => ({ a, i, at: i + rng.rand(FORM_PLACES + 1) }));
    form.sort((x, y) => x.at - y.at || x.i - y.i);
    return filled(form.slice(0, count).map((f) => ({ ...f.a })), count, fill);
  }
  const order = pack.athletes.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = rng.rand(i + 1);
    [order[i], order[j]] = [order[j] as number, order[i] as number];
  }
  return filled(order.slice(0, count).map((i) => ({ ...(pack.athletes[i] as Athlete) })), count, fill);
}

function filled(out: Athlete[], count: number, fill: (n: number) => Athlete[]): Athlete[] {
  if (out.length >= count) return out;
  const taken = new Set(out.map((a) => a.name.toUpperCase()));
  return out.concat(fill(count + SPARE).filter((a) => !taken.has(a.name.toUpperCase())).slice(0, count - out.length));
}

/** a small example the player can download and edit (fictional names) */
export const SAMPLE_PACK: AthletePack = {
  format: ATHLETE_PACK_FORMAT,
  version: ATHLETE_PACK_VERSION,
  name: 'Przykładowa paczka',
  athletes: [
    { name: 'Jan Przykładowy', country: 'POL' },
    { name: 'Anna Wzorcowa', country: 'POL' },
    { name: 'Max Muster', country: 'AUT' },
    { name: 'Olav Eksempel', country: 'NOR' },
  ],
};
