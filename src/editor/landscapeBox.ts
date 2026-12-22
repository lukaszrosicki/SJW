// The settings of the generated landscape (theme, seed, horizon, mountains, clouds, forests): part of the tab "Inne warstwy".
import { VEC_PALETTES, VEC_THEMES } from '../vector/palette';
import type { VectorRecipe } from '../vector/recipe';
import { field, h, numInput, selectOf } from './dom';

type NumKey = 'horizon' | 'peaks' | 'clouds' | 'forest' | 'trees';

const KNOBS: { key: NumKey; label: string; min: number; max: number; step: number; note: string }[] = [
  { key: 'horizon', label: 'horyzont', min: 30, max: 90, step: 2, note: '% wysokości kadru' },
  { key: 'peaks', label: 'wysokość gór', min: 40, max: 160, step: 10, note: '%' },
  { key: 'clouds', label: 'chmury', min: 0, max: 200, step: 25, note: '%' },
  { key: 'forest', label: 'gęstość lasu', min: 30, max: 200, step: 10, note: '%' },
  { key: 'trees', label: 'choinki z przodu', min: 0, max: 200, step: 25, note: '% (przedni plan)' },
];

export function landscapeBox(r: VectorRecipe, edit: (change: (x: VectorRecipe) => void) => void): HTMLElement {
  const colours = h('details', {}, [h('summary', { textContent: 'Paleta motywu (tylko podgląd)', style: { background: 'none', padding: '4px 0' } })]);
  for (const [name, value] of Object.entries(VEC_PALETTES[r.theme])) {
    const cols = JSON.stringify(value).match(/#[0-9A-Fa-f]{6}|rgba\([^)]*\)/g) ?? [];
    colours.append(h('div', { class: 'row' }, [h('span', { class: 'note', textContent: name, style: { width: '60px' } }), ...cols.map((c) => h('span', { title: c, style: { display: 'inline-block', width: '12px', height: '16px', background: c, border: '1px solid #0006' } }))]));
  }
  return h('div', { class: 'box' }, [
    h('b', { textContent: 'Krajobraz z generatora' }),
    field('motyw', selectOf(VEC_THEMES.map((t) => [t.id, t.label] as [string, string]), r.theme, (v) => edit((x) => { x.theme = v as VectorRecipe['theme']; }))),
    field('ziarno', numInput(r.seed, (v) => edit((x) => { x.seed = v; }), { step: 1, width: 90 }), h('button', { textContent: '🎲', title: 'następne ziarno', onclick: () => edit((x) => { x.seed += 1; }) })),
    ...KNOBS.map((k) => field(k.label, numInput(Math.round(r[k.key] * 100), (v) => edit((x) => { x[k.key] = v / 100; }), { step: k.step, min: k.min, max: k.max }), h('span', { class: 'note', textContent: k.note }))),
    colours,
  ]);
}
