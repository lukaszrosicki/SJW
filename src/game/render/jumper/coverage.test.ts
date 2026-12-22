import { describe, expect, it } from 'vitest';
import { CoverTracker, LANDING_TICKS, coverPhase, coverText, coveredShare } from './coverage';

const air = (ticks: number, height = 40) => ({ ponn: 25, bodyAngle: 0, ticks, height });
/** RGBA pixels with the given alphas */
const px = (...alphas: number[]): Uint8ClampedArray => new Uint8ClampedArray(alphas.flatMap((a) => [0, 0, 0, a]));

describe('what the front layers hide', () => {
  it('counts the solid pixels of the jumper only; a half transparent cover counts half', () => {
    expect(coveredShare(px(255, 255, 0, 255), px(255, 0, 255, 0))).toBeCloseTo(1 / 3);
    expect(coveredShare(px(255, 255), px(128, 128))).toBeCloseTo(128 / 255);
    expect(coveredShare(px(0, 100), px(255, 255))).toBeNull();
  });

  it('knows the flight from the landing, which ends 1.5 s after the touchdown', () => {
    expect(coverPhase({ air: air(3) })?.phase).toBe('flight');
    expect(coverPhase({ extra: { t: 0 } })?.phase).toBe('landing');
    expect(coverPhase({ extra: { t: LANDING_TICKS } })).toBeNull();
    expect(coverPhase({})).toBeNull();
  });

  it('one sample per tick; counters that went back start a new jump', () => {
    const t = new CoverTracker();
    const feed = (key: string, tick: number, share: number): void => {
      if (t.wants(key, tick)) t.add('flight', share);
    };
    feed('f1', 1, 0.6);
    feed('f1', 1, 0.6);
    feed('f2', 2, 0);
    expect(t.summary(1).flight).toEqual({ frames: 2, covered: 1, mean: 0.3, max: 0.6 });
    expect(t.summary(1).warning).toBe(true);
    feed('f0', 0, 0);
    expect(t.summary(1).flight.frames).toBe(1);
    expect(t.summary(1).warning).toBe(false);
    expect(coverText(t.summary(1))).toContain('lądowanie: jeszcze nie zmierzone');
    expect(coverText(t.summary(0))).toContain('brak warstw z przodu');
    expect(coverText(new CoverTracker().summary(2))).toContain('zmierzę w locie');
  });
});
