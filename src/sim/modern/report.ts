// Modern spike: calibration tables for the report (docs/spikes/MODERN_FIZYKA.md §8). Run:
//   MODERN_REPORT=1 npx vitest run src/modern/report.test.ts
import { DT } from './constants';
import { BOTS, jumpWithBot, type Bot } from './bots';
import { fixture, MODERN_HILLS } from './fixtures';
import { createModernJump, kmh, type ModernJump, type ModernJumpParams } from './jump';
import { inrunTopH, type ModernTrack as ModernHill } from './track';

export const run = (h: ModernHill, bot: Bot, p: ModernJumpParams): ModernJump => jumpWithBot(() => createModernJump(h, p), bot);

const f1 = (v: number): string => v.toFixed(1);
const f2 = (v: number): string => v.toFixed(2);

export function hillTable(hills: ModernHill[]): string {
  const rows = ['| skocznia | K / HS | belka domyślna | jej wysokość nad progiem | belki | szczyt rozbiegu |', '|---|---|---|---|---|---|'];
  for (const h of hills) {
    rows.push(`| ${h.id} | ${h.K} / ${h.HS} | ${h.defaultGate} | ${f1(h.gateH[h.defaultGate - 1] as number)} m | 1–${h.gateH.length} (${f1(h.gateH[0] as number)}–${f1(h.gateH[h.gateH.length - 1] as number)} m) | ${f1(inrunTopH(h))} m |`);
  }
  return rows.join(String.fromCharCode(10));
}

export function botTable(hills: ModernHill[]): string {
  const rows = [
    '| skocznia | gracz | belka | v próg km/h | v⊥ m/s | odległość m | czas lotu s | maks. wys. m | v lądowania km/h | h_eq m | ryzyko ‰ |',
    '|---|---|---|---|---|---|---|---|---|---|---|',
  ];
  for (const h of hills) {
    for (const b of ['ideal', 'good', 'average', 'weak']) {
      const j = run(h, BOTS[b] as Bot, { gate: h.defaultGate });
      rows.push(
        `| ${h.id} | ${b} | ${h.defaultGate} | ${f1(kmh(j.takeoffSpeed))} | ${f2(j.vPerpTakeoff)} | **${f1(j.distance)}** | ${f2(j.flightTicks * DT)} | ${f1(j.maxHeight)} | ${f1(kmh(j.landingSpeed))} | ${f2(j.hEq)} | ${j.risk} |`,
      );
    }
  }
  return rows.join('\n');
}

export function factorTable(hills: ModernHill[]): string {
  const rows = [
    '| skocznia | K / HS | ideal belka 15 | ideal/HS | m na belkę (good) | m na 1 m/s pod narty | m na 1 m/s w plecy | v próg km/h belka 1 / 15 / 30 |',
    '|---|---|---|---|---|---|---|---|',
  ];
  for (const h of hills) {
    const g = BOTS.good as Bot;
    const d = (p: ModernJumpParams, b: Bot = g): ModernJump => run(h, b, p);
    const ideal = d({ gate: h.defaultGate }, BOTS.ideal as Bot).distance;
    const g15 = d({ gate: h.defaultGate }).distance;
    const g20 = d({ gate: h.defaultGate + 5 }).distance;
    const g10 = d({ gate: h.defaultGate - 5 }).distance;
    const head = d({ gate: h.defaultGate, wind: { mean: 2, sigma: 0, gustRate: 0 } }).distance;
    const tail = d({ gate: h.defaultGate, wind: { mean: -2, sigma: 0, gustRate: 0 } }).distance;
    const v1 = kmh(d({ gate: 1 }).takeoffSpeed);
    const v15 = kmh(d({ gate: h.defaultGate }).takeoffSpeed);
    const v30 = kmh(d({ gate: h.gateH.length }).takeoffSpeed);
    rows.push(
      `| ${h.id} | ${h.K} / ${h.HS} | ${f1(ideal)} | ${f2(ideal / h.HS)} | ${f2((g20 - g10) / 10)} | ${f1((head - g15) / 2)} | ${f1((g15 - tail) / 2)} | ${f1(v1)} / ${f1(v15)} / ${f1(v30)} |`,
    );
  }
  return rows.join('\n');
}

/** take-off timing sweep on one hill: lead ticks → distance (good flight) */
export function timingTable(hills: ModernHill[], leads: number[]): string {
  const rows = [`| skocznia | ${leads.map((l) => `${l}`).join(' | ')} |`, `|---|${leads.map(() => '---').join('|')}|`];
  for (const h of hills) {
    const ds = leads.map((l) => f1(run(h, { ...(BOTS.ideal as Bot), lead: l }, { gate: h.defaultGate }).distance));
    rows.push(`| ${h.id} | ${ds.join(' | ')} |`);
  }
  return rows.join('\n');
}

