// H2: the editor's model (pure, no DOM): one hill being edited = the pack config + the profile SVG text, and what the physics
// makes of them. Everything the page shows is derived from here, so it can be tested without a browser.
import { buildPackHill, type PackHill } from '../game/pack';
import { newHillVector, vectorSeed } from '../vector/recipe';
import { PACK_SCHEMA_VERSION, TERRAIN_ID, newLayer, type PackConfig, type PackLayer, type SnowCfg } from '../vector/packLayers';
import { modernTrack, type TrainingHill } from '../game/session';
import { BOTS, createModernJump, inrunPoint, inrunSAtHeight, jumpWithBot, realSpeedKmh, type Bot } from '../sim/modern';
import { checkSafety, colAtChord, sampleAt, slopeStrip, type SafetyReport, type SlopeSample } from '../sim/hill/safety';
import { insertSnow, snowLine } from '../../tools/lib/snowLine.mjs';
import { VARIANT_GUIDES, computeGuides, guidesIn, insertGuide, normalizeGuides, removeGuide, type GuideId, type GuideLines, type GuidesCfg } from '../vector/guides';

export interface Built {
  pack: PackHill;
  hill: TrainingHill;
}

export interface Model {
  cfg: PackConfig;
  /** the profile SVG as it will be saved */
  svg: string;
  /** file name of the SVG in profiles/ (without .svg) */
  profileName: string;
  /** the SVG differs from the file on disk (loaded from elsewhere, or the snow line was written into it) */
  svgDirty: boolean;
  /** P / HS follow K (2/3 K and 1.2 K) */
  autoP: boolean;
  autoHs: boolean;
  built: Built | null;
  /** import error (text), null when the profile was read */
  error: string | null;
  /** the snow line the user accepted (canvas px), written into the SVG text already */
  snowAccepted: boolean;
}

export const slug = (s: string): string => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

export function emptyConfig(id: string, name: string, profileName: string): PackConfig {
  return {
    schemaVersion: PACK_SCHEMA_VERSION,
    id,
    name,
    author: '',
    profile: `profiles/${profileName}.svg`,
    base: { kr: 120, hs: 144, pk: 0.89, plsave: 0.32, vxfinal: 145, gates: 30 },
    layers: [],
    view: { fov: 320, n: null },
    // a new hill is drawn by the vector generator at once (the "Wektor" tab changes or removes the recipe); the planes of the
    // old landscape generator are off: the low poly tabs draw the landscape
    vector: newHillVector(vectorSeed(id)),
  };
}

export function modelFrom(cfg: PackConfig, svg: string, profileName: string): Model {
  const kr = cfg.base.kr;
  const m: Model = {
    cfg,
    svg,
    profileName,
    svgDirty: false,
    autoP: cfg.base.p === undefined || Math.abs(cfg.base.p - (2 / 3) * kr) < 0.05,
    autoHs: Math.abs((cfg.base.hs ?? Math.round(1.2 * kr)) - 1.2 * kr) < 0.51,
    built: null,
    error: null,
    snowAccepted: false,
  };
  rebuild(m);
  return m;
}

/** imports the profile again with the current config; an error is kept in the model and the last good hill stays */
export function rebuild(m: Model): void {
  try {
    m.built = buildPackHill(m.cfg, m.svg);
    m.error = null;
  } catch (e) {
    m.error = e instanceof Error ? e.message : String(e);
  }
}

export const pMeters = (m: Model): number => (m.autoP ? (2 / 3) * m.cfg.base.kr : (m.cfg.base.p ?? (2 / 3) * m.cfg.base.kr));
export const hsMeters = (m: Model): number => m.cfg.base.hs ?? Math.round(1.2 * m.cfg.base.kr);

export type MarkerName = 'P' | 'K' | 'HS';

/** sets a marker (chord distance, m); K drags P / HS along while they are automatic. Returns what changed (for the caller to rebuild). */
export function setMarker(m: Model, which: MarkerName, d: number): void {
  const v = Math.round(Math.max(5, d) * 10) / 10;
  const b = m.cfg.base;
  if (which === 'K') {
    b.kr = v;
    if (m.autoP) delete b.p;
    if (m.autoHs) b.hs = Math.round(1.2 * v * 10) / 10;
  } else if (which === 'P') {
    b.p = v;
    m.autoP = false;
  } else {
    b.hs = v;
    m.autoHs = false;
  }
  rebuild(m);
}

