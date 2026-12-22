// The firs of the foreground: always well below the profile so that they never hide the jumper.
import { Painter, Path, vertical } from '../path';
import type { VecPalette } from '../palette';
import type { VectorRecipe } from '../recipe';
import { makeRng } from '../rng';
import { span } from '../curve';
import type { HillLines, SceneFrame } from '../frame';
import { snowyFir } from './fir';

/** the foreground stays at least this far below the profile, px */
export const FRONT_CLEAR = 16;

/** one foreground fir: where it stands and how tall it is (exported for the test of the clearance rule) */
export interface FrontTree {
  x: number;
  y: number;
  h: number;
}

/** the highest row a foreground crown may reach at x: below the profile and below the structure of the hill */
export const frontRoof = (lines: HillLines, x: number): number =>
  x > lines.edge ? lines.bandBottom(x) + 6 : Math.max(lines.profile(x) + FRONT_CLEAR, lines.rampBase(x) + 10);

export function frontTrees(f: SceneFrame, r: VectorRecipe, lines: HillLines): FrontTree[] {
  const { w, h } = f.input;
  const rng = makeRng(r.seed, 81);
  const out: FrontTree[] = [];
  if (r.trees <= 0) return out;
  for (let gx = rng.range(0, 60); gx < w; gx += rng.range(150, 290) / r.trees) {
    const count = rng.int(1, 3);
    for (let k = 0; k < count; k++) {
      const x = gx + k * rng.range(16, 30);
      const th = rng.range(30, 62);
      const half = th * 0.34;
      const roof = Math.max(...span(x - half, x + half, 3).map((px) => frontRoof(lines, px)));
      const y = Math.max(roof + th, h - rng.range(-14, 46));
      if (y - th < h - 6) out.push({ x, y, h: th });
    }
  }
  return out.sort((a, b) => a.y - b.y);
}

export function frontLayer(g: Painter, pal: VecPalette, f: SceneFrame, r: VectorRecipe, lines: HillLines): void {
  frontTrees(f, r, lines).forEach((t, i) => {
    snowyFir(g, pal, makeRng(r.seed, 4000 + i), t.x, t.y, t.h);
    const s = t.h * 0.34;
    // a mound of snow at the foot
    g.fill(
      new Path().move(t.x - s, t.y + 4).cubic(t.x - s * 0.5, t.y - s * 0.34, t.x + s * 0.4, t.y - s * 0.4, t.x + s * 1.1, t.y + 4).close(),
      vertical(t.y - s * 0.3, t.y + 4, [0, pal.snow.top], [1, pal.snow.mid]),
    );
  });
}
