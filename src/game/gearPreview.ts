// What a piece of equipment is worth in metres, for the shop: the reference jumper "good" with the career's modifiers
// jumps the hill from the default gate, no wind (docs/23 §6). Deterministic, no DOM.
import { careerMods, gearBonus, wornItems, type CareerState, type Item } from '../sim/career';
import { BOTS, createModernJump, jumpWithBot, type Bot, type ModernTrack } from '../sim/modern';
import type { HillProfile } from '../sim';

/** the distance (m) with the worn items, `over` in place of the worn one of its slot; fatigue and innovations not counted */
export function gearMetres(c: CareerState, over: Item | null, hill: { profile: HillProfile; track: ModernTrack }): number {
  const worn = wornItems(c);
  const items = over ? [...worn.filter((i) => i.type.slot !== over.type.slot), over] : worn;
  const mods = careerMods(c.skills, gearBonus(items));
  return jumpWithBot(() => createModernJump(hill.track, { gate: hill.track.defaultGate, mods }), BOTS.good as Bot).distance;
}
