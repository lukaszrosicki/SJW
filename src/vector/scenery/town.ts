// The chalet of a mountain town: a timber villa with a steep roof, gable to the front, one side in the shade. Pure.
import { Path, type Pt } from '../path';
import type { Kit } from './kit';
import { alpha } from './tint';

/** a mountain house standing on (x, y), `w` px wide: gable to the viewer, the long side in the shade, a wide roof with thick snow */
export function house(k: Kit, x: number, y: number, w: number, kind: 'timber' | 'plaster' | 'stone'): void {
  const { g, pal, r } = k;
  const winter = k.season === 'winter';
  const u = w / 28;
  const front = w * 0.64;
  const x0 = x - w / 2;
  const xf = x0 + front;
  const x1 = x0 + w;
  const mid = x0 + front / 2;
  const h = w * r.range(0.4, 0.47);
  const pitch = front * r.range(0.46, 0.56);
  const eave = y - h;
  const ridge = eave - pitch;
  const over = 2.5 * u;
  const upper = [pal.wood[1]!, pal.wood[2]!, pal.wood[0]!];
  const lower = kind === 'timber' ? [pal.wood[1]!, pal.wood[2]!] : kind === 'plaster' ? [pal.wall[0]!, pal.wall[2]!] : [pal.concrete[2]!, pal.concrete[4]!];
  const floor = y - h * 0.5;
  // the long side, then the gable: plastered or stone ground floor, timber above
  g.rect(xf, eave, x1 - xf, h, lower[0]!);
  g.rect(xf, eave, x1 - xf, h * 0.5, upper[0]!);
  g.rect(x0, floor, front, h * 0.5, lower[1]!);
  g.poly([[x0, floor], [x0, eave], [mid, ridge + u], [xf, eave], [xf, floor]], upper[1]!);
  const logs = new Path();
  for (let ly = floor - 1.3 * u; ly > ridge + 4 * u; ly -= 1.35 * u) {
    const cut = ly < eave ? ((eave - ly) / pitch) * (front / 2) : 0;
    logs.move(x0 + cut, ly).line(ly < eave ? xf - cut : x1, ly);
  }
  if (kind === 'timber') for (let ly = floor + 1.3 * u; ly < y - 2 * u; ly += 1.35 * u) logs.move(x0, ly).line(x1, ly);
  g.stroke(logs, alpha(upper[2]!, 0.55), 0.24 * u);
  // the stone foot
  g.rect(x0 - 0.3 * u, y - 1.9 * u, w + 0.6 * u, 2.3 * u, pal.concrete[2]!);
  g.rect(x0 - 0.3 * u, y - 1.9 * u, front + 0.3 * u, 2.3 * u, pal.concrete[3]!);
  // windows: a white frame with a cross, shutters on the gable
  const shutter = kind === 'timber' ? pal.wall[1]! : pal.wood[1]!;
  const win = (wx: number, wy: number, s: number, wings: boolean): void => {
    if (wings) {
      g.rect(wx - 1.75 * s, wy, 0.75 * s, 2.6 * s, shutter);
      g.rect(wx + s, wy, 0.75 * s, 2.6 * s, shutter);
    }
    g.rect(wx - 1.05 * s, wy - 0.15 * s, 2.1 * s, 2.95 * s, pal.wall[2]!);
    const pane = (): void => g.rect(wx - 0.8 * s, wy + 0.1 * s, 1.6 * s, 2.3 * s, k.lit ? pal.window : pal.glass[0]);
    if (k.lit) g.as('glow', pane);
    else {
      pane();
      g.poly([[wx - 0.8 * s, wy + 0.1 * s], [wx + 0.6 * s, wy + 0.1 * s], [wx - 0.8 * s, wy + 1.9 * s]], pal.glass[2]);
    }
    g.rect(wx - 0.12 * s, wy, 0.24 * s, 2.5 * s, pal.wall[2]!);
    if (winter) g.rect(wx - 1.2 * s, wy + 2.6 * s, 2.4 * s, 0.4 * s, pal.piste[2]);
  };
  for (const at of [0.22, 0.78]) win(x0 + front * at, floor + h * 0.1, 1.02 * u, true);
  g.rect(mid - 1.5 * u, y - h * 0.4, 3 * u, h * 0.4 - 1.4 * u, pal.wood[0]!);
  g.rect(mid - 1 * u, y - h * 0.35, 2 * u, h * 0.35 - 1.4 * u, pal.wood[3]!);
  for (const at of [0.26, 0.5, 0.74]) win(x0 + front * at, eave + h * 0.06, 0.95 * u, false);
  win(mid, eave - pitch * 0.42, 0.85 * u, false);
  for (const wy of [eave + h * 0.12, floor + h * 0.12]) win((xf + x1) / 2, wy, 0.9 * u, false);
  // the balcony across the gable
  g.rect(x0 - 0.7 * u, floor - 0.5 * u, front + 1.4 * u, 1.1 * u, pal.wood[0]!);
  g.rect(x0 - 0.7 * u, floor - 3.4 * u, front + 1.4 * u, 2.9 * u, alpha(pal.wood[1]!, 0.92));
  const bars = new Path();
  for (let bx = x0; bx < xf; bx += 1.3 * u) bars.move(bx, floor - 3 * u).line(bx, floor - 0.5 * u);
  g.stroke(bars, pal.wood[3]!, 0.42 * u);
  g.rect(x0 - 0.9 * u, floor - 3.8 * u, front + 1.8 * u, 0.75 * u, winter ? pal.piste[3] : pal.wood[4]!);
  // the shade of the roof on the walls
  g.poly([[x0, eave], [mid, ridge + u], [xf, eave], [xf, eave + 1.6 * u], [mid, ridge + 3.8 * u], [x0, eave + 1.6 * u]], alpha(pal.ink, 0.3));
  g.rect(xf, eave, x1 - xf, 2 * u, alpha(pal.ink, 0.3));
  // the roof: the long slope, the boards of the gable, snow lying thick on both
  const low = eave + over * 0.75;
  const slope: Pt[] = [[mid, ridge], [x1 - front * 0.2, ridge], [x1 + over, low], [xf + over, low]];
  g.poly(slope, winter ? pal.piste[1] : pal.roof[1]!);
  if (winter) {
    g.poly([[mid, ridge - 0.8 * u], [x1 - front * 0.2, ridge - 0.8 * u], [x1 + over * 0.4, low - 2.4 * u], [xf + over * 0.55, low - 2.4 * u]], pal.piste[2]);
    g.poly([[mid, ridge - 0.8 * u], [x1 - front * 0.36, ridge - 0.8 * u], [x1 - front * 0.12, eave - pitch * 0.4], [mid + front * 0.32, eave - pitch * 0.32]], pal.piste[3]);
  } else {
    const tiles = new Path();
    for (let q = 1; q < 6; q++) tiles.move(mid + ((xf + over - mid) * q) / 6, ridge + ((low - ridge) * q) / 6).line(x1 - front * 0.2 + ((over + front * 0.2) * q) / 6, ridge + ((low - ridge) * q) / 6);
    g.stroke(tiles, pal.roof[0]!, 0.35 * u);
    g.line([[mid, ridge], [x1 - front * 0.2, ridge]], pal.roof[2]!, 0.7 * u);
  }
  const edge = (lift: number): Pt[] => [[x0 - over, low - lift], [mid, ridge - lift * 1.1], [xf + over, low - lift]];
  g.line(edge(0), pal.wood[0]!, 2 * u, { join: 'miter' });
  g.line(edge(0.5 * u), pal.wood[3]!, 0.8 * u, { join: 'miter' });
  g.line(edge(winter ? 1.5 * u : 1.1 * u), winter ? pal.piste[3] : pal.roof[2]!, (winter ? 1.7 : 0.9) * u, { join: 'round', cap: 'round' });
  // the chimney
  const cx = x0 + w * 0.68;
  const cy = ridge + 2.4 * u;
  g.rect(cx, cy - 5 * u, 2.6 * u, 5 * u, pal.concrete[3]!);
  g.rect(cx + 1.5 * u, cy - 5 * u, 1.1 * u, 5 * u, pal.concrete[1]!);
  g.rect(cx - 0.4 * u, cy - 5.8 * u, 3.4 * u, 1.2 * u, winter ? pal.piste[3] : pal.concrete[4]!);
}
