// SPDX-License-Identifier: GPL-3.0-or-later
// The panel of the tab "Za skocznią": the look of the generator's sprites in this hill, the layers of the zone, the library
// of the sprite kit (generatory_pasm/) and the sprite picked in the preview. Placing (drag, scale) is the preview's job
// (layersTab.ts in the mode 'arena'); drawing stays in the generator's scripts.
import { addArenaLayer, arenaStart } from '../vector/arena';
import { arenaLayers, crowdOf, isLightLayer, layerInfo, lightsLayerOf, removeCustomLayer } from '../vector/layerModel';
import { DEFAULT_POLY, MAX_SPRITES, normalizePoly, spritesOf, type PolyLook, type Sprite, type SpriteGen, type VectorRecipe } from '../vector/recipe';
import type { VecLayerId } from '../vector/types';
import { field, h, numInput, selectOf } from './dom';
import { polyPalettes, arenaKinds, arenaStem, makeArenaSprite, thumb, type ArenaSprite } from './polyLibrary';

export interface ArenaCtx {
  r: VectorRecipe;
  hill: string;
  selected: VecLayerId;
  sprite: number | null;
  select: (id: VecLayerId) => void;
  pick: (id: number | null) => void;
  edit: (change: (r: VectorRecipe) => void) => void;
  /** `overwrite`: also a shared sprite that is already on disk */
  upload: (name: string, text: string, overwrite?: boolean) => Promise<boolean>;
  /** the native size of an uploaded file */
  size: (file: string) => { w: number; h: number } | undefined;
  preview: (file: string) => string;
  /** the middle of what the preview shows, in px of a layer */
  centre: (id: VecLayerId) => { x: number; y: number };
  status: (text: string, level?: 'ok' | 'warn' | 'bad') => void;
}

/** what the library shows: a kind, a variant (the seed of the drawing) */
export interface LibraryUi {
  kind: string;
  variant: number;
}
export const newLibraryUi = (): LibraryUi => ({ kind: 'grandstand', variant: 0 });

export const lookOf = (r: VectorRecipe): PolyLook => normalizePoly(r.poly) ?? { ...DEFAULT_POLY };

/** a sprite of the kit drawn smaller on a far layer: the size at which it goes in */
const insertScale = (parallax: number): number => (parallax < 1 ? 0.4 : 0.6);

const thumbs = new Map<string, string>();
function thumbOf(gen: SpriteGen, look: PolyLook): string {
  const key = JSON.stringify([gen, look]);
  let t = thumbs.get(key);
  if (!t) {
    t = thumb(makeArenaSprite(gen, look).winter.svg);
    if (thumbs.size > 400) thumbs.clear();
    thumbs.set(key, t);
  }
  return t;
}

/** uploads the files of a sprite of the kit; null when the server took none */
export async function uploadKit(ctx: ArenaCtx, gen: SpriteGen, look: PolyLook, overwrite = false): Promise<{ made: ArenaSprite; file: string; summer: string; front?: string } | null> {
  const { winter, summer } = makeArenaSprite(gen, look);
  const stem = arenaStem(gen, look);
  const file = `${stem}.svg`;
  const summerFile = `${stem}-summer.svg`;
  if (!(await ctx.upload(file, winter.svg, overwrite)) || !(await ctx.upload(summerFile, summer.svg, overwrite))) return null;
  const front = winter.front ? `${stem}-front.svg` : undefined;
  if (front && !(await ctx.upload(front, winter.front!, overwrite))) return null;
  return { made: winter, file, summer: summerFile, ...(front ? { front } : {}) };
}

/** the fields of a sprite that come from the kit */
export const kitFields = (gen: SpriteGen, up: NonNullable<Awaited<ReturnType<typeof uploadKit>>>): Pick<Sprite, 'file' | 'gen' | 'alt' | 'seats' | 'front' | 'lamps'> => ({
  file: up.file,
  gen,
  alt: [{ season: 'summer', file: up.summer }],
  ...(up.made.seats ? { seats: up.made.seats } : {}),
  ...(up.front ? { front: up.front } : {}),
  ...(up.made.lamps ? { lamps: up.made.lamps } : {}),
});

