import { FaultSpec } from '@hvac/schema';

export const SPLIT_AC_FAULTS: FaultSpec[] = [
  {
    id: 'ac_weak_cap_18',
    title: 'Weak Dual-Run Capacitor (18/5 µF)',
    applianceId: 'carrier_24sca536_3ton',
    targetPartId: 'cap_dual_45_5',
    severity: 'beginner',
    category: 'electrical',
    parameterMutations: { capHermUf: 18 },
    visualCueId: 'cap_slight_heat',
    symptoms: [
      'House is 81°F and only warm air is coming out of the vents; the outdoor unit runs hotter than usual and trips the breaker occasionally.',
      'Compressor hums loudly under heavy afternoon load.'
    ],
    rootCauseExplanation:
      'HERM capacitor section drifted down from 45 µF to 18 µF (-60%, well past the ±5% replacement limit), dropping resonant HERM-C voltage from 372.1 V to 291.1 V and shifting start-to-run phase to 117.7°.',
    recommendedRepairAction: 'Pull disconnect, verify dead, discharge capacitor with bleed resistor, isolate HERM wire to confirm µF, and replace 45/5 µF capacitor.',
    requiredBaselineTools: ['driver', 'meter'],
    linkedConceptIds: ['capacitor_testing', 'live_dead_live'],
    compatibleSecondaryFaultIds: ['ac_pitted_contactor', 'ac_dirty_condenser']
  },
  {
    id: 'ac_open_cap_bulged',
    title: 'Bulged Open HERM Capacitor (0/5 µF)',
    applianceId: 'carrier_24sca536_3ton',
    targetPartId: 'cap_dual_45_5',
    severity: 'beginner',
    category: 'electrical',
    parameterMutations: { capHermUf: 0, capBulged: true },
    visualCueId: 'bulged_cap_top',
    symptoms: [
      'The outside unit is running and blowing air, but the air coming out of my vents is totally lukewarm and the house keeps getting hotter.',
      'No cool air from indoor vents.'
    ],
    rootCauseExplanation:
      'Open HERM capacitance (0 µF) removes start-winding phase shift, stalling the scroll rotor at LRA (5–6× RLA) with a 3–8 s locked-rotor hum until the internal thermal overload clicks open. Compressor dome reads >160°F on FLIR while lines stay near ambient and the condenser fan continues running.',
    recommendedRepairAction: 'Disconnect power, discharge safely, replace ruptured 45/5 µF dual-run capacitor.',
    requiredBaselineTools: ['driver', 'meter'],
    linkedConceptIds: ['capacitor_testing', 'compressor_csr'],
    compatibleSecondaryFaultIds: ['ac_pitted_contactor']
  },
  {
    id: 'ac_open_fan_cap',
    title: 'Open FAN Capacitor Section (45/0 µF)',
    applianceId: 'carrier_24sca536_3ton',
    targetPartId: 'cap_dual_45_5',
    severity: 'beginner',
    category: 'electrical',
    parameterMutations: { capFanUf: 0 },
    visualCueId: 'fan_stalled_hum',
    symptoms: [
      'The AC cools fine for about ten minutes in the morning, then it makes a really loud straining noise outside and shuts down.',
      'Unit shuts off after running for a minute or two.'
    ],
    rootCauseExplanation:
      'The 5 µF FAN section opened internally, eliminating starting torque for the PSC condenser fan motor. Without condenser airflow, motor end-bell heats >180°F on FLIR while head pressure surges past 450–600 psig toward the 610 psi HPS cutout.',
    recommendedRepairAction: 'Verify absence of voltage, isolate FAN spade to test µF, replace 45/5 µF dual capacitor.',
    requiredBaselineTools: ['driver', 'meter'],
    linkedConceptIds: ['fan_cap_failure', 'capacitor_testing', 'condenser_airflow'],
    compatibleSecondaryFaultIds: ['ac_dirty_condenser']
  },
  {
    id: 'ac_pitted_contactor',
    title: 'Pitted 1-Pole Contactor (1.8 Ω Drop)',
    applianceId: 'carrier_24sca536_3ton',
    targetPartId: 'contactor_c25',
    severity: 'intermediate',
    category: 'electrical',
    parameterMutations: { contactorResistanceOhm: 1.8 },
    visualCueId: 'pitted_contactor_arc',
    symptoms: [
      'The unit outside is making a crazy buzzing sound—and the house never really cools down on hot days.',
      'Compressor voltage at T1-T2 sags to ~215 VAC.'
    ],
    rootCauseExplanation:
      'Carbonized/pitted silver-alloy contacts introduce 1.8 Ω across L1–T1. Under ~14.6 A running load, V = I × R produces a 25.6 VAC drop across the closed pole, driving a severe FLIR hot spot (>180–250°F) on the L1 lug while the shunted L2–T2 leg remains continuously energized at 120 VAC to ground.',
    recommendedRepairAction: 'Pull disconnect + LOTO + NFPA 70E Live-Dead-Live across L1/L2 (critical due to live shunt), replace Eaton C25CNB130T contactor, and verify <0.5 VAC drop across closed L1–T1 (>1.5 VAC condemns).',
    requiredBaselineTools: ['driver', 'meter'],
    linkedConceptIds: ['voltage_drop_switches', 'contactor_diagnostics'],
    compatibleSecondaryFaultIds: ['ac_weak_cap_18', 'ac_dirty_condenser']
  },
  {
    id: 'ac_open_contactor_coil',
    title: 'Open 24V Contactor Coil',
    applianceId: 'carrier_24sca536_3ton',
    targetPartId: 'contactor_c25',
    severity: 'intermediate',
    category: 'electrical',
    parameterMutations: { contactorCoilOpen: true },
    visualCueId: 'contactor_deenergized',
    symptoms: [
      'Air is blowing from the indoor vents, but it’s room-temperature and the unit outside is completely silent.',
      '24 VAC is present across contactor coil terminals, yet plunger never pulls in.'
    ],
    rootCauseExplanation:
      'The 24 VAC contactor coil winding opened (OL Ω). Full control voltage appears across coil terminals (COIL_A to C), but zero magnetic flux develops.',
    recommendedRepairAction: 'Verify 24 VAC across coil with meter, pull disconnect, confirm OL Ω across isolated coil, replace contactor.',
    requiredBaselineTools: ['driver', 'meter'],
    linkedConceptIds: ['ladder_schematics', 'contactor_diagnostics'],
    compatibleSecondaryFaultIds: []
  },
  {
    id: 'ac_blown_3a_fuse',
    title: 'Blown 3A ATC Control Fuse',
    applianceId: 'carrier_24sca536_3ton',
    targetPartId: 'fuse_3a_atc',
    severity: 'beginner',
    category: 'electrical',
    parameterMutations: { fuseIntact: false },
    visualCueId: 'blown_fuse_filament',
    symptoms: [
      'Thermostat screen went blank or won’t kick on the AC, and nothing outside is running at all.',
      '240 VAC is present on disconnect, but 0 VAC reaches Y terminal.'
    ],
    rootCauseExplanation:
      'A transient low-voltage fault opened the 3A purple ATC blade fuse protecting the 40 VA 24V transformer secondary.',
    recommendedRepairAction: 'Confirm absence of short to ground on Y/C control wires before installing a fresh 3A ATC fuse.',
    requiredBaselineTools: ['driver', 'meter'],
    linkedConceptIds: ['transformer_va_fuse', 'ladder_schematics'],
    compatibleSecondaryFaultIds: []
  },
  {
    id: 'ac_dirty_condenser',
    title: 'Cottonwood-Matted Condenser Coil (70% Blocked)',
    applianceId: 'carrier_24sca536_3ton',
    targetPartId: 'condenser_coil',
    severity: 'beginner',
    category: 'airflow',
    parameterMutations: { condenserBlockagePct: 70 },
    visualCueId: 'cottonwood_blanket',
    symptoms: [
      'Unit runs all day long on hot afternoons and the air blowing straight up out of the top feels like a hairdryer.',
      'High head pressure (> 470 psig) and elevated compressor amp draw.'
    ],
    rootCauseExplanation:
      'A thick blanket of cottonwood fluff and dust blocks 70% of fin free-flow area, collapsing coil UA and driving condensing saturation 25–35°F higher.',
    recommendedRepairAction: 'Power down disconnect, clean outdoor condenser fins with water/coil cleaner.',
    requiredBaselineTools: ['driver', 'manifold'],
    linkedConceptIds: ['condenser_airflow', 'subcooling_superheat'],
    compatibleSecondaryFaultIds: ['ac_pitted_contactor', 'ac_weak_cap_18']
  },
  {
    id: 'ac_leaking_schrader',
    title: 'Leaking Suction Schrader Core (Low Charge)',
    applianceId: 'carrier_24sca536_3ton',
    targetPartId: 'valves_service',
    severity: 'intermediate',
    category: 'refrigerant',
    parameterMutations: { chargeLossOz: 34, oilLeakCue: true, leakingSchraderCore: true },
    visualCueId: 'oily_flare_weep',
    symptoms: [
      'It runs nonstop all afternoon and never hits 72, and there’s white ice building up on the big copper pipe outside.',
      'Low suction pressure, high superheat (> 25°F), and low subcooling (< 3°F).'
    ],
    rootCauseExplanation:
      'A degraded elastomer seal on the 1/4" SAE suction Schrader core wept POE oil and leaked ~34 oz of refrigerant (33% undercharge). Starved evaporator drops below 32°F causing frost creep while high superheat (>25–35°F) overheats the scroll dome.',
    recommendedRepairAction: 'Confirm leak with Big Blu soap bubbles, recover with A2L-rated machine (0 psig), replace Schrader core (cut out drier with tubing cutter—never unsweat—if brazing), N₂ pressure test (150–375 psig max on Carrier R-454B), evacuate ≤500 µm, weigh in liquid charge only.',
    requiredBaselineTools: ['manifold', 'leak_detector', 'recovery', 'vacuum', 'wrench'],
    linkedConceptIds: ['a2l_safety_2026', 'subcooling_superheat', 'epa_leak_rules'],
    compatibleSecondaryFaultIds: []
  },
  {
    id: 'ac_restricted_drier',
    title: 'Restricted Liquid-Line Filter Drier',
    applianceId: 'carrier_24sca536_3ton',
    targetPartId: 'filter_drier',
    severity: 'advanced',
    category: 'refrigerant',
    parameterMutations: { drierRestrictionLevel: 1.0 },
    visualCueId: 'drier_delta_t',
    symptoms: [
      'The AC turns on and runs for a bit, barely cools, and sometimes shuts off on its own even though the fan outside is blowing cool air.',
      'Outlet side of the blue Sporlan filter drier feels noticeably cooler (> 2°F ΔT) than inlet.'
    ],
    rootCauseExplanation:
      'Moisture/oxide scale restricted the liquid-line filter drier screen, creating premature flashing and a distinct cold ΔT (>3–5°F, often 10–30°F on FLIR) across the drier body with high subcooling and low suction pressure.',
    recommendedRepairAction: 'Confirm >2°F ΔT across drier (FLIR or pipe clamp), recover refrigerant, cut out old drier with tubing cutter (never unsweat, which releases trapped moisture/acid), braze new Sporlan drier under dry N₂ purge, evacuate ≤500 µm, recharge & verify <2°F ΔT.',
    requiredBaselineTools: ['manifold', 'recovery', 'vacuum', 'nitrogen'],
    linkedConceptIds: ['restricted_drier', 'subcooling_superheat'],
    compatibleSecondaryFaultIds: []
  },
  {
    id: 'ac_hps_open_ghost',
    title: 'Tripped HPS Switch + Ghost Voltage Trap',
    applianceId: 'carrier_24sca536_3ton',
    targetPartId: 'hps_switch',
    severity: 'advanced',
    category: 'electrical',
    parameterMutations: { hpsFaultOpen: true },
    visualCueId: 'hps_open',
    symptoms: [
      'Unit suddenly stopped cooling during yesterday’s heatwave and hasn’t come back on since.',
      'Contactor coil stays de-energized (0 VAC across coil) and floating test point shows ~117 V ghost voltage on 10 MΩ DMM.'
    ],
    rootCauseExplanation:
      'The High-Pressure Switch (610 psi manual/fault open) broke the 24V control rung. Meanwhile, 1.2 nF stray conduit capacitance couples ~117.17 VAC ghost voltage onto the floating wire — collapsing to 0.16 VAC in 3 kΩ LoZ mode.',
    recommendedRepairAction: 'Hopscotch 24V rung (R → Y → HPS → LPS → Coil), verify ghost voltage with LoZ, check head pressure/condenser, and reset/replace HPS.',
    requiredBaselineTools: ['driver', 'meter'],
    linkedConceptIds: ['ghost_voltage_loz', 'voltage_drop_switches', 'ladder_schematics'],
    compatibleSecondaryFaultIds: ['ac_dirty_condenser']
  },
  {
    id: 'ac_comp_hot_overload',
    title: 'Tripped Internal Compressor Overload',
    applianceId: 'carrier_24sca536_3ton',
    targetPartId: 'comp_zp36',
    severity: 'intermediate',
    category: 'mechanical',
    parameterMutations: { compOverloadTripped: true },
    visualCueId: 'comp_hot_shell',
    symptoms: [
      'Top outdoor fan is spinning normally and pushing air, but it’s just ambient air — the house is heating up fast.',
      'Ohmmeter shows C–S = OL and C–R = OL, while S–R = 3.0 Ω!'
    ],
    rootCauseExplanation:
      'The internal thermal overload opened the Common (C) leg inside the hermetic scroll shell. Checking all three winding pairs distinguishes a recoverable hot overload (S–R intact) from a dead open winding.',
    recommendedRepairAction: 'Disconnect power, isolate Fusite pins, verify C–S=OL / C–R=OL / S–R=3.0 Ω, cool/reset compressor overload and verify cause (e.g. condenser airflow/cap).',
    requiredBaselineTools: ['driver', 'meter'],
    linkedConceptIds: ['compressor_csr', 'live_dead_live'],
    compatibleSecondaryFaultIds: ['ac_dirty_condenser']
  },
  {
    id: 'ac_loose_spade',
    title: 'Loose Partially Seated Spade (2.5 Ω)',
    applianceId: 'carrier_24sca536_3ton',
    targetPartId: 'contactor_c25',
    severity: 'intermediate',
    category: 'electrical',
    parameterMutations: { looseSpadeWireId: 'W_T1_CAPC' },
    visualCueId: 'proud_spade_2_5mm',
    symptoms: [
      'Cooling kicks in and out randomly, and we smelled a faint warm-plastic smell near the outdoor box.',
      'Spade sits visibly ~2.5 mm proud on its 0.250" blade.'
    ],
    rootCauseExplanation:
      'A poorly crimped/seated 0.250" quick-connect injects 2.5 Ω contact resistance directly into the circuit, causing localized I²R heating and voltage sag.',
    recommendedRepairAction: 'Pull disconnect, reseat/crimp the loose spade firmly flush onto its 0.250" blade.',
    requiredBaselineTools: ['driver', 'meter'],
    linkedConceptIds: ['voltage_drop_switches'],
    compatibleSecondaryFaultIds: ['ac_pitted_contactor']
  }
];
