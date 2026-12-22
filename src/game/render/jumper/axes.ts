// Jumper HD: the axes a gradient outfit runs along. They come from the skeleton of the pose, not from the sprite box, so a
// gradient turns with the body: the suit axis goes from the helmet to the farthest end of a leg, the ski axis from the
// tail to the tip. Written into every SVG as data-axis / data-ski-axis="x1 y1 x2 y2" (SVG units); look.ts reads them.
import type { Pose } from './art';
import { CELL, num } from './common';
import { endsOf as ends, type Op } from './ops';

type P = readonly [number, number];
export type Axis = readonly [number, number, number, number];

const layerOps = (p: Pose, ids: readonly string[]): Op[] => p.layers.filter((l) => ids.includes(l.id)).flatMap((l) => [...l.ops]);

function farthest(from: P, pts: readonly P[]): P | undefined {
  let best: P | undefined;
  let d = -1;
  for (const q of pts) {
    const e = (q[0] - from[0]) ** 2 + (q[1] - from[1]) ** 2;
    if (e > d) {
      d = e;
      best = q;
    }
  }
  return best;
}

/** helmet centre → the leg (or boot) end farthest from it, cells */
export function suitAxis(p: Pose): Axis | null {
  const shell = layerOps(p, ['helmet']).find((o) => o[0] === 'disc');
  if (!shell) return null;
  const top: P = [shell[1] as number, shell[2] as number];
  const foot = farthest(top, layerOps(p, ['legs', 'boots']).flatMap(ends));
  return foot ? [top[0], top[1], foot[0], foot[1]] : null;
}

/** tail → tip of the first ski of the pose (the first ski shape starts at the tail), cells */
export function skiAxis(p: Pose): Axis | null {
  const ops = layerOps(p, ['skis']);
  const first = ops[0];
  if (!first || first[0] !== 'line') return null;
  const tail: P = [first[1], first[2]];
  const tip = farthest(tail, ops.flatMap(ends));
  return tip ? [tail[0], tail[1], tip[0], tip[1]] : null;
}

export function axisAttrs(p: Pose): string {
  const attr = (name: string, a: Axis | null): string => (a ? ` ${name}="${a.map((v) => num(v * CELL)).join(' ')}"` : '');
  return attr('data-axis', suitAxis(p)) + attr('data-ski-axis', skiAxis(p));
}
