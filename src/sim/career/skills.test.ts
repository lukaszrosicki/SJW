// Calibration of the career skills on the bots (docs/23 §5.3).
import { describe, expect, it } from 'vitest';
import { Competition, type Level } from '../competition';
import { BOTS, NEUTRAL_MODS, createModernJump, jumpWithBot, type ModernMods } from '../modern';
import { fixture, MODERN_HILLS } from '../modern/fixtures';
import { SKILLS, type Skills } from './model';
import { careerMods, conditionFactor, type GearBonus } from './skills';

const all = (v: number): Skills => Object.fromEntries(SKILLS.map((s) => [s, v])) as Skills;
const gear = (v: number): GearBonus => all(v);

function hill(id: string) {
  const f = fixture(id, MODERN_HILLS.find((h) => h.id === id)!.params);
  const field = (level: Level) => {
    const c = new Competition({ profile: f.profile, track: f.track, hs: f.def.hs }, { seed: 5, difficulty: { level, strength: 100 } });
    return { gate: c.juryGate, distances: c.entrants.filter((e) => e.id > 0).map((e) => c.simulate(e.id).distanceDm / 10) };
  };
  const jump = (gate: number, mods: ModernMods) =>
    jumpWithBot(() => createModernJump(f.track, { gate, seed: 100, wind: { mean: 0, sigma: 0, gustRate: 0 }, mods }), BOTS.ideal!).distance;
  /** the place of a perfect jump by distance among the CPU field */
  const place = (level: Level, mods: ModernMods): number => {
    const x = field(level);
    const d = jump(x.gate, mods);
    return 1 + x.distances.filter((v) => v > d).length;
  };
  return { jump: (m: ModernMods) => jump(field('wc').gate, m), place };
}

describe('career mods', () => {
  it('are neutral for top skills in the best equipment', () => {
    expect(careerMods(all(100), gear(1))).toEqual(NEUTRAL_MODS);
  });

  it('tiredness and the late round take less from a fit jumper', () => {
    const fit = { ...all(50), stamina: 100 };
    const weak = { ...all(50), stamina: 0 };
    expect(conditionFactor(fit, { late: true })).toBe(1);
    expect(conditionFactor(weak, { late: true })).toBeLessThan(1);
    expect(conditionFactor(weak, { fatigue: 1 })).toBeLessThan(conditionFactor(fit, { fatigue: 1 }));
  });

  for (const id of ['k90', 'k120']) {
    it(`${id}: a junior's perfect jump is in the last quarter of the World Cup, the elite wins`, () => {
      const h = hill(id);
      expect(h.place('wc', careerMods(all(30)))).toBeGreaterThanOrEqual(55);
      expect(h.place('jun', careerMods(all(40), gear(0.25)))).toBeLessThanOrEqual(5);
      expect(h.place('wc', careerMods(all(90), gear(1)))).toBeLessThanOrEqual(3);
    });

    it(`${id}: better skills and equipment jump further`, () => {
      const h = hill(id);
      const d = [careerMods(all(30)), careerMods(all(60)), careerMods(all(90)), careerMods(all(90), gear(1))].map(h.jump);
      expect([...d].sort((a, b) => a - b)).toEqual(d);
      expect(new Set(d).size).toBe(4);
    });
  }
});
