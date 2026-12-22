// H2+: guide lines for painting the hill graphics, computed from the drawn profile and written into the profile SVG as extra paths
// (the game ignores them; they are a guide for Affinity / Inkscape). Everything is in canvas px of the SVG (= grid px), pure (no DOM).
// Since the editor rebuild (2026-11-27) only the lines the hill graphics read are made:
//   snow       lower edge of the snow on the landing slope (the H2 snow line)
//   base-hill  foundation of the landing hill under the snow line: comes out of the snow line at the take-off (or `start` m
//              after it), grows smoothly to `max` px and fades back into the snow line where the run-out gets flat
//   base-ramp  foundation of the inrun below the blue line, widening downwards towards the edge
//   bands      top of the safety boards on the flat run-out
// Structure variants (empty unless the variant is chosen in base-ramp / base-hill):
//   ramp-pylon     concrete pylon under the inrun + pier under the take-off (Lahti), filled
//   hill-supports  pillars under the hanging part of the landing slope (Oslo), filled
//   hill-ground    the terrain under the hanging part, filled
import { simplify, snowLine, thickness, polyY } from '../../tools/lib/snowLine.mjs';
import type { PackImport } from '../sim';

export type GuideId = 'snow' | 'base-hill' | 'base-ramp' | 'bands' | 'ramp-pylon' | 'hill-supports' | 'hill-ground';
/**
 * guide lines older editors wrote and this one no longer makes: they are taken out of the SVG when a hill is opened
 * (`town` went to the procedural scenery; snow-split, trees, stands and fence were dropped in the editor rebuild)
 */
export const LEGACY_GUIDE_IDS = ['town', 'snow-split', 'trees', 'stands', 'fence'] as const;
/** lines that exist only with a structure variant (pylon inrun, hanging landing slope) */
export const VARIANT_GUIDES: GuideId[] = ['ramp-pylon', 'hill-supports', 'hill-ground'];

export type RampShape = 'solid' | 'pylon';
export type HillShape = 'solid' | 'hanging';
export type Pt = [number, number];

export interface GuideMeta {
  id: GuideId;
  label: string;
  color: string;
  info: string;
}

export const GUIDES: GuideMeta[] = [
  { id: 'snow', label: 'Śnieg (dolna krawędź)', color: '#00FF00', info: 'Grubość śniegu pod linią zeskoku: „start” px przy progu, rośnie płynnie do „max” px od „koniec” · K.' },
  { id: 'base-hill', label: 'Podbudowa skoczni', color: '#FF9A00', info: 'Pod linią śniegu. Wychodzi z niej „od progu” m za progiem, płynnie schodzi do „max” px (na długości „narastanie” · K) i płynnie wraca do linii śniegu tam, gdzie wybieg się wypłaszcza (od kąta „zanika od” do kąta „płasko”).' },
  { id: 'base-ramp', label: 'Podbudowa najazdu', color: '#FFD000', info: 'Pod niebieską linią najazdu: „start” px na początku, rośnie w dół do „max” px przy progu.' },
  { id: 'bands', label: 'Bandy', color: '#FF00FF', info: 'Górna krawędź band na płaskim odjeździe (od miejsca za K, gdzie kąt spada poniżej „max kąt”), „wysokość” px nad linią zeskoku.' },
  { id: 'ramp-pylon', label: 'Słup betonowy', color: '#C0C0C0', info: 'Tylko przy najeździe „na słupie” (wybór w „Podbudowa najazdu”): betonowy pylon i filar pod progiem.' },
  { id: 'hill-supports', label: 'Podpory (filary)', color: '#C080FF', info: 'Tylko przy „wiszącym zeskoku” (wybór w „Podbudowa skoczni”): filary pod wiszącą częścią.' },
  { id: 'hill-ground', label: 'Grunt pod filarami', color: '#A07840', info: 'Tylko przy „wiszącym zeskoku”: grunt, w którym stoją filary.' },
];

export interface GuideParams {
  snow: { start: number; max: number; endK: number };
  /**
   * start: metres of chord after the edge where it leaves the snow line; rise: length of the descent to `max`, × K;
   * fadeDeg: below this slope (after K) it starts to come back up; flatDeg: at this slope it is back on the snow line
   */
  'base-hill': { max: number; start: number; rise: number; fadeDeg: number; flatDeg: number; shape: HillShape; hangFrom: number; hangTo: number; deck: number; gap: number; spacing: number; pillarW: number };
  'base-ramp': { start: number; max: number; shape: RampShape; deck: number; pylonAt: number; pylonW: number; footW: number; foot: number; head: number; pierW: number };
  bands: { height: number; maxDeg: number };
  'ramp-pylon': Record<string, never>;
  'hill-supports': Record<string, never>;
  'hill-ground': Record<string, never>;
}

