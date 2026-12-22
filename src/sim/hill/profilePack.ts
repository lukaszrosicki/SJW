// H1: a hill drawn by hand — profile SVG in SIM GRID PIXELS (docs/06 §H1) -> HillDefinition.
// Convention: viewBox = the whole canvas (margins included); blue #0000FF = inrun, red #FF0000 vertical stroke = take-off edge
// (x = edge column, top end = edge row), black #000000 = landing slope and run-out. Pure (no DOM): tiny tag tokenizer, no dependencies.
// The physics is untouched: the result is plain HillDefinition data (metres), like K5.
import { HILL_SCHEMA_VERSION, HILL_WIDTH, PROFILE_COLUMNS, profileFromMeters, type HillDefinition } from './definition';
import { analyzeHill, type HillReport, type Pt } from './analysis';
import { idealStats, type IdealStats } from '../ideal';
import { pathToPoints } from './profileSvg';

/** numbers that come from HILLBASE.SKI (or the tuner) */
export interface PackBase {
  kr: number;
  hs?: number;
  /** H2: P in metres of chord; information only (the physics and the points use K) */
  p?: number;
  pk: number;
  plsave: number;
  vxfinal: number;
  gates?: number;
}

export interface PackImportOptions {
  id: string;
  name: string;
  author?: string;
  /** moves the whole physics profile (edge, start, ground) on the grid, px; the SVG stays as drawn */
  offset?: { dx: number; dy: number };
  /** H2: where the jumper sits on the bar, canvas px from the left (before `offset`); default = start of the drawn inrun + 10 */
  startX?: number;
}

export type LineKind = 'inrun' | 'edge' | 'landing';

export interface PackLines {
  inrun: Pt[][];
  landing: Pt[][];
  /** the red stroke: x, top y, bottom y (px) */
  edge: { x: number; y1: number; y2: number } | null;
}

export interface PackImport {
  def: HillDefinition;
  report: HillReport;
  /** canvas size = viewBox, grid px */
  canvas: { w: number; h: number };
  /** the drawn lines in canvas px (for the overlay) */
  lines: PackLines;
  /** the profile in canvas px as the physics sees it (after joining and the left extension) */
  profilePx: Pt[];
  warnings: string[];
}

export class PackProfileError extends Error {}

type Mat = [number, number, number, number, number, number]; // a b c d e f (SVG matrix)
const IDENT: Mat = [1, 0, 0, 1, 0, 0];
const mul = (m: Mat, n: Mat): Mat => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];
const apply = (m: Mat, p: Pt): Pt => [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]];

function parseTransform(t: string | undefined, warn: (s: string) => void): Mat {
  let m = IDENT;
  if (!t) return m;
  for (const f of t.matchAll(/([a-zA-Z]+)\s*\(([^)]*)\)/g)) {
    const a = (f[2] as string).split(/[\s,]+/).filter(Boolean).map(Number);
    const name = (f[1] as string).toLowerCase();
    let n: Mat | null = null;
    if (name === 'translate') n = [1, 0, 0, 1, a[0] ?? 0, a[1] ?? 0];
    else if (name === 'scale') n = [a[0] ?? 1, 0, 0, a[1] ?? a[0] ?? 1, 0, 0];
    else if (name === 'matrix' && a.length === 6) n = a as Mat;
    else warn(`transform "${name}" is not supported (use translate/scale/matrix or flatten the transforms on export)`);
    if (n) m = mul(m, n);
  }
  return m;
}

