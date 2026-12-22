// The skis: the inrun (three surfaces), the take-off, the landing, the run-out and the fall (snow or matting). All synthesised.
import {
  SR, add, bandpass, between, brown, buffer, edges, highpass, hit, logBetween, loopOf, lowpass, points, rand, reverb, samples, shape, unit, white, wobble,
  type Rand,
} from '../dsp';

/** what the inrun track is made of (sound and, later, looks; never the physics) */
export type InrunSurface = 'ice' | 'snow' | 'summer';
/** what the landing hill is covered with */
export type LandingSurface = 'snow' | 'matting';
export type Proposal = 'a' | 'b';

const LOOP = 5;

/** tiny filtered noise bursts scattered over the loop: grains of snow, buttons of a ceramic track, bristles of the matting */
export function grains(out: Float32Array, r: Rand, o: { rate: number; f: [number, number]; q: number; len: [number, number]; gain: [number, number]; wrap?: boolean; env?: (t: number) => number }): void {
  const seconds = out.length / SR;
  const count = Math.round(o.rate * seconds);
  for (let i = 0; i < count; i++) {
    const t = r() * seconds;
    const len = between(r, o.len[0], o.len[1]);
    const burst = shape(white(samples(len * 4), r), hit(0.0004, len));
    const g = between(r, o.gain[0], o.gain[1]) * (o.env ? o.env(t) : 1);
    if (g > 0.001) add(out, bandpass(burst, logBetween(r, o.f[0], o.f[1]), o.q), g, samples(t), o.wrap ?? true);
  }
}

/** a filtered-noise layer of a loop: `weight` is its share of the loudness */
const bed = (n: number, r: Rand, make: (x: Float32Array) => Float32Array, tone: (m: number, r: Rand) => Float32Array = white): Float32Array =>
  unit(make(tone(n, r)));

// ---- the inrun, at full speed; the player lowers pitch and brightness for a slower ride ----

export function inrunLoop(surface: InrunSurface, which: Proposal): Float32Array {
  const r = rand(surface === 'ice' ? 11 : surface === 'snow' ? 23 : 37);
  const b = which === 'b';
  const mix = (n: number, parts: [number, Float32Array][]): Float32Array => {
    const y = new Float32Array(n);
    for (const [g, p] of parts) add(y, p, g);
    return y;
  };
  if (surface === 'ice') {
    // A: a smooth, bright hiss in the ice track over a deep rumble. B: harder, with the two ringing tones of the track.
    const body = loopOf(LOOP, (n) =>
      mix(n, [
        [b ? 0.55 : 0.7, bed(n, r, (x) => lowpass(x, 160), brown)],
        [b ? 0.45 : 0.75, bed(n, r, (x) => bandpass(x, wobble(r, LOOP, 5, 2300, 3200), 0.8))],
        [b ? 0.2 : 0.3, bed(n, r, (x) => highpass(x, 5200))],
        [b ? 0.65 : 0.12, bed(n, r, (x) => bandpass(x, wobble(r, LOOP, 3, 880, 960), 14))],
        [b ? 0.45 : 0.05, bed(n, r, (x) => bandpass(x, wobble(r, LOOP, 3, 1680, 1790), 18))],
      ]),
    );
    const flutter = wobble(r, LOOP, 11, 0.82, 1.12);
    const y = shape(body, flutter);
    grains(y, r, { rate: b ? 26 : 10, f: [1500, 5000], q: 3, len: [0.002, 0.008], gain: [0.8, 3] });
    return y;
  }
  if (surface === 'snow') {
    // A: soft, dull hiss of a packed track. B: grainier, the snow creaks under the skis.
    const body = loopOf(LOOP, (n) =>
      mix(n, [
        [0.65, bed(n, r, (x) => lowpass(x, 210), brown)],
        [b ? 0.5 : 0.8, bed(n, r, (x) => lowpass(highpass(x, 350), wobble(r, LOOP, 6, 1300, 2100)))],
        [b ? 0.12 : 0.18, bed(n, r, (x) => bandpass(x, 3800, 0.7))],
      ]),
    );
    const y = shape(body, wobble(r, LOOP, 9, 0.85, 1.1));
    grains(y, r, { rate: b ? 210 : 70, f: [600, 3200], q: 1.6, len: [0.0015, 0.006], gain: b ? [0.5, 3.4] : [0.3, 1.6] });
    return y;
  }
  // summer: porcelain buttons wetted with water. A: even, wet hiss with a fine rattle. B: a harder rattle of the buttons.
  const body = loopOf(LOOP, (n) =>
    mix(n, [
      [0.5, bed(n, r, (x) => lowpass(x, 240), brown)],
      [b ? 0.35 : 0.8, bed(n, r, (x) => highpass(x, wobble(r, LOOP, 7, 2600, 3400)))],
      [0.3, bed(n, r, (x) => bandpass(x, 1500, 1.2))],
      [b ? 0.4 : 0.15, bed(n, r, (x) => bandpass(x, 2500, 9))],
    ]),
  );
  const y = shape(body, wobble(r, LOOP, 10, 0.88, 1.1));
  // the buttons pass by at an even pace
  const per = b ? 110 : 190;
  for (let i = 0; i < per * LOOP; i++) {
    const t = (i + between(r, -0.18, 0.18)) / per;
    const tick = shape(white(samples(0.012), r), hit(0.0003, b ? 0.0022 : 0.0012));
    add(y, bandpass(tick, between(r, 1900, b ? 2600 : 4200), b ? 5 : 2.5), between(r, 0.9, b ? 3.6 : 2), samples(t), true);
  }
  return y;
}

