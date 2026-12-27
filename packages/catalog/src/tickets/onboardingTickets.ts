import { JobTicket, ScenarioEnvironmentConfig } from '@hvac/schema';

function makeYardTutorialEnv(ticketId: string, ambientTempF: number): ScenarioEnvironmentConfig {
  return {
    seed: `TUTORIAL-${ticketId}`,
    seedSource: 'tutorial_fixed',
    layoutPreset: 'open_patio',
    unitPlacementSlot: 'yard_center_pad',
    season: 'summer',
    timeOfDay: 'midday',
    weather: 'clear',
    ambientTempF,
    calendarDateLabel: 'Jun 15'
  };
}

export const ONBOARDING_TICKETS: JobTicket[] = [
  {
    ticketId: 'OB-01',
    title: 'Ticket 1 — Safety, LOTO & First Inspection',
    careerTier: 1,
    customerName: 'Riverbend Training Pad',
    siteType: 'residential_pad',
    ambientTempF: 84,
    elevationFt: 0,
    applianceId: 'carrier_24sca536_3ton',
    activeFaultIds: [],
    customerComplaint:
      '“We’re getting ready to turn the AC on for the first summer heat wave. Could you safely check the outdoor electrical panel first and leave everything powered up and buttoned back together?”',
    basePayoutUsd: 110,
    isOnboarding: true,
    linkedConceptIds: ['loto_safety', 'live_dead_live', 'workmanship_bag'],
    epaLeakLogRequired: false,
    environment: makeYardTutorialEnv('OB-01', 84),
    onboardingSteps: [
      {
        id: 'place_bag',
        instruction: 'Set down your Tool Bag on the ground ring beside the Carrier condenser.',
        actionHint: 'Click the glowing blue ring or press [B]',
        why: 'Laying down a work mat and magnetic tray keeps 5/16" sheet-metal screws out of the grass and gives your tools a clean, safe staging zone.',
        checkKey: 'bag_placed'
      },
      {
        id: 'open_bag',
        instruction: 'Unzip your Tool Bag and grab the 5/16" Nut Driver.',
        actionHint: 'Click the Tool Bag or press [1]',
        why: 'Most residential HVAC panels use 5/16" or 1/4" hex-head screws. Using the right magnetic driver prevents stripping heads or dropping fasteners inside live lugs.',
        checkKey: 'driver_equipped'
      },
      {
        id: 'remove_cover',
        instruction: 'Back out all 4 × 5/16" hex screws into the magnetic tray and lift off the electrical cover.',
        actionHint: 'Click Elec Bay → click all 4 glowing screws → click cover',
        why: 'The inside of the cover holds the exact OEM wiring diagram sticker, and flipping it open exposes the contactor, dual capacitor, and 3A fuse cleanly.',
        checkKey: 'elec_panel_removed'
      },
      {
        id: 'pull_disc',
        instruction: 'Open the 60A disconnect box, pull the ON/OFF block OUT, and snap on your red LOTO padlock.',
        actionHint: 'Click Disc → door → pull block OUT → LOTO hasp',
        why: 'OSHA 1910.147 Lockout/Tagout ensures no homeowner or fellow tech can re-energize 240V while your hands are inside the condenser.',
        checkKey: 'disc_off_loto'
      },
      {
        id: 'ldl_check',
        instruction: 'Use the 3D Multimeter (600V~): test LINE DL1↔DL2 (Live ~240V), LOAD L1↔L2 (Dead 0V), then LINE DL1↔DL2 again.',
        actionHint: 'Press [2] Meter → probe DL1↔DL2, L1↔L2, DL1↔DL2',
        why: 'NFPA 70E Live-Dead-Live proves your meter actually works before and after checking zero energy — catching a dead battery or blown lead that could falsely read 0V.',
        checkKey: 'live_dead_live'
      },
      {
        id: 'closeout',
        instruction: 'Reinstall the electrical cover and all 4 × 5/16" screws.',
        actionHint: 'Click cover & all 4 glowing empty screw holes (or tray screws)',
        why: 'Missing screws cause cabinet buzz callbacks, expose live 240V terminals to rain/children, and violate basic workmanship standards.',
        checkKey: 'panel_reinstalled'
      },
      {
        id: 'ob1-8',
        instruction: 'Restore power & pack up: remove red LOTO padlock, push 60A disconnect IN (ON), close box door, stow all tools [X], and zip up your bag.',
        actionHint: 'Disc: padlock → handle IN → close door → Stow All [X] → close bag [B]',
        why: 'Never leave a customer’s equipment locked out or tools behind — return the unit to safe operation and pack up cleanly before closing the work order.',
        checkKey: 'returned_to_service'
      }
    ]
  },
  {
    ticketId: 'OB-02',
    title: 'Ticket 2 — 24V Control Circuit & Hands-On Fuse Swap',
    careerTier: 1,
    customerName: 'Maple Street Duplex',
    siteType: 'residential_pad',
    ambientTempF: 88,
    elevationFt: 0,
    applianceId: 'carrier_24sca536_3ton',
    activeFaultIds: ['ac_blown_3a_fuse'],
    customerComplaint:
      '“We came home and the house is 83°F. The thermostat screen looks blank and the outside unit hasn’t kicked on once all afternoon.”',
    basePayoutUsd: 145,
    isOnboarding: true,
    linkedConceptIds: ['transformer_va_fuse', 'ladder_schematics', 'voltage_drop_switches'],
    epaLeakLogRequired: false,
    environment: makeYardTutorialEnv('OB-02', 88),
    onboardingSteps: [
      {
        id: 'open_panel',
        instruction: 'Set down your bag, grab the 5/16" driver, and remove all 4 screws & the electrical cover.',
        actionHint: 'Press [B] → [1] → remove 4 screws & cover',
        why: 'Accessing the low-voltage 24V control wiring lets you inspect the contactor coil and the 3A ATC protection fuse without guessing.',
        checkKey: 'elec_panel_removed'
      },
      {
        id: 'check_ladder',
        instruction: 'Open the live 2D ANSI/NEMA Ladder Schematic (click "Pull Out Meter [2]" inside if your meter is still stowed).',
        actionHint: 'Click the wiring diagram sticker on the flipped cover or press [L]',
        why: 'Tracing the ladder diagram shows R → 3A Fuse → Y → HPS → LPS → CC1 Coil → C so you isolate faults systematically instead of swapping random parts.',
        checkKey: 'schematic_opened'
      },
      {
        id: 'probe_coil',
        instruction: 'Trace 24V control power to the contactor coil: probe COIL_A ↔ SEC_C (note 0 VAC!).',
        actionHint: 'Use Mini-Meter or 3D Meter (VAC) → probe CA and C',
        why: 'If 240V is present at L1/L2 but 0 VAC reaches the contactor coil, the fault is upstream in the Class 2 24V safety string — not the compressor.',
        checkKey: 'probed_coil'
      },
      {
        id: 'replace_fuse',
        instruction: 'Swap the blown 3A ATC fuse: pull the blown fuse out to the salvage mat beside your bag, order a new 3A fuse from Van Parts, then drag or click it into the glowing green Ghost Socket.',
        actionHint: '1. Click blown 3A fuse → 2. Tablet [T] → Van Parts → Grab New 3A ATC Fuse (spawns beside bag) → 3. Drag or click into glowing green socket',
        why: 'The 3A fuse sacrifices itself to protect the 40VA 240/24V transformer from burning out. Always verify no short persists before leaving.',
        checkKey: 'fuse_replaced'
      },
      {
        id: 'verify_run',
        instruction: 'Verify contactor pull-in and fan/compressor run, reinstall cover & 4 screws, stow tools [X], zip bag [B], & sign off.',
        actionHint: 'Confirm run → reinstall cover → Stow All [X] → close bag [B] → Tablet Sign Off',
        why: 'Always verify normal operation after any repair so you catch secondary shorts or loose spades before leaving the customer’s driveway.',
        checkKey: 'faults_cleared'
      }
    ]
  },
  {
    ticketId: 'OB-03',
    title: 'Ticket 3 — Photo Reference, Safe Discharge & Hands-On Swap',
    careerTier: 1,
    customerName: 'Oak Park Residence',
    siteType: 'residential_pad',
    ambientTempF: 94,
    elevationFt: 0,
    applianceId: 'carrier_24sca536_3ton',
    activeFaultIds: ['ac_pitted_contactor', 'ac_weak_cap_18'],
    customerComplaint:
      '“It’s 94°F outside and the vents are just blowing lukewarm air. Every time the outside unit kicks on I hear a loud click and a strained hum from the patio.”',
    basePayoutUsd: 195,
    isOnboarding: true,
    linkedConceptIds: ['capacitor_testing', 'voltage_drop_switches', 'contactor_diagnostics'],
    epaLeakLogRequired: false,
    environment: makeYardTutorialEnv('OB-03', 94),
    onboardingSteps: [
      {
        id: 'open_panel',
        instruction: 'Open the electrical bay (set bag, remove 4 screws & access cover).',
        actionHint: 'Press [B] → [1] → remove 4 screws & cover',
        why: 'Heat waves accelerate arcing inside pitted contactors and dry out electrolytic oil inside dual-run capacitors.',
        checkKey: 'elec_panel_removed'
      },
      {
        id: 'measure_drop',
        instruction: 'With power ON, probe across closed contactor L1 ↔ T1 to catch the ~25.6 VAC voltage drop!',
        actionHint: 'Press [2] Meter (VAC) → probe L1 & T1',
        why: 'A healthy closed contact drops < 0.5 VAC. Reading 25+ VAC across L1–T1 proves carbon pitting is starving the compressor and overheating the lug.',
        checkKey: 'probed_l1_t1'
      },
      {
        id: 'snap_photo',
        instruction: 'Snap a Before Wiring Photo before pulling any wires — view it via Photos (N) or Tablet [T] → Photos → Pin Reference (drag & resize like a window).',
        actionHint: 'Click "Photo [P]" on the bottom bar (or press [P])',
        why: 'Taking a quick phone photo before disconnecting wires prevents costly HERM/FAN or L1/T1 mix-ups when rewiring a contactor or dual capacitor.',
        checkKey: 'wiring_photo_snapped'
      },
      {
        id: 'loto_verify_dead',
        instruction: 'Open disconnect door, pull ON/OFF block OUT, snap on red LOTO padlock, and verify 0 VAC across L1 ↔ L2.',
        actionHint: 'Disc OFF + LOTO → Meter [2] (VAC) → probe L1 ↔ L2 (0.0 V)',
        why: 'Always prove power is genuinely dead (0 VAC) with your meter before touching any terminal or capacitor inside the cabinet.',
        checkKey: 'verify_dead_0v'
      },
      {
        id: 'discharge_cap',
        instruction: 'MANDATORY SAFETY: Discharge the dual-run capacitor before unplugging any wire! Equip Insulated Driver [1] and bridge C ↔ HERM, then C ↔ FAN (or press [BLD] on Meter).',
        actionHint: 'Equip [1] Driver → click glowing C/HERM, then C/FAN (or Meter [BLD])',
        why: 'Dual-run capacitors store a lethal 300–440 VDC charge even after the 60A disconnect is pulled and L1 ↔ L2 reads 0V. Draining both legs (HERM & FAN to C) prevents electric shock, arc flash, and ruined meters.',
        checkKey: 'cap_discharged'
      },
      {
        id: 'isolate_cap',
        instruction: 'Detach the HERM wire ([ISO] or click yellow wire) and measure CAP_HERM ↔ CAP_C in µF mode (~18 µF drifted!).',
        actionHint: 'Click [ISO] on 3D Meter → set dial to µF → probe HERM & C',
        why: 'Testing a capacitor while wired into motor windings gives skewed readings. Isolating HERM reveals whether it is outside the ±6% OEM tolerance.',
        checkKey: 'tested_cap'
      },
      {
        id: 'swap_cap',
        instruction: 'Swap the weak 45/5 µF dual-run capacitor: unplug C/HERM/FAN wires & strap screw, pull old cap to salvage mat, grab new cap beside bag, drag/click into green Ghost Socket, then open Photos (N) → Pin Reference (drag/resize) to reconnect wires accurately.',
        actionHint: '1. Unplug glowing cap terminals → 2. Driver [1] strap screw → 3. Pull old cap → 4. Tablet [T] → Van Parts → Grab New Cap → 5. Drag/click into green socket → 6. Fasten & reconnect using pinned [P] photo',
        why: 'Always unplug wires and unbolt the strap before pulling a dual capacitor so you don’t bend spades or tear insulation, and match your photo when landing C, HERM (45 µF), and FAN (5 µF).',
        checkKey: 'cap_swapped'
      },
      {
        id: 'swap_contactor',
        instruction: 'Swap the pitted Eaton C25 contactor: unplug all line/load & coil wires and 2 mount screws, pull old contactor to salvage mat, grab new C25 contactor beside bag, drag/click into green Ghost Socket, then fasten & reconnect using your pinned [P] photo (Photos (N) → Pin Reference).',
        actionHint: '1. Unplug glowing contactor terminals → 2. Driver [1] 2 mount screws → 3. Pull old contactor → 4. Tablet [T] → Van Parts → Grab New C25 Contactor → 5. Drag/click into green socket → 6. Fasten & reconnect',
        why: 'Replacing a weak capacitor without fixing a pitted contactor leaves low voltage hitting the compressor — causing overheating and a repeat breakdown callback.',
        checkKey: 'contactor_swapped'
      },
      {
        id: 'verify_closeout',
        instruction: 'Verify healthy run, reinstall cover & 4 screws, remove LOTO & turn disconnect ON, stow tools [X], zip bag [B], & sign off.',
        actionHint: 'Reinstall cover & 4 screws → LOTO OFF → Disc IN → Stow All [X] → close bag [B] → Sign Off',
        why: 'Always verify normal amperage and clean contactor pull-in with zero loose wires or missing screws before leaving the customer’s driveway.',
        checkKey: 'faults_cleared'
      }
    ]
  },
  {
    ticketId: 'OB-04',
    title: 'Ticket 4 — Pressures, Superheat/Subcooling & Closeout',
    careerTier: 1,
    customerName: 'Sunset Patio Home',
    siteType: 'residential_pad',
    ambientTempF: 95,
    elevationFt: 0,
    applianceId: 'carrier_24sca536_3ton',
    activeFaultIds: ['ac_leaking_schrader'],
    customerComplaint:
      '“Our living room won’t drop below 79°F and there’s white ice forming on the thick copper pipe by the wall. I also thought I heard a faint hissing noise outside.”',
    basePayoutUsd: 240,
    isOnboarding: true,
    linkedConceptIds: ['subcooling_superheat', 'a2l_safety_2026', 'epa_leak_rules'],
    epaLeakLogRequired: false,
    environment: makeYardTutorialEnv('OB-04', 95),
    onboardingSteps: [
      {
        id: 'hook_gauges',
        instruction: 'Hook up manifold gauges safely (A2L LH adapter!), purge hoses, and compare saturation temps vs. line temps on Tablet → PT Chart.',
        actionHint: 'Press [3] Gauges → click suction & liquid valves → purge',
        why: 'Portable R-454B cylinders use CGA-164 / CGA-166 left-hand (LH) reverse-thread valves (1/4" LH adapter required). Comparing Dew (SH) and Bubble (SC) tells you immediately if the coil is starved.',
        checkKey: 'manifold_connected'
      },
      {
        id: 'soap_test',
        instruction: 'Apply Big Blu soap bubbles to the suction Schrader port to confirm the leak.',
        actionHint: 'Press [4] Soap → click suction service valve',
        why: 'EPA Section 608 requires pinning down the exact leak source visually before recharging — “gas and go” wastes refrigerant and damages the environment.',
        checkKey: 'soap_applied'
      },
      {
        id: 'recover',
        instruction: 'Pull power OFF and recover refrigerant down to 0 psig before servicing the port.',
        actionHint: 'Disc OFF → click REC button on pad rig (or Tablet)',
        why: 'Intentionally venting regulated HFC/A2L refrigerant violates Clean Air Act §608 (up to $59,114/day penalties) and can cause frostbite.',
        checkKey: 'recovered_zero'
      },
      {
        id: 'replace_core',
        instruction: 'Replace the leaking suction Schrader core from Van Parts, evacuate to ≤ 500 µm, and run vacuum decay hold.',
        actionHint: 'Tablet [T] → Van Parts → Replace Schrader Core → click VAC then DKY on rig',
        why: 'Deep evacuation boils away trapped moisture that forms corrosive hydrofluoric acid with compressor oil. A steady ≤ 500 µm hold proves the system is tight.',
        checkKey: 'core_replaced'
      },
      {
        id: 'charge_liquid',
        instruction: 'Weigh in R-454B as LIQUID ONLY (~104 oz), verify healthy SH 10–14°F / SC 9–13°F split, stow tools [X], zip bag [B], & sign off.',
        actionHint: 'Click CHG (Liquid) on rig → verify SH/SC → Stow All [X] → close bag [B] → Sign Off in Tablet',
        why: 'R-454B is a zeotropic blend; vapor-charging fractionates the mixture, shifting glide, efficiency, and compressor cooling performance.',
        checkKey: 'faults_cleared'
      }
    ]
  }
];

