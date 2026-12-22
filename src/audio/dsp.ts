// Small offline DSP kit for the generated sounds: every sound is computed into a Float32Array (mono or stereo) and Web Audio
// only plays it. Pure functions with their own seeded noise: no DOM, so the sounds are testable in Node.

/** sample rate of the generated sounds (Web Audio resamples them on playback) */
export const SR = 32000;

export type Rand = () => number;

/** mulberry32, 0..1 */
export function rand(seed: number): Rand {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const between = (r: Rand, a: number, b: number): number => a + (b - a) * r();
/** log-uniform: for frequencies */
export const logBetween = (r: Rand, a: number, b: number): number => a * Math.pow(b / a, r());

export const samples = (seconds: number): number => Math.round(seconds * SR);
export const buffer = (seconds: number): Float32Array => new Float32Array(samples(seconds));

export function white(n: number, r: Rand): Float32Array {
  const a = new Float32Array(n);
  for (let i = 0; i < n; i++) a[i] = r() * 2 - 1;
  return a;
}

/** noise falling 6 dB per octave (leaky integrator): wind, rumble */
export function brown(n: number, r: Rand): Float32Array {
  const a = new Float32Array(n);
  let v = 0;
  for (let i = 0; i < n; i++) {
    v = v * 0.996 + (r() * 2 - 1) * 0.09;
    a[i] = v;
  }
  return a;
}

export type FilterType = 'lowpass' | 'highpass' | 'bandpass';
/** a number, or a value that changes with time (seconds) */
export type Curve = number | ((t: number) => number);
export const at = (c: Curve, t: number): number => (typeof c === 'number' ? c : c(t));

/** RBJ biquad over a copy of `x`; the band-pass has gain 1 at its centre. A moving frequency is re-read every 32 samples. */
export function filter(x: Float32Array, type: FilterType, freq: Curve, q: Curve = 0.707): Float32Array {
  const y = new Float32Array(x.length);
  const moving = typeof freq === 'function' || typeof q === 'function';
  let b0 = 0, b1 = 0, b2 = 0, a1 = 0, a2 = 0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    if (i === 0 || (moving && (i & 31) === 0)) {
      const f = Math.min(SR * 0.45, Math.max(10, at(freq, i / SR)));
      const w = (2 * Math.PI * f) / SR;
      const cos = Math.cos(w);
      const alpha = Math.sin(w) / (2 * Math.max(0.05, at(q, i / SR)));
      const a0 = 1 + alpha;
      if (type === 'lowpass') {
        b0 = (1 - cos) / 2 / a0;
        b1 = (1 - cos) / a0;
        b2 = b0;
      } else if (type === 'highpass') {
        b0 = (1 + cos) / 2 / a0;
        b1 = -(1 + cos) / a0;
        b2 = b0;
      } else {
        b0 = alpha / a0;
        b1 = 0;
        b2 = -alpha / a0;
      }
      a1 = (-2 * cos) / a0;
      a2 = (1 - alpha) / a0;
    }
    const v = x[i]!;
    const o = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = v;
    y2 = y1;
    y1 = o;
    y[i] = o;
  }
  return y;
}

export const lowpass = (x: Float32Array, f: Curve, q?: Curve): Float32Array => filter(x, 'lowpass', f, q);
export const highpass = (x: Float32Array, f: Curve, q?: Curve): Float32Array => filter(x, 'highpass', f, q);
export const bandpass = (x: Float32Array, f: Curve, q?: Curve): Float32Array => filter(x, 'bandpass', f, q);

/** adds `src` to `dst` from sample `from`; `wrap` = what runs past the end comes back at the start (seamless loops) */
export function add(dst: Float32Array, src: Float32Array, gain: Curve = 1, from = 0, wrap = false): void {
  const n = dst.length;
  for (let i = 0; i < src.length; i++) {
    let j = from + i;
    if (j >= n) {
      if (!wrap) break;
      j %= n;
    }
    if (j >= 0) dst[j] = dst[j]! + src[i]! * at(gain, j / SR);
  }
}

export function shape(x: Float32Array, gain: (t: number) => number): Float32Array {
  const y = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) y[i] = x[i]! * gain(i / SR);
  return y;
}

export function peakOf(x: Float32Array): number {
  let p = 0;
  for (let i = 0; i < x.length; i++) p = Math.max(p, Math.abs(x[i]!));
  return p;
}

export function rmsOf(x: Float32Array): number {
  let s = 0;
  for (let i = 0; i < x.length; i++) s += x[i]! * x[i]!;
  return x.length ? Math.sqrt(s / x.length) : 0;
}

/** scales to an RMS of 1 (for mixing parts by ear: a part's weight is then its share of the loudness) */
export function unit(x: Float32Array): Float32Array {
  const r = rmsOf(x);
  return r > 0 ? shape(x, () => 1 / r) : x;
}

/** short attack, exponential fall (time constant `decay` seconds) */
export const hit = (attack: number, decay: number) => (t: number): number => (t < attack ? t / attack : Math.exp(-(t - attack) / decay));

/** linear envelope through (time, value) points; flat before the first and after the last */
export function points(...p: [number, number][]): (t: number) => number {
  return (t) => {
    if (t <= p[0]![0]) return p[0]![1];
    for (let i = 1; i < p.length; i++) {
      const [t1, v1] = p[i]!;
      if (t <= t1) {
        const [t0, v0] = p[i - 1]!;
        return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0);
      }
    }
    return p[p.length - 1]![1];
  };
}

