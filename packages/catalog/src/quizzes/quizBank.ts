import { QuizItem } from '@hvac/schema';

export const QUIZ_BANK: QuizItem[] = [
  {
    id: 'q-ldl-1',
    track: 'electrical_ladder',
    conceptId: 'live_dead_live',
    question: 'In the NFPA 70E Live-Dead-Live verification procedure, what is the correct sequence before touching dead terminals?',
    choices: [
      'Test dead → switch to Ω → test live',
      'Test known live source → verify 0 V on target → re-test known live source',
      'Pull disconnect → touch ground → switch to µF',
      'Check wire colors → shut off breaker → start working'
    ],
    correctIndex: 1,
    explanation: 'Re-testing on a known live source proves the multimeter did not fail during the zero-voltage measurement. Under NFPA 70E Art. 120.6(7), Live–Dead–Live is mandatory at each point of work (phase-to-phase AND phase-to-ground) for exposed parts ≥50 V.',
    authoritativeCitation: 'NFPA 70E 2024/2027 Art. 120.6(7)'
  },
  {
    id: 'q-ghost-1',
    track: 'electrical_ladder',
    conceptId: 'ghost_voltage_loz',
    question: 'A 10 MΩ DMM reads 117 VAC on a disconnected wire running parallel to a live 120 VAC cable. Switching to a 3 kΩ LoZ meter reads 0.16 VAC. Why?',
    choices: [
      'The LoZ meter battery is dying',
      'The low-impedance load bleeds off harmless stray capacitive coupling',
      'The wire gained voltage during the switch',
      '24V transformers always read 117 VAC without load'
    ],
    correctIndex: 1,
    explanation: 'High-impedance 10 MΩ meters cannot bleed off tiny microamp currents coupled through stray conduit capacitance (~1.2 nF). A 3 kΩ LoZ load collapses ghost voltage immediately.',
    authoritativeCitation: 'Fluke Dual-Impedance Field Guide / NFPA 70E'
  },
  {
    id: 'q-contactor-1',
    track: 'electrical_ladder',
    conceptId: 'voltage_drop_switches',
    question: 'What voltage should a multimeter read across a clean, closed, energized switch or contactor pole?',
    choices: ['240 VAC', '120 VAC', '0 VAC (under ~1.5 VAC maximum)', '24 VAC'],
    correctIndex: 2,
    explanation: 'A clean closed switch acts like a continuous wire (near 0 Ω), so voltage drop across it is ~0 V. Drops > 1.5 VAC indicate pitted or corroded contacts.',
    authoritativeCitation: 'ANSI/IEEE 315 / Field Electrical Diagnostics'
  },
  {
    id: 'q-contactor-2',
    track: 'electrical_ladder',
    conceptId: 'contactor_diagnostics',
    question: 'On a 1-pole + shunt residential AC contactor with the 24V coil de-energized, is T2 safe to touch?',
    choices: [
      'Yes, both legs are disconnected',
      'No — L2 is permanently shunted to T2 and remains live at 120 V to ground',
      'Only if the condenser fan is stopped',
      'Yes, after 5 seconds'
    ],
    correctIndex: 1,
    explanation: 'On a 1-pole + shunt contactor, only L1↔T1 breaks via the plunger. T2 remains energized whenever the pull-out disconnect is closed!',
    authoritativeCitation: 'Eaton C25 Definite Purpose Contactor Spec'
  },
  {
    id: 'q-cap-1',
    track: 'electrical_ladder',
    conceptId: 'capacitor_testing',
    question: 'Why must you disconnect at least one wire from HERM or FAN before measuring capacitance (µF)?',
    choices: [
      'To make the capacitor charge faster',
      'Connected parallel motor windings distort the meter’s AC test current and skew the µF reading',
      'To prevent the outdoor fan from spinning backwards',
      'Digital meters refuse to turn on otherwise'
    ],
    correctIndex: 1,
    explanation: 'Meters compute C = Im(Y)/ω from injected test current. Parallel inductive windings alter admittance and produce inaccurate readings. Typical run caps carry a ±5% nameplate rating and are condemned if >±6% off rated value (e.g., 45 µF below 42.3 µF).',
    authoritativeCitation: 'UL 810 / HVAC/R Electrical Diagnostics Standard'
  },
  {
    id: 'q-cap-2',
    track: 'electrical_ladder',
    conceptId: 'capacitor_testing',
    question: 'How should a stored charge on a 440V dual-run capacitor be safely discharged before testing Ω or µF?',
    choices: [
      'Short HERM to C with an insulated screwdriver',
      'Use a 20 kΩ / 5 W bleed resistor across the terminals',
      'Touch both terminals with wet fingers',
      'Switch the meter directly to Ω mode'
    ],
    correctIndex: 1,
    explanation: 'Dead-shorting with a screwdriver causes an arc flash and welds/damages capacitor plates; a 20 kΩ/5 W resistor bleeds energy safely.',
    authoritativeCitation: 'UL 810 Capacitor Safety Practice'
  },
  {
    id: 'q-csr-1',
    track: 'electrical_ladder',
    conceptId: 'compressor_csr',
    question: 'On a hot single-phase scroll compressor, C–S reads OL, C–R reads OL, and S–R reads 3.0 Ω. What is the diagnosis?',
    choices: [
      'Both windings burned open simultaneously',
      'Internal thermal overload on the Common (C) leg is open — cool & find root cause',
      'Compressor is completely healthy and ready to start',
      'Run capacitor is shorted to ground'
    ],
    correctIndex: 1,
    explanation: 'Because S–R remains intact (R_CS + R_CR), the windings themselves are continuous and only the internal Common overload has tripped open.',
    authoritativeCitation: 'Copeland Application Engineering Bulletin AE4-1294'
  },
  {
    id: 'q-fuse-1',
    track: 'electrical_ladder',
    conceptId: 'transformer_va_fuse',
    question: 'A 40 VA, 24V control transformer can supply approximately how many amps continuously before overloading?',
    choices: ['0.50 A', '1.67 A', '3.13 A', '10.0 A'],
    correctIndex: 1,
    explanation: 'I = S / V = 40 VA / 24 V = 1.67 A steady-state secondary current.',
    authoritativeCitation: 'Class 2 Transformer Rating Fundamentals'
  },
  {
    id: 'q-shsc-1',
    track: 'epa608_type2',
    conceptId: 'subcooling_superheat',
    question: 'When calculating superheat and subcooling for a zeotropic blend like R-454B (~2.3°F glide), which saturation curves must be used?',
    choices: [
      'Bubble for both superheat and subcooling',
      'Dew for superheat (vapor); Bubble for subcooling (liquid)',
      'Bubble for superheat; Dew for subcooling',
      'Temperature glide does not affect PT charts'
    ],
    correctIndex: 1,
    explanation: 'Always use Dew point when working with vapor (superheat) and Bubble point when working with liquid (subcooling).',
    authoritativeCitation: 'NIST REFPROP / Chemours R-454B PT Chart'
  },
  {
    id: 'q-a2l-1',
    track: 'a2l_r290',
    conceptId: 'a2l_safety_2026',
    question: 'What thread orientation and charging method are required for portable A2L R-454B service cylinders?',
    choices: [
      'Right-hand thread; charge as vapor only',
      'Left-hand reverse thread (CGA 164 / CGA 166; 1/4" LH adapter); charge strictly as liquid',
      'Right-hand thread; charge upside-down or upright interchangeably',
      'Quick-disconnect flare; vent cylinder before storing'
    ],
    correctIndex: 1,
    explanation: 'Per AHRI Guideline N, A2L cylinders are light green-gray with a red shoulder/band, fitted with left-hand (LH) reverse-thread valves (CGA 164 / CGA 166) and resettable pressure relief valves (never rupture discs). R-454B is a zeotropic blend and must be charged strictly as liquid.',
    authoritativeCitation: 'UL 60335-2-40 (4th Ed.) / AHRI Guideline N'
  },
  {
    id: 'q-a2l-2',
    track: 'a2l_r290',
    conceptId: 'a2l_safety_2026',
    question: 'At what concentration does an UL 60335-2-40 Refrigerant Detection System (RDS) activate mitigation blower mode?',
    choices: ['5% of LFL', '25% of LFL', '75% of LFL', '100% of LFL'],
    correctIndex: 1,
    explanation: 'Under UL 60335-2-40 Annex LL, the RDS detector signals within ≤30 s at 25% LFL (+0%, −1%) and within ≤15 s locks out compressor/ignition calls while forcing indoor circulation airflow for ≥5 min (Carrier Puron Advance holds ≥10 min + 5-min ON delay). R-454B RCL is 3.1 lb/1,000 ft³.',
    authoritativeCitation: 'UL 60335-2-40 (4th Ed.) Annex LL / ASHRAE 15-2022'
  },
  {
    id: 'q-epa-1',
    track: 'epa608_core',
    conceptId: 'epa_leak_rules',
    question: 'Under the EPA AIM Act rule effective January 1, 2026 (40 CFR Part 84 Subpart C), what full charge triggers mandatory HFC leak-repair rules?',
    choices: ['50 pounds or more', '15 pounds or more (GWP > 53)', '5 pounds or less', '100 pounds or more'],
    correctIndex: 1,
    explanation: 'Effective January 1, 2026, EPA lowered the leak-repair threshold from 50 lb ODS to 15 lb for covered commercial refrigeration, chillers, and IPR (GWP > 53). Under 40 CFR 84.106(a)(3)(ii), residential and light-commercial AC/heat pump subsectors are explicitly exempt.',
    authoritativeCitation: '40 CFR 84.106(a)(3)(ii) (eff. Jan 1, 2026)'
  },
  {
    id: 'q-epa-2',
    track: 'epa608_core',
    conceptId: 'epa_leak_rules',
    question: 'What are the 2026 EPA annual leak-rate repair triggers for Comfort Cooling, Commercial Refrigeration, and IPR?',
    choices: ['5% / 10% / 15%', '10% / 20% / 30%', '15% / 25% / 35%', '20% / 30% / 40%'],
    correctIndex: 1,
    explanation: 'Exceeding 10% (comfort/transport/other), 20% (commercial refrigeration), or 30% (IPR) triggers a 30-day repair clock (120 days for IPR shutdown).',
    authoritativeCitation: '40 CFR 84.106(c)'
  },
  {
    id: 'q-epa-3',
    track: 'epa608_core',
    conceptId: 'epa_leak_rules',
    question: 'An appliance leaking ≥125% of its full charge in a calendar year mandates which federal report?',
    choices: [
      'No report needed if repaired within 1 year',
      'An EPA HAWK chronic leak report due by March 1 of the next year',
      'Monthly phone call to the local fire marshal',
      'Immediate scrapping of the compressor'
    ],
    correctIndex: 1,
    explanation: 'Chronic leakers ≥125% of full charge in a calendar year must file an EPA HAWK report by March 1 of the following year (first CY 2026 reports due March 1, 2027), retaining all service and verification records ≥3 years.',
    authoritativeCitation: '40 CFR 84.106(j)'
  },
  {
    id: 'q-r290-1',
    track: 'a2l_r290',
    conceptId: 'a2l_safety_2026',
    question: 'Under EPA SNAP Rule 26 and UL 60335-2-89 (2nd Ed.), what is the per-circuit R-290 propane charge ceiling for a closed-door commercial cabinet?',
    choices: ['150 g', '304 g (8 × LFL)', '494 g (13 × LFL)', '1,000 g'],
    correctIndex: 1,
    explanation: 'SNAP Rule 26 (89 FR 50410) raised closed-door/drawer R-290 limits from 150 g to 304 g (8×LFL) and open display cases without doors to 494 g (13×LFL; household remains 57 g). Retrofits are illegal, 40 CFR 82.154(a)(1) exempts small venting safely clear of ignition, and servicing requires tubing cutters only plus dry N₂ purge–evacuate–purge.',
    authoritativeCitation: 'EPA SNAP Rule 26 (89 FR 50410) / UL 60335-2-89 (2nd Ed.)'
  },
  {
    id: 'q-drier-1',
    track: 'epa608_type2',
    conceptId: 'restricted_drier',
    question: 'What temperature drop (ΔT) across a liquid-line filter drier confirms a restriction?',
    choices: ['0°F', 'Greater than 2°F', 'Exactly 25°F only', 'Filter driers never show a temperature drop'],
    correctIndex: 1,
    explanation: 'A clean liquid-line drier shows ~0°F ΔT; a drop >2°F indicates flashing across an internal restriction. Always cut out the old drier with a tubing cutter (never unsweat, which releases trapped moisture/acid).',
    authoritativeCitation: 'Sporlan / Carrier OEM Service Standard'
  },
  {
    id: 'q-airflow-1',
    track: 'epa608_type2',
    conceptId: 'condenser_airflow',
    question: 'How does a heavily matted condenser coil (70% cottonwood blockage) affect system pressures and compressor amps?',
    choices: [
      'Drops head pressure and lowers amp draw',
      'Raises head pressure sharply and increases compressor RLA/amp draw',
      'Only affects the thermostat batteries',
      'Makes the suction line freeze solid immediately'
    ],
    correctIndex: 1,
    explanation: 'Loss of condenser airflow degrades coil UA, forcing higher condensing saturation temperature, higher compression ratio, elevated head pressure, and higher shaft load amps.',
    authoritativeCitation: 'ASHRAE Vapor-Compression Fundamentals'
  },
  {
    id: 'q-ladder-1',
    track: 'electrical_ladder',
    conceptId: 'ladder_schematics',
    question: 'In standard ANSI/NEMA ladder diagrams, contacts (NO/NC) are always drawn in which state?',
    choices: [
      'Energized operating state',
      'De-energized / shelf state',
      'Half-closed midpoint',
      'Whatever state the previous technician left them in'
    ],
    correctIndex: 1,
    explanation: 'By convention, every switch and relay contact on an ANSI/IEEE 315 ladder schematic is drawn in its de-energized shelf state.',
    authoritativeCitation: 'ANSI/IEEE 315 / NEMA Schematic Standard'
  },
  {
    id: 'q-mv-1',
    track: 'hot_side_mv',
    conceptId: 'millivolt_diagnostics',
    question: 'A Pitco SG14 gas fryer thermopile reads 650 mV open-circuit, but drops to 187 mV across the gas valve coil under load while reading 257 mV across the high-limit switch. What is faulty?',
    choices: [
      'The thermopile is dead and must be replaced',
      'High resistance (corroded spade/switch) in the high-limit safety loop',
      'Natural gas pressure is too high',
      'The main burner orifice is missing'
    ],
    correctIndex: 1,
    explanation: 'A clean closed switch drops ~0 mV. Dropping 257 mV across the high-limit starves the gas valve below its ~200 mV pull-in threshold.',
    authoritativeCitation: 'Pitco SG14 Millivolt Diagnostic Manual'
  },
  {
    id: 'q-brazing-1',
    track: 'epa608_type2',
    conceptId: 'restricted_drier',
    question: 'What dry-nitrogen flow rate should be used while brazing copper refrigeration tubing to prevent copper-oxide scale?',
    choices: ['0 SCFH (never purge)', '3–6 SCFH continuous trickle', '80 SCFH full blast', '500 psi static'],
    correctIndex: 1,
    explanation: 'Flowing 3–6 SCFH of dry nitrogen displaces oxygen without blowing molten silver-alloy braze out of the joint.',
    authoritativeCitation: 'Western VN-500 / Copper Tube Handbook'
  },
  {
    id: 'q-loto-1',
    track: 'electrical_ladder',
    conceptId: 'loto_safety',
    question: 'Under OSHA 1910.147 Lockout/Tagout, who is authorized to remove a personal red padlock from a 60A pull-out disconnect, and what must happen before signing off a completed job?',
    choices: [
      'Any homeowner or helper may cut the lock off when done',
      'Only the technician who applied the lock removes it, then restores the disconnect block ON and closes the enclosure door',
      'Leave the red padlock installed overnight so the next crew sees it',
      'Push the disconnect block IN while the padlock stays attached'
    ],
    correctIndex: 1,
    explanation: 'OSHA 1910.147(e) mandates inspecting and fastening all guards/screws ((e)(1)), clearing and notifying personnel ((e)(2)), and exclusive personal removal of your LOTO padlock ((e)(3)) before reinserting the disconnect block and latching the NEMA 3R door.',
    authoritativeCitation: 'OSHA 29 CFR 1910.147(d)–(e)'
  },
  {
    id: 'q-workmanship-1',
    track: 'electrical_ladder',
    conceptId: 'workmanship_bag',
    question: 'Why do technicians stage fasteners in a magnetic parts tray, reinstall all 5/16" panel screws, and stow active tools before leaving a residential condenser?',
    choices: [
      'Only to make the work truck lighter',
      'Missing screws allow rain/contact hazards and cabinet vibration callbacks, and lost tools risk damage or electrocution',
      'The condenser cannot start unless all 4 screws are magnetized',
      'Electrical access panels are optional on outdoor units'
    ],
    correctIndex: 1,
    explanation: 'Unfastened panels expose live 240V terminals to weather and children, rattle loudly during operation, and leaving tools inside/beside equipment causes callbacks, equipment damage, and safety hazards.',
    authoritativeCitation: 'OEM Service Manual / NFPA 70E'
  },
  {
    id: 'q-fan-cap-1',
    track: 'electrical_ladder',
    conceptId: 'fan_cap_failure',
    question: 'If the 5 µF FAN section of a dual-run capacitor opens while the 45 µF HERM section remains healthy, how does a residential split AC behave?',
    choices: [
      'Both compressor and outdoor fan stay silent',
      'The condenser fan stalls (may hum/stutter) while the compressor keeps running, spiking head pressure toward HPS trip',
      'The outdoor fan spins backwards at double speed',
      'Suction pressure drops into deep vacuum instantly'
    ],
    correctIndex: 1,
    explanation: 'Without the 5 µF start/run phase shift, the PSC condenser fan cannot turn. The compressor still runs, rejecting heat into a stagnant coil, which drives head pressure sharply upward until the HPS (610 psig) or thermal overload trips.',
    authoritativeCitation: 'OEM PSC Motor & Condenser Diagnostics'
  },
  {
    id: 'q-epa-608-2026',
    track: 'epa608_type2',
    conceptId: 'epa_608_recovery',
    question: 'Under EPA Section 608 and the August 2026 ESCO 10th Edition test bank, what is the required recovery vacuum level for a high-pressure Type II appliance holding less than 200 lb of refrigerant (using post-Nov 15, 1993 gear)?',
    choices: ['25 mm Hg absolute', '0 in. Hg (0 psig)', '10 in. Hg vacuum', '15 in. Hg vacuum'],
    correctIndex: 1,
    explanation: 'High-pressure appliances <200 lb require 0 in. Hg (0 psig) recovery (≥200 lb requires 10 in. Hg; Type I small appliances require 90%/80% or 4 in. Hg). The updated Aug 28, 2026 test bank retires the 2018 exam by Jan 1, 2027.',
    authoritativeCitation: '40 CFR 82.156 / ESCO 10th Ed. (Aug 2026)'
  },
  {
    id: 'q-mv-2',
    track: 'hot_side_mv',
    conceptId: 'thermopile_oc_load',
    question: 'On a Pitco SG14 standing-pilot gas fryer, what distinguishes a healthy 750 mV thermopile from a weak degraded thermopile?',
    choices: [
      'Healthy reads 120 VAC open-circuit and 24 VAC under load',
      'Healthy generates ~500–750 mV OC and holds ≥325 mV under main-valve load; a weak one collapses below ~200 mV when the 2.0 Ω main coil engages',
      'Both read 0 mV until the main burner ignites',
      'Healthy drops to 0 mV under load while a weak one stays at 650 mV'
    ],
    correctIndex: 1,
    explanation: 'A healthy 60125501 thermopile develops ~500–750 mV open-circuit (TP↔TH_TP) and stays ≥325 mV under load so the main gas valve pulls in cleanly (≥200 mV). Elevated internal resistance causes a weak thermopile to hold the pilot magnet at idle yet collapse <200 mV under the 2.0 Ω main coil load.',
    authoritativeCitation: 'Pitco SG14 Service Manual / Robertshaw 7000MVRLC Spec'
  },
  {
    id: 'q-mv-3',
    track: 'hot_side_mv',
    conceptId: 'millivolt_voltage_drop',
    question: 'While the main burners are calling on a millivolt fryer, you measure >50–100 mV DC directly across the two terminals of a closed safety switch or spade connection. What does that indicate?',
    choices: [
      'Normal operating voltage drop across any closed switch',
      'Excessive contact or spade resistance (corrosion/oxidation) starving the main gas valve coil',
      'Gas supply manifold pressure is above 10.0" W.C.',
      'The thermopile polarity is reversed'
    ],
    correctIndex: 1,
    explanation: 'In a self-powered millivolt loop carrying ~120–160 mA, a clean closed switch drops only a few millivolts (~10–25 mV). Dropping >50–100 mV across a closed switch or spade steals voltage from the 2.0 Ω main operator coil and confirms high resistance from corrosion or a loose crimp.',
    authoritativeCitation: 'Pitco SG14 Millivolt Diagnostic Manual'
  },
  {
    id: 'q-mv-4',
    track: 'hot_side_mv',
    conceptId: 'fryer_hi_limit',
    question: 'A Pitco SG14 manual-reset Hi-Limit (PP10084) trips at 450°F ±15°F. What is the correct technician procedure before returning the fryer to service?',
    choices: [
      'Immediately pry the red button in with a screwdriver and leave',
      'Jumper across HL_1 and HL_2 permanently so lunch rush stays on',
      'Allow ~45°F cooldown below 450°F to reset, then diagnose the runaway root cause (e.g., welded operating thermostat or low oil) instead of blindly resetting',
      'Turn the operating thermostat dial up to 400°F to burn off the fault'
    ],
    correctIndex: 2,
    explanation: 'The PP10084 hi-limit protects against grease fires and requires roughly a 45°F cooldown (below ~405°F) before it can mechanically reset. Never blindly reset or bypass a safety limit—always identify why oil overheated first.',
    authoritativeCitation: 'Pitco PP10084 Manual / ANSI Z83.11'
  },
  {
    id: 'q-mv-5',
    track: 'hot_side_mv',
    conceptId: 'pilot_flame_impingement',
    question: 'What pilot flame shape and position correctly heats a standing-pilot gas fryer thermopile?',
    choices: [
      'A tall, lazy yellow flame flickering past the gas valve body',
      'A crisp, hard blue inner cone enveloping the top 3/8"–1/2" of the thermopile tip',
      'A tiny blue bead barely touching the bottom base nut',
      'Any orange flame as long as it relights within 30 seconds'
    ],
    correctIndex: 1,
    explanation: 'A crisp blue cone enveloping the top 3/8"–1/2" of the thermopile tip maximizes junction temperature and resists kitchen exhaust-hood drafts. A lazy yellow flame from a clogged orifice cools the tip, dropping mV output unpredictably.',
    authoritativeCitation: 'Pitco SG14 Installation & Pilot Adjustment Guide'
  },
  {
    id: 'q-mv-6',
    track: 'hot_side_mv',
    conceptId: 'nfpa54_gas_pressure',
    question: 'Under NFPA 54 and OEM specs for a Pitco SG14 fryer, what are the correct manifold gas pressures and leak-check method after servicing gas unions?',
    choices: [
      '4.0" W.C. NG / 10.0" W.C. LP; leak-check unions with a non-corrosive soap solution such as Big Blu',
      '10.0" W.C. NG / 4.0" W.C. LP; leak-check unions with a lit match',
      '14.0" W.C. NG / 14.0" W.C. LP; no leak check needed on threaded pipe',
      '0.5" W.C. NG / 2.0" W.C. LP; spray ammonia-based window cleaner on brass fittings'
    ],
    correctIndex: 0,
    explanation: 'Pitco SG14 manifold pressure is 4.0" W.C. for Natural Gas (7–9" W.C. inlet supply) and 10.0" W.C. for LP (11–13" W.C. inlet supply). NFPA 54 prohibits open flames for leak detection—always use an approved non-corrosive leak-detecting soap solution.',
    authoritativeCitation: 'NFPA 54 / Pitco SG14 OEM Nameplate Spec'
  },
  {
    id: 'q-mv-7',
    track: 'hot_side_mv',
    conceptId: 'fryer_drain_interlock',
    question: 'Why is a drain-valve safety interlock switch wired in series with the millivolt thermostat loop on a commercial fryer?',
    choices: [
      'To raise the oil temperature automatically during filtering',
      'To interrupt millivolt power to the main gas valve whenever the drain valve is open, preventing dry-fired heat tubes and grease fires',
      'To boost the thermopile output from 650 mV to 1,200 mV',
      'To shut off the kitchen Type I exhaust hood'
    ],
    correctIndex: 1,
    explanation: 'Wiring the drain-valve interlock in series with the operating thermostat breaks the main-burner millivolt loop while the drain is open—or if the switch is misaligned/failed open—so exposed heat tubes cannot ignite residual oil vapors.',
    authoritativeCitation: 'ANSI Z83.11 / Commercial Gas Fryer Safety Standard'
  }
];
