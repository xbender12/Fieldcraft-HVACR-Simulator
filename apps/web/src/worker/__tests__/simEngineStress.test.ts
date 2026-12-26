import { describe, expect, it } from 'vitest';
import {
  CareerCalendarStateSchema,
  JobTicket,
  PITCO_SG14_APPLIANCE_ID,
  Season,
  SimSnapshot,
  TimeOfDay
} from '@hvac/schema';
import {
  FRYER_ONBOARDING_TICKETS,
  ONBOARDING_TICKETS,
  PITCO_DISPATCH_TICKETS,
  PITCO_SG14_FAULTS,
  SPLIT_AC_FAULTS,
  TOOL_CATALOG
} from '@hvac/catalog';
import {
  createInitialCareerCalendar,
  createInitialCareerProfile,
  generateScenarioEnvironment,
  hydrateLegacyCareerProfile,
  KITCHEN_LAYOUT_PRESETS,
  YARD_LAYOUT_PRESETS
} from '@hvac/sim-career';
import { createSimEngine } from '../simEngine.js';
import {
  CARRIER_PROTECTED_ZONES,
  validateLayoutClearance,
  YARD_LAYOUT_SPECS
} from '../../render/environments/yardLayout.js';
import {
  KITCHEN_LAYOUT_SPECS,
  PITCO_PROTECTED_ZONES,
  validateKitchenLayoutClearance
} from '../../render/environments/kitchenLayout.js';

function assertFiniteSnapshot(snap: SimSnapshot, label: string): void {
  expect(Number.isFinite(snap.elapsedSimSec), `${label}: elapsedSimSec`).toBe(true);
  expect(Number.isFinite(snap.electrical.coilVoltsVac), `${label}: coilVoltsVac`).toBe(true);
  expect(Number.isFinite(snap.electrical.loadVoltsT1T2), `${label}: loadVoltsT1T2`).toBe(true);
  expect(Number.isFinite(snap.electrical.contactorDropVac), `${label}: contactorDropVac`).toBe(true);
  expect(Number.isFinite(snap.electrical.capHermVolts), `${label}: capHermVolts`).toBe(true);
  expect(Number.isFinite(snap.electrical.compCurrentAmps), `${label}: compCurrentAmps`).toBe(true);
  expect(Number.isFinite(snap.electrical.fanCurrentAmps), `${label}: fanCurrentAmps`).toBe(true);
  expect(Number.isFinite(snap.electrical.transformerSecVac), `${label}: transformerSecVac`).toBe(true);
  expect(Number.isFinite(snap.electrical.ghostNodeVac10M), `${label}: ghostNodeVac10M`).toBe(true);
  expect(Number.isFinite(snap.electrical.ghostNodeVacLoZ), `${label}: ghostNodeVacLoZ`).toBe(true);

  if (snap.electrical.meterReading.value !== null) {
    expect(Number.isFinite(snap.electrical.meterReading.value), `${label}: meterReading.value`).toBe(true);
  }
  for (const [node, v] of Object.entries(snap.electrical.nodeVoltagesToGnd)) {
    expect(Number.isFinite(v), `${label}: node ${node}`).toBe(true);
  }
  for (const [wid, w] of Object.entries(snap.electrical.wires)) {
    expect(Number.isFinite(w.currentAmpsRms), `${label}: wire ${wid} amps`).toBe(true);
    expect(Number.isFinite(w.voltageToGndRms), `${label}: wire ${wid} volts`).toBe(true);
  }

  expect(Number.isFinite(snap.thermo.suctionPsig), `${label}: suctionPsig`).toBe(true);
  expect(Number.isFinite(snap.thermo.liquidPsig), `${label}: liquidPsig`).toBe(true);
  expect(Number.isFinite(snap.thermo.superheatF), `${label}: superheatF`).toBe(true);
  expect(Number.isFinite(snap.thermo.subcoolingF), `${label}: subcoolingF`).toBe(true);
  expect(Number.isFinite(snap.thermo.compressionRatio), `${label}: compressionRatio`).toBe(true);
  for (const [k, temp] of Object.entries(snap.thermo.surfaceTemps)) {
    expect(Number.isFinite(temp), `${label}: thermo surfaceTemp ${k}`).toBe(true);
  }

  if (snap.fryer) {
    expect(Number.isFinite(snap.fryer.oilTempF), `${label}: fryer.oilTempF`).toBe(true);
    expect(Number.isFinite(snap.fryer.thermopileOpenCircuitMv), `${label}: fryer.tpOC`).toBe(true);
    expect(Number.isFinite(snap.fryer.thermopileLoadedMv), `${label}: fryer.tpLoaded`).toBe(true);
    expect(Number.isFinite(snap.fryer.gasValveCoilMv), `${label}: fryer.gasValveCoilMv`).toBe(true);
    expect(Number.isFinite(snap.fryer.hiLimitDropMv), `${label}: fryer.hiLimitDropMv`).toBe(true);
    expect(Number.isFinite(snap.fryer.tstatDropMv), `${label}: fryer.tstatDropMv`).toBe(true);
    expect(Number.isFinite(snap.fryer.drainSwitchDropMv), `${label}: fryer.drainSwitchDropMv`).toBe(true);
    expect(Number.isFinite(snap.fryer.loopCurrentMa), `${label}: fryer.loopCurrentMa`).toBe(true);
    expect(Number.isFinite(snap.fryer.vatOilSmokeLevel), `${label}: fryer.smoke`).toBe(true);
    expect(Number.isFinite(snap.fryer.oilBoilingActivity), `${label}: fryer.boil`).toBe(true);
    for (const [k, temp] of Object.entries(snap.fryer.surfaceTemps)) {
      expect(Number.isFinite(temp), `${label}: fryer surfaceTemp ${k}`).toBe(true);
    }
  }
}

