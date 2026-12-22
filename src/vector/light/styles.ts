// Lighting styles: the same drawing with other colours, in two directions — the season (winter, summer) and the weather
// (morning, day, dusk, night, overcast, fog). The winter day is the drawing as it is; summer starts from its own day colours
// (season.ts). Another weather
// computes every colour from the day colour with a rule (light and shadow tint, saturation, haze on the far planes); any colour
// can be set by hand and then the hand wins; a colour marked "glow" (lamps, flame, windows) keeps its day value.
//   generator colours: rules and exceptions shared by all hills, public/palettes/light.json
//   hand-drawn SVG layers: exceptions per hill and per layer, in the hill's recipe (vector.light.colours)
// Pure, no DOM.
import { VEC_LAYERS, isCustomLayer } from '../recipe';
import type { VecLayerId } from '../types';
import { hexOf, parseColour, toHex } from './colour';
import { BUILTIN_COLOURS } from './builtin';
import { summerAuto } from './season';

export type WeatherId = 'morning' | 'day' | 'dusk' | 'night' | 'overcast' | 'fog';
export type SeasonId = 'winter' | 'summer';
/** a winter style has the name of its weather */
export type LightStyleId = WeatherId | `summer-${WeatherId}`;
export type RuleStyleId = Exclude<WeatherId, 'day'>;

export const WEATHERS: readonly { id: WeatherId; label: string }[] = [
  { id: 'morning', label: 'Poranek' },
  { id: 'day', label: 'Dzień' },
  { id: 'dusk', label: 'Zmierzch' },
  { id: 'night', label: 'Noc' },
  { id: 'overcast', label: 'Pochmurno' },
  { id: 'fog', label: 'Mgliście' },
];

export const RULE_STYLES: readonly RuleStyleId[] = ['morning', 'dusk', 'night', 'overcast', 'fog'];

export const SEASONS: readonly { id: SeasonId; label: string }[] = [
  { id: 'winter', label: 'Zima' },
  { id: 'summer', label: 'Lato' },
];

export const styleId = (season: SeasonId, weather: WeatherId): LightStyleId => (season === 'summer' ? `summer-${weather}` : weather);
export const seasonOf = (style: LightStyleId): SeasonId => (style.startsWith('summer-') ? 'summer' : 'winter');
export const weatherOf = (style: LightStyleId): WeatherId => style.replace('summer-', '') as WeatherId;

/** all twelve, winter first; a summer label says so */
export const LIGHT_STYLES: readonly { id: LightStyleId; label: string }[] = SEASONS.flatMap((s) =>
  WEATHERS.map((w) => ({ id: styleId(s.id, w.id), label: s.id === 'summer' ? `Lato · ${w.label}` : w.label })),
);
export const stylesOfSeason = (season: SeasonId): { id: LightStyleId; label: string }[] => WEATHERS.map((w) => ({ id: styleId(season, w.id), label: w.label }));
export const styleLabel = (id: LightStyleId): string => LIGHT_STYLES.find((s) => s.id === id)!.label;

export const isLightStyle = (v: unknown): v is LightStyleId => LIGHT_STYLES.some((s) => s.id === v);

export interface LightRule {
  /** multiplies the bright parts of the drawing */
  light: string;
  /** multiplies the dark parts */
  shadow: string;
  /** the colour of the air: the further a plane is, the more it takes it */
  air: string;
  /** 0..1, how much of the air the furthest plane takes */
  airAmount: number;
  /** 1 = as in the day */
  saturation: number;
  /** how thick the bands of fog between the planes are, 1 = as in the day */
  mist: number;
}

export const DEFAULT_RULES: Readonly<Record<RuleStyleId, Readonly<LightRule>>> = {
  morning: { light: '#FFEBDD', shadow: '#B9C0E8', air: '#F4D2CC', airAmount: 0.26, saturation: 0.9, mist: 1 },
  dusk: { light: '#F8B3A6', shadow: '#6A64AA', air: '#A9709C', airAmount: 0.3, saturation: 0.95, mist: 1 },
  night: { light: '#6784C2', shadow: '#2A3862', air: '#16244A', airAmount: 0.35, saturation: 0.8, mist: 1 },
  overcast: { light: '#D3DAE4', shadow: '#939EB0', air: '#B0BBC9', airAmount: 0.32, saturation: 0.55, mist: 1.2 },
  fog: { light: '#E6EAF0', shadow: '#BAC3D0', air: '#CED6DF', airAmount: 0.88, saturation: 0.6, mist: 2.2 },
};

