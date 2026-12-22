// Geometry shared by the scene parts (pure): how big a parallax layer has to be, where its horizon lies, and the lines of the
// hill taken from the scene input (input.ts: profile in canvas px + guide lines).
import { ColumnIndex, type ArtInput, type ArtLine } from './input';
import { clamp, lerp, smooth01, yOf, type Fn } from './curve';
import type { Pt } from './path';

export interface SceneFrame {
  input: ArtInput;
  /** the view of the game camera, grid px */
  fovW: number;
  fovH: number;
  /**
   * The 16:10 view the far (parallax) layers are drawn for; missing = the view itself. With a wider view (the aspect "fill")
   * those layers keep their size and their pictures keep their proportions; they are scaled up to cover it (layerFit).
   */
  design?: { w: number; h: number };
}

/** the frame the far layers are drawn in: the same hill, the design view */
export const designFrame = (f: SceneFrame): SceneFrame => (f.design ? { input: f.input, fovW: f.design.w, fovH: f.design.h } : f);

const needSize = (f: SceneFrame, p: number, py: number): { w: number; h: number } => ({
  w: f.fovW + p * Math.max(0, f.input.w - f.fovW),
  h: f.fovH + py * Math.max(0, f.input.h - f.fovH),
});

/**
 * A layer with parallax px / py must cover the (design) view at every camera position. `scale` < 1 (a far layer drawn smaller,
 * recipe.scale): the layer is that much larger in its own px, so that drawn at the scale it still covers the same.
 */
export function layerSize(f: SceneFrame, p: number, py = p, scale = 1): { w: number; h: number } {
  const s = needSize(designFrame(f), p, py);
  return { w: Math.ceil(s.w / scale), h: Math.ceil(s.h / scale) };
}

/** the layer row that is on the same screen row for every layer while the camera is HORIZON_AT of its way down (design view) */
export function horizonOf(f: SceneFrame, p: number, horizon: number, scale = 1): number {
  return horizonRow(designFrame(f), p, horizon) / scale;
}
const horizonRow = (f: SceneFrame, p: number, horizon: number): number => horizon * f.fovH + HORIZON_AT * p * Math.max(0, f.input.h - f.fovH);

/** how a far layer lies in the view: e grid px per layer px, its top-left corner moved by (ox, oy) grid px */
export interface LayerFit {
  e: number;
  ox: number;
  oy: number;
}
export const NO_FIT: LayerFit = { e: 1, ox: 0, oy: 0 };

/**
 * A far layer made for the design view (at `scale`, recipe.scale), in the real view: as small a drawing scale e ≥ `scale` as
 * covers the whole reach of the camera, the horizon row (horizonOf) on the screen row it has in the real view (horizon · fovH
 * while the camera is HORIZON_AT down), the spare width split between both sides. The design view at scale 1 gives NO_FIT, so a
 * 16:10 game draws exactly as before.
 */
export function layerFit(f: SceneFrame, p: number, py: number, horizon: number, scale = 1): LayerFit {
  const d = designFrame(f);
  if (scale === 1 && d.fovW === f.fovW && d.fovH === f.fovH) return NO_FIT;
  const { w, h } = layerSize(f, p, py, scale);
  const need = needSize(f, p, py);
  const hyD = horizonOf(f, py, horizon, scale);
  const hyA = horizonRow(f, py, horizon);
  const e = Math.max(scale, need.w / w, hyD > 0 ? hyA / hyD : 1, h > hyD ? (need.h - hyA) / (h - hyD) : 1);
  return { e, ox: -(w * e - need.w) / 2, oy: hyA - hyD * e };
}
/** below half: on the tall canvases of big hills the mountains still show in the view from the bar */
const HORIZON_AT = 0.4;

/**
 * Where the game camera keeps the jumper, as parts of the view from the left and from the top. Above the middle: the bottom of
 * the screen is left free for the HUD. The one rule of the game, the editor previews, hill-render.html and cameraFloor.
 */
export const CAMERA_AT = { x: 0.35, y: 0.4 } as const;

/**
 * The lowest row of the ground the game camera can ever show at grid x, with a margin. The camera keeps the jumper at
 * CAMERA_AT and is clamped to the canvas; the jumper is never below the profile. What lies deeper is not baked: on K240 that
 * is a quarter of the ground bitmap.
 */
