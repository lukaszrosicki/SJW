// A challenge: one training jump packed into a link. The jump is a replay (seed, hill, gate, inputs), so whoever opens the link
// jumps from the same gate in the same wind and can watch the rival. No server: everything is in the part of the address after
// `#`, which browsers do not send anywhere. What comes out of a link was written by a stranger: every field is checked. Pure.
import { WEATHERS } from '../vector/light/styles';
import type { Precip } from './conditions';
import { cleanCountry, NAME_MAX } from './profiles';
import { parseLook, serializeLook } from './render/jumper/look';
import { REPLAY_VERSION, ReplayPlayer, type Replay } from './replay';
import { GATE_MAX, GATE_MIN, type TrainingHill } from './session';

export const CHALLENGE_VERSION = 1;
/** the name of the field after `#` */
export const CHALLENGE_KEY = 'w';
/** ten minutes of ticks: nobody sits longer on the bar */
const MAX_TICKS = 42000;
const MAX_TEXT = 12000;

export interface Challenge {
  replay: Replay;
  season: 'winter' | 'summer';
  time: (typeof WEATHERS)[number]['id'];
  precip: Precip;
  name: string;
  country: string;
  look: string;
  distanceDm: number;
  /** the note, x10 */
  points: number;
  /** which jump of the evening it was */
  tries: number;
}

const toText = (bytes: Uint8Array): string => btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const toBytes = (text: string): Uint8Array => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** the inputs: every run as one number (length · 16 + code), 7 bits in a byte */
function packRuns(runs: readonly (readonly [number, number])[]): Uint8Array {
  const out: number[] = [];
  for (const [code, count] of runs) {
    let v = count * 16 + code;
    while (v > 127) {
      out.push((v & 127) | 128);
      v >>>= 7;
    }
    out.push(v);
  }
  return Uint8Array.from(out);
}
function unpackRuns(bytes: Uint8Array): [number, number][] {
  const out: [number, number][] = [];
  let v = 0;
  let shift = 0;
  for (const b of bytes) {
    v |= (b & 127) << shift;
    shift += 7;
    if (shift > 28) throw new Error('challenge: bad inputs');
    if (b & 128) continue;
    out.push([v & 15, v >>> 4]);
    v = shift = 0;
  }
  return out;
}

export function packChallenge(c: Challenge): string {
  const r = c.replay;
  const head = [CHALLENGE_VERSION, r.hillId.replace(/^pack-/, ''), r.seed, r.gate, c.season === 'summer' ? 1 : 0, c.time, c.precip, c.name, c.country, c.look, c.distanceDm, c.points, c.tries];
  return `${toText(new TextEncoder().encode(JSON.stringify(head)))}.${toText(packRuns(r.inputs))}`;
}

const whole = (v: unknown, min: number, max: number): number => {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) throw new Error('challenge: bad number');
  return v;
};

/** null = not a challenge this game can play */
export function readChallenge(text: string): Challenge | null {
  try {
    if (text.length > MAX_TEXT) return null;
    const [a, b, more] = text.split('.');
    if (!a || !b || more !== undefined) return null;
    const h = JSON.parse(new TextDecoder().decode(toBytes(a))) as unknown[];
    if (!Array.isArray(h) || h[0] !== CHALLENGE_VERSION || typeof h[1] !== 'string' || !/^[\w-]{1,40}$/.test(h[1])) return null;
    const inputs = unpackRuns(toBytes(b));
    const ticks = inputs.reduce((n, [, count]) => n + count, 0);
    if (!inputs.length || ticks > MAX_TICKS) return null;
    const time = WEATHERS.find((w) => w.id === h[5])?.id;
    if (!time) return null;
    const text14 = typeof h[7] === 'string' ? h[7].replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, NAME_MAX * 2 + 1) : '';
    return {
      replay: { version: REPLAY_VERSION, seed: whole(h[2], 0, 0xffffffff), hillId: `pack-${h[1]}`, gate: whole(h[3], GATE_MIN, GATE_MAX), ticks, inputs, ruleset: 'modern' },
      season: h[4] === 1 ? 'summer' : 'winter', time, precip: whole(h[6], 0, 3) as Precip,
      name: text14 || 'Rywal', country: cleanCountry(h[8]), look: serializeLook(parseLook(typeof h[9] === 'string' ? h[9].slice(0, 200) : '')),
      distanceDm: whole(h[10], 0, 4000), points: whole(h[11], -5000, 5000), tries: whole(h[12], 1, 9999),
    };
  } catch {
    return null;
  }
}

/** the challenge in an address, `null` when there is none, `'bad'` when it is damaged */
export function challengeIn(hash: string): Challenge | 'bad' | null {
  const text = new URLSearchParams(hash.replace(/^#/, '')).get(CHALLENGE_KEY);
  return text === null ? null : (readChallenge(text) ?? 'bad');
}

/** jumps the rival's jump here: true when it ends as the link says (another version of the hill or of the browser may differ) */
export function sameHere(hills: TrainingHill[], c: Challenge): boolean {
  try {
    const r = new ReplayPlayer(hills, c.replay).runAll().lastResult;
    return !!r && r.distanceDm === c.distanceDm && r.score?.total === c.points;
  } catch {
    return false;
  }
}

const f1 = (tenths: number): string => (tenths / 10).toFixed(1).replace('.', ',');
export const jumpText = (distanceDm: number, points: number): string => `${f1(distanceDm)} m, ${f1(points)} pkt`;

/** who won, in one line */
export function verdict(mine: number, rival: Challenge): string {
  const d = mine - rival.points;
  if (!d) return 'Remis! Taka sama nota.';
  return d > 0 ? `Wygrana o ${f1(d)} pkt!` : `Zabrakło ${f1(-d)} pkt.`;
}
