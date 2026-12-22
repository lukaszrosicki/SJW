// The start of the inrun, as every hill is built: a booth on a tower, a hut on the slope, a glazed box, a control tower, a
// Japanese house, a cabin under the top or a bare platform. The jumpers sit at geo.start on the line of the inrun. Pure.
import { Path, type Pt } from '../path';
import { flag } from './flags';
import { backGround, trestle } from './hill';
import { curvedRoof } from './homes';
import { blocks, person, type HillKit } from './kit';

/** the start of the inrun, as the hill is built */
export function startHouse(k: HillKit): void {
  switch (k.build.start) {
    case 'booth':
      return startTower(k);
    case 'hut':
      return startHut(k);
    case 'modern':
      return startModern(k);
    case 'control':
      return startControl(k);
    case 'pagoda':
      return startPagoda(k);
    default:
      return startPlatform(k, k.build.start === 'under');
  }
}

/** a timber house on the mountainside: stone base, a row of windows, a wide roof; the jumpers come out onto a gangway */
function startHut(k: HillKit): void {
  const { g, pal, geo } = k;
  const winter = k.season === 'winter';
  const deck = geo.inrun(geo.start) + 1;
  const x1 = geo.start + 5;
  const x0 = x1 - 46;
  const foot = backGround(k)(x0) + 12;
  blocks(k, new Path().rect(x0 + 2, deck + 2, 40, Math.max(8, foot - deck)), [x0 + 2, deck + 2, x0 + 42, foot + 2], 3.6, [pal.concrete[1]!, pal.concrete[3]!, pal.concrete[4]!]);
  g.rect(x0 - 1, deck, x1 - x0 + 4, 3.2, pal.wood[2]!);
  g.rect(x0 - 1, deck, x1 - x0 + 4, 1, pal.wood[4]!);
  const wall = deck - 15;
  g.rect(x0 + 2, wall, 38, 15, pal.wood[2]!);
  g.rect(x0 + 33, wall, 7, 15, pal.wood[1]!);
  const logs = new Path();
  for (let y = wall + 1.8; y < deck; y += 1.8) logs.move(x0 + 2, y).line(x0 + 40, y);
  g.stroke(logs, pal.wood[1]!, 0.35);
  for (let i = 0; i < 3; i++) {
    const x = x0 + 5 + i * 9.6;
    g.rect(x - 0.8, wall + 2.6, 8.6, 8, pal.wood[4]!);
    if (k.lit) g.as('glow', () => { g.rect(x, wall + 3.4, 7, 6.4, pal.window); g.rect(x, wall + 7.4, 7, 2.4, '#f2a94f'); });
    else {
      g.rect(x, wall + 3.4, 7, 6.4, pal.glass[1]);
      g.poly([[x, wall + 3.4], [x + 5, wall + 3.4], [x + 1, wall + 9.8], [x, wall + 9.8]], pal.glass[2]);
      g.poly([[x + 1.8, wall + 3.4], [x + 3.2, wall + 3.4], [x + 0.4, wall + 8.4], [x, wall + 6.6]], pal.glass[3]);
    }
    if (i === 1) person(g, x + 3.6, wall + 10, 7, pal.red, pal.ink, '#d9a27c', pal.ink);
  }
  g.rect(x0 + 34.4, wall + 3.4, 4.6, 11.6, pal.wood[0]!);
  // the roof: a gable towards the viewer's right, wide eaves, thick snow
  const ridge = wall - 12;
  g.poly([[x0 - 4, wall + 1.6], [x0 + 5, ridge], [x0 + 37, ridge], [x0 + 46, wall + 1.6]], pal.roof[1]!);
  g.rect(x0 - 4, wall + 0.6, 50, 2, pal.wood[3]!);
  g.rect(x0 - 4, wall + 0.6, 50, 0.7, pal.wood[4]!);
  if (winter) {
    const hem: Pt[] = [];
    for (let i = 0; i <= 12; i++) hem.push([x0 + 45.4 - (i * 49.8) / 12, wall + 0.2 + (i % 2 ? 0.9 : -0.5)]);
    g.fill(new Path().smooth([[x0 - 4.4, wall], [x0 + 3.6, ridge - 1.6], [x0 + 12, ridge - 2.6], [x0 + 30, ridge - 2.4], [x0 + 38.4, ridge - 1.4], [x0 + 45.4, wall]]).smooth(hem).close(), pal.piste[2]);
    g.poly([[x0 - 3.6, wall - 0.8], [x0 + 4.6, ridge - 1.4], [x0 + 24, ridge - 2], [x0 + 15, wall - 1.4]], pal.piste[3]);
    g.rect(x0 - 3.6, wall - 0.4, 48.6, 0.9, pal.piste[1]);
  } else for (let i = 1; i < 6; i++) g.line([[x0 - 4 + i * 1.7, wall + 0.6 - i * 2.1], [x0 + 46 - i * 1.7, wall + 0.6 - i * 2.1]], pal.roof[0]!, 0.35);
  g.rect(x0 + 10, ridge - 6, 4.4, 7, pal.concrete[2]!);
  g.rect(x0 + 9.4, ridge - 6.6, 5.6, 1.5, winter ? pal.piste[3] : pal.concrete[4]!);
  g.line([[x0 + 29, ridge - 1], [x0 + 29, ridge - 12]], pal.steel[1]!, 0.5);
  g.line([[x0 + 27.4, ridge - 9], [x0 + 30.6, ridge - 9]], pal.steel[1]!, 0.35);
  flag(k, k.build.country ?? 'PL', x0 - 1, deck, 33, 12);
  const rail = new Path();
  for (let x = x1 - 5; x <= x1 + 2.4; x += 2.4) rail.move(x, deck).line(x, deck - 5);
  g.stroke(rail, pal.steel[4]!, 0.5);
  g.line([[x1 - 5.5, deck - 5], [x1 + 2.8, deck - 5]], pal.white, 0.8);
}