export function cameraFloor(f: SceneFrame): (x: number) => number {
  // sampled, not just the vertices: a straight stretch of a profile has only its two ends
  const profile = yOf([...f.input.inrun, ...f.input.landing]);
  return (x) => {
    // the jumper can be from the rest of the view width left of x to CAMERA_AT.x of it right of x
    const a = x - (1 - CAMERA_AT.x) * f.fovW - 8;
    const b = x + CAMERA_AT.x * f.fovW + 8;
    let low = profile(b);
    for (let px = a; px < b; px += 4) low = Math.max(low, profile(px));
    return Math.max(f.fovH, low + (1 - CAMERA_AT.y) * f.fovH) + FLOOR_MARGIN;
  };
}
const FLOOR_MARGIN = 24;

/** the widest the dark band under the white side of the landing hill may get, px */
export const BAND_MAX = 23;

export interface HillLines {
  /** first x of the inrun, the take-off edge, the end of the profile */
  start: number;
  edge: number;
  end: number;
  /** the profile the physics runs on */
  inrun: Fn;
  landing: Fn;
  profile: Fn;
  /** lower edge of the inrun structure */
  rampBase: Fn;
  /** lower edge of the white side of the landing hill, and of the dark band under it */
  lip: Fn;
  bandBottom: Fn;
  /** the top of the snow around the hill: behind the inrun, then under the landing hill */
  ground: Fn;
}

/** the thinnest white side of the landing hill, px */
export const LIP_MIN = 6;

/** a guide line as y(x); of a closed outline it is the upper side */
export function guideY(line: ArtLine | undefined, fallback: Fn): Fn {
  if (!line) return fallback;
  const idx = new ColumnIndex(line);
  const xs = line.pts.map((p) => p[0]);
  const lo = Math.min(...xs) + 0.01;
  const hi = Math.max(...xs) - 0.01;
  return (x) => idx.crossings(clamp(x, lo, hi))[0] ?? fallback(x);
}

export function hillLines(input: ArtInput): HillLines {
  const start = (input.inrun[0] as Pt)[0];
  const edge = input.edge.x;
  const end = (input.landing[input.landing.length - 1] as Pt)[0];
  const inrun = yOf(input.inrun);
  // the first landing points may share the edge column (the drop under the edge): the lowest one is the landing hill
  const drop = Math.max(input.edge.y, ...input.landing.filter((p) => p[0] <= edge + 0.5).map((p) => p[1]));
  const landing = yOf([[edge, drop] as Pt, ...input.landing.filter((p) => p[0] > edge + 0.5)]);
  const rampBase = guideY(input.guides['base-ramp'], (x) => inrun(x) + 18);
  const snow = guideY(input.guides.snow, (x) => landing(x) + 20);
  const foundation = guideY(input.guides['base-hill'], (x) => snow(x));
  const right = (x: number): number => Math.max(edge + 1, x);
  // the white side of the landing hill reaches down to the snow line (as drawn in "Linie" or in the SVG), at least LIP_MIN px
  const lip: Fn = (x) => landing(x) + Math.max(LIP_MIN, snow(right(x)) - landing(right(x)));
  // the dark band follows the base-hill guide, but stays a band: not a wall that takes a quarter of the screen
  const bandBottom: Fn = (x) => clamp(foundation(right(x)), lip(x) + 9, lip(x) + BAND_MAX);
  const under = input.guides['hill-ground'];
  const underTop = under ? new ColumnIndex(under) : null;
  const landingGround: Fn = (x) => underTop?.crossings(x)[0] ?? bandBottom(x) - 1;
  // behind the inrun the snow rises from under the take-off towards the top, leaving air for the pillars
  const len = Math.max(1, edge - start);
  const air = clamp(len * 0.15, 20, 48);
  // two slow swells, so that the slope does not just copy the inrun
  const swell = (x: number): number => 6 * Math.sin((x - start) / 31) + 3.5 * Math.sin((x - start) / 13 + 1.3);
  const atEdge = landingGround(edge + 1);
  const rampGround: Fn = (x) => {
    const t = clamp((x - start) / len, 0, 1);
    const hung = rampBase(x) + (air + swell(x) * (1 - smooth01((t - 0.5) / 0.3))) * smooth01(t / 0.22 + 0.35) * (1 - smooth01((t - 0.45) / 0.4));
    return Math.max(rampBase(x) - 2, lerp(hung, atEdge, smooth01((t - 0.72) / 0.28)));
  };
  const ground: Fn = (x) => {
    if (x > edge) return landingGround(x);
    if (x >= start) return rampGround(x);
    // left of the start the slope goes on gently
    return rampGround(start) + (start - x) * 0.12;
  };
  return { start, edge, end, inrun, landing, profile: (x) => (x <= edge ? inrun(x) : landing(x)), rampBase, lip, bandBottom, ground };
}
