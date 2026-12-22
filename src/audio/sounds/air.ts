// The air: the wind of the hill (a calm and a windy loop the player cross-fades), the rush around the flying jumper,
// the precipitation, and the start signal.
import { SR, add, bandpass, brown, buffer, edges, highpass, hit, loopOf, lowpass, points, rand, reverb, samples, shape, unit, white, wobble, type Pcm } from '../dsp';
import { grains, type Proposal } from './snow';

const LOOP = 9;

/** one ear of the wind; the two ears get their own gusts */
function windEar(windy: boolean, which: Proposal, seed: number): Float32Array {
  const r = rand(seed);
  const b = which === 'b';
  const body = loopOf(
    LOOP,
    (n) => {
      const y = new Float32Array(n);
      if (!windy) {
        add(y, unit(lowpass(brown(n, r), wobble(r, LOOP, 0.4, 220, b ? 650 : 420))), 1);
        add(y, unit(bandpass(white(n, r), wobble(r, LOOP, 0.3, 500, 900), 0.7)), b ? 0.28 : 0.1);
      } else {
        add(y, unit(lowpass(brown(n, r), wobble(r, LOOP, 0.8, 350, 1000))), 0.8);
        add(y, unit(bandpass(white(n, r), wobble(r, LOOP, 0.9, 380, 1100), b ? 1.4 : 0.8)), 0.7);
        // B: the wind whistles around the tower
        add(y, shape(unit(bandpass(white(n, r), wobble(r, LOOP, 0.5, 780, 1150), 22)), wobble(r, LOOP, 0.6, 0, 1)), b ? 0.55 : 0.08);
      }
      return y;
    },
    1,
  );
  return shape(body, wobble(r, LOOP, windy ? 0.9 : 0.35, windy ? 0.35 : 0.65, windy ? 1.35 : 1.15));
}

export const windLoop = (windy: boolean, which: Proposal): Pcm => {
  const base = (windy ? 140 : 120) + (which === 'b' ? 5 : 0);
  return [windEar(windy, which, base), windEar(windy, which, base + 1)];
};

/** the air around the jumper in flight; the player scales it with the speed */
export function flightLoop(which: Proposal): Pcm {
  const L = 4;
  const ear = (seed: number): Float32Array => {
    const r = rand(seed);
    const b = which === 'b';
    const body = loopOf(L, (n) => {
      const y = new Float32Array(n);
      add(y, unit(lowpass(brown(n, r), 340)), b ? 0.55 : 0.9);
      add(y, unit(bandpass(white(n, r), wobble(r, L, 3, 650, 950), 0.7)), 0.7);
      add(y, unit(bandpass(white(n, r), wobble(r, L, 4, 2200, 3000), b ? 2.5 : 1)), b ? 0.5 : 0.18);
      return y;
    });
    // B: the suit flutters
    if (!b) return shape(body, wobble(r, L, 5, 0.85, 1.12));
    // about 18 flaps a second, a whole number of them per loop, their pace drifting
    const drift = wobble(r, L, 1.5, -2.5, 2.5);
    return shape(body, (t) => 0.78 + 0.32 * Math.sin((2 * Math.PI * 73 * t) / L + 2 * Math.PI * drift(t)));
  };
  const base = which === 'b' ? 163 : 161;
  return [ear(base), ear(base + 1)];
}

// ---- precipitation ----

/** falling snow is almost silent: A a soft, dull hush, B the same with the faint patter of flakes on the jacket */
export function snowfallLoop(which: Proposal): Pcm {
  const L = 6;
  const ear = (seed: number): Float32Array => {
    const r = rand(seed);
    const body = loopOf(L, (n) => {
      const y = new Float32Array(n);
      add(y, unit(lowpass(highpass(white(n, r), 900), wobble(r, L, 0.6, 2200, 3400))), 1);
      return y;
    });
    const y = shape(body, wobble(r, L, 0.7, 0.7, 1.15));
    if (which === 'b') grains(y, r, { rate: 55, f: [2500, 7000], q: 2, len: [0.0008, 0.003], gain: [0.6, 4] });
    return y;
  };
  return [ear(181), ear(182)];
}

/** A: a steady medium rain. B: bigger drops, closer by. */
export function rainLoop(which: Proposal): Pcm {
  const L = 6;
  const b = which === 'b';
  const ear = (seed: number): Float32Array => {
    const r = rand(seed);
    const body = loopOf(L, (n) => {
      const y = new Float32Array(n);
      add(y, unit(highpass(lowpass(white(n, r), 7500), 1200)), b ? 0.45 : 0.9);
      add(y, unit(lowpass(brown(n, r), 700)), 0.35);
      return y;
    });
    const y = shape(body, wobble(r, L, 0.8, 0.85, 1.12));
    grains(y, r, { rate: b ? 260 : 700, f: [1500, 6500], q: 2.5, len: [0.0008, 0.003], gain: [0.4, b ? 3 : 1.8] });
    // single drops on something hard: a short falling "plip"
    for (let i = 0; i < (b ? 90 : 25) * L; i++) {
      const f = 900 + r() * 2200;
      let phase = 0;
      const drop = shape(new Float32Array(samples(0.05)).map((_, k) => {
        phase += (f * (1 + 0.6 * Math.exp(-k / SR / 0.006))) / SR;
        return Math.sin(2 * Math.PI * phase);
      }), hit(0.001, b ? 0.01 : 0.006));
      add(y, drop, (b ? 0.55 : 0.35) * r() * r(), samples(r() * L), true);
    }
    return y;
  };
  return [ear(b ? 193 : 191), ear(b ? 194 : 192)];
}

// ---- start signal ----

/** a tone with a few overtones: [multiple of the base, loudness] */
export function tone(seconds: number, freq: number, partials: [number, number][], env: (t: number) => number): Float32Array {
  const y = buffer(seconds);
  for (let i = 0; i < y.length; i++) {
    const t = i / SR;
    let v = 0;
    for (const [m, g] of partials) v += g * Math.sin(2 * Math.PI * freq * m * t);
    y[i] = v * env(t);
  }
  return y;
}

/** the green light. A: three short beeps and a longer higher one. B: a soft two-note chime. */
export function signalShot(which: Proposal): Float32Array {
  if (which === 'a') {
    const y = buffer(1.35);
    const beep = (when: number, f: number, len: number): void =>
      add(y, tone(len, f, [[1, 1], [2, 0.12], [3, 0.05]], points([0, 0], [0.008, 1], [len - 0.03, 1], [len, 0])), 1, samples(when));
    for (let i = 0; i < 3; i++) beep(i * 0.28, 880, 0.11);
    beep(0.84, 1320, 0.42);
    return edges(y);
  }
  const y = buffer(1.6);
  for (const [when, f] of [[0, 659.3], [0.22, 987.8]] as const) {
    add(y, tone(1.3, f, [[1, 1], [2.01, 0.3], [3.02, 0.1]], hit(0.006, 0.28)), 1, samples(when));
  }
  return edges(reverb(y, 0.18, 0.9), 0.002, 0.2);
}
