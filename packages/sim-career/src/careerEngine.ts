import {
  CAREER_RANK_THRESHOLDS,
  CareerCalendarState,
  CareerProfile,
  CareerRank,
  DailyDispatchCall,
  FollowUpTicketRecord,
  InvoiceBreakdown,
  JOB_GRADE_MULTIPLIERS,
  JobGrade,
  JobTicket,
  PITCO_SG14_APPLIANCE_ID,
  SafetyCraftCheckItem,
  Season,
  ToolCategory,
  ToolDef,
  VanPartStock,
  WastedPartLineItem,
  WorkmanshipManifest
} from '@hvac/schema';
import { scheduleCallbacksFromManifest } from './callbackEngine.js';
import {
  advanceCareerCalendar,
  createInitialCareerCalendar,
  formatCalendarDate,
  seasonFromMonth
} from './calendar.js';
import {
  canRelocateToCity,
  DEFAULT_CAREER_CITY_ID,
  getUsCityById,
  rollDailyCityWeather
} from './usClimateDistricts.js';
import { runWorkspaceIntegrityCheck } from './toolBag.js';
import { generateShareableSeed, normalizeSeedCode } from './seedPrng.js';

const VALID_RANKS: readonly CareerRank[] = [
  'Apprentice',
  'Journeyman',
  'Lead Tech',
  'Master Tech'
];

const LEGACY_RANK_MAP: Record<string, CareerRank> = {
  'Green Apprentice': 'Apprentice',
  'Field Technician': 'Journeyman',
  'Lead Commercial Tech': 'Lead Tech',
  'Independent Shop Owner': 'Master Tech'
};

const VALID_SEASONS: readonly Season[] = ['spring', 'summer', 'fall', 'winter'];

export const PART_WHOLESALE_CATALOG: Record<string, { label: string; costUsd: number }> = {
  cap_dual_45_5: { label: '45/5 µF Dual Run Capacitor', costUsd: 18 },
  contactor_1p_30a: { label: 'Eaton C25 1P+Shunt Contactor', costUsd: 22 },
  fuse_atc_3a: { label: '3A ATC Control Fuse', costUsd: 6 },
  schrader_core: { label: 'A2L/R-410A Valve Core + Cap', costUsd: 5 },
  filter_drier_083: { label: 'Sporlan C-083-S Filter Drier', costUsd: 28 },
  coil_cleaner: { label: 'Condenser Coil Cleaner', costUsd: 14 },
  pitco_thermopile: { label: 'Pitco 60125501 Thermopile', costUsd: 38 },
  pitco_thermopile_60125501: { label: 'Pitco 60125501 Thermopile', costUsd: 38 },
  pitco_hi_limit: { label: 'Pitco PP10084 450°F Hi-Limit', costUsd: 42 },
  pitco_hilimit_pp10084: { label: 'Pitco PP10084 450°F Hi-Limit', costUsd: 42 },
  pitco_operating_tstat: { label: 'Pitco P5047588 Operating Tstat', costUsd: 68 },
  pitco_tstat_p5047588: { label: 'Pitco P5047588 Operating Tstat', costUsd: 68 },
  pitco_gas_valve: { label: 'Robertshaw 7000MVRLC Gas Valve', costUsd: 118 },
  pitco_gas_valve_7000mvrlc: { label: 'Robertshaw 7000MVRLC Gas Valve', costUsd: 118 },
  pitco_drain_switch: { label: 'Pitco Drain Interlock Switch', costUsd: 29 },
  pitco_pilot_orifice: { label: 'Pitco Pilot Orifice', costUsd: 16 }
};

export function getPartWholesaleInfo(sku: string): WastedPartLineItem {
  const hit = PART_WHOLESALE_CATALOG[sku];
  if (hit) return { partSku: sku, label: hit.label, costUsd: hit.costUsd };
  return { partSku: sku, label: sku.replace(/_/g, ' '), costUsd: 25 };
}

export function rankFromXp(xp: number): CareerRank {
  const safeXp = Number.isFinite(xp) ? Math.max(0, xp) : 0;
  let rank: CareerRank = 'Apprentice';
  for (const tier of CAREER_RANK_THRESHOLDS) {
    if (safeXp >= tier.minXp) rank = tier.rank;
  }
  return rank;
}

export function getRankIndex(rank: CareerRank): number {
  const idx = CAREER_RANK_THRESHOLDS.findIndex((t) => t.rank === rank);
  return idx >= 0 ? idx : 0;
}

export function meetsRankRequirement(xp: number, requiredRank?: CareerRank): boolean {
  if (!requiredRank) return true;
  const currentIdx = getRankIndex(rankFromXp(xp));
  const requiredIdx = getRankIndex(requiredRank);
  return currentIdx >= requiredIdx;
}

