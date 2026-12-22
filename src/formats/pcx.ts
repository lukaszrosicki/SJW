// SJ3 PCX palettes (SJ3PCX.PAS: 768 B at the end of the file, 6-bit VGA values).

export interface Pcx {
  width: number;
  height: number;
  /** palette indices, width*height */
  pixels: Uint8Array;
  /** 256 entries x RGB, 6-bit VGA values (0..63), as in SJ3 (byte shr 2) */
  palette: Uint8Array;
}

// SJ3: StandardiPaletti (SJ3PCX.PAS), copied to palette entries 216..255 by SiirraStandardiPaletti
const STANDARD_PALETTE: number[] = [
  53, 17, 53, 63, 0, 0, 43, 12, 43, 63, 0, 0,
  49, 45, 0, 34, 31, 0, 63, 0, 0, 56, 54, 54,
  63, 63, 21, 54, 52, 10, 42, 42, 42, 42, 20, 10,
  21, 21, 21, 57, 45, 38, 63, 0, 0, 63, 63, 32,
  40, 40, 41, 48, 48, 49, 55, 55, 56, 63, 63, 63,
  56, 13, 13, 13, 53, 13, 23, 23, 63, 63, 23, 23,
  63, 63, 63, 44, 44, 44, 0, 0, 0, 18, 13, 34,
  34, 13, 18, 20, 20, 20, 63, 57, 9, 9, 57, 63,
  23, 16, 43, 43, 16, 23, 26, 26, 26, 52, 47, 0,
  0, 47, 52, 51, 51, 51, 38, 38, 38, 63, 63, 63,
];

export interface PaletteOptions {
  /** hill's bkbright (percent), SavytaPaletti: round(v*bright/100), max 63, for entries 64..215 */
  bkbright: number;
}

/**
 * SJ3 palette assembly: 0..63 from FRONT, 64..215 from BACK (x bkbright/100),
 * 216..255 from the standard palette. Returns 256x RGB in 6-bit (0..63).
 */
export function composePalette(front: Pcx, back: Pcx, { bkbright }: PaletteOptions): Uint8Array {
  const pal = new Uint8Array(768);
  pal.set(front.palette.subarray(0, 64 * 3), 0);
  const r = bkbright / 100;
  for (let i = 64 * 3; i < 216 * 3; i++) {
    pal[i] = Math.min(63, Math.round((back.palette[i] as number) * r));
  }
  for (let i = 0; i < STANDARD_PALETTE.length && 216 * 3 + i < 768; i++) {
    pal[216 * 3 + i] = STANDARD_PALETTE[i] as number;
  }
  return pal;
}

/** 6-bit VGA component -> 8-bit (SJ3 SDL port: v*255/63 style scaling). */
export function vga8(v: number): number {
  return Math.round((v * 255) / 63);
}

/** 8-bit [r, g, b] of an entry of the standard palette (216..255, e.g. 238 / 239 = the landing zone lines) */
export function standardColor(index: number): [number, number, number] {
  const i = (index - 216) * 3;
  return [0, 1, 2].map((c) => vga8(STANDARD_PALETTE[i + c] ?? 0)) as [number, number, number];
}
