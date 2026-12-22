// SPDX-License-Identifier: GPL-3.0-or-later
// The panels of the style editor beside its preview: layers, approved variants, sprite base, fog, the look of the jump.
import { BAND_ARTS, BAND_LIMITS, BAND_PAINTS, BAND_SOURCES, DEFAULT_BANDS, type BandField } from '../vector/hill2/bands';
import { BOARD_STYLES, INRUN_TOPS, MARK_STYLES, RAIL_KINDS, type BoardStyle, type InrunTop, type MarkStyle, type RailKind } from '../vector/recipe';
import type { StyleJump } from '../vector/style/types';
import { ATTENDANCES, normalizeAttendance } from '../audio/settings';
import { DURING_KINDS } from '../vector/crowd/anim';
import type { StyleCrowd } from '../vector/style/types';
import { SUB_PARTS } from '../vector/hill2/substructure';
import { JUMPER, layerInfo, layerList, layerStack, moveInStack, type StackItem } from '../vector/layerModel';
import { recolourFile } from '../vector/light/load';
import { SEASONS, styleId, WEATHERS } from '../vector/light/styles';
import { applyStyleLayers, GENERATED_LAYERS, keyOf, mergeOrder, type LayerCopy } from '../vector/style/layers';
import { newMist, type Mist, MIST_SLOTS, withMist } from '../vector/style/mist';
import { TEXTURES, type TextureId } from '../vector/style/textures';
import { chooseVariants, newVariantId, VARIANT_KINDS, type Variant, type VariantKind } from '../vector/style/variants';
import { h } from './dom';
import { arenaKinds, makeArenaSprite, thumb } from './polyLibrary';
import { inZone, type ArenaPlace } from './sceneParts';
import { SPRITE_DIR } from '../vector/svgLayers';
import type { StyleState } from './styleEditorState';

export interface PanelCtx {
  state: StyleState;
  status: (text: string, warn?: boolean) => void;
  thumbnail: () => string;
  panel: () => void;
}

const box = (title: string, ...kids: (Node | string)[]): HTMLElement => h('div', { class: 'box' }, [h('b', { textContent: title }), ...kids]);
const note = (text: string): HTMLElement => h('div', { class: 'note', textContent: text });
const button = (text: string, onclick: () => void, extra: Record<string, unknown> = {}): HTMLButtonElement => h('button', { textContent: text, onclick, ...extra });

/** a slider with its value; the change is applied when the handle is let go */
function slide(label: string, value: number, min: number, max: number, step: number, on: (v: number) => void): HTMLElement {
  const out = h('span', { class: 'note', textContent: String(+value.toFixed(3)) });
  return h('div', { class: 'row' }, [
    h('span', { class: 'name', textContent: label }),
    h('input', { type: 'range', min, max, step, value: String(value), oninput: (e: Event) => (out.textContent = (e.target as HTMLInputElement).value), onchange: (e: Event) => on(Number((e.target as HTMLInputElement).value)) }),
    out,
  ]);
}

function choose(list: readonly (readonly [string, string])[], value: string, on: (v: string) => void): HTMLSelectElement {
  const s = h('select', { onchange: () => on(s.value) });
  for (const [v, label] of list) s.add(new Option(label, v));
  s.value = value;
  return s;
}

export function addVariant(state: StyleState, kind: VariantKind, data: unknown, picture: string): Variant {
  const id = newVariantId(state.raw.variants, kind);
  const label = VARIANT_KINDS.find((k) => k.id === kind)!.label;
  const v: Variant = { id, name: `${label} ${id.split('-').pop()}`, data: JSON.parse(JSON.stringify(data)) as unknown, thumb: picture };
  state.raw.variants = { ...state.raw.variants, [kind]: [...(state.raw.variants?.[kind] ?? []), v] };
  return v;
}

// ---- layers ----
let selected = '';