/** pose held → distance (perfect take-off) */
export function poseTable(hills: ModernHill[]): string {
  const bands: [string, number, number][] = [
    ['42 (przerot.)', 38, 45],
    ['52 (opt.)', 50, 61],
    ['65', 62, 70],
    ['81', 72, 90],
    ['101', 92, 110],
    ['126', 112, 130],
  ];
  const rows = [`| skocznia | ${bands.map((b) => b[0]).join(' | ')} |`, `|---|${bands.map(() => '---').join('|')}|`];
  for (const h of hills) {
    const ds = bands.map(([, lo, hi]) => f1(run(h, { ...(BOTS.ideal as Bot), lo, hi }, { gate: h.defaultGate }).distance));
    rows.push(`| ${h.id} | ${ds.join(' | ')} |`);
  }
  return rows.join('\n');
}

/** gusty wind: mean / spread / falls of the good jumper over n seeds */
export function windTable(hills: ModernHill[], n: number): string {
  const rows = ['| skocznia | wiatr | good: średnia m | min–max m | upadki |', '|---|---|---|---|---|'];
  const setups: [string, ModernJumpParams['wind']][] = [
    ['0 ± 0,5 m/s, podmuchy', { mean: 0, sigma: 0.5, gustRate: 0.5 }],
    ['+1,5 ± 1 (pod narty)', { mean: 1.5, sigma: 1, gustRate: 1 }],
    ['−1,5 ± 1 (w plecy)', { mean: -1.5, sigma: 1, gustRate: 1 }],
  ];
  for (const h of hills) {
    for (const [label, wind] of setups) {
      const ds: number[] = [];
      let falls = 0;
      for (let s = 1; s <= n; s++) {
        const j = run(h, BOTS.good as Bot, { gate: h.defaultGate, wind, seed: s * 7919 });
        ds.push(j.distance);
        if (j.fall !== 'none') falls++;
      }
      const mean = ds.reduce((a, b) => a + b, 0) / n;
      rows.push(`| ${h.id} | ${label} | ${f1(mean)} | ${f1(Math.min(...ds))}–${f1(Math.max(...ds))} | ${falls}/${n} |`);
    }
  }
  return rows.join('\n');
}

export const prepareAll = (): ModernHill[] => MODERN_HILLS.map((h) => fixture(h.id, h.params).track);

/** beyond HS: the ideal jumper from higher gates — distance, e.LH and risk (telemark / two-footed) */
export function riskTable(hills: ModernHill[]): string {
  const gates = [15, 18, 21, 24, 27, 30];
  const rows = [`| skocznia | ${gates.map((g) => `belka ${g}`).join(' | ')} |`, `|---|${gates.map(() => '---').join('|')}|`];
  for (const h of hills) {
    const cells = gates.map((g) => {
      const t = run(h, BOTS.ideal as Bot, { gate: g });
      const tf = run(h, { ...(BOTS.ideal as Bot), landing: 'twoFeet', landTicks: 24 }, { gate: g });
      return `${f1(t.distance)} m · ${f2(t.hEq)} m · ${t.risk}/${tf.risk}‰`;
    });
    rows.push(`| ${h.id} (HS ${h.HS}) | ${cells.join(' | ')} |`);
  }
  return rows.join('\n');
}

/** landing key timing: ticks before the ground → result of the ideal jump (telemark) */
export function landingTable(hills: ModernHill[], ticks: number[]): string {
  const rows = [`| skocznia | ${ticks.map((t) => `${t}`).join(' | ')} |`, `|---|${ticks.map(() => '---').join('|')}|`];
  for (const h of hills) {
    const cells = ticks.map((lt) => {
      const j = run(h, { ...(BOTS.good as Bot), landTicks: lt }, { gate: h.defaultGate });
      return `${j.pose} · ${j.risk}‰${j.fall === 'none' ? '' : ' ✗'}`;
    });
    rows.push(`| ${h.id} | ${cells.join(' | ')} |`);
  }
  return rows.join('\n');
}

/** modifier hooks: effect on the good jumper at the default gate (calm) */
export function modsTable(hills: ModernHill[]): string {
  const cases: [string, ModernJumpParams['mods']][] = [
    ['neutralne', {}],
    ['kombinezon: nośność ×1,05', { liftMul: 1.05 }],
    ['kombinezon: opór ×0,95', { dragMul: 0.95 }],
    ['rozbieg: prędkość +1 km/h', { speedAdd: 1 / 3.6 }],
    ['smar: prędkość ×1,01', { speedMul: 1.01 }],
    ['słabe warunki: prędkość ×0,99', { speedMul: 0.99 }],
    ['siła wybicia ×1,1', { pushMul: 1.1 }],
    ['siła wybicia ×0,9', { pushMul: 0.9 }],
  ];
  const rows = [`| modyfikator | ${hills.map((h) => h.id).join(' | ')} |`, `|---|${hills.map(() => '---').join('|')}|`];
  for (const [label, mods] of cases) {
    const cells = hills.map((h) => {
      const j = run(h, BOTS.good as Bot, { gate: h.defaultGate, mods });
      return `${f1(j.distance)} m · ${f1(kmh(j.takeoffSpeed))}`;
    });
    rows.push(`| ${label} | ${cells.join(' | ')} |`);
  }
  return rows.join('\n');
}
