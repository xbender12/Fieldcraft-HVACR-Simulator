import { describe, expect, it } from 'vitest';
import {
  atmosphericPsia,
  calculateEpa2026LeakRate,
  canResetHiLimit,
  createInitialOilVatState,
  createInitialVaporCycleState,
  satPsigFromTempF,
  stepOilVat,
  stepVaporCycle,
  validateR290ChargeLimit
} from '../src/index.js';

describe('Antoine PT Saturation Engine (Blueprint Section 7)', () => {
  it('matches all 6 refrigerant 40°F sea-level reference points', () => {
    expect(satPsigFromTempF('R-410A', 40, 'dew', 0)).toBeCloseTo(118.4, 0);
    expect(satPsigFromTempF('R-410A', 40, 'bubble', 0)).toBeCloseTo(118.8, 0);
    expect(satPsigFromTempF('R-454B', 40, 'bubble', 0)).toBeCloseTo(112.0, 0);
    expect(satPsigFromTempF('R-454B', 40, 'dew', 0)).toBeCloseTo(107.0, 0);
    expect(satPsigFromTempF('R-32', 40, 'dew', 0)).toBeCloseTo(121.0, 0);
    expect(satPsigFromTempF('R-404A', 40, 'bubble', 0)).toBeCloseTo(86.9, 0);
    expect(satPsigFromTempF('R-404A', 40, 'dew', 0)).toBeCloseTo(85.4, 0);
    expect(satPsigFromTempF('R-134a', 40, 'dew', 0)).toBeCloseTo(35.0, 0);
    expect(satPsigFromTempF('R-290', 40, 'dew', 0)).toBeCloseTo(63.9, 0);
  });

  it('applies altitude shift (~+2.5 psi higher gauge at 5,000 ft)', () => {
    expect(atmosphericPsia(0)).toBeCloseTo(14.696, 2);
    expect(atmosphericPsia(5000)).toBeCloseTo(12.23, 1);
    const pSea = satPsigFromTempF('R-410A', 40, 'dew', 0);
    const pAlt = satPsigFromTempF('R-410A', 40, 'dew', 5000);
    expect(pAlt - pSea).toBeCloseTo(2.47, 1);
  });
});

describe('Vapor-Compression Cycle & Fault Coupling', () => {
  it('increases head pressure on dirty condenser and creates ΔT across restricted drier', () => {
    const healthy = createInitialVaporCycleState('R-454B', 95, 0, 104);
    const dirty = createInitialVaporCycleState('R-454B', 95, 0, 104);
    const restricted = createInitialVaporCycleState('R-454B', 95, 0, 104);

    let snapH, snapD, snapR;
    for (let i = 0; i < 60; i++) {
      snapH = stepVaporCycle(healthy, {
        dtSec: 1,
        compRunning: true,
        compCurrentAmps: 14.6,
        contactorClosed: true,
        contactorResistanceOhm: 0.02,
        fanRunning: true,
        capHermUf: 45,
        hasActiveLeak: false,
        faults: {
          condenserBlockagePct: 0,
          chargeLossOz: 0,
          drierRestrictionLevel: 0,
          nonCondensablePsi: 0,
          oilLeakCue: false,
          hpsFaultOpen: false,
          lpsFaultOpen: false,
          leakingSchraderCore: false
        }
      });
      snapD = stepVaporCycle(dirty, {
        dtSec: 1,
        compRunning: true,
        compCurrentAmps: 16.5,
        contactorClosed: true,
        contactorResistanceOhm: 0.02,
        fanRunning: true,
        capHermUf: 45,
        hasActiveLeak: false,
        faults: {
          condenserBlockagePct: 70,
          chargeLossOz: 0,
          drierRestrictionLevel: 0,
          nonCondensablePsi: 0,
          oilLeakCue: false,
          hpsFaultOpen: false,
          lpsFaultOpen: false,
          leakingSchraderCore: false
        }
      });
      snapR = stepVaporCycle(restricted, {
        dtSec: 1,
        compRunning: true,
        compCurrentAmps: 13.8,
        contactorClosed: true,
        contactorResistanceOhm: 0.02,
        fanRunning: true,
        capHermUf: 45,
        hasActiveLeak: false,
        faults: {
          condenserBlockagePct: 0,
          chargeLossOz: 0,
          drierRestrictionLevel: 1.0,
          nonCondensablePsi: 0,
          oilLeakCue: false,
          hpsFaultOpen: false,
          lpsFaultOpen: false,
          leakingSchraderCore: false
        }
      });
    }

    expect(snapD!.liquidPsig).toBeGreaterThan(snapH!.liquidPsig + 60);
    expect(snapR!.drierDeltaTF).toBeGreaterThan(6);
  });
});

