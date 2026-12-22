import { describe, it } from 'vitest';
import { botTable, factorTable, hillTable, landingTable, modsTable, poseTable, prepareAll, riskTable, timingTable, windTable } from './report';

// Prints the calibration tables of docs/spikes/MODERN_FIZYKA.md. Skipped unless MODERN_REPORT=1.
describe.skipIf(!process.env.MODERN_REPORT)('modern report', () => {
  it('prints tables', () => {
    const hills = prepareAll();
    const out = [
      '## Skocznie', hillTable(hills),
      '## Gracze', botTable(hills),
      '## Czynniki', factorTable(hills),
      '## Timing wybicia (ticki przed progiem → m)', timingTable(hills, [0, 8, 12, 14, 16, 18, 20, 24, 30]),
      '## Sylwetka (stała) → m', poseTable(hills),
      '## Za HS (ideal: odległość · h_eq · ryzyko telemark/równonóż)', riskTable(hills),
      '## Moment lądowania (good, ticki przed ziemią → poza · ryzyko)', landingTable(hills, [6, 12, 18, 24, 30, 40, 60]),
      '## Modyfikatory (good, belka 15: odległość · km/h)', modsTable(hills),
      '## Wiatr zmienny', windTable(hills, Number(process.env.MODERN_SEEDS ?? 30)),
    ].join('\n\n');
    console.log(out);
  }, 600_000);
});
