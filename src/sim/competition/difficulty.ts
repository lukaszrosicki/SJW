// Competition difficulty (docs/17 §3). Two independent knobs on top of the SJ3 CPU model: the level of the event shifts the
// position p on the strength list, the strength (percent of the original) scales the CPU's mistakes.

/** `jun` is the career's junior level (docs/23 §2) */
export type Level = 'wc' | 'coc' | 'fis' | 'jun';
export type Preset = 'easy' | 'medium' | 'hard';

export interface Difficulty {
  level: Level;
  /** percent of the original SJ3 strength; 100 = SJ3 */
  strength: number;
}

export const LEVEL_SHIFT: Record<Level, number> = { wc: 0, coc: 40, fis: 70, jun: 100 };
export const LEVEL_NAME: Record<Level, string> = { wc: 'Puchar Świata', coc: 'Puchar Kontynentalny', fis: 'Puchar Międzynarodowy', jun: 'Juniorzy' };
export const PRESET_STRENGTH: Record<Preset, number> = { easy: 70, medium: 100, hard: 140 };
export const STRENGTH_MIN = 40;
export const STRENGTH_MAX = 200;

export const BASE_DIFFICULTY: Difficulty = { level: 'wc', strength: 100 };

export const clampStrength = (v: number): number => Math.max(STRENGTH_MIN, Math.min(STRENGTH_MAX, Math.round(v)));
