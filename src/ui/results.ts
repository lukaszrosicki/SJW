// DOM of the competition tables (start list, results). Reads only ResultsView; both HUD skins style it (results.css).
import type { WatchMode } from '../game/competitionGame';
import type { ResultsView } from '../game/results';
import { flagSvg } from './flags';

export interface ResultsActions {
  watch(m: WatchMode): void;
  next(): void;
  skip(): void;
  quit(): void;
}

const WATCH: [WatchMode, string][] = [['all', 'wszystkie skoki'], ['top10', 'ostatnia dziesiątka'], ['none', 'tylko moje']];

function el(tag: string, cls: string, text = ''): HTMLElement {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  e.textContent = text;
  return e;
}

export function createResults(root: HTMLElement, actions: ResultsActions): { show(v: ResultsView | null): void; key(code: string): boolean; scroll(dir: -1 | 1): boolean } {
  let shown = '';
  let view: ResultsView | null = null;
  let body: HTMLElement | null = null;
  let observer: ResizeObserver | null = null;

  const button = (label: string, run: () => void, on = false): HTMLElement => {
    const b = el('button', on ? 'sj-btn res-button on' : 'sj-btn res-button', label);
    b.addEventListener('click', () => {
      b.blur();
      run();
    });
    return b;
  };

  const build = (v: ResultsView): void => {
    const panel = el('div', 'sj-panel res-panel');
    const head = el('div', 'sj-head res-head');
    head.append(el('b', 'res-title', v.title), el('span', 'res-sub', v.subtitle));
    const matrix = v.columns.some((c) => c.cls?.startsWith('ev'));
    const table = el('table', matrix ? 'sj-table res-table res-matrix' : 'sj-table res-table');
    const thead = el('thead', '');
    const hr = el('tr', '');
    const classes = (i: number, extra?: string): string =>
      [v.columns[i]?.num ? 'num' : '', v.columns[i]?.cls, extra].filter(Boolean).join(' ');
    v.columns.forEach((c, i) => {
      const th = el('th', classes(i), c.label);
      if (c.title) th.title = c.title;
      hr.append(th);
    });
    thead.append(hr);
    const tbody = el('tbody', '');
    for (const r of v.rows) {
      const tr = el('tr', [r.player ? 'player' : '', r.q ? 'q' : '', r.cut ? 'cut' : '', r.head ? 'head' : ''].filter(Boolean).join(' '));
      r.cells.forEach((cell, i) => {
        const td = el('td', classes(i, r.cls?.[i]), cell);
        if (/^[A-Z]{3}$/.test(cell) && v.columns[i]?.label === 'kraj') td.insertAdjacentHTML('afterbegin', flagSvg(cell));
        tr.append(td);
      });
      tbody.append(tr);
    }
    table.append(thead, tbody);
    body = el('div', 'res-body');
    body.append(table);
    const foot = el('div', 'res-foot');
    if (v.watch) {
      const w = el('span', 'res-watch', 'oglądaj (←/→): ');
      for (const [m, label] of WATCH) w.append(button(label, () => actions.watch(m), m === v.watch));
      foot.append(w);
    }
    const right = el('span', 'res-actions');
    if (v.skip) right.append(button(`N: ${v.skip}`, () => actions.skip()));
    right.append(button(`Enter: ${v.next}`, () => actions.next(), true));
    foot.append(right);
    panel.append(head, body, foot);
    root.replaceChildren(panel);
    observer?.disconnect();
    observer = null;
    if (v.columns.some((c) => c.cls?.includes('stick'))) {
      observer = new ResizeObserver(() => pin(table));
      observer.observe(table);
      pin(table);
    }
  };

  /** the `stick` columns lie side by side: each one's offset is the width of those before it */
  const pin = (table: HTMLElement): void => {
    const heads = [...table.querySelectorAll<HTMLElement>('thead th')];
    let left = 0;
    heads.forEach((th, i) => {
      if (!th.classList.contains('stick')) return;
      for (const cell of table.querySelectorAll<HTMLElement>(`tr > :nth-child(${i + 1})`)) cell.style.left = `${left}px`;
      left += th.getBoundingClientRect().width;
    });
  };

  /** a wide table starts with the newest competition in view */
  const toLatest = (): void => {
    const th = body?.querySelector<HTMLElement>('th.latest');
    if (body && th) body.scrollLeft = Math.max(0, th.offsetLeft + th.offsetWidth - body.clientWidth);
  };

  const scroll = (dir: -1 | 1): boolean => {
    if (!body || body.scrollWidth <= body.clientWidth) return false;
    body.scrollLeft += dir * (body.querySelector<HTMLElement>('th.ev')?.offsetWidth ?? 40) * 3;
    return true;
  };

  const toPlayer = (): void => {
    const row = body?.querySelector('tr.player') as HTMLElement | null;
    if (body && row) body.scrollTop = Math.max(0, row.offsetTop - body.clientHeight / 2);
  };

  return {
    show(v) {
      const sig = v ? JSON.stringify(v) : '';
      if (sig === shown) return;
      // the watch choice redraws the same list: keep the scroll position
      const keep = v && view && v.title === view.title ? { top: body?.scrollTop ?? 0, left: body?.scrollLeft ?? 0 } : null;
      shown = sig;
      view = v;
      root.hidden = !v;
      if (!v) {
        observer?.disconnect();
        root.replaceChildren();
        body = null;
        return;
      }
      build(v);
      if (keep !== null && body) {
        (body as HTMLElement).scrollTop = keep.top;
        (body as HTMLElement).scrollLeft = keep.left;
      } else {
        toPlayer();
        toLatest();
      }
    },
    key(code) {
      if (!view || !body) return false;
      const page = body.clientHeight * 0.8;
      const step: Record<string, number> = { ArrowUp: -40, ArrowDown: 40, PageUp: -page, PageDown: page };
      if (code in step) body.scrollTop += step[code] as number;
      else if (code === 'Enter' || code === 'NumpadEnter') actions.next();
      else if (code === 'KeyN') actions.skip();
      else if (view.watch && (code === 'ArrowLeft' || code === 'ArrowRight')) {
        const i = WATCH.findIndex(([m]) => m === view?.watch);
        actions.watch((WATCH[(i + (code === 'ArrowRight' ? 1 : WATCH.length - 1)) % WATCH.length] as [WatchMode, string])[0]);
      } else if (code === 'ArrowLeft' || code === 'ArrowRight') return scroll(code === 'ArrowRight' ? 1 : -1);
      else return false;
      return true;
    },
    scroll,
  };
}
