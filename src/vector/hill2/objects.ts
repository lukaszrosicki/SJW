// The parts of the hill that are not surfaces: the railing (with lamps) along the inrun, the barrier along the landing hill and
// the distance boards; and the two sizes the HillVisualBuilder shares with them. They keep their first (V1) look until stage 4.
import { distanceBoards, type ArtInput } from '../input';
import { Painter, Path, round2, type Pt } from '../path';
import type { VecPalette } from '../palette';
import { railOf, type MarkStyle, type RailKind, type RailLook, type RailPlace, type VectorRecipe } from '../recipe';
import { parseColour, hexOf, withAlpha } from '../light/colour';
import { clamp, sample } from '../curve';
import { type HillLines, type SceneFrame } from '../frame';

/** depth of the white track below the inrun profile, px */
export const TRACK = 3.6;
/** the barrier along the landing hill: its top rail above the profile, px */
const BARRIER = 6;
const RAIL = 5.5;
const STEP = 3;

/** where the solid end of the inrun begins: the last part stands on a wall down to the ground, the rest on pillars */
export const solidFrom = (l: HillLines): number => l.edge - clamp((l.edge - l.start) * 0.3, 40, 140);

/** the lines of the hill with the scale of the world: the barriers are set in metres */
export type RailLines = HillLines & { mPerPx: number };

/** default ends of the barriers, px from the take-off edge, and their default height, px */
const INRUN_GAP = 10;
const LANDING_GAP = 22;
const RAIL_HEIGHT: Record<RailPlace, number> = { inrun: RAIL, landing: BARRIER };

/** the columns a barrier of a place may reach: nearest the take-off edge, and farthest from it */
const reach = (lines: RailLines, at: RailPlace, start: number): [near: number, far: number] =>
  at === 'inrun' ? [lines.edge - 1, start] : [lines.edge + 1, lines.end];

/** straight line from the take-off edge to the point of the profile at column x, metres */
const chord = (lines: RailLines, at: RailPlace, x: number): number =>
  Math.hypot(x - lines.edge, (at === 'inrun' ? lines.inrun : lines.landing)(x) - lines.inrun(lines.edge)) * lines.mPerPx;

/** the column `metres` of straight line from the edge, kept between `near` and `far` */
function columnAt(lines: RailLines, at: RailPlace, metres: number, near: number, far: number): number {
  if (metres <= chord(lines, at, near)) return near;
  if (metres >= chord(lines, at, far)) return far;
  let a = near;
  let b = far;
  for (let i = 0; i < 40; i++) {
    const mid = (a + b) / 2;
    if (chord(lines, at, mid) < metres) a = mid;
    else b = mid;
  }
  return round2(a);
}

export interface RailPlan {
  kind: RailKind;
  /** the columns it stands between */
  left: number;
  right: number;
  /** px above the profile */
  height: number;
  /** the user's colour and opacity of a net or of panes */
  look?: RailLook;
}

/** the barrier of a place as it is drawn; `start`: where the inrun begins (before it when it is drawn on to the edge) */
export function railPlan(r: VectorRecipe, at: RailPlace, lines: RailLines, start = lines.start): RailPlan | null {
  const kind = railOf(r, at);
  const set = r.railSpans?.[at];
  const [near, far] = reach(lines, at, start);
  const a = set?.from === undefined ? (at === 'inrun' ? lines.edge - INRUN_GAP : lines.edge + LANDING_GAP) : columnAt(lines, at, set.from, near, far);
  const b = set?.to === undefined ? far : columnAt(lines, at, set.to, near, far);
  const [left, right] = at === 'inrun' ? [b, a] : [a, b];
  const height = set?.height === undefined ? RAIL_HEIGHT[at] : set.height / lines.mPerPx;
  // the default landing barrier needs some room, a chosen section only has to be visible
  const least = set?.from === undefined && set?.to === undefined && at === 'landing' ? 20 : 4;
  const look = r.railLooks?.[at];
  return kind === 'none' || right - left < least ? null : { kind, left, right, height, ...(look ? { look } : {}) };
}

