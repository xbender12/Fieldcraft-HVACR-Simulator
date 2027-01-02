import { describe, expect, it } from 'vitest';
import { PITCO_DIAGNOSTIC_THRESHOLDS } from '@hvac/schema';
import {
  createDefaultCondenserElectricalParams,
  createDefaultPitcoWireStates,
  evaluateMeter,
  evaluatePitcoMeter,
  solveCondenserElectrical,
  solveMillivoltLoop,
  solvePitcoMillivoltCircuit,
  createDefaultWalkinElectricalParams,
  solveWalkinElectrical,
  evaluateWalkinMeter
} from '../src/index.js';

describe('Complex MNA Condenser Circuit Benchmarks (Blueprint Section 6B)', () => {
  it('reproduces healthy 240V condenser with 45/5 µF dual cap', () => {
    const p = createDefaultCondenserElectricalParams();
    const res = solveCondenserElectrical(p);

    expect(res.contactorClosed).toBe(true);
    expect(res.compRunning).toBe(true);
    expect(res.fanRunning).toBe(true);
    expect(res.loadVoltsT1T2).toBeCloseTo(239.7, 0);
    expect(res.capHermVolts).toBeCloseTo(372.1, 0);
    expect(res.contactorDropVac).toBeCloseTo(0.3, 0);
    expect(res.compCurrentAmps).toBeCloseTo(14.6, 0);
    expect(res.compPhaseShiftDeg).toBeCloseTo(92.7, 0);
  });

  it('stops condenser fan and compressor immediately when 60A disconnect is pulled', () => {
    const p = createDefaultCondenserElectricalParams();
    p.disconnectClosed = false;
    p.thermostatCallY = true;
    const res = solveCondenserElectrical(p);

    expect(res.fanRunning).toBe(false);
    expect(res.compRunning).toBe(false);
    expect(res.fanCurrentAmps).toBeLessThan(0.01);
  });

  it('reproduces weak 18/5 µF capacitor voltage drop and phase distortion', () => {
    const p = createDefaultCondenserElectricalParams();
    p.capHermUf = 18;
    const res = solveCondenserElectrical(p);

    expect(res.loadVoltsT1T2).toBeCloseTo(239.8, 0);
    expect(res.capHermVolts).toBeCloseTo(291.1, 0);
    expect(res.compPhaseShiftDeg).toBeCloseTo(117.7, 0);
  });

  it('reproduces open 0 µF HERM capacitor collapsing voltage to line voltage and stalling at LRA', () => {
    const p = createDefaultCondenserElectricalParams();
    p.capHermUf = 0;
    const res = solveCondenserElectrical(p);

    expect(res.compRunning).toBe(false);
    expect(res.capHermVolts).toBeCloseTo(236, -1); // ~line voltage (small drop across LRA)
    expect(res.compCurrentAmps).toBeGreaterThan(40); // LRA high amps
  });

  it('reproduces pitted 1.8 Ω contactor pole drop (25.6 VAC across closed contacts)', () => {
    const p = createDefaultCondenserElectricalParams();
    p.contactorResistanceOhm = 1.8;
    const res = solveCondenserElectrical(p);

    expect(res.contactorDropVac).toBeCloseTo(25.6, 0);
    expect(res.loadVoltsT1T2).toBeCloseTo(214.9, 0);
    expect(res.capHermVolts).toBeCloseTo(333.7, 0);
  });

  it('reproduces 1.2 nF stray capacitance ghost voltage (117.17 VAC vs 0.16 VAC LoZ)', () => {
    const p = createDefaultCondenserElectricalParams();
    const stdRes = evaluateMeter(p, {
      mode: 'VAC_AUTO',
      redNode: 'GHOST_FLOAT',
      blackNode: 'GND',
      clampedWireId: null,
      fuseBlown: false,
      leadResistanceOhm: 0.2,
      capStoredVolts: 0,
      isManualRanging: false,
      hasClampJaw: true,
      hasLoZ: true
    });
    expect(stdRes.reading.value).toBeCloseTo(117.17, 1);
    expect(stdRes.reading.isGhostVoltageWarning).toBe(true);

    const lozRes = evaluateMeter(p, {
      mode: 'VAC_LOZ',
      redNode: 'GHOST_FLOAT',
      blackNode: 'GND',
      clampedWireId: null,
      fuseBlown: false,
      leadResistanceOhm: 0.2,
      capStoredVolts: 0,
      isManualRanging: false,
      hasClampJaw: true,
      hasLoZ: true
    });
    expect(lozRes.reading.value).toBeCloseTo(0.16, 2);
    expect(lozRes.reading.isGhostVoltageWarning).toBe(false);
  });

  it('blows meter ceramic fuse when measuring Ω across live 240 VAC', () => {
    const p = createDefaultCondenserElectricalParams();
    const res = evaluateMeter(p, {
      mode: 'OHMS_200',
      redNode: 'DISC_LINE_L1',
      blackNode: 'DISC_LINE_L2',
      clampedWireId: null,
      fuseBlown: false,
      leadResistanceOhm: 0.2,
      capStoredVolts: 0,
      isManualRanging: true,
      hasClampJaw: false,
      hasLoZ: false
    });
    expect(res.fuseJustBlew).toBe(true);
    expect(res.reading.fuseBlown).toBe(true);
    expect(res.blackBoxEvent?.kind).toBe('meter_fuse_blown');
  });

  it('passes NFPA 70E probe-to-probe check (<= 0.3 Ω) and measures isolated vs skewed cap µF', () => {
    const p = createDefaultCondenserElectricalParams();
    p.disconnectClosed = false;
    p.thermostatCallY = false;

    const leadCheck = evaluateMeter(p, {
      mode: 'CONT',
      redNode: 'L1',
      blackNode: 'L1',
      clampedWireId: null,
      fuseBlown: false,
      leadResistanceOhm: 0.2,
      capStoredVolts: 0,
      isManualRanging: true,
      hasClampJaw: false,
      hasLoZ: false
    });
    expect(leadCheck.reading.value).toBeCloseTo(0.2, 2);
    expect(leadCheck.reading.continuityBeep).toBe(true);

    // Isolated HERM-C read after detaching wire
    p.wireStates.W_HERM_COMPS = { status: 'detached', partialResistanceOhm: 0 };
    const capRes = evaluateMeter(p, {
      mode: 'CAP_UF',
      redNode: 'CAP_HERM',
      blackNode: 'CAP_C',
      clampedWireId: null,
      fuseBlown: false,
      leadResistanceOhm: 0.2,
      capStoredVolts: 0,
      isManualRanging: false,
      hasClampJaw: false,
      hasLoZ: false
    });
    expect(capRes.reading.value).toBeCloseTo(45, 0);
  });

  it('verifies C-S-R winding math (R_SR ≈ R_CS + R_CR) and hot internal overload (C-S=OL, S-R=3.0Ω)', () => {
    const p = createDefaultCondenserElectricalParams();
    p.disconnectClosed = false;
    p.thermostatCallY = false;
    p.wireStates.W_T1_COMPC = { status: 'detached', partialResistanceOhm: 0 };
    p.wireStates.W_T2_COMPR = { status: 'detached', partialResistanceOhm: 0 };
    p.wireStates.W_HERM_COMPS = { status: 'detached', partialResistanceOhm: 0 };

    const meterBase = {
      mode: 'OHMS_200' as const,
      clampedWireId: null,
      fuseBlown: false,
      leadResistanceOhm: 0.2,
      capStoredVolts: 0,
      isManualRanging: true,
      hasClampJaw: false,
      hasLoZ: false
    };

    const rCR = evaluateMeter(p, { ...meterBase, redNode: 'COMP_C', blackNode: 'COMP_R' }).reading.value! - 0.2;
    const rCS = evaluateMeter(p, { ...meterBase, redNode: 'COMP_C', blackNode: 'COMP_S' }).reading.value! - 0.2;
    const rSR = evaluateMeter(p, { ...meterBase, redNode: 'COMP_S', blackNode: 'COMP_R' }).reading.value! - 0.2;
    expect(rSR).toBeCloseTo(rCR + rCS, 1);

    // Hot internal overload opens COMP_C -> C-S reads OL while S-R stays 3.0 Ω
    p.compOverloadTripped = true;
    const overloadCS = evaluateMeter(p, { ...meterBase, redNode: 'COMP_C', blackNode: 'COMP_S' });
    const overloadSR = evaluateMeter(p, { ...meterBase, redNode: 'COMP_S', blackNode: 'COMP_R' });
    expect(overloadCS.reading.displayText).toBe('OL');
    expect(overloadSR.reading.value! - 0.2).toBeCloseTo(3.0, 1);
  });

  it('cancels net magnetic flux when clamping paired L1+L2 conductors', () => {
    const p = createDefaultCondenserElectricalParams();
    const res = evaluateMeter(p, {
      mode: 'AMPS_CLAMP',
      redNode: null,
      blackNode: null,
      clampedWireId: 'BUNDLE_L1_L2',
      fuseBlown: false,
      leadResistanceOhm: 0.2,
      capStoredVolts: 0,
      isManualRanging: false,
      hasClampJaw: true,
      hasLoZ: false
    });
    expect(res.reading.value).toBeLessThan(0.5);
  });

  it('reproduces Pitco SG14 millivolt loop under load (292.1 mV vs 187.1 mV corroded spade)', () => {
    const healthy = solveMillivoltLoop({
      thermopileVocMv: 650,
      internalResistanceOhm: 2.2,
      valveCoilResistanceOhm: 2.0,
      safetyLoopResistanceOhm: 0.25,
      valveEnabled: true
    });
    expect(healthy.loopCurrentMa).toBeCloseTo(146.1, 1);
    expect(healthy.gasValveCoilMv).toBeCloseTo(292.1, 1);
    expect(healthy.safetySwitchDropMv).toBeCloseTo(36.5, 1);
    expect(healthy.valvePullsIn).toBe(true);

    const corroded = solveMillivoltLoop({
      thermopileVocMv: 650,
      internalResistanceOhm: 2.2,
      valveCoilResistanceOhm: 2.0,
      safetyLoopResistanceOhm: 2.75,
      valveEnabled: true
    });
    expect(corroded.loadedThermopileMv).toBeCloseTo(444.2, 1);
    expect(corroded.gasValveCoilMv).toBeCloseTo(187.1, 1);
    expect(corroded.safetySwitchDropMv).toBeCloseTo(257.2, 1);
    expect(corroded.valvePullsIn).toBe(false);
  });

  it('produces real MNA LRA stall & fan failure when HERM and FAN leads are swapped', () => {
    const p = createDefaultCondenserElectricalParams();
    p.wireStates.W_HERM_COMPS = { status: 'seated', partialResistanceOhm: 0, fromNodeId: 'COMP_S', toNodeId: 'CAP_FAN' };
    p.wireStates.W_FAN_FANS = { status: 'seated', partialResistanceOhm: 0, fromNodeId: 'FAN_S', toNodeId: 'CAP_HERM' };
    const res = solveCondenserElectrical(p);

    expect(res.compRunning).toBe(false);
    expect(res.compCurrentAmps).toBeGreaterThan(35);
    expect(res.fanRunning).toBe(false);
  });

  it('produces real MNA stall when W_T1_CAPC is miswired to T1 instead of T2', () => {
    const p = createDefaultCondenserElectricalParams();
    p.wireStates.W_T1_CAPC = { status: 'seated', partialResistanceOhm: 0, fromNodeId: 'T1', toNodeId: 'CAP_C' };
    const res = solveCondenserElectrical(p);

    expect(res.compRunning).toBe(false);
    expect(res.compCurrentAmps).toBeGreaterThan(35);
  });

  it('opens load and coil cleanly with zero NaNs when contactor is physically removed', () => {
    const p = createDefaultCondenserElectricalParams();
    p.contactorRemoved = true;
    const res = solveCondenserElectrical(p);

    expect(res.contactorClosed).toBe(false);
    expect(res.compRunning).toBe(false);
    expect(res.fanRunning).toBe(false);
    expect(res.coilVoltsVac).toBe(0);
    for (const v of res.acSolution.nodeVoltages.values()) {
      expect(Number.isFinite(v.re)).toBe(true);
      expect(Number.isFinite(v.im)).toBe(true);
    }
  });
});