/** puts a sprite of the kit on the chosen layer, in the middle of the preview, standing on that point */
async function insert(ctx: ArenaCtx, gen: SpriteGen): Promise<void> {
  const look = lookOf(ctx.r);
  const up = await uploadKit(ctx, gen, look);
  if (!up) return;
  const L = layerInfo(ctx.r, ctx.selected);
  const k = insertScale(L.parallax);
  const w = up.made.w * k;
  const hh = up.made.h * k;
  const c = ctx.centre(ctx.selected);
  const layer = ctx.selected;
  ctx.edit((x) => {
    const id = Math.max(-1, ...(x.sprites ?? []).map((s) => s.id)) + 1;
    x.sprites = [...(x.sprites ?? []), { id, layer, x: Math.round(c.x - w / 2), y: Math.round(c.y - hh), w, h: hh, ...kitFields(gen, up) }];
    ctx.pick(id);
  });
}

/** draws a sprite of the kit again (another look or variant): it keeps the point it stands on and its scale */
async function redraw(ctx: ArenaCtx, s: Sprite, gen: SpriteGen, look: PolyLook, overwrite = false): Promise<Sprite | null> {
  const up = await uploadKit(ctx, gen, look, overwrite);
  if (!up) return null;
  const old = ctx.size(s.file);
  const k = old ? s.w / old.w : s.w / up.made.w;
  const w = up.made.w * k;
  const hh = up.made.h * k;
  const { seats: _s, front: _f, lamps: _l, ...rest } = s;
  return { ...rest, x: Math.round(s.x + s.w / 2 - w / 2), y: Math.round(s.y + s.h - hh), w, h: hh, ...kitFields(gen, up) };
}

async function redrawAll(ctx: ArenaCtx, look: PolyLook): Promise<void> {
  const mine = (ctx.r.sprites ?? []).filter((s) => s.gen);
  if (!window.confirm('Narysować sprite\'y od nowa? Pliki w public/assets/sprites zostaną nadpisane, także te, które sam podmieniłeś.')) return;
  const done = new Map<number, Sprite>();
  for (const s of mine) {
    const next = await redraw(ctx, s, s.gen!, look, true);
    if (next) done.set(s.id, next);
  }
  ctx.edit((x) => { x.sprites = x.sprites?.map((s) => done.get(s.id) ?? s); });
  ctx.status(`przerysowano ${done.size} z ${mine.length} sprite'ów`, done.size === mine.length ? 'ok' : 'warn');
}

function lookBox(ctx: ArenaCtx): HTMLElement {
  const look = lookOf(ctx.r);
  const set = (patch: Partial<PolyLook>): void => ctx.edit((x) => { x.poly = { ...look, ...patch }; });
  return h('div', { class: 'box' }, [
    h('b', { textContent: 'Wygląd sprite\'ów skoczni' }),
    field('paleta zimą', selectOf(polyPalettes(look.palette).map((p) => [p.id, p.label]), look.palette, (v) => set({ palette: v })), h('span', { class: 'note', textContent: 'latem „Lato” albo letnia paleta stylu' })),
    field('światło, °', numInput(look.light, (v) => set({ light: Math.round(v) }), { step: 5, min: 0, max: 360 })),
    field('ziarno', numInput(look.seed, (v) => set({ seed: Math.max(0, Math.round(v)) }), { step: 1, min: 0, width: 90 })),
    field('śnieg', numInput(look.snow, (v) => set({ snow: Math.max(0, Math.min(1, v)) }), { step: 0.05, min: 0, max: 1 })),
    h('div', { class: 'row' }, [h('button', { textContent: 'przerysuj wszystkie sprite\'y', title: 'po zmianie wyglądu albo po poprawkach w generatorze sprite\'ów (generatory_pasm/)', onclick: () => void redrawAll(ctx, look) })]),
    h('div', { class: 'note', textContent: 'Zmiana wyglądu działa na nowo wstawiane sprite\'y; już ułożone zmienia „przerysuj wszystkie”. Poprawki rysunków z generatora V2 (localStorage tej przeglądarki) też są brane.' }),
  ]);
}

