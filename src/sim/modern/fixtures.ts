// Modern test/report fixtures: generator A's classic (SJ3-shaped) presets turned into tracks the same way the game does
// (params → profile SVG at the grid scale of K → pack import → HillDefinition.profile in metres). Test-only: imports editor code.
import { buildClassic, classicGeom, type ClassicParams } from '../hillgen/classicProfile';
import { geomSvg } from '../hillgen/profileGeom';
import { classicPresetById } from '../hillgen/classicPresets';
import { importPackProfile, profileFromMeters, type HillDefinition, type HillProfile } from '../hill';
import type { ModernJumpParams } from './jump';
import { placeGates } from './gates';
import { trackFromProfile, type ModernTrack } from './track';

export interface FixtureHill {
  def: HillDefinition;
  profile: HillProfile;
  track: ModernTrack;
}

export function defFromClassic(id: string, params: ClassicParams): HillDefinition {
  const res = buildClassic(params);
  const out = geomSvg(classicGeom(res), { mPerUnit: res.r.mPerUnit, generator: 'classic-profile' });
  const pk = Math.round(4 * res.r.mPerUnit * 10000) / 10000;
  const imp = importPackProfile(out.svg, { kr: res.r.k, hs: res.r.hs, pk, plsave: 0.32, vxfinal: 145, gates: 30 }, { id, name: params.name, author: '', startX: out.startX });
  return { ...imp.def, scenery: { bkbright: 100, bkmirror: false } };
}

export function fixture(id: string, params: ClassicParams, p: Omit<ModernJumpParams, 'gate'> = {}): FixtureHill {
  const def = defFromClassic(id, params);
  // classic profiles: the take-off line is the table itself (flat), no design angle (docs/10 §3)
  const track = placeGates(trackFromProfile(def.id, def.profile, def.kr, def.hs, 0), p);
  return { def, profile: profileFromMeters(def), track };
}

const preset = (id: string): ClassicParams => (classicPresetById(id) as { params: ClassicParams }).params;

/** the Modern hill set = generator A's classic presets (the pack hills k15 … k240 are built from the same parameters) */
export const MODERN_HILLS: { id: string; params: ClassicParams }[] = ['k15', 'k40', 'k90', 'k120', 'k185', 'k240'].map((id) => ({ id, params: preset(id) }));