describe('Exhaustive Physical Removal, Miswiring & Zero-NaN Torture Tests', () => {
  function assertFiniteResult(res: ReturnType<typeof solveCondenserElectrical>): void {
    const scalars = [
      res.coilVoltsVac,
      res.transformerSecVac,
      res.loadVoltsT1T2,
      res.contactorDropVac,
      res.capHermVolts,
      res.compPhaseShiftDeg,
      res.compCurrentAmps,
      res.fanCurrentAmps
    ];
    for (const val of scalars) {
      expect(Number.isFinite(val)).toBe(true);
    }
    for (const v of res.acSolution.nodeVoltages.values()) {
      expect(Number.isFinite(v.re)).toBe(true);
      expect(Number.isFinite(v.im)).toBe(true);
    }
    for (const bi of Object.values(res.branchCurrents)) {
      expect(Number.isFinite(bi.re)).toBe(true);
      expect(Number.isFinite(bi.im)).toBe(true);
    }
  }

  it('handles every subset of physically removed parts (contactor, cap, fan motor) with zero NaN', () => {
    for (let mask = 0; mask < 8; mask++) {
      const p = createDefaultCondenserElectricalParams();
      p.contactorRemoved = Boolean(mask & 1);
      p.capRemoved = Boolean(mask & 2);
      p.fanMotorRemoved = Boolean(mask & 4);
      const res = solveCondenserElectrical(p);
      assertFiniteResult(res);

      if (p.contactorRemoved) {
        expect(res.contactorClosed).toBe(false);
        expect(res.coilVoltsVac).toBe(0);
      }
      if (p.capRemoved) {
        expect(res.compRunning).toBe(false);
        expect(res.fanRunning).toBe(false);
      }
      if (p.fanMotorRemoved) {
        expect(res.fanRunning).toBe(false);
        expect(res.fanCurrentAmps).toBe(0);
      }
    }
  });

  it('keeps all STAGE_* nodes electrically isolated from live voltage while producing zero NaN', () => {
    const p = createDefaultCondenserElectricalParams();
    const res = solveCondenserElectrical(p);
    assertFiniteResult(res);

    const stagedNodes = [
      'STAGE_CAP_C', 'STAGE_CAP_HERM', 'STAGE_CAP_FAN',
      'STAGE_CON_L1', 'STAGE_CON_L2', 'STAGE_CON_T1', 'STAGE_CON_T2',
      'STAGE_CON_COIL_A', 'STAGE_CON_COIL_B',
      'STAGE_FAN_C', 'STAGE_FAN_S', 'STAGE_FAN_R'
    ];
    for (const nid of stagedNodes) {
      const v = res.acSolution.nodeVoltages.get(nid);
      expect(v).toBeDefined();
      expect(Math.hypot(v!.re, v!.im)).toBeLessThan(0.01);
    }
  });

  it('produces real failure behavior for all key miswiring permutations and detached wires', () => {
    // 1. W_T1_FANC miswired to T2 (both FAN_C and FAN_R on T2 => ~0V across run winding => 0A fan!)
    const fanShorted = createDefaultCondenserElectricalParams();
    fanShorted.wireStates.W_T1_FANC = { status: 'seated', partialResistanceOhm: 0, fromNodeId: 'FAN_C', toNodeId: 'T2' };
    const fanRes = solveCondenserElectrical(fanShorted);
    assertFiniteResult(fanRes);
    expect(fanRes.fanRunning).toBe(false);
    // True MNA branch current on miswired W_T1_FANC reflects actual zero run current rather than phantom load
    const wFanI = fanRes.branchCurrents.W_T1_FANC;
    expect(Math.hypot(wFanI.re, wFanI.im)).toBeLessThan(0.5);

    // 2. Detached W_T1_COMPC => zero compressor current
    const noCompC = createDefaultCondenserElectricalParams();
    noCompC.wireStates.W_T1_COMPC = { status: 'detached', partialResistanceOhm: 0, fromNodeId: 'COMP_C', toNodeId: null };
    const noCompRes = solveCondenserElectrical(noCompC);
    assertFiniteResult(noCompRes);
    expect(noCompRes.compRunning).toBe(false);
    expect(noCompRes.compCurrentAmps).toBeLessThan(0.05);

    // 3. Detached W_T1_FANC => zero fan current while compressor still runs
    const noFanC = createDefaultCondenserElectricalParams();
    noFanC.wireStates.W_T1_FANC = { status: 'detached', partialResistanceOhm: 0, fromNodeId: 'FAN_C', toNodeId: null };
    const noFanRes = solveCondenserElectrical(noFanC);
    assertFiniteResult(noFanRes);
    expect(noFanRes.fanRunning).toBe(false);
    expect(noFanRes.fanCurrentAmps).toBeLessThan(0.05);
    expect(noFanRes.compRunning).toBe(true);

    // 4. Detached W_LPS_COIL or W_COIL_C => contactor drops open
    for (const cw of ['W_LPS_COIL', 'W_COIL_C'] as const) {
      const openCoil = createDefaultCondenserElectricalParams();
      openCoil.wireStates[cw] = { status: 'detached', partialResistanceOhm: 0 };
      const coilRes = solveCondenserElectrical(openCoil);
      assertFiniteResult(coilRes);
      expect(coilRes.contactorClosed).toBe(false);
      expect(coilRes.compRunning).toBe(false);
    }

    // 5. Worst-case line-to-line short (W_DISC_L1 landed on L2) => still strictly finite (no NaN/Infinity)
    const l1Short = createDefaultCondenserElectricalParams();
    l1Short.wireStates.W_DISC_L1 = { status: 'seated', partialResistanceOhm: 0, fromNodeId: 'DISC_LOAD_L1_INT', toNodeId: 'L2' };
    const shortRes = solveCondenserElectrical(l1Short);
    assertFiniteResult(shortRes);

    // 6. Loose 2.5 Ω partial spade on W_T1_CAPC => produces measurable drop & finite solve
    const loose = createDefaultCondenserElectricalParams();
    loose.wireStates.W_T1_CAPC = { status: 'partial', partialResistanceOhm: 2.5, fromNodeId: 'T2', toNodeId: 'CAP_C' };
    const looseRes = solveCondenserElectrical(loose);
    assertFiniteResult(looseRes);
    expect(looseRes.capHermVolts).toBeLessThan(370);
  });

  it('produces zero NaN across all Carrier 24SCA536 electrical fault states and meter modes', () => {
    const configs: Array<(p: ReturnType<typeof createDefaultCondenserElectricalParams>) => void> = [
      (p) => { p.capHermUf = 18; },
      (p) => { p.capHermUf = 0; },
      (p) => { p.capFanUf = 0; },
      (p) => { p.contactorResistanceOhm = 1.8; },
      (p) => { p.contactorCoilOpen = true; },
      (p) => { p.fuseIntact = false; },
      (p) => { p.hpsClosed = false; },
      (p) => { p.compOverloadTripped = true; },
      (p) => { p.wireStates.W_T1_CAPC = { status: 'partial', partialResistanceOhm: 2.5, fromNodeId: 'T2', toNodeId: 'CAP_C' }; }
    ];

    // Regression: open 24V contactor coil shows full 24 VAC across COIL_A/COIL_B yet MUST stay de-energized!
    const openCoilP = createDefaultCondenserElectricalParams();
    openCoilP.contactorCoilOpen = true;
    const openCoilRes = solveCondenserElectrical(openCoilP);
    expect(openCoilRes.coilVoltsVac).toBeGreaterThan(20);
    expect(openCoilRes.contactorClosed).toBe(false);
    expect(openCoilRes.compRunning).toBe(false);
    expect(openCoilRes.fanRunning).toBe(false);

    const modes = ['VAC_AUTO', 'VAC_600', 'VAC_200', 'VAC_LOZ', 'VDC_20V', 'OHMS_200', 'CONT', 'CAP_UF', 'AMPS_CLAMP'] as const;
    for (const mutate of configs) {
      const p = createDefaultCondenserElectricalParams();
      mutate(p);
      assertFiniteResult(solveCondenserElectrical(p));

      // Dead-pass meter evaluation across all modes
      const deadP = { ...p, disconnectClosed: false, thermostatCallY: false };
      for (const mode of modes) {
        const mr = evaluateMeter(deadP, {
          mode,
          redNode: 'CAP_HERM',
          blackNode: 'CAP_C',
          clampedWireId: 'W_T1_COMPC',
          fuseBlown: false,
          leadResistanceOhm: 0.2,
          capStoredVolts: 0,
          isManualRanging: false,
          hasClampJaw: true,
          hasLoZ: true
        });
        if (mr.reading.value !== null) {
          expect(Number.isFinite(mr.reading.value)).toBe(true);
        }
      }
    }
  });
});

