// The look of the career athlete comes from the equipment: the club kit at the start, then the colours of what was bought.
// The shop offers every model (type + tier) in a few colourways; the colour is free to change once the model is owned.
import { DEFAULT_LOOK, type JumperLook } from './render/jumper/wardrobe';
import { serializeLook } from './render/jumper/look';
import { wornItems, type CareerState, type EquipmentSlot, type Item, type Tier } from '../sim/career';

/** what a junior starts in */
export const CLUB_LOOK: JumperLook = { ...DEFAULT_LOOK, suit: 'grey', skis: 'white', helmet: 'plain-black', gloves: 'black', bib: 'white' };
export const CLUB_BOOTS = '#2c3444';
/** the plain kits of the clubs: one colour, no pattern. Everything better comes from the shop */
export const CLUB_KITS: readonly { name: string; look: JumperLook }[] = ([
  ['szary', 'grey', 'plain-black'], ['granatowy', 'navy', 'white'], ['zielony', 'green', 'grey'],
  ['bordowy', 'crimson', 'white'], ['czarny', 'black', 'silver'], ['błękitny', 'sky', 'navy'],
] as const).map(([name, suit, helmet]) => ({ name, look: { ...CLUB_LOOK, suit, helmet } }));
export const clubLook = (c: CareerState): JumperLook => (CLUB_KITS[c.club ?? 0] ?? CLUB_KITS[0]!).look;

/** the names of the models, one per tier */
export const MODEL: Readonly<Record<EquipmentSlot, Readonly<Record<Tier, string>>>> = {
  skis: { 1: 'Brzoza', 2: 'Świerk', 3: 'Potok', 4: 'Wydra', 5: 'Ryś', 6: 'Halny', 7: 'Jeleń', 8: 'Orzeł' },
  suit: { 1: 'Rosa', 2: 'Bryza', 3: 'Jastrząb', 4: 'Czapla', 5: 'Tygrys', 6: 'Orkan', 7: 'Pantera', 8: 'Sokół' },
  helmet: { 1: 'Żwir', 2: 'Kamyk', 3: 'Borsuk', 4: 'Dzik', 5: 'Żubr', 6: 'Turnia', 7: 'Iglica', 8: 'Grań' },
  boots: { 1: 'Mech', 2: 'Szlak', 3: 'Kozica', 4: 'Łoś', 5: 'Wilk', 6: 'Lawina', 7: 'Tur', 8: 'Niedźwiedź' },
};

type Way = readonly string[];
type Ways = readonly [Way, Way, Way, Way, Way, Way, Way, Way];
/** per slot, per tier: piece ids of the wardrobe (boots: colours, the sprite in the game has no boot colour). A beginner
 * looks plain: tiers 1–2 single colours (muted first), 3–4 vivid or a simple accent, patterns from 5, gradients and gold
 * from 6 */
