// The snowy firs of the foreground (one fir = a few shapes; the forests of the planes use landscape/trees.ts).
import { type Painter, type Pt } from '../path';
import type { VecPalette } from '../palette';
import type { Rng } from '../rng';

/**
 * A fir with snow on every tier: each tier is a flat-shaded triangle with drooping tips, split into a lit left half and a
 * shadowed right half; the snow lies on its upper part.
 */
export function snowyFir(g: Painter, pal: VecPalette, rng: Rng, x: number, base: number, h: number): void {
  const t = pal.tree;
  const tiers = h > 34 ? 5 : h > 20 ? 4 : 3;
  const w = h * rng.range(0.5, 0.62);
  g.rect(x - h * 0.035, base - h * 0.16, h * 0.07, h * 0.18, t.trunk);
  const crown = h * 0.92;
  const top = base - h;
  // bottom tier first, so every higher one overlaps the one below
  for (let i = tiers - 1; i >= 0; i--) {
    const ty = top + (crown * i) / (tiers + 0.9);
    const by = top + (crown * (i + 1.9)) / (tiers + 0.9);
    const half = (w / 2) * (0.42 + (0.58 * (i + 1)) / tiers) * rng.range(0.9, 1.08);
    const th = by - ty;
    const lean = rng.range(-0.03, 0.03) * w;
    const l: Pt = [x - half, by + th * 0.06];
    const r: Pt = [x + half, by - th * 0.02];
    g.poly([[x, ty], l, [x - half * 0.42, by - th * 0.12], [x + lean, by + th * 0.05]], t.lit);
    g.poly([[x, ty], [x + lean, by + th * 0.05], [x + half * 0.46, by - th * 0.14], r], t.shade);
    // snow: from the tip down about half of the tier, with a ragged lower edge
    const sy = (f: number): number => ty + th * f;
    g.poly([[x, ty], [x - half * 0.7, sy(0.72)], [x - half * 0.42, sy(0.6)], [x - half * 0.24, sy(0.76)], [x + lean * 0.5, sy(0.46)]], t.snow);
    g.poly([[x, ty], [x + lean * 0.5, sy(0.46)], [x + half * 0.2, sy(0.64)], [x + half * 0.34, sy(0.48)], [x + half * 0.6, sy(0.62)]], t.snowShade);
  }
}