/**
 * A smooth random value between `lo` and `hi` that repeats exactly every `period` seconds (sines with whole numbers of cycles),
 * so a loop modulated by it has no seam. `speed` = the fastest change, about that many swings per second.
 */
export function wobble(r: Rand, period: number, speed: number, lo: number, hi: number): (t: number) => number {
  const top = Math.max(1, Math.round(speed * period));
  const parts = Array.from({ length: 5 }, () => ({ k: 1 + Math.floor(r() * top), ph: r() * 2 * Math.PI, a: 0.4 + r() * 0.6 }));
  const sum = parts.reduce((s, p) => s + p.a, 0);
  return (t) => {
    let v = 0;
    for (const p of parts) v += p.a * Math.sin((2 * Math.PI * p.k * t) / period + p.ph);
    // the sum of five sines rarely gets near ±sum: widen it, then clip
    const u = Math.max(-1, Math.min(1, (v / sum) * 1.6));
    return lo + ((u + 1) / 2) * (hi - lo);
  };
}

/** makes a seamless loop of `n` samples from a longer take: what comes after `n` fades out over the fading-in start */
export function seamless(take: Float32Array, n: number): Float32Array {
  const fade = take.length - n;
  const y = take.slice(0, n);
  for (let i = 0; i < fade && i < n; i++) {
    const u = (i / fade) * (Math.PI / 2);
    y[i] = take[i]! * Math.sin(u) + take[n + i]! * Math.cos(u);
  }
  return y;
}

/** a loop made by `take`, which renders `seconds + fade` */
export const loopOf = (seconds: number, take: (n: number) => Float32Array, fade = 0.35): Float32Array =>
  seamless(take(samples(seconds + fade)), samples(seconds));

/** applies filters to a loop as it will be heard: run in from the loop's own end, so the seam has no cold start */
export function cyclic(x: Float32Array, make: (y: Float32Array) => Float32Array, lead = 0.2): Float32Array {
  const k = Math.min(x.length, samples(lead));
  const y = new Float32Array(x.length + k);
  y.set(x.subarray(x.length - k), 0);
  y.set(x, k);
  return make(y).slice(k);
}

/** Schroeder reverb (four combs, two all-passes): the open air of a stadium. `wet` 0..1, `size` ≈ tail in seconds. */
export function reverb(x: Float32Array, wet: number, size = 1.2, tail = 0, wrap = false): Float32Array {
  const n = x.length + samples(tail);
  const combs = [0.0297, 0.0371, 0.0411, 0.0437].map((d) => {
    const len = samples(d * 1.7);
    return { line: new Float32Array(len), i: 0, g: Math.pow(0.001, len / SR / size), low: 0 };
  });
  const passes = [0.0097, 0.0031].map((d) => ({ line: new Float32Array(samples(d)), i: 0 }));
  const out = new Float32Array(n);
  // wrapped: one silent lap first fills the lines with the tail of the loop's end
  const laps = wrap ? 2 : 1;
  for (let lap = 0; lap < laps; lap++) {
    for (let k = 0; k < n; k++) {
      const v = k < x.length ? x[k]! : 0;
      let s = 0;
      for (const c of combs) {
        const o = c.line[c.i]!;
        c.low += (o - c.low) * 0.45; // the air eats the highs
        c.line[c.i] = v + c.low * c.g;
        c.i = (c.i + 1) % c.line.length;
        s += o;
      }
      s *= 0.25;
      for (const p of passes) {
        const o = p.line[p.i]!;
        const u = s + o * 0.5;
        p.line[p.i] = u;
        p.i = (p.i + 1) % p.line.length;
        s = o - u * 0.5;
      }
      if (lap === laps - 1) out[k] = v * (1 - wet) + s * wet;
    }
  }
  return out;
}

/** the channels of a generated sound: one (mono) or two */
export type Pcm = Float32Array[];

/**
 * Sets the loudness: both channels together get the RMS `target`, but no sample goes over `ceiling` (soft knee above 80%
 * of it), so a sound with sharp hits ends up quieter than asked rather than distorted.
 */
export function level(pcm: Pcm, target: number, ceiling = 0.89): Pcm {
  const all = Math.sqrt(pcm.reduce((s, c) => s + rmsOf(c) ** 2, 0) / pcm.length);
  if (all === 0) return pcm;
  const peak = Math.max(...pcm.map(peakOf));
  // the knee may take at most 6 dB off the highest sample
  const g = Math.min(target / all, (ceiling * 2) / peak);
  const knee = ceiling * 0.8;
  const room = ceiling - knee;
  return pcm.map((c) => {
    const y = new Float32Array(c.length);
    for (let i = 0; i < c.length; i++) {
      const v = c[i]! * g;
      const a = Math.abs(v);
      y[i] = a <= knee ? v : Math.sign(v) * (knee + room * Math.tanh((a - knee) / room));
    }
    return y;
  });
}

/** one-shots: no click at either end */
export function edges(x: Float32Array, fadeIn = 0.002, fadeOut = 0.03): Float32Array {
  const a = samples(fadeIn);
  const b = samples(fadeOut);
  for (let i = 0; i < a && i < x.length; i++) x[i] = x[i]! * (i / a);
  for (let i = 0; i < b && i < x.length; i++) x[x.length - 1 - i] = x[x.length - 1 - i]! * (i / b);
  return x;
}
