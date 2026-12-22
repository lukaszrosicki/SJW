// The stands. People are synthesised one by one: a voice is a buzzing source pushed through the resonances of a vowel, a clap
// is a very short filtered burst; many of them with their own pitch, timing and place add up to a crowd. B proposals bring
// cowbells and horns, as at a ski jumping hill.
import {
  SR, add, bandpass, between, brown, cyclic, edges, highpass, hit, logBetween, loopOf, lowpass, points, rand, reverb, samples, shape, unit, white, wobble,
  type Pcm, type Rand,
} from '../dsp';
import type { Proposal } from './snow';

/** how many people are in the stands (one setting for the sound and, later, for the drawing of the crowd) */
export type Attendance = 'empty' | 'few' | 'full';
/** the stands that make a sound */
export type Stands = Exclude<Attendance, 'empty'>;
/** how the stands take a jump */
export type Reaction = 'weak' | 'good' | 'great' | 'record' | 'fall';

type Vowel = 'a' | 'e' | 'o' | 'u' | 'i';
/** resonances of the vowels, Hz */
const FORMANTS: Record<Vowel, [number, number, number]> = {
  a: [780, 1220, 2600],
  e: [520, 1750, 2500],
  o: [470, 880, 2450],
  u: [340, 720, 2350],
  i: [320, 2150, 2900],
};
/** three sizes of head, so the vowels do not all ring at the same places */
const HEADS = [0.9, 1, 1.15];

interface Voice {
  vowel: Vowel;
  head: number;
  start: number;
  dur: number;
  /** pitch, Hz, over the voice's own time */
  pitch: (t: number) => number;
  gain: number;
  attack: number;
  release: number;
  /** 0..1, noise in the voice (breath, shouting) */
  breath: number;
  /** −1 left … 1 right */
  pan: number;
}

/** a stereo canvas the people are put on */
class Choir {
  private readonly groups = new Map<string, { vowel: Vowel; head: number; src: Float32Array[] }>();
  /** claps, bells, horns: no vowel filter */
  readonly direct: [Float32Array, Float32Array];
  readonly n: number;

  constructor(
    seconds: number,
    private readonly r: Rand,
    private readonly wrap = false,
  ) {
    this.n = samples(seconds);
    this.direct = [new Float32Array(this.n), new Float32Array(this.n)];
  }

  private group(v: Voice): Float32Array[] {
    const key = `${v.vowel}${v.head}`;
    let g = this.groups.get(key);
    if (!g) {
      g = { vowel: v.vowel, head: v.head, src: [new Float32Array(this.n), new Float32Array(this.n)] };
      this.groups.set(key, g);
    }
    return g.src;
  }

  voice(v: Voice): void {
    const [l, right] = this.group(v) as [Float32Array, Float32Array];
    const gl = v.gain * Math.sqrt((1 - v.pan) / 2);
    const gr = v.gain * Math.sqrt((1 + v.pan) / 2);
    const len = samples(v.dur);
    const from = samples(v.start);
    const vib = between(this.r, 4, 7);
    const vibDepth = between(this.r, 0.008, 0.03);
    const att = Math.max(1, samples(Math.min(v.attack, v.dur * 0.45)));
    const rel = Math.max(1, samples(Math.min(v.release, v.dur * 0.55)));
    let phase = this.r();
    let f = v.pitch(0);
    let jitter = 0;
    for (let i = 0; i < len; i++) {
      let j = from + i;
      if (j >= this.n) {
        if (!this.wrap) break;
        j %= this.n;
      }
      if ((i & 63) === 0) {
        const t = i / SR;
        jitter = jitter * 0.7 + (this.r() - 0.5) * 0.012;
        f = v.pitch(t) * (1 + vibDepth * Math.sin(2 * Math.PI * vib * t) + jitter);
      }
      phase += f / SR;
      if (phase >= 1) phase -= 1;
      // a falling ramp with a rounded jump: rich in overtones like the vocal folds
      const buzz = (phase < 0.9 ? 1 - (2 * phase) / 0.9 : -1 + (2 * (phase - 0.9)) / 0.1) * (1 - v.breath);
      const s = (buzz + (this.r() * 2 - 1) * v.breath) * Math.min(1, i / att, (len - i) / rel);
      l[j] = l[j]! + s * gl;
      right[j] = right[j]! + s * gr;
    }
  }

