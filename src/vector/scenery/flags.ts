// The flags of the scenery: the hill's own country and the guests on the stands. Pure.
// White, blue and red in level stripes are Slovenia only with its coat of arms, drawn larger than the law has it so that it is
// seen at this size; without one that would be the Russian flag.
import { Path, type Pt } from '../path';
import type { Kit } from './kit';

export type FlagArt = { stripes: readonly string[]; upright?: boolean; cross?: readonly [string, string?]; mark?: 'wedge' | 'sun' | 'leaf' | 'swiss' | 'canton' | 'triglav' | 'flake' | 'taegeuk' };

const RED = '#d3262e';
const WHITE = '#ffffff';

export const FLAGS = {
  PL: { stripes: [WHITE, RED] },
  DE: { stripes: ['#1a1a1a', RED, '#e9b93a'] },
  AT: { stripes: [RED, WHITE, RED] },
  CH: { stripes: [RED], mark: 'swiss' },
  NO: { stripes: [RED], cross: [WHITE, '#1c3f94'] },
  FI: { stripes: [WHITE], cross: ['#1c4fa0'] },
  SE: { stripes: ['#1c5fa8'], cross: ['#f3c33c'] },
  CZ: { stripes: [WHITE, RED], mark: 'wedge' },
  SI: { stripes: [WHITE, '#1c4fa0', RED], mark: 'triglav' },
  FR: { stripes: ['#1c4fa0', WHITE, RED], upright: true },
  IT: { stripes: ['#2f8f4e', WHITE, RED], upright: true },
  JP: { stripes: [WHITE], mark: 'sun' },
  KR: { stripes: [WHITE], mark: 'taegeuk' },
  US: { stripes: [RED, WHITE, RED, WHITE, RED, WHITE, RED], mark: 'canton' },
  CA: { stripes: [RED, WHITE, WHITE, RED], upright: true, mark: 'leaf' },
} as const satisfies Record<string, FlagArt>;
export type CountryId = keyof typeof FLAGS;
export const isCountry = (v: unknown): v is CountryId => typeof v === 'string' && Object.hasOwn(FLAGS, v);

const GUESTS: readonly CountryId[] = ['NO', 'PL', 'AT', 'FI', 'DE', 'SE', 'JP', 'CH', 'IT', 'FR', 'CZ', 'US'];
/** the flags on the stands: every second one is the hill's own */
export function standFlags(home: CountryId): readonly CountryId[] {
  return GUESTS.filter((c) => c !== home).flatMap((c) => [home, c]);
}

/** a snowflake: six arms with two pairs of barbs, as a path to be stroked */
export function snowflake(x: number, y: number, r: number): Path {
  const p = new Path();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + Math.PI / 6;
    const at = (d: number, turn = 0, from = 0): Pt => [x + Math.cos(a) * from * r + Math.cos(a + turn) * d * r, y + Math.sin(a) * from * r + Math.sin(a + turn) * d * r];
    p.move(x, y).line(...at(1));
    for (const [from, d] of [[0.42, 0.34], [0.7, 0.24]] as const) p.open([at(d, 0.95, from), at(0, 0, from), at(d, -0.95, from)]);
  }
  return p;
}