function layersBox(ctx: ArenaCtx): HTMLElement {
  const { r } = ctx;
  const ids = arenaLayers(r).slice().reverse();
  if (!ids.length) {
    return h('div', { class: 'box important' }, [
      h('b', { textContent: 'Warstwy strefy' }),
      h('div', { class: 'note', textContent: 'Strefa nie ma jeszcze warstw. Układ startowy dodaje: miasteczko (za zboczami, paralaksa 0,55), tył (reflektory, telebim, maszty) z warstwą świateł, trybuny i kibiców na nich, a wyłącza wbudowany „Teren za skocznią”.' }),
      h('div', { class: 'row' }, [h('button', { textContent: 'układ startowy', onclick: () => ctx.edit((x) => { const id = arenaStart(x); if (id) ctx.select(id); }) })]),
    ]);
  }
  const L = layerInfo(r, ctx.selected);
  const own = r.extra?.find((l) => l.id === ctx.selected);
  const light = isLightLayer(r, ctx.selected);
  const crowd = crowdOf(r, ctx.selected);
  const rows = ids.map((id) => {
    const I = layerInfo(r, id);
    const n = spritesOf(r, id).length;
    const note = [I.light ? 'światła' : '', crowdOf(r, id) ? 'kibice' : '', n ? `sprite'y ${n}` : '', I.light || crowdOf(r, id) ? '' : `paralaksa ${I.parallax}`].filter(Boolean).join(' · ');
    return h('div', { class: `layerRow${id === ctx.selected ? ' on' : ''}` }, [
      h('input', { type: 'checkbox', title: 'widoczna', checked: r.layers?.[id] !== false, onchange: (e: Event) => ctx.edit((x) => {
        const layers = { ...x.layers };
        if ((e.target as HTMLInputElement).checked) delete layers[id];
        else layers[id] = false;
        x.layers = layers;
      }) }),
      h('button', { class: 'name', textContent: I.label, onclick: () => ctx.select(id) }),
      h('span', { class: 'note', textContent: note }),
    ]);
  });
  const name = h('input', { type: 'text', value: L.label, style: { width: '200px' } });
  name.addEventListener('change', () => ctx.edit((x) => { x.extra = x.extra!.map((l) => (l.id === ctx.selected ? { ...l, label: name.value } : l)); }));
  const put = (px: number, py: number): void => ctx.edit((x) => { x.parallax = { ...x.parallax, [ctx.selected]: { x: px, y: py } }; });
  const plain = !light && !crowd;
  return h('div', { class: 'box' }, [
    h('b', { textContent: 'Warstwy strefy (u góry najbliżej widza)' }),
    h('div', { class: 'layerList' }, rows),
    h('div', { class: 'row' }, [
      h('button', { textContent: '+ warstwa', title: 'tuż przed zaznaczoną', onclick: () => ctx.edit((x) => ctx.select(addArenaLayer(x, `Za skocznią: warstwa ${arenaLayers(x).length + 1}`, ctx.selected))) }),
      ...(plain && !lightsLayerOf(r, ctx.selected) ? [h('button', { textContent: '+ światła tej warstwy', title: 'warstwa, w której świecą lampy reflektorów z zaznaczonej warstwy (zmierzch i noc)', onclick: () => ctx.edit((x) => { addArenaLayer(x, `${L.label}: światła`, ctx.selected, true); }) })] : []),
    ]),
    ...(own?.zone === 'arena' ? [field('nazwa', name, h('button', { textContent: 'usuń warstwę', title: 'pliki SVG zostają na dysku', onclick: () => ctx.edit((x) => { removeCustomLayer(x, ctx.selected); ctx.select(arenaLayers(x)[0] ?? 'clouds'); }) }))] : []),
    ...(plain ? [
      field('paralaksa X, Y', numInput(L.parallax, (v) => put(v, L.parallaxY), { step: 0.01, min: 0, max: 2 }), numInput(L.parallaxY, (v) => put(L.parallax, v), { step: 0.01, min: 0, max: 2 })),
      h('div', { class: 'note', textContent: '1 = rusza się ze skocznią; mniej = dalej. Kolejność warstw zmienisz w „9 · Inne warstwy”.' }),
    ] : []),
    ...(light ? [h('div', { class: 'note', textContent: own?.lightsFor ? `Świecą tu lampy reflektorów z warstwy „${layerInfo(r, own.lightsFor).label}” (zmierzch, noc). Ma jej paralaksę.` : 'Warstwa świateł.' })] : []),
  ]);
}

