import { describe, expect, it } from 'vitest';
import { SKILLS, type Skills } from './model';
import { BREAK_PT, EVENT_PT, ageFactor, decline, formFactor, nextFatigue, placeFactor, train } from './training';

const all = (v: number): Skills => Object.fromEntries(SKILLS.map((s) => [s, v])) as Skills;
const plan = { main: 'flight', second: 'takeoff' } as const;
const gained = (a: Skills, b: Skills): number => SKILLS.reduce((s, k) => s + b[k] - a[k], 0);

describe('training', () => {
  it('follows the plan', () => {
    const s = train(all(30), plan, 30);
    expect([s.flight, s.takeoff, s.inrun]).toEqual([45, 39, 32]);
  });

  it('a higher skill is dearer and 100 is the end', () => {
    expect(gained(all(80), train(all(80), plan, 30))).toBeLessThan(gained(all(30), train(all(30), plan, 30)));
    expect(train(all(99), plan, 1000)).toEqual(all(100));
  });

  it('place, form and age', () => {
    expect([placeFactor(1), placeFactor(75), placeFactor(null)]).toEqual([1.5, 0.5, 0.5]);
    expect(formFactor([40, 50])).toBe(1);
    expect(formFactor([2, 5, 9])).toBeCloseTo(1.2);
    expect([ageFactor(17), ageFactor(27), ageFactor(33), ageFactor(33, 3)]).toEqual([1.2, 1, 0.5, 1]);
    expect(decline(all(80), 30)).toEqual(all(80));
    expect(decline(all(80), 31).inrun).toBe(77);
    expect(decline(all(80), 31, 3)).toEqual(all(80));
  });

  it('a junior season takes the skills towards the second league', () => {
    let s = all(30);
    for (let i = 0; i < 8; i++) s = train(s, plan, EVENT_PT.jun, () => ageFactor(16));
    s = train(s, plan, BREAK_PT, () => ageFactor(16));
    const mean = gained(all(0), s) / SKILLS.length;
    expect(mean).toBeGreaterThan(40);
    expect(mean).toBeLessThan(48);
  });

  it('fatigue grows with the competitions, less with stamina', () => {
    let weak = 0;
    let fit = 0;
    for (let i = 0; i < 6; i++) {
      weak = nextFatigue(weak, 20);
      fit = nextFatigue(fit, 90);
    }
    expect(weak).toBeGreaterThan(fit);
    expect(weak).toBeLessThanOrEqual(1);
  });
});
