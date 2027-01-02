import { JobTicket, ScenarioEnvironmentConfig, WALKIN_COOLER_APPLIANCE_ID } from '@hvac/schema';

function makeWalkinEnv(ticketId: string, ambientTempF = 86): ScenarioEnvironmentConfig {
  return {
    seed: `TUTORIAL-${ticketId}`,
    seedSource: 'tutorial_fixed',
    layoutPreset: 'wide_chain_cookline',
    unitPlacementSlot: 'walkin_pad',
    season: 'summer',
    timeOfDay: 'midday',
    weather: 'clear',
    ambientTempF,
    calendarDateLabel: 'Jun 15'
  };
}

/**
 * 3-Ticket Guided Commercial Medium-Temp Walk-In Cooler Onboarding Suite (`WIC-01`–`WIC-03`)
 * plus the open-ended `WALKIN_SANDBOX_TICKET`.
 */
export const WALKIN_ONBOARDING_TICKETS: JobTicket[] = [
  {
    ticketId: 'WIC-01',
    title: 'Walk-In 1 — Pump-Down Cycle & Solenoid Check',
    careerTier: 2,
    customerName: 'Harbor Market Walk-In',
    siteType: 'walk_in_storage',
    ambientTempF: 86,
    elevationFt: 0,
    applianceId: WALKIN_COOLER_APPLIANCE_ID,
    refrigerantOverride: 'R-404A',
    activeFaultIds: ['wic_solenoid_coil_open'],
    customerComplaint:
      '“Our walk-in produce cooler crept up to 52°F overnight. The inside fans are still blowing cool-ish air, but the rooftop unit won’t kick on at all.”',
    basePayoutUsd: 135,
    isOnboarding: true,
    linkedConceptIds: ['pump_down_sequence', 'coil_resistance'],
    epaLeakLogRequired: false,
    environment: makeWalkinEnv('WIC-01', 86),
    onboardingSteps: [
      {
        id: 'wic1_bag',
        instruction: 'Stage your Tool Bag beside the walk-in cooler.',
        actionHint: 'Press [B] (or click SET BAG [B]) to stage your Tool Bag',
        why: 'Keep tools clear of the walk-in door swing before tracing both indoor and condensing unit circuits.',
        checkKey: 'bag_placed'
      },
      {
        id: 'wic1_schematic',
        instruction: 'Open the two-zone Walk-In Ladder Schematic to trace TIMER_4 → Room Stat → Liquid-Line Solenoid.',
        actionHint: 'Press [L] or click "L: Schematic"',
        why: 'On a pump-down cooler, the room thermostat powers the liquid-line solenoid—NOT the compressor contactor directly.',
        checkKey: 'schematic_opened'
      },
      {
        id: 'wic1_probe_sol',
        instruction: 'Check 240 VAC across SOL_1 ↔ SOL_2 to prove power is reaching the solenoid coil.',
        actionHint: 'Press [2] Meter → VAC_600 → probe SOL_1 & SOL_2',
        why: 'Seeing 240 VAC on a dead coil with 0.0 A proves the upstream clock and room thermostat are closed and the coil itself is open.',
        checkKey: 'wic_probed_solenoid'
      },
      {
        id: 'wic1_loto_swap',
        instruction: 'Pull disconnect, install LOTO padlock, snap a wiring photo [P], and replace the Liquid-Line Solenoid Valve.',
        actionHint: 'Disconnect OFF → LOTO → Photo [P] → Tablet [T] Van Parts → Solenoid Valve',
        why: 'Lockout/Tagout and a quick photo protect you from 240V shock and miswiring when replacing electrical valves.',
        checkKey: 'wic_solenoid_repaired'
      },
      {
        id: 'wic1_rts',
        instruction: 'Remove LOTO, restore power, close all doors/covers, stow tools [X], and sign off.',
        actionHint: 'Restore power → close panels/door → Stow All [X] → Tablet [T] Sign Off',
        why: 'Verify the cooler drops back into active cooling before signing off a commercial food-storage call.',
        checkKey: 'wic_returned_to_service'
      }
    ]
  },
  {
    ticketId: 'WIC-02',
    title: 'Walk-In 2 — Evaporator Airflow & Icing',
    careerTier: 2,
    customerName: 'Canal Street Deli Cooler',
    siteType: 'walk_in_storage',
    ambientTempF: 84,
    elevationFt: 0,
    applianceId: WALKIN_COOLER_APPLIANCE_ID,
    refrigerantOverride: 'R-404A',
    activeFaultIds: ['wic_evap_fan_failed', 'wic_evap_coil_iced'],
    customerComplaint:
      '“There’s thick white frost choking the ceiling unit inside the deli cooler and the food is sitting around 49°F.”',
    basePayoutUsd: 150,
    isOnboarding: true,
    linkedConceptIds: ['airflow_icing', 'off_cycle_defrost'],
    epaLeakLogRequired: false,
    environment: makeWalkinEnv('WIC-02', 84),
    onboardingSteps: [
      {
        id: 'wic2_open',
        instruction: 'Open the walk-in door and inspect the iced ceiling evaporator coil & fan guard.',
        actionHint: 'Click the Walk-In Door (or press [E] while aiming at the door) to swing it open',
        why: 'Visual airflow inspection immediately separates an iced coil / dead fan from a refrigerant leak.',
        checkKey: 'wic_door_opened'
      },
      {
        id: 'wic2_deice',
        instruction: 'De-ice the heavily frosted evaporator coil completely before restoring airflow.',
        actionHint: 'Tablet [T] → Van Parts → De-Ice Evaporator Coil',
        why: 'Replacing a fan motor behind a solid ice blanket still blocks air across the fins and risks liquid floodback.',
        checkKey: 'wic_coil_deiced'
      },
      {
        id: 'wic2_swap_fan',
        instruction: 'Pull disconnect, apply LOTO, snap Photo [P], and swap the failed Evaporator Fan Motor.',
        actionHint: 'Disconnect OFF → LOTO → Photo [P] → Tablet [T] Van Parts → Evap Fan Motor',
        why: 'Zero amps with 240 VAC across EFAN_1/EFAN_2 confirms an open motor winding.',
        checkKey: 'wic_evap_fan_repaired'
      },
      {
        id: 'wic2_rts',
        instruction: 'Restore power, confirm both fans run & coil stays clear, stow tools [X], and sign off.',
        actionHint: 'Restore power → close panels/door → Stow All [X] → Sign Off',
        why: 'Confirming airflow across the dry coil prevents repeat icing callbacks.',
        checkKey: 'wic_returned_to_service'
      }
    ]
  },
  {
    ticketId: 'WIC-03',
    title: 'Walk-In 3 — R-448A Multi-Refrigerant & Head Pressure',
    careerTier: 2,
    customerName: 'Riverfront Butcher Walk-In (R-448A)',
    siteType: 'walk_in_storage',
    ambientTempF: 94,
    elevationFt: 5280,
    applianceId: WALKIN_COOLER_APPLIANCE_ID,
    refrigerantOverride: 'R-448A',
    activeFaultIds: ['wic_dirty_condenser', 'wic_low_charge'],
    customerComplaint:
      '“This R-448A retrofit cooler runs nonstop on hot afternoons and the sight glass looks bubbly. Check the rooftop unit too.”',
    basePayoutUsd: 185,
    isOnboarding: true,
    linkedConceptIds: ['superheat_dew', 'subcooling_bubble', 'high_head_pressure'],
    epaLeakLogRequired: false,
    environment: {
      ...makeWalkinEnv('WIC-03', 94),
      elevationFt: 5280,
      cityId: 'denver_co',
      cityName: 'Denver, CO',
      districtId: 'high_altitude_rockies'
    },
    onboardingSteps: [
      {
        id: 'wic3_gauges',
        instruction: 'Attach manifold gauges [3] to the condensing unit suction & liquid ports and read R-448A pressures.',
        actionHint: 'Press [3] Gauges → hook blue & red hoses (check Cooler Card / PT Chart for R-448A Dew & Bubble!)',
        why: 'R-448A has ~10°F temperature glide—always use Dew point for Superheat and Bubble point for Subcooling, adjusted for 5,280 ft altitude.',
        checkKey: 'wic_gauges_connected'
      },
      {
        id: 'wic3_clean',
        instruction: 'Clean the grease-plugged rooftop condenser coil to bring head pressure back down.',
        actionHint: 'Tablet [T] → Van Parts → Clean Condenser Coil',
        why: 'Cleaning the coil first prevents overcharging a starved-airflow system.',
        checkKey: 'wic_condenser_cleaned'
      },
      {
        id: 'wic3_charge',
        instruction: 'Add liquid R-448A refrigerant until the sight glass clears (8–12°F SC, 6–10°F SH).',
        actionHint: 'Tablet [T] → Van Parts → Add Liquid Refrigerant (+16 oz / +8 oz)',
        why: 'High-glide blends like R-448A must ALWAYS be charged as liquid to prevent fractionation.',
        checkKey: 'wic_charge_restored'
      },
      {
        id: 'wic3_rts',
        instruction: 'Disconnect hoses, close condenser hood/panels, stow all tools [X], and sign off.',
        actionHint: 'Stow All [X] → close panels/door → Tablet [T] Sign Off',
        why: 'Leaving service valves capped and covers secured preserves refrigerant charge and outdoor weather protection.',
        checkKey: 'wic_returned_to_service'
      }
    ]
  }
];

