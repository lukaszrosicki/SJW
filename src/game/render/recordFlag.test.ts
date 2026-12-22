import { describe, expect, it } from 'vitest';
import { RECORD_PENNANT, pennantShape } from './recordFlag';
import { LINE_COLORS, hillLines } from '../hillLines';

describe('record marker (step 4b)', () => {
  it('is a pole with a pennant at the top, clear of the snow and lower than a flag on the stands', () => {
    const p = RECORD_PENNANT;
    expect(p.poleH).toBeLessThan(20);
    for (const t of [0, 300, 700, 1100]) {
      for (const [dx, dy] of pennantShape(p, t).outline) {
        expect(dx).toBeGreaterThanOrEqual(0);
        expect(dy).toBeLessThanOrEqual(p.poleH);
        expect(dy).toBeGreaterThan(p.poleH / 2);
      }
    }
  });

  it('puts the record and the TV lines on the slope, nothing for missing distances', () => {
    expect(hillLines(null, null)).toEqual([]);
    const l = hillLines({ lead: 125, advance: 101.5, ko: null }, 131);
    expect(l.map((m) => [m.role, m.at])).toEqual([['record', 131], ['advance', 101.5], ['lead', 125]]);
    expect(l.find((m) => m.role === 'lead')?.color).toBe(LINE_COLORS.lead);
  });
});
