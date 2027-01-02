import {
  RefrigerantId,
  WALKIN_DIAGNOSTIC_THRESHOLDS,
  WalkinSnapshot,
  WalkinSurfaceTemps
} from '@hvac/schema';
import {
  calculateSubcoolingF,
  calculateSuperheatF,
  satPsigFromTempF,
  satTempFFromPsig
} from './antoinePt.js';

export type WalkinRefrigerant = 'R-404A' | 'R-448A' | 'R-449A' | 'R-134a';

export function asWalkinRefrigerant(ref: RefrigerantId): WalkinRefrigerant {
  if (ref === 'R-448A' || ref === 'R-449A' || ref === 'R-134a') return ref;
  return 'R-404A';
}

export interface WalkinCoolerFaults {
  // Evaporator & Box Controls
  evapFanFailed: boolean;
  evapCoilIced: boolean;
  roomStatStuckOpen: boolean;
  roomStatStuckClosed: boolean;
  defrostClockDead: boolean;
  defrostStuckActive: boolean;
  solenoidCoilOpen: boolean;
  solenoidSeatLeaking: boolean;
  txvStarved: boolean;
  txvFlooding: boolean;
  // Condensing Unit & Sealed System
  condenserDirty: boolean;
  condFanFailed: boolean;
  contactorPitted: boolean;
  contactorWelded: boolean;
  contactorOpen: boolean;
  startKitFailed: boolean;
  compressorLocked: boolean;
  compressorOpenWinding: boolean;
  compressorGrounded: boolean;
  lpcStuckOpen: boolean;
  lpcMisadjusted: boolean;
  hpcTripped: boolean;
  lowChargeOz: number;
  drierRestricted: boolean;
}

export interface WalkinCoolerState {
  refrigerant: WalkinRefrigerant;
  factoryChargeOz: number;
  chargeOz: number;
  boxTempF: number;
  coilTempF: number;
  evapFrostPct: number;
  condCoilDirtyPct: number;
  roomStatSetpointF: number;
  roomStatCalling: boolean;
  defrostActive: boolean;
  defrostClockMin: number;
  lpcClosed: boolean;
  hpcClosed: boolean;
  lpcCutInPsig: number;
  lpcCutOutPsig: number;
  hpcCutOutPsig: number;
  hpcResetPsig: number;
  txvSuperheatOffsetF: number;
  suctionPsig: number;
  liquidPsig: number;
  suctionLineTempF: number;
  liquidLineTempF: number;
  superheatF: number;
  subcoolingF: number;
  drierInTempF: number;
  drierOutTempF: number;
  drierDeltaTF: number;
  sightGlassState: 'clear' | 'occasional_bubbles' | 'flashing';
  pumpDownState: WalkinSnapshot['pumpDownState'];
  compressorOverloadTripped: boolean;
  compShellF: number;
  overloadCooldownSec: number;
  shortCycleTimerSec: number;
  vacuumMicrons: number;
  compressorLoadFactor: number;
  surfaceTemps: WalkinSurfaceTemps;
}

export function createDefaultWalkinFaults(): WalkinCoolerFaults {
  return {
    evapFanFailed: false,
    evapCoilIced: false,
    roomStatStuckOpen: false,
    roomStatStuckClosed: false,
    defrostClockDead: false,
    defrostStuckActive: false,
    solenoidCoilOpen: false,
    solenoidSeatLeaking: false,
    txvStarved: false,
    txvFlooding: false,
    condenserDirty: false,
    condFanFailed: false,
    contactorPitted: false,
    contactorWelded: false,
    contactorOpen: false,
    startKitFailed: false,
    compressorLocked: false,
    compressorOpenWinding: false,
    compressorGrounded: false,
    lpcStuckOpen: false,
    lpcMisadjusted: false,
    hpcTripped: false,
    lowChargeOz: 0,
    drierRestricted: false
  };
}

