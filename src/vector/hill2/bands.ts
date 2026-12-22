// The run-out boards: a row of fields that repeats along the run-out. The user sets the fields (colour, what is on them, how
// wide); everything on a board follows its slope. White, red, blue and light blue, no yellow. Pure and deterministic.
import type { ArtLine } from '../input';
import { Painter, Path, type Pt } from '../path';
import { sample } from '../curve';
import { guideY, type HillLines } from '../frame';

export const BAND_PAINTS = [
  { id: 'blue', label: 'niebieska', paint: '#1F4E8C', ink: '#F4F7FC' },
  { id: 'white', label: 'biała', paint: '#F4F7FC', ink: '#1F4E8C' },
  { id: 'red', label: 'czerwona', paint: '#C9333B', ink: '#F4F7FC' },
  { id: 'sky', label: 'błękitna', paint: '#6FB3E8', ink: '#F4F7FC' },
] as const;

export const BAND_ARTS = [
  { id: 'sjw', label: 'nazwa gry SJW' },
  { id: 'flake', label: 'śnieżynka' },
  { id: 'peaks', label: 'góry' },
  { id: 'title', label: 'śnieżynka i napis' },
  { id: 'text', label: 'sam napis' },
  { id: 'plain', label: 'gładka' },
] as const;

/** what a board with words says: fixed by the style, or taken from the hill */
export const BAND_SOURCES = [
  { id: 'hill', label: 'napis skoczni (z edytora skoczni)' },
  { id: 'name', label: 'nazwa skoczni' },
  { id: 'name-k', label: 'nazwa i punkt K' },
  { id: 'name-hs', label: 'nazwa i HS' },
  { id: 'k', label: 'K …' },
  { id: 'hs', label: 'HS …' },
  { id: 'own', label: 'własny tekst' },
] as const;

/** what the fields may take from the hill */
export interface BandHill {
  name?: string;
  kr?: number;
  hs?: number;
  /** the hill's own words (recipe.bandText) */
  text?: string;
}

export function bandWords(f: BandField, hill: BandHill): string {
  const name = hill.name ?? '';
  const k = hill.kr ? `K ${Math.round(hill.kr)}` : '';
  const hs = hill.hs ? `HS ${Math.round(hill.hs)}` : '';
  const words = {
    hill: hill.text || name,
    name,
    'name-k': `${name} ${k.replace(' ', '')}`,
    'name-hs': `${name} ${hs.replace(' ', '')}`,
    k,
    hs,
    own: f.text ?? '',
  }[f.source ?? 'hill'];
  return words.trim().toUpperCase() || GAME_MARK;
}

export interface BandField {
  paint: (typeof BAND_PAINTS)[number]['id'];
  art: (typeof BAND_ARTS)[number]['id'];
  /** three times as wide */
  long?: boolean;
  /** for "title" and "text": where the words come from; missing = "hill" */
  source?: (typeof BAND_SOURCES)[number]['id'];
  /** the words of source "own" */
  text?: string;
}

export const DEFAULT_BANDS: readonly BandField[] = [
  { paint: 'red', art: 'sjw' },
  { paint: 'sky', art: 'peaks' },
  { paint: 'blue', art: 'title', long: true },
  { paint: 'white', art: 'flake' },
  { paint: 'blue', art: 'sjw' },
];

export const BAND_LIMITS = { fields: 12, text: 40 } as const;
export const GAME_MARK = 'SJW';
const BAND_PANEL = 26;
const BAND_LONG = 3;
const STEP = 3;

export function normalizeBands(raw: unknown): BandField[] | undefined {
  const out: BandField[] = [];
  for (const f of Array.isArray(raw) ? (raw as Partial<BandField>[]) : []) {
    const paint = BAND_PAINTS.find((p) => p.id === f?.paint)?.id;
    const art = BAND_ARTS.find((a) => a.id === f?.art)?.id;
    if (!paint || !art || out.length >= BAND_LIMITS.fields) continue;
    const text = typeof f.text === 'string' ? f.text.trim().slice(0, BAND_LIMITS.text) : '';
    const source = BAND_SOURCES.find((s) => s.id === f.source && s.id !== 'hill')?.id;
    out.push({ paint, art, ...(f.long ? { long: true } : {}), ...(source ? { source } : {}), ...(text ? { text } : {}) });
  }
  return out.length ? out : undefined;
}

/** a place on a board: `x` along it, `up` px over its middle line, which follows the slope */
type At = (x: number, up: number) => Pt;

