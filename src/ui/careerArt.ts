// Pictures of the career screens: small flat SVGs made from data (the outfit of the athlete, a portrait per coach, the
// equipment). Pure string functions, no DOM.
import { pieceOf } from '../game/render/jumper/look';
import type { JumperLook, Slot } from '../game/render/jumper/wardrobe';
import { DEFAULT_LOOK } from '../game/render/jumper/wardrobe';
import type { Trait } from '../sim/career';

const INK = '#14233f';

const hash = (text: string): number => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
};

/** the fill of a piece of the outfit: a colour, or a gradient written into `defs` */
function paint(defs: string[], id: string, slot: Slot, look: JumperLook, across = false): string {
  const p = pieceOf(slot, look[slot]);
  if (p.stops.length === 1) return p.stops[0]![1];
  const dir = across ? 'x1="0" y1="0" x2="1" y2="0"' : 'x1="0" y1="0" x2="0" y2="1"';
  defs.push(`<linearGradient id="${id}" ${dir}>${p.stops.map(([t, c]) => `<stop offset="${t}" stop-color="${c}"/>`).join('')}</linearGradient>`);
  return `url(#${id})`;
}

const SKIN = ['#f0c4a0', '#e6b088', '#f4d0b0', '#d49a70', '#c98a60'];
const HAIR = ['#3a2a1c', '#6b4423', '#b8863b', '#1d1d22', '#9a9aa2', '#d8d4cc', '#8c3a1c'];
const JACKET = ['#1d2c66', '#b3122e', '#1f7a4a', '#2a2a34', '#2457e6', '#7a2fd0', '#c25e0a'];

/** a portrait from the name: the same coach always looks the same */
export function coachPortrait(key: string, trait: Trait): string {
  const h = hash(key);
  const pick = <T>(list: readonly T[], shift: number): T => list[(h >>> shift) % list.length] as T;
  const skin = pick(SKIN, 0);
  const hair = pick(HAIR, 4);
  const jacket = pick(JACKET, 9);
  const style = (h >>> 13) % 4; // short, bald sides, long, cap
  const glasses = (h >>> 16) % 3 === 0;
  const beard = (h >>> 18) % 3; // none, short beard, moustache
  const hairSvg = style === 0 ? `<path d="M28 40q-2-26 22-27t23 24l-5-9q-18 6-34-2z" fill="${hair}"/>`
    : style === 1 ? `<path d="M28 46q-3-14 5-22l1 16z M72 46q3-14-5-22l-1 16z" fill="${hair}"/>`
      : style === 2 ? `<path d="M27 62q-10-50 23-50t23 50l-8-4 1-28q-14 4-30-4l-2 32z" fill="${hair}"/>`
        : `<path d="M27 34q1-23 23-23t23 23z" fill="${jacket}" stroke="${INK}" stroke-width="2"/><path d="M60 32h24q0 6-8 7l-16-2z" fill="${jacket}" stroke="${INK}" stroke-width="2"/>`;
  const badge: Record<Trait, string> = {
    mentor: 'M-6 5V-3L0-7l6 4v8z', technician: 'M-7 5L3-5l4 4-10 10z', physio: 'M-2-7h4v5h5v4H2v5h-4V2h-5v-4h5z',
    innovator: 'M-5-3a5 5 0 1 1 10 0q0 3-3 5v3h-4V2q-3-2-3-5z', longevity: 'M-6-7H6L1 0l5 7H-6l5-7z',
  };
  return `<svg class="cv-portrait" viewBox="0 0 100 100" aria-hidden="true">`
    + `<rect width="100" height="100" rx="10" fill="#cfe0f2"/><path d="M0 70l28-24 20 18 22-28 30 30v24q0 10-10 10H10Q0 100 0 90z" fill="#eef5fc"/>`
    + `<path d="M12 100q4-30 38-31t38 31z" fill="${jacket}" stroke="${INK}" stroke-width="2"/><path d="M42 70l8 14 8-14" fill="none" stroke="#fff" stroke-width="3"/>`
    + `<path d="M41 58h18v14q-9 7-18 0z" fill="${skin}" stroke="${INK}" stroke-width="2"/>`
    + `<ellipse cx="50" cy="40" rx="22" ry="26" fill="${skin}" stroke="${INK}" stroke-width="2"/>`
    + (beard === 1 ? `<path d="M30 46q2 22 20 22t20-22q-6 10-10 8-10-5-20 0-5 2-10-8z" fill="${hair}"/>` : '')
    + (beard === 2 ? `<path d="M39 52q11-7 22 0-11 2-22 0z" fill="${hair}" stroke="${hair}" stroke-width="2"/>` : '')
    + hairSvg
    + `<circle cx="41" cy="40" r="2.4" fill="${INK}"/><circle cx="59" cy="40" r="2.4" fill="${INK}"/>`
    + `<path d="M36 34l10-1 M54 33l10 1" stroke="${INK}" stroke-width="2" stroke-linecap="round"/><path d="M50 42v7h-4" fill="none" stroke="#a8704e" stroke-width="2"/>`
    + `<path d="M43 58q7 3 14 0" fill="none" stroke="#7a3f28" stroke-width="2" stroke-linecap="round"/>`
    + (glasses ? `<path d="M34 36h14v9H34z M52 36h14v9H52z M48 39h4" fill="none" stroke="${INK}" stroke-width="1.8"/>` : '')
    + `<g transform="translate(86 86)"><circle r="12" fill="#ffd34d" stroke="${INK}" stroke-width="2"/><path d="${badge[trait]}" fill="${INK}"/></g>`
    + '</svg>';
}

