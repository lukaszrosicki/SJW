// The sound of the game: it asks the director what the jump sounds like and plays it with Web Audio. Browsers keep sound
// off until the player has pressed a key or clicked, so everything starts at the first one.
import type { LightStyleId } from '../vector/light/styles';
import { DEFAULT_CONTEXT, type RenderContext, type SlotId } from './catalogue';
import { SoundBank } from './bank';
import { SoundDirector, type JumpSnapshot, type LoopRole } from './director';
import type { Reaction } from './catalogue';
import { masterBus, playShot, startLoopSound, type LoopHandle } from './player';
import { choiceIn, emptySoundsFile, normalizeHillSound, sceneSlots, slotSettings, soundScene, type SoundChoice, type SoundRole, type SoundTest, type SoundsFile } from './settings';

export interface SoundPrefs {
  muted: boolean;
  /** 0..1 */
  volume: number;
}
export const SOUND_PREFS_KEY = 'sj2027.sound';
export function parseSoundPrefs(text: string | null | undefined): SoundPrefs {
  try {
    const o = JSON.parse(text ?? '') as Partial<SoundPrefs>;
    return { muted: o.muted === true, volume: typeof o.volume === 'number' && o.volume >= 0 && o.volume <= 1 ? o.volume : 0.8 };
  } catch {
    return { muted: false, volume: 0.8 };
  }
}

export interface SoundSurroundings {
  /** the hill's config: attendance and sound */
  hill: { id: string; attendance?: unknown; sound?: unknown } | undefined;
  /** how full the stands are now; missing = the hill's own */
  attendance?: unknown;
  style: LightStyleId;
  /** the game draws precipitation */
  falling: boolean;
  paused: boolean;
}

interface Part {
  slot: SlotId;
  choice: SoundChoice;
  ctx: RenderContext;
}

/** a one-shot that is ready later than this after its moment is dropped, seconds */
const LATE = 0.4;

export class GameSound {
  private audio: { ctx: AudioContext; master: GainNode } | null = null;
  private readonly bank: SoundBank;
  private readonly director = new SoundDirector();
  private parts: Partial<Record<SoundRole, Part>> = {};
  private sig = '';
  private version = 0;
  private test: SoundTest = {};
  private shared: SoundsFile = emptySoundsFile();
  private readonly loops = new Map<LoopRole, { buffer: AudioBuffer; handle: LoopHandle }>();
  private cuts: (() => void)[] = [];
  private pending: { part: Part; at: number }[] = [];
  /** jumps that set a record, so their replay sounds the same */
  private readonly records = new Set<string>();
  /**
   * The moment the stands answer a landing (`delay` seconds from now), the same one their cheer starts at; null = a new jump.
   * The picture of the crowd listens to it, also while the sound is still off or muted.
   */
  onReaction: (reaction: { kind: Reaction; delay: number } | null) => void = () => {};
  /** what has started to play, newest last (checks in the browser) */
  readonly played: string[] = [];

  constructor(base: string, private prefs: SoundPrefs) {
    this.bank = new SoundBank(base);
    // no frames come in a hidden tab, so update() cannot do it; a pause is told by update()
    document.addEventListener('visibilitychange', () => document.hidden && this.hold(true));
  }

  /** call from a key press or a click */
  unlock(): void {
    if (!this.audio) {
      if (typeof AudioContext === 'undefined') return;
      const ctx = new AudioContext();
      const master = masterBus(ctx);
      master.gain.value = this.loudness();
      this.audio = { ctx, master };
    }
  }

  private loudness(): number {
    return this.prefs.muted ? 0 : this.prefs.volume;
  }

  setPrefs(p: SoundPrefs): void {
    this.prefs = p;
    if (this.audio) this.audio.master.gain.setTargetAtTime(this.loudness(), this.audio.ctx.currentTime, 0.03);
  }

  setShared(file: SoundsFile): void {
    this.shared = file;
    this.version++;
  }

