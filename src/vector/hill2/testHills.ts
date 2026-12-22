// Scenery 2.0 tests: the representative hills of docs/scenery/AUDIT.md §3 from src/testdata (Node only, not used by the game).
import { readFileSync } from 'node:fs';
import { buildPackHill } from '../../game/pack';
import { parsePackConfig } from '../packLayers';
import { frameFrom } from '../hillScene';
import type { SceneFrame } from '../frame';

export function loadTestHill(id: string) {
  const cfg = parsePackConfig(JSON.parse(readFileSync(`src/testdata/pack/${id}.json`, 'utf8')));
  const svg = readFileSync(`src/testdata/${cfg.profile}`, 'utf8');
  const { pack, hill } = buildPackHill(cfg, svg);
  const frame = frameFrom(pack.imp, svg, cfg, { w: 320, h: 200 }) as SceneFrame;
  return { cfg, svg, pack, hill, frame };
}
