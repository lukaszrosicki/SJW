// SPDX-License-Identifier: GPL-3.0-or-later
// The scenery style of the open hill (docs/20_STYL.md), in the bar of the editor: one choice sets the palette of every
// generator; "Zbuduj scenę ze stylu" runs the generators one after another (sky, mountains, hills and lakes, slopes) and lays
// out the zone behind the hill. Each generator keeps the hand corrections made for that style (its project per style).
import { loadStyle, loadStyleIds } from '../vector/style/load';
import { PolyStyle } from '../vector/style/poly';
import { chooseFromPool, chooseVariants, poolVariants, VARIANT_KINDS, variantOf, type Choice, type Variants, type VariantKind } from '../vector/style/variants';
import type { HillLook } from '../vector/style/textures';
import type { SceneStyle } from '../vector/style/types';
import { DEFAULT_RULES } from '../vector/light/styles';
import { normalizeVector, vectorSeed, type VectorRecipe } from '../vector/recipe';
import { h } from './dom';
import { finishScene, takeStyle, type ArenaPlace } from './sceneParts';
import type { SlopesTab } from './slopesTab';
import type { Model } from './state';
import type { SvgStore } from './svgStore';

const BASE = import.meta.env.BASE_URL;
/** the variant kind of each generator tab, in the order they build */
const GENERATOR_KINDS: readonly VariantKind[] = ['sky', 'mountains', 'hills', 'slopes'];

export interface SceneStyleOptions {
  model: () => Model;
  svg: SvgStore;
  dev: () => boolean;
  changed: () => void;
  saveHill: () => unknown;
  status: (text: string) => void;
  /** the generator tabs, in the order they build: sky, mountains, hills and lakes, slopes */
  tabs: () => SlopesTab[];
  /** the hill was changed from outside the tabs (their frames open it again) */
  reopen: () => void;
}

export class SceneStyleBar {
  private readonly select = h('select', { title: 'Styl scenerii skoczni: paleta, śnieg, mgły i ustawienia generatorów (public/styles)' });
  private readonly button = h('button', { textContent: 'Zbuduj scenę ze stylu', title: 'Niebo, góry, pagórki i jeziora, zbocza i strefa za skocznią z wybranego stylu; zapisuje skocznię' });
  private ids: string[] = [];
  /** which approved variant of the style the hill takes, per kind */
  private readonly variants = h('span', { class: 'note' });

  constructor(box: HTMLElement, private readonly o: SceneStyleOptions) {
    box.append(h('label', { class: 'note' }, ['Styl ', this.select]), this.variants, this.button);
    this.select.onchange = () => void this.choose(this.select.value);
    this.button.onclick = () => void this.buildAll();
    void loadStyleIds(BASE).then((ids) => {
      this.ids = ids;
      this.refresh();
    });
  }

  /** the open hill changed: show its style and put its palettes into the editor's generators */
  refresh(): void {
    const current = this.o.model().cfg.vector?.style ?? '';
    this.select.replaceChildren(new Option('— brak —', ''), ...this.ids.map((id) => new Option(id, id)));
    this.select.value = current;
    this.button.disabled = !current;
    this.variants.replaceChildren();
    if (current) void this.style(current).then(async (s) => this.variantChoices(s, await this.pool(s))).catch((e) => this.o.status(`Styl ${current}: ${(e as Error).message}`));
  }

  /** a list per kind the style has variants of: "losuj" = drawn by the hill's seed; the die picks another combination */
  private variantChoices(style: SceneStyle, pool: Variants): void {
    const kinds = VARIANT_KINDS.filter((k) => pool[k.id]?.length);
    const wanted = this.o.model().cfg.vector?.styleVariants ?? {};
    const take = (next: Choice): void => {
      const r = this.recipe();
      if (Object.keys(next).length) r.styleVariants = next;
      else delete r.styleVariants;
      this.o.model().cfg.vector = r;
      this.o.changed();
      this.variantChoices(style, pool);
      this.o.status('Warianty wybrane: „Zbuduj scenę ze stylu” narysuje skocznię z nimi.');
    };
    const lists = kinds.map((k) => {
      const s = h('select', { title: `Wariant: ${k.label}` });
      s.add(new Option(`${k.label}: losuj`, ''));
      for (const v of pool[k.id]!) s.add(new Option(v.name, v.id));
      s.value = wanted[k.id] ?? '';
      s.onchange = () => {
        const next: Choice = { ...wanted };
        if (s.value) next[k.id] = s.value;
        else delete next[k.id];
        take(next);
      };
      return s;
    });
    const die = h('button', { textContent: 'Losuj kombinację', title: 'Inne zestawienie zatwierdzonych wariantów', onclick: () => take(chooseVariants(style.variants, this.o.model().cfg.vector?.seed ?? 0, {}, 1 + Math.floor(Math.random() * 100000))) });
    // folded into one button: six lists would push the editor's tabs apart
    const open = this.variants.querySelector('details')?.open ?? false;
    const panel = h('div', { style: { position: 'absolute', zIndex: '20', display: 'flex', flexDirection: 'column', gap: '4px', padding: '8px', background: '#151a24', border: '1px solid #3a4660', borderRadius: '6px' } }, [...lists, die]);
    this.variants.replaceChildren(...(!kinds.length ? [h('span', { class: 'note', textContent: ' brak wariantów ', title: 'Warianty zatwierdza się w edytorze stylów, karta „Warianty”' })] : [h('details', { open, style: { display: 'inline-block', position: 'relative' } }, [h('summary', { textContent: `Warianty (${Object.keys(wanted).length ? 'wybrane' : 'losowane'})`, style: { cursor: 'pointer' } }), panel])]));
  }

