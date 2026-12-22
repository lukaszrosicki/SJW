// SPDX-License-Identifier: GPL-3.0-or-later
// The approved variants of a style (docs/20_STYL.md §8): for every kind of layer, and for the colours of the jump, a list of
// looks the user approved. A hill takes the ones it names; the others are picked by its seed. Pure and deterministic.

export const VARIANT_KINDS = [
  { id: 'sky', label: 'Niebo i chmury' },
  { id: 'mountains', label: 'Góry' },
  { id: 'hills', label: 'Pagórki i jeziora' },
  { id: 'slopes', label: 'Zbocza' },
  { id: 'arena', label: 'Za skocznią' },
  { id: 'look', label: 'Skocznia: kolory i faktury' },
] as const;

export type VariantKind = (typeof VARIANT_KINDS)[number]['id'];

export interface Variant {
  id: string;
  name: string;
  /** what the kind's tool takes: a generator's project, the arena's sprites, a hill look */
  data: unknown;
  /** a small picture of it (data URL), made when it was approved */
  thumb?: string;
  /** the test hill it was approved on and the hash of the files it drew there: a different hash later = it looks different */
  hill?: string;
  hash?: string;
}

export type Variants = Partial<Record<VariantKind, Variant[]>>;
export type Choice = Partial<Record<VariantKind, string>>;

/** FNV-1a: the seed of one kind's draw */
const hash = (text: string): number => [...text].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0, 0x811c9dc5);

/** one number 0 ≤ x < 1 of a seed (mulberry32) */
function draw(seed: number): number {
  const a = (seed + 0x6d2b79f5) >>> 0;
  let t = Math.imul(a ^ (a >>> 15), a | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/**
 * The variant of every kind that has any: the wanted one when the style still has it, else one drawn by the hill's seed
 * (each kind on its own, so approving a new sky does not move the slopes). `salt` gives another combination of the same seed.
 */
export function chooseVariants(variants: Variants | undefined, seed: number, wanted: Choice = {}, salt = 0): Choice {
  const out: Choice = {};
  for (const { id } of VARIANT_KINDS) {
    const list = variants?.[id];
    if (!list?.length) continue;
    const own = list.find((v) => v.id === wanted[id]);
    out[id] = own ? own.id : list[Math.floor(draw((seed ^ hash(id) ^ Math.imul(salt, 0x9e3779b1)) >>> 0) * list.length)]!.id;
  }
  return out;
}

export const variantOf = (variants: Variants | undefined, kind: VariantKind, choice: Choice | undefined): Variant | undefined =>
  variants?.[kind]?.find((v) => v.id === choice?.[kind]);

/** a free id for a new variant of a kind */
export function newVariantId(variants: Variants | undefined, kind: VariantKind): string {
  let n = 1;
  while (variants?.[kind]?.some((v) => v.id === `${kind}-${n}`)) n++;
  return `${kind}-${n}`;
}

/** the variants of a style together with those of other styles; a foreign one is `<style>/<id>` and carries its style's name */
export function poolVariants(own: Variants | undefined, others: readonly { id: string; name: string; variants?: Variants }[]): Variants {
  const pool: Variants = {};
  for (const { id: kind } of VARIANT_KINDS) {
    const list = [...(own?.[kind] ?? []), ...others.flatMap((s) => (s.variants?.[kind] ?? []).map((v) => ({ ...v, id: `${s.id}/${v.id}`, name: `${s.name}: ${v.name}` })))];
    if (list.length) pool[kind] = list;
  }
  return pool;
}

/** like chooseVariants, and a hill may also name a variant of another style; the draw stays among the style's own */
export function chooseFromPool(own: Variants | undefined, pool: Variants, seed: number, wanted: Choice = {}, salt = 0): Choice {
  const out = chooseVariants(own, seed, wanted, salt);
  for (const { id } of VARIANT_KINDS) {
    const named = pool[id]?.find((v) => v.id === wanted[id]);
    if (named) out[id] = named.id;
  }
  return out;
}
