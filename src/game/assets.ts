// Loads the hills of the pack (config + profile SVG) the game plays.
import { buildPackHill, fetchPackHill, type PackHill } from './pack';
import { parsePackConfig } from '../vector/packLayers';
import type { TrainingHill } from './session';

export interface Assets {
  hills: TrainingHill[];
  /** the hills of the pack by definition id */
  pack: Map<string, PackHill>;
  /** H1: reads the profile SVG and the config again (after editing them); the session's list entry is updated in place */
  reloadPack(defId: string): Promise<boolean>;
  /** H1: builds the hill again from the same SVG with another profile offset (px); the list entry is replaced */
  offsetPack(defId: string, offset: { dx: number; dy: number }): boolean;
}

/** H2: the editor leaves the hill being edited (config + profile SVG) here, so the game can play it before it is saved */
export const DRAFT_KEY = 'sj2027.draft';

export async function loadAssets(baseUrl: string, opts: { draft?: boolean } = {}): Promise<Assets> {
  const r = await fetch(baseUrl + 'hills/pack/index.json');
  if (!r.ok) throw new Error(`hills/pack/index.json: HTTP ${r.status}`);
  const list = (await r.json()) as { hills: string[] };
  const loaded = await Promise.all(list.hills.map((id) => fetchPackHill(baseUrl, id)));
  const hills = loaded.map((l) => l.hill);
  const pack = new Map(loaded.map((l) => [l.hill.def.id, l.pack]));
  let draftId: string | null = null;
  if (opts.draft) {
    try {
      const d = JSON.parse(window.localStorage.getItem(DRAFT_KEY) ?? 'null') as { config: unknown; svg: string } | null;
      if (d) {
        const fresh = buildPackHill(parsePackConfig(d.config), d.svg);
        draftId = fresh.hill.def.id;
        const at = hills.findIndex((h) => h.def.id === draftId);
        if (at >= 0) hills[at] = fresh.hill;
        else hills.push(fresh.hill);
        pack.set(draftId, fresh.pack);
      }
    } catch (e) {
      console.warn('[draft]', e);
    }
  }

  return {
    hills,
    pack,
    offsetPack(defId, offset) {
      const i = hills.findIndex((h) => h.def.id === defId);
      const cur = pack.get(defId);
      if (i < 0 || !cur) return false;
      if (cur.offset.dx === offset.dx && cur.offset.dy === offset.dy) return false;
      const fresh = buildPackHill(cur.config, cur.svg, offset);
      pack.set(defId, fresh.pack);
      hills[i] = fresh.hill;
      return true;
    },
    async reloadPack(defId) {
      const i = hills.findIndex((h) => h.def.id === defId);
      if (i < 0 || defId === draftId) return false; // a draft from the editor is not on disk
      const fresh = await fetchPackHill(baseUrl, defId.replace(/^pack-/, ''));
      if (pack.get(defId)?.sig === fresh.pack.sig) return false;
      pack.set(defId, fresh.pack);
      hills[i] = fresh.hill;
      return true;
    },
  };
}