// ---- colours ----
function parseColor(v: string | undefined): [number, number, number] | null {
  if (!v) return null;
  const s = v.trim().toLowerCase();
  let m = /^#([0-9a-f]{3})$/.exec(s);
  if (m) return [...(m[1] as string)].map((c) => parseInt(c + c, 16)) as [number, number, number];
  m = /^#([0-9a-f]{6})/.exec(s);
  if (m) return [0, 2, 4].map((i) => parseInt((m![1] as string).slice(i, i + 2), 16)) as [number, number, number];
  m = /^rgba?\(\s*([\d.]+%?)[\s,]+([\d.]+%?)[\s,]+([\d.]+%?)/.exec(s);
  if (m) return [1, 2, 3].map((i) => { const x = m![i] as string; return x.endsWith('%') ? (parseFloat(x) * 255) / 100 : parseFloat(x); }) as [number, number, number];
  const named: Record<string, [number, number, number]> = { blue: [0, 0, 255], red: [255, 0, 0], black: [0, 0, 0] };
  return named[s] ?? null;
}

/** blue / red / black with a generous tolerance (an export may shift the shade); anything else is not a profile line */
export function classifyColor(v: string | undefined): LineKind | null {
  const c = parseColor(v);
  if (!c) return null;
  const [r, g, b] = c;
  if (b >= 150 && r <= 110 && g <= 110) return 'inrun';
  if (r >= 150 && g <= 110 && b <= 110) return 'edge';
  if (r <= 70 && g <= 70 && b <= 70) return 'landing';
  return null;
}

/** fallback by layer / id / class names */
export function classifyName(name: string): LineKind | null {
  const n = name.toLowerCase();
  if (/takeoff|take-off|edge|prog|próg/.test(n)) return 'edge';
  if (/inrun|najazd|rozbieg/.test(n)) return 'inrun';
  if (/landing|outrun|zeskok|odjazd/.test(n)) return 'landing';
  return null;
}

// ---- tag tokenizer ----
interface Node {
  tag: string;
  attrs: Record<string, string>;
  matrix: Mat;
  /** names of this element and its ancestors (id, class, labels) */
  names: string;
  /** inherited / own style properties */
  style: Record<string, string>;
  hidden: boolean;
}

function parseStyleDecl(s: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const d of s.split(';')) {
    const i = d.indexOf(':');
    if (i > 0) out[d.slice(0, i).trim().toLowerCase()] = d.slice(i + 1).trim();
  }
  return out;
}

function cssRules(svg: string): Map<string, Record<string, string>> {
  const rules = new Map<string, Record<string, string>>();
  for (const sm of svg.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) {
    for (const r of (sm[1] as string).replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^}]*)\}/g)) {
      const decl = parseStyleDecl(r[2] as string);
      for (const sel of (r[1] as string).split(',')) {
        const k = sel.trim();
        rules.set(k, { ...(rules.get(k) ?? {}), ...decl });
      }
    }
  }
  return rules;
}