/** a picture of an item type (the slot: `skis`, `suit` …) in a colour: a piece of the wardrobe, for boots a CSS colour */
export function itemSvg(type: string, color: string): string {
  const defs: string[] = [];
  const slot = type === 'skis' || type === 'suit' || type === 'helmet' ? type : null;
  const c = slot ? paint(defs, `item-${slot}-${color}`, slot, { ...DEFAULT_LOOK, [slot]: color }) : color;
  const stripe = slot === 'helmet' ? pieceOf('helmet', color).accent ?? '#fff' : '#fff';
  const o = `stroke="${INK}" stroke-width="2" stroke-linejoin="round"`;
  let body = '';
  if (type === 'skis') {
    const one = (dx: number): string => `<g transform="translate(${dx} 0) rotate(40 50 50)"><path d="M45.5 92V18q0-8 4.5-12 4.5 4 4.5 12v74z" fill="${c}" ${o}/><path d="M45.5 52h9v10h-9z" fill="${INK}"/><path d="M50 16v26" stroke="#fff" stroke-width="2"/></g>`;
    body = one(-10) + one(10);
  } else if (type === 'suit') {
    body = `<path d="M38 14h24l16 10 10 34-10 4-12-26v22l6 34H56L50 62l-6 30H28l6-34V36L22 62l-10-4 10-34z" fill="${c}" ${o}/>`
      + `<path d="M44 20v40 M56 20v40" stroke="#fff" stroke-width="3"/>`
      + `<path d="M50 14v44" stroke="${INK}" stroke-width="1.5"/>`;
  } else if (type === 'helmet') {
    body = `<path d="M16 60q0-40 38-40 30 0 32 34l-4 10H62l-6 16q-30 4-40-20z" fill="${c}" ${o}/><path d="M30 30q18-10 40 2" fill="none" stroke="${stripe}" stroke-width="5" stroke-linecap="round"/>`
      + `<path d="M52 46h34l-2 14H58q-8 0-6-14z" fill="#2b3a55" ${o}/><path d="M60 51h14" stroke="#9fd4ff" stroke-width="3" stroke-linecap="round"/>`;
  } else {
    body = `<path d="M30 14h28l2 42q24 6 28 18v6H28z" fill="${c}" ${o}/><path d="M26 82h64v10H26z" fill="#232c3e" ${o}/>`
      + `<path d="M32 30h26 M32 44h27 M33 58h30" stroke="${INK}" stroke-width="4"/>`;
  }
  return `<svg class="cv-item" viewBox="0 0 100 100" aria-hidden="true"><defs>${defs.join('')}</defs>${body}</svg>`;
}
