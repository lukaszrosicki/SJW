// Scenery 2.0, stage 1: HillVisualBuilder. The hill itself drawn from a few primitives — a BAND (a curve and a vertical thickness),
// a CLOSED PATH between two curves and a MODULE (pillar, brace bay, deck, cabin) — on top of the read-only ProfileAdapter.
// Rules (SPECIFICATION §1–2):
//   * the top edge of every riding surface is the profile polyline itself (the SVG vertices the physics reads), never resampled;
//   * nothing is drawn as many parallel lines to fake a fill: tones are bands, not strokes;
//   * offsets are vertical, so a band never self-intersects on the curve of the inrun or at the edge;
//   * modules are spaced and sized in metres of the world (geo.px), not in screen pixels; the profile is never bent to fit them.
// The railing, the barrier, the lamps and the distance boards are in objects.ts. Pure and deterministic (no random at all).
import { solidFrom, TRACK, inrunRailing, barrier, boards, distanceMarks } from './objects';
import { knollPatterns } from './knoll';
import { between, clamp, sample, span, yOf, type Fn } from '../curve';
import { manualShape } from '../manualShape';
import type { SceneFrame } from '../frame';
import type { VecPalette } from '../palette';
import { Painter, Path, type Pt } from '../path';
import type { VectorRecipe } from '../recipe';
import type { HillGeometry } from './adapter';
import type { HillTones } from './palette';
import { partTones, type SubPart, type Substructure } from './substructure';

/** the roles a v2 hill uses (SVG export, tests) */
export const HILL_ROLES = [
  'terrain', 'terrain-shade', 'support', 'brace', 'support-foot', 'tower', 'tower-glass', 'deck', 'inrun-beam', 'inrun-wall',
  'foundation', 'snow-surface', 'snow-shade', 'inrun-track', 'inrun-groove', 'railing', 'barrier', 'board', 'mark', 'knoll', 'drift', 'rock', 'tree',
] as const;
export type HillRole = (typeof HILL_ROLES)[number];

/** roles whose shapes form the riding surface or hang below it: none of them may stick out above the profile */
export const BELOW_PROFILE: readonly HillRole[] = ['foundation', 'snow-surface', 'snow-shade', 'inrun-track', 'inrun-groove', 'inrun-beam'];

const STEP = 3;

/**
 * Smoothed visual curves of the builder (never the profile). frame.ts' ground jumps at the take-off edge and the foundation
 * line can kink where the base-hill guide starts; V1 hid that under drifts. Here:
 *   terrainTop: a min filter (±16 px) then a box average (±8 px) of the ground: never LOWER than the ground anywhere, so no gap
 *               can open between the terrain and the hill above it, and the step becomes a slope;
 *   foundationBottom: a box average (±8 px) of the band bottom, kept at least 6 px under the snow lip.
 */
export interface BuilderCurves {
  terrainTop: Fn;
  foundationBottom: Fn;
}

function smoothed(f: Fn, a: number, b: number, radius: number, mode: 'avg' | 'min'): Fn {
  const xs = span(a - radius, b + radius, 2);
  const ys = xs.map(f);
  const r = Math.round(radius / 2);
  const out: Pt[] = xs.map((x, i) => {
    let acc = mode === 'min' ? Infinity : 0;
    let cnt = 0;
    for (let j = Math.max(0, i - r); j <= Math.min(ys.length - 1, i + r); j++) {
      acc = mode === 'min' ? Math.min(acc, ys[j]!) : acc + ys[j]!;
      cnt++;
    }
    return [x, mode === 'min' ? acc : acc / cnt] as Pt;
  });
  return yOf(out);
}

export function builderCurves(geo: HillGeometry): BuilderCurves {
  const a = -40;
  const b = geo.w + 40;
  const soft = smoothed(smoothed(geo.ground, a - 24, b + 24, 16, 'min'), a, b, 8, 'avg');
  // the filters run on a 2 px grid: a feature of the ground narrower than that could still poke above them
  const terrainTop: Fn = (x) => Math.min(soft(x), geo.ground(x));
  const band = smoothed(geo.bandBottom, geo.edge, geo.end, 8, 'avg');
  // never above the terrain: with a wide white side the two smoothings can differ by a pixel or two, and a gap would open
  return { terrainTop, foundationBottom: (x) => Math.max(band(x), geo.lip(x) + 6, terrainTop(x)) };
}

