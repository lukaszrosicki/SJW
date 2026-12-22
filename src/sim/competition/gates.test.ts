// The gates of a competition by the place in the start order, and the points of a ski flying hill (docs/17 §5, docs/01 §8).
import { describe, expect, it } from 'vitest';
import { MODERN_HILLS, fixture } from '../modern/fixtures';
import { distancePoints } from '../scoring';
import { NEUTRAL_MODS as NEUTRAL } from '../modern';
import { gatePoints } from './compensation';
import { Competition, isHuman } from './competition';

const f = fixture('k120', MODERN_HILLS.find((h) => h.id === 'k120')!.params);
const make = (ko = false): Competition => new Competition({ profile: f.profile, track: f.track, hs: f.def.hs }, { seed: 7, ko });

describe('gates by the place in the round', () => {
  it('starts the weaker ones higher and takes the points for it', () => {
    const c = make();
    const gates = c.order.map((id) => c.startGate(id));
    expect(gates[0]).toBeGreaterThan(c.juryGate);
    expect(gates.at(-1)).toBe(c.juryGate);
    expect([...gates].sort((a, b) => b - a)).toEqual(gates);
    const rec = c.simulate(c.order[0]!);
    expect(rec.gate).toBe(gates[0]);
    expect(rec.gatePoints).toBe(gatePoints(gates[0]!, c.juryGate, c.factors, 120));
    expect(rec.gatePoints).toBeLessThan(0);
  });

  it('gives the two of a knockout pair the same gate', () => {
    const c = make(true);
    while (c.current !== null) c.submit(c.simulate(c.current));
    c.nextRound();
    for (const p of c.pairs()) expect(c.startGate(p.high)).toBe(c.startGate(p.low));
  });
});

it('outside the career nobody has skills or equipment: a human jumps without modifiers', () => {
  const c = make();
  expect(c.spec(c.order.find(isHuman)!).mods ?? NEUTRAL).toEqual(NEUTRAL);
});

describe('points of the distance', () => {
  it('gives 60 at K, on a ski flying hill 120 and 1.2 a metre', () => {
    expect(distancePoints(1200, 120)).toBe(600);
    expect(distancePoints(800, 120)).toBe(0);
    expect(distancePoints(2000, 200)).toBe(1200);
    expect(distancePoints(2100, 200)).toBe(1320);
    expect(distancePoints(1850, 185)).toBe(1200);
  });
});