describe('2026 EPA 40 CFR Part 84 Subpart C & SNAP Rule 26', () => {
  it('enforces 15 lb HFC threshold and 20% commercial refrigeration leak trigger', () => {
    const res = calculateEpa2026LeakRate({
      fullChargeLbs: 18,
      addedLbs: 4.5,
      method: 'annualizing',
      daysSinceLastAddition: 365,
      epaCategory: 'commercial_refrig',
      refrigerant: 'R-404A'
    });
    expect(res.coveredBySubpartC).toBe(true);
    expect(res.annualLeakRatePct).toBeCloseTo(25, 1);
    expect(res.triggerThresholdPct).toBe(20);
    expect(res.exceedsTrigger).toBe(true);
    expect(res.repairDeadlineDays).toBe(30);
    expect(res.followUpVerificationDays).toBe(10);
  });

  it('flags >= 125% chronic leak for March 1 HAWK report', () => {
    const res = calculateEpa2026LeakRate({
      fullChargeLbs: 20,
      addedLbs: 15,
      method: 'annualizing',
      daysSinceLastAddition: 180,
      epaCategory: 'commercial_refrig',
      refrigerant: 'R-404A'
    });
    expect(res.requiresHawkChronicReport).toBe(true);
  });

  it('enforces SNAP Rule 26 R-290 304 g / 494 g ceilings', () => {
    expect(validateR290ChargeLimit(185, 'closed_door').compliant).toBe(true);
    expect(validateR290ChargeLimit(320, 'closed_door').compliant).toBe(false);
    expect(validateR290ChargeLimit(480, 'open_display').compliant).toBe(true);
  });

  it('exempts residential and light-commercial AC/heat pumps under 40 CFR 84.106(a)(3)(ii)', () => {
    const res = calculateEpa2026LeakRate({
      fullChargeLbs: 20,
      addedLbs: 6,
      method: 'annualizing',
      daysSinceLastAddition: 365,
      epaCategory: 'exempt_res_lc',
      refrigerant: 'R-454B'
    });
    expect(res.coveredBySubpartC).toBe(false);
    expect(res.exceedsTrigger).toBe(false);
    expect(res.requiresHawkChronicReport).toBe(false);
  });

  it('calibrates FLIR surface temperatures against Class 1 diagnostic thresholds', () => {
    const pitted = createInitialVaporCycleState('R-454B', 95, 0, 104);
    const stalledFan = createInitialVaporCycleState('R-454B', 95, 0, 104);
    const overloadComp = createInitialVaporCycleState('R-454B', 95, 0, 104);

    let sp, sf, so;
    for (let i = 0; i < 60; i++) {
      sp = stepVaporCycle(pitted, {
        dtSec: 1,
        compRunning: true,
        compCurrentAmps: 14.6,
        contactorClosed: true,
        contactorResistanceOhm: 1.8,
        fanRunning: true,
        capHermUf: 45,
        hasActiveLeak: false,
        faults: { condenserBlockagePct: 0, chargeLossOz: 0, drierRestrictionLevel: 0, nonCondensablePsi: 0, oilLeakCue: false, hpsFaultOpen: false, lpsFaultOpen: false, leakingSchraderCore: false }
      });
      sf = stepVaporCycle(stalledFan, {
        dtSec: 1,
        compRunning: true,
        compCurrentAmps: 15.2,
        contactorClosed: true,
        contactorResistanceOhm: 0.02,
        fanRunning: false,
        capHermUf: 45,
        hasActiveLeak: false,
        faults: { condenserBlockagePct: 0, chargeLossOz: 0, drierRestrictionLevel: 0, nonCondensablePsi: 0, oilLeakCue: false, hpsFaultOpen: false, lpsFaultOpen: false, leakingSchraderCore: false }
      });
      so = stepVaporCycle(overloadComp, {
        dtSec: 1,
        compRunning: false,
        compCurrentAmps: 0,
        contactorClosed: true,
        contactorResistanceOhm: 0.02,
        fanRunning: true,
        capHermUf: 45,
        compOverloadTripped: true,
        hasActiveLeak: false,
        faults: { condenserBlockagePct: 0, chargeLossOz: 0, drierRestrictionLevel: 0, nonCondensablePsi: 0, oilLeakCue: false, hpsFaultOpen: false, lpsFaultOpen: false, leakingSchraderCore: false }
      });
    }

    expect(sp!.surfaceTemps.contactorL1F).toBeGreaterThan(180);
    expect(sf!.surfaceTemps.fanMotorF).toBeGreaterThan(180);
    expect(so!.surfaceTemps.compressorShellF).toBeGreaterThan(165);
  });

  it('cascades open FAN cap -> rising head pressure -> actual HPS cutout trip (>= 610 psig)', () => {
    const st = createInitialVaporCycleState('R-454B', 95, 0, 104);
    let snap;
    let everTripped = false;
    for (let i = 0; i < 60; i++) {
      snap = stepVaporCycle(st, {
        dtSec: 1,
        compRunning: !st.hpsTripped,
        compCurrentAmps: st.hpsTripped ? 0 : 16.5,
        contactorClosed: !st.hpsTripped,
        contactorResistanceOhm: 0.02,
        fanRunning: false,
        capHermUf: 45,
        hasActiveLeak: false,
        faults: { condenserBlockagePct: 0, chargeLossOz: 0, drierRestrictionLevel: 0, nonCondensablePsi: 0, oilLeakCue: false, hpsFaultOpen: false, lpsFaultOpen: false, leakingSchraderCore: false }
      });
      if (snap.hpsTripped) {
        everTripped = true;
        break;
      }
    }
    expect(everTripped).toBe(true);
    expect(snap!.liquidPsig).toBeGreaterThanOrEqual(610);
  });

  it('cascades 34 oz undercharge -> high superheat (> 25°F), low subcooling (< 3°F), and frost growth', () => {
    const st = createInitialVaporCycleState('R-454B', 95, 0, 104);
    st.chargeOz = 70; // 34 oz undercharge
    let snap;
    for (let i = 0; i < 120; i++) {
      snap = stepVaporCycle(st, {
        dtSec: 1,
        compRunning: true,
        compCurrentAmps: 11.2,
        contactorClosed: true,
        contactorResistanceOhm: 0.02,
        fanRunning: true,
        capHermUf: 45,
        hasActiveLeak: true,
        faults: { condenserBlockagePct: 0, chargeLossOz: 34, drierRestrictionLevel: 0, nonCondensablePsi: 0, oilLeakCue: true, hpsFaultOpen: false, lpsFaultOpen: false, leakingSchraderCore: true }
      });
    }
    expect(snap!.superheatF).toBeGreaterThan(25);
    expect(snap!.subcoolingF).toBeLessThan(3);
    expect(snap!.evapSatDewF).toBeLessThan(32);
    expect(snap!.frostThicknessMm).toBeGreaterThan(0);
  });

  it('distinguishes clean vs leaking evacuation and vacuum decay hold', () => {
    const clean = createInitialVaporCycleState('R-454B', 85, 0, 104);
    const leaky = createInitialVaporCycleState('R-454B', 85, 0, 104);
    const noFaults = { condenserBlockagePct: 0, chargeLossOz: 0, drierRestrictionLevel: 0, nonCondensablePsi: 0, oilLeakCue: false, hpsFaultOpen: false, lpsFaultOpen: false, leakingSchraderCore: false };

    // Recover both to 0 oz
    clean.manifoldConnected.suction = true;
    clean.manifoldConnected.recoveryRunning = true;
    leaky.manifoldConnected.suction = true;
    leaky.manifoldConnected.recoveryRunning = true;
    for (let i = 0; i < 10; i++) {
      stepVaporCycle(clean, { dtSec: 1, compRunning: false, compCurrentAmps: 0, contactorClosed: false, contactorResistanceOhm: 0.02, fanRunning: false, capHermUf: 45, hasActiveLeak: false, faults: noFaults });
      stepVaporCycle(leaky, { dtSec: 1, compRunning: false, compCurrentAmps: 0, contactorClosed: false, contactorResistanceOhm: 0.02, fanRunning: false, capHermUf: 45, hasActiveLeak: true, faults: { ...noFaults, leakingSchraderCore: true } });
    }
    expect(clean.chargeOz).toBe(0);
    expect(leaky.chargeOz).toBe(0);

    // Pull vacuum
    clean.manifoldConnected.vacuumRunning = true;
    leaky.manifoldConnected.vacuumRunning = true;
    for (let i = 0; i < 60; i++) {
      stepVaporCycle(clean, { dtSec: 1, compRunning: false, compCurrentAmps: 0, contactorClosed: false, contactorResistanceOhm: 0.02, fanRunning: false, capHermUf: 45, hasActiveLeak: false, faults: noFaults });
      stepVaporCycle(leaky, { dtSec: 1, compRunning: false, compCurrentAmps: 0, contactorClosed: false, contactorResistanceOhm: 0.02, fanRunning: false, capHermUf: 45, hasActiveLeak: true, faults: { ...noFaults, leakingSchraderCore: true } });
    }
    expect(clean.manifoldConnected.vacuumMicrons).toBeLessThan(500);
    expect(leaky.manifoldConnected.vacuumMicrons).toBeGreaterThan(1000);

    // Decay hold 65 s
    clean.manifoldConnected.vacuumRunning = false;
    clean.manifoldConnected.vacuumDecayActive = true;
    leaky.manifoldConnected.vacuumRunning = false;
    leaky.manifoldConnected.vacuumDecayActive = true;
    for (let i = 0; i < 65; i++) {
      stepVaporCycle(clean, { dtSec: 1, compRunning: false, compCurrentAmps: 0, contactorClosed: false, contactorResistanceOhm: 0.02, fanRunning: false, capHermUf: 45, hasActiveLeak: false, faults: noFaults });
      stepVaporCycle(leaky, { dtSec: 1, compRunning: false, compCurrentAmps: 0, contactorClosed: false, contactorResistanceOhm: 0.02, fanRunning: false, capHermUf: 45, hasActiveLeak: true, faults: { ...noFaults, leakingSchraderCore: true } });
    }
    expect(clean.manifoldConnected.vacuumDecayPassed).toBe(true);
    expect(leaky.manifoldConnected.vacuumDecayPassed).toBe(false);
  });

  it('produces zero NaN/Infinity across all 6 refrigerants and extreme ambient/elevation ranges', () => {
    const refs = ['R-410A', 'R-454B', 'R-32', 'R-404A', 'R-134a', 'R-290'] as const;
    const noFaults = { condenserBlockagePct: 0, chargeLossOz: 0, drierRestrictionLevel: 0, nonCondensablePsi: 0, oilLeakCue: false, hpsFaultOpen: false, lpsFaultOpen: false, leakingSchraderCore: false };
    for (const ref of refs) {
      for (const amb of [55, 115]) {
        for (const elev of [0, 6000]) {
          const st = createInitialVaporCycleState(ref, amb, elev, 104);
          const snap = stepVaporCycle(st, {
            dtSec: 2,
            compRunning: true,
            compCurrentAmps: 14.6,
            contactorClosed: true,
            contactorResistanceOhm: 0.02,
            fanRunning: true,
            capHermUf: 45,
            hasActiveLeak: false,
            faults: noFaults
          });
          expect(Number.isFinite(snap.suctionPsig)).toBe(true);
          expect(Number.isFinite(snap.liquidPsig)).toBe(true);
          expect(Number.isFinite(snap.superheatF)).toBe(true);
          expect(Number.isFinite(snap.subcoolingF)).toBe(true);
          expect(Number.isFinite(snap.drierDeltaTF)).toBe(true);
          expect(Number.isFinite(snap.compressionRatio)).toBe(true);
        }
      }
    }
  });
});

