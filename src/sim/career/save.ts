// The career save (docs/23 §10): a version number, validation and migration step by step up to the current version.
import { parseSeason } from '../competition';
import { CAREER_LEVELS, CAREER_VERSION, SKILLS, type CareerState } from './model';

type Raw = Record<string, unknown>;
/** `[n]` turns a save of version n into version n + 1 */
export type Migrations = Readonly<Record<number, (s: Raw) => Raw>>;

/** the prices of the five tiers of versions 1 and 2, for the refund below */
const OLD_PRICE: Readonly<Record<number, number>> = { 1: 1000, 2: 2500, 3: 6000, 4: 15000, 5: 40000 };

/** version 1 had two types of skis, suits and boots (`skis-long-t2`); now one item per slot and tier, so the price of a
 * model owned twice comes back */
function oneTypePerSlot(s: Raw): Raw {
  const eq = s.equipment as { owned?: unknown; worn?: unknown } | undefined;
  if (!eq || !Array.isArray(eq.owned) || typeof eq.worn !== 'object' || eq.worn === null) return s;
  const rename = (id: unknown): string => String(id).replace(/^(skis|suit|helmet|boots)-[a-z]+-t([1-5])$/, '$1-t$2');
  const owned: string[] = [];
  let refund = 0;
  for (const id of eq.owned.map(rename)) {
    if (!owned.includes(id)) owned.push(id);
    else refund += OLD_PRICE[Number(id.slice(-1))] ?? 0;
  }
  const worn = Object.fromEntries(Object.entries(eq.worn).map(([slot, id]) => [slot, rename(id)]));
  return { ...s, money: typeof s.money === 'number' ? s.money + refund : s.money, equipment: { ...eq, owned, worn } };
}

/** the tier of version 2 (of five) → the tier of version 3 (of eight) */
const EIGHT: Readonly<Record<string, number>> = { 1: 2, 2: 3, 3: 5, 4: 6, 5: 8 };
/** chosen colours the old third tier had and tier 5 does not (gradients and gold start at tier 6): the closest one */
const LOST_COLOURS: readonly (readonly [slot: string, item: string, from: string, to: string])[] = [
  ['suit', 'suit-t3', 'forest', 'green'],
  ['suit', 'suit-t3', 'ice', 'sky'],
  ['helmet', 'helmet-t3', 'gold', 'black-gold'],
];

/** version 2 had five tiers: every item moves to the matching one of eight, nothing is lost */
function eightTiers(s: Raw): Raw {
  const eq = s.equipment as { owned?: unknown; worn?: unknown; colors?: unknown } | undefined;
  if (!eq || !Array.isArray(eq.owned) || typeof eq.worn !== 'object' || eq.worn === null) return s;
  const rename = (id: unknown): string =>
    String(id).replace(/^(skis|suit|helmet|boots)-t([1-5])$/, (_, type: string, tier: string) => `${type}-t${EIGHT[tier]}`);
  const worn = eq.worn as Raw;
  const equipment: Raw = { ...eq, owned: eq.owned.map(rename), worn: Object.fromEntries(Object.entries(worn).map(([slot, id]) => [slot, rename(id)])) };
  if (typeof eq.colors === 'object' && eq.colors !== null) {
    const colors: Raw = { ...(eq.colors as Raw) };
    for (const [slot, item, from, to] of LOST_COLOURS) if (worn[slot] === item && colors[slot] === from) colors[slot] = to;
    equipment.colors = colors;
  }
  return { ...s, equipment };
}

export const MIGRATIONS: Migrations = { 1: oneTypePerSlot, 2: eightTiers };

/** the save brought up to `target`, or null (no version, from a newer game, no step for it) */
export function migrate(save: Raw, target: number = CAREER_VERSION, steps: Migrations = MIGRATIONS): Raw | null {
  let s = save;
  let v = s.version;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 1 || v > target) return null;
  while (v < target) {
    const step = steps[v];
    if (!step) return null;
    s = { ...step(s), version: v + 1 };
    v += 1;
  }
  return s;
}

const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const finite = (v: unknown): boolean => typeof v === 'number' && Number.isFinite(v);

function valid(s: Raw): boolean {
  if (!['seed', 'strength', 'age', 'juniorSeasons', 'seasonYear', 'fatigue', 'money', 'dqCount'].every((k) => finite(s[k]))) return false;
  if (!CAREER_LEVELS.includes(s.level as CareerState['level'])) return false;
  const p = s.player;
  if (!isObject(p) || typeof p.name !== 'string' || typeof p.country !== 'string') return false;
  const skills = s.skills;
  if (!isObject(skills) || !SKILLS.every((k) => finite(skills[k]))) return false;
  const plan = s.plan;
  if (!isObject(plan) || !SKILLS.includes(plan.main as never) || !SKILLS.includes(plan.second as never)) return false;
  const eq = s.equipment;
  if (!isObject(eq) || !Array.isArray(eq.owned) || !isObject(eq.worn)) return false;
  if (!isObject(s.staff) || !isObject(s.records)) return false;
  if (!Array.isArray(s.innovations) || !Array.isArray(s.history) || !Array.isArray(s.events) || !Array.isArray(s.schedule)) return false;
  return typeof s.suspended === 'boolean' && typeof s.retired === 'boolean' && typeof s.shortWorldCup === 'boolean';
}

/** the saved career, or null when it is not one (broken, from a newer version) */
export function parseCareer(text: string | null): CareerState | null {
  try {
    const raw = JSON.parse(text ?? 'null') as unknown;
    if (!isObject(raw)) return null;
    const s = migrate(raw);
    if (!s || !valid(s)) return null;
    // the running season carries its own version
    if (s.season !== null && !parseSeason(JSON.stringify(s.season))) return null;
    return s as unknown as CareerState;
  } catch {
    return null;
  }
}
