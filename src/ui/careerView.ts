// A full-window page of the career in the place of the menu panel: a left column (the athlete), cards to choose from and a
// description of the chosen card. `withCareerPages` wraps the game menu, so main.ts keeps one object for keys and open/close.
import './career.css';
import type { Menu } from './menu';
import { menuBackdrop } from './menuBackdrop';

export interface CareerCard {
  /** the content of the button (own markup: escape every name with `esc`) */
  html: string;
  /** the description shown beside the cards while this one is chosen */
  detail?: string;
  /** extra class: `hero`, `small`, `off` */
  cls?: string;
  run(): void;
  /** ←/→ on the card */
  side?: (dir: 1 | -1) => void;
  /** a text field on the card (a name); Enter still runs the card */
  input?: { value: string; max: number; set(v: string): void };
}

/** the pages of a career, always in the head: 1–9 and Tab go between them */
export interface CareerTab {
  label: string;
  current?: boolean;
  /** something to do there */
  dot?: boolean;
  run(): void;
}

export interface CareerSection {
  title?: string;
  /** extra class of the section */
  cls?: string;
  /** columns of the card grid (1 = a list) */
  columns?: number;
  /** markup above the cards */
  intro?: string;
  cards: CareerCard[];
  /** markup in front of every row of the grid (the shelves of the shop) */
  rows?: readonly string[];
}

export interface CareerPage {
  /** pages with the same key keep their scroll when drawn again */
  key: string;
  title: string;
  /** marked as beta beside the title, with these words on what is still to be done */
  beta?: string;
  /** the money, large in the header (ready text) */
  money?: string;
  tabs?: readonly CareerTab[];
  /** what the coach says over the page: own markup */
  coach?: string;
  /** small facts in the header */
  chips?: readonly (readonly [string, string])[];
  /** the left column */
  panel?: string;
  sections: CareerSection[];
  /** the description on the left of the cards (the shop's fitting room) */
  detailFirst?: boolean;
  /** ↑/↓ scroll the page (the statistics) */
  reading?: boolean;
  back: () => void;
  at?: number;
}

export interface CareerMenuHost extends Menu {
  showPage(page: CareerPage): void;
}

export const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const COIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.5" fill="#ffd23f" stroke="#8a5a00" stroke-width="1.6"/><circle cx="12" cy="12" r="7.4" fill="none" stroke="#c98a10" stroke-width="1.4"/><path d="M12 7v10M8.2 9.2l7.6 5.6M15.8 9.2l-7.6 5.6" stroke="#8a5a00" stroke-width="1.5" stroke-linecap="round"/></svg>';

const el = (tag: string, cls: string, html = ''): HTMLElement => {
  const x = document.createElement(tag);
  x.className = cls;
  if (html) x.innerHTML = html;
  return x;
};

