// The layers of a hill: the built-in planes and the user's own ones, their order and parallax, and which picture a layer shows
// in a style (the default one or a variant for a season and / or a weather). Pure, no DOM.
import { VEC_LAYERS, spriteFiles, type VectorRecipe, type LayerVariant } from './recipe';
import { substructureFiles } from './hill2/substructure';
import { housingFiles, isGlowLayer } from './glow';
import { seasonOf, weatherOf, type LightStyleId } from './light/styles';
import { crowdFiles, newCrowd, type CrowdCfg } from './crowd/model';
import type { VecLayerId } from './types';

export interface LayerInfo {
  id: VecLayerId;
  label: string;
  parallax: number;
  parallaxY: number;
  /** draw order among the layers (z < 0 for all of them); `ahead` says on which side of the jumper */
  z: number;
  /** drawn after the jumper: the layer can cover him */
  ahead: boolean;
  custom: boolean;
  /** a layer of lights (glow.ts) */
  light: boolean;
  /** a layer of spectators: it takes the parallax of its stands layer */
  crowd: boolean;
  /** what "default" brings back */
  base: { parallax: number; parallaxY: number };
}

export const isCustomLayer = (id: string): id is `custom-${number}` => /^custom-\d{1,3}$/.test(id);

export const isKnownLayer = (r: VectorRecipe, id: string): id is VecLayerId => VEC_LAYERS.some((l) => l.id === id) || !!r.extra?.some((l) => l.id === id);

/** the layer the physics profile has to line up with: its parallax cannot be changed */
export const LOCKED_PARALLAX: readonly VecLayerId[] = ['hill'];

/** the order of the ids without any of the user's changes: the built-in planes, own layers on top */
const defaultOrder = (r: VectorRecipe): VecLayerId[] => [...VEC_LAYERS.map((l) => l.id), ...(r.extra ?? []).map((l) => l.id)];

/** the ids back to front: the stored order; a layer it does not name goes right after its neighbour of the default order */
export function layerIds(r: VectorRecipe): VecLayerId[] {
  const all = defaultOrder(r);
  if (!r.order) return all;
  const out = r.order.filter((id, i) => all.includes(id) && r.order!.indexOf(id) === i);
  all.forEach((id, i) => {
    if (out.includes(id)) return;
    const before = all.slice(0, i).reverse().find((p) => out.includes(p));
    out.splice(before ? out.indexOf(before) + 1 : 0, 0, id);
  });
  return out;
}

/** the place of the jumper in the list of layers */
export const JUMPER = 'jumper';
export type StackItem = VecLayerId | typeof JUMPER;

/** may a layer stand in front of the jumper? The hill and the background stay behind him */
export const mayCoverJumper = (r: VectorRecipe, id: VecLayerId): boolean => id === 'front' || isCustomLayer(id) || isLightLayer(r, id);

/** how many layers at the top of the list are in front of the jumper: the stored number, as far as the layers allow it */
export function aheadCount(r: VectorRecipe, ids: readonly VecLayerId[] = layerIds(r)): number {
  let n = 0;
  while (n < (r.ahead ?? 0) && n < ids.length && mayCoverJumper(r, ids[ids.length - 1 - n]!)) n++;
  return n;
}

/** the layers and the jumper, back to front */
export function layerStack(r: VectorRecipe): StackItem[] {
  const ids: StackItem[] = layerIds(r);
  ids.splice(ids.length - aheadCount(r), 0, JUMPER);
  return ids;
}

function putOrder(r: VectorRecipe, ids: VecLayerId[], ahead: number): void {
  if (ids.join() === defaultOrder(r).join()) delete r.order;
  else r.order = ids;
  if (ahead > 0) r.ahead = ahead;
  else delete r.ahead;
}

/** stores a stack; false (and nothing stored) when it would put a layer in front of the jumper that has to stay behind */
function putStack(r: VectorRecipe, stack: readonly StackItem[]): boolean {
  const front = stack.slice(stack.indexOf(JUMPER) + 1) as VecLayerId[];
  if (!front.every((id) => mayCoverJumper(r, id))) return false;
  putOrder(r, stack.filter((x): x is VecLayerId => x !== JUMPER), front.length);
  return true;
}

/** stores a whole back-to-front stack (the same items as layerStack); false when that is not allowed */
export const setStack = (r: VectorRecipe, stack: readonly StackItem[]): boolean => putStack(r, stack);

/** moves a layer or the jumper to place `to` of the back-to-front stack; false when that is not allowed */
export function moveInStack(r: VectorRecipe, item: StackItem, to: number): boolean {
  const stack = layerStack(r).filter((x) => x !== item);
  stack.splice(Math.max(0, Math.min(stack.length, to)), 0, item);
  return putStack(r, stack);
}

