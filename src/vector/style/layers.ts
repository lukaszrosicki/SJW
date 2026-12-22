// SPDX-License-Identifier: GPL-3.0-or-later
// Style format v2 (docs/20_STYL.md §6): the style names the order of the scene's layers, back to front. The generators put their
// layers where they always did; this moves them into the style's order afterwards. Pure, no DOM.
import { ARENA_LABELS } from '../arena';
import { addCustomLayer, layerStack, removeCustomLayer, setStack, type StackItem } from '../layerModel';
import type { VectorRecipe } from '../recipe';

/** the layers the generators make, by the key a style uses and the name they carry in a hill's recipe */
export const GENERATED_LAYERS: Readonly<Record<string, string>> = {
  'poly-sky': 'Niebo',
  'cloud-1': 'Niebo: chmury 1',
  'cloud-2': 'Niebo: chmury 2',
  'cloud-3': 'Niebo: chmury 3',
  'mountain-far': 'Góry: dalekie',
  'mountain-massif': 'Góry: masywy',
  'mountain-ridge': 'Góry: grzbiet',
  'mountain-low': 'Góry: niski plan',
  'mountain-lake': 'Góry: jezioro',
  'mountain-side': 'Góry: pagórki z boku',
  'mountain-valley': 'Góry: dolina',
  'mountain-near': 'Góry: bliski las',
  ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map((n) => [`near-${n}`, `Góry: bliskie ${n}`])),
  'slope-1': 'Zbocze 1',
  'slope-2': 'Zbocze 2',
  'slope-3': 'Zbocze 3',
  'slope-4': 'Zbocze 4',
  'slope-5': 'Zbocze 5',
  'slope-front': 'Pagórek zboczy',
  'arena-town': ARENA_LABELS.town,
  'arena-back': ARENA_LABELS.back,
  'arena-lights': ARENA_LABELS.lights,
  'arena-stands': ARENA_LABELS.stands,
  'arena-crowd': ARENA_LABELS.crowd,
  ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [`mist-${n}`, `Mgła ${n}`])),
  ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map((n) => [`copy-${n}`, `Kopia ${n}`])),
};

/** a second use of a generated layer somewhere else in the order: shifted, scaled, with its own parallax */
export interface LayerCopy {
  /** copy-1 … copy-8 */
  key: string;
  /** the key of the generated layer it repeats */
  of: string;
  /** shift, layer px */
  x: number;
  y: number;
  /** size, 1 = as the original */
  scale: number;
  parallax: number;
}

/** the recipe's id of a key: a generated layer by its name, else the key is a built-in layer or the jumper */
function idOf(r: VectorRecipe, key: string): StackItem | undefined {
  const label = GENERATED_LAYERS[key];
  if (label !== undefined) return r.extra?.find((l) => l.label === label)?.id;
  return key as StackItem;
}

/**
 * Puts the layers of the recipe into the order of the keys (back to front). A layer the hill does not have is skipped, a layer
 * the order does not name stays behind the same neighbour. A recipe already in this order is not touched.
 * False (and nothing changed) when the order would put a layer in front of the jumper that has to stay behind.
 */
export function applyStyleLayers(r: VectorRecipe, keys: readonly string[] | undefined): boolean {
  if (!keys?.length) return true;
  const stack = layerStack(r);
  const wanted = keys.map((k) => idOf(r, k)).filter((id): id is StackItem => !!id && stack.includes(id));
  let moved = false;
  for (let i = 1; i < wanted.length; i++) {
    const item = wanted[i]!;
    if (stack.indexOf(item) > stack.indexOf(wanted[i - 1]!)) continue;
    stack.splice(stack.indexOf(item), 1);
    stack.splice(stack.indexOf(wanted[i - 1]!) + 1, 0, item);
    moved = true;
  }
  return !moved || setStack(r, stack);
}

/** the key of a layer of the recipe: a generated one by its name, else its id (a built-in layer or one made by hand) */
export function keyOf(r: VectorRecipe, id: StackItem): string {
  const label = r.extra?.find((l) => l.id === id)?.label;
  return Object.keys(GENERATED_LAYERS).find((k) => GENERATED_LAYERS[k] === label) ?? id;
}

/** adds the copies of a style to a recipe; a copy of a layer the hill does not have is skipped. Run before the order */
export function applyCopies(r: VectorRecipe, copies: readonly LayerCopy[] | undefined): void {
  for (const c of copies ?? []) {
    const from = r.extra?.find((l) => l.label === GENERATED_LAYERS[c.of]);
    const label = GENERATED_LAYERS[c.key];
    if (!from || !label) continue;
    for (const old of r.extra?.filter((l) => l.label === label) ?? []) removeCustomLayer(r, old.id);
    const id = addCustomLayer(r, label, from.id);
    const file = r.files?.[from.id];
    if (file) r.files = { ...r.files, [id]: file };
    const variants = r.variants?.[from.id];
    if (variants) r.variants = { ...r.variants, [id]: JSON.parse(JSON.stringify(variants)) as typeof variants };
    if (c.x || c.y || c.scale !== 1) r.place = { ...r.place, [id]: { x: c.x, y: c.y, sx: c.scale, sy: c.scale } };
    r.parallax = { ...r.parallax, [id]: { x: c.parallax, y: c.parallax } };
  }
}

/**
 * The style's order after the user moved layers on one hill: the keys that hill has take their new order in the places they
 * had in the list, keys the hill does not have stay where they were.
 */
export function mergeOrder(old: readonly string[] | undefined, now: readonly string[]): string[] {
  const out = [...(old ?? [])];
  for (let i = 0; i < now.length; i++) {
    if (out.includes(now[i]!)) continue;
    out.splice(i ? out.indexOf(now[i - 1]!) + 1 : 0, 0, now[i]!);
  }
  const queue = now.slice();
  return out.map((k) => (now.includes(k) ? queue.shift()! : k));
}

/** switches off the layers the style leaves out */
export function applyOff(r: VectorRecipe, off: readonly string[] | undefined): void {
  if (!off?.length) return;
  const ids = layerStack(r).filter((id) => off.includes(keyOf(r, id)) && keyOf(r, id) !== 'hill');
  r.layers = { ...r.layers, ...Object.fromEntries(ids.map((id) => [id, false])) };
}
