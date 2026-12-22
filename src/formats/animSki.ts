// SJ3: LoadAnim (SJ3GRAPH.PAS) — sprites from ANIM.SKI.
// Format: repeated [w][h][w*h pixel bytes][pivotX][pivotY], terminated by w=255,h=255.

export interface Sprite {
  w: number;
  h: number;
  /** palette indices, row-major, 0 = transparent */
  pixels: Uint8Array;
  pivotX: number;
  pivotY: number;
}

/** Returns a 1-based array (index 0 = undefined), same numbering as `Anim[]` in SJ3. */
export function loadAnimSki(data: Uint8Array): (Sprite | undefined)[] {
  const anim: (Sprite | undefined)[] = [undefined];
  let pos = 0;
  const next = (): number => {
    const b = data[pos++];
    if (b === undefined) throw new Error('ANIM.SKI: unexpected end of data');
    return b;
  };
  let x = next();
  let y = next();
  do {
    const pixels = new Uint8Array(x * y);
    for (let i = 0; i < x * y; i++) {
      const b = next();
      pixels[i] = b === 9 ? 15 : b; // SJ3: 9 -> 15 (ski center point)
    }
    anim.push({ w: x, h: y, pixels, pivotX: next(), pivotY: next() });
    x = next();
    y = next();

    if (anim.length - 1 === 83) {
      // SJ3: skis 72..83 get vertically flipped copies as 84..95
      for (let t = 72; t <= 83; t++) {
        const s = anim[t] as Sprite;
        const flipped = new Uint8Array(s.w * s.h);
        for (let yy = 0; yy < s.h; yy++) {
          for (let xx = 0; xx < s.w; xx++) {
            flipped[yy * s.w + xx] = s.pixels[(s.h - yy - 1) * s.w + xx] as number;
          }
        }
        anim.push({ w: s.w, h: s.h, pixels: flipped, pivotX: s.pivotX, pivotY: s.h - 1 - s.pivotY });
      }
    }
  } while (!(x === 255 && y === 255));
  return anim;
}
