// H1: a hill from the pack (public/hills/pack/<id>.json): hand-drawn profile SVG (grid px, physics) + PNG pictures (graphics).
// Independent of the O1 generator / kit. The config is the user's file; the panel edits it live and can write it back.
import { importPackProfile, type HillDefinition, type PackImport } from '../sim';
import { profileFromMeters } from '../sim';
import type { TrainingHill } from './session';

export { DEFAULT_VIEW, parsePackConfig, type PackConfig, type PackLayer, type PackViewCfg } from '../vector/packLayers';
import { parsePackConfig, type PackConfig } from '../vector/packLayers';

export interface PackHill {
  config: PackConfig;
  imp: PackImport;
  /** the profile SVG as read */
  svg: string;
  /** the profile offset the hill was built with */
  offset: { dx: number; dy: number };
  /** the config and the SVG as read (to see whether a file changed) */
  sig: string;
}


const NO_CACHE: RequestInit = { cache: 'no-store' };

/** SVG text -> the pack hill and the entry for the session's list */
export function buildPackHill(config: PackConfig, svg: string, offset = config.profileOffset): { pack: PackHill; hill: TrainingHill } {
  const imp = importPackProfile(svg, config.base, { id: `pack-${config.id}`, name: config.name, author: config.author, offset, startX: config.startX });
  const def: HillDefinition = { ...imp.def, scenery: { bkbright: 100, bkmirror: false } };
  // Modern: the default gate placed by hand (canvas px → sim column, moved with the profile like startX)
  if (config.modernStartX !== undefined && Number.isFinite(config.modernStartX)) def.modernStartColumn = Math.round(config.modernStartX) + (offset?.dx ?? 0);
  // Modern: the target speed at the edge set by hand (km/h)
  if (config.modernSpeedKmh !== undefined && Number.isFinite(config.modernSpeedKmh) && config.modernSpeedKmh > 0) def.modernSpeedKmh = config.modernSpeedKmh;
  if (config.modernComp) {
    const c = Object.fromEntries(Object.entries(config.modernComp).filter(([k, v]) => ['headwind', 'tailwind', 'gate'].includes(k) && Number.isFinite(v) && (v as number) >= 0));
    if (Object.keys(c).length) def.modernComp = c;
  }
  imp.def = def;
  const hill: TrainingHill = { def, profile: profileFromMeters(def) };
  // Modern (docs/10 §2): hills from the classic (SJ3-shaped) generator of step A play Modern; the take-off line is the flat table
  // itself (modernDeg 0). FIS-generator hills are Classic-only for now (their geometry was "awful to play", user 2026-11-24).
  if (config.recipe?.kind === 'classic-profile') hill.modernDeg = 0;
  return { pack: { config, imp, svg, offset: { dx: offset?.dx ?? 0, dy: offset?.dy ?? 0 }, sig: JSON.stringify(config) + svg }, hill };
}

export async function fetchPackHill(baseUrl: string, id: string): Promise<{ pack: PackHill; hill: TrainingHill }> {
  const r = await fetch(`${baseUrl}hills/pack/${id}.json`, NO_CACHE);
  if (!r.ok) throw new Error(`hills/pack/${id}.json: HTTP ${r.status}`);
  const config = parsePackConfig(await r.json());
  const s = await fetch(`${baseUrl}${config.profile}`, NO_CACHE);
  if (!s.ok) throw new Error(`${config.profile}: HTTP ${s.status}`);
  return buildPackHill(config, await s.text());
}