export function getRankProgress(xp: number): {
  currentRank: CareerRank;
  nextRank: CareerRank | null;
  currentMinXp: number;
  nextMinXp: number | null;
  xpInTier: number;
  xpForNextTier: number;
  progressPct: number;
  isMaxRank: boolean;
} {
  const safeXp = Number.isFinite(xp) ? Math.max(0, Math.round(xp)) : 0;
  const idx = getRankIndex(rankFromXp(safeXp));
  const cur = CAREER_RANK_THRESHOLDS[idx];
  const next = CAREER_RANK_THRESHOLDS[idx + 1] ?? null;
  if (!next) {
    return {
      currentRank: cur.rank,
      nextRank: null,
      currentMinXp: cur.minXp,
      nextMinXp: null,
      xpInTier: safeXp - cur.minXp,
      xpForNextTier: 0,
      progressPct: 100,
      isMaxRank: true
    };
  }
  const span = Math.max(1, next.minXp - cur.minXp);
  const xpInTier = Math.max(0, safeXp - cur.minXp);
  return {
    currentRank: cur.rank,
    nextRank: next.rank,
    currentMinXp: cur.minXp,
    nextMinXp: next.minXp,
    xpInTier,
    xpForNextTier: span,
    progressPct: Math.min(100, Math.max(0, (xpInTier / span) * 100)),
    isMaxRank: false
  };
}

export function rankFromLevel(level: number): CareerRank {
  if (level <= 3) return 'Apprentice';
  if (level <= 8) return 'Journeyman';
  if (level <= 15) return 'Lead Tech';
  return 'Master Tech';
}

function isValidCalendarState(cal: unknown): cal is CareerCalendarState {
  if (!cal || typeof cal !== 'object') return false;
  const c = cal as Partial<CareerCalendarState>;
  return (
    typeof c.year === 'number' &&
    Number.isFinite(c.year) &&
    typeof c.dayOfYear === 'number' &&
    Number.isFinite(c.dayOfYear) &&
    c.dayOfYear >= 1 &&
    c.dayOfYear <= 366 &&
    typeof c.inGameDay === 'number' &&
    Number.isFinite(c.inGameDay) &&
    c.inGameDay >= 1 &&
    typeof c.month === 'number' &&
    Number.isFinite(c.month) &&
    c.month >= 1 &&
    c.month <= 12 &&
    typeof c.dayOfMonth === 'number' &&
    Number.isFinite(c.dayOfMonth) &&
    c.dayOfMonth >= 1 &&
    c.dayOfMonth <= 31 &&
    typeof c.season === 'string' &&
    VALID_SEASONS.includes(c.season as Season) &&
    typeof c.dateLabel === 'string' &&
    c.dateLabel.trim().length > 0 &&
    typeof c.regionId === 'string' &&
    c.regionId.trim().length > 0
  );
}

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function sanitizeNumberMap(val: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!isPlainRecord(val)) return out;
  for (const [k, v] of Object.entries(val)) {
    if (typeof v === 'number' && Number.isFinite(v)) {
      out[k] = v;
    }
  }
  return out;
}

