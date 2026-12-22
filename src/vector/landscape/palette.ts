// Scenery 2.0, stage 2: the colours of the landscape planes (P0–P4, fog). One object per theme. The relations follow
// REF-MASTER / REF-MASTER-PALETTE: saturated blue sky lightening to the horizon, cool white snow with light blue shadows,
// blue rock, blue forested ridges, a light lake, green snowy firs near the hill; further = lighter and less saturated.
import type { VecThemeId } from '../recipe';

export interface PeakTones {
  snowLit: string;
  snowMid: string;
  snowShade: string;
  rockLit: string;
  rockShade: string;
  rockDark: string;
  /** what the foot of the range fades into */
  haze: string;
}

export interface RidgeTones {
  body: string;
  trees: string;
  haze: string;
}

export interface LandscapeTones {
  sky: { zenith: string; mid: string; horizon: string; glow: string };
  cloud: { lit: string; mid: string; shade: string; base: string };
  /** back and front tier of the far mountains */
  peaks: [PeakTones, PeakTones];
  /** the ridges of P2, back to front */
  ridges: [RidgeTones, RidgeTones, RidgeTones];
  valley: { snowLit: string; snowMid: string; snowShade: string; shoreForest: string; shoreForestDark: string; lakeLit: string; lake: string; lakeDeep: string; clump: string };
  near: { hillLit: string; hillMid: string; hillShade: string };
  fir: { lit: string; shade: string; snow: string; snowShade: string; trunk: string };
  /** fog colour as r, g, b (the alpha comes from the plane) */
  fog: { far: [number, number, number]; mid: [number, number, number]; valley: [number, number, number] };
}

const DAY: LandscapeTones = {
  sky: { zenith: '#1A69D2', mid: '#3A8EE6', horizon: '#9ED3F7', glow: '#C9E8FB' },
  cloud: { lit: '#FFFFFF', mid: '#EAF3FE', shade: '#C4DBF4', base: '#A9C7EC' },
  peaks: [
    { snowLit: '#F2F7FF', snowMid: '#DBE6F7', snowShade: '#AFC6EC', rockLit: '#8DB1E4', rockShade: '#6F97D7', rockDark: '#618BD0', haze: '#A6CFF3' },
    { snowLit: '#FAFCFF', snowMid: '#D7E4F7', snowShade: '#A2BCE8', rockLit: '#6A97D8', rockShade: '#4C79C4', rockDark: '#3E6AB5', haze: '#93C2EE' },
  ],
  ridges: [
    { body: '#4B83C6', trees: '#3F77BC', haze: '#86BAEA' },
    { body: '#3A72B6', trees: '#2F65A8', haze: '#76AEE3' },
    { body: '#2C629F', trees: '#235590', haze: '#6AA5DC' },
  ],
  valley: {
    snowLit: '#F1F7FF', snowMid: '#DCE9F9', snowShade: '#C3D7F2',
    shoreForest: '#2B6191', shoreForestDark: '#1F4F7C',
    lakeLit: '#C2E3FA', lake: '#84C0EC', lakeDeep: '#5C9EDB',
    clump: '#24577F',
  },
  near: { hillLit: '#F6FAFF', hillMid: '#DEEAF9', hillShade: '#C3D7F2' },
  fir: { lit: '#2F7A57', shade: '#1D5441', snow: '#F4F9FF', snowShade: '#C4D8F1', trunk: '#4A3428' },
  fog: { far: [196, 224, 248], mid: [186, 218, 246], valley: [214, 233, 250] },
};

export const LANDSCAPE_TONES: Record<VecThemeId, LandscapeTones> = { day: DAY };

export const rgba = (c: [number, number, number], a: number): string => `rgba(${c[0]},${c[1]},${c[2]},${Math.round(a * 1000) / 1000})`;