const COLORWAYS: Readonly<Record<EquipmentSlot, Ways>> = {
  skis: [
    ['silver', 'black', 'white', 'yellow', 'green', 'red', 'blue', 'crimson'],
    ['yellow', 'green', 'red', 'black', 'lime', 'cyan', 'pink', 'violet'],
    ['blue', 'crimson', 'orange', 'silver', 'black', 'yellow', 'green', 'red'],
    ['orange', 'lime', 'cyan', 'pink', 'violet', 'blue', 'crimson', 'yellow'],
    ['tips-red', 'tips-black', 'flag', 'striped', 'lime', 'cyan', 'pink', 'violet'],
    ['fire', 'ocean', 'sunset', 'night', 'neon', 'rainbow', 'gold', 'silver'],
    ['ocean', 'fire', 'rainbow', 'neon', 'night', 'sunset', 'tips-red', 'flag'],
    ['gold', 'neon', 'rainbow', 'flag', 'fire', 'night', 'tips-red', 'sunset'],
  ],
  suit: [
    ['navy', 'black', 'crimson', 'grey', 'white', 'purple', 'green', 'blue'],
    ['blue', 'red', 'green', 'yellow', 'violet', 'orange', 'sky', 'black'],
    ['navy', 'crimson', 'sky', 'orange', 'purple', 'pink', 'white', 'green'],
    ['sky', 'orange', 'yellow', 'pink', 'crimson', 'violet', 'side-red', 'side-blue'],
    ['side-red', 'side-blue', 'belt', 'split-pl', 'split-bee', 'stripes', 'green', 'sky'],
    ['ocean', 'forest', 'ice', 'sunset', 'fire', 'neon', 'rainbow', 'night'],
    ['lava', 'ice', 'fire', 'ocean', 'sunset', 'neon', 'night', 'rainbow'],
    // no golden suit by default at the top
    ['night', 'lava', 'gold', 'neon', 'rainbow', 'fire', 'sunset', 'split-pl'],
  ],
  helmet: [
    ['navy', 'black', 'white', 'grey', 'silver', 'crimson', 'plain-red', 'plain-black'],
    ['white', 'blue', 'red', 'green', 'yellow', 'orange', 'sky', 'pink'],
    ['navy', 'lime', 'violet', 'cyan', 'crimson', 'silver', 'black', 'plain-red'],
    ['black-red', 'white-blue', 'blue', 'orange', 'lime', 'cyan', 'violet', 'pink'],
    ['black-red', 'white-blue', 'black-gold', 'white', 'navy', 'lime', 'plain-black', 'grey'],
    ['violet', 'cyan', 'crimson', 'silver', 'black-red', 'orange', 'pink', 'gold'],
    ['black-gold', 'gold', 'white-blue', 'black-red', 'silver', 'violet', 'cyan', 'crimson'],
    ['gold', 'black-gold', 'plain-red', 'black', 'white', 'navy', 'silver', 'crimson'],
  ],
  boots: [
    ['#3a3f4d', '#4a4038', '#2f3e5c', '#5a2630', '#34503e', '#6b7280', '#4b3f60', '#8d97a8'],
    ['#2457e6', '#c8102e', '#1f9e4a', '#8d97a8', '#4fc0f5', '#ff4545', '#86c986', '#b9bec8'],
    ['#1d2c66', '#7d0f26', '#ff7a12', '#14c8d0', '#2a63ee', '#a22d4d', '#df862d', '#0f8f94'],
    ['#e8202a', '#2a63ee', '#ff7a12', '#25b050', '#14c8d0', '#ff3d9a', '#f4f4f4', '#7a2fd0'],
    ['#e8202a', '#f4f4f4', '#ffd21f', '#7a2fd0', '#ff6a5a', '#dfe6f2', '#f2d24f', '#9a5ce8'],
    ['#14d8e0', '#ff3d9a', '#a8ee14', '#b8743c', '#5ef2e6', '#ff7ab8', '#c8f53c', '#8e551c'],
    ['#ff3b1f', '#5ef2e6', '#9a4dff', '#ff2bd6', '#e8ac1c', '#14e8ff', '#101018', '#f4f4f4'],
    ['#e8ac1c', '#d4232f', '#9fb4cc', '#101018', '#fff2a8', '#ff3b1f', '#cfd8e6', '#232c8f'],
  ],
};

export const colorways = (slot: EquipmentSlot, tier: Tier): readonly string[] => COLORWAYS[slot][tier - 1]!;

/** the colour a worn item is shown in: the chosen one, or the first of the model */
export function colorOf(c: CareerState, item: Item): string {
  const ways = colorways(item.type.slot, item.tier);
  const chosen = c.equipment.colors?.[item.type.slot];
  return chosen && ways.includes(chosen) ? chosen : ways[0]!;
}

export interface GearLook {
  look: JumperLook;
  boots: string;
}

/** the look of the worn (licensed) equipment; `over` tries one model on in the shop */
export function gearLook(c: CareerState, over?: { item: Item; color: string }): GearLook {
  const worn = new Map<EquipmentSlot, { item: Item; color: string }>(wornItems(c).map((item) => [item.type.slot, { item, color: colorOf(c, item) }]));
  if (over) worn.set(over.item.type.slot, over);
  const piece = (slot: 'suit' | 'skis' | 'helmet'): string => worn.get(slot)?.color ?? clubLook(c)[slot];
  return {
    look: { ...clubLook(c), suit: piece('suit'), skis: piece('skis'), helmet: piece('helmet') },
    boots: worn.get('boots')?.color ?? CLUB_BOOTS,
  };
}

/** the outfit string of the athlete in a competition */
export const careerOutfit = (c: CareerState): string => serializeLook(gearLook(c).look);