export function createInitialWalkinCoolerState(
  refrigerant: WalkinRefrigerant = 'R-404A',
  ambientTempF = 85,
  elevationFt = 0
): WalkinCoolerState {
  const limits = WALKIN_DIAGNOSTIC_THRESHOLDS.lpcHpcPsig[refrigerant];
  const factoryChargeOz = 128; // 8 lb commercial med-temp remote walk-in charge
  const initBoxF = 36.5;
  const initCoilF = 26.0;
  const sucPsig = satPsigFromTempF(refrigerant, initCoilF, 'dew', elevationFt);
  const liqSatF = Math.max(85, ambientTempF + 22);
  const liqPsig = satPsigFromTempF(refrigerant, liqSatF, 'bubble', elevationFt);
  const sucLineF = initCoilF + 8.0;
  const liqLineF = liqSatF - 10.0;
  const sh = calculateSuperheatF(refrigerant, sucPsig, sucLineF, elevationFt);
  const sc = calculateSubcoolingF(refrigerant, liqPsig, liqLineF, elevationFt);
  return {
    refrigerant,
    factoryChargeOz,
    chargeOz: factoryChargeOz,
    boxTempF: initBoxF,
    coilTempF: initCoilF,
    evapFrostPct: 6,
    condCoilDirtyPct: 4,
    roomStatSetpointF: 36,
    roomStatCalling: true,
    defrostActive: false,
    defrostClockMin: 120,
    lpcClosed: true,
    hpcClosed: true,
    lpcCutInPsig: limits.cutIn,
    lpcCutOutPsig: limits.cutOut,
    hpcCutOutPsig: limits.hpcCutOut,
    hpcResetPsig: limits.hpcReset,
    txvSuperheatOffsetF: 0,
    suctionPsig: sucPsig,
    liquidPsig: liqPsig,
    suctionLineTempF: sucLineF,
    liquidLineTempF: liqLineF,
    superheatF: sh,
    subcoolingF: sc,
    drierInTempF: liqLineF,
    drierOutTempF: liqLineF - 0.3,
    drierDeltaTF: 0.3,
    sightGlassState: 'clear',
    pumpDownState: 'cooling',
    compressorOverloadTripped: false,
    compShellF: 138,
    overloadCooldownSec: 0,
    shortCycleTimerSec: 0,
    vacuumMicrons: 760000,
    compressorLoadFactor: 1.0,
    surfaceTemps: {
      evapCoilF: initCoilF,
      condCoilF: ambientTempF + 18,
      compShellF: 138,
      drierInF: liqLineF,
      drierOutF: liqLineF - 0.3,
      suctionLineF: sucLineF,
      liquidLineF: liqLineF,
      solenoidCoilF: 108,
      contactorF: ambientTempF + 10
    }
  };
}

export interface WalkinStepInput {
  dtSec: number;
  ambientTempF: number;
  elevationFt: number;
  disconnectClosed: boolean;
  doorOpen: boolean;
  faults: WalkinCoolerFaults;
  /** Optional explicit override from player's electrical/part state */
  evapFanPowered?: boolean;
  condFanPowered?: boolean;
  compressorPowered?: boolean;
  solenoidCoilIntact?: boolean;
  timerAvailable?: boolean;
  roomStatAvailable?: boolean;
  drierAvailable?: boolean;
  immediate?: boolean;
}

