import { describe, expect, it } from 'vitest';
import { ITEMS, buy, itemById, newCareer, type CareerState } from '../sim/career';
import { fixture, MODERN_HILLS } from '../sim/modern/fixtures';
import { gearMetres } from './gearPreview';

const hills = MODERN_HILLS.map((h) => fixture(h.id, h.params));
const make = (): CareerState => ({ ...newCareer({ seed: 5, strength: 100, player: { name: 'A', country: 'POL' } }), level: 'wc', money: 1e6 });

describe('gear preview', () => {
  it('is deterministic, and no item is better in a lower tier', () => {
    for (const hill of hills) {
      const c = make();
      const base = gearMetres(c, null, hill);
      expect(gearMetres(c, null, hill)).toBe(base);
      for (const slot of ['skis', 'suit', 'helmet', 'boots']) {
        let last = base;
        for (let t = 1; t <= 8; t++) {
          const m = gearMetres(c, itemById(`${slot}-t${t}`)!, hill);
          expect(m).toBeGreaterThanOrEqual(last - 0.5);
          last = m;
        }
      }
    }
  });

  it('replaces the worn item of the slot, and the best skis show', () => {
    const hill = hills[1]!;
    const c = make();
    expect(gearMetres(c, itemById('skis-t8')!, hill)).toBeGreaterThan(gearMetres(c, null, hill));
    const worn = buy(c, 'skis-t8');
    expect(gearMetres(worn, null, hill)).toBe(gearMetres(c, itemById('skis-t8')!, hill));
    expect(gearMetres(worn, itemById('skis-t1')!, hill)).toBeLessThan(gearMetres(worn, null, hill));
  });

  it('is fast', () => {
    const hill = hills[hills.length - 1]!;
    const c = make();
    gearMetres(c, null, hill);
    const t = performance.now();
    for (const item of ITEMS) gearMetres(c, item, hill);
    const ms = (performance.now() - t) / ITEMS.length;
    console.log(`gearMetres ${ms.toFixed(2)} ms`);
    expect(ms).toBeLessThan(50); // about 5 ms; slack for a busy machine
  });
});
