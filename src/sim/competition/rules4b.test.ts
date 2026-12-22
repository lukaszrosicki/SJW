// Step 4b rules (docs/17 §5, docs/19): the own gate pays from 95% of HS on, the style notes drop under K (SJ3).
import { beforeAll, describe, expect, it } from 'vitest';
import { fixture, MODERN_HILLS, type FixtureHill } from '../modern/fixtures';
import { gatePoints, ownGateMinDm, ownGatePoints } from './compensation';
import { Competition, type JumpRecord } from './competition';
import { JURY_TOP, TOP_RISK, hillTuning, juryGateFor, measureBand, topAim } from './jury';

const hills = new Map<string, FixtureHill>();
beforeAll(() => {
  for (const h of MODERN_HILLS) hills.set(h.id, fixture(h.id, h.params));
});
const comp = (id: string, seed: number): Competition => {
  const f = hills.get(id) as FixtureHill;
  return new Competition({ profile: f.profile, track: f.track, hs: f.def.hs }, { seed });
};

describe('own gate (FIS 95% HS)', () => {
  const f = { headwind: 5, tailwind: 6, gate: 2 };
  it('pays for a lowered gate only from 95% of HS on, always takes for a higher one', () => {
    expect(ownGateMinDm(130)).toBe(1235);
    const full = gatePoints(12, 15, f, 120);
    expect(full).toBeGreaterThan(0);
    expect(ownGatePoints(12, 15, 15, 1234, 130, f, 120)).toBe(0);
    expect(ownGatePoints(12, 15, 15, 1235, 130, f, 120)).toBe(full);
    expect(ownGatePoints(17, 15, 15, 900, 130, f, 120)).toBe(gatePoints(17, 15, f, 120));
    expect(ownGatePoints(17, 15, 15, 1400, 130, f, 120)).toBeLessThan(0);
    // the gate the jury gave (17) counts whatever the distance, a lower own one only from 95% on
    expect(ownGatePoints(17, 17, 15, 900, 130, f, 120)).toBe(gatePoints(17, 15, f, 120));
    expect(ownGatePoints(14, 17, 15, 900, 130, f, 120)).toBe(gatePoints(17, 15, f, 120));
    expect(ownGatePoints(14, 17, 15, 1300, 130, f, 120)).toBe(gatePoints(14, 15, f, 120));
    expect(ownGatePoints(15, 15, 15, 1400, 130, f, 120)).toBe(0);
  });

  it('scores a jump from a lowered gate by its distance', () => {
    const c = comp('k90', 4);
    const id = c.current as number;
    const rec = c.simulate(id);
    const res = { distanceDm: rec.distanceDm, fall: rec.fall, score: { style: rec.style, distancePoints: rec.distancePoints } };
    const start = gatePoints(c.startGate(id), c.juryGate, c.factors, c.hill.profile.kr);
    const lower = c.score(id, res as never, 0, c.juryGate - 3);
    expect(lower.gatePoints).toBe(rec.distanceDm >= ownGateMinDm(c.hill.hs) ? gatePoints(c.juryGate - 3, c.juryGate, c.factors, c.hill.profile.kr) : start);
    const short = c.score(id, { ...res, distanceDm: ownGateMinDm(c.hill.hs) - 1 } as never, 0, c.juryGate - 3);
    expect(short.gatePoints).toBe(start);
    const far = c.score(id, { ...res, distanceDm: ownGateMinDm(c.hill.hs) } as never, 0, c.juryGate - 3);
    expect(far.gatePoints).toBeGreaterThan(0);
  });
});

describe('style notes under K (SJ3: −0.5 a judge for every 6 m under K + 5%)', () => {
  it('judges short jumps of a competition lower than jumps beyond K', () => {
    const c = comp('k90', 11);
    c.simulateRest();
    const K = c.hill.profile.kr;
    const clean = c.jumps.flatMap((m) => [...m.values()]).filter((j: JumpRecord) => !j.fall);
    const mean = (l: JumpRecord[]): number => l.reduce((a, j) => a + j.style, 0) / l.length;
    const short = clean.filter((j) => j.distanceDm / 10 < K - 15);
    const long = clean.filter((j) => j.distanceDm / 10 >= K - 3);
    expect(short.length).toBeGreaterThan(5);
    expect(long.length).toBeGreaterThan(5);
    // under K − 15 at least 3 deductions, from K − 3 at most 1: 2 × 0.5 by each of 3 counted judges
    expect(mean(long) - mean(short)).toBeGreaterThan(25);
    for (const j of short) expect(j.style).toBeLessThanOrEqual(3 * (195 - 15 + 5));
  });
});

describe('jury gate (SJ3 parity: the CPU top lands at K on average, where the landings stay safe)', () => {
  it('raises the gate above the speed-calibrated default as far as the aim and the safety allow', () => {
    for (const id of ['k90', 'k120', 'k185']) {
      const f = hills.get(id) as FixtureHill;
      const g = juryGateFor(f.profile, f.track);
      const aim = topAim(f.profile.kr, f.track.HS);
      const at = (gate: number) => measureBand(f.profile, f.track, gate, JURY_TOP, hillTuning(f.profile, f.track));
      const off = (gate: number) => Math.abs(at(gate).mean - aim);
      expect(g).toBeGreaterThan(f.track.defaultGate);
      expect(at(g).risk).toBeLessThanOrEqual(TOP_RISK);
      // 0.5% of K: `ease` gets its last correction after the gate is chosen
      expect(off(g)).toBeLessThanOrEqual(off(g - 1));
      expect(at(g + 1).risk > TOP_RISK || off(g + 1) >= off(g) - 0.005).toBe(true);
      expect(juryGateFor(f.profile, f.track)).toBe(g);
      expect(new Competition({ profile: f.profile, track: f.track, hs: f.def.hs }, { seed: 1 }).juryGate).toBe(g);
    }
  });
});
