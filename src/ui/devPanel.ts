// O1.1: developer panel (F1 / the corner button): the hill tab (packTab.ts) and the general tab (hill, gate, wind).
// An HTML overlay that edits a DevState and tells the host what changed; the host applies it (main.ts) and writes the URL.
// Game keys keep working while the panel has no focus: main.ts ignores key events whose target is inside #dev.
import type { DevState } from './devState';
import { LEVEL_NAME, PRESET_STRENGTH, STRENGTH_MAX, STRENGTH_MIN, type Level } from '../sim/competition/difficulty';
import { LIGHT_STYLES, isLightStyle } from '../vector/light/styles';
import { buildPackTab, type PackPanelHost } from './packTab';

export type { PackPanelData, PackPanelHost } from './packTab';

export interface DevPanelHost {
  hills: { id: string; label: string }[];
  /** live state: the panel mutates it, then calls onChange */
  state: DevState;
  /** the "Skocznia" tab */
  pack: PackPanelHost;
  /** what is running now, for the read-outs */
  info(): { hillId: string; gate: number; seed: number; wind: number; testWind: boolean; replay: boolean };
  onChange(keys: (keyof DevState)[]): void;
  actions: { newSeed(): void; restart(): void; copyLink(): void };
}

const CSS = `
#dev{position:fixed;top:0;right:0;bottom:0;width:300px;z-index:50;background:rgba(14,18,27,.96);color:#dde6f5;font:12px system-ui,sans-serif;overflow-y:auto;border-left:1px solid #3a4660;padding:8px 10px 24px;display:none;box-sizing:border-box}
#dev.open{display:block}
#dev h3{margin:12px 0 4px;font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:#8fb4ff;border-bottom:1px solid #2a3550;padding-bottom:2px}
#dev h3:first-of-type{margin-top:2px}
#dev .row{display:flex;align-items:center;gap:6px;margin:3px 0;flex-wrap:wrap}
#dev .row>label{min-width:84px;opacity:.8}
#dev select,#dev button,#dev input[type=number]{font:inherit;background:#222b3b;color:inherit;border:1px solid #3a4660;border-radius:4px;padding:1px 6px}
#dev input[type=range]{flex:1;min-width:80px}
#dev button{cursor:pointer}#dev button:hover{background:#2e3a52}
#dev .ro{opacity:.7;font-variant-numeric:tabular-nums}
#dev .warn{color:#ffd23f}
#dev table{border-collapse:collapse;width:100%}#dev td{padding:1px 3px;vertical-align:middle}
#devBtn{position:fixed;top:6px;right:8px;z-index:49;font:12px system-ui,sans-serif;background:#222b3b;color:#dde6f5;border:1px solid #3a4660;border-radius:4px;padding:2px 8px;opacity:.75;cursor:pointer}
#devBtn:hover{opacity:1}
`;

type Setter<T> = (v: T) => void;

function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> & { class?: string } = {}, kids: (Node | string)[] = []): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  const { class: cls, ...rest } = props;
  if (cls) e.className = cls;
  Object.assign(e, rest);
  e.append(...kids);
  return e;
}

