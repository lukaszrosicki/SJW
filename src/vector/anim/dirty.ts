// Which parts of an animated layer change: only they are baked once per frame, the rest once. Pure.

export interface CellRect {
  /** cells: first column and row, and how many */
  x: number;
  y: number;
  w: number;
  h: number;
}

/** how many more cells than the changed ones a merged rectangle may cover */
const WASTE = 1.35;
/** at most so many rectangles (each is a draw call per frame) */
const MAX_RECTS = 24;

const area = (r: CellRect): number => r.w * r.h;
const union = (a: CellRect, b: CellRect): CellRect => {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
};
const touch = (a: CellRect, b: CellRect): boolean => a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h;

/**
 * Rectangles that cover every marked cell of a cols × rows grid and never overlap each other (an overlap would be drawn twice,
 * which shows on half transparent pixels).
 */
export function dirtyRects(mask: ArrayLike<number>, cols: number, rows: number): CellRect[] {
  // runs of every row, then runs of the same columns joined downwards
  let list: CellRect[] = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; ) {
      if (!mask[y * cols + x]) {
        x++;
        continue;
      }
      let end = x;
      while (end < cols && mask[y * cols + end]) end++;
      const above = list.find((r) => r.x === x && r.w === end - x && r.y + r.h === y);
      if (above) above.h++;
      else list.push({ x, y, w: end - x, h: 1 });
      x = end;
    }
  }
  const marked = (r: CellRect): number => list.reduce((a, o) => a + (o.x >= r.x && o.y >= r.y && o.x + o.w <= r.x + r.w && o.y + o.h <= r.y + r.h ? area(o) : 0), 0);
  // merge neighbours while little is wasted, then merge what overlaps or is still too much
  const mergeWhile = (ok: (a: CellRect, b: CellRect, u: CellRect) => boolean): void => {
    for (let again = true; again; ) {
      again = false;
      for (let i = 0; i < list.length && !again; i++) {
        for (let j = i + 1; j < list.length && !again; j++) {
          const u = union(list[i]!, list[j]!);
          if (!ok(list[i]!, list[j]!, u)) continue;
          list = [...list.filter((_, k) => k !== i && k !== j), u];
          again = true;
        }
      }
    }
  };
  const overlap = (a: CellRect, b: CellRect): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  mergeWhile((a, b, u) => touch(a, b) && area(u) <= marked(u) * WASTE);
  mergeWhile((a, b) => overlap(a, b));
  while (list.length > MAX_RECTS) {
    let best: [number, number, number] = [0, 1, Infinity];
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const cost = area(union(list[i]!, list[j]!)) - area(list[i]!) - area(list[j]!);
        if (cost < best[2]) best = [i, j, cost];
      }
    }
    list = [...list.filter((_, k) => k !== best[0] && k !== best[1]), union(list[best[0]]!, list[best[1]]!)];
    mergeWhile((a, b) => overlap(a, b));
  }
  return list.sort((a, b) => a.y - b.y || a.x - b.x);
}
