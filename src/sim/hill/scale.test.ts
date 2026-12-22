import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { metersPerUnitForK, pkForK } from './scale';
import type { HillDefinition } from './definition';

describe('grid scale from K (rule of 2026-11-26)', () => {
  it('0.25 m per unit from K 120 up, 0.25 · (K/120)^0.4 below; pk = 4 · m/unit', () => {
    for (const k of [120, 125, 185, 240]) expect(metersPerUnitForK(k)).toBe(0.25);
    expect(metersPerUnitForK(90)).toBeCloseTo(0.223, 3);
    expect(metersPerUnitForK(40)).toBeCloseTo(0.161, 3);
    expect(metersPerUnitForK(15)).toBeCloseTo(0.109, 3);
    for (const k of [15, 70, 90, 120, 185, 240]) expect(metersPerUnitForK(k)).toBe(pkForK(k) / 4);
    expect(() => pkForK(0)).toThrow();
  });

  // The old rule (0.2226 at K120) matched the pk of all 20 SJ3 originals within 7 %. The new one does not try to: above K120 it
  // is one fixed scale, so e.g. Planica (K185, pk/4 0.265) is 6 % finer. Worst originals are 16 % off (Zakopane).
  it('stays within 17 % of the pk of the 20 SJ3 originals', () => {
    const ids = (JSON.parse(readFileSync('src/testdata/hills-v1/index.json', 'utf8')) as { hills: string[] }).hills;
    expect(ids.length).toBe(20);
    for (const id of ids) {
      const d = JSON.parse(readFileSync(`src/testdata/hills-v1/${id}.json`, 'utf8')) as HillDefinition;
      expect(Math.abs(pkForK(d.kr) / d.pk - 1), id).toBeLessThan(0.17);
    }
  });
});