/** no house over the start: a railed platform, with `cabin` a glazed room hanging under the top of the inrun */
function startPlatform(k: HillKit, cabin: boolean): void {
  const { g, pal, geo } = k;
  const deck = geo.inrun(geo.start) + 1;
  const ground = backGround(k);
  const x1 = geo.start + 4;
  const x0 = x1 - 26;
  if (k.build.inrun !== 'slope') {
    const f = ground(x0 + 8) + 4;
    g.poly([[x0 + 5, deck + 3], [x0 + 15, deck + 3], [x0 + 18, f], [x0 + 1, f]], pal.concrete[2]!);
    g.poly([[x0 + 11, deck + 3], [x0 + 15, deck + 3], [x0 + 18, f], [x0 + 11.6, f]], pal.concrete[1]!);
  }
  if (cabin) {
    const y = (x: number): number => geo.inrun(Math.max(geo.start, x)) + 9;
    const b = x1 + 30;
    g.poly([[x0 + 2, deck + 3], [x1, y(x1)], [b, y(b)], [b - 5, y(b) + 11], [x0 + 8, deck + 21]], pal.steel[0]!);
    const glass: Pt[] = [[x0 + 6, deck + 6], [x1, y(x1) + 3], [b - 4, y(b) + 2.6], [b - 7, y(b) + 8], [x0 + 10, deck + 17]];
    const clip = new Path().poly(glass);
    const paint = (): void => g.fill(clip, k.lit ? pal.window : pal.glass[1]);
    if (k.lit) g.as('glow', paint);
    else {
      paint();
      for (let i = 0; i < 4; i++) g.poly([[x0 + 8 + i * 13, deck], [x0 + 14 + i * 13, deck], [x0 + 4 + i * 13, deck + 44], [x0 - 2 + i * 13, deck + 44]], pal.glass[2], clip);
    }
    const bars = new Path();
    for (let x = x0 + 14; x < b - 6; x += 9) bars.move(x, deck + 2).line(x, deck + 42);
    g.stroke(bars, pal.steel[0]!, 0.9, {}, clip);
  }
  g.rect(x0, deck, x1 - x0 + 2, 3.4, pal.concrete[3]!);
  g.rect(x0, deck, x1 - x0 + 2, 1, pal.concrete[4]!);
  const rail = new Path();
  for (let x = x0 + 0.5; x <= x1 + 1.6; x += 3.1) rail.move(x, deck).line(x, deck - 6);
  g.stroke(rail, pal.steel[4]!, 0.5);
  g.line([[x0, deck - 6], [x1 + 2, deck - 6]], pal.white, 0.8);
  person(g, x0 + 9, deck, 9, pal.blue, pal.ink, '#d9a27c', pal.ink);
  person(g, x0 + 15, deck, 9, pal.red, pal.white, '#d9a27c', pal.ink);
  flag(k, k.build.country ?? 'PL', x0 + 2, deck, 25, 11);
}

