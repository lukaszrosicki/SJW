// Equipment (docs/23 §6): four slots, eight tiers, one kind of item per slot. The level of the career licenses the tiers. No wear.
import { SLOTS, type CareerLevel, type CareerState, type EquipmentSlot, type SkillId } from './model';
import type { GearBonus } from './skills';

export const TIERS = [1, 2, 3, 4, 5, 6, 7, 8] as const;
export type Tier = (typeof TIERS)[number];
/** the tier that gives the whole bonus */
export const TOP_TIER = 8;
/** prices grow steeply: T8 is about one World Cup season */
export const PRICE: Record<Tier, number> = { 1: 600, 2: 1200, 3: 2500, 4: 4500, 5: 8000, 6: 14000, 7: 24000, 8: 40000 };
/** the highest tier a level may use */
export const LICENCE: Record<CareerLevel, Tier> = { jun: 3, fis: 5, coc: 6, wc: 8 };
export interface ItemType {
  id: string;
  slot: EquipmentSlot;
  name: string;
  note: string;
  /** the share of the whole equipment bonus of a skill, at the top tier */
  gives: GearBonus;
}

// per skill the four slots together add up to 1: inrun = skis, takeoff = boots, flight = skis + suit + helmet,
// landing = skis + boots
export const ITEM_TYPES: readonly ItemType[] = [
  { id: 'skis', slot: 'skis', name: 'Narty', note: 'szybszy rozbieg, więcej nośności i pewniejsze lądowanie', gives: { inrun: 1, flight: 0.4, landing: 0.4 } },
  { id: 'suit', slot: 'suit', name: 'Kombinezon', note: 'więcej nośności w locie', gives: { flight: 0.4 } },
  { id: 'helmet', slot: 'helmet', name: 'Kask', note: 'mniejszy opór w locie', gives: { flight: 0.2 } },
  { id: 'boots', slot: 'boots', name: 'Buty', note: 'mocniejsze wybicie i pewniejsze lądowanie', gives: { takeoff: 1, landing: 0.6 } },
];

export interface Item {
  id: string;
  type: ItemType;
  tier: Tier;
  price: number;
}

export const itemId = (type: string, tier: Tier): string => `${type}-t${tier}`;

export const ITEMS: readonly Item[] = ITEM_TYPES.flatMap((type) => TIERS.map((tier) => ({ id: itemId(type.id, tier), type, tier, price: PRICE[tier] })));

export const itemById = (id: string): Item | undefined => ITEMS.find((i) => i.id === id);

/** why the item cannot be bought, or null when it can */
export function whyNotBuy(c: CareerState, id: string): 'unknown' | 'owned' | 'licence' | 'money' | null {
  const item = itemById(id);
  if (!item) return 'unknown';
  if (c.equipment.owned.includes(id)) return 'owned';
  if (item.tier > LICENCE[c.level]) return 'licence';
  return c.money < item.price ? 'money' : null;
}

const dressed = (c: CareerState, slot: EquipmentSlot, id: string, color?: string): CareerState['equipment'] => ({
  ...c.equipment,
  worn: { ...c.equipment.worn, [slot]: id },
  ...(color ? { colors: { ...c.equipment.colors, [slot]: color } } : {}),
});

/** buys the item and puts it on, in `color` */
export function buy(c: CareerState, id: string, color?: string): CareerState {
  const why = whyNotBuy(c, id);
  if (why) throw new Error(`buy ${id}: ${why}`);
  const item = itemById(id) as Item;
  return {
    ...c,
    money: c.money - item.price,
    equipment: { ...dressed(c, item.type.slot, id, color), owned: [...c.equipment.owned, id] },
  };
}

/** puts an owned and licensed item on */
export function wear(c: CareerState, id: string, color?: string): CareerState {
  const item = itemById(id);
  if (!item || !c.equipment.owned.includes(id) || item.tier > LICENCE[c.level]) throw new Error(`wear ${id}: not allowed`);
  return { ...c, equipment: dressed(c, item.type.slot, id, color) };
}

/** the worn items the level allows (after a relegation the better ones stay at home) */
export function wornItems(c: CareerState): Item[] {
  return SLOTS.flatMap((slot) => {
    const worn = itemById(c.equipment.worn[slot] ?? '');
    if (!worn) return [];
    if (worn.tier <= LICENCE[c.level]) return [worn];
    // the best licensed item of the same slot, else the basic kit
    const own = c.equipment.owned.map(itemById).filter((i): i is Item => !!i && i.type.slot === slot && i.tier <= LICENCE[c.level]);
    return own.sort((a, b) => b.tier - a.tier).slice(0, 1);
  });
}

/** all four slots taken: the tier of the set ("komplet") is the lowest of them, so a better item never spoils it; else null */
export function setTier(items: readonly Item[]): Tier | null {
  if (!SLOTS.every((slot) => items.some((i) => i.type.slot === slot))) return null;
  return Math.min(...items.map((i) => i.tier)) as Tier;
}

/** the lowest items of a set count this many tiers better */
export const SET_TIER_BONUS = 0.5;
/** a full set: the share of the tiredness a competition adds */
export const SET_FATIGUE = 0.8;

/** what the items give */
export function gearBonus(items: readonly Item[]): GearBonus {
  const out: GearBonus = {};
  const set = setTier(items);
  const floor = set ? set + SET_TIER_BONUS : 0;
  for (const item of items) {
    for (const [skill, share] of Object.entries(item.type.gives) as [SkillId, number][]) {
      out[skill] = Math.min(1, (out[skill] ?? 0) + (share * Math.max(item.tier, floor)) / TOP_TIER);
    }
  }
  return out;
}
