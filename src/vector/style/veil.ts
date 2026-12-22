// SPDX-License-Identifier: GPL-3.0-or-later
// A soft shade behind the flight path: everything behind the hill gets a little darker where the jumper flies, so that the
// jumper stands out without an outline. A layer of its own with an SVG file the game recolours like any other. Pure.
import { addCustomLayer, layerIds, removeCustomLayer } from '../layerModel';
import { readHill } from '../hill2/adapter';
import type { SceneFrame } from '../frame';
import type { VectorRecipe } from '../recipe';

export const VEIL_LABEL = 'Przygaszenie tła';
/** how high above the ground the shade reaches at its widest, part of the view height */
const REACH = 0.32;
const STEPS = 3;
/** how soft the edge is, part of the view height */
const BLUR = 0.05;
/** the darkest the middle gets at strength 1 */
const MOST = 0.65;

const f = (v: number): number => +v.toFixed(1);

export function veilSvg(frame: SceneFrame, colour: string, strength: number): string {
  const { w, h } = frame.input;
  const geo = readHill(frame);
  const from = geo.edge;
  const to = geo.marks.K ? Math.min(geo.end, geo.marks.K.x + (geo.end - geo.marks.K.x) * 0.6) : geo.end;
  const xs = Array.from({ length: 33 }, (_, i) => from + ((to - from) * i) / 32);
  const each = +((strength * MOST) / STEPS).toFixed(3);
  const bands = Array.from({ length: STEPS }, (_, k) => {
    const reach = frame.fovH * REACH * (1 - k / (STEPS + 1));
    // thin at both ends, full in the middle of the flight
    const above = xs.map((x, i) => [x, geo.landing(x) - reach * Math.sin((Math.PI * (i + 1)) / 34)]);
    const below = [...xs].reverse().map((x) => [x, geo.landing(x) + 4]);
    return `<path d="M${[...above, ...below].map(([x, y]) => `${f(x!)} ${f(y!)}`).join('L')}Z" fill="${colour}" fill-opacity="${each}"/>`;
  }).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><filter id="soft" x="-20%" y="-40%" width="140%" height="180%"><feGaussianBlur stdDeviation="${f(frame.fovH * BLUR)}"/></filter><g filter="url(#soft)">${bands}</g></svg>`;
}

/** puts the shade of a style into a hill's recipe, right behind the ground, and gives the text of its file */
export function applyVeil(r: VectorRecipe, strength: number | undefined, frame: SceneFrame, colour: string, hill: string): Record<string, string> {
  for (const l of [...(r.extra ?? [])]) if (l.label === VEIL_LABEL) removeCustomLayer(r, l.id);
  if (!strength) return {};
  const ids = layerIds(r);
  const id = addCustomLayer(r, VEIL_LABEL, ids[ids.indexOf('ground') - 1]);
  const file = `${hill}-veil.svg`;
  r.files = { ...r.files, [id]: file };
  r.parallax = { ...r.parallax, [id]: { x: 1, y: 1 } };
  return { [file]: veilSvg(frame, colour, strength) };
}