export function layersPanel({ state, status, panel }: PanelCtx): HTMLElement[] {
  const r = state.model!.cfg.vector!;
  const raw = state.raw;
  const labels = new Map<string, string>(layerList(r).map((l) => [l.id as string, l.label]));
  const stack = layerStack(r);
  const keys = (list: StackItem[]): string[] => list.map((id) => (id === JUMPER ? 'jumper' : keyOf(r, id)));
  const store = (item: StackItem, to: number): void => {
    moveInStack(r, item, to);
    raw.layers = mergeOrder(raw.layers, keys(layerStack(r)));
    void state.changed();
  };
  const copies = raw.copies ?? [];
  const list = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '1px' } });
  let dragged: StackItem | null = null;
  const drop = (i: number) => (): void => {
    if (dragged !== null && dragged !== stack[i]) store(dragged, i);
  };
  const over = (e: Event): void => e.preventDefault();
  // nearest first, as one looks at the picture
  stack.map((id, i) => ({ id, i })).reverse().forEach(({ id, i }) => {
    if (id === JUMPER) {
      list.append(h('div', { class: 'layer jumper', ondragover: over, ondrop: drop(i) }, [h('span', { class: 'name', textContent: '— skoczek —' })]));
      return;
    }
    const key = keyOf(r, id);
    const off = raw.off?.includes(key) ?? false;
    // layers the hill itself leaves out (the old generator planes) are not shown
    if (r.layers?.[id] === false && !off) return;
    const copy = copies.find((c) => c.key === key);
    const mist = key.startsWith('mist-');
    list.append(h('div', {
      class: `layer${selected === key ? ' sel' : ''}`,
      draggable: true,
      ondragstart: () => (dragged = id),
      ondragover: over,
      ondrop: drop(i),
      onclick: () => { selected = key; panel(); },
    }, [
      h('input', {
        type: 'checkbox', checked: !off, title: 'warstwa włączona w stylu', disabled: key === 'hill',
        onclick: (e: Event) => e.stopPropagation(),
        onchange: (e: Event) => {
          const on = (e.target as HTMLInputElement).checked;
          raw.off = on ? raw.off?.filter((k) => k !== key) : [...(raw.off ?? []), key];
          if (on) state.forgetOff(id);
          void state.changed();
        },
      }),
      h('span', { class: 'name', textContent: copy ? `${labels.get(id)} (${GENERATED_LAYERS[copy.of]})` : (labels.get(id) ?? key) }),
      ...(GENERATED_LAYERS[key] && !copy && !mist && !key.startsWith('arena-')
        ? [button('powiel', () => {
            const n = [1, 2, 3, 4, 5, 6, 7, 8].find((k) => !copies.some((c) => c.key === `copy-${k}`));
            if (!n) return status('Najwyżej 8 kopii.', true);
            raw.copies = [...copies, { key: `copy-${n}`, of: key, x: 60, y: 0, scale: 1, parallax: r.parallax?.[id]?.x ?? 0.3 }];
            selected = `copy-${n}`;
            void state.changed();
          })]
        : []),
      ...(copy ? [button('usuń', () => { raw.copies = copies.filter((c) => c !== copy); void state.changed(); })] : []),
      ...(mist ? [button('usuń', () => { raw.mists = raw.mists?.filter((m) => `mist-${m.n}` !== key); void state.changed(); })] : []),
    ]));
  });
  const out = [note('Od najbliższej do najdalszej. Przeciągnij, żeby zmienić kolejność; haczyk wyłącza warstwę w stylu; „powiel” dodaje tę samą warstwę w drugim miejscu (np. zbocze za skocznią). Mgły dodajesz w karcie „Mgły”.'), list];
  const copy = copies.find((c) => c.key === selected);
  if (copy) {
    const set = (patch: Partial<LayerCopy>): void => { Object.assign(copy, patch); void state.changed(); };
    out.unshift(box(`Kopia: ${GENERATED_LAYERS[copy.of]}`,
      slide('w bok, px', copy.x, -600, 600, 5, (x) => set({ x })),
      slide('w pionie, px', copy.y, -300, 300, 5, (y) => set({ y })),
      slide('wielkość', copy.scale, 0.3, 2, 0.05, (scale) => set({ scale })),
      slide('paralaksa', copy.parallax, 0, 1.4, 0.01, (parallax) => set({ parallax }))));
  }
  if ((selected.startsWith('mountain-') && selected !== 'mountain-lake') || selected.startsWith('near-')) {
    const id = stack.find((x) => x !== JUMPER && keyOf(r, x) === selected) as string | undefined;
    out.unshift(box(`Paralaksa: ${GENERATED_LAYERS[selected]}`,
      note('Mniej = dalej (wolniej się przesuwa). Po zmianie scena buduje się od nowa.'),
      slide('paralaksa', raw.parallax?.[selected] ?? (id ? r.parallax?.[id as never]?.['x'] : undefined) ?? 0.2, 0.04, 0.8, 0.01, (v) => {
        raw.parallax = { ...raw.parallax, [selected]: v };
        state.dirty = true;
        state.read();
        void state.build();
      }),
      button('domyślna', () => { delete raw.parallax?.[selected]; state.dirty = true; state.read(); void state.build(); })));
  }
  out.push(button('Przywróć kolejność z pliku stylu', () => { applyStyleLayers(r, state.style.layers); void state.finish(); }));
  return out;
}