/** `from`: where the barrier begins when the inrun is drawn on beyond its start (the lamps keep their places) */
export function inrunRailing(g: Painter, pal: VecPalette, r: VectorRecipe, lines: RailLines, from = lines.start): void {
  const { start, edge, inrun } = lines;
  const plan = railPlan(r, 'inrun', lines, from);
  if (plan) drawRail(g, pal, plan, inrun, 'inrun');
  // the lamps stand on their own poles: they stay whatever the barrier is
  if (!r.lamps) return;
  const end = edge - INRUN_GAP;
  for (let x = start + 30; x < end - 6; x += 57) {
    const under = plan && x >= plan.left && x <= plan.right ? plan.height : 0;
    const y = inrun(x) - Math.max(RAIL, under) - 3.5;
    g.line([[x, inrun(x) - under], [x, y]], pal.steel.rail, 0.8);
    g.fill(new Path().circle(x, y, 7), { kind: 'radial', x, y, r: 7, stops: [[0, pal.lamp.glow], [1, pal.lamp.glowOut]] });
    g.fill(new Path().circle(x, y, 1.5), pal.lamp.core);
  }
}

export function barrier(g: Painter, pal: VecPalette, r: VectorRecipe, lines: RailLines): void {
  const plan = railPlan(r, 'landing', lines);
  if (plan) drawRail(g, pal, plan, lines.landing, 'landing');
}

type Line = (x: number) => number;

/** a band between two heights over the line */
function over(g: Painter, line: Line, from: number, to: number, lo: number, hi: number, paint: string): void {
  g.poly([...sample((x) => line(x) - hi, from, to, STEP), ...sample((x) => line(x) - lo, from, to, STEP).reverse()], paint);
}

const along = (line: Line, from: number, to: number, d: number): Pt[] => sample((x) => line(x) - d, from, to, STEP);

/** upright posts from the line up to `height`, the first at `from` and one every `gap` px */
function posts(g: Painter, line: Line, from: number, to: number, height: number, gap: number, paint: string, width: number): void {
  const p = new Path();
  for (let x = from; x <= to; x += gap) p.move(x, line(x)).line(x, line(x) - height);
  g.stroke(p, paint, width);
}

function drawRail(g: Painter, pal: VecPalette, plan: RailPlan, line: Line, at: RailPlace): void {
  const { left, right, height: h } = plan;
  switch (plan.kind) {
    case 'metal': {
      // the inrun and the landing hill have their own look of the metal rail (V1)
      const inrun = at === 'inrun';
      if (inrun) {
        const p = new Path();
        for (let x = left + 3; x < right; x += 9) p.move(x, line(x)).line(x, line(x) - h);
        g.stroke(p, pal.steel.rail, 0.6);
      } else posts(g, line, left, right, h, 11, pal.steel.rail, 0.75);
      g.line(along(line, left, right, h), pal.steel.rail, inrun ? 0.85 : 1, { join: 'round' });
      g.line(along(line, left, right, h * 0.55), pal.steel.rail, inrun ? 0.45 : 0.5, { join: 'round' });
      break;
    }
    case 'wood':
      fence(g, pal, line, left, right, h);
      break;
    case 'net':
      net(g, pal, line, left, right, h, plan.look);
      break;
    case 'panels':
      panels(g, pal, line, left, right, h);
      break;
    case 'glass':
      glass(g, pal, line, left, right, h, plan.look);
      break;
  }
}

/** a colour a little closer to white */
function paler(colour: string, by: number): string {
  const c = parseColour(colour)!;
  const up = (v: number): number => v + (255 - v) * by;
  return hexOf({ r: up(c.r), g: up(c.g), b: up(c.b) });
}

/** a safety net on posts (orange by default): a diamond mesh under a solid band */
function net(g: Painter, pal: VecPalette, line: Line, from: number, to: number, h: number, look: RailLook = {}): void {
  const solid = look.opacity ?? 1;
  const through = (c: string): string => (solid < 1 ? withAlpha(c, solid) : c);
  const meshColour = through(look.color ?? pal.net.mesh);
  const bandColour = through(look.color ? paler(look.color, 0.15) : pal.net.band);
  const mesh = new Path();
  const cell = 2.6;
  const top = h * 0.82;
  for (let x = from; x < to - 0.5; x += cell) {
    const x2 = Math.min(to, x + cell * 1.6);
    mesh.move(x, line(x) - 0.4).line(x2, line(x2) - top);
    mesh.move(x, line(x) - top).line(x2, line(x2) - 0.4);
  }
  g.stroke(mesh, meshColour, 0.42);
  g.line(along(line, from, to, 0.5), meshColour, 0.5, { join: 'round' });
  over(g, line, from, to, top, h, bandColour);
  posts(g, line, from + 0.5, to, h + 0.8, 17, pal.net.post, 0.9);
}

