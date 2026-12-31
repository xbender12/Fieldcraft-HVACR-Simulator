import { JobTicket, PITCO_SG14_APPLIANCE_ID } from '@hvac/schema';

export const PITCO_SANDBOX_TICKET: JobTicket = {
  ticketId: 'PITCO-SANDBOX',
  title: 'Pitco SG14 — Open Commercial Kitchen Sandbox',
  careerTier: 1,
  customerName: 'Training Cookline Bay #2',
  siteType: 'commercial_kitchen',
  ambientTempF: 86,
  elevationFt: 0,
  applianceId: PITCO_SG14_APPLIANCE_ID,
  activeFaultIds: [],
  customerComplaint:
    'Free-play commercial gas fryer bay. Inject any Pitco SG14 millivolt fault, test OC vs. loaded mV across TP/TH_TP/TH, cycle oil heat-up & runaway Hi-Limit trip, and verify NFPA 54 gas unions with Big Blu soap.',
  basePayoutUsd: 0,
  linkedConceptIds: [
    'thermopile_oc_load',
    'millivolt_voltage_drop',
    'nfpa54_gas_pressure'
  ],
  epaLeakLogRequired: false
};

export const PITCO_DISPATCH_TICKETS: JobTicket[] = [
  {
    ticketId: 'PITCO-01',
    title: 'Lunch-Rush Cold Vat',
    careerTier: 1,
    customerName: 'Harbor Street Pub',
    siteType: 'commercial_kitchen',
    ambientTempF: 88,
    elevationFt: 0,
    applianceId: PITCO_SG14_APPLIANCE_ID,
    activeFaultIds: ['pitco_weak_thermopile'],
    customerComplaint:
      '“Lunch rush starts in 30 minutes. The pilot stays lit, but the main burners never kick on when we drop fries—sometimes the pilot even pops out the second the fryer tries to fire.”',
    basePayoutUsd: 115,
    linkedConceptIds: [
      'thermopile_oc_load',
      'millivolt_diagnostics',
      'pilot_flame_impingement'
    ],
    epaLeakLogRequired: false
  },
  {
    ticketId: 'PITCO-02',
    title: 'Runaway Smoking Vat',
    careerTier: 2,
    customerName: 'Bistro 42 Kitchen',
    siteType: 'commercial_kitchen',
    ambientTempF: 90,
    elevationFt: 0,
    applianceId: PITCO_SG14_APPLIANCE_ID,
    activeFaultIds: ['pitco_welded_tstat'],
    customerComplaint:
      '“Oil started smoking like crazy and smelling burnt, and then the whole fryer shut itself off and won’t relight. Our line cook turned the dial down to 200°F and the burners still stayed roaring!”',
    basePayoutUsd: 145,
    linkedConceptIds: [
      'fryer_hi_limit',
      'millivolt_diagnostics',
      'thermopile_oc_load'
    ],
    epaLeakLogRequired: false
  },
  {
    ticketId: 'PITCO-03',
    title: 'Intermittently Dropping Main Burners',
    careerTier: 2,
    customerName: 'Mesa Grill & Bar',
    siteType: 'commercial_kitchen',
    ambientTempF: 92,
    elevationFt: 0,
    applianceId: PITCO_SG14_APPLIANCE_ID,
    activeFaultIds: ['pitco_corroded_spades', 'pitco_clogged_pilot'],
    customerComplaint:
      '“The fryer keeps shutting off randomly when our exhaust hood kicks on high, and even when the pilot stays lit the main burners drop right out before the oil hits temp.”',
    basePayoutUsd: 165,
    linkedConceptIds: [
      'millivolt_voltage_drop',
      'pilot_flame_impingement',
      'nfpa54_gas_pressure'
    ],
    epaLeakLogRequired: false
  }
];