describe('Pitco SG14 Oil Vat Thermal & Runaway Model', () => {
  it('heats toward 350°F and cycles cleanly with ±5°F thermostat hysteresis', () => {
    const vat = createInitialOilVatState(340, 78, 350);
    let reachedOff = false;
    for (let i = 0; i < 40; i++) {
      const res = stepOilVat(vat, {
        dtSec: 0.5,
        mainBurnersFiring: vat.tstatClosed,
        pilotLit: true,
        cloggedPilot: false,
        weldedTstat: false,
        openTstat: false,
        manifoldPressureInWc: vat.tstatClosed ? 4.0 : 0
      });
      if (!res.tstatClosed) {
        reachedOff = true;
        expect(res.oilTempF).toBeGreaterThanOrEqual(355);
        break;
      }
    }
    expect(reachedOff).toBe(true);
  });

  it('cascades welded thermostat runaway -> >375°F smoke -> 450°F Hi-Limit trip -> <405°F reset', () => {
    const vat = createInitialOilVatState(395, 78, 350);
    let tripped = false;
    let maxSmoke = 0;
    let maxFlue = 0;
    for (let i = 0; i < 40; i++) {
      const res = stepOilVat(vat, {
        dtSec: 1.0,
        mainBurnersFiring: !vat.hiLimitTripped,
        pilotLit: !vat.hiLimitTripped,
        cloggedPilot: false,
        weldedTstat: true,
        openTstat: false,
        manifoldPressureInWc: vat.hiLimitTripped ? 0 : 4.0
      });
      maxSmoke = Math.max(maxSmoke, res.vatOilSmokeLevel);
      maxFlue = Math.max(maxFlue, res.surfaceTemps.flueStackF);
      if (res.justTrippedHiLimit) {
        tripped = true;
        break;
      }
    }
    expect(tripped).toBe(true);
    expect(vat.oilTempF).toBeGreaterThanOrEqual(450);
    expect(maxSmoke).toBeGreaterThan(0.8);
    expect(maxFlue).toBeGreaterThan(900);
    expect(canResetHiLimit(vat)).toBe(false);

    // Cooldown below 405°F unlocks manual reset
    for (let i = 0; i < 120; i++) {
      stepOilVat(vat, {
        dtSec: 1.0,
        mainBurnersFiring: false,
        pilotLit: false,
        cloggedPilot: false,
        weldedTstat: false,
        openTstat: false,
        manifoldPressureInWc: 0
      });
      if (canResetHiLimit(vat)) break;
    }
    expect(canResetHiLimit(vat)).toBe(true);
    expect(vat.oilTempF).toBeLessThan(405);
  });

  it('keeps open thermostat fault from closing even in cold oil and maintains finite FLIR temps', () => {
    const vat = createInitialOilVatState(180, 78, 350);
    let lastRes;
    for (let i = 0; i < 30; i++) {
      lastRes = stepOilVat(vat, {
        dtSec: 1.0,
        mainBurnersFiring: false,
        pilotLit: true,
        cloggedPilot: false,
        weldedTstat: false,
        openTstat: true,
        manifoldPressureInWc: 0
      });
    }
    expect(lastRes!.tstatClosed).toBe(false);
    expect(lastRes!.oilTempF).toBeLessThan(180);
    expect(lastRes!.hiLimitTripped).toBe(false);
    for (const v of Object.values(lastRes!.surfaceTemps)) {
      expect(Number.isFinite(v)).toBe(true);
    }
  });

  it('couples kitchen ambient temp (74..104°F) into oil vat heat-up and cooldown rates', () => {
    const coolHeat = createInitialOilVatState(150, 74, 350);
    const hotHeat = createInitialOilVatState(150, 104, 350);
    const coolDrop = createInitialOilVatState(350, 74, 350);
    const hotDrop = createInitialOilVatState(350, 104, 350);

    for (let i = 0; i < 20; i++) {
      stepOilVat(coolHeat, {
        dtSec: 1.0,
        mainBurnersFiring: true,
        pilotLit: true,
        cloggedPilot: false,
        weldedTstat: false,
        openTstat: false,
        manifoldPressureInWc: 4.0,
        ambientTempF: 60 // clamps to 74°F
      });
      stepOilVat(hotHeat, {
        dtSec: 1.0,
        mainBurnersFiring: true,
        pilotLit: true,
        cloggedPilot: false,
        weldedTstat: false,
        openTstat: false,
        manifoldPressureInWc: 4.0,
        ambientTempF: 120 // clamps to 104°F
      });
      stepOilVat(coolDrop, {
        dtSec: 1.0,
        mainBurnersFiring: false,
        pilotLit: false,
        cloggedPilot: false,
        weldedTstat: false,
        openTstat: false,
        manifoldPressureInWc: 0,
        ambientTempF: 74
      });
      stepOilVat(hotDrop, {
        dtSec: 1.0,
        mainBurnersFiring: false,
        pilotLit: false,
        cloggedPilot: false,
        weldedTstat: false,
        openTstat: false,
        manifoldPressureInWc: 0,
        ambientTempF: 104
      });
    }

    expect(coolHeat.ambientTempF).toBe(74);
    expect(hotHeat.ambientTempF).toBe(104);
    expect(hotHeat.oilTempF).toBeGreaterThan(coolHeat.oilTempF);
    expect(coolDrop.oilTempF).toBeLessThan(hotDrop.oilTempF);
    expect(Number.isFinite(hotHeat.oilTempF)).toBe(true);
    expect(Number.isFinite(coolDrop.oilTempF)).toBe(true);
  });

  it('produces zero NaN/Infinity across 30 seeded outdoor (50–112°F) and kitchen (74–104°F) ambient scenarios', () => {
    const noFaults = {
      condenserBlockagePct: 0,
      chargeLossOz: 0,
      drierRestrictionLevel: 0,
      nonCondensablePsi: 0,
      oilLeakCue: false,
      hpsFaultOpen: false,
      lpsFaultOpen: false,
      leakingSchraderCore: false
    };
    for (let i = 0; i < 30; i++) {
      // Deterministic spread across full 50..112°F outdoor & 74..104°F kitchen spans
      const outdoorAmbientF = 50 + Math.round((i / 29) * 62);
      const kitchenAmbientF = 74 + Math.round((i / 29) * 30);

      const acState = createInitialVaporCycleState(i % 2 === 0 ? 'R-454B' : 'R-410A', outdoorAmbientF, (i % 5) * 1000, 104);
      let acSnap;
      for (let step = 0; step < 10; step++) {
        acSnap = stepVaporCycle(acState, {
          dtSec: 1.0,
          compRunning: true,
          compCurrentAmps: 14.5,
          contactorClosed: true,
          contactorResistanceOhm: 0.02,
          fanRunning: true,
          capHermUf: 45,
          hasActiveLeak: false,
          faults: noFaults
        });
      }
      expect(Number.isFinite(acSnap!.suctionPsig)).toBe(true);
      expect(Number.isFinite(acSnap!.liquidPsig)).toBe(true);
      expect(Number.isFinite(acSnap!.superheatF)).toBe(true);
      expect(Number.isFinite(acSnap!.subcoolingF)).toBe(true);
      expect(Number.isFinite(acSnap!.compressorLoadFactor)).toBe(true);
      for (const temp of Object.values(acSnap!.surfaceTemps)) {
        expect(Number.isFinite(temp)).toBe(true);
      }

      const vatState = createInitialOilVatState(180 + (i % 4) * 50, kitchenAmbientF, 350);
      let vatSnap;
      for (let step = 0; step < 10; step++) {
        vatSnap = stepOilVat(vatState, {
          dtSec: 1.0,
          mainBurnersFiring: vatState.tstatClosed,
          pilotLit: true,
          cloggedPilot: false,
          weldedTstat: false,
          openTstat: false,
          manifoldPressureInWc: vatState.tstatClosed ? 4.0 : 0,
          ambientTempF: kitchenAmbientF
        });
      }
      expect(Number.isFinite(vatSnap!.oilTempF)).toBe(true);
      expect(Number.isFinite(vatSnap!.vatOilSmokeLevel)).toBe(true);
      for (const temp of Object.values(vatSnap!.surfaceTemps)) {
        expect(Number.isFinite(temp)).toBe(true);
      }
    }
  });

  it('remains finite and bounded across 45°F–115°F ambient extremes for all 6 refrigerants and Pitco oil vat', () => {
    const refs = ['R-410A', 'R-454B', 'R-32', 'R-404A', 'R-134a', 'R-290'] as const;
    const noFaults = {
      condenserBlockagePct: 0,
      chargeLossOz: 0,
      drierRestrictionLevel: 0,
      nonCondensablePsi: 0,
      oilLeakCue: false,
      hpsFaultOpen: false,
      lpsFaultOpen: false,
      leakingSchraderCore: false
    };

    for (const ref of refs) {
      for (const amb of [45, 65, 85, 105, 115]) {
        for (const elev of [0, 6000]) {
          const st = createInitialVaporCycleState(ref, amb, elev, 104);
          let snap;
          for (let i = 0; i < 60; i++) {
            snap = stepVaporCycle(st, {
              dtSec: 1.0,
              compRunning: true,
              compCurrentAmps: 14.6,
              contactorClosed: true,
              contactorResistanceOhm: 0.02,
              fanRunning: true,
              capHermUf: 45,
              hasActiveLeak: false,
              faults: noFaults
            });
            expect(Number.isFinite(snap.suctionPsig)).toBe(true);
            expect(Number.isFinite(snap.liquidPsig)).toBe(true);
            expect(Number.isFinite(snap.superheatF)).toBe(true);
            expect(Number.isFinite(snap.subcoolingF)).toBe(true);
            expect(Number.isFinite(snap.drierDeltaTF)).toBe(true);
            expect(Number.isFinite(snap.compressionRatio)).toBe(true);
            expect(snap.liquidPsig).toBeLessThan(850);
            expect(snap.suctionPsig).toBeGreaterThan(-15);
            for (const temp of Object.values(snap.surfaceTemps)) {
              expect(Number.isFinite(temp)).toBe(true);
            }
          }
          // NaN dt guard produces zero NaN poisoning
          const afterNanDt = stepVaporCycle(st, {
            dtSec: Number.NaN,
            compRunning: true,
            compCurrentAmps: 14.6,
            contactorClosed: true,
            contactorResistanceOhm: 0.02,
            fanRunning: true,
            capHermUf: 45,
            hasActiveLeak: false,
            faults: noFaults
          });
          expect(Number.isFinite(afterNanDt.liquidPsig)).toBe(true);
          expect(Number.isFinite(afterNanDt.suctionPsig)).toBe(true);
        }
      }
    }

    for (const amb of [45, 74, 86, 104, 115]) {
      const vat = createInitialOilVatState(180, amb, 350);
      expect(vat.ambientTempF).toBeGreaterThanOrEqual(74);
      expect(vat.ambientTempF).toBeLessThanOrEqual(104);
      for (let i = 0; i < 40; i++) {
        const res = stepOilVat(vat, {
          dtSec: 1.0,
          mainBurnersFiring: vat.tstatClosed,
          pilotLit: true,
          cloggedPilot: false,
          weldedTstat: false,
          openTstat: false,
          manifoldPressureInWc: vat.tstatClosed ? 4.0 : 0,
          ambientTempF: amb
        });
        expect(Number.isFinite(res.oilTempF)).toBe(true);
        expect(res.oilTempF).toBeGreaterThanOrEqual(74);
        expect(res.oilTempF).toBeLessThanOrEqual(500);
        expect(Number.isFinite(res.vatOilSmokeLevel)).toBe(true);
        expect(Number.isFinite(res.oilBoilingActivity)).toBe(true);
        for (const temp of Object.values(res.surfaceTemps)) {
          expect(Number.isFinite(temp)).toBe(true);
        }
      }
      const afterNanDt = stepOilVat(vat, {
        dtSec: Number.NaN,
        mainBurnersFiring: false,
        pilotLit: true,
        cloggedPilot: false,
        weldedTstat: false,
        openTstat: false,
        manifoldPressureInWc: 0,
        ambientTempF: Number.NaN
      });
      expect(Number.isFinite(afterNanDt.oilTempF)).toBe(true);
    }
  });
});

