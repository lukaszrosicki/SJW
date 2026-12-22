// H2: a hill pack is a list of picture layers instead of the fixed front / back pair of H1. Pure (no DOM): the format, the
// migration of H1 files (schemaVersion 1) and the geometry of one layer, which the renderer and the editor share.
import type { Attendance } from '../audio/catalogue';
import type { HillSound } from '../audio/settings';
import type { PackBase } from '../sim';
import type { PerfRecord } from '../game/render/pack/perf';
import type { VectorRecipe } from './recipe';

export const PACK_SCHEMA_VERSION = 2;

export interface PackLayer {
  id: string;
  /** PNG in public/assets/png (file name only) */
  file: string;
  /** art scale of the file: k × k file px per grid px (FRONT1@k4.png = 4) */
  k: number;
  /** position of the picture's top-left corner on the grid, px */
  offsetX: number;
  offsetY: number;
  /** how much of the camera movement the layer follows: 1 = with the ground, 0.5 = half as fast (far background) */
  parallaxX: number;
  parallaxY: number;
  /** draw order, ascending; layers with z < 0 are behind the precipitation, the others in front of it */
  z: number;
  /** SJ3 bkmirror: the picture is drawn mirrored (x' = 671 − x on a 1024 grid, wrapped) */
  mirror: boolean;
  /** percent (SJ3 bkbright); 100 = as in the file */
  brightness: number;
  /**
   * A far layer (parallax < 1) drawn smaller, 0.4 … 1 (missing = 1): as far as the picture still covers the camera's reach
   * (pngFit); a picture made wider than the view shows more of itself. The ground (parallax 1) is always 1:1.
   */
  scale?: number;
}

/** the layer that has to coincide with the physics profile (parallax 1) */
export const TERRAIN_ID = 'teren';
export const BACKGROUND_ID = 'tlo';

export interface PackViewCfg {
  /** field of view preset, width in grid px: 320, 280 or 240 (height = width·5/8); N is chosen from it */
  fov: number;
  /** fill (missing) = the view grows to the window's shape at the same N; fixed = always the 16:10 preset (viewOptions.ts) */
  aspect?: 'fill' | 'fixed';
  /** jumper / screen scale N; null = largest that fits the window */
  n: number | null;
  /** game window width in CSS px (640, 1280 or 1920; height = width·5/8); null / missing = the browser window, at most 1920x1200 */
  win?: number | null;
}

export interface SnowCfg {
  start: number;
  max: number;
  endK: number;
}

export interface PackConfig {
  schemaVersion: number;
  id: string;
  name: string;
  author?: string;
  /** profile SVG, relative to the site base */
  profile: string;
  base: PackBase;
  /** P in metres of chord (information only: the physics and the points use K) */
  p?: number;
  /** where the jumper sits on the bar: canvas px from the left of the profile SVG (default: start of the drawn inrun + 10) */
  startX?: number;
  /**
   * Modern: where the default gate (15) sits, canvas px from the left of the profile SVG (docs/10 §2). Missing = automatic:
   * the "good" reference jumper lands at K. The other gates keep the norm spacing around it.
   */
  modernStartX?: number;
  /** Modern: target speed at the edge from the default gate, km/h (docs/10 §3); missing = "good" lands at K */
  modernSpeedKmh?: number;
  /** Modern competition (docs/17 §5): metres a 1 m/s head / tailwind and one gate are worth; missing = measured by simulation */
  modernComp?: { headwind?: number; tailwind?: number; gate?: number };
  layers: PackLayer[];
  /** moves the physics profile on the grid relative to the pictures, px (the SVG file is not changed) */
  profileOffset?: { dx: number; dy: number };
  view?: PackViewCfg;
  /** the dev-panel / editor "tune" result: information only until it is accepted into `base` */
  tuned?: { plsave: number; vxfinal: number; mean: number };
  /** which guide lines the editor draws / writes and their parameters (src/vector/guides.ts; missing = defaults) */
  guides?: { on?: Record<string, boolean>; params?: Record<string, Record<string, number>> };
  /** snow line parameters of the editor (the SVG has the green line only after "save to SVG") */
  snow?: SnowCfg;
  /** the last benchmark of the editor */
  perf?: PerfRecord;
  /** Modern step A: the recipe the profile SVG was generated from (editor tab "Generator", parameters in metres); the game ignores it */
  recipe?: PackRecipe;
  /** vector graphics (docs/16): the recipe of the vector scene (layers vec-*). It has no files: the game bakes it at load time at
   *  the screen's scale and draws it together with the hill's own PNG layers */
  vector?: VectorRecipe;
  /** how full the stands are; missing = empty. One setting for the sound and, later, for the drawing of the crowd */
  attendance?: Attendance;
  /** sounds of the hill (src/audio/settings.ts): inrun surface, precipitation, own slots; the physics ignores it */
  sound?: HillSound;
}

