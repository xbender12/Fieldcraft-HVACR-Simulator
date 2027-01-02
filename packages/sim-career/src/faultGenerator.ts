import { FaultSpec, JobTicket, PITCO_SG14_APPLIANCE_ID, RefrigerantId, WALKIN_COOLER_APPLIANCE_ID } from '@hvac/schema';

/** Deterministic Mulberry32 PRNG */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function dateStringToSeed(dateStr: string): number {
  let h = 2166136261;
  for (let i = 0; i < dateStr.length; i++) {
    h ^= dateStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const CUSTOMERS = [
  'Mesa Ridge Dentistry',
  'Johnson Residence',
  'Oakwood Bakery',
  'Peralta Family Home',
  'Canyon View Suites',
  'Greenleaf Bistro',
  'Sierra Auto Clinic'
];

export function generateSeededTicket(
  faults: FaultSpec[],
  seed: number,
  options?: {
    ticketId?: string;
    isDailyChallenge?: boolean;
    dailySeedDate?: string;
    maxFaults?: number;
    careerTier?: 1 | 2 | 3 | 4;
  }
): JobTicket {
  const rng = mulberry32(seed);
  const eligible = faults.filter((f) => f.applianceId === 'carrier_24sca536_3ton');
  const pool = eligible.length > 0 ? eligible : faults;

  const primary = pool[Math.floor(rng() * pool.length)];
  const activeFaultIds = [primary.id];

  const maxFaults = options?.maxFaults ?? 2;
  if (maxFaults >= 2 && primary.compatibleSecondaryFaultIds.length > 0 && rng() > 0.45) {
    const secId =
      primary.compatibleSecondaryFaultIds[
        Math.floor(rng() * primary.compatibleSecondaryFaultIds.length)
      ];
    if (pool.some((f) => f.id === secId) && !activeFaultIds.includes(secId)) {
      activeFaultIds.push(secId);
    }
  }

  const customer = CUSTOMERS[Math.floor(rng() * CUSTOMERS.length)];
  const ambientTempF = Math.round(78 + rng() * 34); // 78..112°F
  const elevationFt = Math.round(rng() * 5) * 1000; // 0..5000 ft

  return {
    ticketId: options?.ticketId ?? `DISP-${seed.toString(36).toUpperCase()}`,
    title: options?.isDailyChallenge
      ? `Daily 5-Min Call (${options.dailySeedDate})`
      : `${customer} — No Cooling`,
    careerTier: options?.careerTier ?? (activeFaultIds.length > 1 ? 2 : 1),
    customerName: customer,
    siteType: 'residential_pad',
    ambientTempF,
    elevationFt,
    applianceId: primary.applianceId,
    activeFaultIds,
    customerComplaint: primary.symptoms[0] ?? 'Outdoor condenser is not cooling the house properly.',
    basePayoutUsd: 110 + (activeFaultIds.length - 1) * 45,
    isDailyChallenge: options?.isDailyChallenge,
    dailySeedDate: options?.dailySeedDate,
    epaLeakLogRequired: false
  };
}

export function generateDailyChallengeTicket(faults: FaultSpec[], dateIso = '2026-12-21'): JobTicket {
  const ymd = dateIso.slice(0, 10);
  return generateSeededTicket(faults, dateStringToSeed(`HVAC-DAILY-${ymd}`), {
    ticketId: `DAILY-${ymd}`,
    isDailyChallenge: true,
    dailySeedDate: ymd,
    maxFaults: 2,
    careerTier: 2
  });
}

const KITCHEN_CUSTOMERS = [
  'Harbor Street Pub',
  'Bistro 42 Kitchen',
  'Mesa Grill & Bar',
  'Oakwood Diner',
  'Liberty Wing House',
  'Sunset Taqueria',
  'Union Square Kitchen'
];

export function generateSeededPitcoTicket(
  faults: FaultSpec[],
  seed: number,
  options?: {
    ticketId?: string;
    maxFaults?: number;
    careerTier?: 1 | 2 | 3 | 4;
  }
): JobTicket {
  const rng = mulberry32(seed);
  const eligible = faults.filter((f) => f.applianceId === PITCO_SG14_APPLIANCE_ID);
  const pool = eligible.length > 0 ? eligible : faults;

  const primary = pool[Math.floor(rng() * pool.length)];
  const activeFaultIds = [primary.id];

  const maxFaults = options?.maxFaults ?? 2;
  if (maxFaults >= 2 && primary.compatibleSecondaryFaultIds.length > 0 && rng() > 0.45) {
    const secId =
      primary.compatibleSecondaryFaultIds[
        Math.floor(rng() * primary.compatibleSecondaryFaultIds.length)
      ];
    if (pool.some((f) => f.id === secId) && !activeFaultIds.includes(secId)) {
      activeFaultIds.push(secId);
    }
  }

  const customer = KITCHEN_CUSTOMERS[Math.floor(rng() * KITCHEN_CUSTOMERS.length)];
  const ambientTempF = Math.round(78 + rng() * 18); // 78..96°F commercial cookline
  const elevationFt = Math.round(rng() * 5) * 1000;

  return {
    ticketId: options?.ticketId ?? `PITCO-${seed.toString(36).toUpperCase()}`,
    title: `${customer} — Fryer Service Call`,
    careerTier: options?.careerTier ?? (activeFaultIds.length > 1 ? 2 : 1),
    customerName: customer,
    siteType: 'commercial_kitchen',
    ambientTempF,
    elevationFt,
    applianceId: primary.applianceId,
    activeFaultIds,
    customerComplaint:
      primary.symptoms[0] ?? 'The fryer will not hold temperature during dinner service.',
    basePayoutUsd: 115 + (activeFaultIds.length - 1) * 45,
    linkedConceptIds: [...primary.linkedConceptIds],
    epaLeakLogRequired: false
  };
}

const WALKIN_CUSTOMERS = [
  'Harbor Market Walk-In',
  'Canal Street Deli',
  'Riverfront Butcher',
  'Northgate Grocer',
  'Midtown Seafood Co.',
  'Bayview Bistro Cooler'
];
const WALKIN_REFRIGERANTS: ReadonlyArray<Exclude<RefrigerantId, 'NONE'>> = [
  'R-404A',
  'R-448A',
  'R-449A',
  'R-134a'
];

export function generateSeededWalkinTicket(
  faults: FaultSpec[],
  seed: number,
  options?: {
    ticketId?: string;
    maxFaults?: number;
    careerTier?: 1 | 2 | 3 | 4;
    primaryFault?: FaultSpec;
    refrigerantOverride?: Exclude<RefrigerantId, 'NONE'>;
    ambientTempF?: number;
    elevationFt?: number;
  }
): JobTicket {
  const rng = mulberry32(seed);
  const eligible = faults.filter((f) => f.applianceId === WALKIN_COOLER_APPLIANCE_ID);
  const pool = eligible.length > 0 ? eligible : faults;

  const primary = options?.primaryFault ?? pool[Math.floor(rng() * pool.length)];
  const activeFaultIds = [primary.id];
  const maxFaults = options?.maxFaults ?? 2;
  if (maxFaults >= 2 && primary.compatibleSecondaryFaultIds.length > 0 && rng() > 0.45) {
    const secId =
      primary.compatibleSecondaryFaultIds[
        Math.floor(rng() * primary.compatibleSecondaryFaultIds.length)
      ];
    if (pool.some((f) => f.id === secId) && !activeFaultIds.includes(secId)) {
      activeFaultIds.push(secId);
    }
  }

  const customer = WALKIN_CUSTOMERS[Math.floor(rng() * WALKIN_CUSTOMERS.length)];
  const ref =
    options?.refrigerantOverride ??
    WALKIN_REFRIGERANTS[Math.floor(rng() * WALKIN_REFRIGERANTS.length)];
  const ambientTempF = options?.ambientTempF ?? Math.round(78 + rng() * 24);
  const elevationFt = options?.elevationFt ?? 0;

  return {
    ticketId: options?.ticketId ?? `WIC-${seed.toString(36).toUpperCase()}`,
    title: `${customer} — Walk-In Cooler (${ref})`,
    careerTier: options?.careerTier ?? (activeFaultIds.length > 1 ? 3 : 2),
    customerName: customer,
    siteType: 'walk_in_storage',
    ambientTempF,
    elevationFt,
    applianceId: WALKIN_COOLER_APPLIANCE_ID,
    refrigerantOverride: ref,
    activeFaultIds,
    customerComplaint:
      primary.symptoms[0] ?? 'Walk-in produce cooler temperature is creeping above 44°F.',
    basePayoutUsd: 165 + (activeFaultIds.length - 1) * 45,
    linkedConceptIds: [...primary.linkedConceptIds],
    epaLeakLogRequired: false
  };
}