export const WALKIN_SANDBOX_TICKET: JobTicket = {
  ticketId: 'WIC-SBX',
  title: 'Walk-In Cooler Sandbox (Multi-Refrigerant Lab)',
  careerTier: 2,
  customerName: 'Commercial Refrigeration Lab',
  siteType: 'walk_in_storage',
  ambientTempF: 85,
  elevationFt: 0,
  applianceId: WALKIN_COOLER_APPLIANCE_ID,
  refrigerantOverride: 'R-404A',
  activeFaultIds: [],
  customerComplaint:
    'Free-play commercial medium-temp walk-in cooler bench. Switch refrigerants (R-404A / R-448A / R-449A / R-134a), toggle any of the 21 faults, test pump-down & off-cycle defrost, and swap every part physically.',
  basePayoutUsd: 0,
  isOnboarding: false,
  linkedConceptIds: ['pump_down_sequence', 'off_cycle_defrost', 'superheat_dew', 'subcooling_bubble'],
  epaLeakLogRequired: false,
  environment: {
    ...makeWalkinEnv('WIC-SBX', 85),
    seed: 'WIC-4821',
    propertySeed: 'WIC-4821',
    seedSource: 'sandbox_rng',
    lotKind: 'commercial',
    accessCode: '4821',
    condenserPlacement: 'rooftop',
    ladderType: 'van_extension_ladder'
  }
};
