// The sound only listens: once a frame it looks at the training session and says how loud each loop should be and which
// one-shots begin. Nothing here writes to the game. Pure, no DOM.
import { isModern, modernDistanceDm } from '../sim/modern';
import { distanceDm } from '../sim';
import type { Stage, TrainingSession } from '../game/session';
import { flightMix, reactionOf, rideMix, windMix, type LoopMix } from './mix';
import type { SoundRole } from './settings';

export interface JumpSnapshot {
  /** one jump of one hill: a new value = a new jump (also a replay of it) */
  jump: string;
  stage: Stage;
  /** speed of the jumper as drawn, km/h */
  kmh: number;
  /** wind, m/s without its direction */
  wind: number;
  fall: boolean;
  /** metres; 0 before the landing */
  distance: number;
  k: number;
  hs: number;
  record: boolean;
}

/** ticks per second of the simulation */
const TICKS = 70;

export function snapshotOf(s: TrainingSession, replay = false): JumpSnapshot {
  const def = s.hill.def;
  const a = s.prevView;
  const b = s.view;
  // how far the drawn jumper moved in one tick, in grid px; 1 px = pk/4 m
  const moved = a ? Math.hypot(b.x - a.x, b.y - a.y) : 0;
  const res = s.lastResult;
  const landed = !!res && res.finished && !res.disqualified;
  const j = s.jump;
  const flying = s.stage === 'flight' ? (isModern(j) ? modernDistanceDm(j) : distanceDm(j.hill, j.distX, j.posY)) : 0;
  return {
    jump: `${replay ? 'replay ' : ''}${def.id} ${s.currentSeed} ${s.jumpsMade}`,
    stage: s.stage,
    kmh: moved * (s.jump.hill.pk / 4) * TICKS * 3.6,
    wind: Math.abs(j.wind.value) / 10,
    fall: landed && res.fall !== 0,
    distance: (landed ? res.distanceDm : Math.max(0, flying)) / 10,
    k: def.kr,
    hs: def.hs,
    record: s.newRecord,
  };
}

export type ShotRole = Extract<SoundRole, 'signal' | 'takeoff' | 'landing' | 'fall' | `cheer.${string}`>;
export type LoopRole = Extract<SoundRole, 'inrun' | 'calm' | 'windy' | 'flight' | 'precip' | 'outrun' | 'bed'>;

export interface SoundFrame {
  loops: Record<LoopRole, Partial<LoopMix> & { gain: number }>;
  shots: { role: ShotRole; delay: number }[];
  /** the one-shots still ringing belong to a jump that is gone */
  cut: boolean;
}

/** the stands react a moment after the landing, sooner to a fall (seconds) */
export const CHEER_DELAY = 0.55;
export const FALL_CHEER_DELAY = 0.3;

export class SoundDirector {
  private prev: JumpSnapshot | null = null;
  /** `jumpsMade` grows at the landing, so a jump keeps the name it had on the bar */
  private name = '';

  step(now: JumpSnapshot): SoundFrame {
    const was = this.prev;
    this.prev = now;
    const shots: SoundFrame['shots'] = [];
    // a new jump: the jumper is on the bar again (or on the bar of another hill / wind)
    const fresh = !!was && now.stage === 'bar' && (was.stage !== 'bar' || was.jump !== this.name);
    if (!was || now.stage === 'bar') this.name = now.jump;
    if (fresh) shots.push({ role: 'signal', delay: 0 });
    if (was && !fresh) {
      if (was.stage === 'inrun' && now.stage === 'flight') shots.push({ role: 'takeoff', delay: 0 });
      if (was.stage === 'flight' && (now.stage === 'outrun' || now.stage === 'done')) {
        shots.push({ role: now.fall ? 'fall' : 'landing', delay: 0 });
        const kind = reactionOf({ distance: now.distance, k: now.k, hs: now.hs, record: now.record, fall: now.fall });
        shots.push({ role: `cheer.${kind}`, delay: now.fall ? FALL_CHEER_DELAY : CHEER_DELAY });
      }
    }
    const wind = windMix(now.wind);
    const off = { gain: 0 };
    const riding = !now.fall && (now.stage === 'outrun' || now.stage === 'done') && now.kmh > 3;
    return {
      cut: fresh,
      shots,
      loops: {
        inrun: now.stage === 'inrun' ? rideMix(now.kmh) : off,
        flight: now.stage === 'flight' ? flightMix(now.kmh) : off,
        outrun: riding ? rideMix(now.kmh) : off,
        calm: { gain: wind.calm },
        windy: { gain: wind.windy },
        precip: { gain: 1 },
        // the stands hush while the jumper is on the way down
        bed: { gain: now.stage === 'inrun' || now.stage === 'flight' ? 0.65 : 1 },
      },
    };
  }
}
