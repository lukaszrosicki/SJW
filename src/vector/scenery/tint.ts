// Times of day of the scenery: everything is drawn in its day colours and a rule turns them into morning, dusk, night… The
// rule multiplies light and shadow separately, takes some saturation away and lays air over the far planes. What the
// floodlights reach (role "flood") stays bright at night; lamps, windows and flames (role "glow") keep their own colour. Pure.
import type { WeatherId } from '../light/styles';
import type { Paint, Shape } from '../types';

export type Rgb = [number, number, number];

export const rgbOf = (hex: string): Rgb => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
const byte = (v: number): string => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
export const hex = (c: Rgb): string => `#${byte(c[0])}${byte(c[1])}${byte(c[2])}`;
export const mix = (a: string, b: string, t: number): string => {
  const x = rgbOf(a);
  const y = rgbOf(b);
  return hex([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]);
};
/** #rrggbb with an alpha */
export const alpha = (c: string, a: number): string => `${c}${byte(a * 255)}`;

interface Rule {
  light: string;
  /** the light beside the hill when it differs from that on the far peaks (they still catch the sun at dusk) */
  near?: string;
  shadow: string;
  saturation: number;
  /** the colour of the air and how much of it lies over the farthest plane */
  air: string;
  haze: number;
  /** what the floodlights reach: light, shadow and how much of the rule above is left there */
  flood?: { light: string; shadow: string };
}

const DAY: Rule = { light: '#ffffff', shadow: '#ffffff', saturation: 1, air: '#8ec6f0', haze: 0 };

export const RULES: Record<WeatherId, Rule> = {
  day: DAY,
  morning: { light: '#fff0dc', shadow: '#b4bfe6', saturation: 0.94, air: '#f6cfc0', haze: 0.34 },
  dusk: { light: '#ffbfa0', near: '#c3b1e2', shadow: '#5f5ba6', saturation: 1, air: '#d98a9c', haze: 0.36, flood: { light: '#f6e4e6', shadow: '#7e78ba' } },
  night: { light: '#5a7cc4', shadow: '#1f2d5c', saturation: 0.82, air: '#16265a', haze: 0.42, flood: { light: '#e2ecff', shadow: '#566ca6' } },
  overcast: { light: '#dbe2ea', shadow: '#97a4b8', saturation: 0.62, air: '#b3c0ce', haze: 0.4 },
  fog: { light: '#e8edf2', shadow: '#b4bfcc', saturation: 0.58, air: '#d2dae2', haze: 0.86 },
};

/** a day colour in a time of day; `depth` 0 = beside the hill, 1 = the farthest mountains */
export function tintOf(time: WeatherId, depth: number): (colour: string, flood?: boolean) => string {
  const r = RULES[time];
  if (r === DAY) return (c) => c;
  const memo = new Map<string, string>();
  const air = rgbOf(r.air);
  const far = r.haze * depth;
  return (c, flood = false) => {
    const key = flood ? `${c}!` : c;
    const seen = memo.get(key);
    if (seen !== undefined) return seen;
    const set = flood && r.flood ? r.flood : r;
    const sun = rgbOf(set.light);
    const near = set === r && r.near ? rgbOf(r.near) : sun;
    const light = sun.map((x, i) => near[i]! + (x - near[i]!) * Math.min(1, depth * 1.3));
    const shadow = rgbOf(set.shadow);
    const v = rgbOf(c);
    const lum = (v[0] * 0.3 + v[1] * 0.59 + v[2] * 0.11) / 255;
    const out = v.map((x, i) => {
      const grey = lum * 255 + (x - lum * 255) * r.saturation;
      const lit = (grey * (shadow[i]! + (light[i]! - shadow[i]!) * lum)) / 255;
      return lit + (air[i]! - lit) * far;
    }) as Rgb;
    const text = hex(out) + c.slice(7);
    memo.set(key, text);
    return text;
  };
}

const paint = (p: Paint, f: (c: string) => string): Paint => (typeof p === 'string' ? f(p) : { ...p, stops: p.stops.map(([at, c]) => [at, f(c)] as const) });

/** the shapes of a layer in a time of day */
export function tintShapes(shapes: readonly Shape[], time: WeatherId, depth: number): Shape[] {
  if (time === 'day') return shapes as Shape[];
  const t = tintOf(time, depth);
  return shapes.map((s) => {
    if (s.role === 'glow' || s.blend || s.image !== undefined) return s;
    const f = (c: string): string => t(c, s.role === 'flood');
    return {
      ...s,
      ...(s.fill !== undefined ? { fill: paint(s.fill, f) } : {}),
      ...(s.stroke ? { stroke: { ...s.stroke, paint: paint(s.stroke.paint, f) } } : {}),
      ...(s.text ? { text: { ...s.text, color: f(s.text.color) } } : {}),
    };
  });
}
