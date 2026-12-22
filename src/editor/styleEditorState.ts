// SPDX-License-Identifier: GPL-3.0-or-later
// What the style editor holds: the style file as written (it is what gets saved), the style read from it, the test hill and
// the scene built of the two. Building: the generators in turn (in their pages, nothing written to disk), then the shared
// steps (sceneParts.ts).
import { DEFAULT_RULES } from '../vector/light/styles';
import type { HillSound } from '../audio/settings';
import type { StyleJump } from '../vector/style/types';
import type { BeamLook } from '../vector/recipe';
import type { StyleCrowd } from '../vector/style/types';
import type { BandField } from '../vector/hill2/bands';
import { newHillVector, normalizeVector, vectorSeed, type VectorRecipe } from '../vector/recipe';
import type { LayerCopy } from '../vector/style/layers';
import { loadStyleIds, rememberStyle, STYLES_PATH } from '../vector/style/load';
import type { Mist } from '../vector/style/mist';
import { PolyStyle } from '../vector/style/poly';
import type { HillLook } from '../vector/style/textures';
import type { SceneStyle } from '../vector/style/types';
import { variantOf, type Choice, type VariantKind, type Variants } from '../vector/style/variants';
import { fetchHill } from './io';
import { LightStore } from './lightStore';
import { arenaOf, finishScene, takeStyle, type ArenaPlace, type Placed } from './sceneParts';
import { SlopesTab } from './slopesTab';
import { modelFrom, type Model } from './state';
import { SvgStore } from './svgStore';

const BASE = import.meta.env.BASE_URL;

export const TEST_HILLS = [
  { id: 'szczyrk', label: 'mała: Szczyrk K60' },
  { id: 'zakopane', label: 'duża: Zakopane K125' },
  { id: 'planica', label: 'mamucia: Planica K200' },
] as const;

export type GenKind = 'sky' | 'mountains' | 'hills' | 'slopes';
export const GENERATORS: readonly { kind: GenKind; label: string; page: string }[] = [
  { kind: 'sky', label: 'Niebo', page: 'generator-nieba-v1.html' },
  { kind: 'mountains', label: 'Góry', page: 'generator-gor-v1.html?part=far' },
  { kind: 'hills', label: 'Pagórki i jeziora', page: 'generator-pagorkow-v1.html' },
  { kind: 'slopes', label: 'Zbocza', page: 'generator-zboczy-v6.html' },
];

/** the layers each generator draws, by their labels: what a variant's hash is taken from */
const LABELS: Record<GenKind, RegExp> = {
  sky: /^Niebo/,
  mountains: /^Góry: (dalekie|masywy|grzbiet)$/,
  hills: /^Góry: (?!dalekie|masywy|grzbiet)/,
  slopes: /^(Zbocze |Pagórek zboczy)/,
};

/** the style file as written: only what the editor changes is typed */
export interface RawStyle {
  version: number;
  id: string;
  name: string;
  author?: string;
  /** a few words about the style */
  short?: string;
  layers?: string[];
  off?: string[];
  copies?: LayerCopy[];
  mists?: Mist[];
  bands?: BandField[];
  crowd?: StyleCrowd;
  jump?: StyleJump;
  sound?: HillSound;
  beam?: BeamLook;
  veil?: number;
  sprites?: string[];
  parallax?: Record<string, number>;
  variants?: Variants;
  fog?: { air?: string; plans?: Record<string, { haze?: number; mist?: number }> };
  generators?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface PaletteFile {
  version: number;
  id: string;
  name?: string;
  ramps: Record<string, string[]>;
}

const clone = <T>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T));

