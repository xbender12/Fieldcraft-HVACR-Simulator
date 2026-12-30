import { FryerSurfaceTemps, PITCO_DIAGNOSTIC_THRESHOLDS } from '@hvac/schema';

export interface OilVatState {
  oilTempF: number;
  ambientTempF: number;
  operatingDialTempF: number; // 200..400°F, default 350°F
  tstatClosed: boolean;
  hiLimitTripped: boolean;
  vatOilSmokeLevel: number; // 0..1
  oilBoilingActivity: number; // 0..1
  flueStackF: number;
  heatTubesF: number;
  gasValveBodyF: number;
  pilotAssemblyF: number;
  hiLimitBulbF: number;
}

export interface OilVatStepInput {
  dtSec: number;
  mainBurnersFiring: boolean;
  pilotLit: boolean;
  cloggedPilot: boolean;
  weldedTstat: boolean;
  openTstat: boolean;
  manifoldPressureInWc: number; // 4.0" W.C. NG nominal
  ambientTempF?: number; // Kitchen ambient 74..104°F (defaults to current state / 86°F)
}

export interface OilVatStepResult {
  oilTempF: number;
  tstatClosed: boolean;
  hiLimitTripped: boolean;
  justTrippedHiLimit: boolean;
  vatOilSmokeLevel: number;
  oilBoilingActivity: number;
  surfaceTemps: FryerSurfaceTemps;
}

export const HI_LIMIT_TRIP_TEMP_F = PITCO_DIAGNOSTIC_THRESHOLDS.hiLimitTripF;
export const HI_LIMIT_RESET_TEMP_F = PITCO_DIAGNOSTIC_THRESHOLDS.hiLimitResetBelowF;
export const OIL_SMOKE_START_TEMP_F = PITCO_DIAGNOSTIC_THRESHOLDS.oilSmokeStartF;

export function createInitialOilVatState(
  initialOilTempF = 75,
  ambientTempF = 86,
  operatingDialTempF = 350
): OilVatState {
  const safeAmbient = Number.isFinite(ambientTempF) ? Math.max(74, Math.min(104, ambientTempF)) : 86;
  return {
    oilTempF: initialOilTempF,
    ambientTempF: safeAmbient,
    operatingDialTempF,
    tstatClosed: initialOilTempF <= operatingDialTempF - 5,
    hiLimitTripped: false,
    vatOilSmokeLevel: initialOilTempF > OIL_SMOKE_START_TEMP_F
      ? Math.min(1, (initialOilTempF - OIL_SMOKE_START_TEMP_F) / 70)
      : 0,
    oilBoilingActivity: initialOilTempF > 320 ? Math.min(0.4, (initialOilTempF - 320) / 150) : 0,
    flueStackF: initialOilTempF > 250 ? 320 : safeAmbient + 18,
    heatTubesF: initialOilTempF + 8,
    gasValveBodyF: safeAmbient + 14,
    pilotAssemblyF: 480,
    hiLimitBulbF: initialOilTempF
  };
}

export function canResetHiLimit(state: OilVatState): boolean {
  return state.oilTempF < HI_LIMIT_RESET_TEMP_F;
}

/**
 * Thermal dynamics model for a 40–50 lb Pitco SG14 commercial open-pot/tube gas fryer vat.
 * Supports ambient heat-up, ±5°F thermostatic cycling, pilot-only cooldown,
 * welded-thermostat runaway overheat (>375°F smoke → 450°F PP10084 hi-limit trip,
 * requiring <405°F cooldown before manual reset), and FLIR surface temperatures.
 * ZERO DOM or Three.js imports.
 */
