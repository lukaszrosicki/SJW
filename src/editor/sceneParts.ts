// SPDX-License-Identifier: GPL-3.0-or-later
// The steps of a style's scene after the generators, shared by the hill editor ("Zbuduj scenę ze stylu") and the style editor:
// the zone behind the hill, the look of the jump, the fog bands, the copied layers and the style's order (docs/20_STYL.md).
import { buildPackHill } from '../game/pack';
import type { SpriteSeats } from '../vector/recipe';
import type { PackConfig } from '../vector/packLayers';
import { DEFAULT_CROWD_ANIM } from '../vector/crowd/anim';
import { parsePackConfig } from '../vector/packLayers';
import { fovOf } from '../game/render/pack/viewOptions';
import { ARENA_LABELS, arenaStart } from '../vector/arena';
import { layerSize, type SceneFrame } from '../vector/frame';
import { layerInfo } from '../vector/layerModel';
import { SPRITE_DIR, SPRITE_PREFIX } from '../vector/svgLayers';
import { readHill } from '../vector/hill2/adapter';
import { frameFrom } from '../vector/hillScene';
import { DEFAULT_RULES } from '../vector/light/styles';
import { normalizeVector, vectorSeed, type Sprite, type SpriteGen, type VectorRecipe } from '../vector/recipe';
import { applyCopies, applyOff, applyStyleLayers, GENERATED_LAYERS } from '../vector/style/layers';
import { applyMists } from '../vector/style/mist';
import { PolyStyle } from '../vector/style/poly';
import { applyLook, type HillLook } from '../vector/style/textures';
import type { SceneStyle, StyleCrowd, StyleJump } from '../vector/style/types';
import { applyVeil } from '../vector/style/veil';
import type { VecLayerId } from '../vector/types';
import { kitFields, uploadKit } from './arenaBox';
import type { Model } from './state';
import type { SvgStore } from './svgStore';

/**
 * One sprite of a style. In the zone behind the hill (`stands`, `back`): `at` along the run-out (0 = K point, 1 = end),
 * `lift` above the ground. On another layer (its key in the style's order): `at` across and `lift` down the layer, both as
 * fractions of its size, of the middle of the sprite's foot.
 */
export interface ArenaPlace extends SpriteGen {
  layer: string;
  at: number;
  scale: number;
  /** a drawing of the user's (public/assets/sprites) instead of one of the kit */
  file?: string;
  /** lifted from the ground, part of its own height */
  lift?: number;
  /** stands: the spectators' rows set by hand, instead of the sprite's own */
  seats?: SpriteSeats[];
}

/** the zone of a style without its own: a grandstand, floodlights, a screen */
export const DEFAULT_ARENA: readonly ArenaPlace[] = [
  { layer: 'back', kind: 'lamp', shape: 0, variant: 0, at: 0.3, scale: 0.7 },
  { layer: 'stands', kind: 'grandstand', shape: 1, variant: 0, at: 0.55, scale: 0.75 },
  { layer: 'back', kind: 'screen', shape: 0, variant: 0, at: 0.82, scale: 0.6 },
  { layer: 'back', kind: 'lamp', shape: 0, variant: 1, at: 0.95, scale: 0.7 },
];

export const inZone = (layer: string): boolean => layer === 'stands' || layer === 'back';

/** a sprite that was put down: where it is, and the place it gets when moved by (dx, dy) layer px */
export interface Placed {
  index: number;
  layer: VecLayerId;
  x: number;
  y: number;
  w: number;
  h: number;
  moved: (dx: number, dy: number) => Pick<ArenaPlace, 'at' | 'lift'>;
  /** the rows of spectators it got */
  seats: SpriteSeats[];
}

export const arenaOf = (style: SceneStyle): ArenaPlace[] => [...((style.generators.arena as { sprites?: ArenaPlace[] } | undefined)?.sprites ?? DEFAULT_ARENA)];

/** the hill takes a style: its palettes are the ones the sprites are drawn in */
/** the style's spectators: how full the hill's stands are and how every crowd of it behaves */
function applyCrowd(r: VectorRecipe, cfg: PackConfig, c: StyleCrowd): void {
  if (c.attendance === 'empty') delete cfg.attendance;
  else if (c.attendance) cfg.attendance = c.attendance;
  r.extra = r.extra?.map((l) => (l.crowd
    ? { ...l, crowd: { ...l.crowd, ...(c.few !== undefined ? { few: c.few } : {}), ...(c.full !== undefined ? { full: c.full } : {}), anim: { ...DEFAULT_CROWD_ANIM, ...l.crowd.anim, ...(c.during ? { during: c.during } : {}), ...(c.react !== undefined ? { react: c.react } : {}) } } }
    : l));
}