// ---- palette ----
const RAMP_NAMES: Record<string, string> = {
  sky: 'niebo', snow: 'śnieg', rock: 'granit', rock2: 'skała ciepła', forest: 'las', forest2: 'las drugi', grass: 'trawa', water: 'woda', wood: 'drewno',
  roof: 'dachy', wall: 'ściany', accent: 'akcenty', concrete: 'beton', steel: 'stal', matting: 'igelit', scree: 'piargi', alpine: 'hale', dwarf: 'kosodrzewina',
  conifer: 'regiel górny', broadleaf: 'regiel dolny', field: 'pogórze', firn: 'wieczny śnieg', dolomite: 'dolomit', volcanic: 'wulkaniczna',
};
let paletteSeason: 'winter' | 'summer' = 'winter';

export function palettePanel({ state, panel }: PanelCtx): HTMLElement[] {
  const ramps = state.palette?.ramps ?? state.style.palette;
  const recipe = state.model!.cfg.vector!;
  const count = Object.values(ramps).reduce((n, r) => n + r.length, 0);
  // the game's own recolouring of a drawing: what each colour becomes at another time of day
  const recoloured = (colours: string[], weather: (typeof WEATHERS)[number]['id']): string[] => {
    const light = state.light.lighting(recipe, styleId(paletteSeason, weather));
    const text = recolourFile(recipe, light, 'palette.svg', colours.map((c) => `<path fill="${c}"/>`).join(''));
    return [...text.matchAll(/fill="(#[0-9a-fA-F]{6})"/g)].map((m) => m[1]!);
  };
  const strip = (colours: string[], label: string): HTMLElement =>
    h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px' } }, [
      h('span', { class: 'note', textContent: label, style: { width: '70px', flex: 'none' } }),
      ...colours.map((c) => h('span', { title: c, style: { background: c, flex: '1', height: '12px' } })),
    ]);
  const season = choose(SEASONS.map((s) => [s.id, s.label] as const), paletteSeason, (v) => { paletteSeason = v as typeof paletteSeason; panel(); });
  return [
    note(`${state.palette ? `Paleta „${state.palette.name ?? state.palette.id}”` : 'Paleta stylu'}: ${count} kolorów. Górny rząd to dzień, kliknij kolor, żeby go zmienić; niżej to samo przeliczone na inne pory. Po zmianach „Zbuduj od nowa” i „Zapisz styl”.`),
    h('div', { class: 'row' }, ['przeliczenie dla pory roku', season]),
    ...Object.entries(ramps).map(([name, ramp]) => box(`${RAMP_NAMES[name] ?? name} (${ramp.length})`,
      h('div', { style: { display: 'flex', gap: '2px', marginLeft: '76px' } }, ramp.map((c, i) => h('input', {
        type: 'color', value: c, title: `${name}.${i} ${c}`, disabled: !state.palette,
        style: { flex: '1', minWidth: '0', height: '24px', padding: '0', border: '0' },
        onchange: (e: Event) => {
          ramp[i] = (e.target as HTMLInputElement).value;
          state.paletteDirty = true;
          void state.changed();
        },
      }))),
      ...WEATHERS.filter((w) => w.id !== 'day').map((w) => strip(recoloured(ramp, w.id), w.label)))),
  ];
}

