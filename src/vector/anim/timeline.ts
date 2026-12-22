// When which frame shows. A clip is the frames of one picture file (sampled from an animated SVG, or separate files); a layer
// that draws several clips gets one common loop. Pure.
import { commonLoop } from './svgTime';

export interface Timing {
  fps: number;
  count: number;
}

/** the most frames of one clip and of one layer */
export const MAX_CLIP_FRAMES = 96;
export const MAX_LAYER_FRAMES = 144;

/** the moments to sample a loop of `duration` seconds at about `fps` frames per second */
export function samplePlan(duration: number, fps: number): Timing & { times: number[] } {
  const count = Math.max(1, Math.min(MAX_CLIP_FRAMES, Math.round(duration * fps)));
  return { count, fps: count / duration, times: Array.from({ length: count }, (_, i) => (i * duration) / count) };
}

/** the frame shown at time t (seconds) */
export const frameAt = (c: Timing, t: number): number => ((Math.floor(t * c.fps + 1e-6) % c.count) + c.count) % c.count;

/** the common loop of the clips of one layer, at the fastest of their rates */
export function layerTiming(clips: readonly Timing[]): Timing {
  const moving = clips.filter((c) => c.count > 1);
  if (!moving.length) return { fps: 1, count: 1 };
  const fps = Math.max(...moving.map((c) => c.fps));
  const loop = commonLoop(moving.map((c) => c.count / c.fps)).duration;
  const count = Math.max(1, Math.min(MAX_LAYER_FRAMES, Math.round(loop * fps)));
  return { fps: count / loop, count };
}
