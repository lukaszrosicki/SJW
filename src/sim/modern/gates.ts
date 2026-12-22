// Modern: start gates and the target speed (docs/10_FIZYKA_MODERN.md §3).
// Since 2026-11-27 (target-speed model) the two are separate:
//   * the GATES are only where the jumper sits: by default the top gate (30) is just under the top of the drawn inrun and the
//     others follow with the norm spacing; the hill data can put the default gate (15) anywhere (modernStartColumn);
//   * the SPEED at the edge is a property of the hill, in two numbers: the REAL target speed of the default gate (typical of a
//     real hill of this K, or set in the hill data, km/h) and the hill's speedScale = physics speed / real speed, calibrated so
//     that the "good" reference jumper at the real target speed lands at K in calm air (bisection, deterministic). Each gate
//     up / down adds / takes the energy of the norm gate spacing (≈ 0.5 km/h, track.ts gateSpeed).
import { BOTS, jumpWithBot, type Bot } from './bots';
import { startAtHeight, type ModernJump, type ModernJumpParams } from './jump';
import { gateSpacing, inrunTopH, realSpeedKmh, type ModernTrack } from './track';

/** default gate number and count */
export const DEFAULT_GATE = 15;
export const GATE_COUNT = 30;
export { gateSpacing };

/** a jump of `bot` from the start height H (any gate position) at edge speed v (calm air) */
export function jumpAt(h: ModernTrack, H: number, v: number, bot: Bot, p: Omit<ModernJumpParams, 'gate' | 'vEdge'> = {}): ModernJump {
  return jumpWithBot(() => startAtHeight(h, H, { ...p, vEdge: v }), bot);
}

/** PHYSICS edge speed (m/s) at which `bot` lands at `target` m in calm air; the start position does not matter */
export function speedFor(h: ModernTrack, target: number, bot: Bot = BOTS.good as Bot, p: Omit<ModernJumpParams, 'gate' | 'vEdge'> = {}): number {
  // a fixed reference start (mid-height of the inrun), not the gates: the start position never changes the speed or the scale
  const H = inrunTopH(h) * 0.5;
  let lo = 5;
  let hi = 60;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (jumpAt(h, H, mid, bot, p).distance < target) lo = mid;
    else hi = mid;
  }
  return Math.round(((lo + hi) / 2) * 10000) / 10000;
}

export interface GatePlan {
  /** heights above T, index 0 = gate 1 */
  gateH: number[];
  defaultGate: number;
  /** the default gate was placed by hand (GateOptions.defaultH) */
  manual: boolean;
}

export interface GateOptions {
  /** the default gate at this height above T, m (the hill data: modernStartColumn); missing = the top gate just under the top */
  defaultH?: number;
  /** the target speed at the edge from the default gate, km/h (the hill data: modernSpeedKmh); missing = good lands at K */
  speedKmh?: number;
}

/**
 * where the gates sit on the drawn inrun: the default gate at the height given by hand, or so that the top gate (30) is just
 * under the top; GATE_COUNT gates with the norm spacing (fewer when the inrun is too short above or below)
 */
export function planGates(h: ModernTrack, o: GateOptions = {}): GatePlan {
  // the norm spacing in EFFECTIVE height on big hills (÷ the inrun factor), so that 30 gates fit on the drawn inrun
  const dy = gateSpacing(h.K) / Math.max(1, h.inrunG);
  const top = inrunTopH(h) - 0.05;
  const manual = o.defaultH !== undefined && Number.isFinite(o.defaultH);
  const Hd = manual ? Math.max(0.5, Math.min(top, o.defaultH as number)) : Math.max(0.5, top - (GATE_COUNT - DEFAULT_GATE) * dy);
  const gateH: number[] = [];
  // as many of the gates 1..30 around the default as fit between 0.5 m and the top
  let low = DEFAULT_GATE - 1;
  while (low > 0 && Hd - low * dy < 0.5) low--;
  for (let g = DEFAULT_GATE - low; g <= GATE_COUNT; g++) {
    const H = Hd + (g - DEFAULT_GATE) * dy;
    if (H > top + 1e-9) break;
    gateH.push(Math.round(H * 1000) / 1000);
  }
  return { gateH, defaultGate: low + 1, manual };
}

/** fills track.gateH / defaultGate / vTarget in place and returns the track */
export function placeGates(h: ModernTrack, p: Omit<ModernJumpParams, 'gate' | 'vEdge'> = {}, o: GateOptions = {}): ModernTrack {
  const g = planGates(h, o);
  h.gateH = g.gateH;
  h.defaultGate = g.defaultGate;
  const manual = o.speedKmh !== undefined && Number.isFinite(o.speedKmh) && (o.speedKmh as number) > 0;
  h.speedManual = manual;
  // two speeds (docs/10 §3): the REAL target (what the player sees) and the physics speed the flight needs to put "good" at K
  h.vTarget = (manual ? (o.speedKmh as number) : realSpeedKmh(h.K)) / 3.6;
  h.speedScale = 1;
  h.speedScale = Math.round((speedFor(h, h.K, BOTS.good as Bot, p) / h.vTarget) * 100000) / 100000;
  return h;
}
