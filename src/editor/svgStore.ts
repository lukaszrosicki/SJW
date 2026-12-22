// The SVG layer files of the editor (karta "Warstwy"): texts uploaded in this session (kept also when the dev server is not
// there), the pictures the previews draw (recoloured for the lighting style, animated ones as frames) and the upload to
// public/assets/svg/hills through the dev server.
import { checkSvgLayer, SPRITE_PREFIX, svgPath, type SvgCheck } from '../vector/svgLayers';
import { loadClip, type LoadedPicture } from '../vector/anim/clips';
import { frameAt } from '../vector/anim/timeline';
import type { Pictures } from '../vector/render';
import { layerOfFile, recolourFile } from '../vector/light/load';
import { builtinFigureSvg } from '../vector/crowd/figures';
import { fanSvg } from '../vector/scenery/fans';
import { pickVariant } from '../vector/layerModel';
import type { Lighting } from '../vector/light/styles';
import type { VectorRecipe } from '../vector/recipe';

interface Entry {
  /** what the pictures were asked for with */
  key: string;
  /** the last pictures that arrived (kept on screen while new ones are made) */
  loaded: LoadedPicture | null;
}

const release = (p: LoadedPicture | null): void => {
  if (p) for (const img of p.moving?.frames ?? [p.first]) URL.revokeObjectURL(img.src);
};

export class SvgStore {
  /** texts uploaded in this session, by file name */
  readonly texts = new Map<string, string>();
  private readonly entries = new Map<string, Entry>();
  private readonly notes = new Map<string, string>();

  constructor(private readonly changed: () => void) {}

  /** the picture lookup for a preview in a lighting; `time` (seconds) picks the frame of animated files */
  lit(recipe: VectorRecipe, light: Lighting, files: readonly string[], time = 0): Pictures {
    for (const f of files) {
      const layer = layerOfFile(recipe, f);
      const asDrawn = layer ? !!pickVariant(recipe, layer, light.style)?.asDrawn : false;
      const key = JSON.stringify([light.identity('file') ? null : light.key, layer, asDrawn, recipe.clips?.[f] ?? null]);
      const has = this.entries.get(f);
      if (has?.key === key || this.notes.has(f)) continue;
      this.entries.set(f, { key, loaded: has?.loaded ?? null });
      void this.load(f, key, recipe, light);
    }
    return (f) => {
      const p = this.entries.get(f)?.loaded;
      return p?.moving ? p.moving.frames[frameAt(p.moving, time)] : p?.first;
    };
  }

  private async load(file: string, key: string, recipe: VectorRecipe, light: Lighting): Promise<void> {
    // a copy: the panel keeps changing the recipe
    const now = JSON.parse(JSON.stringify(recipe)) as VectorRecipe;
    try {
      const loaded = await loadClip(file, now.clips?.[file], import.meta.env.BASE_URL, (f) => this.texts.get(f), (f, text) => recolourFile(now, light, f, text));
      const entry = this.entries.get(file);
      if (entry?.key !== key) {
        release(loaded);
        return;
      }
      release(entry.loaded);
      entry.loaded = loaded;
      if (loaded.notes.length) this.notes.set(file, loaded.notes.join('; '));
    } catch (e) {
      if (this.entries.get(file)?.key !== key) return;
      this.notes.set(file, String(e instanceof Error ? e.message : e));
    }
    this.changed();
  }

  /** what is known about a loaded file: its size, its animation, the frames in use */
  info(file: string): LoadedPicture | undefined {
    return this.entries.get(file)?.loaded ?? undefined;
  }

  /** is one of the files shown as an animation? */
  animating(files: readonly string[]): boolean {
    return files.some((f) => !!this.entries.get(f)?.loaded?.moving);
  }

  /** the viewBox of a loaded file */
  size(file: string): { w: number; h: number } | undefined {
    return this.info(file)?.size ?? undefined;
  }

  note(file: string): string | undefined {
    return this.notes.get(file);
  }

  private forget(file: string): void {
    release(this.entries.get(file)?.loaded ?? null);
    this.entries.delete(file);
    this.notes.delete(file);
  }

  /**
   * A file from the user: checked, kept in memory, sent to the dev server; the result says what happened. A shared sprite is
   * written to disk even by a preview, but only when it is not there yet (the user may have replaced it) unless `overwrite`.
   */
  async put(file: string, text: string, want: { w: number; h: number } | undefined, dev: boolean, overwrite = false): Promise<{ check: SvgCheck; saved: boolean; error?: string }> {
    const check = checkSvgLayer(text, want);
    if (check.ok && file.startsWith(SPRITE_PREFIX)) return { check, ...(await this.putSprite(file, text, overwrite)) };
    if (!check.ok) return { check, saved: false };
    this.texts.set(file, text);
    this.forget(file);
    let saved = false;
    let error: string | undefined;
    if (dev) {
      try {
        const r = await fetch(`${import.meta.env.BASE_URL}__pack/svg?name=${encodeURIComponent(file)}`, { method: 'POST', body: text });
        if (!r.ok) throw new Error(await r.text());
        saved = true;
      } catch (e) {
        error = String(e instanceof Error ? e.message : e);
      }
    }
    this.changed();
    return { check, saved, error };
  }

  private async putSprite(file: string, text: string, overwrite: boolean): Promise<{ saved: boolean; error?: string }> {
    this.texts.delete(file);
    const there = !overwrite && (await this.text(file)) !== undefined;
    let error: string | undefined;
    if (!there) {
      try {
        const r = await fetch(`${import.meta.env.BASE_URL}__pack/svg?name=${encodeURIComponent(file)}`, { method: 'POST', body: text });
        if (!r.ok) throw new Error(await r.text());
      } catch (e) {
        error = String(e instanceof Error ? e.message : e);
        this.texts.set(file, text);
      }
      this.forget(file);
      this.changed();
    }
    return { saved: !error, ...(error ? { error } : {}) };
  }

  /** forget a picture so that it is read again (after the file changed on disk) */
  reload(file: string): void {
    this.forget(file);
    this.changed();
  }

  /** the text of a layer file: the one uploaded in this session, else the one on the server */
  async text(file: string): Promise<string | undefined> {
    const mine = this.texts.get(file) ?? builtinFigureSvg(file) ?? fanSvg(file);
    if (mine !== undefined) return mine;
    try {
      const r = await fetch(this.url(file), { cache: 'no-store' });
      const t = r.ok ? await r.text() : undefined;
      // the dev server answers a missing file with the game's HTML page (status 200): that is not a layer
      return t !== undefined && checkSvgLayer(t).ok ? t : undefined;
    } catch {
      return undefined;
    }
  }

  /** an address a thumbnail can show: the text uploaded in this session, else the file on the server */
  preview(file: string): string {
    const mine = this.texts.get(file) ?? builtinFigureSvg(file) ?? fanSvg(file);
    return mine === undefined ? this.url(file) : `data:image/svg+xml;charset=utf-8,${encodeURIComponent(mine)}`;
  }

  url(file: string): string {
    return `${import.meta.env.BASE_URL}${svgPath(file)}`;
  }
}
