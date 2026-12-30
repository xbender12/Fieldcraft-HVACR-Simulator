import { JobTicket, PITCO_SG14_APPLIANCE_ID, ScenarioEnvironmentConfig } from '@hvac/schema';

function makeFryerTutorialEnv(
  ticketId: string,
  ambientTempF: number
): ScenarioEnvironmentConfig {
  return {
    seed: `TUTORIAL-${ticketId}`,
    seedSource: 'tutorial_fixed',
    layoutPreset: 'wide_chain_cookline',
    unitPlacementSlot: 'kitchen_center_bay',
    season: 'summer',
    timeOfDay: 'midday',
    weather: 'clear',
    ambientTempF,
    calendarDateLabel: 'Jun 15'
  };
}

/**
 * 3-Ticket Guided Hot-Side Onboarding Campaign (Pitco Solstice SG14 Standing-Pilot Gas Fryer).
 * Locked to spacious, well-lit `tutorial_fixed` commercial kitchen environments (`wide_chain_cookline`).
 */
export const FRYER_ONBOARDING_TICKETS: JobTicket[] = [
  {
    ticketId: 'FRY-01',
    title: 'Fryer 1 — Hot-Side Safety, Pilot & OC vs. Load mV',
    careerTier: 1,
    customerName: 'Harbor Training Cookline',
    siteType: 'commercial_kitchen',
    ambientTempF: 86,
    elevationFt: 0,
    applianceId: PITCO_SG14_APPLIANCE_ID,
    activeFaultIds: [],
    customerComplaint:
      '“We open for lunch rush in 45 minutes and this fryer just sat overnight after a deep clean. Could you walk the safety check, make sure the pilot and gas valve look healthy, and leave it ready for service?”',
    basePayoutUsd: 130,
    isOnboarding: true,
    linkedConceptIds: ['thermopile_oc_load', 'pilot_flame_impingement', 'nfpa54_gas_pressure'],
    epaLeakLogRequired: false,
    environment: makeFryerTutorialEnv('FRY-01', 86),
    onboardingSteps: [
      {
        id: 'fry1_bag',
        instruction: 'Set down your Tool Bag on the clear floor ring in front of the Pitco SG14 cookline.',
        actionHint: 'Click the glowing floor ring or press [B]',
        why: 'Keeping your tools staged outside the fryer door swing and away from hot grease protects both you and the restaurant floor during service.',
        checkKey: 'bag_placed'
      },
      {
        id: 'fry1_door',
        instruction: 'Swing open the Pitco SG14 lower front access door to inspect the gas valve and control bay.',
        actionHint: 'Click the front stainless door (or Control Bay button)',
        why: 'Behind the hinged door sit the Robertshaw 7000MVRLC gas valve, 450°F hi-limit reset, operating thermostat, and every millivolt test terminal.',
        checkKey: 'fry_door_opened'
      },
      {
        id: 'fry1_oc_mv',
        instruction: 'With the gas knob in PILOT, pull out your 3D Multimeter (mV DC) and read open-circuit voltage across TP ↔ TH_TP (~550–750 mV).',
        actionHint: 'Press [2] Meter → set dial to mV DC → probe TP & TH_TP (knob in PILOT)',
        why: 'Open-circuit voltage proves the standing pilot is heating the thermopile tip properly before the heavy 2.0 Ω main burner coil pulls current.',
        checkKey: 'fry_probed_oc_mv'
      },
      {
        id: 'fry1_loaded_mv',
        instruction: 'Turn the gas knob to ON so the main valve fires, then read under-load millivolts across TP ↔ TH_TP or TH ↔ TH_TP (healthy ≥ 325 mV).',
        actionHint: 'Click Gas Knob to ON → probe TP ↔ TH_TP (or TH ↔ TH_TP) in mV DC',
        why: 'A weak thermopile can fake a good open-circuit reading yet collapse below ~200 mV under load. Always verify millivolts while the main valve coil is energized.',
        checkKey: 'fry_probed_loaded_mv'
      },
      {
        id: 'fry1_rts',
        instruction: 'Close the front access door, stow all tools [X], zip up your Tool Bag [B], and sign off the work order.',
        actionHint: 'Close door → Stow All [X] → close bag [B] → Tablet [T] Sign Off',
        why: 'Open fryer doors trap heat poorly and expose gas controls to grease splashes and carts. Always return the cookline clean and ready for lunch rush.',
        checkKey: 'fry_returned_to_service'
      }
    ]
  },
  {
    ticketId: 'FRY-02',
    title: 'Fryer 2 — Millivolt Ladder, Series Drops & Photo Swap',
    careerTier: 1,
    customerName: 'Canal Street Bistro',
    siteType: 'commercial_kitchen',
    ambientTempF: 88,
    elevationFt: 0,
    applianceId: PITCO_SG14_APPLIANCE_ID,
    activeFaultIds: ['pitco_corroded_spades'],
    customerComplaint:
      '“The little blue pilot stays lit just fine, and we hear clicks inside, but the oil won’t come up to temp before dinner prep. Cook times have been brutal all week.”',
    basePayoutUsd: 185,
    isOnboarding: true,
    linkedConceptIds: ['millivolt_voltage_drop', 'millivolt_diagnostics', 'pilot_flame_impingement'],
    epaLeakLogRequired: false,
    environment: makeFryerTutorialEnv('FRY-02', 88),
    onboardingSteps: [
      {
        id: 'fry2_door',
        instruction: 'Set down your Tool Bag if needed and swing open the Pitco SG14 lower front door.',
        actionHint: 'Click the front stainless door (or Control Bay button)',
        why: 'Inspecting the wiring inside the control bay lets you spot grease-oxidized spade connectors and reach the series safety switches.',
        checkKey: 'fry_door_opened'
      },
      {
        id: 'fry2_schematic',
        instruction: 'Open the live 2D Millivolt Ladder Schematic (click "Pull Out Meter [2]" inside if your meter is still stowed).',
        actionHint: 'Press [L] or click "L: Schematic" on the bottom bar',
        why: 'Tracing TP → Hi-Limit → Drain Switch → Operating Thermostat → TH on the ladder makes spotting high-resistance series voltage drops instant.',
        checkKey: 'schematic_opened'
      },
      {
        id: 'fry2_drop',
        instruction: 'In mV DC mode, hopscotch across closed series switch HL_1 ↔ HL_2 (or TSTAT_1 ↔ TSTAT_2) to catch the excessive > 100 mV drop!',
        actionHint: 'Mini-Meter / 3D Meter (mV DC) → probe HL_1 & HL_2 (or TSTAT_1 & TSTAT_2)',
        why: 'In a self-powered millivolt loop, clean closed contacts drop < 25 mV. Losing > 50–100 mV across a closed switch starves the 2.0 Ω main gas valve coil.',
        checkKey: 'fry_probed_series_drop'
      },
      {
        id: 'fry2_photo',
        instruction: 'Snap a Before Wiring Photo before disturbing any spades or leads in the control bay — view & pin it anytime via Photos (N) or Tablet [T] → Photos → Pin Reference.',
        actionHint: 'Click "Photo [P]" on the bottom bar (or press [P])',
        why: 'Commercial fryers pack multiple identical yellow/blue leads side by side behind the front bezel — a quick photo prevents miswiring callbacks.',
        checkKey: 'wiring_photo_snapped'
      },
      {
        id: 'fry2_repair',
        instruction: 'Clean/replace the corroded spade terminals via Tablet [T] → Van Parts.',
        actionHint: 'Tablet [T] → Van Parts → Clean Corroded Spade Terminals',
        why: 'Grease vapor bakes into spade crimps over years of high-heat frying. Restoring tight, clean terminals eliminates I²R millivolt loss.',
        checkKey: 'fry_fault_repaired'
      },
      {
        id: 'fry2_rts',
        instruction: 'Confirm burners fire cleanly, close the fryer door, stow all tools [X], zip your bag [B], and sign off.',
        actionHint: 'Verify burners ON → close door → Stow All [X] → close bag [B] → Sign Off',
        why: 'Confirming loaded burner ignition proves your series loop drop is back under control before handing the station back to the kitchen crew.',
        checkKey: 'fry_returned_to_service'
      }
    ]
  },
  {
    ticketId: 'FRY-03',
    title: 'Fryer 3 — Weak Thermopile, Runaway Oil & Safe Relight',
    careerTier: 1,
    customerName: 'Riverfront Diner',
    siteType: 'commercial_kitchen',
    ambientTempF: 90,
    elevationFt: 0,
    applianceId: PITCO_SG14_APPLIANCE_ID,
    activeFaultIds: ['pitco_welded_tstat', 'pitco_weak_thermopile'],
    customerComplaint:
      '“Oil started smoking heavily and smelled burnt right after lunch, then the entire fryer shut off and won’t stay lit at all. Nobody wants to touch it until you check it out.”',
    basePayoutUsd: 245,
    isOnboarding: true,
    linkedConceptIds: ['fryer_hi_limit', 'thermopile_oc_load', 'nfpa54_gas_pressure'],
    epaLeakLogRequired: false,
    environment: makeFryerTutorialEnv('FRY-03', 90),
    onboardingSteps: [
      {
        id: 'fry3_door',
        instruction: 'Open the Pitco SG14 front access door to inspect the gas valve, hi-limit button, and oil condition.',
        actionHint: 'Click the front stainless door (or Control Bay button)',
        why: 'Smoking oil followed by a total shutdown points straight to an over-temperature safety trip — never relight blindly before looking inside.',
        checkKey: 'fry_door_opened'
      },
      {
        id: 'fry3_loaded_mv',
        instruction: 'Probe TP ↔ TH_TP (or TH ↔ TH_TP) in mV DC with gas knob ON to confirm weak thermopile load collapse (< 200 mV) alongside the tripped 450°F hi-limit.',
        actionHint: 'Press [2] Meter (mV DC) → probe TP & TH_TP (knob ON)',
        why: 'Always diagnose both root causes before resetting a safety limit. Here a runaway operating thermostat overheated the vat while heat stress degraded the thermopile.',
        checkKey: 'fry_probed_loaded_mv'
      },
      {
        id: 'fry3_photo',
        instruction: 'Snap a Before Wiring Photo [P] of the Pitco millivolt harness before unplugging any leads — view & pin it anytime via Photos (N) or Tablet [T] → Photos.',
        actionHint: 'Click "Photo [P]" on the bottom bar (or press [P])',
        why: 'Swapping both the operating thermostat and thermopile requires unplugging four millivolt leads (TSTAT_1, TSTAT_2, TP, TH_TP). A before photo guarantees zero miswired terminals on reassembly.',
        checkKey: 'wiring_photo_snapped'
      },
      {
        id: 'fry3_gas_off',
        instruction: 'Shut off the manual gas supply valve (or turn the gas knob to OFF) before unplugging leads or removing any fuel-side combustion part.',
        actionHint: 'Click manual gas shutoff behind unit, gas knob OFF, or Tablet → Gas Supply OFF',
        why: 'NFPA 54 requires isolating gas supply before removing thermostats, gas valves, or thermopiles so raw natural gas cannot accumulate beneath hot burners.',
        checkKey: 'fry_gas_off'
      },
      {
        id: 'fry3_repair',
        instruction: 'Physically swap the welded Operating Thermostat & weak Thermopile: unplug leads, pull both failed parts, grab new parts beside your bag, drag/click them into the glowing green Ghost Sockets, reconnect all leads, and reset the 450°F Hi-Limit once cooled < 405°F.',
        actionHint: 'Unplug TSTAT_1/2 & TP/TH_TP leads → pull failed parts → Tablet [T] Van Parts → drag/click new parts into green Ghost Sockets → reconnect leads → Reset Hi-Limit (< 405°F)',
        why: 'The PP10084 hi-limit requires a ~45°F cooldown (< 405°F) before latching. Physically unplugging leads, seating fresh parts into the sockets, and reconnecting every spade prevents repeat grease-fire runaways.',
        checkKey: 'fry_fault_repaired'
      },
      {
        id: 'fry3_rts',
        instruction: 'Reopen gas supply, relight pilot, turn knob ON, verify steady 350°F cycling, close door, stow tools [X], zip bag [B], & sign off.',
        actionHint: 'Gas ON → Hold Pilot Ignite → Knob ON → close door → Stow All [X] → close bag [B] → Sign Off',
        why: 'Confirming a clean pilot light and proper thermostatic shutoff returns the kitchen safely to service with zero guesswork.',
        checkKey: 'fry_returned_to_service'
      }
    ]
  }
];