/** a flag on a pole standing at (x, y): the cloth waves a little */
export function flag(k: Kit, id: CountryId, x: number, y: number, pole: number, w: number): void {
  const { g, pal } = k;
  const art: FlagArt = FLAGS[id];
  const h = w * 0.62;
  const top = y - pole;
  g.line([[x, y], [x, top - 0.6]], pal.steel[3]!, Math.max(0.45, w * 0.06));
  g.fill(new Path().circle(x, top - 0.8, Math.max(0.4, w * 0.055)), pal.steel[4]!);
  const at = (u: number, v: number): Pt => [x + u * w, top + v * h + Math.sin(u * 5.2 + 0.5) * h * 0.09 + u * h * 0.1];
  const patch = (u0: number, v0: number, u1: number, v1: number): Path => {
    const p: Pt[] = [];
    for (let i = 0; i <= 8; i++) p.push(at(u0 + ((u1 - u0) * i) / 8, v0));
    for (let i = 8; i >= 0; i--) p.push(at(u0 + ((u1 - u0) * i) / 8, v1));
    return new Path().poly(p);
  };
  const n = art.stripes.length;
  art.stripes.forEach((c, i) => g.fill(art.upright ? patch(i / n, 0, (i + 1) / n, 1) : patch(0, i / n, 1, (i + 1) / n), c));
  if (art.cross) {
    const [outer, inner] = art.cross;
    g.fill(patch(0, 0.36, 1, 0.64), outer);
    g.fill(patch(0.26, 0, 0.46, 1), outer);
    if (inner) {
      g.fill(patch(0, 0.44, 1, 0.56), inner);
      g.fill(patch(0.32, 0, 0.4, 1), inner);
    }
  }
  const [mx, my] = at(0.5, 0.5);
  const dot = (dx: number, dy: number, r: number, c: string): void => g.fill(new Path().circle(mx + dx * h, my + dy * h, r * h), c);
  switch (art.mark) {
    case 'wedge':
      g.poly([at(0, 0), at(0.45, 0.5), at(0, 1)], '#1c4fa0');
      break;
    case 'sun':
      dot(0, 0, 0.29, RED);
      break;
    case 'taegeuk':
      dot(0, 0, 0.25, '#1c4fa0');
      g.fill(new Path().move(mx - 0.25 * h, my).cubic(mx - 0.25 * h, my - 0.34 * h, mx + 0.25 * h, my - 0.34 * h, mx + 0.25 * h, my).close(), RED);
      for (const [u, v] of [[0.16, 0.2], [0.84, 0.2], [0.16, 0.8], [0.84, 0.8]] as const) g.fill(patch(u - 0.05, v - 0.08, u + 0.05, v + 0.08), '#1a1a1a');
      break;
    case 'swiss':
      g.fill(patch(0.44, 0.2, 0.56, 0.8), WHITE);
      g.fill(patch(0.31, 0.4, 0.69, 0.6), WHITE);
      break;
    case 'leaf':
      g.poly([[0, -0.34], [0.07, -0.18], [0.16, -0.22], [0.13, -0.04], [0.3, -0.12], [0.24, 0.04], [0.32, 0.08], [0.12, 0.2], [0.03, 0.18], [0.02, 0.34], [-0.02, 0.34], [-0.03, 0.18], [-0.12, 0.2], [-0.32, 0.08], [-0.24, 0.04], [-0.3, -0.12], [-0.13, -0.04], [-0.16, -0.22], [-0.07, -0.18]].map(([u, v]) => [mx + u! * h, my + v! * h] as const), RED);
      break;
    case 'canton':
      g.fill(patch(0, 0, 0.42, 4 / 7), '#1c3f94');
      for (let i = 0; i < 6; i++) g.fill(new Path().circle(...at(0.08 + (i % 3) * 0.13, i < 3 ? 0.17 : 0.4), h * 0.045), WHITE);
      break;
    case 'triglav': {
      // the shield with the three peaks, on the seam of the white and the blue by the pole
      const [sx, sy] = at(0.3, 0.36);
      const p = (pts: readonly Pt[]): Pt[] => pts.map(([dx, dy]) => [sx + dx * h, sy + dy * h]);
      g.poly(p([[-0.2, -0.26], [0.2, -0.26], [0.2, 0.06], [0, 0.32], [-0.2, 0.06]]), RED);
      g.poly(p([[-0.15, -0.21], [0.15, -0.21], [0.15, 0.04], [0, 0.24], [-0.15, 0.04]]), '#1c4fa0');
      g.poly(p([[-0.14, 0.05], [-0.07, -0.05], [-0.04, -0.01], [0, -0.13], [0.04, -0.01], [0.07, -0.05], [0.14, 0.05], [0, 0.22]]), WHITE);
      break;
    }
    case 'flake':
      g.stroke(snowflake(mx, my, h * 0.36), WHITE, Math.max(0.35, h * 0.07), { cap: 'round' });
      break;
  }
  // the fold in the shade
  g.fill(patch(0.52, 0, 0.72, 1), '#10204022');
}