/** what is set by hand for one colour; every field is optional */
export type ColourEntry = Partial<Record<LightStyleId, string>> & {
  /** a source of light: all styles keep the day colour */
  glow?: boolean;
};

/** layer id (or '*' = every layer) → day colour of the drawing ('#RRGGBB') → what is set */
export type ColourTable = Record<string, Record<string, ColourEntry>>;

/** public/palettes/light.json */
export interface LightFile {
  version: 1;
  rules: Partial<Record<RuleStyleId, Partial<LightRule>>>;
  colours: ColourTable;
}

/** vector.light of a hill */
export interface HillLight {
  /** the hill's own style; missing = day */
  style?: LightStyleId;
  /** exceptions for the hill's hand-drawn SVG layers */
  colours?: ColourTable;
}

export const emptyLightFile = (): LightFile => ({ version: 1, rules: {}, colours: {} });

export function normalizeColours(raw: unknown): ColourTable {
  const out: ColourTable = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [layer, colours] of Object.entries(raw as ColourTable)) {
    if (layer !== '*' && !isCustomLayer(layer) && !VEC_LAYERS.some((l) => l.id === layer)) continue;
    for (const [key, v] of Object.entries(colours ?? {})) {
      const hex = toHex(key);
      if (!hex || !v || typeof v !== 'object') continue;
      const entry: ColourEntry = {};
      for (const s of LIGHT_STYLES) {
        const c = typeof v[s.id] === 'string' ? toHex(v[s.id]!) : null;
        if (c) entry[s.id] = c;
      }
      if (typeof v.glow === 'boolean') entry.glow = v.glow;
      if (Object.keys(entry).length) (out[layer] ??= {})[hex] = entry;
    }
  }
  return out;
}

export function normalizeRule(raw: Partial<LightRule> | undefined): Partial<LightRule> {
  const out: Partial<LightRule> = {};
  for (const k of ['light', 'shadow', 'air'] as const) {
    const c = typeof raw?.[k] === 'string' ? toHex(raw[k]!) : null;
    if (c) out[k] = c;
  }
  for (const [k, hi] of [['airAmount', 1], ['saturation', 2], ['mist', 4]] as const) {
    const v = raw?.[k];
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = Math.max(0, Math.min(hi, v));
  }
  return out;
}

export function normalizeLightFile(raw: unknown): LightFile {
  const o = (raw ?? {}) as Partial<LightFile>;
  const rules: LightFile['rules'] = {};
  for (const id of RULE_STYLES) {
    const r = normalizeRule(o.rules?.[id]);
    if (Object.keys(r).length) rules[id] = r;
  }
  return { version: 1, rules, colours: normalizeColours(o.colours) };
}

export function normalizeHillLight(raw: unknown): HillLight | undefined {
  const o = (raw ?? {}) as HillLight;
  const colours = normalizeColours(o.colours);
  const out: HillLight = {
    ...(isLightStyle(o.style) && o.style !== 'day' ? { style: o.style } : {}),
    ...(Object.keys(colours).length ? { colours } : {}),
  };
  return Object.keys(out).length ? out : undefined;
}

export const ruleOf = (file: LightFile, style: RuleStyleId): LightRule => ({ ...DEFAULT_RULES[style], ...file.rules[style] });

const smooth = (a: number, b: number, v: number): number => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** the rule: saturation, then the light / shadow tint by the brightness of the colour, then the air by the depth (0 near … 1 far) */
export function applyRule(hex: string, rule: LightRule, depth: number): string {
  const c = parseColour(hex)!;
  const light = parseColour(rule.light)!;
  const shadow = parseColour(rule.shadow)!;
  const air = parseColour(rule.air)!;
  const lum = (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) / 255;
  const t = smooth(0.1, 0.9, lum);
  const haze = rule.airAmount * Math.max(0, Math.min(1, depth));
  const one = (k: 'r' | 'g' | 'b'): number => {
    const sat = Math.max(0, Math.min(255, lum * 255 + (c[k] - lum * 255) * rule.saturation));
    const tinted = (sat * (shadow[k] + (light[k] - shadow[k]) * t)) / 255;
    return tinted + (air[k] - tinted) * haze;
  };
  return hexOf({ r: one('r'), g: one('g'), b: one('b') });
}

/** how far a plane is: 0 for the world (parallax 1), 1 for the sky */
export const depthOf = (layer: VecLayerId): number => 1 - (VEC_LAYERS.find((l) => l.id === layer)?.parallax ?? 1);

