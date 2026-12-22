// Jumper HD: the angle of every ANIM.SKI ski frame, measured from the original pixels.
// SJ3: frames 72..83 = the ski tilted down to the right (SuksiLaskussa / SuksiLennossa), 84..95 their vertical flips
// (LoadAnim, SJ3GRAPH.PAS). skiArt.ts draws one ski and rotates it to these angles.
import type { Sprite } from '../../../formats/animSki';

/** Angle (degrees, + = nose down to the right, SVG rotate sense) of the principal axis of the ski pixels. */
export function measureSkiAngle(s: Sprite): number {
  let n = 0;
  let mx = 0;
  let my = 0;
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (s.pixels[y * s.w + x]) {
    n++;
    mx += x;
    my += y;
  }
  mx /= n;
  my /= n;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (s.pixels[y * s.w + x]) {
    sxx += (x - mx) ** 2;
    syy += (y - my) ** 2;
    sxy += (x - mx) * (y - my);
  }
  return (0.5 * Math.atan2(2 * sxy, sxx - syy) * 180) / Math.PI;
}

/** the measured angles of frames 72..83 (jumper.test.ts measures them again) */
const SKI_ANGLES = [5.3736, 7.5415, 12.474, 17.471, 20.3115, 26.4508, 30.7826, 32.6679, 37.5832, 45, 50.3904, 57.3321] as const;

/** Angle of every ski frame 71..95 (84..95 = −angle of 72..83). */
export function skiFrameAngles(): Map<number, number> {
  const out = new Map<number, number>([[71, 0]]);
  SKI_ANGLES.forEach((a, i) => {
    out.set(72 + i, a);
    out.set(84 + i, -a);
  });
  return out;
}