export function hydrateLegacyCareerProfile(
  raw: Partial<CareerProfile> | null | undefined,
  toolCatalog: ToolDef[]
): CareerProfile {
  const defaults = createInitialCareerProfile(toolCatalog);
  if (!raw || typeof raw !== 'object') {
    return defaults;
  }

  const xp =
    typeof raw.xp === 'number' && Number.isFinite(raw.xp) && raw.xp >= 0
      ? raw.xp
      : defaults.xp;

  const level =
    typeof raw.level === 'number' && Number.isFinite(raw.level) && raw.level >= 1
      ? Math.floor(raw.level)
      : Math.max(1, 1 + Math.floor(xp / 250));

  const rawRankStr = typeof raw.rank === 'string' ? raw.rank : '';
  const mappedLegacyRank = LEGACY_RANK_MAP[rawRankStr];
  const rank: CareerRank =
    typeof raw.xp === 'number' && Number.isFinite(raw.xp) && raw.xp >= 0
      ? rankFromXp(xp)
      : VALID_RANKS.includes(rawRankStr as CareerRank)
        ? (rawRankStr as CareerRank)
        : mappedLegacyRank ?? rankFromXp(xp);

  const cashUsd =
    typeof raw.cashUsd === 'number' && Number.isFinite(raw.cashUsd) && raw.cashUsd >= 0
      ? raw.cashUsd
      : defaults.cashUsd;

  const trustScore =
    typeof raw.trustScore === 'number' && Number.isFinite(raw.trustScore)
      ? Math.max(0, Math.min(100, raw.trustScore))
      : defaults.trustScore;

  const techName =
    typeof raw.techName === 'string' && raw.techName.trim().length > 0
      ? raw.techName
      : defaults.techName;

  const completedTicketIds = Array.isArray(raw.completedTicketIds)
    ? Array.from(
        new Set(
          raw.completedTicketIds.filter(
            (id): id is string => typeof id === 'string' && id.trim().length > 0
          )
        )
      )
    : [];

  const onboardingComplete =
    typeof raw.onboardingComplete === 'boolean'
      ? raw.onboardingComplete
      : ['OB-01', 'OB-02', 'OB-03', 'OB-04'].every((id) => completedTicketIds.includes(id));

  // Backfill missing or incomplete calendar deterministically from inGameDay
  let calendar: CareerCalendarState;
  if (isValidCalendarState(raw.calendar)) {
    const derivedSeason = seasonFromMonth(raw.calendar.month);
    const derivedLabel = formatCalendarDate(raw.calendar.year, raw.calendar.dayOfYear);
    calendar = {
      ...raw.calendar,
      season: derivedSeason,
      dateLabel: derivedLabel
    };
  } else {
    const partialCal = isPlainRecord(raw.calendar)
      ? (raw.calendar as Partial<CareerCalendarState>)
      : null;
    const rawDay =
      typeof raw.inGameDay === 'number' && Number.isFinite(raw.inGameDay) && raw.inGameDay >= 1
        ? Math.floor(raw.inGameDay)
        : typeof partialCal?.inGameDay === 'number' &&
            Number.isFinite(partialCal.inGameDay) &&
            partialCal.inGameDay >= 1
          ? Math.floor(partialCal.inGameDay)
          : 1;
    const regionId =
      typeof partialCal?.regionId === 'string' && partialCal.regionId.trim().length > 0
        ? partialCal.regionId
        : undefined;
    const initialCal = createInitialCareerCalendar(regionId);
    const daysAhead = Math.max(0, rawDay - 1);
    calendar = daysAhead > 0 ? advanceCareerCalendar(initialCal, daysAhead) : initialCal;
  }

  // Ensure all tier === 'baseline' tools exist in ownedToolIds and equippedToolsByCategory
  const ownedSet = new Set<string>();
  if (Array.isArray(raw.ownedToolIds)) {
    for (const id of raw.ownedToolIds) {
      if (typeof id === 'string' && id.trim().length > 0) {
        ownedSet.add(id);
      }
    }
  }
  const equippedToolsByCategory: Partial<Record<ToolCategory, string>> = {};
  if (isPlainRecord(raw.equippedToolsByCategory)) {
    for (const [cat, toolId] of Object.entries(raw.equippedToolsByCategory)) {
      if (typeof toolId === 'string' && toolId.trim().length > 0) {
        equippedToolsByCategory[cat as ToolCategory] = toolId;
      }
    }
  }
  for (const tool of toolCatalog) {
    if (tool.tier === 'baseline') {
      ownedSet.add(tool.id);
      if (!equippedToolsByCategory[tool.category]) {
        equippedToolsByCategory[tool.category] = tool.id;
      }
    }
  }

  const equippedIdSet = new Set<string>(
    Object.values(equippedToolsByCategory).filter((id): id is string => typeof id === 'string' && id.length > 0)
  );
  if (Array.isArray(raw.equippedToolIds)) {
    for (const id of raw.equippedToolIds) {
      if (typeof id === 'string' && ownedSet.has(id)) {
        equippedIdSet.add(id);
      }
    }
  }

  // Preserve existing van stock quantities and append any missing default SKUs (including Pitco SG14 SKUs)
  const mergedVanStock: VanPartStock[] = [];
  const seenSkus = new Set<string>();
  if (Array.isArray(raw.vanStock)) {
    for (const item of raw.vanStock) {
      if (!item || typeof item !== 'object') continue;
      const sku = typeof item.partSku === 'string' ? item.partSku.trim() : '';
      if (!sku || seenSkus.has(sku)) continue;
      const fallbackDef = defaults.vanStock.find((d) => d.partSku === sku);
      const qty =
        typeof item.quantity === 'number' && Number.isFinite(item.quantity)
          ? Math.max(0, Math.floor(item.quantity))
          : (fallbackDef?.quantity ?? 0);
      const costUsd =
        typeof item.costUsd === 'number' && Number.isFinite(item.costUsd) && item.costUsd >= 0
          ? item.costUsd
          : (fallbackDef?.costUsd ?? 0);
      const name =
        typeof item.name === 'string' && item.name.trim().length > 0
          ? item.name
          : (fallbackDef?.name ?? sku);
      seenSkus.add(sku);
      mergedVanStock.push({ partSku: sku, name, costUsd, quantity: qty });
    }
  }
  for (const defItem of defaults.vanStock) {
    if (!seenSkus.has(defItem.partSku)) {
      seenSkus.add(defItem.partSku);
      mergedVanStock.push({ ...defItem });
    }
  }

  const pendingCallbacks = Array.isArray(raw.pendingCallbacks)
    ? raw.pendingCallbacks.filter((c): c is CareerProfile['pendingCallbacks'][number] => Boolean(c && typeof c === 'object'))
    : [];

  const activeDayCalls: DailyDispatchCall[] = Array.isArray(raw.activeDayCalls)
    ? raw.activeDayCalls.filter(
        (c): c is DailyDispatchCall =>
          Boolean(c && typeof c === 'object' && typeof c.id === 'string' && c.ticket && c.inGameDay === calendar.inGameDay)
      )
    : [];

  const followUpTickets: FollowUpTicketRecord[] = Array.isArray(raw.followUpTickets)
    ? raw.followUpTickets.filter(
        (f): f is FollowUpTicketRecord =>
          Boolean(
            f &&
              typeof f === 'object' &&
              typeof f.id === 'string' &&
              typeof f.requiredSpecialtyToolId === 'string' &&
              f.ticket &&
              typeof f.ticket === 'object'
          )
      )
    : [];

  const epaLeakLogs = Array.isArray(raw.epaLeakLogs)
    ? raw.epaLeakLogs.filter((l): l is CareerProfile['epaLeakLogs'][number] => Boolean(l && typeof l === 'object'))
    : [];

  const fsrsCards: CareerProfile['fsrsCards'] = {};
  if (isPlainRecord(raw.fsrsCards)) {
    for (const [cardId, card] of Object.entries(raw.fsrsCards)) {
      if (card && typeof card === 'object') {
        fsrsCards[cardId] = { ...(card as CareerProfile['fsrsCards'][string]) };
      }
    }
  }

  const dailyCompletedDates = Array.isArray(raw.dailyCompletedDates)
    ? Array.from(
        new Set(
          raw.dailyCompletedDates.filter(
            (d): d is string => typeof d === 'string' && d.trim().length > 0
          )
        )
      )
    : [];

  const selectedCity = getUsCityById(
    typeof raw.selectedCityId === 'string' && raw.selectedCityId.trim().length > 0
      ? raw.selectedCityId
      : DEFAULT_CAREER_CITY_ID
  );
  const startingCityId =
    typeof raw.startingCityId === 'string' && raw.startingCityId.trim().length > 0
      ? getUsCityById(raw.startingCityId).id
      : selectedCity.id;
  const hydratedWeather =
    raw.activeWeather &&
    typeof raw.activeWeather === 'object' &&
    raw.activeWeather.cityId === selectedCity.id &&
    raw.activeWeather.inGameDay === calendar.inGameDay &&
    raw.activeWeather.season === calendar.season
      ? raw.activeWeather
      : rollDailyCityWeather(selectedCity, calendar.season, calendar.inGameDay, calendar.year);

  const masterSeed =
    typeof raw.masterSeed === 'string' && raw.masterSeed.trim().length > 0
      ? normalizeSeedCode(raw.masterSeed, selectedCity.stateCode)
      : defaults.masterSeed;

  return {
    techName,
    masterSeed,
    level,
    xp,
    rank,
    cashUsd,
    trustScore,
    inGameDay: calendar.inGameDay,
    calendar: { ...calendar, regionId: selectedCity.id },
    selectedCityId: selectedCity.id,
    startingCityId,
    activeWeather: hydratedWeather,
    completedTicketIds,
    onboardingComplete,
    ownedToolIds: Array.from(ownedSet),
    equippedToolIds: Array.from(equippedIdSet),
    equippedToolsByCategory,
    toolBatteryPct: sanitizeNumberMap(raw.toolBatteryPct),
    toolJobsSinceCal: sanitizeNumberMap(raw.toolJobsSinceCal),
    vanStock: mergedVanStock,
    pendingCallbacks,
    activeDayCalls,
    followUpTickets,
    epaLeakLogs,
    fsrsCards,
    dailyCompletedDates
  };
}

