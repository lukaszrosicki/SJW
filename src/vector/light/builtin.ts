// Generator colours that the rule cannot make from the day colour: the sky, the clouds and the fog get their own values per
// weather (a day blue does not turn into a dusk by tinting it), the lamps and windows give light, and summer has its own
// colour for everything that is snow in winter. The user's values in public/palettes/light.json win over these.
import { LANDSCAPE_TONES } from '../landscape/palette';
import { VEC_PALETTES } from '../palette';
import { HILL_TONES } from '../hill2/palette';
import { hexOf, toHex } from './colour';
import { SUMMER_GEN } from './season';
import type { VecLayerId } from '../types';
import type { ColourEntry, ColourTable } from './styles';

type Five = [morning: string, dusk: string, night: string, overcast: string, fog: string];
const five = ([morning, dusk, night, overcast, fog]: Five): ColourEntry => ({ morning, dusk, night, overcast, fog });
const rgb = ([r, g, b]: readonly number[]): string => hexOf({ r: r!, g: g!, b: b! });

const land = LANDSCAPE_TONES.day;
const vec = VEC_PALETTES.day;
const hill = HILL_TONES.day;

const table = (pairs: [string, ColourEntry][]): Record<string, ColourEntry> => Object.fromEntries(pairs.map(([c, e]) => [toHex(c)!, e]));

const winter: ColourTable = {
  sky: table([
    [land.sky.zenith, five(['#4F7FC4', '#2B2F6E', '#050B22', '#7E8EA3', '#B9C3CF'])],
    [land.sky.mid, five(['#85A8DA', '#6A4C8C', '#0B1636', '#98A5B6', '#C8D0DA'])],
    [land.sky.horizon, five(['#F6CFC0', '#F28A5C', '#1B2E58', '#BAC4CF', '#D9DFE6'])],
    [land.sky.glow, five(['#FFE6C4', '#FFC27A', '#28406C', '#C8D0DA', '#E2E7EC'])],
  ]),
  clouds: table([
    [land.cloud.lit, five(['#FFF1E2', '#FFC89A', '#4A5C8A', '#DDE2E9', '#E9EDF2'])],
    [land.cloud.mid, five(['#F8DCD8', '#E58E80', '#33446E', '#C2CAD5', '#DCE2E9'])],
    [land.cloud.shade, five(['#D5C2DA', '#9A5F8C', '#22305A', '#A3ADBC', '#CCD4DE'])],
    [land.cloud.base, five(['#B6AED2', '#6C4C80', '#192648', '#8E99AA', '#C2CBD6'])],
  ]),
  'fog-far': table([[rgb(land.fog.far), five(['#F3D6CF', '#C98098', '#1E3058', '#BCC5D0', '#D6DDE5'])]]),
  'fog-mid': table([[rgb(land.fog.mid), five(['#EDD2D2', '#B4749A', '#1B2C52', '#B6C0CC', '#D3DAE3'])]]),
  'fog-valley': table([[rgb(land.fog.valley), five(['#F6E0D8', '#C28CA6', '#23365E', '#C5CDD7', '#DCE2E9'])]]),
  hill: table([[hill.glass.lit, { night: '#FFD98A' }]]),
  '*': table([
    [vec.lamp.core, { glow: true }],
    [toHex(vec.lamp.glow)!, { glow: true }],
  ]),
};

function withSummer(base: ColourTable): ColourTable {
  const out: ColourTable = { ...base };
  for (const [layer, pairs] of Object.entries(SUMMER_GEN) as [VecLayerId, [string, string][]][]) {
    const own = { ...out[layer] };
    for (const [from, to] of pairs) own[toHex(from)!] = { ...own[toHex(from)!], 'summer-day': toHex(to)! };
    out[layer] = own;
  }
  return out;
}

export const BUILTIN_COLOURS: ColourTable = withSummer(winter);
