// Vector graphics (docs/16): the description of a scene. Pure data, no DOM: a layer is a list of shapes in "layer px"
// (= grid px of the sim at parallax 1); render.ts draws them with Canvas 2D at any scale.

import type { Motion } from './anim/motion';
import type { CrowdAnim } from './crowd/anim';
import type { LayerFit } from './frame';
import type { Attendance } from '../audio/catalogue';
import type { LightStyleId } from './light/styles';

export type Stop = readonly [offset: number, color: string];

export type Paint =
  | string
  | { kind: 'linear'; x0: number; y0: number; x1: number; y1: number; stops: readonly Stop[] }
  | { kind: 'radial'; x: number; y: number; r: number; stops: readonly Stop[] };

export interface Stroke {
  paint: Paint;
  width: number;
  cap?: 'butt' | 'round' | 'square';
  join?: 'miter' | 'round' | 'bevel';
}

/** path commands, flat: 0 x y (move), 1 x y (line), 2 x1 y1 x2 y2 x y (cubic), 3 (close) */
export type PathData = number[];

/** x0, y0, x1, y1 */
export type Box = [number, number, number, number];

export interface Shape {
  /** `image`: keep the picture's proportions, standing on the middle of the bottom edge of `box` */
  contain?: boolean;
  d: PathData;
  fill?: Paint;
  stroke?: Stroke;
  /** the shape shows only inside this path */
  clip?: PathData;
  /** a label centred on (x, y); `d` is then only used for the bounds */
  text?: { value: string; x: number; y: number; size: number; color: string; angle?: number };
  /** a picture (manual SVG layer: file name in assets/svg/hills) stretched over `box`; drawn only where the caller has it loaded */
  image?: string;
  /** the picture drawn mirrored left to right (the side copies of a far manual layer drawn smaller, scene.ts) */
  mirror?: boolean;
  /** the picture repeated in tiles of this size (layer px), from the layer's origin, inside `clip` */
  tile?: readonly [number, number];
  /** bounds including the stroke */
  box: Box;
  /** scenery 2.0: semantic role (snow-surface, foundation, terrain, support, tower…). The renderer ignores it; the SVG export
   *  and the tests use it. V1 shapes have none, so their descriptions and hashes are unchanged. */
  role?: string;
  /** a light: it only makes what lies under it brighter (vector/glow.ts) */
  blend?: 'screen';
  /** a picture turned: drawn into `rect` (x0, y0, x1, y1) and rotated about its centre, degrees clockwise; `box` bounds it */
  turn?: { rect: Box; angle: number };
  /** a spectator (vector/crowd): a small picture that is drawn many times; `up` is the same one with raised arms */
  fan?: FanInfo;
}

export interface FanInfo {
  /** the place: block of the crowd, row (0 = farthest) of `rows`, place in the row and how far along it is (0..1) */
  block: number;
  row: number;
  rows: number;
  index: number;
  along: number;
  /** figure height, layer px */
  h: number;
  /** the stretch of the row the place belongs to (they move together, crowd/anim.ts) */
  segment: number;
  up?: { image: string; box: Box };
}

/**
 * Scenery 2.0 planes (SPECIFICATION §3): P0 sky + clouds, P1 far mountains, F1 far fog, P2 nearer ridges, F2 middle fog,
 * P3 valley with a lake, F3 valley fog, P4 near forests and hills, then the world (ground, hill, front).
 */
export type VecLayerId = 'sky' | 'clouds' | 'mtn-far' | 'fog-far' | 'ridges' | 'fog-mid' | 'valley' | 'fog-valley' | 'forest' | 'ground' | 'stadium' | 'glow-back' | 'hill' | 'bands' | 'front' | 'glow-front' | `custom-${number}`; // custom-N: the user's own layers (layerModel.ts)

export interface VecLayer {
  id: VecLayerId;
  /** how much of the horizontal camera movement the layer follows (1 = with the ground) */
  parallax: number;
  /** the same for the vertical movement (spec §3: far planes follow less vertically, so the horizon stays in view) */
  parallaxY: number;
  z: number;
  /** size in layer px: covers the view at every camera position */
  w: number;
  h: number;
  shapes: Shape[];
  /** drawn after the jumper, so it can cover him */
  ahead?: boolean;
  /** a crowd that moves: its spectators are baked in groups and moved by the game */
  crowd?: CrowdAnim;
  /** the whole layer moves (anim/motion.ts); a layer with it is baked alone */
  motion?: Motion;
  /** a light layer: its bitmap is blended with "screen" over everything under it */
  blend?: 'screen';
  /** the housings of the floodlights of a light layer: a normal layer with the same id, right under it */
  housing?: boolean;
  /** a far layer drawn smaller (recipe.scale): where a manual picture of scale 1 lies in it, layer px (scene.ts manualShift) */
  art?: { dx: number; dy: number; w: number; h: number };
  /** a far layer in a view wider than its design view: drawn e grid px per layer px, moved by (ox, oy) grid px (frame.ts) */
  fit?: LayerFit;
}

export interface VecScene {
  layers: VecLayer[];
  /** a scenery (vector/scenery): the same scene drawn in another season, time of day and with other stands */
  restyle?: (style: LightStyleId, stands: Attendance) => VecScene;
  /** fills what no layer covers (the top of the sky) */
  backdrop: string;
  /** for the layers that move with the ground: the lowest row the game camera can show at each grid x (see frame.ts) */
  floor?: (x: number) => number;
  /** the size of a layer with this parallax, for layers that are added to the scene later (lights) */
  sizeOf?: (parallax: number, parallaxY: number) => { w: number; h: number };
  /** the same for the fit of such a layer in the view (missing = none) */
  fitOf?: (parallax: number, parallaxY: number) => LayerFit | undefined;
}
