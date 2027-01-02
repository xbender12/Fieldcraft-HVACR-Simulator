import { describe, expect, it } from 'vitest';
import {
  createDefaultWalkinFaults,
  createInitialWalkinCoolerState,
  stepWalkinCooler,
  type WalkinRefrigerant
} from '../src/index.js';

function runSteps(
  state: ReturnType<typeof createInitialWalkinCoolerState>,
  faults: ReturnType<typeof createDefaultWalkinFaults>,
  steps: number,
  opts: { ambientTempF?: number; elevationFt?: number; disconnectClosed?: boolean; doorOpen?: boolean } = {}
) {
  for (let i = 0; i < steps; i++) {
    stepWalkinCooler(state, {
      dtSec: 1.0,
      ambientTempF: opts.ambientTempF ?? 85,
      elevationFt: opts.elevationFt ?? 0,
      disconnectClosed: opts.disconnectClosed ?? true,
      doorOpen: opts.doorOpen ?? false,
      faults
    });
  }
}

describe('Walk-In Cooler Medium-Temp Thermo Kernel', () => {
  it('supports all 4 refrigerants cleanly with finite pressures, SH, and SC', () => {
    const refs: WalkinRefrigerant[] = ['R-404A', 'R-448A', 'R-449A', 'R-134a'];
    for (const ref of refs) {
      const s = createInitialWalkinCoolerState(ref, 85, 0);
      const f = createDefaultWalkinFaults();
      runSteps(s, f, 20);
      expect(Number.isFinite(s.suctionPsig)).toBe(true);
      expect(Number.isFinite(s.liquidPsig)).toBe(true);
      expect(s.superheatF).toBeGreaterThan(3);
      expect(s.subcoolingF).toBeGreaterThan(3);
      expect(s.sightGlassState).toBe('clear');
      expect(s.drierDeltaTF).toBeLessThan(1.5);
    }
  });

  it('pumps down cleanly when solenoid coil opens or room stat is satisfied', () => {
    const s = createInitialWalkinCoolerState('R-404A', 85, 0);
    const f = createDefaultWalkinFaults();
    f.solenoidCoilOpen = true;
    runSteps(s, f, 30);
    expect(s.suctionPsig).toBeLessThanOrEqual(s.lpcCutOutPsig + 1);
    expect(s.lpcClosed).toBe(false);
    expect(['pumping_down', 'pumped_down']).toContain(s.pumpDownState);
  });

  it('detects iced coil, failed evap fan, dirty condenser, low charge, and drier ΔT', () => {
    const healthy = createInitialWalkinCoolerState('R-448A', 78, 0);
    healthy.boxTempF = 44;
    runSteps(healthy, createDefaultWalkinFaults(), 25, { ambientTempF: 78 });

    const dirty = createInitialWalkinCoolerState('R-448A', 78, 0);
    dirty.boxTempF = 44;
    const fDirty = createDefaultWalkinFaults();
    fDirty.condenserDirty = true;
    runSteps(dirty, fDirty, 25, { ambientTempF: 78 });
    expect(dirty.liquidPsig).toBeGreaterThan(healthy.liquidPsig + 50);

    const lowCharge = createInitialWalkinCoolerState('R-448A', 78, 0);
    lowCharge.boxTempF = 44;
    const fLow = createDefaultWalkinFaults();
    fLow.lowChargeOz = 42;
    runSteps(lowCharge, fLow, 25, { ambientTempF: 78 });
    expect(lowCharge.sightGlassState).toBe('flashing');
    expect(lowCharge.superheatF).toBeGreaterThan(healthy.superheatF + 6);

    const drier = createInitialWalkinCoolerState('R-448A', 78, 0);
    drier.boxTempF = 44;
    const fDrier = createDefaultWalkinFaults();
    fDrier.drierRestricted = true;
    runSteps(drier, fDrier, 25, { ambientTempF: 78 });
    expect(drier.drierDeltaTF).toBeGreaterThan(5);
    expect(drier.sightGlassState).toBe('flashing');

    const iced = createInitialWalkinCoolerState('R-404A', 85, 0);
    const fIced = createDefaultWalkinFaults();
    fIced.evapCoilIced = true;
    runSteps(iced, fIced, 15);
    expect(iced.evapFrostPct).toBeGreaterThanOrEqual(80);

    const evapFail = createInitialWalkinCoolerState('R-404A', 85, 0);
    evapFail.boxTempF = 44;
    const fEvap = createDefaultWalkinFaults();
    fEvap.evapFanFailed = true;
    runSteps(evapFail, fEvap, 15);
    expect(evapFail.coilTempF).toBeLessThan(healthy.coilTempF);
  });

  it('handles TXV starved/flooding, defrost stuck, solenoid leaking, and HPC lockout', () => {
    const starved = createInitialWalkinCoolerState('R-404A', 85, 0);
    starved.boxTempF = 44;
    const fStarved = createDefaultWalkinFaults();
    fStarved.txvStarved = true;
    runSteps(starved, fStarved, 25);
    expect(starved.superheatF).toBeGreaterThan(18);

    const flooded = createInitialWalkinCoolerState('R-404A', 85, 0);
    flooded.boxTempF = 44;
    const fFlood = createDefaultWalkinFaults();
    fFlood.txvFlooding = true;
    runSteps(flooded, fFlood, 25);
    expect(flooded.superheatF).toBeLessThan(4);

    const defr = createInitialWalkinCoolerState('R-404A', 85, 0);
    const fDefr = createDefaultWalkinFaults();
    fDefr.defrostStuckActive = true;
    runSteps(defr, fDefr, 15);
    expect(defr.pumpDownState).toBe('defrost');
    expect(defr.defrostActive).toBe(true);

    const hpc = createInitialWalkinCoolerState('R-404A', 85, 0);
    const fHpc = createDefaultWalkinFaults();
    fHpc.hpcTripped = true;
    runSteps(hpc, fHpc, 5);
    expect(hpc.hpcClosed).toBe(false);
    expect(hpc.pumpDownState).toBe('hpc_lockout');

    // Regression: pumped-down / idle coil warms toward boxTempF instead of bogus > 30°F TD
    const pd = createInitialWalkinCoolerState('R-404A', 85, 0);
    pd.boxTempF = 36.5;
    pd.roomStatSetpointF = 38;
    const fPd = createDefaultWalkinFaults();
    runSteps(pd, fPd, 35);
    expect(pd.pumpDownState).toBe('pumped_down');
    expect(Math.abs(pd.boxTempF - pd.coilTempF)).toBeLessThan(10);
  });
});
