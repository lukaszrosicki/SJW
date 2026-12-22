// The recipe of a vector scene, stored in the pack (PackConfig.vector). It has no bake files:
// the game bakes it at load time at the screen's own scale. Pure data + defaults.
import { readBuild, type HillBuild } from './scenery/kit';
import { isScenery, type SceneryId } from './scenery/palette';
import type { VecLayerId } from './types';
import { SEASONS, WEATHERS, normalizeHillLight, type HillLight, type SeasonId, type WeatherId } from './light/styles';
import { normalizeMotion, type Motion } from './anim/motion';
import { toHex } from './light/colour';
import { normalizeKnoll, type KnollPattern } from './hill2/knoll';
import { normalizeBands, type BandField } from './hill2/bands';
import { normalizeSubstructure, type Substructure } from './hill2/substructure';
import { normalizeGlowStyles, normalizeGlows, type Glow, type GlowFileStyles } from './glow';
import { normalizeCrowd, type CrowdCfg } from './crowd/model';
import type { Choice } from './style/variants';

export type VecThemeId = 'day';

/** the barrier along the inrun or the landing hill */
export type RailKind = 'none' | 'metal' | 'wood' | 'net' | 'panels' | 'glass';
export type RailPlace = 'inrun' | 'landing';
export const RAIL_KINDS: readonly { id: RailKind; label: string }[] = [
  { id: 'metal', label: 'metalowa' },
  { id: 'wood', label: 'drewniana' },
  { id: 'net', label: 'siatka bezpieczeństwa' },
  { id: 'panels', label: 'kolorowe panele' },
  { id: 'glass', label: 'osłona z pleksi' },
  { id: 'none', label: 'brak' },
];

/**
 * Which part of a barrier is there and how tall it is. `from` (nearer the take-off edge) and `to` are metres of straight line
 * from the edge, `height` metres; a missing value is the default of the place.
 */
export interface RailSpan {
  from?: number;
  to?: number;
  height?: number;
}

/** the colour of the safety net or of the clear panes, and how solid they are (0.05..1); a missing value is the default */
export interface RailLook {
  color?: string;
  opacity?: number;
}

/** the plates with the distances: on a post, low in the snow, or flat on the white side of the landing hill */
export type BoardStyle = 'post' | 'low' | 'side';
/** the distance lines painted on the white side: short ones or over its whole height; with or without the plates */
export type MarkStyle = 'ticks' | 'bars';
export const MARK_STYLES: readonly { id: MarkStyle; label: string }[] = [
  { id: 'ticks', label: 'krótkie kreski' },
  { id: 'bars', label: 'przez cały biały pas' },
];
export const BOARD_STYLES: readonly { id: BoardStyle; label: string }[] = [
  { id: 'post', label: 'tablica na słupku' },
  { id: 'low', label: 'niska tabliczka w śniegu' },
  { id: 'side', label: 'plakietka na boku zeskoku' },
];

/** the top of the inrun: the tower with the start cabin, only the deck, or nothing */
export type InrunTop = 'tower' | 'deck' | 'none';
export const INRUN_TOPS: readonly { id: InrunTop; label: string }[] = [
  { id: 'tower', label: 'wieża z budką' },
  { id: 'deck', label: 'sam pomost' },
  { id: 'none', label: 'nic' },
];

/** a glow of the sun, the built-in content of an own layer without a file; layer px */
export interface SunCfg {
  x: number;
  y: number;
  r: number;
  color: string;
}

/** a layer of the user's own */
export interface ExtraLayer {
  id: `custom-${number}`;
  label: string;
  sun?: SunCfg;
  /** a layer of lights (glow.ts) */
  lights?: boolean;
  /** a "kibice" layer: spectators on the stands of another layer (crowd/model.ts) */
  crowd?: CrowdCfg;
  /** a layer of the zone behind the hill (tab "Za skocznią") */
  zone?: 'arena';
  /** a light layer that shows the lamps of the sprites of this layer (floodlights of the generator); it takes its parallax */
  lightsFor?: VecLayerId;
}

/** another picture of a layer for a season and / or a weather; without a file the layer is hidden then */
export interface LayerVariant {
  season?: SeasonId;
  weather?: WeatherId;
  file?: string;
  /** the picture is already painted for these conditions: the weather rule does not recolour it */
  asDrawn?: boolean;
}

/** how an animated picture file plays; the key is the file name */
export interface Clip {
  /** frames per second, missing = DEFAULT_FPS */
  fps?: number;
  /** animated SVG: the length of the loop in seconds, missing = read from the file */
  duration?: number;
  /** further files shown one after another behind this one */
  frames?: string[];
  /** show the first moment only */
  still?: boolean;
}

export const DEFAULT_FPS = 12;

