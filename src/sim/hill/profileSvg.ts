// K5: profile.svg <-> HillDefinition (docs/06 §3). 1 SVG unit = 1 m, Y down, take-off edge at (0, 0).
// Own tiny parser (no DOM, no dependencies): enough SVG for `#profile` paths (M L H V C S Q T Z, absolute and relative),
// the `#takeoff` circle and the optional marker lines.
import { HILL_SCHEMA_VERSION, HILL_WIDTH, PROFILE_COLUMNS, type HillDefinition, type HillMarks } from './definition';
import type { Pt } from './analysis';

export interface ParsedProfile {
  name: string;
  kr: number | null;
  hs: number | null;
  /** the take-off edge as drawn; everything is shifted so that it becomes (0, 0) */
  takeoff: Pt;
  /** polyline in the drawn coordinates (L segments exact, curves sampled every ~0.1 m) */
  points: Pt[];
  marks: HillMarks;
  warnings: string[];
}

const round4 = (v: number): number => Math.round(v * 1e4) / 1e4;

/** attributes of the first element with the given id */
function element(svg: string, id: string): Record<string, string> | null {
  const m = new RegExp(`<([a-zA-Z]+)\\b[^>]*\\bid\\s*=\\s*"${id}"[^>]*>`).exec(svg);
  if (!m) return null;
  const attrs: Record<string, string> = {};
  for (const a of m[0].matchAll(/([a-zA-Z][a-zA-Z0-9:_-]*)\s*=\s*"([^"]*)"/g)) attrs[a[1] as string] = a[2] as string;
  return attrs;
}

const num = (v: string | undefined): number | null => {
  if (v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/** Path data -> polyline. Curves are flattened with a step of about `step` m along the chord. */
export function pathToPoints(d: string, step = 0.1): Pt[] {
  const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) ?? [];
  const out: Pt[] = [];
  let i = 0;
  let cmd = '';
  let x = 0;
  let y = 0;
  let sx = 0;
  let sy = 0;
  let lastC: Pt | null = null; // previous cubic control point (for S)
  let lastQ: Pt | null = null; // previous quadratic control point (for T)
  const read = (): number => {
    const t = tokens[i++];
    if (t === undefined || /^[a-zA-Z]$/.test(t)) throw new Error(`profile path: number expected in "${d.slice(0, 40)}…"`);
    return Number(t);
  };
  const push = (px: number, py: number): void => {
    out.push([px, py]);
    x = px;
    y = py;
  };
  const flatten = (f: (t: number) => Pt, len: number): void => {
    const n = Math.max(2, Math.ceil(len / step));
    const run: Pt[] = [];
    for (let k = 1; k <= n; k++) run.push(f(k / n));
    for (const q of simplify([[x, y], ...run], 0.002).slice(1)) push(q[0], q[1]);
  };
  while (i < tokens.length) {
    const t = tokens[i] as string;
    if (/^[a-zA-Z]$/.test(t)) {
      cmd = t;
      i++;
      if (cmd === 'Z' || cmd === 'z') {
        push(sx, sy);
        continue;
      }
    } else if (cmd === '') throw new Error('profile path must start with a command');
    const rel = cmd === cmd.toLowerCase();
    const ox = rel ? x : 0;
    const oy = rel ? y : 0;
    switch (cmd.toUpperCase()) {
      case 'M': {
        push(read() + ox, read() + oy);
        sx = x;
        sy = y;
        cmd = rel ? 'l' : 'L'; // further pairs are implicit line-tos
        lastC = lastQ = null;
        break;
      }
      case 'L':
        push(read() + ox, read() + oy);
        lastC = lastQ = null;
        break;
      case 'H':
        push(read() + ox, y);
        lastC = lastQ = null;
        break;
      case 'V':
        push(x, read() + oy);
        lastC = lastQ = null;
        break;
      case 'C': {
        const p0: Pt = [x, y];
        const c1: Pt = [read() + ox, read() + oy];
        const c2: Pt = [read() + ox, read() + oy];
        const p3: Pt = [read() + ox, read() + oy];
        flatten((u) => cubic(p0, c1, c2, p3, u), Math.hypot(p3[0] - p0[0], p3[1] - p0[1]) + Math.hypot(c1[0] - p0[0], c1[1] - p0[1]));
        lastC = c2;
        lastQ = null;
        break;
      }
      case 'S': {
        const p0: Pt = [x, y];
        const c1: Pt = lastC ? [2 * x - lastC[0], 2 * y - lastC[1]] : [x, y];
        const c2: Pt = [read() + ox, read() + oy];
        const p3: Pt = [read() + ox, read() + oy];
        flatten((u) => cubic(p0, c1, c2, p3, u), Math.hypot(p3[0] - p0[0], p3[1] - p0[1]) + Math.hypot(c1[0] - p0[0], c1[1] - p0[1]));
        lastC = c2;
        lastQ = null;
        break;
      }
      case 'Q': {
        const p0: Pt = [x, y];
        const c: Pt = [read() + ox, read() + oy];
        const p2: Pt = [read() + ox, read() + oy];
        flatten((u) => quad(p0, c, p2, u), Math.hypot(p2[0] - p0[0], p2[1] - p0[1]) + Math.hypot(c[0] - p0[0], c[1] - p0[1]));
        lastQ = c;
        lastC = null;
        break;
      }
      case 'T': {
        const p0: Pt = [x, y];
        const c: Pt = lastQ ? [2 * x - lastQ[0], 2 * y - lastQ[1]] : [x, y];
        const p2: Pt = [read() + ox, read() + oy];
        flatten((u) => quad(p0, c, p2, u), Math.hypot(p2[0] - p0[0], p2[1] - p0[1]));
        lastQ = c;
        lastC = null;
        break;
      }
      default:
        throw new Error(`profile path: command "${cmd}" is not supported (use M L H V C S Q T Z)`);
    }
  }
  return out;
}

const cubic = (a: Pt, b: Pt, c: Pt, d: Pt, t: number): Pt => {
  const u = 1 - t;
  return [u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0], u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1]];
};
const quad = (a: Pt, b: Pt, c: Pt, t: number): Pt => {
  const u = 1 - t;
  return [u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], u * u * a[1] + 2 * u * t * b[1] + t * t * c[1]];
};

