// Lights placed on the picture. They live in light layers: the built-in 'glow-back' / 'glow-front' and any number of the
// user's own, anywhere in the layer list. A light layer is blended with "screen" over everything under it, so a light only
// makes what lies under it brighter. Each light says in which weathers it is on; the lighting style never changes its colour.
// The housing of a floodlight is a thing, not a light: it is drawn normally, right under its layer, in every style.
// Here: the data, how it is stored and how it gets into a scene; the drawing is in glowShapes.ts. Render only, pure.
import { toHex } from './light/colour';
import { WEATHERS, weatherOf, type LightStyleId, type WeatherId } from './light/styles';
import { glowShapes, housingShape } from './glowShapes';
import type { Motion } from './anim/motion';
import type { VecLayer, VecLayerId, VecScene } from './types';

export { glowShapes } from './glowShapes';

/** the light layers every hill has */
export const GLOW_LAYERS: readonly VecLayerId[] = ['glow-back', 'glow-front'];
export const isGlowLayer = (id: VecLayerId): boolean => GLOW_LAYERS.includes(id);

export type XY = [x: number, y: number];

interface GlowBase {
  /** the light layer it is on */
  layer: VecLayerId;
  /** '#RRGGBB' */
  color: string;
  /** 0..1 */
  strength: number;
  /** the weathers it is on in (the same in winter and summer) */
  styles: WeatherId[];
}

/** the shape of a beam: a trapezoid from the source to its end */
export interface BeamForm {
  /** width at the source and at the end, layer px */
  w0: number;
  w1: number;
  /** 0 = hard edges, 1 = soft */
  softness: number;
  /** how it fades along its length: 0 = even to the end, 0.5 = gone at the end, 1 = gone half way */
  falloff: number;
}

/** a floodlight: a beam from the source (x, y) to its end (tx, ty), layer px */
export interface BeamGlow extends GlowBase, BeamForm {
  kind: 'beam';
  x: number;
  y: number;
  tx: number;
  ty: number;
}

/** an elongated lamp instead of a round one */
export interface LongLamp {
  /** layer px */
  length: number;
  thickness: number;
  /** degrees; missing = along the curve (in a floodlight: along its rows). In a floodlight it turns with the floodlight */
  angle?: number;
}

/** small lamps, evenly spaced along a polyline or a curve; one lamp stands at the first point */
export interface LampsGlow extends GlowBase {
  kind: 'lamps';
  points: XY[];
  curve: 'line' | 'smooth';
  count: number;
  /** spacing along the curve, layer px: it sets the number of lamps instead of `count` */
  gap?: number;
  /** how far the shine of one lamp reaches, px */
  radius: number;
  /** radius of the bright core of a round lamp, px; missing = from the shine */
  size?: number;
  long?: LongLamp;
}

export interface MatrixBeam extends BeamForm {
  tx: number;
  ty: number;
  strength: number;
}

/** the user's picture of the housing, centred on the floodlight (moved by dx, dy) and turned with it */
export interface Housing {
  file: string;
  w: number;
  h: number;
  dx: number;
  dy: number;
}

/** a floodlight of rows × columns lamps, one source */
export interface MatrixGlow extends GlowBase {
  kind: 'matrix';
  /** the centre */
  x: number;
  y: number;
  rows: number;
  cols: number;
  /** distance of the lamp centres, px */
  gapX: number;
  gapY: number;
  /** radius of one lamp, px */
  size: number;
  /** how far the common shine reaches beyond the lamps, px (0 = none) */
  radius: number;
  /** degrees, clockwise */
  angle: number;
  long?: LongLamp;
  beam?: MatrixBeam;
  housing?: Housing;
}

export type Glow = BeamGlow | LampsGlow | MatrixGlow;

export const DEFAULT_GLOW_STYLES: readonly WeatherId[] = ['dusk', 'night'];
export const MAX_LAMPS = 300;
export const MAX_MATRIX = 20;
export const MAX_POINTS = 60;

/** width at the end of a cone that opens by `angle` degrees over `length` (how the beams were set before) */
export const coneWidth = (length: number, angle: number): number => Math.round(2 * length * Math.tan((angle * Math.PI) / 360) * 100) / 100;
const CONE_SOURCE = 2.8;