export const isCustomLayer = (id: string): id is `custom-${number}` => /^custom-\d{1,3}$/.test(id);

export interface VectorRecipe {
  version: 1;
  /** the whole picture comes from a scenery style (vector/scenery); everything else about layers is then ignored */
  scenery?: SceneryId;
  /** scenery only: how the inrun and the start of this hill are built; missing = steel legs and a booth on a tower */
  build?: HillBuild;
  theme: VecThemeId;
  seed: number;
  /** where the horizon sits, fraction of the view height with the camera half way down */
  horizon: number;
  /** mountain height, 1 = normal */
  peaks: number;
  /** how many clouds, 1 = normal */
  clouds: number;
  /** density of the forest bands, 1 = normal */
  forest: number;
  /** firs in the foreground, 1 = normal (0 = none) */
  trees: number;
  /** floodlit lamps along the inrun railing */
  lamps: boolean;
  /** the beams of the floodlights; missing = the default ones */
  beam?: BeamLook;
  /** colours, textures or the user's own picture of what carries the hill (hill2/substructure.ts) */
  substructure?: Substructure;
  /** the hill's own words for the run-out boards; missing = its name */
  bandText?: string;
  /** the fields of the run-out boards, repeated along the run-out; missing = DEFAULT_BANDS (hill2/bands.ts) */
  bands?: BandField[];
  /** distance boards along the landing hill */
  boards: boolean;
  /** missing = on a post */
  boardStyle?: BoardStyle;
  /** distance lines on the white side, besides or instead of the boards; missing = none */
  marks?: MarkStyle;
  /** numbers at the lines */
  markNumbers?: boolean;
  /** the lines of the landing zone P–K / K–HS the game paints: missing = one unbroken line, "ticks" = short strokes */
  zoneStyle?: 'ticks';
  /** patterns of small dots on the white side of the knoll (hill2/knoll.ts) */
  knoll?: KnollPattern[];
  /** missing = tower */
  inrunTop?: InrunTop;
  /** false = no pillars and braces under the inrun */
  inrunSupports?: boolean;
  /** the inrun is drawn on to the left edge of the picture: nothing behind it (drawing only, the profile stays) */
  inrunToEdge?: boolean;
  /** the user's own layers */
  extra?: ExtraLayer[];
  /** every layer back to front, when it differs from the default order */
  order?: VecLayerId[];
  /** how many layers at the top of the order are drawn in front of the jumper (layerModel.ts); missing = none */
  ahead?: number;
  /** parallax X / Y that differ from the layer's default */
  parallax?: Partial<Record<VecLayerId, { x: number; y: number }>>;
  /**
   * The drawing scale of a far layer (parallax < 1), below 1: the panorama gets wider and higher while the hill, the jumper and
   * the near ground stay 1:1. A generated layer is made larger and drawn smaller; a manual picture keeps its size in the layer and
   * is drawn smaller, standing on the horizon, with mirrored copies at its sides (frame.ts, scene.ts). Missing = 1.
   */
  scale?: Partial<Record<VecLayerId, number>>;
  /** pictures of a layer for seasons and weathers */
  variants?: Partial<Record<VecLayerId, LayerVariant[]>>;
  /** animation settings of picture files, by file name */
  clips?: Record<string, Clip>;
  /** motion of whole layers */
  motion?: Partial<Record<VecLayerId, Motion>>;
  /** the barriers; a missing place has the metal one */
  rails?: Partial<Record<RailPlace, RailKind>>;
  /** where the barriers begin and end and how tall they are */
  railSpans?: Partial<Record<RailPlace, RailSpan>>;
  /** colour and opacity of a safety net or clear panes */
  railLooks?: Partial<Record<RailPlace, RailLook>>;
  /** layers switched off (missing = on) */
  layers?: Partial<Record<VecLayerId, boolean>>;
  /**
   * "manual": the layers named in `files` are drawn from an SVG file (public/assets/svg/hills/<file>) instead of their
   * generator; the others stay generated. Missing = automatic (every layer generated; `files` is kept but not used).
   */
  mode?: 'manual';
  /** an SVG file per layer for the manual mode; its viewBox should be the layer size (the editor writes templates) */
  files?: Partial<Record<VecLayerId, string>>;
  /** lights placed on the picture (glow.ts) */
  glows?: Glow[];
  /** the weathers in which the user's SVG file of a light layer is shown, by layer; missing = dusk and night */
  glowStyles?: GlowFileStyles;
  /** the lighting style of the hill and the colour exceptions of its manual SVG layers (light/styles.ts); missing = day */
  light?: HillLight;
  /** old files only: read as a "summer" variant */
  summerFiles?: Partial<Record<VecLayerId, string>>;
  /** where a manual layer's picture lies: moved and scaled from the default (over the whole layer); missing = default */
  place?: Partial<Record<VecLayerId, LayerPlace>>;
  /** separate pictures put on layers by hand (see Sprite) */
  sprites?: Sprite[];
  /** how the low poly sprite generator draws the sprites of this hill (generatory_pasm/poly-kit.js); missing = defaults */
  poly?: PolyLook;
  /** the scenery style the generators build this hill from (public/styles/<id>.json, docs/20_STYL.md); missing = none */
  style?: string;
  styleVariants?: Choice;
}

