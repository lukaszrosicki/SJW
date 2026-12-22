import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildPackHill } from '../../game/pack';
import { parsePackConfig } from '../../vector/packLayers';
import { SAFETY, checkSafety, colAtChord, idxToDeg, riskLevel, sampleAt, slopeStrip } from './safety';
import { idealSeries, idealStats, summarize, windForSeed } from '../ideal';
import { jumprisk } from '../poses';
import { profileFromMeters } from './definition';

const load = (id: string) => {
  const cfg = parsePackConfig(JSON.parse(readFileSync(`src/testdata/pack/${id}.json`, 'utf8')));
  return buildPackHill(cfg, readFileSync(`src/testdata/${cfg.profile}`, 'utf8'));
};

describe('slope and fall risk strip (H2)', () => {
  it('colours follow jumprisk (docs/01 §7)', () => {
    expect(riskLevel(jumprisk(32))).toBe('ok');
    expect(riskLevel(jumprisk(26))).toBe('ok');
    expect(riskLevel(jumprisk(24))).toBe('warn');
    expect(riskLevel(jumprisk(20))).toBe('bad');
    expect(idxToDeg(44)).toBeCloseTo(45, 5);
  });

  it.each(['kuopio', 'lahti', 'planica'])('%s: the strip covers the hill, K is found by chord', (id) => {
    const { hill, pack } = load(id);
    const strip = slopeStrip(hill.profile);
    expect(strip.length).toBeGreaterThan(300);
    expect(strip[0]!.x).toBeGreaterThan(0);
    const k = pack.config.base.kr;
    const c = colAtChord(hill.profile, k)!;
    const sm = sampleAt(hill.profile, c);
    expect(Math.hypot(sm.x, sm.y)).toBeGreaterThanOrEqual(k);
    expect(Math.hypot(sm.x, sm.y)).toBeLessThan(k + 1.5);
    const r = checkSafety(hill.profile, { p: (2 / 3) * k, k, hs: pack.config.base.hs! });
    expect(r.K?.idx).toBe(sm.idx);
    expect(r.dropOk).toBe(true);
  });

  it('flags a missing drop, a tilted table and a flat HS', () => {
    const { hill } = load('kuopio');
    const prof = { ...hill.profile, groundY: Int16Array.from(hill.profile.groundY) };
    const e = prof.takeoffEdgeX;
    for (let c = e + 1; c < prof.groundY.length; c++) prof.groundY[c] = (prof.groundY[c] as number) - 6; // no step any more
    const r = checkSafety(prof, { p: 80, k: 120, hs: 144 });
    expect(r.dropOk).toBe(false);
    expect(r.warnings.some((w) => /uskoku/.test(w))).toBe(true);
    const tilted = { ...hill.profile, groundY: Int16Array.from(hill.profile.groundY) };
    for (let c = e - 14; c <= e; c++) tilted.groundY[c] = (tilted.groundY[c] as number) + (c - e + 14);
    expect(checkSafety(tilted, { p: 80, k: 120, hs: 144 }).tableFlat).toBe(false);
    expect(SAFETY.dropPx).toBe(3);
  });
});

describe('ideal series with wind (H2)', () => {
  it('wind modes', () => {
    expect(windForSeed({ kind: 'off' }, 3, 10)).toBe(0);
    expect(windForSeed({ kind: 'seed' }, 3, 10)).toBeNull();
    expect(windForSeed({ kind: 'range', from: -3, to: 3 }, 0, 7)).toBe(-3);
    expect(windForSeed({ kind: 'range', from: -3, to: 3 }, 6, 7)).toBe(3);
    expect(windForSeed({ kind: 'range', from: -3, to: 3 }, 3, 7)).toBe(0);
  });
  it('a headwind carries further than a tailwind; the series sums up like idealStats', () => {
    const { hill } = load('kuopio');
    const p = hill.profile;
    const head = summarize(idealSeries(p, 8, { kind: 'range', from: 3, to: 3 }), 144);
    const tail = summarize(idealSeries(p, 8, { kind: 'range', from: -3, to: -3 }), 144);
    expect(head.mean).toBeGreaterThan(tail.mean + 3);
    const seed = idealSeries(p, 10, { kind: 'seed' });
    expect(summarize(seed, 144)).toEqual(idealStats(p, 144, 10));
  });
  it('the profile of a hill is not touched by the wind option', () => {
    const { hill } = load('lahti');
    expect(profileFromMeters(hill.def).groundY).toEqual(hill.profile.groundY);
  });
});
