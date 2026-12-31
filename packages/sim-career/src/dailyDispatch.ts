import {
  CareerCalendarState,
  DailyDispatchCall,
  FaultSpec,
  FollowUpTicketRecord,
  JobTicket,
  PITCO_SG14_APPLIANCE_ID,
  CareerProfile
} from '@hvac/schema';
import { dateStringToSeed, generateSeededPitcoTicket, generateSeededTicket } from './faultGenerator.js';
import { generateScenarioEnvironment } from './scenarioGenerator.js';

function baseXpForTier(tier: 1 | 2 | 3 | 4): number {
  if (tier === 1) return 80;
  if (tier === 2) return 110;
  if (tier === 3) return 145;
  return 180;
}

/**
 * Generates 3 deterministic daily calls synced to the live Career Calendar (date <-> season):
 *   1. Standard Carrier AC (100% starter-completable)
 *   2. Standard Pitco SG14 Gas Fryer (100% starter-completable)
 *   3. Rotating Specialty Call (requires Digital Manometer or Thermal Camera; supports Return Visit)
 */
export function generateDailyDispatchCalls(
  carrierFaults: FaultSpec[],
  pitcoFaults: FaultSpec[],
  calendar: CareerCalendarState
): DailyDispatchCall[] {
  const daySeed = dateStringToSeed(`FIELDCRAFT-DAY-${calendar.year}-${calendar.dayOfYear}-${calendar.inGameDay}`);

  // 1. Standard Carrier AC call ($110–$155)
  const acTicketBase = generateSeededTicket(carrierFaults, daySeed ^ 0x1a2b3c, {
    ticketId: `DAY${calendar.inGameDay}-AC`,
    maxFaults: calendar.inGameDay % 3 === 0 ? 2 : 1,
    careerTier: calendar.inGameDay % 3 === 0 ? 2 : 1
  });
  const acEnv = generateScenarioEnvironment({
    seed: `DAY-${calendar.inGameDay}-AC-${calendar.year}`,
    seedSource: 'career_calendar',
    applianceId: acTicketBase.applianceId,
    calendar
  });
  const acTicket: JobTicket = {
    ...acTicketBase,
    ambientTempF: acEnv.ambientTempF,
    environment: acEnv,
    requiredRankTag: acTicketBase.careerTier >= 2 ? 'Journeyman' : 'Apprentice',
    estimatedXp: baseXpForTier(acTicketBase.careerTier)
  };

  // 2. Standard Pitco SG14 call ($115–$160)
  const fryTicketBase = generateSeededPitcoTicket(pitcoFaults, daySeed ^ 0x4d5e6f, {
    ticketId: `DAY${calendar.inGameDay}-FRY`,
    maxFaults: calendar.inGameDay % 4 === 0 ? 2 : 1,
    careerTier: calendar.inGameDay % 4 === 0 ? 2 : 1
  });
  const fryEnv = generateScenarioEnvironment({
    seed: `DAY-${calendar.inGameDay}-FRY-${calendar.year}`,
    seedSource: 'career_calendar',
    applianceId: fryTicketBase.applianceId,
    calendar
  });
  const fryTicket: JobTicket = {
    ...fryTicketBase,
    ambientTempF: fryEnv.ambientTempF,
    environment: fryEnv,
    requiredRankTag: fryTicketBase.careerTier >= 2 ? 'Journeyman' : 'Apprentice',
    estimatedXp: baseXpForTier(fryTicketBase.careerTier)
  };

  // 3. Rotating Specialty Call (Manometer Gas WC Calibration OR Thermal Load-Imbalance Audit)
  const isManometerCall = calendar.inGameDay % 2 === 1;
  let specTicket: JobTicket;
  if (isManometerCall) {
    const specEnv = generateScenarioEnvironment({
      seed: `DAY-${calendar.inGameDay}-SPEC-MANO-${calendar.year}`,
      seedSource: 'career_calendar',
      applianceId: PITCO_SG14_APPLIANCE_ID,
      calendar
    });
    const specFault =
      pitcoFaults.find((f) => f.id === 'pitco_weak_thermopile') ??
      pitcoFaults.find((f) => f.id === 'pitco_failed_gas_valve') ??
      pitcoFaults[0];
    specTicket = {
      ticketId: `DAY${calendar.inGameDay}-SPEC`,
      title: 'Precision Manifold WC Calibration & Burner Audit',
      careerTier: 2,
      customerName: 'Blue Oak Steakhouse',
      siteType: 'commercial_kitchen',
      ambientTempF: specEnv.ambientTempF,
      elevationFt: 0,
      applianceId: PITCO_SG14_APPLIANCE_ID,
      activeFaultIds: specFault ? [specFault.id] : [],
      customerComplaint:
        '“Our regional inspector flagged slow recovery on fryer #2 and asked for a documented 4.0" W.C. gas manifold pressure verification after repair.”',
      basePayoutUsd: 195,
      linkedConceptIds: specFault ? [...specFault.linkedConceptIds] : ['nfpa54_gas_pressure'],
      epaLeakLogRequired: false,
      environment: specEnv,
      requiredSpecialtyToolId: 'manometer_dual_port_digital',
      requiredSpecialtyToolName: 'Dual-Port Digital Manometer',
      requiredRankTag: 'Journeyman',
      diagnosticTripFeeUsd: 45,
      diagnosticTripXp: 50,
      remainingRepairPayoutUsd: 150,
      estimatedXp: 155
    };
  } else {
    const specEnv = generateScenarioEnvironment({
      seed: `DAY-${calendar.inGameDay}-SPEC-THERM-${calendar.year}`,
      seedSource: 'career_calendar',
      applianceId: 'carrier_24sca536_3ton',
      calendar
    });
    const specFault =
      carrierFaults.find((f) => f.id === 'ac_pitted_contactor') ?? carrierFaults[0];
    specTicket = {
      ticketId: `DAY${calendar.inGameDay}-SPEC`,
      title: 'Intermittent Hot-Spot & Contactor Load Audit',
      careerTier: 3,
      customerName: 'Canyon View Suites',
      siteType: 'residential_pad',
      ambientTempF: specEnv.ambientTempF,
      elevationFt: 500,
      applianceId: 'carrier_24sca536_3ton',
      activeFaultIds: specFault ? [specFault.id] : [],
      customerComplaint:
        '“Breaker tripped twice during peak afternoon heat. Property management wants thermal verification of contactor lugs and compressor load balance.”',
      basePayoutUsd: 235,
      linkedConceptIds: specFault ? [...specFault.linkedConceptIds] : ['voltage_drop_switches'],
      epaLeakLogRequired: false,
      environment: specEnv,
      requiredSpecialtyToolId: 'thermal_flir_edge_pro',
      requiredSpecialtyToolName: 'Handheld Thermal Imaging Camera',
      requiredRankTag: 'Master Tech',
      diagnosticTripFeeUsd: 45,
      diagnosticTripXp: 50,
      remainingRepairPayoutUsd: 190,
      estimatedXp: 195
    };
  }

  const calls: DailyDispatchCall[] = [
    {
      id: acTicket.ticketId,
      inGameDay: calendar.inGameDay,
      dateLabel: calendar.dateLabel,
      ticket: acTicket,
      difficultyTag: acTicket.requiredRankTag ?? 'Apprentice',
      estimatedXp: acTicket.estimatedXp ?? 80,
      status: 'available'
    },
    {
      id: fryTicket.ticketId,
      inGameDay: calendar.inGameDay,
      dateLabel: calendar.dateLabel,
      ticket: fryTicket,
      difficultyTag: fryTicket.requiredRankTag ?? 'Apprentice',
      estimatedXp: fryTicket.estimatedXp ?? 80,
      status: 'available'
    },
    {
      id: specTicket.ticketId,
      inGameDay: calendar.inGameDay,
      dateLabel: calendar.dateLabel,
      ticket: specTicket,
      difficultyTag: specTicket.requiredRankTag ?? 'Journeyman',
      estimatedXp: specTicket.estimatedXp ?? 155,
      specialtyToolId: specTicket.requiredSpecialtyToolId,
      specialtyToolName: specTicket.requiredSpecialtyToolName,
      status: 'available'
    }
  ];

  return calls;
}