/** closed panels in changing colours (no texts or brands, docs/14) */
function panels(g: Painter, pal: VecPalette, line: Line, from: number, to: number, h: number): void {
  const wide = 15;
  for (let a = from, i = 0; a < to - 1; a += wide, i++) {
    const b = Math.min(to, a + wide);
    over(g, line, a, b, -0.4, h, pal.panels.colours[i % pal.panels.colours.length]!);
    g.line([[a, line(a) + 0.4], [a, line(a) - h]], pal.panels.joint, 0.45);
  }
  g.line(along(line, from, to, h), pal.panels.cap, 0.9, { join: 'round' });
}

/** clear panes between thin posts, with a slanted glint on each */
function glass(g: Painter, pal: VecPalette, line: Line, from: number, to: number, h: number, look: RailLook = {}): void {
  const wide = 18;
  over(g, line, from, to, 0.6, h, withAlpha(look.color ?? pal.glass.pane, look.opacity ?? pal.glass.opacity));
  const glint = new Path();
  for (let a = from; a + wide * 0.6 < to; a += wide) glint.move(a + wide * 0.3, line(a + wide * 0.3) - 1.2).line(a + wide * 0.55, line(a + wide * 0.55) - h * 0.85);
  g.stroke(glint, pal.glass.glint, 0.6);
  posts(g, line, from + 0.4, to, h, wide, pal.glass.frame, 0.8);
  g.line(along(line, from, to, h), pal.glass.frame, 0.9, { join: 'round' });
}

/**
 * The wooden barrier: closed boards from the snow up to `height` px over the line, posts in front of them and a cap on top.
 * Nothing shows through it.
 */
function fence(g: Painter, pal: VecPalette, line: (x: number) => number, from: number, to: number, height: number): void {
  if (to - from < 4) return;
  const w = pal.fence;
  const at = (d: number): Pt[] => sample((x) => line(x) - d, from, to, STEP);
  const board = (lo: number, hi: number, paint: string): void => g.poly([...at(hi), ...at(lo).reverse()], paint);
  board(-0.4, height, w.board);
  board(height * 0.66, height, w.boardLit);
  g.line(at(height * 0.66), w.joint, 0.45, { join: 'round' });
  g.line(at(height * 0.33), w.joint, 0.45, { join: 'round' });
  const posts = new Path();
  const post = (x: number): void => {
    posts.poly([[x - 0.8, line(x - 0.8) + 0.4], [x - 0.8, line(x - 0.8) - height - 0.9], [x + 0.8, line(x + 0.8) - height - 0.9], [x + 0.8, line(x + 0.8) + 0.4]]);
  };
  for (let x = from + 0.8; x < to - 4; x += 11) post(x);
  post(to - 0.8);
  g.fill(posts, w.post);
  g.line(at(height + 0.2), w.cap, 0.75, { join: 'round' });
}

/** the distances that get a board or a line; K and HS are marked */
function distances(input: ArtInput): { x: number; m: number; mark: 'k' | 'hs' | null }[] {
  const step = input.kr >= 160 ? 20 : 10;
  const kAt = Math.round(input.kr / step) * step;
  const hsAt = Math.floor(input.hs / step) * step;
  // small hills: the first boards would crowd the take-off
  return distanceBoards(input, step)
    .filter((d) => d.m >= input.kr * 0.4)
    .map((d) => ({ ...d, mark: d.m === kAt ? ('k' as const) : d.m === hsAt ? ('hs' as const) : null }));
}

/** how deep a short line reaches into a white side `side` px deep */
const tickDepth = (side: number): number => Math.max(3, Math.min(6, side * 0.55));

