// SPDX-License-Identifier: GPL-3.0-or-later
// The style of the hill for the generator pages (game.js, mountains-game.js, sky-game.js): loads it, puts its palettes into
// the page's generators (PolyStyle.install) and gives its settings as a preset of the page. The page must load poly-style.js
// as a classic script after its generators. Docs: docs/20_STYL.md.
import { DEFAULT_RULES } from '../src/vector/light/styles';
import { loadStyle } from '../src/vector/style/load';

const BASE = import.meta.env.BASE_URL;

/** the style of the hill open in the editor, its palettes installed; null when the hill has none or it cannot be read */
export async function hillStyle(host) {
  const id = host.cfg.vector?.style;
  if (!id) return null;
  try {
    // the style editor hands over the style it is working on (not saved yet)
    const style = host.sceneStyle ? JSON.parse(JSON.stringify(host.sceneStyle)) : await loadStyle(BASE, id);
    PolyStyle.install(style, DEFAULT_RULES, host.cfg.vector?.seed ?? 0);
    return style;
  } catch {
    return null;
  }
}

/** the name of a style's preset in a generator page */
export const stylePreset = (style) => 'style:' + style.id;
/** the style id of a preset name, or null */
export const presetStyle = (preset) => (typeof preset === 'string' && preset.startsWith('style:') ? preset.slice(6) : null);
/** the palette ids of a style: winter and summer (the day; the game computes the other times) */
export const stylePalettes = (id) => ({ winter: id, summer: id + '-summer' });

/** the page's select `id` offers the palette `value` (installed styles come after the page has filled its lists) */
export function choosable(id, value, label) {
  const select = document.getElementById(id);
  if (select && ![...select.options].some((o) => o.value === value)) select.add(new Option(label, value));
}