describe('R-448A & R-449A High-Glide Multi-Refrigerant PT Curves', () => {
  it('matches sea-level Bubble/Dew pressures and ~9–10°F temperature glide', () => {
    // R-448A reference points (25°F & 105°F)
    expect(satPsigFromTempF('R-448A', 25, 'bubble', 0)).toBeCloseTo(64.8, 0);
    expect(satPsigFromTempF('R-448A', 25, 'dew', 0)).toBeCloseTo(50.7, 0);
    expect(satPsigFromTempF('R-448A', 105, 'bubble', 0)).toBeCloseTo(262.0, 0);
    expect(satPsigFromTempF('R-448A', 105, 'dew', 0)).toBeCloseTo(231.0, 0);
    expect(
      satPsigFromTempF('R-448A', 25, 'bubble', 0) - satPsigFromTempF('R-448A', 25, 'dew', 0)
    ).toBeGreaterThan(10);

    // R-449A reference points
    expect(satPsigFromTempF('R-449A', 25, 'bubble', 0)).toBeCloseTo(64.0, 0);
    expect(satPsigFromTempF('R-449A', 25, 'dew', 0)).toBeCloseTo(50.4, 0);
    expect(satPsigFromTempF('R-449A', 105, 'bubble', 0)).toBeCloseTo(259.0, 0);
    expect(satPsigFromTempF('R-449A', 105, 'dew', 0)).toBeCloseTo(229.0, 0);
  });

  it('shifts gauge pressure upward by ~2.6 psig at 5,280 ft Denver elevation', () => {
    const sea = satPsigFromTempF('R-448A', 25, 'dew', 0);
    const denver = satPsigFromTempF('R-448A', 25, 'dew', 5280);
    expect(denver - sea).toBeCloseTo(2.6, 0);
  });
});