/** how a generated profile was made: `params` is the generator's input (src/sim/hillgen/classicProfile.ts ClassicParams or fisProfile.ts FisParams), plain JSON */
export interface PackRecipe {
  kind: 'fis-profile' | 'classic-profile';
  version: number;
  params: Record<string, unknown>;
}

export const DEFAULT_VIEW: PackViewCfg = { fov: 320, n: null };

export const newLayer = (id: string, file: string, patch: Partial<PackLayer> = {}): PackLayer => ({
  id, file, k: kOfFile(file), offsetX: 0, offsetY: 0, parallaxX: 1, parallaxY: 1, z: 0, mirror: false, brightness: 100, ...patch,
});

/** art scale from a file name: FRONT1@k4.png / FRONT1@4.png -> 4, otherwise 1 */
export const kOfFile = (file: string): number => {
  const m = /@k?(\d+)\.png$/i.exec(file);
  return m ? Number(m[1]) : 1;
};

// ---- H1 (schemaVersion 1) -> layers ----
interface LegacyLayer {
  n: number;
  dx: number;
  dy: number;
}
interface LegacyConfig extends Omit<PackConfig, 'layers' | 'view'> {
  front: LegacyLayer;
  back: LegacyLayer;
  bkbright: number;
  bkmirror: boolean;
  view?: { fov: number; n: number | null; k?: number; kFront?: number | null; kBack?: number | null; win?: number | null };
}

/** the H1 parallax of BACK (docs/02 §4, P9) */
export const LEGACY_BACK_PARALLAX = 0.5;
const legacyFile = (kind: 'FRONT' | 'BACK', n: number, k: number): string => (k > 1 ? `${kind}${n}@k${k}.png` : `${kind}${n}.png`);

/** front -> "teren" (parallax 1), back -> "tlo" (parallax 0.5, brightness and mirror from bkbright / bkmirror): the same picture as H1 drew */
export function migrateLegacyPack(old: LegacyConfig): PackConfig {
  const v = old.view;
  const kFront = v?.kFront ?? v?.k ?? 1;
  const kBack = v?.kBack ?? v?.k ?? 1;
  const { front, back, bkbright, bkmirror, view, ...rest } = old;
  const cfg: PackConfig = {
    ...rest,
    schemaVersion: PACK_SCHEMA_VERSION,
    layers: [
      newLayer(BACKGROUND_ID, legacyFile('BACK', back.n, kBack), { k: kBack, offsetX: back.dx, offsetY: back.dy, parallaxX: LEGACY_BACK_PARALLAX, parallaxY: LEGACY_BACK_PARALLAX, z: -10, mirror: bkmirror, brightness: bkbright }),
      newLayer(TERRAIN_ID, legacyFile('FRONT', front.n, kFront), { k: kFront, offsetX: front.dx, offsetY: front.dy, z: 0 }),
    ],
  };
  if (view) cfg.view = { fov: view.fov, n: view.n, ...(view.win !== undefined ? { win: view.win } : {}) };
  return cfg;
}

