// Jumper profiles (step 4b, user note 9): first name, surname, country and outfit, kept in the browser. A season takes the
// chosen profiles as its hot-seat players. Pure: the store is passed in.
import type { Athlete, Preset } from '../sim/competition';
import { parseLook, serializeLook } from './render/jumper/look';
import { KITS, PIECES, SLOTS_ORDER, type JumperLook, type Slot } from './render/jumper/wardrobe';
import type { KeyValueStore } from './session';

export const PROFILES_KEY = 'sj2027.profiles';
/** the profiles chosen for the last season / competition, in player order */
export const HOTSEAT_KEY = 'sj2027.hotseat';
export const PROFILES_VERSION = 1;
export const NAME_MAX = 14;

export interface Profile {
  id: string;
  first: string;
  last: string;
  /** three letters, like the CPU countries (POL, NOR …) */
  country: string;
  /** the outfit, wardrobe slots: `suit:…,skis:…,helmet:…,gloves:…,bib:…` */
  look: string;
  /** how strong the rivals of this athlete are; missing = medium */
  level?: Preset;
  /** a competition was begun: the level stays for good (as in Skoki 2002) */
  locked?: boolean;
}

export const LEVELS: readonly Preset[] = ['easy', 'medium', 'hard'];
export const LEVEL_LABEL: Readonly<Record<Preset, string>> = { easy: 'łatwy', medium: 'średni', hard: 'trudny' };
export const levelOf = (p: Profile | undefined): Preset => p?.level ?? 'medium';

/** the outfit slots a profile sets (the bib comes with the kit) */
export const PROFILE_SLOTS: readonly Slot[] = ['suit', 'skis', 'helmet', 'gloves'];

const clean = (s: unknown, max: number): string => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim().slice(0, max) : '');
export const cleanCountry = (s: unknown): string => {
  const c = clean(s, 3).toUpperCase().replace(/[^A-Z]/g, '');
  return c.length === 3 ? c : 'POL';
};

/** a profile as it can be stored: names trimmed, a valid country and outfit */
export function sanitizeProfile(p: Partial<Profile> & { id: string }): Profile {
  return {
    id: p.id,
    first: clean(p.first, NAME_MAX) || 'Gracz',
    last: clean(p.last, NAME_MAX),
    country: cleanCountry(p.country),
    look: serializeLook(parseLook(typeof p.look === 'string' ? p.look : '')),
    ...(p.level && LEVELS.includes(p.level) ? { level: p.level } : {}),
    ...(p.locked === true ? { locked: true } : {}),
  };
}

export function loadProfiles(store: KeyValueStore | null): Profile[] {
  try {
    const o = JSON.parse(store?.getItem(PROFILES_KEY) ?? 'null') as { version?: number; profiles?: unknown } | null;
    if (!o || o.version !== PROFILES_VERSION || !Array.isArray(o.profiles)) return [];
    const seen = new Set<string>();
    const out: Profile[] = [];
    for (const raw of o.profiles as Partial<Profile>[]) {
      if (typeof raw?.id !== 'string' || seen.has(raw.id)) continue;
      seen.add(raw.id);
      out.push(sanitizeProfile(raw as Partial<Profile> & { id: string }));
    }
    return out;
  } catch {
    return [];
  }
}

export function saveProfiles(store: KeyValueStore | null, list: readonly Profile[]): void {
  try {
    store?.setItem(PROFILES_KEY, JSON.stringify({ version: PROFILES_VERSION, profiles: list.map((p) => sanitizeProfile(p)) }));
  } catch {
    /* no storage: the profiles live for this visit only */
  }
}

/** the outfit of every CPU jumper: the SJ3 classic (the profiles start with the other kits, so a human stands out) */
export const CPU_LOOK = serializeLook((KITS[0] as (typeof KITS)[number]).look);

/** a new profile: the next free id and a kit of its own (the n-th kit after the CPU one) */
export function newProfile(list: readonly Profile[], o: Partial<Profile> = {}): Profile {
  const used = new Set(list.map((p) => p.id));
  let n = list.length + 1;
  while (used.has(`p${n}`)) n++;
  const kit = KITS[1 + ((n - 1) % (KITS.length - 1))] as (typeof KITS)[number];
  return sanitizeProfile({ first: 'Gracz', last: String(n), country: 'POL', look: serializeLook(kit.look), ...o, id: `p${n}` });
}

export const displayName = (p: Profile): string => `${p.first} ${p.last}`.trim();

/** the profile as a competitor (the name in the tables is upper case, like the players before profiles) */
export const athleteOf = (p: Profile): Athlete => ({ name: displayName(p).toUpperCase(), country: p.country, look: p.look });

export const lookOf = (p: Profile): JumperLook => parseLook(p.look);

/** the next (+1) or previous (−1) piece of a slot; the kit cycles through KITS */
export function cycleSlot(p: Profile, slot: Slot | 'kit', dir: 1 | -1 = 1): Profile {
  const look = lookOf(p);
  if (slot === 'kit') {
    const at = KITS.findIndex((k) => SLOTS_ORDER.every((s) => k.look[s] === look[s]));
    const kit = KITS[(at + dir + KITS.length) % KITS.length] as (typeof KITS)[number];
    return { ...p, look: serializeLook(kit.look) };
  }
  const pieces = PIECES[slot];
  const at = pieces.findIndex((x) => x.id === look[slot]);
  const next = pieces[(at + dir + pieces.length) % pieces.length] as (typeof pieces)[number];
  return { ...p, look: serializeLook({ ...look, [slot]: next.id }) };
}

/** the name of the kit the outfit is, or null when it was changed piece by piece */
export const kitName = (p: Profile): string | null => {
  const look = lookOf(p);
  return KITS.find((k) => SLOTS_ORDER.every((s) => k.look[s] === look[s]))?.label ?? null;
};

export const pieceName = (p: Profile, slot: Slot): string => {
  const id = lookOf(p)[slot];
  return PIECES[slot].find((x) => x.id === id)?.label ?? id;
};

/** players at one keyboard have to be of the same level: those of another one than the first are left out */
export const sameLevel = (ids: readonly string[], list: readonly Profile[]): string[] => {
  const of = (id: string): Preset => levelOf(list.find((p) => p.id === id));
  return ids.filter((id) => of(id) === of(ids[0]!));
};

/** the chosen profile ids (hot-seat order) that still exist; at least the first profile */
export function loadHotseat(store: KeyValueStore | null, list: readonly Profile[]): string[] {
  let ids: string[] = [];
  try {
    const v = JSON.parse(store?.getItem(HOTSEAT_KEY) ?? 'null') as unknown;
    if (Array.isArray(v)) ids = v.filter((x): x is string => typeof x === 'string');
  } catch {
    /* none */
  }
  const known = new Set(list.map((p) => p.id));
  ids = [...new Set(ids.filter((id) => known.has(id)))];
  if (!ids.length && list[0]) ids = [list[0].id];
  return sameLevel(ids, list);
}

export function saveHotseat(store: KeyValueStore | null, ids: readonly string[]): void {
  try {
    store?.setItem(HOTSEAT_KEY, JSON.stringify(ids));
  } catch {
    /* not remembered */
  }
}