/** Douglas–Peucker (first and last point kept). */
export function simplify(p: readonly Pt[], tol: number): Pt[] {
  if (p.length < 3) return p.slice();
  const keep = new Uint8Array(p.length);
  keep[0] = keep[p.length - 1] = 1;
  const stack: [number, number][] = [[0, p.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop() as [number, number];
    const pa = p[a] as Pt;
    const pb = p[b] as Pt;
    const len = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]) || 1;
    let worst = -1;
    let wd = tol;
    for (let k = a + 1; k < b; k++) {
      const q = p[k] as Pt;
      const dist = Math.abs((pb[0] - pa[0]) * (pa[1] - q[1]) - (pa[0] - q[0]) * (pb[1] - pa[1])) / len;
      if (dist > wd) {
        wd = dist;
        worst = k;
      }
    }
    if (worst >= 0) {
      keep[worst] = 1;
      stack.push([a, worst], [worst, b]);
    }
  }
  return p.filter((_q, k) => keep[k] === 1);
}

export function parseProfileSvg(text: string): ParsedProfile {
  const warnings: string[] = [];
  const root = /<svg\b[^>]*>/.exec(text);
  if (!root) throw new Error('not an SVG file');
  const rootAttrs: Record<string, string> = {};
  for (const a of (root[0] as string).matchAll(/([a-zA-Z][a-zA-Z0-9:_-]*)\s*=\s*"([^"]*)"/g)) rootAttrs[a[1] as string] = a[2] as string;
  const prof = element(text, 'profile');
  if (!prof?.d) throw new Error('missing <path id="profile" d="…">');
  const tk = element(text, 'takeoff');
  if (!tk) throw new Error('missing <circle id="takeoff" cx cy>');
  const takeoff: Pt = [num(tk.cx) ?? 0, num(tk.cy) ?? 0];
  const points = pathToPoints(prof.d);
  if (points.length < 2) throw new Error('#profile has fewer than 2 points');

  const marks: HillMarks = {};
  const seg = (id: string): { x1: number; x2: number; el: Record<string, string> } | null => {
    const el = element(text, id);
    if (!el) return null;
    const x1 = num(el.x1);
    const x2 = num(el.x2);
    if (x1 === null || x2 === null) {
      warnings.push(`#${id} needs x1 and x2`);
      return null;
    }
    return { x1: x1 - takeoff[0], x2: x2 - takeoff[0], el };
  };
  const inrun = seg('inrun');
  if (inrun) {
    const kind = inrun.el['data-kind'];
    marks.inrun = { x1: inrun.x1, x2: inrun.x2, kind: kind === 'wood' || kind === 'natural' ? kind : 'steel' };
    if (kind && kind !== 'steel' && kind !== 'wood' && kind !== 'natural') warnings.push(`#inrun data-kind "${kind}" unknown (steel | wood | natural)`);
  }
  const ramp = seg('ramp');
  if (ramp) marks.ramp = { x1: ramp.x1, x2: ramp.x2, kind: ramp.el['data-kind'] ?? 'oslo' };
  const wn = seg('windnet');
  if (wn) marks.windnet = { x1: wn.x1, x2: wn.x2 };
  const oe = seg('outrun-end');
  if (oe) marks.outrunEnd = oe.x1;

  return {
    name: rootAttrs['data-name'] ?? 'Untitled',
    kr: num(rootAttrs['data-kr']),
    hs: num(rootAttrs['data-hs']),
    takeoff,
    points,
    marks,
    warnings,
  };
}

