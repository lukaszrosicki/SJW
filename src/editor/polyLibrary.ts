// SPDX-License-Identifier: GPL-3.0-or-later
// The sprite kit of generatory_pasm/ (poly-core.js, poly-structures.js, poly-kit.js) in the hill editor: the same drawing as the
// sprite generator V2, in the look of the hill (VectorRecipe.poly), with a winter and a summer file, the barrier of the stands
// and the seats and lamps as fractions of the sprite's box. The scripts are classic ones; imported here they meet on globalThis.
import '../../generatory_pasm/poly-core.js';
import '../../generatory_pasm/poly-structures.js';
import '../../generatory_pasm/poly-kit.js';
import { DEFAULT_POLY, type PolyLook, type SpriteGen, type SpriteLamp, type SpriteSeats } from '../vector/recipe';

interface KitKind { group: 'nature' | 'structure'; label: string; shapes: string[]; height: number }
interface KitSprite {
  id: string;
  edited: boolean;
  width: number;
  height: number;
  body: string;
  anchor: { x: number; y: number };
  generated: string;
  meta?: { lights?: { x: number; y: number; r: number }[]; seats?: { points: [number, number][]; rows: number; size: number; spacing: number }[] };
}
interface Kit {
  make: (kind: string, o: Record<string, unknown>, edits: Record<string, { svg: string }> | null) => KitSprite;
  spriteSvg: (s: KitSprite) => string;
  frontSvg: (s: KitSprite) => string | null;
  loadEdits: (style: string) => Record<string, { svg: string }>;
  seedOf: (base: number, kind: string, shape: number, variant: number) => number;
}
const g = globalThis as unknown as { PolyCore: { kinds: Record<string, KitKind>; palettes: Record<string, { label: string }> }; PolyKit: Kit };

/** the kinds of the kit for the zone behind the hill, buildings first */
export function arenaKinds(): { id: string; label: string; shapes: string[]; height: number; built: boolean }[] {
  return Object.entries(g.PolyCore.kinds)
    .map(([id, k]) => ({ id, label: k.label, shapes: k.shapes, height: k.height, built: k.group === 'structure' }))
    .sort((a, b) => Number(b.built) - Number(a.built));
}

export const POLY_PALETTES: { id: PolyLook['palette']; label: string }[] = [
  { id: 'winter-day', label: 'Zimowy dzień' },
  { id: 'fjord', label: 'Fiord' },
];

/** the palettes a hill can choose: the two built-in ones and its style's, when one is installed */
export const polyPalettes = (current: string): { id: string; label: string }[] =>
  POLY_PALETTES.some((p) => p.id === current) || !g.PolyCore.palettes[current] ? POLY_PALETTES : [...POLY_PALETTES, { id: current, label: g.PolyCore.palettes[current]!.label }];

/** one sprite in a look: the SVG text, its size, the meta in fractions of the box */
export interface ArenaSprite {
  svg: string;
  w: number;
  h: number;
  edited: boolean;
  seats?: SpriteSeats[];
  lamps?: SpriteLamp[];
  front?: string;
}

const r4 = (n: number): number => Math.round(n * 10000) / 10000;

function draw(gen: SpriteGen, look: PolyLook, summer: boolean): ArenaSprite {
  const kit = g.PolyKit;
  // a style's palettes (PolyStyle.install) have a summer one of their own: <id>-summer
  const own = g.PolyCore.palettes[`${look.palette}-summer`] ? `${look.palette}-summer` : 'summer';
  const palette = summer ? own : look.palette;
  const s = kit.make(gen.kind, {
    shape: gen.shape, variant: gen.variant, seed: look.seed, palette, style: look.style, lights: false, snowRoof: !summer, bury: false, light: look.light, snow: summer ? 0 : look.snow,
  }, kit.loadEdits(look.style));
  const svg = s.edited ? kit.spriteSvg(s) : s.generated;
  const out: ArenaSprite = { svg, w: s.width, h: s.height, edited: s.edited };
  const seats = s.meta?.seats?.map((b) => ({ points: b.points.map(([x, y]) => [r4(x / s.width), r4(y / s.height)] as [number, number]), rows: b.rows, size: r4(b.size / s.height), spacing: r4(b.spacing / s.width) }));
  if (seats?.length) out.seats = seats;
  const lamps = s.meta?.lights?.map((l): SpriteLamp => [r4(l.x / s.width), r4(l.y / s.height), r4(l.r / s.width)]);
  if (lamps?.length) out.lamps = lamps;
  const front = kit.frontSvg(s);
  if (front) out.front = front;
  return out;
}

/** a sprite of the kit for the hill: its winter look (the hill's palette) and its summer one */
export function makeArenaSprite(gen: SpriteGen, look: PolyLook = DEFAULT_POLY): { winter: ArenaSprite; summer: ArenaSprite } {
  return { winter: draw(gen, look, false), summer: draw(gen, look, true) };
}

/** the stem of a sprite's files in a hill: <hill>-arena-<kind>-<shape>-<variant> */
export const arenaStem = (gen: SpriteGen, look: PolyLook): string => `sprite.${gen.kind}-${gen.shape + 1}-${gen.variant + 1}-${look.palette}`;

/** a small picture of a sprite for the library (data URL) */
export const thumb = (svg: string): string => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