const shift =(pts: readonly Readonly<Pt>[], dy: number): Pt[] => pts.map((p) => [p[0], p[1] + dy] as Pt);
/** a band below a curve given by its vertices: from the curve down by `a`…`b` px (vertical) */
const band = (pts: readonly Readonly<Pt>[], a: number, b: number): Pt[] => between(shift(pts, a), shift(pts, b));

// ---------------------------------------------------------------- terrain (layer "ground")

/** the terrain the hill stands on: one closed path from the ground curve down, in three tones, and the shadow of the landing hill */
export function hillTerrain(g: Painter, t: HillTones, geo: HillGeometry): void {
  const { w, h } = geo;
  const ground = builderCurves(geo).terrainTop;
  const top = sample(ground, -8, w + 8, 4);
  const bottom: Pt[] = [[w + 8, h + 8], [-8, h + 8]];
  g.as('terrain', () => {
    g.poly([...top, ...bottom], t.terrain.low);
    g.poly(between(top, sample((x) => Math.min(ground(x) + 46, h + 8), -8, w + 8, 4)), t.terrain.mid);
    g.poly(between(top, sample((x) => ground(x) + 9, -8, w + 8, 4)), t.terrain.lit);
  });
  // the landing hill throws a soft shadow on the snow under it
  const a = geo.edge + 1;
  g.as('terrain-shade', () => g.poly(between(sample(ground, a, geo.end, STEP), sample((x) => ground(x) + 5, a, geo.end, STEP)), t.terrain.shade));
}

// ---------------------------------------------------------------- modules

/** the theme's tones with the recipe's own colour and texture of each part of the substructure */
interface Parts {
  tones: HillTones;
  /** lays the texture of a part over a polygon of it, when it has one */
  texture(g: Painter, part: SubPart, pts: readonly Pt[]): void;
}

function partsOf(t: HillTones, s: Substructure | undefined, part: SubPart): Parts {
  const key = part === 'wall' ? 'concrete' : part === 'supports' ? 'steel' : 'structure';
  return {
    tones: s?.colours?.[part] ? { ...t, [key]: partTones(t, s, part) } : t,
    texture(g, p, pts) {
      const tex = s?.textures?.[p];
      if (tex) g.texture(new Path().poly(pts), tex.file, tex.w, tex.h);
    },
  };
}

/** a leg from `top` down to the line of the slope: it ends exactly on it, so it seems to go on behind the slope */
function pillar(g: Painter, parts: Parts, x: number, w: number, top: Fn, ground: Fn): void {
  const mid = x + w * 0.45;
  const t = parts.tones;
  const foot = (px: number): Pt => [px, Math.max(ground(px), top(px))];
  g.as('support', () => {
    g.poly([[x, top(x)], [mid, top(mid)], foot(mid), foot(x)], t.steel.lit);
    g.poly([[mid, top(mid)], [x + w, top(x + w)], foot(x + w), foot(mid)], t.steel.face);
    parts.texture(g, 'supports', [[x, top(x)], [x + w, top(x + w)], foot(x + w), foot(mid), foot(x)]);
  });
}

// ---------------------------------------------------------------- the inrun

/** the deck at the top of the inrun and a simple start cabin behind it (sizes in metres) */
function startTower(g: Painter, t: HillTones, geo: HillGeometry, c: BuilderCurves, cabin: boolean, leg: Parts | null): void {
  const x = geo.start;
  const y = geo.inrun(x);
  const deckW = clamp(geo.px(6), 14, 40);
  const left = Math.max(1, x - deckW);
  const deckH = clamp(geo.px(0.8), 2.4, 5);
  // the leg under the deck
  if (leg) pillar(g, leg, left + 1.5, clamp(geo.px(1.2), 3.5, 7), () => y + deckH, c.terrainTop);
  const deck = (): void => {
    g.as('deck', () => {
      g.rect(left, y, x - left + 1, deckH * 0.4, t.wood.lit);
      g.rect(left, y + deckH * 0.4, x - left + 1, deckH * 0.6, t.wood.dark);
    });
  };
  if (!cabin) {
    deck();
    return;
  }
  // the cabin stands on the deck, its back to the left edge
  const cw = deckW * 0.72;
  const ch = clamp(geo.px(3.4), 10, 22);
  const cx = left + 1;
  const cy = y - ch;
  g.as('tower', () => {
    g.rect(cx, cy, cw, ch, t.wood.face);
    g.rect(cx, cy, cw * 0.18, ch, t.wood.lit);
    // the roof: a slab with snow on it
    g.rect(cx - 1.2, cy - 2.2, cw + 2.4, 2.2, t.structure.face);
    g.rect(cx - 1.2, cy - 3.6, cw + 2.4, 1.4, t.snow.lit);
  });
  g.as('tower-glass', () => {
    g.rect(cx + cw * 0.26, cy + ch * 0.2, cw * 0.64, ch * 0.42, t.glass.face);
    g.poly([[cx + cw * 0.3, cy + ch * 0.62], [cx + cw * 0.5, cy + ch * 0.2], [cx + cw * 0.62, cy + ch * 0.2], [cx + cw * 0.42, cy + ch * 0.62]], t.glass.lit);
  });
  deck();
}

