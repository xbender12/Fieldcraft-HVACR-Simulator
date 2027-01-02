import { describe, expect, it } from 'vitest';
import {
  PITCO_DIAGNOSTIC_THRESHOLDS,
  PITCO_SWAP_PART_KEYS,
  PitcoSwapPartKeySchema,
  SwappablePartKeySchema
} from '@hvac/schema';
import {
  APPLIANCE_PLUGIN_REGISTRY,
  FRYER_ONBOARDING_TICKETS,
  getAppliancePlugin,
  MISTAKE_LAB_TICKETS,
  ONBOARDING_TICKETS,
  PITCO_DISPATCH_TICKETS,
  PITCO_SANDBOX_TICKET,
  WALKIN_ONBOARDING_TICKETS,
  WALKIN_SANDBOX_TICKET
} from '@hvac/catalog';
import { PITCO_PART_WIRES, PITCO_WIRE_ENDPOINT_SPECS } from '@hvac/sim-electrical';
import { isDateLabelConsistentWithSeason } from '@hvac/sim-career';
import { createSimEngine, getWorkerApplianceAdapter } from './simEngine.js';

describe('Appliance Plugin Registry & Worker Appliance Adapter Isolation', () => {
  it('registers Carrier 24SCA536 and Pitco SG14 metadata, camera presets, and fault catalogs', () => {
    const carrier = getAppliancePlugin('carrier_24sca536_3ton');
    const carrierR410a = getAppliancePlugin('carrier_24sca436_3ton');
    const pitco = getAppliancePlugin('pitco_sg14_gas_fryer');

    expect(carrier.kind).toBe('carrier_24sca536');
    expect(carrierR410a.kind).toBe('carrier_24sca536');
    expect(carrier.schematicType).toBe('ac_240v_24v');
    expect(carrier.supportsManifold).toBe(true);
    expect(carrier.supportsRefrigerant).toBe(true);
    expect(carrier.supportsOutdoorEnvironment).toBe(true);
    expect(carrier.faults.length).toBeGreaterThanOrEqual(12);
    expect(Object.keys(carrier.cameraPresets)).toContain('electrical');

    expect(pitco.kind).toBe('pitco_sg14');
    expect(pitco.schematicType).toBe('dc_millivolt');
    expect(pitco.supportsManifold).toBe(false);
    expect(pitco.supportsRefrigerant).toBe(false);
    expect(pitco.supportsOutdoorEnvironment).toBe(false);
    expect(pitco.allowedToolCategories).not.toContain('manifold');
    expect(pitco.allowedToolCategories).not.toContain('recovery');
    expect(pitco.faults.length).toBe(8);
    expect(Object.keys(pitco.cameraPresets)).toContain('control_bay');
    expect(APPLIANCE_PLUGIN_REGISTRY.carrier_24sca536).toBe(carrier);
    expect(APPLIANCE_PLUGIN_REGISTRY.pitco_sg14).toBe(pitco);
  });

  it('enforces per-appliance command, tool, and probe isolation on Pitco SG14 and Carrier 24SCA536', () => {
    const engine = createSimEngine();

    // Load Pitco SG14
    engine.dispatch({
      type: 'LOAD_TICKET',
      ticket: FRYER_ONBOARDING_TICKETS[0],
      mode: 'career'
    });

    const pitcoAdapter = getWorkerApplianceAdapter('pitco_sg14');
    expect(pitcoAdapter.isToolAllowed('meter_klein_mm325')).toBe(true);
    expect(pitcoAdapter.isToolAllowed('manifold_yj_42004')).toBe(false);
    expect(pitcoAdapter.isToolAllowed('recovery_loaner')).toBe(false);

    // Reject manifold equip, manifold connect, refrigerant add, and AC-only probe nodes on Pitco
    let snap = engine.dispatch({ type: 'EQUIP_TOOL', toolId: 'manifold_yj_42004' }).snapshot;
    expect(snap.workspace.activeToolId).toBeNull();

    snap = engine.dispatch({ type: 'MANIFOLD_CONNECT', side: 'suction', connected: true }).snapshot;
    expect(snap.thermo.manifoldConnected.suction).toBe(false);

    snap = engine.dispatch({ type: 'SET_METER_PROBES', redNode: 'L1', blackNode: 'T1' }).snapshot;
    expect(snap.electrical.meterReading.redNode).toBeNull();
    expect(snap.electrical.meterReading.blackNode).toBeNull();

    // Valid Pitco probes & lead check work cleanly
    snap = engine.dispatch({ type: 'PROBE_TO_PROBE_CHECK' }).snapshot;
    expect(snap.electrical.meterReading.redNode).toBe('TP');
    expect(snap.electrical.meterReading.blackNode).toBe('TP');

    snap = engine.dispatch({ type: 'SET_METER_PROBES', redNode: 'TP', blackNode: 'TH_TP' }).snapshot;
    expect(snap.electrical.meterReading.redNode).toBe('TP');
    expect(snap.electrical.meterReading.blackNode).toBe('TH_TP');

    // Switch back to Carrier 24SCA536 -> verifies clean LOAD_TICKET reset AND rejects fryer commands
    snap = engine.dispatch({
      type: 'LOAD_TICKET',
      ticket: ONBOARDING_TICKETS[0],
      mode: 'career'
    }).snapshot;
    expect(snap.fryer).toBeUndefined();
    expect(snap.workspace.activeToolId).toBeNull();
    expect(snap.electrical.meterReading.redNode).toBeNull();
    expect(snap.electrical.meterReading.blackNode).toBeNull();
    expect(snap.safetyStrikes).toBe(0);

    // Fryer commands and Pitco-only probe nodes must be rejected on Carrier
    const beforeMsgCount = snap.statusMessages[0];
    snap = engine.dispatch({ type: 'TOGGLE_FRYER_DOOR', open: true }).snapshot;
    expect(snap.statusMessages[0]).not.toBe(beforeMsgCount);
    expect(snap.statusMessages[0]).toContain('Pitco SG14');

    snap = engine.dispatch({ type: 'SET_METER_PROBES', redNode: 'TP', blackNode: 'TH_TP' }).snapshot;
    expect(snap.electrical.meterReading.redNode).toBeNull();
    expect(snap.electrical.meterReading.blackNode).toBeNull();
  });

  it('cleanly resets active tools, probes, manifold hoses, and safety strikes on LOAD_TICKET across appliances', () => {
    const engine = createSimEngine();

    // Dirty up Carrier workspace: open panel, equip meter, connect hoses, trigger a safety strike
    engine.dispatch({ type: 'LOAD_TICKET', ticket: ONBOARDING_TICKETS[2], mode: 'career' });
    for (const s of ['SCREW_ELEC_1', 'SCREW_ELEC_2', 'SCREW_ELEC_3', 'SCREW_ELEC_4']) {
      engine.dispatch({ type: 'REMOVE_SCREW', screwId: s });
    }
    engine.dispatch({ type: 'TOGGLE_PANEL', panel: 'elec', removed: true });
    engine.dispatch({ type: 'EQUIP_TOOL', toolId: 'meter_klein_mm325' });
    engine.dispatch({ type: 'SET_METER_PROBES', redNode: 'L1', blackNode: 'L2' });
    engine.dispatch({ type: 'MANIFOLD_CONNECT', side: 'suction', connected: true });
    const struck = engine.dispatch({ type: 'DETACH_WIRE', wireId: 'W_DISC_L1' }).snapshot;
    expect(struck.safetyStrikes).toBe(1);
    expect(struck.thermo.manifoldConnected.suction).toBe(true);
    expect(struck.workspace.activeToolId).toBe('meter_klein_mm325');

    // Switch to Pitco dispatch ticket -> every workspace field must start completely clean
    const pitcoSnap = engine.dispatch({
      type: 'LOAD_TICKET',
      ticket: PITCO_DISPATCH_TICKETS[0],
      mode: 'career'
    }).snapshot;
    expect(pitcoSnap.safetyStrikes).toBe(0);
    expect(pitcoSnap.safetyGameOver).toBe(false);
    expect(pitcoSnap.workspace.activeToolId).toBeNull();
    expect(pitcoSnap.workspace.bagPlaced).toBe(false);
    expect(pitcoSnap.electrical.meterReading.redNode).toBeNull();
    expect(pitcoSnap.electrical.meterReading.blackNode).toBeNull();
    expect(pitcoSnap.thermo.manifoldConnected.suction).toBe(false);
    expect(pitcoSnap.thermo.manifoldConnected.liquid).toBe(false);
    expect(pitcoSnap.fryer).toBeDefined();
    expect(pitcoSnap.fryer!.doorOpen).toBe(false);
  });
});

