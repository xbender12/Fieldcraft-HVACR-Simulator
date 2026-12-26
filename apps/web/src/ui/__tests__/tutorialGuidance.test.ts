import { describe, expect, it } from 'vitest';
import { getApplianceKind, JobTicket, SimSnapshot } from '@hvac/schema';
import {
  CARRIER_24SCA536_DEF,
  FRYER_ONBOARDING_TICKETS,
  MISTAKE_LAB_TICKETS,
  ONBOARDING_TICKETS,
  PITCO_SG14_DEF,
  PITCO_SG14_FAULTS,
  SPLIT_AC_FAULTS
} from '@hvac/catalog';
import { createSimEngine } from '../../worker/simEngine.js';
import { getTermsForStep, TRADE_GLOSSARY } from '../glossary.js';
import {
  classifyHighlightKind,
  getActiveObjective,
  getMicroTargetLabel,
  getTabletTutorialTarget,
  METER_MODE_LABELS,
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
    expect(getMicroTargetLabel('fuse_ghost_socket', null)).toBe('3A Fuse Socket — Click to Snap In');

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

    // Step 2: blown fuse removed -> grab new 3A fuse from Van Parts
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

    // Step 3: new fuse in hand -> click glowing green ghost socket to snap in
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
    const obj3 = getActiveObjective(step3, 'red');
    expect(obj3?.highlightTargetId).toBe('fuse_ghost_socket');
    expect(obj3?.microLabel).toBe('3A Fuse Socket — Click to Snap In');
    expect(obj3?.targetCamPreset).toBe('electrical');
    expect(obj3?.substepCallout).toContain('Holding: New 3A Fuse');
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
});