// ---- variants ----
let salt = 0;

export function randomButton({ state, panel }: PanelCtx): HTMLElement {
  return button('Losuj kombinację wariantów', () => {
    const pick = chooseVariants(state.raw.variants, state.seed(), {}, ++salt);
    state.drafts = {};
    void state.show('look', pick.look).then(() => { state.choice = pick; return state.build(); }).then(panel);
  });
}

/** the approved variants of one kind; `shown` is called when one of them is put into the preview */
export function variantsPanel({ state, panel }: PanelCtx, only: VariantKind, shown: () => void = () => undefined): HTMLElement[] {
  const raw = state.raw;
  const out: HTMLElement[] = [];
  for (const { id: kind, label } of VARIANT_KINDS.filter((k) => k.id === only)) {
    const list = raw.variants?.[kind] ?? [];
    const cards = list.map((v) => h('div', { class: `card${state.choice[kind] === v.id ? ' on' : ''}` }, [
      ...(v.thumb ? [h('img', { src: v.thumb, alt: v.name })] : []),
      h('input', { value: v.name, onchange: (e: Event) => { v.name = (e.target as HTMLInputElement).value; state.dirty = true; } }),
      h('div', { class: 'row' }, [
        button('pokaż', () => { shown(); void state.show(kind, v.id).then(panel); }),
        button('usuń', () => {
          if (!window.confirm(`Usunąć wariant „${v.name}” ze stylu?`)) return;
          raw.variants![kind] = list.filter((x) => x !== v);
          if (state.choice[kind] === v.id) delete state.choice[kind];
          void state.changed().then(panel);
        }),
      ]),
    ]));
    out.push(box(`Zatwierdzone: ${label} (${list.length})`,
      list.length ? h('div', { class: 'cards' }, cards) : note('Brak: widać układ startowy stylu.'),
      ...(state.choice[kind] ? [button('pokaż układ startowy', () => void state.show(kind, undefined).then(panel))] : [])));
  }
  return out;
}

// ---- sprites ----
let own: string[] | null = null;