/** the look of the generated sprites of a hill: style, day palette (winter), light direction, kit seed, snow on rocks */
export interface PolyLook {
  style: 'alpine';
  /** a palette of PolyCore: 'winter-day', 'fjord', or the id of a style (its palettes are installed by PolyStyle.install) */
  palette: string;
  /** degrees: 0 from the right, 90 from above, 180 from the left */
  light: number;
  seed: number;
  /** 0..1 */
  snow: number;
}
export const DEFAULT_POLY: Readonly<PolyLook> = Object.freeze({ style: 'alpine', palette: 'winter-day', light: 135, seed: 1234, snow: 0.55 });

/** the id of a scenery style (or of a palette): lower case letters, digits and dashes */
export const isStyleId = (v: unknown): v is string => typeof v === 'string' && v.length <= 40 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(v);

export function normalizePoly(raw: unknown): PolyLook | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const o = raw as Partial<PolyLook>;
  return { style: 'alpine', palette: isStyleId(o.palette) ? o.palette : 'winter-day', light: num(o.light, DEFAULT_POLY.light, 0, 180), seed: Math.round(num(o.seed, DEFAULT_POLY.seed, 0, 4294967295)), snow: num(o.snow, DEFAULT_POLY.snow, 0, 1) };
}

/** what the sprite generator made a sprite from (the look is the hill's `poly`) */
export interface SpriteGen {
  kind: string;
  /** 0-based */
  shape: number;
  variant: number;
}

/** another picture of a sprite for a season and / or a weather (the generator writes a summer one) */
export interface SpriteAlt {
  season?: SeasonId;
  weather?: WeatherId;
  file: string;
}

/** the trapezoid of light under a floodlight: how bright (0 = none) and how many times wider at the ground */
export interface BeamLook {
  strength: number;
  spread: number;
}

/** a block of seats on a sprite of stands, in fractions of the sprite's box: four corners where the feet stand (top left, top
 *  right, bottom right, bottom left; the top row is the farthest), rows, figure height (of the box height) and spacing (of its width) */
export interface SpriteSeats {
  points: [number, number][];
  rows: number;
  size: number;
  spacing: number;
}

/** a lamp of a floodlight sprite: centre u, v and radius r, fractions of the sprite's box (r of its width) */
export type SpriteLamp = [u: number, v: number, r: number];

/** a sprite: a separate picture put on a layer (the user's forest, stands, floodlights); x, y, w, h in px of that layer, so it moves with the layer's parallax */
export interface Sprite {
  /** unique in the recipe */
  id: number;
  layer: VecLayerId;
  /** an SVG file of public/assets/svg/hills (a PNG is wrapped in one by the editor) */
  file: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** made by the sprite generator: "redraw" makes its files again from these and the hill's `poly` */
  gen?: SpriteGen;
  /** pictures for other styles: a season with a weather beats the season alone, which beats the weather alone */
  alt?: SpriteAlt[];
  /** stands: where spectators of a "kibice" layer sit (crowd/scene.ts) */
  seats?: SpriteSeats[];
  /** stands: the part drawn in front of the spectators (the barrier), a file of the same box */
  front?: string;
  /** floodlight: lamps that shine in the light layer made for this layer (ExtraLayer.lightsFor) */
  lamps?: SpriteLamp[];
}
export const MAX_SPRITES = 300;

/** the sprites of one layer, back to front (list order) */
export const spritesOf = (r: VectorRecipe, id: VecLayerId): Sprite[] => (r.sprites ?? []).filter((s) => s.layer === id);

/** the picture a sprite shows in a style */
export function spriteFileIn(s: Pick<Sprite, 'file' | 'alt'>, season: SeasonId, weather: WeatherId): string {
  let best = s.file;
  let score = 0;
  for (const a of s.alt ?? []) {
    if ((a.season && a.season !== season) || (a.weather && a.weather !== weather)) continue;
    const n = (a.season ? 2 : 0) + (a.weather ? 1 : 0);
    if (n > score) [best, score] = [a.file, n];
  }
  return best;
}

