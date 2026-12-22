// SPDX-License-Identifier: GPL-3.0-or-later
// The standard textures of the jump's substructure (docs/20_STYL.md §10) and the "look" of a jump: a colour and a texture for
// each of its parts, all taken from the palette. A texture is a small tile repeated over the part (vector.substructure.textures);
// tiles lie level and do not bend with the slope. Pure and deterministic.
import type { SubPart } from '../hill2/substructure';
import { SUB_PARTS } from '../hill2/substructure';
import type { VectorRecipe } from '../recipe';

export const TEXTURES = [
  { id: 'concrete', label: 'beton', ramp: 'concrete', w: 32, h: 24 },
  { id: 'planks', label: 'deski', ramp: 'wood', w: 32, h: 24 },
  { id: 'sheet', label: 'blacha', ramp: 'steel', w: 24, h: 24 },
  { id: 'truss', label: 'kratownica stalowa', ramp: 'steel', w: 24, h: 24 },
  { id: 'stone', label: 'kamień', ramp: 'rock', w: 36, h: 24 },
] as const;

export type TextureId = (typeof TEXTURES)[number]['id'];

export interface HillLook {
  /** the main colour of a part as a palette tone "ramp.index" */
  colours?: Partial<Record<SubPart, string>>;
  textures?: Partial<Record<SubPart, TextureId>>;
}

export type Ramps = Record<string, readonly string[]>;

/** a tone "ramp.index" of the palette; undefined when the palette has no such tone */
export const toneOf = (ramps: Ramps, ref: string): string | undefined => {
  const [name, i] = ref.split('.');
  return ramps[name!]?.[Number(i)];
};

const rect = (x: number, y: number, w: number, h: number, fill: string): string => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;

/** one tile: the joints and the light edges over the part's own colour. They are see-through, so a joint is only a darker and an edge only a lighter shade of that colour */
export function textureSvg(kind: TextureId, ramp: readonly string[]): string {
  const t = TEXTURES.find((x) => x.id === kind)!;
  const { w, h } = t;
  const dark = ramp[0]!;
  const mid = ramp[Math.floor((ramp.length - 1) / 2)]!;
  const light = ramp[ramp.length - 1]!;
  let body = '';
  if (kind === 'concrete') {
    // slabs with a joint and two tie holes
    body = rect(0, h - 1, w, 1, dark) + rect(w - 1, 0, 1, h, dark) + rect(0, 0, w - 1, 1, light) + rect(5, 6, 2, 2, dark) + rect(w - 8, h - 8, 2, 2, dark);
  } else if (kind === 'planks') {
    for (let y = 0; y < h; y += 6) body += rect(0, y, w, 1, light) + rect(0, y + 5, w, 1, dark) + rect((y * 5 + 7) % w, y + 1, 1, 4, dark);
  } else if (kind === 'sheet') {
    // standing seams
    for (let x = 0; x < w; x += 8) body += rect(x, 0, 1, h, light) + rect(x + 1, 0, 2, h, mid) + rect(x + 6, 0, 1, h, dark);
  } else if (kind === 'truss') {
    body = rect(0, 0, w, 2, light) + `<path d="M0 2L${w} ${h}M${w} 2L0 ${h}" stroke="${mid}" stroke-width="2" fill="none"/>` + rect(0, 0, 2, h, light);
  } else {
    // coursed stone: two rows, the joints of one in the middle of the other
    for (let row = 0; row < 2; row++) {
      const y = row * (h / 2);
      const shift = row * (w / 4);
      body += rect(0, y, w, 1, dark);
      for (const x of [shift, shift + w / 2]) body += rect(x, y, 1, h / 2, dark) + rect(x + 2, y + 2, 5, 1, light);
    }
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><g opacity="0.3">${body}</g></svg>`;
}

/**
 * Puts a look on a hill's recipe and gives the texts of the tile files (`<hill>-tex-<part>.svg`). Parts the look does not name
 * go back to the generator's own colour; the user's own substructure file stays.
 */
export function applyLook(r: VectorRecipe, look: HillLook, ramps: Ramps, hill: string): Record<string, string> {
  const texts: Record<string, string> = {};
  const colours: Partial<Record<SubPart, string>> = {};
  const textures: NonNullable<VectorRecipe['substructure']>['textures'] = {};
  for (const { id } of SUB_PARTS) {
    const colour = look.colours?.[id] && toneOf(ramps, look.colours[id]!);
    if (colour) colours[id] = colour;
    const t = TEXTURES.find((x) => x.id === look.textures?.[id]);
    const ramp = t && (ramps[t.ramp] ?? ramps.rock);
    if (!t || !ramp) continue;
    const file = `${hill}-tex-${id}.svg`;
    texts[file] = textureSvg(t.id, ramp);
    textures[id] = { file, w: t.w, h: t.h };
  }
  const own = r.substructure?.file;
  const next = {
    ...(Object.keys(colours).length ? { colours } : {}),
    ...(Object.keys(textures).length ? { textures } : {}),
    ...(own ? { file: own } : {}),
  };
  if (Object.keys(next).length) r.substructure = next;
  else delete r.substructure;
  return texts;
}
