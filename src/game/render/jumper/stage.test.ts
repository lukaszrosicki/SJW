import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadAnimSki } from '../../../formats/animSki';
import { profileFromMeters } from '../../../sim';
import type { JumperView } from '../../session';
import { BAR_ID } from './bar';
import { buildFrames } from './sets';
import * as I from './ids';
import { VARIANT_BASE } from './skiArt';
import { FALL_SKI_LEAD, type FallMemo, JOY_BEAT, SKIS_OFF_STEPS, V_CLOSE_HI, bodyFrameId, extraBodyId, fallSkiParams, glide, hash01, layOnSnow, newFallMemo, planJumper, steers, vLevel } from './stage';
import { BLEND_TICKS, FLIGHT_FRAMES, GLIDES, GLIDE_TICKS, STEER_ID, TAKEOFF_FRAMES, glideFrameId, flightFrameId, flightQ, flightQTarget, nearestFrame, takeoffFrameId, takeoffQ } from './tween';

const anim = loadAnimSki(new Uint8Array(readFileSync('src/testdata/ANIM.SKI')));
const def = JSON.parse(readFileSync('src/testdata/hills-v1/kuopio.json', 'utf8'));
const profile = profileFromMeters(def);
const frames = buildFrames(anim);
const have = new Set(frames.map((f) => f.n));

const view = (o: Partial<JumperView>): JumperView => ({ x: 300, y: 200, jumperFrame: 107, skiFrame: 72, split: false, bodyX: 300, bodyY: 200, ...o });
const ctx = (memo: FallMemo = newFallMemo()) => ({
  profile,
  has: (n: number) => have.has(n),
  bottoms: (n: number) => frames.find((f) => f.n === n)?.bottoms,
  frame: (n: number) => frames.find((f) => f.n === n),
  memo,
});

