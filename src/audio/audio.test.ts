// The generated sounds cannot be judged by a test, but their faults can: silence, clipping, a broken number, a seam in a loop.
import { describe, expect, it } from 'vitest';
import { DEFAULT_CONTEXT, PROPOSALS, SLOTS, renderKey, type Proposal, type RenderContext, type SoundSlot } from './catalogue';
import { SR, level, loopOf, peakOf, rand, rmsOf, white, wobble } from './dsp';
import { reactionOf, rideMix, windMix } from './mix';

const SMALL: RenderContext = { inrun: 'summer', stands: 'few' };

/**
 * What is rendered. A big crowd takes seconds, and the other test files run at the same time, so it is rendered only where it
 * checks something of its own: one reaction, and one proposal of the full background.
 */
function cases(slot: SoundSlot): [Proposal, RenderContext][] {
  if (slot.id === 'crowd.full') return [['b', SMALL]];
  if (slot.id === 'crowd.few') return [['a', SMALL]];
  if (slot.uses?.includes('stands')) return [...PROPOSALS.map((p): [Proposal, RenderContext] => [p, SMALL]), ...(slot.id === 'cheer.good' ? [['a', DEFAULT_CONTEXT] as [Proposal, RenderContext]] : [])];
  return PROPOSALS.flatMap((p) => [DEFAULT_CONTEXT, SMALL].map((c): [Proposal, RenderContext] => [p, c]));
}

/** the biggest step from one sample to the next */
const step = (x: Float32Array): number => {
  let m = 0;
  for (let i = 1; i < x.length; i++) m = Math.max(m, Math.abs(x[i]! - x[i - 1]!));
  return m;
};

describe('generated sounds', () => {
  for (const slot of SLOTS) {
    it(`${slot.id}: audible, not clipped${slot.kind === 'loop' ? ', no seam' : ', no click'}`, { timeout: 60000 }, () => {
      const done = new Set<string>();
      for (const [which, ctx] of cases(slot)) {
        const key = renderKey(slot, which, ctx);
        if (done.has(key)) continue;
        done.add(key);
        const pcm = slot.render(which, ctx);
        for (const c of pcm) {
          expect(c.every(Number.isFinite), key).toBe(true);
          expect(peakOf(c), key).toBeLessThanOrEqual(0.9);
          expect(rmsOf(c), key).toBeGreaterThan(0.002);
          expect(c.length / SR, key).toBeGreaterThan(0.5);
          if (slot.kind === 'loop') {
            expect(Math.abs(c[0]! - c[c.length - 1]!), `${key} seam`).toBeLessThanOrEqual(step(c));
          } else {
            expect(Math.abs(c[0]!), `${key} start`).toBeLessThan(0.02);
            expect(Math.abs(c[c.length - 1]!), `${key} end`).toBeLessThan(0.02);
          }
        }
      }
    });
  }

  it('the same slot gives the same samples every time', () => {
    const s = SLOTS.find((x) => x.id === 'landing.snow')!;
    expect(s.render('a', DEFAULT_CONTEXT)).toEqual(s.render('a', DEFAULT_CONTEXT));
  });

  it('A and B differ', () => {
    for (const s of SLOTS.filter((x) => x.kind === 'shot' && !x.uses?.includes('stands'))) {
      expect(s.render('a', DEFAULT_CONTEXT), s.id).not.toEqual(s.render('b', DEFAULT_CONTEXT));
    }
  });
});

describe('dsp', () => {
  it('a wobble repeats with its period and stays inside its range', () => {
    const w = wobble(rand(1), 4, 2, 10, 20);
    for (let t = 0; t < 4; t += 0.13) {
      expect(w(t)).toBeCloseTo(w(t + 4), 6);
      expect(w(t)).toBeGreaterThanOrEqual(10);
      expect(w(t)).toBeLessThanOrEqual(20);
    }
  });
  it('a loop has the asked length', () => {
    expect(loopOf(1, (n) => white(n, rand(2))).length).toBe(SR);
  });
  it('level reaches the loudness and never the ceiling', () => {
    const x = white(1000, rand(3));
    const [y] = level([x], 0.1);
    expect(rmsOf(y!)).toBeCloseTo(0.1, 2);
    const spike = new Float32Array(1000);
    spike[10] = 1;
    expect(peakOf(level([spike], 0.5)[0]!)).toBeLessThanOrEqual(0.89);
  });
});

describe('mix', () => {
  it('the ride grows louder, higher and brighter with the speed', () => {
    const slow = rideMix(20);
    const fast = rideMix(95);
    expect(rideMix(0).gain).toBe(0);
    expect(fast.gain).toBeGreaterThan(slow.gain);
    expect(fast.rate).toBeGreaterThan(slow.rate);
    expect(fast.cutoff).toBeGreaterThan(slow.cutoff);
  });
  it('the wind cross-fades and ignores its direction', () => {
    expect(windMix(0)).toEqual({ calm: 1, windy: 0 });
    expect(windMix(5).windy).toBeCloseTo(1, 6);
    expect(windMix(5).calm).toBeCloseTo(0, 6);
    expect(windMix(-2)).toEqual(windMix(2));
  });
  it('the stands react to a fall, a record and the distance', () => {
    const o = { distance: 120, k: 120, hs: 134, record: false, fall: false };
    expect(reactionOf({ ...o, distance: 100 })).toBe('weak');
    expect(reactionOf(o)).toBe('good');
    expect(reactionOf({ ...o, distance: 128 })).toBe('great');
    expect(reactionOf({ ...o, record: true })).toBe('record');
    expect(reactionOf({ ...o, record: true, fall: true })).toBe('fall');
  });
});
