// The substructure of the hill: what carries the inrun and the landing hill (beam, wall under the take-off, pillars and braces,
// the dark band under the landing hill). The recipe can give each part its own colour and a repeated SVG texture, or replace
// the whole of it with the user's SVG file. Pure data, no DOM.
import { hexOf, parseColour, toHex } from '../light/colour';
import type { HillTones, Tones3 } from './palette';

export type SubPart = 'beam' | 'wall' | 'supports' | 'foundation';

export const SUB_PARTS: readonly { id: SubPart; label: string; tones: keyof HillTones }[] = [
  { id: 'beam', label: 'belka najazdu', tones: 'structure' },
  { id: 'wall', label: 'ściana przy progu i słup', tones: 'concrete' },
  { id: 'supports', label: 'filary i kratownica', tones: 'steel' },
  { id: 'foundation', label: 'pas pod zeskokiem', tones: 'structure' },
];

/** the roles of the shapes the user's file replaces (the editor's template is made of them) */
export const SUBSTRUCTURE_ROLES: readonly string[] = ['support', 'brace', 'support-foot', 'inrun-beam', 'inrun-wall', 'foundation'];

/** a repeated SVG tile: its file and the size of one tile, layer px */
export interface SubTexture {
  file: string;
  w: number;
  h: number;
}

export interface Substructure {
  /** the main colour of a part; its lit and dark tones follow it */
  colours?: Partial<Record<SubPart, string>>;
  textures?: Partial<Record<SubPart, SubTexture>>;
  /** the user's SVG in place of the whole substructure, over the whole hill layer */
  file?: string;
}

const size = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.max(2, Math.min(512, v))) : d);

/** stored settings, cleaned; undefined when nothing is left. `isFile` is the check of an SVG file name */
export function normalizeSubstructure(raw: Substructure | undefined, isFile: (f: string) => boolean): Substructure | undefined {
  const colours: Partial<Record<SubPart, string>> = {};
  const textures: Partial<Record<SubPart, SubTexture>> = {};
  for (const { id } of SUB_PARTS) {
    const c = raw?.colours?.[id];
    const hex = typeof c === 'string' ? toHex(c) : null;
    if (hex) colours[id] = hex;
    const t = raw?.textures?.[id];
    // whole px: the tiles then meet on whole screen pixels and leave no seams
    if (t && typeof t.file === 'string' && isFile(t.file)) textures[id] = { file: t.file, w: size(t.w, 24), h: size(t.h, 24) };
  }
  const file = typeof raw?.file === 'string' && isFile(raw.file) ? raw.file : undefined;
  const out: Substructure = {
    ...(Object.keys(colours).length ? { colours } : {}),
    ...(Object.keys(textures).length ? { textures } : {}),
    ...(file ? { file } : {}),
  };
  return Object.keys(out).length ? out : undefined;
}

export const substructureFiles = (s: Substructure | undefined): string[] => [
  ...(s?.file ? [s.file] : []),
  ...Object.values(s?.textures ?? {}).map((t) => t.file),
];

/** the three tones around a new main colour, as far from it as the default tones are from theirs */
function tonesAround(d: Tones3, main: string): Tones3 {
  const base = parseColour(main)!;
  const face = parseColour(d.face)!;
  const move = (tone: string): string => {
    const t = parseColour(tone)!;
    const c = (v: number): number => Math.max(0, Math.min(255, v));
    return hexOf({ r: c(base.r + t.r - face.r), g: c(base.g + t.g - face.g), b: c(base.b + t.b - face.b) });
  };
  return { face: main, lit: move(d.lit), dark: move(d.dark) };
}

/** the tones of one part; without a colour of its own the theme's */
export function partTones(t: HillTones, s: Substructure | undefined, part: SubPart): Tones3 {
  const d = t[SUB_PARTS.find((p) => p.id === part)!.tones] as Tones3;
  const own = s?.colours?.[part];
  return own ? tonesAround(d, own) : d;
}