/**
 * The inrun drawn on to the left edge of the picture: beyond the first point of the profile the track and the beam go on
 * straight, with the slope they have there. Only the drawing: what the physics reads is the profile.
 */
function toEdge(geo: HillGeometry): HillGeometry {
  const { start } = geo;
  const from = -8;
  if (start <= from) return geo;
  const slope = (geo.inrun(start + 10) - geo.inrun(start)) / 10;
  const depth = geo.rampBase(start + 1) - geo.inrun(start + 1);
  const inrun: Fn = (x) => (x < start ? geo.inrun(start) + (x - start) * slope : geo.inrun(x));
  return { ...geo, start: from, inrun, rampBase: (x) => (x < start ? inrun(x) + depth : geo.rampBase(x)), inrunTop: [[from, inrun(from)] as Pt, ...geo.inrunTop] };
}

function inrunSupports(g: Painter, base: HillTones, s: Substructure | undefined, geo: HillGeometry, c: BuilderCurves): void {
  const pylon = geo.guides['ramp-pylon'];
  if (pylon) {
    // the concrete pylon variant (guide ramp-pylon): its filled outline as it is
    const wall = partsOf(base, s, 'wall');
    g.as('support', () => {
      g.poly(pylon.pts, wall.tones.concrete.face);
      wall.texture(g, 'wall', pylon.pts);
    });
    return;
  }
  const parts = partsOf(base, s, 'supports');
  const { start } = geo;
  const solid = solidFrom(geo);
  const under: Fn = (x) => geo.rampBase(x) - 1;
  const legW = clamp(geo.px(1.6), 4.5, 8);
  // the tower under the start: two legs
  const tw = clamp(geo.px(7), 16, 34);
  const legs = [start + 2, start + 2 + tw];
  legs.forEach((x) => pillar(g, parts, x, legW, under, c.terrainTop));
  // single pillars every ~9 m down to the solid end
  const gap = clamp(geo.px(9), 26, 60);
  for (let x = legs[1]! + gap; x < solid - gap * 0.4; x += gap) pillar(g, parts, x, legW * 0.8, under, c.terrainTop);
}

/** the beam that carries the track, and the solid wall under its end, flush with the take-off edge */
function inrunBody(g: Painter, base: HillTones, s: Substructure | undefined, geo: HillGeometry, c: BuilderCurves, solid: number): void {
  const { start, edge } = geo;
  const beam = partsOf(base, s, 'beam');
  const wall = partsOf(base, s, 'wall');
  const t = beam.tones;
  const top = shift(geo.inrunTop, TRACK);
  const bottom = sample(geo.rampBase, start, edge, STEP);
  g.as('inrun-beam', () => {
    g.poly(between(top, bottom), t.structure.face);
    beam.texture(g, 'beam', between(top, bottom));
    g.poly(between(top, shift(geo.inrunTop, TRACK + 1.8)), t.structure.lit);
    g.poly(between(sample((x) => geo.rampBase(x) - 1.6, start, edge, STEP), bottom), t.structure.dark);
  });
  // the wall ends on the line of the slope
  const foot: Fn = (x) => Math.max(geo.rampBase(x) + 2, c.terrainTop(x));
  const wallTop = sample((x) => geo.rampBase(x) - 0.8, solid, edge, STEP);
  const wallBot = sample(foot, solid, edge, STEP);
  g.as('inrun-wall', () => {
    const w = wall.tones.concrete;
    g.poly(between(wallTop, wallBot), w.face);
    wall.texture(g, 'wall', between(wallTop, wallBot));
    // the lit face of the take-off edge
    g.poly([[edge - 3, geo.inrun(edge - 3) + TRACK], [edge, geo.inrun(edge) + TRACK], [edge, foot(edge)], [edge - 3, foot(edge - 3)]], w.lit);
  });
}

function inrunTrack(g: Painter, t: HillTones, geo: HillGeometry): void {
  g.as('inrun-track', () => g.poly(band(geo.inrunTop, 0, TRACK), t.snow.lit));
  g.as('inrun-groove', () => g.poly(band(geo.inrunTop, 1.0, 1.7), t.snow.groove));
}