/** the start booth on its tower */
function startTower(k: HillKit): void {
  const { g, pal, geo } = k;
  const winter = k.season === 'winter';
  const sx = geo.start;
  const floor = geo.inrun(sx);
  const ground = backGround(k);
  const x0 = sx - 35;
  const x1 = sx + 4;
  const deck = floor + 1;
  // legs: a stone shaft at the back (stairs and lift), a steel trestle at the front
  const shaft0 = x0 + 2;
  const shaft1 = x0 + 17;
  trestle(k, shaft1 + 4, x1 - 2, deck + 4, deck + 6, ground, 2.8);
  const foot = Math.max(ground(shaft0), ground(shaft1)) + 5;
  blocks(k, new Path().rect(shaft0, deck + 3, shaft1 - shaft0, foot - deck - 3), [shaft0, deck + 3, shaft1, foot], 3.6, [pal.concrete[1]!, pal.concrete[3]!, pal.concrete[4]!]);
  g.rect(shaft1 - 4.5, deck + 3, 4.5, foot - deck - 3, `${pal.concrete[0]!}66`);
  for (let y = deck + 13; y < foot - 16; y += 17) {
    g.rect(shaft0 + 4.4, y - 0.6, 5.2, 8.2, pal.concrete[1]!);
    g.rect(shaft0 + 5, y, 4, 7, pal.glass[1]);
    g.poly([[shaft0 + 5, y], [shaft0 + 8, y], [shaft0 + 5, y + 5]], pal.glass[2]);
    if (k.lit) g.as('glow', () => g.rect(shaft0 + 5, y, 4, 7, pal.window));
  }
  // the floor of the booth, on brackets
  g.poly([[x0 + 1, deck + 3.6], [x1, deck + 3.6], [x1 - 5, deck + 8], [x0 + 6, deck + 8]], pal.wood[0]!);
  g.rect(x0 - 2, deck, x1 - x0 + 5, 3.8, pal.wood[2]!);
  g.rect(x0 - 2, deck, x1 - x0 + 5, 1.1, pal.wood[4]!);
  // the cabin: windows all round between wooden posts
  const roof = floor - 21;
  const sill = floor - 6.2;
  g.rect(x0 + 1, roof, x1 - x0 - 6, floor - roof + 1, pal.wood[1]!);
  g.rect(x0 + 1, sill, x1 - x0 - 6, floor + 1 - sill, pal.wood[2]!);
  for (let y = sill + 1.8; y < floor; y += 1.8) g.line([[x0 + 1, y], [x1 - 5, y]], pal.wood[1]!, 0.35);
  g.rect(x0 + 1, sill - 0.6, x1 - x0 - 6, 1.1, pal.wood[4]!);
  const gx0 = x0 + 3;
  const gx1 = x1 - 7;
  const n = 4;
  const pane = (gx1 - gx0) / n;
  for (let i = 0; i < n; i++) {
    const a = gx0 + i * pane + 0.8;
    const w = pane - 1.6;
    const y0 = roof + 2.6;
    const h = sill - y0 - 1.4;
    if (k.lit) {
      g.as('glow', () => {
        g.rect(a, y0, w, h, pal.window);
        g.rect(a, y0 + h * 0.62, w, h * 0.38, '#f2a94f');
      });
    } else {
      g.rect(a, y0, w, h, pal.glass[1]);
      g.poly([[a, y0], [a + w * 0.75, y0], [a + w * 0.1, y0 + h], [a, y0 + h]], pal.glass[2]);
      g.poly([[a + w * 0.3, y0], [a + w * 0.52, y0], [a + w * 0.02, y0 + h * 0.8], [a, y0 + h * 0.55]], pal.glass[3]);
      g.rect(a, y0 + h * 0.8, w, h * 0.2, pal.glass[0]);
    }
    if (i === 1 || i === 2) person(g, a + w * 0.5, sill + 0.5, 8.4, i === 1 ? pal.red : pal.blue, pal.ink, '#d9a27c', pal.ink);
  }
  // eaves
  g.poly([[x0 - 4, roof + 2.6], [x0 - 2, roof - 1.4], [x1 + 2, roof - 1.4], [x1 + 4, roof + 2.6]], pal.wood[1]!);
  g.rect(x0 - 4, roof + 0.2, x1 - x0 + 8, 2.5, pal.wood[3]!);
  g.rect(x0 - 4, roof + 0.2, x1 - x0 + 8, 0.8, pal.wood[4]!);
  g.poly([[x0 - 3, roof + 0.4], [x0, roof - 2.6], [x1, roof - 2.6], [x1 + 3, roof + 0.4]], pal.roof[1]!);
  if (winter) {
    const s: Pt[] = [];
    for (let x = x0 - 3.6; x <= x1 + 3.6; x += 3.6) s.push([x, roof - 3 - 1.7 * Math.sin((Math.PI * (x - x0 + 4)) / (x1 - x0 + 8)) - 0.35 * Math.sin(x)]);
    g.fill(new Path().smooth(s).line(x1 + 3.8, roof + 1).line(x0 - 3.8, roof + 1).close(), pal.piste[1]);
    g.fill(new Path().smooth(s).line(x1 + 2, roof - 0.9).line(x0 - 3.6, roof - 0.5).close(), pal.piste[3]);
  }
  // on the roof: masts, a dish, the flag
  g.rect(x0 + 17, roof - 6.6, 6, 3.4, pal.concrete[4]!);
  g.rect(x0 + 20.6, roof - 6.6, 2.4, 3.4, pal.concrete[2]!);
  for (const [x, h] of [[x0 + 27, 11], [x0 + 30, 14], [x0 + 34, 9]] as const) {
    g.line([[x, roof - 2], [x, roof - 2 - h]], pal.steel[1]!, 0.5);
    g.line([[x - 1.5, roof - h * 0.8], [x + 1.5, roof - h * 0.8]], pal.steel[1]!, 0.35);
  }
  flag(k, k.build.country ?? 'PL', x0 + 6, roof - 2, 13, 11);
  // the balcony in front of the cabin
  const rail = new Path();
  for (let x = x1 - 5; x <= x1 + 2.4; x += 2.4) rail.move(x, deck).line(x, deck - 5);
  g.stroke(rail, pal.steel[4]!, 0.5);
  g.line([[x1 - 5.5, deck - 5], [x1 + 2.8, deck - 5]], pal.white, 0.8);
}


