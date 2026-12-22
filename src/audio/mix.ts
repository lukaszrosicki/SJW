// How the state of a jump changes the sounds: pure numbers, shared by the sample page and (later) the game.
import type { Reaction } from './catalogue';

export interface LoopMix {
  /** 0..1.2, times the loudness of the sound */
  gain: number;
  /** playback speed = pitch */
  rate: number;
  /** low-pass, Hz */
  cutoff: number;
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** the skis on the inrun and in the run-out: louder, higher and brighter with the speed (95 km/h = the sound as made) */
export function rideMix(kmh: number): LoopMix {
  const u = clamp(kmh / 95, 0, 1.2);
  return { gain: Math.min(1.2, Math.pow(u, 1.4)), rate: 0.55 + 0.45 * u, cutoff: 500 + 11000 * Math.pow(u, 1.6) };
}

/** the air around the jumper in flight */
export function flightMix(kmh: number): LoopMix {
  const u = clamp(kmh / 100, 0, 1.2);
  return { gain: Math.min(1.2, u * u), rate: 0.7 + 0.3 * u, cutoff: 900 + 10000 * u * u };
}

/** the wind of the hill, m/s without its direction: a smooth cross-fade from the calm loop to the windy one */
export function windMix(ms: number): { calm: number; windy: number } {
  const u = clamp((Math.abs(ms) - 0.5) / 3.5, 0, 1);
  const w = u * u * (3 - 2 * u);
  return { calm: Math.cos((w * Math.PI) / 2), windy: Math.sin((w * Math.PI) / 2) * (0.55 + 0.45 * w) };
}

export interface JumpOutcome {
  /** metres */
  distance: number;
  k: number;
  hs: number;
  record: boolean;
  fall: boolean;
}

/** how the stands take a jump: a fall first, then a record, then the distance against K and HS */
export function reactionOf(o: JumpOutcome): Reaction {
  if (o.fall) return 'fall';
  if (o.record) return 'record';
  if (o.distance < o.k * 0.9) return 'weak';
  return o.distance < o.k + (o.hs - o.k) * 0.5 ? 'good' : 'great';
}
