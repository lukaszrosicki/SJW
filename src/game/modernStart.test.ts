// Modern target-speed model (docs/10 §3): the start position is graphics only; the speed at the edge is the hill's REAL target
// speed (typical for K, or set in the data) for the gate, with a small seeded spread and the modifiers; the flight runs on the
// physics speed (× the hill's speedScale) calibrated so that "good" at the real target lands at K.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePackConfig, type PackConfig } from '../vector/packLayers';
import { buildPackHill } from './pack';
import { modernTrack } from './session';
import { BOTS, createModernJump, gateSpeed, jumpWithBot, planGates, realSpeedKmh, stepModern, type Bot, type ModernJump, type ModernTrack } from '../sim/modern';
import { modelFrom, modernStartOf } from '../editor/state';

const cfg0 = parsePackConfig(JSON.parse(readFileSync('src/testdata/pack/k120.json', 'utf8')));
const svg = readFileSync(`src/testdata/${cfg0.profile}`, 'utf8');
const hillWith = (patch: Partial<PackConfig>) => buildPackHill({ ...structuredClone(cfg0), ...patch }, svg).hill;
const ride = (t: ModernTrack, p: Parameters<typeof createModernJump>[1]): ModernJump => {
  const j = createModernJump(t, p);
  for (let i = 0; i < 5000 && j.phase === 'inrun'; i++) stepModern(j, {});
  return j;
};
const kmhAt = (j: ModernJump): number => (j.takeoffSpeed / j.hill.speedScale) * 3.6;

describe('Modern: two speeds at the edge', () => {
  it('the real target speed is the typical one for K (K120 ≈ 92 km/h), and "good" at it lands at K', () => {
    const t = modernTrack(hillWith({}));
    expect(realSpeedKmh(120)).toBe(92);
    expect(t.vTarget * 3.6).toBeCloseTo(92, 6);
    expect(t.speedManual).toBe(false);
    const d = jumpWithBot(() => createModernJump(t, { gate: t.defaultGate, vEdge: t.vTarget }), BOTS.good as Bot).distance;
    expect(Math.abs(d - t.K)).toBeLessThan(1.5);
  });

  it('the start position does not change the speed at the edge', () => {
    const a = modernTrack(hillWith({}));
    const col = modernStartOf(modelFrom(structuredClone(cfg0), svg, 'k120'))!.col;
    const b = modernTrack(hillWith({ modernStartX: col - 90 }));
    expect(b.gateH[b.defaultGate - 1]).not.toBeCloseTo(a.gateH[a.defaultGate - 1] as number, 1);
    for (const seed of [1, 2, 3]) expect(kmhAt(ride(b, { gate: 15, seed }))).toBeCloseTo(kmhAt(ride(a, { gate: 15, seed })), 6);
    expect(b.speedScale).toBe(a.speedScale);
  });

  it('a gate is about half a km/h, the spread is small and seeded, the modifiers act on the real speed', () => {
    const t = modernTrack(hillWith({}));
    const step = (gateSpeed(t, 16) - gateSpeed(t, 15)) * 3.6;
    expect(step).toBeGreaterThan(0.3);
    expect(step).toBeLessThan(0.8);
    const speeds = Array.from({ length: 40 }, (_, i) => kmhAt(ride(t, { gate: 15, seed: i + 1 })));
    // three uniforms: at most ±3σ = ±0.75 km/h, mostly within ±σ
    for (const v of speeds) expect(Math.abs(v - 92)).toBeLessThanOrEqual(0.75 + 1e-9);
    expect(speeds.filter((v) => Math.abs(v - 92) <= 0.25).length).toBeGreaterThan(20);
    expect(new Set(speeds.map((v) => v.toFixed(3))).size).toBeGreaterThan(30);
    expect(kmhAt(ride(t, { gate: 15, seed: 5 }))).toBe(kmhAt(ride(t, { gate: 15, seed: 5 })));
    const plus = kmhAt(ride(t, { gate: 15, seed: 5, mods: { speedAdd: 1 / 3.6 } })) - kmhAt(ride(t, { gate: 15, seed: 5 }));
    expect(plus).toBeCloseTo(1, 6);
  });

  it('a target speed set in the hill data is the real one; the physics scale follows so that "good" still lands at K', () => {
    const t = modernTrack(hillWith({ modernSpeedKmh: 85 }));
    const auto = modernTrack(hillWith({}));
    expect(t.speedManual).toBe(true);
    expect(t.vTarget * 3.6).toBeCloseTo(85, 6);
    expect(t.speedScale).toBeGreaterThan(auto.speedScale);
    expect(t.vTarget * t.speedScale).toBeCloseTo(auto.vTarget * auto.speedScale, 2);
  });

  it('by default the gates hang from the top of the inrun; set by hand the default gate goes to that column', () => {
    const t = modernTrack(hillWith({}));
    expect(t.gateH.length).toBe(30);
    const top = Math.max(...t.inrun.pts.map((p) => -p[1]));
    expect(top - (t.gateH[29] as number)).toBeLessThan(0.1);
    const m = modelFrom({ ...structuredClone(cfg0), modernStartX: 120 }, svg, 'k120');
    const s = modernStartOf(m)!;
    expect(s.manual).toBe(true);
    expect(Math.abs(s.col - 120)).toBeLessThanOrEqual(1);
    const plan = planGates(t, { defaultH: 999 });
    expect(plan.gateH.length).toBe(plan.defaultGate);
  });
});
