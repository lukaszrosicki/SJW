import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { polyY } from '../../../../tools/lib/snowLine.mjs';
import { buildPackHill } from '../../pack';
import { parsePackConfig } from '../../../vector/packLayers';
import { planSlopeOverlay, slopeCurve, texelsPerGrid, zoneBands, type SlopeView } from './slopeOverlay';

const hill = (id: string) => {
  const cfg = parsePackConfig(JSON.parse(readFileSync(`src/testdata/pack/${id}.json`, 'utf8')));
  return { cfg, imp: buildPackHill(cfg, readFileSync(`src/testdata/${cfg.profile}`, 'utf8')).pack.imp };
};
const COLORS = { toK: 'blue', toHs: 'red' };

describe('slope overlay (zone lines in graphics pixels)', () => {
  it('uses the pixel of the art when it divides N, else screen pixels', () => {
    expect(texelsPerGrid(6, 3)).toBe(3);
    expect(texelsPerGrid(3, 3)).toBe(3);
    expect(texelsPerGrid(4, 3)).toBe(4);
    expect(texelsPerGrid(6, 1)).toBe(6);
  });

  for (const id of ['k15', 'k120', 'k240', 'kuusamo']) {
    it(`${id}: the lines lie on the line the art is baked along, within one graphics pixel`, () => {
      const { cfg, imp } = hill(id);
      const curve = slopeCurve(imp.def);
      const off = cfg.profileOffset ?? { dx: 0, dy: 0 };
      const ground = (imp.profilePx as [number, number][]).map(([x, y]) => [x + off.dx, y + off.dy] as [number, number]);
      const edge = imp.def.takeoffEdgeX;
      for (let x = edge + 3; x < ground[ground.length - 1]![0] - 3; x += 5.37) expect(Math.abs(curve.y(x) - polyY(ground, x)), `x ${x}`).toBeLessThan(1 / 3);
    });
  }

  it('blue from P to K, red from K to HS, one graphics pixel per column, no stairs of the physics grid', () => {
    const { imp } = hill('k120');
    const d = imp.def;
    const curve = slopeCurve(d);
    const k = curve.columnAt(d.kr)!;
    expect(Math.hypot((k - d.takeoffEdgeX) * (d.pk / 4), (curve.y(k) - d.takeoffEdgeY) * (d.pk / 4))).toBeCloseTo(d.kr, 3);
    const n = 6;
    const view: SlopeView = { n, artK: 3, cx: Math.round((k - 60) * n), cy: Math.round((curve.y(k) - 100) * n), W: 120 * n, H: 200 * n };
    const rects = planSlopeOverlay(zoneBands((2 / 3) * d.kr, d.kr, d.hs, COLORS), curve, view);
    const blue = rects.filter((r) => r.color === 'blue');
    const red = rects.filter((r) => r.color === 'red');
    expect(blue.length).toBeGreaterThan(50);
    expect(red.length).toBeGreaterThan(50);
    expect(Math.max(...blue.map((r) => r.x))).toBeLessThan(Math.min(...red.map((r) => r.x)));
    for (const r of rects) expect([r.w, r.h, (r.x + view.cx) % 2, (r.y + view.cy) % 2]).toEqual([2, 12, 0, 0]);
    // on a steep stretch the grid draws steps of whole grid px (6 buffer px); here neighbours differ by 1–2 graphics px
    for (let i = 1; i < blue.length; i++) expect(Math.abs(blue[i]!.y - blue[i - 1]!.y)).toBeLessThanOrEqual(4);
  });

  it('a mark (for the TV lines) is a short piece centred on its distance; out of reach draws nothing', () => {
    const { imp } = hill('k90');
    const curve = slopeCurve(imp.def);
    const c = curve.columnAt(80)!;
    const view: SlopeView = { n: 3, artK: 3, cx: Math.round((c - 20) * 3), cy: Math.round((curve.y(c) - 20) * 3), W: 120, H: 120 };
    const rects = planSlopeOverlay([{ kind: 'mark', at: 80, color: 'lime', role: 'lead' }], curve, view);
    expect(rects.length).toBe(9);
    expect(Math.abs(rects[4]!.x + view.cx - c * 3)).toBeLessThanOrEqual(1.5);
    expect(planSlopeOverlay([{ kind: 'mark', at: 5000, color: 'lime', role: 'ko' }], curve, view)).toEqual([]);
  });
});
