// Start menu (DOM only): lists of choices over the evening picture, driven by the keyboard or the mouse. app/menus.ts builds the
// screens. A screen may have groups, a sheet beside the list that shows the chosen item, and items that step through values.
import { flagSvg } from './flags';
import { menuBackdrop } from './menuBackdrop';

export interface MenuItem {
  label: string;
  /** a second, quieter line (on the first screen: the hint under the list, only for the chosen item) */
  note?: string;
  run(): void;
  /** a text field instead of a button (a player's name); Enter still runs the item */
  input?: MenuInput;
  /** ←/→ on the item (a value to step through, e.g. a colour of the outfit) */
  side?: (dir: 1 | -1) => void;
  /** small colour squares after the label (CSS colours) */
  swatches?: readonly string[];
  /** a heading over this item and those after it; ←/→ jumps between the groups */
  group?: string;
  /** a country code: its flag before the label */
  flag?: string;
  /** a short value on the right */
  tag?: string;
  /** what the sheet beside the list shows while the item is chosen (own markup, names escaped); without one: the first sheet */
  sheet?: () => string;
}

export interface MenuInput {
  value: string;
  max: number;
  /** upper case, like the names in the result tables */
  upper?: boolean;
  set(v: string): void;
}

/** the keys a menu text field keeps for itself (everything else types) */
export const MENU_FIELD_KEYS = ['Enter', 'NumpadEnter', 'Escape', 'ArrowUp', 'ArrowDown'];

export interface MenuScreen {
  title: string;
  items: MenuItem[];
  /** Esc; absent on the first screen */
  back?: () => void;
  /** item selected at first */
  at?: number;
}

export interface Menu {
  readonly open: boolean;
  show(screen: MenuScreen): void;
  close(): void;
  /** true when the menu is open (it then takes every game key) */
  key(code: string): boolean;
}

const FLAKE = '<svg viewBox="-12 -12 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round">'
  + [0, 60, 120, 180, 240, 300].map((a) => `<path transform="rotate(${a})" d="M0 0V-10.5M0-4.8l-3-2.6M0-4.8l3-2.6M0-7.8l-2-1.8M0-7.8l2-1.8"/>`).join('')
  + '</g></svg>';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

/** the sign of the game */
function logo(): HTMLElement {
  const box = el('div', 'menu-logo');
  box.innerHTML = `<b>Ski Jump</b><b class="two">W${FLAKE}rld</b><span>skoki narciarskie</span>`;
  box.setAttribute('aria-label', 'Ski Jump World');
  return box;
}

