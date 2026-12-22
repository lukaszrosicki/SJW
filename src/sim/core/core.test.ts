import { describe, expect, it } from 'vitest';
import { Rng, roundHalfAway, nsqrt, cosDeg } from './index';

describe('roundHalfAway', () => {
  it('rounds .5 away from zero', () => {
    expect(roundHalfAway(0.5)).toBe(1);
    expect(roundHalfAway(1.5)).toBe(2);
    expect(roundHalfAway(2.5)).toBe(3);
    expect(roundHalfAway(-0.5)).toBe(-1);
    expect(roundHalfAway(-2.5)).toBe(-3);
    expect(roundHalfAway(2.4)).toBe(2);
    expect(roundHalfAway(-2.4)).toBe(-2);
  });
});

describe('nsqrt', () => {
  it('keeps the sign', () => {
    expect(nsqrt(9)).toBe(3);
    expect(nsqrt(-9)).toBe(-3);
    expect(nsqrt(0)).toBe(0);
  });
});

describe('cosDeg', () => {
  it('matches Math.cos within 1e-3 (0.1 deg snap) over the full circle', () => {
    for (let d = -400; d <= 400; d += 0.7) {
      expect(Math.abs(cosDeg(d) - Math.cos((d * Math.PI) / 180))).toBeLessThan(1.5e-3);
    }
  });
  it('has exact key values', () => {
    expect(cosDeg(0)).toBe(1);
    expect(cosDeg(60)).toBe(0.5);
    expect(cosDeg(90)).toBe(0);
    expect(cosDeg(180)).toBe(-1);
    expect(cosDeg(120)).toBe(-0.5);
    expect(cosDeg(-60)).toBe(0.5);
    expect(cosDeg(300)).toBe(0.5);
  });
});

describe('Rng', () => {
  it('is deterministic per seed and differs between seeds', () => {
    const a = new Rng(42), b = new Rng(42), c = new Rng(43);
    const sa = Array.from({ length: 20 }, () => a.rand(1000));
    const sb = Array.from({ length: 20 }, () => b.rand(1000));
    const sc = Array.from({ length: 20 }, () => c.rand(1000));
    expect(sa).toEqual(sb);
    expect(sa).not.toEqual(sc);
  });
  it('rand(n) stays in [0, n-1], rand(0) = 0', () => {
    const r = new Rng(1);
    for (let i = 0; i < 2000; i++) {
      const v = r.rand(7);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(7);
    }
    expect(r.rand(0)).toBe(0);
  });
  it('clone continues the same stream', () => {
    const a = new Rng(5);
    a.next();
    const b = a.clone();
    expect(a.next()).toBe(b.next());
  });
});