/** the railing of the gangway where the jumpers sit down on the bar */
function gangway(k: HillKit, deck: number, x1: number): void {
  const { g, pal } = k;
  const rail = new Path();
  for (let x = x1 - 5; x <= x1 + 2.4; x += 2.4) rail.move(x, deck).line(x, deck - 5);
  g.stroke(rail, pal.steel[4]!, 0.5);
  g.line([[x1 - 5.5, deck - 5], [x1 + 2.8, deck - 5]], pal.white, 0.8);
}

/** a pane of glass in a box: lit from inside, or with the sky in it */
function pane(k: HillKit, x: number, y: number, w: number, h: number): void {
  const { g, pal } = k;
  if (k.lit) {
    g.as('glow', () => {
      g.rect(x, y, w, h, pal.window);
      g.rect(x, y + h * 0.62, w, h * 0.38, '#f2a94f');
    });
    return;
  }
  g.rect(x, y, w, h, pal.glass[1]);
  g.poly([[x, y], [x + w * 0.75, y], [x + w * 0.1, y + h], [x, y + h]], pal.glass[2]);
  g.poly([[x + w * 0.3, y], [x + w * 0.52, y], [x + w * 0.02, y + h * 0.8], [x, y + h * 0.55]], pal.glass[3]);
}

/** snow on a flat or slightly sloping roof from a to b, `d` px thick */
function roofSnow(k: HillKit, a: Pt, b: Pt, d: number): void {
  if (k.season !== 'winter') return;
  const { g, pal } = k;
  const s: Pt[] = [];
  for (let i = 0; i <= 10; i++) {
    const u = i / 10;
    s.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - d * (0.55 + 0.45 * Math.sin(Math.PI * u)) - 0.25 * Math.sin(i * 2.3)]);
  }
  g.fill(new Path().smooth(s).line(b[0] + 0.6, b[1] + 0.8).line(a[0] - 0.6, a[1] + 0.8).close(), k.pal.piste[1]);
  g.fill(new Path().smooth(s).line(b[0] - 1.4, b[1] - d * 0.3).line(a[0], a[1] - d * 0.2).close(), pal.piste[3]);
}