export function ensureActiveDayCalls(
  profile: CareerProfile,
  carrierFaults: FaultSpec[],
  pitcoFaults: FaultSpec[]
): CareerProfile {
  const calendar = profile.calendar;
  if (!calendar) return profile;
  const hasCurrentDayCalls =
    Array.isArray(profile.activeDayCalls) &&
    profile.activeDayCalls.length === 3 &&
    profile.activeDayCalls.every((c) => c.inGameDay === calendar.inGameDay);
  if (hasCurrentDayCalls) return profile;

  const generated = generateDailyDispatchCalls(carrierFaults, pitcoFaults, calendar);
  return {
    ...profile,
    activeDayCalls: generated
  };
}

export function createFollowUpTicketRecord(
  ticket: JobTicket,
  calendar: CareerCalendarState | undefined,
  diagnosisSummary: string
): FollowUpTicketRecord {
  const tripFee = ticket.diagnosticTripFeeUsd ?? 45;
  const remaining =
    ticket.remainingRepairPayoutUsd ?? Math.max(75, ticket.basePayoutUsd - tripFee);
  const id = `FU-${ticket.ticketId}`;
  const reqId = ticket.requiredSpecialtyToolId ?? 'manometer_dual_port_digital';
  const reqName = ticket.requiredSpecialtyToolName ?? reqId;
  const day = calendar?.inGameDay ?? 1;
  const label = calendar?.dateLabel ?? 'Jun 15';

  return {
    id,
    sourceTicketId: ticket.ticketId,
    customerName: ticket.customerName,
    title: ticket.title,
    applianceId: ticket.applianceId,
    scheduledOnDay: day,
    scheduledDateLabel: label,
    diagnosisSummary,
    requiredSpecialtyToolId: reqId,
    requiredSpecialtyToolName: reqName,
    tripFeePaidUsd: tripFee,
    remainingPayoutUsd: remaining,
    bonusXp: 55,
    ticket: {
      ...ticket,
      ticketId: id,
      basePayoutUsd: remaining,
      isFollowUpReturn: true,
      followUpId: id,
      estimatedXp: (ticket.estimatedXp ?? 155) + 55
    }
  };
}

export function createFollowUpResumeTicket(record: FollowUpTicketRecord): JobTicket {
  return {
    ...record.ticket,
    ticketId: record.id,
    basePayoutUsd: record.remainingPayoutUsd,
    isFollowUpReturn: true,
    followUpId: record.id,
    requiredSpecialtyToolId: record.requiredSpecialtyToolId,
    requiredSpecialtyToolName: record.requiredSpecialtyToolName
  };
}
