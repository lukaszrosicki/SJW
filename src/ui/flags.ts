// Small flags for the HUD, the menus and the tables, from the flag table of the scenery (one source of colours).
import { FLAGS, isCountry, snowflake, type CountryId, type FlagArt } from '../vector/scenery/flags';
import { pathText } from '../vector/pathText';

/** the three-letter codes of the athletes → the flags of the scenery */
const CODE: Readonly<Record<string, CountryId>> = {
  POL: 'PL', GER: 'DE', AUT: 'AT', SUI: 'CH', NOR: 'NO', FIN: 'FI', SWE: 'SE', CZE: 'CZ', SLO: 'SI', FRA: 'FR', ITA: 'IT', JPN: 'JP', KOR: 'KR', USA: 'US', CAN: 'CA',
};
const RED = '#d3262e';
/** countries without a hill of their own */
const MORE: Readonly<Record<string, FlagArt>> = {
  EST: { stripes: ['#3a86d8', '#1a1a1a', '#ffffff'] },
  UKR: { stripes: ['#2f6fd0', '#f7d23e'] },
  KAZ: { stripes: ['#2fa8c4'], mark: 'sun' },
  ROU: { stripes: ['#1c3f94', '#f3c33c', RED], upright: true },
  HUN: { stripes: [RED, '#ffffff', '#2f8f4e'] },
  BUL: { stripes: ['#ffffff', '#2f8f4e', RED] },
  LAT: { stripes: ['#8c2332', '#8c2332', '#ffffff', '#8c2332', '#8c2332'] },
  CHN: { stripes: [RED] },
};
/** an unknown country: a snowflake on grey */
const NONE: FlagArt = { stripes: ['#7d8cab'], mark: 'flake' };

function markSvg(art: FlagArt, code: string): string {
  switch (art.mark) {
    case 'wedge': return '<path d="M0 0L15 10 0 20z" fill="#1c4fa0"/>';
    case 'sun': return `<circle cx="15" cy="10" r="5.6" fill="${code === 'KAZ' ? '#f7d23e' : RED}"/>`;
    case 'swiss': return '<path d="M13 4h4v4h4v4h-4v4h-4v-4H9V8h4z" fill="#fff"/>';
    case 'canton': return '<path d="M0 0h13v11.4H0z" fill="#1c3f94"/><path d="M3 3h.1M6.5 3h.1M10 3h.1M4.7 5.700h.1M8.3 5.700h.1M3 8.400h.1M6.5 8.400h.1M10 8.400h.1" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/>';
    case 'leaf': return `<path d="M15 3l1.7 3 2-.6-.6 3.7 2.7-1.8-.3 2.5 1.3.6-3.8 3 .4 1.4-3-.4V17h-.8v-2.600l-3 .4.4-1.4-3.8-3 1.3-.6-.3-2.5 2.7 1.8-.6-3.7 2 .6z" fill="${RED}"/>`;
    case 'taegeuk': return `<path d="M10.5 10a4.5 4.5 0 0 1 9 0z" fill="${RED}"/><path d="M10.5 10a4.5 4.5 0 0 0 9 0z" fill="#1c3f94"/><path d="M5 5l3-2M5 15l3 2M25 5l-3-2M25 15l-3 2" stroke="#1a1a1a" stroke-width="1.6"/>`;
    case 'triglav': return `<path d="M4 2.500h9v7.200q0 3.600-4.500 5.800Q4 13.300 4 9.700z" fill="${RED}"/><path d="M5 3.500h7v6q0 3-3.500 4.800Q5 12.500 5 9.500z" fill="#1c4fa0"/><path d="M5.200 10.200l1.600-2.400.7.9 1-3 1 3 .7-.9 1.600 2.400q-.5 2.300-3.300 3.800-2.800-1.500-3.300-3.800z" fill="#fff"/>`;
    case 'flake': return `<path d="${pathText(snowflake(15, 10, 6.5).d)}" fill="none" stroke="#fff" stroke-width="1.3" stroke-linecap="round"/>`;
    default: return '';
  }
}

const cache = new Map<string, string>();

/** the flag of a country (three letters of an athlete or two of a hill) as inline SVG markup, 3 : 2 */
export function flagSvg(code: string | undefined): string {
  const key = (code ?? '').toUpperCase();
  let out = cache.get(key);
  if (out) return out;
  const id = isCountry(key) ? key : CODE[key];
  const art: FlagArt = id ? FLAGS[id] : (MORE[key] ?? NONE);
  const n = art.stripes.length;
  const f = (v: number): string => String(Math.round(v * 100) / 100);
  let s = art.stripes.map((c, i) => (art.upright
    ? `<path d="M${f((i * 30) / n)} 0H30V20H${f((i * 30) / n)}z" fill="${c}"/>`
    : `<path d="M0 ${f((i * 20) / n)}H30V20H0z" fill="${c}"/>`)).join('');
  if (art.cross) {
    const [outer, inner] = art.cross;
    s += `<path d="M8 0h6v7h16v6H14v7H8v-7H0V7h8z" fill="${outer}"/>`;
    if (inner) s += `<path d="M9.7 0h2.600v8.700H30v2.600H12.300V20H9.700v-8.700H0V8.700h9.700z" fill="${inner}"/>`;
  }
  out = `<svg class="flag" viewBox="0 0 30 20" aria-hidden="true">${s}${markSvg(art, key)}</svg>`;
  cache.set(key, out);
  return out;
}
