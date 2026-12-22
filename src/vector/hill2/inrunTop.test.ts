import { describe, expect, it } from 'vitest';
import { hillLines } from '../frame';
import { normalizeVector, type VectorRecipe } from '../recipe';
import { buildScene } from '../scene';
import type { Shape } from '../types';
import { loadTestHill } from './testHills';

const hill = loadTestHill('k120');
const lines = hillLines(hill.frame.input);
const shapes = (patch: Partial<VectorRecipe>): Shape[] => buildScene(normalizeVector({ ...hill.cfg.vector, ...patch }), hill.frame).layers.find((l) => l.id === 'hill')!.shapes;
const of = (list: Shape[], ...roles: string[]): Shape[] => list.filter((s) => roles.includes(s.role ?? ''));
const left = (list: Shape[]): number => Math.min(...list.map((s) => s.box[0]));

describe('the top of the inrun', () => {
  it('by default: tower, cabin and deck, left of the start', () => {
    const s = shapes({});
    expect(of(s, 'tower', 'tower-glass').length).toBeGreaterThan(0);
    expect(left(of(s, 'deck'))).toBeLessThan(lines.start);
  });

  it('only the deck, or nothing', () => {
    const deck = shapes({ inrunTop: 'deck' });
    expect([of(deck, 'tower', 'tower-glass').length, of(deck, 'deck').length > 0]).toEqual([0, true]);
    const none = shapes({ inrunTop: 'none' });
    expect(of(none, 'tower', 'tower-glass', 'deck')).toEqual([]);
    expect(left(none)).toBeGreaterThan(lines.start - 8);
  });

  it('without supports there are no pillars or braces, the wall at the take-off stays', () => {
    const s = shapes({ inrunSupports: false });
    expect(of(s, 'support', 'brace', 'support-foot').filter((x) => x.box[2] < lines.edge - 160)).toEqual([]);
    expect(of(s, 'inrun-wall').length).toBeGreaterThan(0);
  });

  it('to the edge: the track and the beam reach out of the picture and nothing stands behind', () => {
    const s = shapes({ inrunToEdge: true, inrunTop: 'tower' });
    expect(of(s, 'tower', 'tower-glass', 'deck')).toEqual([]);
    for (const role of ['inrun-beam', 'inrun-track', 'inrun-groove', 'railing']) expect(left(of(s, role)), role).toBeLessThanOrEqual(0);
    // it goes on upwards with the slope it has at the start
    const track = of(s, 'inrun-track')[0]!;
    expect(track.box[1]).toBeLessThan(lines.inrun(lines.start));
    // what is right of the start is the drawing as before
    const before = shapes({ inrunTop: 'none' });
    expect(of(s, 'snow-surface')).toEqual(of(before, 'snow-surface'));
    expect(of(s, 'inrun-wall')).toEqual(of(before, 'inrun-wall'));
  });

  it('only what differs from the tower with supports is stored', () => {
    expect(normalizeVector({ ...hill.cfg.vector, inrunTop: 'tower', inrunSupports: true, inrunToEdge: false })).toEqual(normalizeVector(hill.cfg.vector));
  });
});