const base = (layer: VecLayerId, color: string, strength: number): GlowBase => ({ layer, color, strength, styles: [...DEFAULT_GLOW_STYLES] });

export const newBeam = (x: number, y: number, tx: number, ty: number, layer: VecLayerId = 'glow-back'): BeamGlow =>
  ({ kind: 'beam', ...base(layer, '#FFF1C4', 0.55), x, y, tx, ty, w0: CONE_SOURCE, w1: coneWidth(Math.hypot(tx - x, ty - y), 28), softness: 0.7, falloff: 0.5 });

export const newLamps = (x: number, y: number, x2: number, y2: number, count: number, layer: VecLayerId = 'glow-front'): LampsGlow =>
  ({ kind: 'lamps', ...base(layer, '#FFE08A', 0.9), points: [[x, y], [x2, y2]], curve: 'line', count, radius: 4 });

export const newMatrix = (x: number, y: number, layer: VecLayerId = 'glow-back'): MatrixGlow =>
  ({ kind: 'matrix', ...base(layer, '#FFF6D8', 0.9), x, y, rows: 3, cols: 4, gapX: 5, gapY: 5, size: 1.6, radius: 14, angle: 0 });

export const newMatrixBeam = (m: MatrixGlow): MatrixBeam => {
  const len = 160;
  return { tx: m.x - len * 0.6, ty: m.y + len * 0.8, strength: 0.4, w0: Math.max(2, (m.cols - 1) * m.gapX + 2 * m.size), w1: 80, softness: 0.7, falloff: 0.5 };
};

