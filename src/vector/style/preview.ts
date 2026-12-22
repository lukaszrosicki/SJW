// SPDX-License-Identifier: GPL-3.0-or-later
// A quick picture of a style without a hill: the sky, the clouds and the mountain plans of its generators in one view
// (320 × 200, no parallax shift), in a season and a time of day. The day is drawn by the generators; another time is the
// game's rule applied to each plan by its depth (as the game recolours the files), the sky is drawn for its time. Pure, no DOM.
import { PolyMountains, PolySky, PolyStyle, resolveStyle, styleRule } from './poly';
import type { SeasonId, WeatherId } from '../light/styles';
import type { PlanKey, SceneStyle } from './types';

export const PREVIEW_W = 320;
export const PREVIEW_H = 200;
const HORIZON = 0.53 * PREVIEW_H;

type Obj = Record<string, unknown>;
interface Plan extends Obj { visible?: boolean; base: number; px: number; sections?: Obj[] }
interface Lake extends Obj { seed: number }
interface Mountains { scene: Obj; plans: Partial<Record<PlanKey, Plan>>; lakes?: Lake[] }
interface Sky { scene: Obj; clouds: Record<string, Obj & { visible?: boolean }> }

/** back to front; the lakes lie between the low plan and the side hills */
const ORDER: (PlanKey | 'water')[] = ['far', 'massif', 'ridge', 'low', 'water', 'side', 'valley', 'near'];
const WATER_PX = 0.34;

const HEX = /#[0-9a-f]{6}\b/gi;
/** every colour of an SVG text through `f` */
const recolour = (svg: string, f: (hex: string) => string): string => {
  const memo = new Map<string, string>();
  return svg.replace(HEX, (h) => {
    const k = h.toLowerCase();
    if (!memo.has(k)) memo.set(k, f(k));
    return memo.get(k)!;
  });
};

export interface PreviewLayer {
  key: string;
  /** SVG body in the 320 × 200 view */
  body: string;
  depth: number;
}

/** the layers of the picture, back to front */
/** `seed`: the hill's, it picks the snow cover of the winter */
export function previewLayers(style: SceneStyle, season: SeasonId, time: WeatherId, seed = 0): PreviewLayer[] {
  const look = resolveStyle(style, season, time, seed);
  const day = resolveStyle(style, season, 'day', seed);
  const rule = styleRule(style, time);
  const out: PreviewLayer[] = [];
  const sky = PolyStyle.settings(style, 'sky') as unknown as Sky;
  const skyTones = PolyStyle.asSky(look);
  out.push({ key: 'sky', depth: 1, body: PolySky.sky({ ...sky.scene, look: skyTones, horizon: HORIZON, id: 'sky' }, PREVIEW_W, PREVIEW_H) });
  for (const [key, c] of Object.entries(sky.clouds ?? {})) {
    if (c.visible === false) continue;
    out.push({ key, depth: 1, body: PolySky.clouds({ ...c, look: skyTones, horizon: HORIZON, light: sky.scene.light, id: key }, PREVIEW_W, PREVIEW_H) });
  }
  const m = PolyStyle.settings(style, 'mountains') as unknown as Mountains;
  const palette = PolyStyle.asMountains(day);
  const shared = { palette, light: m.scene.light, contrast: m.scene.contrast, irregularity: m.scene.irregularity, snowKeep: day.snow.snowKeep };
  for (const key of ORDER) {
    let body = '', px: number;
    if (key === 'water') {
      if (!m.lakes?.length) continue;
      px = WATER_PX;
      body = PolyMountains.water({ ...shared, id: 'mt-water', seed: 41, horizon: HORIZON, lakes: m.lakes, islandHeight: m.scene.islandHeight, haze: 0.04, facet: 10 }, PREVIEW_W, PREVIEW_H);
    } else {
      const p = m.plans[key];
      if (!p || p.visible === false) continue;
      px = p.px;
      const o = { ...p, ...shared, id: 'mt-' + key, base: HORIZON + p.base, sections: (p.sections ?? []).map((q) => ({ ...q })) };
      body = key === 'valley' ? PolyMountains.valley(o, PREVIEW_W, PREVIEW_H) : PolyMountains.range(o, PREVIEW_W, PREVIEW_H);
    }
    const depth = 1 - px;
    if (rule) body = recolour(body, (h) => PolyStyle.applyRule(h, rule, depth));
    out.push({ key, depth, body });
  }
  return out;
}

/** the whole picture as an SVG document */
export function previewSvg(style: SceneStyle, season: SeasonId, time: WeatherId, width = PREVIEW_W * 2, seed = 0): string {
  const layers = previewLayers(style, season, time, seed);
  const h = Math.round((width * PREVIEW_H) / PREVIEW_W);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${PREVIEW_W} ${PREVIEW_H}" width="${width}" height="${h}" overflow="hidden">${layers.map((l) => `<g>${l.body}</g>`).join('')}</svg>`;
}
