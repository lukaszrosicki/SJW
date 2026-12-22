// The sound and its two controls on the page. It only listens to the session (src/audio).
import { loadSoundsFile } from '../audio/bank';
import { GameSound, SOUND_PREFS_KEY, parseSoundPrefs } from '../audio/gameSound';
import { ATTENDANCES, INRUN_SURFACES, PRECIPS, type SoundTest } from '../audio/settings';
import type { PackRenderer } from '../game/render/pack/renderer';
import type { KeyValueStore } from '../game/session';
import { $ } from './dom';

/** ?stands= / ?track= / ?precip= : the editor's test jump forces the surroundings the sound hears */
export function soundTestFrom(q: URLSearchParams): SoundTest {
  const among = <T extends string>(list: readonly (readonly [T, string])[], v: string | null): T | undefined => list.find(([id]) => id === v)?.[0];
  const out: SoundTest = {};
  const attendance = among(ATTENDANCES, q.get('stands'));
  const inrun = among(INRUN_SURFACES, q.get('track'));
  const precip = among(PRECIPS, q.get('precip'));
  if (attendance) out.attendance = attendance;
  if (inrun) out.inrun = inrun;
  if (precip) out.precip = precip;
  return out;
}

export type SoundControls = ReturnType<typeof createSound>;

export function createSound(renderer: PackRenderer, store: KeyValueStore | null, query: URLSearchParams) {
  let prefs = parseSoundPrefs(store?.getItem(SOUND_PREFS_KEY));
  const game = new GameSound(import.meta.env.BASE_URL, prefs);
  game.setTest(soundTestFrom(query));
  game.onReaction = (r) => renderer.crowdReact(r?.kind ?? null, r?.delay ?? 0);
  void loadSoundsFile(import.meta.env.BASE_URL, query.get('draft') === '1').then((f) => game.setShared(f));
  const show = (): void => {
    $('speaker').classList.toggle('muted', prefs.muted);
    $('speaker').setAttribute('aria-pressed', String(!prefs.muted));
    $('speaker').title = prefs.muted ? 'Włącz dźwięk (M)' : 'Wyłącz dźwięk (M)';
    $('soundBtn').textContent = prefs.muted ? 'Dźwięk: wył. (M)' : 'Dźwięk: wł. (M)';
    $<HTMLInputElement>('soundVol').value = String(Math.round(prefs.volume * 100));
  };
  const set = (patch: Partial<typeof prefs>): void => {
    prefs = { ...prefs, ...patch };
    game.setPrefs(prefs);
    try {
      store?.setItem(SOUND_PREFS_KEY, JSON.stringify(prefs));
    } catch {
      /* the choice lives for this visit only */
    }
    show();
  };
  show();
  for (const gesture of ['pointerdown', 'keydown'] as const) window.addEventListener(gesture, () => game.unlock(), { capture: true });
  return {
    game,
    set,
    get volume(): number {
      return prefs.muted ? 0 : prefs.volume;
    },
    toggleMute: (): void => set({ muted: !prefs.muted }),
  };
}
