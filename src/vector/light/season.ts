// Summer: the same drawing without snow. The generator's winter colours get summer ones (green matting on the landing hill, a
// grey track on the inrun, meadows, firs without snow, snow left only on the lit tops of the mountains); in the user's
// hand-drawn layers of the landscape the whites and pale blues are turned green automatically (it cannot tell snow from
// anything else that white: such a colour is set back by hand). Pure, no DOM.
import { HILL_TONES } from '../hill2/palette';
import { KNOLL_COLOUR, lighter } from '../hill2/knoll';
import { LANDSCAPE_TONES } from '../landscape/palette';
import { VEC_PALETTES } from '../palette';
import type { Paint, Shape, VecLayerId, VecScene } from '../types';
import { hexOf, parseColour, toHex } from './colour';

const land = LANDSCAPE_TONES.day;
const hill = HILL_TONES.day;
const vec = VEC_PALETTES.day;

type Pairs = [winter: string, summer: string][];

/** summer colours of the generator, per layer: winter colour → summer colour */
const meadow: Pairs = [
  [land.near.hillLit, '#9CC25E'],
  [land.near.hillMid, '#82AE4C'],
  [land.near.hillShade, '#689440'],
];
const grass: Pairs = [
  [hill.terrain.lit, '#8DB956'],
  [hill.terrain.mid, '#76A546'],
  [hill.terrain.low, '#5F8C38'],
  [hill.terrain.shade, '#4E7630'],
];
const firs: Pairs = [
  [land.fir.snow, '#3E8A52'],
  [land.fir.snowShade, '#2C6E45'],
];
const [backPeak, frontPeak] = land.peaks;
const ridgeSummer: [string, string, string][] = [
  ['#4E8584', '#437A74', '#8FBFD0'],
  ['#3C7468', '#31665A', '#7DB0BE'],
  ['#2F6250', '#255443', '#6CA2A8'],
];

export const SUMMER_GEN: Partial<Record<VecLayerId, Pairs>> = {
  // the lit snow stays: what is left of it near the tops
  'mtn-far': [
    [backPeak.snowMid, '#8FA79A'], [backPeak.snowShade, '#6E8C8A'], [backPeak.rockLit, '#86A6B0'], [backPeak.rockShade, '#668C9C'], [backPeak.rockDark, '#58808F'],
    [frontPeak.snowMid, '#7F9A80'], [frontPeak.snowShade, '#5E7D72'], [frontPeak.rockLit, '#5F8780'], [frontPeak.rockShade, '#466C6A'], [frontPeak.rockDark, '#3A5C5C'],
  ],
  ridges: land.ridges.flatMap((r, i): Pairs => [[r.body, ridgeSummer[i]![0]], [r.trees, ridgeSummer[i]![1]], [r.haze, ridgeSummer[i]![2]]]),
  valley: [
    [land.valley.snowLit, '#A9C96B'], [land.valley.snowMid, '#8DB457'], [land.valley.snowShade, '#729C49'],
    [land.valley.shoreForest, '#35663C'], [land.valley.shoreForestDark, '#27512F'], [land.valley.clump, '#2C5A35'],
  ],
  forest: [...meadow, ...firs],
  ground: [...grass, ...firs],
  hill: [
    // the landing hill: plastic matting
    [hill.snow.lit, '#63B27A'], [hill.snow.soft, '#529F6B'], [hill.snow.shade, '#3F8257'],
    ...grass,
    [vec.fence.cap, vec.fence.boardLit],
    // dark green dots would be lost on the green matting
    [KNOLL_COLOUR, '#EAF4E6'], [lighter(KNOLL_COLOUR), '#D3E9D0'],
  ],
  front: [
    [vec.tree.snow, '#3E8A52'], [vec.tree.snowShade, '#2C6E45'],
    [vec.snow.top, '#8DB956'], [vec.snow.mid, '#76A546'], [vec.snow.low, '#5F8C38'], [vec.snow.drift, '#689440'], [vec.snow.edgeShade, '#6F9C42'], [vec.snow.fold, '#85B350'],
  ],
};

/** the shapes that are not snow but share a snow colour: they get a colour of their own before the lighting */
export const SUMMER_TRACK = { lit: '#9AA3AD', groove: '#626B76', roof: '#6B4630' } as const;
const KEEP: { layer: VecLayerId; role: string; from: string; to: string }[] = [
  { layer: 'hill', role: 'inrun-track', from: hill.snow.lit, to: SUMMER_TRACK.lit },
  { layer: 'hill', role: 'inrun-groove', from: hill.snow.groove, to: SUMMER_TRACK.groove },
  { layer: 'hill', role: 'tower', from: hill.snow.lit, to: SUMMER_TRACK.roof },
  // the white of the distance boards and of the glints on the lake stays white
  { layer: 'hill', role: 'board', from: '#FFFFFF', to: '#FEFEFE' },
  { layer: 'valley', role: 'lake', from: land.valley.snowLit, to: '#F0F7FF' },
];

const same = (a: Paint | undefined, hex: string): boolean => typeof a === 'string' && toHex(a) === toHex(hex);

function summerShape(layer: VecLayerId, s: Shape): Shape {
  if (s.blend) return s;
  for (const k of KEEP) {
    if (k.layer !== layer || k.role !== s.role) continue;
    if (same(s.fill, k.from)) return { ...s, fill: k.to };
    if (s.text && same(s.text.color, k.from)) return { ...s, text: { ...s.text, color: k.to } };
  }
  return s;
}

/** the summer drawing: only the shapes of KEEP change here, the rest changes by colour (SUMMER_GEN) */
export function summerScene(scene: VecScene): VecScene {
  return { ...scene, layers: scene.layers.map((l) => (KEEP.some((k) => k.layer === l.id) ? { ...l, shapes: l.shapes.map((s) => summerShape(l.id, s)) } : l)) };
}

/** the layers of a hand-drawn SVG whose snow turns green by itself */
export const AUTO_LAYERS: readonly VecLayerId[] = ['mtn-far', 'ridges', 'valley', 'forest', 'ground'];

type Ramp = [lum: number, colour: string][];
const GREEN: Ramp = [[0.6, '#5F8C38'], [0.8, '#76A546'], [0.92, '#85B350'], [1, '#9CC25E']];
const ROCK: Ramp = [[0.6, '#5E7D72'], [0.8, '#7B958B'], [0.95, '#97AC9F']];

function along(ramp: Ramp, v: number): string {
  let i = 0;
  while (i + 2 < ramp.length && v > ramp[i + 1]![0]) i++;
  const [a, ca] = ramp[i]!;
  const [b, cb] = ramp[i + 1]!;
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  const p = parseColour(ca)!;
  const q = parseColour(cb)!;
  return hexOf({ r: p.r + (q.r - p.r) * t, g: p.g + (q.g - p.g) * t, b: p.b + (q.b - p.b) * t });
}

/** the summer colour of a colour of a hand-drawn layer; the same colour when it does not look like snow */
export function summerAuto(layer: VecLayerId, hex: string): string {
  if (!AUTO_LAYERS.includes(layer)) return hex;
  const c = parseColour(hex)!;
  const lum = (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) / 255;
  // snow: bright, and white, grey or pale blue (nothing warmer than a neutral)
  const cold = c.b >= c.r - 4 && c.g >= c.r - 4 && c.b >= c.g - 6;
  if (lum < 0.6 || !cold) return hex;
  if (layer !== 'mtn-far') return along(GREEN, lum);
  return lum >= 0.92 ? hex : along(ROCK, lum);
}