/**
 * z of every layer, back to front. The built-in layers share their own z values out again in the new order (so the default
 * order keeps the very numbers it had, and PNG layers keep their place among them); own layers get values in between.
 */
function depths(ids: readonly VecLayerId[]): number[] {
  const slots = VEC_LAYERS.map((l) => l.z).sort((a, b) => a - b);
  let next = 0;
  const z = ids.map((id) => (isCustomLayer(id) ? null : slots[next++]!));
  for (let i = 0; i < z.length; ) {
    if (z[i] !== null) {
      i++;
      continue;
    }
    let end = i;
    while (end < z.length && z[end] === null) end++;
    const count = end - i;
    const hi = end < z.length ? z[end]! : 0;
    const lo = i > 0 ? z[i - 1]! : hi - 1;
    for (let k = 0; k < count; k++) z[i + k] = lo + ((hi - lo) * (k + 1)) / (count + 1);
    i = end;
  }
  return z as number[];
}

/** the layers of the hill, back to front */
export function layerList(r: VectorRecipe): LayerInfo[] {
  const ids = layerIds(r);
  const z = depths(ids);
  const front = ids.length - aheadCount(r, ids);
  /** the parallax of a layer that is not a crowd: its own change, else its default */
  const moves = (id: VecLayerId): { base: LayerInfo['base']; parallax: number; parallaxY: number } => {
    const builtin = VEC_LAYERS.find((l) => l.id === id);
    const base = { parallax: builtin?.parallax ?? 1, parallaxY: builtin?.parallaxY ?? 1 };
    const tuned = LOCKED_PARALLAX.includes(id) ? undefined : r.parallax?.[id];
    return { base, parallax: tuned?.x ?? base.parallax, parallaxY: tuned?.y ?? base.parallaxY };
  };
  return ids.map((id, i) => {
    const builtin = VEC_LAYERS.find((l) => l.id === id);
    const own = r.extra?.find((l) => l.id === id);
    const { base, parallax, parallaxY } = moves(own?.crowd ? crowdHost(r, own.crowd) : own?.lightsFor && isKnownLayer(r, own.lightsFor) ? own.lightsFor : id);
    return {
      id,
      label: own?.label ?? builtin?.label ?? id,
      parallax,
      parallaxY,
      z: z[i]!,
      ahead: i >= front,
      custom: !!own,
      light: isLightLayer(r, id),
      crowd: !!own?.crowd,
      base,
    };
  });
}

export const layerInfo = (r: VectorRecipe, id: VecLayerId): LayerInfo => layerList(r).find((l) => l.id === id)!;

/** how far a layer is: 0 for what moves with the ground, 1 for what does not move */
export const layerDepth = (r: VectorRecipe, id: VecLayerId): number => 1 - Math.min(1, layerInfo(r, id)?.parallax ?? 1);

/**
 * Moves a layer to place `to` of the back-to-front list; the default order is not stored. The layer stays on its side of the
 * jumper unless the new place is clearly on the other one.
 */
export function moveLayer(r: VectorRecipe, id: VecLayerId, to: number): void {
  const before = layerIds(r);
  const front = before.slice(before.length - aheadCount(r, before));
  const others = before.filter((x) => x !== id);
  const stillAhead = front.filter((x) => x !== id).length;
  const behind = others.length - stillAhead;
  const at = Math.max(0, Math.min(others.length, to));
  const ahead = at > behind || (at === behind && front.includes(id));
  others.splice(at, 0, id);
  r.ahead = stillAhead + (ahead ? 1 : 0);
  putOrder(r, others, aheadCount(r, others));
}

export function newCustomId(r: VectorRecipe): `custom-${number}` {
  let n = 1;
  while (r.extra?.some((l) => l.id === `custom-${n}`)) n++;
  return `custom-${n}`;
}

/** adds an own layer right in front of `after` (or as the topmost one behind the jumper) and returns its id */
export function addCustomLayer(r: VectorRecipe, label: string, after?: VecLayerId): `custom-${number}` {
  const id = newCustomId(r);
  const stack = layerStack(r);
  r.extra = [...(r.extra ?? []), { id, label }];
  // without a neighbour: the topmost layer behind the jumper (by default nothing covers him)
  stack.splice(after && stack.includes(after) ? stack.indexOf(after) + 1 : stack.indexOf(JUMPER), 0, id);
  putStack(r, stack);
  return id;
}

export const crowdOf = (r: VectorRecipe, id: VecLayerId): CrowdCfg | undefined => r.extra?.find((l) => l.id === id)?.crowd;

/** may a layer be the stands of a crowd: any layer that is neither lights nor a crowd itself */
export const mayHostCrowd = (r: VectorRecipe, id: VecLayerId): boolean => !isLightLayer(r, id) && !crowdOf(r, id);

