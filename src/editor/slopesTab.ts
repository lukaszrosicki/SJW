// Tabs "Zbocza" and "Góry": a low poly generator of generatory_pasm/ (slopes or distant mountains) in a frame. It works on the
// hill that is open in the editor; saving puts its SVG files and layers into the editor's model and saves the hill the usual way.
import type { PackConfig } from '../vector/packLayers';
import type { VectorRecipe } from '../vector/recipe';
import type { LightStore } from './lightStore';
import type { Model } from './state';
import type { SvgStore } from './svgStore';

/** what a generator sees of the editor (generatory_pasm/game.js, mountains-game.js) */
export interface SlopesHost {
  readonly id: string;
  readonly cfg: PackConfig;
  readonly svg: string;
  readonly light: LightStore['file'];
  textOf(file: string): string | undefined;
  /** the files and the recipe with the slopes in; answers with what happened */
  save(recipe: VectorRecipe, texts: Record<string, string>): Promise<string>;
  /** the style editor's: its unsaved style, the variant to open (null = the style's start), nothing kept in the browser */
  readonly sceneStyle?: unknown;
  readonly project?: unknown;
  readonly memory?: boolean;
}

export type HostExtra = Pick<SlopesHost, 'sceneStyle' | 'project' | 'memory'>;

interface SlopesWindow extends Window {
  SlopeGame?: { open(host: SlopesHost): void | Promise<void>; refresh(): void; build(): { recipe: VectorRecipe; texts: Record<string, string> }; project?(): unknown };
}

export interface SlopesOptions {
  model: () => Model;
  svg: SvgStore;
  light: LightStore;
  dev: () => boolean;
  changed: () => void;
  saveHill: () => unknown;
  /** the generator's page in generatory_pasm/ and the title of the frame */
  page: string;
  title: string;
  /** what the generator answers when the files stay in memory (the style editor) */
  memoryNote?: string;
}

export class SlopesTab {
  private frame: HTMLIFrameElement | null = null;
  /** the hill and profile the generator holds */
  private opened = '';
  private extra: HostExtra = {};

  constructor(private readonly box: HTMLElement, private readonly o: SlopesOptions) {}

  show(on: boolean): void {
    if (!on) return;
    if (!this.frame) {
      this.frame = document.createElement('iframe');
      this.frame.title = this.o.title;
      this.frame.style.cssText = 'flex:1;min-height:0;width:100%;border:0';
      this.frame.addEventListener('load', () => this.sync());
      this.frame.src = `${import.meta.env.BASE_URL}generatory_pasm/${this.o.page}`;
      this.box.append(this.frame);
    } else this.sync();
  }

  /**
   * Opens the hill in the generator (in its frame, made if the tab was never shown), with the hill's style, and saves what it
   * builds: the step of "Zbuduj scenę ze stylu". Answers with what happened.
   */
  async run(extra: HostExtra = {}): Promise<string> {
    this.extra = extra;
    // a frame loaded in the middle of a run must not open the hill a second time
    this.opened = `${this.o.model().cfg.id}\n${this.o.model().svg}`;
    if (!this.frame) {
      this.frame = document.createElement('iframe');
      this.frame.title = this.o.title;
      this.frame.style.cssText = 'flex:1;min-height:0;width:100%;border:0';
      const loaded = new Promise<void>((done) => this.frame!.addEventListener('load', () => done(), { once: true }));
      this.frame.addEventListener('load', () => this.sync());
      this.frame.src = `${import.meta.env.BASE_URL}generatory_pasm/${this.o.page}`;
      this.box.append(this.frame);
      await loaded;
    }
    const win = this.frame.contentWindow as SlopesWindow | null;
    for (let i = 0; i < 100 && !win?.SlopeGame; i++) await new Promise((r) => setTimeout(r, 50));
    const game = win?.SlopeGame;
    if (!game) return `${this.o.title}: generator się nie wczytał`;
    const host = this.host();
    await game.open(host);
    const m = this.o.model();
    this.opened = `${m.cfg.id}
${m.svg}`;
    const { recipe, texts } = game.build();
    return `${this.o.title}: ${await host.save(recipe, texts)}`;
  }

  /** what the generator holds now, in the shape a variant keeps */
  project(): unknown {
    return (this.frame?.contentWindow as SlopesWindow | null | undefined)?.SlopeGame?.project?.();
  }

  /** another hill was opened */
  reset(): void {
    this.extra = {};
    this.opened = '';
    if (this.box.classList.contains('on')) this.sync();
  }

  private sync(): void {
    const game = (this.frame?.contentWindow as SlopesWindow | null | undefined)?.SlopeGame;
    if (!game) return;
    const m = this.o.model();
    if (!m.built) return;
    const key = `${m.cfg.id}\n${m.svg}`;
    if (key === this.opened) game.refresh();
    else {
      this.opened = key;
      game.open(this.host());
    }
  }

  private host(): SlopesHost {
    const o = this.o;
    return {
      ...this.extra,
      get id() {
        return o.model().cfg.id;
      },
      get cfg() {
        return o.model().cfg;
      },
      get svg() {
        return o.model().svg;
      },
      get light() {
        return o.light.file;
      },
      textOf: (file) => o.svg.texts.get(file),
      save: async (recipe, texts) => {
        const failed: string[] = [];
        for (const [name, text] of Object.entries(texts)) {
          const res = await o.svg.put(name, text, undefined, o.dev());
          if (!res.check.ok) failed.push(`${name}: ${res.check.errors.join(', ')}`);
          else if (res.error) failed.push(`${name}: ${res.error}`);
        }
        if (failed.length) return `Nie zapisano: ${failed.join('; ')}`;
        // the recipe comes from the frame: a copy made of this window's objects
        o.model().cfg.vector = JSON.parse(JSON.stringify(recipe)) as VectorRecipe;
        o.changed();
        if (!o.dev()) return o.memoryNote ?? 'Zmiany są w edytorze; bez serwera dev nie da się ich zapisać na dysk.';
        await o.saveHill();
        return `Zapisano ${Object.keys(texts).length} plików i skocznię ${o.model().cfg.id}.`;
      },
    };
  }
}
