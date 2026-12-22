import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { profileFromMeters, speedKmh, toMeters, toPixels, type HillDefinition } from '../sim';
import { TrainingSession, type TrainingHill } from '../game/session';

const ids = (JSON.parse(readFileSync('src/testdata/hills-v1/index.json', 'utf8')) as { hills: string[] }).hills;

describe('HillDefinition: profile in metres', () => {
  it('interpolates sparse points (a generated hill needs no point per column)', () => {
    const def: HillDefinition = {
      schemaVersion: 1, id: 't', name: 't', author: '', kr: 90, hs: 108, pk: 0.8, plsave: 0.1, vxfinal: 130, gates: 30,
      takeoffEdgeX: 100, takeoffEdgeY: 50,
      profile: [[-20, -2], [0, 0], [0.2 * 400, 0.2 * 200]], // s = 0.2 m/px: flat inrun slope, then 1:2 descent
      scenery: { bkbright: 100, bkmirror: false },
    };
    const p = profileFromMeters(def);
    expect(p.groundY[100]).toBe(50);
    expect(p.groundY[300]).toBe(150);
    expect(p.groundY[500]).toBe(250); // flat extension would be 250 too: the last segment ends at column 500
    expect(p.groundY[1300]).toBe(250);
    expect(p.groundY[0]).toBe(40); // first point is at column 0 (−20 m / 0.2 = −100 px)
  });

  it('metre <-> pixel conversion round-trips', () => {
    const p = profileFromMeters(JSON.parse(readFileSync(`src/testdata/hills-v1/${ids[0]}.json`, 'utf8')) as HillDefinition);
    const [xm, ym] = toMeters(p, 400, 123);
    const [x, y] = toPixels(p, xm, ym);
    expect(x).toBeCloseTo(400, 9);
    expect(y).toBeCloseTo(123, 9);
    expect(toMeters(p, p.takeoffEdgeX, p.takeoffEdgeY)).toEqual([0, 0]);
  });
});

describe('speed in km/h (speedX · pk · 0.63)', () => {
  it('Kuopio, gate 15: ≈ 83 km/h at the take-off; Planica ≈ 113', () => {
    const at = (name: string): number => {
      const def = JSON.parse(readFileSync(`src/testdata/hills-v1/${name}.json`, 'utf8')) as HillDefinition;
      const hill: TrainingHill = { def, profile: profileFromMeters(def) };
      const s = new TrainingSession([hill], () => 1, null);
      let top = 0;
      s.tick({ takeoffHeld: false, event: 'right' });
      for (let i = 0; i < 3000 && s.stage === 'inrun'; i++) {
        top = Math.max(top, speedKmh(s.jump.speedX, def.pk));
        s.tick({ takeoffHeld: false, event: null });
      }
      return top;
    };
    expect(Math.abs(at('kuopio') - 83)).toBeLessThanOrEqual(1);
    expect(Math.abs(at('planica') - 113)).toBeLessThanOrEqual(1);
  });
});
