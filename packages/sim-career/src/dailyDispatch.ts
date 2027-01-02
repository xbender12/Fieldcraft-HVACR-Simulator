import {
  CareerCalendarState,
  CareerProfile,
  DailyDispatchCall,
  DailyWeatherRoll,
  FaultSpec,
  FollowUpTicketRecord,
  JobTicket,
  PITCO_SG14_APPLIANCE_ID
} from '@hvac/schema';
import { dateStringToSeed, generateSeededPitcoTicket, generateSeededTicket, generateSeededWalkinTicket, mulberry32 } from './faultGenerator.js';
import { generateScenarioEnvironment } from './scenarioGenerator.js';
import {
  DEFAULT_CAREER_CITY_ID,
  getUsCityById,
  pickWeightedCarrierFault,
  pickWeightedWalkinFault,
  rollDailyCityWeather
} from './usClimateDistricts.js';
import { deriveAccessCode, deriveChildSeed, hashSeedString } from './seedPrng.js';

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
  calendar: CareerCalendarState,
  cityId?: string,
  activeWeather?: DailyWeatherRoll,
  masterSeed?: string,
  walkinFaults?: FaultSpec[]
): DailyDispatchCall[] {
  const effectiveMasterSeed = masterSeed?.trim() || `FC-${calendar.year}`;
  const daySeed = hashSeedString(
    `${effectiveMasterSeed}-DAY-${calendar.year}-${calendar.dayOfYear}-${calendar.inGameDay}`
  );
  const city = getUsCityById(cityId ?? calendar.regionId ?? DEFAULT_CAREER_CITY_ID);
  const weatherRoll =
    activeWeather && activeWeather.cityId === city.id && activeWeather.inGameDay === calendar.inGameDay
      ? activeWeather
      : rollDailyCityWeather(city, calendar.season, calendar.inGameDay, calendar.year);
  const surgeMult = 1 + weatherRoll.surgePct / 100;
  const roundTo5 = (usd: number) => Math.round(usd / 5) * 5;

  // 1. Standard Carrier AC call (regionally weighted faults + city climate + BLS pay + weather surge)
  const acPropertySeed = deriveChildSeed(
    effectiveMasterSeed,
    `D${calendar.inGameDay}-AC-${city.id}`,
    city.stateCode
  );
  const acLotKind: 'residential' | 'commercial' =
    calendar.inGameDay % 3 === 2 ? 'commercial' : 'residential';
  const acRng = mulberry32(daySeed ^ 0x1a2b3c ^ dateStringToSeed(city.id));
  const weightedPrimary = pickWeightedCarrierFault(carrierFaults, city, acRng);
  const acTicketBase = generateSeededTicket(carrierFaults, daySeed ^ 0x1a2b3c, {
    ticketId: `DAY${calendar.inGameDay}-AC`,
    maxFaults: calendar.inGameDay % 3 === 0 ? 2 : 1,
    careerTier: calendar.inGameDay % 3 === 0 ? 2 : 1
  });
  const acFaultIds = [weightedPrimary.id];
  if (
    acTicketBase.activeFaultIds.length > 1 &&
    weightedPrimary.compatibleSecondaryFaultIds.length > 0
  ) {
    const secId = weightedPrimary.compatibleSecondaryFaultIds[
      Math.floor(acRng() * weightedPrimary.compatibleSecondaryFaultIds.length)
    ];
    if (carrierFaults.some((f) => f.id === secId) && !acFaultIds.includes(secId)) {
      acFaultIds.push(secId);
    }
  }
  const acEnv = generateScenarioEnvironment({
    seed: acPropertySeed,
    seedSource: 'career_calendar',
    applianceId: acTicketBase.applianceId,
    calendar,
    cityId: city.id,
    dailyWeather: weatherRoll,
    overrides: {
      lotKind: acLotKind,
      propertySeed: acPropertySeed,
      ...(acLotKind === 'commercial' ? { accessCode: deriveAccessCode(acPropertySeed) } : {})
    }
  });
  const acBaseScaled = roundTo5(acTicketBase.basePayoutUsd * city.payMultiplier * surgeMult);
  const acTicket: JobTicket = {
    ...acTicketBase,
    activeFaultIds: acFaultIds,
    siteType: acLotKind === 'commercial' ? 'commercial_rooftop' : 'residential_pad',
    customerComplaint: weightedPrimary.symptoms[0] ?? acTicketBase.customerComplaint,
    ambientTempF: weatherRoll.ambientTempF,
    elevationFt: city.elevationFt,
    humidityPct: weatherRoll.humidityPct,
    cityId: city.id,
    districtId: city.districtId,
    regionalPayMultiplier: city.payMultiplier,
    weatherSurgePct: weatherRoll.surgePct,
    weatherSurgeLabel: weatherRoll.surgeLabel,
    basePayoutUsd: acBaseScaled,
    environment: acEnv,
    requiredRankTag: acTicketBase.careerTier >= 2 ? 'Journeyman' : 'Apprentice',
    estimatedXp: baseXpForTier(acTicketBase.careerTier)
  };

  // 2. Standard Pitco SG14 call (indoor commercial kitchen mechanics unchanged)
  const fryPropertySeed = deriveChildSeed(
    effectiveMasterSeed,
    `D${calendar.inGameDay}-FRY`,
    'FRY'
  );
  const fryTicketBase = generateSeededPitcoTicket(pitcoFaults, daySeed ^ 0x4d5e6f, {
    ticketId: `DAY${calendar.inGameDay}-FRY`,
    maxFaults: calendar.inGameDay % 4 === 0 ? 2 : 1,
    careerTier: calendar.inGameDay % 4 === 0 ? 2 : 1
  });
  const fryEnv = generateScenarioEnvironment({
    seed: fryPropertySeed,
    seedSource: 'career_calendar',
    applianceId: fryTicketBase.applianceId,
    calendar,
    overrides: {
      lotKind: 'commercial',
      propertySeed: fryPropertySeed,
      accessCode: deriveAccessCode(fryPropertySeed)
    }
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
    const specPropertySeed = deriveChildSeed(
      effectiveMasterSeed,
      `D${calendar.inGameDay}-SPEC-MANO`,
      'SPEC'
    );
    const specEnv = generateScenarioEnvironment({
      seed: specPropertySeed,
      seedSource: 'career_calendar',
      applianceId: PITCO_SG14_APPLIANCE_ID,
      calendar,
      overrides: {
        lotKind: 'commercial',
        propertySeed: specPropertySeed,
        accessCode: deriveAccessCode(specPropertySeed)
      }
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
      seed: `DAY-${calendar.inGameDay}-SPEC-THERM-${calendar.year}-${city.id}`,
      seedSource: 'career_calendar',
      applianceId: 'carrier_24sca536_3ton',
      calendar,
      cityId: city.id,
      dailyWeather: weatherRoll
    });
    const specFault =
      carrierFaults.find((f) => f.id === 'ac_pitted_contactor') ?? carrierFaults[0];
    const specBaseScaled = roundTo5(235 * city.payMultiplier * surgeMult);
    specTicket = {
      ticketId: `DAY${calendar.inGameDay}-SPEC`,
      title: 'Intermittent Hot-Spot & Contactor Load Audit',
      careerTier: 3,
      customerName: 'Canyon View Suites',
      siteType: 'residential_pad',
      ambientTempF: weatherRoll.ambientTempF,
      elevationFt: city.elevationFt,
      humidityPct: weatherRoll.humidityPct,
      cityId: city.id,
      districtId: city.districtId,
      regionalPayMultiplier: city.payMultiplier,
      weatherSurgePct: weatherRoll.surgePct,
      weatherSurgeLabel: weatherRoll.surgeLabel,
      applianceId: 'carrier_24sca536_3ton',
      activeFaultIds: specFault ? [specFault.id] : [],
      customerComplaint:
        '“Breaker tripped twice during peak afternoon heat. Property management wants thermal verification of contactor lugs and compressor load balance.”',
      basePayoutUsd: specBaseScaled,
      linkedConceptIds: specFault ? [...specFault.linkedConceptIds] : ['voltage_drop_switches'],
      epaLeakLogRequired: false,
      environment: specEnv,
      requiredSpecialtyToolId: 'thermal_flir_edge_pro',
      requiredSpecialtyToolName: 'Handheld Thermal Imaging Camera',
      requiredRankTag: 'Master Tech',
      diagnosticTripFeeUsd: 45,
      diagnosticTripXp: 50,
      remainingRepairPayoutUsd: Math.max(90, specBaseScaled - 45),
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
      status: 'available',
      cityId: city.id,
      weather: weatherRoll.weather,
      weatherSurgePct: weatherRoll.surgePct,
      weatherSurgeLabel: weatherRoll.surgeLabel,
      regionalPayMultiplier: city.payMultiplier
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
      status: 'available',
      ...(specTicket.cityId
        ? {
            cityId: city.id,
            weather: weatherRoll.weather,
            weatherSurgePct: weatherRoll.surgePct,
            weatherSurgeLabel: weatherRoll.surgeLabel,
            regionalPayMultiplier: city.payMultiplier
          }
        : {})
    }
  ];

  if (walkinFaults && walkinFaults.length > 0) {
    const wicPropertySeed = deriveChildSeed(
      effectiveMasterSeed,
      `D${calendar.inGameDay}-WIC-${city.id}`,
      'WIC'
    );
    const wicRng = mulberry32(daySeed ^ 0x77b12c ^ dateStringToSeed(city.id));
    const weightedWic = pickWeightedWalkinFault(walkinFaults, city, wicRng);
    const wicRefs = ['R-404A', 'R-448A', 'R-449A', 'R-134a'] as const;
    const wicRef = wicRefs[(calendar.inGameDay + Math.floor(wicRng() * 4)) % wicRefs.length];
    const wicBase = generateSeededWalkinTicket(walkinFaults, daySeed ^ 0x77b12c, {
      ticketId: `DAY${calendar.inGameDay}-WIC`,
      primaryFault: weightedWic,
      refrigerantOverride: wicRef,
      ambientTempF: weatherRoll.ambientTempF,
      elevationFt: city.elevationFt,
      maxFaults: calendar.inGameDay % 3 === 0 ? 2 : 1,
      careerTier: calendar.inGameDay % 2 === 0 ? 3 : 2
    });
    const wicEnv = generateScenarioEnvironment({
      seed: wicPropertySeed,
      seedSource: 'career_calendar',
      applianceId: wicBase.applianceId,
      calendar,
      cityId: city.id,
      dailyWeather: weatherRoll,
      overrides: {
        lotKind: 'commercial',
        propertySeed: wicPropertySeed,
        accessCode: deriveAccessCode(wicPropertySeed),
        condenserPlacement: 'seed_auto',
        ladderType: 'seed_auto'
      }
    });
    const isSpecWic = calendar.inGameDay % 2 === 0;
    const wicPay = roundTo5((isSpecWic ? 245 : wicBase.basePayoutUsd) * city.payMultiplier * surgeMult);
    const wicTicket: JobTicket = {
      ...wicBase,
      basePayoutUsd: wicPay,
      cityId: city.id,
      districtId: city.districtId,
      regionalPayMultiplier: city.payMultiplier,
      weatherSurgePct: weatherRoll.surgePct,
      weatherSurgeLabel: weatherRoll.surgeLabel,
      environment: wicEnv,
      requiredRankTag: wicBase.careerTier >= 3 ? 'Lead Tech' : 'Journeyman',
      estimatedXp: baseXpForTier(wicBase.careerTier),
      ...(isSpecWic
        ? {
            requiredSpecialtyToolId: 'manifold_fieldpiece_sm482v',
            requiredSpecialtyToolName: 'Smart 4-Port Digital Manifold',
            diagnosticTripFeeUsd: 45,
            diagnosticTripXp: 50,
            remainingRepairPayoutUsd: Math.max(100, wicPay - 45)
          }
        : {})
    };
    calls.push({
      id: wicTicket.ticketId,
      inGameDay: calendar.inGameDay,
      dateLabel: calendar.dateLabel,
      ticket: wicTicket,
      difficultyTag: wicTicket.requiredRankTag ?? 'Journeyman',
      estimatedXp: wicTicket.estimatedXp ?? 135,
      ...(wicTicket.requiredSpecialtyToolId
        ? {
            specialtyToolId: wicTicket.requiredSpecialtyToolId,
            specialtyToolName: wicTicket.requiredSpecialtyToolName
          }
        : {}),
      status: 'available',
      cityId: city.id,
      weather: weatherRoll.weather,
      weatherSurgePct: weatherRoll.surgePct,
      weatherSurgeLabel: weatherRoll.surgeLabel,
      regionalPayMultiplier: city.payMultiplier
    });
  }

  return calls;
}

export function ensureActiveDayCalls(
  profile: CareerProfile,
  carrierFaults: FaultSpec[],
  pitcoFaults: FaultSpec[],
  walkinFaults?: FaultSpec[]
): CareerProfile {
  const calendar = profile.calendar;
  if (!calendar) return profile;
  const city = getUsCityById(profile.selectedCityId ?? DEFAULT_CAREER_CITY_ID);
  const weather =
    profile.activeWeather &&
    profile.activeWeather.cityId === city.id &&
    profile.activeWeather.inGameDay === calendar.inGameDay &&
    profile.activeWeather.season === calendar.season
      ? profile.activeWeather
      : rollDailyCityWeather(city, calendar.season, calendar.inGameDay, calendar.year);

  const expectedCount = walkinFaults && walkinFaults.length > 0 ? 4 : 3;
  const hasCurrentDayCalls =
    Array.isArray(profile.activeDayCalls) &&
    profile.activeDayCalls.length === expectedCount &&
    profile.activeDayCalls.every((c) => c.inGameDay === calendar.inGameDay) &&
    profile.activeDayCalls[0]?.cityId === city.id;
  if (hasCurrentDayCalls && profile.activeWeather === weather && profile.selectedCityId === city.id) {
    return profile;
  }

  const generated = hasCurrentDayCalls
    ? profile.activeDayCalls
    : generateDailyDispatchCalls(
        carrierFaults,
        pitcoFaults,
        calendar,
        city.id,
        weather,
        profile.masterSeed,
        walkinFaults
      );
  return {
    ...profile,
    selectedCityId: city.id,
    startingCityId: profile.startingCityId ?? city.id,
    activeWeather: weather,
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
