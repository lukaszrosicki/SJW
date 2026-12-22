// The player's own athlete pack, kept in the browser (localStorage). Pure: the store is passed in.
import { parseAthletePack, type AthletePack } from '../sim/competition';
import type { KeyValueStore } from './session';

export const ATHLETE_PACK_KEY = 'sj2027.athletePack';

export function loadAthletePack(store: KeyValueStore | null): AthletePack | null {
  try {
    const raw = store?.getItem(ATHLETE_PACK_KEY);
    if (!raw) return null;
    const r = parseAthletePack(JSON.parse(raw));
    return 'pack' in r ? r.pack : null;
  } catch {
    return null;
  }
}

export function saveAthletePack(store: KeyValueStore | null, pack: AthletePack | null): void {
  try {
    if (!store) return;
    if (pack) store.setItem(ATHLETE_PACK_KEY, JSON.stringify(pack));
    else store.setItem(ATHLETE_PACK_KEY, ''); // KeyValueStore has no removeItem; an empty value reads as "no pack"
  } catch {
    /* full or blocked storage: the pack lives for this session only */
  }
}
