import { describe, expect, it } from 'vitest';
import { newCareer } from '../sim/career';
import { careerKey, careerSlots, clearCareer, readSlot, saveCareer } from './careerStore';
import type { KeyValueStore } from './session';

const memory = (): KeyValueStore => {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
};

describe('career slots', () => {
  it('has 3 slots, empty, saved, broken and cleared', () => {
    const store = memory();
    expect(careerSlots()).toEqual([1, 2, 3]);
    expect(readSlot(store, 1)).toEqual({ state: 'empty' });
    const career = newCareer({ seed: 1, strength: 100, player: { name: 'A', country: 'POL' } });
    saveCareer(store, 1, career);
    expect(readSlot(store, 1)).toEqual({ state: 'career', career });
    expect(readSlot(store, 2)).toEqual({ state: 'empty' });
    store.setItem(careerKey(2), '{"version":99}');
    expect(readSlot(store, 2)).toEqual({ state: 'broken' });
    clearCareer(store, 1);
    expect(readSlot(store, 1)).toEqual({ state: 'empty' });
  });
});
