// Colour strings of the generator and of hand-drawn SVG files: parsing, writing, mixing. Pure.

export interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

/** the named colours an SVG export is likely to use; other names are left as they are */
const NAMED: Record<string, string> = {
  white: '#FFFFFF', black: '#000000', red: '#FF0000', lime: '#00FF00', green: '#008000', blue: '#0000FF', yellow: '#FFFF00',
  cyan: '#00FFFF', aqua: '#00FFFF', magenta: '#FF00FF', fuchsia: '#FF00FF', gray: '#808080', grey: '#808080', silver: '#C0C0C0',
  maroon: '#800000', olive: '#808000', navy: '#000080', purple: '#800080', teal: '#008080', orange: '#FFA500',
};

const byte = (v: number): number => Math.max(0, Math.min(255, Math.round(v)));

/** #rgb, #rgba, #rrggbb, #rrggbbaa, rgb(), rgba() or a basic name; null for anything else (none, url(), currentColor…) */
export function parseColour(text: string): Rgba | null {
  const s = text.trim();
  const named = NAMED[s.toLowerCase()];
  if (named) return parseColour(named);
  if (s.startsWith('#')) {
    const h = s.slice(1);
    if (!/^[0-9a-f]+$/i.test(h) || ![3, 4, 6, 8].includes(h.length)) return null;
    const full = h.length < 6 ? [...h].map((c) => c + c).join('') : h;
    const at = (i: number): number => parseInt(full.slice(i, i + 2), 16);
    return { r: at(0), g: at(2), b: at(4), a: full.length === 8 ? at(6) / 255 : 1 };
  }
  const m = /^rgba?\(\s*([^)]*)\)$/i.exec(s);
  if (!m) return null;
  const parts = m[1]!.split(/[\s,/]+/).filter(Boolean);
  if (parts.length < 3) return null;
  const num = (p: string, full: number): number => (p.endsWith('%') ? (parseFloat(p) / 100) * full : parseFloat(p));
  const [r, g, b] = [num(parts[0]!, 255), num(parts[1]!, 255), num(parts[2]!, 255)];
  const a = parts[3] === undefined ? 1 : num(parts[3], 1);
  return [r, g, b, a].every(Number.isFinite) ? { r: byte(r), g: byte(g), b: byte(b), a: Math.max(0, Math.min(1, a)) } : null;
}

/** '#RRGGBB', the key of a colour in the palettes (alpha is not part of it) */
export const hexOf = (c: { r: number; g: number; b: number }): string =>
  `#${[c.r, c.g, c.b].map((v) => byte(v).toString(16).padStart(2, '0')).join('').toUpperCase()}`;

/** a normalised '#RRGGBB' or null */
export function toHex(text: string): string | null {
  const c = parseColour(text);
  return c ? hexOf(c) : null;
}

/** `hex` with the alpha of the original */
export function withAlpha(hex: string, a: number): string {
  if (a >= 1) return hex;
  const c = parseColour(hex)!;
  return `rgba(${c.r},${c.g},${c.b},${Math.round(a * 1000) / 1000})`;
}