export interface GuidesCfg {
  /** which lines are drawn / written */
  on: Record<GuideId, boolean>;
  params: GuideParams;
}

export const DEFAULT_GUIDES: GuidesCfg = {
  on: { snow: true, 'base-hill': true, 'base-ramp': true, bands: true, 'ramp-pylon': true, 'hill-supports': true, 'hill-ground': true },
  params: {
    snow: { start: 12, max: 48, endK: 0.65 },
    'base-hill': { max: 40, start: 0, rise: 0.45, fadeDeg: 20, flatDeg: 4, shape: 'solid', hangFrom: 0.2, hangTo: 0.75, deck: 9, gap: 46, spacing: 48, pillarW: 7 },
    'base-ramp': { start: 4, max: 30, shape: 'solid', deck: 9, pylonAt: 0.3, pylonW: 16, footW: 26, foot: 90, head: 14, pierW: 12 },
    bands: { height: 8, maxDeg: 3 },
    'ramp-pylon': {},
    'hill-supports': {},
    'hill-ground': {},
  },
};

export const cloneGuides = (g: GuidesCfg = DEFAULT_GUIDES): GuidesCfg => JSON.parse(JSON.stringify(g)) as GuidesCfg;

/** a stored config (possibly partial, older, or only the H2 `snow` field) filled up with defaults; unknown lines are dropped */
export function normalizeGuides(raw: Partial<GuidesCfg> | undefined, legacySnow?: GuideParams['snow']): GuidesCfg {
  const d = cloneGuides();
  if (legacySnow) d.params.snow = { ...legacySnow };
  if (raw?.on) for (const k of Object.keys(d.on) as GuideId[]) d.on[k] = raw.on[k] ?? d.on[k];
  if (raw?.params) {
    for (const k of Object.keys(d.params) as GuideId[]) {
      const p = { ...(raw.params[k] ?? {}) } as Record<string, unknown>;
      // the old foundation rule (slope only) had fullDeg: the slope where it was at max depth; it is now where it starts to fade
      if (k === 'base-hill' && typeof p.fullDeg === 'number' && p.fadeDeg === undefined) p.fadeDeg = p.fullDeg;
      for (const key of Object.keys(p)) if (!(key in d.params[k])) delete p[key];
      Object.assign(d.params[k], p);
    }
  }
  return d;
}

const smooth01 = (t: number): number => {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
};

/** one concrete column: its top between x0 and x1 and (optionally) a wider foot */
interface Rect {
  x0: number;
  x1: number;
  foot0?: number;
  foot1?: number;
  top: (x: number) => number;
}

/**
 * one closed outline around several separate columns standing on `base(x)`. Between them the outline runs along the base line
 * there and back through the very same points, so it encloses nothing there (one path = one guide line).
 */
function columnsOutline(rects: readonly Rect[], base: (x: number) => number): Pt[] {
  const from = Math.min(...rects.map((r) => r.foot0 ?? r.x0));
  const to = Math.max(...rects.map((r) => r.foot1 ?? r.x1));
  const basePts: Pt[] = [];
  for (let x = from; x <= to; x++) basePts.push([x, base(x)]);
  const out: Pt[] = [];
  let at = from;
  for (const r of rects) {
    const f0 = r.foot0 ?? r.x0;
    const f1 = r.foot1 ?? r.x1;
    out.push(...basePts.filter((p) => p[0] >= at && p[0] <= f0));
    for (let x = r.x0; x <= r.x1; x++) out.push([x, r.top(x)]);
    out.push([f1, base(f1)]);
    at = f1 + 1;
  }
  out.push(...basePts.filter((p) => p[0] >= at));
  return [...out, ...basePts.reverse()];
}

export interface GuideLines {
  lines: Partial<Record<GuideId, Pt[]>>;
  /** closed outlines of the filled areas (pylon, supports, ground under the hanging part) */
  fills: Partial<Record<GuideId, Pt[]>>;
  /** where the bands start (canvas x), null when the run-out never flattens */
  bandStart: number | null;
}

