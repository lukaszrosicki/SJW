// The shared lighting file of the site (fetch) and the lighting of a hill. Used by the game and the editor.
import { normalizeHillLight, normalizeLightFile, emptyLightFile, makeLighting, type LightFile, type LightStyleId, type Lighting } from './styles';
import type { VectorRecipe } from '../recipe';
import { isLightLayer, layerDepth, layerFiles, layerIds, pickVariant } from '../layerModel';
import { housingFiles } from '../glow';
import { recolourSvg } from './apply';
import type { VecLayerId } from '../types';
import { styleRules, withStyleRules } from '../style/rules';

export const LIGHT_FILE_PATH = 'palettes/light.json';

/** the editor's unsaved rules and generator colours, for its test jump (the game with ?draft=1) */
export const LIGHT_DRAFT_KEY = 'sj2027.lightDraft';

/** public/palettes/light.json; a missing or broken file gives the built-in rules and colours. `draft`: the editor's unsaved ones win */
export async function loadLightFile(base: string, draft = false): Promise<LightFile> {
  try {
    const stored = draft ? window.localStorage.getItem(LIGHT_DRAFT_KEY) : null;
    if (stored) return normalizeLightFile(JSON.parse(stored));
    const r = await fetch(`${base}${LIGHT_FILE_PATH}`, { cache: 'no-store' });
    return r.ok ? normalizeLightFile(await r.json()) : emptyLightFile();
  } catch {
    return emptyLightFile();
  }
}

/**
 * The lighting of a hill: its own style unless `style` says otherwise. A hill with a scenery style (vector.style) takes the rules
 * of the times of day from that style once it is loaded (src/vector/style/rules.ts loadStyleRules); before that, the shared rules.
 */
export function lightingOf(recipe: VectorRecipe, shared: LightFile, style?: LightStyleId | null): Lighting {
  const file = withStyleRules(shared, styleRules(recipe.style));
  const hill = normalizeHillLight(recipe.light);
  const id = style ?? hill?.style ?? 'day';
  const ids = layerIds(recipe);
  // a layer showing a summer picture of its own is not turned green
  // (sprites with a summer picture of their own count too: their layer is not turned green)
  const ownSummer = ids.filter((l) => pickVariant(recipe, l, id)?.season === 'summer' || (recipe.sprites ?? []).some((s) => s.layer === l && s.alt?.some((a) => a.season === 'summer')));
  const depths = new Map(ids.map((l) => [l, layerDepth(recipe, l)]));
  const light = makeLighting(id, file, hill, ownSummer, (l) => depths.get(l) ?? 0);
  return { ...light, key: `${light.key}|${JSON.stringify(recipe.parallax ?? null)}` };
}

/** which layer a picture file belongs to (the first one that can show it) */
export function layerOfFile(recipe: VectorRecipe, file: string): VecLayerId | null {
  return layerIds(recipe).find((l) => layerFiles(recipe, l).includes(file)) ?? null;
}

/** the text of a layer's file in the lighting; a variant that is painted for its conditions stays as it is */
export function recolourFile(recipe: VectorRecipe, light: Lighting, file: string, text: string): string {
  if (recipe.scenery) return text; // its figures come in the colours of the time of day
  const layer = layerOfFile(recipe, file) ?? 'ground';
  const v = pickVariant(recipe, layer, light.style);
  if (v?.asDrawn && v.file && [v.file, ...(recipe.clips?.[v.file]?.frames ?? [])].includes(file)) return text;
  const housing = housingFiles(recipe.glows).includes(file);
  // a picture that is a light keeps its colours, in the user's own light layers too
  if (!housing && isLightLayer(recipe, layer)) return text;
  return recolourSvg(text, layer, light, housing);
}
