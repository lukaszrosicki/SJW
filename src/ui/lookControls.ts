// Jumper outfit controls shared by the editor's test jump bar, the game's F1 panel and jumper-preview.html: a ready-made
// kit, one select per piece (each with a colour chip), and the outline width. Plain DOM; styles are inline so the
// controls fit every page. The choice is stored in localStorage (look.ts LOOK_KEY), which all pages of the site share.
import {
  LOOK_KEY, classPaints, kitOfLook, midColor, parsePrefs, serializePrefs, type LookPrefs, type OutlineWidth,
} from '../game/render/jumper/look';
import { KITS, PIECES, SLOTS_ORDER, SLOT_LABELS, type Group, type JumperLook, type Piece, type Slot } from '../game/render/jumper/wardrobe';

/** the game page's current choice (it may come from ?look=), so a rebuilt panel shows what is on screen */
let live: LookPrefs | null = null;
/** fired on window by the controls inside the game page; detail: LookPrefs */
export const LOOK_EVENT = 'sj-look';
export const currentPrefs = (): LookPrefs => live ?? loadPrefs();
export const setCurrentPrefs = (p: LookPrefs): void => {
  live = p;
};

/** the outfit section of the F1 panel */
export function gameLookSection(): HTMLElement {
  const box = document.createElement('div');
  box.style.cssText = 'display:flex;flex-direction:column;align-items:flex-start';
  buildLookControls(box, currentPrefs(), (p) => {
    setCurrentPrefs(p);
    window.dispatchEvent(new CustomEvent(LOOK_EVENT, { detail: p }));
  });
  return box;
}

export function loadPrefs(): LookPrefs {
  try {
    return parsePrefs(window.localStorage.getItem(LOOK_KEY));
  } catch {
    return parsePrefs(null);
  }
}
export function storePrefs(p: LookPrefs): void {
  try {
    window.localStorage.setItem(LOOK_KEY, serializePrefs(p));
  } catch {
    /* blocked storage: the choice lives for this page only */
  }
}

/** CSS background that shows a piece: its colours top to bottom of the stop list, left to right */
export function chipCss(slot: Slot, look: JumperLook): string {
  const main: Record<Slot, string> = { suit: 'suit-2', skis: 'ski', helmet: 'helmet-2', gloves: 'glove', bib: 'bib' };
  const paints = classPaints(look);
  const p = paints.find((x) => x.name === main[slot])!;
  if (p.stops.length > 1) return `linear-gradient(90deg, ${p.stops.map(([t, c]) => `${c} ${Math.round(t * 100)}%`).join(', ')})`;
  const accent = slot === 'helmet' ? paints.find((x) => x.name === 'helmet-stripe') : slot === 'suit' ? paints.find((x) => x.name === 'suit-3') : undefined;
  const base = midColor(p);
  return accent ? `linear-gradient(90deg, ${base} 70%, ${midColor(accent)} 70%)` : base;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, style = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (style) e.style.cssText = style;
  if (text) e.textContent = text;
  return e;
};

const GROUPS: readonly Group[] = ['SJ3', 'gładkie', 'gradient', 'wzór'];

function pieceSelect(pieces: readonly Piece[], value: string, onPick: (id: string) => void): HTMLSelectElement {
  const s = el('select', 'max-width:170px');
  for (const g of GROUPS) {
    const list = pieces.filter((p) => p.group === g);
    if (!list.length) continue;
    const og = el('optgroup');
    og.label = g;
    for (const p of list) og.append(new Option(p.label, p.id));
    s.append(og);
  }
  s.value = value;
  s.addEventListener('change', () => onPick(s.value));
  return s;
}

/** builds the controls into `root` (replacing its content); `onChange` gets every new choice */
export function buildLookControls(root: HTMLElement, prefs: LookPrefs, onChange: (p: LookPrefs) => void): void {
  let cur = prefs;
  const apply = (next: LookPrefs): void => {
    cur = next;
    storePrefs(cur);
    onChange(cur);
    render();
  };
  const field = (label: string, ...kids: Node[]): HTMLLabelElement => {
    const f = el('label', 'display:inline-flex;align-items:center;gap:5px;margin:2px 10px 2px 0;white-space:nowrap');
    f.append(el('span', 'opacity:.75', label), ...kids);
    return f;
  };
  /** previous / next buttons: step through a list without opening it */
  const stepper = (ids: readonly string[], id: string, pick: (next: string) => void): HTMLButtonElement[] =>
    ([[-1, '‹'], [1, '›']] as const).map(([d, t]) => {
      const b = el('button', 'padding:0 6px', t);
      b.type = 'button';
      b.addEventListener('click', () => pick(ids[(Math.max(0, ids.indexOf(id)) + d + ids.length) % ids.length] as string));
      return b;
    });
  function render(): void {
    const focused = (document.activeElement as HTMLElement | null)?.dataset?.look;
    root.replaceChildren();
    const kitId = kitOfLook(cur.look);
    const kitSel = el('select', 'max-width:180px');
    if (!kitId) kitSel.add(new Option('(własny)', ''));
    for (const k of KITS) kitSel.add(new Option(k.label, k.id));
    kitSel.value = kitId ?? '';
    const pickKit = (id: string): void => {
      const k = KITS.find((x) => x.id === id);
      if (k) apply({ ...cur, look: k.look });
    };
    kitSel.addEventListener('change', () => pickKit(kitSel.value));
    kitSel.dataset.look = 'kit';
    const [prev, next] = stepper(KITS.map((k) => k.id), kitId ?? '', pickKit) as [HTMLButtonElement, HTMLButtonElement];
    root.append(field(`zestaw (${KITS.length})`, prev, kitSel, next));
    for (const slot of SLOTS_ORDER) {
      const chip = el('span', `display:inline-block;width:26px;height:12px;border:1px solid #8888;border-radius:2px;background:${chipCss(slot, cur.look)}`);
      const sel = pieceSelect(PIECES[slot], cur.look[slot], (id) => apply({ ...cur, look: { ...cur.look, [slot]: id } }));
      sel.dataset.look = slot;
      root.append(field(`${SLOT_LABELS[slot]} (${PIECES[slot].length})`, chip, sel));
    }
    const outline = el('select');
    for (const [v, t] of [['0', 'brak'], ['1', '1 px'], ['2', '2 px']] as const) outline.add(new Option(t, v));
    outline.value = String(cur.outline);
    outline.dataset.look = 'outline';
    outline.addEventListener('change', () => apply({ ...cur, outline: Number(outline.value) as OutlineWidth }));
    root.append(field('ciemny kontur', outline));
    if (focused) root.querySelector<HTMLElement>(`[data-look="${focused}"]`)?.focus();
  }
  render();
}