export function createDevPanel(host: DevPanelHost): { toggle(open?: boolean): void; refresh(): void; readonly isOpen: boolean } {
  const st = host.state;
  document.head.append(h('style', { textContent: CSS }));
  const root = h('div', { id: 'dev' });
  root.tabIndex = -1;
  const button = h('button', { id: 'devBtn', textContent: '🛠 F1', title: 'Panel deweloperski (F1)' });
  document.body.append(root, button);

  const changed = (...k: (keyof DevState)[]): void => host.onChange(k);
  const blurAfter = (e: HTMLElement): void => {
    e.addEventListener('change', () => e.blur());
  };
  const select = (opts: [string, string][], value: string, set: Setter<string>): HTMLSelectElement => {
    const s = h('select');
    for (const [v, l] of opts) s.add(new Option(l, v));
    s.value = value;
    s.addEventListener('change', () => set(s.value));
    blurAfter(s);
    return s;
  };
  const check = (value: boolean, set: Setter<boolean>): HTMLInputElement => {
    const c = h('input', { type: 'checkbox', checked: value });
    c.addEventListener('change', () => set(c.checked));
    blurAfter(c);
    return c;
  };
  const row = (label: string, ...kids: (Node | string)[]): HTMLDivElement => h('div', { class: 'row' }, [h('label', { textContent: label }), ...kids]);
  const slider = (min: number, max: number, step: number, value: number, set: Setter<number>, out?: HTMLElement, fmt: (v: number) => string = String): HTMLInputElement => {
    const r = h('input', { type: 'range', min: String(min), max: String(max), step: String(step), value: String(value) });
    r.addEventListener('input', () => {
      if (out) out.textContent = fmt(Number(r.value));
      set(Number(r.value));
    });
    blurAfter(r);
    return r;
  };

  let tab: 'hill' | 'general' = 'hill';
  const build = (): void => {
    const info = host.info();
    root.replaceChildren();
    root.append(row('', h('button', { textContent: 'Skocznia', disabled: tab === 'hill', onclick: () => { tab = 'hill'; build(); } }), h('button', { textContent: 'Ogólne', disabled: tab === 'general', onclick: () => { tab = 'general'; build(); } })));
    if (tab === 'hill') {
      buildPackTab(root, {
        h: h as never, row, select, check, slider, st, info, hills: host.hills, pack: host.pack, actions: host.actions, changed, rebuild: build,
      });
      return;
    }

    // --- hill + gate
    root.append(h('h3', { textContent: 'Skocznia' }));
    root.append(row('skocznia', select(host.hills.map((x) => [x.id, x.label]), info.hillId, (v) => { st.hill = v; changed('hill'); })));
    const gateOut = h('b', { textContent: String(info.gate) });
    root.append(row('belka',
      h('button', { textContent: '−', onclick: () => { st.gate = Math.max(1, info.gate - 1); changed('gate'); } }), gateOut,
      h('button', { textContent: '+', onclick: () => { st.gate = Math.min(30, info.gate + 1); changed('gate'); } })));

    root.append(row('oświetlenie', select([['', 'ze skoczni'], ...LIGHT_STYLES.map((x) => [x.id, x.label] as [string, string])], st.light ?? '', (v) => { st.light = isLightStyle(v) ? v : null; changed('light'); })));

    // --- wind
    root.append(h('h3', { textContent: 'Wiatr (narzędzie testowe)' }));
    const windOut = h('span', { class: 'ro', textContent: st.wind === null ? 'losowy' : `${st.wind > 0 ? '+' : ''}${st.wind.toFixed(1)} m/s` });
    const fixed = check(st.wind !== null, (on) => { st.wind = on ? (st.wind ?? 0) : null; changed('wind'); build(); });
    const sl = slider(-5, 5, 0.1, st.wind ?? 0, (v) => { st.wind = Math.round(v * 10) / 10; changed('wind'); }, windOut, (v) => `${v > 0 ? '+' : ''}${v.toFixed(1)} m/s`);
    sl.disabled = st.wind === null;
    root.append(row('stały wiatr', fixed, sl, windOut));
    root.append(h('div', { class: 'ro', textContent: '+ = pod narty, − = w plecy. sim: value = −m/s·10' }));
    const gusts = check(st.gusts, (on) => { st.gusts = on; changed('gusts'); });
    gusts.disabled = st.wind !== null;
    root.append(row('podmuchy', gusts, h('span', { class: 'ro', textContent: st.wind !== null ? 'wyłączone przy stałym' : 'wył. = kąt wiatru stoi' })));
    if (info.testWind) root.append(h('div', { class: 'warn', textContent: 'Skok w wymuszonym wietrze nie zapisuje rekordu.' }));
    root.append(row('teraz', h('span', { class: 'ro', textContent: `${info.wind > 0 ? '+' : ''}${info.wind.toFixed(1)} m/s · seed ${info.seed}` })));
    root.append(row('',
      h('button', { textContent: 'nowy seed', onclick: () => host.actions.newSeed() }),
      h('button', { textContent: 'restart skoku', onclick: () => host.actions.restart() }),
      h('button', { textContent: 'kopiuj link', onclick: () => host.actions.copyLink() })));
    if (info.replay) root.append(h('div', { class: 'warn', textContent: 'Trwa powtórka: wiatr, skocznia i belka należą do żywej sesji.' }));

    // --- competition difficulty (docs/17 §3): applies from the next competition
    root.append(h('h3', { textContent: 'Konkurs: rywale CPU' }));
    root.append(row('poziom', select(Object.entries(LEVEL_NAME), st.level, (v) => { st.level = v as Level; changed('level'); })));
    const strengthOut = h('span', { class: 'ro', textContent: `${st.strength}% SJ3` });
    root.append(row('siła', slider(STRENGTH_MIN, STRENGTH_MAX, 5, st.strength, (v) => { st.strength = v; changed('strength'); }, strengthOut, (v) => `${v}% SJ3`), strengthOut));
    const preset = (label: string, v: number): HTMLButtonElement => h('button', { textContent: label, onclick: () => { st.strength = v; changed('strength'); build(); } });
    root.append(row('', preset('łatwy', PRESET_STRENGTH.easy), preset('średni', PRESET_STRENGTH.medium), preset('trudny', PRESET_STRENGTH.hard)));
    root.append(h('div', { class: 'ro', textContent: 'Działa od następnego konkursu. 100% w Pucharze Świata = oryginał.' }));

  };

  const api = {
    get isOpen(): boolean {
      return root.classList.contains('open');
    },
    toggle(open?: boolean): void {
      const on = open ?? !root.classList.contains('open');
      root.classList.toggle('open', on);
      if (on) build();
      else (document.activeElement as HTMLElement | null)?.blur?.();
      st.panel = on;
      host.onChange(['panel']);
    },
    refresh(): void {
      // keep the focus (a slider being dragged) while the host reports a new situation: only rebuild when the panel is idle
      if (root.classList.contains('open') && !root.contains(document.activeElement)) build();
    },
  };
  button.addEventListener('click', () => { api.toggle(); button.blur(); });
  if (st.panel) {
    root.classList.add('open');
    build();
  }
  return api;
}
