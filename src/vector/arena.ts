// SPDX-License-Identifier: GPL-3.0-or-later
// The zone behind the hill (tab "Za skocznią"): the layers it is laid out on. Pure, no DOM.
import { addCrowdLayer, addCustomLayer, addLightLayer, arenaLayers, layerIds } from './layerModel';
import type { VectorRecipe } from './recipe';
import type { VecLayerId } from './types';

export const ARENA_LABELS = {
  town: 'Za skocznią: miasteczko',
  back: 'Za skocznią: tył',
  lights: 'Za skocznią: światła',
  stands: 'Za skocznią: trybuny',
  crowd: 'Za skocznią: kibice',
} as const;

/** the slopes of the slope generator: the town stands right behind them */
const SLOPE = /^(Zbocze \d|Pagórek zboczy)$/;

/** the layer the town goes in front of: the one right behind the first slope, else the last mountain layer, else the built-in forest */
function townAfter(r: VectorRecipe): VecLayerId {
  const ids = layerIds(r);
  const label = (id: VecLayerId): string => r.extra?.find((l) => l.id === id)?.label ?? '';
  const slope = ids.findIndex((id) => SLOPE.test(label(id)));
  if (slope > 0) return ids[slope - 1]!;
  const mountains = ids.filter((id) => label(id).startsWith('Góry:'));
  return mountains.at(-1) ?? 'forest';
}

const mark = (r: VectorRecipe, id: VecLayerId, patch: { lightsFor?: VecLayerId } = {}): void => {
  r.extra = r.extra!.map((l) => (l.id === id ? { ...l, zone: 'arena' as const, ...patch } : l));
};

/**
 * The starting layout of the zone: the town far behind (parallax 0.55 / 0.4), the back row with its floodlight layer, the stands
 * and the spectators on them. The built-in "Teren za skocznią" is switched off. Returns the stands layer; does nothing when the
 * zone already has layers.
 */
export function arenaStart(r: VectorRecipe): VecLayerId | null {
  if (arenaLayers(r).length) return null;
  const town = addCustomLayer(r, ARENA_LABELS.town, townAfter(r));
  mark(r, town);
  r.parallax = { ...r.parallax, [town]: { x: 0.55, y: 0.4 } };
  const back = addCustomLayer(r, ARENA_LABELS.back, 'ground');
  mark(r, back);
  const lights = addLightLayer(r, ARENA_LABELS.lights, back);
  mark(r, lights, { lightsFor: back });
  const stands = addCustomLayer(r, ARENA_LABELS.stands, lights);
  mark(r, stands);
  const crowd = addCrowdLayer(r, ARENA_LABELS.crowd, stands);
  r.extra = r.extra!.map((l) => (l.id === crowd && l.crowd ? { ...l, zone: 'arena' as const, crowd: { ...l.crowd, fromSprites: true, blocks: [] } } : l));
  r.layers = { ...r.layers, stadium: false };
  return stands;
}

/** a new layer of the zone in front of `after`; `lights`: a light layer for the floodlights of `after` */
export function addArenaLayer(r: VectorRecipe, label: string, after: VecLayerId, lights = false): VecLayerId {
  const id = lights ? addLightLayer(r, label, after) : addCustomLayer(r, label, after);
  mark(r, id, lights ? { lightsFor: after } : {});
  return id;
}