/** all enabled lines (`only` limits the list) for an imported profile */
export function computeGuides(imp: PackImport, kr: number, pk: number, cfg: GuidesCfg, only?: readonly GuideId[]): GuideLines {
  const ground = imp.profilePx as Pt[];
  const edge = Math.round(imp.lines.edge!.x);
  const s = pk / 4; // metres per px
  const last = (ground[ground.length - 1] as Pt)[0];
  const end = Math.min(Math.floor(last), imp.canvas.w);
  const first = Math.ceil((ground[0] as Pt)[0]);
  const y = (x: number): number => polyY(ground, x);
  const want = (id: GuideId): boolean => (only ? only.includes(id) : cfg.on[id]);
  const out: GuideLines = { lines: {}, fills: {}, bandStart: null };
  const P = cfg.params;
  const snowT = (x: number): number => thickness((x - edge) * s, kr, P.snow);
  const hillXs: number[] = [];
  for (let x = edge + 1; x <= end; x++) hillXs.push(x);
  const line = (xs: number[], f: (x: number) => number, tol = 0.3): Pt[] => simplify(xs.map((x) => [x, f(x)] as Pt), tol);

  if (want('snow')) out.lines.snow = snowLine(ground, edge, end, kr, pk, P.snow, 0.3) as Pt[];
  /** first column behind the edge whose chord from the take-off edge reaches `d` metres */
  const colAt = (d: number): number => {
    const ey = imp.lines.edge!.y1;
    for (let x = edge + 1; x <= end; x++) if (Math.hypot(x - edge, y(x) - ey) * s >= d) return x;
    return end;
  };
  /** slope of the landing line at x over a 12 px window, degrees (positive = going down) */
  const slopeDeg = (x: number): number => (Math.atan2(y(Math.min(end, x + 6)) - y(Math.max(edge + 1, x - 6)), 12) * 180) / Math.PI;
  /** first column after K whose slope is at most `deg` (the end of the profile when there is none) */
  const flatFrom = (deg: number): number => {
    for (let x = colAt(kr); x <= end - 6; x++) if (slopeDeg(x) <= deg) return x;
    return end;
  };
  const samples = (a: number, b: number): number[] => Array.from({ length: Math.max(0, Math.floor(b) - Math.ceil(a) + 1) }, (_, i) => Math.ceil(a) + i);
  const closedArea = (id: GuideId, pts: Pt[]): void => {
    out.lines[id] = pts;
    out.fills[id] = pts;
  };

  const B = P['base-hill'];
  const hanging = B.shape === 'hanging';
  if (want('base-hill') || (hanging && (want('hill-supports') || want('hill-ground')))) {
    // depth under the snow line: 0 at x0 (the edge or `start` m after it), rising smoothly over rise·K to `max`, then back to 0
    // between the column where the run-out slope drops below fadeDeg and the one where it is flatDeg. The three columns are
    // found once, so the line follows the smooth snow line and never the wobble of the local slope.
    const x0 = B.start > 0 ? colAt(B.start) : edge;
    const x1 = Math.max(x0 + 4, colAt(B.start + Math.max(0.05, B.rise) * kr));
    const f1 = flatFrom(B.flatDeg);
    const f0 = Math.min(Math.max(x1, flatFrom(Math.max(B.flatDeg + 0.5, B.fadeDeg))), f1 - 4);
    const depth = (x: number): number => B.max * smooth01((x - x0) / (x1 - x0)) * (1 - smooth01((x - f0) / Math.max(4, f1 - f0)));
    const solid = (x: number): number => y(x) + snowT(x) + depth(x);
    // hanging variant: between hangFrom·K and hangTo·K only a thin deck stays under the snow
    const xa = hanging ? colAt(B.hangFrom * kr) : 0;
    const xb = hanging ? colAt(B.hangTo * kr) : 0;
    const span = xb - xa;
    const blend = Math.max(1, Math.min(14, span / 4));
    const deckY = (x: number): number => y(x) + snowT(x) + B.deck;
    const foundation = (x: number): number => {
      if (!hanging || span <= 8 || x <= xa - blend || x >= xb + blend) return solid(x);
      const w = Math.min(smooth01((x - (xa - blend)) / blend), smooth01((xb + blend - x) / blend));
      return solid(x) + (deckY(x) - solid(x)) * w;
    };
    if (want('base-hill')) out.lines['base-hill'] = line(hillXs, foundation);
    if (hanging && span > 8) {
      // 0 at both ends (with a flat tangent), 1 in the middle part: how far the hill under the slab has opened
      const open = (x: number): number => smooth01((x - xa) / (0.35 * span)) * smooth01((xb - x) / (0.35 * span));
      const GROUND = 14;
      // the strip of ground: at the ends it IS the normal foundation (slab bottom … foundation bottom), in the middle a band
      // of GROUND px at least "gap" px under the slab
      const groundBottom = (x: number): number => Math.max(solid(x), solid(x) + (deckY(x) + B.gap + GROUND - solid(x)) * open(x));
      const under = (x: number): number => {
        const o = open(x);
        return Math.max(foundation(x), groundBottom(x) - (GROUND * o + Math.max(0, solid(x) - foundation(x)) * (1 - o)));
      };
      if (want('hill-ground')) {
        // the blends next to the hanging part belong to the strip too, otherwise a wedge of sky stays there
        const xs = samples(Math.max(edge + 1, xa - blend), Math.min(end, xb + blend));
        const top: Pt[] = xs.map((x) => [x, under(x)]);
        const bottom: Pt[] = xs.map((x) => [x, Math.max(groundBottom(x), under(x))]);
        closedArea('hill-ground', [...simplify(top, 0.3), ...simplify(bottom, 0.3).reverse()]);
      }
      if (want('hill-supports')) {
        const w = Math.max(2, Math.round(B.pillarW));
        const rects: Rect[] = [];
        for (let x = xa + B.spacing * 0.6; x + w < xb; x += Math.max(w + 4, B.spacing)) {
          const x0c = Math.round(x);
          const mid = x0c + w / 2;
          if (under(mid) - foundation(mid) > 6) rects.push({ x0: x0c, x1: x0c + w, top: (v) => foundation(v) - 1 });
        }
        if (rects.length) closedArea('hill-supports', columnsOutline(rects, (v) => under(v) + 4));
      }
    }
  }
  const R = P['base-ramp'];
  const pylon = R.shape === 'pylon';
  if (want('base-ramp')) {
    // pylon variant: a thin deck of constant thickness carries the track
    out.lines['base-ramp'] = line(samples(first, edge), (x) => y(x) + (pylon ? R.deck : R.start + (R.max - R.start) * smooth01((x - first) / Math.max(1, edge - first))));
  }
  if (pylon && want('ramp-pylon')) {
    const footY = imp.lines.edge!.y1 + R.foot;
    const under = (x: number): number => Math.min(footY - 2, y(x) + R.deck - 1);
    const half = Math.max(2, Math.round(R.pylonW / 2));
    const footHalf = Math.max(half, Math.round(R.footW / 2));
    const pierW = Math.max(0, Math.min(Math.round(R.pierW), Math.floor((edge - first) / 3)));
    const lo = first + footHalf;
    const hi = Math.max(lo, edge - pierW - footHalf - 2);
    const xc = Math.round(Math.max(lo, Math.min(hi, first + R.pylonAt * (edge - first))));
    const headY = y(xc) - R.head;
    const rects: Rect[] = [{ x0: xc - half, x1: xc + half, foot0: xc - footHalf, foot1: xc + footHalf, top: R.head > 0 ? () => headY : under }];
    if (pierW >= 2) rects.push({ x0: edge - pierW, x1: edge, top: under });
    closedArea('ramp-pylon', columnsOutline(rects, () => footY));
  }
  // the bands start where the run-out flattens (after K)
  let xs0: number | null = null;
  for (let x = edge + 1; x <= end - 10; x++) {
    if ((x - edge) * s < kr) continue;
    if (Math.abs(Math.atan2(y(x + 6) - y(x - 6), 12) * (180 / Math.PI)) <= P.bands.maxDeg) {
      xs0 = x;
      break;
    }
  }
  out.bandStart = xs0;
  if (xs0 !== null && want('bands')) out.lines.bands = line(samples(xs0, end), (x) => y(x) - P.bands.height);
  return out;
}