export function boards(g: Painter, pal: VecPalette, r: VectorRecipe, frame: SceneFrame, lines: RailLines): void {
  const style = r.boardStyle ?? 'post';
  const b = pal.board;
  const plan = railPlan(r, 'landing', lines);
  for (const d of distances(frame.input)) {
    const x = d.x;
    const foot = lines.landing(x);
    const text = String(Math.round(d.m));
    const face = d.mark === 'k' ? b.k : d.mark === 'hs' ? b.hs : b.face;
    const ink = d.mark ? b.kInk : b.ink;
    if (style === 'post') {
      const w = text.length * 4.2 + 4;
      // a taller barrier lifts the plate over itself
      const top = foot - Math.max(BARRIER, plan && x >= plan.left && x <= plan.right ? plan.height : 0) - 10;
      g.line([[x, foot], [x, top + 7]], b.post, 1);
      g.rect(x - w / 2, top, w, 8, face);
      g.text(text, x, top + 4.2, 6.4, ink);
    } else if (style === 'low') {
      const w = text.length * 3.5 + 2.6;
      const top = foot - 7.4;
      for (const px of [x - w / 2 + 1, x + w / 2 - 1]) g.line([[px, lines.landing(px)], [px, top + 5]], b.post, 0.8);
      g.rect(x - w / 2 - 0.5, top - 0.5, w + 1, 6.6, b.post);
      g.rect(x - w / 2, top, w, 5.6, face);
      g.text(text, x, top + 3, 4.8, ink);
    } else {
      // a flat plate on the white side: its edges follow the slope, the figures stay level
      const w = text.length * 3.3 + 2.4;
      const side = lines.lip(x) - foot;
      // under a short line when there is one and the side is deep enough for both
      const from = r.marks === 'ticks' && side >= tickDepth(side) + 8 ? tickDepth(side) + 1.8 : 1.3;
      const deep = Math.max(5, Math.min(6.4, side - from - 0.3));
      const corner = (px: number, d2: number): Pt => [px, lines.landing(px) + d2];
      g.poly([corner(x - w / 2, from), corner(x + w / 2, from), corner(x + w / 2, from + deep), corner(x - w / 2, from + deep)], d.mark ? face : pal.mark.ink);
      g.text(text, x, foot + from + 0.2 + deep / 2, Math.min(4.6, deep - 0.8), d.mark ? b.kInk : b.face);
    }
  }
}

/** lines across the white side of the landing hill at the same distances as the boards */
export function distanceMarks(g: Painter, pal: VecPalette, r: VectorRecipe, frame: SceneFrame, lines: RailLines): void {
  const style: MarkStyle | undefined = r.marks;
  if (!style) return;
  for (const d of distances(frame.input)) {
    const x = d.x;
    const top = lines.landing(x);
    const side = lines.lip(x) - top;
    const colour = d.mark === 'k' ? pal.mark.k : d.mark === 'hs' ? pal.mark.hs : pal.mark.line;
    const deep = style === 'bars' ? side - 0.6 : tickDepth(side);
    // square to the slope, as painted on the snow
    const lean = ((lines.landing(x + 3) - lines.landing(x - 3)) / 6) * deep * 0.5;
    const width = (style === 'bars' ? 1.3 : 1.5) * (d.mark ? 1.35 : 1);
    // the lower end is measured in its own column, so a leaning line does not reach out of the white side
    const bx = x - lean;
    const by = style === 'bars' ? lines.lip(bx) - 0.6 : lines.landing(bx) + 0.7 + deep;
    g.line([[x, top + 0.7], [bx, by]], colour, width);
    // numbers at the lines; a flat plate on the same side already says them
    if (!r.markNumbers || (r.boards && r.boardStyle === 'side')) continue;
    const size = 4.6;
    const ink = d.mark ? colour : pal.mark.ink;
    // right under a short line; halfway down a long one, beside it
    if (style === 'ticks') g.text(String(Math.round(d.m)), bx, by + size * 0.8, size, ink);
    else g.text(String(Math.round(d.m)), (x + bx) / 2 + 7, (top + by) / 2 + 2, size, ink);
  }
}
