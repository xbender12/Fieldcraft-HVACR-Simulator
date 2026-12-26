/**
 * Concise, plain-English HVAC/R field glossary for inline auto-peek term chips
 * inside TutorialCoach during Apprentice / Guided sessions.
 */
export const TRADE_GLOSSARY: Record<string, string> = {
  LOTO: 'Lockout/Tagout — putting your personal padlock on the open disconnect so nobody can turn 240V back on while your hands are inside.',
  'Live-Dead-Live': 'Test a known LIVE 240V source, then test your target DEAD (0V), then re-test LIVE to prove your meter didn’t lie.',
  SHUNT: 'On a 1-pole contactor, L2 connects straight through to T2 with a solid brass bar — so T2 and Cap C stay 120V hot even when off!',
  Contactor: 'An electric relay switch: a tiny 24V signal pulls the plunger closed to send heavy 240V power to the compressor and fan.',
  'Dual Capacitor': 'Two capacitors in one metal can — HERM (45 µF) gives the compressor torque; FAN (5 µF) spins the condenser fan.',
  '24V Control': 'Safe low-voltage Class 2 circuit powered by a 40VA transformer that links the thermostat, safety switches, and contactor coil.',
  '3A Fuse': 'Small purple ATC fuse that blows on purpose to protect the 24V transformer from burning out during a short circuit.',
  'Voltage Drop': 'Voltage lost across a closed switch or connection. Good closed contacts drop < 0.5V; 25V+ means burned/pitted contacts.',
  'µF': 'Microfarads — the strength rating of a capacitor. If measured µF drifts more than ±6% below nameplate, motors run hot or fail to start.',
  Superheat: 'Degrees a vapor is warmed above its boiling (Dew) point. High superheat = starved coil; low superheat = risk of liquid flooding compressor.',
  Subcooling: 'Degrees liquid refrigerant is cooled below its condensing (Bubble) point. Used to confirm proper charge on TXV systems.',
  'Microns (µm)': 'Deep vacuum pressure units (1,000 µm = 1 mmHg). HVAC systems must hold ≤ 500 µm to boil out moisture and prove zero leaks.',
  'A2L / R-454B': 'Low-GWP mildly flammable refrigerant blend. Cylinders use left-hand threads and MUST be charged strictly as LIQUID.',
  'Schrader Core': 'Tiny spring-loaded valve pin inside service ports (like a car tire stem) that seals refrigerant until hoses depress it.',
  Thermopile: 'A bundle of thermocouples heated by the standing pilot flame that self-generates ~500–750 mV DC to power the gas valve — zero wall outlet needed!',
  'Hi-Limit 450°F': 'Manual-reset safety snap switch (PP10084) wired in series to kill gas before oil reaches fire temperature. Requires ~45°F cooldown (< 405°F) to reset.',
  'Millivolts (mV)': 'Thousandths of a volt (1,000 mV = 1 V). Because a fryer gas valve runs on ~350–650 mV DC, even a 0.5 Ω corroded spade steals enough voltage to shut it down.',
  'NFPA 54': 'The National Fuel Gas Code — mandates shutting gas off before servicing valves, leak-testing disturbed unions with non-corrosive soap, and never using open flames.'
};

export function getTermsForStep(checkKey: string, isPitco = false): string[] {
  if (isPitco) {
    switch (checkKey) {
      case 'bag_placed':
        return ['Thermopile', 'NFPA 54'];
      case 'fry_door_opened':
        return ['Thermopile', 'Hi-Limit 450°F', 'NFPA 54'];
      case 'schematic_opened':
        return ['Millivolts (mV)', 'Thermopile', 'Hi-Limit 450°F'];
      case 'wiring_photo_snapped':
        return ['Millivolts (mV)', 'NFPA 54'];
      case 'fry_probed_oc_mv':
      case 'fry_probed_loaded_mv':
        return ['Thermopile', 'Millivolts (mV)'];
      case 'fry_probed_series_drop':
        return ['Millivolts (mV)', 'Voltage Drop', 'Hi-Limit 450°F'];
      case 'fry_gas_off':
        return ['NFPA 54', 'Hi-Limit 450°F'];
      case 'fry_fault_repaired':
        return ['Thermopile', 'Hi-Limit 450°F', 'NFPA 54'];
      case 'fry_returned_to_service':
        return ['NFPA 54', 'Thermopile'];
      default:
        return ['Thermopile', 'Millivolts (mV)', 'NFPA 54'];
    }
  }
  switch (checkKey) {
    case 'bag_placed':
    case 'driver_equipped':
      return ['Contactor', 'Dual Capacitor'];
    case 'elec_panel_removed':
      return ['Contactor', 'Dual Capacitor', 'SHUNT'];
    case 'disc_off_loto':
      return ['LOTO', 'SHUNT'];
    case 'verify_dead_0v':
      return ['LOTO', 'Live-Dead-Live', 'SHUNT'];
    case 'live_dead_live':
      return ['Live-Dead-Live', 'LOTO', 'Voltage Drop'];
    case 'schematic_opened':
      return ['24V Control', '3A Fuse', 'SHUNT'];
    case 'probed_coil':
      return ['24V Control', 'Contactor', '3A Fuse'];
    case 'fuse_replaced':
      return ['3A Fuse', '24V Control'];
    case 'cap_swapped':
      return ['Dual Capacitor', 'µF'];
    case 'contactor_swapped':
      return ['Contactor', 'SHUNT', 'Voltage Drop'];
    case 'probed_l1_t1':
      return ['Voltage Drop', 'Contactor'];
    case 'wiring_photo_snapped':
      return ['Contactor', 'Dual Capacitor', 'SHUNT'];
    case 'returned_to_service':
      return ['LOTO', 'Live-Dead-Live'];
    case 'cap_discharged':
      return ['Dual Capacitor', 'LOTO'];
    case 'tested_cap':
      return ['µF', 'Dual Capacitor'];
    case 'manifold_connected':
      return ['A2L / R-454B', 'Superheat', 'Subcooling'];
    case 'soap_applied':
      return ['Schrader Core', 'A2L / R-454B'];
    case 'recovered_zero':
      return ['A2L / R-454B', 'Microns (µm)'];
    case 'core_replaced':
      return ['Schrader Core', 'Microns (µm)'];
    case 'faults_cleared':
      return ['Superheat', 'Subcooling', 'A2L / R-454B'];
    case 'fry_door_opened':
      return ['Thermopile', 'Hi-Limit 450°F', 'NFPA 54'];
    case 'fry_probed_oc_mv':
    case 'fry_probed_loaded_mv':
      return ['Thermopile', 'Millivolts (mV)'];
    case 'fry_probed_series_drop':
      return ['Millivolts (mV)', 'Voltage Drop', 'Hi-Limit 450°F'];
    case 'fry_gas_off':
      return ['NFPA 54', 'Hi-Limit 450°F'];
    case 'fry_fault_repaired':
      return ['Thermopile', 'Hi-Limit 450°F', 'NFPA 54'];
    case 'fry_returned_to_service':
      return ['NFPA 54', 'Thermopile'];
    default:
      return ['LOTO', 'Superheat'];
  }
}
