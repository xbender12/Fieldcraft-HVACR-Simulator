import { describe, expect, it } from 'vitest';
import { getApplianceKind, JobTicket, PITCO_DIAGNOSTIC_THRESHOLDS, SimSnapshot } from '@hvac/schema';
import {
  CARRIER_24SCA536_DEF,
  FRYER_ONBOARDING_TICKETS,
  MISTAKE_LAB_TICKETS,
  ONBOARDING_TICKETS,
  PITCO_SG14_DEF,
  PITCO_SG14_FAULTS,
  SPLIT_AC_FAULTS
} from '@hvac/catalog';
import { PITCO_WIRE_ENDPOINT_SPECS } from '@hvac/sim-electrical';
import { createSimEngine } from '../../worker/simEngine.js';
import { getTermsForStep, TRADE_GLOSSARY } from '../glossary.js';
import {
  classifyHighlightKind,
  formatGuidedHoverTooltip,
  getActiveObjective,
  getMicroTargetLabel,
  getTabletTutorialTarget,
  getWireEndpointSpec,
  getWireTargetCue,
  METER_MODE_LABELS,
  PITCO_SWAP_PART_META,
  resolveTargetCamPreset,
  TabletTargetAction,
  TabletTargetTab
} from '../tutorialGuidance.js';

const VALID_HIGHLIGHT_KINDS = new Set(['none', 'macro', 'micro']);
const VALID_TABLET_TABS = new Set<TabletTargetTab>([
  'workorder',
  'parts',
  'photos',
  'ptchart',
  'pocket',
  'dispatch',
  'shop'
]);
const VALID_TABLET_ACTIONS = new Set<TabletTargetAction>([
  'swap_fuse_3a',
  'replace_schrader_core',
  'swap_contactor',
  'swap_cap_dual',
  'replace_filter_drier',
  'clean_condenser',
  'reset_hps',
  'tighten_spades',
  'cool_comp_ol',
  'toggle_disc',
  'toggle_loto',
  'clean_spades',
  'replace_thermopile',
  'replace_operating_tstat',
  'replace_pilot_orifice',
  'replace_drain_switch',
  'replace_gas_valve',
  'reset_hi_limit',
  'toggle_gas_supply',
  'toggle_fryer_door',
  'sign_off'
]);

const ALL_TUTORIAL_AND_LAB_TICKETS: JobTicket[] = [
  ...ONBOARDING_TICKETS,
  ...FRYER_ONBOARDING_TICKETS,
  ...MISTAKE_LAB_TICKETS
];

function makeInitialSnap(ticket: JobTicket): SimSnapshot {
  const engine = createSimEngine();
  return engine.dispatch({
    type: 'LOAD_TICKET',
    ticket,
    mode: 'career'
  }).snapshot;
}