describe('Legacy Save Hydration + Worker Reset Integration', () => {
  it('hydrates a pre-v0.11.0 save against real TOOL_CATALOG and resets cleanly through worker LOAD_TICKET', () => {
    const legacyRaw = {
      techName: 'Pre-v0.11 Tech',
      xp: 680,
      cashUsd: 1140,
      inGameDay: 9,
      completedTicketIds: ['OB-01', 'OB-02', 'OB-03'],
      vanStock: [
        { partSku: 'cap_dual_45_5', name: '45/5 Cap', costUsd: 18, quantity: 5 },
        { partSku: 'contactor_1p_30a', name: 'Contactor', costUsd: 22, quantity: 1 }
      ]
    };

    const hydrated = hydrateLegacyCareerProfile(legacyRaw, TOOL_CATALOG);
    expect(hydrated.xp).toBe(680);
    expect(hydrated.cashUsd).toBe(1140);
    expect(hydrated.completedTicketIds).toEqual(['OB-01', 'OB-02', 'OB-03']);
    expect(() => CareerCalendarStateSchema.parse(hydrated.calendar)).not.toThrow();
    expect(hydrated.calendar!.inGameDay).toBe(9);
    expect(hydrated.calendar!.dateLabel).toBe('Jun 23');
    expect(hydrated.calendar!.season).toBe('summer');

    const baselineTools = TOOL_CATALOG.filter((t) => t.tier === 'baseline');
    for (const tool of baselineTools) {
      expect(hydrated.ownedToolIds).toContain(tool.id);
      expect(hydrated.equippedToolsByCategory[tool.category]).toBe(tool.id);
    }

    const stockMap = new Map(hydrated.vanStock.map((s) => [s.partSku, s.quantity]));
    expect(stockMap.get('cap_dual_45_5')).toBe(5);
    expect(stockMap.get('contactor_1p_30a')).toBe(1);
    for (const sku of [
      'pitco_thermopile_60125501',
      'pitco_hilimit_pp10084',
      'pitco_tstat_p5047588',
      'pitco_gas_valve_7000mvrlc',
      'pitco_drain_switch'
    ]) {
      expect(stockMap.get(sku), `Missing Pitco SKU ${sku}`).toBeGreaterThan(0);
    }

    // Dirty up the sim engine (safety strike + tools + probes), then simulate Reset All Progress
    const engine = createSimEngine();
    engine.dispatch({ type: 'LOAD_TICKET', ticket: ONBOARDING_TICKETS[2], mode: 'career' });
    for (const s of ['SCREW_ELEC_1', 'SCREW_ELEC_2', 'SCREW_ELEC_3', 'SCREW_ELEC_4']) {
      engine.dispatch({ type: 'REMOVE_SCREW', screwId: s });
    }
    engine.dispatch({ type: 'TOGGLE_PANEL', panel: 'elec', removed: true });
    engine.dispatch({ type: 'EQUIP_TOOL', toolId: 'meter_klein_mm325' });
    engine.dispatch({ type: 'DETACH_WIRE', wireId: 'W_DISC_L1' });
    expect(engine.getSnapshot().safetyStrikes).toBe(1);

    const freshProfile = createInitialCareerProfile(TOOL_CATALOG);
    expect(freshProfile.calendar?.inGameDay).toBe(1);
    expect(freshProfile.calendar?.dateLabel).toBe('Jun 15');
    expect(freshProfile.dailyCompletedDates).toEqual([]);

    const resetSnap = engine.dispatch({
      type: 'LOAD_TICKET',
      ticket: ONBOARDING_TICKETS[0],
      mode: 'career',
      ownedToolIds: freshProfile.ownedToolIds,
      equippedByCat: freshProfile.equippedToolsByCategory
    }).snapshot;
    expect(resetSnap.safetyStrikes).toBe(0);
    expect(resetSnap.safetyGameOver).toBe(false);
    expect(resetSnap.workspace.activeToolId).toBeNull();
    expect(resetSnap.electrical.meterReading.redNode).toBeNull();
    expect(resetSnap.electrical.meterReading.blackNode).toBeNull();
    expect(resetSnap.environment?.layoutPreset).toBe('open_patio');
    expect(resetSnap.environment?.season).toBe('summer');
  });
});

