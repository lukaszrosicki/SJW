// SPDX-License-Identifier: GPL-3.0-or-later
// The style code and the low poly generators of generatory_pasm/ for TypeScript: the classic scripts meet on globalThis.
import '../../../generatory_pasm/poly-core.js';
import '../../../generatory_pasm/poly-structures.js';
import '../../../generatory_pasm/poly-mountains.js';
import '../../../generatory_pasm/poly-sky.js';
import '../../../generatory_pasm/poly-style.js';
import { DEFAULT_RULES, type RuleStyleId, type SeasonId, type WeatherId } from '../light/styles';
import type { RampName, SceneStyle, StyleLook } from './types';

type Obj = Record<string, unknown>;
interface PolyStyleApi {
  VERSION: number;
  LAYERS: string[];
  FULL: Record<string, number>;
  BASE: Record<RampName, number[]>;
  RAMPS: Record<RampName, number>;
  PLANS: string[];
  MIN_COLOURS: number;
  MAX_COLOURS: number;
  grade(hex: string, g: SceneStyle['grade']): string;
  applyRule(hex: string, rule: object, depth: number): string;
  validate(raw: unknown, palette?: unknown): string[];
  normalize(raw: unknown, palette?: unknown): SceneStyle;
  colourCount(style: SceneStyle): number;
  resolve(style: SceneStyle, season: SeasonId, time: WeatherId, defaults: object, seed?: number): StyleLook;
  allowed(look: StyleLook): Set<string>;
  asCore(look: StyleLook): Obj;
  asMountains(look: StyleLook): Obj;
  asSky(look: StyleLook): Obj;
  asStructures(look: StyleLook): Obj;
  settings(style: SceneStyle, generator: string, overrides?: unknown): Obj;
  merge(a: unknown, b: unknown): unknown;
  diff(base: unknown, edited: unknown): unknown;
  paletteId(style: SceneStyle, season?: SeasonId, time?: WeatherId): string;
  install(style: SceneStyle, defaults?: object, seed?: number): string[];
}
interface PolyMountainsApi {
  range(o: Obj, w: number, h: number): string;
  water(o: Obj, w: number, h: number): string;
  valley(o: Obj, w: number, h: number): string;
}
interface PolySkyApi {
  sky(o: Obj, w: number, h: number): string;
  clouds(o: Obj, w: number, h: number): string;
}
interface PolyCoreApi {
  makeSprite(kind: string, o: Obj): { body: string; width: number; height: number; anchor: { x: number; y: number } };
  kinds: Record<string, { group: string; label: string; shapes: string[]; height: number }>;
}

const g = globalThis as unknown as { PolyStyle: PolyStyleApi; PolyMountains: PolyMountainsApi; PolySky: PolySkyApi; PolyCore: PolyCoreApi };
export const PolyStyle = g.PolyStyle;
export const PolyMountains = g.PolyMountains;
export const PolySky = g.PolySky;
export const PolyCore = g.PolyCore;

/** a style in a season and time; the rules of the times start from the game's (light/styles.ts) */
export const resolveStyle = (style: SceneStyle, season: SeasonId, time: WeatherId, seed = 0): StyleLook => PolyStyle.resolve(style, season, time, DEFAULT_RULES, seed);

/** the game's rule of a time with the style's values on top (null for the day) */
export const styleRule = (style: SceneStyle, time: WeatherId) => (time === 'day' ? null : { ...DEFAULT_RULES[time as RuleStyleId], ...strip(style.times[time as RuleStyleId]) });

const strip = (t: object | undefined): object => {
  if (!t) return {};
  const { sky: _sky, ...rest } = t as { sky?: unknown };
  return rest;
};
