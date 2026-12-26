import { RefrigerantId } from '@hvac/schema';
import { REFRIGERANT_PT_SPECS } from './antoinePt.js';

export type EpaCategory = 'comfort' | 'commercial_refrig' | 'ipr' | 'small_appliance' | 'exempt_res_lc';

export interface LeakRateInput {
  fullChargeLbs: number;
  addedLbs: number;
  method: 'annualizing' | 'rolling_average';
  daysSinceLastAddition: number;
  lbsAddedPast365Days?: number;
  epaCategory: EpaCategory;
  refrigerant: RefrigerantId;
}

export interface LeakRateResult {
  coveredBySubpartC: boolean;
  annualLeakRatePct: number;
  triggerThresholdPct: number;
  exceedsTrigger: boolean;
  repairDeadlineDays: number | null;
  requiresHawkChronicReport: boolean;
  initialVerificationRequired: boolean;
  followUpVerificationDays: number | null;
  inspectionFrequency: 'quarterly' | 'annual' | 'none';
  citation: string;
}

/**
 * 2026 EPA 40 CFR Part 84 Subpart C leak-repair engine (effective Jan 1, 2026).
 * Threshold lowered from legacy 50 lb ODS to 15 lb HFC / GWP > 53 substitute.
 */
export function calculateEpa2026LeakRate(input: LeakRateInput): LeakRateResult {
  const gwp = input.refrigerant === 'NONE' ? 0 : REFRIGERANT_PT_SPECS[input.refrigerant].gwpAr4;
  const coveredBySubpartC =
    input.fullChargeLbs >= 15 &&
    gwp > 53 &&
    input.epaCategory !== 'small_appliance' &&
    input.epaCategory !== 'exempt_res_lc';

  let annualLeakRatePct = 0;
  if (input.fullChargeLbs > 0) {
    if (input.method === 'annualizing') {
      const denomDays = Math.max(1, Math.min(input.daysSinceLastAddition || 365, 365));
      annualLeakRatePct = (input.addedLbs / input.fullChargeLbs) * (365 / denomDays) * 100;
    } else {
      const sumLbs = (input.lbsAddedPast365Days ?? 0) + input.addedLbs;
      annualLeakRatePct = (sumLbs / input.fullChargeLbs) * 100;
    }
  }

  let triggerThresholdPct = 10;
  if (input.epaCategory === 'commercial_refrig') triggerThresholdPct = 20;
  else if (input.epaCategory === 'ipr') triggerThresholdPct = 30;

  const exceedsTrigger = coveredBySubpartC && annualLeakRatePct > triggerThresholdPct;
  const requiresHawkChronicReport = coveredBySubpartC && annualLeakRatePct >= 125;

  let inspectionFrequency: LeakRateResult['inspectionFrequency'] = 'none';
  if (exceedsTrigger) {
    inspectionFrequency =
      input.fullChargeLbs >= 500 &&
      (input.epaCategory === 'commercial_refrig' || input.epaCategory === 'ipr')
        ? 'quarterly'
        : 'annual';
  }

  return {
    coveredBySubpartC,
    annualLeakRatePct,
    triggerThresholdPct,
    exceedsTrigger,
    repairDeadlineDays: exceedsTrigger ? (input.epaCategory === 'ipr' ? 120 : 30) : null,
    requiresHawkChronicReport,
    initialVerificationRequired: exceedsTrigger,
    followUpVerificationDays: exceedsTrigger ? 10 : null,
    inspectionFrequency,
    citation: '40 CFR 84.102 / 84.106 (AIM Act, eff. Jan 1, 2026)'
  };
}

/** EPA SNAP Rule 26 / UL 60335-2-89 (2nd Ed.) R-290 propane charge limits */
export function validateR290ChargeLimit(
  grams: number,
  cabinetType: 'closed_door' | 'open_display'
): { compliant: boolean; limitGrams: number; message: string } {
  const limitGrams = cabinetType === 'closed_door' ? 304 : 494;
  const compliant = grams <= limitGrams;
  return {
    compliant,
    limitGrams,
    message: compliant
      ? `Compliant: ${grams} g ≤ ${limitGrams} g SNAP Rule 26 ceiling.`
      : `EXCEEDS LIMIT: ${grams} g > ${limitGrams} g ceiling (${cabinetType === 'closed_door' ? '8×LFL closed door' : '13×LFL open case'}).`
  };
}

export const EPA_STATUTORY_PENALTIES_2026 = {
  administrativePerDayUsd: 59114,
  administrativeCapUsd: 472901,
  judicialPerDayUsd: 124426,
  citation: '40 CFR § 19.4 (90 FR 1375, Jan 8, 2025)'
} as const;