const num = (v: unknown, d: number, lo: number, hi: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
const whole = (v: unknown, d: number, lo: number, hi: number): number => Math.round(num(v, d, lo, hi));
const at = (v: unknown, d: number): number => num(v, d, -20000, 20000);

export const normalizeStyles = (raw: unknown, d: readonly WeatherId[] = DEFAULT_GLOW_STYLES): WeatherId[] =>
  Array.isArray(raw) ? WEATHERS.map((s) => s.id).filter((id) => raw.includes(id)) : [...d];

type Raw = Record<string, unknown>;
const rawOf = (v: unknown): Raw | null => (v && typeof v === 'object' ? (v as Raw) : null);

const beamForm = (g: Raw, w0: number, w1: number): BeamForm => ({
  w0: num(g.w0, w0, 0, 2000),
  w1: num(g.w1, w1, 0, 4000),
  softness: num(g.softness, 0.7, 0, 1),
  falloff: num(g.falloff, 0.5, 0, 1),
});

function normalizeLong(raw: unknown): LongLamp | undefined {
  const o = rawOf(raw);
  if (!o) return undefined;
  return {
    length: num(o.length, 8, 0.5, 200),
    thickness: num(o.thickness, 1.6, 0.3, 60),
    ...(typeof o.angle === 'number' && Number.isFinite(o.angle) ? { angle: num(o.angle, 0, -180, 180) } : {}),
  };
}

function normalizeHousing(raw: unknown, fileOk: (f: string) => boolean): Housing | undefined {
  const o = rawOf(raw);
  if (!o || typeof o.file !== 'string' || !fileOk(o.file)) return undefined;
  return { file: o.file, w: num(o.w, 30, 1, 2000), h: num(o.h, 24, 1, 2000), dx: at(o.dx, 0), dy: at(o.dy, 0) };
}

const HOUSING_FILE = /^\w[\w.-]*\.svg$/i;
const housingFileOk = (f: string): boolean => HOUSING_FILE.test(f) && !f.includes('..');

/** the points of a row; the old rows had only their two ends */
function normalizePoints(g: Raw): XY[] | null {
  const list = Array.isArray(g.points) ? (g.points as unknown[]) : null;
  if (list) {
    const out = list.flatMap((p): XY[] => (Array.isArray(p) && typeof p[0] === 'number' && typeof p[1] === 'number' ? [[at(p[0], 0), at(p[1], 0)]] : []));
    return out.length ? out.slice(0, MAX_POINTS) : null;
  }
  if (typeof g.x !== 'number' || typeof g.y !== 'number') return null;
  const x = at(g.x, 0);
  const y = at(g.y, 0);
  return [[x, y], [at(g.x2, x), at(g.y2, y)]];
}

/**
 * Stored lights, clamped; what cannot be read is left out. `own`: the ids of the user's light layers. Old lights had a
 * `plane` ('back' / 'front') instead of a layer, a cone `angle` instead of two widths, and rows as two end points.
 */
export function normalizeGlows(raw: unknown, own: readonly VecLayerId[] = []): Glow[] | undefined {
  const out: Glow[] = [];
  for (const item of Array.isArray(raw) ? (raw as unknown[]) : []) {
    const g = rawOf(item);
    if (!g) continue;
    const named = g.layer as VecLayerId | undefined;
    const layer: VecLayerId = named && (isGlowLayer(named) || own.includes(named)) ? named : g.plane === 'front' ? 'glow-front' : 'glow-back';
    const common: GlowBase = {
      layer,
      color: (typeof g.color === 'string' && toHex(g.color)) || '#FFF1C4',
      strength: num(g.strength, 0.6, 0, 1),
      styles: normalizeStyles(g.styles),
    };
    if (g.kind === 'lamps') {
      const points = normalizePoints(g);
      if (!points) continue;
      const long = normalizeLong(g.long);
      out.push({
        kind: 'lamps', ...common, points, curve: g.curve === 'smooth' ? 'smooth' : 'line',
        count: whole(g.count, 1, 1, MAX_LAMPS), radius: num(g.radius, 4, 1, 80),
        ...(typeof g.gap === 'number' && Number.isFinite(g.gap) ? { gap: num(g.gap, 8, 1, 1000) } : {}),
        ...(typeof g.size === 'number' && Number.isFinite(g.size) ? { size: num(g.size, 1, 0.3, 30) } : {}),
        ...(long ? { long } : {}),
      });
      continue;
    }
    if ((g.kind !== 'beam' && g.kind !== 'matrix') || typeof g.x !== 'number' || typeof g.y !== 'number') continue;
    const x = at(g.x, 0);
    const y = at(g.y, 0);
    if (g.kind === 'beam') {
      const tx = at(g.tx, x);
      const ty = at(g.ty, y + 100);
      const old = coneWidth(Math.hypot(tx - x, ty - y), num(g.angle, 28, 2, 120));
      out.push({ kind: 'beam', ...common, x, y, tx, ty, ...beamForm(g, CONE_SOURCE, old) });
      continue;
    }
    const b = rawOf(g.beam);
    const long = normalizeLong(g.long);
    const housing = normalizeHousing(g.housing, housingFileOk);
    out.push({
      kind: 'matrix', ...common, x, y,
      rows: whole(g.rows, 3, 1, MAX_MATRIX), cols: whole(g.cols, 4, 1, MAX_MATRIX),
      gapX: num(g.gapX, 5, 0, 200), gapY: num(g.gapY, 5, 0, 200),
      size: num(g.size, 1.6, 0.3, 30), radius: num(g.radius, 14, 0, 300), angle: num(g.angle, 0, -180, 180),
      ...(long ? { long } : {}),
      ...(b ? { beam: { tx: at(b.tx, x), ty: at(b.ty, y + 100), strength: num(b.strength, 0.4, 0, 1), ...beamForm(b, 16, 80) } } : {}),
      ...(housing ? { housing } : {}),
    });
  }
  return out.length ? out : undefined;
}

/** which weathers show the user's own SVG file of a light layer; the default is left out */
export type GlowFileStyles = Partial<Record<VecLayerId, WeatherId[]>>;

/** old recipes named the two built-in layers 'back' and 'front' */
const OLD_PLANES: Record<string, VecLayerId> = { back: 'glow-back', front: 'glow-front' };

export function normalizeGlowStyles(raw: unknown, own: readonly VecLayerId[] = []): GlowFileStyles | undefined {
  const out: GlowFileStyles = {};
  for (const [key, v] of Object.entries(rawOf(raw) ?? {})) {
    const id = OLD_PLANES[key] ?? (key as VecLayerId);
    if (!v || (!isGlowLayer(id) && !own.includes(id))) continue;
    const list = normalizeStyles(v);
    if (list.join() !== DEFAULT_GLOW_STYLES.join()) out[id] = list;
  }
  return Object.keys(out).length ? out : undefined;
}

export const glowStylesOf = (styles: GlowFileStyles | undefined, id: VecLayerId): readonly WeatherId[] => styles?.[id] ?? DEFAULT_GLOW_STYLES;

/** the housing pictures of the floodlights of a layer */
export const housingFiles = (glows: readonly Glow[] | undefined, id?: VecLayerId): string[] =>
  [...new Set((glows ?? []).flatMap((g) => (g.kind === 'matrix' && g.housing && (id === undefined || g.layer === id) ? [g.housing.file] : [])))];

export interface GlowRecipe {
  glows?: readonly Glow[];
  glowStyles?: GlowFileStyles;
  layers?: Partial<Record<VecLayerId, boolean>>;
}

/** what withGlows has to know about a layer of the hill (layerModel.ts) */
export interface GlowLayerInfo {
  id: VecLayerId;
  z: number;
  parallax: number;
  parallaxY: number;
  light: boolean;
  ahead?: boolean;
  motion?: Motion;
}

/** a housing moves with its lights but neither pulses nor blinks with them */
const rigid = (m: Motion | undefined): Motion | undefined => (m && m.kind !== 'pulse' && m.kind !== 'blink' ? m : undefined);

/** how far under its lights a housing lies; less than any distance between two layers */
const UNDER = 1e-4;

/**
 * The scene with the lights of `style`: every light layer gets the user's SVG file (only in the weathers chosen for it) and
 * the placed lights that are on, and is blended with "screen"; housings come in a normal layer right under it.
 */
export function withGlows(scene: VecScene, recipe: GlowRecipe, style: LightStyleId, infos: readonly GlowLayerInfo[]): VecScene {
  const weather = weatherOf(style);
  const lightLayers = infos.filter((l) => l.light);
  const ids = new Set(lightLayers.map((l) => l.id));
  const placed = (recipe.glows ?? []).filter((x) => x.styles.includes(weather));
  if (!placed.length && !housingFiles(recipe.glows).length && !scene.layers.some((l) => ids.has(l.id))) return scene;
  const layers: VecLayer[] = scene.layers.filter((l) => !ids.has(l.id));
  for (const info of lightLayers) {
    if (recipe.layers?.[info.id] === false) continue;
    const drawn = scene.layers.find((l) => l.id === info.id);
    const file = drawn && glowStylesOf(recipe.glowStyles, info.id).includes(weather) ? drawn.shapes : [];
    const shapes = [...file, ...glowShapes(placed.filter((x) => x.layer === info.id))];
    const housings = (recipe.glows ?? []).flatMap((g) => (g.layer === info.id && g.kind === 'matrix' && g.housing ? [housingShape(g, g.housing)] : []));
    if (!shapes.length && !housings.length) continue;
    const size = drawn ?? scene.sizeOf?.(info.parallax, info.parallaxY) ?? sizeAround(scene, [...shapes, ...housings]);
    const fit = drawn ? drawn.fit : scene.fitOf?.(info.parallax, info.parallaxY);
    const frame = { id: info.id, parallax: info.parallax, parallaxY: info.parallaxY, w: size.w, h: size.h, ...(info.ahead ? { ahead: true } : {}), ...(fit ? { fit } : {}) };
    if (housings.length) {
      const motion = rigid(info.motion);
      layers.push({ ...frame, z: info.z - UNDER, shapes: housings, housing: true, ...(motion ? { motion } : {}) });
    }
    if (shapes.length) layers.push({ ...frame, z: info.z, shapes, blend: 'screen', ...(info.motion ? { motion: info.motion } : {}) });
  }
  return { ...scene, layers: layers.sort((a, b) => a.z - b.z) };
}

function sizeAround(scene: VecScene, shapes: readonly { box: readonly number[] }[]): { w: number; h: number } {
  const world = scene.layers.filter((l) => l.parallax === 1 && l.parallaxY === 1);
  return {
    w: Math.ceil(Math.max(0, ...world.map((l) => l.w), ...shapes.map((s) => Math.min(s.box[2]!, 20000)))),
    h: Math.ceil(Math.max(0, ...world.map((l) => l.h)) || Math.max(...shapes.map((s) => s.box[3]!))),
  };
}
