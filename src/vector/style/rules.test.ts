import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { lightingOf } from '../light/load';
import { DEFAULT_RULES, emptyLightFile, ruleOf } from '../light/styles';
import { normalizeVector } from '../recipe';
import { rememberStyleRules, rulesOfStyle, styleRules, withStyleRules } from './rules';

const alpine = JSON.parse(readFileSync('src/vector/style/fixtures/alpine.json', 'utf8'));

describe('style rules of the times of day', () => {
  it('reads the rules of a style file, without the sky', () => {
    const r = rulesOfStyle(alpine);
    expect(r.dusk?.light).toBe(alpine.times.dusk.light.toUpperCase());
    expect(r.night?.saturation).toBe(alpine.times.night.saturation);
    expect(Object.keys(r.dusk ?? {})).not.toContain('sky');
  });

  it('the style wins over the shared rules, the rest of the shared rule stays', () => {
    const file = { ...emptyLightFile(), rules: { dusk: { light: '#000000', mist: 3 } } };
    const out = ruleOf(withStyleRules(file, rulesOfStyle(alpine)), 'dusk');
    expect(out.light).toBe(alpine.times.dusk.light.toUpperCase());
    expect(out.mist).toBe(3);
    expect(out.airAmount).toBe(DEFAULT_RULES.dusk.airAmount);
  });

  it('every style in public/styles has its own dusk and night', () => {
    const ids = JSON.parse(readFileSync('public/styles/index.json', 'utf8')).styles as string[];
    for (const id of ids) {
      const r = rulesOfStyle(JSON.parse(readFileSync(`public/styles/${id}.json`, 'utf8')));
      expect(r.dusk?.light, id).toBeTruthy();
      expect(r.night?.light, id).toBeTruthy();
    }
  });

  it('a hill with a loaded style is lit by it; without a style the lighting is as before', () => {
    rememberStyleRules('alpine', rulesOfStyle(alpine));
    expect(styleRules('alpine')).toBeTruthy();
    const plain = normalizeVector(undefined, 1);
    const styled = { ...plain, style: 'alpine' };
    const a = lightingOf(plain, emptyLightFile(), 'dusk');
    const b = lightingOf(styled, emptyLightFile(), 'dusk');
    expect(a.key).not.toBe(b.key);
    expect(lightingOf(plain, emptyLightFile(), 'day').key).toBe(lightingOf(styled, emptyLightFile(), 'day').key);
  });
});