describe('Work-Order Sign-Off Gate, requireManualDoorOpen & Sandbox Environment Sync', () => {
  it('blocks premature Step-1 OB-01 sign-off on both SUBMIT_DIAGNOSIS and COMPLETE_TICKET without awarding cash/XP', () => {
    const engine = createSimEngine();
    const initial = engine.dispatch({
      type: 'LOAD_TICKET',
      ticket: ONBOARDING_TICKETS[0],
      mode: 'career'
    }).snapshot;

    expect(initial.signOffGate.canSignOff).toBe(false);
    expect(initial.signOffGate.items.some((i) => i.id === 'tutorial_steps' && !i.passed)).toBe(true);
    expect(initial.workspace.requireManualDoorOpen).toBe(false);

    // Attempt Step-1 exploit via SUBMIT_DIAGNOSIS -> rejected at worker level
    const submitRes = engine.dispatch({ type: 'SUBMIT_DIAGNOSIS', difficulty: 'apprentice' });
    expect(submitRes.snapshot.signOffGate.canSignOff).toBe(false);
    expect(submitRes.snapshot.statusMessages[0]).toMatch(/Cannot sign off yet/i);
    expect(submitRes.invoice?.integrityBlocked).toBe(true);
    expect(submitRes.invoice?.totalPayoutUsd).toBe(0);
    expect(submitRes.invoice?.xpEarned).toBe(0);
    expect(submitRes.invoice?.integrityBlockReasons.length).toBeGreaterThan(0);

    // Attempt Step-1 exploit via COMPLETE_TICKET alias -> also rejected with $0 payout & 0 XP
    const completeRes = engine.dispatch({ type: 'COMPLETE_TICKET', difficulty: 'apprentice' });
    expect(completeRes.snapshot.signOffGate.canSignOff).toBe(false);
    expect(completeRes.snapshot.statusMessages[0]).toMatch(/Cannot sign off yet/i);
    expect(completeRes.invoice?.integrityBlocked).toBe(true);
    expect(completeRes.invoice?.totalPayoutUsd).toBe(0);
    expect(completeRes.invoice?.xpEarned).toBe(0);

    // Complete all 7 OB-01 steps cleanly -> sign-off gate opens and awards cash/XP
    engine.dispatch({ type: 'PLACE_BAG' });
    engine.dispatch({ type: 'EQUIP_TOOL', toolId: 'driver_manual_5_16' });
    for (const sid of ['SCREW_ELEC_1', 'SCREW_ELEC_2', 'SCREW_ELEC_3', 'SCREW_ELEC_4']) {
      engine.dispatch({ type: 'REMOVE_SCREW', screwId: sid });
    }
    engine.dispatch({ type: 'TOGGLE_PANEL', panel: 'elec', removed: true });
    engine.dispatch({ type: 'TOGGLE_PANEL', panel: 'disconnect_door', removed: true });
    engine.dispatch({ type: 'TOGGLE_DISCONNECT', closed: false });
    engine.dispatch({ type: 'TOGGLE_LOTO', installed: true });
    engine.dispatch({ type: 'SET_METER_MODE', mode: 'VAC_600' });
    engine.dispatch({ type: 'SET_METER_PROBES', redNode: 'DISC_LINE_L1', blackNode: 'DISC_LINE_L2' });
    engine.dispatch({ type: 'SET_METER_PROBES', redNode: 'L1', blackNode: 'L2' });
    engine.dispatch({ type: 'SET_METER_PROBES', redNode: 'DISC_LINE_L1', blackNode: 'DISC_LINE_L2' });
    engine.dispatch({ type: 'SET_METER_PROBES', redNode: null, blackNode: null });
    engine.dispatch({ type: 'TOGGLE_PANEL', panel: 'elec', removed: false });
    for (const sid of ['SCREW_ELEC_1', 'SCREW_ELEC_2', 'SCREW_ELEC_3', 'SCREW_ELEC_4']) {
      engine.dispatch({ type: 'INSTALL_SCREW', screwId: sid });
    }
    engine.dispatch({ type: 'TOGGLE_LOTO', installed: false });
    engine.dispatch({ type: 'TOGGLE_DISCONNECT', closed: true });
    engine.dispatch({ type: 'TOGGLE_PANEL', panel: 'disconnect_door', removed: false });
    const ready = engine.dispatch({ type: 'STOW_TOOL' }).snapshot;

    expect(ready.signOffGate.canSignOff).toBe(true);
    expect(ready.signOffGate.items.every((i) => i.passed)).toBe(true);

    const finalRes = engine.dispatch({ type: 'SUBMIT_DIAGNOSIS', difficulty: 'apprentice' });
    expect(finalRes.invoice?.integrityBlocked).toBe(false);
    expect(finalRes.invoice?.totalPayoutUsd).toBeGreaterThan(0);
    expect(finalRes.invoice?.xpEarned).toBeGreaterThan(0);
  });

  it('allows Mistake Lab sign-off once lab steps pass without Carrier closeout lockout', () => {
    const engine = createSimEngine();
    const labStart = engine.dispatch({
      type: 'LOAD_TICKET',
      ticket: MISTAKE_LAB_TICKETS[0], // LAB-01
      mode: 'career'
    }).snapshot;
    expect(labStart.signOffGate.canSignOff).toBe(false);

    // Complete LAB-01 steps while leaving panel open & meter equipped -> NO Carrier closeout lockout!
    for (const sid of ['SCREW_ELEC_1', 'SCREW_ELEC_2', 'SCREW_ELEC_3', 'SCREW_ELEC_4']) {
      engine.dispatch({ type: 'REMOVE_SCREW', screwId: sid });
    }
    engine.dispatch({ type: 'TOGGLE_PANEL', panel: 'elec', removed: true });
    engine.dispatch({ type: 'SET_METER_MODE', mode: 'OHMS_200' });
    engine.dispatch({ type: 'SET_METER_PROBES', redNode: 'DISC_LINE_L1', blackNode: 'DISC_LINE_L2' });
    const labDone = engine.dispatch({ type: 'REPLACE_METER_FUSE' }).snapshot;

    expect(labDone.workspace.elecPanelRemoved).toBe(true);
    expect(labDone.signOffGate.canSignOff).toBe(true);
    const invRes = engine.dispatch({ type: 'SUBMIT_DIAGNOSIS', difficulty: 'apprentice' });
    expect(invRes.invoice?.integrityBlocked).toBe(false);
    expect(invRes.invoice?.xpEarned).toBe(25);
  });

  it('applies Pitco-only closeout rules (never Carrier AC cover/screws/LOTO) and tracks requireManualDoorOpen', () => {
    const engine = createSimEngine();

    // FRY-01 starts with requireManualDoorOpen = true until the door is opened
    const fry01Start = engine.dispatch({
      type: 'LOAD_TICKET',
      ticket: FRYER_ONBOARDING_TICKETS[0],
      mode: 'career'
    }).snapshot;
    expect(fry01Start.workspace.requireManualDoorOpen).toBe(true);
    expect(fry01Start.signOffGate.canSignOff).toBe(false);
    // Pitco sign-off gate must NEVER mention Carrier AC cover/screws/LOTO/60A disconnect
    const gateIds = fry01Start.signOffGate.items.map((i) => i.id);
    expect(gateIds).not.toContain('carrier_cover_screws');
    expect(gateIds).not.toContain('carrier_power_restored');
    expect(gateIds).toContain('pitco_door_closed');
    expect(gateIds).toContain('pitco_gas_pilot_ready');

    // Opening the fryer door clears requireManualDoorOpen
    const fry01Open = engine.dispatch({ type: 'TOGGLE_FRYER_DOOR', open: true }).snapshot;
    expect(fry01Open.workspace.requireManualDoorOpen).toBe(false);

    // FRY-02 & FRY-03 also start with requireManualDoorOpen = true
    for (const fryTicket of [FRYER_ONBOARDING_TICKETS[1], FRYER_ONBOARDING_TICKETS[2]]) {
      const st = engine.dispatch({ type: 'LOAD_TICKET', ticket: fryTicket, mode: 'career' }).snapshot;
      expect(st.workspace.requireManualDoorOpen).toBe(true);
    }

    // Pitco dispatch ticket (PITCO-01): requireManualDoorOpen = false, blocked only by Pitco fault/closeout
    const pitco01 = engine.dispatch({
      type: 'LOAD_TICKET',
      ticket: PITCO_DISPATCH_TICKETS[0],
      mode: 'career'
    }).snapshot;
    expect(pitco01.workspace.requireManualDoorOpen).toBe(false);
    expect(pitco01.signOffGate.canSignOff).toBe(false);

    // Resolve weak thermopile cleanly via real physical swap lifecycle on Pitco (without touching Carrier screws/LOTO or needing gas-union soap check)
    engine.dispatch({ type: 'TOGGLE_FRYER_DOOR', open: true });
    engine.dispatch({ type: 'TOGGLE_GAS_SUPPLY', open: false });
    engine.dispatch({ type: 'STAGE_PART', part: 'thermopile' });
    engine.dispatch({ type: 'DETACH_WIRE', wireId: 'W_TP_VALVE_POS', hold: false });
    engine.dispatch({ type: 'DETACH_WIRE', wireId: 'W_TP_VALVE_NEG', hold: false });
    engine.dispatch({ type: 'REMOVE_MOUNTED_PART', part: 'thermopile' });
    engine.dispatch({ type: 'INSTALL_STAGED_PART', part: 'thermopile' });
    engine.dispatch({ type: 'LAND_WIRE', wireId: 'W_TP_VALVE_POS', targetNodeId: 'TP' });
    engine.dispatch({ type: 'LAND_WIRE', wireId: 'W_TP_VALVE_NEG', targetNodeId: 'TH_TP' });
    engine.dispatch({ type: 'TOGGLE_GAS_SUPPLY', open: true });
    engine.dispatch({ type: 'SET_GAS_KNOB', position: 'PILOT' });
    engine.dispatch({ type: 'HOLD_PILOT_IGNITE', holdSec: 5 });
    engine.dispatch({ type: 'SET_GAS_KNOB', position: 'ON' });
    engine.dispatch({ type: 'TOGGLE_FRYER_DOOR', open: false });
    const pitcoReady = engine.dispatch({ type: 'STOW_TOOL' }).snapshot;

    expect(pitcoReady.fryer?.gasFittingsDisturbed).toBe(false);
    expect(pitcoReady.signOffGate.items.some((i) => i.id === 'pitco_soap_leak_check')).toBe(false);
    expect(pitcoReady.signOffGate.canSignOff).toBe(true);
    const pitcoSubmit = engine.dispatch({ type: 'SUBMIT_DIAGNOSIS', difficulty: 'apprentice' });
    expect(pitcoSubmit.invoice?.integrityBlocked).toBe(false);
    expect(pitcoSubmit.invoice?.totalPayoutUsd).toBeGreaterThan(0);

    // Sandbox free-play reports status cleanly without soft-locking sign-off
    const sbx = engine.dispatch({
      type: 'LOAD_TICKET',
      ticket: PITCO_SANDBOX_TICKET,
      mode: 'sandbox'
    }).snapshot;
    expect(sbx.workspace.requireManualDoorOpen).toBe(false);
    expect(sbx.signOffGate.canSignOff).toBe(true);
  });

  it('supports SET_SANDBOX_ENVIRONMENT across Carrier AC and Pitco SG14 with date-season sync and safe layout guards', () => {
    const engine = createSimEngine();

    // 1. Carrier AC Sandbox: season, timeOfDay, weather, layoutPreset, and calendarDateLabel sync
    engine.dispatch({
      type: 'LOAD_TICKET',
      ticket: ONBOARDING_TICKETS[0],
      mode: 'sandbox'
    });
    let snap = engine.dispatch({
      type: 'SET_SANDBOX_ENVIRONMENT',
      patch: {
        season: 'fall',
        timeOfDay: 'golden_hour',
        weather: 'breezy',
        layoutPreset: 'left_corner_alcove',
        ambientTempF: 68
      }
    }).snapshot;

    expect(snap.environment?.season).toBe('fall');
    expect(snap.environment?.timeOfDay).toBe('golden_hour');
    expect(snap.environment?.weather).toBe('breezy');
    expect(snap.environment?.layoutPreset).toBe('left_corner_alcove');
    expect(snap.environment?.ambientTempF).toBe(68);
    expect(snap.thermo.ambientTempF).toBe(68);
    expect(
      isDateLabelConsistentWithSeason(snap.environment?.calendarDateLabel, snap.environment!.season)
    ).toBe(true);

    // Kitchen-only preset on Carrier AC is safely ignored (no-op)
    snap = engine.dispatch({
      type: 'SET_SANDBOX_ENVIRONMENT',
      patch: { layoutPreset: 'tight_diner_corner' }
    }).snapshot;
    expect(snap.environment?.layoutPreset).toBe('left_corner_alcove');

    // 2. Pitco SG14 Sandbox: updates season/timeOfDay/weather/kitchen layout & safely ignores outdoor-only yard presets
    engine.dispatch({
      type: 'LOAD_TICKET',
      ticket: PITCO_SANDBOX_TICKET,
      mode: 'sandbox'
    });
    snap = engine.dispatch({
      type: 'SET_SANDBOX_ENVIRONMENT',
      patch: {
        season: 'winter',
        timeOfDay: 'dusk_night',
        weather: 'chilly',
        layoutPreset: 'tight_diner_corner',
        ambientTempF: 78
      }
    }).snapshot;
    expect(snap.environment?.season).toBe('winter');
    expect(snap.environment?.timeOfDay).toBe('dusk_night');
    expect(snap.environment?.weather).toBe('chilly');
    expect(snap.environment?.layoutPreset).toBe('tight_diner_corner');
    expect(snap.environment?.ambientTempF).toBe(78);
    expect(
      isDateLabelConsistentWithSeason(snap.environment?.calendarDateLabel, snap.environment!.season)
    ).toBe(true);

    // Outdoor-only yard preset on Pitco SG14 MUST safely no-op while applying valid season/weather/time changes
    snap = engine.dispatch({
      type: 'SET_SANDBOX_ENVIRONMENT',
      patch: {
        season: 'spring',
        timeOfDay: 'morning',
        weather: 'overcast',
        layoutPreset: 'side_yard_alley'
      }
    }).snapshot;
    expect(snap.environment?.season).toBe('spring');
    expect(snap.environment?.timeOfDay).toBe('morning');
    expect(snap.environment?.weather).toBe('overcast');
    expect(snap.environment?.layoutPreset).toBe('tight_diner_corner');
    expect(
      isDateLabelConsistentWithSeason(snap.environment?.calendarDateLabel, snap.environment!.season)
    ).toBe(true);
  });
});

