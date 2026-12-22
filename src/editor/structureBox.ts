// The editor boxes of the tab "Wektor" for what stands on the hill and under it: the barriers (kind, section, height), the
// distance boards or lines and the words on the run-out boards. They change the recipe they are
// given and tell the tab: `commit` after a finished change, `peek` while a slider moves.
import { field, h } from './dom';
import type { SvgStore } from './svgStore';
import type { SceneFrame } from '../vector/frame';
import type { VectorRecipe } from '../vector/recipe';

export interface BoxCtx {
  recipe: VectorRecipe;
  hillId: string;
  frame: SceneFrame | null;
  svg: SvgStore;
  dev: boolean;
  commit: () => void;
  peek: () => void;
  status: (text: string, level?: 'ok' | 'warn' | 'bad' | '') => void;
  download: (name: string, text: string, type?: string) => void;
}

/** the words of this hill on the run-out boards; which board shows them is the style's business */
export function bandBox(c: BoxCtx): HTMLElement {
  const text = h('input', { type: 'text', value: c.recipe.bandText ?? '', placeholder: c.frame?.input.name ?? '', maxLength: 40 });
  text.addEventListener('change', () => {
    if (text.value.trim()) c.recipe.bandText = text.value.trim();
    else delete c.recipe.bandText;
    c.commit();
  });
  return h('div', { class: 'box' }, [h('b', { textContent: 'Napis na bandach' }), field('napis skoczni', text), h('div', { class: 'note', textContent: 'Puste pole = nazwa skoczni. Układ band ustawia się w edytorze stylów (karta „Bandy”).' })]);
}

// ---------------------------------------------------------------- the substructure

