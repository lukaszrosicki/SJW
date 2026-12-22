// O1.1: state of the developer panel (F1) <-> the address bar. Pure (no DOM): parse / serialize.
// The panel is a test tool: nothing here changes the simulation; `wind` is a forced test wind (see TrainingSession.setTestWind).
import type { PackLayer } from '../vector/packLayers';
import { PRESET_STRENGTH, clampStrength, type Level, type Preset } from '../sim/competition/difficulty';
import { isLightStyle, type LightStyleId } from '../vector/light/styles';

/** H1 / H2: overrides of the hill's own pack settings; null = what public/hills/pack/<id>.json says */
export interface PackDev {
  /** per layer id: the fields that differ from the file (URL key `pl`, JSON) */
  layers: Record<string, Partial<Omit<PackLayer, 'id'>>>;
  /** field of view preset (its width): 320 / 280 / 240 */
  fov: number | null;
  /** the old fixed 16:10 view (URL `ar=fixed`); null = the view fills the window's shape */
  aspect: 'fixed' | null;
  /** jumper / screen scale N */
  n: number | null;
  /** profile offset on the grid, px */
  px: number | null;
  py: number | null;
  /** game window width: 640 / 1280 / 1920 (null = the browser window, at most 2800x1200) */
  win: number | null;
  /** overlay of the profile with P / K / HS */
  lines: boolean;
  /** landing zone lines */
  zone: boolean;
  /** live fps / ms / layer memory counter in the corner */
  perf: boolean;
  /** draw the jumper on the smooth hand-drawn track (render only); default on */
  smooth: boolean;
}

export const PACK_DEFAULTS: PackDev = { layers: {}, fov: null, aspect: null, n: null, px: null, py: null, win: null, lines: false, zone: true, perf: false, smooth: true };

export interface DevState {
  /** panel open */
  panel: boolean;
  /** hill id (pack-<id>, public/hills/pack/<id>.json); null = the first one */
  hill: string | null;
  gate: number | null;
  /** seed of the first jump (wind, judges' marks) */
  seed: number | null;
  /** forced wind, m/s in the FIS sign (> 0 = headwind); null = the seed's own wind */
  wind: number | null;
  /** random wind only: false freezes the angle (no gusts) */
  gusts: boolean;
  /** precipitation 0 (off) … 3 (heavy) */
  snow: 0 | 1 | 2 | 3;
  /** lighting style (render only); null = the hill's own */
  light: LightStyleId | null;
  /** competition difficulty (docs/17 §3): level of the event and strength of the CPU field, % of SJ3 */
  level: Level;
  strength: number;
  /** seed of the next competition; null = random */
  compSeed: number | null;
  pack: PackDev;
}

export const DEV_DEFAULTS: DevState = {
  panel: false, hill: null, gate: null, seed: null, wind: null, gusts: true, snow: 0, light: null, level: 'wc', strength: 100, compSeed: null, pack: PACK_DEFAULTS,
};

/** every query key the panel owns (other keys — physics, draft, look … — pass through untouched) */
const OWNED = ['panel', 'hill', 'gate', 'seed', 'wind', 'gusts', 'snow', 'light', 'level', 'diff', 'strength', 'compseed', 'pl', 'fov', 'ar', 'pn', 'win', 'ppx', 'ppy', 'lines', 'zone', 'perf', 'smooth'] as const;

