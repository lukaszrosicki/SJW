// SPDX-License-Identifier: GPL-3.0-or-later
// The spectators' rows on a stand of the style: taken from the stand sprite (automatic) or set by hand (areas and rows of
// people dragged in the preview). They are kept on the sprite's place, in fractions of its box, so they go with the stand.
import type { SpriteSeats } from '../vector/recipe';
import { h } from './dom';
import type { ArenaPlace } from './sceneParts';
import type { PanelCtx } from './styleEditorPanels';
import type { StyleState } from './styleEditorState';

/** the stand whose rows are dragged in the preview (index in the style's sprites), null = sprites are dragged */
export let seatsOfStand: number | null = null;

const MAX_AREAS = 12;

/** the rows of a placed stand as they are now: set by hand, else the sprite's own */
export const seatsNow = (state: StyleState, index: number): SpriteSeats[] =>
  state.arenaPlaces()[index]?.seats ?? state.placed.find((p) => p.index === index)?.seats ?? [];

export function setSeats(state: StyleState, index: number, seats: SpriteSeats[] | undefined): Promise<void> {
  return state.setArena(state.arenaPlaces().map((p, i): ArenaPlace => {
    if (i !== index) return p;
    const { seats: _old, ...rest } = p;
    return seats ? { ...rest, seats } : rest;
  }));
}

const clone = (list: SpriteSeats[]): SpriteSeats[] => list.map((b) => ({ ...b, points: b.points.map((p) => [...p] as [number, number]) }));

function slide(label: string, value: number, min: number, max: number, step: number, on: (v: number) => void): HTMLElement {
  const out = h('output', { textContent: String(value) });
  return h('div', { class: 'row' }, [
    h('span', { class: 'name', textContent: label }),
    h('input', {
      type: 'range', min, max, step, value: String(value),
      oninput: (e: Event) => { out.textContent = (e.target as HTMLInputElement).value; },
      onchange: (e: Event) => on(Number((e.target as HTMLInputElement).value)),
    }),
    out,
  ]);
}

export function seatsPanel({ state, panel }: PanelCtx): HTMLElement[] {
  const stands = state.arenaPlaces().map((p, i) => ({ p, i })).filter(({ p }) => p.layer === 'stands');
  if (!stands.length) return [h('div', { class: 'note', textContent: 'Styl nie ma trybuny. Dodaj ją w „Sprite’ach”.' })];
  return stands.map(({ p, i }, n) => {
    const list = seatsNow(state, i);
    const put = (next: SpriteSeats[] | undefined): void => void setSeats(state, i, next).then(panel);
    const change = (k: number, patch: Partial<SpriteSeats>): void => put(clone(list).map((b, j) => (j === k ? { ...b, ...patch } : b)));
    const add = (points: SpriteSeats['points'], rows: number): void => {
      seatsOfStand = i;
      put([...clone(list), { points, rows, size: list[0]?.size ?? 0.15, spacing: list[0]?.spacing ?? 0.04 }].slice(0, MAX_AREAS));
    };
    return h('div', { class: 'box' }, [
      h('b', { textContent: `Trybuna ${n + 1}: ${p.seats ? 'rzędy ręcznie' : 'rzędy automatycznie'}` }),
      h('label', { class: 'note' }, [
        h('input', { type: 'checkbox', checked: seatsOfStand === i, onchange: (e: Event) => { seatsOfStand = (e.target as HTMLInputElement).checked ? i : null; panel(); } }),
        ' przeciągaj rzędy w podglądzie (rogi albo cały obszar)',
      ]),
      ...list.map((b, k) => h('div', { class: 'box' }, [
        h('div', { class: 'row' }, [h('span', { class: 'name', textContent: `obszar ${k + 1}` }), h('button', { textContent: 'usuń', onclick: () => put(clone(list).filter((_, j) => j !== k)) })]),
        slide('rzędów', b.rows, 1, 12, 1, (rows) => change(k, { rows })),
        slide('wielkość ludzi', b.size, 0.03, 0.5, 0.005, (size) => change(k, { size })),
        slide('odstęp', b.spacing, 0.01, 0.2, 0.002, (spacing) => change(k, { spacing })),
      ])),
      h('div', { class: 'row' }, [
        h('button', { textContent: '+ obszar', onclick: () => add([[0.15, 0.55], [0.85, 0.55], [0.9, 0.85], [0.1, 0.85]], 3) }),
        h('button', { textContent: '+ rząd', onclick: () => add([[0.1, 0.8], [0.9, 0.8], [0.9, 0.8], [0.1, 0.8]], 1) }),
        h('button', { textContent: 'automatycznie', disabled: !p.seats, onclick: () => put(undefined) }),
      ]),
    ]);
  });
}