export class StyleState {
  ids: string[] = [];
  raw!: RawStyle;
  style!: SceneStyle;
  /** the palette file the style names (public/palettes), as written */
  palette: PaletteFile | undefined;
  paletteDirty = false;
  dirty = false;
  hill: string = TEST_HILLS[1].id;
  model: Model | null = null;
  /** the scene as the generators left it; the shared steps start from it every time */
  private base: VectorRecipe | null = null;
  /** the variant shown of each kind; a kind without one shows the style's starting layout */
  choice: Choice = {};
  /** what was changed in a generator and not approved yet */
  drafts: Partial<Record<GenKind, unknown>> = {};
  look: HillLook = {};
  building = false;
  readonly light = new LightStore();
  readonly svg: SvgStore;
  readonly tabs = {} as Record<GenKind, SlopesTab>;
  readonly boxes = {} as Record<GenKind, HTMLElement>;
  private running: Promise<void> = Promise.resolve();

  constructor(private readonly on: { redraw: () => void; scene: () => void; status: (text: string, warn?: boolean) => void }) {
    this.svg = new SvgStore(() => on.redraw());
    for (const g of GENERATORS) {
      const box = document.createElement('div');
      box.className = 'gen';
      this.boxes[g.kind] = box;
      this.tabs[g.kind] = new SlopesTab(box, {
        model: () => this.model!,
        svg: this.svg,
        light: this.light,
        dev: () => false,
        changed: () => void this.generated(g.kind),
        saveHill: () => undefined,
        page: g.page,
        title: `Generator: ${g.label}`,
        memoryNote: 'Pokazane w podglądzie stylu. Żeby zostało w stylu, naciśnij „Zatwierdź wariant”.',
      });
    }
  }

  async start(): Promise<void> {
    await this.light.load();
    this.ids = await loadStyleIds(BASE);
    const asked = new URLSearchParams(window.location.search).get('style');
    await this.open(asked && this.ids.includes(asked) ? asked : this.ids[0]!);
  }

  async open(id: string): Promise<void> {
    const r = await fetch(`${BASE}${STYLES_PATH}${id}.json`, { cache: 'no-store' });
    if (!r.ok) throw new Error(`Brak stylu ${id}`);
    this.raw = (await r.json()) as RawStyle;
    const name = this.raw.palette;
    this.palette = typeof name === 'string' ? ((await (await fetch(`${BASE}palettes/${name}.json`, { cache: 'no-store' })).json()) as PaletteFile) : undefined;
    this.paletteDirty = false;
    this.dirty = false;
    this.choice = {};
    for (const kind of ['sky', 'mountains', 'hills', 'slopes', 'arena', 'look'] as const) {
      const first = this.raw.variants?.[kind]?.[0];
      if (first) this.choice[kind] = first.id;
    }
    this.drafts = {};
    this.read();
    this.look = clone(variantOf(this.raw.variants, 'look', this.choice)?.data as HillLook | undefined) ?? {};
    await this.build();
  }

  /** the raw file changed: read it again (throws on a broken one) */
  read(): void {
    this.style = PolyStyle.normalize(clone(this.raw), this.palette as never);
    rememberStyle(this.style);
    PolyStyle.install(this.style, DEFAULT_RULES, 0);
  }

  /** a change of the style: read it and run the shared steps again */
  async changed(): Promise<void> {
    this.dirty = true;
    this.read();
    await this.finish();
  }

  /** the whole scene from nothing: every generator, then the shared steps */
  async build(): Promise<void> {
    if (this.building) return;
    this.building = true;
    const notes: string[] = [];
    try {
      this.on.status(`Wczytuję skocznię ${this.hill}…`);
      const { cfg, svg, profileName } = await fetchHill(this.hill);
      const r = newHillVector(vectorSeed(cfg.id));
      takeStyle(r, this.style);
      cfg.vector = r;
      this.model = modelFrom(cfg, svg, profileName);
      for (const g of GENERATORS) {
        this.on.status(`Buduję: ${g.label}…`);
        const variant = variantOf(this.raw.variants, g.kind, this.choice);
        const project = this.drafts[g.kind] ?? variant?.data ?? null;
        await this.tabs[g.kind].run({ sceneStyle: clone(this.style), memory: true, project: clone(project) });
        // approved looks are frozen: say so when the generator draws the variant differently now
        if (!this.drafts[g.kind] && variant?.hash && variant.hill === this.hill && variant.hash !== this.hashOf(g.kind)) {
          notes.push(`${g.label}: wariant „${variant.name}” wygląda inaczej niż przy zatwierdzeniu`);
        }
      }
      this.base = clone(this.model.cfg.vector!);
      await this.finish();
      this.on.status(notes.join(' · ') || 'Gotowe.', notes.length > 0);
    } catch (e) {
      this.on.status(`Błąd budowy: ${(e as Error).message}`, true);
    } finally {
      this.building = false;
      this.on.scene();
    }
  }

