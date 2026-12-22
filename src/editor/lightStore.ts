// The lighting of the editor: the shared file (public/palettes/light.json: rules and generator colours) with its unsaved changes,
// the style shown in the previews, and the recoloured scene for them.
import { styledScene } from '../vector/light/apply';
import { LIGHT_DRAFT_KEY, LIGHT_FILE_PATH, lightingOf, loadLightFile } from '../vector/light/load';
import { emptyLightFile, type Lighting, type LightFile, type LightStyleId } from '../vector/light/styles';
import type { VectorRecipe } from '../vector/recipe';
import type { VecScene } from '../vector/types';
import { normalizeAttendance } from '../audio/settings';

export class LightStore {
  file: LightFile = emptyLightFile();
  /** the shared file has changes that are not on disk */
  dirty = false;
  /** the style of the previews; null = the hill's own */
  view: LightStyleId | null = null;
  private memo: { scene: VecScene; key: string; out: VecScene } | null = null;

  async load(): Promise<void> {
    this.forgetDraft();
    this.file = await loadLightFile(import.meta.env.BASE_URL);
    this.dirty = false;
  }

  lighting(recipe: VectorRecipe, style: LightStyleId | null = this.view): Lighting {
    return lightingOf(recipe, this.file, style);
  }

  /** the scene in the style, with its lights and the spectators (`attendance`: the hill's field) */
  scene(scene: VecScene, recipe: VectorRecipe, light: Lighting, attendance?: unknown): VecScene {
    const stands = normalizeAttendance(attendance);
    const key = `${light.key}|${stands}|${JSON.stringify(recipe)}`;
    if (this.memo?.scene !== scene || this.memo.key !== key) this.memo = { scene, key, out: styledScene(scene, recipe, light, stands) };
    return this.memo.out;
  }

  /** the shared file changed: the test jump reads it from the browser until it is saved */
  touched(): void {
    this.dirty = true;
    try {
      window.localStorage.setItem(LIGHT_DRAFT_KEY, JSON.stringify(this.file));
    } catch {
      /* storage blocked: the test jump shows the saved colours */
    }
  }

  private forgetDraft(): void {
    try {
      window.localStorage.removeItem(LIGHT_DRAFT_KEY);
    } catch {
      /* storage blocked */
    }
  }

  /** dev server only */
  async save(): Promise<void> {
    const r = await fetch(`${import.meta.env.BASE_URL}__pack/palette`, { method: 'POST', body: JSON.stringify(this.file) });
    if (!r.ok) throw new Error(await r.text());
    this.dirty = false;
    this.forgetDraft();
  }

  readonly path = `public/${LIGHT_FILE_PATH}`;
}
