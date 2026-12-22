// The vector scene of a hill: recipe + frame (profile and guide lines) → layers of shapes. Pure and deterministic: the same
// seed, recipe and hill always give the same shapes (sceneHash, tested).
import { frontLayer } from './layers/front';
import { readHill } from './hill2/adapter';
import { hillStructure, hillTerrain } from './hill2/builder';
import { HILL_TONES } from './hill2/palette';
import { terrainDecor } from './hill2/decor';
import { Painter, Path } from './path';
import { VEC_PALETTES } from './palette';
import { manualFile, placeOf, scaleOf, spritesOf, type SunCfg, type VectorRecipe } from './recipe';
import { manualShape, mirroredRow, spriteShape } from './manualShape';

export { manualShape };
import { isLightLayer, layerList, motionOf } from './layerModel';
import { withAlpha } from './light/colour';
import type { Shape } from './types';
import { NO_FIT, cameraFloor, hillLines, horizonOf, layerFit, layerSize, type LayerFit, type SceneFrame } from './frame';
import type { VecLayer, VecLayerId, VecScene } from './types';
import { LANDSCAPE_TONES } from './landscape/palette';
import { cloudPlane, skyPlane } from './landscape/sky';
import { mountainPlane } from './landscape/mountains';
import { fogBand } from './landscape/fog';
import { nearForestPlane, ridgePlane, valleyPlane } from './landscape/planes';
import { runoutBands } from './hill2/bands';
import { sceneryOf } from './scenery/build';

export function buildScene(recipe: VectorRecipe, frame: SceneFrame, only?: readonly VecLayerId[]): VecScene {
  if (recipe.scenery) return sceneryOf(recipe.scenery, recipe.seed, frame, recipe.build);
  const pal = VEC_PALETTES[recipe.theme];
  const land = LANDSCAPE_TONES[recipe.theme];
  const lines = hillLines(frame.input);
  const geo = readHill(frame);
  const layers: VecLayer[] = [];
  for (const meta of layerList(recipe)) {
    if (recipe.layers?.[meta.id] === false || (only && !only.includes(meta.id))) continue;
    const world = meta.parallax === 1 && meta.parallaxY === 1;
    // a far layer may be drawn smaller (recipe.scale): it is then larger in its own px; the world is always 1:1
    const s = world ? 1 : scaleOf(recipe, meta.id);
    const { w, h } = world ? { w: Math.ceil(frame.input.w), h: Math.ceil(frame.input.h) } : layerSize(frame, meta.parallax, meta.parallaxY, s);
    // what the user placed in the layer (manual picture, sprites, sun) keeps its size: it stands on the horizon, centred
    const shift = s < 1 ? manualShift(frame, meta.parallax, meta.parallaxY, recipe.horizon, s) : null;
    const motion = motionOf(recipe, meta.id);
    // the user's sprites stand on top of whatever the layer draws; on a layer of lights they brighten like the rest of it
    const sprites = spritesOf(recipe, meta.id).map((sp) => ({ ...spriteShape(shift ? { ...sp, x: sp.x + shift.dx, y: sp.y + shift.dy } : sp), ...(isLightLayer(recipe, meta.id) ? { blend: 'screen' as const } : {}) }));
    const fit = world ? NO_FIT : layerFit(frame, meta.parallax, meta.parallaxY, recipe.horizon, s);
    const layer = (shapes: Shape[]): VecLayer => ({ id: meta.id, parallax: meta.parallax, parallaxY: meta.parallaxY, z: meta.z, w, h, shapes: sprites.length ? [...shapes, ...sprites] : shapes, ...(meta.ahead ? { ahead: true } : {}), ...(motion ? { motion } : {}), ...(fit !== NO_FIT ? { fit } : {}), ...(shift ? { art: shift } : {}) });
    // a layer that has pictures only for some styles stays in the scene even when it is empty by default
    const varied = sprites.length > 0 || !!recipe.variants?.[meta.id]?.some((v) => v.file);
    // manual mode: the layer is the user's SVG file, by default stretched over the whole layer; the recipe can move and scale it
    const file = manualFile(recipe, meta.id);
    if (file) {
      const light = isLightLayer(recipe, meta.id) ? { blend: 'screen' as const } : {};
      if (!shift) {
        layers.push(layer([{ ...manualShape(file, w, h, placeOf(recipe, meta.id)), ...light }]));
        continue;
      }
      // drawn smaller: the picture keeps the size it has at scale 1, with mirrored copies to the sides of the larger layer
      const p = placeOf(recipe, meta.id);
      const art = manualShape(file, shift.w, shift.h, { ...p, x: p.x + shift.dx, y: p.y + shift.dy });
      layers.push(layer(mirroredRow(art, w).map((x) => ({ ...x, ...light }))));
      continue;
    }
    // the spectators come with the style and the attendance (crowd/scene.ts); the layer keeps their place in the scene
    if (meta.crowd) {
      layers.push(layer([]));
      continue;
    }
    if (meta.custom) {
      const sun = recipe.extra?.find((l) => l.id === meta.id)?.sun;
      if (sun || varied) layers.push(layer(sun ? sunShapes(shift ? { ...sun, x: sun.x + shift.dx, y: sun.y + shift.dy } : sun) : []));
      continue;
    }
    const g = new Painter();
    // the row of the plane that is on the horizon row of the screen when the camera is part way down (frame.ts)
    const hy = horizonOf(frame, meta.parallaxY, recipe.horizon, s);
    const plane = { seed: recipe.seed, w, h, hy, forest: recipe.forest };
    const fog = { seed: recipe.seed, w };
    switch (meta.id) {
      case 'sky':
        skyPlane(g, land, w, h, hy);
        break;
      case 'clouds':
        cloudPlane(g, land, recipe.seed, recipe.clouds, w, hy);
        break;
      case 'mtn-far':
        mountainPlane(g, land.peaks, recipe.seed, recipe.peaks, w, h, hy);
        break;
      case 'fog-far':
        fogBand(g, { ...fog, salt: 601, y: hy + 10, thick: 22, alpha: 0.55, color: land.fog.far });
        break;
      case 'ridges':
        ridgePlane(g, land, plane);
        break;
      case 'fog-mid':
        fogBand(g, { ...fog, salt: 602, y: hy + 24, thick: 20, alpha: 0.45, color: land.fog.mid });
        break;
      case 'valley':
        valleyPlane(g, land, plane);
        break;
      case 'fog-valley':
        fogBand(g, { ...fog, salt: 603, y: hy + 38, thick: 24, alpha: 0.4, color: land.fog.valley });
        break;
      case 'forest':
        nearForestPlane(g, land, plane);
        break;
      // the ground under the hill and the hill itself: the HillVisualBuilder, which reads the hill only through the
      // ProfileAdapter (docs/scenery/STAGE1.md)
      case 'ground':
        hillTerrain(g, HILL_TONES[recipe.theme], geo);
        terrainDecor(g, land, HILL_TONES[recipe.theme], geo, recipe.seed, recipe.trees);
        break;
      case 'hill':
        hillStructure(g, HILL_TONES[recipe.theme], pal, geo, frame, recipe);
        break;
      case 'bands':
        g.as('band', () => runoutBands(g, frame.input.guides.bands, lines, { name: frame.input.name, kr: frame.input.kr, hs: frame.input.hs, text: recipe.bandText }, recipe.bands));
        break;
      case 'front':
        frontLayer(g, pal, frame, recipe, lines);
        break;
    }
    // a layer with nothing in it is left out (the stadium and the lights have no generator; a run-out that never flattens
    // has no boards)
    if (!g.shapes.length && !varied && (meta.id === 'stadium' || meta.id === 'bands' || isLightLayer(recipe, meta.id))) continue;
    layers.push(layer(g.shapes));
  }
  const sizeOf = (p: number, py: number): { w: number; h: number } => (p === 1 && py === 1 ? { w: Math.ceil(frame.input.w), h: Math.ceil(frame.input.h) } : layerSize(frame, p, py));
  const fitOf = (p: number, py: number): LayerFit | undefined => {
    const f = p === 1 && py === 1 ? NO_FIT : layerFit(frame, p, py, recipe.horizon);
    return f === NO_FIT ? undefined : f;
  };
  return { layers, backdrop: land.sky.zenith, floor: cameraFloor(frame), sizeOf, fitOf };
}

