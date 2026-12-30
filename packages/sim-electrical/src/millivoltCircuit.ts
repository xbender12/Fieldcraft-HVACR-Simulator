import { PITCO_DIAGNOSTIC_THRESHOLDS } from '@hvac/schema';
import { cAbs, cMake } from './complex.js';
import { getNodeDiff, MnaSolver } from './mnaSolver.js';

export interface MillivoltParams {
  thermopileVocMv: number; // 500-750 mV healthy (650 mV benchmark)
  internalResistanceOhm: number; // 2.2 Ω
  valveCoilResistanceOhm: number; // 2.0 Ω
  safetyLoopResistanceOhm: number; // 0.25 Ω healthy, 2.75 Ω corroded high-limit spade
  valveEnabled: boolean; // False = open circuit test
}

export interface MillivoltResult {
  openCircuitMv: number;
  loadedThermopileMv: number;
  gasValveCoilMv: number;
  safetySwitchDropMv: number;
  loopCurrentMa: number;
  valvePullsIn: boolean;
}

/**
 * Pitco SG14 Commercial Gas Fryer self-powered DC millivolt loop solved via MNA (omega = 0).
 * Reproduces Blueprint Section 6B benchmarks:
 * - Healthy 0.25 Ω safety loop: 146.1 mA, 292.1 mV valve, 36.5 mV safety drop
 * - Corroded +2.5 Ω spade (2.75 Ω): 444.2 mV loaded TP, 187.1 mV valve, 257.2 mV drop
 */
export function solveMillivoltLoop(params: MillivoltParams): MillivoltResult {
  const solver = new MnaSolver('TP_NEG');
  const vocV = params.thermopileVocMv / 1000;
  solver.stampVoltageSource('TP_SRC', 'TP_NEG', cMake(vocV, 0));
  solver.stampResistor('TP_SRC', 'TP_POS', params.internalResistanceOhm);
  solver.stampResistor('TP_POS', 'HL_OUT', params.safetyLoopResistanceOhm);
  solver.stampResistor('HL_OUT', 'TP_NEG', params.valveEnabled ? params.valveCoilResistanceOhm : 1e11);

  const sol = solver.solve(0);
  const loadedThermopileMv = cAbs(getNodeDiff(sol, 'TP_POS', 'TP_NEG')) * 1000;
  const gasValveCoilMv = cAbs(getNodeDiff(sol, 'HL_OUT', 'TP_NEG')) * 1000;
  const safetySwitchDropMv = cAbs(getNodeDiff(sol, 'TP_POS', 'HL_OUT')) * 1000;
  const loopCurrentMa = params.valveEnabled ? (gasValveCoilMv / params.valveCoilResistanceOhm) : 0;

  return {
    openCircuitMv: params.thermopileVocMv,
    loadedThermopileMv,
    gasValveCoilMv,
    safetySwitchDropMv,
    loopCurrentMa,
    valvePullsIn: gasValveCoilMv >= PITCO_DIAGNOSTIC_THRESHOLDS.mainValvePullInMinMv
  };
}
