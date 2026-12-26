import { FaultSpec, PITCO_SG14_APPLIANCE_ID } from '@hvac/schema';

export const PITCO_SG14_FAULTS: FaultSpec[] = [
  {
    id: 'pitco_weak_thermopile',
    title: 'Weak / Degraded 750 mV Thermopile',
    applianceId: PITCO_SG14_APPLIANCE_ID,
    targetPartId: 'THERMOPILE',
    severity: 'beginner',
    category: 'combustion',
    parameterMutations: { weakThermopile: true },
    visualCueId: 'oxidized_thermopile_sheath',
    symptoms: [
      'The pilot stays lit, but the main burners never kick on when we drop fries for lunch rush—sometimes the pilot even snaps out the second the fryer tries to fire.',
      'Oil sits cool while the pilot cone looks crisp and blue.'
    ],
    rootCauseExplanation:
      'Internal bimetallic junctions inside the 60125501 thermopile degraded from heat stress, dropping open-circuit output to ~460 mV and raising internal resistance to ~3.8 Ω. It can barely hold the 10.4 Ω pilot magnet, but collapses below 200 mV the moment the 2.0 Ω main gas valve coil engages.',
    recommendedRepairAction:
      'Shut off manual gas valve, replace the 60125501 thermopile, confirm crisp blue pilot flame envelopes the top 3/8"–1/2" of the tip, and verify ≥550 mV OC / ≥325 mV loaded across TP↔TH_TP.',
    requiredBaselineTools: ['driver', 'meter', 'wrench', 'leak_detector'],
    linkedConceptIds: ['thermopile_oc_load', 'millivolt_diagnostics', 'pilot_flame_impingement'],
    compatibleSecondaryFaultIds: ['pitco_corroded_spades']
  },
  {
    id: 'pitco_tripped_hi_limit',
    title: 'Tripped / Failed-Open 450°F Hi-Limit (PP10084)',
    applianceId: PITCO_SG14_APPLIANCE_ID,
    targetPartId: 'HI_LIMIT',
    severity: 'beginner',
    category: 'electrical',
    parameterMutations: { hiLimitTripped: true },
    visualCueId: 'hi_limit_red_button_popped',
    symptoms: [
      'The fryer just died completely in the middle of lunch rush—not even the pilot light will stay lit when we try to relight it.',
      'The fryer shut down hard after heavy service and will not hold a flame.'
    ],
    rootCauseExplanation:
      'The 450°F ±15°F manual-reset high-limit snap disc (PP10084) opened in series with the millivolt safety loop, killing both pilot and main gas flow. A ~45°F cooldown (below 405°F) is required before the red reset button can re-latch.',
    recommendedRepairAction:
      'Never blindly reset and walk away: inspect oil level and verify operating thermostat calibration (welded contacts cause runaway heat). Once oil cools below 405°F, reset or replace PP10084 and confirm 350°F ±5°F cycling.',
    requiredBaselineTools: ['driver', 'meter'],
    linkedConceptIds: ['fryer_hi_limit', 'millivolt_diagnostics'],
    compatibleSecondaryFaultIds: ['pitco_welded_tstat']
  },
  {
    id: 'pitco_welded_tstat',
    title: 'Operating Thermostat Welded Closed (Runaway Heat)',
    applianceId: PITCO_SG14_APPLIANCE_ID,
    targetPartId: 'OPERATING_TSTAT',
    severity: 'intermediate',
    category: 'combustion',
    parameterMutations: { weldedTstat: true },
    visualCueId: 'smoking_oil_runaway',
    symptoms: [
      'Oil started smoking like crazy and smelling burnt, and then the whole fryer shut itself off and won’t relight.',
      'Burners kept roaring even when we turned the temperature dial all the way down to 200°F.'
    ],
    rootCauseExplanation:
      'Internal contacts inside the P5047588 operating thermostat welded closed (0 Ω across all dial settings), locking millivolt power onto the main gas valve continuously. Oil climbs past the 375°F smoke point until the 450°F PP10084 hi-limit trips to prevent a grease fire.',
    recommendedRepairAction:
      'Let oil cool safely, replace the operating thermostat (do not kink capillary tube; clip bulb firmly), verify hi-limit continuity after cooldown, and confirm crisp burner shutoff at 350°F ±5°F.',
    requiredBaselineTools: ['driver', 'meter', 'wrench'],
    linkedConceptIds: ['fryer_hi_limit', 'millivolt_diagnostics'],
    compatibleSecondaryFaultIds: ['pitco_tripped_hi_limit']
  },
  {
    id: 'pitco_open_tstat',
    title: 'Operating Thermostat Failed Open (Lost Capillary)',
    applianceId: PITCO_SG14_APPLIANCE_ID,
    targetPartId: 'OPERATING_TSTAT',
    severity: 'beginner',
    category: 'electrical',
    parameterMutations: { openTstat: true },
    visualCueId: 'cold_vat_bright_pilot',
    symptoms: [
      'The pilot flame is burning bright, but the oil stays stone cold no matter how high we turn the temperature dial.',
      'We do not feel or hear a crisp click anymore when turning the dial past 350°F.'
    ],
    rootCauseExplanation:
      'A cracked or kinked copper capillary leaked hydraulic fill fluid so the snap-action contacts never close. The thermopile reads healthy (~650 mV OC), but full open-circuit voltage drops across TSTAT_1↔TSTAT_2 and 0 mV reaches TH↔TH_TP.',
    recommendedRepairAction:
      'Confirm healthy TP↔TH_TP mV and open OL Ω across isolated TSTAT_1↔TSTAT_2. Drain/cool vat below 100°F, replace the P5047588 operating thermostat, leak-check compression fitting, and verify 350°F cycle.',
    requiredBaselineTools: ['driver', 'meter', 'wrench'],
    linkedConceptIds: ['millivolt_diagnostics', 'thermopile_oc_load'],
    compatibleSecondaryFaultIds: []
  },
  {
    id: 'pitco_clogged_pilot',
    title: 'Clogged / Draft-Sensitive Pilot Orifice',
    applianceId: PITCO_SG14_APPLIANCE_ID,
    targetPartId: 'PILOT_ORIFICE',
    severity: 'beginner',
    category: 'combustion',
    parameterMutations: { cloggedPilot: true },
    visualCueId: 'lazy_yellow_pilot_flame',
    symptoms: [
      'The fryer keeps shutting off randomly whenever the kitchen exhaust hood kicks on high, and it takes ten tries to get the pilot to catch.',
      'The little pilot flame looks small, weak, and flickery yellow instead of sharp blue.'
    ],
    rootCauseExplanation:
      'Carbon and grease lint partially obstructed the pilot orifice or primary air shutter, producing a lazy yellow flame that cools the thermopile tip (~280 mV OC) and blows off under negative exhaust-hood draft.',
    recommendedRepairAction:
      'Shut off gas, disassemble and clean pilot tube/orifice (never enlarge orifice with drill bits), adjust pilot screw until a crisp blue cone envelopes the top 3/8"–1/2" of the thermopile (~650 mV OC), and leak-check unions with Big Blu soap.',
    requiredBaselineTools: ['driver', 'meter', 'wrench', 'leak_detector'],
    linkedConceptIds: ['pilot_flame_impingement', 'nfpa54_gas_pressure', 'thermopile_oc_load'],
    compatibleSecondaryFaultIds: ['pitco_corroded_spades']
  },
  {
    id: 'pitco_corroded_spades',
    title: 'Corroded High-Resistance Spade Terminals (+2.5 Ω)',
    applianceId: PITCO_SG14_APPLIANCE_ID,
    targetPartId: 'HI_LIMIT',
    severity: 'intermediate',
    category: 'electrical',
    parameterMutations: { corrodedSpades: true },
    visualCueId: 'corroded_spade_oxidation',
    symptoms: [
      'The pilot stays lit fine, but the main burners drop right out or will not pull in reliably—our cook times have doubled all week.',
      'Everything looks clean on top, yet the oil takes forever to come back up to frying temperature.'
    ],
    rootCauseExplanation:
      'Grease vapor and heat oxidation added ~2.5 Ω series resistance across closed high-limit/thermostat spade connections. Even with a healthy 650 mV thermopile, I²R drop steals >100–250 mV across the closed switches, starving the 2.0 Ω main coil below 200 mV.',
    recommendedRepairAction:
      'Measure mV drop across every closed series switch under load (healthy < 50 mV; > 50–100 mV condemns). Shut off gas, replace heat-damaged spades/switch terminals, and verify < 50 mV drop across closed switches.',
    requiredBaselineTools: ['driver', 'meter'],
    linkedConceptIds: ['millivolt_voltage_drop', 'millivolt_diagnostics'],
    compatibleSecondaryFaultIds: ['pitco_weak_thermopile', 'pitco_clogged_pilot']
  },
  {
    id: 'pitco_open_drain_switch',
    title: 'Open / Misaligned Drain-Valve Interlock Switch',
    applianceId: PITCO_SG14_APPLIANCE_ID,
    targetPartId: 'DRAIN_SWITCH',
    severity: 'intermediate',
    category: 'electrical',
    parameterMutations: { openDrainSwitch: true },
    visualCueId: 'drain_interlock_open',
    symptoms: [
      'We finished filtering the oil and shut the big handle tight, the pilot is burning fine, and nothing heats up when we turn the dial to 350.',
      'No click or burner ignition at all even though the vat is full of oil.'
    ],
    rootCauseExplanation:
      'The drain-valve safety interlock switch failed open or shifted out of mechanical alignment in series with the millivolt loop. It prevents dry-firing the heat tubes when draining oil, so an open switch blocks mV power before the thermostat and main valve coil.',
    recommendedRepairAction:
      'Confirm the drain handle is fully seated closed, trace mV drop across DRAIN_1↔DRAIN_2 (full OC mV drop proves open switch), replace/realign the drain interlock switch, and confirm <0.2 Ω closed continuity.',
    requiredBaselineTools: ['driver', 'meter'],
    linkedConceptIds: ['fryer_drain_interlock', 'millivolt_voltage_drop', 'millivolt_diagnostics'],
    compatibleSecondaryFaultIds: []
  },
  {
    id: 'pitco_failed_gas_valve',
    title: 'Failed Main Gas Valve Operator Coil',
    applianceId: PITCO_SG14_APPLIANCE_ID,
    targetPartId: 'GAS_VALVE',
    severity: 'advanced',
    category: 'combustion',
    parameterMutations: { mainValveCoilOpen: true },
    visualCueId: 'silent_gas_valve_no_ignition',
    symptoms: [
      'The pilot stays lit nice and blue and we hear a crisp click from the temperature dial, but the main burners stay completely dark and never roar on.',
      'Zero heat from the tubes even with the valve knob switched straight to ON.'
    ],
    rootCauseExplanation:
      'Full millivolt power (≥350 mV) arrives across TH↔TH_TP with the pilot lit and knob ON, yet the internal 2.0 Ω main operator solenoid coil is open (OL Ω), leaving manifold pressure at 0.0" W.C. and blocking main burner ignition.',
    recommendedRepairAction:
      'Verify ≥350 mV across TH↔TH_TP and OL Ω across isolated TH↔TH_TP (spec 2.0 Ω). Shut off gas, replace the Robertshaw 7000MVRLC gas valve, soap-bubble leak test all unions (NFPA 54), and verify 4.0" W.C. NG (10.0" W.C. LP) manifold pressure.',
    requiredBaselineTools: ['driver', 'meter', 'wrench', 'leak_detector'],
    linkedConceptIds: ['nfpa54_gas_pressure', 'millivolt_diagnostics', 'thermopile_oc_load'],
    compatibleSecondaryFaultIds: []
  }
];
