// H2: ideal-jump series and tuning off the page's thread (the sim is pure, so a worker runs it as it is).
import { idealSeries, idealStats, profileFromMeters, summarize, tuneHill, type HillDefinition, type IdealJump, type IdealStats, type IdealWindMode } from '../sim';

export type SimRequest =
  | { id: number; kind: 'series'; def: HillDefinition; seeds: number; gate: number; mode: IdealWindMode }
  | { id: number; kind: 'tune'; def: HillDefinition; seeds: number };

export type SimReply =
  | { id: number; kind: 'series'; jumps: IdealJump[]; stats: IdealStats }
  | { id: number; kind: 'tune'; before: IdealStats; after: IdealStats; plsave: number; vxfinal: number };

export function runSim(r: SimRequest): SimReply {
  if (r.kind === 'series') {
    const jumps = idealSeries(profileFromMeters(r.def), r.seeds, r.mode, { gate: r.gate });
    return { id: r.id, kind: 'series', jumps, stats: summarize(jumps, r.def.hs) };
  }
  const before = idealStats(profileFromMeters(r.def), r.def.hs, r.seeds);
  // Modern A2: small generated hills (K < 60) need vxfinal below the default search range of 80
  const t = tuneHill(r.def, { seeds: r.seeds, ...(r.def.kr < 60 ? { vxMin: 30 } : {}) });
  return { id: r.id, kind: 'tune', before, after: t.stats, plsave: t.plsave, vxfinal: t.vxfinal };
}

if (typeof self !== 'undefined' && typeof (self as unknown as { document?: unknown }).document === 'undefined' && typeof postMessage === 'function') {
  self.onmessage = (e: MessageEvent<SimRequest>) => postMessage(runSim(e.data));
}