describe('Cross-Appliance Cycle & Extreme-Condition Stress Suite', () => {
  it('rapidly cycles OB-01 -> FRY-01 -> Career Yard/Kitchen -> 50 random Sandbox seeds -> OB-03 -> FRY-03 with zero leaks or NaN', () => {
    const engine = createSimEngine();
    const seasons: readonly Season[] = ['spring', 'summer', 'fall', 'winter'];
    const times: readonly TimeOfDay[] = ['morning', 'midday', 'golden_hour', 'dusk_night'];

    const assertCleanTransition = (ticket: JobTicket, mode: 'career' | 'sandbox', label: string) => {
      const snap = engine.dispatch({ type: 'LOAD_TICKET', ticket, mode }).snapshot;
      expect(snap.safetyStrikes, `${label}: safetyStrikes`).toBe(0);
      expect(snap.safetyGameOver, `${label}: safetyGameOver`).toBe(false);
      expect(snap.workspace.activeToolId, `${label}: activeToolId`).toBeNull();
      expect(snap.workspace.leftInUnitToolIds, `${label}: leftInUnitToolIds`).toEqual([]);
      expect(snap.electrical.meterReading.redNode, `${label}: redNode`).toBeNull();
      expect(snap.electrical.meterReading.blackNode, `${label}: blackNode`).toBeNull();
      expect(snap.electrical.activeJumpers, `${label}: activeJumpers`).toEqual([]);
      expect(snap.thermo.manifoldConnected.suction, `${label}: suction hose`).toBe(false);
      expect(snap.thermo.manifoldConnected.liquid, `${label}: liquid hose`).toBe(false);
      expect([...snap.activeFaultIds].sort(), `${label}: exact activeFaultIds`).toEqual(
        [...ticket.activeFaultIds].sort()
      );
      if (ticket.applianceId === PITCO_SG14_APPLIANCE_ID) {
        expect(snap.fryer, `${label}: fryer present`).toBeDefined();
      } else {
        expect(snap.fryer, `${label}: fryer absent`).toBeUndefined();
      }
      assertFiniteSnapshot(snap, label);

      // Step simulation to verify solver stability across live ticks
      for (let t = 0; t < 4; t++) {
        assertFiniteSnapshot(engine.tick(0.5), `${label} tick ${t}`);
      }
    };

    // 1. OB-01
    assertCleanTransition(ONBOARDING_TICKETS[0], 'career', 'OB-01');

    // 2. FRY-01
    assertCleanTransition(FRYER_ONBOARDING_TICKETS[0], 'career', 'FRY-01');

    // 3. Career Yard (dusk_night, winter)
    const winterEnv = generateScenarioEnvironment({
      applianceId: 'carrier_24sca536_3ton',
      seedSource: 'career_calendar',
      calendar: {
        ...createInitialCareerCalendar(),
        inGameDay: 200,
        year: 2027,
        dayOfYear: 2,
        month: 1,
        dayOfMonth: 2,
        season: 'winter',
        dateLabel: 'Jan 2'
      },
      ticketId: 'CAREER-YARD-WINTER',
      overrides: { timeOfDay: 'dusk_night', season: 'winter', ambientTempF: 45 }
    });
    assertCleanTransition(
      {
        ticketId: 'CAREER-YARD-WINTER',
        title: 'Winter Dusk Yard Call',
        careerTier: 1,
        customerName: 'Stress Yard',
        siteType: 'residential_pad',
        ambientTempF: 45,
        elevationFt: 1200,
        applianceId: 'carrier_24sca536_3ton',
        activeFaultIds: ['ac_weak_cap_18'],
        customerComplaint: 'No cooling.',
        basePayoutUsd: 165,
        epaLeakLogRequired: false,
        environment: winterEnv
      },
      'career',
      'CAREER-YARD-WINTER'
    );

    // 4. Career Kitchen (midday, summer)
    assertCleanTransition(
      {
        ...PITCO_DISPATCH_TICKETS[0],
        environment: generateScenarioEnvironment({
          applianceId: PITCO_SG14_APPLIANCE_ID,
          seedSource: 'career_calendar',
          calendar: createInitialCareerCalendar(),
          ticketId: PITCO_DISPATCH_TICKETS[0].ticketId,
          overrides: { timeOfDay: 'midday', season: 'summer', ambientTempF: 102 }
        })
      },
      'career',
      'CAREER-KITCHEN-SUMMER'
    );

    // 5. 50 deterministic random-seeded Sandbox tickets mixing Carrier & Pitco across 45°F–115°F
    for (let i = 0; i < 50; i++) {
      const isPitco = i % 2 === 1;
      const applianceId = isPitco ? PITCO_SG14_APPLIANCE_ID : 'carrier_24sca536_3ton';
      const ambientTempF = 45 + Math.round((i / 49) * 70); // spans 45..115°F
      const season = seasons[i % seasons.length];
      const timeOfDay = times[(i * 3) % times.length];
      const layoutPreset = isPitco
        ? KITCHEN_LAYOUT_PRESETS[i % KITCHEN_LAYOUT_PRESETS.length]
        : YARD_LAYOUT_PRESETS[i % YARD_LAYOUT_PRESETS.length];
      const faultPool = isPitco ? PITCO_SG14_FAULTS : SPLIT_AC_FAULTS;
      const pickedFault = faultPool[(i * 5) % faultPool.length];
      const env = generateScenarioEnvironment({
        applianceId,
        seedSource: 'sandbox_rng',
        seed: `SBX-STRESS-${i}`,
        overrides: { season, timeOfDay, layoutPreset, ambientTempF }
      });

      assertCleanTransition(
        {
          ticketId: `SBX-${i}`,
          title: `Sandbox Stress ${i}`,
          careerTier: ((i % 3) + 1) as 1 | 2 | 3,
          customerName: `Stress Site ${i}`,
          siteType: isPitco ? 'commercial_kitchen' : 'residential_pad',
          ambientTempF,
          elevationFt: (i % 7) * 1000,
          applianceId,
          activeFaultIds: i % 5 === 0 ? [] : [pickedFault.id],
          customerComplaint: 'Stress test call.',
          basePayoutUsd: 150,
          epaLeakLogRequired: false,
          environment: env
        },
        'sandbox',
        `SBX-${i}(${isPitco ? 'Pitco' : 'Carrier'},${ambientTempF}F,${layoutPreset},${season},${timeOfDay})`
      );
    }

    // 6. OB-03 & 7. FRY-03
    assertCleanTransition(ONBOARDING_TICKETS[2], 'career', 'OB-03');
    assertCleanTransition(FRYER_ONBOARDING_TICKETS[2], 'career', 'FRY-03');
  });

  it('enforces strict bidirectional Carrier <-> Pitco tool, command, wire, and probe isolation', () => {
    const engine = createSimEngine();

    // Start on Carrier OB-03: deploy manifold, hoses, meter probes, and jumpers
    engine.dispatch({ type: 'LOAD_TICKET', ticket: ONBOARDING_TICKETS[2], mode: 'career' });
    engine.dispatch({ type: 'EQUIP_TOOL', toolId: 'manifold_yj_42004' });
    engine.dispatch({ type: 'MANIFOLD_CONNECT', side: 'suction', connected: true });
    engine.dispatch({ type: 'MANIFOLD_CONNECT', side: 'liquid', connected: true });
    engine.dispatch({ type: 'SET_METER_PROBES', redNode: 'L1', blackNode: 'L2' });
    engine.dispatch({ type: 'TOGGLE_JUMPER', nodeA: 'SEC_R', nodeB: 'TSTAT_Y' });
    const carrierBefore = engine.getSnapshot();
    expect(carrierBefore.thermo.manifoldConnected.suction).toBe(true);
    expect(carrierBefore.thermo.manifoldConnected.liquid).toBe(true);
    expect(carrierBefore.workspace.activeToolId).toBe('manifold_yj_42004');
    expect(carrierBefore.electrical.activeJumpers.length).toBe(1);

    // Switch directly to Pitco FRY-01 -> zero orphaned tools, hoses, probes, or jumpers
    let snap = engine.dispatch({ type: 'LOAD_TICKET', ticket: FRYER_ONBOARDING_TICKETS[0], mode: 'career' }).snapshot;
    expect(snap.workspace.activeToolId).toBeNull();
    expect(snap.thermo.manifoldConnected.suction).toBe(false);
    expect(snap.thermo.manifoldConnected.liquid).toBe(false);
    expect(snap.electrical.meterReading.redNode).toBeNull();
    expect(snap.electrical.meterReading.blackNode).toBeNull();
    expect(snap.electrical.activeJumpers).toEqual([]);

    // Reject Carrier-only tools, commands, probes, and wires on Pitco
    snap = engine.dispatch({ type: 'EQUIP_TOOL', toolId: 'manifold_yj_42004' }).snapshot;
    expect(snap.workspace.activeToolId).toBeNull();
    snap = engine.dispatch({ type: 'MANIFOLD_CONNECT', side: 'suction', connected: true }).snapshot;
    expect(snap.thermo.manifoldConnected.suction).toBe(false);
    snap = engine.dispatch({ type: 'ADD_REFRIGERANT', oz: 12, asLiquid: true }).snapshot;
    expect(snap.statusMessages[0]).toContain('not applicable');
    snap = engine.dispatch({ type: 'SET_REFRIGERANT', refrigerant: 'R-410A' }).snapshot;
    expect(snap.refrigerant).toBe('NONE');
    snap = engine.dispatch({ type: 'SET_METER_PROBES', redNode: 'L1', blackNode: 'T1' }).snapshot;
    expect(snap.electrical.meterReading.redNode).toBeNull();
    snap = engine.dispatch({ type: 'SET_WIRE_STATE', wireId: 'W_DISC_L1', status: 'detached' }).snapshot;
    expect(snap.statusMessages[0]).toContain('does not exist');
    snap = engine.dispatch({ type: 'DETACH_WIRE', wireId: 'W_DISC_L1' }).snapshot;
    expect(snap.workspace.heldWireId).toBeNull();
    snap = engine.dispatch({ type: 'LAND_WIRE', wireId: 'W_TP_HL1', targetNodeId: 'L1' }).snapshot;
    expect(snap.statusMessages[0]).toContain('does not exist');

    // Valid Pitco interactions succeed
    snap = engine.dispatch({ type: 'TOGGLE_FRYER_DOOR', open: true }).snapshot;
    expect(snap.fryer!.doorOpen).toBe(true);
    snap = engine.dispatch({ type: 'SET_GAS_KNOB', position: 'PILOT' }).snapshot;
    expect(snap.fryer!.gasKnob).toBe('PILOT');
    snap = engine.dispatch({ type: 'HOLD_PILOT_IGNITE', holdSec: 2.0 }).snapshot;
    expect(snap.fryer!.pilotLit).toBe(true);
    snap = engine.dispatch({ type: 'SET_METER_PROBES', redNode: 'TP', blackNode: 'TH_TP' }).snapshot;
    expect(snap.electrical.meterReading.redNode).toBe('TP');
    expect(snap.electrical.meterReading.blackNode).toBe('TH_TP');

    // Switch back to Carrier OB-03 -> clean state & reject Pitco-only commands/wires/nodes
    snap = engine.dispatch({ type: 'LOAD_TICKET', ticket: ONBOARDING_TICKETS[2], mode: 'career' }).snapshot;
    expect(snap.fryer).toBeUndefined();
    expect(snap.workspace.activeToolId).toBeNull();
    expect(snap.electrical.meterReading.redNode).toBeNull();
    expect(snap.safetyStrikes).toBe(0);

    for (const cmd of [
      { type: 'TOGGLE_FRYER_DOOR' as const, open: true },
      { type: 'TOGGLE_GAS_SUPPLY' as const, open: false },
      { type: 'SET_GAS_KNOB' as const, position: 'OFF' as const },
      { type: 'HOLD_PILOT_IGNITE' as const, holdSec: 2 },
      { type: 'SET_FRYER_TSTAT_TEMP' as const, tempF: 375 },
      { type: 'RESET_HI_LIMIT' as const },
      { type: 'TOGGLE_DRAIN_VALVE' as const, closed: false },
      { type: 'REPLACE_FRYER_PART' as const, part: 'thermopile' as const }
    ]) {
      snap = engine.dispatch(cmd).snapshot;
      expect(snap.statusMessages[0], `${cmd.type} should be rejected on Carrier`).toContain('Pitco SG14');
    }

    snap = engine.dispatch({ type: 'SET_METER_PROBES', redNode: 'TP', blackNode: 'TH_TP' }).snapshot;
    expect(snap.electrical.meterReading.redNode).toBeNull();
    snap = engine.dispatch({ type: 'SET_WIRE_STATE', wireId: 'W_TP_HL1', status: 'detached' }).snapshot;
    expect(Object.keys(snap.electrical.wires)).not.toContain('W_TP_HL1');
    snap = engine.dispatch({ type: 'CLAMP_WIRE', wireId: 'W_TP_HL1' }).snapshot;
    expect(snap.statusMessages[0]).toContain('Fryer wire');

    // Malformed NaN commands do not poison solver state
    snap = engine.dispatch({ type: 'SET_AMBIENT', ambientTempF: Number.NaN }).snapshot;
    assertFiniteSnapshot(snap, 'Carrier after NaN SET_AMBIENT');
    snap = engine.dispatch({ type: 'SET_ELEVATION', elevationFt: Number.NaN }).snapshot;
    assertFiniteSnapshot(snap, 'Carrier after NaN SET_ELEVATION');
    snap = engine.dispatch({
      type: 'SET_ENVIRONMENT',
      environment: { ...snap.environment!, ambientTempF: Number.NaN }
    }).snapshot;
    assertFiniteSnapshot(snap, 'Carrier after NaN SET_ENVIRONMENT');
  });

  it('validates zero clearance violations across all 4 Yard presets and all 3 Kitchen presets', () => {
    for (const preset of YARD_LAYOUT_PRESETS) {
      const spec = YARD_LAYOUT_SPECS[preset];
      const violations = validateLayoutClearance(spec.propBoxes, CARRIER_PROTECTED_ZONES);
      expect(violations, `Yard preset ${preset} clearance violations`).toEqual([]);
      expect(spec.walkBoundsX[0]).toBeLessThan(spec.walkBoundsX[1]);
      expect(spec.walkBoundsZ[0]).toBeLessThan(spec.walkBoundsZ[1]);
    }

    for (const preset of KITCHEN_LAYOUT_PRESETS) {
      const spec = KITCHEN_LAYOUT_SPECS[preset];
      const violations = validateKitchenLayoutClearance(spec.propBoxes, PITCO_PROTECTED_ZONES);
      expect(violations, `Kitchen preset ${preset} clearance violations`).toEqual([]);
      expect(spec.walkBoundsX[0]).toBeLessThan(spec.walkBoundsX[1]);
      expect(spec.walkBoundsZ[0]).toBeLessThan(spec.walkBoundsZ[1]);
    }
  });
});