export function setAuto(m: Model, which: 'P' | 'HS', on: boolean): void {
  if (which === 'P') {
    m.autoP = on;
    if (on) delete m.cfg.base.p;
    else m.cfg.base.p = Math.round((2 / 3) * m.cfg.base.kr * 10) / 10;
  } else {
    m.autoHs = on;
    if (on) m.cfg.base.hs = Math.round(1.2 * m.cfg.base.kr * 10) / 10;
  }
  rebuild(m);
}

export interface MarkerPos {
  name: MarkerName;
  /** chord distance, m */
  d: number;
  /** position on the profile, m from the edge (x right, y down) */
  x: number;
  y: number;
  sample: SlopeSample;
}

export function markers(m: Model): MarkerPos[] {
  if (!m.built) return [];
  const h = m.built.hill.profile;
  const out: MarkerPos[] = [];
  for (const [name, d] of [['P', pMeters(m)], ['K', m.cfg.base.kr], ['HS', hsMeters(m)]] as const) {
    const c = colAtChord(h, d);
    if (c === null) continue;
    const s = sampleAt(h, c);
    out.push({ name, d, x: s.x, y: s.y, sample: s });
  }
  return out;
}

export function safetyOf(m: Model): SafetyReport | null {
  if (!m.built) return null;
  return checkSafety(m.built.hill.profile, { p: pMeters(m), k: m.cfg.base.kr, hs: hsMeters(m) });
}

export const stripOf = (m: Model): SlopeSample[] => (m.built ? slopeStrip(m.built.hill.profile) : []);

// ---- snow line ----
export const guidesOf = (m: Model): GuidesCfg => normalizeGuides(m.cfg.guides as Partial<GuidesCfg> | undefined, m.cfg.snow);
export const snowCfg = (m: Model): SnowCfg => guidesOf(m).params.snow;

/** the enabled guide lines for the model (computed again only when the profile or a parameter changed) */
let memo: { key: string; lines: GuideLines } | null = null;
export function guideLines(m: Model): GuideLines | null {
  const imp = m.built?.pack.imp;
  if (!imp) return null;
  const g = guidesOf(m);
  const key = `${m.cfg.base.kr}|${m.cfg.base.pk}|${imp.profilePx.length}|${imp.profilePx[imp.profilePx.length >> 1]}|${imp.lines.edge?.x}|${JSON.stringify(g)}`;
  if (memo?.key !== key) memo = { key, lines: computeGuides(imp, m.cfg.base.kr, m.cfg.base.pk, g) };
  return memo.lines;
}

/** writes the chosen lines into the SVG text (the ones not chosen stay as they are) */
export function acceptGuides(m: Model, ids: readonly GuideId[]): GuideId[] {
  const imp = m.built?.pack.imp;
  if (!imp) return [];
  const g = guidesOf(m);
  const res = computeGuides(imp, m.cfg.base.kr, m.cfg.base.pk, g, ids);
  const done: GuideId[] = [];
  for (const id of ids) {
    const pts = res.lines[id];
    if (!pts) {
      // a structure variant that is switched off must not stay in the file (the art generator prefers the lines in the SVG)
      if (VARIANT_GUIDES.includes(id) && guidesIn(m.svg).includes(id)) {
        m.svg = removeGuide(m.svg, id);
        m.svgDirty = true;
      }
      continue;
    }
    m.svg = insertGuide(m.svg, id, pts, res.fills[id]);
    done.push(id);
  }
  if (done.length) {
    m.svgDirty = true;
    m.snowAccepted = done.includes('snow');
  }
  return done;
}

export function removeGuides(m: Model, ids: readonly GuideId[]): void {
  for (const id of ids) m.svg = removeGuide(m.svg, id);
  m.svgDirty = true;
}

/** the green line in canvas px as tools/lib/snowLine.mjs computes it (from the drawn profile, no profile offset) */
export function snowPoints(m: Model, tol = 0.8): [number, number][] {
  const imp = m.built?.pack.imp;
  if (!imp) return [];
  const ground = imp.profilePx as [number, number][];
  const edgeRaw = Math.round(imp.lines.edge!.x);
  const endX = Math.floor((ground[ground.length - 1] as [number, number])[0]);
  return snowLine(ground, edgeRaw, Math.min(endX, imp.canvas.w), m.cfg.base.kr, m.cfg.base.pk, snowCfg(m), tol) as [number, number][];
}

/** writes the line into the SVG text (it is saved with "save to SVG" / "save hill") */
export function acceptSnow(m: Model): number {
  const pts = snowPoints(m);
  m.svg = insertSnow(m.svg, pts);
  m.svgDirty = true;
  m.snowAccepted = true;
  return pts.length;
}