/** every picture file of a sprite */
export const spriteFiles = (s: Sprite): string[] => [s.file, ...(s.alt ?? []).map((a) => a.file), ...(s.front ? [s.front] : [])];

const frac = (v: unknown, d: number): number => num(v, d, -2, 3);

function normalizeSprite(s: Partial<Sprite>, id: number): Sprite {
  const out: Sprite = { id, layer: s.layer!, file: s.file!, x: num(s.x, 0, -20000, 20000), y: num(s.y, 0, -20000, 20000), w: num(s.w, 100, 1, 20000), h: num(s.h, 100, 1, 20000) };
  const g = s.gen;
  if (g && typeof g.kind === 'string' && /^[a-z][a-z0-9-]{0,30}$/.test(g.kind)) out.gen = { kind: g.kind, shape: Math.round(num(g.shape, 0, 0, 99)), variant: Math.round(num(g.variant, 0, 0, 99)) };
  const alt: SpriteAlt[] = [];
  for (const a of Array.isArray(s.alt) ? s.alt : []) {
    const season = SEASONS.find((x) => x.id === a?.season)?.id;
    const weather = WEATHERS.find((x) => x.id === a?.weather)?.id;
    if (!a || typeof a.file !== 'string' || !isSvgFileName(a.file) || (!season && !weather) || alt.some((x) => x.season === season && x.weather === weather)) continue;
    alt.push({ ...(season ? { season } : {}), ...(weather ? { weather } : {}), file: a.file });
  }
  if (alt.length) out.alt = alt;
  const seats = (Array.isArray(s.seats) ? s.seats : []).flatMap((b): SpriteSeats[] => {
    const pts = Array.isArray(b?.points) ? b.points.filter((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])) : [];
    return pts.length === 4 ? [{ points: pts.map((p) => [frac(p[0], 0), frac(p[1], 0)] as [number, number]), rows: Math.round(num(b.rows, 3, 1, 40)), size: num(b.size, 0.15, 0.002, 1), spacing: num(b.spacing, 0.05, 0.0005, 1) }] : [];
  }).slice(0, 12);
  if (seats.length) out.seats = seats;
  if (typeof s.front === 'string' && isSvgFileName(s.front)) out.front = s.front;
  const lamps = (Array.isArray(s.lamps) ? s.lamps : []).flatMap((l): SpriteLamp[] => (Array.isArray(l) && l.length === 3 && l.every(Number.isFinite) ? [[frac(l[0], 0), frac(l[1], 0), num(l[2], 0.02, 0.001, 1)]] : [])).slice(0, 60);
  if (lamps.length) out.lamps = lamps;
  return out;
}

function normalizeSprites(raw: VectorRecipe['sprites']): VectorRecipe['sprites'] {
  const out: Sprite[] = [];
  for (const s of Array.isArray(raw) ? raw : []) {
    if (!s || typeof s.file !== 'string' || !isSvgFileName(s.file) || typeof s.layer !== 'string' || out.length >= MAX_SPRITES) continue;
    const id = typeof s.id === 'number' && Number.isInteger(s.id) && s.id >= 0 && !out.some((o) => o.id === s.id) ? s.id : Math.max(-1, ...out.map((o) => o.id)) + 1;
    out.push(normalizeSprite(s, id));
  }
  return out.length ? out : undefined;
}

/** x, y: offset of the picture's top-left corner, layer px; sx, sy: its size as a fraction of the layer size */
export interface LayerPlace {
  x: number;
  y: number;
  sx: number;
  sy: number;
}

export const DEFAULT_PLACE: Readonly<LayerPlace> = Object.freeze({ x: 0, y: 0, sx: 1, sy: 1 });
export const isDefaultPlace = (p: LayerPlace): boolean => p.x === 0 && p.y === 0 && p.sx === 1 && p.sy === 1;
export const placeOf = (r: VectorRecipe, id: VecLayerId): Readonly<LayerPlace> => r.place?.[id] ?? DEFAULT_PLACE;

/** stored places, clamped; the default ones are left out */
function normalizePlaces(raw: VectorRecipe['place']): VectorRecipe['place'] {
  const out: Partial<Record<VecLayerId, LayerPlace>> = {};
  for (const [id, v] of Object.entries(raw ?? {}) as [VecLayerId, Partial<LayerPlace> | undefined][]) {
    if (!v) continue;
    const p = { x: num(v.x, 0, -20000, 20000), y: num(v.y, 0, -20000, 20000), sx: num(v.sx, 1, 0.01, 20), sy: num(v.sy, 1, 0.01, 20) };
    if (!isDefaultPlace(p)) out[id] = p;
  }
  return Object.keys(out).length ? out : undefined;
}