export function createMenu(root: HTMLElement): Menu {
  let screen: MenuScreen | null = null;
  let at = 0;
  let buttons: HTMLElement[] = [];
  let sheet: HTMLElement | null = null;
  let hint: HTMLElement | null = null;

  const mark = (i: number, scroll = true): void => {
    if (!buttons.length || !screen) return;
    at = (i + buttons.length) % buttons.length;
    buttons.forEach((b, k) => b.classList.toggle('on', k === at));
    const item = screen.items[at];
    if (scroll) {
      // the heading of a group comes along with its first item
      if (item?.group) buttons[at]?.previousElementSibling?.scrollIntoView({ block: 'nearest' });
      buttons[at]?.scrollIntoView({ block: 'nearest' });
    }
    if (sheet) sheet.innerHTML = (item?.sheet ?? screen.items.find((x) => x.sheet)?.sheet)?.() ?? '';
    if (hint) hint.textContent = item?.note ?? '';
    // a field takes the focus while it is selected; leaving it gives the keys back to the menu
    const field = buttons[at]?.querySelector('input');
    if (field) field.focus();
    else if (document.activeElement instanceof HTMLInputElement && root.contains(document.activeElement)) document.activeElement.blur();
  };

  /** ←/→ without a value to change: the first item of the next or previous group */
  const jump = (dir: 1 | -1): void => {
    const heads = (screen?.items ?? []).flatMap((x, i) => (x.group ? [i] : []));
    if (heads.length < 2) return;
    const here = heads.filter((h) => h <= at).length - 1;
    mark(heads[(here + dir + heads.length) % heads.length] as number);
  };

  const field = (item: MenuItem, i: number): HTMLElement => {
    const f = item.input as MenuInput;
    const box = el('label', 'menu-field');
    const input = el('input');
    input.type = 'text';
    input.maxLength = f.max;
    input.value = f.value;
    input.spellcheck = false;
    input.addEventListener('input', () => {
      if (f.upper) input.value = input.value.toUpperCase();
      f.set(input.value);
    });
    input.addEventListener('focus', () => at !== i && mark(i));
    box.addEventListener('mousemove', () => at !== i && mark(i, false));
    box.append(el('span', '', item.label), input);
    if (item.note) box.append(el('small', '', item.note));
    return box;
  };

  const button = (item: MenuItem, i: number, first: boolean): HTMLElement => {
    const b = el('button', 'sj-btn menu-item');
    b.type = 'button';
    if (item.flag !== undefined) b.innerHTML = flagSvg(item.flag);
    const text = el('span', 'menu-text');
    text.append(el('span', 'menu-label', item.label));
    if (item.note && !first) text.append(el('small', '', item.note));
    b.append(text);
    if (item.swatches?.length) {
      const sw = el('span', 'menu-swatches');
      for (const c of item.swatches) sw.append(Object.assign(el('i'), { style: `background:${c}` }));
      b.append(sw);
    }
    if (item.tag) b.append(el('span', 'menu-tag', item.tag));
    if (item.side) {
      const arrows = el('span', 'menu-arrows');
      for (const dir of [-1, 1] as const) {
        const a = el('i', '', dir < 0 ? '‹' : '›');
        a.addEventListener('click', (e) => {
          e.stopPropagation();
          item.side?.(dir);
        });
        arrows.append(a);
      }
      b.append(arrows);
    }
    // mousemove, not mouseenter: a menu drawn anew under a still cursor keeps its keyboard choice
    b.addEventListener('mousemove', () => at !== i && mark(i, false));
    b.addEventListener('click', () => {
      b.blur();
      item.run();
    });
    return b;
  };

  const close = (): void => {
    screen = null;
    root.hidden = true;
  };

  return {
    get open() {
      return screen !== null;
    },
    show(s) {
      const first = !s.back;
      const same = screen?.title === s.title && !root.hidden;
      const scroll = same ? (root.querySelector('.menu-list')?.scrollTop ?? 0) : 0;
      screen = s;
      menuBackdrop(root, false);
      const page = el('div', first ? 'menu-page first' : 'menu-page');
      const panel = el('div', 'sj-panel menu-panel');
      const list = el('div', 'menu-list');
      buttons = [];
      s.items.forEach((item, i) => {
        if (item.group) list.append(el('h2', item.group.trim() ? 'menu-group' : 'menu-group blank', item.group));
        const b = item.input ? field(item, i) : button(item, i, first);
        buttons.push(b);
        list.append(b);
      });
      if (!first) {
        const head = el('div', 'sj-head');
        const back = el('button', 'menu-back-btn', '‹ Wstecz');
        back.type = 'button';
        back.addEventListener('click', () => screen?.back?.());
        head.append(el('h1', '', s.title), back);
        panel.append(head);
      }
      const body = el('div', 'menu-body');
      body.append(list);
      sheet = s.items.some((x) => x.sheet) ? el('div', 'menu-sheet') : null;
      if (sheet) {
        body.append(sheet);
        panel.classList.add('wide');
      }
      panel.append(body);
      hint = first ? el('div', 'menu-hint') : null;
      if (hint) panel.append(hint);
      const groups = s.items.filter((x) => x.group).length > 1;
      const help = el('div', 'menu-help', ['↑/↓ wybór', 'Enter zatwierdź', s.items.some((x) => x.side) ? '←/→ zmień' : groups ? '←/→ grupa' : '', first ? 'M dźwięk' : 'Esc wstecz'].filter(Boolean).join('  ·  '));
      page.append(logo(), panel, help);
      root.append(page);
      root.hidden = false;
      list.scrollTop = scroll;
      mark(s.at ?? 0);
    },
    close,
    key(code) {
      if (!screen) return false;
      if (code === 'ArrowUp') mark(at - 1);
      else if (code === 'ArrowDown') mark(at + 1);
      else if (code === 'PageUp') mark(Math.max(0, at - 8));
      else if (code === 'PageDown') mark(Math.min(buttons.length - 1, at + 8));
      else if (code === 'Home') mark(0);
      else if (code === 'End') mark(-1);
      else if (code === 'Enter' || code === 'NumpadEnter' || code === 'Space') screen.items[at]?.run();
      else if (code === 'Escape') screen.back?.();
      else if (/^(Digit|Numpad)[1-9]$/.test(code)) {
        const i = Number(code.slice(-1)) - 1;
        if (screen.items[i]) {
          mark(i);
          screen.items[i]?.run();
        }
      } else if (code === 'ArrowLeft' || code === 'ArrowRight') {
        const dir = code === 'ArrowRight' ? 1 : -1;
        const side = screen.items[at]?.side;
        if (side) side(dir);
        else jump(dir);
      }
      return true;
    },
  };
}
