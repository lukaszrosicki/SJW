// Trees of the landscape, many at a time (G06/G07 in their stage-2 form): flat fir silhouettes for the far planes and snowy
// green firs for the near ones. Every tree is added to paths collected per chunk of the layer, so a forest of hundreds of
// trees stays a handful of shapes (one per tone and chunk).
import { Painter, type Pt } from '../path';
import type { Rng } from '../rng';
import type { LandscapeTones } from './palette';
import { addPoly, Chunks } from './util';

/** a flat fir: a narrow stack of three tiers */
export function flatFir(c: Chunks, key: string, x: number, base: number, h: number, w: number): void {
  const top = base - h;
  const right: Pt[] = [
    [x + w * 0.22, top + h * 0.38], [x + w * 0.12, top + h * 0.36],
    [x + w * 0.36, top + h * 0.68], [x + w * 0.2, top + h * 0.66],
    [x + w * 0.5, base],
  ];
  const left = right.map(([px, py]) => [2 * x - px, py] as Pt).reverse();
  addPoly(c.at(key, x), [[x, top], ...right, ...left]);
}

/**
 * A snowy fir: 3–4 tiers, each a lit left half and a shaded right half with a snow cap on its upper part.
 * `row`: trees of a higher row are painted later (in front), so the snow of a back tree never lies on a front one
 */
export function snowFir(c: Chunks, rng: Rng, x: number, base: number, h: number, row = 0): void {
  const tiers = h > 16 ? 4 : 3;
  const w = h * rng.range(0.5, 0.62);
  const top = base - h;
  const crown = h * 0.94;
  addPoly(c.at(`${row}:trunk`, x), [[x - h * 0.04, base - h * 0.12], [x + h * 0.04, base - h * 0.12], [x + h * 0.04, base + 0.5], [x - h * 0.04, base + 0.5]]);
  for (let i = tiers - 1; i >= 0; i--) {
    const ty = top + (crown * i) / (tiers + 0.8);
    const by = top + (crown * (i + 1.8)) / (tiers + 0.8);
    const half = (w / 2) * (0.4 + (0.6 * (i + 1)) / tiers);
    const th = by - ty;
    addPoly(c.at(`${row}:lit`, x), [[x, ty], [x - half, by + th * 0.05], [x, by]]);
    addPoly(c.at(`${row}:shade`, x), [[x, ty], [x, by], [x + half, by - th * 0.02]]);
    const sy = ty + th * 0.55;
    addPoly(c.at(`${row}:snow`, x), [[x, ty], [x - half * 0.62, sy + th * 0.06], [x - half * 0.3, sy - th * 0.06], [x, sy + th * 0.02]]);
    addPoly(c.at(`${row}:snowShade`, x), [[x, ty], [x, sy + th * 0.02], [x + half * 0.3, sy - th * 0.08], [x + half * 0.58, sy + th * 0.04]]);
  }
}

/** paints the collected snowy firs: trunks, green halves, then the snow */
export function paintSnowFirs(g: Painter, t: LandscapeTones, c: Chunks, rows = 1): void {
  g.as('tree', () => {
    for (let r = 0; r < rows; r++) {
      for (const p of c.of(`${r}:trunk`)) g.fill(p, t.fir.trunk);
      for (const p of c.of(`${r}:lit`)) g.fill(p, t.fir.lit);
      for (const p of c.of(`${r}:shade`)) g.fill(p, t.fir.shade);
      for (const p of c.of(`${r}:snow`)) g.fill(p, t.fir.snow);
      for (const p of c.of(`${r}:snowShade`)) g.fill(p, t.fir.snowShade);
    }
  });
}