/** a wooden box with a wide pane on concrete legs, the roof rises towards the hill */
function startModern(k: HillKit): void {
  const { g, pal, geo } = k;
  const deck = geo.inrun(geo.start) + 1;
  const ground = backGround(k);
  const x1 = geo.start + 4;
  const x0 = x1 - 42;
  // two concrete legs and between them the shaft of the lift: a closed wall with a slot of light on every floor and the cabin on its way
  const foot = Math.max(ground(x0 + 6), ground(x1 - 6)) + 5;
  for (const [a, w] of [[x0 + 5, 6], [x1 - 13, 7]] as const) {
    g.rect(a, deck + 3, w, foot - deck - 3, pal.concrete[3]!);
    g.rect(a + w * 0.6, deck + 3, w * 0.4, foot - deck - 3, pal.concrete[1]!);
  }
  g.rect(x0 + 13, deck + 3, x1 - x0 - 28, foot - deck - 3, pal.steel[0]!);
  const sw = x1 - x0 - 28;
  g.rect(x0 + 13, deck + 3, sw * 0.55, foot - deck - 3, pal.steel[1]!);
  const joints = new Path();
  for (let y = deck + 12; y < foot - 3; y += 9) joints.move(x0 + 13, y).line(x0 + 13 + sw, y);
  g.stroke(joints, pal.steel[0]!, 0.6);
  const cabin = deck + 6 + Math.round((foot - deck) * 0.045) * 9;
  for (let y = deck + 15; y < foot - 9; y += 18) if (Math.abs(y - cabin) > 12) pane(k, x0 + 13 + sw * 0.32, y, sw * 0.26, 5);
  if (cabin < foot - 12) pane(k, x0 + 14.5, cabin, sw - 3, 8);
  g.rect(x0 - 1, deck, x1 - x0 + 4, 3.6, pal.concrete[3]!);
  g.rect(x0 - 1, deck, x1 - x0 + 4, 1, pal.concrete[4]!);
  // the box
  const lo = deck - 17;
  const hi = deck - 23;
  const roof = (x: number): number => lo + ((hi - lo) * (x - x0)) / (x1 - x0 - 4);
  const right = x1 - 4;
  g.poly([[x0, roof(x0)], [right, roof(right)], [right, deck], [x0, deck]], pal.wood[2]!);
  const boardsLine = new Path();
  for (let x = x0 + 2; x < right; x += 2) boardsLine.move(x, roof(x)).line(x, deck);
  g.stroke(boardsLine, pal.wood[1]!, 0.35);
  g.poly([[right - 5, roof(right - 5)], [right, roof(right)], [right, deck], [right - 5, deck]], pal.wood[0]!);
  g.rect(x0 + 3, deck - 13.4, 23, 9.6, pal.steel[0]!);
  for (let i = 0; i < 3; i++) pane(k, x0 + 3.7 + i * 7.5, deck - 12.7, 6.7, 8.2);
  person(g, x0 + 11, deck - 4.6, 7.4, pal.blue, pal.ink, '#d9a27c', pal.ink);
  person(g, x0 + 18, deck - 4.6, 7.4, pal.red, pal.white, '#d9a27c', pal.ink);
  g.rect(x0 + 28.5, deck - 12.6, 4.6, 12.6, pal.steel[0]!);
  g.rect(x0 + 29.2, deck - 11.9, 3.2, 11.9, pal.white);
  // the roof slab, lamps on it
  g.poly([[x0 - 3, roof(x0 - 3)], [right + 5, roof(right + 5)], [right + 5, roof(right + 5) - 2.4], [x0 - 3, roof(x0 - 3) - 2.4]], pal.wood[3]!);
  g.poly([[x0 - 3, roof(x0 - 3) - 1.6], [right + 5, roof(right + 5) - 1.6], [right + 5, roof(right + 5) - 2.6], [x0 - 3, roof(x0 - 3) - 2.6]], pal.white);
  roofSnow(k, [x0 - 2.6, roof(x0 - 2.6) - 2.6], [right + 4.6, roof(right + 4.6) - 2.6], 2.4);
  for (const x of [x0 + 16, x0 + 23, x0 + 30]) {
    g.line([[x, roof(x) - 3], [x, roof(x) - 7]], pal.steel[1]!, 0.6);
    g.rect(x - 2.4, roof(x) - 10.4, 5.2, 3.8, pal.steel[1]!);
    g.as('glow', () => g.rect(x - 1.8, roof(x) - 9.8, 4, 2.6, k.lit ? pal.lamp[0] : pal.steel[4]!));
  }
  flag(k, k.build.country ?? 'PL', x0 + 5, roof(x0 + 5) - 2, 17, 12);
  gangway(k, deck, x1);
}