// ---- SVG ----
const re = (id: string): RegExp => new RegExp(`\\s*<path\\b[^>]*\\bid="${id}"[^>]*\\/>\\n?`, 'g');

export function pathD(pts: readonly Pt[]): string {
  return pts.map(([x, y], i) => `${i ? 'L' : 'M'}${Math.round(x * 100) / 100} ${Math.round(y * 100) / 100}`).join(' ');
}

export function removeGuide(svg: string, id: GuideId | (typeof LEGACY_GUIDE_IDS)[number]): string {
  return svg.replace(/\r\n/g, '\n').replace(re(id), '\n');
}

export const INKSCAPE_NS = 'http://www.inkscape.org/namespaces/inkscape';

/** the editor writes inkscape:label; without the namespace on <svg> the file is not well-formed XML (strict parsers stop at the first guide) */
export function ensureInkscapeNs(svg: string): string {
  if (!/\binkscape:/.test(svg) || /\bxmlns:inkscape\s*=/.test(svg)) return svg;
  return svg.replace(/<svg\b/, `<svg xmlns:inkscape="${INKSCAPE_NS}"`);
}

/** text before the closing </svg> + the new elements + </svg> (and whatever trailed it) */
const atTop = (svg: string, els: string): string => {
  const i = svg.lastIndexOf('</svg>');
  if (i < 0) return svg + els;
  return `${svg.slice(0, i).replace(/\s*$/, '\n')}${els}${svg.slice(i)}`;
};

