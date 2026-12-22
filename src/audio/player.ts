// The Web Audio side: it turns generated samples into buffers, runs loops whose loudness, pitch and brightness follow the
// jump, and fires one-shots. It knows nothing about the game.
import { SR, type Pcm } from './dsp';
import type { LoopMix } from './mix';

export interface LoopHandle {
  /** changes glide over about `glide` seconds, so they never click */
  set(mix: Partial<LoopMix>, glide?: number): void;
  stop(fade?: number): void;
}

export function toAudioBuffer(ctx: BaseAudioContext, pcm: Pcm): AudioBuffer {
  const b = ctx.createBuffer(pcm.length, pcm[0]!.length, SR);
  pcm.forEach((c, i) => b.getChannelData(i).set(c));
  return b;
}

/** a loop through its own low-pass and gain; it starts silent unless `mix.gain` says otherwise */
export function startLoopSound(ctx: BaseAudioContext, out: AudioNode, buffer: AudioBuffer, mix: Partial<LoopMix> = {}): LoopHandle {
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  const low = ctx.createBiquadFilter();
  low.type = 'lowpass';
  low.Q.value = 0.5;
  low.frequency.value = mix.cutoff ?? 16000;
  const gain = ctx.createGain();
  gain.gain.value = 0;
  src.playbackRate.value = mix.rate ?? 1;
  src.connect(low).connect(gain).connect(out);
  // two loops started together should not march in step
  src.start(0, Math.random() * buffer.duration);
  let stopped = false;
  const handle: LoopHandle = {
    set(m, glide = 0.06) {
      if (stopped) return;
      const now = ctx.currentTime;
      if (m.gain !== undefined) gain.gain.setTargetAtTime(m.gain, now, glide / 3);
      if (m.rate !== undefined) src.playbackRate.setTargetAtTime(m.rate, now, glide / 3);
      if (m.cutoff !== undefined) low.frequency.setTargetAtTime(m.cutoff, now, glide / 3);
    },
    stop(fade = 0.15) {
      if (stopped) return;
      handle.set({ gain: 0 }, fade);
      stopped = true;
      src.stop(ctx.currentTime + fade * 2);
    },
  };
  handle.set({ gain: mix.gain ?? 0 }, 0.12);
  return handle;
}

/** plays a one-shot; the returned function cuts it short */
export function playShot(ctx: BaseAudioContext, out: AudioNode, buffer: AudioBuffer, volume = 1, done?: () => void): () => void {
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const gain = ctx.createGain();
  gain.gain.value = volume;
  src.connect(gain).connect(out);
  if (done) src.onended = done;
  src.start();
  return () => {
    gain.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
    src.stop(ctx.currentTime + 0.1);
  };
}

/** the end of the chain: the master volume and a compressor that catches the sum of many loud sounds */
export function masterBus(ctx: BaseAudioContext): GainNode {
  const master = ctx.createGain();
  const limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -8;
  limit.knee.value = 8;
  limit.ratio.value = 6;
  limit.attack.value = 0.004;
  limit.release.value = 0.2;
  master.connect(limit).connect(ctx.destination);
  return master;
}
