// Computes the sounds off the page's thread: a big crowd takes about a second.
import { slotById, type RenderContext, type SlotId } from './catalogue';
import type { Proposal } from './sounds/snow';
import type { Pcm } from './dsp';

export interface SynthRequest {
  id: number;
  slot: SlotId;
  which: Proposal;
  ctx: RenderContext;
}
export interface SynthReply {
  id: number;
  pcm?: Pcm;
  error?: string;
}

if (typeof self !== 'undefined' && typeof (self as unknown as { document?: unknown }).document === 'undefined' && typeof postMessage === 'function') {
  self.onmessage = (e: MessageEvent<SynthRequest>) => {
    const { id, slot, which, ctx } = e.data;
    try {
      const pcm = slotById(slot).render(which, ctx);
      (postMessage as (m: SynthReply, t: ArrayBuffer[]) => void)({ id, pcm }, pcm.map((c) => c.buffer as ArrayBuffer));
    } catch (err) {
      (postMessage as (m: SynthReply) => void)({ id, error: String(err) });
    }
  };
}
