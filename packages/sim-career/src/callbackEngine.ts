import { DelayedCallbackRecord, WorkmanshipManifest } from '@hvac/schema';

/**
 * Delayed Callback & Compliance Audit Engine.
 * Inspects hidden WorkmanshipManifest at ticket close and schedules realistic callbacks
 * 2-5 in-game days later when shortcuts are taken.
 */
export function scheduleCallbacksFromManifest(
  manifest: WorkmanshipManifest,
  currentInGameDay: number
): DelayedCallbackRecord | null {
  if (manifest.jumpersLeftInUnit.length > 0) {
    return {
      id: `cb-${manifest.ticketId}-jumper`,
      sourceTicketId: manifest.ticketId,
      applianceId: manifest.applianceId,
      dueInGameDay: currentInGameDay + 1,
      reason: `Left live test jumper (${manifest.jumpersLeftInUnit.join(', ')}) — unit ran nonstop until coil iced!`,
      category: 'electrical',
      penaltyEstimateUsd: 195,
      resolved: false
    };
  }

  if (manifest.epaLeakLogRequired && !manifest.epaLeakLogSubmitted) {
    return {
      id: `cb-${manifest.ticketId}-epa`,
      sourceTicketId: manifest.ticketId,
      applianceId: manifest.applianceId,
      dueInGameDay: currentInGameDay + 3,
      reason: 'EPA 40 CFR 84.106 audit: missing leak-rate log after adding refrigerant to ≥15 lb HFC unit.',
      category: 'epa_audit',
      penaltyEstimateUsd: 350,
      resolved: false
    };
  }

  if (!manifest.vacuumDecayPassed && manifest.refrigerantAddedLbs > 0.5 && manifest.vacuumMicronsFinal > 500) {
    return {
      id: `cb-${manifest.ticketId}-vac`,
      sourceTicketId: manifest.ticketId,
      applianceId: manifest.applianceId,
      dueInGameDay: currentInGameDay + 4,
      reason: 'Skipped ≤500 µm vacuum decay test — residual moisture froze in metering device.',
      category: 'refrigerant',
      penaltyEstimateUsd: 210,
      resolved: false
    };
  }

  if (manifest.maxSpadeResistanceOhm > 0.5) {
    return {
      id: `cb-${manifest.ticketId}-spade`,
      sourceTicketId: manifest.ticketId,
      applianceId: manifest.applianceId,
      dueInGameDay: currentInGameDay + 2,
      reason: `Loose spade terminal (${manifest.maxSpadeResistanceOhm.toFixed(1)} Ω) overheated and burned off contactor blade.`,
      category: 'workmanship',
      penaltyEstimateUsd: 145,
      resolved: false
    };
  }

  if (!manifest.nitrogenPurgedOnRepair && manifest.refrigerantAddedLbs > 0.1) {
    return {
      id: `cb-${manifest.ticketId}-n2`,
      sourceTicketId: manifest.ticketId,
      applianceId: manifest.applianceId,
      dueInGameDay: currentInGameDay + 5,
      reason: 'Skipped dry-nitrogen purge during repair — copper-oxide scale plugged drier screen.',
      category: 'workmanship',
      penaltyEstimateUsd: 185,
      resolved: false
    };
  }

  return null;
}