const JUMP_KEYS = ['inrunTop', 'inrunSupports', 'inrunToEdge', 'lamps', 'rails', 'railLooks', 'boards', 'boardStyle', 'marks', 'markNumbers', 'zoneStyle'] as const;

/** what the style says about the jump replaces what the hill had */
function applyJump(r: VectorRecipe, jump: StyleJump): void {
  const to = r as unknown as Record<string, unknown>;
  for (const k of JUMP_KEYS) {
    if (jump[k] === undefined) delete to[k];
    else to[k] = JSON.parse(JSON.stringify(jump[k])) as unknown;
  }
  r.lamps = jump.lamps !== false;
  r.boards = jump.boards !== false;
}

export function takeStyle(r: VectorRecipe, style: SceneStyle): void {
  r.style = style.id;
  r.poly = { style: 'alpine', palette: style.id, light: (style.generators.mountains as { scene?: { light?: number } })?.scene?.light ?? 135, seed: r.poly?.seed ?? 1234, snow: style.seasons.winter.spriteSnow };
}

export function frameOfModel(m: Model): { frame: SceneFrame; geo: ReturnType<typeof readHill> } | null {
  const cfgPack = parsePackConfig(JSON.parse(JSON.stringify(m.cfg)));
  const { pack } = buildPackHill(cfgPack, m.svg);
  const frame = frameFrom(pack.imp, m.svg, cfgPack, fovOf(cfgPack.view?.fov ?? 320));
  return frame && { frame, geo: readHill(frame, pack.imp.report) };
}

export interface FinishOptions {
  model: Model;
  /** the recipe with the generators' layers in it; it becomes the model's */
  recipe: VectorRecipe;
  style: SceneStyle;
  svg: SvgStore;
  /** write the files to disk (the dev server) */
  dev: boolean;
  arena?: ArenaPlace[];
  look?: HillLook;
  /** the sprites behind the hill are only the style's: the style editor builds them again on every change */
  fresh?: boolean;
  /** filled with the sprites of the style as they were put down */
  placed?: Placed[];
}

const round3 = (v: number): number => Math.round(v * 1000) / 1000;

