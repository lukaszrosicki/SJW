// Sprites in a lighting style: the picture a sprite shows in it (its summer picture, …) and the lamps of the floodlight sprites,
// which shine in the light layer made for their layer (ExtraLayer.lightsFor). Pure, no DOM.
import { DEFAULT_GLOW_STYLES, type Glow } from './glow';
import type { BeamLook } from './recipe';
import type { VecLayerId } from './types';
import { seasonOf, weatherOf, type LightStyleId } from './light/styles';
import { spriteFileIn, type Sprite, type VectorRecipe } from './recipe';
import type { VecScene } from './types';

/** the scene with every sprite showing its picture of the style */
export function spriteScene(scene: VecScene, recipe: VectorRecipe, style: LightStyleId): VecScene {
  const varied = (recipe.sprites ?? []).filter((s) => s.alt?.length);
  if (!varied.length) return scene;
  const season = seasonOf(style);
  const weather = weatherOf(style);
  let changed = false;
  const layers = scene.layers.map((l) => {
    const swap = new Map(varied.filter((s) => s.layer === l.id).map((s) => [s.file, spriteFileIn(s, season, weather)] as const).filter(([a, b]) => a !== b));
    if (!swap.size) return l;
    changed = true;
    return { ...l, shapes: l.shapes.map((s) => (s.role === 'sprite' && s.image !== undefined && swap.has(s.image) ? { ...s, image: swap.get(s.image)! } : s)) };
  });
  return changed ? { ...scene, layers } : scene;
}

/** the colour of the generator's floodlights */
export const LAMP_COLOR = '#FFF6D8';

/** where the lamps of a sprite are, in px of its layer, with their radius */
export const lampsOf = (s: Sprite): { x: number; y: number; r: number }[] =>
  (s.lamps ?? []).map(([u, v, r]) => ({ x: Math.round((s.x + u * s.w) * 100) / 100, y: Math.round((s.y + v * s.h) * 100) / 100, r: Math.round(r * s.w * 100) / 100 }));

/** from how many lamps a sprite is a floodlight and not a lantern */
const MATRIX_LAMPS = 6;

/** a floodlight of many lamps throws a trapezoid of light down to the foot of its mast */
function floodBeam(layer: VecLayerId, s: Sprite, lamps: readonly { x: number; y: number; r: number }[], look: BeamLook = { strength: 0.7, spread: 3.2 }): Glow | null {
  if (lamps.length < MATRIX_LAMPS || look.strength <= 0) return null;
  const xs = lamps.map((l) => l.x);
  const ys = lamps.map((l) => l.y);
  const mid = (list: number[]): number => (Math.min(...list) + Math.max(...list)) / 2;
  const width = Math.max(...xs) - Math.min(...xs) + 2 * lamps[0]!.r;
  const x = mid(xs);
  const y = mid(ys);
  const down = s.y + s.h - y;
  if (down <= 0) return null;
  return { kind: 'beam', layer, color: LAMP_COLOR, strength: look.strength, styles: [...DEFAULT_GLOW_STYLES], x, y, tx: x, ty: y + down * 1.15, w0: width, w1: width * look.spread, softness: 0.6, falloff: 0.35 };
}

/** the lights of the floodlight sprites: one lamp per lamp of the picture, in the light layer made for the sprite's layer */
export function spriteGlows(recipe: VectorRecipe): Glow[] {
  const out: Glow[] = [];
  for (const own of recipe.extra ?? []) {
    if (!own.lights || !own.lightsFor || recipe.layers?.[own.lightsFor] === false) continue;
    for (const s of recipe.sprites ?? []) {
      if (s.layer !== own.lightsFor) continue;
      const lamps = lampsOf(s);
      const beam = floodBeam(own.id, s, lamps, recipe.beam);
      if (beam) out.push(beam);
      for (const l of lamps) {
        out.push({ kind: 'lamps', layer: own.id, color: LAMP_COLOR, strength: 0.95, styles: [...DEFAULT_GLOW_STYLES], points: [[l.x, l.y]], curve: 'line', count: 1, radius: Math.max(2, l.r * 3.2), size: Math.max(0.4, l.r * 0.95) });
      }
    }
  }
  return out;
}