  /** a generator showed its work in the preview */
  private async generated(kind: GenKind): Promise<void> {
    if (this.building || !this.model) return;
    this.drafts[kind] = this.tabs[kind].project();
    this.base = clone(this.model.cfg.vector!);
    await this.finish();
  }

  arenaPlaces(): ArenaPlace[] {
    return (variantOf(this.raw.variants, 'arena', this.choice)?.data as ArenaPlace[] | undefined) ?? arenaOf(this.style);
  }

  /** the style's sprites as they stand in the test hill */
  placed: Placed[] = [];

  /** editing the sprites changes the style's own layout; a shown variant is left as it was */
  setArena(next: ArenaPlace[]): Promise<void> {
    this.raw.generators = { ...this.raw.generators, arena: { sprites: next } };
    delete this.choice.arena;
    return this.changed();
  }

  /** the shared steps over what the generators drew; one run at a time */
  finish(): Promise<void> {
    this.running = this.running.then(async () => {
      if (!this.model || !this.base) return;
      const r = normalizeVector(clone(this.base), vectorSeed(this.model.cfg.id));
      const placed: Placed[] = [];
      await finishScene({ model: this.model, recipe: r, style: this.style, svg: this.svg, dev: false, fresh: true, arena: this.arenaPlaces(), look: this.look, placed });
      this.placed = placed;
      this.on.scene();
    }).catch((e) => this.on.status(`Błąd sceny: ${(e as Error).message}`, true));
    return this.running;
  }

  /** a layer switched on again must not stay off in what the generators left */
  forgetOff(id: string): void {
    delete (this.base?.layers as Record<string, boolean> | undefined)?.[id];
  }

  hashOf(kind: GenKind): string {
    const r = this.model?.cfg.vector;
    let h = 0x811c9dc5;
    for (const l of r?.extra ?? []) {
      if (!LABELS[kind].test(l.label)) continue;
      const file = r!.files?.[l.id];
      for (const c of (file && this.svg.texts.get(file)) || '') h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0;
    }
    return h.toString(16);
  }

  seed(): number {
    return this.model ? vectorSeed(this.model.cfg.id) : 1;
  }

  /** a kind shows a variant (or the style's starting layout) */
  async show(kind: VariantKind, id: string | undefined): Promise<void> {
    if (id) this.choice[kind] = id;
    else delete this.choice[kind];
    if (kind === 'look') this.look = clone(variantOf(this.raw.variants, 'look', this.choice)?.data as HillLook | undefined) ?? {};
    if (kind === 'arena' || kind === 'look') return this.finish();
    delete this.drafts[kind];
    await this.build();
  }

  async save(): Promise<void> {
    this.raw.version = 2;
    this.read();
    const r = await fetch(`${BASE}__pack/style?id=${this.raw.id}`, { method: 'POST', body: JSON.stringify(this.raw) });
    if (!r.ok) throw new Error(await r.text());
    if (this.paletteDirty && this.palette) {
      const p = await fetch(`${BASE}__pack/style-palette?id=${this.palette.id}`, { method: 'POST', body: JSON.stringify(this.palette) });
      if (!p.ok) throw new Error(await p.text());
      this.paletteDirty = false;
    }
    this.dirty = false;
    if (!this.ids.includes(this.raw.id)) this.ids.push(this.raw.id);
  }

  /** a new style as a copy of the open one */
  async copyAs(id: string, name: string): Promise<void> {
    this.raw = { ...clone(this.raw), id, name };
    this.read();
    await this.save();
    await this.build();
  }
}