// ---- take-off ----

/** the push at the edge: the skis leave the track (a clack on a hard one) and the air takes over */
export function takeoffShot(surface: InrunSurface, which: Proposal): Float32Array {
  const r = rand(41 + (which === 'b' ? 1 : 0));
  const y = buffer(0.9);
  const hard = surface !== 'snow';
  const clack = (when: number, gain: number): void => {
    add(y, bandpass(shape(white(samples(0.08), r), hit(0.0005, hard ? 0.009 : 0.016)), hard ? 2100 : 900, 2.2), gain, samples(when));
    add(y, lowpass(shape(white(samples(0.1), r), hit(0.001, 0.022)), 320), gain * 1.4, samples(when));
  };
  if (which === 'a') {
    clack(0.02, 2.4);
    clack(0.034, 1.4);
  } else {
    // B: a short scrape of the push, then one softer knock
    add(y, bandpass(shape(white(samples(0.18), r), points([0, 0], [0.11, 1], [0.18, 0])), (t) => 900 + t * 5200, 1.1), 1.5, 0);
    clack(0.15, 1.8);
  }
  // the whoosh of leaving the ground
  const rush = shape(white(samples(0.8), r), points([0, 0], [0.16, 1], [0.35, 0.45], [0.8, 0]));
  add(y, bandpass(rush, points([0, 420], [0.18, 1700], [0.8, 600]), 1.1), which === 'a' ? 0.75 : 1, samples(0.05));
  return edges(y);
}

// ---- landing ----

export function landingShot(surface: LandingSurface, which: Proposal): Float32Array {
  const r = rand(53 + (surface === 'matting' ? 4 : 0) + (which === 'b' ? 1 : 0));
  const y = buffer(1.1);
  const b = which === 'b';
  const matting = surface === 'matting';
  // two skis a moment apart: a thump and a slap
  for (const [when, g] of [[0.01, 1], [b ? 0.085 : 0.032, 0.72]] as const) {
    add(y, lowpass(shape(white(samples(0.3), r), hit(0.002, b ? 0.075 : 0.045)), b ? 150 : 230), 5.5 * g, samples(when));
    add(y, bandpass(shape(white(samples(0.15), r), hit(0.0006, matting ? 0.012 : 0.022)), matting ? 2300 : 1150, matting ? 2.4 : 1), 1.9 * g, samples(when));
  }
  // the spray (snow) or the hiss of the wet bristles (matting)
  const spray = shape(white(samples(0.9), r), points([0, 0], [0.03, 1], [0.25, 0.45], [0.9, 0]));
  add(y, matting ? highpass(spray, 3000) : lowpass(highpass(spray, 500), points([0, 4800], [0.9, 1100])), matting ? 0.35 : 0.55, samples(0.03));
  grains(y, r, { rate: matting ? 240 : 130, f: matting ? [2200, 5200] : [700, 3200], q: matting ? 4 : 1.5, len: [0.001, 0.005], gain: [0.3, 1.6], wrap: false, env: points([0, 1], [0.1, 0.8], [0.8, 0], [1.1, 0]) });
  return edges(reverb(y, 0.07, 0.5));
}

