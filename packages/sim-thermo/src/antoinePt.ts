import { RefrigerantId, SafetyClass } from '@hvac/schema';

export interface AntoineCurve {
  A: number;
  B: number;
  C: number;
}

export interface RefrigerantPtSpec {
  id: Exclude<RefrigerantId, 'NONE'>;
  safetyClass: Exclude<SafetyClass, 'NONE'>;
  gwpAr4: number;
  isBlend: boolean;
  bubble: AntoineCurve;
  dew: AntoineCurve;
  glideAt40F: number;
  notes: string;
}

/**
 * Exact 3-parameter Antoine equations fitted against NIST REFPROP 10.0 / CoolProp 8.0 / Chemours
 * saturation tables (-20°F to 120°F), Blueprint Section 7 (pages 46-49).
 * P_psia(T_C) = exp(A + B / (T_C + C))
 */
export const REFRIGERANT_PT_SPECS: Record<Exclude<RefrigerantId, 'NONE'>, RefrigerantPtSpec> = {
  'R-410A': {
    id: 'R-410A',
    safetyClass: 'A1',
    gwpAr4: 2088,
    isBlend: true,
    bubble: { A: 13.3721, B: -2329.62, C: 270.28 },
    dew: { A: 13.3911, B: -2341.71, C: 270.98 },
    glideAt40F: 0.2,
    notes: 'Near-azeotropic legacy split system refrigerant; charge as liquid.'
  },
  'R-454B': {
    id: 'R-454B',
    safetyClass: 'A2L',
    gwpAr4: 466,
    isBlend: true,
    bubble: { A: 13.1987, B: -2267.46, C: 266.83 },
    dew: { A: 13.4429, B: -2408.8, C: 274.25 },
    glideAt40F: 2.3,
    notes: '68.9% R-32 / 31.1% R-1234yf. Liquid charge ONLY; LH CGA 164 / CGA 166 adapter & A2L-rated tools required.'
  },
  'R-32': {
    id: 'R-32',
    safetyClass: 'A2L',
    gwpAr4: 675,
    isBlend: false,
    bubble: { A: 13.447, B: -2350.54, C: 270.85 },
    dew: { A: 13.447, B: -2350.54, C: 270.85 },
    glideAt40F: 0,
    notes: 'Single-component A2L (0°F glide); highest operating pressure.'
  },
  'R-404A': {
    id: 'R-404A',
    safetyClass: 'A1',
    gwpAr4: 3922,
    isBlend: true,
    bubble: { A: 12.9826, B: -2286.23, C: 268.92 },
    dew: { A: 12.979, B: -2273.67, C: 267.04 },
    glideAt40F: 0.9,
    notes: 'Commercial walk-ins & ice makers; >=15 lb triggers 2026 EPA 40 CFR 84.106 leak rules.'
  },
  'R-448A': {
    id: 'R-448A',
    safetyClass: 'A1',
    gwpAr4: 1387,
    isBlend: true,
    bubble: { A: 12.9756, B: -2253.27, C: 265.9 },
    dew: { A: 13.4811, B: -2490.87, C: 271.7 },
    glideAt40F: 10.1,
    notes: 'Solstice N40 medium/low-temp commercial retrofit for R-404A. High glide (~10°F): SH uses Dew, SC uses Bubble, liquid charge ONLY.'
  },
  'R-449A': {
    id: 'R-449A',
    safetyClass: 'A1',
    gwpAr4: 1397,
    isBlend: true,
    bubble: { A: 13.5015, B: -2569.66, C: 285.15 },
    dew: { A: 11.912, B: -1671.6, C: 220.0 },
    glideAt40F: 9.1,
    notes: 'Opteon XP40 medium/low-temp commercial retrofit for R-404A. High glide (~9°F): SH uses Dew, SC uses Bubble, liquid charge ONLY.'
  },
  'R-134a': {
    id: 'R-134a',
    safetyClass: 'A1',
    gwpAr4: 1430,
    isBlend: false,
    bubble: { A: 12.6436, B: -2183.5, C: 245.44 },
    dew: { A: 12.6436, B: -2183.5, C: 245.44 },
    glideAt40F: 0,
    notes: 'Medium-temperature commercial reach-ins.'
  },
  'R-290': {
    id: 'R-290',
    safetyClass: 'A3',
    gwpAr4: 3,
    isBlend: false,
    bubble: { A: 12.3068, B: -2134.72, C: 264.3 },
    dew: { A: 12.3068, B: -2134.72, C: 264.3 },
    glideAt40F: 0,
    notes: 'Refrigerant-grade propane (≥99.5% odorless). SNAP Rule 26: 304 g closed / 494 g open.'
  }
};

