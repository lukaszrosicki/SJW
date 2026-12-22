import { describe, expect, it } from 'vitest';
import { LEVEL_SHIFT } from '../competition';
import { CAREER_LEVELS, SKILLS, START_AGE, careerSeasonSeed, newCareer, skillsFrom, type CareerState } from './model';
import { migrate, parseCareer } from './save';

const make = () => newCareer({ seed: 7, strength: 100, player: { name: 'ŁUKASZ', country: 'POL' } });

describe('career model', () => {
  it('starts as a 16 year old junior with skills of 25–35, the same from the same seed', () => {
    const c = make();
    expect([c.age, c.level, c.seasonYear, c.season, c.retired]).toEqual([START_AGE, 'jun', 2027, null, false]);
    for (const s of SKILLS) {
      expect(c.skills[s]).toBeGreaterThanOrEqual(25);
      expect(c.skills[s]).toBeLessThanOrEqual(35);
    }
    expect(make()).toEqual(c);
    expect(careerSeasonSeed(c, 2027)).not.toBe(careerSeasonSeed(c, 2028));
  });

  it('every level is weaker than the one above', () => {
    const shift = CAREER_LEVELS.map((l) => LEVEL_SHIFT[l]);
    expect(shift).toEqual([100, 70, 40, 0]);
  });
});

describe('career save', () => {
  it('comes back as it was', () => {
    const c = make();
    expect(parseCareer(JSON.stringify(c))).toEqual(c);
  });

  it('refuses broken saves and saves of a newer version', () => {
    const c = make();
    for (const bad of [null, '', '{', '[]', JSON.stringify({ ...c, version: 4 }), JSON.stringify({ ...c, version: undefined }),
      JSON.stringify({ ...c, level: 'x' }), JSON.stringify({ ...c, skills: {} }), JSON.stringify({ ...c, season: { version: 9 } })]) {
      expect(parseCareer(bad)).toBeNull();
    }
  });

  it('migrates step by step', () => {
    const steps = { 1: (s: Record<string, unknown>) => ({ ...s, a: 1 }), 2: (s: Record<string, unknown>) => ({ ...s, b: 2 }) };
    expect(migrate({ version: 1 }, 3, steps)).toEqual({ version: 3, a: 1, b: 2 });
    expect(migrate({ version: 1 }, 3, { 1: steps[1] })).toBeNull();
    expect(migrate({ version: 4 }, 3, steps)).toBeNull();
  });
});

describe('career save from version 1', () => {
  it('joins the two types of an item and pays a model owned twice back', () => {
    const c = newCareer({ seed: 1, strength: 100, player: { name: 'A', country: 'POL' } });
    const old = {
      ...c, version: 1, money: 100,
      equipment: { owned: ['skis-long-t2', 'skis-short-t2', 'suit-flying-t1', 'helmet-aero-t1'], worn: { skis: 'skis-short-t2', suit: 'suit-flying-t1' } },
    };
    const now = parseCareer(JSON.stringify(old))!;
    expect(now.version).toBe(3);
    expect(now.money).toBe(2600);
    expect(now.equipment).toEqual({ owned: ['skis-t3', 'suit-t2', 'helmet-t2'], worn: { skis: 'skis-t3', suit: 'suit-t2' } });
  });
});

describe('career save from version 2', () => {
  const load = (equipment: unknown) => {
    const c = newCareer({ seed: 1, strength: 100, player: { name: 'A', country: 'POL' } });
    return parseCareer(JSON.stringify({ ...c, version: 2, money: 77, equipment }))!;
  };

  it('moves five tiers onto eight, keeping the items, the money and the colours', () => {
    const owned = ['skis-t1', 'skis-t2', 'skis-t3', 'skis-t4', 'skis-t5', 'suit-t4', 'helmet-t1', 'boots-t5'];
    const colors = { skis: 'gold', suit: 'forest', helmet: 'white', boots: '#e8ac1c' };
    const now = load({ owned, worn: { skis: 'skis-t5', suit: 'suit-t4', helmet: 'helmet-t1', boots: 'boots-t5' }, colors });
    expect([now.version, now.money]).toEqual([3, 77]);
    expect(now.equipment).toEqual({
      owned: ['skis-t2', 'skis-t3', 'skis-t5', 'skis-t6', 'skis-t8', 'suit-t6', 'helmet-t2', 'boots-t8'],
      worn: { skis: 'skis-t8', suit: 'suit-t6', helmet: 'helmet-t2', boots: 'boots-t8' },
      colors,
    });
  });

  it('gives the closest colour where the mapped tier has lost the chosen one', () => {
    const worn = { suit: 'suit-t3', helmet: 'helmet-t3' };
    const now = load({ owned: Object.values(worn), worn, colors: { suit: 'ice', helmet: 'gold' } });
    expect(now.equipment.worn).toEqual({ suit: 'suit-t5', helmet: 'helmet-t5' });
    expect(now.equipment.colors).toEqual({ suit: 'sky', helmet: 'black-gold' });
  });
});

describe('where a career begins', () => {
  it('a higher league starts older, better and richer; the points are given out by the player', () => {
    const player = { name: 'A', country: 'POL' };
    const all = CAREER_LEVELS.map((level) => newCareer({ seed: 1, strength: 100, player, level }));
    const mean = (c: CareerState): number => SKILLS.reduce((a, s) => a + c.skills[s], 0) / SKILLS.length;
    for (let i = 1; i < all.length; i++) {
      expect(mean(all[i]!)).toBeGreaterThan(mean(all[i - 1]!) + 5);
      expect(all[i]!.money).toBeGreaterThan(all[i - 1]!.money);
      expect(parseCareer(JSON.stringify(all[i]))).toEqual(all[i]);
    }
    const s = skillsFrom('fis', { inrun: 0, takeoff: 25, flight: 15, landing: 0, stamina: 0 });
    expect(s).toEqual({ inrun: 34, takeoff: 59, flight: 49, landing: 34, stamina: 34 });
    expect(newCareer({ seed: 1, strength: 100, player, level: 'fis', skills: s }).skills).toEqual(s);
  });
});
