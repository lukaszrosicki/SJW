// G02 — far mountains (P1): two tiers of low-poly peaks. Every peak is split by a zig-zag spine into a lit left face and a
// shaded right face (light from the top left); a broad snowfield with a ragged lower edge covers the upper part, cut by short
// blue gullies on the lit side; blue rock with a few facets below, fading into the haze at
// the foot. Taller peaks stand behind lower ones.
import { Painter, vertical, type Pt } from '../path';
import type { Paint } from '../types';
import { makeRng, type Rng } from '../rng';
import { lerp } from '../curve';
import type { PeakTones } from './palette';
import { above, along, jag } from './util';

export interface TierOpts {
  seed: number;
  salt: number;
  w: number;
  /** the row the peaks stand on */
  base: number;
  height: [number, number];
  gap: [number, number];
  /** how far down from the apex the snow reaches, fraction of the height */
  snow: [number, number];
}

function peak(g: Painter, t: PeakTones, rng: Rng, x: number, base: number, h: number, snowFrac: number): void {
  const apex: Pt = [x, base - h];
  const wl = h * rng.range(1.2, 1.75);
  const wr = h * rng.range(1.1, 1.6);
  const foot = base + 3;
  const left = jag(rng, apex, [x - wl, foot], 5, h * 0.045);
  const right = jag(rng, apex, [x + wr, foot], 5, h * 0.05);
  // the spine runs down and a little right; its kinks make the faces low-poly
  const sx = x + wr * rng.range(0.08, 0.32);
  const spine: Pt[] = [apex];
  for (let i = 1; i < 5; i++) spine.push([lerp(x, sx, i / 5) + (i % 2 ? 1 : -1) * h * rng.range(0.04, 0.1), lerp(apex[1], foot, i / 5)]);
  spine.push([sx, foot]);
  const fade = (c: string): Paint => vertical(apex[1], foot, [0, c], [0.55, c], [1, t.haze]);
  g.poly([...[...left].reverse(), ...spine.slice(1)], fade(t.rockLit));
  g.poly([...spine, ...[...right].reverse().slice(0, -1)], fade(t.rockShade));
  // rock facets: a darker triangle hanging from each kink of the shaded flank, a lighter one on the lit side
  for (let i = 1; i < right.length - 1; i += 2) {
    const a = right[i] as Pt;
    const s = spine[Math.min(spine.length - 1, i + 1)] as Pt;
    g.poly([a, right[i + 1] as Pt, [lerp(a[0], s[0], 0.5), lerp(a[1], s[1], 0.5) + h * 0.12]], fade(t.rockDark));
  }
  for (let i = 1; i < left.length - 1; i += 2) {
    const a = left[i] as Pt;
    const s = spine[Math.min(spine.length - 1, i + 1)] as Pt;
    g.poly([a, [lerp(a[0], s[0], 0.45), lerp(a[1], s[1], 0.45) + h * 0.1], left[i + 1] as Pt], fade(t.rockShade));
  }
  // the snowfield: down to the snow line, with tongues running further down the gullies
  const line = apex[1] + h * snowFrac;
  const capL = above(left, line);
  const capR = above(right, line);
  const capS = above(spine, line + h * 0.08);
  const endL = capL[capL.length - 1] as Pt;
  const endR = capR[capR.length - 1] as Pt;
  const mid = capS[capS.length - 1] as Pt;
  const ragged = (from: Pt, to: Pt, n: number): Pt[] => {
    const out: Pt[] = [];
    for (let i = 1; i < n * 2; i++) {
      const k = i / (n * 2);
      const down = i % 2 ? h * rng.range(0.1, 0.26) : -h * rng.range(0, 0.06);
      out.push([lerp(from[0], to[0], k) + rng.range(-1.2, 1.2), lerp(from[1], to[1], k) + down]);
    }
    return out;
  };
  g.poly([...[...capL].reverse(), ...capS.slice(1), ...ragged(mid, endL, 3)], t.snowLit);
  g.poly([...capS, ...ragged(mid, endR, 3), ...[...capR].reverse().slice(0, -1)], t.snowShade);
  // gullies on the lit snow: narrow blue wedges from the lower edge up towards the flank
  const gullies = rng.int(2, 3);
  for (let i = 0; i < gullies; i++) {
    const top = along(capL, rng.range(0.25, 0.6));
    const bottom: Pt = [lerp(top[0], mid[0], rng.range(0.15, 0.35)), top[1] + h * rng.range(0.1, 0.18)];
    const wd = h * rng.range(0.05, 0.08);
    g.poly([top, [bottom[0] + wd, bottom[1]], [bottom[0] - wd, bottom[1] + wd * 0.6]], t.snowShade);
  }
  // a half-lit slab next to the spine
  const s2 = along(capS, 0.5);
  g.poly([apex, s2, [lerp(apex[0], endL[0], 0.3), lerp(apex[1], endL[1], 0.55)]], t.snowMid);
}

export function mountainTier(g: Painter, t: PeakTones, o: TierOpts): void {
  const rng = makeRng(o.seed, o.salt);
  const peaks: { x: number; h: number }[] = [];
  for (let x = rng.range(-30, 30); x < o.w + 80; x += rng.range(o.gap[0], o.gap[1])) peaks.push({ x, h: rng.range(o.height[0], o.height[1]) });
  // tall at the back
  for (const p of [...peaks].sort((a, b) => b.h - a.h)) peak(g, t, makeRng(o.seed, o.salt * 1000 + Math.round(p.x)), p.x, o.base, p.h, rng.range(o.snow[0], o.snow[1]));
}

/** the whole plane: back tier, front tier, then solid haze from the foot down to the bottom of the layer */
export function mountainPlane(g: Painter, tiers: [PeakTones, PeakTones], seed: number, peaks: number, w: number, h: number, hy: number): void {
  g.as('mountain', () => {
    mountainTier(g, tiers[0], { seed, salt: 21, w, base: hy + 4, height: [44 * peaks, 86 * peaks], gap: [70, 135], snow: [0.42, 0.6] });
    mountainTier(g, tiers[1], { seed, salt: 23, w, base: hy + 12, height: [22 * peaks, 46 * peaks], gap: [48, 96], snow: [0.3, 0.44] });
  });
  g.as('mountain-haze', () => g.rect(-4, hy + 14, w + 8, Math.max(4, h - hy - 12), tiers[1].haze));
}