describe('Pitco SG14 9-Node Millivolt MNA Circuit & Meter', () => {
  function basePitco() {
    return {
      gasKnob: 'ON' as 'OFF' | 'PILOT' | 'ON',
      pilotLit: true,
      weakThermopile: false,
      cloggedPilot: false,
      hiLimitClosed: true,
      drainSwitchClosed: true,
      tstatClosed: true,
      corrodedSpades: false,
      mainValveCoilOpen: false,
      wireStates: createDefaultPitcoWireStates()
    };
  }

  it('reproduces healthy OC/unloaded (~594 mV) vs. loaded TP (>= 325 mV) and main valve pull-in (~290 mV)', () => {
    const unloaded = solvePitcoMillivoltCircuit({ ...basePitco(), tstatClosed: false });
    expect(unloaded.openCircuitMv).toBe(720);
    expect(unloaded.thermopileLoadedMv).toBeGreaterThan(550);
    expect(unloaded.pilotCoilHolds).toBe(true);
    expect(unloaded.mainValvePullsIn).toBe(false);

    const res = solvePitcoMillivoltCircuit(basePitco());
    expect(res.thermopileLoadedMv).toBeGreaterThanOrEqual(325);
    expect(res.gasValveCoilMv).toBeGreaterThanOrEqual(280);
    expect(res.gasValveCoilMv).toBeLessThanOrEqual(350);
    expect(res.mainValvePullsIn).toBe(true);
    expect(res.pilotCoilHolds).toBe(true);
  });

  it('models weak thermopile holding pilot unloaded (~337 mV) yet collapsing < 200 mV under load', () => {
    const pilotOnly = solvePitcoMillivoltCircuit({ ...basePitco(), gasKnob: 'PILOT', tstatClosed: false, weakThermopile: true });
    expect(pilotOnly.openCircuitMv).toBe(460);
    expect(pilotOnly.thermopileLoadedMv).toBeGreaterThan(300);
    expect(pilotOnly.pilotCoilHolds).toBe(true);

    const loaded = solvePitcoMillivoltCircuit({ ...basePitco(), weakThermopile: true });
    expect(loaded.thermopileLoadedMv).toBeLessThan(200);
    expect(loaded.gasValveCoilMv).toBeLessThan(200);
    expect(loaded.mainValvePullsIn).toBe(false);
  });

  it('models all remaining Pitco faults: clogged pilot, corroded spades, tripped hi-limit, open tstat, open drain & failed valve coil', () => {
    const clogged = solvePitcoMillivoltCircuit({ ...basePitco(), cloggedPilot: true });
    expect(clogged.openCircuitMv).toBe(280);
    expect(clogged.mainValvePullsIn).toBe(false);

    const corroded = solvePitcoMillivoltCircuit({ ...basePitco(), corrodedSpades: true });
    expect(corroded.hiLimitDropMv).toBeGreaterThan(100);
    expect(corroded.tstatDropMv).toBeGreaterThan(100);
    expect(corroded.gasValveCoilMv).toBeLessThan(200);
    expect(corroded.mainValvePullsIn).toBe(false);

    const trippedHiLimit = solvePitcoMillivoltCircuit({ ...basePitco(), hiLimitClosed: false });
    expect(trippedHiLimit.hiLimitDropMv).toBeGreaterThan(500);
    expect(trippedHiLimit.gasValveCoilMv).toBeLessThan(1);
    expect(trippedHiLimit.pilotCoilHolds).toBe(false);
    expect(trippedHiLimit.mainValvePullsIn).toBe(false);

    const openTstat = solvePitcoMillivoltCircuit({ ...basePitco(), tstatClosed: false });
    expect(openTstat.tstatDropMv).toBeGreaterThan(500);
    expect(openTstat.gasValveCoilMv).toBeLessThan(1);
    expect(openTstat.pilotCoilHolds).toBe(true);
    expect(openTstat.mainValvePullsIn).toBe(false);

    const openDrain = solvePitcoMillivoltCircuit({ ...basePitco(), drainSwitchClosed: false });
    expect(openDrain.drainSwitchDropMv).toBeGreaterThan(500);
    expect(openDrain.gasValveCoilMv).toBeLessThan(1);
    expect(openDrain.mainValvePullsIn).toBe(false);

    const openValve = solvePitcoMillivoltCircuit({ ...basePitco(), mainValveCoilOpen: true });
    expect(openValve.gasValveCoilMv).toBeGreaterThan(350);
    expect(openValve.loopCurrentMa).toBe(0);
    expect(openValve.mainValvePullsIn).toBe(false);
  });

  it('produces zero NaN across all 8 Pitco SG14 fault configurations and all meter modes', () => {
    const configs = [
      basePitco(),
      { ...basePitco(), weakThermopile: true },
      { ...basePitco(), hiLimitClosed: false },
      { ...basePitco(), tstatClosed: true }, // welded tstat (electrical closed)
      { ...basePitco(), tstatClosed: false }, // open tstat
      { ...basePitco(), cloggedPilot: true },
      { ...basePitco(), corrodedSpades: true },
      { ...basePitco(), drainSwitchClosed: false },
      { ...basePitco(), mainValveCoilOpen: true }
    ];
    const modes = ['VDC_2000MV', 'VDC_20V', 'VAC_600', 'OHMS_200', 'CONT', 'CAP_UF', 'AMPS_CLAMP'] as const;
    for (const cfg of configs) {
      const sol = solvePitcoMillivoltCircuit(cfg);
      expect(Number.isFinite(sol.thermopileLoadedMv)).toBe(true);
      expect(Number.isFinite(sol.gasValveCoilMv)).toBe(true);
      expect(Number.isFinite(sol.hiLimitDropMv)).toBe(true);
      expect(Number.isFinite(sol.drainSwitchDropMv)).toBe(true);
      expect(Number.isFinite(sol.tstatDropMv)).toBe(true);
      expect(Number.isFinite(sol.loopCurrentMa)).toBe(true);
      for (const mv of Object.values(sol.nodeVoltagesMv)) {
        expect(Number.isFinite(mv)).toBe(true);
      }
      for (const mode of modes) {
        const mr = evaluatePitcoMeter(cfg, {
          mode,
          redNode: 'TP',
          blackNode: 'TH_TP',
          clampedWireId: 'W_TSTAT2_TH'
        });
        if (mr.value !== null) expect(Number.isFinite(mr.value)).toBe(true);
        expect(mr.fuseBlown).toBe(false);
      }
    }
  });

  it('evaluates mV DC live readings and dead-circuit 2.0 Ω main coil safely without blowing fuse', () => {
    const live = evaluatePitcoMeter(basePitco(), {
      mode: 'VDC_2000MV',
      redNode: 'TH',
      blackNode: 'TH_TP',
      clampedWireId: null
    });
    expect(live.unit).toBe('mV');
    expect(live.value).toBeGreaterThan(280);
    expect(live.fuseBlown).toBe(false);

    const liveOhms = evaluatePitcoMeter(basePitco(), {
      mode: 'OHMS_200',
      redNode: 'TH',
      blackNode: 'TH_TP',
      clampedWireId: null
    });
    expect(liveOhms.displayText).toBe('LIVE mV');
    expect(liveOhms.fuseBlown).toBe(false);

    const isolated = basePitco();
    isolated.pilotLit = false;
    isolated.gasKnob = 'OFF';
    isolated.wireStates.W_TSTAT2_TH = { status: 'detached', partialResistanceOhm: 0, fromNodeId: 'TSTAT_2', toNodeId: null };
    const deadCoil = evaluatePitcoMeter(isolated, {
      mode: 'OHMS_200',
      redNode: 'TH',
      blackNode: 'TH_TP',
      clampedWireId: null
    });
    expect(deadCoil.value).toBeCloseTo(2.2, 1); // 2.0 Ω coil + 0.2 Ω test lead
  });

  it('uses PITCO_DIAGNOSTIC_THRESHOLDS consistently and handles all 32 physical-removal combinations with zero NaN', () => {
    expect(PITCO_DIAGNOSTIC_THRESHOLDS).toEqual({
      thermopileOcMinMv: 550,
      thermopileOcMaxMv: 750,
      thermopileNominalMv: 720,
      thermopileLoadedHealthyMv: 325,
      pilotHoldMinMv: 150,
      mainValvePullInMinMv: 200,
      mainCoilOhm: 2.0,
      pilotCoilOhm: 10.4,
      healthySwitchDropMaxMv: 25,
      corrodedSwitchDropWarnMv: 50,
      ngManifoldInWc: 4.0,
      lpManifoldInWc: 10.0,
      burnerBtuHr: 110000,
      operatingDialMinF: 200,
      operatingDialMaxF: 400,
      oilSmokeStartF: 375,
      hiLimitTripF: 450,
      hiLimitResetBelowF: 405
    });

    const healthy = solvePitcoMillivoltCircuit(basePitco());
    expect(healthy.openCircuitMv).toBe(PITCO_DIAGNOSTIC_THRESHOLDS.thermopileNominalMv);
    expect(healthy.thermopileLoadedMv).toBeGreaterThanOrEqual(PITCO_DIAGNOSTIC_THRESHOLDS.thermopileLoadedHealthyMv);
    expect(healthy.gasValveCoilMv).toBeGreaterThanOrEqual(PITCO_DIAGNOSTIC_THRESHOLDS.mainValvePullInMinMv);

    // Exhaustive 32-mask physical part removal torture test (zero NaN, realistic electrical open/0 mV)
    for (let mask = 0; mask < 32; mask++) {
      const cfg = {
        ...basePitco(),
        thermopileRemoved: Boolean(mask & 1),
        gasValveRemoved: Boolean(mask & 2),
        hiLimitRemoved: Boolean(mask & 4),
        operatingTstatRemoved: Boolean(mask & 8),
        drainSwitchRemoved: Boolean(mask & 16)
      };
      const sol = solvePitcoMillivoltCircuit(cfg);
      expect(Number.isFinite(sol.thermopileLoadedMv)).toBe(true);
      expect(Number.isFinite(sol.gasValveCoilMv)).toBe(true);
      expect(Number.isFinite(sol.loopCurrentMa)).toBe(true);
      for (const mv of Object.values(sol.nodeVoltagesMv)) {
        expect(Number.isFinite(mv)).toBe(true);
      }

      if (cfg.thermopileRemoved) {
        expect(sol.openCircuitMv).toBe(0);
        expect(sol.thermopileLoadedMv).toBeLessThan(0.1);
        expect(sol.pilotCoilHolds).toBe(false);
        expect(sol.mainValvePullsIn).toBe(false);
      }
      if (cfg.gasValveRemoved) {
        expect(sol.pilotCoilHolds).toBe(false);
        expect(sol.mainValvePullsIn).toBe(false);
        expect(sol.loopCurrentMa).toBe(0);
      }
      if (cfg.hiLimitRemoved || cfg.operatingTstatRemoved || cfg.drainSwitchRemoved) {
        expect(sol.mainValvePullsIn).toBe(false);
      }
    }
  });
});

