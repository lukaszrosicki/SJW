// The jumper's outfit and outline on screen (render only): the stored choice, or a competitor's own during a competition.
import type { CompetitionGame } from '../game/competitionGame';
import { CPU_LOOK } from '../game/profiles';
import { parseLook, prefsFrom, sameLook, serializeLook, LOOK_KEY, type LookPrefs } from '../game/render/jumper/look';
import { DEFAULT_LOOK } from '../game/render/jumper/wardrobe';
import type { PackRenderer } from '../game/render/pack/renderer';
import type { KeyValueStore } from '../game/session';
import { LOOK_EVENT, setCurrentPrefs } from '../ui/lookControls';

export type Look = Awaited<ReturnType<typeof createLook>>;

export async function createLook(renderer: PackRenderer, store: KeyValueStore | null, search: string) {
  // the stored choice, ?look= / ?outline= on top
  let prefs = prefsFrom(search, store?.getItem(LOOK_KEY) ?? null);
  setCurrentPrefs(prefs);
  await renderer.setLook(prefs);
  const apply = (p: LookPrefs): void => {
    prefs = p;
    setCurrentPrefs(p);
    void renderer.setLook(p);
  };
  window.addEventListener(LOOK_EVENT, (e) => apply((e as CustomEvent<LookPrefs>).detail));
  /** the outfit drawn now: in a competition the jumper's own (step 4b), else the stored choice (F1) */
  let drawn = '';
  return {
    get prefs(): LookPrefs {
      return prefs;
    },
    /** the outfit on the hill, as text */
    get shown(): string {
      return drawn || serializeLook(prefs.look);
    },
    apply,
    /** `competition`: the one on screen (null in training and in a replay); `training`: the player's outfit, unless the panel chose one */
    sync(competition: CompetitionGame | null, training: string | null = null): void {
      const own = competition ? competition.shownLook(CPU_LOOK) : null;
      if (competition && own === null) return; // a table is up: keep the last one
      const want = own ?? (training && sameLook(prefs.look, DEFAULT_LOOK) ? training : serializeLook(prefs.look));
      if (want === drawn) return;
      drawn = want;
      void renderer.setLook({ ...prefs, look: parseLook(want) });
    },
  };
}