describe('Pitco SG14 Physical Swap Lifecycle, Safety Guards & NFPA 54 Sign-Off Gate', () => {
  it('enforces fuel-side gas-OFF guard and wires-first guard across all 5 swappable Pitco parts', () => {
    const engine = createSimEngine();
    engine.dispatch({
      type: 'LOAD_TICKET',
      ticket: PITCO_SANDBOX_TICKET,
      mode: 'sandbox'
    });
    engine.dispatch({ type: 'TOGGLE_FRYER_DOOR', open: true });

    // 1. Fuel-side parts (thermopile, gas_valve) blocked while gas is live & knob ON, recording safety violation
    let snap = engine.dispatch({ type: 'REMOVE_MOUNTED_PART', part: 'thermopile' }).snapshot;
    expect(snap.workspace.physicalParts.thermopile.mountedState).toBe('original');
    expect(snap.statusMessages[0]).toMatch(/SAFETY BLOCK|OFF/i);
    expect(snap.safetyViolations.length).toBe(1);

    snap = engine.dispatch({ type: 'REMOVE_MOUNTED_PART', part: 'gas_valve' }).snapshot;
    expect(snap.workspace.physicalParts.gas_valve.mountedState).toBe('original');
    expect(snap.statusMessages[0]).toMatch(/SAFETY BLOCK|OFF/i);
    expect(snap.safetyViolations.length).toBe(2);

    // Shut off gas -> now wires-first guard blocks removal and lists exact remaining leads for every part
    engine.dispatch({ type: 'SET_GAS_KNOB', position: 'OFF' });
    for (const part of PITCO_SWAP_PART_KEYS) {
      expect(() => PitcoSwapPartKeySchema.parse(part)).not.toThrow();
      expect(() => SwappablePartKeySchema.parse(part)).not.toThrow();
      snap = engine.dispatch({ type: 'REMOVE_MOUNTED_PART', part }).snapshot;
      expect(snap.workspace.physicalParts[part].mountedState, `${part} blocked by seated leads`).toBe('original');
      for (const wid of PITCO_PART_WIRES[part]) {
        expect(snap.statusMessages[0], `${part} message lists ${wid}`).toContain(wid);
      }
    }
  });

  it('redirects REPLACE_FRYER_PART to staging for swappable parts while keeping pilot_orifice & clean_spades direct', () => {
    const engine = createSimEngine();
    engine.dispatch({
      type: 'LOAD_TICKET',
      ticket: {
        ...PITCO_SANDBOX_TICKET,
        ticketId: 'PITCO-DIRECT-TEST',
        activeFaultIds: ['pitco_weak_thermopile', 'pitco_clogged_pilot', 'pitco_corroded_spades']
      },
      mode: 'career'
    });
    engine.dispatch({ type: 'TOGGLE_FRYER_DOOR', open: true });
    engine.dispatch({ type: 'TOGGLE_GAS_SUPPLY', open: false });

    // REPLACE_FRYER_PART on swappable thermopile stages it (no instant teleport-replace)
    let snap = engine.dispatch({ type: 'REPLACE_FRYER_PART', part: 'thermopile' }).snapshot;
    expect(snap.workspace.physicalParts.thermopile.stagedNew).toBe(true);
    expect(snap.workspace.physicalParts.thermopile.mountedState).toBe('original');
    expect(snap.activeFaultIds).toContain('pitco_weak_thermopile');

    // Direct non-swap actions clean_spades & pilot_orifice resolve immediately
    snap = engine.dispatch({ type: 'REPLACE_FRYER_PART', part: 'clean_spades' }).snapshot;
    expect(snap.activeFaultIds).not.toContain('pitco_corroded_spades');
    snap = engine.dispatch({ type: 'REPLACE_FRYER_PART', part: 'pilot_orifice' }).snapshot;
    expect(snap.activeFaultIds).not.toContain('pitco_clogged_pilot');
  });

  it('reflects physical removal in MNA/vat, gives Wrong terminal feedback, and enforces NFPA 54 soap gate only when gas_valve disturbed', () => {
    const engine = createSimEngine();
    engine.dispatch({
      type: 'LOAD_TICKET',
      ticket: {
        ...PITCO_DISPATCH_TICKETS[2],
        ticketId: 'PITCO-VALVE-SWAP',
        activeFaultIds: ['pitco_failed_gas_valve']
      },
      mode: 'career'
    });
    engine.dispatch({ type: 'TOGGLE_FRYER_DOOR', open: true });
    engine.dispatch({ type: 'TOGGLE_GAS_SUPPLY', open: false });

    // Stage new gas valve, unplug all 4 leads, remove old valve
    engine.dispatch({ type: 'STAGE_PART', part: 'gas_valve' });
    for (const wid of PITCO_PART_WIRES.gas_valve) {
      engine.dispatch({ type: 'DETACH_WIRE', wireId: wid, hold: false });
    }
    let snap = engine.dispatch({ type: 'REMOVE_MOUNTED_PART', part: 'gas_valve' }).snapshot;
    expect(snap.workspace.physicalParts.gas_valve.mountedState).toBe('removed');
    expect(snap.fryer!.pilotLit).toBe(false);
    expect(snap.fryer!.mainBurnersFiring).toBe(false);
    expect(snap.fryer!.gasFittingsDisturbed).toBe(true);
    expect(snap.fryer!.gasLeakSoapChecked).toBe(false);
    expect(snap.signOffGate.items.some((i) => i.id === 'pitco_parts_mounted' && !i.passed)).toBe(true);

    // Soap check blocked while gas valve is still removed
    snap = engine.dispatch({ type: 'APPLY_SOAP_BUBBLES', target: 'gas_valve_union' }).snapshot;
    expect(snap.fryer!.gasLeakSoapChecked).toBe(false);

    // Install staged gas valve -> clears pitco_failed_gas_valve & keeps gasFittingsDisturbed = true
    snap = engine.dispatch({ type: 'INSTALL_STAGED_PART', part: 'gas_valve' }).snapshot;
    expect(snap.workspace.physicalParts.gas_valve.mountedState).toBe('new_installed');
    expect(snap.workspace.physicalParts.gas_valve.stagedNew).toBe(false);
    expect(snap.activeFaultIds).toEqual([]);
    expect(snap.fryer!.gasFittingsDisturbed).toBe(true);
    expect(snap.fryer!.gasLeakSoapChecked).toBe(false);

    // Wrong terminal feedback on Pitco wire
    snap = engine.dispatch({ type: 'LAND_WIRE', wireId: 'W_TP_VALVE_POS', targetNodeId: 'TH' }).snapshot;
    expect(snap.statusMessages[0]).toMatch(/^Wrong terminal:/);
    expect(snap.workspace.miswiredWireIds).toContain('W_TP_VALVE_POS');
    expect(snap.signOffGate.items.some((i) => i.id === 'pitco_wiring_intact' && !i.passed)).toBe(true);

    // Re-land all 4 gas valve wires onto their proper terminals
    engine.dispatch({ type: 'DETACH_WIRE', wireId: 'W_TP_VALVE_POS' });
    engine.dispatch({ type: 'LAND_WIRE', wireId: 'W_TP_VALVE_POS', targetNodeId: 'TP' });
    engine.dispatch({ type: 'LAND_WIRE', wireId: 'W_TP_VALVE_NEG', targetNodeId: 'TH_TP' });
    engine.dispatch({ type: 'LAND_WIRE', wireId: 'W_TP_HL1', targetNodeId: 'HL_1' });
    snap = engine.dispatch({ type: 'LAND_WIRE', wireId: 'W_TSTAT2_TH', targetNodeId: 'TH' }).snapshot;
    expect(snap.workspace.miswiredWireIds).toEqual([]);

    // Restore gas, relight pilot, turn ON, close door, stow tools -> STILL blocked by NFPA 54 soap leak check!
    engine.dispatch({ type: 'TOGGLE_GAS_SUPPLY', open: true });
    engine.dispatch({ type: 'SET_GAS_KNOB', position: 'PILOT' });
    engine.dispatch({ type: 'HOLD_PILOT_IGNITE', holdSec: 3 });
    engine.dispatch({ type: 'SET_GAS_KNOB', position: 'ON' });
    engine.dispatch({ type: 'TOGGLE_FRYER_DOOR', open: false });
    snap = engine.dispatch({ type: 'STOW_TOOL' }).snapshot;

    expect(snap.fryer!.mainBurnersFiring).toBe(true);
    expect(snap.fryer!.manifoldPressureInWc).toBe(PITCO_DIAGNOSTIC_THRESHOLDS.ngManifoldInWc);
    expect(snap.signOffGate.canSignOff).toBe(false);
    expect(snap.signOffGate.items.some((i) => i.id === 'pitco_soap_leak_check' && !i.passed)).toBe(true);

    // Run NFPA 54 soap-bubble leak check -> clears gate cleanly!
    snap = engine.dispatch({ type: 'APPLY_SOAP_BUBBLES', target: 'gas_valve_union' }).snapshot;
    expect(snap.fryer!.gasLeakSoapChecked).toBe(true);
    expect(snap.signOffGate.items.some((i) => i.id === 'pitco_soap_leak_check' && i.passed)).toBe(true);
    expect(snap.signOffGate.canSignOff).toBe(true);

    const inv = engine.dispatch({ type: 'SUBMIT_DIAGNOSIS', difficulty: 'apprentice' });
    expect(inv.invoice?.integrityBlocked).toBe(false);
    expect(inv.invoice?.totalPayoutUsd).toBeGreaterThan(0);
  });

  it('isolates Carrier and Pitco physicalParts and part-swap commands across appliances', () => {
    const engine = createSimEngine();

    // Carrier rejects Pitco swap parts
    engine.dispatch({ type: 'LOAD_TICKET', ticket: ONBOARDING_TICKETS[0], mode: 'career' });
    let snap = engine.dispatch({ type: 'STAGE_PART', part: 'thermopile' }).snapshot;
    expect(snap.workspace.physicalParts.thermopile.stagedNew).toBe(false);
    expect(snap.statusMessages[0]).toContain('Pitco SG14');

    // Pitco rejects Carrier swap parts
    engine.dispatch({ type: 'LOAD_TICKET', ticket: PITCO_SANDBOX_TICKET, mode: 'sandbox' });
    snap = engine.dispatch({ type: 'STAGE_PART', part: 'cap_dual' }).snapshot;
    expect(snap.workspace.physicalParts.cap_dual.stagedNew).toBe(false);
    expect(snap.statusMessages[0]).toContain('Carrier AC');

    // Remove hi_limit on Pitco -> opens hi-limit in MNA; then switching to Carrier resets all physicalParts cleanly
    engine.dispatch({ type: 'TOGGLE_FRYER_DOOR', open: true });
    engine.dispatch({ type: 'DETACH_WIRE', wireId: 'W_TP_HL1', hold: false });
    engine.dispatch({ type: 'DETACH_WIRE', wireId: 'W_HL2_DRAIN1', hold: false });
    snap = engine.dispatch({ type: 'REMOVE_MOUNTED_PART', part: 'hi_limit' }).snapshot;
    expect(snap.workspace.physicalParts.hi_limit.mountedState).toBe('removed');
    expect(snap.fryer!.hiLimitClosed).toBe(false);
    expect(snap.fryer!.mainBurnersFiring).toBe(false);

    const carrierSnap = engine.dispatch({
      type: 'LOAD_TICKET',
      ticket: ONBOARDING_TICKETS[0],
      mode: 'career'
    }).snapshot;
    expect(carrierSnap.workspace.physicalParts.hi_limit.mountedState).toBe('original');
    expect(carrierSnap.workspace.physicalParts.cap_dual.mountedState).toBe('original');
  });

  it('completes FRY-03 end-to-end with Before Photo and full physical swap of operating_tstat & thermopile', () => {
    const fry03 = FRYER_ONBOARDING_TICKETS[2];
    expect(fry03.ticketId).toBe('FRY-03');
    const stepKeys = fry03.onboardingSteps!.map((st) => st.checkKey);
    expect(stepKeys).toEqual([
      'fry_door_opened',
      'fry_probed_loaded_mv',
      'wiring_photo_snapped',
      'fry_gas_off',
      'fry_fault_repaired',
      'fry_returned_to_service'
    ]);

    const engine = createSimEngine();
    engine.dispatch({ type: 'LOAD_TICKET', ticket: fry03, mode: 'career' });
    engine.dispatch({ type: 'TOGGLE_FRYER_DOOR', open: true });
    engine.dispatch({ type: 'SET_METER_MODE', mode: 'VDC_2000MV' });
    engine.dispatch({ type: 'SET_METER_PROBES', redNode: 'TP', blackNode: 'TH_TP' });
    engine.dispatch({ type: 'MARK_PHOTO_TAKEN' });
    engine.dispatch({ type: 'TOGGLE_GAS_SUPPLY', open: false });

    // Swap operating_tstat physically
    engine.dispatch({ type: 'STAGE_PART', part: 'operating_tstat' });
    for (const wid of PITCO_PART_WIRES.operating_tstat) {
      engine.dispatch({ type: 'DETACH_WIRE', wireId: wid, hold: false });
    }
    engine.dispatch({ type: 'REMOVE_MOUNTED_PART', part: 'operating_tstat' });
    engine.dispatch({ type: 'INSTALL_STAGED_PART', part: 'operating_tstat' });
    for (const wid of PITCO_PART_WIRES.operating_tstat) {
      const spec = PITCO_WIRE_ENDPOINT_SPECS[wid];
      engine.dispatch({ type: 'LAND_WIRE', wireId: wid, targetNodeId: spec.toDefault });
    }

    // Swap thermopile physically
    engine.dispatch({ type: 'STAGE_PART', part: 'thermopile' });
    for (const wid of PITCO_PART_WIRES.thermopile) {
      engine.dispatch({ type: 'DETACH_WIRE', wireId: wid, hold: false });
    }
    engine.dispatch({ type: 'REMOVE_MOUNTED_PART', part: 'thermopile' });
    let midSnap = engine.getSnapshot();
    expect(midSnap.fryer!.thermopileOpenCircuitMv).toBe(0);
    engine.dispatch({ type: 'INSTALL_STAGED_PART', part: 'thermopile' });
    engine.dispatch({ type: 'LAND_WIRE', wireId: 'W_TP_VALVE_POS', targetNodeId: 'TP' });
    engine.dispatch({ type: 'LAND_WIRE', wireId: 'W_TP_VALVE_NEG', targetNodeId: 'TH_TP' });

    // Return to service
    engine.dispatch({ type: 'TOGGLE_GAS_SUPPLY', open: true });
    engine.dispatch({ type: 'SET_GAS_KNOB', position: 'PILOT' });
    engine.dispatch({ type: 'HOLD_PILOT_IGNITE', holdSec: 3 });
    engine.dispatch({ type: 'SET_GAS_KNOB', position: 'ON' });
    engine.dispatch({ type: 'TOGGLE_FRYER_DOOR', open: false });
    engine.dispatch({ type: 'STOW_TOOL' });
    const doneSnap = engine.dispatch({ type: 'TOGGLE_BAG_OPEN', open: false }).snapshot;

    expect(doneSnap.completedOnboardingSteps).toEqual(expect.arrayContaining(stepKeys));
    expect(doneSnap.signOffGate.canSignOff).toBe(true);
    const submitRes = engine.dispatch({ type: 'SUBMIT_DIAGNOSIS', difficulty: 'apprentice' });
    expect(submitRes.invoice?.integrityBlocked).toBe(false);
    expect(submitRes.invoice?.totalPayoutUsd).toBeGreaterThan(0);
  });

  it('runs Walk-In Cooler WIC-01..03, refrigerant switch, live shock strike, physical swap & Sign-Off Gate', () => {
    const engine = createSimEngine();

    // Load WIC-01 (solenoid open coil)
    const s1 = engine.dispatch({ type: 'LOAD_TICKET', ticket: WALKIN_ONBOARDING_TICKETS[0], mode: 'career' }).snapshot;
    expect(s1.walkin).toBeDefined();
    expect(s1.refrigerant).toBe('R-404A');
    expect(s1.signOffGate.canSignOff).toBe(false);

    // Reject Carrier-only / Pitco-only commands safely
    const beforeFaults = s1.activeFaultIds.length;
    const blocked = engine.dispatch({ type: 'TOGGLE_FRYER_DOOR', open: true }).snapshot;
    expect(blocked.activeFaultIds.length).toBe(beforeFaults);

    // Live 240V removal triggers safety strike
    const shockSnap = engine.dispatch({ type: 'REMOVE_MOUNTED_PART', part: 'solenoid_valve' }).snapshot;
    expect(shockSnap.safetyStrikes).toBe(1);
    expect(shockSnap.workspace.physicalParts.solenoid_valve.mountedState).toBe('original');

    // Proper workflow: bag -> schematic -> probe SOL_1/SOL_2 -> LOTO -> photo -> swap solenoid -> RTS
    engine.dispatch({ type: 'PLACE_BAG' });
    engine.dispatch({ type: 'MARK_SCHEMATIC_OPENED' });
    engine.dispatch({ type: 'SET_METER_MODE', mode: 'VAC_600' });
    engine.dispatch({ type: 'SET_METER_PROBES', redNode: 'SOL_1', blackNode: 'SOL_2' });
    engine.dispatch({ type: 'TOGGLE_DISCONNECT', closed: false });
    engine.dispatch({ type: 'TOGGLE_LOTO', installed: true });
    engine.dispatch({ type: 'MARK_PHOTO_TAKEN' });
    engine.dispatch({ type: 'STAGE_PART', part: 'solenoid_valve' });
    engine.dispatch({ type: 'REMOVE_MOUNTED_PART', part: 'solenoid_valve' });
    engine.dispatch({ type: 'INSTALL_STAGED_PART', part: 'solenoid_valve' });
    engine.dispatch({ type: 'TOGGLE_LOTO', installed: false });
    engine.dispatch({ type: 'TOGGLE_DISCONNECT', closed: true });
    engine.dispatch({ type: 'STOW_TOOL' });
    const wicDone = engine.getSnapshot();
    expect(wicDone.activeFaultIds).toEqual([]);
    expect(wicDone.signOffGate.canSignOff).toBe(true);

    // WIC-03 R-448A at 5,280 ft Denver elevation
    const wic3 = engine.dispatch({ type: 'LOAD_TICKET', ticket: WALKIN_ONBOARDING_TICKETS[2], mode: 'career' }).snapshot;
    expect(wic3.refrigerant).toBe('R-448A');
    expect(wic3.thermo.elevationFt).toBe(5280);
    engine.dispatch({ type: 'MANIFOLD_CONNECT', side: 'suction', connected: true });
    engine.dispatch({ type: 'MANIFOLD_CONNECT', side: 'liquid', connected: true });
    engine.dispatch({ type: 'CLEAN_WALKIN_CONDENSER' });
    engine.dispatch({ type: 'ADD_REFRIGERANT', oz: 48, asLiquid: true });
    const wic3Done = engine.getSnapshot();
    expect(wic3Done.activeFaultIds).toEqual([]);

    // Sandbox multi-refrigerant switching + ladder access & decoy wrong-unit guard
    engine.dispatch({ type: 'LOAD_TICKET', ticket: WALKIN_SANDBOX_TICKET, mode: 'sandbox' });
    const s449 = engine.dispatch({ type: 'SET_REFRIGERANT', refrigerant: 'R-449A' }).snapshot;
    expect(s449.refrigerant).toBe('R-449A');
    expect(s449.walkin?.lpcCutOutPsig).toBe(22);
    expect(s449.walkin?.ladderState).toBe('on_van');
    expect(s449.walkin?.roofReached).toBe(false);

    // Cannot climb before grabbing & placing van extension ladder
    const blockedClimb = engine.dispatch({ type: 'CLIMB_TO_ROOF', onRoof: true }).snapshot;
    expect(blockedClimb.walkin?.roofReached).toBe(false);

    // Grab -> place -> climb unlocks roofReached
    const carrying = engine.dispatch({ type: 'GRAB_EXTENSION_LADDER' }).snapshot;
    expect(carrying.walkin?.ladderState).toBe('carrying');
    const deployed = engine.dispatch({ type: 'PLACE_EXTENSION_LADDER' }).snapshot;
    expect(deployed.walkin?.ladderState).toBe('deployed');
    const onRoof = engine.dispatch({ type: 'CLIMB_TO_ROOF', onRoof: true }).snapshot;
    expect(onRoof.walkin?.roofReached).toBe(true);

    // Decoy probe & swap guard give realistic feedback without soft-lock
    const decoyProbe = engine.dispatch({ type: 'INSPECT_DECOY_UNIT', unitId: 'Trane Odyssey (RTU-1)', action: 'probe' }).snapshot;
    expect(decoyProbe.walkin?.decoyWarningMsg).toContain('RTU-1');
    const decoySwap = engine.dispatch({ type: 'INSPECT_DECOY_UNIT', unitId: 'Trane Odyssey (RTU-1)', action: 'swap' }).snapshot;
    expect(decoySwap.walkin?.decoyWarningMsg).toContain('Wrong unit!');

    const s134 = engine.dispatch({ type: 'SET_REFRIGERANT', refrigerant: 'R-134a' }).snapshot;
    expect(s134.refrigerant).toBe('R-134a');
    expect(s134.walkin?.lpcCutOutPsig).toBe(14);

    // Regression: restricted filter-drier is repairable via REPLACE_WALKIN_DRIER
    engine.dispatch({ type: 'TOGGLE_FAULT', faultId: 'wic_drier_restricted', enabled: true });
    engine.dispatch({ type: 'STEP_SIM', dtMs: 4000 });
    expect(engine.getSnapshot().activeFaultIds).toContain('wic_drier_restricted');
    engine.dispatch({ type: 'REPLACE_WALKIN_DRIER' });
    const afterDrier = engine.getSnapshot();
    expect(afterDrier.activeFaultIds).not.toContain('wic_drier_restricted');
    expect(afterDrier.thermo.drierDeltaTF ?? 99).toBeLessThan(1);
  });
});
