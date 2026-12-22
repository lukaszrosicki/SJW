// Deterministic math helpers (docs/01 §0, §6, §11).

/** SJ3HELP: round — half away from zero (not banker's rounding, not Math.round). */
export function roundHalfAway(x: number): number {
  return x < 0 ? -Math.floor(-x + 0.5) : Math.floor(x + 0.5);
}

/** SJ3HELP: nsqrt(x) = sign(x) * sqrt(|x|) */
export function nsqrt(x: number): number {
  return x < 0 ? -Math.sqrt(-x) : Math.sqrt(x);
}

// cos LUT with 0.1 degree resolution, built with + - * / only (IEEE-exact on every JS engine,
// unlike Math.cos). Taylor series on the first quadrant, mirrored.
const STEPS_PER_DEG = 10;
const PI = 3.141592653589793;

function taylorCos(rad: number): number {
  const x2 = rad * rad;
  let term = 1;
  let sum = 1;
  for (let n = 1; n <= 14; n++) {
    term = (-term * x2) / ((2 * n - 1) * (2 * n));
    sum += term;
  }
  // trim ulp noise so that e.g. cos(60) = 0.5 exactly
  return Math.round(sum * 1e12) / 1e12;
}

const QUARTER = 90 * STEPS_PER_DEG;
const LUT = ((): Float64Array => {
  const t = new Float64Array(QUARTER + 1);
  for (let i = 0; i <= QUARTER; i++) t[i] = taylorCos((i / STEPS_PER_DEG) * (PI / 180));
  t[0] = 1;
  t[QUARTER] = 0;
  return t;
})();

/** cos of an angle in degrees, snapped to 0.1 degree. Deterministic. */
export function cosDeg(deg: number): number {
  let i = Math.round(deg * STEPS_PER_DEG) % (360 * STEPS_PER_DEG);
  if (i < 0) i += 360 * STEPS_PER_DEG;
  const half = 180 * STEPS_PER_DEG;
  if (i > half) i = 2 * half - i; // cos(360 - a) = cos(a)
  if (i <= QUARTER) return LUT[i] as number;
  return -(LUT[half - i] as number); // cos(180 - a) = -cos(a)
}