  /** puts a ready sound (clap, bell, horn) at a time and a place */
  put(sound: Float32Array, when: number, gain: number, pan: number): void {
    add(this.direct[0], sound, gain * Math.sqrt((1 - pan) / 2), samples(when), this.wrap);
    add(this.direct[1], sound, gain * Math.sqrt((1 + pan) / 2), samples(when), this.wrap);
  }

  /** the voices through their vowels, plus the rest */
  render(): [Float32Array, Float32Array] {
    const out: [Float32Array, Float32Array] = [this.direct[0].slice(), this.direct[1].slice()];
    for (const g of this.groups.values()) {
      const f = FORMANTS[g.vowel];
      const head = HEADS[g.head]!;
      for (let c = 0; c < 2; c++) {
        const src = g.src[c]!;
        // looped: run the filters in from the end of the loop, so they have no cold start at the seam
        const lead = this.wrap ? Math.min(this.n, samples(0.2)) : 0;
        const x = new Float32Array(this.n + lead);
        x.set(src.subarray(this.n - lead), 0);
        x.set(src, lead);
        const a = bandpass(x, f[0] * head, 5);
        const b = bandpass(x, f[1] * head, 8);
        const d = bandpass(x, f[2] * head, 10);
        const o = out[c]!;
        for (let i = 0; i < this.n; i++) o[i] = o[i]! + a[i + lead]! + b[i + lead]! * 0.65 + d[i + lead]! * 0.3;
      }
    }
    return out;
  }
}

const VOWELS: readonly Vowel[] = ['a', 'e', 'o', 'u', 'i'];
const pick = <T>(r: Rand, a: readonly T[]): T => a[Math.floor(r() * a.length)] as T;
const person = (r: Rand): { head: number; base: number } => {
  const head = Math.floor(r() * 3);
  // men low, women and children higher
  return { head, base: r() < 0.62 ? logBetween(r, 95, 160) : logBetween(r, 180, 300) };
};

/** a dozen different pairs of hands */
function claps(r: Rand): Float32Array[] {
  return Array.from({ length: 14 }, () => {
    const x = shape(white(samples(0.05), r), hit(0.0006, between(r, 0.003, 0.009)));
    return unit(bandpass(x, logBetween(r, 800, 2800), between(r, 1.2, 3.5)));
  });
}

/** `people` clapping, joining and leaving by `env` (0..1, how many of them are at it and how hard) */
function applause(ch: Choir, r: Rand, people: number, from: number, to: number, env: (t: number) => number, gain = 0.1): void {
  const hands = claps(r);
  for (let p = 0; p < people; p++) {
    const mine = pick(r, hands);
    const rate = between(r, 2.6, 4.6);
    const stays = r(); // clapping stops when the envelope falls under this
    const pan = between(r, -0.9, 0.9);
    const loud = between(r, 0.35, 1) * gain;
    for (let t = from + r() / rate; t < to; t += (1 / rate) * between(r, 0.88, 1.12)) {
      const e = env(t);
      if (e > stays * 0.9) ch.put(mine, t, loud * (0.4 + 0.6 * e), pan);
    }
  }
}

function bell(r: Rand): Float32Array {
  const f = logBetween(r, 480, 820);
  const y = new Float32Array(samples(0.22));
  for (const [m, g] of [[1, 1], [1.49, 0.8], [2.42, 0.45], [3.6, 0.25]] as const) {
    const ph = r() * 6.28;
    for (let i = 0; i < y.length; i++) y[i] = y[i]! + g * Math.sin((2 * Math.PI * f * m * i) / SR + ph);
  }
  return shape(y, hit(0.001, 0.05));
}

