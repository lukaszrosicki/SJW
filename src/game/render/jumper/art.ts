// Jumper HD: hand-drawn poses. Every pose (poses.ts) is a list of shapes placed by hand on a 3x grid (3 cells = 1
// original pixel): limbs as thick lines, helmet / face / gloves as discs, single cells for details (bib number, goggle
// glint, boot buckle). The shapes become smooth SVG (round-capped strokes, circles), outline underneath, one layer per body
// part; rasterPose paints them into cells (the tests compare it with the original silhouettes).
// Colours are letters of PALETTE; suit / ski / helmet / glove / bib colours are CSS classes swapped per outfit (look.ts;
// SJ3 LoadSuit / LoadSkis). Every file also carries the axes a gradient outfit runs along (data-axis, data-ski-axis).
import { axisAttrs } from './axes';
import { INNER, type Op, type P } from './ops';
import { CELL, HIPX, type HdFrame, num, svgOpen } from './common';

export const PALETTE: Readonly<Record<string, string>> = {
  K: '#1b1622',
  '1': 'class:suit-1', '2': 'class:suit-2', '3': 'class:suit-3', '4': 'class:suit-4',
  W: 'class:bib', w: 'class:bib-lo',
  m: 'class:helmet-1', M: 'class:helmet-2', n: 'class:helmet-3', T: 'class:helmet-stripe',
  Q: 'class:glove', q: 'class:glove-lo',
  Y: '#ffe14d',
  S: '#26262e', L: '#34426e', g: '#aee6ff',
  s: '#ecb596', z: '#bf7f63',
  B: '#474c58', b: '#8f95a2',
  r: '#8e4f22', R: '#c27a3e',
  k: 'class:ski', j: 'class:ski-hi', l: 'class:ski-lo',
  e: '#e6f4ff',
};
export const OUTLINE = 'K';

export type { Op } from './ops';

/** layer ids of version B (Inkscape layers), back to front order is the order in the pose */
export type LayerId = 'skis' | 'bar' | 'legs' | 'boots' | 'torso' | 'arms' | 'helmet' | 'goggles' | 'face' | 'spit';

export interface Pose {
  n: number;
  label: string;
  /** grid size in cells (multiples of 3) */
  W: number;
  H: number;
  /** the drawing extends this many ORIGINAL pixels left of / above the original frame */
  padL?: number;
  padT?: number;
  layers: readonly { id: LayerId; ops: readonly Op[] }[];
}

// ---------- A: pixel art ----------

/** cell grid of letters ('.' = empty) */
export function rasterPose(p: Pose): string[][] {
  const g = Array.from({ length: p.H }, () => Array<string>(p.W).fill('.'));
  const set = (x: number, y: number, c: string): void => {
    const X = Math.floor(x);
    const Y = Math.floor(y);
    if (X >= 0 && Y >= 0 && X < p.W && Y < p.H) (g[Y] as string[])[X] = c;
  };
  const disc = (cx: number, cy: number, r: number, c: string): void => {
    for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
      if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r) set(x, y, c);
    }
  };
  const area = (pts: readonly P[], grow: number, c: string): void => {
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const [x, y] of pts) {
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
    for (let y = Math.floor(y0 - grow); y <= y1 + grow; y++) for (let x = Math.floor(x0 - grow); x <= x1 + grow; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      let wind = 0;
      let near = false;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i] as P;
        const b = pts[(i + 1) % pts.length] as P;
        const side = (b[0] - a[0]) * (py - a[1]) - (px - a[0]) * (b[1] - a[1]);
        if (a[1] <= py && b[1] > py && side > 0) wind++;
        else if (a[1] > py && b[1] <= py && side < 0) wind--;
        if (grow > 0) {
          const l2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1;
          const t = Math.max(0, Math.min(1, ((px - a[0]) * (b[0] - a[0]) + (py - a[1]) * (b[1] - a[1])) / l2));
          if ((a[0] + (b[0] - a[0]) * t - px) ** 2 + (a[1] + (b[1] - a[1]) * t - py) ** 2 <= grow * grow) near = true;
        }
      }
      if (wind || near) set(x, y, c);
    }
  };
  for (const l of p.layers) for (const op of l.ops) {
    if (op[0] === 'shape') area(op[1], Math.max(0, op[3] ?? 0), op[2]);
    else if (op[0] === 'set') set(op[1], op[2], op[3]);
    else if (op[0] === 'disc') disc(op[1], op[2], op[3], op[4]);
    else {
      const [, x0, y0, x1, y1, r, c] = op;
      const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 4) + 1;
      for (let i = 0; i <= n; i++) disc(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, r, c);
    }
  }
  // 1-cell outline around everything (4-neighbours)
  const out = g.map((r) => r.slice());
  for (let y = 0; y < p.H; y++) for (let x = 0; x < p.W; x++) {
    if ((g[y] as string[])[x] !== '.') continue;
    const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
      const v = g[y + (dy as number)]?.[x + (dx as number)];
      return v !== undefined && v !== '.' && v !== 'e'; // the spit droplet stays a single light cell
    });
    if (nb) (out[y] as string[])[x] = OUTLINE;
  }
  return out;
}

