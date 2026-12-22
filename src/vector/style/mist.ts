// SPDX-License-Identifier: GPL-3.0-or-later
// The fog bands of a style (docs/20_STYL.md §9): soft smooth bands that lie anywhere in the layer order, in the air colour
// or a palette tone, with their own thickness at every time of day and an optional slow drift. Each band is a layer of its own
// with SVG files the game recolours like any other. Pure and deterministic.
import { addCustomLayer, layerIds, removeCustomLayer } from '../layerModel';
import { horizonOf, layerSize, type SceneFrame } from '../frame';
import type { VectorRecipe, LayerVariant } from '../recipe';
import type { WeatherId } from '../light/styles';
import { GENERATED_LAYERS } from './layers';
import type { SceneStyle, StyleLook } from './types';

export const MIST_TONES = [
  { id: 'air', label: 'powietrze stylu' },
  { id: 'snow', label: 'biel śniegu' },
  { id: 'sky', label: 'jasne niebo' },
] as const;

export interface Mist {
  /** 1 … 6: the layer `mist-<n>` of the order */
  n: number;
  /** where the middle of the band lies: part of the view height below the horizon (negative = above) */
  y: number;
  /** thickness, part of the view height */
  height: number;
  /** 0..1 at its densest */
  opacity: number;
  tone: (typeof MIST_TONES)[number]['id'];
  parallax: number;
  /** layer px a second; 0 = still */
  drift: number;
  seed: number;
  /** the opacity at a time of day as a part of `opacity` (0 = none then); a missing time = 1 */
  times?: Partial<Record<WeatherId, number>>;
}

export const MIST_TIMES: readonly WeatherId[] = ['morning', 'dusk', 'night', 'overcast', 'fog'];

export const newMist = (n: number): Mist => ({ n, y: 0.12, height: 0.18, opacity: 0.45, tone: 'air', parallax: 0.3, drift: 0, seed: n * 17 });

/** the three fixed places for fog between the groups of layers; the editor only sets how dense, high and thick each is */
export const MIST_SLOTS = [
  { n: 1, label: 'między dalekimi górami a bliższymi', after: ['mountain-massif', 'mountain-far'], y: 0.06, height: 0.16, parallax: 0.12 },
  { n: 2, label: 'między górami a pagórkami', after: ['mountain-low', 'mountain-ridge', 'mountain-massif'], y: 0.14, height: 0.18, parallax: 0.3 },
  { n: 3, label: 'między pagórkami a zboczami z przodu', after: ['arena-town', 'forest', 'near-8'], y: 0.22, height: 0.14, parallax: 0.6 },
] as const;

/** the layer order of a style with the fog of a slot in its place; an order that already has it stays */
export function withMist(order: readonly string[], slot: (typeof MIST_SLOTS)[number]): string[] {
  const key = `mist-${slot.n}`;
  if (order.includes(key)) return [...order];
  const anchor = slot.after.find((k) => order.includes(k));
  const at = anchor ? order.indexOf(anchor) + 1 : Math.max(0, order.indexOf('ground'));
  return [...order.slice(0, at), key, ...order.slice(at)];
}

const clamp = (v: unknown, d: number, lo: number, hi: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);

export function normalizeMist(raw: Partial<Mist>): Mist {
  const d = newMist(clamp(raw.n, 1, 1, 6));
  return {
    n: Math.round(d.n),
    y: clamp(raw.y, d.y, -0.6, 0.8),
    height: clamp(raw.height, d.height, 0.03, 0.8),
    opacity: clamp(raw.opacity, d.opacity, 0, 1),
    tone: MIST_TONES.find((t) => t.id === raw.tone)?.id ?? d.tone,
    parallax: clamp(raw.parallax, d.parallax, 0, 1.4),
    drift: clamp(raw.drift, d.drift, -20, 20),
    seed: Math.round(clamp(raw.seed, d.seed, 0, 99999)),
    ...(raw.times ? { times: { ...raw.times } } : {}),
  };
}

