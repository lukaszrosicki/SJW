// H1: field of view and scales of the pack renderer. Pure (no DOM): the panel and the renderer both read these rules.
//   FOV  = how much of the sim grid is visible (320x200, 280x175 or 240x150 grid px)
//   N    = screen scale of the jumper: one grid px = N x N buffer px
//   k    = art scale of the hill pictures (FRONT1@k4.png): the picture has k x k px per grid px; k must divide N
//   The presets are the 16:10 "base" FOV: N is chosen from it as before, and with the aspect "fill" the FOV then grows to the
//   window's shape at that same N (resolveView), so the jumper and the hill keep their size on screen.
export const FOVS = [
  { w: 320, h: 200 },
  { w: 280, h: 175 },
  { w: 240, h: 150 },
] as const;
export interface Fov {
  readonly w: number;
  readonly h: number;
}

export const fovOf = (w: number): Fov => FOVS.find((f) => f.w === w) ?? FOVS[0];

/** fill = the FOV grows to the window's shape at the same N; fixed = always the 16:10 preset (as before) */
export type AspectMode = 'fill' | 'fixed';
/** the widest and the narrowest shape a filled FOV may take */
export const ASPECT_MAX = 21 / 9;
export const ASPECT_MIN = 4 / 3;
/** the filled FOV width is a multiple of this (fewer rebakes while a window is dragged) */
export const FOV_STEP = 4;

const divisors = (n: number): number[] => {
  const out: number[] = [];
  for (let d = 1; d <= n; d++) if (n % d === 0) out.push(d);
  return out;
};

/** the largest N whose buffer fov·N fits the window */
export const nMax = (fov: Fov, winW: number, winH: number): number => Math.max(1, Math.floor(Math.min(winW / fov.w, winH / fov.h)));

/**
 * Allowed N: the divisors of nMax, so that the buffer is shown by the browser with a WHOLE number of CSS pixels per buffer pixel
 * (nMax / N) and fills the window as far as an integer scale allows. 1920x1200: FOV 240 -> 1 2 4 8, FOV 320 -> 1 2 3 6.
 */
export const nOptions = (fov: Fov, winW: number, winH: number): number[] => divisors(nMax(fov, winW, winH));

export interface ViewInput {
  /** the 16:10 preset the scale N is chosen from */
  base: Fov;
  /** the area the picture may fill, screen px (CSS px, or device px for a vector hill) */
  box: { w: number; h: number };
  /** the box N is counted in (as before the wide FOV: 1920x1200 or the vector bake limit); the fill is at most this high */
  nCap: { w: number; h: number };
  /** wanted N, null = the largest that fits */
  wantN: number | null;
  mode: AspectMode;
  /** width / height of the whole window (the box may be capped); missing = the box's own */
  aspect?: number;
  /** the painted canvas of the hill, grid px: the camera must never see past it */
  canvas?: { w: number; h: number };
}
export interface ResolvedView {
  fov: Fov;
  n: number;
  options: number[];
  /** screen px per buffer px (an integer: N divides nMax) */
  m: number;
}

/**
 * The FOV and N for a window. N is chosen from the base preset exactly as before (so the jumper keeps his size); with "fill"
 * the FOV then takes as many grid px as the box has at that scale, within ASPECT_MIN..ASPECT_MAX, never less than the base and
 * never more than the hill's canvas. 1920x1080 at base 320: N 5, FOV 384x216 (was 320x200 with bars at the sides).
 */
export function resolveView(v: ViewInput): ResolvedView {
  const nb = { w: Math.min(v.box.w, v.nCap.w), h: Math.min(v.box.h, v.nCap.h) };
  const options = nOptions(v.base, nb.w, nb.h);
  const n = pickN(v.wantN, options);
  const m = (options[options.length - 1] as number) / n;
  if (v.mode === 'fixed') return { fov: { w: v.base.w, h: v.base.h }, n, options, m };
  const g = n * m;
  // the fill may be as wide as 21:9 of the N box's height, but not higher than it
  const fb = { w: Math.min(v.box.w, Math.max(v.nCap.w, v.nCap.h * ASPECT_MAX)), h: Math.min(v.box.h, v.nCap.h) };
  let w = Math.floor(fb.w / g + 1e-9);
  let h = Math.floor(fb.h / g + 1e-9);
  // the window's own shape (when the box was capped, the picture still keeps the window's shape)
  const shape = Math.min(ASPECT_MAX, Math.max(ASPECT_MIN, v.aspect ?? v.box.w / v.box.h));
  // (a pixel of slack: the box of a window already has its shape, only rounded)
  if (w > h * shape + 1) w = Math.floor(h * shape + 1e-9);
  if (h > w / shape + 1) h = Math.floor(w / shape + 1e-9);
  if (v.canvas) {
    w = Math.min(w, Math.floor(v.canvas.w));
    h = Math.min(h, Math.floor(v.canvas.h));
  }
  w = Math.max(v.base.w, Math.floor(w / FOV_STEP) * FOV_STEP);
  h = Math.max(v.base.h, h);
  return { fov: { w, h }, n, options, m };
}

/** allowed art scales for a given N: its divisors (N 8 -> 1 2 4 8) */
export const kOptions = (n: number): number[] => divisors(n);

/** wanted N if it is allowed, else the largest allowed one */
export function pickN(wanted: number | null, options: readonly number[]): number {
  if (wanted !== null && options.includes(wanted)) return wanted;
  return options[options.length - 1] as number;
}

/** wanted k if it divides N, else the largest divisor of N below it */
export function pickK(wanted: number, n: number): number {
  const o = kOptions(n);
  let best = 1;
  for (const d of o) if (d <= wanted) best = d;
  return best;
}

/**
 * Which picture file to use for FRONT<n>/BACK<n> at art scale k: `…@k4.png` when it exists, else the 1x file (k = 1) with a note.
 * `available` = the scales found by assets/png/index.json.
 */
export function pickPicture(available: Readonly<Record<number, string>>, k: number, nScreen: number): { file: string; k: number; note: string | null } | null {
  const usable = Object.keys(available).map(Number).filter((a) => nScreen % a === 0).sort((a, b) => a - b);
  const want = available[k];
  if (usable.includes(k) && want) return { file: want, k, note: null };
  const one = available[1];
  if (usable.includes(1) && one) return { file: one, k: 1, note: k === 1 ? null : `brak pliku dla k = ${k}${nScreen % k ? ` (k nie dzieli N = ${nScreen})` : ''} - użyto k = 1` };
  const alt = usable.filter((a) => a <= k).pop() ?? usable[0];
  return alt === undefined ? null : { file: available[alt] as string, k: alt, note: `brak pliku dla k = ${k} - użyto k = ${alt}` };
}
