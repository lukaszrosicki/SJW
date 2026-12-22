// Jumper HD: the hand-drawn vector frames (pure). The game draws them itself when it starts, so there are no files to download;
// tools/jumper-art.mjs writes them out as SVG for a look in Inkscape.
import { type Pose, poseBottoms, vectorSvg } from './art';
import { BAR_ORIG, BAR_POSE } from './bar';
import type { HdFrame, Pivots } from './common';
import { buildExtras } from './extra';
import { buildFigures } from './figures';
import { LYING_FRAMES } from './phases';
import { skiArtFrames, skiVariantFor } from './skiArt';
import { buildTweens } from './tween';

export function buildFrames(anim: Pivots): HdFrame[] {
  const frames = skiArtFrames();
  const add = (p: Pose, o: { pivotX: number; pivotY: number }): void => {
    const bottoms = LYING_FRAMES.has(p.n) ? poseBottoms(p) : undefined;
    frames.push({ ...vectorSvg(p, o), bottoms });
  };
  for (const p of buildFigures(anim)) add(p, anim[p.n] as { pivotX: number; pivotY: number });
  for (const t of buildTweens(anim)) add(t.pose, t.orig);
  for (const e of buildExtras(anim, skiVariantFor)) add(e.pose, e.orig);
  add(BAR_POSE, BAR_ORIG);
  return frames;
}
