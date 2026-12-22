// The career save slots in the browser (docs/23 §10). No DOM.
import { CAREER_SLOTS, parseCareer, type CareerState } from '../sim/career';
import type { KeyValueStore } from './session';

export const careerKey = (slot: number): string => `sj2027.career.${slot}`;
export const careerSlots = (): number[] => Array.from({ length: CAREER_SLOTS }, (_, i) => i + 1);

export type SlotContent = { state: 'empty' } | { state: 'broken' } | { state: 'career'; career: CareerState };

/** `broken` (unreadable or from a newer version) is kept apart from `empty`, so it is not overwritten by accident */
export function readSlot(store: KeyValueStore | null, slot: number): SlotContent {
  let text: string | null = null;
  try {
    text = store?.getItem(careerKey(slot)) ?? null;
  } catch {
    return { state: 'empty' };
  }
  if (!text) return { state: 'empty' };
  const career = parseCareer(text);
  return career ? { state: 'career', career } : { state: 'broken' };
}

export function saveCareer(store: KeyValueStore | null, slot: number, c: CareerState): void {
  try {
    store?.setItem(careerKey(slot), JSON.stringify(c));
  } catch {
    /* no storage: the career lives for this visit only */
  }
}

/** empties the slot (KeyValueStore has no removeItem) */
export function clearCareer(store: KeyValueStore | null, slot: number): void {
  try {
    store?.setItem(careerKey(slot), '');
  } catch {
    /* no storage */
  }
}