export function createInitialCareerProfile(
  baselineTools: ToolDef[],
  startingCityId: string = DEFAULT_CAREER_CITY_ID,
  customMasterSeed?: string
): CareerProfile {
  const ownedToolIds = baselineTools.filter((t) => t.tier === 'baseline').map((t) => t.id);
  const equippedToolsByCategory: CareerProfile['equippedToolsByCategory'] = {};
  for (const t of baselineTools) {
    if (t.tier === 'baseline' && !equippedToolsByCategory[t.category]) {
      equippedToolsByCategory[t.category] = t.id;
    }
  }

  const city = getUsCityById(startingCityId);
  const calendar = createInitialCareerCalendar(city.id);
  const activeWeather = rollDailyCityWeather(city, calendar.season, calendar.inGameDay, calendar.year);
  const masterSeed = customMasterSeed?.trim()
    ? normalizeSeedCode(customMasterSeed, city.stateCode)
    : generateShareableSeed(city.stateCode);

  return {
    techName: 'Apprentice Tech',
    masterSeed,
    level: 1,
    xp: 0,
    rank: 'Apprentice',
    cashUsd: 250,
    trustScore: 80,
    inGameDay: calendar.inGameDay,
    calendar,
    selectedCityId: city.id,
    startingCityId: city.id,
    activeWeather,
    completedTicketIds: [],
    onboardingComplete: false,
    ownedToolIds,
    equippedToolIds: Object.values(equippedToolsByCategory).filter((id): id is string => Boolean(id)),
    equippedToolsByCategory,
    toolBatteryPct: {},
    toolJobsSinceCal: {},
    vanStock: [
      { partSku: 'cap_dual_45_5', name: '45/5 µF 440V Dual Run Capacitor', costUsd: 18, quantity: 3 },
      { partSku: 'contactor_1p_30a', name: 'Eaton C25CNB130T 1P+Shunt 30A Contactor', costUsd: 22, quantity: 2 },
      { partSku: 'fuse_atc_3a', name: '3A Purple ATC Control Fuse (5-pack)', costUsd: 6, quantity: 5 },
      { partSku: 'schrader_core', name: 'A2L/R-410A Valve Core + Brass Cap', costUsd: 5, quantity: 4 },
      { partSku: 'filter_drier_083', name: 'Sporlan C-083-S Bi-Flow Filter Drier', costUsd: 28, quantity: 2 },
      { partSku: 'coil_cleaner', name: 'Condenser Coil Cleaner (1 gal)', costUsd: 14, quantity: 3 },
      { partSku: 'pitco_thermopile_60125501', name: 'Pitco 60125501 750 mV Thermopile (36")', costUsd: 38, quantity: 2 },
      { partSku: 'pitco_hilimit_pp10084', name: 'Pitco PP10084 450°F Manual-Reset Hi-Limit', costUsd: 42, quantity: 2 },
      { partSku: 'pitco_tstat_p5047588', name: 'Pitco P5047588 Operating Thermostat (200–400°F)', costUsd: 68, quantity: 1 },
      { partSku: 'pitco_gas_valve_7000mvrlc', name: 'Robertshaw 7000MVRLC Millivolt Gas Valve', costUsd: 118, quantity: 1 },
      { partSku: 'pitco_drain_switch', name: 'Pitco Drain Valve Interlock Safety Switch', costUsd: 29, quantity: 2 }
    ],
    pendingCallbacks: [],
    activeDayCalls: [],
    followUpTickets: [],
    epaLeakLogs: [],
    fsrsCards: {},
    dailyCompletedDates: []
  };
}