export interface ImportOptions {
  id?: string;
  author?: string;
  /** length scale; 1 sim px = pk/4 m. Default from K (the originals fit their K the same way). */
  pk?: number;
  plsave?: number;
  vxfinal?: number;
  /** free space left of the first profile point, m (default 0) */
  marginLeftM?: number;
  /** extra flat run-out after the last point / `#outrun-end`, m (default 0) */
  outrunM?: number;
}

export const slug = (s: string): string =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ł/g, 'l')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/** pk that makes a hill of this K fit a map like the originals do (fit of the 20 originals: 0.74 at K70 … 1.06 at K185) */
export const defaultPk = (kr: number): number => Math.round((0.55 + 0.0028 * kr) * 100) / 100;

/** Playable width etc. from the drawn data; `margin`/`outrun` give room for scenery on both sides. */
export function definitionFromProfile(parsed: ParsedProfile, opts: ImportOptions = {}): HillDefinition {
  if (parsed.kr === null) throw new Error('the root <svg> needs data-kr (the K point, m)');
  const kr = parsed.kr;
  const hs = parsed.hs ?? Math.round(kr * 1.2);
  const pk = opts.pk ?? defaultPk(kr);
  const s = pk / 4;
  const [tx, ty] = parsed.takeoff;
  const profile: Pt[] = parsed.points.map(([x, y]) => [round4(x - tx), round4(y - ty)]);
  const x0 = (profile[0] as Pt)[0];
  const xEnd = (profile[profile.length - 1] as Pt)[0];
  const margin = Math.max(0, opts.marginLeftM ?? 0);
  const takeoffEdgeX = Math.round((margin - x0) / s);
  const outrunEnd = parsed.marks.outrunEnd ?? xEnd;
  const endCol = takeoffEdgeX + Math.ceil((outrunEnd + Math.max(0, opts.outrunM ?? 0)) / s);
  // The run-out stops 30 columns before the playable width. A profile that fits the SJ3 grid (no #outrun-end, no extra run-out)
  // keeps the classic 1024 / 1301 columns, so an exported original comes back identical; anything else sizes the grid from the data.
  const classic = parsed.marks.outrunEnd === undefined && !opts.outrunM && endCol <= PROFILE_COLUMNS - 1;
  const mapWidth = classic ? HILL_WIDTH : Math.max(640, endCol + 30);
  const def: HillDefinition = {
    schemaVersion: HILL_SCHEMA_VERSION,
    id: opts.id ?? slug(parsed.name),
    name: parsed.name,
    author: opts.author ?? '',
    kr,
    hs,
    pk,
    plsave: opts.plsave ?? 0.321,
    vxfinal: opts.vxfinal ?? 140,
    gates: 30,
    takeoffEdgeX,
    takeoffEdgeY: Math.max(120, Math.ceil(-Math.min(...profile.map((q) => q[1])) / s) + 10),
    profile,
    scenery: { bkbright: 100, bkmirror: false },
  };
  if (mapWidth !== HILL_WIDTH) def.mapWidth = mapWidth;
  const columns = Math.max(PROFILE_COLUMNS, mapWidth + (PROFILE_COLUMNS - HILL_WIDTH));
  if (columns !== PROFILE_COLUMNS) def.columns = columns;
  if (Object.keys(parsed.marks).length) def.marks = parsed.marks;
  return def;
}

/** HillDefinition -> profile.svg text (inverse of the import; L segments only, so the round trip is exact). */
export function hillToProfileSvg(def: HillDefinition): string {
  const p = def.profile;
  const xs = p.map((q) => q[0]);
  const ys = p.map((q) => q[1]);
  const minX = Math.min(...xs) - 10;
  const maxX = Math.max(...xs) + 10;
  const minY = Math.min(...ys) - 20;
  const maxY = Math.max(...ys) + 20;
  const d = p.map((q, i) => `${i === 0 ? 'M' : 'L'} ${q[0]} ${q[1]}`).join(' ');
  const m = def.marks;
  const line = (id: string, x1: number, x2: number, extra = ''): string => `  <line id="${id}" x1="${x1}" x2="${x2}"${extra}/>`;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX} ${minY} ${maxX - minX} ${maxY - minY}"`,
    `     data-name="${def.name}" data-kr="${def.kr}" data-hs="${def.hs}">`,
    `  <path id="profile" d="${d}" fill="none" stroke="#000" stroke-width="0.2"/>`,
    `  <circle id="takeoff" cx="0" cy="0" r="0.5"/>`,
    m?.inrun ? line('inrun', m.inrun.x1, m.inrun.x2, ` data-kind="${m.inrun.kind}"`) : '',
    m?.ramp ? line('ramp', m.ramp.x1, m.ramp.x2, ` data-kind="${m.ramp.kind}"`) : '',
    m?.windnet ? line('windnet', m.windnet.x1, m.windnet.x2) : '',
    m?.outrunEnd !== undefined ? line('outrun-end', m.outrunEnd, m.outrunEnd) : '',
    '</svg>',
    '',
  ]
    .filter((l) => l !== '')
    .join('\n');
}