describe('jumper HD: in-between poses and the plan of a frame', () => {
  it('every position of the flight (25) and take-off (22) chains has a sprite', () => {
    for (let q = 0; q <= (FLIGHT_FRAMES.length - 1) * 4; q++) expect(have.has(flightFrameId(q)), `flight q${q}`).toBe(true);
    for (let q = 0; q <= (TAKEOFF_FRAMES.length - 1) * 3; q++) expect(have.has(takeoffFrameId(q)), `take-off q${q}`).toBe(true);
    expect(have.size).toBe(frames.length); // no frame number twice
  });

  it('chain ends are the original frames; ids of in-betweens map to their nearest original', () => {
    expect(flightFrameId(0)).toBe(107);
    expect(flightFrameId(24)).toBe(113);
    expect(takeoffFrameId(0)).toBe(117);
    expect(takeoffFrameId(21)).toBe(112);
    expect(nearestFrame(flightFrameId(1))).toBe(107);
    expect(nearestFrame(flightFrameId(3))).toBe(108);
  });

  it('flight pose: the body angle picks the chain position, after the take-off it blends from 112', () => {
    expect(flightFrameId(flightQTarget(55))).toBe(107); // centre of the sweet spot
    expect(flightFrameId(flightQTarget(50))).toBe(107); // SJ3 50–61 = 107, no slide towards 106
    expect(flightFrameId(flightQTarget(400))).toBe(113);
    expect(flightQ(55, 0)).toBe(20); // starts at 112
    // below 50 (SJ3 106): one distinct over-rotated pose, whatever the angle
    const air = (bodyAngle: number) => view({ jumperFrame: bodyAngle < 50 ? 106 : 107, air: { ponn: 25, bodyAngle, ticks: 30, height: 40 } });
    expect([49, 30, 2].map((a) => bodyFrameId(air(a), true))).toEqual([I.OVER, I.OVER, I.OVER]);
    expect(bodyFrameId(air(50), true)).toBe(107);
    expect(flightQ(55, BLEND_TICKS)).toBe(flightQTarget(55));
    let prev = flightQ(55, 0);
    for (let t = 1; t <= BLEND_TICKS; t++) {
      const q = flightQ(55, t);
      expect(q).toBeLessThanOrEqual(prev); // moves monotonically towards the target
      prev = q;
    }
  });

  it('take-off: ponnphase 0..24 walks 117 to 112 without skipping a step', () => {
    let prev = takeoffQ(0);
    expect(prev).toBe(0);
    for (let p = 1; p <= 24; p++) {
      const q = takeoffQ(p);
      expect(q - prev).toBeGreaterThanOrEqual(0);
      expect(q - prev).toBeLessThanOrEqual(2);
      prev = q;
    }
    expect(prev).toBe(21);
  });

  it('the V opens step by step after the take-off and closes towards the landing', () => {
    const air = (ticks: number, height: number, ponn = 25) => view({ air: { ponn, bodyAngle: 55, ticks, height } });
    expect(vLevel(air(0, 40, 10))).toBe(0);
    expect(vLevel(air(0, 40))).toBe(0);
    const levels = [0, 4, 8, 12, 16, 30].map((t) => vLevel(air(t, 40)));
    for (let i = 1; i < levels.length; i++) expect(levels[i]).toBeGreaterThanOrEqual(levels[i - 1] as number);
    expect(levels[levels.length - 1]).toBe(4);
    expect(new Set(levels).size).toBeGreaterThanOrEqual(4); // several intermediate steps, not one snap
    expect(vLevel(air(60, V_CLOSE_HI))).toBe(4);
    expect(vLevel(air(60, 2))).toBe(0);
    expect(vLevel(view({}))).toBe(4); // no air info: fully open
  });

  it('body frame: original frames outside take-off / flight, chain frames inside', () => {
    expect(bodyFrameId(view({ jumperFrame: 164 }), true)).toBe(164);
    expect(bodyFrameId(view({ jumperFrame: 107, air: { ponn: 25, bodyAngle: 55, ticks: 20, height: 20 } }), true)).toBe(107); // later the hands steer now and then
    expect(bodyFrameId(view({ jumperFrame: 118, air: { ponn: 5, bodyAngle: 55, ticks: 0, height: 0 } }), false)).toBe(118);
    expect(bodyFrameId(view({ jumperFrame: 118, air: { ponn: 6, bodyAngle: 55, ticks: 0, height: 0 } }), true)).toBeGreaterThanOrEqual(117);
  });

  it('the plan: the bar is always first; flight draws the far ski behind the body; telemark the rear ski', () => {
    const flight = planJumper(view({ jumperFrame: 107, air: { ponn: 25, bodyAngle: 55, ticks: 60, height: 40 } }), ctx());
    expect(flight[0]?.num).toBe(BAR_ID);
    const nums = flight.map((i) => i.num);
    expect(nums).toContain(VARIANT_BASE.vfar + 72);
    expect(nums.indexOf(VARIANT_BASE.vfar + 72)).toBeLessThan(nums.length - 2); // before the body and the near ski
    const tele = planJumper(view({ jumperFrame: 126, skiFrame: 77, split: true }), ctx());
    expect(tele.map((i) => i.num)).toContain(VARIANT_BASE.tfar + 77);
    expect(tele.map((i) => i.num)).toContain(VARIANT_BASE.tele + 77);
    const closed = planJumper(view({ jumperFrame: 107, air: { ponn: 25, bodyAngle: 55, ticks: 0, height: 40 } }), ctx());
    expect(closed.some((i) => i.num >= VARIANT_BASE.vfar && i.num < VARIANT_BASE.vfar + 100)).toBe(false); // V closed: no far ski
  });

  it('a fall: the skis duplicate, the copy is slower and stops; the body lies on the snow', () => {
    const memo = newFallMemo();
    const x0 = 520;
    const at = (x: number) => planJumper(view({ jumperFrame: 146, skiFrame: 75, split: true, x, y: 300, bodyX: x - 3, bodyY: 300 }), ctx(memo));
    const skis = (p: ReturnType<typeof at>) => p.filter((i) => i.num > VARIANT_BASE.bare && i.num < VARIANT_BASE.bare + 100);
    expect(skis(at(x0))).toHaveLength(2);
    const { k, stop } = fallSkiParams(x0);
    expect(k).toBeGreaterThanOrEqual(0.55);
    expect(k).toBeLessThanOrEqual(0.85);
    expect(stop).toBeGreaterThanOrEqual(0.5);
    expect(stop).toBeLessThanOrEqual(0.95);
    const later = skis(at(x0 + 200));
    expect(later[0]!.x).toBeLessThan(later[1]!.x); // the copy (drawn first, behind) is slower than the ski of the sim
    const end = skis(at(2000));
    expect(end[0]!.x).toBeLessThan(1024); // it stops before the end of the hill
    expect(fallSkiParams(x0)).toEqual(fallSkiParams(x0)); // deterministic
    expect(hash01(1)).not.toBe(hash01(2));
  });

  it('a fall with the skis still on the feet (sim: attached): they slide off ahead of the body anyway', () => {
    const memo = newFallMemo();
    const at = (x: number, bx: number) => planJumper(view({ jumperFrame: 146, skiFrame: 75, split: true, x, y: 300, bodyX: bx, bodyY: 300 }), ctx(memo));
    const skis = (p: ReturnType<typeof at>) => p.filter((i) => i.num > VARIANT_BASE.bare && i.num < VARIANT_BASE.bare + 100);
    at(500, 500);
    const p = skis(at(540, 540)); // the sim ski is at the body
    expect(p).toHaveLength(2);
    expect(p[1]!.x).toBeCloseTo(500 + 40 * FALL_SKI_LEAD, 5);
    expect(p[0]!.x).toBeLessThan(p[1]!.x);
  });

  it('step D: the HD-only poses follow the render state of the session', () => {
    expect(extraBodyId(view({}))).toBeNull();
    // knee slapping on the bar: hands up, then on the knees, every slap
    const knees = [0, 3, 6, 11, 12].map((k) => extraBodyId(view({ jumperFrame: 164, extra: { knees: k } })));
    expect(knees).toEqual([I.KNEES_1, I.KNEES_1, I.KNEES_2, I.KNEES_2, I.KNEES_1]);
    // far landing: touch-down pose first, then the deep crouch of the landing style
    expect(extraBodyId(view({ jumperFrame: 114, extra: { deep: 0, deepTele: true } }))).toBeNull();
    expect(extraBodyId(view({ jumperFrame: 114, extra: { deep: 5, deepTele: true } }))).toBe(I.LAND_DEEP_TELE);
    expect(extraBodyId(view({ jumperFrame: 115, extra: { deep: 5, deepTele: false } }))).toBe(I.LAND_DEEP_TWO);
    expect(extraBodyId(view({ jumperFrame: 133, extra: { brake: 1 } }))).toBe(I.BRAKE_1);
    expect(extraBodyId(view({ jumperFrame: 133, extra: { brake: 2 } }))).toBe(I.BRAKE_2);
    // joy: variant 0 keeps the SJ3 frames, 1 and 2 alternate their two poses
    expect(extraBodyId(view({ jumperFrame: 140, extra: { joy: 0, t: 100 } }))).toBeNull();
    expect(extraBodyId(view({ jumperFrame: 140, extra: { joy: 1, joyT: 0, joyReps: 1 } }))).toBe(I.JOY_PUMP_1);
    expect(extraBodyId(view({ jumperFrame: 140, extra: { joy: 1, joyT: JOY_BEAT, joyReps: 1 } }))).toBe(I.JOY_PUMP_2);
    expect(extraBodyId(view({ jumperFrame: 141, extra: { joy: 2, joyT: 0, joyReps: 1 } }))).toBe(I.JOY_ARMS_1);
    // 1–2 repetitions, then the jumper rides on standing (136)
    expect(extraBodyId(view({ jumperFrame: 140, extra: { joy: 1, joyT: 2 * JOY_BEAT, joyReps: 1 } }))).toBe(136);
    expect(extraBodyId(view({ jumperFrame: 140, extra: { joy: 1, joyT: 2 * JOY_BEAT, joyReps: 2 } }))).toBe(I.JOY_PUMP_1);
    expect(extraBodyId(view({ jumperFrame: 140, extra: { joy: 1, joyT: 4 * JOY_BEAT, joyReps: 2 } }))).toBe(136);
    expect(extraBodyId(view({ jumperFrame: 136, extra: { joy: 2, t: 0 } }))).toBeNull();
    // skis off, then carried: no ski sprite under the jumper any more
    const last = SKIS_OFF_STEPS[SKIS_OFF_STEPS.length - 1] as readonly [number, number];
    expect(extraBodyId(view({ jumperFrame: 136, extra: { skisOff: 0 } }))).toBe(I.SKIS_OFF_1);
    expect(extraBodyId(view({ jumperFrame: 136, extra: { skisOff: last[0] } }))).toBe(I.SKIS_OFF_3);
    const plan = (skisOff: number) => planJumper(view({ jumperFrame: 136, skiFrame: 71, split: true, extra: { skisOff } }), ctx()).map((i) => i.num);
    expect(plan(0)).toEqual([BAR_ID, I.SKIS_OFF_1, 71]);
    expect(plan(SKIS_OFF_STEPS[1]![0])).toEqual([BAR_ID, I.SKIS_OFF_2, VARIANT_BASE.bare + 71]); // stepped out: the boots are on the body
    expect(plan(last[0])).toEqual([BAR_ID, I.SKIS_OFF_3]);
    for (const id of (Object.values(I) as unknown[]).filter((v): v is number => typeof v === 'number' && v > I.EXTRA_FIRST && v < I.EXTRA_LAST)) expect(have.has(id), String(id)).toBe(true);
  });

  it('layOnSnow puts the lowest point of the body on the ground', () => {
    const h = { ...profile, groundY: new Int16Array(2000).fill(400) } as typeof profile;
    const y = layOnSnow(h, 100, 390, [8, 9, 10, 10, 9], 1, 2);
    expect(y - 2 + 10).toBeCloseTo(400.25, 5); // y − pivotY + lowest point = ground (+ a hair into the snow)
    expect(layOnSnow(h, 100, 390, [-1, -1], 0, 0)).toBe(390);
  });

  it('glides: a change of pose runs through the in-between frames and ends on the pose; without a clock it is instant', () => {
    const memo = newFallMemo();
    expect(glide(memo, 164, 0)).toBe(164);
    const seen = Array.from({ length: GLIDE_TICKS + 2 }, (_, t) => glide(memo, 165, 1 + t));
    expect(seen.at(-1)).toBe(165);
    expect(new Set(seen).size).toBe(4); // three in-between frames and the pose
    for (const n of seen) expect(have.has(n), `frame ${n}`).toBe(true);
    for (const n of seen) expect([164, 165]).toContain(nearestFrame(n));
    expect(glide(memo, 165, 0)).toBe(165); // the clock went back: a new jump starts without a glide
    expect(glide(newFallMemo(), 136, undefined)).toBe(136);
    for (const [a, b] of GLIDES) for (let t = 0; t < GLIDE_TICKS; t++) for (const id of [glideFrameId(a, b, t), glideFrameId(b, a, t)]) expect(have.has(id), `${a}→${b} t${t}`).toBe(true);
  });

  it('steering hands: only in an unsteady flight high over the slope; a steady one never moves them', () => {
    const steady = Array.from({ length: 400 }, (_, t) => steers(t, 45 + (t % 30)));
    expect(steady).not.toContain(true);
    expect(steers(20, 160)).toBe(false); // just after the take-off
    const at = (height: number) => bodyFrameId(view({ jumperFrame: 107, air: { ponn: 25, bodyAngle: 130, ticks: 90, height } }), true);
    expect(at(40)).toBeGreaterThanOrEqual(STEER_ID);
    expect(have.has(at(40))).toBe(true);
    expect(at(1)).toBeLessThan(STEER_ID);
  });
});