export function buildDailyScorecard(
  ticket: JobTicket,
  manifest: WorkmanshipManifest,
  grade: JobGrade = 'B'
): string {
  const dateTag = ticket.dailySeedDate ?? '2026-12-21';
  const dayNum = Math.abs(dateTag.split('-').reduce((acc, n) => acc * 31 + Number(n), 7)) % 900 + 100;
  const mins = Math.floor(manifest.elapsedSec / 60);
  const secs = Math.floor(manifest.elapsedSec % 60);
  const safetyPct = Math.max(0, 100 - manifest.safetyViolations.length * 25);
  return `HVAC-SIM #${dayNum} | Grade ${grade} | ${mins}m ${secs}s | ${manifest.wastedParts.length} Wasted Parts | ${safetyPct}% Safety`;
}

function baseXpForCareerTier(tier: 1 | 2 | 3 | 4): number {
  if (tier === 1) return 80;
  if (tier === 2) return 110;
  if (tier === 3) return 145;
  return 180;
}

export function calculateJobInvoice(
  ticket: JobTicket,
  manifest: WorkmanshipManifest,
  difficulty: 'apprentice' | 'journeyman' | 'master' = 'apprentice',
  currentDay = 1
): InvoiceBreakdown {
  if (ticket.isMistakeLab) {
    return {
      ticketId: ticket.ticketId,
      basePayoutUsd: 0,
      speedBonusUsd: 0,
      precisionBonusUsd: 0,
      safetyBonusUsd: 0,
      wastedPartsDeductionUsd: 0,
      loanerFeesUsd: 0,
      epaFinesUsd: 0,
      totalPayoutUsd: 0,
      xpEarned: 25,
      trustDelta: 0,
      remainingFaults: [],
      integrityWarnings: [],
      integrityBlocked: false,
      integrityBlockReasons: [],
      scheduledCallback: null,
      grade: 'A',
      gradeMultiplier: 1.0,
      firstTimeFix: false,
      firstTimeFixBonusUsd: 0,
      firstTimeFixBonusXp: 0,
      safetyCraftScore: 100,
      safetyCraftItems: [
        { label: 'Safe Mistake Lab ($0 Penalty Drill)', passed: true, deltaPoints: 0 }
      ],
      wastedPartItems: [],
      isReturnVisitDiagnostic: false,
      followUpRecord: null
    };
  }

  const integrity = runWorkspaceIntegrityCheck(manifest, difficulty);
  const isPitco = manifest.applianceId === PITCO_SG14_APPLIANCE_ID || manifest.applianceId.startsWith('pitco_');
  const solvedAll = manifest.activeFaultIdsRemaining.length === 0;
  const basePayoutUsd = solvedAll ? ticket.basePayoutUsd : Math.round(ticket.basePayoutUsd * 0.25);
  const baseXp = solvedAll ? baseXpForCareerTier(ticket.careerTier) : 25;

  // Itemized wasted-part wholesale deductions (Parts-Cannon Penalty)
  const wastedPartItems: WastedPartLineItem[] = manifest.wastedParts.map((sku) => getPartWholesaleInfo(sku));
  const wastedPartsCostSum = wastedPartItems.reduce((acc, item) => acc + item.costUsd, 0);
  const lostToolFeeUsd =
    !integrity.blocked && difficulty !== 'apprentice' ? manifest.toolsLeftInUnit.length * 45 : 0;
  const wastedPartsDeductionUsd = wastedPartsCostSum + lostToolFeeUsd;

  // First-Time Fix Bonus (+25% cash & XP when root cause fixed with zero healthy parts swapped)
  const firstTimeFix = solvedAll && manifest.wastedParts.length === 0;
  const firstTimeFixBonusUsd = firstTimeFix ? Math.round(basePayoutUsd * 0.25) : 0;
  const firstTimeFixBonusXp = firstTimeFix ? Math.round(baseXp * 0.25) : 0;

  // Safety & Craftsmanship Score (0..100) with transparent line items
  let safetyCraftScore = 100;
  const safetyCraftItems: SafetyCraftCheckItem[] = [];

  if (manifest.safetyViolations.length === 0) {
    safetyCraftItems.push({ label: 'Zero Safety Violations', passed: true, deltaPoints: 0 });
  } else {
    const pen = manifest.safetyViolations.length * 25;
    safetyCraftScore -= pen;
    safetyCraftItems.push({
      label: `${manifest.safetyViolations.length} Safety Violation(s)`,
      passed: false,
      deltaPoints: -pen
    });
  }

  if (firstTimeFix) {
    safetyCraftItems.push({ label: 'First-Time Fix (No Healthy Parts Swapped)', passed: true, deltaPoints: 0 });
  } else if (manifest.wastedParts.length > 0) {
    const pen = Math.min(30, manifest.wastedParts.length * 10);
    safetyCraftScore -= pen;
    safetyCraftItems.push({
      label: `Parts-Cannon (${manifest.wastedParts.length} unnecessary swap${manifest.wastedParts.length > 1 ? 's' : ''})`,
      passed: false,
      deltaPoints: -pen
    });
  }

  if (isPitco) {
    if (manifest.nfpa54SoapRequired) {
      if (manifest.nfpa54SoapChecked) {
        safetyCraftItems.push({ label: 'NFPA 54 Gas-Union Soap Check', passed: true, deltaPoints: 0 });
      } else {
        safetyCraftScore -= 15;
        safetyCraftItems.push({ label: 'NFPA 54 Soap Check Skipped', passed: false, deltaPoints: -15 });
      }
    }
    if (manifest.panelsReinstalled) {
      safetyCraftItems.push({ label: 'Front Control Door Closed', passed: true, deltaPoints: 0 });
    } else {
      safetyCraftScore -= 10;
      safetyCraftItems.push({ label: 'Front Control Door Left Open', passed: false, deltaPoints: -10 });
    }
  } else {
    if (manifest.liveDeadLiveCompleted || manifest.lotoUsedProperly) {
      safetyCraftItems.push({ label: 'LOTO & Live-Dead-Live Verified', passed: true, deltaPoints: 0 });
    } else {
      safetyCraftScore -= 15;
      safetyCraftItems.push({ label: 'LOTO / Live-Dead-Live Incomplete', passed: false, deltaPoints: -15 });
    }
    if (manifest.capacitorDischargedBeforeTest) {
      safetyCraftItems.push({ label: 'Capacitor Safely Discharged', passed: true, deltaPoints: 0 });
    } else {
      safetyCraftScore -= 10;
      safetyCraftItems.push({ label: 'Capacitor Not Discharged', passed: false, deltaPoints: -10 });
    }
    if (manifest.panelsReinstalled && manifest.fastenersInstalled >= manifest.fastenersRequired) {
      safetyCraftItems.push({ label: 'Panels & All Fasteners Restored', passed: true, deltaPoints: 0 });
    } else {
      safetyCraftScore -= 15;
      safetyCraftItems.push({ label: 'Missing Panel or Fasteners', passed: false, deltaPoints: -15 });
    }
  }

  if (manifest.toolsLeftInUnit.length === 0) {
    safetyCraftItems.push({ label: 'All Tools Stowed Cleanly', passed: true, deltaPoints: 0 });
  } else {
    safetyCraftScore -= 15;
    safetyCraftItems.push({ label: `${manifest.toolsLeftInUnit.length} Tool(s) Left Behind`, passed: false, deltaPoints: -15 });
  }

  if (manifest.beforePhotoTaken) {
    safetyCraftScore = Math.min(100, safetyCraftScore + 5);
    safetyCraftItems.push({ label: 'Before Wiring Photo Documented', passed: true, deltaPoints: 5 });
  }

  safetyCraftScore = Math.max(0, Math.min(100, safetyCraftScore));

  // Final S / A / B / C Job Grade & Multiplier
  let grade: JobGrade;
  if (!solvedAll) {
    grade = 'C';
  } else if (safetyCraftScore >= 92 && firstTimeFix && manifest.safetyViolations.length === 0) {
    grade = 'S';
  } else if (safetyCraftScore >= 80 && manifest.safetyViolations.length === 0) {
    grade = 'A';
  } else if (safetyCraftScore >= 65) {
    grade = 'B';
  } else {
    grade = 'C';
  }
  const gradeMultiplier = JOB_GRADE_MULTIPLIERS[grade];

  const safetyBonusUsd =
    solvedAll && manifest.safetyViolations.length === 0 && safetyCraftScore >= 85
      ? Math.round(basePayoutUsd * 0.1)
      : 0;
  const speedBonusUsd = 0;
  const precisionBonusUsd = 0;
  const loanerFeesUsd = manifest.usedLoanerRecovery ? 15 : 0;
  const epaFinesUsd = manifest.epaLeakLogRequired && !manifest.epaLeakLogSubmitted ? 120 : 0;

  const grossWithGrade = Math.round((basePayoutUsd + firstTimeFixBonusUsd + safetyBonusUsd) * gradeMultiplier);
  const totalPayoutUsd = Math.max(
    0,
    grossWithGrade - wastedPartsDeductionUsd - loanerFeesUsd - epaFinesUsd
  );

  const followUpBonusXp = solvedAll && ticket.isFollowUpReturn ? 55 : 0;
  const xpEarned = solvedAll
    ? Math.round((baseXp + firstTimeFixBonusXp) * gradeMultiplier) + followUpBonusXp
    : 25;

  const trustDelta = solvedAll
    ? Math.max(-20, 6 - integrity.trustPenalty - manifest.safetyViolations.length * 5)
    : -8;

  const scheduledCallback = scheduleCallbacksFromManifest(manifest, currentDay);
  const regionalPayMultiplier = ticket.regionalPayMultiplier;
  const weatherSurgePct = ticket.weatherSurgePct ?? 0;
  const weatherSurgeBonusUsd =
    solvedAll && weatherSurgePct > 0
      ? Math.round(basePayoutUsd - basePayoutUsd / (1 + weatherSurgePct / 100))
      : 0;

  return {
    ticketId: ticket.ticketId,
    basePayoutUsd,
    speedBonusUsd,
    precisionBonusUsd,
    safetyBonusUsd,
    wastedPartsDeductionUsd,
    loanerFeesUsd,
    epaFinesUsd,
    totalPayoutUsd,
    xpEarned,
    trustDelta,
    remainingFaults: [...manifest.activeFaultIdsRemaining],
    integrityWarnings: integrity.warnings,
    integrityBlocked: integrity.blocked,
    integrityBlockReasons: integrity.blockReasons,
    scheduledCallback,
    dailyScorecard: ticket.isDailyChallenge ? buildDailyScorecard(ticket, manifest, grade) : undefined,
    grade,
    gradeMultiplier,
    firstTimeFix,
    firstTimeFixBonusUsd,
    firstTimeFixBonusXp,
    safetyCraftScore,
    safetyCraftItems,
    wastedPartItems,
    isReturnVisitDiagnostic: false,
    followUpRecord: null,
    regionalPayMultiplier,
    weatherSurgePct: weatherSurgePct > 0 ? weatherSurgePct : undefined,
    weatherSurgeBonusUsd: weatherSurgeBonusUsd > 0 ? weatherSurgeBonusUsd : undefined,
    weatherSurgeLabel: ticket.weatherSurgeLabel
  };
}