export const mistColour = (m: Mist, look: Pick<StyleLook, 'air' | 'ramps'>): string => (m.tone === 'snow' ? look.ramps.snow[3]! : m.tone === 'sky' ? look.ramps.sky[3]! : look.air);

/** mulberry32 */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const f = (v: number): number => +v.toFixed(1);

/** the band over a layer w × h px: a soft veil and a few long flat puffs; it repeats sideways so that it can drift */
export function mistSvg(m: Mist, colour: string, size: { w: number; h: number }, middle: number, view: number, opacity: number): string {
  const { w, h } = size;
  const thick = m.height * view;
  const r = rng(m.seed);
  const puffs: string[] = [];
  for (let x = 0; x < w; x += thick * (1.2 + r())) {
    const rx = thick * (1 + r() * 1.4);
    const ry = thick * (0.18 + r() * 0.2);
    const cy = middle + (r() - 0.5) * thick * 0.6;
    const one = (cx: number): string => `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(rx)}" ry="${f(ry)}" fill="url(#p)"/>`;
    puffs.push(one(x));
    // what sticks out on one side comes in on the other: no seam when the layer drifts
    if (x < rx) puffs.push(one(x + w));
    if (x > w - rx) puffs.push(one(x - w));
  }
  const stop = (at: number, a: number): string => `<stop offset="${at}" stop-color="${colour}" stop-opacity="${f(a * 100) / 100}"/>`;
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">` +
    `<defs><linearGradient id="v" x1="0" y1="0" x2="0" y2="1">${stop(0, 0)}${stop(0.5, opacity)}${stop(1, 0)}</linearGradient>` +
    `<radialGradient id="p">${stop(0, opacity * 0.8)}${stop(0.6, opacity * 0.4)}${stop(1, 0)}</radialGradient></defs>` +
    `<rect x="0" y="${f(middle - thick / 2)}" width="${w}" height="${f(thick)}" fill="url(#v)"/>${puffs.join('')}</svg>`;
}

/**
 * Puts the fog bands of a style into a hill's recipe and gives the texts of their files. Run after the generators and before
 * the style's layer order; without a place in that order a band lies right behind the ground.
 */
export function applyMists(r: VectorRecipe, style: SceneStyle, frame: SceneFrame, look: Pick<StyleLook, 'air' | 'ramps'>, hill: string): Record<string, string> {
  const texts: Record<string, string> = {};
  const mine = new Set([1, 2, 3, 4, 5, 6].map((n) => GENERATED_LAYERS[`mist-${n}`]));
  for (const l of [...(r.extra ?? [])]) if (mine.has(l.label)) removeCustomLayer(r, l.id);
  for (const m of (style.mists ?? []).map(normalizeMist)) {
    const ids = layerIds(r);
    const id = addCustomLayer(r, GENERATED_LAYERS[`mist-${m.n}`]!, ids[ids.indexOf('ground') - 1]);
    const size = layerSize(frame, m.parallax, m.parallax);
    const middle = horizonOf(frame, m.parallax, r.horizon) + m.y * frame.fovH;
    const stem = `${hill}-mist-${m.n}`;
    const colour = mistColour(m, look);
    const draw = (file: string, part: number): string => {
      texts[file] = mistSvg(m, colour, size, middle, frame.fovH, m.opacity * part);
      return file;
    };
    r.files = { ...r.files, [id]: draw(`${stem}.svg`, 1) };
    const variants: LayerVariant[] = [];
    for (const weather of MIST_TIMES) {
      const part = clamp(m.times?.[weather], 1, 0, 2);
      if (part === 1) continue;
      // no file = the layer is hidden at that time
      variants.push(part > 0 ? { weather, file: draw(`${stem}-${weather}.svg`, part) } : { weather });
    }
    if (variants.length) r.variants = { ...r.variants, [id]: variants };
    r.parallax = { ...r.parallax, [id]: { x: m.parallax, y: m.parallax } };
    if (m.drift) r.motion = { ...r.motion, [id]: { kind: 'drift', speed: m.drift } };
  }
  return texts;
}
