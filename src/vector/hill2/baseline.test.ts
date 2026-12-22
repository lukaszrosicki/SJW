// Scenery 2.0 characterization of the three representative hills (+ Lahti as a control), docs/scenery/AUDIT.md §3. The
// physics data, the drawn profile, the P/K/HS points and the ideal jumps must stay exactly as they were: the visual builder only
// reads them. The scene hashes are golden values of the picture: change them only together with an intended change of it.
import { describe, expect, it } from 'vitest';
import { idealStats } from '../../sim';
import { hillLines } from '../frame';
import { loadTestHill } from './testHills';
import { normalizeVector } from '../recipe';
import { buildScene, sceneHash } from '../scene';

const fnv = (t: string): string => {
  let h = 0x811c9dc5;
  for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, '0');
};
const r2 = (v: number): number => Math.round(v * 100) / 100;

const GOLDEN = [
  { id: 'k40', edge: [308, 144], cols: 1301, gy: '711a2d07', px: '5d22e7f4', P: [24.8, 9.83], K: [35.85, 17.85], HS: [42.7, 21.98], ideal: [40.13, 38.5, 41], scene: 'b1442b9b' },
  { id: 'k120', edge: [308, 144], cols: 1540, gy: 'd59082b2', px: 'e1373439', P: [75.1, 27.65], K: [108.3, 51.75], HS: [128.9, 64.2], ideal: [119.9, 115, 124], scene: '53d0270a' },
  { id: 'k240', edge: [308, 144], cols: 2359, gy: '3c476247', px: '8b802c2f', P: [150.9, 53.29], K: [217.45, 101.61], HS: [258.75, 126.56], ideal: [240.03, 217.5, 261], scene: '5a1e0eff' },
  { id: 'lahti', edge: [348, 160], cols: 1701, gy: '335509fb', px: '0da7200d', P: [57.4, 17.5], K: [82.5, 36.09], HS: [97.85, 45.77], ideal: [95.15, 87, 99.5], scene: '2ce04412' },
] as const;

describe('scenery 2.0 baseline: physics and picture of the representative hills', () => {
  for (const g of GOLDEN) {
    const h = loadTestHill(g.id);
    it(`${g.id}: grid table, drawn profile, edge and P/K/HS are unchanged`, () => {
      const gy = Array.from(h.hill.profile.groundY);
      expect(gy.length).toBe(g.cols);
      expect(fnv(JSON.stringify(gy))).toBe(g.gy);
      expect(fnv(JSON.stringify(h.pack.imp.profilePx))).toBe(g.px);
      expect([h.hill.def.takeoffEdgeX, h.hill.def.takeoffEdgeY]).toEqual(g.edge);
      const rep = h.pack.imp.report;
      expect([r2(rep.P!.x), r2(rep.P!.y)]).toEqual(g.P);
      expect([r2(rep.K!.x), r2(rep.K!.y)]).toEqual(g.K);
      expect([r2(rep.HS!.x), r2(rep.HS!.y)]).toEqual(g.HS);
    });
    it(`${g.id}: ideal Classic jumps (gate 15, 20 seeds) land where they did`, () => {
      const st = idealStats(h.hill.profile, h.hill.def.hs, 20);
      expect([r2(st.mean), st.min, st.max, st.overHs, st.falls]).toEqual([...g.ideal, 0, 0]);
    });
    it(`${g.id}: the drawn profile is within half a grid px of the physics column table`, () => {
      const L = hillLines(h.frame.input);
      const gy = h.hill.profile.groundY;
      for (let x = Math.ceil(L.start) + 1; x < Math.floor(L.end) - 1; x++) {
        if (Math.abs(x - L.edge) <= 1) continue;
        expect(Math.abs(L.profile(x) - (gy[x] as number))).toBeLessThanOrEqual(0.5);
      }
    });
    it(`${g.id}: the vector scene (recipe of the file) is unchanged`, () => {
      expect(sceneHash(buildScene(normalizeVector(h.cfg.vector), h.frame))).toBe(g.scene);
    });
  }
});
