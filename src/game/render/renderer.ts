// The seam between the game and the renderer. The simulation and the session know nothing
// about drawing; a renderer receives the hill as data and the jumper as a JumperView.
import type { HillDefinition, HillProfile } from '../../sim';
import type { JumperView } from '../session';
import type { SlopeMark } from './pack/slopeOverlay';

/** Top-left corner of the visible area in METRES from the take-off edge (X right, Y down). */
export interface Camera {
  x: number;
  y: number;
}

export interface FrameExtras {
  /** hill record flag, sim pixel coordinates (SJ3: wrx/wry); null = none */
  recordFlag: { x: number; y: number } | null;
  /** lines on the landing slope at given distances (TV lines: to lead / to advance / to beat) */
  slopeMarks?: readonly SlopeMark[];
  /** the drive of the camera when a hill opens: 0 = the whole hill from afar … 1 (or missing) = the usual view */
  zoom?: number;
}

export interface HillRenderer {
  /** Prepares the hill (async: bitmaps, meshes). The profile is the one the simulation runs on. */
  load(def: HillDefinition, profile: HillProfile): Promise<void>;
  /** Camera that follows the jumper, in metres. */
  camera(view: JumperView): Camera;
  /** Sizes the canvas for a window; `hudScale` = CSS pixels per HUD unit, 320 units across the 16:10 picture (the HUD is an HTML overlay). */
  fit(winW: number, winH: number): { width: number; height: number; hudScale: number };
  /** Once per 1/70 s simulation tick (weather particles etc.); `wind` is the sim wind value. */
  tick(camera: Camera, wind: number): void;
  toggleSnow(): void;
  /** Change the screen scale N by one step. The caller refits the canvas afterwards. */
  stepRes(d: -1 | 1): Promise<void>;
  /** One display frame. `view` is already interpolated; `alpha` (0..1) is the position between ticks. */
  draw(view: JumperView, camera: Camera, alpha: number, extras: FrameExtras): void;
}

/** A jump bigger than this between two ticks is a cut (restart, landing -> run-out), not motion. */
const MAX_LERP_DIST = 6;

/**
 * Render-time interpolation between the previous and the current tick (alpha 0..1), so a 144 Hz display
 * shows 144 distinct positions instead of 70. Frames (poses) always come from the current tick.
 */
export function lerpView(prev: JumperView | null, cur: JumperView, alpha: number): JumperView {
  if (!prev || prev.split !== cur.split) return cur;
  const a = Math.max(0, Math.min(1, alpha));
  const mix = (p: number, c: number): number => p + (c - p) * a;
  if (Math.abs(cur.x - prev.x) > MAX_LERP_DIST || Math.abs(cur.y - prev.y) > MAX_LERP_DIST) return cur;
  if (Math.abs(cur.bodyX - prev.bodyX) > MAX_LERP_DIST || Math.abs(cur.bodyY - prev.bodyY) > MAX_LERP_DIST) return cur;
  return { ...cur, x: mix(prev.x, cur.x), y: mix(prev.y, cur.y), bodyX: mix(prev.bodyX, cur.bodyX), bodyY: mix(prev.bodyY, cur.bodyY) };
}