function libraryBox(ctx: ArenaCtx, ui: LibraryUi, rerender: () => void): HTMLElement {
  const kinds = arenaKinds();
  const kind = kinds.find((k) => k.id === ui.kind) ?? kinds[0]!;
  const look = lookOf(ctx.r);
  const usable = !crowdOf(ctx.r, ctx.selected) && !isLightLayer(ctx.r, ctx.selected) && (ctx.r.sprites?.length ?? 0) < MAX_SPRITES;
  const tiles = kind.shapes.map((label, shape) => {
    const gen = { kind: kind.id, shape, variant: ui.variant };
    return h('button', { title: `${kind.label}: ${label} — wstaw na zaznaczoną warstwę`, disabled: !usable, style: { display: 'flex', flexDirection: 'column', alignItems: 'center', width: '92px', padding: '2px' }, onclick: () => void insert(ctx, gen) }, [
      h('img', { src: thumbOf(gen, look), style: { width: '86px', height: '56px', objectFit: 'contain', background: '#2a3142' } }),
      h('span', { class: 'note', textContent: label, style: { fontSize: '11px' } }),
    ]);
  });
  return h('div', { class: 'box' }, [
    h('b', { textContent: 'Biblioteka sprite\'ów' }),
    field('rodzaj', selectOf(kinds.map((k) => [k.id, `${k.label}${k.built ? '' : ' (przyroda)'}`]), kind.id, (v) => { ui.kind = v; rerender(); }),
      h('label', { textContent: 'wariant', style: { width: 'auto' } }), numInput(ui.variant + 1, (v) => { ui.variant = Math.max(0, Math.round(v) - 1); rerender(); }, { step: 1, min: 1, width: 50 })),
    h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '4px' } }, tiles),
    h('div', { class: 'note', textContent: usable ? `Klik wstawia sprite na „${layerInfo(ctx.r, ctx.selected).label}”, w środek podglądu. Pliki (zima, lato, barierka trybuny) zapisują się same.` : 'Zaznacz warstwę strefy z obrazkami (nie światła ani kibiców).' }),
  ]);
}

