// The choice of a lighting style in the editor: one row for the season, one for the weather.
import { SEASONS, WEATHERS, seasonOf, styleId, weatherOf, type LightStyleId } from '../vector/light/styles';
import { h } from './dom';

export interface StyleBarOpts {
  /** the style shown as chosen */
  current: LightStyleId;
  set: (id: LightStyleId) => void;
  /** a button for "the hill's own style" (the test jump); `on` = it is chosen, then no other button is */
  own?: { on: boolean; set: () => void };
  /** the label of the second row */
  label?: string;
}

export function styleBar(o: StyleBarOpts): HTMLElement {
  const button = (on: boolean, textContent: string, onclick: () => void): HTMLElement => h('button', { class: on && !o.own?.on ? 'primary' : '', textContent, onclick });
  const season = seasonOf(o.current);
  const weather = weatherOf(o.current);
  return h('div', { class: 'col', style: { display: 'flex', flexDirection: 'column', gap: '4px' } }, [
    h('div', { class: 'row' }, [
      h('label', { textContent: 'pora roku' }),
      ...(o.own ? [h('button', { class: o.own.on ? 'primary' : '', textContent: 'ze skoczni', onclick: o.own.set })] : []),
      ...SEASONS.map((s) => button(s.id === season, s.label, () => o.set(styleId(s.id, weather)))),
    ]),
    h('div', { class: 'row' }, [
      h('label', { textContent: o.label ?? 'warunki' }),
      ...WEATHERS.map((w) => button(w.id === weather, w.label, () => o.set(styleId(season, w.id)))),
    ]),
  ]);
}