export function stepWalkinCooler(state: WalkinCoolerState, input: WalkinStepInput): void {
  const dt = Math.max(0.01, Math.min(2.0, input.dtSec));
  const ref = state.refrigerant;
  const alt = input.elevationFt;
  const f = input.faults;
  const limits = WALKIN_DIAGNOSTIC_THRESHOLDS.lpcHpcPsig[ref];

  // Apply misadjusted LPC offset lazily when fault enabled
  const effCutIn = f.lpcMisadjusted ? limits.cutIn + 14 : state.lpcCutInPsig;
  const effCutOut = f.lpcMisadjusted ? limits.cutOut + 12 : state.lpcCutOutPsig;

  // Defrost clock progression (Paragon 8145 / off-cycle defrost every 360 min for 25 min)
  const clockRunning = input.disconnectClosed && !f.defrostClockDead && (input.timerAvailable ?? true);
  if (clockRunning) {
    state.defrostClockMin = (state.defrostClockMin + dt * 0.45) % WALKIN_DIAGNOSTIC_THRESHOLDS.defrostIntervalMin;
  }
  if (f.defrostStuckActive) {
    state.defrostActive = true;
  } else if (clockRunning && state.defrostClockMin >= WALKIN_DIAGNOSTIC_THRESHOLDS.defrostIntervalMin - WALKIN_DIAGNOSTIC_THRESHOLDS.defrostDurationMin) {
    state.defrostActive = true;
  } else if (clockRunning && !f.defrostStuckActive && state.defrostClockMin < 10 && state.defrostActive) {
    state.defrostActive = false;
  }

  // Room thermostat hysteresis (±2°F around setpoint)
  if (!(input.roomStatAvailable ?? true) || f.roomStatStuckOpen) {
    state.roomStatCalling = false;
  } else if (f.roomStatStuckClosed) {
    state.roomStatCalling = true;
  } else {
    if (state.boxTempF >= state.roomStatSetpointF + 2.0) state.roomStatCalling = true;
    else if (state.boxTempF <= state.roomStatSetpointF - 2.0) state.roomStatCalling = false;
  }

  // Solenoid coil & physical valve seat
  const solEnergized =
    input.disconnectClosed &&
    !state.defrostActive &&
    state.roomStatCalling &&
    !f.solenoidCoilOpen &&
    (input.solenoidCoilIntact ?? true);
  const solOpen = solEnergized || f.solenoidSeatLeaking;

  // Off-cycle defrost allows evap fans to keep clearing light frost if motor healthy & powered
  const evapFanRunning =
    input.disconnectClosed &&
    !f.evapFanFailed &&
    (input.evapFanPowered ?? true);

  // Manual HPC lockout
  if (f.hpcTripped) {
    state.hpcClosed = false;
  } else if (state.liquidPsig >= state.hpcCutOutPsig) {
    state.hpcClosed = false;
  }

  // Low-pressure pump-down control switch (with LPC hysteresis)
  if (f.lpcStuckOpen) {
    state.lpcClosed = false;
  } else if (state.suctionPsig >= effCutIn) {
    state.lpcClosed = true;
  } else if (state.suctionPsig <= effCutOut) {
    state.lpcClosed = false;
  }

  // Overload cooldown on locked rotor / failed start kit
  if (state.overloadCooldownSec > 0) {
    state.overloadCooldownSec = Math.max(0, state.overloadCooldownSec - dt);
    if (state.overloadCooldownSec === 0) state.compressorOverloadTripped = false;
  }

  const lraFault = f.compressorLocked || f.startKitFailed;
  const elecCanRun =
    input.disconnectClosed &&
    state.hpcClosed &&
    state.lpcClosed &&
    !f.contactorOpen &&
    !f.compressorOpenWinding &&
    !f.compressorGrounded &&
    !state.compressorOverloadTripped &&
    (input.compressorPowered ?? true);

  const compRunning = (elecCanRun || (f.contactorWelded && input.disconnectClosed && !f.compressorOpenWinding && !state.compressorOverloadTripped)) && !lraFault;
  if (elecCanRun && lraFault && state.overloadCooldownSec === 0) {
    state.compShellF = Math.min(235, state.compShellF + dt * 18);
    if (state.compShellF >= 188) {
      state.compressorOverloadTripped = true;
      state.overloadCooldownSec = 14;
    }
  }

  const condFanRunning =
    input.disconnectClosed &&
    compRunning &&
    !f.condFanFailed &&
    (input.condFanPowered ?? true);

  // Effective refrigerant charge fraction
  const actualChargeOz = Math.max(0, state.chargeOz - f.lowChargeOz);
  const chargeRatio = Math.max(0.05, Math.min(1.25, actualChargeOz / state.factoryChargeOz));
  const condBlock = f.condenserDirty ? Math.max(state.condCoilDirtyPct, 78) : state.condCoilDirtyPct;

  // Determine pump-down state label
  if (!input.disconnectClosed) {
    state.pumpDownState = 'off';
  } else if (!state.hpcClosed) {
    state.pumpDownState = 'hpc_lockout';
  } else if (state.defrostActive) {
    state.pumpDownState = 'defrost';
  } else if (!solOpen && compRunning) {
    state.pumpDownState = 'pumping_down';
  } else if (!solOpen && !compRunning) {
    state.pumpDownState = 'pumped_down';
  } else {
    state.pumpDownState = 'cooling';
  }

  // Target suction & condensing saturation temperatures
  const frostPenalty = f.evapCoilIced ? 0.65 : state.evapFrostPct / 100;
  const baseEvapSatF = state.boxTempF - WALKIN_DIAGNOSTIC_THRESHOLDS.evapTdTargetF;

  let targetSucPsig: number;
  let targetLiqPsig: number;
  let targetShF = 8.0 + state.txvSuperheatOffsetF;
  let targetScF = 10.0;

  if (!compRunning) {
    // Off-cycle / pumped down equalization
    const eqTempF = solOpen ? Math.min(state.boxTempF + 4, state.coilTempF + 14) : state.coilTempF - 14;
    if (f.solenoidSeatLeaking) {
      // Leaking solenoid slowly bleeds pressure back up past cut-in -> short cycling!
      state.shortCycleTimerSec += dt;
      targetSucPsig = satPsigFromTempF(ref, state.boxTempF + 2, 'dew', alt);
    } else if (!solOpen) {
      targetSucPsig = Math.max(2, effCutOut - 5);
    } else {
      targetSucPsig = satPsigFromTempF(ref, eqTempF, 'dew', alt);
    }
    const offCondF = Math.max(input.ambientTempF + 3, 55);
    targetLiqPsig = satPsigFromTempF(ref, offCondF, 'bubble', alt);
    targetShF = 12;
    targetScF = 4;
  } else if (!solOpen) {
    // Active pump-down: suction pulls rapidly down to LPC cut-out
    targetSucPsig = Math.max(2, effCutOut - 6);
    targetLiqPsig = satPsigFromTempF(ref, input.ambientTempF + 24, 'bubble', alt);
    targetShF = 18;
    targetScF = 12;
  } else {
    // Active cooling run
    let evapSatShiftF = 0;
    if (!evapFanRunning) {
      evapSatShiftF -= 14;
      targetShF = Math.max(1.0, targetShF - 6.0);
    }
    if (frostPenalty > 0.25) {
      evapSatShiftF -= frostPenalty * 14;
      targetShF = Math.max(1.5, targetShF - frostPenalty * 4.5);
    }
    if (f.txvStarved) {
      evapSatShiftF -= 12;
      targetShF += 19;
    } else if (f.txvFlooding) {
      evapSatShiftF += 6;
      targetShF = Math.max(0.5, 1.5 + state.txvSuperheatOffsetF);
    }
    if (f.drierRestricted) {
      evapSatShiftF -= 11;
      targetShF += 15;
      targetScF += 7.5;
    }
    if (chargeRatio < 0.88) {
      const deficit = 0.88 - chargeRatio;
      evapSatShiftF -= deficit * 26;
      targetShF += deficit * 42;
      targetScF = Math.max(1.0, targetScF - deficit * 16);
    }

    const condApproachF =
      20 +
      (condBlock / 100) * 34 +
      (condFanRunning ? 0 : 48) +
      (f.drierRestricted ? 8 : 0) -
      (chargeRatio < 0.85 ? (0.85 - chargeRatio) * 18 : 0);

    const effEvapSatF = Math.max(-18, Math.min(48, baseEvapSatF + evapSatShiftF));
    const effCondSatF = Math.max(input.ambientTempF + 10, Math.min(155, input.ambientTempF + condApproachF));

    targetSucPsig = satPsigFromTempF(ref, effEvapSatF, 'dew', alt);
    targetLiqPsig = satPsigFromTempF(ref, effCondSatF, 'bubble', alt);
  }

  // First-order inertia (or immediate snap on init/ticket load)
  const alpha = input.immediate ? 1 : Math.min(1, dt / (solOpen ? 2.4 : 0.9));
  state.suctionPsig += (targetSucPsig - state.suctionPsig) * alpha;
  state.liquidPsig += (targetLiqPsig - state.liquidPsig) * alpha;

  const satDewF = satTempFFromPsig(ref, state.suctionPsig, 'dew', alt);
  const satBubF = satTempFFromPsig(ref, state.liquidPsig, 'bubble', alt);

  const targetCoilF = compRunning && solOpen ? satDewF : Math.max(satDewF, state.boxTempF - 1.5);
  state.coilTempF = input.immediate
    ? targetCoilF
    : state.coilTempF + (targetCoilF - state.coilTempF) * Math.min(1, dt / 1.5);
  state.suctionLineTempF = satDewF + targetShF;
  state.liquidLineTempF = satBubF - targetScF;
  state.superheatF = calculateSuperheatF(ref, state.suctionPsig, state.suctionLineTempF, alt);
  state.subcoolingF = calculateSubcoolingF(ref, state.liquidPsig, state.liquidLineTempF, alt);

  // Filter-drier ΔT (restriction causes cold flash-off downstream!)
  const drierDrop = compRunning && solOpen && f.drierRestricted ? 8.8 : 0.35;
  state.drierInTempF = state.liquidLineTempF + drierDrop * 0.35;
  state.drierOutTempF = state.drierInTempF - drierDrop;
  state.drierDeltaTF = drierDrop;

  // Sight glass state (clear vs occasional bubbles vs flashing)
  if (!compRunning) {
    state.sightGlassState = chargeRatio < 0.72 ? 'occasional_bubbles' : 'clear';
  } else if (chargeRatio < 0.80 || f.drierRestricted) {
    state.sightGlassState = 'flashing';
  } else if (chargeRatio < 0.91) {
    state.sightGlassState = 'occasional_bubbles';
  } else {
    state.sightGlassState = 'clear';
  }

  // Frost buildup & off-cycle defrost melt
  if (f.evapCoilIced) {
    state.evapFrostPct = Math.max(state.evapFrostPct, 82);
  } else if (state.defrostActive && evapFanRunning && state.boxTempF > 32) {
    state.evapFrostPct = Math.max(0, state.evapFrostPct - dt * 2.2);
  } else if (compRunning && solOpen && (!evapFanRunning || state.coilTempF < 22)) {
    state.evapFrostPct = Math.min(96, state.evapFrostPct + dt * (evapFanRunning ? 0.14 : 0.65));
  } else if (state.boxTempF > 35 && !compRunning) {
    state.evapFrostPct = Math.max(0, state.evapFrostPct - dt * 0.25);
  }

  // Box air temperature evolution
  const heatGainRate = (input.doorOpen ? 0.32 : 0.045) * Math.max(0, (input.ambientTempF - state.boxTempF) / 48);
  let coolingRate = 0;
  if (compRunning && solOpen) {
    const airFactor = evapFanRunning ? 1.0 : 0.18;
    const frostFactor = Math.max(0.18, 1.0 - (f.evapCoilIced ? 0.72 : state.evapFrostPct / 120));
    const chargeFactor = Math.min(1.05, Math.max(0.15, chargeRatio));
    const txvFactor = f.txvStarved ? 0.38 : 1.0;
    const drierFactor = f.drierRestricted ? 0.42 : 1.0;
    coolingRate = 0.26 * airFactor * frostFactor * chargeFactor * txvFactor * drierFactor;
  }
  const targetBoxDrift = state.boxTempF + (heatGainRate - coolingRate) * dt;
  const targetStaticBox = f.roomStatStuckOpen
    ? 52
    : f.roomStatStuckClosed
      ? 24
      : f.solenoidCoilOpen || !state.hpcClosed
        ? 54
        : f.evapFanFailed || f.evapCoilIced
          ? 49
          : f.defrostStuckActive
            ? 50
            : f.txvStarved || f.drierRestricted || chargeRatio < 0.78
              ? 47
              : state.roomStatSetpointF;
  if (input.immediate) {
    state.boxTempF = targetStaticBox;
  } else {
    state.boxTempF = Math.max(22, Math.min(72, targetBoxDrift + (targetStaticBox - state.boxTempF) * Math.min(1, dt * 0.025)));
  }

  // Compressor load factor feeds directly into MNA running impedance / amps
  const headNorm = Math.max(0.78, Math.min(1.48, state.liquidPsig / Math.max(120, satPsigFromTempF(ref, 105, 'bubble', alt))));
  state.compressorLoadFactor = compRunning ? headNorm : 0.85;

  // Real-time FLIR surface temperatures
  const targetShellF = lraFault && elecCanRun
    ? 208
    : compRunning
      ? 128 + (headNorm - 0.9) * 58 + (state.superheatF > 20 ? 18 : 0)
      : Math.max(input.ambientTempF, state.compShellF - dt * 1.4);
  state.compShellF += (targetShellF - state.compShellF) * (input.immediate ? 1 : Math.min(1, dt * 0.25));

  state.surfaceTemps = {
    evapCoilF: state.coilTempF,
    condCoilF: input.ambientTempF + (compRunning ? 16 + (condBlock / 100) * 28 + (condFanRunning ? 0 : 40) : 2),
    compShellF: state.compShellF,
    drierInF: state.drierInTempF,
    drierOutF: state.drierOutTempF,
    suctionLineF: state.suctionLineTempF,
    liquidLineF: state.liquidLineTempF,
    solenoidCoilF: solEnergized ? 114 : input.ambientTempF,
    contactorF: compRunning ? (f.contactorPitted ? 186 : input.ambientTempF + 14) : input.ambientTempF
  };
}