// ---------------------------------------------------------------- the landing hill

/** the hanging variant (guides hill-ground and hill-supports): their filled outlines */
function hanging(g: Painter, t: HillTones, s: Substructure | undefined, geo: HillGeometry): void {
  const under = geo.guides['hill-ground'];
  const cols = s?.file ? undefined : geo.guides['hill-supports'];
  if (under) g.as('terrain', () => g.poly(under.pts, t.terrain.mid));
  if (!cols) return;
  const wall = partsOf(t, s, 'wall');
  g.as('support', () => {
    g.poly(cols.pts, wall.tones.concrete.face);
    wall.texture(g, 'wall', cols.pts);
  });
}

function landing(g: Painter, t: HillTones, s: Substructure | undefined, geo: HillGeometry, c: BuilderCurves): void {
  const a = geo.edge;
  const top = geo.landingTop as Pt[];
  const lip = sample(geo.lip, a, geo.end, STEP);
  const bottom = sample(c.foundationBottom, a, geo.end, STEP);
  const parts = partsOf(t, s, 'foundation');
  if (!s?.file) g.as('foundation', () => {
    const t = parts.tones;
    g.poly(between(lip, bottom), t.structure.face);
    parts.texture(g, 'foundation', between(lip, bottom));
    g.poly(between(lip, sample((x) => geo.lip(x) + 2.4, a, geo.end, STEP)), t.structure.dark);
    g.poly(between(sample((x) => c.foundationBottom(x) - 2, a, geo.end, STEP), bottom), t.structure.lit);
  });
  g.as('snow-surface', () => g.poly(between(top, lip), t.snow.lit));
  // the lower part of the white side, in shade: a band, not lines
  g.as('snow-shade', () => {
    g.poly(between(sample((x) => geo.landing(x) + (geo.lip(x) - geo.landing(x)) * 0.5, a, geo.end, STEP), lip), t.snow.soft);
    g.poly(between(sample((x) => geo.landing(x) + (geo.lip(x) - geo.landing(x)) * 0.82, a, geo.end, STEP), lip), t.snow.shade);
  });
}

// ---------------------------------------------------------------- the whole hill (layer "hill")

export interface HillBuildOptions {
  /** the start cabin and deck */
  tower: boolean;
  /** pillars and braces under the inrun (the solid wall always stays) */
  supports: boolean;
}

export const DEFAULT_BUILD: HillBuildOptions = { tower: true, supports: true };

/** back to front: supports and tower, the inrun body, the landing hill, the riding snow, then the objects (railing, boards) */
export function hillStructure(g: Painter, t: HillTones, pal: VecPalette, geo: HillGeometry, frame: SceneFrame, r: VectorRecipe, o: HillBuildOptions = DEFAULT_BUILD): void {
  const c = builderCurves(geo);
  const s = r.substructure;
  hanging(g, t, s, geo);
  // the user's picture stands in for the whole substructure, behind everything else of the hill
  const own = s?.file;
  if (own) g.as('substructure', () => g.shapes.push({ ...manualShape(own, geo.w, geo.h), role: 'substructure' }));
  const supports = !own && o.supports && r.inrunSupports !== false;
  // an inrun that runs out of the picture has nothing behind it
  const top = !o.tower || r.inrunToEdge ? 'none' : (r.inrunTop ?? 'tower');
  const run = r.inrunToEdge ? toEdge(geo) : geo;
  if (supports) inrunSupports(g, t, s, geo, c);
  if (top !== 'none') startTower(g, t, geo, c, top === 'tower', supports ? partsOf(t, s, 'supports') : null);
  g.as('barrier', () => barrier(g, pal, r, geo));
  const showBoards = (): void => g.as('board', () => boards(g, pal, r, frame, geo));
  // a flat plate lies on the white side of the landing hill, the others stand behind it
  const flat = r.boardStyle === 'side';
  if (r.boards && !flat) showBoards();
  landing(g, t, s, geo, c);
  g.as('knoll', () => knollPatterns(g, r.knoll, geo));
  g.as('mark', () => distanceMarks(g, pal, r, frame, geo));
  if (r.boards && flat) showBoards();
  if (!own) inrunBody(g, t, s, run, c, solidFrom(geo));
  inrunTrack(g, t, run);
  g.as('railing', () => inrunRailing(g, pal, r, { ...geo, inrun: run.inrun }, run.start));
}