/** the picture's own proportions kept: as large as fits into the layer, centred, standing on its bottom edge */
export function fitPlace(layer: { w: number; h: number }, file: { w: number; h: number }): LayerPlace {
  const s = Math.min(layer.w / file.w, layer.h / file.h);
  return { x: round2((layer.w - file.w * s) / 2), y: round2(layer.h - file.h * s), sx: (file.w * s) / layer.w, sy: (file.h * s) / layer.h };
}

/** one unit of the file's viewBox = one layer px, centred, standing on the bottom edge of the layer */
export function nativePlace(layer: { w: number; h: number }, file: { w: number; h: number }): LayerPlace {
  return { x: round2((layer.w - file.w) / 2), y: round2(layer.h - file.h), sx: file.w / layer.w, sy: file.h / layer.h };
}

const round2 = (v: number): number => Math.round(v * 100) / 100;

/**
 * The planes and their parallax X / Y: SPECIFICATION §3 values (starting points to calibrate). The sky does not move; the clouds
 * drift a little with the camera instead of the spec's 0 / 0, so that a long pan does not look frozen.
 */
export const VEC_LAYERS: { id: VecLayerId; label: string; parallax: number; parallaxY: number; z: number }[] = [
  { id: 'sky', label: 'P0 · niebo', parallax: 0, parallaxY: 0, z: -70 },
  { id: 'clouds', label: 'P0 · chmury', parallax: 0.04, parallaxY: 0.02, z: -68 },
  { id: 'mtn-far', label: 'P1 · góry daleko', parallax: 0.12, parallaxY: 0.08, z: -60 },
  { id: 'fog-far', label: 'F1 · mgła daleka', parallax: 0.17, parallaxY: 0.1, z: -55 },
  { id: 'ridges', label: 'P2 · bliższe grzbiety', parallax: 0.28, parallaxY: 0.18, z: -50 },
  { id: 'fog-mid', label: 'F2 · mgła pośrednia', parallax: 0.35, parallaxY: 0.22, z: -45 },
  { id: 'valley', label: 'P3 · dolina i jezioro', parallax: 0.48, parallaxY: 0.32, z: -40 },
  { id: 'fog-valley', label: 'F3 · mgła dolinna', parallax: 0.6, parallaxY: 0.4, z: -35 },
  { id: 'forest', label: 'P4 · bliskie lasy i pagórki', parallax: 0.75, parallaxY: 0.55, z: -30 },
  // negative z: the precipitation of the pack renderer falls in front of the whole picture
  { id: 'ground', label: 'W0 · teren pod skocznią', parallax: 1, parallaxY: 1, z: -5 },
  // behind the barrier: stands, the commentators' tower, the flame. No generator yet: it shows only as the user's SVG file
  { id: 'stadium', label: 'Teren za skocznią (trybuny, wieża, znicz)', parallax: 1, parallaxY: 1, z: -4 },
  { id: 'glow-back', label: 'Światła za skocznią', parallax: 1, parallaxY: 1, z: -3.5 },
  { id: 'hill', label: 'W1 · skocznia', parallax: 1, parallaxY: 1, z: -3 },
  { id: 'bands', label: 'Bandy na wybiegu', parallax: 1, parallaxY: 1, z: -2 },
  { id: 'front', label: 'Przedni plan', parallax: 1, parallaxY: 1, z: -1 },
  { id: 'glow-front', label: 'Światła przed skocznią', parallax: 1, parallaxY: 1, z: -0.5 },
];

/** the default seed of a hill: its own scene for every id */
export const vectorSeed = (id: string): number => [...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 100000, 7);

export const railOf = (r: VectorRecipe, at: RailPlace): RailKind => r.rails?.[at] ?? 'metal';

/** only what differs from the metal default is stored */
function normalizeRails(raw: VectorRecipe['rails']): VectorRecipe['rails'] {
  const out: Partial<Record<RailPlace, RailKind>> = {};
  for (const at of ['inrun', 'landing'] as const) if (raw?.[at] !== 'metal' && RAIL_KINDS.some((k) => k.id === raw?.[at])) out[at] = raw![at];
  return Object.keys(out).length ? out : undefined;
}

function normalizeRailSpans(raw: VectorRecipe['railSpans']): VectorRecipe['railSpans'] {
  const out: Partial<Record<RailPlace, RailSpan>> = {};
  for (const at of ['inrun', 'landing'] as const) {
    const v = raw?.[at];
    const span: RailSpan = {};
    if (typeof v?.from === 'number' && Number.isFinite(v.from)) span.from = num(v.from, 0, 0, 2000);
    if (typeof v?.to === 'number' && Number.isFinite(v.to)) span.to = num(v.to, 0, 0, 2000);
    if (typeof v?.height === 'number' && Number.isFinite(v.height)) span.height = num(v.height, 1, 0.2, 8);
    if (Object.keys(span).length) out[at] = span;
  }
  return Object.keys(out).length ? out : undefined;
}

