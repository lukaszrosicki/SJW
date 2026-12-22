// H2: reading and writing the files of a hill (the dev server's endpoints from vite.config.ts) and the draft the game can play.
import { DRAFT_KEY } from '../game/assets';
import { parsePackConfig, type PackConfig } from '../vector/packLayers';
import { insertSnow } from '../../tools/lib/snowLine.mjs';
import type { Model } from './state';

const BASE = import.meta.env.BASE_URL;
const NO_CACHE: RequestInit = { cache: 'no-store' };

export async function listProfiles(): Promise<string[]> {
  try {
    return ((await (await fetch(`${BASE}profiles/index.json`, NO_CACHE)).json()) as { profiles: string[] }).profiles;
  } catch {
    return [];
  }
}

export async function listHills(): Promise<string[]> {
  try {
    return ((await (await fetch(`${BASE}hills/pack/index.json`, NO_CACHE)).json()) as { hills: string[] }).hills;
  } catch {
    return [];
  }
}

export async function fetchProfile(name: string): Promise<string> {
  const r = await fetch(`${BASE}profiles/${name}.svg`, NO_CACHE);
  if (!r.ok) throw new Error(`profiles/${name}.svg: HTTP ${r.status}`);
  return r.text();
}

export async function fetchHill(id: string): Promise<{ cfg: PackConfig; svg: string; profileName: string }> {
  const r = await fetch(`${BASE}hills/pack/${id}.json`, NO_CACHE);
  if (!r.ok) throw new Error(`hills/pack/${id}.json: HTTP ${r.status}`);
  const cfg = parsePackConfig(await r.json());
  const profileName = cfg.profile.replace(/^profiles\//, '').replace(/\.svg$/, '');
  return { cfg, svg: await fetchProfile(profileName), profileName };
}

/** is the dev server's write endpoint there? (not in a build) */
export async function canSave(): Promise<boolean> {
  try {
    return (await fetch(`${BASE}__pack/ping`, NO_CACHE)).ok;
  } catch {
    return false;
  }
}

async function post(url: string, body: BodyInit): Promise<void> {
  const r = await fetch(`${BASE}${url}`, { method: 'POST', body });
  if (!r.ok) throw new Error(`${url}: ${r.status} ${await r.text()}`);
}

export const configJson = (m: Model): string => `${JSON.stringify(m.cfg, null, 2)}\n`;

export function download(name: string, text: string, type = 'application/json'): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
}

export interface SaveReport {
  written: string[];
}

/** writes public/hills/pack/<id>.json (+ index.json entry), the profile SVG when it changed and the PNGs that came from disk */
export async function saveModel(m: Model, pngs: ReadonlyMap<string, Blob>): Promise<SaveReport> {
  const written: string[] = [];
  const used = new Set(m.cfg.layers.map((l) => l.file));
  for (const [file, blob] of pngs) {
    if (!used.has(file)) continue;
    await post(`__pack/png?name=${encodeURIComponent(file)}`, blob);
    written.push(`public/assets/png/${file}`);
  }
  if (m.svgDirty) {
    await post(`__pack/profile?name=${encodeURIComponent(m.profileName)}`, m.svg);
    written.push(`profiles/${m.profileName}.svg`);
    m.svgDirty = false;
  }
  await post(`__pack/save?id=${encodeURIComponent(m.cfg.id)}`, configJson(m));
  written.push(`public/hills/pack/${m.cfg.id}.json`, 'public/hills/pack/index.json');
  return { written };
}

/** removes the hill's JSON and its list entry (and the profile SVG when asked and unused by other hills); PNGs stay */
export async function deleteHill(id: string, withProfile: boolean): Promise<{ removed: string; profile: string }> {
  const r = await fetch(`${BASE}__pack/delete?id=${encodeURIComponent(id)}&profile=${withProfile ? 1 : 0}`, { method: 'POST' });
  if (!r.ok) throw new Error(`${r.status} ${await r.text()}`);
  return (await r.json()) as { removed: string; profile: string };
}

/** the SVG alone (snow line written into it) */
export async function saveProfileOnly(m: Model): Promise<void> {
  await post(`__pack/profile?name=${encodeURIComponent(m.profileName)}`, m.svg);
  m.svgDirty = false;
}

/** the hill as it is now, for the game (`?draft=1`): same origin, so localStorage carries it */
export function writeDraft(m: Model): boolean {
  try {
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ config: m.cfg, svg: m.svg }));
    return true;
  } catch {
    return false;
  }
}

export { insertSnow };
