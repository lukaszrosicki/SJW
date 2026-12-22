// The pause (Esc, P or the menu button): the game stands still and asks what next.
export interface PauseItem {
  label: string;
  note?: string;
  run(): void;
}

/** another heading than the pause, a few words under it, a text to be copied */
export interface PausePanel {
  title: string;
  lines?: readonly string[];
  field?: string;
}

export interface PauseMenu {
  readonly open: boolean;
  show(items: readonly PauseItem[], panel?: PausePanel): void;
  hide(): void;
  /** the keys while it is open: arrows, Enter */
  key(code: string): void;
}

export function createPauseMenu(root: HTMLElement): PauseMenu {
  let items: readonly PauseItem[] = [];
  let at = 0;
  const mark = (): void => root.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', i === at));
  return {
    get open(): boolean {
      return !root.hidden;
    },
    show(list, panel = { title: 'Przerwa' }): void {
      items = list;
      at = 0;
      const box = document.createElement('div');
      box.className = 'sj-panel';
      const head = document.createElement('div');
      head.className = 'sj-head';
      head.append(Object.assign(document.createElement('h2'), { textContent: panel.title }));
      box.append(head, ...(panel.lines ?? []).map((l) => Object.assign(document.createElement('p'), { textContent: l })));
      if (panel.field) {
        const field = Object.assign(document.createElement('input'), { readOnly: true, value: panel.field });
        field.addEventListener('focus', () => field.select());
        field.addEventListener('click', () => field.select());
        box.append(field);
      }
      box.append(...items.map((item, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'sj-btn';
        b.append(Object.assign(document.createElement('b'), { textContent: item.label }));
        if (item.note) b.append(Object.assign(document.createElement('small'), { textContent: item.note }));
        b.addEventListener('pointerenter', () => ((at = i), mark()));
        b.addEventListener('click', () => item.run());
        return b;
      }));
      root.replaceChildren(box);
      root.hidden = false;
      mark();
    },
    hide(): void {
      root.hidden = true;
      root.replaceChildren();
    },
    key(code): void {
      if (code === 'ArrowUp' || code === 'ArrowDown') {
        at = (at + (code === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
        mark();
      } else if (code.endsWith('Enter') || code === 'Space') items[at]?.run();
    },
  };
}