describe('tutorialGuidance & glossary coverage across OB-01..04, FRY-01..03, LAB-01..04', () => {
  it('locks all 7 tutorials and 4 mistake labs to tutorial_fixed environments with unique step keys', () => {
    expect(ONBOARDING_TICKETS.map((t) => t.ticketId)).toEqual(['OB-01', 'OB-02', 'OB-03', 'OB-04']);
    expect(FRYER_ONBOARDING_TICKETS.map((t) => t.ticketId)).toEqual(['FRY-01', 'FRY-02', 'FRY-03']);
    expect(MISTAKE_LAB_TICKETS.map((t) => t.ticketId)).toEqual(['LAB-01', 'LAB-02', 'LAB-03', 'LAB-04']);

    for (const ticket of ALL_TUTORIAL_AND_LAB_TICKETS) {
      expect(ticket.isOnboarding, ticket.ticketId).toBe(true);
      expect(ticket.environment?.seedSource, ticket.ticketId).toBe('tutorial_fixed');
      expect(ticket.environment?.seed.trim().length, ticket.ticketId).toBeGreaterThan(0);

      const steps = ticket.onboardingSteps ?? [];
      expect(steps.length, ticket.ticketId).toBeGreaterThan(0);
      const seenKeys = new Set<string>();
      for (const st of steps) {
        expect(st.id.trim().length, `${ticket.ticketId} step id`).toBeGreaterThan(0);
        expect(st.instruction.trim().length, `${ticket.ticketId}:${st.checkKey} instruction`).toBeGreaterThan(0);
        expect(st.checkKey.trim().length, `${ticket.ticketId} checkKey`).toBeGreaterThan(0);
        expect(st.why?.trim().length ?? 0, `${ticket.ticketId}:${st.checkKey} why`).toBeGreaterThan(0);
        expect(seenKeys.has(st.checkKey), `duplicate checkKey ${st.checkKey} in ${ticket.ticketId}`).toBe(false);
        seenKeys.add(st.checkKey);
      }
    }
  });

  it('produces valid objectives, highlight kinds, cam presets, tablet targets, and glossary entries for every step', () => {
    const carrierPresets = new Set(Object.keys(CARRIER_24SCA536_DEF.cameraPresets));
    const pitcoPresets = new Set(Object.keys(PITCO_SG14_DEF.cameraPresets));

    for (const ticket of ALL_TUTORIAL_AND_LAB_TICKETS) {
      const baseSnap = makeInitialSnap(ticket);
      const isPitco = getApplianceKind(baseSnap.applianceId) === 'pitco_sg14';
      const validPresets = isPitco ? pitcoPresets : carrierPresets;
      const steps = ticket.onboardingSteps ?? [];

      for (let idx = 0; idx < steps.length; idx++) {
        const completed = steps.slice(0, idx).map((s) => s.checkKey);
        const snap: SimSnapshot = {
          ...baseSnap,
          completedOnboardingSteps: completed
        };

        const obj = getActiveObjective(snap, 'red');
        expect(obj, `${ticket.ticketId} step ${idx} (${steps[idx].checkKey})`).not.toBeNull();
        expect(obj!.stepIndex).toBe(idx);
        expect(obj!.totalSteps).toBe(steps.length);
        expect(obj!.checkKey).toBe(steps[idx].checkKey);
        expect(obj!.instruction.trim().length).toBeGreaterThan(0);

        expect(VALID_HIGHLIGHT_KINDS.has(obj!.highlightKind)).toBe(true);
        if (obj!.highlightKind === 'none') {
          expect(obj!.highlightTargetId).toBeNull();
          expect(obj!.highlightTargetIds).toEqual([]);
        } else {
          expect(typeof obj!.highlightTargetId).toBe('string');
          expect(obj!.highlightTargetId!.length).toBeGreaterThan(0);
          expect(obj!.highlightTargetIds.length).toBeGreaterThan(0);
          expect(classifyHighlightKind(obj!.highlightTargetId)).toBe(obj!.highlightKind);
        }

        if (obj!.targetCamPreset !== null) {
          expect(
            validPresets.has(obj!.targetCamPreset),
            `${ticket.ticketId}:${obj!.checkKey} invalid camPreset "${obj!.targetCamPreset}" for ${baseSnap.applianceId}`
          ).toBe(true);
        }

        if (obj!.recommendedMeterMode !== null) {
          expect(Object.prototype.hasOwnProperty.call(METER_MODE_LABELS, obj!.recommendedMeterMode)).toBe(true);
        }

        const tabletTarget = getTabletTutorialTarget(snap);
        if (tabletTarget !== null) {
          expect(VALID_TABLET_TABS.has(tabletTarget.tab), `${ticket.ticketId}:${obj!.checkKey} invalid tab`).toBe(true);
          expect(VALID_TABLET_ACTIONS.has(tabletTarget.action), `${ticket.ticketId}:${obj!.checkKey} invalid action`).toBe(true);
          expect(tabletTarget.label.trim().length).toBeGreaterThan(0);
        }

        const terms = getTermsForStep(obj!.checkKey, isPitco);
        expect(terms.length, `${ticket.ticketId}:${obj!.checkKey} should have glossary terms`).toBeGreaterThan(0);
        for (const term of terms) {
          expect(
            Object.prototype.hasOwnProperty.call(TRADE_GLOSSARY, term),
            `missing TRADE_GLOSSARY entry for "${term}" (${ticket.ticketId}:${obj!.checkKey})`
          ).toBe(true);
        }
        if (isPitco) {
          expect(terms).not.toContain('A2L / R-454B');
          expect(terms).not.toContain('Superheat');
          expect(terms).not.toContain('Subcooling');
        }
      }

      // All steps completed -> no dead-end objective, sign_off ready when stowed
      const doneSnap: SimSnapshot = {
        ...baseSnap,
        completedOnboardingSteps: steps.map((s) => s.checkKey)
      };
      expect(getActiveObjective(doneSnap, 'red'), `${ticket.ticketId} completed`).toBeNull();
      const signOffTarget = getTabletTutorialTarget(doneSnap);
      expect(signOffTarget).toEqual({
        tab: 'workorder',
        action: 'sign_off',
        label: 'Sign Off Work Order'
      });
    }
  });

  it('resolves Pitco gas_valve camera preset and micro-label cleanly', () => {
    expect(resolveTargetCamPreset('gas_valve')).toBe('gas_valve');
    expect(getMicroTargetLabel('gas_valve', null)).toBe('Gas Valve — Press [L]');

    const fry2Base = makeInitialSnap(FRYER_ONBOARDING_TICKETS[1]);
    const fry2DoorOpen: SimSnapshot = {
      ...fry2Base,
      completedOnboardingSteps: ['fry_door_opened'],
      fryer: fry2Base.fryer ? { ...fry2Base.fryer, doorOpen: true } : undefined
    };
    const obj = getActiveObjective(fry2DoorOpen, 'red');
    expect(obj?.checkKey).toBe('schematic_opened');
    expect(obj?.highlightTargetId).toBe('gas_valve');
    expect(obj?.targetCamPreset).toBe('gas_valve');
    expect(PITCO_SG14_DEF.cameraPresets.gas_valve).toBeDefined();
  });

  it('guides OB-02 3A fuse swap through Pull -> Grab New Fuse -> Glowing Ghost Socket', () => {
    expect(resolveTargetCamPreset('fuse_ghost_socket')).toBe('electrical');
    expect(getMicroTargetLabel('fuse_3a_atc', null)).toBe('Click to pull blown 3A fuse');
    expect(getMicroTargetLabel('fuse_ghost_socket', null)).toBe('3A Fuse Socket — Drag or Click to Snap In');

    const ob2 = makeInitialSnap(ONBOARDING_TICKETS[1]);
    const baseDone = ['elec_panel_removed', 'schematic_opened', 'probed_coil'];

    // Step 1: pull blown 3A fuse
    const step1: SimSnapshot = {
      ...ob2,
      completedOnboardingSteps: baseDone,
      workspace: {
        ...ob2.workspace,
        bagPlaced: true,
        elecPanelRemoved: true,
        physicalParts: {
          ...ob2.workspace.physicalParts,
          fuse_3a: { ...ob2.workspace.physicalParts.fuse_3a, mountedState: 'original', stagedNew: false }
        }
      }
    };
    const obj1 = getActiveObjective(step1, 'red');
    expect(obj1?.highlightTargetId).toBe('fuse_3a_atc');
    expect(obj1?.microLabel).toBe('Click to pull blown 3A fuse');

    // Step 2: blown fuse removed -> order new 3A fuse from Van Parts
    const step2: SimSnapshot = {
      ...step1,
      workspace: {
        ...step1.workspace,
        physicalParts: {
          ...step1.workspace.physicalParts,
          fuse_3a: { ...step1.workspace.physicalParts.fuse_3a, mountedState: 'removed', stagedNew: false }
        }
      }
    };
    const obj2 = getActiveObjective(step2, 'red');
    expect(obj2?.highlightTargetId).toBe('tablet');
    expect(getTabletTutorialTarget(step2)).toEqual({
      tab: 'parts',
      action: 'swap_fuse_3a',
      label: 'Grab New 3A ATC Fuse'
    });

    // Step 3a: new fuse in New Part Box beside bag -> highlights new_part_fuse_3a (drag or click!)
    const step3: SimSnapshot = {
      ...step1,
      workspace: {
        ...step1.workspace,
        physicalParts: {
          ...step1.workspace.physicalParts,
          fuse_3a: { ...step1.workspace.physicalParts.fuse_3a, mountedState: 'removed', stagedNew: true }
        }
      }
    };
    const obj3a = getActiveObjective(step3, 'red', null);
    expect(obj3a?.highlightTargetId).toBe('new_part_fuse_3a');
    expect(obj3a?.targetCamPreset).toBe('bag');
    expect(obj3a?.substepCallout).toContain('Drag the new 3A fuse');

    // Step 3b: new fuse selected -> highlights pulsing green ghost socket to snap in
    const obj3b = getActiveObjective(step3, 'red', 'fuse_3a');
    expect(obj3b?.highlightTargetId).toBe('fuse_ghost_socket');
    expect(obj3b?.microLabel).toBe('3A fuse Ghost Socket — Click to Snap In');
    expect(obj3b?.targetCamPreset).toBe('electrical');
    expect(obj3b?.substepCallout).toContain('glowing green Ghost Socket');
  });

  it('guides OB-03 verify_dead_0v -> mandatory cap_discharged (C↔HERM then C↔FAN) before wire pull & cap_swapped', () => {
    const ob3 = makeInitialSnap(ONBOARDING_TICKETS[2]);
    expect(ob3.ticket.onboardingSteps?.map((s) => s.checkKey)).toEqual([
      'elec_panel_removed',
      'probed_l1_t1',
      'wiring_photo_snapped',
      'verify_dead_0v',
      'cap_discharged',
      'tested_cap',
      'cap_swapped',
      'contactor_swapped',
      'faults_cleared'
    ]);

    // Step 4: verify 0V dead after LOTO
    const deadStep: SimSnapshot = {
      ...ob3,
      completedOnboardingSteps: ['elec_panel_removed', 'probed_l1_t1', 'wiring_photo_snapped'],
      workspace: { ...ob3.workspace, bagPlaced: true, elecPanelRemoved: true, disconnectDoorOpen: true },
      electrical: { ...ob3.electrical, disconnectClosed: false, lotoInstalled: true }
    };
    const deadObj = getActiveObjective(deadStep, 'red');
    expect(deadObj?.checkKey).toBe('verify_dead_0v');
    expect(deadObj?.substepCallout).toContain('0V dead');

    // Step 5a: mandatory cap discharge — prompts Driver [1] first, then C↔HERM, then C↔FAN
    const dischNeedTool: SimSnapshot = {
      ...deadStep,
      completedOnboardingSteps: [...deadStep.completedOnboardingSteps, 'verify_dead_0v'],
      electrical: { ...deadStep.electrical, verifiedPowerOff0v: true, capStoredVolts: 310 }
    };
    const d1 = getActiveObjective(dischNeedTool, 'red');
    expect(d1?.checkKey).toBe('cap_discharged');
    expect(d1?.requiredDockTool).toBe('driver');
    expect(d1?.highlightTargetIds).toEqual(['CAP_C', 'CAP_HERM']);

    const dischHerm: SimSnapshot = {
      ...dischNeedTool,
      workspace: { ...dischNeedTool.workspace, activeToolId: 'driver_manual_5_16' }
    };
    expect(getActiveObjective(dischHerm, 'red')?.microLabel).toContain('C ↔ HERM');

    const dischFan: SimSnapshot = {
      ...dischHerm,
      electrical: {
        ...dischHerm.electrical,
        capDischargeLegs: { hermDischarged: true, fanDischarged: false },
        capStoredVolts: 140
      }
    };
    expect(getActiveObjective(dischFan, 'red')?.highlightTargetIds).toEqual(['CAP_C', 'CAP_FAN']);
    expect(getActiveObjective(dischFan, 'red')?.microLabel).toContain('C ↔ FAN');

    // After discharge -> cap_swapped guides Wires -> Screws -> Pull -> Order -> Bag Box -> Ghost Socket -> Reconnect
    const capDone = ['elec_panel_removed', 'probed_l1_t1', 'wiring_photo_snapped', 'verify_dead_0v', 'cap_discharged', 'tested_cap'];

    // 1. Cap swap starts by unplugging remaining attached cap wire terminals
    const capStep1: SimSnapshot = {
      ...ob3,
      completedOnboardingSteps: capDone,
      workspace: { ...ob3.workspace, bagPlaced: true, elecPanelRemoved: true }
    };
    const c1 = getActiveObjective(capStep1, 'red');
    expect(c1?.checkKey).toBe('cap_swapped');
    expect(c1?.highlightTargetIds.length).toBeGreaterThanOrEqual(2);
    expect(c1?.microLabel).toContain('Unplug 45/5 µF cap wires');

    // 2. Wires detached -> highlights CAP_STRAP_1 mounting screw
    const detachedCapWires = { ...capStep1.electrical.wires };
    for (const wid of ['W_T1_CAPC', 'W_CAPC_FANR', 'W_HERM_COMPS', 'W_FAN_FANS']) {
      detachedCapWires[wid] = { ...detachedCapWires[wid], status: 'detached', toNodeId: null };
    }
    const capStep2: SimSnapshot = {
      ...capStep1,
      electrical: { ...capStep1.electrical, wires: detachedCapWires }
    };
    expect(getActiveObjective(capStep2, 'red')?.highlightTargetIds).toEqual(['CAP_STRAP_1']);

    // 3. Screw removed -> pull old cap
    const capStep3: SimSnapshot = {
      ...capStep2,
      workspace: {
        ...capStep2.workspace,
        physicalParts: {
          ...capStep2.workspace.physicalParts,
          cap_dual: { ...capStep2.workspace.physicalParts.cap_dual, mountingScrewsRemoved: ['CAP_STRAP_1'] }
        }
      }
    };
    expect(getActiveObjective(capStep3, 'red')?.highlightTargetId).toBe('cap_dual_45_5');

    // 4. Old cap removed & new cap staged in New Part Box -> highlights new_part_cap_dual, then cap_ghost_socket when selected
    const capStep4: SimSnapshot = {
      ...capStep3,
      workspace: {
        ...capStep3.workspace,
        physicalParts: {
          ...capStep3.workspace.physicalParts,
          cap_dual: {
            ...capStep3.workspace.physicalParts.cap_dual,
            mountedState: 'removed',
            stagedNew: true
          }
        }
      }
    };
    expect(getActiveObjective(capStep4, 'red', null)?.highlightTargetId).toBe('new_part_cap_dual');
    expect(getActiveObjective(capStep4, 'red', 'cap_dual')?.highlightTargetId).toBe('cap_ghost_socket');

    // 5. New cap installed -> fasten strap screw, then reconnect wires
    const capStep5: SimSnapshot = {
      ...capStep4,
      workspace: {
        ...capStep4.workspace,
        physicalParts: {
          ...capStep4.workspace.physicalParts,
          cap_dual: {
            ...capStep4.workspace.physicalParts.cap_dual,
            mountedState: 'new_installed',
            stagedNew: false,
            mountingScrewsRemoved: ['CAP_STRAP_1']
          }
        }
      }
    };
    expect(getActiveObjective(capStep5, 'red')?.highlightTargetIds).toEqual(['CAP_STRAP_1']);

    const capStep6: SimSnapshot = {
      ...capStep5,
      workspace: {
        ...capStep5.workspace,
        physicalParts: {
          ...capStep5.workspace.physicalParts,
          cap_dual: { ...capStep5.workspace.physicalParts.cap_dual, mountingScrewsRemoved: [] }
        }
      }
    };
    const c6Obj = getActiveObjective(capStep6, 'red');
    expect(c6Obj?.microLabel).toContain('Reconnect 45/5 µF cap wires (4 left)');
    expect(c6Obj?.substepCallout).toContain('4 wire(s) left');
    expect(c6Obj?.substepCallout).toContain('C takes Red + Black');

    // Miswired cap (HERM swapped onto FAN, zero detached) must NOT mark final checklist item done
    // and must emit an explicit Wrong terminal warning naming the wire color & target!
    const miswiredWires = { ...capStep6.electrical.wires };
    miswiredWires.W_HERM_COMPS = { ...miswiredWires.W_HERM_COMPS, status: 'seated', toNodeId: 'CAP_FAN' };
    miswiredWires.W_FAN_FANS = { ...miswiredWires.W_FAN_FANS, status: 'seated', toNodeId: 'CAP_HERM' };
    const capMiswired: SimSnapshot = {
      ...capStep6,
      electrical: { ...capStep6.electrical, wires: miswiredWires }
    };
    const misObj = getActiveObjective(capMiswired, 'red');
    const lastCapItem = misObj?.microSteps[misObj.microSteps.length - 1];
    expect(lastCapItem?.label).toContain('Fasten strap screw');
    expect(lastCapItem?.done).toBe(false);
    expect(misObj?.wrongModeWarning).toContain('Wrong terminal: Yellow (HERM) wire is on FAN');
    expect(misObj?.microLabel).toContain('Wrong terminal');

    // 6. Contactor step resolves wires -> mount screws -> old contactor -> new box -> ghost socket
    const conStep1: SimSnapshot = {
      ...ob3,
      completedOnboardingSteps: [...capDone, 'cap_swapped'],
      workspace: { ...ob3.workspace, bagPlaced: true, elecPanelRemoved: true }
    };
    expect(getActiveObjective(conStep1, 'red')?.checkKey).toBe('contactor_swapped');
    expect(getActiveObjective(conStep1, 'red')?.microLabel).toContain('Unplug C25 contactor wires');

    // 7. New contactor installed with ONLY W_COIL_C detached MUST highlight COIL_B (NEVER SEC_C!)
    const coilOnlyDetached = { ...ob3.electrical.wires };
    coilOnlyDetached.W_COIL_C = { ...coilOnlyDetached.W_COIL_C, status: 'detached', fromNodeId: 'SEC_C', toNodeId: null };
    const conCoilStep: SimSnapshot = {
      ...conStep1,
      electrical: { ...conStep1.electrical, wires: coilOnlyDetached },
      workspace: {
        ...conStep1.workspace,
        physicalParts: {
          ...conStep1.workspace.physicalParts,
          contactor: {
            ...conStep1.workspace.physicalParts.contactor,
            mountedState: 'new_installed',
            stagedNew: false,
            mountingScrewsRemoved: []
          }
        }
      }
    };
    const coilObj = getActiveObjective(conCoilStep, 'red');
    expect(coilObj?.highlightTargetId).toBe('COIL_B');
    expect(coilObj?.highlightTargetIds).toEqual(['COIL_B']);
    expect(coilObj?.substepCallout).toContain('COIL B');
    expect(coilObj?.substepCallout).not.toContain('SEC_C');
  });

  it('maps every Carrier AC and Pitco SG14 fault ID to a valid Tablet Parts target', () => {
    const carrierBase = makeInitialSnap(ONBOARDING_TICKETS[1]);
    const cleanParts = Object.fromEntries(
      Object.entries(carrierBase.workspace.physicalParts).map(([k, v]) => [
        k,
        { ...v, stagedNew: false, mountedState: 'original' as const }
      ])
    ) as SimSnapshot['workspace']['physicalParts'];
    for (const fault of SPLIT_AC_FAULTS) {
      const snap: SimSnapshot = {
        ...carrierBase,
        activeFaultIds: [fault.id],
        completedOnboardingSteps: ['elec_panel_removed', 'schematic_opened', 'probed_coil', 'fuse_replaced'],
        workspace: {
          ...carrierBase.workspace,
          physicalParts: cleanParts
        }
      };
      const target = getTabletTutorialTarget(snap);
      expect(target, `missing tablet mapping for AC fault ${fault.id}`).not.toBeNull();
      expect(target!.tab).toBe('parts');
      expect(VALID_TABLET_ACTIONS.has(target!.action)).toBe(true);
    }

    const pitcoBase = makeInitialSnap(FRYER_ONBOARDING_TICKETS[1]);
    for (const fault of PITCO_SG14_FAULTS) {
      const snap: SimSnapshot = {
        ...pitcoBase,
        activeFaultIds: [fault.id],
        completedOnboardingSteps: ['fry_door_opened', 'schematic_opened', 'fry_probed_series_drop', 'wiring_photo_snapped']
      };
      const target = getTabletTutorialTarget(snap);
      expect(target, `missing tablet mapping for Pitco fault ${fault.id}`).not.toBeNull();
      expect(target!.tab).toBe('parts');
      expect(VALID_TABLET_ACTIONS.has(target!.action)).toBe(true);
    }
  });

  it('guides FRY-03 physical swaps, Pitco wire cues, gas_valve_union soap check, and Hi-Limit reset', () => {
    // Check all 6 Pitco wires expose valid endpoint specs, target cues, and tooltips
    for (const [wireId, spec] of Object.entries(PITCO_WIRE_ENDPOINT_SPECS)) {
      expect(getWireEndpointSpec(wireId)).toEqual(spec);
      const cue = getWireTargetCue(wireId);
      expect(cue, `missing cue for ${wireId}`).not.toBeNull();
      const tip = formatGuidedHoverTooltip(
        { label: spec.label, kind: 'terminal', nodeId: cue!.expectedNode },
        'red',
        true,
        wireId
      );
      expect(tip).toContain(cue!.shortLabel);
    }
    expect(resolveTargetCamPreset('gas_valve_union')).toBe('gas_valve');
    expect(formatGuidedHoverTooltip({ label: 'Gas Union', kind: 'gas_valve_union' }, 'red', true)).toContain('NFPA 54');

    const fry3 = makeInitialSnap(FRYER_ONBOARDING_TICKETS[2]);
    expect(fry3.ticket.onboardingSteps?.map((s) => s.checkKey)).toEqual([
      'fry_door_opened',
      'fry_probed_loaded_mv',
      'wiring_photo_snapped',
      'fry_gas_off',
      'fry_fault_repaired',
      'fry_returned_to_service'
    ]);

    const repairBase: SimSnapshot = {
      ...fry3,
      completedOnboardingSteps: ['fry_door_opened', 'fry_probed_loaded_mv', 'wiring_photo_snapped', 'fry_gas_off'],
      workspace: { ...fry3.workspace, bagPlaced: true },
      fryer: fry3.fryer ? { ...fry3.fryer, doorOpen: true, gasSupplyOpen: false, gasKnob: 'OFF' } : undefined
    };

    // 1. Starts by unplugging leads on failed operating_tstat
    const s1 = getActiveObjective(repairBase, 'red');
    expect(s1?.checkKey).toBe('fry_fault_repaired');
    expect(s1?.microLabel).toContain(PITCO_SWAP_PART_META.operating_tstat.shortName);
    expect(s1?.microSteps.some((m) => m.label.includes('Unplug leads'))).toBe(true);
    expect(s1?.microSteps.some((m) => m.label.includes('Ghost Socket'))).toBe(true);

    // 2. Leads detached on operating_tstat -> highlights pulling failed operating_tstat
    const tstatDetachedWires = { ...repairBase.electrical.wires };
    for (const wid of ['W_DRAIN2_TSTAT1', 'W_TSTAT2_TH']) {
      tstatDetachedWires[wid] = { ...tstatDetachedWires[wid], status: 'detached', toNodeId: null };
    }
    const s2 = getActiveObjective(
      { ...repairBase, electrical: { ...repairBase.electrical, wires: tstatDetachedWires } },
      'red'
    );
    expect(s2?.highlightTargetId).toBe('operating_tstat');

    // 3. Operating tstat pulled & staged -> highlights new_part_operating_tstat then ghost socket when held
    const tstatRemovedStaged: SimSnapshot = {
      ...repairBase,
      electrical: { ...repairBase.electrical, wires: tstatDetachedWires },
      workspace: {
        ...repairBase.workspace,
        physicalParts: {
          ...repairBase.workspace.physicalParts,
          operating_tstat: {
            ...repairBase.workspace.physicalParts.operating_tstat,
            mountedState: 'removed',
            stagedNew: true
          }
        }
      }
    };
    expect(getActiveObjective(tstatRemovedStaged, 'red', null)?.highlightTargetId).toBe('new_part_operating_tstat');
    expect(getActiveObjective(tstatRemovedStaged, 'red', 'operating_tstat')?.highlightTargetId).toBe(
      'operating_tstat_ghost_socket'
    );

    // 4. Both faults cleared, gas fittings disturbed & not soap-checked -> highlights gas_valve_union & pulses soap tool
    const soapPending: SimSnapshot = {
      ...repairBase,
      activeFaultIds: [],
      fryer: repairBase.fryer
        ? { ...repairBase.fryer, gasFittingsDisturbed: true, gasLeakSoapChecked: false, hiLimitTripped: true }
        : undefined
    };
    const s4 = getActiveObjective(soapPending, 'red');
    expect(s4?.highlightTargetId).toBe('gas_valve_union');
    expect(s4?.requiredDockTool).toBe('soap');
    expect(s4?.microSteps.some((m) => m.label.includes('NFPA 54') && !m.done)).toBe(true);

    // 5. Soap checked, hi-limit still tripped -> highlights hi_limit_reset with threshold numbers from PITCO_DIAGNOSTIC_THRESHOLDS
    const hiLimitPending: SimSnapshot = {
      ...soapPending,
      fryer: soapPending.fryer ? { ...soapPending.fryer, gasLeakSoapChecked: true } : undefined
    };
    const s5 = getActiveObjective(hiLimitPending, 'red');
    expect(s5?.highlightTargetId).toBe('hi_limit_reset');
    expect(s5?.substepCallout).toContain(String(PITCO_DIAGNOSTIC_THRESHOLDS.hiLimitResetBelowF));
    expect(s5?.microLabel).toContain(String(PITCO_DIAGNOSTIC_THRESHOLDS.hiLimitTripF));

    // 6. Tablet target skips already-staged Pitco parts so Van Parts stops pulsing once staged
    expect(getTabletTutorialTarget(tstatRemovedStaged)).toEqual({
      tab: 'parts',
      action: 'replace_thermopile',
      label: 'Replace Thermopile'
    });
  });
});
