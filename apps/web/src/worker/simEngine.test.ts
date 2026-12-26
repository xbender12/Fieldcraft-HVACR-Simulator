import { describe, expect, it } from 'vitest';
import {
  APPLIANCE_PLUGIN_REGISTRY,
  FRYER_ONBOARDING_TICKETS,
  getAppliancePlugin,
  ONBOARDING_TICKETS,
  PITCO_DISPATCH_TICKETS
} from '@hvac/catalog';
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