/** cowbells swung at a steady pace */
function cowbells(ch: Choir, r: Rand, count: number, from: number, to: number, env: (t: number) => number, gain: number): void {
  for (let k = 0; k < count; k++) {
    const mine = bell(r);
    const rate = between(r, 3.4, 6.2);
    const pan = between(r, -0.9, 0.9);
    for (let t = from + r() * 0.3; t < to; t += (1 / rate) * between(r, 0.9, 1.1)) {
      const e = env(t);
      if (e > 0.02) ch.put(mine, t, gain * e * between(r, 0.5, 1), pan);
    }
  }
}

/** a stadium horn: a reedy tone with a rough edge */
function horn(r: Rand, freq: number, len: number): Float32Array {
  const y = new Float32Array(samples(len));
  let phase = 0;
  for (let i = 0; i < y.length; i++) {
    const t = i / SR;
    phase += (freq * (0.97 + 0.03 * Math.min(1, t / 0.08)) * (1 + 0.006 * Math.sin(2 * Math.PI * 27 * t))) / SR;
    phase %= 1;
    y[i] = (phase < 0.5 ? 1 - 4 * phase : -3 + 4 * phase) + (phase * 2 - 1) * 0.7 + (r() - 0.5) * 0.15;
  }
  return shape(lowpass(y, freq * 7), points([0, 0], [0.05, 1], [len - 0.08, 0.9], [len, 0]));
}

/** a whistle with the fingers: it glides and trills */
function whistle(r: Rand, len: number): Float32Array {
  const f0 = between(r, 1900, 2700);
  const f1 = f0 * between(r, 1.05, 1.4);
  const y = new Float32Array(samples(len));
  let phase = 0;
  for (let i = 0; i < y.length; i++) {
    const u = i / y.length;
    phase += (f0 + (f1 - f0) * Math.sin(Math.PI * u) + 60 * Math.sin((2 * Math.PI * 9 * i) / SR)) / SR;
    y[i] = Math.sin(2 * Math.PI * phase);
  }
  return shape(y, points([0, 0], [0.03, 1], [len - 0.1, 0.8], [len, 0]));
}

/** the space around the people: both ears, a short open-air tail */
function stadium(pcm: [Float32Array, Float32Array], wet: number, tail: number, wrap: boolean): Pcm {
  return [
    reverb(pcm[0], wet, 1.1, tail, wrap),
    reverb(pcm[1], wet, 1.25, tail, wrap),
  ];
}

// ---- the background of the stands ----

const BED = 14;