  private async style(id: string): Promise<SceneStyle> {
    const style = await loadStyle(BASE, id);
    PolyStyle.install(style, DEFAULT_RULES, this.o.model().cfg.vector?.seed ?? 0);
    return style;
  }

  /** the variants the hill can take: those of its style and, by name, those of every other style */
  private async pool(style: SceneStyle): Promise<Variants> {
    const others = await Promise.all(this.ids.filter((id) => id !== style.id).map((id) => loadStyle(BASE, id).catch(() => null)));
    return poolVariants(style.variants, others.filter((s): s is SceneStyle => !!s));
  }

  private recipe(): VectorRecipe {
    const m = this.o.model();
    return normalizeVector(m.cfg.vector && (JSON.parse(JSON.stringify(m.cfg.vector)) as VectorRecipe), vectorSeed(m.cfg.id));
  }

  /** the hill takes the style: its sprites are drawn in the style's palette from now on */
  private async choose(id: string): Promise<void> {
    const m = this.o.model();
    if (!m.built) return;
    const r = this.recipe();
    if (id) {
      const style = await this.style(id);
      takeStyle(r, style);
    } else {
      delete r.style;
      delete r.styleVariants;
      if (r.poly && !['winter-day', 'fjord'].includes(r.poly.palette)) r.poly = { ...r.poly, palette: 'winter-day' };
    }
    m.cfg.vector = r;
    this.o.changed();
    this.o.reopen();
    this.button.disabled = !id;
    this.refresh();
    this.o.status(id ? `Styl ${id}: wybierz „Zbuduj scenę ze stylu”, żeby generatory narysowały go na nowo.` : 'Bez stylu: generatory używają swoich palet.');
  }

  /** the hill takes a style from outside the bar (`?style=` of a headless build) */
  async use(id: string): Promise<void> {
    await this.choose(id);
  }

  /** every generator in turn, then the zone behind the hill; the hill is saved by each step. Answers with what happened */
  async buildAll(): Promise<{ ok: boolean; text: string }> {
    const m = this.o.model();
    const id = m.cfg.vector?.style;
    if (!m.built || !id) return { ok: false, text: 'Skocznia nie ma stylu albo nie jest zbudowana.' };
    this.button.disabled = true;
    const notes: string[] = [];
    try {
      const style = await this.style(id);
      const r = this.recipe();
      const pool = await this.pool(style);
      const choice = chooseFromPool(style.variants, pool, r.seed, r.styleVariants);
      const tabs = this.o.tabs();
      for (let i = 0; i < tabs.length; i++) {
        this.o.status(`Buduję scenę ze stylu ${style.name}… ${i + 1}/${tabs.length + 1}`);
        // an approved variant of the kind replaces what the browser remembers
        const variant = variantOf(pool, GENERATOR_KINDS[i]!, choice);
        notes.push(await tabs[i]!.run(variant ? { project: variant.data, memory: true } : {}));
      }
      notes.push(await this.finish(style, pool, choice));
      // the generator frames that were given a variant open the hill again, with their own memory
      if (Object.keys(choice).length) this.o.reopen();
      const text = notes.join(' · ');
      this.o.status(text);
      // a step that could not save says so in its note ("Nie zapisano", "się nie wczytał", "nie umiem")
      return { ok: !/Nie zapisano|nie wczytał|nie umiem|bez serwera dev/.test(text), text };
    } catch (e) {
      const text = `Błąd budowy sceny: ${(e as Error).message}`;
      this.o.status(text);
      return { ok: false, text };
    } finally {
      this.button.disabled = false;
    }
  }

  /** the zone behind the hill, the jump's look, the style's fog bands, copies and order */
  private async finish(style: SceneStyle, pool: Variants, choice: Choice): Promise<string> {
    const m = this.o.model();
    const r = this.recipe();
    const note = await finishScene({
      model: m,
      recipe: r,
      style,
      svg: this.o.svg,
      dev: this.o.dev(),
      arena: variantOf(pool, 'arena', choice)?.data as ArenaPlace[] | undefined,
      look: variantOf(pool, 'look', choice)?.data as HillLook | undefined,
    });
    this.o.changed();
    if (this.o.dev()) await this.o.saveHill();
    return note;
  }
}
