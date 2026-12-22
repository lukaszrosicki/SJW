// The built-in spectators: small figures made here as SVG text, so a crowd works without any file. A set for winter (thick
// jackets, woolly hats) and one for summer (shirts, caps, bare heads), each figure also with raised arms. They go through the
// same way as the user's files (loaded as pictures, recoloured by the lighting style). Only the upper body: no legs, so a
// jumping crowd moves torsos and heads and nothing hangs below them. Pure, no DOM.
import type { SeasonId } from '../light/styles';

/** one picture of a figure: its file and the size of its viewBox */
export interface FigurePicture {
  file: string;
  w: number;
  h: number;
  /** the height of a whole person in the units of the viewBox when the picture shows only the upper body: a seat's height
   *  is that of a whole person, so a cut figure keeps the size of a whole one */
  person?: number;
}
export type CrowdFigure = FigurePicture & { up?: FigurePicture };

/** how high the legs of a built-in figure would be (units of the viewBox): the picture starts at the waist */
const LEGS = 9;
/** a whole person, from the feet to the top of the hat */
const PERSON = 24;
/** viewBox of the built-in figures: arms down, arms up (the same units; the waist is at the bottom centre) */
const DOWN = { w: 12, h: PERSON - LEGS, person: PERSON };
const UP = { w: 16, h: 29 - LEGS, person: PERSON };

interface Look {
  top: string;
  legs: string;
  hat: string;
  skin: string;
  /** winter: a scarf; summer: bare arms below the sleeve */
  extra: string;
  /** summer only: hair instead of a cap */
  bare?: boolean;
}

const WINTER: Look[] = [
  { top: '#C6362F', legs: '#2B3144', hat: '#F2F0EA', skin: '#E8B48E', extra: '#F2F0EA' },
  { top: '#2B62B8', legs: '#232838', hat: '#E9C341', skin: '#C98E68', extra: '#E9C341' },
  { top: '#2E7D4F', legs: '#30343C', hat: '#B8332C', skin: '#EBC09C', extra: '#DADFE6' },
  { top: '#E08A24', legs: '#26304A', hat: '#2B3144', skin: '#A86E4C', extra: '#2B3144' },
  { top: '#6A4A9C', legs: '#22252E', hat: '#4FB3C8', skin: '#E4AD88', extra: '#4FB3C8' },
  { top: '#39414F', legs: '#1F222B', hat: '#D9542C', skin: '#EDC3A0', extra: '#D9542C' },
];

const SUMMER: Look[] = [
  { top: '#F4F1EA', legs: '#3B5C8C', hat: '#C6362F', skin: '#E8B48E', extra: '#E8B48E' },
  { top: '#D94A3A', legs: '#3A3F4C', hat: '#6B4630', skin: '#C98E68', extra: '#C98E68', bare: true },
  { top: '#2F7FC4', legs: '#C2A878', hat: '#F4F1EA', skin: '#EBC09C', extra: '#EBC09C' },
  { top: '#F0C23C', legs: '#2E3B58', hat: '#2B2320', skin: '#A86E4C', extra: '#A86E4C', bare: true },
  { top: '#3C9A63', legs: '#4A4038', hat: '#E9C341', skin: '#E4AD88', extra: '#E4AD88' },
  { top: '#8453A8', legs: '#33415F', hat: '#C9A15A', skin: '#EDC3A0', extra: '#EDC3A0', bare: true },
];

const LOOKS: Record<SeasonId, Look[]> = { winter: WINTER, summer: SUMMER };

/** the drawing of one figure, centred on a viewBox `box` with the feet at its bottom edge */
function draw(l: Look, season: SeasonId, up: boolean): string {
  const box = up ? UP : DOWN;
  const x = box.w / 2;
  /** y counted upwards from where the feet would be */
  const y = (v: number): number => box.h + LEGS - v;
  const rect = (rx: number, ry: number, w: number, h: number, fill: string, round = 0): string =>
    `<rect x="${rx}" y="${ry}" width="${w}" height="${h}"${round ? ` rx="${round}"` : ''} fill="${fill}"/>`;
  const line = (d: string, color: string, width: number): string => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const dot = (cx: number, cy: number, r: number, fill: string): string => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"/>`;
  const thick = season === 'winter';
  const half = thick ? 3.8 : 3.1;
  const out: string[] = [];
  const arm = thick ? 2.2 : 1.8;
  for (const side of [-1, 1]) {
    const sx = x + side * (half - 0.4);
    if (up) {
      const hand = [x + side * 6.2, y(26)] as const;
      const elbow = [x + side * 5.6, y(19.5)] as const;
      out.push(line(`M ${sx} ${y(15.5)} L ${elbow[0]} ${elbow[1]} L ${hand[0]} ${hand[1]}`, l.top, arm));
      if (!thick) out.push(line(`M ${elbow[0]} ${elbow[1]} L ${hand[0]} ${hand[1]}`, l.extra, arm - 0.4));
      out.push(dot(hand[0], hand[1] - 0.6, 1.1, l.skin));
    } else {
      const hand = [x + side * (half + 0.9), y(9.2)] as const;
      out.push(line(`M ${sx} ${y(15.5)} L ${hand[0]} ${hand[1]}`, l.top, arm));
      out.push(dot(hand[0], hand[1] + 0.4, 1, l.skin));
    }
  }
  out.push(rect(x - half, y(17), half * 2, 9, l.top, thick ? 2 : 1.3));
  if (thick) out.push(rect(x - 2.4, y(17.4), 4.8, 1.5, l.extra, 0.7));
  out.push(dot(x, y(19.8), 2.8, l.skin));
  if (thick) {
    out.push(`<path d="M ${x - 3} ${y(20.4)} C ${x - 3} ${y(25)} ${x + 3} ${y(25)} ${x + 3} ${y(20.4)} Z" fill="${l.hat}"/>`, dot(x, y(23.8), 0.9, l.hat));
  } else if (l.bare) {
    out.push(`<path d="M ${x - 2.9} ${y(19.8)} C ${x - 3} ${y(24)} ${x + 3} ${y(24)} ${x + 2.9} ${y(19.8)} C ${x + 1.5} ${y(22.2)} ${x - 1.5} ${y(22.2)} ${x - 2.9} ${y(19.8)} Z" fill="${l.hat}"/>`);
  } else {
    out.push(`<path d="M ${x - 2.8} ${y(21)} C ${x - 2.8} ${y(23.8)} ${x + 2.8} ${y(23.8)} ${x + 2.8} ${y(21)} Z" fill="${l.hat}"/>`, rect(x, y(21.4), 4, 0.9, l.hat));
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${box.w} ${box.h}">${out.join('')}</svg>`;
}

const PREFIX = 'crowd-builtin';
const nameOf = (season: SeasonId, i: number, up: boolean): string => `${PREFIX}-${season}-${i + 1}${up ? '-up' : ''}.svg`;

export const builtinFigures = (season: SeasonId): CrowdFigure[] =>
  LOOKS[season].map((_, i) => ({ file: nameOf(season, i, false), ...DOWN, up: { file: nameOf(season, i, true), ...UP } }));

/** the text of a built-in figure's file, undefined for any other name */
export function builtinFigureSvg(file: string): string | undefined {
  const m = /^crowd-builtin-(winter|summer)-(\d)(-up)?\.svg$/.exec(file);
  const season = m?.[1] as SeasonId | undefined;
  const look = season ? LOOKS[season][Number(m![2]) - 1] : undefined;
  return look ? draw(look, season!, !!m![3]) : undefined;
}