const fillAttr = (c: string): string => {
  const v = PALETTE[c];
  if (!v) throw new Error(`unknown colour letter "${c}"`);
  return v.startsWith('class:') ? `class="${v.slice(6)}"` : `fill="${v}"`;
};

/** lowest drawn point of every original-pixel column of a pose, px from the top of the frame (−1 = column empty) */
export function poseBottoms(p: Pose): number[] {
  const cells = rasterPose(p);
  const out: number[] = [];
  for (let px = 0; px < p.W / HIPX; px++) {
    let low = -1;
    for (let y = 0; y < p.H; y++) for (let i = 0; i < HIPX; i++) if ((cells[y] as string[])[px * HIPX + i] !== '.') low = Math.max(low, y + 1);
    out.push(low < 0 ? -1 : Math.round((low / HIPX) * 100) / 100);
  }
  return out;
}

export interface OrigFrame {
  w?: number;
  h?: number;
  pivotX: number;
  pivotY: number;
}

function frameOf(p: Pose, o: OrigFrame): { n: number; w: number; h: number; pivotX: number; pivotY: number } {
  return { n: p.n, w: p.W / HIPX, h: p.H / HIPX, pivotX: o.pivotX + (p.padL ?? 0), pivotY: o.pivotY + (p.padT ?? 0) };
}

// ---------- B: vector ----------

const strokeAttr = (c: string): string => {
  const v = PALETTE[c] as string;
  return v.startsWith('class:') ? `class="st-${v.slice(6)}"` : `stroke="${v}"`;
};
/** extra outline width around every shape, cells */
const RIM = 0.55;

/** a closed curve through the middles of the sides, the points are its handles; relative, tenths of an SVG unit (small files) */
function smoothPath(pts: readonly P[]): string {
  const T = (v: number): number => Math.round(v * CELL * 10);
  const q = pts.map(([x, y]): P => [T(x), T(y)]);
  const mid = (i: number): P => {
    const a = q[i % q.length] as P;
    const b = q[(i + 1) % q.length] as P;
    return [Math.round((a[0] + b[0]) / 2), Math.round((a[1] + b[1]) / 2)];
  };
  const n = (v: number): string => (v / 10).toString().replace(/^(-?)0\./, '$1.');
  const list = (...v: number[]): string => v.map(n).reduce((s, x) => s + (s && !x.startsWith('-') ? ' ' : '') + x, '');
  let at = mid(q.length - 1);
  let d = `M${list(...at)}q`;
  q.forEach((p, i) => {
    const m = mid(i);
    const part = list(p[0] - at[0], p[1] - at[1], m[0] - at[0], m[1] - at[1]);
    d += (i && !part.startsWith('-') ? ' ' : '') + part;
    at = m;
  });
  return `${d}z`;
}

function opSvg(op: Op, outline: boolean): string {
  const u = (v: number): string => num(Math.round(v * CELL * 100) / 100);
  if (op[0] === 'shape') {
    const [, pts, c, more = 0] = op;
    const grow = Math.max(0, more);
    const w = 2 * grow + (outline ? 2 * RIM : 0);
    const col = outline ? `fill="${PALETTE[OUTLINE]}"` : fillAttr(c);
    const rim = w > 0 ? (outline ? ` stroke="${PALETTE[OUTLINE]}"` : ` ${strokeAttr(c)}`) + ` stroke-width="${u(w)}" stroke-linejoin="round"` : '';
    return `<path ${col}${rim} d="${smoothPath(pts)}"/>`;
  }
  if (op[0] === 'line') {
    const [, x0, y0, x1, y1, r, c] = op;
    const w = 2 * r + (outline ? 2 * RIM : 0);
    const col = outline ? `stroke="${PALETTE[OUTLINE]}"` : strokeAttr(c);
    return `<path ${col} fill="none" stroke-width="${u(w)}" stroke-linecap="round" d="M${u(x0)} ${u(y0)}L${u(x1)} ${u(y1)}"/>`;
  }
  if (op[0] === 'set') {
    // a detail cell (bib number, buckle, glint) stays a small rounded square
    const [, x, y, c] = op;
    return `<rect ${fillAttr(c)} x="${u(Math.floor(x))}" y="${u(Math.floor(y))}" width="${u(1)}" height="${u(1)}" rx="${u(0.3)}"/>`;
  }
  const [, cx, cy, r, c] = op;
  return `<circle ${outline ? `fill="${PALETTE[OUTLINE]}"` : fillAttr(c)} cx="${u(cx)}" cy="${u(cy)}" r="${u(r + (outline ? RIM : 0))}"/>`;
}

export function vectorSvg(p: Pose, o: OrigFrame): HdFrame {
  const f = frameOf(p, o);
  // details (single cells) get no outline of their own
  const rim = p.layers.flatMap((l) => l.ops.filter((op) => op[0] !== 'set' && !(op[0] === 'shape' && op[3] === INNER)).map((op) => opSvg(op, true)));
  const body = p.layers.map((l) => `<g id="${l.id}" inkscape:label="${l.id}" inkscape:groupmode="layer">${l.ops.map((op) => opSvg(op, false)).join('')}</g>`);
  return { ...f, svg: svgOpen(f, axisAttrs(p)) + `<g id="outline" inkscape:label="outline" inkscape:groupmode="layer">${rim.join('')}</g>\n${body.join('\n')}\n</svg>\n` };
}

