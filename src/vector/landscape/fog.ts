// G19 (only the static bands of stage 2) — fog between the planes (F1–F3): a soft band with wavy edges that fades out at both
// edges, and a few long wisps. Translucent: the plane behind shows through. Moving fog and weather presets are stage 5.
import { Painter, Path, vertical } from '../path';
import { makeRng, makeWave } from '../rng';
import { sample } from '../curve';
import { rgba } from './palette';

export interface FogOpts {
  seed: number;
  salt: number;
  w: number;
  /** centre row and thickness of the band, px */
  y: number;
  thick: number;
  /** strongest opacity, 0..1 */
  alpha: number;
  color: [number, number, number];
}

export function fogBand(g: Painter, o: FogOpts): void {
  const wave = makeWave(o.seed, o.salt);
  const rng = makeRng(o.seed, o.salt);
  const top = (x: number): number => o.y - o.thick / 2 + o.thick * 0.22 * wave(x, 140);
  const bot = (x: number): number => o.y + o.thick / 2 + o.thick * 0.18 * wave(x + 500, 110);
  const edge = sample(top, -8, o.w + 8, 10);
  const lower = sample(bot, -8, o.w + 8, 10).reverse();
  const paint = vertical(o.y - o.thick * 0.7, o.y + o.thick * 0.7, [0, rgba(o.color, 0)], [0.45, rgba(o.color, o.alpha)], [0.6, rgba(o.color, o.alpha)], [1, rgba(o.color, 0)]);
  g.as('fog', () => {
    g.fill(new Path().smooth(edge).open(lower).close(), paint);
    // wisps: long thin lenses a little above the band
    for (let x = rng.range(-40, 60); x < o.w + 40; x += rng.range(110, 210)) {
      const len = rng.range(60, 140);
      const y = o.y - o.thick * rng.range(0.45, 0.8);
      const th = rng.range(2, 4.5);
      g.fill(new Path().move(x, y).cubic(x + len * 0.3, y - th, x + len * 0.7, y - th, x + len, y).cubic(x + len * 0.7, y + th * 0.6, x + len * 0.3, y + th * 0.6, x, y).close(), rgba(o.color, o.alpha * 0.8));
    }
  });
}
