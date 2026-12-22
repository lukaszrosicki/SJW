// SJ3: LoadSuit / LoadSkis (SJ3PCX.PAS) — colours of the jumper's suit (palette 215..218) and skis (231).
// Palette entries are 6-bit VGA (0..63), 3 bytes per colour, like composePalette() returns them.
import { roundHalfAway } from '../sim';

/** SJ3: Suits[col] = (shade set, r, g, b) */
export const SUITS: readonly (readonly [number, number, number, number])[] = [
  [0, 53, 17, 53], // violet (default)
  [0, 55, 33, 11], // orange
  [0, 11, 48, 18], // green
  [0, 24, 28, 63], // blue
  [0, 63, 17, 17], // red
  [0, 33, 33, 33], // grey
  [1, 10, 10, 10], // black, fades up
  [0, 45, 17, 63], // purple
];

/** SJ3: Skis[col] = r, g, b */
export const SKIS: readonly (readonly [number, number, number])[] = [
  [63, 63, 32], // yellow (default)
  [60, 60, 60], // white
  [33, 60, 33], // green
  [63, 43, 43], // red
];

const SHADES: readonly (readonly number[])[] = [
  [1, 0.87, 0.75, 0.63],
  [1, 1.5, 2.0, 2.5],
];

/** Returns a copy of `palette` with the given suit and skis applied. */
export function applyOutfit(palette: Uint8Array, suit = 0, skis = 0): Uint8Array {
  const pal = palette.slice();
  const s = SUITS[suit] ?? (SUITS[0] as (typeof SUITS)[number]);
  const shades = SHADES[s[0]] as readonly number[];
  for (let t = 0; t < 4; t++) {
    for (let c = 0; c < 3; c++) {
      pal[(215 + t) * 3 + c] = Math.min(63, roundHalfAway((shades[t] as number) * (s[1 + c] as number)));
    }
  }
  const k = SKIS[skis] ?? (SKIS[0] as (typeof SKIS)[number]);
  for (let c = 0; c < 3; c++) pal[231 * 3 + c] = k[c] as number;
  return pal;
}
