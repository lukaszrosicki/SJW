// Many small sprites through one SVG document. The browser builds a whole document for every SVG picture, and nearly 600 of them
// (the frames of the jumper) kept the page busy for seconds at the start and slowed every reload; a sheet needs a few.
import { setRootAttrs } from './svgText';

export interface SheetItem { svg: string; w: number; h: number }
export interface SheetCell { x: number; y: number }
export interface Sheet<T> { w: number; h: number; items: readonly T[]; cells: readonly SheetCell[] }

/** empty pixels between two cells, so nothing smooth reaches the neighbour */
const GAP = 2;

/** rows of pictures sorted by height, no sheet larger than `side` (a larger picture gets a sheet of its own) */
export function layoutSheets<T extends { w: number; h: number }>(items: readonly T[], side = 1536): Sheet<T>[] {
  const sheets: { w: number; h: number; items: T[]; cells: SheetCell[] }[] = [];
  let sheet: (typeof sheets)[number] | null = null;
  let x = 0;
  let y = 0;
  let row = 0;
  for (const it of [...items].sort((a, b) => b.h - a.h)) {
    if (x > 0 && x + it.w > side) [x, y, row] = [0, y + row + GAP, 0];
    if (!sheet || y + it.h > side) {
      if (!sheet || sheet.items.length > 0) sheets.push((sheet = { w: 0, h: 0, items: [], cells: [] }));
      [x, y, row] = [0, 0, 0];
    }
    sheet.items.push(it);
    sheet.cells.push({ x, y });
    sheet.w = Math.max(sheet.w, x + it.w);
    sheet.h = Math.max(sheet.h, y + it.h);
    row = Math.max(row, it.h);
    x += it.w + GAP;
  }
  return sheets;
}

const DEFS = /<defs>[\s\S]*?<\/defs>/;
const STYLE = /<style>[\s\S]*?<\/style>/;

/**
 * One document for the whole sheet. Sprites with the same style sheet share it; an outfit with gradients has another one in
 * every sprite (the gradient follows the body), so its classes and ids get a name of their own.
 */
export function sheetSvg(sheet: Sheet<SheetItem>): string {
  const styles = new Map<string, string>();
  const rules: string[] = [];
  const parts = sheet.items.map((it, i) => {
    const text = STYLE.exec(it.svg)?.[0] ?? '';
    const own = (t: string): string => t.replaceAll('url(#', `url(#${name}-`).replaceAll(' id="g-', ` id="${name}-g-`);
    const key = (DEFS.exec(it.svg)?.[0] ?? '') + text; // the style alone names the gradients, the defs say where they lie
    let name = styles.get(key) ?? '';
    if (!name) {
      name = `v${styles.size}`;
      styles.set(key, name);
      rules.push(own(text).replace(/<\/?style>/g, '').replace(/\.([\w-]+)\{/g, `.${name} .$1{`));
    }
    const c = sheet.cells[i]!;
    return own(setRootAttrs(it.svg, { width: it.w, height: it.h }).replace(STYLE, '')).replace(/^[\s\S]*?<svg\b/, `<svg class="${name}" x="${c.x}" y="${c.y}"`);
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="${sheet.w}" height="${sheet.h}"><style>${rules.join('')}</style>${parts.join('')}</svg>`;
}