export function stepOilVat(state: OilVatState, input: OilVatStepInput): OilVatStepResult {
  const dt = Number.isFinite(input.dtSec) ? Math.max(0, Math.min(5, input.dtSec)) : 0;
  if (typeof input.ambientTempF === 'number' && Number.isFinite(input.ambientTempF)) {
    state.ambientTempF = Math.max(74, Math.min(104, input.ambientTempF));
  } else if (!Number.isFinite(state.ambientTempF)) {
    state.ambientTempF = 86;
  } else {
    state.ambientTempF = Math.max(74, Math.min(104, state.ambientTempF));
  }
  let justTrippedHiLimit = false;

  // Update operating thermostat contact state (±5°F hysteresis around dial setpoint)
  if (input.weldedTstat) {
    state.tstatClosed = true;
  } else if (input.openTstat) {
    state.tstatClosed = false;
  } else if (state.oilTempF >= state.operatingDialTempF + 5) {
    state.tstatClosed = false;
  } else if (state.oilTempF <= state.operatingDialTempF - 5) {
    state.tstatClosed = true;
  }

  // First-order energy balance for ~45 lb frying oil vat coupled to kitchen ambient (74..104°F)
  const burnerScale = Number.isFinite(input.manifoldPressureInWc)
    ? Math.max(0, Math.min(1.3, input.manifoldPressureInWc / PITCO_DIAGNOSTIC_THRESHOLDS.ngManifoldInWc))
    : 0;
  const restingTempF = input.pilotLit ? state.ambientTempF + 7 : state.ambientTempF;
  const coolingRateFPerSec = (state.oilTempF - restingTempF) * 0.0024;
  const ambientHeatFactor = Math.max(0.9, Math.min(1.12, 1 + (state.ambientTempF - 86) * 0.004));
  const heatingRateFPerSec = input.mainBurnersFiring ? 3.55 * burnerScale * ambientHeatFactor : 0;

  const nextOilTemp = state.oilTempF + (heatingRateFPerSec - coolingRateFPerSec) * dt;
  state.oilTempF = Number.isFinite(nextOilTemp)
    ? Math.max(state.ambientTempF, Math.min(500, nextOilTemp))
    : state.ambientTempF;

  // Manual-reset 450°F Hi-Limit (Pitco PP10084)
  if (!state.hiLimitTripped && state.oilTempF >= HI_LIMIT_TRIP_TEMP_F) {
    state.hiLimitTripped = true;
    justTrippedHiLimit = true;
  }

  // Oil smoke (begins past 375°F smoke point)
  const targetSmoke =
    state.oilTempF <= OIL_SMOKE_START_TEMP_F
      ? 0
      : Math.min(1, (state.oilTempF - OIL_SMOKE_START_TEMP_F) / 70);
  const smokeAlpha = 1 - Math.exp(-dt / (targetSmoke > state.vatOilSmokeLevel ? 2.5 : 8.0));
  state.vatOilSmokeLevel += (targetSmoke - state.vatOilSmokeLevel) * smokeAlpha;
  if (state.vatOilSmokeLevel < 0.01) state.vatOilSmokeLevel = 0;

  // Visible oil convection / rolling activity
  let targetBoil = 0;
  if (state.oilTempF > 365) {
    targetBoil = Math.min(1, 0.35 + (state.oilTempF - 365) / 85);
  } else if (input.mainBurnersFiring && state.oilTempF > 180) {
    targetBoil = Math.min(0.35, 0.1 + (state.oilTempF - 180) / 740);
  } else if (state.oilTempF > 260) {
    targetBoil = Math.min(0.15, (state.oilTempF - 260) / 600);
  }
  state.oilBoilingActivity += (targetBoil - state.oilBoilingActivity) * (1 - Math.exp(-dt / 1.5));
  if (state.oilBoilingActivity < 0.01) state.oilBoilingActivity = 0;

  // FLIR surface temperatures
  const targetFlueF = input.mainBurnersFiring
    ? Math.min(960, 660 + Math.max(0, state.oilTempF - 120) * 0.85)
    : input.pilotLit
      ? Math.max(state.ambientTempF + 28, state.oilTempF * 0.55)
      : Math.max(state.ambientTempF, state.oilTempF * 0.45);
  state.flueStackF += (targetFlueF - state.flueStackF) * (1 - Math.exp(-dt / 3.0));

  const targetTubesF =
    state.oilTempF + (input.mainBurnersFiring ? 88 : input.pilotLit ? 14 : 0);
  state.heatTubesF += (targetTubesF - state.heatTubesF) * (1 - Math.exp(-dt / 2.2));

  const targetValveF =
    state.ambientTempF + (input.mainBurnersFiring ? 38 : input.pilotLit ? 22 : 4);
  state.gasValveBodyF += (targetValveF - state.gasValveBodyF) * (1 - Math.exp(-dt / 5.0));

  const targetPilotF = !input.pilotLit
    ? state.ambientTempF + 2
    : input.cloggedPilot
      ? 365
      : 520;
  state.pilotAssemblyF += (targetPilotF - state.pilotAssemblyF) * (1 - Math.exp(-dt / 2.5));

  const targetBulbF = state.oilTempF + (input.mainBurnersFiring ? 8 : 0);
  state.hiLimitBulbF += (targetBulbF - state.hiLimitBulbF) * (1 - Math.exp(-dt / 1.8));

  const surfaceTemps: FryerSurfaceTemps = {
    vatOilF: state.oilTempF,
    flueStackF: state.flueStackF,
    heatTubesF: state.heatTubesF,
    gasValveBodyF: state.gasValveBodyF,
    pilotAssemblyF: state.pilotAssemblyF,
    hiLimitBulbF: state.hiLimitBulbF
  };

  return {
    oilTempF: state.oilTempF,
    tstatClosed: state.tstatClosed,
    hiLimitTripped: state.hiLimitTripped,
    justTrippedHiLimit,
    vatOilSmokeLevel: state.vatOilSmokeLevel,
    oilBoilingActivity: state.oilBoilingActivity,
    surfaceTemps
  };
}