export function spritesPanel(ctx: PanelCtx): HTMLElement[] {
  const { state, status, panel } = ctx;
  const raw = state.raw;
  const look = state.model!.cfg.vector!.poly!;
  const BASE = import.meta.env.BASE_URL;
  if (!own) {
    own = [];
    void fetch(`${BASE}__pack/sprites`).then((r) => r.json()).then((list: string[]) => { own = list; panel(); }).catch(() => undefined);
  }
  const used = (id: string): boolean => raw.sprites?.includes(id) ?? false;
  const toggle = (id: string, on: boolean): void => {
    raw.sprites = on ? [...(raw.sprites ?? []), id] : raw.sprites?.filter((x) => x !== id);
    state.dirty = true;
    state.read();
    panel();
  };
  const places = state.arenaPlaces();
  const setPlaces = (next: ArenaPlace[]): void => void state.setArena(next).then(panel);
  // the zone behind the hill, then every other drawn layer of the test hill, back to front
  const recipe = state.model!.cfg.vector!;
  const layers: [string, string][] = [['back', 'za skocznią: tło'], ['stands', 'za skocznią: trybuny'],
    ...layerStack(recipe).filter((id) => id !== 'jumper')
      .map((id): [string, string] => [keyOf(recipe, id as never), layerInfo(recipe, id as never).label])
      .filter(([key]) => !/^(arena-|mist-|sky$|hill$)/.test(key))];
  const add = (p: Partial<ArenaPlace>): void =>
    setPlaces([...places, { layer: 'back', kind: 'house', shape: 0, variant: 0, at: 0.5, scale: 0.7, ...p } as ArenaPlace]);
  const card = (id: string, label: string, src: string, place: Partial<ArenaPlace>): HTMLElement =>
    h('div', { class: `card${used(id) ? ' on' : ''}` }, [
      h('img', { src, alt: label, title: label }),
      h('label', { class: 'note' }, [h('input', { type: 'checkbox', checked: used(id), onchange: (e: Event) => toggle(id, (e.target as HTMLInputElement).checked) }), ` ${label}`]),
      button('+ dodaj', () => add(place)),
    ]);

  const out: HTMLElement[] = [note('Haczyk = sprite należy do stylu. Dla choinek i kamieni generatory zboczy i gór używają tylko zaznaczonych kształtów (nic nie zaznaczone = wszystkie); po zmianie „Zbuduj od nowa”.')];
  out.push(note('Sprite można przeciągnąć myszką w podglądzie po prawej. Wygenerowane rysunki zapisują się w public/assets/sprites: podmień tam plik (ta sama nazwa), a gra pokaże nowy.'));
  out.push(box('Sprite\'y w tym stylu',
    ...places.map((p, i) => {
      const set = (patch: Partial<ArenaPlace>): void => setPlaces(places.map((x, j) => (j === i ? { ...x, ...patch } : x)));
      const kind = arenaKinds().find((k) => k.id === p.kind);
      const name = p.file ?? `${kind?.label ?? p.kind}: ${kind?.shapes[p.shape] ?? p.shape + 1}`;
      return h('div', { class: 'box' }, [
        h('div', { class: 'row' }, [h('b', { textContent: name }), choose(layers, p.layer, (v) => set({ layer: v, ...(inZone(v) === inZone(p.layer) ? {} : inZone(v) ? { at: 0.5, lift: 0 } : { at: 0.5, lift: 0.7 }) })), button('usuń', () => setPlaces(places.filter((_, j) => j !== i)))]),
        inZone(p.layer) ? slide('K → koniec', p.at, -0.6, 1.2, 0.01, (at) => set({ at })) : slide('w poziomie', p.at, 0, 1, 0.005, (at) => set({ at })),
        slide('wielkość', p.scale, 0.2, 2, 0.05, (scale) => set({ scale })),
        inZone(p.layer) ? slide('nad ziemią', p.lift ?? 0, -0.5, 2, 0.05, (lift) => set({ lift })) : slide('w pionie', p.lift ?? 0.7, 0, 1.2, 0.005, (lift) => set({ lift })),
      ]);
    }),
    button('Zatwierdź ten układ jako wariant', () => {
      const v = addVariant(state, 'arena', places, ctx.thumbnail());
      state.choice.arena = v.id;
      void state.changed().then(() => status(`Zatwierdzono „${v.name}”.`));
    }, { class: 'primary' })));

  const file = h('input', {
    type: 'file', accept: '.svg',
    onchange: async () => {
      const f = file.files?.[0];
      if (!f) return;
      const name = `${f.name.replace(/\.svg$/i, '').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.svg`;
      const r = await fetch(`${BASE}__pack/sprites?name=${name}`, { method: 'POST', body: await f.text() });
      if (!r.ok) return status('Nie zapisano sprite’a.', true);
      own = null;
      panel();
    },
  });
  out.push(box('Pliki sprite\'ów (public/assets/sprites)', note('SVG np. z Inkscape; kolory bierz z palety stylu.'), file,
    h('div', { class: 'sprites' }, (own ?? []).filter((name) => !/-(summer|front)\.svg$/.test(name)).map((name) => card(`file:${name}`, name.replace(/\.svg$/, ''), `${BASE}${SPRITE_DIR}${name}`, { file: name, kind: 'file', scale: 1 })))));

  for (const kind of arenaKinds()) {
    out.push(box(kind.label, h('div', { class: 'sprites' }, kind.shapes.map((label, shape) => {
      const made = makeArenaSprite({ kind: kind.id, shape, variant: 0 }, look);
      return card(`${kind.id}:${shape}`, label, thumb(made.winter.svg), { kind: kind.id, shape });
    }))));
  }
  return out;
}

// ---- fog ----
/** the haze of the farthest plan at strength 1 */
const HAZE_FAR = 0.42;

