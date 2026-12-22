// H2: the PNG layers the editor shows: files from public/assets/png and the ones you add from disk (kept as blobs until saved).
export class Images {
  private map = new Map<string, HTMLImageElement | null>();
  private pending = new Map<string, Promise<HTMLImageElement | null>>();
  /** PNGs added from disk that are not in assets/png yet */
  readonly custom = new Map<string, Blob>();
  private bust = Date.now();

  constructor(private onLoad: () => void) {}

  get(file: string): HTMLImageElement | null {
    const hit = this.map.get(file);
    if (hit !== undefined) return hit;
    void this.load(file);
    return null;
  }

  size(file: string): { w: number; h: number } | null {
    const i = this.map.get(file);
    return i ? { w: i.naturalWidth, h: i.naturalHeight } : null;
  }

  load(file: string): Promise<HTMLImageElement | null> {
    let p = this.pending.get(file);
    if (!p) {
      p = (async () => {
        const blob = this.custom.get(file);
        const img = new Image();
        img.src = blob ? URL.createObjectURL(blob) : `${import.meta.env.BASE_URL}assets/png/${file}?v=${this.bust}`;
        try {
          await img.decode();
          this.map.set(file, img);
        } catch {
          this.map.set(file, null);
        }
        this.onLoad();
        return this.map.get(file) ?? null;
      })();
      this.pending.set(file, p);
    }
    return p;
  }

  /** a PNG the user picked from disk (replaces a file of the same name in this session) */
  async addBlob(file: string, blob: Blob): Promise<void> {
    this.custom.set(file, blob);
    this.map.delete(file);
    this.pending.delete(file);
    await this.load(file);
  }

  reloadAll(): void {
    this.bust = Date.now();
    for (const f of [...this.map.keys()]) {
      if (this.custom.has(f)) continue;
      this.map.delete(f);
      this.pending.delete(f);
    }
    this.onLoad();
  }
}

export async function listPngs(): Promise<string[]> {
  try {
    const idx = (await (await fetch(`${import.meta.env.BASE_URL}assets/png/index.json?v=${Date.now()}`, { cache: 'no-store' })).json()) as {
      files?: string[];
      front?: Record<string, Record<string, string>>;
      back?: Record<string, Record<string, string>>;
    };
    if (idx.files) return [...idx.files].sort();
    const all = new Set<string>();
    for (const m of [idx.front ?? {}, idx.back ?? {}]) for (const v of Object.values(m)) for (const f of Object.values(v)) all.add(f);
    return [...all].sort();
  } catch {
    return [];
  }
}