/** JSON of any supported version -> the current format (throws on nonsense) */
export function parsePackConfig(raw: unknown): PackConfig {
  const o = raw as { schemaVersion?: number; id?: unknown; layers?: unknown; front?: unknown } | null;
  if (!o || typeof o !== 'object' || typeof o.id !== 'string') throw new Error('hill pack config: no id');
  if (o.schemaVersion === 1 || (o.layers === undefined && o.front !== undefined)) return migrateLegacyPack(raw as LegacyConfig);
  if (o.schemaVersion !== PACK_SCHEMA_VERSION) throw new Error(`hill pack config ${o.id}: unknown schemaVersion ${String(o.schemaVersion)}`);
  const cfg = raw as PackConfig;
  if (!Array.isArray(cfg.layers)) throw new Error(`hill pack config ${o.id}: layers is not a list`);
  cfg.layers = cfg.layers.map((l) => {
    const out = { ...newLayer(l.id, l.file), ...l };
    // the drawing scale of a far layer: 0.4 … 1, and 1 is not written
    if (out.scale !== undefined) {
      const s = typeof out.scale === 'number' && Number.isFinite(out.scale) ? Math.max(0.4, Math.min(1, out.scale)) : 1;
      if (s < 1) out.scale = s;
      else delete out.scale;
    }
    return out;
  });
  return cfg;
}

// ---- geometry of one layer ----
/** layers in draw order (stable for equal z) */
export const drawOrder = (layers: readonly PackLayer[]): PackLayer[] => layers.map((l, i) => [l, i] as const).sort((a, b) => a[0].z - b[0].z || a[1] - b[1]).map(([l]) => l);

export interface LayerPlan {
  /** top-left corner of the picture in buffer px (camera applied) */
  offX: number;
  offY: number;
  /** buffer px per picture px */
  scale: number;
}

/**
 * Where a layer lies in the buffer for N screen px per grid px and the camera (cx, cy) in buffer px.
 * Every layer moves in whole BUFFER pixels (rounding the parallax to whole art pixels made the background step in H1).
 */
export function planLayer(l: Pick<PackLayer, 'k' | 'offsetX' | 'offsetY' | 'parallaxX' | 'parallaxY'>, n: number, cx: number, cy: number): LayerPlan {
  // (an offset in whole grid px, as in every pack file, gives the same as before; a far layer's fit may be fractional)
  return { offX: Math.round(l.offsetX * n) - Math.round(l.parallaxX * cx), offY: Math.round(l.offsetY * n) - Math.round(l.parallaxY * cy), scale: n / l.k };
}

/**
 * A far PNG layer (parallax < 1) in a view it does not cover (a wider FOV, or `least` < 1 asked for): the same layer drawn larger,
 * centred across the camera's reach and standing on its bottom. The scale is rounded up to whole buffer px per picture px when
 * that is possible, so the pixels stay sharp. A layer that covers the view (every 16:10 hill) comes back unchanged.
 */
export function pngFit(l: PackLayer, pic: { w: number; h: number }, n: number, fov: { w: number; h: number }, canvas: { w: number; h: number }, least = 1): PackLayer {
  if (l.parallaxX >= 1 && l.parallaxY >= 1) return l;
  const w = pic.w / l.k;
  const h = pic.h / l.k;
  const needW = fov.w + l.parallaxX * Math.max(0, canvas.w - fov.w);
  const needH = fov.h + l.parallaxY * Math.max(0, canvas.h - fov.h);
  const covers = l.offsetX <= 0 && l.offsetY <= 0 && l.offsetX + w >= needW && l.offsetY + h >= needH;
  if (covers && least >= 1) return l;
  let e = Math.max(least, needW / w, needH / h);
  const q = (n * e) / l.k; // buffer px per picture px
  if (q >= 1) e = (Math.ceil(q - 1e-9) * l.k) / n;
  return { ...l, k: l.k / e, offsetX: -(w * e - needW) / 2, offsetY: needH - h * e };
}

/** an effective config: layer patches from the editor / panel by layer id */
export function withLayerPatch(cfg: PackConfig, patch: Record<string, Partial<PackLayer>>): PackConfig {
  return { ...cfg, layers: cfg.layers.map((l) => (patch[l.id] ? { ...l, ...patch[l.id] } : l)) };
}