function normalizeRailLooks(raw: VectorRecipe['railLooks']): VectorRecipe['railLooks'] {
  const out: Partial<Record<RailPlace, RailLook>> = {};
  for (const at of ['inrun', 'landing'] as const) {
    const v = raw?.[at];
    const color = typeof v?.color === 'string' ? toHex(v.color) : null;
    const look: RailLook = { ...(color ? { color } : {}), ...(typeof v?.opacity === 'number' && Number.isFinite(v.opacity) ? { opacity: num(v.opacity, 1, 0.05, 1) } : {}) };
    if (Object.keys(look).length) out[at] = look;
  }
  return Object.keys(out).length ? out : undefined;
}

export const defaultVector = (seed = 1): VectorRecipe => ({ version: 1, theme: 'day', seed, horizon: 0.53, peaks: 1, clouds: 1, forest: 1, trees: 1, lamps: true, boards: true });

/**
 * The planes of the old landscape generator that the low poly tabs (Zbocza, Góry, Pagórki i jeziora, Za skocznią) replace:
 * mountains, ridges, valley, forest, their fogs, the ground under the hill with its firs, the stadium picture and the firs of
 * the foreground. A new hill starts with them switched off.
 */
export const LEGACY_LAYERS: readonly VecLayerId[] = ['clouds', 'mtn-far', 'fog-far', 'ridges', 'fog-mid', 'valley', 'fog-valley', 'forest', 'ground', 'stadium', 'front'];

/** switches the old planes off (and the foreground firs with them) */
export function dropLegacyLayers(r: VectorRecipe): void {
  r.layers = { ...r.layers, ...Object.fromEntries(LEGACY_LAYERS.map((id) => [id, false])) };
  r.trees = 0;
}

/** the recipe of a new hill: the vector generator with the old landscape planes off */
export function newHillVector(seed: number): VectorRecipe {
  const r = defaultVector(seed);
  dropLegacyLayers(r);
  return r;
}

const num = (v: unknown, d: number, lo: number, hi: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);

/** only what differs from the tower with supports, ending at the start, is stored */
function inrunOptions(o: Partial<VectorRecipe>): Partial<VectorRecipe> {
  return {
    ...(o.inrunTop === 'deck' || o.inrunTop === 'none' ? { inrunTop: o.inrunTop } : {}),
    ...(o.inrunSupports === false ? { inrunSupports: false } : {}),
    ...(o.inrunToEdge === true ? { inrunToEdge: true } : {}),
  };
}

function normalizeExtra(raw: VectorRecipe['extra']): ExtraLayer[] | undefined {
  const out: ExtraLayer[] = [];
  for (const l of Array.isArray(raw) ? raw : []) {
    if (!l || !isCustomLayer(String(l.id)) || out.some((x) => x.id === l.id)) continue;
    const sun = l.sun && !l.lights ? { x: num(l.sun.x, 0, -20000, 20000), y: num(l.sun.y, 0, -20000, 20000), r: num(l.sun.r, 60, 4, 2000), color: toHex(String(l.sun.color)) ?? '#FFE7A8' } : undefined;
    const crowd = l.lights === true || sun ? undefined : normalizeCrowd(l.crowd);
    const lightsFor = l.lights === true && typeof l.lightsFor === 'string' && l.lightsFor !== l.id ? l.lightsFor : undefined;
    out.push({
      id: l.id, label: String(l.label ?? '').slice(0, 60) || l.id, ...(sun ? { sun } : {}), ...(l.lights === true ? { lights: true } : {}), ...(crowd ? { crowd } : {}),
      ...(l.zone === 'arena' ? { zone: 'arena' as const } : {}), ...(lightsFor ? { lightsFor } : {}),
    });
  }
  return out.length ? out : undefined;
}

const ownLightLayers = (extra: VectorRecipe['extra']): VecLayerId[] => (normalizeExtra(extra) ?? []).filter((l) => l.lights).map((l) => l.id);

