// A copy of everything the player has in this browser (careers, cups, profiles, records, settings) as one text file, and back.
// The saves go in as they are: each keeps its own version number, and the game migrates or refuses it when it reads it.

export const BACKUP_VERSION = 1;
const FORMAT = 'ski-jump-world-backup';
const PREFIX = 'sj2027.';
/** what is not the player's progress: drafts of the editors and the test of the storage */
const SKIP = /draft$|^sj2027\.probe$/i;

export interface Backup { format: typeof FORMAT; version: number; saved: string; data: Record<string, string> }
/** the part of Storage a backup needs */
export type BackupStore = Pick<Storage, 'length' | 'key' | 'getItem' | 'setItem' | 'removeItem'>;

const isOurs = (key: string): boolean => key.startsWith(PREFIX) && !SKIP.test(key);
const keysOf = (store: BackupStore): string[] => Array.from({ length: store.length }, (_, i) => store.key(i) ?? '').filter(isOurs).sort();

export function makeBackup(store: BackupStore, saved: string): Backup {
  return { format: FORMAT, version: BACKUP_VERSION, saved, data: Object.fromEntries(keysOf(store).map((k) => [k, store.getItem(k) ?? ''])) };
}

export function parseBackup(text: string): Backup | { error: string } {
  let raw: Partial<Backup> | null;
  try {
    raw = JSON.parse(text) as Partial<Backup> | null;
  } catch {
    return { error: 'Plik nie jest poprawnym JSON.' };
  }
  if (!raw || raw.format !== FORMAT || !raw.data || typeof raw.data !== 'object') return { error: 'To nie jest kopia zapisów tej gry.' };
  if (typeof raw.version !== 'number' || raw.version > BACKUP_VERSION) return { error: 'Kopia pochodzi z nowszej wersji gry.' };
  const data = Object.fromEntries(Object.entries(raw.data).filter(([k, v]) => isOurs(k) && typeof v === 'string'));
  if (!Object.keys(data).length) return { error: 'Kopia jest pusta.' };
  return { format: FORMAT, version: raw.version, saved: typeof raw.saved === 'string' ? raw.saved.slice(0, 10) : '', data };
}

/** what a copy holds, for the question before it replaces the present saves */
export function backupSummary(b: Backup): string {
  const count = (start: string): number => Object.keys(b.data).filter((k) => k.startsWith(PREFIX + start)).length;
  const parts = [
    count('career.') ? `kariery: ${count('career.')}` : '',
    count('season') ? 'Puchar Świata' : '',
    count('fourhills') ? 'Turniej 4 Skoczni' : '',
    count('flying') ? 'Puchar w lotach' : '',
    count('summer') ? 'Puchar Letni' : '',
    count('teamcup') ? 'Puchar Drużynowy' : '',
    count('hr.') ? `rekordy skoczni: ${count('hr.')}` : '',
    count('profiles') ? 'skoczkowie' : '',
  ].filter(Boolean);
  return parts.join(', ') || 'same ustawienia';
}

/** the copy takes the place of all present saves; when the storage refuses, they come back and the answer is false */
export function restoreBackup(store: BackupStore, b: Backup): boolean {
  const before = makeBackup(store, '');
  const put = (data: Record<string, string>): void => {
    for (const k of keysOf(store)) store.removeItem(k);
    for (const [k, v] of Object.entries(data)) store.setItem(k, v);
  };
  try {
    put(b.data);
    return true;
  } catch {
    put(before.data);
    return false;
  }
}