export function crowdBed(stands: Stands, which: Proposal): Pcm {
  const b = which === 'b';
  const full = stands === 'full';
  const r = rand(201 + (full ? 2 : 0) + (b ? 1 : 0));
  const ch = new Choir(BED, r, true);
  // talk: every talker says a string of syllables, with pauses between the sentences
  const talkers = full ? 105 : 9;
  for (let p = 0; p < talkers; p++) {
    const { head, base } = person(r);
    const pan = between(r, -1, 1);
    const near = full ? between(r, 0.25, 1) : between(r, 0.35, 1);
    let t = r() * BED;
    const end = t + BED;
    while (t < end) {
      const words = Math.floor(between(r, 3, 11));
      const tune = between(r, 0.88, 1.2) * (b ? 1.12 : 1);
      for (let s = 0; s < words && t < end; s++) {
        const dur = between(r, 0.08, 0.26);
        const f = base * tune * between(r, 0.9, 1.15);
        const slide = between(r, -0.12, 0.1);
        ch.voice({ vowel: pick(r, VOWELS), head, start: t % BED, dur, pitch: (u) => f * (1 + (slide * u) / dur), gain: near * 0.1, attack: 0.025, release: 0.05, breath: 0.18, pan });
        t += dur + between(r, 0.005, 0.06);
      }
      t += full ? between(r, 0.1, b ? 0.7 : 1.1) : between(r, 1.2, b ? 4 : 6);
    }
  }
  // now and then a call, a few claps, a whistle
  const calls = full ? (b ? 34 : 14) : b ? 6 : 3;
  for (let i = 0; i < calls; i++) {
    const { head, base } = person(r);
    const dur = between(r, 0.35, 0.9);
    const f = base * between(r, 1.4, 1.9);
    ch.voice({ vowel: pick(r, ['a', 'e', 'o'] as const), head, start: r() * BED, dur, pitch: (u) => f * (1.08 - 0.2 * (u / dur)), gain: 0.2, attack: 0.05, release: 0.2, breath: 0.25, pan: between(r, -1, 1) });
  }
  if (b) {
    // B: bells ringing in bursts and a horn somewhere far
    for (let i = 0; i < (full ? 7 : 2); i++) {
      const from = r() * BED;
      const len = between(r, 1, 2.6);
      cowbells(ch, r, full ? 2 : 1, from, from + len, points([from, 0], [from + 0.3, 1], [from + len - 0.4, 0.8], [from + len, 0]), full ? 0.045 : 0.03);
    }
    if (full) for (let i = 0; i < 3; i++) ch.put(horn(r, between(r, 210, 300), between(r, 0.7, 1.4)), r() * BED, 0.035, between(r, -1, 1));
  }
  for (let i = 0; i < (full ? 7 : 2); i++) ch.put(whistle(r, between(r, 0.3, 0.7)), r() * BED, full ? 0.02 : 0.014, between(r, -1, 1));
  for (let i = 0; i < (full ? 9 : 2); i++) {
    const from = r() * BED;
    const len = between(r, 0.8, 2);
    applause(ch, r, full ? 12 : 3, from, from + len, points([from, 0], [from + 0.4, 1], [from + len, 0]), 0.035);
  }
  const pcm = ch.render();
  // the murmur of the people too far to tell apart
  for (const [c, x] of pcm.entries()) {
    const swell = wobble(r, BED, 0.25, 0.75, 1.15);
    const noise = rand(300 + c + (full ? 2 : 0));
    const murmur = unit(loopOf(BED, (n) => bandpass(brown(n, noise), 480, 0.8)));
    const have = Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length) || 1;
    for (let i = 0; i < x.length; i++) x[i] = x[i]! + murmur[i]! * have * (full ? 0.65 : 0.3) * swell(i / SR);
  }
  const wet = stadium(pcm, full ? 0.4 : 0.28, 0, true);
  // the stands are some way off
  return wet.map((c) => cyclic(c, (y) => highpass(lowpass(y, full ? 4200 : 5200), 150)));
}

// ---- reactions ----

interface ReactionPlan {
  seconds: number;
  /** share of the people who shout, and how */
  shout: { share: number; vowels: readonly Vowel[]; pitch: number; slide: number; len: [number, number]; onset: number; gain: number } | null;
  clap: { share: number; env: (t: number) => number } | null;
  whistles: number;
  bells: number;
  horns: number;
  /** relative loudness of this reaction (the player keeps these differences) */
  loudness: number;
}

