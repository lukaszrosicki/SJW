// Layer files (editor tab "Warstwy"): SVG files in public/assets/svg/hills/. `checkSvgLayer` is pure (the dev
// server and the editor use it); `loadSvgPictures` turns the files into pictures the bake draws (DOM). The SVG is drawn as an
// image, so the browser never runs a script or loads anything from it; files with scripts, event handlers or external
// references are still refused (SPECIFICATION §8: validate, no scripts, no external resources).
import type { VecLayerId } from './types';
import type { VectorRecipe } from './recipe';
import { manualFile } from './recipe';
import { builtinFigureSvg } from './crowd/figures';
import { fanSvg } from './scenery/fans';

export const SVG_LAYER_DIR = 'assets/svg/hills/';
/** sprites shared by the hills, one folder the user may replace drawings in; a recipe names them `sprite.<file>` */
export const SPRITE_DIR = 'assets/sprites/';
export const SPRITE_PREFIX = 'sprite.';
/** where the file of a recipe lies, from the root of the game */
export const svgPath = (file: string): string => (file.startsWith(SPRITE_PREFIX) ? SPRITE_DIR + file.slice(SPRITE_PREFIX.length) : SVG_LAYER_DIR + file);
/** a manual SVG larger than this is refused (the editor's templates are a few hundred KB) */
export const SVG_LAYER_MAX_BYTES = 8 * 1024 * 1024;

export interface SvgCheck {
  ok: boolean;
  errors: string[];
  warnings: string[];
  /** viewBox width and height, null when the file has none */
  size: { w: number; h: number } | null;
}

/** is the text an SVG we may draw as a layer of a layer of size w × h (when given)? */
export function checkSvgLayer(text: string, want?: { w: number; h: number }): SvgCheck {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (text.length > SVG_LAYER_MAX_BYTES) errors.push(`plik większy niż ${SVG_LAYER_MAX_BYTES / 1048576} MB`);
  const root = /<svg\b[^>]*>/i.exec(text);
  if (!root) errors.push('to nie jest plik SVG (brak <svg>)');
  if (/<script\b/i.test(text)) errors.push('zawiera <script>');
  if (/\son[a-z]+\s*=/i.test(text)) errors.push('zawiera obsługę zdarzeń (on…=)');
  if (/<foreignObject\b/i.test(text)) errors.push('zawiera <foreignObject>');
  if (/(?:href|src)\s*=\s*["']\s*(?:https?:|javascript:|file:|\/\/)/i.test(text)) errors.push('odwołuje się do zewnętrznych plików (href / src)');
  if (/url\(\s*["']?\s*(?:https?:|\/\/)/i.test(text)) errors.push('odwołuje się do zewnętrznych plików (url())');
  let size: SvgCheck['size'] = null;
  const vb = root ? /\bviewBox\s*=\s*["']\s*([-\d.eE+]+)[\s,]+([-\d.eE+]+)[\s,]+([\d.eE+]+)[\s,]+([\d.eE+]+)\s*["']/.exec(root[0]) : null;
  if (vb) size = { w: Number(vb[3]), h: Number(vb[4]) };
  else if (root) {
    const w = /\bwidth\s*=\s*["']([\d.]+)(?:px)?["']/.exec(root[0]);
    const h = /\bheight\s*=\s*["']([\d.]+)(?:px)?["']/.exec(root[0]);
    if (w && h) size = { w: Number(w[1]), h: Number(h[1]) };
    warnings.push('brak viewBox: rozciągam według width / height');
  }
  if (root && !size) errors.push('brak viewBox i rozmiaru: nie wiem, jak go rozciągnąć');
  if (size && want) {
    const rw = size.w / want.w;
    const rh = size.h / want.h;
    if (Math.abs(rw - 1) > 0.01 || Math.abs(rh - 1) > 0.01) {
      warnings.push(`viewBox ${Math.round(size.w)}×${Math.round(size.h)}, warstwa ${want.w}×${want.h}: domyślnie obraz jest rozciągany na warstwę${Math.abs(rw - rh) > 0.01 ? ' (inne proporcje!)' : ''}; położenie i skalę zmienisz pod plikiem`);
    }
  }
  return { ok: errors.length === 0, errors, warnings, size };
}

/** the manual files a recipe needs */
export function manualFiles(r: VectorRecipe, ids: readonly VecLayerId[]): string[] {
  return [...new Set(ids.map((id) => manualFile(r, id)).filter((f): f is string => !!f))];
}

/** the drawings an editor holds and the server does not: set by the game when it runs in the editor's test jump */
let draftText: ((file: string) => string | undefined) | undefined;
export const setDraftTexts = (get: (file: string) => string | undefined): void => { draftText = get; };

/** the text of a layer file: `override` gives texts the editor holds but the server does not have yet; throws when refused */
export async function readSvgText(file: string, base: string, override?: (file: string) => string | undefined): Promise<string> {
  // the built-in spectators are not files on the server
  let text = override?.(file) ?? draftText?.(file) ?? builtinFigureSvg(file) ?? fanSvg(file);
  if (text === undefined) {
    const r = await fetch(`${base}${svgPath(file)}`, { cache: 'no-store' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    text = await r.text();
    // the dev server answers a missing file with the game's HTML page (status 200)
    if (/^s*<!doctype html/i.test(text)) throw new Error('nie ma takiego pliku');
  }
  const c = checkSvgLayer(text);
  if (!c.ok) throw new Error(c.errors.join(', '));
  return text;
}

/** a text as a picture (DOM) */
export async function loadSvgPicture(text: string): Promise<{ img: HTMLImageElement; size: { w: number; h: number } | null }> {
  // the URL stays alive: an SVG image is drawn (rasterised) again at every bake scale
  const img = new Image();
  img.src = URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' }));
  await img.decode();
  return { img, size: checkSvgLayer(text).size };
}

/**
 * Loads the files as pictures (DOM). A file that is missing, refused by the check or does not decode is left out, with a note;
 * `override` gives texts the editor holds but the server does not have yet.
 */
export async function loadSvgPictures(
  files: readonly string[],
  base: string,
  override?: (file: string) => string | undefined,
  /** changes the text before it becomes a picture (the lighting style) */
  transform?: (file: string, text: string) => string,
): Promise<{ pics: Map<string, HTMLImageElement>; notes: string[]; sizes: Map<string, { w: number; h: number }> }> {
  const pics = new Map<string, HTMLImageElement>();
  /** viewBox of each loaded file */
  const sizes = new Map<string, { w: number; h: number }>();
  const notes: string[] = [];
  await Promise.all(
    files.map(async (file) => {
      try {
        const text = await readSvgText(file, base, override);
        const p = await loadSvgPicture(transform ? transform(file, text) : text);
        pics.set(file, p.img);
        if (p.size) sizes.set(file, p.size);
      } catch (e) {
        notes.push(`${file}: ${String(e instanceof Error ? e.message : e)}`);
      }
    }),
  );
  return { pics, notes, sizes };
}
