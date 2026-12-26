import { RefrigerantId, ThermoSnapshot } from '@hvac/schema';
import {
  atmosphericPsia,
  calculateSubcoolingF,
  calculateSuperheatF,
  psigToInHgVac,
  satPsigFromTempF,
  satTempFFromPsig
} from './antoinePt.js';

export interface VaporCycleFaults {
  condenserBlockagePct: number; // 0 healthy, 55-75 cottonwood blanket
  chargeLossOz: number; // 0 healthy, 24-40 leaking Schrader
  drierRestrictionLevel: number; // 0 healthy, 1.0 severe restriction
  nonCondensablePsi: number; // 0 healthy, 25-60 air in system
  oilLeakCue: boolean;
  hpsFaultOpen: boolean; // Mechanical HPS switch stuck open
  lpsFaultOpen: boolean; // Mechanical LPS switch stuck open
  leakingSchraderCore: boolean;
}

export interface VaporCycleState {
  refrigerant: Exclude<RefrigerantId, 'NONE'>;
  ambientTempF: number;
  elevationFt: number;
  factoryChargeOz: number;
  chargeOz: number;
  suctionPsig: number;
  liquidPsig: number;
  suctionLineTempF: number;
  liquidLineTempF: number;
  drierInTempF: number;
  drierOutTempF: number;
  frostThicknessMm: number;
  hpsTripped: boolean;
  lpsTripped: boolean;
  contactorL1F: number;
  contactorT1F: number;
  capacitorCanF: number;
  compressorShellF: number;
  condenserTopF: number;
  fanMotorF: number;
  manifoldConnected: {
    suction: boolean;
    liquid: boolean;
    purged: boolean;
    lhAdapterInstalled: boolean;
    recoveryRunning: boolean;
    vacuumRunning: boolean;
    vacuumMicrons: number;
    vacuumDecayActive: boolean;
    vacuumDecayStartMicrons: number;
    vacuumDecayElapsedSec: number;
    vacuumDecayPassed: boolean;
  };
  chargeWarning: string | null;
}

export interface VaporCycleStepInput {
  dtSec: number;
  compRunning: boolean;
  compCurrentAmps: number;
  contactorClosed: boolean;
  contactorResistanceOhm: number;
  fanRunning: boolean;
  capHermUf: number;
  compOverloadTripped?: boolean;
  faults: VaporCycleFaults;
  hasActiveLeak: boolean;
}

export function createInitialVaporCycleState(
  refrigerant: Exclude<RefrigerantId, 'NONE'> = 'R-454B',
  ambientTempF = 95,
  elevationFt = 0,
  factoryChargeOz = 104 // 6.5 lb Carrier 3-ton split AC
): VaporCycleState {
  const idlePsig = satPsigFromTempF(refrigerant, ambientTempF, 'dew', elevationFt);
  return {
    refrigerant,
    ambientTempF,
    elevationFt,
    factoryChargeOz,
    chargeOz: factoryChargeOz,
    suctionPsig: idlePsig,
    liquidPsig: idlePsig,
    suctionLineTempF: ambientTempF,
    liquidLineTempF: ambientTempF,
    drierInTempF: ambientTempF,
    drierOutTempF: ambientTempF,
    frostThicknessMm: 0,
    hpsTripped: false,
    lpsTripped: false,
    contactorL1F: ambientTempF,
    contactorT1F: ambientTempF,
    capacitorCanF: ambientTempF,
    compressorShellF: ambientTempF,
    condenserTopF: ambientTempF,
    fanMotorF: ambientTempF,
    manifoldConnected: {
      suction: false,
      liquid: false,
      purged: false,
      lhAdapterInstalled: false,
      recoveryRunning: false,
      vacuumRunning: false,
      vacuumMicrons: 760000,
      vacuumDecayActive: false,
      vacuumDecayStartMicrons: 450,
      vacuumDecayElapsedSec: 0,
      vacuumDecayPassed: false
    },
    chargeWarning: null
  };
}