const planOf = (kind: Reaction, b: boolean): ReactionPlan => {
  switch (kind) {
    case 'weak':
      return { seconds: 3.4, shout: null, clap: { share: 0.45, env: points([0.1, 0], [0.7, 0.55], [1.6, 0.45], [3, 0]) }, whistles: 0, bells: b ? 0.02 : 0, horns: 0, loudness: 0.45 };
    case 'good':
      return {
        seconds: 4.4,
        shout: { share: 0.45, vowels: ['a', 'e', 'o'], pitch: 1.6, slide: 0.05, len: [0.5, 1.5], onset: 0.5, gain: 0.16 },
        clap: { share: 0.8, env: points([0, 0], [0.45, 1], [2.2, 0.75], [4.1, 0]) },
        whistles: 0.04, bells: b ? 0.08 : 0, horns: 0, loudness: 0.68,
      };
    case 'great':
      return {
        seconds: 5.6,
        shout: { share: 0.9, vowels: ['a', 'a', 'e'], pitch: 1.9, slide: 0.14, len: [1, 2.8], onset: 0.4, gain: 0.2 },
        clap: { share: 0.9, env: points([0, 0], [0.5, 1], [3.2, 0.85], [5.3, 0]) },
        whistles: 0.1, bells: b ? 0.16 : 0, horns: b ? 0.04 : 0, loudness: 0.88,
      };
    case 'record':
      return {
        seconds: 7.4,
        shout: { share: 1.5, vowels: ['a', 'a', 'e', 'i'], pitch: 2.1, slide: 0.18, len: [1.3, 3.8], onset: 1.1, gain: 0.22 },
        clap: { share: 1, env: points([0, 0], [0.5, 1], [4.8, 0.9], [7.1, 0]) },
        whistles: 0.2, bells: b ? 0.26 : 0, horns: b ? 0.08 : 0, loudness: 1,
      };
    case 'fall':
      // A: a long groan. B: a short gasp. Both end in applause for the jumper getting up.
      return {
        seconds: 4.6,
        shout: b
          ? { share: 0.9, vowels: ['a', 'u'], pitch: 1.7, slide: 0.2, len: [0.25, 0.6], onset: 0.12, gain: 0.15 }
          : { share: 0.95, vowels: ['o', 'u', 'o'], pitch: 1.5, slide: -0.28, len: [0.9, 1.9], onset: 0.25, gain: 0.17 },
        clap: { share: 0.4, env: points([2, 0], [2.9, 0.6], [4.2, 0]) },
        whistles: 0, bells: 0, horns: 0, loudness: 0.62,
      };
  }
};

export function reactionShot(kind: Reaction, stands: Stands, which: Proposal): Pcm {
  const b = which === 'b';
  const full = stands === 'full';
  const people = full ? 130 : 10;
  const r = rand(401 + ['weak', 'good', 'great', 'record', 'fall'].indexOf(kind) * 7 + (full ? 3 : 0) + (b ? 1 : 0));
  const plan = planOf(kind, b);
  const ch = new Choir(plan.seconds, r);
  const s = plan.shout;
  if (s) {
    for (let i = 0; i < Math.max(2, Math.round(people * s.share)); i++) {
      const { head, base } = person(r);
      const dur = between(r, s.len[0], s.len[1]);
      const f = base * s.pitch * between(r, 0.85, 1.2);
      const rise = s.slide * between(r, 0.5, 1.5);
      ch.voice({
        vowel: pick(r, s.vowels), head, start: 0.03 + r() * r() * s.onset, dur,
        pitch: (u) => f * (1 + rise * Math.sin((Math.PI / 2) * Math.min(1, (u / dur) * (rise > 0 ? 2.2 : 1)))),
        gain: s.gain * between(r, 0.4, 1), attack: kind === 'fall' ? 0.12 : 0.07, release: dur * 0.45, breath: between(r, 0.15, 0.4), pan: between(r, -1, 1),
      });
    }
  }
  if (plan.clap) applause(ch, r, Math.round(people * plan.clap.share), 0, plan.seconds, plan.clap.env, full ? 0.07 : 0.12);
  const long = points([0, 0], [0.4, 1], [plan.seconds * 0.7, 0.8], [plan.seconds - 0.2, 0]);
  const some = (share: number): number => (share > 0 ? Math.max(1, Math.round(people * share)) : 0);
  for (let i = 0; i < some(plan.whistles); i++) ch.put(whistle(r, between(r, 0.35, 0.9)), between(r, 0.15, plan.seconds * 0.55), full ? 0.025 : 0.05, between(r, -1, 1));
  cowbells(ch, r, some(plan.bells), 0.1, plan.seconds - 0.3, long, full ? 0.045 : 0.09);
  for (let i = 0; i < some(plan.horns); i++) ch.put(horn(r, between(r, 220, 340), between(r, 0.5, 1.6)), between(r, 0.1, plan.seconds * 0.5), full ? 0.05 : 0.09, between(r, -1, 1));
  const pcm = stadium(ch.render(), full ? 0.35 : 0.22, 0.5, false);
  return pcm.map((c) => edges(highpass(lowpass(c, full ? 5000 : 6000), 160), 0.004, 0.25));
}

export const reactionLoudness = (kind: Reaction): number => planOf(kind, false).loudness;