export function applyInvoiceToProfile(
  profile: CareerProfile,
  ticket: JobTicket,
  invoice: InvoiceBreakdown
): CareerProfile {
  const newXp = profile.xp + invoice.xpEarned;
  const newLevel = Math.max(1, 1 + Math.floor(newXp / 250));
  const newRank = rankFromXp(newXp);

  // Hybrid Return-Visit diagnostic trip: pays trip fee + XP, logs Follow-Up, keeps current day active
  if (invoice.isReturnVisitDiagnostic && invoice.followUpRecord) {
    const fu = invoice.followUpRecord;
    const dedupedFollowUps = [
      ...profile.followUpTickets.filter((x) => x.sourceTicketId !== fu.sourceTicketId && x.id !== fu.id),
      fu
    ];
    const updatedDayCalls = profile.activeDayCalls.map((c) =>
      c.id === ticket.ticketId || c.ticket.ticketId === ticket.ticketId
        ? { ...c, status: 'follow_up_scheduled' as const }
        : c
    );
    return {
      ...profile,
      xp: newXp,
      level: newLevel,
      rank: newRank,
      cashUsd: Math.max(0, profile.cashUsd + invoice.totalPayoutUsd),
      trustScore: Math.max(0, Math.min(100, profile.trustScore + invoice.trustDelta)),
      activeDayCalls: updatedDayCalls,
      followUpTickets: dedupedFollowUps
    };
  }

  const completed = profile.completedTicketIds.includes(ticket.ticketId)
    ? profile.completedTicketIds
    : [...profile.completedTicketIds, ticket.ticketId];

  const onboardingDone =
    profile.onboardingComplete ||
    ['OB-01', 'OB-02', 'OB-03', 'OB-04'].every((id) => completed.includes(id));

  const dailyDone =
    ticket.isDailyChallenge && ticket.dailySeedDate && !profile.dailyCompletedDates.includes(ticket.dailySeedDate)
      ? [...profile.dailyCompletedDates, ticket.dailySeedDate]
      : profile.dailyCompletedDates;

  const pendingCallbacks = invoice.scheduledCallback
    ? [...profile.pendingCallbacks, invoice.scheduledCallback]
    : profile.pendingCallbacks;

  const remainingFollowUps = ticket.followUpId
    ? profile.followUpTickets.filter((x) => x.id !== ticket.followUpId)
    : profile.followUpTickets;

  const updatedDayCalls = profile.activeDayCalls.map((c) =>
    c.id === ticket.ticketId ||
    c.ticket.ticketId === ticket.ticketId ||
    (ticket.followUpId && `FU-${c.id}` === ticket.followUpId)
      ? { ...c, status: 'completed' as const }
      : c
  );

  const currentCalendar = profile.calendar ?? {
    ...createInitialCareerCalendar(),
    inGameDay: Math.max(1, profile.inGameDay)
  };
  const shouldAdvanceDay = !invoice.integrityBlocked && !ticket.isMistakeLab;
  const nextCalendar = shouldAdvanceDay
    ? advanceCareerCalendar(currentCalendar, 1)
    : currentCalendar;
  const activeCity = getUsCityById(profile.selectedCityId ?? currentCalendar.regionId);
  const nextWeather = shouldAdvanceDay
    ? rollDailyCityWeather(activeCity, nextCalendar.season, nextCalendar.inGameDay, nextCalendar.year)
    : profile.activeWeather ?? rollDailyCityWeather(activeCity, nextCalendar.season, nextCalendar.inGameDay, nextCalendar.year);

  return {
    ...profile,
    xp: newXp,
    level: newLevel,
    rank: newRank,
    cashUsd: Math.max(0, profile.cashUsd + invoice.totalPayoutUsd),
    trustScore: Math.max(0, Math.min(100, profile.trustScore + invoice.trustDelta)),
    inGameDay: nextCalendar.inGameDay,
    calendar: { ...nextCalendar, regionId: activeCity.id },
    selectedCityId: activeCity.id,
    startingCityId: profile.startingCityId ?? activeCity.id,
    activeWeather: nextWeather,
    completedTicketIds: completed,
    onboardingComplete: onboardingDone,
    pendingCallbacks,
    activeDayCalls: updatedDayCalls,
    followUpTickets: remainingFollowUps,
    dailyCompletedDates: dailyDone
  };
}

