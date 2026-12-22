// G01 — sky and clouds (P0). The sky is one gradient from the zenith to a light band at the horizon, independent of the
// mountains. Clouds are cumulus heaps: two rows of round puffs on a flat base, in four tones — the lit body, a soft shade on
// the lower right, a flat blue base and a few highlights.
import { Painter, Path, vertical } from '../path';
import type { Rng } from '../rng';
import { makeRng } from '../rng';
import type { LandscapeTones } from './palette';

export function skyPlane(g: Painter, t: LandscapeTones, w: number, h: number, hy: number): void {
  g.as('sky', () =>
    g.rect(-2, -2, w + 4, h + 4, vertical(0, Math.max(hy + 30, h), [0, t.sky.zenith], [0.42, t.sky.mid], [Math.min(0.97, hy / Math.max(hy + 30, h)), t.sky.horizon], [1, t.sky.glow])),
  );
}

interface Puff {
  x: number;
  y: number;
  r: number;
}

/** one heap: a wide base row of puffs and a narrower, higher row on top; returns its puffs */
function heap(rng: Rng, cx: number, base: number, width: number): Puff[] {
  const puffs: Puff[] = [];
  const n = rng.int(5, 7);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const mid = 1 - Math.abs(t - 0.5) * 2;
    const r = width * (0.07 + 0.08 * mid) * rng.range(0.85, 1.15);
    puffs.push({ x: cx + (t - 0.5) * width * 0.8, y: base - r * 0.55, r });
  }
  const m = rng.int(2, 4);
  for (let i = 0; i < m; i++) {
    const t = m === 1 ? 0.5 : i / (m - 1);
    const r = width * rng.range(0.12, 0.18);
    puffs.push({ x: cx + (t - 0.5) * width * 0.38 + rng.range(-0.06, 0.06) * width, y: base - width * rng.range(0.13, 0.2), r });
  }
  return puffs;
}

function puffPath(puffs: readonly Puff[], dx: number, dy: number, k: number, base: number, cx: number, width: number): Path {
  const p = new Path();
  for (const c of puffs) p.circle(c.x + dx, c.y + dy, c.r * k);
  // a flat bar along the base joins the puffs (same winding as the circles)
  const half = width * 0.46 * k;
  const bar = width * 0.06;
  p.move(cx + half + dx, base + dy).line(cx - half + dx, base + dy).line(cx - half + dx + bar, base + dy - bar).line(cx + half + dx - bar, base + dy - bar).close();
  return p;
}

function cloud(g: Painter, t: LandscapeTones, rng: Rng, cx: number, base: number, width: number): void {
  const puffs = heap(rng, cx, base, width);
  const cut = (y: number): Path => new Path().rect(cx - width, y - width * 3, width * 2, width * 3);
  // shade body, the lit body shifted up and left, the flat base, then highlights on the top puffs
  g.fill(puffPath(puffs, 0, 0, 1, base, cx, width), t.cloud.shade, cut(base));
  g.fill(puffPath(puffs, -width * 0.02, -width * 0.035, 0.94, base, cx, width), t.cloud.mid, cut(base - width * 0.05));
  g.fill(puffPath(puffs, -width * 0.035, -width * 0.06, 0.86, base, cx, width), t.cloud.lit, cut(base - width * 0.08));
  g.rect(cx - width * 0.47, base - width * 0.03, width * 0.94, width * 0.03, t.cloud.base, cut(base + 1));
}

export function cloudPlane(g: Painter, t: LandscapeTones, seed: number, amount: number, w: number, hy: number): void {
  if (amount <= 0) return;
  const rng = makeRng(seed, 111);
  g.as('cloud', () => {
    // heaps: alternating high and low, about one per 130 px of the layer (a 320 px view shows two or three), evenly spread with
    // some jitter and always whole inside the layer, which is hardly wider than the view
    const n = Math.max(2, Math.round((w / 130) * amount));
    for (let i = 0; i < n; i++) {
      const high = i % 2 === 0;
      const width = rng.range(70, 120) * (high ? 1 : 0.72);
      const base = hy * (high ? rng.range(0.24, 0.36) : rng.range(0.5, 0.62));
      const x = ((i + 0.5 + rng.range(-0.3, 0.3)) / n) * w;
      if (w < width * 1.2) continue;
      cloud(g, t, rng, Math.min(Math.max(x, width * 0.6), w - width * 0.6), base, width);
    }
  });
}
