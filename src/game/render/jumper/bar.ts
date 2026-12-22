// Jumper HD: the start bar as a permanent element of the hill (not part of the jumper's frames): a beam on a post standing
// on the inrun at the start position (SJ3: the jumper always starts at sim column 10 — session.ts `bar` stage). Drawn
// behind the jumper in every frame, so it stays when the jumper leaves. Pivot = the ground point at the foot of the post.
import type { Pose } from './art';

export const BAR_ID = 20000;
/** world position (sim px) of the start: createJump → distX = −takeoffEdgeX + 10, x = distX + takeoffEdgeX + 0.5 */
export const BAR_START_X = 10.5;
/** the beam sits under the hips of the seated jumper (px right of the body pivot) */
export const BAR_DX = 0.8;
export const BAR_ORIG = { w: 6, h: 7, pivotX: 3, pivotY: 6 } as const;

export const BAR_POSE: Pose = {
  n: BAR_ID,
  label: 'belka startowa na słupku (stała część skoczni)',
  W: 18,
  H: 21,
  layers: [
    {
      id: 'bar',
      ops: [
        // a steel post with a strut, an aluminium beam with a pad and caps at its ends
        ['line', 10, 5, 10, 18.2, 1.2, 'B'],
        ['line', 9.3, 5.6, 9.3, 17.6, 0.35, 'b'],
        ['line', 10, 12.5, 5.2, 5, 0.6, 'B'],
        ['line', 7.4, 18.4, 12.6, 18.4, 0.8, 'S'],
        ['line', 1.8, 4, 16.2, 4, 1.4, 'b'],
        ['line', 2.3, 3.4, 15.7, 3.4, 0.4, 'e'],
        ['line', 5.4, 3, 12.6, 3, 0.8, 'L'],
        ['disc', 1.8, 4, 0.9, 'S'],
        ['disc', 16.2, 4, 0.9, 'S'],
      ],
    },
  ],
};
