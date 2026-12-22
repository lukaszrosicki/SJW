// Jumper HD: is the jumper visible against what is behind him? (render only, pure). For one frame the colours of the drawn
// jumper are compared, pixel by pixel, with the background under him, as a difference of perceived lightness (CIE L*,
// 0..100). The dark rim the sprites are drawn with is left out: what has to be seen is the filled body and skis. With the
// optional outline on, the ring around the jumper is judged too, and a clear ring saves a frame with weak colours.
import { hexRgb } from './common';

/** a pixel pair differs enough when |ΔL*| is at least this */
export const MIN_DL = 20;
/** a frame is weak when fewer than this share of the jumper's pixels differ enough */
export const MIN_SHARE = 0.5;
/** the outline saves a frame when at least this share of its ring differs enough */
export const MIN_RING_SHARE = 0.7;
/** the warning: more than this share of the flight frames are weak */
export const WARN_FRAMES = 0.5;
/** fewer flight frames than this give no verdict */
export const MIN_FRAMES = 10;
/** the sprites' own rim colour (art.ts PALETTE.K) */
export const RIM_COLOR = '#1b1622';
const RIM = hexRgb(RIM_COLOR);

const LINEAR = Array.from({ length: 256 }, (_, v) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});

/** CIE L* of an sRGB colour, 0..100 */
export function lightness(r: number, g: number, b: number): number {
  const y = 0.2126 * (LINEAR[r] as number) + 0.7152 * (LINEAR[g] as number) + 0.0722 * (LINEAR[b] as number);
  return y > 0.008856 ? 116 * Math.cbrt(y) - 16 : 903.3 * y;
}

export interface FrameContrast {
  /** share of the jumper's filled pixels that differ enough from the background */
  fill: number;
  /** the same for the outline ring, null without an outline */
  ring: number | null;
  weak: boolean;
}

const near = (d: ArrayLike<number>, i: number, c: readonly number[]): boolean =>
  Math.abs((d[i] as number) - (c[0] as number)) <= 6 && Math.abs((d[i + 1] as number) - (c[1] as number)) <= 6 && Math.abs((d[i + 2] as number) - (c[2] as number)) <= 6;

/**
 * `bg` and `jumper` are RGBA pixels of the same w x h area: the scene without the jumper, and the jumper alone on a
 * transparent ground (no outline). `outline` = ring width in px (0 = none) of colour `outlineColor`.
 * Returns null when the area holds no jumper pixel.
 */
export function frameContrast(bg: ArrayLike<number>, jumper: ArrayLike<number>, w: number, h: number, outline = 0, outlineColor = '#000000'): FrameContrast | null {
  const solid = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < w && y < h && (jumper[(y * w + x) * 4 + 3] as number) >= 128;
  const bgL = (i: number): number => lightness(bg[i] as number, bg[i + 1] as number, bg[i + 2] as number);
  const [or, og, ob] = hexRgb(outlineColor);
  const ringL = lightness(or, og, ob);
  let n = 0;
  let ok = 0;
  let ringN = 0;
  let ringOk = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (solid(x, y)) {
        if (near(jumper, i, RIM)) continue;
        n++;
        if (Math.abs(lightness(jumper[i] as number, jumper[i + 1] as number, jumper[i + 2] as number) - bgL(i)) >= MIN_DL) ok++;
      } else if (outline > 0) {
        let touches = false;
        for (let dy = -outline; dy <= outline && !touches; dy++) for (let dx = -outline; dx <= outline; dx++) {
          if (solid(x + dx, y + dy)) {
            touches = true;
            break;
          }
        }
        if (!touches) continue;
        ringN++;
        if (Math.abs(ringL - bgL(i)) >= MIN_DL) ringOk++;
      }
    }
  }
  if (!n) return null;
  const fill = ok / n;
  const ring = ringN ? ringOk / ringN : null;
  return { fill, ring, weak: fill < MIN_SHARE && !(ring !== null && ring >= MIN_RING_SHARE) };
}

export interface ContrastSummary {
  frames: number;
  weak: number;
  /** mean share of well-visible jumper pixels over the frames */
  fill: number;
  /** mean share of the outline ring that stands out, null without an outline */
  ring: number | null;
  /** null = too few frames for a verdict */
  warning: boolean | null;
}

/** collects the flight frames of one jump */
export class ContrastTracker {
  private frames = 0;
  private weak = 0;
  private fillSum = 0;
  private ringSum = 0;
  private ringFrames = 0;

  reset(): void {
    this.frames = 0;
    this.weak = 0;
    this.fillSum = 0;
    this.ringSum = 0;
    this.ringFrames = 0;
  }

  add(f: FrameContrast): void {
    this.frames++;
    if (f.weak) this.weak++;
    this.fillSum += f.fill;
    if (f.ring !== null) {
      this.ringSum += f.ring;
      this.ringFrames++;
    }
  }

  summary(): ContrastSummary {
    return {
      frames: this.frames,
      weak: this.weak,
      fill: this.frames ? this.fillSum / this.frames : 0,
      ring: this.ringFrames ? this.ringSum / this.ringFrames : null,
      warning: this.frames < MIN_FRAMES ? null : this.weak / this.frames > WARN_FRAMES,
    };
  }
}

const pct = (v: number): string => `${Math.round(v * 100)}%`;

/** the text of the badge in the test jump (Polish UI) */
export function contrastText(s: ContrastSummary, hasOutline: boolean): string {
  if (s.warning === null) return 'kontrast skoczka: zmierzę w locie';
  const detail = `za słabe klatki lotu: ${pct(s.weak / s.frames)} (${s.weak}/${s.frames}) · wyraźne piksele skoczka: ${pct(s.fill)}${s.ring === null ? '' : ` · kontur: ${pct(s.ring)}`}`;
  return s.warning
    ? `⚠ SŁABA WIDOCZNOŚĆ skoczka na tym tle\n${detail}\n${hasOutline ? 'zmień kolory stroju' : 'zmień kolory stroju albo włącz kontur'}`
    : `✓ skoczek widoczny w locie\n${detail}`;
}