export function selectStartingCareerCity(
  profile: CareerProfile,
  cityId: string
): CareerProfile {
  const city = getUsCityById(cityId);
  const calendar = profile.calendar
    ? { ...profile.calendar, regionId: city.id }
    : createInitialCareerCalendar(city.id);
  const activeWeather = rollDailyCityWeather(city, calendar.season, calendar.inGameDay, calendar.year);
  return {
    ...profile,
    selectedCityId: city.id,
    startingCityId: city.id,
    calendar,
    activeWeather,
    activeDayCalls: []
  };
}

export function relocateCareerCity(
  profile: CareerProfile,
  targetCityId: string
): { ok: boolean; reason: string; profile: CareerProfile } {
  const check = canRelocateToCity(profile, targetCityId);
  if (!check.allowed) {
    return { ok: false, reason: check.reason, profile };
  }
  const city = getUsCityById(targetCityId);
  const calendar = profile.calendar
    ? { ...profile.calendar, regionId: city.id }
    : createInitialCareerCalendar(city.id);
  const activeWeather = rollDailyCityWeather(city, calendar.season, calendar.inGameDay, calendar.year);
  return {
    ok: true,
    reason: `Relocated base to ${city.name}, ${city.stateCode}.`,
    profile: {
      ...profile,
      selectedCityId: city.id,
      calendar,
      activeWeather,
      activeDayCalls: []
    }
  };
}