const num = (v: string | null): number | null => (v !== null && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
/** a layer patch from the URL: only known fields of the right type */
function sanitizeLayerPatch(v: Partial<PackLayer>): Partial<Omit<PackLayer, 'id'>> {
  const out: Partial<Omit<PackLayer, 'id'>> = {};
  const n = (x: unknown, lo: number, hi: number): number | undefined => (typeof x === 'number' && Number.isFinite(x) ? clamp(x, lo, hi) : undefined);
  if (typeof v.file === 'string' && /^[\w@.-]+\.png$/i.test(v.file)) out.file = v.file;
  for (const [k, lo, hi] of [['k', 1, 16], ['offsetX', -8000, 8000], ['offsetY', -8000, 8000], ['parallaxX', -2, 4], ['parallaxY', -2, 4], ['z', -1000, 1000], ['brightness', 0, 300], ['scale', 0.4, 1]] as const) {
    const x = n(v[k], lo, hi);
    if (x !== undefined) out[k] = x;
  }
  if (typeof v.mirror === 'boolean') out.mirror = v.mirror;
  return out;
}

export function parseDevState(search: string): DevState {
  const q = new URLSearchParams(search);
  const s: DevState = { ...DEV_DEFAULTS, pack: { ...PACK_DEFAULTS, layers: {} } };
  s.panel = q.get('panel') === '1';
  const hill = q.get('hill');
  if (hill && /^[\w-]+$/.test(hill)) s.hill = hill;
  const gate = num(q.get('gate'));
  if (gate !== null) s.gate = clamp(Math.round(gate), 1, 30);
  const seed = num(q.get('seed'));
  if (seed !== null && seed >= 0) s.seed = Math.floor(seed) >>> 0;
  const wind = num(q.get('wind'));
  if (wind !== null) s.wind = Math.round(clamp(wind, -5, 5) * 10) / 10;
  s.gusts = q.get('gusts') !== '0';
  const snow = num(q.get('snow'));
  if (snow !== null) s.snow = clamp(Math.round(snow), 0, 3) as DevState['snow'];
  const light = q.get('light');
  if (isLightStyle(light)) s.light = light;
  const level = q.get('level');
  if (level === 'wc' || level === 'coc' || level === 'fis' || level === 'jun') s.level = level;
  const diff = q.get('diff');
  if (diff && diff in PRESET_STRENGTH) s.strength = PRESET_STRENGTH[diff as Preset];
  const strength = num(q.get('strength'));
  if (strength !== null) s.strength = clampStrength(strength);
  const compSeed = num(q.get('compseed'));
  if (compSeed !== null && compSeed >= 0) s.compSeed = Math.floor(compSeed) >>> 0;
  const pk = s.pack;
  const int = (key: string, lo: number, hi: number): number | null => {
    const v = num(q.get(key));
    return v === null ? null : clamp(Math.round(v), lo, hi);
  };
  const pl = q.get('pl');
  if (pl?.startsWith('{')) {
    try {
      const o = JSON.parse(pl) as Record<string, Partial<PackLayer>>;
      for (const [id, v] of Object.entries(o)) if (/^[\w-]+$/.test(id) && v && typeof v === 'object') pk.layers[id] = sanitizeLayerPatch(v);
    } catch {
      /* not JSON: ignored */
    }
  }
  const fov = int('fov', 0, 1000);
  pk.fov = fov === 320 || fov === 280 || fov === 240 ? fov : null;
  pk.aspect = q.get('ar') === 'fixed' ? 'fixed' : null;
  pk.n = int('pn', 1, 16);
  pk.perf = q.get('perf') === '1';
  pk.smooth = q.get('smooth') !== '0';
  pk.px = int('ppx', -4000, 4000);
  pk.py = int('ppy', -4000, 4000);
  const win = int('win', 0, 5000);
  pk.win = win === 640 || win === 1280 || win === 1920 ? win : null;
  pk.lines = q.get('lines') === '1';
  pk.zone = q.get('zone') !== '0';
  return s;
}

/** the query string (with the leading `?`, or '' when empty) for a state, on top of the keys of `search` the panel does not own */
export function serializeDevState(s: DevState, search: string): string {
  const q = new URLSearchParams(search);
  for (const k of OWNED) q.delete(k);
  if (s.panel) q.set('panel', '1');
  if (s.hill) q.set('hill', s.hill);
  if (s.gate !== null) q.set('gate', String(s.gate));
  if (s.seed !== null) q.set('seed', String(s.seed));
  if (s.wind !== null) q.set('wind', String(Math.round(s.wind * 10) / 10));
  if (!s.gusts) q.set('gusts', '0');
  if (s.snow) q.set('snow', String(s.snow));
  if (s.light) q.set('light', s.light);
  if (s.level !== 'wc') q.set('level', s.level);
  if (s.strength !== 100) q.set('strength', String(s.strength));
  if (s.compSeed !== null) q.set('compseed', String(s.compSeed));
  const pk = s.pack;
  if (Object.keys(pk.layers).length) q.set('pl', JSON.stringify(pk.layers));
  if (pk.fov !== null) q.set('fov', String(pk.fov));
  if (pk.aspect) q.set('ar', pk.aspect);
  if (pk.n !== null) q.set('pn', String(pk.n));
  if (pk.win !== null) q.set('win', String(pk.win));
  if (pk.px !== null) q.set('ppx', String(pk.px));
  if (pk.py !== null) q.set('ppy', String(pk.py));
  if (pk.lines) q.set('lines', '1');
  if (!pk.zone) q.set('zone', '0');
  if (pk.perf) q.set('perf', '1');
  if (!pk.smooth) q.set('smooth', '0');
  const out = q.toString();
  return out ? `?${out}` : '';
}
