// SPDX-License-Identifier: GPL-3.0-or-later
// The light rules of a style's times of day (public/styles/<id>.json "times", docs/20_STYL.md) for the game's lighting: a hill
// with vector.style takes its dusk, night, morning, overcast and fog colours from its style instead of the shared rules.
// Reads the raw file (no poly-style.js needed, the game does not load the generators' scripts). The day is the palette itself.
import { RULE_STYLES, normalizeRule, type LightFile, type RuleStyleId, type LightRule } from '../light/styles';
import { STYLES_PATH, styleLoaded } from './load';

export type StyleRules = Partial<Record<RuleStyleId, Partial<LightRule>>>;

const loaded = new Map<string, StyleRules>();
const pending = new Map<string, Promise<StyleRules | null>>();

/** the rules of the times in a style file (anything else in the file is ignored) */
export function rulesOfStyle(raw: unknown): StyleRules {
  const times = (raw as { times?: Record<string, Partial<LightRule>> } | null)?.times ?? {};
  const out: StyleRules = {};
  for (const t of RULE_STYLES) {
    const r = normalizeRule(times[t]);
    if (Object.keys(r).length) out[t] = r;
  }
  return out;
}

/** fetches a style's rules once; a missing style gives null (the hill keeps the shared rules) */
export function loadStyleRules(base: string, id: string): Promise<StyleRules | null> {
  if (!/^[a-z0-9-]+$/.test(id)) return Promise.resolve(null);
  let p = pending.get(id);
  if (!p) {
    p = fetch(`${base}${STYLES_PATH}${id}.json`, { cache: 'no-store' })
      .then(async (r) => (r.ok ? rulesOfStyle(await r.json()) : null))
      .catch(() => null)
      .then((rules) => {
        if (rules) loaded.set(id, rules);
        else pending.delete(id);
        return rules;
      });
    pending.set(id, p);
  }
  return p;
}

/** the rules of a style already loaded (by loadStyleRules or the editor's loadStyle); undefined = not known yet */
export function styleRules(id: string | undefined): StyleRules | undefined {
  if (!id) return undefined;
  const own = loaded.get(id);
  if (own) return own;
  const full = styleLoaded(id);
  return full ? rulesOfStyle(full) : undefined;
}

/** for tests */
export function rememberStyleRules(id: string, rules: StyleRules): void {
  loaded.set(id, rules);
}

/** the shared lighting file with the style's rules over its own (the style wins: it is the look chosen for the hill) */
export function withStyleRules(file: LightFile, rules: StyleRules | undefined): LightFile {
  if (!rules) return file;
  const out: LightFile['rules'] = { ...file.rules };
  for (const t of RULE_STYLES) if (rules[t]) out[t] = { ...file.rules[t], ...rules[t] };
  return { ...file, rules: out };
}