// ---- run-out: gliding and braking; the player scales it with the speed ----

export function outrunLoop(surface: LandingSurface, which: Proposal): Float32Array {
  const r = rand(67 + (surface === 'matting' ? 4 : 0) + (which === 'b' ? 1 : 0));
  const b = which === 'b';
  const matting = surface === 'matting';
  const body = loopOf(LOOP, (n) => {
    const y = new Float32Array(n);
    add(y, bed(n, r, (x) => lowpass(x, 180), brown), 0.6);
    if (matting) {
      add(y, bed(n, r, (x) => highpass(x, 2600)), b ? 0.4 : 0.7);
      add(y, bed(n, r, (x) => bandpass(x, wobble(r, LOOP, 5, 1300, 1900), b ? 6 : 1.4)), b ? 0.55 : 0.35);
    } else {
      add(y, bed(n, r, (x) => lowpass(highpass(x, 420), wobble(r, LOOP, 4, 1700, b ? 4200 : 2800))), 0.85);
    }
    return y;
  });
  // B: the skis are set on edge in turns (the scraping swells and falls)
  const y = shape(body, wobble(r, LOOP, b ? 2.5 : 6, b ? 0.45 : 0.85, b ? 1.3 : 1.1));
  grains(y, r, { rate: matting ? 260 : 90, f: matting ? [2400, 5500] : [800, 3600], q: matting ? 4 : 1.4, len: [0.001, 0.006], gain: [0.3, matting ? 1.8 : 2.2] });
  return y;
}

// ---- fall ----

export function fallShot(surface: LandingSurface, which: Proposal): Float32Array {
  const r = rand(79 + (surface === 'matting' ? 4 : 0) + (which === 'b' ? 1 : 0));
  const y = buffer(2.6);
  const matting = surface === 'matting';
  // A: a few heavy hits further and further apart. B: one big hit, then a long slide.
  const hits: [number, number][] = which === 'a'
    ? [[0.01, 1], [0.24, 0.75], [0.52, 0.9], [0.95, 0.55], [1.45, 0.35]]
    : [[0.01, 1.2], [0.3, 0.55], [0.74, 0.3]];
  for (const [when, g] of hits) {
    const t = when + between(r, -0.02, 0.02) * (when > 0.1 ? 1 : 0);
    add(y, lowpass(shape(white(samples(0.35), r), hit(0.003, 0.065)), between(r, 130, 240)), 5.5 * g, samples(t));
    add(y, bandpass(shape(white(samples(0.2), r), hit(0.001, 0.035)), matting ? between(r, 1500, 2400) : between(r, 700, 1300), 1), 1.5 * g, samples(t));
    // a ski clatters against the slope
    const knock = shape(white(samples(0.09), r), hit(0.0004, 0.012));
    add(y, bandpass(knock, between(r, 1500, 2700), 7), 2.6 * g, samples(t + between(r, 0.03, 0.12)));
  }
  const slide = shape(white(samples(2.5), r), which === 'a' ? points([0, 0], [0.1, 0.7], [1, 0.5], [2.4, 0]) : points([0, 0], [0.15, 1], [1.5, 0.65], [2.5, 0]));
  add(y, matting ? highpass(slide, 2000) : lowpass(highpass(slide, 300), points([0, 3800], [2.5, 900])), matting ? 0.4 : 0.6, samples(0.05));
  grains(y, r, { rate: 150, f: matting ? [2000, 5000] : [600, 2800], q: 1.8, len: [0.0015, 0.007], gain: [0.3, 1.8], wrap: false, env: points([0, 1], [1.4, 0.6], [2.4, 0], [2.6, 0]) });
  return edges(reverb(y, 0.07, 0.6), 0.002, 0.15);
}