export function withCareerPages(menu: Menu, root: HTMLElement): CareerMenuHost {
  let page: CareerPage | null = null;
  let tabs: readonly CareerTab[] = [];
  let cards: CareerCard[] = [];
  let buttons: HTMLElement[] = [];
  let detail: HTMLElement | null = null;
  let at = 0;

  const mark = (i: number, scroll = true): void => {
    if (!buttons.length) return;
    at = (i + buttons.length) % buttons.length;
    buttons.forEach((b, k) => b.classList.toggle('on', k === at));
    // a field takes the focus while its card is chosen
    const field = buttons[at]?.querySelector('input');
    if (field) field.focus();
    else if (document.activeElement instanceof HTMLInputElement && root.contains(document.activeElement)) document.activeElement.blur();
    if (scroll) buttons[at]?.scrollIntoView({ block: 'nearest' });
    if (detail) {
      const html = cards[at]?.detail ?? '';
      detail.innerHTML = html;
      detail.classList.toggle('empty', !html);
    }
  };

  /** a page with little to choose and much to read scrolls first */
  const scrollBy = (dir: 1 | -1): boolean => {
    const main = root.querySelector('.cv-main');
    if (!main || !page?.reading) return false;
    const before = main.scrollTop;
    main.scrollTop += dir * 90;
    return main.scrollTop !== before;
  };

  /** ↑/↓: the nearest card in the rows above or below, else the previous or next one */
  const vertical = (dir: 1 | -1): void => {
    if (scrollBy(dir)) return;
    const from = buttons[at]?.getBoundingClientRect();
    if (!from) return;
    let best = -1;
    let score = Infinity;
    buttons.forEach((b, i) => {
      const r = b.getBoundingClientRect();
      const gap = dir > 0 ? r.top - from.bottom : from.top - r.bottom;
      if (gap < -2) return;
      const s = gap * 1000 + Math.abs(r.left - from.left);
      if (s < score) [best, score] = [i, s];
    });
    mark(best >= 0 ? best : at + dir);
  };

  const drop = (): void => {
    page = null;
    tabs = [];
    cards = [];
    buttons = [];
    detail = null;
  };

  const showPage = (p: CareerPage): void => {
    const old = page?.key === p.key ? root.querySelector('.cv-main')?.scrollTop ?? 0 : 0;
    menu.close();
    page = p;
    const view = el('div', 'cv');
    const head = el('header', 'cv-head');
    const back = el('button', 'cv-back', '‹ Wstecz') as HTMLButtonElement;
    back.type = 'button';
    back.addEventListener('click', () => p.back());
    head.append(back, el('h1', '', esc(p.title)));
    if (p.beta) head.append(el('div', 'cv-beta', `<span class="sj-beta">beta</span><small>${esc(p.beta)}</small>`));
    const chips = el('div', 'cv-chips', (p.chips ?? []).map(([k, v]) => `<span><small>${esc(k)}</small><b>${esc(v)}</b></span>`).join(''));
    head.append(chips);
    if (p.money) head.append(el('div', 'cv-money', `${COIN}<b>${esc(p.money)}</b>`));
    tabs = p.tabs ?? [];
    const bar = tabs.length ? el('nav', 'cv-nav') : null;
    tabs.forEach((t, i) => {
      const b = el('button', `cv-tab${t.current ? ' current' : ''}`, `<kbd>${i + 1}</kbd>${esc(t.label)}${t.dot ? '<i class="cv-dot"></i>' : ''}`) as HTMLButtonElement;
      b.type = 'button';
      b.addEventListener('click', () => t.run());
      bar!.append(b);
    });
    const body = el('div', 'cv-body');
    if (p.panel) body.append(el('aside', 'cv-panel', p.panel));
    const main = el('main', 'cv-main');
    cards = [];
    buttons = [];
    if (p.coach) main.append(el('div', 'cv-says', p.coach));
    for (const s of p.sections) {
      const section = el('section', `cv-section ${s.cls ?? ''}`);
      if (s.title) section.append(el('h2', '', esc(s.title)));
      if (s.intro) section.append(el('div', 'cv-intro', s.intro));
      const grid = el('div', s.rows ? 'cv-grid rows' : 'cv-grid');
      grid.style.setProperty('--cv-cols', String(s.columns ?? 1));
      for (const [k, card] of s.cards.entries()) {
        const i = cards.length;
        if (s.rows && k % (s.columns ?? 1) === 0) grid.append(el('div', 'cv-row', s.rows[k / (s.columns ?? 1)] ?? ''));
        // a field cannot live inside a button
        const b = el(card.input ? 'label' : 'button', `cv-card ${card.cls ?? ''}`, card.html);
        if (card.input) {
          const f = card.input;
          const input = document.createElement('input');
          Object.assign(input, { type: 'text', maxLength: f.max, value: f.value, spellcheck: false });
          input.addEventListener('input', () => f.set(input.value));
          input.addEventListener('focus', () => at !== i && mark(i, false));
          b.append(input);
        } else (b as HTMLButtonElement).type = 'button';
        // mousemove, not mouseenter: a page drawn anew under a still cursor keeps its keyboard choice
        b.addEventListener('mousemove', () => at !== i && mark(i, false));
        b.addEventListener('click', (e) => {
          if (card.input) return;
          b.blur();
          const arrow = (e.target as Element).closest<HTMLElement>('[data-side]');
          if (arrow && card.side) card.side(arrow.dataset.side === '1' ? 1 : -1);
          else card.run();
        });
        cards.push(card);
        buttons.push(b);
        grid.append(b);
      }
      section.append(grid);
      main.append(section);
    }
    body.append(main);
    detail = cards.some((c) => c.detail) ? el('aside', 'cv-detail') : null;
    if (detail) {
      if (p.detailFirst) {
        detail.classList.add('first');
        body.prepend(detail);
      } else body.append(detail);
    }
    const help = el('footer', 'cv-help', (tabs.length ? `1–${tabs.length} zakładki · ` : '') + (p.reading ? '↑/↓ przewijanie · Enter zatwierdź · Esc wstecz' : `${cards.some((c) => c.side) ? '↑/↓ wybór · ←/→ zmień' : 'strzałki: wybór'} · Enter zatwierdź · Esc wstecz`));
    view.append(head, ...(bar ? [bar] : []), body, help);
    menuBackdrop(root, true);
    root.append(view);
    root.hidden = false;
    main.scrollTop = old;
    mark(p.at ?? 0, !p.reading);
  };

  return {
    get open() {
      return page !== null || menu.open;
    },
    show(screen) {
      drop();
      menu.show(screen);
    },
    close() {
      drop();
      menu.close();
      root.hidden = true;
    },
    key(code) {
      if (!page) return menu.key(code);
      // 1–9 run the first nine cards, as in the menu
      const digit = /^(?:Digit|Numpad)([1-9])$/.exec(code)?.[1];
      if (digit) {
        const i = Number(digit) - 1;
        if (tabs.length) tabs[i]?.run();
        else if (i < cards.length) {
          mark(i);
          cards[i]!.run();
        }
      } else if (code === 'Tab' && tabs.length) tabs[(tabs.findIndex((t) => t.current) + 1) % tabs.length]!.run();
      else if (code === 'ArrowUp') vertical(-1);
      else if (code === 'ArrowDown') vertical(1);
      else if (code === 'Enter' || code === 'NumpadEnter' || code === 'Space') cards[at]?.run();
      else if (code === 'Escape') page.back();
      else if (code === 'ArrowLeft' || code === 'ArrowRight') {
        const dir = code === 'ArrowRight' ? 1 : -1;
        const side = cards[at]?.side;
        if (side) side(dir);
        else mark(at + dir);
      }
      return true;
    },
    showPage,
  };
}