/** the variants of every layer; the old summerFiles become "summer" variants (a variant that is already there wins) */
function normalizeVariants(raw: VectorRecipe['variants'], summer: VectorRecipe['files']): VectorRecipe['variants'] {
  const out: Partial<Record<VecLayerId, LayerVariant[]>> = {};
  const add = (id: VecLayerId, v: Partial<LayerVariant>): void => {
    const season = SEASONS.find((s) => s.id === v.season)?.id;
    const weather = WEATHERS.find((w) => w.id === v.weather)?.id;
    if (!season && !weather) return;
    const list = (out[id] ??= []);
    if (list.some((x) => x.season === season && x.weather === weather)) return;
    const file = typeof v.file === 'string' && isSvgFileName(v.file) ? v.file : undefined;
    list.push({ ...(season ? { season } : {}), ...(weather ? { weather } : {}), ...(file ? { file } : {}), ...(file && v.asDrawn === true ? { asDrawn: true } : {}) });
  };
  for (const [id, list] of Object.entries(raw ?? {}) as [VecLayerId, LayerVariant[]][]) for (const v of Array.isArray(list) ? list : []) add(id, v);
  for (const [id, file] of Object.entries(namedFiles(summer) ?? {}) as [VecLayerId, string][]) add(id, { season: 'summer', file });
  return Object.keys(out).length ? out : undefined;
}

function normalizeClips(raw: VectorRecipe['clips']): VectorRecipe['clips'] {
  const out: Record<string, Clip> = {};
  for (const [file, c] of Object.entries(raw ?? {})) {
    if (!isSvgFileName(file) || !c) continue;
    const frames = (Array.isArray(c.frames) ? c.frames : []).filter((f) => typeof f === 'string' && isSvgFileName(f)).slice(0, 60);
    const clip: Clip = {
      ...(typeof c.fps === 'number' ? { fps: num(c.fps, DEFAULT_FPS, 0.5, 30) } : {}),
      ...(typeof c.duration === 'number' ? { duration: num(c.duration, 1, 0.1, 60) } : {}),
      ...(frames.length ? { frames } : {}),
      ...(c.still === true ? { still: true } : {}),
    };
    if (Object.keys(clip).length) out[file] = clip;
  }
  return Object.keys(out).length ? out : undefined;
}

/** the drawing scale of a far layer, 0.4 … 1 */
export const LAYER_SCALE_MIN = 0.4;
export const scaleOf = (r: VectorRecipe, id: VecLayerId): number => r.scale?.[id] ?? 1;

function normalizeScale(raw: VectorRecipe['scale']): VectorRecipe['scale'] {
  const out: Partial<Record<VecLayerId, number>> = {};
  for (const [id, v] of Object.entries(raw ?? {}) as [VecLayerId, number][]) {
    const s = Math.round(num(v, 1, LAYER_SCALE_MIN, 1) * 100) / 100;
    if (s < 1) out[id] = s;
  }
  return Object.keys(out).length ? out : undefined;
}

function normalizeParallax(raw: VectorRecipe['parallax']): VectorRecipe['parallax'] {
  const out: Partial<Record<VecLayerId, { x: number; y: number }>> = {};
  for (const [id, p] of Object.entries(raw ?? {}) as [VecLayerId, { x?: number; y?: number }][]) {
    if (!p) continue;
    const base = VEC_LAYERS.find((l) => l.id === id);
    const x = num(p.x, base?.parallax ?? 1, 0, 2);
    const y = num(p.y, base?.parallaxY ?? 1, 0, 2);
    if (x !== (base?.parallax ?? 1) || y !== (base?.parallaxY ?? 1)) out[id] = { x, y };
  }
  return Object.keys(out).length ? out : undefined;
}

function normalizeMotions(raw: VectorRecipe['motion']): VectorRecipe['motion'] {
  const list = Object.entries(raw ?? {}).map(([id, m]) => [id, normalizeMotion(m)] as const).filter(([, m]) => !!m);
  return list.length ? (Object.fromEntries(list) as VectorRecipe['motion']) : undefined;
}

/** the optional fields that are left out when they are empty */
const optional = <K extends keyof VectorRecipe>(key: K, value: VectorRecipe[K] | undefined): Partial<VectorRecipe> => (value === undefined ? {} : ({ [key]: value } as Partial<VectorRecipe>));

/** until the boards and the lines were chosen apart, a line style stood in `boardStyle` and meant "lines, no boards" */
function oldLineStyle(o: Partial<VectorRecipe>): Partial<VectorRecipe> {
  const old = MARK_STYLES.find((s) => s.id === (o.boardStyle as string | undefined))?.id;
  if (!old) return o;
  const { boardNumbers, ...rest } = o as Partial<VectorRecipe> & { boardNumbers?: boolean };
  return { ...rest, boards: false, marks: old, ...(boardNumbers ? { markNumbers: true } : {}) };
}

