// The sounds of the editor: the shared file (public/sounds/sounds.json) with its unsaved changes, and the user's own files.
import { SOUNDS_DRAFT_KEY, SOUNDS_FILE_PATH, emptySoundsFile, type SoundsFile } from '../audio/settings';
import { loadSoundsFile } from '../audio/bank';

const BASE = import.meta.env.BASE_URL;

export class SoundStore {
  file: SoundsFile = emptySoundsFile();
  /** the shared file has changes that are not on disk */
  dirty = false;
  /** the files in public/sounds/files (dev server only) */
  files: string[] = [];

  async load(): Promise<void> {
    this.forgetDraft();
    this.file = await loadSoundsFile(BASE);
    this.dirty = false;
    await this.listFiles();
  }

  async listFiles(): Promise<void> {
    try {
      this.files = ((await (await fetch(`${BASE}__pack/sound-files`, { cache: 'no-store' })).json()) as { files: string[] }).files;
    } catch {
      this.files = [];
    }
  }

  /** the shared file changed: the test jump reads it from the browser until it is saved */
  touched(): void {
    this.dirty = true;
    try {
      window.localStorage.setItem(SOUNDS_DRAFT_KEY, JSON.stringify(this.file));
    } catch {
      /* storage blocked: a new test jump plays the saved sounds */
    }
  }

  private forgetDraft(): void {
    try {
      window.localStorage.removeItem(SOUNDS_DRAFT_KEY);
    } catch {
      /* storage blocked */
    }
  }

  /** dev server only */
  async save(): Promise<void> {
    const r = await fetch(`${BASE}__pack/sounds`, { method: 'POST', body: JSON.stringify(this.file) });
    if (!r.ok) throw new Error(await r.text());
    this.dirty = false;
    this.forgetDraft();
  }

  /** stores a sound file; returns the name it got (a number is added when the name is taken by other bytes) */
  async upload(name: string, data: Blob): Promise<string> {
    const r = await fetch(`${BASE}__pack/sound-file?name=${encodeURIComponent(name)}`, { method: 'POST', body: data });
    if (!r.ok) throw new Error(await r.text());
    const saved = await r.text();
    await this.listFiles();
    return saved;
  }

  readonly path = `public/${SOUNDS_FILE_PATH}`;
}
