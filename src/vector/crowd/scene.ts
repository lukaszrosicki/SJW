// The spectators put into a styled scene: every "kibice" layer gets the figures of the style standing on the places that are
// taken at the given attendance, measured on the picture of its stands layer. Pure, no DOM.
import type { Attendance } from '../../audio/catalogue';
import { crowdHost, crowdOf, pickVariant } from '../layerModel';
import { placeOf, spritesOf, type Sprite, type VectorRecipe } from '../recipe';
import { spriteShape } from '../manualShape';
import type { LightStyleId } from '../light/styles';
import type { VecLayer, VecLayerId, VecScene } from '../types';
import { DEFAULT_CROWD_ANIM, crowdMoves } from './anim';
import { MAX_FANS, crowdShapes, figuresFor, fillOf, seatsOf, takenSeats, type CrowdBlock, type CrowdCfg, type PictureRect, type Seat } from './model';

/** the picture of the stands in layer px (the stands and their crowd have the same parallax, so the same layer size) */
export function standsRect(recipe: VectorRecipe, crowd: CrowdCfg, layer: { w: number; h: number }): PictureRect {
  const p = placeOf(recipe, crowdHost(recipe, crowd));
  return { x: p.x, y: p.y, w: layer.w * p.sx, h: layer.h * p.sy };
}

/** are the stands there at all in this style? A crowd goes with them */
export function standsShown(recipe: VectorRecipe, crowd: CrowdCfg, style: LightStyleId): boolean {
  const host = crowdHost(recipe, crowd);
  if (recipe.layers?.[host] === false) return false;
  const v = pickVariant(recipe, host, style);
  return !v || !!v.file;
}

/** each crowd layer has its own random numbers */
export const crowdSeed = (recipe: VectorRecipe, id: VecLayerId): number => recipe.seed * 131 + Number(id.slice('custom-'.length));

/** block ids of the seats of sprites start here, far above those of the blocks drawn by hand */
export const SPRITE_BLOCKS = 2_000_000;

/** the stands sprites of the host layer a crowd sits on (those with seats), when it takes them */
export const seatSprites = (recipe: VectorRecipe, crowd: CrowdCfg): Sprite[] =>
  crowd.fromSprites ? spritesOf(recipe, crowdHost(recipe, crowd)).filter((s) => s.seats?.length) : [];

/** how tall the spectators of the stands sprites of a layer are (px of the layer): all of the same size, that of the first
 *  stand put there, so stands in one line keep one size of people however each stand is scaled */
export function spriteFan(sprites: readonly Sprite[]): number | undefined {
  const first = [...sprites].sort((a, b) => a.id - b.id).find((s) => s.seats?.length);
  return first ? first.seats![0]!.size * first.h : undefined;
}

/** the seats of a stands sprite as blocks on its own box (stable ids: a fuller stand only adds people). `fan`: the height of
 *  a spectator in px of the layer (spriteFan); the gaps keep the stand's own proportion to it. All rows are of one size */
export function spriteBlocks(s: Sprite, fan?: number): CrowdBlock[] {
  return (s.seats ?? []).map((b, k) => {
    const size = fan ? fan / s.h : b.size;
    return { id: SPRITE_BLOCKS + s.id * 100 + k, kind: 'area' as const, points: b.points, rows: b.rows, size, spacing: (b.spacing * size) / b.size, jitter: 0.35, far: 1 };
  });
}

/** every place of a crowd layer of the given size: the blocks on the stands picture, then the seats of the stands sprites */
export function allSeats(recipe: VectorRecipe, id: VecLayerId, layer: { w: number; h: number }): Seat[] {
  const crowd = crowdOf(recipe, id);
  if (!crowd) return [];
  const seed = crowdSeed(recipe, id);
  const stands = seatSprites(recipe, crowd);
  const fan = spriteFan(stands);
  return [
    ...seatsOf(crowd, standsRect(recipe, crowd, layer), seed),
    ...stands.flatMap((s) => seatsOf({ ...crowd, blocks: spriteBlocks(s, fan) }, { x: s.x, y: s.y, w: s.w, h: s.h }, seed)),
  ].slice(0, MAX_FANS);
}

/** the places that are taken in a crowd layer of the given size */
export function fansOf(recipe: VectorRecipe, id: VecLayerId, layer: { w: number; h: number }, stands: Attendance): Seat[] {
  const crowd = crowdOf(recipe, id);
  if (!crowd) return [];
  return takenSeats(allSeats(recipe, id, layer), fillOf(crowd, stands));
}

/** how far over its spectators the barrier of the stands lies; less than any distance between two layers */
const OVER = 1e-4;

/** the scene with the spectators; a crowd layer with nobody in it is left out. The barriers of stands sprites (Sprite.front)
 *  come in a still layer right over their spectators, so that they cover the feet even while the crowd moves */
export function withCrowds(scene: VecScene, recipe: VectorRecipe, style: LightStyleId, stands: Attendance): VecScene {
  if (!recipe.extra?.some((l) => l.crowd)) return scene;
  const layers = scene.layers.flatMap((l): VecLayer[] => {
    const crowd = crowdOf(recipe, l.id);
    if (!crowd) return [l];
    const shown = standsShown(recipe, crowd, style);
    const shapes = shown ? crowdShapes(fansOf(recipe, l.id, l, stands), figuresFor(crowd, style)) : [];
    const anim = crowd.anim ?? DEFAULT_CROWD_ANIM;
    const fronts = shown && shapes.length ? seatSprites(recipe, crowd).flatMap((s) => (s.front ? [spriteShape({ ...s, file: s.front })] : [])) : [];
    // (the layer keeps the motion of its stands, see buildScene)
    const { crowd: _moving, ...still } = l;
    return [
      ...(shapes.length ? [{ ...l, shapes, ...(crowdMoves(anim) ? { crowd: anim } : {}) }] : []),
      ...(fronts.length ? [{ ...still, z: l.z + OVER, shapes: fronts }] : []),
    ];
  });
  return { ...scene, layers };
}