export const fToC = (tF: number): number => ((tF - 32) * 5) / 9;
export const cToF = (tC: number): number => (tC * 9) / 5 + 32;

export function atmosphericPsia(elevationFt = 0): number {
  const safeAlt = Math.max(-500, Math.min(15000, elevationFt));
  return 14.696 * Math.pow(1 - 6.87535e-6 * safeAlt, 5.2561);
}

export function psiaToPsig(pPsia: number, elevationFt = 0): number {
  return pPsia - atmosphericPsia(elevationFt);
}

export function psigToPsia(pPsig: number, elevationFt = 0): number {
  return pPsig + atmosphericPsia(elevationFt);
}

export function psigToInHgVac(pPsig: number): number {
  if (pPsig >= 0) return 0;
  return -pPsig / 0.491154;
}

export function satPsiaFromTempF(
  refrigerant: Exclude<RefrigerantId, 'NONE'>,
  tempF: number,
  curve: 'bubble' | 'dew'
): number {
  const { A, B, C } = REFRIGERANT_PT_SPECS[refrigerant][curve];
  const tC = fToC(tempF);
  return Math.exp(A + B / (tC + C));
}

export function satPsigFromTempF(
  refrigerant: Exclude<RefrigerantId, 'NONE'>,
  tempF: number,
  curve: 'bubble' | 'dew',
  elevationFt = 0
): number {
  return psiaToPsig(satPsiaFromTempF(refrigerant, tempF, curve), elevationFt);
}

export function satTempFFromPsia(
  refrigerant: Exclude<RefrigerantId, 'NONE'>,
  pPsia: number,
  curve: 'bubble' | 'dew'
): number {
  const safeP = Math.max(0.5, pPsia);
  const { A, B, C } = REFRIGERANT_PT_SPECS[refrigerant][curve];
  const tC = B / (Math.log(safeP) - A) - C;
  return cToF(tC);
}

export function satTempFFromPsig(
  refrigerant: Exclude<RefrigerantId, 'NONE'>,
  pPsig: number,
  curve: 'bubble' | 'dew',
  elevationFt = 0
): number {
  return satTempFFromPsia(refrigerant, psigToPsia(pPsig, elevationFt), curve);
}

/** Superheat ALWAYS uses DEW point saturation temperature (vapor). */
export function calculateSuperheatF(
  refrigerant: Exclude<RefrigerantId, 'NONE'>,
  suctionPsig: number,
  suctionLineTempF: number,
  elevationFt = 0
): number {
  const tDew = satTempFFromPsig(refrigerant, suctionPsig, 'dew', elevationFt);
  return suctionLineTempF - tDew;
}

/** Subcooling ALWAYS uses BUBBLE point saturation temperature (liquid). */
export function calculateSubcoolingF(
  refrigerant: Exclude<RefrigerantId, 'NONE'>,
  liquidPsig: number,
  liquidLineTempF: number,
  elevationFt = 0
): number {
  const tBubble = satTempFFromPsig(refrigerant, liquidPsig, 'bubble', elevationFt);
  return tBubble - liquidLineTempF;
}