/**
 * puts (or replaces) one guide line in the SVG text. The numbers are canvas px (= viewBox units), so the path goes to the TOP level,
 * just before </svg>, never inside a <g> that may carry a transform (Kuusamo: the lines were 7 px too high in Affinity).
 */
export function insertGuide(svg: string, id: GuideId, pts: readonly Pt[], fill?: readonly Pt[]): string {
  const meta = GUIDES.find((g) => g.id === id)!;
  const d = fill ? `${pathD(fill)} Z` : pathD(pts);
  const paint = fill ? `fill="${meta.color}" fill-opacity="0.35"` : 'fill="none"';
  const el = `  <path id="${id}" inkscape:label="${meta.label} (linia pomocnicza)" d="${d}" stroke="${meta.color}" ${paint}/>\n`;
  return ensureInkscapeNs(atTop(removeGuide(svg, id), el));
}

/**
 * moves guide lines that an older editor wrote inside the (possibly transformed) profile group to the top level, numbers unchanged
 * (they were always canvas px), and adds the missing xmlns:inkscape. Returns the very same string when nothing had to change.
 */
export function liftGuides(svg: string): string {
  let cleaned = svg;
  for (const id of LEGACY_GUIDE_IDS) if (new RegExp(`<path\\b[^>]*\\bid="${id}"[^>]*\\/>`).test(cleaned)) cleaned = removeGuide(cleaned, id);
  const fixed = ensureInkscapeNs(cleaned);
  if (guidesAtTop(fixed)) return fixed;
  let s = fixed.replace(/\r\n/g, '\n');
  let els = '';
  for (const g of GUIDES) {
    const m = new RegExp(`<path\\b[^>]*\\bid="${g.id}"[^>]*\\/>`).exec(s);
    if (!m) continue;
    els += `  ${m[0]}\n`;
    s = removeGuide(s, g.id);
  }
  return atTop(s.replace(/\n{3,}/g, '\n\n'), els);
}

/** are all guide lines at the top level of the SVG (outside every <g>)? */
export function guidesAtTop(svg: string): boolean {
  const tags = [...svg.matchAll(/<(\/?)(g|path)\b((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g)];
  let depth = 0;
  for (const t of tags) {
    if (t[2] === 'g') {
      if (t[1]) depth--;
      else if (!t[4]) depth++;
      continue;
    }
    const id = /\bid="([^"]+)"/.exec(t[3] ?? '')?.[1];
    if (depth > 0 && GUIDES.some((g) => g.id === id)) return false;
  }
  return true;
}

/** are two guide lines the same drawing? (every point of `a` within `tol` px of `b` at its x, and the same x range) */
export function sameLine(a: readonly Pt[], b: readonly Pt[], tol = 1.5): boolean {
  if (a.length < 2 || b.length < 2) return a.length === b.length;
  const xa = a.map((p) => p[0]);
  const xb = b.map((p) => p[0]);
  if (Math.abs(Math.min(...xa) - Math.min(...xb)) > 3 || Math.abs(Math.max(...xa) - Math.max(...xb)) > 3) return false;
  const sorted = [...b].sort((p, q) => p[0] - q[0]) as Pt[];
  return a.every(([x, y]) => Math.abs(polyY(sorted, x) - y) <= tol);
}

/** which guide lines the SVG already contains */
export function guidesIn(svg: string): GuideId[] {
  return GUIDES.filter((g) => new RegExp(`<path\\b[^>]*\\bid="${g.id}"`).test(svg)).map((g) => g.id);
}
