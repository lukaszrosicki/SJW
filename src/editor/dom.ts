// H2: tiny DOM helpers for the editor page.
export type Kid = Node | string;

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<Record<string, unknown>> = {}, kids: Kid[] = []): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v as EventListener);
    else if (k === 'class') el.className = String(v);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k in el) (el as unknown as Record<string, unknown>)[k] = v;
    else el.setAttribute(k, String(v));
  }
  el.append(...kids);
  return el;
}

export const clear = (el: HTMLElement): void => {
  while (el.firstChild) el.removeChild(el.firstChild);
};

export const fmt = (v: number, d = 1): string => v.toFixed(d).replace(/\.0+$/, '');

/** a labelled number input that reports valid numbers only */
export function numInput(value: number, on: (v: number) => void, opts: { step?: number; min?: number; max?: number; width?: number } = {}): HTMLInputElement {
  const i = h('input', { type: 'number', value: String(value), step: opts.step ?? 'any', min: opts.min, max: opts.max });
  i.style.width = `${opts.width ?? 64}px`;
  i.addEventListener('change', () => {
    if (Number.isFinite(i.valueAsNumber)) on(i.valueAsNumber);
  });
  return i;
}

export function selectOf(opts: [string, string][], value: string, on: (v: string) => void): HTMLSelectElement {
  const s = h('select');
  for (const [v, label] of opts) s.add(new Option(label, v));
  s.value = value;
  s.addEventListener('change', () => on(s.value));
  return s;
}

export function field(label: string, ...kids: Kid[]): HTMLDivElement {
  return h('div', { class: 'row' }, [h('label', { textContent: label }), ...kids]);
}

export function section(title: string, open = true): { el: HTMLDetailsElement; body: HTMLDivElement } {
  const body = h('div', { class: 'body' });
  const el = h('details', { open }, [h('summary', { textContent: title }), body]);
  return { el, body };
}

export const LEVEL_COLOR = { ok: '#5fd16a', warn: '#f2c744', bad: '#ef5b5b' } as const;
