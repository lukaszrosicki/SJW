// The coach (game/coach.ts): what he says follows from the jump, and the metres from the same jump without the mistake.
import { describe, expect, it } from 'vitest';
import { BOTS, createModernJump, jumpWithBot, styleCuts, type Bot } from '../sim/modern';
import { MODERN_HILLS, fixture } from '../sim/modern/fixtures';
import { LESSON_JUMPS, reviewJump, tipFor } from './coach';

const f = fixture('k120', MODERN_HILLS.find((h) => h.id === 'k120')!.params);
const o = { track: f.track, gate: 12, seed: 7, wind: { mean: 0, sigma: 0, gustRate: 0 } };
const jump = (patch: Partial<Bot> = {}) => jumpWithBot(() => createModernJump(o.track, o), { ...BOTS.ideal!, ...patch });

describe('coach review', () => {
  it('a perfect jump has three full marks and no fault', () => {
    const r = reviewJump(jump({ landTicks: 33 }), o);
    expect(r.rows.map((x) => x.grade)).toEqual([3, 3, 3]);
    expect(r.fault).toBe('none');
  });
  it('names the mistake that cost the most, with its metres', () => {
    const late = reviewJump(jump({ lead: 5 }), o);
    expect(late.fault).toBe('late');
    expect(late.rows[0]!.note).toMatch(/za późno · −\d+\.\d m/);
    expect(reviewJump(jump({ lead: 28 }), o).fault).toBe('early');
    expect(reviewJump(jump({ lead: 0 }), o).fault).toBe('noTakeoff');
    expect(reviewJump(jump({ lo: 120, hi: 160 }), o).fault).toBe('high');
    expect(reviewJump(jump({ landing: 'twoFeet' }), o).rows[2]!.grade).toBe(1);
  });
  it('a landing that was not finished costs marks and is said', () => {
    const j = jump({ landTicks: 20 });
    expect(j.fall).toBe('none');
    expect(styleCuts(j).landing).toBeGreaterThan(0);
    expect(reviewJump(j, o).fault).toBe('telemark');
    expect(styleCuts(jump({ landTicks: 33 })).total).toBe(0);
  });
  it('without the conditions (forced wind) it invents no metres', () => {
    expect(reviewJump(jump({ lead: 5 }), null).line).not.toContain('W tych warunkach');
  });
});

describe('coach tip', () => {
  const at = (c: Partial<Parameters<typeof tipFor>[0]>) => tipFor({ last: null, jumps: 10, wind: null, ...c });
  it('teaches the keys first, then speaks of the last mistake, the pair and the wind', () => {
    expect(at({ jumps: 0 })).toContain('↑');
    expect(at({ last: 'late' })).toContain('wcześniej');
    expect(at({ duel: { name: 'X', result: '121.5 m · 130.2' } })).toContain('121.5 m');
    expect(at({ wind: { mean: 1.2, sigma: 0, gustRate: 0 } })).toContain('pod narty');
    expect(LESSON_JUMPS).toBeGreaterThan(1);
  });
});
