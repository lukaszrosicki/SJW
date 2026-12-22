// From a loaded pack hill (config, profile import, SVG text) to its vector scene; used by the game and the editor.
import type { PackConfig } from './packLayers';
import type { PackImport } from '../sim';
import type { SceneFrame } from './frame';
import { artInputFrom } from './input';
import { normalizeVector } from './recipe';
import { buildScene } from './scene';
import type { VecScene } from './types';

/** `design`: the 16:10 view the far layers are drawn for, when the real view `fov` is wider (frame.ts) */
export function frameFrom(imp: PackImport, svg: string, cfg: PackConfig, fov: { w: number; h: number }, design?: { w: number; h: number }): SceneFrame | null {
  const input = artInputFrom(imp, svg, cfg);
  if (!input) return null;
  input.name = cfg.name;
  const same = !design || (design.w === fov.w && design.h === fov.h);
  return { input, fovW: fov.w, fovH: fov.h, ...(same ? {} : { design: { w: design.w, h: design.h } }) };
}

/** null when the hill has no vector recipe (or its profile cannot be read) */
export function hillScene(imp: PackImport, svg: string, cfg: PackConfig, fov: { w: number; h: number }, design?: { w: number; h: number }): VecScene | null {
  if (!cfg.vector) return null;
  const frame = frameFrom(imp, svg, cfg, fov, design);
  return frame ? buildScene(normalizeVector(cfg.vector), frame) : null;
}