export async function finishScene(o: FinishOptions): Promise<string> {
  const { model: m, recipe: r, style, svg } = o;
  PolyStyle.install(style, DEFAULT_RULES, r.seed);
  arenaStart(r);
  const found = frameOfModel(m);
  if (!found) return 'strefa za skocznią: nie umiem odczytać profilu';
  const { frame, geo } = found;
  const failed: string[] = [];
  const put = async (name: string, text: string): Promise<boolean> => {
    const res = await svg.put(name, text, undefined, o.dev);
    if (res.check.ok && !res.error) return true;
    failed.push(`${name}: ${res.error ?? res.check.errors.join(', ')}`);
    return false;
  };

  const layerOf = (label: string): VecLayerId | undefined => r.extra?.find((l) => l.label === label)?.id;
  const behind = [layerOf(ARENA_LABELS.stands), layerOf(ARENA_LABELS.back)];
  const from = geo.marks.K?.x ?? geo.edge + (geo.end - geo.edge) * 0.6;
  const look = r.poly!;
  const ctx = { hill: m.cfg.id, upload: put };
  // building again replaces the sprites of the same files (the stem is kind, shape, variant); the ones put by hand stay
  // the per-hill files of older builds give way to the shared ones, or a stand would stand twice
  const legacy = (s: Sprite): boolean => behind.includes(s.layer) && s.file.startsWith(`${m.cfg.id}-arena-`);
  const kept = (r.sprites ?? []).filter((s) => (!o.fresh || !behind.includes(s.layer)) && !legacy(s));
  const made: Sprite[] = [];
  let next = Math.max(-1, ...kept.map((s) => s.id)) + 1;
  for (const [index, p] of (o.arena ?? arenaOf(style)).entries()) {
    const zone = inZone(p.layer);
    const layer = zone ? layerOf(p.layer === 'stands' ? ARENA_LABELS.stands : ARENA_LABELS.back)
      : GENERATED_LAYERS[p.layer] !== undefined ? layerOf(GENERATED_LAYERS[p.layer]!) : (p.layer as VecLayerId);
    if (!layer) continue;
    let size: { w: number; h: number };
    let fields: Partial<Sprite> & { file: string };
    if (p.file) {
      const own = await ownSprite(p.file);
      if (!own) continue;
      size = own;
      const summer = p.file.replace(/\.svg$/, '-summer.svg');
      fields = { file: SPRITE_PREFIX + p.file, ...((await ownSprite(summer)) ? { alt: [{ season: 'summer' as const, file: SPRITE_PREFIX + summer }] } : {}) };
    } else {
      const gen: SpriteGen = { kind: p.kind, shape: p.shape, variant: p.variant };
      const up = await uploadKit(ctx as never, gen, look);
      if (!up) continue;
      size = up.made;
      fields = kitFields(gen, up) as Partial<Sprite> & { file: string };
    }
    const w = size.w * p.scale;
    const h = size.h * p.scale;
    let x: number;
    let bottom: number;
    let moved: Placed['moved'];
    if (zone) {
      x = from + (geo.end - from) * p.at;
      bottom = geo.landing(x) - h * (p.lift ?? 0) + 2;
      moved = (dx, dy) => {
        const to = x + dx;
        return { at: round3((to - from) / (geo.end - from)), lift: round3((geo.landing(to) + 2 - (bottom + dy)) / h) };
      };
    } else {
      const info = layerInfo(r, layer);
      const L = layerSize(frame, info.parallax, info.parallaxY ?? info.parallax);
      x = L.w * p.at;
      bottom = L.h * (p.lift ?? 0.7);
      moved = (dx, dy) => ({ at: round3((x + dx) / L.w), lift: round3((bottom + dy) / L.h) });
    }
    const at = { x: Math.round(x - w / 2), y: Math.round(bottom - h) };
    if (p.seats) fields.seats = p.seats;
    o.placed?.push({ index, layer, ...at, w, h, moved, seats: fields.seats ?? [] });
    made.push({ id: next++, layer, ...at, w, h, ...fields });
  }
  r.sprites = [...kept.filter((s) => !made.some((n) => n.file === s.file && n.layer === s.layer)), ...made];

  const ramps = { ...style.palette, ...style.full };
  if (o.look) for (const [name, text] of Object.entries(applyLook(r, o.look, ramps, m.cfg.id))) await put(name, text);
  const air = style.fog.air ?? style.palette.sky[3]!;
  for (const [name, text] of Object.entries(applyMists(r, style, frame, { air, ramps: style.palette }, m.cfg.id))) await put(name, text);
  applyCopies(r, style.copies);
  if (style.jump) applyJump(r, style.jump);
  if (style.beam) r.beam = { ...style.beam };
  else delete r.beam;
  if (style.sound) m.cfg.sound = JSON.parse(JSON.stringify(style.sound)) as PackConfig['sound'];
  if (style.crowd) applyCrowd(r, m.cfg, style.crowd);
  if (style.bands?.length) r.bands = style.bands.map((f) => ({ ...f }));
  else delete r.bands;
  // every layer is in now: the style's own order (v2) wins over where the generators put them
  applyStyleLayers(r, style.layers);
  applyOff(r, style.off);
  // after the style's order: the shade belongs right behind the ground whatever that order is
  for (const [name, text] of Object.entries(applyVeil(r, style.veil, frame, style.palette.sky[0]!, m.cfg.id))) await put(name, text);
  m.cfg.vector = normalizeVector(r, vectorSeed(m.cfg.id));
  return failed.length ? `Nie zapisano: ${failed.join('; ')}` : `strefa za skocznią: ${made.length} sprite'ów`;
}

/** a drawing of the user's: its text and size (viewBox) */
export async function ownSprite(name: string): Promise<{ text: string; w: number; h: number } | null> {
  const r = await fetch(`${import.meta.env.BASE_URL}${SPRITE_DIR}${name}`, { cache: 'no-store' });
  if (!r.ok) return null;
  const text = await r.text();
  const root = new DOMParser().parseFromString(text, 'image/svg+xml').documentElement;
  const box = (root.getAttribute('viewBox') ?? '').split(/[\s,]+/).map(Number);
  const w = box.length === 4 ? box[2]! : parseFloat(root.getAttribute('width') ?? '');
  const h = box.length === 4 ? box[3]! : parseFloat(root.getAttribute('height') ?? '');
  return w > 0 && h > 0 ? { text, w, h } : null;
}
