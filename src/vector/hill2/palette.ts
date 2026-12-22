// Scenery 2.0, stage 1: the limited palette of the hill itself (2–4 tones per material, light from the top left). The tones
// follow the relations of REF-MASTER-PALETTE (white and ice-blue snow, navy structure, slate concrete, warm wood, blue glass);
// they are not picked from the pictures pixel by pixel. One object per theme, like vector/palette.ts.
import type { VecThemeId } from '../recipe';

export interface Tones3 {
  lit: string;
  face: string;
  dark: string;
}

export interface HillTones {
  /** the riding snow: top, the shaded lower part of the white side, the groove of the inrun track */
  snow: { lit: string; soft: string; shade: string; groove: string };
  /** the terrain the hill stands on */
  terrain: { lit: string; mid: string; low: string; shade: string };
  /** the dark side of the landing hill and of the inrun beam */
  structure: Tones3;
  /** the wall under the take-off, pillar feet */
  concrete: Tones3;
  /** pillars and braces */
  steel: Tones3;
  /** the start deck and the cabin */
  wood: Tones3;
  glass: { face: string; lit: string };
}

const DAY: HillTones = {
  snow: { lit: '#FFFFFF', soft: '#E9F2FD', shade: '#CADCF4', groove: '#B3CAEA' },
  terrain: { lit: '#F5F9FF', mid: '#DDE9F9', low: '#C4D7F1', shade: '#A9C2E7' },
  structure: { lit: '#3F496F', face: '#333D65', dark: '#2A3355' },
  concrete: { lit: '#6D7999', face: '#5E698A', dark: '#515C7D' },
  steel: { lit: '#49567E', face: '#3D496F', dark: '#333E60' },
  wood: { lit: '#9F6C43', face: '#8C5B37', dark: '#764C2F' },
  glass: { face: '#2E5EA6', lit: '#86BAEC' },
};

export const HILL_TONES: Record<VecThemeId, HillTones> = { day: DAY };

/** every colour of a tone set (palette test) */
export const tonesOf = (t: HillTones): string[] => Object.values(t).flatMap((m) => Object.values(m as Record<string, string>));