  setTest(test: SoundTest): void {
    this.test = test;
    this.version++;
  }

  private hold(on: boolean): void {
    const ctx = this.audio?.ctx;
    if (!ctx) return;
    if (on && ctx.state === 'running') void ctx.suspend();
    else if (!on && ctx.state === 'suspended') void ctx.resume().catch(() => {});
  }

  /** which slot plays each part in this hill and light; the sounds are made ahead */
  private cast(w: SoundSurroundings): void {
    const sig = `${this.version}|${w.hill?.id}|${JSON.stringify([w.attendance ?? w.hill?.attendance, w.hill?.sound])}|${w.style}|${w.falling}`;
    if (sig === this.sig) return;
    this.sig = sig;
    const scene = soundScene({ attendance: w.attendance ?? w.hill?.attendance, sound: w.hill?.sound }, w.style, w.falling, this.test);
    const own = normalizeHillSound(w.hill?.sound).slots;
    const ctx: RenderContext = { inrun: scene.inrun, stands: scene.attendance === 'empty' ? DEFAULT_CONTEXT.stands : scene.attendance };
    this.parts = {};
    for (const [role, slot] of Object.entries(sceneSlots(scene)) as [SoundRole, SlotId][]) {
      const choice = choiceIn(slotSettings(slot, this.shared.slots, own).settings, w.style);
      this.parts[role] = { slot, choice, ctx };
      this.bank.prepare(slot, choice, ctx);
    }
  }

  /** once a frame */
  update(snap: JumpSnapshot, w: SoundSurroundings): void {
    this.cast(w);
    const jump = snap.jump.replace(/^replay /, '').replace(/ \d+$/, '');
    if (snap.record) this.records.add(jump);
    const audio = this.audio;
    this.hold(w.paused);
    if (w.paused) return;
    const frame = this.director.step(snap.jump.startsWith('replay ') && this.records.has(jump) ? { ...snap, record: true } : snap);
    if (frame.cut) this.onReaction(null);
    for (const s of frame.shots) if (s.role.startsWith('cheer.')) this.onReaction({ kind: s.role.slice('cheer.'.length) as Reaction, delay: s.delay });
    if (!audio) return;
    if (frame.cut) {
      for (const c of this.cuts) c();
      this.cuts = [];
      this.pending = [];
    }
    const now = audio.ctx.currentTime;
    for (const s of frame.shots) {
      const part = this.parts[s.role];
      if (part) this.pending.push({ part, at: now + s.delay });
    }
    this.pending = this.pending.filter(({ part, at }) => {
      if (now < at) return true;
      const buffer = this.bank.get(audio.ctx, part.slot, part.choice, part.ctx);
      if (buffer === undefined) return now - at < LATE;
      if (buffer) {
        this.note(part.slot);
        this.cuts.push(playShot(audio.ctx, audio.master, buffer, part.choice.volume));
        if (this.cuts.length > 8) this.cuts.shift();
      }
      return false;
    });
    for (const [role, mix] of Object.entries(frame.loops) as [LoopRole, (typeof frame.loops)[LoopRole]][]) {
      const part = this.parts[role];
      const buffer = part ? this.bank.get(audio.ctx, part.slot, part.choice, part.ctx) : null;
      let cur = this.loops.get(role);
      if (cur && buffer !== undefined && cur.buffer !== buffer) {
        cur.handle.stop();
        this.loops.delete(role);
        cur = undefined;
      }
      // a loop that is not heard is not started (and not kept running for nothing)
      if (!cur && buffer && mix.gain > 0.001) {
        this.note(part!.slot);
        cur = { buffer, handle: startLoopSound(audio.ctx, audio.master, buffer) };
        this.loops.set(role, cur);
      }
      cur?.handle.set({ ...mix, gain: mix.gain * (part?.choice.volume ?? 1) });
    }
  }

  private note(slot: string): void {
    this.played.push(slot);
    if (this.played.length > 40) this.played.shift();
  }
}