/** a stored (possibly partial) recipe filled up with defaults and clamped */
export function normalizeVector(raw: Partial<VectorRecipe> | undefined, seed = 1): VectorRecipe {
  const d = defaultVector(seed);
  const o = oldLineStyle(raw ?? {});
  return {
    version: 1,
    theme: 'day',
    seed: Math.round(num(o.seed, d.seed, -2147483648, 4294967295)),
    horizon: num(o.horizon, d.horizon, 0.3, 0.9),
    peaks: num(o.peaks, d.peaks, 0.4, 1.6),
    clouds: num(o.clouds, d.clouds, 0, 2),
    forest: num(o.forest, d.forest, 0.3, 2),
    trees: num(o.trees, d.trees, 0, 2),
    lamps: o.lamps !== false,
    ...(o.beam && typeof o.beam === 'object' ? { beam: { strength: num(o.beam.strength, 0.7, 0, 1), spread: num(o.beam.spread, 3.2, 1, 8) } } : {}),
    boards: o.boards !== false,
    ...optional('bandText', typeof o.bandText === 'string' && o.bandText.trim() ? o.bandText.trim().slice(0, 40) : undefined),
    ...optional('bands', normalizeBands(o.bands)),
    ...(normalizeRails(o.rails) ? { rails: normalizeRails(o.rails) } : {}),
    ...optional('railSpans', normalizeRailSpans(o.railSpans)),
    ...optional('boardStyle', o.boardStyle !== 'post' && BOARD_STYLES.some((s) => s.id === o.boardStyle) ? o.boardStyle : undefined),
    ...optional('marks', MARK_STYLES.find((s) => s.id === o.marks)?.id),
    ...optional('markNumbers', o.markNumbers === true ? true : undefined),
    ...optional('zoneStyle', o.zoneStyle === 'ticks' ? ('ticks' as const) : undefined),
    ...optional('knoll', normalizeKnoll(o.knoll)),
    ...optional('railLooks', normalizeRailLooks(o.railLooks)),
    ...optional('substructure', normalizeSubstructure(o.substructure, isSvgFileName)),
    ...(o.layers ? { layers: { ...o.layers } } : {}),
    ...(o.mode === 'manual' ? { mode: 'manual' as const } : {}),
    ...(namedFiles(o.files) ? { files: namedFiles(o.files) } : {}),
    ...inrunOptions(o),
    ...optional('extra', normalizeExtra(o.extra)),
    ...optional('order', Array.isArray(o.order) && o.order.length ? [...new Set(o.order.filter((id) => typeof id === 'string'))] : undefined),
    ...optional('ahead', typeof o.ahead === 'number' && o.ahead >= 1 ? Math.min(99, Math.floor(o.ahead)) : undefined),
    ...optional('parallax', normalizeParallax(o.parallax)),
    ...optional('scale', normalizeScale(o.scale)),
    ...optional('variants', normalizeVariants(o.variants, o.summerFiles)),
    ...optional('clips', normalizeClips(o.clips)),
    ...optional('motion', normalizeMotions(o.motion)),
    ...(normalizePlaces(o.place) ? { place: normalizePlaces(o.place) } : {}),
    ...optional('sprites', normalizeSprites(o.sprites)),
    ...optional('poly', normalizePoly(o.poly)),
    ...optional('scenery', isScenery(o.scenery) ? o.scenery : undefined),
    ...optional('build', readBuild(o.build)),
    ...optional('style', isStyleId(o.style) ? o.style : undefined),
    ...optional('styleVariants', normalizeChoice(o.styleVariants)),
    ...optional('glows', normalizeGlows(o.glows, ownLightLayers(o.extra))),
    ...optional('glowStyles', normalizeGlowStyles(o.glowStyles, ownLightLayers(o.extra))),
    ...(normalizeHillLight(o.light) ? { light: normalizeHillLight(o.light) } : {}),
  };
}

/** the variants of the style a hill takes (style/variants.ts), by kind; missing kinds are drawn by the hill's seed */
function normalizeChoice(raw: VectorRecipe['styleVariants']): VectorRecipe['styleVariants'] {
  const list = Object.entries(raw ?? {}).filter(([, id]) => typeof id === 'string' && /^([a-z0-9-]+\/)?[a-z0-9-]+$/.test(id));
  return list.length ? (Object.fromEntries(list) as VectorRecipe['styleVariants']) : undefined;
}

function namedFiles(raw: VectorRecipe['files']): VectorRecipe['files'] {
  const list = Object.entries(raw ?? {}).filter(([, f]) => typeof f === 'string' && isSvgFileName(f));
  return list.length ? (Object.fromEntries(list) as VectorRecipe['files']) : undefined;
}

/** a file name the manual mode accepts: letters, digits, - _ . ending in .svg, nothing that leaves the folder */
export const isSvgFileName = (f: string): boolean => /^\w[\w.-]*\.svg$/i.test(f) && !f.includes('..');

/** the SVG file a layer is drawn from, or null when the layer is generated */
export const manualFile = (r: VectorRecipe, id: VecLayerId): string | null => (r.mode === 'manual' || isCustomLayer(id) ? (r.files?.[id] ?? null) : null);