function spriteBox(ctx: ArenaCtx): HTMLElement {
  const list = spritesOf(ctx.r, ctx.selected);
  const picked = list.find((s) => s.id === ctx.sprite);
  const put = (patch: Partial<Sprite>): void => ctx.edit((x) => { x.sprites = x.sprites?.map((s) => (s.id === picked?.id ? { ...s, ...patch } : s)); });
  const move = (by: 1 | -1): void => ctx.edit((x) => {
    const all = [...(x.sprites ?? [])];
    const i = all.findIndex((s) => s.id === picked?.id);
    const same = all.map((s, k) => [s, k] as const).filter(([s]) => s.layer === all[i]?.layer).map(([, k]) => k);
    const to = same[same.indexOf(i) + by];
    if (i < 0 || to === undefined) return;
    [all[i], all[to]] = [all[to]!, all[i]!];
    x.sprites = all;
  });
  const rows = list.map((s) => h('div', { class: `layerRow${s.id === ctx.sprite ? ' on' : ''}` }, [
    h('img', { src: ctx.preview(s.file), style: { height: '26px', width: '44px', objectFit: 'contain', background: '#2a3142' } }),
    h('button', { class: 'name', textContent: s.gen ? `${arenaKinds().find((k) => k.id === s.gen!.kind)?.label ?? s.gen.kind} ${s.gen.shape + 1}.${s.gen.variant + 1}` : s.file.replace(/\.svg$/i, ''), onclick: () => ctx.pick(s.id) }),
  ]));
  const native = picked ? ctx.size(picked.file) : undefined;
  return h('div', { class: 'box' }, [
    h('b', { textContent: `Sprite'y na warstwie (${list.length}; ostatni na wierzchu)` }),
    h('div', { class: 'layerList', style: { maxHeight: '180px', overflow: 'auto' } }, rows),
    ...(picked ? [
      field('położenie x, y', numInput(Math.round(picked.x), (v) => put({ x: v }), { step: 1 }), numInput(Math.round(picked.y), (v) => put({ y: v }), { step: 1 })),
      ...(native ? [field('skala, %', numInput(Math.round((picked.w / native.w) * 100), (v) => {
        const w = Math.max(1, (native.w * v) / 100);
        const hh = (w * picked.h) / picked.w;
        put({ w, h: hh, x: Math.round(picked.x + picked.w / 2 - w / 2), y: Math.round(picked.y + picked.h - hh) });
      }, { step: 5, min: 5 }))] : []),
      h('div', { class: 'row' }, [
        h('button', { textContent: '▲', title: 'przed pozostałymi sprite\'ami warstwy', onclick: () => move(1) }),
        h('button', { textContent: '▼', title: 'za pozostałymi', onclick: () => move(-1) }),
        ...(picked.gen ? [
          h('button', { textContent: 'inny wariant', onclick: () => void redraw(ctx, picked, { ...picked.gen!, variant: picked.gen!.variant + 1 }, lookOf(ctx.r)).then((next) => { if (next) ctx.edit((x) => { x.sprites = x.sprites?.map((s) => (s.id === next.id ? next : s)); }); }) }),
          h('button', { textContent: 'inny kształt', onclick: () => {
            const k = arenaKinds().find((q) => q.id === picked.gen!.kind);
            void redraw(ctx, picked, { ...picked.gen!, shape: (picked.gen!.shape + 1) % (k?.shapes.length ?? 1) }, lookOf(ctx.r)).then((next) => { if (next) ctx.edit((x) => { x.sprites = x.sprites?.map((s) => (s.id === next.id ? next : s)); }); });
          } }),
        ] : []),
        h('button', { textContent: 'duplikuj', onclick: () => ctx.edit((x) => {
          const id = Math.max(-1, ...(x.sprites ?? []).map((s) => s.id)) + 1;
          x.sprites = [...(x.sprites ?? []), { ...picked, id, x: Math.round(picked.x + picked.w + 4) }];
          ctx.pick(id);
        }) }),
        h('button', { textContent: 'usuń', onclick: () => ctx.edit((x) => { x.sprites = x.sprites?.filter((s) => s.id !== picked.id); ctx.pick(null); }) }),
      ]),
    ] : [h('div', { class: 'note', textContent: 'Kliknij sprite w podglądzie albo na liście. Przeciągnij, by przesunąć; żółty róg skaluje.' })]),
  ]);
}

/** the panel of the tab, without the crowd (the tab puts the crowd panel of a "kibice" layer under it) */
export function arenaBox(ctx: ArenaCtx, ui: LibraryUi, rerender: () => void): HTMLElement[] {
  const zone = arenaLayers(ctx.r);
  const inZone = zone.includes(ctx.selected);
  const boxes = [lookBox(ctx), layersBox(ctx)];
  if (zone.length && inZone && !crowdOf(ctx.r, ctx.selected) && !isLightLayer(ctx.r, ctx.selected)) boxes.push(libraryBox(ctx, ui, rerender), spriteBox(ctx));
  return boxes;
}