export interface BuyToolResult {
  ok: boolean;
  reason?: 'already_owned' | 'rank_locked' | 'insufficient_funds';
  profile: CareerProfile;
  unlockedFollowUpIds: string[];
}

export interface EquipToolResult {
  ok: boolean;
  reason?: 'not_owned';
  profile: CareerProfile;
}

export function isFollowUpReady(
  followUp: Pick<FollowUpTicketRecord, 'requiredSpecialtyToolId'>,
  ownedToolIds: readonly string[]
): boolean {
  return ownedToolIds.includes(followUp.requiredSpecialtyToolId);
}

export function getReadyFollowUpCount(profile: CareerProfile): number {
  return profile.followUpTickets.filter((fu) => isFollowUpReady(fu, profile.ownedToolIds)).length;
}

function normalizeEquippedToolIds(equippedByCat: Partial<Record<ToolCategory, string>>): string[] {
  return Array.from(new Set(Object.values(equippedByCat).filter((x): x is string => Boolean(x))));
}

export function buyTool(profile: CareerProfile, tool: ToolDef): BuyToolResult {
  if (profile.ownedToolIds.includes(tool.id)) {
    return {
      ok: false,
      reason: 'already_owned',
      profile,
      unlockedFollowUpIds: []
    };
  }
  if (!meetsRankRequirement(profile.xp, tool.requiredRank)) {
    return {
      ok: false,
      reason: 'rank_locked',
      profile,
      unlockedFollowUpIds: []
    };
  }
  if (profile.cashUsd < tool.priceUsd) {
    return {
      ok: false,
      reason: 'insufficient_funds',
      profile,
      unlockedFollowUpIds: []
    };
  }

  const nextByCat = {
    ...profile.equippedToolsByCategory,
    [tool.category]: tool.id
  };
  const nextOwned = [...profile.ownedToolIds, tool.id];
  const unlockedFollowUpIds = profile.followUpTickets
    .filter((fu) => fu.requiredSpecialtyToolId === tool.id)
    .map((fu) => fu.id);

  const nextProfile: CareerProfile = {
    ...profile,
    cashUsd: profile.cashUsd - tool.priceUsd,
    ownedToolIds: nextOwned,
    equippedToolsByCategory: nextByCat,
    equippedToolIds: normalizeEquippedToolIds(nextByCat)
  };

  return {
    ok: true,
    profile: nextProfile,
    unlockedFollowUpIds
  };
}

export function equipTool(profile: CareerProfile, tool: ToolDef): EquipToolResult {
  if (!profile.ownedToolIds.includes(tool.id)) {
    return {
      ok: false,
      reason: 'not_owned',
      profile
    };
  }
  const nextByCat = {
    ...profile.equippedToolsByCategory,
    [tool.category]: tool.id
  };
  return {
    ok: true,
    profile: {
      ...profile,
      equippedToolsByCategory: nextByCat,
      equippedToolIds: normalizeEquippedToolIds(nextByCat)
    }
  };
}

export function purchaseTool(profile: CareerProfile, tool: ToolDef): CareerProfile | null {
  if (profile.ownedToolIds.includes(tool.id)) return profile;
  const res = buyTool(profile, tool);
  return res.ok ? res.profile : null;
}
