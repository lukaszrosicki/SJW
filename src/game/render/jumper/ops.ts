// Jumper HD: the drawing operations of a pose and what every part of the code does with them (move, turn, recolour, measure),
// in one place, so a new kind of shape is added here only. Coordinates are cells of the 3x grid (art.ts).
export type P = readonly [number, number];
export type Op =
  | readonly ['line', number, number, number, number, number, string]
  | readonly ['disc', number, number, number, string]
  | readonly ['set', number, number, string]
  /** a closed outline drawn as a smooth curve; `grow` = extra width around it, cells; INNER = lies inside another shape, no outline */
  | readonly ['shape', readonly P[], string, number?];
export const INNER = -1;

/** the op with every point moved by f (a turn or a shift: widths stay) */
export function mapOp(op: Op, f: (x: number, y: number) => P): Op {
  switch (op[0]) {
    case 'line':
      return ['line', ...f(op[1], op[2]), ...f(op[3], op[4]), op[5], op[6]];
    case 'disc':
      return ['disc', ...f(op[1], op[2]), op[3], op[4]];
    case 'set':
      return ['set', ...f(op[1], op[2]), op[3]];
    default:
      return ['shape', op[1].map(([x, y]) => f(x, y)), op[2], op[3] ?? 0];
  }
}
export const shiftOp = (op: Op, dx: number, dy = 0): Op => mapOp(op, (x, y) => [x + dx, y + dy]);

export function recolourOp(op: Op, map: Readonly<Record<string, string>>): Op {
  switch (op[0]) {
    case 'line':
      return ['line', op[1], op[2], op[3], op[4], op[5], map[op[6]] ?? op[6]];
    case 'disc':
      return ['disc', op[1], op[2], op[3], map[op[4]] ?? op[4]];
    case 'set':
      return ['set', op[1], op[2], map[op[3]] ?? op[3]];
    default:
      return ['shape', op[1], map[op[2]] ?? op[2], op[3] ?? 0];
  }
}

/** calls grow(x, y, r) for discs that together cover the op, the outline (1 cell) included */
export function eachExtent(op: Op, grow: (x: number, y: number, r: number) => void): void {
  switch (op[0]) {
    case 'line':
      grow(op[1], op[2], op[5] + 1);
      grow(op[3], op[4], op[5] + 1);
      return;
    case 'disc':
      return grow(op[1], op[2], op[3] + 1);
    case 'set':
      return grow(op[1] + 0.5, op[2] + 0.5, 1.5);
    default:
      for (const [x, y] of op[1]) grow(x, y, Math.max(0, op[3] ?? 0) + 0.7);
  }
}

/** the points an op starts and ends at */
export function endsOf(op: Op): readonly P[] {
  return op[0] === 'line' ? [[op[1], op[2]], [op[3], op[4]]] : op[0] === 'shape' ? op[1] : [[op[1], op[2]]];
}
