import { describe, expect, it } from 'vitest';
import { COMP_TIMES, newSeason, timeFromSeed, validateCalendar, type CalendarDef, type HillInfo } from '.';

const hills = new Map<string, HillInfo>([['a', { id: 'a', name: 'A', k: 120, hs: 140 }]]);

describe('time of day (step 4b)', () => {
  it('follows the seed: same seed, same time; all of them come up', () => {
    expect(timeFromSeed(42, 3)).toBe(timeFromSeed(42, 3));
    const seen = new Map<string, number>();
    for (let i = 0; i < 2000; i++) {
      const t = timeFromSeed(1234, i);
      seen.set(t, (seen.get(t) ?? 0) + 1);
    }
    expect([...seen.keys()].sort()).toEqual([...COMP_TIMES].sort());
    // shares near 35/22 %
    expect((seen.get('day') ?? 0) / 2000).toBeCloseTo(0.35, 1);
    expect((seen.get('dusk') ?? 0) / 2000).toBeCloseTo(0.22, 1);
  });

  it('a season takes the calendar time, else the seed one', () => {
    const cal: CalendarDef = { version: 1, id: 't', name: 'T', events: [{ hill: 'a', time: 'night' }, { hill: 'a' }] };
    expect(validateCalendar(cal, hills)).toEqual([]);
    const s = newSeason({ seed: 7, difficulty: { level: 'wc', strength: 100 }, players: [{ name: 'X', country: 'POL' }], calendar: cal, hills });
    expect(s.calendar[0]!.time).toBe('night');
    expect(s.calendar[1]!.time).toBe(timeFromSeed(7, 1));
  });

  it('rejects an unknown time', () => {
    const cal = { version: 1, id: 't', name: 'T', events: [{ hill: 'a', time: 'noon' }] } as unknown as CalendarDef;
    expect(validateCalendar(cal, hills)[0]).toContain('unknown time');
  });
});