/** a tall concrete shaft with a round glazed room and a ring under it, like the tower of an airport */
function startControl(k: HillKit): void {
  const { g, pal, geo } = k;
  const deck = geo.inrun(geo.start) + 1;
  const ground = backGround(k);
  const x1 = geo.start + 3;
  const w = 25;
  const x0 = x1 - w - 4;
  const mid = x0 + w / 2;
  const foot = ground(mid) + 8;
  const top = deck - 15;
  // the shaft
  g.poly([[x0 + 1, top], [x0 + w - 1, top], [x0 + w + 1.5, foot], [x0 - 1.5, foot]], pal.concrete[3]!);
  g.poly([[x0 + 1, top], [x0 + 6, top], [x0 + 5, foot], [x0 - 1.5, foot]], pal.concrete[4]!);
  g.poly([[x0 + w * 0.68, top], [x0 + w - 1, top], [x0 + w + 1.5, foot], [x0 + w * 0.7, foot]], pal.concrete[1]!);
  const joints = new Path();
  for (let y = top + 9; y < foot; y += 9) joints.move(x0, y).line(x0 + w, y);
  g.stroke(joints, pal.concrete[2]!, 0.4);
  for (let y = deck + 17; y < foot - 8; y += 14) pane(k, mid - 3.5, y, 7, 5);
  // the deck to the inrun
  g.rect(x0 + 2, deck, x1 - x0 + 1, 3.6, pal.concrete[2]!);
  g.rect(x0 + 2, deck, x1 - x0 + 1, 1, pal.concrete[4]!);
  pane(k, x0 + w - 7, deck - 10, 4.6, 10);
  // the ring, the glazed room leaning outwards, the roof
  const ring = (y: number, half: number, h: number, c: number): void => {
    g.poly([[mid - half, y], [mid + half, y], [mid + half - 2, y + h], [mid - half + 2, y + h]], pal.concrete[c]!);
    g.poly([[mid + half * 0.35, y], [mid + half, y], [mid + half - 2, y + h], [mid + half * 0.33, y + h]], pal.concrete[c - 2]!);
  };
  ring(top - 2, 17, 4.6, 3);
  const g0 = top - 11;
  g.poly([[mid - 16.5, g0], [mid + 16.5, g0], [mid + 14, top - 2], [mid - 14, top - 2]], pal.steel[0]!);
  for (let i = 0; i < 6; i++) pane(k, mid - 14.6 + i * 4.95, g0 + 1, 4.3, 7.4);
  person(g, mid - 4, top - 2.4, 6.6, pal.red, pal.ink, '#d9a27c', pal.ink);
  ring(g0 - 3.4, 19, 3.6, 4);
  ring(g0 - 7.5, 11, 4.2, 3);
  roofSnow(k, [mid - 19, g0 - 3.4], [mid - 11, g0 - 3.4], 1.5);
  roofSnow(k, [mid - 11, g0 - 7.5], [mid + 11, g0 - 7.5], 2.2);
  roofSnow(k, [mid + 11, g0 - 3.4], [mid + 19, g0 - 3.4], 1.3);
  g.line([[mid + 4, g0 - 8], [mid + 4, g0 - 21]], pal.steel[1]!, 0.6);
  g.line([[mid + 2, g0 - 17], [mid + 6, g0 - 17]], pal.steel[1]!, 0.4);
  g.as('glow', () => g.fill(new Path().circle(mid + 4, g0 - 21.4, 0.9), pal.red));
  flag(k, k.build.country ?? 'PL', mid - 7, g0 - 8, 13, 12);
  gangway(k, deck, x1);
}