function snowflake(g: Painter, at: At, cx: number, r: number, ink: string): void {
  const p = new Path();
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3;
    const tip = (d: number, turn = 0): Pt => at(cx + Math.cos(a + turn) * d, -Math.sin(a + turn) * d);
    p.open([at(cx, 0), tip(r)]).open([tip(r * 0.9, 0.35), tip(r * 0.55), tip(r * 0.9, -0.35)]);
  }
  g.stroke(p, ink, Math.max(0.35, r * 0.17), { cap: 'round', join: 'round' });
}

/** the white outline of a mountain range with the snow line under its highest summit; `h` = from foot to top */
const RIDGE: readonly Pt[] = [[-1.9, 0], [-1.15, 0.55], [-0.85, 0.42], [-0.1, 1], [0.42, 0.52], [0.72, 0.72], [1.2, 0.3], [1.45, 0.4], [1.9, 0]];
const SNOW_LINE: readonly Pt[] = [[-0.45, 0.73], [-0.24, 0.62], [-0.08, 0.76], [0.08, 0.63], [0.24, 0.71]];

function peaks(g: Painter, at: At, cx: number, h: number, ink: string): void {
  const place = (pts: readonly Pt[]): Pt[] => pts.map(([x, y]) => at(cx + x * h, (y - 0.5) * h));
  const width = Math.max(0.35, h * 0.11);
  g.stroke(new Path().open(place(RIDGE)).open(place(SNOW_LINE)), ink, width, { cap: 'round', join: 'round' });
}

/**
 * The boards of the run-out: from the "bands" guide line (their top edge) down to the snow of the landing line, the fields in
 * turn for as long as there is room.
 */
export function runoutBands(g: Painter, line: ArtLine | undefined, lines: HillLines, hill: BandHill = {}, fields: readonly BandField[] = DEFAULT_BANDS): void {
  if (!line || line.pts.length < 2 || !fields.length) return;
  const xs = line.pts.map((p) => p[0]);
  const from = Math.max(lines.edge + 1, Math.min(...xs));
  const to = Math.min(lines.end, Math.max(...xs));
  if (to - from < 4) return;
  const top = guideY(line, (x) => lines.landing(x));
  const middle = (x: number): number => (top(x) + lines.landing(x)) / 2;
  for (let a = from, i = 0; a < to - 1; i++) {
    const field = fields[i % fields.length]!;
    const wide = field.long ? BAND_PANEL * BAND_LONG : BAND_PANEL;
    const b = Math.min(to, a + wide);
    const { paint, ink } = BAND_PAINTS.find((p) => p.id === field.paint)!;
    const upper = sample(top, a, b, STEP);
    const lower = sample((x) => lines.landing(x) + 0.5, a, b, STEP);
    g.poly([...upper, ...lower.reverse()], paint);
    const cx = (a + b) / 2;
    const high = lines.landing(cx) - top(cx);
    const slope = (middle(b) - middle(a)) / (b - a);
    // the middle of what is seen of the board: the white edge covers its top, the snow line lies half a px under the profile
    const at: At = (x, up) => [x, middle(cx) + 0.5 + slope * (x - cx) - up];
    const write = (value: string, l: number, r: number): void => {
      const size = Math.min(high * 0.72, (r - l) / (Math.max(1, value.length) * 0.66));
      // capitals sit above the "middle" baseline of a canvas
      const [x, y] = at((l + r) / 2, -size * 0.09);
      if (size >= 2) g.text(value, x, y, size, ink, Math.atan(slope));
    };
    // a board cut short by the end of the run-out stays plain
    if (b - a >= wide - 1 && high >= 4) {
      const title = bandWords(field, hill);
      if (field.art === 'sjw') write(GAME_MARK, a + 2, b - 2);
      else if (field.art === 'flake') snowflake(g, at, cx, high * 0.36, ink);
      else if (field.art === 'peaks') peaks(g, at, cx, high * 0.62, ink);
      else if (field.art === 'text') write(title, a + 2, b - 2);
      else if (field.art === 'title') {
        snowflake(g, at, a + high * 0.75, high * 0.36, ink);
        write(title, a + high * 1.4, b - 2);
      }
    }
    g.line([[a, top(a)], [a, lines.landing(a) + 0.5]], '#24304A', 0.5);
    a = b;
  }
  g.line(sample(top, from, to, STEP), '#FFFFFF', 0.9, { join: 'round' });
}