/** where what was placed in a far layer at scale 1 lies in the larger layer of `scale`: its horizon on the new horizon, centred */
function manualShift(frame: SceneFrame, p: number, py: number, horizon: number, scale: number): { dx: number; dy: number; w: number; h: number } {
  const one = layerSize(frame, p, py);
  const big = layerSize(frame, p, py, scale);
  return { dx: (big.w - one.w) / 2, dy: horizonOf(frame, py, horizon, scale) - horizonOf(frame, py, horizon), w: one.w, h: one.h };
}

/** the sun of an own layer: a wide soft halo and a bright core; as a light it only brightens, and no style recolours it */
function sunShapes(s: SunCfg): Shape[] {
  const g = new Painter();
  const disc = (r: number, a: number, mid: number): void => {
    g.fill(new Path().circle(s.x, s.y, r), { kind: 'radial', x: s.x, y: s.y, r, stops: [[0, withAlpha(s.color, a)], [mid, withAlpha(s.color, a * 0.45)], [1, withAlpha(s.color, 0.0001)]] });
  };
  g.as('sun', () => {
    disc(s.r, 0.55, 0.3);
    disc(s.r * 0.22, 0.95, 0.7);
  });
  return g.shapes.map((x) => ({ ...x, blend: 'screen' as const }));
}

/** FNV-1a over the whole description, hex (determinism tests) */
export function sceneHash(scene: VecScene): string {
  const text = JSON.stringify([scene.layers, scene.backdrop]);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, '0');
}
