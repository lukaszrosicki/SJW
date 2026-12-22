// SPDX-License-Identifier: GPL-3.0-or-later
// The style of a hill's scenery (public/styles/<id>.json, docs/20_STYL.md): one limited palette, the snow, the fog between the
// plans, the colour grade and the generator settings. This file reads and checks a style and turns it into the colours each
// generator already takes (PolyCore palette, PolyMountains tones, PolySky tones, the TINT of the buildings).
// Classic script (file:// pages block ES module imports); needs poly-core.js. Pure and deterministic: no Math.random, no Date.
'use strict';
const PolyStyle = (() => {
  const { blend, tone } = PolyCore;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const VERSION = 2;
  /** version 1 files are read as they are; `layers` (the scene's order) came with version 2 */
  const VERSIONS = [1, 2];
  /** the ramps of the palette and their lengths, every ramp from shadow to light */
  const RAMPS = { sky: 4, snow: 4, rock: 4, forest: 4, grass: 4, water: 4, wood: 2, roof: 2, wall: 2, accent: 2 };
  const MIN_COLOURS = 24, MAX_COLOURS = 32;
  /**
   * A palette file (public/palettes/<id>.json), named by a style as `"palette": "<id>"`: longer ramps and more materials.
   * The generators take the tones of RAMPS from it (`BASE` says which); the rest is in `style.full` for the drawing to come.
   */
  const FULL = { sky: 7, snow: 7, rock: 7, rock2: 7, forest: 7, forest2: 7, grass: 7, water: 7, wood: 5, roof: 5, wall: 5, accent: 4, concrete: 6, steel: 6, matting: 6 };
  const BASE = { sky: [0, 2, 4, 6], snow: [0, 2, 4, 6], rock: [0, 2, 4, 6], forest: [0, 2, 4, 6], grass: [0, 2, 4, 6], water: [0, 2, 4, 6], wood: [1, 3], roof: [1, 3], wall: [1, 3], accent: [0, 1] };
  /** ramps a palette file may have besides (docs/20 §7): the belts of the mountains and other rocks; at least 4 tones */
  const EXTRA = ['scree', 'alpine', 'dwarf', 'conifer', 'broadleaf', 'field', 'firn', 'dolomite', 'volcanic'];
  const SEASONS = ['winter', 'summer'];
  const TIMES = ['day', 'morning', 'dusk', 'night', 'overcast', 'fog'];
  /** the plans of the mountain generator, far to near; the fog of a plan is its haze (veil) and mist (band at its foot) */
  const PLANS = ['far', 'massif', 'ridge', 'low', 'side', 'valley', 'near'];
  const HEX = /^#[0-9a-f]{6}$/;
  // the keys of `layers`: what the generators make, the built-in layers of a hill and the jumper (src/vector/style/layers.ts)
  const GENERATED = ['poly-sky', 'cloud-1', 'cloud-2', 'cloud-3', 'mountain-far', 'mountain-massif', 'mountain-ridge', 'mountain-low', 'mountain-lake',
    'mountain-side', 'mountain-valley', 'mountain-near', ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => 'near-' + n), 'slope-1', 'slope-2', 'slope-3', 'slope-4', 'slope-5', 'slope-front',
    'arena-town', 'arena-back', 'arena-lights', 'arena-stands', 'arena-crowd',
    ...[1, 2, 3, 4, 5, 6].map((n) => 'mist-' + n), ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => 'copy-' + n)];
  const BUILTIN = ['sky', 'clouds', 'mtn-far', 'fog-far', 'ridges', 'fog-mid', 'valley', 'fog-valley', 'forest', 'ground', 'stadium', 'glow-back', 'hill', 'bands', 'front', 'glow-front'];
  const LAYERS = [...GENERATED, ...BUILTIN, 'jumper'];
  /** the built-in layers that may stand in front of the jumper (layerModel.ts mayCoverJumper) */
  const MAY_COVER = ['front', 'glow-back', 'glow-front'];

  // ---- colour ----
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const hex = (c) => '#' + c.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');

  function toHsl([r, g, b]) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
    if (!d) return [0, 0, l];
    const s = d / (1 - Math.abs(2 * l - 1));
    const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [(h * 60 + 360) % 360, s, l];
  }
  function fromHsl([h, s, l]) {
    const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
    const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
    return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
  }

  /**
   * The grade of a style on one colour: `saturation` scales all of it, `blueCut` takes saturation from the blues (hue 180..260)
   * only, `warmth` moves the colour towards a warm light (red up, blue down) in proportion to its brightness.
   */
  function grade(h, g) {
    if (!g) return h;
    let [hue, s, l] = toHsl(rgb(h));
    const blue = clamp(1 - Math.abs(hue - 220) / 45, 0, 1);
    s = clamp(s * (g.saturation ?? 1) * (1 - (g.blueCut ?? 0) * blue), 0, 1);
    const c = fromHsl([hue, s, l]);
    const w = (g.warmth ?? 0) * 24 * (0.4 + 0.6 * l);
    return hex([c[0] + w, c[1] + w * 0.35, c[2] - w]);
  }

  /** the same rule as applyRule in src/vector/light/styles.ts (the game's weathers); a test keeps the two equal */
  function applyRule(h, rule, depth) {
    const c = rgb(h), light = rgb(rule.light), shadow = rgb(rule.shadow), air = rgb(rule.air);
    const lum = (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
    const u = clamp((lum - 0.1) / 0.8, 0, 1), t = u * u * (3 - 2 * u);
    const haze = rule.airAmount * clamp(depth, 0, 1);
    return hex(c.map((v, k) => {
      const sat = clamp(lum * 255 + (v - lum * 255) * rule.saturation, 0, 255);
      const tinted = (sat * (shadow[k] + (light[k] - shadow[k]) * t)) / 255;
      return tinted + (air[k] - tinted) * haze;
    }));
  }

  // ---- reading and checking ----
  const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

  /** the problems of the ramps of a palette: every ramp of `shape` there, of its length, in #rrggbb */
  function checkRamps(ramps, shape, out) {
    let count = 0;
    for (const [name, len] of Object.entries(shape)) {
      const ramp = ramps[name];
      if (!Array.isArray(ramp) || ramp.length !== len) { out.push('paleta.' + name + ': ' + len + ' kolory'); continue; }
      ramp.forEach((c, i) => { if (typeof c !== 'string' || !HEX.test(c.toLowerCase())) out.push('paleta.' + name + '[' + i + ']: kolor #rrggbb'); });
      count += len;
    }
    for (const [name, ramp] of Object.entries(ramps)) {
      if (name in shape) continue;
      if (shape !== FULL || !EXTRA.includes(name)) out.push('paleta.' + name + ': nieznana rampa');
      else if (!Array.isArray(ramp) || ramp.length < 4 || ramp.some((c) => typeof c !== 'string' || !HEX.test(c.toLowerCase()))) out.push('paleta.' + name + ': co najmniej 4 kolory #rrggbb');
    }
    return count;
  }

  /** the problems of a raw style, in Polish for the editor; [] = fine. `file`: the palette file the style names */
  function validate(raw, file) {
    const out = [];
    if (!isObj(raw)) return ['styl nie jest obiektem JSON'];
    if (!VERSIONS.includes(raw.version)) out.push('nieznana wersja formatu: ' + raw.version + ' (oczekiwana ' + VERSIONS.join(' lub ') + ')');
    if (typeof raw.id !== 'string' || !/^[a-z0-9-]+$/.test(raw.id)) out.push('id: małe litery, cyfry i myślniki');
    if (typeof raw.palette === 'string') {
      if (!isObj(file) || file.id !== raw.palette || !isObj(file.ramps)) { out.push('brak pliku palety ' + raw.palette); return out; }
      checkRamps(file.ramps, FULL, out);
    } else if (isObj(raw.palette)) {
      const count = checkRamps(raw.palette, RAMPS, out);
      if (count < MIN_COLOURS || count > MAX_COLOURS) out.push('paleta ma ' + count + ' kolorów (dozwolone ' + MIN_COLOURS + '–' + MAX_COLOURS + ')');
    } else { out.push('brak palety'); return out; }
    for (const s of Object.keys(raw.seasons ?? {})) if (!SEASONS.includes(s)) out.push('seasons.' + s + ': nieznana pora roku');
    for (const t of Object.keys(raw.times ?? {})) if (!TIMES.includes(t) || t === 'day') out.push('times.' + t + ': nieznana pora dnia (dzień to sama paleta)');
    for (const [t, r] of Object.entries(raw.times ?? {})) {
      for (const k of ['light', 'shadow', 'air']) if (r?.[k] !== undefined && !HEX.test(String(r[k]).toLowerCase())) out.push('times.' + t + '.' + k + ': kolor #rrggbb');
      if (r?.sky !== undefined && (!Array.isArray(r.sky) || r.sky.length !== RAMPS.sky || r.sky.some((c) => !HEX.test(String(c).toLowerCase())))) out.push('times.' + t + '.sky: ' + RAMPS.sky + ' kolory');
    }
    for (const p of Object.keys(raw.fog?.plans ?? {})) if (!PLANS.includes(p)) out.push('fog.plans.' + p + ': nieznany plan');
    if (raw.layers !== undefined) {
      if (!Array.isArray(raw.layers)) out.push('layers: lista nazw warstw od tyłu');
      else {
        const jumper = raw.layers.indexOf('jumper');
        raw.layers.forEach((k, i) => {
          if (!LAYERS.includes(k)) out.push('layers: nieznana warstwa ' + k);
          else if (raw.layers.indexOf(k) !== i) out.push('layers: warstwa ' + k + ' dwa razy');
          else if (jumper >= 0 && i > jumper && BUILTIN.includes(k) && !MAY_COVER.includes(k)) out.push('layers: warstwa ' + k + ' nie może stać przed skoczkiem');
        });
      }
    }
    return out;
  }

  const num = (v, d, a, b) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, a, b) : d);
  const lower = (ramp) => ramp.map((c) => c.toLowerCase());

  /** a valid style with every optional field filled in; throws on a style validate() rejects */
  function normalize(raw, file) {
    const problems = validate(raw, file);
    if (problems.length) throw new Error('Zły styl: ' + problems.join('; '));
    const palette = {};
    const named = typeof raw.palette === 'string';
    const full = named ? Object.fromEntries([...Object.keys(FULL), ...EXTRA.filter((n) => file.ramps[n])].map((name) => [name, lower(file.ramps[name])])) : null;
    for (const name of Object.keys(RAMPS)) palette[name] = named ? BASE[name].map((i) => full[name][i]) : lower(raw.palette[name]);
    const g = raw.grade ?? {};
    // cover: how much snow lies on the trees, meadows and low ranges, 0..1, or a range [min, max] a hill draws from by its seed
    const cover = (v, d) => Array.isArray(v) && v.length === 2 && v.every((x) => typeof x === 'number') ? [num(Math.min(...v), 0, 0, 1), num(Math.max(...v), 0, 0, 1)] : typeof v === 'number' ? [num(v, 0, 0, 1), num(v, 0, 0, 1)] : d;
    const season = (s, d) => ({
      snowKeep: num(s?.snowKeep, d.snowKeep, 0, 1),
      cover: cover(s?.cover, d.cover),
      ice: typeof s?.ice === 'boolean' ? s.ice : d.ice,
      spriteSnow: num(s?.spriteSnow, d.spriteSnow, 0, 1),
      roofSnow: typeof s?.roofSnow === 'boolean' ? s.roofSnow : d.roofSnow,
    });
    const times = {};
    for (const t of TIMES.slice(1)) {
      const r = raw.times?.[t];
      if (!isObj(r)) continue;
      const o = {};
      for (const k of ['light', 'shadow', 'air']) if (typeof r[k] === 'string') o[k] = r[k].toLowerCase();
      for (const [k, hi] of [['airAmount', 1], ['saturation', 2], ['mist', 4]]) if (typeof r[k] === 'number') o[k] = clamp(r[k], 0, hi);
      if (Array.isArray(r.sky)) o.sky = lower(r.sky);
      times[t] = o;
    }
    const plans = {};
    for (const p of PLANS) {
      const f = raw.fog?.plans?.[p];
      if (isObj(f)) plans[p] = { ...(typeof f.haze === 'number' ? { haze: clamp(f.haze, 0, 1) } : {}), ...(typeof f.mist === 'number' ? { mist: clamp(f.mist, 0, 1) } : {}) };
    }
    return {
      version: VERSION,
      id: raw.id,
      name: typeof raw.name === 'string' ? raw.name : raw.id,
      ...(typeof raw.extends === 'string' ? { extends: raw.extends } : {}),
      ...(typeof raw.author === 'string' && raw.author ? { author: raw.author } : {}),
      ...(typeof raw.short === 'string' && raw.short ? { short: raw.short } : {}),
      palette,
      ...(named ? { paletteName: raw.palette, full } : {}),
      grade: { warmth: num(g.warmth, 0, -1, 1), blueCut: num(g.blueCut, 0, 0, 1), saturation: num(g.saturation, 1, 0, 2) },
      seasons: {
        winter: season(raw.seasons?.winter, { snowKeep: 1, spriteSnow: 0.5, roofSnow: true, cover: [0.5, 0.9], ice: false }),
        summer: season(raw.seasons?.summer, { snowKeep: 0, spriteSnow: 0, roofSnow: false, cover: [0, 0], ice: false }),
      },
      fog: { air: typeof raw.fog?.air === 'string' && HEX.test(raw.fog.air.toLowerCase()) ? raw.fog.air.toLowerCase() : null, plans },
      times,
      generators: isObj(raw.generators) ? raw.generators : {},
      ...(raw.layers?.length ? { layers: [...raw.layers] } : {}),
      // v2 extras, kept as written: the approved variants, the sprites the style uses, its fog bands and copied layers
      ...(isObj(raw.variants) ? { variants: raw.variants } : {}),
      ...(Array.isArray(raw.sprites) ? { sprites: raw.sprites.filter((x) => typeof x === 'string') } : {}),
      ...(Array.isArray(raw.mists) ? { mists: raw.mists.filter(isObj) } : {}),
      ...(isObj(raw.crowd) ? { crowd: raw.crowd } : {}),
      ...(isObj(raw.jump) ? { jump: raw.jump } : {}),
      ...(isObj(raw.sound) ? { sound: raw.sound } : {}),
      ...(isObj(raw.beam) ? { beam: raw.beam } : {}),
      ...(typeof raw.veil === 'number' && raw.veil > 0 ? { veil: Math.min(1, raw.veil) } : {}),
      ...(Array.isArray(raw.bands) ? { bands: raw.bands.filter(isObj) } : {}),
      ...(Array.isArray(raw.copies) ? { copies: raw.copies.filter(isObj) } : {}),
      ...(Array.isArray(raw.off) ? { off: raw.off.filter((x) => typeof x === 'string') } : {}),
      ...(isObj(raw.parallax) ? { parallax: raw.parallax } : {}),
    };
  }

  /** the number of colours of the palette */
  const colourCount = (style) => Object.values(style.full ?? style.palette).reduce((n, r) => n + r.length, 0);

  // ---- resolving: the colours of one season and time of day ----
  /**
   * The look of a style in a season and a time of day: the graded palette (`ramps`), the air colour and the snow of the season.
   * `rule` is the game's light rule of that time (null for the day); generators draw the day, the game recolours the rest,
   * except the sky, which is drawn for each time (asDrawn files).
   */
  /**
   * `seed` (the hill's) picks the snow cover of the season from the style's range: the same hill is always as snowy, two hills
   * of one style may differ.
   */
  function resolve(style, season = 'winter', time = 'day', defaults = {}, seed = 0) {
    const ramps = {};
    for (const [name, ramp] of Object.entries(style.palette)) ramps[name] = ramp.map((c) => grade(c, style.grade));
    const full = style.full && Object.fromEntries(Object.entries(style.full).map(([name, ramp]) => [name, ramp.map((c) => grade(c, style.grade))]));
    const air = style.fog.air ? grade(style.fog.air, style.grade) : ramps.sky[3];
    const own = style.seasons[season] ?? style.seasons.winter;
    const [lo, hi] = own.cover;
    const s = { ...own, cover: +(lo + (hi - lo) * PolyCore.rng((seed ^ idHash(style.id)) >>> 0)()).toFixed(3) };
    const base = defaults[time];
    const rule = time === 'day' || !base ? null : { ...base, ...style.times[time] };
    return { id: style.id, season, time, ramps, ...(full ? { full } : {}), air, snow: s, rule, sky: style.times[time]?.sky ? style.times[time].sky.map((c) => grade(c, style.grade)) : null };
  }

  /** every colour a generator may take from a look: the graded palette and the air (and the sky of the time) */
  function allowed(look) {
    return new Set([...Object.values(look.ramps).flat(), ...Object.values(look.full ?? {}).flat(), look.air, ...(look.sky ?? [])]);
  }

  const summer = (look) => look.season === 'summer';
  const idHash = (id) => [...id].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);

  /** a ramp under the snow of the season: the more cover, the more of its light end is snow (only palette colours) */
  function snowy(ramp, look) {
    const c = look.snow.cover ?? 0, s = look.ramps.snow;
    if (summer(look) || c < 0.15) return ramp;
    if (c < 0.45) return [ramp[0], ramp[1], ramp[2], s[2]];
    if (c < 0.75) return [ramp[0], ramp[1], s[1], s[3]];
    return [ramp[0], s[0], s[2], s[3]];
  }
  /** the meadows: green, or white under enough snow */
  const meadow = (look) => (summer(look) ? look.ramps.grass : (look.snow.cover ?? 0) >= 0.35 ? look.ramps.snow : snowy(look.ramps.grass, look));
  /** a frozen lake: snow on ice, the open water's light as the ice */
  const ice = (look) => (!summer(look) && look.snow.ice ? [look.ramps.snow[0], look.ramps.water[3], look.ramps.snow[2], look.ramps.snow[3]] : look.ramps.water);

  /** PolyCore palette: slopes, sprites, firs */
  function asCore(look) {
    const r = look.ramps;
    return {
      label: look.id, sky: r.sky[1], haze: look.air,
      snow: summer(look) ? r.grass : r.snow,
      slope: summer(look) ? r.grass : r.snow,
      needle: snowy(r.forest, look), rock: r.rock, grass: meadow(look), bush: snowy(r.forest, look),
      // materials of the built things (poly-structures.js)
      // the built things (poly-structures.js) are snapped to these colours
      only: [...new Set(Object.values(r).flat())],
    };
  }

  /** trees and bushes without snow on them, whatever the season */
  function asBare(look) {
    return { ...asCore(look), needle: look.ramps.forest, bush: look.ramps.forest };
  }

  /** a ramp under snow: the same veil over all its tones, so a layer stays one colour */
  function frosted(ramp, look) {
    const cover = look.snow.cover ?? 0;
    if (summer(look) || cover < 0.15) return ramp;
    const snow = look.full?.snow ?? look.ramps.snow;
    return ramp.map((c) => blend(c, snow[snow.length >> 1], cover * 0.22));
  }

  /** the ramps of the belts of a mountain (poly-mountains.js); a palette without them falls back to its base ramps */
  function belts(look) {
    const r = look.ramps, full = look.full ?? {};
    const of = (name, base) => full[name] ?? base;
    const white = !summer(look) && (look.snow.cover ?? 0) >= 0.35;
    const open = (name, base) => (white ? of('snow', r.snow) : of(name, base));
    const trees = { conifer: of('conifer', r.forest), broadleaf: of('broadleaf', r.grass), dwarf: of('dwarf', r.forest), forest: of('forest', r.forest), forest2: of('forest2', r.forest) };
    return {
      rock: of('rock', r.rock), rock2: of('rock2', r.rock), dolomite: of('dolomite', r.rock), volcanic: of('volcanic', r.rock),
      firn: of('firn', r.snow), scree: open('scree', r.rock), meadow: open('alpine', r.grass), field: open('field', r.grass),
      conifer: frosted(trees.conifer, look), broadleaf: frosted(trees.broadleaf, look), dwarf: frosted(trees.dwarf, look), forest: frosted(trees.forest, look), forest2: frosted(trees.forest2, look),
      bare: trees,
    };
  }

  /** PolyMountains tones: ranges, lakes, valley; in summer the fields are green, the snow stays above the snow line */
  function asMountains(look) {
    const r = look.ramps;
    return {
      haze: look.air, rock: r.rock, snow: r.snow, wood: snowy(r.forest, look), green: meadow(look), water: ice(look),
      field: summer(look) ? r.grass : r.snow, cliff: r.rock, cover: summer(look) ? 'green' : 'snow', snowKeep: look.snow.snowKeep, core: asCore(look), bare: asBare(look), belts: belts(look),
      house: { walls: [r.wall[0], r.wall[1], r.roof[1]], roofs: summer(look) ? r.roof : [r.snow[3], r.snow[2]], shade: r.rock[0], window: r.wood[0], glass: r.accent[1] },
    };
  }

  /** PolySky tones: six bands from the zenith to the horizon, clouds, sun or moon */
  function asSky(look) {
    const r = look.ramps;
    let ramp = look.sky ?? r.sky;
    if (!look.sky && look.rule) ramp = ramp.map((c) => applyRule(c, look.rule, 1));
    const bands = [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => tone(ramp, t));
    const lift = (c) => (look.rule ? applyRule(c, look.rule, 0.6) : c);
    const night = look.time === 'night';
    return {
      label: look.id, bands, night, low: look.time === 'dusk' || look.time === 'morning',
      cloud: [lift(blend(r.snow[0], ramp[2], 0.35)), lift(r.snow[2]), lift(r.snow[3])], base: lift(blend(r.snow[0], ramp[1], 0.3)),
      // no sun or moon behind the clouds of an overcast or foggy day
      ...(look.time === 'overcast' || look.time === 'fog' ? {} : night ? { moon: { core: r.snow[3], halo: r.snow[1] } } : { sun: { core: r.snow[3], halo: r.accent[1] } }),
    };
  }

  /** the tint of the buildings (poly-structures.js TINT): the shade they darken to and how much air they take */
  function asStructures(look) {
    return { shade: look.ramps.rock[0], cast: 0.12 };
  }

  /**
   * The generator settings of a style for one generator, with the fog of the plans put in: `generators.mountains.plans.far`
   * gets haze and mist from `fog.plans.far`. Hand corrections (`overrides`, the same shape) win over the style.
   */
  function settings(style, generator, overrides) {
    const base = JSON.parse(JSON.stringify(style.generators[generator] ?? {}));
    if (generator === 'mountains' && base.plans) {
      for (const [p, fog] of Object.entries(style.fog.plans)) if (base.plans[p]) Object.assign(base.plans[p], fog);
      for (const [p, plan] of Object.entries(base.plans)) Object.assign(plan, parallaxOf(style, p));
    }
    return overrides ? merge(base, overrides) : base;
  }

  /** the parallax a style gives a plan of the mountains ({} = the generator's own) */
  function parallaxOf(style, plan) {
    const x = style.parallax?.['mountain-' + plan];
    return typeof x === 'number' ? { px: x, py: +(x * 0.67).toFixed(3) } : {};
  }

  function merge(a, b) {
    if (!isObj(a) || !isObj(b)) return b === undefined ? a : JSON.parse(JSON.stringify(b));
    const out = { ...a };
    for (const [k, v] of Object.entries(b)) out[k] = merge(a[k], v);
    return out;
  }

  /** what `edited` changes against `base`: the overrides to keep when the style changes */
  function diff(base, edited) {
    if (!isObj(base) || !isObj(edited)) return JSON.stringify(base) === JSON.stringify(edited) ? undefined : edited;
    const out = {};
    for (const [k, v] of Object.entries(edited)) {
      const d = diff(base[k], v);
      if (d !== undefined) out[k] = d;
    }
    return Object.keys(out).length ? out : undefined;
  }

  /** the palette id of a style in a season (and time, for the sky): `alpine`, `alpine-summer`, `alpine-dusk`, `alpine-summer-dusk` */
  const paletteId = (style, season = 'winter', time = 'day') => [style.id, season === 'summer' ? 'summer' : '', time === 'day' ? '' : time].filter(Boolean).join('-');

  /** the shapes a style allows per kind, from its `sprites` list ("fir:0"); a kind it does not name keeps all of them */
  function shapesOf(style) {
    const out = {};
    for (const id of style.sprites ?? []) {
      const [kind, shape] = String(id).split(':');
      if (kind !== 'file' && /^\d+$/.test(shape)) (out[kind] ??= []).push(+shape);
    }
    return out;
  }

  /**
   * Puts the colours of a style into the generators as palettes of their own, under paletteId(): every generator that takes a
   * palette id (slopes, sprites, mountains, sky) draws in the style without knowing about styles. `defaults`: the game's rules
   * of the times (DEFAULT_RULES). Returns the ids.
   */
  function install(style, defaults = {}, seed = 0) {
    const g = globalThis, ids = [];
    g.PolyCore.only = shapesOf(style);
    for (const season of SEASONS) {
      const day = resolve(style, season, 'day', defaults, seed), id = paletteId(style, season);
      g.PolyCore.palettes[id] = { ...asCore(day), label: style.name + (season === 'summer' ? ' · lato' : '') };
      g.PolyCore.palettes[id + '-bare'] = { ...asBare(day), label: style.name + ' · bez śniegu' };
      if (g.PolyMountains) g.PolyMountains.tones[id] = asMountains(day);
      ids.push(id);
      if (!g.PolySky) continue;
      for (const time of TIMES) g.PolySky.tones[paletteId(style, season, time)] = { ...asSky(resolve(style, season, time, defaults, seed)), label: style.name };
    }
    return ids;
  }

  return { VERSION, LAYERS, EXTRA, parallaxOf, FULL, BASE, RAMPS, SEASONS, TIMES, PLANS, MIN_COLOURS, MAX_COLOURS, grade, applyRule, validate, normalize, colourCount, resolve, allowed, shapesOf, asCore, asMountains, asSky, asStructures, settings, merge, diff, paletteId, install };
})();
globalThis.PolyStyle = PolyStyle;