/** where a colour comes from: the generator or a hand-drawn SVG file */
export type ColourScope = 'gen' | 'file';

export type ValueSource = 'drawing' | 'rule' | 'glow' | 'default' | 'user';

export interface Resolved {
  hex: string;
  from: ValueSource;
}

export interface Lighting {
  style: LightStyleId;
  /** the thickness of the fog bands, 1 = as drawn */
  mist: number;
  /** the colour of `hex` (a colour of the drawing, '#RRGGBB') in `layer` */
  resolve(layer: VecLayerId, hex: string, scope: ColourScope): Resolved;
  /** is the colour a source of light? */
  glows(layer: VecLayerId, hex: string, scope: ColourScope): boolean;
  /** true when nothing can change: the day, with no colour set by hand for that scope */
  identity(scope: ColourScope): boolean;
  /** equal keys give equal colours */
  key: string;
}

interface Candidate {
  entry: ColourEntry;
  user: boolean;
}

/** `ownSummer`: layers whose summer picture is a file of its own (its snow is not turned green) */
export function makeLighting(style: LightStyleId, file: LightFile, hill: HillLight | undefined, ownSummer: readonly VecLayerId[] = [], depth: (layer: VecLayerId) => number = depthOf): Lighting {
  const season = seasonOf(style);
  const weather = weatherOf(style);
  const own = hill?.colours ?? {};
  /** strongest first: what the user set for the layer, then for every layer, then the built-in values of the generator */
  const candidates = (layer: VecLayerId, hex: string, scope: ColourScope): Candidate[] => {
    const tables: [ColourTable, boolean][] = scope === 'file' ? [[own, true]] : [[file.colours, true], [BUILTIN_COLOURS, false]];
    const out: Candidate[] = [];
    for (const [t, user] of tables) {
      for (const key of [layer, '*']) {
        const entry = t[key]?.[hex];
        if (entry) out.push({ entry, user });
      }
    }
    return out;
  };
  const first = <K extends keyof ColourEntry>(list: Candidate[], k: K): { value: NonNullable<ColourEntry[K]>; user: boolean } | null => {
    for (const c of list) if (c.entry[k] !== undefined) return { value: c.entry[k] as NonNullable<ColourEntry[K]>, user: c.user };
    return null;
  };
  const rule = weather === 'day' ? null : ruleOf(file, weather);
  const changesDay = (t: ColourTable): boolean => Object.values(t).some((m) => Object.values(m).some((e) => e.day !== undefined));
  return {
    style,
    mist: rule?.mist ?? 1,
    glows: (layer, hex, scope) => first(candidates(layer, hex, scope), 'glow')?.value === true,
    resolve(layer, hex, scope) {
      const list = candidates(layer, hex, scope);
      const day = first(list, 'day');
      const winterDay = day?.value ?? hex;
      const asWinterDay: Resolved = { hex: winterDay, from: day ? (day.user ? 'user' : 'default') : 'drawing' };
      /** the weather on top of the day colour `base`; `id` is the style whose own values count */
      const inWeather = (id: LightStyleId, base: Resolved): Resolved => {
        if (!rule) return base;
        const set = first(list, id);
        // "glow" beats a built-in value of the style, but not a value the user set for it
        if (set?.user) return { hex: set.value, from: 'user' };
        if (first(list, 'glow')?.value === true) return { hex: base.hex, from: 'glow' };
        if (set) return { hex: set.value, from: 'default' };
        return { hex: applyRule(base.hex, rule, depth(layer)), from: 'rule' };
      };
      if (season === 'winter') return inWeather(weather, asWinterDay);
      const set = first(list, 'summer-day');
      let summerDay: Resolved = asWinterDay;
      if (set) summerDay = { hex: set.value, from: set.user ? 'user' : 'default' };
      else if (scope === 'file' && !ownSummer.includes(layer)) {
        const green = summerAuto(layer, winterDay);
        if (green !== winterDay) summerDay = { hex: green, from: 'rule' };
      }
      if (weather === 'day') return summerDay;
      // what summer does not change looks as in winter, with its values, unless one is set for the summer style itself
      if (summerDay.hex === winterDay && !first(list, style)) return inWeather(weather, asWinterDay);
      return inWeather(style, summerDay);
    },
    identity: (scope) => style === 'day' && !changesDay(scope === 'file' ? own : file.colours),
    key: JSON.stringify([style, rule, file.colours, own, ownSummer]),
  };
}
