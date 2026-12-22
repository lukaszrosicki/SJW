// Jumper profiles (step 4b, user note 9).
import { describe, expect, it } from 'vitest';
import { KITS } from './render/jumper/wardrobe';
import {
  CPU_LOOK, HOTSEAT_KEY, PROFILES_KEY, athleteOf, cycleSlot, kitName, loadHotseat, loadProfiles, lookOf, newProfile, pieceName, saveHotseat,
  saveProfiles, sanitizeProfile,
} from './profiles';
import type { KeyValueStore } from './session';

const memory = (): KeyValueStore & { m: Map<string, string> } => {
  const m = new Map<string, string>();
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
};

describe('profiles', () => {
  it('are saved and read back, with clean names, country and outfit', () => {
    const store = memory();
    const a = newProfile([], { first: '  Łukasz ', last: 'Kowalski', country: 'pol' });
    const b = newProfile([a], { first: 'Brat', last: '', country: 'X1' });
    expect(a.id).not.toBe(b.id);
    expect(a.first).toBe('Łukasz');
    expect(a.country).toBe('POL');
    expect(b.country).toBe('POL');
    // the first kit is the CPU outfit
    expect(kitName(a)).toBe(KITS[1]!.label);
    expect(kitName(b)).toBe(KITS[2]!.label);
    expect(a.look).not.toBe(CPU_LOOK);
    saveProfiles(store, [a, b]);
    expect(loadProfiles(store)).toEqual([a, b]);
    expect(athleteOf(a)).toEqual({ name: 'ŁUKASZ KOWALSKI', country: 'POL', look: a.look });
  });

  it('ignore a broken store and another version', () => {
    const store = memory();
    store.setItem(PROFILES_KEY, '{oops');
    expect(loadProfiles(store)).toEqual([]);
    store.setItem(PROFILES_KEY, JSON.stringify({ version: 2, profiles: [{ id: 'p1' }] }));
    expect(loadProfiles(store)).toEqual([]);
    store.setItem(PROFILES_KEY, JSON.stringify({ version: 1, profiles: [{ id: 'p1', look: 'suit:nope' }, { id: 'p1' }, { nope: 1 }] }));
    const l = loadProfiles(store);
    expect(l).toHaveLength(1);
    expect(l[0]).toEqual(sanitizeProfile({ id: 'p1' }));
  });

  it('cycle the kit and single pieces of the outfit', () => {
    const p = newProfile([]);
    const k = cycleSlot(p, 'kit');
    expect(kitName(k)).toBe(KITS[2]!.label);
    expect(kitName(cycleSlot(p, 'kit', -1))).toBe(KITS[0]!.label);
    const s = cycleSlot(p, 'suit');
    expect(lookOf(s).suit).not.toBe(lookOf(p).suit);
    expect(lookOf(s).skis).toBe(lookOf(p).skis);
    expect(pieceName(s, 'suit')).not.toBe(pieceName(p, 'suit'));
  });

  it('remember the hot-seat choice, dropping deleted profiles', () => {
    const store = memory();
    const a = newProfile([]);
    const b = newProfile([a]);
    expect(loadHotseat(store, [a, b])).toEqual([a.id]);
    saveHotseat(store, [b.id, 'gone', a.id, b.id]);
    expect(JSON.parse(store.m.get(HOTSEAT_KEY)!)).toHaveLength(4);
    expect(loadHotseat(store, [a, b])).toEqual([b.id, a.id]);
    expect(loadHotseat(store, [])).toEqual([]);
  });

  it('keep their level once locked, and only players of one level share a keyboard', () => {
    const a = newProfile([], { level: 'easy', locked: true });
    const b = newProfile([a], { level: 'hard' });
    const c = newProfile([a, b], { level: 'easy' });
    const store = memory();
    saveProfiles(store, [a, b, c]);
    expect(loadProfiles(store).map((p) => [p.level, !!p.locked])).toEqual([['easy', true], ['hard', false], ['easy', false]]);
    saveHotseat(store, [a.id, b.id, c.id]);
    expect(loadHotseat(store, [a, b, c])).toEqual([a.id, c.id]);
  });
});
