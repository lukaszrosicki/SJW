// H2: the page's side of the worker (falls back to the page's own thread when workers are not available).
import type { HillDefinition, IdealWindMode } from '../sim';
import { runSim, type SimReply, type SimRequest } from './simWorker';

let worker: Worker | null | undefined;
let next = 1;
const waiting = new Map<number, (r: SimReply) => void>();

function get(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    worker = new Worker(new URL('./simWorker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<SimReply>) => {
      waiting.get(e.data.id)?.(e.data);
      waiting.delete(e.data.id);
    };
    worker.onerror = () => {
      worker = null;
    };
  } catch {
    worker = null;
  }
  return worker;
}

type Req = SimRequest extends infer T ? (T extends SimRequest ? Omit<T, 'id'> : never) : never;
function call(req: Req): Promise<SimReply> {
  const id = next++;
  const full = { ...req, id } as SimRequest;
  const w = get();
  if (!w) return new Promise((res) => setTimeout(() => res(runSim(full)), 20));
  return new Promise((res) => {
    waiting.set(id, res);
    w.postMessage(full);
  });
}

export async function simulate(def: HillDefinition, seeds: number, gate: number, mode: IdealWindMode): Promise<Extract<SimReply, { kind: 'series' }>> {
  return (await call({ kind: 'series', def, seeds, gate, mode })) as Extract<SimReply, { kind: 'series' }>;
}

export async function tune(def: HillDefinition, seeds: number): Promise<Extract<SimReply, { kind: 'tune' }>> {
  return (await call({ kind: 'tune', def, seeds })) as Extract<SimReply, { kind: 'tune' }>;
}