/** the stands layer a crowd stands on; when it is gone, the built-in stands */
export const crowdHost = (r: VectorRecipe, c: CrowdCfg): VecLayerId => (isKnownLayer(r, c.host) && mayHostCrowd(r, c.host) ? c.host : 'stadium');

/** the layers that move with a layer: its own motion, for a crowd that of its stands */
export const motionOf = (r: VectorRecipe, id: VecLayerId): NonNullable<VectorRecipe['motion']>[VecLayerId] => {
  const crowd = crowdOf(r, id);
  return r.motion?.[crowd ? crowdHost(r, crowd) : id];
};

/** adds a crowd on the stands of `host`, right in front of that layer, and returns its id */
export function addCrowdLayer(r: VectorRecipe, label: string, host: VecLayerId): `custom-${number}` {
  const on = isKnownLayer(r, host) && mayHostCrowd(r, host) ? host : 'stadium';
  const id = addCustomLayer(r, label, on);
  r.extra = r.extra!.map((l) => (l.id === id ? { ...l, crowd: newCrowd(on) } : l));
  return id;
}

/** is it a layer of lights: one of the two built-in ones or an own one made for lights */
export const isLightLayer = (r: VectorRecipe, id: VecLayerId): boolean => isGlowLayer(id) || !!r.extra?.some((l) => l.id === id && l.lights);

/** adds an own layer for lights right in front of `after` (or on top) and returns its id */
export function addLightLayer(r: VectorRecipe, label: string, after?: VecLayerId): `custom-${number}` {
  const id = addCustomLayer(r, label, after);
  r.extra = r.extra!.map((l) => (l.id === id ? { ...l, lights: true } : l));
  return id;
}

/** the light layer that shows the lamps of the sprites of `id`, if there is one */
export const lightsLayerOf = (r: VectorRecipe, id: VecLayerId): VecLayerId | undefined => r.extra?.find((l) => l.lights && l.lightsFor === id)?.id;

/** the layers of the zone behind the hill (tab "Za skocznią"), back to front */
export const arenaLayers = (r: VectorRecipe): VecLayerId[] => layerIds(r).filter((id) => r.extra?.some((l) => l.id === id && l.zone === 'arena'));

/** takes an own layer out with everything that belongs to it */
export function removeCustomLayer(r: VectorRecipe, id: VecLayerId): void {
  const stack = layerStack(r).filter((x) => x !== id);
  r.extra = r.extra?.filter((l) => l.id !== id);
  if (!r.extra?.length) delete r.extra;
  if (r.sprites) r.sprites = r.sprites.filter((s) => s.layer !== id);
  if (!r.sprites?.length) delete r.sprites;
  if (r.glows) r.glows = r.glows.filter((g) => g.layer !== id);
  if (!r.glows?.length) delete r.glows;
  for (const map of [r.files, r.variants, r.parallax, r.motion, r.place, r.layers, r.glowStyles] as (Record<string, unknown> | undefined)[]) if (map) delete map[id];
  putStack(r, stack);
}

/** do the user's files of the layer count? Own layers always; built-in ones in the manual mode */
export const usesFiles = (r: VectorRecipe, id: VecLayerId): boolean => r.mode === 'manual' || isCustomLayer(id);

/**
 * The variant a layer shows in a style, if any: of those that fit, one that names both the season and the weather wins over
 * one that names only the season, and that over one that names only the weather.
 */
export function pickVariant(r: VectorRecipe, id: VecLayerId, style: LightStyleId): LayerVariant | undefined {
  if (!usesFiles(r, id)) return undefined;
  const season = seasonOf(style);
  const weather = weatherOf(style);
  let best: LayerVariant | undefined;
  let score = 0;
  for (const v of r.variants?.[id] ?? []) {
    if ((v.season && v.season !== season) || (v.weather && v.weather !== weather)) continue;
    const s = (v.season ? 2 : 0) + (v.weather ? 1 : 0);
    if (s > score) [best, score] = [v, s];
  }
  return best;
}

/** every picture file a layer can show: the default one, the variants and the further frames of both */
export function layerFiles(r: VectorRecipe, id: VecLayerId): string[] {
  const main = [r.files?.[id], ...(r.variants?.[id] ?? []).map((v) => v.file)].filter((f): f is string => !!f);
  // the pictures of the substructure belong to the hill (they take its colours in every style), those of the floodlight
  // housings to the light layer of their lights
  // the figures of a crowd belong to its layer
  const crowd = crowdOf(r, id);
  const sprites = (r.sprites ?? []).filter((s) => s.layer === id).flatMap(spriteFiles);
  const inside = [...sprites, ...(id === 'hill' ? substructureFiles(r.substructure) : []), ...housingFiles(r.glows, id), ...(crowd ? crowdFiles(crowd) : [])];
  return [...new Set([...main.flatMap((f) => [f, ...(r.clips?.[f]?.frames ?? [])]), ...inside])];
}