function approach(current: number, target: number, dtSec: number, tauSec: number): number {
  const alpha = 1 - Math.exp(-Math.max(0, dtSec) / Math.max(0.25, tauSec));
  return current + (target - current) * alpha;
}

export function stepVaporCycle(state: VaporCycleState, input: VaporCycleStepInput): ThermoSnapshot {
  const dt = Number.isFinite(input.dtSec) ? Math.max(0, Math.min(20, input.dtSec)) : 0;
  const { refrigerant, ambientTempF, elevationFt, factoryChargeOz } = state;

  // Recovery / Vacuum simulation when compressor is OFF
  if (!input.compRunning) {
    if (state.manifoldConnected.recoveryRunning && (state.manifoldConnected.suction || state.manifoldConnected.liquid)) {
      state.chargeOz = Math.max(0, state.chargeOz - 16 * dt); // ~1 lb/min recovery
      state.manifoldConnected.vacuumRunning = false;
      state.manifoldConnected.vacuumDecayActive = false;
      if (state.chargeOz <= 0.1) {
        state.chargeOz = 0;
        state.manifoldConnected.recoveryRunning = false;
      }
    } else if (state.manifoldConnected.vacuumRunning && state.chargeOz <= 0.5) {
      // Pulls down to < 500 microns cleanly unless there's an unfixed Schrader leak
      const ultimateMicrons = input.hasActiveLeak ? 1400 : 280;
      state.manifoldConnected.vacuumMicrons = approach(
        state.manifoldConnected.vacuumMicrons,
        ultimateMicrons,
        dt,
        input.hasActiveLeak ? 8 : 6
      );
    } else if (state.manifoldConnected.vacuumDecayActive) {
      state.manifoldConnected.vacuumDecayElapsedSec += dt;
      // Decay leaks rise rapidly if Schrader core is leaking
      const risePerSec = input.hasActiveLeak ? 48 : 0.8;
      state.manifoldConnected.vacuumMicrons = Math.min(
        760000,
        state.manifoldConnected.vacuumMicrons + risePerSec * dt
      );
      if (state.manifoldConnected.vacuumDecayElapsedSec >= 60) {
        state.manifoldConnected.vacuumDecayPassed = state.manifoldConnected.vacuumMicrons <= 500;
      }
    }
  }

  const chargeRatio = factoryChargeOz > 0 ? Math.max(0, state.chargeOz / factoryChargeOz) : 0;
  const idlePsig =
    chargeRatio <= 0.02
      ? -14.7 + (state.manifoldConnected.vacuumMicrons / 760000) * 14.7
      : satPsigFromTempF(refrigerant, ambientTempF, 'bubble', elevationFt) * Math.min(1, chargeRatio * 2.5) +
        input.faults.nonCondensablePsi;

  // Target steady-state operating conditions
  let targetSucPsig = idlePsig;
  let targetLiqPsig = idlePsig;
  let targetSucTempF = ambientTempF;
  let targetLiqTempF = ambientTempF;
  let targetDrierDropF = 0;
  let massFlowLbMin = 0;
  let compressorLoadFactor = 1.0;

  if (input.compRunning && chargeRatio > 0.05) {
    // Baseline design @ 95°F ambient: Evap sat ~40°F, Cond sat ~120°F (25°F CTOA)
    const blockageFactor = Math.min(0.85, input.faults.condenserBlockagePct / 100);
    const fanLossDeg = input.fanRunning ? 0 : 62;
    const dirtyGainDeg = blockageFactor * 42;
    const underchargeDropDeg = chargeRatio < 0.92 ? (0.92 - chargeRatio) * 38 : 0;
    const overchargeGainDeg = chargeRatio > 1.05 ? (chargeRatio - 1.05) * 65 : 0;
    const restrictionCondGain = input.faults.drierRestrictionLevel * 12;

    const targetCondTempF = Math.min(
      172,
      ambientTempF + 24 + dirtyGainDeg + fanLossDeg - underchargeDropDeg + overchargeGainDeg + restrictionCondGain
    );

    const targetEvapTempF = Math.max(
      4,
      40 +
        (ambientTempF - 85) * 0.14 -
        Math.max(0, 0.96 - chargeRatio) * 58 -
        input.faults.drierRestrictionLevel * 19 -
        state.frostThicknessMm * 2.4
    );

    targetSucPsig = satPsigFromTempF(refrigerant, targetEvapTempF, 'dew', elevationFt);
    targetLiqPsig =
      satPsigFromTempF(refrigerant, targetCondTempF, 'bubble', elevationFt) +
      input.faults.nonCondensablePsi;

    // Realistic SH & SC response (33% undercharge yields ~27°F SH, matching Class 1 25–35°F cue)
    const targetSuperheat =
      11 +
      Math.max(0, 0.95 - chargeRatio) * 58 +
      input.faults.drierRestrictionLevel * 18 -
      Math.max(0, chargeRatio - 1.06) * 20;

    const targetSubcooling = Math.max(
      0.5,
      11 -
        Math.max(0, 0.98 - chargeRatio) * 29 +
        Math.max(0, chargeRatio - 1.02) * 35 +
        input.faults.drierRestrictionLevel * 9 +
        (input.fanRunning ? 0 : -4)
    );

    targetDrierDropF = input.faults.drierRestrictionLevel * 11.5;

    const evapDew = satTempFFromPsig(refrigerant, targetSucPsig, 'dew', elevationFt);
    const condBubble = satTempFFromPsig(refrigerant, targetLiqPsig, 'bubble', elevationFt);

    targetSucTempF = evapDew + targetSuperheat;
    targetLiqTempF = condBubble - targetSubcooling - targetDrierDropF * 0.35;

    const pSucAbs = Math.max(5, targetSucPsig + atmosphericPsia(elevationFt));
    const pDisAbs = Math.max(10, targetLiqPsig + atmosphericPsia(elevationFt));
    const rc = pDisAbs / pSucAbs;
    const etaV = Math.max(0.15, 0.94 - 0.045 * (rc - 1));
    massFlowLbMin = Math.max(0.4, 8.8 * etaV * Math.min(1.15, chargeRatio));
    compressorLoadFactor = Math.max(0.8, Math.min(1.38, 0.85 + (rc - 2.2) * 0.14 + (ambientTempF - 85) * 0.004));
  }

  // Smooth first-order inertia (faster pull-down/response so gameplay feels crisp)
  state.suctionPsig = approach(state.suctionPsig, targetSucPsig, dt, input.compRunning ? 4.5 : 8);
  state.liquidPsig = approach(state.liquidPsig, targetLiqPsig, dt, input.compRunning ? 4.5 : 8);
  state.suctionLineTempF = approach(state.suctionLineTempF, targetSucTempF, dt, 5);
  state.liquidLineTempF = approach(state.liquidLineTempF, targetLiqTempF, dt, 5);

  const drierInTarget = targetLiqTempF + targetDrierDropF * 0.65;
  const drierOutTarget = targetLiqTempF - targetDrierDropF * 0.35;
  state.drierInTempF = approach(state.drierInTempF, drierInTarget, dt, 4);
  state.drierOutTempF = approach(state.drierOutTempF, drierOutTarget, dt, 4);

  const evapSatDewF = satTempFFromPsig(refrigerant, state.suctionPsig, 'dew', elevationFt);
  const condSatBubbleF = satTempFFromPsig(refrigerant, state.liquidPsig, 'bubble', elevationFt);

  // Frost accumulation below 32°F coil wall
  if (input.compRunning && evapSatDewF < 32 && chargeRatio > 0.1) {
    state.frostThicknessMm = Math.min(6, state.frostThicknessMm + (32 - evapSatDewF) * 0.004 * dt);
  } else {
    state.frostThicknessMm = Math.max(0, state.frostThicknessMm - 0.04 * dt);
  }

  // Mechanical HPS / LPS cutout with hysteresis
  if (input.faults.hpsFaultOpen || state.liquidPsig >= 610) {
    state.hpsTripped = true;
  } else if (state.liquidPsig <= 420 && !input.faults.hpsFaultOpen) {
    state.hpsTripped = false;
  }

  if (input.faults.lpsFaultOpen || state.suctionPsig <= 48) {
    state.lpsTripped = true;
  } else if (state.suctionPsig >= 95 && !input.faults.lpsFaultOpen) {
    state.lpsTripped = false;
  }

  // Thermal surface temperatures for FLIR Ironbow camera (calibrated to Class 1 reference doc)
  const pitHeatF = input.contactorClosed ? input.contactorResistanceOhm * input.compCurrentAmps * 4.4 : 0;
  state.contactorL1F = approach(state.contactorL1F, ambientTempF + pitHeatF * 0.96, dt, 3);
  state.contactorT1F = approach(state.contactorT1F, ambientTempF + pitHeatF * 0.72, dt, 3);
  const weakCapHeatF = input.compRunning && input.capHermUf < 35 ? 28 : input.compRunning ? 8 : 0;
  state.capacitorCanF = approach(state.capacitorCanF, ambientTempF + weakCapHeatF, dt, 6);
  const compHeatF = input.compRunning
    ? 68 + (compressorLoadFactor - 1) * 90 + (chargeRatio < 0.7 ? 24 : 0)
    : input.compCurrentAmps > 35
      ? 100
      : input.compOverloadTripped
        ? 84
        : 0;
  state.compressorShellF = approach(state.compressorShellF, ambientTempF + compHeatF, dt, 8);
  state.condenserTopF = approach(
    state.condenserTopF,
    input.compRunning ? condSatBubbleF - 6 + input.faults.condenserBlockagePct * 0.25 : ambientTempF,
    dt,
    6
  );
  state.fanMotorF = approach(
    state.fanMotorF,
    input.fanRunning ? ambientTempF + 38 : input.contactorClosed ? ambientTempF + 96 : ambientTempF,
    dt,
    6
  );

  const pAtm = atmosphericPsia(elevationFt);
  const pSucAbs = Math.max(0.5, state.suctionPsig + pAtm);
  const pDisAbs = Math.max(0.5, state.liquidPsig + pAtm);
  const superheatF = calculateSuperheatF(refrigerant, state.suctionPsig, state.suctionLineTempF, elevationFt);
  const subcoolingF = calculateSubcoolingF(refrigerant, state.liquidPsig, state.liquidLineTempF, elevationFt);

  return {
    refrigerant,
    ambientTempF,
    elevationFt,
    pAtmPsia: pAtm,
    chargeOz: state.chargeOz,
    factoryChargeOz,
    suctionPsig: state.suctionPsig,
    liquidPsig: state.liquidPsig,
    suctionInHgVac: psigToInHgVac(state.suctionPsig),
    evapSatDewF,
    condSatBubbleF,
    suctionLineTempF: state.suctionLineTempF,
    liquidLineTempF: state.liquidLineTempF,
    drierInTempF: state.drierInTempF,
    drierOutTempF: state.drierOutTempF,
    drierDeltaTF: Math.max(0, state.drierInTempF - state.drierOutTempF),
    superheatF,
    subcoolingF,
    compressionRatio: pDisAbs / pSucAbs,
    massFlowLbMin,
    compressorLoadFactor,
    frostThicknessMm: state.frostThicknessMm,
    condenserBlockagePct: input.faults.condenserBlockagePct,
    hpsTripped: state.hpsTripped,
    lpsTripped: state.lpsTripped,
    nonCondensablePsi: input.faults.nonCondensablePsi,
    oilLeakCue: input.faults.oilLeakCue,
    surfaceTemps: {
      contactorL1F: state.contactorL1F,
      contactorT1F: state.contactorT1F,
      capacitorCanF: state.capacitorCanF,
      compressorShellF: state.compressorShellF,
      condenserTopF: state.condenserTopF,
      drierInF: state.drierInTempF,
      drierOutF: state.drierOutTempF,
      suctionValveF: state.suctionLineTempF,
      liquidValveF: state.liquidLineTempF,
      fanMotorF: state.fanMotorF
    },
    manifoldConnected: { ...state.manifoldConnected },
    chargeWarning: state.chargeWarning
  };
}
