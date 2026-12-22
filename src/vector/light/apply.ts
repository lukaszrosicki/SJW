// A lighting style applied to the two kinds of drawing: the shapes of the generated scene and the text of a hand-drawn SVG file.
// Also: the lists of colours the editor's "Kolory" tab shows. Pure, no DOM.
import type { Paint, Shape, VecLayer, VecLayerId, VecScene } from '../types';
import { hexOf, parseColour, withAlpha } from './colour';
import { seasonOf, type ColourScope, type Lighting, type LightStyleId } from './styles';
import { summerScene } from './season';
import { isGlowLayer, withGlows } from '../glow';
import { placeOf, type VectorRecipe } from '../recipe';
import { layerList, pickVariant } from '../layerModel';
import { manualShape, mirroredRow } from '../manualShape';
import { withCrowds } from '../crowd/scene';
import { spriteGlows, spriteScene } from '../spriteStyle';
import type { Attendance } from '../../audio/catalogue';

/** `colour` (any form) in the style; what cannot be read stays as it is */
function relit(colour: string, layer: VecLayerId, light: Lighting, scope: ColourScope): string {
  const c = parseColour(colour);
  if (!c) return colour;
  const from = hexOf(c);
  const to = light.resolve(layer, from, scope).hex;
  return to === from ? colour : withAlpha(to, c.a);
}

/** the colour with its alpha multiplied (the bands of fog in thick weather) */
function thicken(colour: string, by: number): string {
  const c = by === 1 ? null : parseColour(colour);
  return c && c.a < 1 ? withAlpha(hexOf(c), Math.min(1, c.a * by)) : colour;
}

function mapPaint(p: Paint, f: (c: string) => string): Paint {
  return typeof p === 'string' ? f(p) : { ...p, stops: p.stops.map(([at, c]) => [at, f(c)] as const) };
}

function mapShape(s: Shape, f: (c: string) => string): Shape {
  if (s.image !== undefined) return s; // the file is recoloured when it is loaded
  if (s.blend) return s; // a light keeps its colour
  return {
    ...s,
    ...(s.fill !== undefined ? { fill: mapPaint(s.fill, f) } : {}),
    ...(s.stroke ? { stroke: { ...s.stroke, paint: mapPaint(s.stroke.paint, f) } } : {}),
    ...(s.text ? { text: { ...s.text, color: f(s.text.color) } } : {}),
  };
}

/** the generated scene in the style; the winter day with nothing set returns the very same scene */
export function lightScene(scene: VecScene, light: Lighting): VecScene {
  if (light.identity('gen')) return scene;
  const rule = light.mist;
  const layers: VecLayer[] = (seasonOf(light.style) === 'summer' ? summerScene(scene) : scene).layers.map((layer) => {
    const memo = new Map<string, string>();
    const thick = layer.id.startsWith('fog-') ? rule : 1;
    const f = (c: string): string => {
      let v = memo.get(c);
      if (v === undefined) memo.set(c, (v = thicken(relit(c, layer.id, light, 'gen'), thick)));
      return v;
    };
    return { ...layer, shapes: layer.shapes.map((s) => mapShape(s, f)) };
  });
  return { ...scene, layers, backdrop: relit(scene.backdrop, 'sky', light, 'gen') };
}

/** the pictures the variants of the style put in the place of the layers (a variant without a file takes the layer out) */
function variantScene(scene: VecScene, recipe: VectorRecipe, style: LightStyleId): VecScene {
  if (!recipe.variants) return scene;
  const layers = scene.layers.flatMap((l): VecLayer[] => {
    const v = pickVariant(recipe, l.id, style);
    if (!v) return [l];
    if (!v.file) return [];
    const p = placeOf(recipe, l.id);
    // a far layer drawn smaller: the picture keeps its size of scale 1, with mirrored copies at its sides (scene.ts)
    const shapes = l.art ? mirroredRow(manualShape(v.file, l.art.w, l.art.h, { ...p, x: p.x + l.art.dx, y: p.y + l.art.dy }), l.w) : [manualShape(v.file, l.w, l.h, p)];
    return [{ ...l, shapes }];
  });
  return { ...scene, layers };
}

/** the picture files a scene draws; a spectator also has the one with raised arms */
export const sceneFiles = (scene: VecScene): string[] => [...new Set(scene.layers.flatMap((l) => l.shapes.flatMap((s) => (s.image === undefined ? [] : s.fan?.up ? [s.image, s.fan.up.image] : [s.image]))))];

/** the picture of a style: its colours, the lights that are on in it and the spectators of an attendance */
export function styledScene(scene: VecScene, recipe: VectorRecipe, light: Lighting, stands: Attendance = 'empty'): VecScene {
  if (scene.restyle) return scene.restyle(light.style, stands);
  const layers = layerList(recipe).map((l) => ({ ...l, motion: recipe.motion?.[l.id] }));
  const lamps = spriteGlows(recipe);
  const glows = lamps.length ? { ...recipe, glows: [...(recipe.glows ?? []), ...lamps] } : recipe;
  return withCrowds(withGlows(spriteScene(variantScene(lightScene(scene, light), recipe, light.style), recipe, light.style), glows, light.style, layers), recipe, light.style, stands);
}

/** a colour of an SVG file: a presentation attribute or a CSS declaration (style="…" or <style>) */
const SVG_COLOUR = /(?<![\w:-])((?:fill|stroke|stop-color|flood-color|lighting-color|color)\s*(?::|=\s*["'])\s*)(#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|[a-zA-Z]+)/g;

/**
 * The file in the style. A shape without any fill stays black (the SVG default), and embedded bitmaps are not changed. The
 * picture of a light layer keeps its colours, unless it is a `thing` in it (the housing of a floodlight).
 */
export function recolourSvg(text: string, layer: VecLayerId, light: Lighting, thing = false): string {
  if ((!thing && isGlowLayer(layer)) || light.identity('file')) return text;
  const memo = new Map<string, string>();
  return text.replace(SVG_COLOUR, (all, head: string, value: string) => {
    let v = memo.get(value);
    if (v === undefined) memo.set(value, (v = relit(value, layer, light, 'file')));
    return v === value ? all : `${head}${v}`;
  });
}

/** how often each colour is used */
export type ColourCount = Map<string, number>;

const count = (m: ColourCount, colour: string): void => {
  const c = parseColour(colour);
  if (c) m.set(hexOf(c), (m.get(hexOf(c)) ?? 0) + 1);
};

export function svgColours(text: string): ColourCount {
  const out: ColourCount = new Map();
  for (const m of text.matchAll(SVG_COLOUR)) count(out, m[2]!);
  return out;
}

/** the colours of the generated layers (manual layers have none here) */
export function sceneColours(scene: VecScene): Map<VecLayerId, ColourCount> {
  const out = new Map<VecLayerId, ColourCount>();
  for (const layer of scene.layers) {
    const m: ColourCount = new Map();
    const paint = (p: Paint): void => {
      if (typeof p === 'string') count(m, p);
      else for (const [, c] of p.stops) count(m, c);
    };
    for (const s of layer.shapes) {
      if (s.image !== undefined || s.blend) continue;
      if (s.fill !== undefined) paint(s.fill);
      if (s.stroke) paint(s.stroke.paint);
      if (s.text) count(m, s.text.color);
    }
    if (layer.id === 'sky') count(m, scene.backdrop);
    if (m.size) out.set(layer.id, m);
  }
  return out;
}
