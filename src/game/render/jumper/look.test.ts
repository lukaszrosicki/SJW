import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadAnimSki } from '../../../formats/animSki';
import { outfitCssHd } from './common';
import { ContrastTracker, MIN_FRAMES, RIM_COLOR, contrastText, frameContrast, lightness } from './contrast';
import {
  DEFAULT_PREFS, classPaints, kitOfLook, lookStyle, parseLook, parsePrefs, prefsFrom, serializeLook, serializePrefs, shades, spriteAxes, withLook, withLookClassic,
} from './look';
import { buildFrames } from './sets';
import { DEFAULT_LOOK, KITS, PIECES, SLOTS_ORDER, SUIT_PIECES } from './wardrobe';

const anim = loadAnimSki(new Uint8Array(readFileSync('src/testdata/ANIM.SKI')));
const frames = buildFrames(anim);
const frame = (n: number): string => frames.find((f) => f.n === n)!.svg;
const fillRules = (css: string): string[] => [...css.matchAll(/\.(?!st-)[\w-]+\{fill:[^}]+\}/g)].map((m) => m[0]).sort();

describe('jumper looks', () => {
  it('has 24+ kits and 20+ suits, skis and helmets, with unique ids and valid references', () => {
    expect(KITS.length).toBeGreaterThanOrEqual(24);
    expect(new Set(KITS.map((k) => k.id)).size).toBe(KITS.length);
    for (const slot of SLOTS_ORDER) expect(new Set(PIECES[slot].map((p) => p.id)).size, slot).toBe(PIECES[slot].length);
    for (const slot of ['suit', 'skis', 'helmet'] as const) expect(PIECES[slot].length, slot).toBeGreaterThanOrEqual(20);
    expect(SUIT_PIECES.filter((p) => p.group === 'gradient').length).toBeGreaterThanOrEqual(8);
    expect(SUIT_PIECES.filter((p) => p.group === 'wzór').length).toBeGreaterThanOrEqual(4);
    for (const k of KITS) for (const slot of SLOTS_ORDER) expect(PIECES[slot].some((p) => p.id === k.look[slot]), `${k.id} ${slot}`).toBe(true);
    expect(new Set(KITS.map((k) => serializeLook(k.look))).size).toBe(KITS.length);
  });

  it('the default look keeps the colours the sprites are drawn with (SJ3 suit 0, skis 0)', () => {
    expect(fillRules(lookStyle(DEFAULT_LOOK, spriteAxes(frame(109))))).toEqual(fillRules(outfitCssHd()));
  });

  it('every class a frame uses gets a paint in every piece', () => {
    const used = new Set<string>();
    for (const f of frames) for (const m of f.svg.matchAll(/class="(?:st-)?([\w-]+)"/g)) used.add(m[1]!);
    for (const c of ['suit-1', 'ski', 'helmet-2', 'helmet-stripe', 'glove', 'bib']) expect(used.has(c), c).toBe(true);
    for (const slot of SLOTS_ORDER) {
      for (const p of PIECES[slot]) {
        const painted = new Set(classPaints({ ...DEFAULT_LOOK, [slot]: p.id }).map((x) => x.name));
        for (const c of used) expect(painted.has(c), `${slot}=${p.id} ${c}`).toBe(true);
        for (const x of classPaints({ ...DEFAULT_LOOK, [slot]: p.id })) for (const [, col] of x.stops) expect(col).toMatch(/^#[0-9a-f]{6}$/);
      }
    }
  });

  it('every frame with a helmet carries the suit axis, every ski frame the ski axis', () => {
    for (const f of frames) {
      if (f.svg.includes('class="helmet-2"')) expect(f.svg, `body ${f.n}`).toContain(' data-axis="');
      if (f.n >= 71 && f.n <= 95) expect(f.svg, `ski ${f.n}`).toContain(' data-ski-axis="');
    }
  });

  it('a gradient runs along the pose: the axis turns with the body, and strokes use it too', () => {
    const look = { ...DEFAULT_LOOK, suit: 'fire' };
    const out = withLook(frame(109), look);
    expect(out).toContain('<linearGradient id="g-suit-2"');
    expect(out).toContain('.suit-2{fill:url(#g-suit-2)}');
    expect(out).toContain('.st-suit-2{stroke:url(#g-suit-2)}');
    // in flight (109) the body lies, on the inrun start (165) it stands more upright
    const slope = (n: number): number => {
      const [x1, y1, x2, y2] = spriteAxes(frame(n)).suit;
      return Math.abs(Math.atan2(y2 - y1, x2 - x1));
    };
    expect(Math.abs(slope(109) - slope(165))).toBeGreaterThan(0.3);
    // deterministic, and a plain look has no defs
    expect(withLook(frame(109), look)).toBe(out);
    expect(withLook(frame(109), DEFAULT_LOOK)).not.toContain('<defs>');
  });

  it('no bib: the torso takes the suit; side panels recolour only the shadow shades', () => {
    const paint = (look: typeof DEFAULT_LOOK, name: string): string => classPaints(look).find((p) => p.name === name)!.stops[0]![1];
    const bare = { ...DEFAULT_LOOK, bib: 'none' };
    expect(paint(bare, 'bib')).toBe(paint(bare, 'suit-2'));
    expect(paint(bare, 'bib-lo')).toBe(paint(bare, 'suit-3'));
    const side = { ...DEFAULT_LOOK, suit: 'side-red' };
    expect(paint(side, 'suit-2')).toBe(shades('suit', '#24242e')[1]);
    expect(paint(side, 'suit-3')).toBe('#ff2f2f');
  });

  it('the classic set gets plain colours', () => {
    const out = withLookClassic('<svg><style>.suit-1{fill:#000000}</style></svg>', { ...DEFAULT_LOOK, suit: 'fire' });
    expect(out).toMatch(/\.suit-1\{fill:#[0-9a-f]{6}\}/);
    expect(out).toMatch(/\.ski\{fill:#ffff82\}/);
    expect(out).not.toContain('url(');
  });

  it('text form: round trip, kits, unknown ids fall back, URL beats the stored choice', () => {
    const k = KITS.find((x) => x.id === 'fire')!;
    expect(parseLook(serializeLook(k.look))).toEqual(k.look);
    expect(parseLook('kit:fire')).toEqual(k.look);
    expect(kitOfLook(k.look)).toBe('fire');
    expect(parseLook('suit:nope,helmet:red,hat:x')).toEqual({ ...DEFAULT_LOOK, helmet: 'red' });
    expect(parsePrefs(serializePrefs({ look: k.look, outline: 2 }))).toEqual({ look: k.look, outline: 2 });
    expect(parsePrefs('garbage')).toEqual(DEFAULT_PREFS);
    const stored = serializePrefs({ look: k.look, outline: 1 });
    expect(prefsFrom('?look=skis:black&outline=0', stored)).toEqual({ look: { ...k.look, skis: 'black' }, outline: 0 });
    expect(prefsFrom('', stored)).toEqual({ look: k.look, outline: 1 });
  });
});

describe('jumper contrast', () => {
  const W = 12;
  const H = 12;
  const rgb = (hex: string): [number, number, number] => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
  const scene = (bgHex: string, fgHex: string): { bg: Uint8ClampedArray; fg: Uint8ClampedArray } => {
    const bg = new Uint8ClampedArray(W * H * 4);
    const fg = new Uint8ClampedArray(W * H * 4);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      bg.set([...rgb(bgHex), 255], i);
      if (x >= 3 && x < 9 && y >= 3 && y < 9) fg.set([...rgb(x === 3 ? RIM_COLOR : fgHex), 255], i);
    }
    return { bg, fg };
  };

  it('L* spans black to white', () => {
    expect(lightness(0, 0, 0)).toBeCloseTo(0, 5);
    expect(lightness(255, 255, 255)).toBeCloseTo(100, 3);
  });

  it('a white jumper on snow is weak, a navy one is not; the rim does not count', () => {
    const light = scene('#f1f4fa', '#e8ecf4');
    expect(frameContrast(light.bg, light.fg, W, H)).toEqual({ fill: 0, ring: null, weak: true });
    const dark = scene('#f1f4fa', '#1d2c66');
    expect(frameContrast(dark.bg, dark.fg, W, H)).toEqual({ fill: 1, ring: null, weak: false });
    const empty = new Uint8ClampedArray(W * H * 4);
    expect(frameContrast(light.bg, empty, W, H)).toBeNull();
  });

  it('a dark outline saves a light jumper on snow, but not a dark one against a dark background', () => {
    const snow = scene('#f1f4fa', '#e8ecf4');
    expect(frameContrast(snow.bg, snow.fg, W, H, 1, '#0d0a12')).toMatchObject({ fill: 0, ring: 1, weak: false });
    const night = scene('#101828', '#1d2c36');
    expect(frameContrast(night.bg, night.fg, W, H, 1, '#0d0a12')).toMatchObject({ ring: 0, weak: true });
  });

  it('warns when most flight frames are weak, and says nothing for too few frames', () => {
    const t = new ContrastTracker();
    const weak = { fill: 0.1, ring: null, weak: true };
    const good = { fill: 0.9, ring: null, weak: false };
    for (let i = 0; i < MIN_FRAMES - 1; i++) t.add(weak);
    expect(t.summary().warning).toBeNull();
    t.add(weak);
    expect(t.summary().warning).toBe(true);
    expect(contrastText(t.summary(), false)).toContain('włącz kontur');
    for (let i = 0; i < MIN_FRAMES; i++) t.add(good);
    expect(t.summary().warning).toBe(false);
    t.reset();
    expect(t.summary().frames).toBe(0);
  });
});