export function fogPanel({ state }: PanelCtx): HTMLElement[] {
  const raw = state.raw;
  const out: HTMLElement[] = [note('Mgła leży w trzech stałych miejscach między warstwami. Gęstość 0 = nie ma jej.')];
  for (const slot of MIST_SLOTS) {
    const mist = raw.mists?.find((m) => m.n === slot.n);
    const set = (patch: Partial<Mist>): void => {
      const next: Mist = { ...newMist(slot.n), y: slot.y, height: slot.height, parallax: slot.parallax, opacity: 0, ...mist, ...patch };
      const others = (raw.mists ?? []).filter((m) => m.n !== slot.n);
      raw.mists = next.opacity > 0 ? [...others, next].sort((a, b) => a.n - b.n) : others;
      if (next.opacity > 0) raw.layers = withMist(raw.layers ?? [], slot);
      void state.changed();
    };
    out.push(box(`Mgła ${slot.n}: ${slot.label}`,
      slide('gęstość', mist?.opacity ?? 0, 0, 1, 0.01, (opacity) => set({ opacity })),
      slide('wysokość (w dół)', mist?.y ?? slot.y, -0.3, 0.6, 0.01, (y) => set({ y })),
      slide('grubość', mist?.height ?? slot.height, 0.03, 0.5, 0.01, (height) => set({ height }))));
  }
  const plans = raw.fog?.plans ?? {};
  const base = plans.far?.haze ? plans.far.haze / HAZE_FAR : 1;
  out.push(box('Zamglenie oddalenia (dalej = jaśniej)',
    slide('siła', base, 0.2, 1.8, 0.05, (strength) => {
      for (const plan of Object.values(plans)) {
        const k0 = base || 1;
        Object.assign(plan, { haze: Math.min(0.8, ((plan.haze ?? 0) / k0) * strength), mist: Math.min(0.8, ((plan.mist ?? 0) / k0) * strength) });
      }
      state.dirty = true;
      state.read();
    }),
    note('Góry malują się od nowa dopiero po przycisku.'),
    button('Zbuduj od nowa', () => void state.build())));
  return out;
}

// ---- the run-out boards ----
export function bandsPanel({ state, panel }: PanelCtx): HTMLElement[] {
  const raw = state.raw;
  const list: BandField[] = (raw.bands ?? DEFAULT_BANDS).map((f) => ({ ...f }));
  const put = (next: BandField[]): void => {
    if (next.length) raw.bands = next;
    else delete raw.bands;
    void state.changed().then(panel);
  };
  const change = (i: number, patch: Partial<BandField>): void => put(list.map((f, k) => (k === i ? { ...f, ...patch } : f)));
  const swap = (i: number, k: number): void => {
    const next = [...list];
    [next[i], next[k]] = [next[k]!, next[i]!];
    put(next);
  };
  const out: HTMLElement[] = [note('Pola idą po kolei od progu i powtarzają się do końca wybiegu.')];
  list.forEach((f, i) => {
    const writes = f.art === 'title' || f.art === 'text';
    const own = h('input', { type: 'text', value: f.text ?? '', maxLength: BAND_LIMITS.text, onchange: () => change(i, { text: own.value.trim() || undefined }) });
    out.push(box(`Pole ${i + 1}`,
      h('div', { class: 'row' }, [
        h('span', { style: { width: '16px', height: '16px', display: 'inline-block', background: BAND_PAINTS.find((p) => p.id === f.paint)!.paint, border: '1px solid #ffffff55' } }),
        choose(BAND_PAINTS.map((p) => [p.id, p.label] as const), f.paint, (v) => change(i, { paint: v as BandField['paint'] })),
        choose(BAND_ARTS.map((a) => [a.id, a.label] as const), f.art, (v) => change(i, { art: v as BandField['art'] })),
        choose([['', 'zwykła'], ['1', 'długa']], f.long ? '1' : '', (v) => change(i, { long: v ? true : undefined })),
      ]),
      ...(writes ? [h('div', { class: 'row' }, [h('span', { class: 'name', textContent: 'napis' }), choose(BAND_SOURCES.map((s) => [s.id, s.label] as const), f.source ?? 'hill', (v) => change(i, { source: v === 'hill' ? undefined : (v as BandField['source']) })), ...(f.source === 'own' ? [own] : [])])] : []),
      h('div', { class: 'row' }, [
        ...(i > 0 ? [button('↑ wcześniej', () => swap(i, i - 1))] : []),
        ...(i < list.length - 1 ? [button('↓ dalej', () => swap(i, i + 1))] : []),
        button('usuń', () => put(list.filter((_f, k) => k !== i))),
      ])));
  });
  if (list.length < BAND_LIMITS.fields) out.push(button('+ pole', () => put([...list, { paint: 'white', art: 'sjw' }])));
  if (raw.bands) out.push(button('układ domyślny', () => put([])));
  return out;
}