function* walk(svg: string, warn: (s: string) => void): Generator<Node> {
  const rules = cssRules(svg);
  const stack: Node[] = [];
  const clean = svg.replace(/<!--[\s\S]*?-->/g, '').replace(/<style\b[\s\S]*?<\/style>/gi, '');
  for (const m of clean.matchAll(/<(\/?)([a-zA-Z][\w:-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g)) {
    const [, closing, rawTag, rawAttrs, selfClose] = m as unknown as [string, string, string, string, string];
    const tag = rawTag.toLowerCase();
    if (closing) {
      if (stack.length && stack[stack.length - 1]!.tag === tag) stack.pop();
      continue;
    }
    const attrs: Record<string, string> = {};
    for (const a of rawAttrs.matchAll(/([a-zA-Z][\w:.-]*)\s*=\s*("([^"]*)"|'([^']*)')/g)) attrs[(a[1] as string).toLowerCase()] = (a[3] ?? a[4]) as string;
    const parent = stack[stack.length - 1];
    const style: Record<string, string> = { ...(parent?.style ?? {}) };
    const own: Record<string, string> = {};
    for (const cls of (attrs.class ?? '').split(/\s+/).filter(Boolean)) Object.assign(own, rules.get(`.${cls}`) ?? {}, rules.get(`${tag}.${cls}`) ?? {});
    Object.assign(own, rules.get(tag) ?? {});
    for (const k of ['stroke', 'display', 'visibility', 'opacity']) if (attrs[k] !== undefined) own[k] = attrs[k] as string;
    Object.assign(own, parseStyleDecl(attrs.style ?? ''));
    for (const k of ['stroke', 'display', 'visibility']) if (own[k] !== undefined) style[k] = own[k] as string;
    const node: Node = {
      tag,
      attrs,
      matrix: mul(parent?.matrix ?? IDENT, parseTransform(attrs.transform, warn)),
      names: `${parent?.names ?? ''} ${attrs.id ?? ''} ${attrs.class ?? ''} ${attrs['inkscape:label'] ?? ''} ${attrs['serif:id'] ?? ''} ${attrs['data-name'] ?? ''}`,
      style,
      hidden: (parent?.hidden ?? false) || own.display === 'none' || own.visibility === 'hidden',
    };
    if (!selfClose) stack.push(node);
    yield node;
  }
}

function pointsOf(n: Node): Pt[] | null {
  const num = (k: string): number => Number(n.attrs[k] ?? 0);
  switch (n.tag) {
    case 'path':
      return n.attrs.d ? pathToPoints(n.attrs.d, 0.5) : null;
    case 'line':
      return [[num('x1'), num('y1')], [num('x2'), num('y2')]];
    case 'polyline':
    case 'polygon': {
      const v = (n.attrs.points ?? '').trim().split(/[\s,]+/).map(Number);
      const out: Pt[] = [];
      for (let i = 0; i + 1 < v.length; i += 2) out.push([v[i] as number, v[i + 1] as number]);
      return out;
    }
    default:
      return null;
  }
}

const round6 = (v: number): number => Math.round(v * 1e6) / 1e6;

/** how far apart (px) two consecutive pieces may end/start before the import reports a gap */
const MAX_GAP_PX = 2;
/** X may step back by at most this much within a line (hand-drawn jitter) */
const MAX_BACKSTEP_PX = 0.5;

export function importPackProfile(svg: string, base: PackBase, opts: PackImportOptions): PackImport {
  const warnings: string[] = [];
  const root = /<svg\b[^>]*>/i.exec(svg);
  if (!root) throw new PackProfileError('this is not an SVG file (no <svg> element)');
  const rootAttrs: Record<string, string> = {};
  for (const a of root[0].matchAll(/([a-zA-Z][\w:.-]*)\s*=\s*"([^"]*)"/g)) rootAttrs[(a[1] as string).toLowerCase()] = a[2] as string;
  let vb = (rootAttrs.viewbox ?? '').trim().split(/[\s,]+/).map(Number);
  if (vb.length !== 4 || vb.some((v) => !Number.isFinite(v))) {
    const w = parseFloat(rootAttrs.width ?? '');
    const h = parseFloat(rootAttrs.height ?? '');
    if (!(w > 0 && h > 0)) throw new PackProfileError('the <svg> has no viewBox (and no width/height): the viewBox must be the whole canvas');
    warnings.push('no viewBox: width/height used as the canvas');
    vb = [0, 0, w, h];
  }
  const [vx, vy, cw, ch] = vb as [number, number, number, number];
  if (vx !== 0 || vy !== 0) warnings.push(`viewBox starts at (${vx}, ${vy}), not (0, 0): coordinates were shifted`);

  const lines: PackLines = { inrun: [], landing: [], edge: null };
  const reds: { x: number; y1: number; y2: number }[] = [];
  for (const n of walk(svg, (s) => warnings.push(s))) {
    if (n.hidden || !['path', 'line', 'polyline', 'polygon'].includes(n.tag)) continue;
    // the editor's guide lines (snow, base, bands, trees: src/vector/guides.ts) are for painting only, never part of the profile
    if (/^(snow|snow-split|base-hill|base-ramp|bands|trees|stands|town|fence)$/.test(n.attrs.id ?? '')) continue;
    let kind = classifyColor(n.style.stroke);
    if (kind === null) kind = classifyName(n.names);
    if (kind === null) continue;
    let pts: Pt[] | null;
    try {
      pts = pointsOf(n);
    } catch (e) {
      throw new PackProfileError(`${(e as Error).message}`);
    }
    if (!pts || pts.length < 2) continue;
    const p = pts.map((q) => {
      const r = apply(n.matrix, q);
      return [r[0] - vx, r[1] - vy] as Pt;
    });
    if (kind === 'edge') {
      const xs = p.map((q) => q[0]);
      const ys = p.map((q) => q[1]);
      if (Math.max(...xs) - Math.min(...xs) > 3) warnings.push('the red take-off stroke is not vertical (x spread > 3 px): its mean x is used');
      reds.push({ x: xs.reduce((a, b) => a + b, 0) / xs.length, y1: Math.min(...ys), y2: Math.max(...ys) });
    } else {
      // drawn right-to-left? turn it around
      if ((p[0] as Pt)[0] > (p[p.length - 1] as Pt)[0]) p.reverse();
      (kind === 'inrun' ? lines.inrun : lines.landing).push(p);
    }
  }
  if (reds.length === 0) throw new PackProfileError('no red (#FF0000) vertical stroke for the take-off edge (its x = edge column, its top end = edge height)');
  if (reds.length > 1) warnings.push(`${reds.length} red strokes: the first one is used`);
  lines.edge = reds[0] as { x: number; y1: number; y2: number };
  if (lines.inrun.length === 0) throw new PackProfileError('no blue (#0000FF) inrun line');
  if (lines.landing.length === 0) throw new PackProfileError('no black (#000000) landing / run-out line');

  // ---- join: sorted by start X, blue before black on ties ----
  const pieces = [
    ...lines.inrun.map((p) => ({ p, k: 'najazd (niebieski)' })),
    ...lines.landing.map((p) => ({ p, k: 'zeskok/odjazd (czarny)' })),
  ].sort((a, b) => (a.p[0] as Pt)[0] - (b.p[0] as Pt)[0] || (a.k < b.k ? -1 : 1));
  const joined: Pt[] = [];
  for (const { p, k } of pieces) {
    const first = p[0] as Pt;
    if (joined.length) {
      const last = joined[joined.length - 1] as Pt;
      if (first[0] < last[0] - MAX_BACKSTEP_PX) throw new PackProfileError(`${k} cofa się / nakłada przy x ≈ ${first[0].toFixed(0)} px (poprzedni kawałek kończy się przy x ≈ ${last[0].toFixed(0)}): linie muszą rosnąć w X bez nakładania`);
      const gap = Math.hypot(first[0] - last[0], first[1] - last[1]);
      if (gap > MAX_GAP_PX) {
        // a vertical step (the drop under the edge) is fine: same x, y differs
        if (!(Math.abs(first[0] - last[0]) <= MAX_GAP_PX && first[1] > last[1])) {
          throw new PackProfileError(`luka ${gap.toFixed(1)} px w profilu między x ≈ ${last[0].toFixed(0)} a ${first[0].toFixed(0)} (${k}): końce linii muszą się stykać`);
        }
      }
    }
    for (const q of p) {
      const last = joined[joined.length - 1];
      if (last && Math.abs(q[0] - last[0]) < 1e-6 && Math.abs(q[1] - last[1]) < 1e-6) continue; // the shared end point of two pieces
      if (last && q[0] < last[0]) {
        if (last[0] - q[0] > MAX_BACKSTEP_PX) throw new PackProfileError(`${k}: X maleje przy x ≈ ${q[0].toFixed(1)} px (cofnięcie ${(last[0] - q[0]).toFixed(1)} px): profil musi rosnąć w X`);
        joined.push([last[0], q[1]]);
      } else joined.push(q);
    }
  }

  // the physics takes the drop column as edge + 1 (SJ3: edge = last column before the drop). A drop drawn exactly under the red
  // stroke would put the edge height on the LOWER side (the jumper would fall off a table that is lower than drawn): move it one column right.
  for (let i = 1; i < joined.length; i++) {
    const a = joined[i - 1] as Pt;
    const b = joined[i] as Pt;
    if (Math.abs(b[0] - a[0]) <= 0.5 && b[1] - a[1] > 3 && Math.abs(a[0] - lines.edge.x) <= 0.5) {
      b[0] = Math.round(lines.edge.x) + 1;
      warnings.push(`the drop under the edge was drawn exactly at the red stroke (x = ${Math.round(lines.edge.x)}): moved one px to the right, because the physics takes the drop column as edge + 1`);
      break;
    }
  }

  const offDx = Math.round(opts.offset?.dx ?? 0);
  const offDy = Math.round(opts.offset?.dy ?? 0);
  const edgeX = Math.round(lines.edge.x) + offDx;
  const edgeY = Math.round(lines.edge.y1) + offDy;
  const pk = base.pk;
  const s = pk / 4;

  // the jumper sits on the bar 10 columns after the start of the drawn inrun (SJ3: column 10 of a profile that starts at column 0);
  // the free margin to the left of it is for graphics only (flat ground for the physics, never ridden)
  const profilePx = joined.slice();
  const first = profilePx[0] as Pt;
  const startColumn = opts.startX !== undefined ? Math.max(1, Math.round(opts.startX) + offDx) : Math.max(10, Math.round(first[0]) + 10 + offDx);
  if (startColumn >= edgeX) warnings.push(`the start (column ${startColumn}) is not before the take-off edge (column ${edgeX})`);
  const last = profilePx[profilePx.length - 1] as Pt;
  if (last[0] < cw - 60) warnings.push(`the profile ends at x ≈ ${last[0].toFixed(0)} px of ${cw}: flat from there to the end of the canvas`);

  const profile: Pt[] = profilePx.map(([x, y]) => [round6((x + offDx - edgeX) * s), round6((y + offDy - edgeY) * s)]);
  const mapWidth = Math.round(cw);
  const kr = base.kr;
  const def: HillDefinition = {
    schemaVersion: HILL_SCHEMA_VERSION,
    id: opts.id,
    name: opts.name,
    author: opts.author ?? '',
    kr,
    hs: base.hs ?? Math.round(kr * 1.2),
    pk,
    plsave: base.plsave,
    vxfinal: base.vxfinal,
    gates: base.gates ?? 30,
    takeoffEdgeX: edgeX,
    takeoffEdgeY: edgeY,
    startColumn,
    profile,
    scenery: { bkbright: 100, bkmirror: false },
  };
  if (mapWidth !== HILL_WIDTH) def.mapWidth = mapWidth;
  const columns = Math.max(PROFILE_COLUMNS, mapWidth + (PROFILE_COLUMNS - HILL_WIDTH));
  if (columns !== PROFILE_COLUMNS) def.columns = columns;

  const report = analyzeHill(def);
  // the top end of the red stroke must sit on the drawn profile
  const sim = profileFromMeters(def);
  const onProfile = (sim.groundY[edgeX] as number) - edgeY;
  if (Math.abs(onProfile) > 2) warnings.push(`the top end of the red stroke is ${onProfile > 0 ? 'above' : 'below'} the drawn profile by ${Math.abs(onProfile)} px at x = ${edgeX}`);
  // equal X is the vertical drop under the edge here, and X going back was already an error above
  for (const w of report.warnings) if (!warnings.includes(w) && !/does not rise strictly/.test(w)) warnings.push(w);
  return { def, report, canvas: { w: cw, h: ch }, lines, profilePx, warnings };
}

/** Where an ideal jump lands on this hill (info only: plsave / vxfinal are never changed by the import). */
export function idealLanding(def: HillDefinition, seeds = 20): IdealStats {
  return idealStats(profileFromMeters(def), def.hs, seeds);
}
