// The spectators of the scenery: a set of small figures (coat, hat, scarf, some with a flag or a scarf held up) made as SVG text,
// placed row by row on the stands. They move like every crowd of the game (crowd/anim.ts). Pure, no DOM.
import type { SeasonId, WeatherId } from '../light/styles';
import type { Rng } from '../rng';
import type { Shape } from '../types';
import { segmentLength } from '../crowd/anim';
import { mix, tintOf } from './tint';

const COATS = ['#d3262e', '#1557b8', '#ffffff', '#1f7a4c', '#24344f', '#e2702a', '#6fb7ea', '#7a3f9a', '#c22a4a', '#2a8fa8', '#3a4a66', '#d3262e'] as const;
const HATS = ['#ffffff', '#d3262e', '#142440', '#d3262e', '#6fb7ea', '#1557b8', '#ffffff', '#e2702a', '#142440', '#ffffff', '#d3262e', '#ffffff'] as const;
const SKIN = ['#f0c4a0', '#e0a880', '#c98e68', '#a86e4c'] as const;
export const LOOKS = COATS.length;

const PREFIX = 'fan';
const nameOf = (season: SeasonId, time: WeatherId, i: number, up: boolean): string => `${PREFIX}-${season}-${time}-${i}${up ? '-up' : ''}.svg`;
/** the viewBox of a figure: the waist at the bottom centre */
const W = 14;
const H = 22;

function figure(season: SeasonId, time: WeatherId, i: number, up: boolean): string {
  const tint = tintOf(time, 0);
  const t = (c: string): string => tint(c, true);
  const coat = COATS[i]!;
  const hat = HATS[i]!;
  const skin = SKIN[i % SKIN.length]!;
  const winter = season === 'winter';
  const x = W / 2;
  const out: string[] = [];
  const line = (d: string, c: string, w: number): void => void out.push(`<path d="${d}" fill="none" stroke="${t(c)}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`);
  const path = (d: string, c: string): void => void out.push(`<path d="${d}" fill="${t(c)}"/>`);
  if (up) {
    line(`M${x - 3} 14L${x - 5.2} 9L${x - 4.8} 4`, coat, 2.4);
    line(`M${x + 3} 14L${x + 5.2} 9L${x + 4.8} 4`, coat, 2.4);
    if (i % 4 === 0) {
      path(`M${x - 6} 2.2h12v1.7h-12z`, '#ffffff');
      path(`M${x - 6} 3.9h12v1.7h-12z`, '#d3262e');
    } else {
      out.push(`<circle cx="${x - 4.8}" cy="3.4" r="1.3" fill="${t(skin)}"/><circle cx="${x + 4.8}" cy="3.4" r="1.3" fill="${t(skin)}"/>`);
    }
  }
  path(`M${x - 4.6} 22V15.4C${x - 4.6} 13 ${x - 2.6} 12.4 ${x} 12.4S${x + 4.6} 13 ${x + 4.6} 15.4V22Z`, coat);
  // light from the left, shade on the right
  path(`M${x + 1.6} 12.6C${x + 3.8} 12.9 ${x + 4.6} 13.6 ${x + 4.6} 15.4V22H${x + 1.9}Z`, mix(coat, '#101a34', 0.28));
  if (!up) {
    line(`M${x - 3.7} 15.4L${x - 4} 20.4`, mix(coat, '#101a34', 0.16), 1.9);
    line(`M${x + 3.7} 15.4L${x + 4} 20.4`, mix(coat, '#101a34', 0.36), 1.9);
  }
  if (winter) path(`M${x - 2.6} 11.7h5.2v1.9h-5.2z`, i % 3 ? hat : '#d3262e');
  out.push(`<circle cx="${x}" cy="9.6" r="2.9" fill="${t(skin)}"/>`);
  if (winter) {
    path(`M${x - 3.2} 9C${x - 3.4} 4.6 ${x + 3.4} 4.6 ${x + 3.2} 9Z`, hat);
    path(`M${x - 3.3} 8.1h6.6v1.3h-6.6z`, mix(hat, '#101a34', 0.18));
    out.push(`<circle cx="${x}" cy="5.2" r="1.1" fill="${t(hat)}"/>`);
  } else path(`M${x - 3} 9.2C${x - 3.2} 5.4 ${x + 3.2} 5.4 ${x + 3} 9.2C${x + 1.2} 8 ${x - 1.2} 8 ${x - 3} 9.2Z`, i % 2 ? '#4a2f1c' : hat);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W * 8}" height="${H * 8}">${out.join('')}</svg>`;
}

const NAME = new RegExp(`^${PREFIX}-(winter|summer)-([a-z]+)-(\\d+)(-up)?\\.svg$`);

/** the text of a spectator's file, undefined for any other name */
export function fanSvg(file: string): string | undefined {
  const m = NAME.exec(file);
  return m && Number(m[3]) < LOOKS ? figure(m[1] as SeasonId, m[2] as WeatherId, Number(m[3]), !!m[4]) : undefined;
}

export interface FanRow {
  block: number;
  row: number;
  rows: number;
  /** the row's feet from (x0, y0) to (x1, y1) */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** the spectators of the rows, the farthest first; `fill` = share of the places that are taken, `h` = height of a figure */
export function fans(r: Rng, rows: readonly FanRow[], season: SeasonId, time: WeatherId, fill: number, h: number): Shape[] {
  const out: Shape[] = [];
  const w = (h * W) / H;
  for (const row of rows) {
    const n = Math.max(1, Math.floor(Math.hypot(row.x1 - row.x0, row.y1 - row.y0) / (w * 0.66)));
    const seg = segmentLength(n);
    const shift = (row.row % 2) * 0.5;
    for (let i = 0; i < n; i++) {
      const along = (i + 0.25 + shift * 0.9) / n;
      const dx = r.range(-0.1, 0.1) * w;
      const dy = r.range(-0.05, 0.05) * h;
      const look = r.int(0, LOOKS - 1);
      const size = r.range(0.92, 1.08);
      if (r.next() > fill || along > 1) continue;
      const x = row.x0 + (row.x1 - row.x0) * along + dx;
      const y = row.y0 + (row.y1 - row.y0) * along + dy;
      const box: [number, number, number, number] = [x - (w * size) / 2, y - h * size, x + (w * size) / 2, y];
      out.push({
        d: [], image: nameOf(season, time, look, false), box, role: 'fan',
        fan: { block: row.block, row: row.row, rows: row.rows, index: i, along, h, segment: Math.floor(i / seg), up: { image: nameOf(season, time, look, true), box } },
      });
    }
  }
  return out;
}