/** a Japanese house on a frame of timber: a hall with lit paper windows under a wide curved roof, a smaller one above */
function startPagoda(k: HillKit): void {
  const { g, pal, geo } = k;
  const deck = geo.inrun(geo.start) + 1;
  const ground = backGround(k);
  const x1 = geo.start + 4;
  const x0 = x1 - 40;
  const mid = (x0 + x1) / 2 - 2;
  // the timber frame: posts, rails and braces
  const posts = [x0 + 3, x0 + 14, x0 + 25, x1 - 5];
  const foot = (x: number): number => ground(x) + 5;
  for (let i = 0; i + 1 < posts.length; i++) {
    const a = posts[i]!;
    const b = posts[i + 1]!;
    const deep = Math.min(foot(a), foot(b)) - deck - 6;
    const bays = Math.max(1, Math.round(deep / 15));
    for (let j = 0; j < bays; j++) {
      const y0 = deck + 4 + (deep * j) / bays;
      const y1 = deck + 4 + (deep * (j + 1)) / bays;
      g.line([[a, y1], [b, y0]], pal.wood[0]!, 1.1);
      g.line([[a, y0], [b, y1]], pal.wood[1]!, 1.1);
      g.line([[a, y1], [b, y1]], pal.wood[1]!, 1.4);
    }
  }
  for (const x of posts) {
    g.rect(x - 1.4, deck + 3, 2.8, foot(x) - deck - 3, pal.wood[1]!);
    g.rect(x - 1.4, deck + 3, 1, foot(x) - deck - 3, pal.wood[3]!);
    g.rect(x - 2.4, foot(x) - 2.4, 4.8, 4.6, pal.concrete[2]!);
  }
  g.rect(x0 - 2, deck, x1 - x0 + 5, 3.6, pal.wood[1]!);
  g.rect(x0 - 2, deck, x1 - x0 + 5, 1, pal.wood[3]!);
  /** a hall between two columns: posts and paper windows */
  const hall = (a: number, b: number, y0: number, y1: number, n: number): void => {
    g.rect(a, y0, b - a, y1 - y0, pal.wood[0]!);
    const w = (b - a - 1.2) / n;
    for (let i = 0; i < n; i++) {
      const x = a + 1.2 + i * w;
      const paper = (): void => g.rect(x, y0 + 2.2, w - 1.2, y1 - y0 - 4.4, k.lit ? pal.window : pal.wall[2]!);
      if (k.lit) g.as('glow', paper);
      else paper();
      const bars = new Path().move(x + (w - 1.2) / 2, y0 + 2.2).line(x + (w - 1.2) / 2, y1 - 2.2);
      for (let q = 1; q < 3; q++) bars.move(x, y0 + 2.2 + ((y1 - y0 - 4.4) * q) / 3).line(x + w - 1.2, y0 + 2.2 + ((y1 - y0 - 4.4) * q) / 3);
      g.stroke(bars, pal.wood[2]!, 0.35);
    }
  };
  hall(x0 + 3, x1 - 5, deck - 13, deck, 5);
  curvedRoof(k, mid, deck - 12, (x1 - x0) / 2 + 4, 9, (x1 - x0) / 2 - 9);
  hall(mid - 11, mid + 11, deck - 27, deck - 20, 3);
  curvedRoof(k, mid, deck - 26, 18, 9, 6);
  g.fill(new Path().circle(mid, deck - 36.4, 1.1), pal.wood[3]!);
  flag(k, k.build.country ?? 'JP', x0 + 1, deck, 31, 13);
  gangway(k, deck, x1);
}