// ---- what stands on the jump ----
/** the jump's things as the test hill has them now; a change makes them the style's */
export function standingPanel({ state, panel }: PanelCtx): HTMLElement[] {
  const r = state.model!.cfg.vector!;
  const now = (): StyleJump => state.raw.jump ?? {
    inrunTop: r.inrunTop, inrunSupports: r.inrunSupports, inrunToEdge: r.inrunToEdge, lamps: r.lamps, rails: r.rails, railLooks: r.railLooks,
    boards: r.boards, boardStyle: r.boardStyle, marks: r.marks, markNumbers: r.markNumbers, zoneStyle: r.zoneStyle,
  };
  const set = (patch: Partial<StyleJump>): void => {
    state.raw.jump = JSON.parse(JSON.stringify({ ...now(), ...patch })) as StyleJump;
    void state.changed().then(panel);
  };
  const j = now();
  const row = (label: string, list: readonly (readonly [string, string])[], value: string, on: (v: string) => void): HTMLElement =>
    h('div', { class: 'row' }, [h('span', { class: 'name', textContent: label }), choose(list, value, on)]);
  const yesNo = [['1', 'tak'], ['', 'nie']] as const;
  const rails = RAIL_KINDS.map((k) => [k.id, k.label] as const);
  return [
    box('Najazd',
      row('na górze', INRUN_TOPS.map((t) => [t.id, t.label] as const), j.inrunTop ?? 'tower', (v) => set({ inrunTop: v as InrunTop })),
      row('podpory', yesNo, j.inrunSupports === false ? '' : '1', (v) => set({ inrunSupports: !!v })),
      row('za lewą krawędź', yesNo, j.inrunToEdge ? '1' : '', (v) => set({ inrunToEdge: !!v })),
      row('lampy', yesNo, j.lamps === false ? '' : '1', (v) => set({ lamps: !!v })),
      row('barierka', rails, j.rails?.inrun ?? 'metal', (v) => set({ rails: { ...j.rails, inrun: v as RailKind } }))),
    box('Zeskok',
      row('barierka', rails, j.rails?.landing ?? 'metal', (v) => set({ rails: { ...j.rails, landing: v as RailKind } })),
      row('tabliczki', yesNo, j.boards === false ? '' : '1', (v) => set({ boards: !!v })),
      row('rodzaj tabliczek', BOARD_STYLES.map((s) => [s.id, s.label] as const), j.boardStyle ?? 'post', (v) => set({ boardStyle: v as BoardStyle })),
      row('linie na śniegu', [['', 'brak'], ...MARK_STYLES.map((s) => [s.id, s.label] as const)], j.marks ?? '', (v) => set({ marks: (v || undefined) as MarkStyle | undefined }))),
  ];
}

