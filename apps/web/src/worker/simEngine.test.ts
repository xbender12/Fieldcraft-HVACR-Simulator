import { describe, expect, it } from 'vitest';
import {
  APPLIANCE_PLUGIN_REGISTRY,
  FRYER_ONBOARDING_TICKETS,
  getAppliancePlugin,
  MISTAKE_LAB_TICKETS,
  ONBOARDING_TICKETS,
  PITCO_DISPATCH_TICKETS,
  PITCO_SANDBOX_TICKET
} from '@hvac/catalog';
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

    // Resolve weak thermopile cleanly on Pitco without touching any Carrier screws/LOTO
    engine.dispatch({ type: 'TOGGLE_FRYER_DOOR', open: true });
    engine.dispatch({ type: 'TOGGLE_GAS_SUPPLY', open: false });
    engine.dispatch({ type: 'REPLACE_FRYER_PART', part: 'thermopile' });
    engine.dispatch({ type: 'TOGGLE_GAS_SUPPLY', open: true });
    engine.dispatch({ type: 'SET_GAS_KNOB', position: 'PILOT' });
    engine.dispatch({ type: 'HOLD_PILOT_IGNITE', holdSec: 5 });
    engine.dispatch({ type: 'SET_GAS_KNOB', position: 'ON' });
    engine.dispatch({ type: 'TOGGLE_FRYER_DOOR', open: false });
    const pitcoReady = engine.dispatch({ type: 'STOW_TOOL' }).snapshot;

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
