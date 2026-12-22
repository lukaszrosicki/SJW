// The colours of the hill objects and the foreground of a theme in one object (the landscape planes have theirs in
// landscape/palette.ts, the hill itself in hill2/palette.ts).
import type { VecThemeId } from './recipe';

export interface VecPalette {
  snow: { top: string; mid: string; low: string; drift: string; edgeShade: string; fold: string; clear: string };
  tree: { lit: string; shade: string; snow: string; snowShade: string; trunk: string };
  rock: { lit: string; mid: string; shade: string };
  piste: { white: string; soft: string; shade: string; edge: string; track: string };
  /** the dark side of the landing hill and the walls of the inrun */
  side: { face: string; top: string; bottom: string; trim: string };
  stone: { face: string; block: string; blockLit: string };
  steel: { dark: string; face: string; lit: string; rail: string };
  deck: { wood: string; woodLit: string };
  lamp: { core: string; glow: string; glowOut: string };
  /** the wooden barrier: boards, the lit top board, the joints, the posts and the cap on top (snow in winter) */
  fence: { board: string; boardLit: string; joint: string; post: string; cap: string };
  board: { face: string; ink: string; k: string; kInk: string; hs: string; post: string };
  /** the safety net: its mesh, the posts and the band on top */
  net: { mesh: string; post: string; band: string };
  /** the colour panels, in turn, and the joint between two of them */
  panels: { colours: readonly string[]; joint: string; cap: string };
  /** the pane is drawn with `opacity` */
  glass: { pane: string; opacity: number; glint: string; frame: string };
  /** the distance lines on the landing hill */
  mark: { line: string; k: string; hs: string; ink: string };
}

const DAY: VecPalette = {
  snow: { top: '#FBFDFF', mid: '#E4EFFD', low: '#BDD5F6', drift: '#AFCBF5', edgeShade: '#C7DBF9', fold: '#EDF4FE', clear: 'rgba(214,230,251,0)' },
  tree: { lit: '#226652', shade: '#13463E', snow: '#F4F9FF', snowShade: '#B7CFF1', trunk: '#3B2A26' },
  rock: { lit: '#7A7690', mid: '#5A5772', shade: '#403E58' },
  piste: { white: '#FFFFFF', soft: '#E7F0FD', shade: '#C6DAF6', edge: '#93B0DC', track: '#A9C4EA' },
  side: { face: '#2C304F', top: '#454B72', bottom: '#20233C', trim: '#6F789F' },
  stone: { face: '#3A3C56', block: '#454866', blockLit: '#53577A' },
  steel: { dark: '#232640', face: '#363A58', lit: '#555B80', rail: '#D3DDEF' },
  deck: { wood: '#6E4A33', woodLit: '#8E6342' },
  lamp: { core: '#FFF6CC', glow: 'rgba(255,226,140,0.75)', glowOut: 'rgba(255,226,140,0)' },
  fence: { board: '#9A6A3D', boardLit: '#B98652', joint: '#583823', post: '#4B2F1D', cap: '#EEF4FD' },
  board: { face: '#F5F7FC', ink: '#1B2348', k: '#D2323A', kInk: '#FFFFFF', hs: '#F2A818', post: '#4A5070' },
  net: { mesh: '#E8652B', post: '#3D496F', band: '#F58A32' },
  panels: { colours: ['#E5382F', '#1E6FD9', '#FFC62E'], joint: '#24304A', cap: '#F2F6FD' },
  glass: { pane: '#96CDFF', opacity: 0.34, glint: 'rgba(255,255,255,0.6)', frame: '#8E9CBC' },
  mark: { line: '#1F74D4', k: '#D2323A', hs: '#E89B0C', ink: '#1B2348' },
};

export const VEC_PALETTES: Record<VecThemeId, VecPalette> = { day: DAY };
export const VEC_THEMES: { id: VecThemeId; label: string }[] = [{ id: 'day', label: 'Dzień (zima)' }];
