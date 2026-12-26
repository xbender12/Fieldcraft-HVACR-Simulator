import {
  CareerProfile,
  CareerRank,
  InvoiceBreakdown,
  JobTicket,
  ToolDef,
  WorkmanshipManifest
} from '@hvac/schema';
import { scheduleCallbacksFromManifest } from './callbackEngine.js';
import { advanceCareerCalendar, createInitialCareerCalendar } from './calendar.js';
import { runWorkspaceIntegrityCheck } from './toolBag.js';

export function rankFromLevel(level: number): CareerRank {
  if (level <= 5) return 'Green Apprentice';
  if (level <= 12) return 'Field Technician';
  if (level <= 20) return 'Lead Commercial Tech';
  return 'Independent Shop Owner';
}

export function createInitialCareerProfile(baselineTools: ToolDef[]): CareerProfile {
  const ownedToolIds = baselineTools.filter((t) => t.tier === 'baseline').map((t) => t.id);
  const equippedToolsByCategory: CareerProfile['equippedToolsByCategory'] = {};
  for (const t of baselineTools) {
    if (t.tier === 'baseline' && !equippedToolsByCategory[t.category]) {
      equippedToolsByCategory[t.category] = t.id;
    }
  }

  const calendar = createInitialCareerCalendar();

  return {
    techName: 'Apprentice Tech',
    level: 1,
    xp: 0,
    rank: 'Green Apprentice',
    cashUsd: 250,
    trustScore: 80,
    inGameDay: calendar.inGameDay,
    calendar,
    completedTicketIds: [],
    onboardingComplete: false,
    ownedToolIds,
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
    epaLeakLogs: [],
    fsrsCards: {},
    dailyCompletedDates: []
  };
}

export function buildDailyScorecard(
  ticket: JobTicket,
  manifest: WorkmanshipManifest
): string {
  const dateTag = ticket.dailySeedDate ?? '2026-12-21';
  const dayNum = Math.abs(dateTag.split('-').reduce((acc, n) => acc * 31 + Number(n), 7)) % 900 + 100;
  const mins = Math.floor(manifest.elapsedSec / 60);
  const secs = Math.floor(manifest.elapsedSec % 60);
  const safetyPct = Math.max(0, 100 - manifest.safetyViolations.length * 25);
  return `HVAC-SIM #${dayNum} | Carrier 24SCA536 | ${mins}m ${secs}s | ${manifest.wastedParts.length} Wasted Parts | ${safetyPct}% Safety`;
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
      scheduledCallback: null
    };
  }

  const integrity = runWorkspaceIntegrityCheck(manifest, difficulty);

  const solvedAll = manifest.activeFaultIdsRemaining.length === 0;
  const basePayoutUsd = solvedAll ? ticket.basePayoutUsd : Math.round(ticket.basePayoutUsd * 0.25);

  const speedBonusUsd = solvedAll && manifest.elapsedSec <= 300 ? 35 : 0;
  const precisionBonusUsd = solvedAll && manifest.wastedParts.length === 0 ? 40 : 0;
  const safetyBonusUsd =
    manifest.liveDeadLiveCompleted && manifest.safetyViolations.length === 0 ? 30 : 0;

  const lostToolFeeUsd =
    !integrity.blocked && difficulty !== 'apprentice' ? manifest.toolsLeftInUnit.length * 45 : 0;
  const wastedPartsDeductionUsd = manifest.wastedParts.length * 25 + lostToolFeeUsd;
  const loanerFeesUsd = manifest.usedLoanerRecovery ? 15 : 0;
  const epaFinesUsd = manifest.epaLeakLogRequired && !manifest.epaLeakLogSubmitted ? 120 : 0;

  const totalPayoutUsd = Math.max(
    0,
    basePayoutUsd +
      speedBonusUsd +
      precisionBonusUsd +
      safetyBonusUsd -
      wastedPartsDeductionUsd -
      loanerFeesUsd -
      epaFinesUsd
  );

  const xpEarned = solvedAll
    ? 120 + (precisionBonusUsd > 0 ? 40 : 0) + (safetyBonusUsd > 0 ? 30 : 0)
    : 25;

  const trustDelta = solvedAll
    ? Math.max(-20, 6 - integrity.trustPenalty - manifest.safetyViolations.length * 5)
    : -8;

  const scheduledCallback = scheduleCallbacksFromManifest(manifest, currentDay);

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
    dailyScorecard: ticket.isDailyChallenge ? buildDailyScorecard(ticket, manifest) : undefined
  };
}

export function applyInvoiceToProfile(
  profile: CareerProfile,
  ticket: JobTicket,
  invoice: InvoiceBreakdown
): CareerProfile {
  const newXp = profile.xp + invoice.xpEarned;
  const newLevel = Math.max(1, 1 + Math.floor(newXp / 250));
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

  const currentCalendar = profile.calendar ?? {
    ...createInitialCareerCalendar(),
    inGameDay: Math.max(1, profile.inGameDay)
  };
  const shouldAdvanceDay = !invoice.integrityBlocked && !ticket.isMistakeLab;
  const nextCalendar = shouldAdvanceDay
    ? advanceCareerCalendar(currentCalendar, 1)
    : currentCalendar;

  return {
    ...profile,
    xp: newXp,
    level: newLevel,
    rank: rankFromLevel(newLevel),
    cashUsd: Math.max(0, profile.cashUsd + invoice.totalPayoutUsd),
    trustScore: Math.max(0, Math.min(100, profile.trustScore + invoice.trustDelta)),
    inGameDay: nextCalendar.inGameDay,
    calendar: nextCalendar,
    completedTicketIds: completed,
    onboardingComplete: onboardingDone,
    pendingCallbacks,
    dailyCompletedDates: dailyDone
  };
}

export function purchaseTool(profile: CareerProfile, tool: ToolDef): CareerProfile | null {
  if (profile.ownedToolIds.includes(tool.id)) return profile;
  if (profile.cashUsd < tool.priceUsd) return null;
  return {
    ...profile,
    cashUsd: profile.cashUsd - tool.priceUsd,
    ownedToolIds: [...profile.ownedToolIds, tool.id],
    equippedToolsByCategory: {
      ...profile.equippedToolsByCategory,
      [tool.category]: tool.id
    }
  };
}