// ---- layers ----
export function addLayer(m: Model, file: string, patch: Partial<PackLayer> = {}): PackLayer {
  const ids = new Set(m.cfg.layers.map((l) => l.id));
  const base = slug(file.replace(/\.png$/i, '').replace(/@k?\d+$/i, '')) || 'warstwa';
  let id = m.cfg.layers.length === 0 ? TERRAIN_ID : base; // the first layer is the terrain (the one that must coincide with the profile)
  for (let i = 2; ids.has(id); i++) id = `${base}-${i}`;
  const zs = m.cfg.layers.map((l) => l.z);
  const l = newLayer(id, file, { z: zs.length ? Math.max(...zs) + 1 : 0, ...patch });
  m.cfg.layers.push(l);
  return l;
}

export function renameLayer(m: Model, id: string, to: string): string {
  const next = slug(to) || id;
  if (next === id || m.cfg.layers.some((l) => l.id === next)) return id;
  const l = m.cfg.layers.find((x) => x.id === id);
  if (l) l.id = next;
  return l ? next : id;
}

export function removeLayer(m: Model, id: string): void {
  m.cfg.layers = m.cfg.layers.filter((l) => l.id !== id);
}

/** moves a layer one place in the draw order (by swapping z with its neighbour; equal z get spread first) */
export function moveLayer(m: Model, id: string, dir: -1 | 1): void {
  const order = m.cfg.layers.map((l, i) => [l, i] as const).sort((a, b) => a[0].z - b[0].z || a[1] - b[1]).map(([l]) => l);
  const at = order.findIndex((l) => l.id === id);
  const to = at + dir;
  if (at < 0 || to < 0 || to >= order.length) return;
  [order[at], order[to]] = [order[to] as PackLayer, order[at] as PackLayer];
  // the old z values, sorted, are handed out again in the new order (layers behind / in front of the ground stay where they were);
  // equal values are pushed apart so that the order is strict
  const zs = m.cfg.layers.map((l) => l.z).sort((x, y) => x - y);
  order.forEach((l, i) => {
    let z = zs[i] as number;
    if (i > 0 && z <= (order[i - 1] as PackLayer).z) z = (order[i - 1] as PackLayer).z + 1;
    l.z = z;
  });
}

/** Modern: where the gates are and where the reference jumper lands from the default one (editor: "start skoczka") */
export interface ModernStart {
  /** the gates placed by hand (cfg.modernStartX) or automatic (the top gate just under the top of the inrun); graphics only */
  manual: boolean;
  defaultGate: number;
  gates: number;
  /** sim columns of the default, the lowest and the highest gate */
  col: number;
  lowCol: number;
  highCol: number;
  /** metres before the edge of the default gate */
  before: number;
  /** distance of the "good" reference jumper from the default gate in calm air, m */
  good: number;
  /** REAL target speed at the edge from the default gate, km/h; set by hand or the table of real hills (realSpeedKmh) */
  speedKmh: number;
  speedManual: boolean;
  /** what the table gives for this K, km/h */
  tableKmh: number;
  /** the physics speed the flight runs on, km/h, and the hill's factor (physics / real) */
  physKmh: number;
  scale: number;
}

const startCache = new WeakMap<object, ModernStart | null>();
/** null for a hill that does not play Modern (no classic-profile recipe) */
export function modernStartOf(m: Model): ModernStart | null {
  const hill = m.built?.hill;
  if (!hill || hill.modernDeg === undefined) return null;
  const hit = startCache.get(hill.def);
  if (hit !== undefined) return hit;
  let out: ModernStart | null = null;
  try {
    const t = modernTrack(hill);
    const s = hill.def.pk / 4;
    const colOf = (H: number): number => Math.round(hill.def.takeoffEdgeX + (inrunPoint(t, inrunSAtHeight(t, H))[0] as number) / s);
    const H = t.gateH[t.defaultGate - 1] as number;
    const col = colOf(H);
    out = {
      manual: hill.def.modernStartColumn !== undefined,
      defaultGate: t.defaultGate,
      gates: t.gateH.length,
      col,
      lowCol: colOf(t.gateH[0] as number),
      highCol: colOf(t.gateH[t.gateH.length - 1] as number),
      before: (hill.def.takeoffEdgeX - col) * s,
      good: Math.round(jumpWithBot(() => createModernJump(t, { gate: t.defaultGate, vEdge: t.vTarget }), BOTS.good as Bot).distance * 10) / 10,
      speedKmh: Math.round(t.vTarget * 36) / 10,
      speedManual: t.speedManual,
      tableKmh: Math.round(realSpeedKmh(t.K) * 10) / 10,
      physKmh: Math.round(t.vTarget * t.speedScale * 36) / 10,
      scale: t.speedScale,
    };
  } catch {
    out = null;
  }
  startCache.set(hill.def, out);
  return out;
}
