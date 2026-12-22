// SPDX-License-Identifier: GPL-3.0-or-later
// The styles of the site: public/styles/index.json lists them, public/styles/<id>.json is one (docs/20_STYL.md).
// Needs generatory_pasm/poly-style.js loaded (poly.ts imports it; a generator page has it as a classic script). It does not
// import the scripts itself: in a generator page that would make second copies of PolyCore beside the page's own.
import type { SceneStyle } from './types';

export const STYLES_PATH = 'styles/';

const cache = new Map<string, Promise<SceneStyle>>();
const known = new Map<string, SceneStyle>();

const polyStyle = (): { normalize(raw: unknown, palette?: unknown): SceneStyle } => {
  const s = (globalThis as { PolyStyle?: { normalize(raw: unknown, palette?: unknown): SceneStyle } }).PolyStyle;
  if (!s) throw new Error('poly-style.js nie jest wczytany');
  return s;
};

/** the ids of the styles of the site */
export async function loadStyleIds(base: string): Promise<string[]> {
  const r = await fetch(`${base}${STYLES_PATH}index.json`, { cache: 'no-store' });
  if (!r.ok) return [];
  const raw = (await r.json()) as { styles?: unknown };
  return Array.isArray(raw.styles) ? raw.styles.filter((s): s is string => typeof s === 'string' && /^[a-z0-9-]+$/.test(s)) : [];
}

/** the palette file a style names (public/palettes/<id>.json); undefined for a palette written in the style itself */
async function paletteFile(base: string, name: unknown): Promise<unknown> {
  if (typeof name !== 'string' || !/^[a-z0-9-]+$/.test(name)) return undefined;
  const r = await fetch(`${base}palettes/${name}.json`, { cache: 'no-store' });
  return r.ok ? r.json() : undefined;
}

/** one style, checked and filled in; a broken one rejects with the problems in Polish */
export function loadStyle(base: string, id: string): Promise<SceneStyle> {
  let p = cache.get(id);
  if (!p) {
    p = fetch(`${base}${STYLES_PATH}${id}.json`, { cache: 'no-store' }).then(async (r) => {
      if (!r.ok) throw new Error(`Brak stylu ${id}`);
      const raw = (await r.json()) as { palette?: unknown };
      const style = polyStyle().normalize(raw, await paletteFile(base, raw.palette));
      known.set(id, style);
      return style;
    });
    p.catch(() => cache.delete(id));
    cache.set(id, p);
  }
  return p;
}

/** a style already loaded (loadStyle), for the code that cannot wait (the lighting of a frame) */
export const styleLoaded = (id: string | undefined): SceneStyle | undefined => (id ? known.get(id) : undefined);

/** for tests: a style as if it was loaded */
export function rememberStyle(style: SceneStyle): void {
  known.set(style.id, style);
  cache.set(style.id, Promise.resolve(style));
}
