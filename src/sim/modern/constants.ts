// Modern spike: the ONE constant set used on every hill (docs/spikes/MODERN_FIZYKA.md §3–§4) + modifier hooks (§7).
// SI units (m, s, kg, m/s). Sources and ranges are listed in the report; values marked "calibrated" were tuned in the spike.

export const TICK_HZ = 70;
/**
 * Game tempo (user, 2026-11-23: "1.2–1.5× faster"): one tick (1/70 s of real time, like Classic) advances the Modern physics
 * by TIME_SCALE/70 s. Everything measured in ticks (take-off 16, window 40, landing steps, pose keys) stays the same; the
 * jump simply plays faster than real life. 1 = real time.
 */
export const TIME_SCALE = 1.3;
/** physics seconds per tick */
export const DT = TIME_SCALE / TICK_HZ;
export const G = 9.81;

export const MODERN = {
  // --- body + air
  /** jumper + equipment, kg (Müller 2009: athletes ~55–70 kg + ~7 kg equipment) */
  mass: 68,
  /** air density, kg/m³ (ISA sea level 1.225; ~1.1 at 900 m) */
  rho: 1.15,

  // --- inrun (target-speed model, 2026-11-27; docs/10 §3): the speed at the edge is a property of the hill, not of the
  // drawn inrun. The jumper speeds up from the push-off to exactly that speed at the edge, however long the inrun is.
  /**
   * Inrun "height factor" (arcade): kept only for the SPACING of the gates on the drawn inrun (the norm spacing in height ÷ it),
   * so 30 gates fit on every hill. It no longer changes the speed.
   */
  inrunGravity: 2.35,
  inrunExp: 0.78,
  /** random spread of the edge speed from jump to jump (seeded, deterministic): sum of three uniforms, about ±σ, km/h */
  speedSigmaKmh: 0.25,

  // --- take-off (SJ3: 16 ticks)
  /** length of the push in ticks; perfect = the push ends exactly at the edge */
  pushTicks: 16,
  /** take-off key accepted only when the edge is at most this many ticks away (SJ3: 40 px ≈ 40 ticks at take-off speed) */
  windowTicks: 40,
  /** perpendicular take-off velocity of a perfect push, m/s (literature 2.2–3.0; simulation studies use 2.6–3.0) */
  vPerp: 3.75,
  /** too early: each tick beyond pushTicks loses 1/earlyTicks of the push (the jump fizzles on the table) */
  earlyTicks: 20,
  /** a mistimed take-off also spoils the flight position for the whole flight (SJ3: early take-off adds to pl every
   *  tick): lift × (1 − setupLoss·err), err = ticks outside the perfect plateau, floor setupFloor (calibrated) */
  setupLoss: 0.007,
  setupFloor: 0.88,
  /** take-off line = this fraction of the hill's design angle α when the table is flatter (1 = α, 0 = horizontal); docs/10 §3 */
  takeoffAngleMul: 0.8,
  /** first flight tick body angle (SJ3: 158) */
  takeoffPose: 158,

  /**
   * Flight "arcade gravity" (docs/10 §4): gravity in the air × a factor that grows from gravStart to gravEnd during the first
   * gravRamp seconds (physics s). SJ3 does the same with its t²·pl fall term: little pull right after the edge, more later, so the
   * arc peaks late (≈ 0.63 of the flight) as in Classic. 1 / 1 = real gravity.
   */
  gravStart: 0.6,
  gravEnd: 1.2,
  gravRamp: 2,
  /** wind in the lift: L × (1 + windLift · w / v), w FIS m/s (+ headwind). Calibrated to ~4–5 m per m/s on large hills. */
  windLift: 1.5,
  // --- flight aerodynamics. Pose b = SJ3 bodyAngle (0–900); bd = b/10. Optimum bd ≈ 5.5 (SJ3 sweet spot 50–61).
  /** lift area at the optimum pose, m² (calibrated; literature: stable V-style 0.6–0.9 m²) */
  liftOpt: 0.59,
  /** drag area at the optimum pose, m² (calibrated; literature 0.45–0.7 m²) */
  dragOpt: 0.39,
  /** pose of maximum L/D, bd */
  poseOpt: 5.5,
  /** width of the lift peak in bd: L = liftOpt / (1 + ((bd − poseOpt)/liftWidth)²) */
  liftWidth: 9.5,
  /** drag of the fully upright pose (landing preparation), m² */
  dragMax: 1.0,
  /** width of the drag rise: D = dragOpt + (dragMax − dragOpt)·(1 − 1/(1 + ((bd − poseOpt)/dragWidth)²)) */
  dragWidth: 12,
  /** leaning further than the optimum: drag −dragLean per bd below the optimum */
  dragLean: 0.02,
  /** over-rotation ("przeciągnięcie"): below stallPose lift ×(1 − stallSlope·(stallPose − bd)), floor stallFloor */
  stallPose: 5.0,
  stallSlope: 0.3,
  stallFloor: 0.25,

  // --- landing
  /** pose increments per tick after pressing a landing key (SJ3: telemark 9, two-footed 14) */
  landStepTelemark: 9,
  landStepTwoFeet: 14,
  /** prepared landing: pose at touchdown ≥ this (≈ 2/3 of the way up) */
  landPrepared: 300,
  /** equivalent landing height h = v⊥²/2g: no extra risk below hSafe, m (calibrated) */
  hSafe: 4.5,
  /** risk ‰ = 1 + riskK·(h − hSafe)² above hSafe (two-footed, prepared) */
  riskK: 30,
  /** telemark multiplies the risk (SJ3 ×3) */
  telemarkRisk: 3,
  /** unprepared landing (pose below landPrepared): risk ×(1 + unpreparedK·deficit/100) */
  unpreparedK: 2,
} as const;

export type ModernConstants = { -readonly [K in keyof typeof MODERN]: number };

/** Modifier hooks — all neutral at 1 / 0. See report §7 for ranges. */
export interface ModernMods {
  /** suit/technique: lift area ×, drag area × (flight) */
  liftMul: number;
  dragMul: number;
  /**
   * inrun speed at the edge: × and + m/s (equipment, wax, inrun position, skills, conditions — the modifiers of a later step;
   * docs/10 §3). Neutral = the hill's target speed for the gate.
   */
  speedMul: number;
  speedAdd: number;
  /** take-off power: v⊥ × */
  pushMul: number;
  /** take-off timing skill: |k − 16| ≤ band counts as perfect (ticks; neutral 1 = plateau 15–17) */
  perfectBand: number;
  /** stability: gust pose kick ×, stall threshold shift (bd, + = later stall) */
  gustPoseMul: number;
  stallShift: number;
  /** landing: risk × (skill, difficulty), hSafe + (m) */
  riskMul: number;
  hSafeAdd: number;
  /** difficulty: wind gust strength × */
  gustMul: number;
  /** what the technique costs with every judge (x10 points, on top of what the jump itself loses): the flight and the landing */
  styleAir: number;
  styleLand: number;
}

export const NEUTRAL_MODS: ModernMods = {
  liftMul: 1,
  dragMul: 1,
  speedMul: 1,
  speedAdd: 0,
  pushMul: 1,
  perfectBand: 1,
  gustPoseMul: 1,
  stallShift: 0,
  riskMul: 1,
  hSafeAdd: 0,
  gustMul: 1,
  styleAir: 0,
  styleLand: 0,
};
