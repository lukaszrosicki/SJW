// The sounds ready to play: generated ones come from the worker, the user's files from public/sounds/files. Each is made
// once; a file that cannot be read is silence.
import { DEFAULT_CONTEXT, renderKey, slotById, type RenderContext, type SlotId } from './catalogue';
import type { Pcm } from './dsp';
import { toAudioBuffer } from './player';
import { SOUND_FILES_DIR, parseSoundsFile, emptySoundsFile, SOUNDS_DRAFT_KEY, SOUNDS_FILE_PATH, type SoundChoice, type SoundsFile } from './settings';
import type { SynthReply, SynthRequest } from './synthWorker';

/** the shared sounds; `draft` (the editor's test jump) takes the unsaved ones kept in the browser */
export async function loadSoundsFile(base: string, draft = false): Promise<SoundsFile> {
  if (draft) {
    try {
      const d = window.localStorage.getItem(SOUNDS_DRAFT_KEY);
      if (d) return parseSoundsFile(JSON.parse(d));
    } catch {
      /* storage blocked or broken: the saved file */
    }
  }
  try {
    const r = await fetch(`${base}${SOUNDS_FILE_PATH}`, { cache: 'no-store' });
    return r.ok ? parseSoundsFile(await r.json()) : emptySoundsFile();
  } catch {
    return emptySoundsFile();
  }
}

export class SoundBank {
  private readonly made = new Map<string, Promise<Pcm | ArrayBuffer | null>>();
  private readonly buffers = new Map<string, AudioBuffer | null>();
  private readonly asked = new Set<string>();
  private worker: Worker | null = null;
  private nextId = 1;
  private readonly waiting = new Map<number, (r: SynthReply) => void>();

  constructor(private readonly base: string) {}

  /** what a choice of a slot is, or null when it is silent */
  private keyOf(id: SlotId, c: SoundChoice, ctx: RenderContext): string | null {
    if (c.pick === 'off') return null;
    if (c.pick === 'file') return c.file ? `file|${c.file}` : null;
    return renderKey(slotById(id), c.pick, ctx);
  }

  private synth(req: Omit<SynthRequest, 'id'>): Promise<Pcm | null> {
    if (typeof Worker === 'undefined') return Promise.resolve(slotById(req.slot).render(req.which, req.ctx));
    if (!this.worker) {
      this.worker = new Worker(new URL('./synthWorker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (e: MessageEvent<SynthReply>) => {
        this.waiting.get(e.data.id)?.(e.data);
        this.waiting.delete(e.data.id);
      };
    }
    const id = this.nextId++;
    return new Promise((done) => {
      this.waiting.set(id, (r) => {
        if (r.error) console.warn('[sound]', req.slot, r.error);
        done(r.pcm ?? null);
      });
      this.worker!.postMessage({ id, ...req });
    });
  }

  private make(key: string, id: SlotId, c: SoundChoice, ctx: RenderContext): Promise<Pcm | ArrayBuffer | null> {
    let p = this.made.get(key);
    if (!p) {
      p = c.pick === 'file'
        ? fetch(`${this.base}${SOUND_FILES_DIR}/${c.file}`)
            .then((r) => (r.ok ? r.arrayBuffer() : null))
            .catch(() => null)
        : this.synth({ slot: id, which: c.pick as 'a' | 'b', ctx });
      this.made.set(key, p);
    }
    return p;
  }

  /** starts making a sound without waiting for it */
  prepare(id: SlotId, c: SoundChoice, ctx: RenderContext = DEFAULT_CONTEXT): void {
    const key = this.keyOf(id, c, ctx);
    if (key) void this.make(key, id, c, ctx);
  }

  /**
   * The buffer of a choice: null = silent (switched off, or a broken file), undefined = not ready yet (it is being made;
   * ask again later).
   */
  get(audio: BaseAudioContext, id: SlotId, c: SoundChoice, ctx: RenderContext = DEFAULT_CONTEXT): AudioBuffer | null | undefined {
    const key = this.keyOf(id, c, ctx);
    if (!key) return null;
    const have = this.buffers.get(key);
    if (have !== undefined) return have;
    if (!this.asked.has(key)) {
      this.asked.add(key);
      void this.finish(audio, key, this.make(key, id, c, ctx));
    }
    return undefined;
  }

  /** the same, waiting until it is ready (the editor's preview) */
  async load(audio: BaseAudioContext, id: SlotId, c: SoundChoice, ctx: RenderContext = DEFAULT_CONTEXT): Promise<AudioBuffer | null> {
    const key = this.keyOf(id, c, ctx);
    if (!key) return null;
    const have = this.buffers.get(key);
    if (have !== undefined) return have;
    this.asked.add(key);
    return this.finish(audio, key, this.make(key, id, c, ctx));
  }

  private async finish(audio: BaseAudioContext, key: string, p: Promise<Pcm | ArrayBuffer | null>): Promise<AudioBuffer | null> {
    const raw = await p;
    let b: AudioBuffer | null = null;
    try {
      // decodeAudioData empties the bytes it is given: hand it a copy
      if (raw instanceof ArrayBuffer) b = await audio.decodeAudioData(raw.slice(0));
      else if (raw) b = toAudioBuffer(audio, raw);
    } catch (e) {
      console.warn('[sound] cannot read', key, e);
    }
    this.buffers.set(key, b);
    return b;
  }

  /** a file changed on disk (the editor uploaded one under a used name) */
  forget(file: string): void {
    const key = `file|${file}`;
    this.made.delete(key);
    this.buffers.delete(key);
    this.asked.delete(key);
  }
}