describe('Walk-In Cooler Two-Zone 208/240 VAC MNA Circuit', () => {
  it('runs healthy condensing unit, evap fans & solenoid with low contactor pole drop', () => {
    const p = createDefaultWalkinElectricalParams();
    const res = solveWalkinElectrical(p);
    expect(res.contactorPulledIn).toBe(true);
    expect(res.compAmps).toBeGreaterThan(5);
    expect(res.condFanAmps).toBeGreaterThan(0.5);
    expect(res.evapFanAmps).toBeGreaterThan(0.5);
    expect(res.solenoidAmps).toBeGreaterThan(0.1);
    expect(res.contactorPoleDropV).toBeLessThan(0.5);
  });

  it('shows elevated contactor drop when pitted, OL ohms on open solenoid, and blows fuse on live ohms', () => {
    const pitted = createDefaultWalkinElectricalParams();
    pitted.contactorPitted = true;
    const resPitted = solveWalkinElectrical(pitted);
    expect(resPitted.contactorPoleDropV).toBeGreaterThan(10);

    const openSol = createDefaultWalkinElectricalParams();
    openSol.disconnectClosed = false;
    openSol.solenoidCoilOpen = true;
    const resOpen = solveWalkinElectrical(openSol);
    expect(resOpen.coldOhms('SOL_1', 'SOL_2')).toBe(Infinity);

    const liveParams = createDefaultWalkinElectricalParams();
    const liveRes = solveWalkinElectrical(liveParams);
    const blown = evaluateWalkinMeter(liveRes, liveParams, 'OHMS_200', 'DISC_L1', 'DISC_L2', null, false);
    expect(blown.fuseJustBlew).toBe(true);
    expect(blown.reading.fuseBlown).toBe(true);
  });
});
