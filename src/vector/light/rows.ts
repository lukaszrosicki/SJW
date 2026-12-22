// The rows of the palette (editor tab "Kolory") and the palette sheet. Pure, no DOM.
import { VEC_LAYERS } from '../recipe';
import type { VecLayerId } from '../types';
import type { ColourCount } from './apply';
import { stylesOfSeason, type ColourEntry, type ColourScope, type ColourTable, type Lighting, type LightStyleId, type SeasonId } from './styles';

export interface ColourRow {
  /** the day colour of the drawing */
  hex: string;
  /** where a change is stored: a layer, or '*' (every layer) */
  key: VecLayerId | '*';
  /** the layers that use it, most uses first; the first one gives the values shown */
  layers: VecLayerId[];
  uses: number;
}

const order = (id: VecLayerId): number => VEC_LAYERS.findIndex((l) => l.id === id);

/**
 * Rows of the colours in `counts`. `merge` (the generator, all layers): one row per colour, changes go to every layer;
 * otherwise one row per layer and colour. `only` keeps one layer.
 */
export function colourRows(counts: ReadonlyMap<VecLayerId, ColourCount>, merge: boolean, only: VecLayerId | null = null): ColourRow[] {
  const layers = [...counts.keys()].filter((id) => !only || id === only).sort((a, b) => order(a) - order(b));
  const rows: ColourRow[] = [];
  if (merge && !only) {
    const all = new Map<string, [VecLayerId, number][]>();
    for (const id of layers) for (const [hex, n] of counts.get(id)!) (all.get(hex) ?? all.set(hex, []).get(hex)!).push([id, n]);
    for (const [hex, at] of all) {
      at.sort((a, b) => b[1] - a[1]);
      rows.push({ hex, key: '*', layers: at.map((x) => x[0]), uses: at.reduce((s, x) => s + x[1], 0) });
    }
    return rows.sort((a, b) => order(a.layers[0]!) - order(b.layers[0]!) || b.uses - a.uses);
  }
  for (const id of layers) {
    for (const [hex, uses] of [...counts.get(id)!].sort((a, b) => b[1] - a[1])) rows.push({ hex, key: id, layers: [id], uses });
  }
  return rows;
}

/** do the layers of a merged row show different values in some style (one of them has its own exception)? */
export function differs(row: ColourRow, lighting: (style: LightStyleId) => Lighting, scope: ColourScope, season: SeasonId = 'winter'): boolean {
  if (row.layers.length < 2) return false;
  return stylesOfSeason(season).some(({ id }) => {
    const l = lighting(id);
    // the rule differs with the depth of the layer; only values set by hand or built in count
    const set = row.layers.map((layer) => l.resolve(layer, row.hex, scope)).map((r) => (r.from === 'rule' ? 'rule' : r.hex));
    return new Set(set).size > 1;
  });
}

/** sets one field of a colour's entry; undefined removes it, an empty entry disappears */
export function setEntry<K extends keyof ColourEntry>(table: ColourTable, key: string, hex: string, field: K, value: ColourEntry[K]): void {
  const entry: ColourEntry = { ...table[key]?.[hex] };
  if (value === undefined) delete entry[field];
  else entry[field] = value;
  if (Object.keys(entry).length) (table[key] ??= {})[hex] = entry;
  else removeEntry(table, key, hex);
}

export function removeEntry(table: ColourTable, key: string, hex: string): void {
  if (!table[key]) return;
  delete table[key]![hex];
  if (!Object.keys(table[key]!).length) delete table[key];
}

const CELL = { w: 96, h: 26, label: 190, head: 28 };

/** the palette as an SVG sheet (for Affinity / printing): a line per colour, a swatch with its value per style */
export function paletteSheet(rows: readonly ColourRow[], lighting: (style: LightStyleId) => Lighting, scope: ColourScope, title: string, season: SeasonId = 'winter'): string {
  const styles = stylesOfSeason(season).map((s) => ({ ...s, light: lighting(s.id) }));
  const W = CELL.label + styles.length * CELL.w + 8;
  const H = CELL.head * 2 + rows.length * CELL.h + 8;
  const text = (x: number, y: number, value: string, fill = '#111111', size = 11): string =>
    `<text x="${x}" y="${y}" font-family="system-ui, sans-serif" font-size="${size}" fill="${fill}">${value.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`;
  const ink = (hex: string): string => (parseInt(hex.slice(1, 3), 16) * 0.21 + parseInt(hex.slice(3, 5), 16) * 0.72 + parseInt(hex.slice(5, 7), 16) * 0.07 > 140 ? '#000000' : '#FFFFFF');
  const out = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">`,
    `<rect width="100%" height="100%" fill="#FFFFFF"/>`,
    text(8, 18, title, '#111111', 14),
    ...styles.map((s, i) => text(CELL.label + i * CELL.w + 4, CELL.head + 18, s.label)),
  ];
  rows.forEach((row, r) => {
    const y = CELL.head * 2 + r * CELL.h;
    const layer = VEC_LAYERS.find((l) => l.id === row.layers[0])?.id ?? '';
    out.push(text(8, y + 17, `${layer}${row.layers.length > 1 ? ` +${row.layers.length - 1}` : ''} · ${row.uses}×`));
    styles.forEach((s, i) => {
      const { hex } = s.light.resolve(row.layers[0]!, row.hex, scope);
      const x = CELL.label + i * CELL.w;
      out.push(`<rect id="${layer}-${row.hex.slice(1)}-${s.id}" x="${x}" y="${y + 1}" width="${CELL.w - 4}" height="${CELL.h - 2}" fill="${hex}" stroke="#00000030"/>`, text(x + 6, y + 17, hex, ink(hex)));
    });
  });
  out.push('</svg>', '');
  return out.join('\n');
}
