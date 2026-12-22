// Loads the picture files of a scene, animated ones as frames (DOM): an animated SVG is sampled into still copies
// (svgTime.ts), a list of further files is a clip as it is.
import type { Clip, VectorRecipe } from '../recipe';
import { DEFAULT_FPS } from '../recipe';
import { loadSvgPicture, readSvgText } from '../svgLayers';
import type { Pictures } from '../render';
import { analyzeSvgAnimation, shiftSvg, type SvgAnimation } from './svgTime';
import { frameAt, samplePlan, type Timing } from './timeline';

export interface Moving extends Timing {
  frames: HTMLImageElement[];
}

export interface LoadedPicture {
  /** the first frame (or the still picture) */
  first: HTMLImageElement;
  size: { w: number; h: number } | null;
  moving: Moving | null;
  /** what the file animates by itself */
  anim: SvgAnimation;
  notes: string[];
}

export type Transform = (file: string, text: string) => string;

/** one file of a layer; `transform` is the lighting (applied before the time is shifted) */
export async function loadClip(
  file: string,
  clip: Clip | undefined,
  base: string,
  override?: (file: string) => string | undefined,
  transform: Transform = (_f, text) => text,
): Promise<LoadedPicture> {
  const source = await readSvgText(file, base, override);
  const anim = analyzeSvgAnimation(source);
  const text = transform(file, source);
  const notes: string[] = [];
  const still = (t: string, at: number): string => (anim.kind === 'none' ? t : shiftSvg(t, at));
  if (clip?.frames?.length) {
    const list = [{ file, text }];
    for (const next of clip.frames) {
      try {
        list.push({ file: next, text: transform(next, await readSvgText(next, base, override)) });
      } catch (e) {
        notes.push(`${next}: ${String(e instanceof Error ? e.message : e)}`);
      }
    }
    const pictures = await Promise.all(list.map((x) => loadSvgPicture(x.text)));
    const moving = pictures.length > 1 && !clip.still ? { fps: clip.fps ?? DEFAULT_FPS, count: pictures.length, frames: pictures.map((p) => p.img) } : null;
    return { first: pictures[0]!.img, size: pictures[0]!.size, moving, anim, notes };
  }
  const duration = clip?.duration ?? anim.duration;
  if (anim.kind === 'none' || clip?.still || !duration) {
    const p = await loadSvgPicture(still(text, 0));
    return { first: p.img, size: p.size, moving: null, anim, notes };
  }
  const plan = samplePlan(duration, clip?.fps ?? DEFAULT_FPS);
  const pictures = await Promise.all(plan.times.map((t) => loadSvgPicture(shiftSvg(text, t))));
  return { first: pictures[0]!.img, size: pictures[0]!.size, moving: pictures.length > 1 ? { fps: plan.fps, count: plan.count, frames: pictures.map((p) => p.img) } : null, anim, notes };
}

export interface SceneMedia {
  pics: Map<string, HTMLImageElement>;
  clips: Map<string, Moving>;
  notes: string[];
}

/** all picture files of a scene; a file that cannot be read is left out with a note */
export async function loadSceneMedia(files: readonly string[], recipe: VectorRecipe, base: string, override?: (file: string) => string | undefined, transform?: Transform): Promise<SceneMedia> {
  const out: SceneMedia = { pics: new Map(), clips: new Map(), notes: [] };
  await Promise.all(
    files.map(async (file) => {
      try {
        const loaded = await loadClip(file, recipe.clips?.[file], base, override, transform);
        out.pics.set(file, loaded.first);
        if (loaded.moving) out.clips.set(file, loaded.moving);
        out.notes.push(...loaded.notes);
      } catch (e) {
        out.notes.push(`${file}: ${String(e instanceof Error ? e.message : e)}`);
      }
    }),
  );
  return out;
}

/** the pictures as they are at time t (seconds) */
export const picturesAt = (t: number, pics: Pictures, clips: ReadonlyMap<string, Moving>): Pictures => (file) => {
  const c = clips.get(file);
  return c ? c.frames[frameAt(c, t)] : pics(file);
};