/** the floodlights' beams and the shade behind the flight path */
export function beamPanel({ state, panel }: PanelCtx): HTMLElement[] {
  const beam = state.raw.beam ?? { strength: 0.7, spread: 3.2 };
  const set = (patch: Partial<typeof beam>): void => {
    state.raw.beam = { ...beam, ...patch };
    void state.changed().then(panel);
  };
  return [box('Snopy reflektorów (zmierzch i noc)',
    slide('jasność', beam.strength, 0, 1, 0.05, (strength) => set({ strength })),
    slide('szerokość u dołu', beam.spread, 1, 8, 0.2, (spread) => set({ spread }))),
  box('Czytelność skoczka',
    slide('przygaszenie tła', state.raw.veil ?? 0, 0, 1, 0.05, (v) => { state.raw.veil = v || undefined; void state.changed().then(panel); }),
    note('Miękki cień za torem lotu. 0 = bez cienia. Sprawdź w karcie „Wydajność” testem kontrastu.'))];
}

// ---- the spectators ----
export function crowdPanel({ state, panel }: PanelCtx): HTMLElement[] {
  const c = state.raw.crowd ?? {};
  const set = (patch: StyleCrowd): void => {
    state.raw.crowd = { ...c, ...patch };
    void state.changed().then(panel);
  };
  const now = c.attendance ?? normalizeAttendance(state.model!.cfg.attendance);
  return [
    note('Kibice na trybunach tego stylu. Skocznia dostaje je przy budowie sceny.'),
    box('Trybuny',
      h('div', { class: 'row' }, [h('span', { class: 'name', textContent: 'ilu' }), choose(ATTENDANCES.map(([v, l]) => [v, l] as const), now, (v) => set({ attendance: v as StyleCrowd['attendance'] }))]),
      h('div', { class: 'row' }, [h('span', { class: 'name', textContent: 'w czasie skoku' }), choose(DURING_KINDS.map((k) => [k.id, k.label] as const), c.during ?? 'none', (v) => set({ during: v as StyleCrowd['during'] }))]),
      h('div', { class: 'row' }, [h('span', { class: 'name', textContent: 'po lądowaniu' }), choose([['1', 'reagują'], ['', 'stoją']], c.react === false ? '' : '1', (v) => set({ react: !!v }))]),
      slide('zajęte przy „mało”', c.few ?? 0.35, 0.05, 1, 0.05, (few) => set({ few })),
      slide('zajęte przy „pełne”', c.full ?? 1, 0.05, 1, 0.05, (full) => set({ full }))),
  ];
}

// ---- the jump ----
const TONE_RAMPS = ['concrete', 'steel', 'wood', 'rock', 'wall', 'roof', 'accent'];

export function jumpPanel(ctx: PanelCtx): HTMLElement[] {
  const { state, status, panel } = ctx;
  const ramps: Record<string, string[]> = { ...state.style.palette, ...state.style.full };
  const look = state.look;
  const apply = (): void => {
    delete state.choice.look;
    void state.finish();
  };
  const out: HTMLElement[] = [note('Kolor i faktura każdej części skoczni, tylko z palety stylu. Dobre zestawienie zatwierdź jako wariant.')];
  for (const part of SUB_PARTS) {
    out.push(box(part.label,
      h('div', { class: 'row' }, [h('span', { class: 'name', textContent: 'faktura' }), choose([['', 'gładka'], ...TEXTURES.map((t) => [t.id, t.label] as const)], look.textures?.[part.id] ?? '', (v) => {
        look.textures = { ...look.textures, [part.id]: (v || undefined) as TextureId | undefined };
        apply();
      })]),
      h('div', { class: 'row' }, [
        button('kolor domyślny', () => { delete look.colours?.[part.id]; apply(); }),
        ...TONE_RAMPS.filter((n) => ramps[n]).flatMap((n) => ramps[n]!.map((c, i) => h('button', {
          class: `swatch${look.colours?.[part.id] === `${n}.${i}` ? ' on' : ''}`,
          title: `${n}.${i} ${c}`,
          style: { background: c },
          onclick: () => { look.colours = { ...look.colours, [part.id]: `${n}.${i}` }; apply(); },
        }))),
      ])));
  }
  out.push(button('Zatwierdź jako wariant skoczni', () => {
    const v = addVariant(state, 'look', look, ctx.thumbnail());
    state.choice.look = v.id;
    void state.changed().then(() => { status(`Zatwierdzono „${v.name}”.`); panel(); });
  }, { class: 'primary' }));
  return out;
}