/**
 * Zero-Penalty Safe "Mistake Labs" — controlled hands-on practice drills where beginners
 * intentionally trigger classic rookie mistakes using real MNA physics with $0 career penalty.
 */
export const MISTAKE_LAB_TICKETS: JobTicket[] = [
  {
    ticketId: 'LAB-01',
    title: 'Mistake Lab 1 — Live-Ω Ceramic Fuse Pop',
    careerTier: 1,
    customerName: 'Safe Training Bench ($0 Risk)',
    siteType: 'residential_pad',
    ambientTempF: 82,
    elevationFt: 0,
    applianceId: 'carrier_24sca536_3ton',
    activeFaultIds: [],
    customerComplaint:
      'Practice safely! Intentionally probe live 240V in Ohms mode to see why your meter’s ceramic fuse blows, then swap in a fresh fuse ($0 penalty).',
    basePayoutUsd: 0,
    isOnboarding: true,
    isMistakeLab: true,
    epaLeakLogRequired: false,
    environment: makeYardTutorialEnv('LAB-01', 82),
    onboardingSteps: [
      {
        id: 'lab1_open',
        instruction: 'Open the electrical bay and pull out your 3D Multimeter.',
        actionHint: 'Press [B] → [1] → remove 4 screws & cover → [2] Meter',
        why: 'Safely accessing the disconnect and electrical lugs sets up the lab.',
        checkKey: 'elec_panel_removed'
      },
      {
        id: 'lab1_pop',
        instruction: 'With 240V LIVE, switch meter dial to 200 Ω and probe DL1 ↔ DL2 to pop the ceramic fuse safely.',
        actionHint: 'Click Meter dial → Ω, then probe DL1 (RED) & DL2 (BLK)',
        why: 'Ohms mode injects a tiny battery current and expects 0V. Touching 240V ruptures the HRC ceramic fuse instantly to protect your hands.',
        checkKey: 'lab_fuse_popped'
      },
      {
        id: 'lab1_replace',
        instruction: 'Click [CLM/FUSE] on the 3D Meter to install a spare ceramic fuse.',
        actionHint: 'Click bottom-right button on 3D Meter',
        why: 'Always keep spare 600V HRC fuses in your Veto bag — and always double-check your dial position before probing live power.',
        checkKey: 'lab_fuse_replaced'
      }
    ]
  },
  {
    ticketId: 'LAB-02',
    title: 'Mistake Lab 2 — Clamp Flux Cancellation (L1+L2)',
    careerTier: 1,
    customerName: 'Safe Training Bench ($0 Risk)',
    siteType: 'residential_pad',
    ambientTempF: 88,
    elevationFt: 0,
    applianceId: 'carrier_24sca536_3ton',
    activeFaultIds: [],
    customerComplaint:
      'Discover why clamping around BOTH power wires (L1 + L2) reads ~0 A even while the compressor is humming away at 14.6 A.',
    basePayoutUsd: 0,
    isOnboarding: true,
    isMistakeLab: true,
    epaLeakLogRequired: false,
    environment: makeYardTutorialEnv('LAB-02', 88),
    onboardingSteps: [
      {
        id: 'lab2_open',
        instruction: 'Open the electrical bay and equip the 3D Clamp Multimeter.',
        actionHint: 'Press [B] → [1] → remove cover → [2] Meter',
        why: 'We need clear access to the compressor conductors while the unit runs.',
        checkKey: 'elec_panel_removed'
      },
      {
        id: 'lab2_bundle',
        instruction: 'Click [CLM/FUSE] on the 3D Meter until it clamps the paired BUNDLE_L1_L2 cable (~0.0 A!).',
        actionHint: 'Cycle [CLM/FUSE] → watch reading cancel to ~0 A',
        why: 'Equal and opposite currents inside L1 and L2 create opposite magnetic fields that cancel out inside the clamp jaw — fooling rookies into thinking the unit is off.',
        checkKey: 'lab_clamp_bundle'
      },
      {
        id: 'lab2_single',
        instruction: 'Click [CLM/FUSE] again to clamp ONLY the single W_T1_COMPC wire (~14.6 A!).',
        actionHint: 'Cycle [CLM/FUSE] → W_T1_COMPC',
        why: 'Always separate and clamp ONE single conductor at a time to measure real compressor or fan amperage accurately.',
        checkKey: 'lab_clamp_single'
      }
    ]
  },
  {
    ticketId: 'LAB-03',
    title: 'Mistake Lab 3 — Ghost Voltage Trap (10 MΩ vs. LoZ)',
    careerTier: 1,
    customerName: 'Safe Training Bench ($0 Risk)',
    siteType: 'residential_pad',
    ambientTempF: 85,
    elevationFt: 0,
    applianceId: 'carrier_24sca536_3ton',
    activeFaultIds: [],
    customerComplaint:
      'Learn how stray capacitance fools a standard 10 MΩ meter into reading ~117 VAC on a dead wire — and how LoZ clears it.',
    basePayoutUsd: 0,
    isOnboarding: true,
    isMistakeLab: true,
    epaLeakLogRequired: false,
    environment: makeYardTutorialEnv('LAB-03', 85),
    onboardingSteps: [
      {
        id: 'lab3_open',
        instruction: 'Remove the electrical access cover to access the OEM schematic sticker.',
        actionHint: 'Press [B] → [1] → remove 4 screws & cover',
        why: 'We’ll launch the Ghost Trap probe right from the live 2D Ladder Schematic.',
        checkKey: 'elec_panel_removed'
      },
      {
        id: 'lab3_ghost',
        instruction: 'Open the 2D Ladder ([L]) and click "Probe Ghost Trap" in standard VAC mode (~117 V phantom!).',
        actionHint: 'Press [L] → click "Probe Ghost Trap"',
        why: 'Standard 10 MΩ meters draw almost zero current, so capacitive coupling from nearby 240V wires shows a fake ~117 VAC reading on an open floating conductor.',
        checkKey: 'lab_ghost_10m'
      },
      {
        id: 'lab3_loz',
        instruction: 'Switch the 3D Meter dial to LoZ (low impedance) and watch the reading drop to ~0.16 V!',
        actionHint: 'Click 3D Meter dial until LoZ is selected',
        why: 'LoZ puts a ~3 kΩ load across the probes, instantly bleeding away capacitive ghost charge while leaving real energized wires at full voltage.',
        checkKey: 'lab_ghost_loz'
      }
    ]
  },
  {
    ticketId: 'LAB-04',
    title: 'Mistake Lab 4 — Unisolated Cap Skew & Safe Bleed',
    careerTier: 1,
    customerName: 'Safe Training Bench ($0 Risk)',
    siteType: 'residential_pad',
    ambientTempF: 86,
    elevationFt: 0,
    applianceId: 'carrier_24sca536_3ton',
    activeFaultIds: [],
    customerComplaint:
      'See why testing a dual-run capacitor with the HERM wire still attached gives misleading µF readings — and practice safe resistor bleeding.',
    basePayoutUsd: 0,
    isOnboarding: true,
    isMistakeLab: true,
    epaLeakLogRequired: false,
    environment: makeYardTutorialEnv('LAB-04', 86),
    onboardingSteps: [
      {
        id: 'lab4_open',
        instruction: 'Open the electrical bay and pull the 60A disconnect OFF.',
        actionHint: 'Remove cover → Disc → pull ON/OFF block OUT',
        why: 'Never test capacitance on an energized system — stored energy and line power can both destroy your meter.',
        checkKey: 'lab_disc_off'
      },
      {
        id: 'lab4_skew',
        instruction: 'Switch Meter to µF and probe CAP_HERM ↔ CAP_C while HERM is STILL connected!',
        actionHint: 'Set dial to µF → probe HERM & C before hitting [ISO]',
        why: 'Parallel motor windings distort capacitance measurements when left connected, hiding weak or drifted capacitors.',
        checkKey: 'lab_cap_skewed'
      },
      {
        id: 'lab4_iso',
        instruction: 'Bleed safely with [BLD], isolate HERM with [ISO], and re-measure true 45.0 µF.',
        actionHint: 'Click [BLD] → [ISO] → measure CAP_HERM ↔ CAP_C in µF',
        why: 'Discharging through a 20 kΩ resistor protects your hands and meter, and isolating one leg guarantees an accurate OEM ±6% tolerance check.',
        checkKey: 'lab_cap_isolated'
      }
    ]
  }
];
