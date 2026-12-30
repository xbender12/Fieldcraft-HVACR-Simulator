import {
  MeterMode,
  MeterReading,
  PITCO_DIAGNOSTIC_THRESHOLDS,
  PITCO_TERMINAL_IDS,
  PitcoGasKnobState,
  PitcoSwapPartKey,
  PitcoTerminalId
} from '@hvac/schema';
import { cAbs, cMake } from './complex.js';
import { getNodeDiff, MnaSolution, MnaSolver } from './mnaSolver.js';

export const PITCO_WIRE_IDS = [
  'W_TP_VALVE_POS',
  'W_TP_VALVE_NEG',
  'W_TP_HL1',
  'W_HL2_DRAIN1',
  'W_DRAIN2_TSTAT1',
  'W_TSTAT2_TH'
] as const;

export type PitcoWireId = (typeof PITCO_WIRE_IDS)[number];

export interface PitcoWireState {
  status: 'seated' | 'partial' | 'detached';
  partialResistanceOhm: number;
  fromNodeId?: string | null;
  toNodeId?: string | null;
}

export interface PitcoWireEndpointSpec {
  id: PitcoWireId;
  fromDefault: string;
  toDefault: string;
  movableEnd: 'from' | 'to' | 'both';
  label: string;
}

export const PITCO_WIRE_ENDPOINT_SPECS: Record<PitcoWireId, PitcoWireEndpointSpec> = {
  W_TP_VALVE_POS: {
    id: 'W_TP_VALVE_POS',
    fromDefault: 'TP_LEAD_POS',
    toDefault: 'TP',
    movableEnd: 'to',
    label: 'Thermopile + (Red Lead → TP)'
  },
  W_TP_VALVE_NEG: {
    id: 'W_TP_VALVE_NEG',
    fromDefault: 'TP_LEAD_NEG',
    toDefault: 'TH_TP',
    movableEnd: 'to',
    label: 'Thermopile − (White Lead → TH_TP)'
  },
  W_TP_HL1: {
    id: 'W_TP_HL1',
    fromDefault: 'TP',
    toDefault: 'HL_1',
    movableEnd: 'both',
    label: 'TP → Hi-Limit 1 (Red 16 AWG)'
  },
  W_HL2_DRAIN1: {
    id: 'W_HL2_DRAIN1',
    fromDefault: 'HL_2',
    toDefault: 'DRAIN_1',
    movableEnd: 'both',
    label: 'Hi-Limit 2 → Drain Sw 1 (Orange 16 AWG)'
  },
  W_DRAIN2_TSTAT1: {
    id: 'W_DRAIN2_TSTAT1',
    fromDefault: 'DRAIN_2',
    toDefault: 'TSTAT_1',
    movableEnd: 'both',
    label: 'Drain Sw 2 → T-Stat 1 (Yellow 16 AWG)'
  },
  W_TSTAT2_TH: {
    id: 'W_TSTAT2_TH',
    fromDefault: 'TSTAT_2',
    toDefault: 'TH',
    movableEnd: 'both',
    label: 'T-Stat 2 → Valve TH (White 16 AWG)'
  }
};

export const PITCO_PART_WIRES: Record<PitcoSwapPartKey, readonly PitcoWireId[]> = {
  thermopile: ['W_TP_VALVE_POS', 'W_TP_VALVE_NEG'],
  hi_limit: ['W_TP_HL1', 'W_HL2_DRAIN1'],
  operating_tstat: ['W_DRAIN2_TSTAT1', 'W_TSTAT2_TH'],
  gas_valve: ['W_TP_VALVE_POS', 'W_TP_VALVE_NEG', 'W_TP_HL1', 'W_TSTAT2_TH'],
  drain_switch: ['W_HL2_DRAIN1', 'W_DRAIN2_TSTAT1']
};

export const PITCO_PART_TERMINALS: Record<PitcoSwapPartKey, readonly PitcoTerminalId[]> = {
  thermopile: [],
  hi_limit: ['HL_1', 'HL_2'],
  operating_tstat: ['TSTAT_1', 'TSTAT_2'],
  gas_valve: ['TP', 'TH_TP', 'TH'],
  drain_switch: ['DRAIN_1', 'DRAIN_2']
};

export interface PitcoMillivoltCircuitParams {
  gasKnob: PitcoGasKnobState;
  pilotLit: boolean;
  weakThermopile: boolean;
  cloggedPilot: boolean;
  hiLimitClosed: boolean;
  drainSwitchClosed: boolean;
  tstatClosed: boolean;
  corrodedSpades: boolean;
  mainValveCoilOpen: boolean;
  wireStates: Record<string, PitcoWireState>;
  thermopileRemoved?: boolean;
  gasValveRemoved?: boolean;
  hiLimitRemoved?: boolean;
  operatingTstatRemoved?: boolean;
  drainSwitchRemoved?: boolean;
  probe?: {
    nodeA: string;
    nodeB: string;
    resistanceOhm: number;
  };
}

export interface PitcoMillivoltCircuitResult {
  solution: MnaSolution;
  openCircuitMv: number;
  internalResistanceOhm: number;
  thermopileLoadedMv: number;
  gasValveCoilMv: number;
  hiLimitDropMv: number;
  drainSwitchDropMv: number;
  tstatDropMv: number;
  loopCurrentMa: number;
  mainValvePullsIn: boolean;
  pilotCoilHolds: boolean;
  branchCurrentsMa: Record<string, number>;
  nodeVoltagesMv: Record<PitcoTerminalId, number>;
}

export function createDefaultPitcoWireStates(): Record<PitcoWireId, PitcoWireState> {
  return {
    W_TP_VALVE_POS: { status: 'seated', partialResistanceOhm: 0, fromNodeId: 'TP_LEAD_POS', toNodeId: 'TP' },
    W_TP_VALVE_NEG: { status: 'seated', partialResistanceOhm: 0, fromNodeId: 'TP_LEAD_NEG', toNodeId: 'TH_TP' },
    W_TP_HL1: { status: 'seated', partialResistanceOhm: 0, fromNodeId: 'TP', toNodeId: 'HL_1' },
    W_HL2_DRAIN1: { status: 'seated', partialResistanceOhm: 0, fromNodeId: 'HL_2', toNodeId: 'DRAIN_1' },
    W_DRAIN2_TSTAT1: { status: 'seated', partialResistanceOhm: 0, fromNodeId: 'DRAIN_2', toNodeId: 'TSTAT_1' },
    W_TSTAT2_TH: { status: 'seated', partialResistanceOhm: 0, fromNodeId: 'TSTAT_2', toNodeId: 'TH' }
  };
}

function getThermopileSourceSpec(params: PitcoMillivoltCircuitParams): {
  vocMv: number;
  internalR: number;
} {
  if (params.thermopileRemoved || !params.pilotLit) {
    return { vocMv: 0, internalR: 2.2 };
  }
  if (params.cloggedPilot) {
    return { vocMv: 280, internalR: 2.8 };
  }
  if (params.weakThermopile) {
    return { vocMv: 460, internalR: 3.8 };
  }
  // Authentic 750 mV rated thermopile in crisp blue flame:
  // Reads ~594 mV across TP↔TH_TP with 10.4 Ω pilot coil (matches ~600 mV field spec)
  // and holds ~331 mV across TP↔TH_TP / ~290 mV across TH↔TH_TP under main-valve load.
  return { vocMv: PITCO_DIAGNOSTIC_THRESHOLDS.thermopileNominalMv, internalR: 2.2 };
}

function resolveWireEndpoints(
  wid: PitcoWireId,
  ws: PitcoWireState | undefined
): { from: string | null; to: string | null; rOhm: number; connected: boolean } {
  const spec = PITCO_WIRE_ENDPOINT_SPECS[wid];
  if (!ws) {
    return { from: spec.fromDefault, to: spec.toDefault, rOhm: 0.01, connected: true };
  }
  const from = ws.fromNodeId !== undefined ? ws.fromNodeId : spec.fromDefault;
  const to = ws.toNodeId !== undefined ? ws.toNodeId : spec.toDefault;
  if (ws.status === 'detached' || !from || !to) {
    return { from, to, rOhm: 1e9, connected: false };
  }
  const extra = ws.status === 'partial' ? Math.max(0, ws.partialResistanceOhm) : 0;
  return { from, to, rOhm: 0.01 + extra, connected: true };
}

function stampPitcoTopology(
  solver: MnaSolver,
  params: PitcoMillivoltCircuitParams,
  deadOhmmeterMode: boolean
): { vocMv: number; internalR: number; wireInfo: Record<PitcoWireId, { from: string | null; to: string | null; rOhm: number; connected: boolean }> } {
  for (const nid of PITCO_TERMINAL_IDS) {
    solver.ensureNode(nid);
  }
  solver.ensureNode('TP_SRC');
  solver.ensureNode('TP_LEAD_POS');
  solver.ensureNode('TP_LEAD_NEG');

  const { vocMv, internalR } = getThermopileSourceSpec(params);

  // Thermopile source (shorted out during dead-circuit ohmmeter pass, open when physically removed)
  if (params.thermopileRemoved) {
    solver.stampResistor('TP_SRC', 'TP_LEAD_NEG', 1e9);
    solver.stampResistor('TP_SRC', 'TP_LEAD_POS', 1e9);
  } else {
    if (deadOhmmeterMode) {
      solver.stampResistor('TP_SRC', 'TP_LEAD_NEG', 1e-4);
    } else {
      solver.stampVoltageSource('TP_SRC', 'TP_LEAD_NEG', cMake(vocMv / 1000, 0));
    }
    solver.stampResistor('TP_SRC', 'TP_LEAD_POS', internalR);
  }

  // Tiny bleed resistors keep completely detached nodes non-singular
  for (const nid of PITCO_TERMINAL_IDS) {
    if (nid !== 'TH_TP') solver.stampResistor(nid, 'TH_TP', 1e9);
  }
  solver.stampResistor('TP_LEAD_POS', 'TH_TP', 1e9);
  solver.stampResistor('TP_LEAD_NEG', 'TH_TP', 1e9);

  // Dynamic player-landed millivolt harness wires
  const wireInfo = {} as Record<PitcoWireId, { from: string | null; to: string | null; rOhm: number; connected: boolean }>;
  for (const wid of PITCO_WIRE_IDS) {
    const info = resolveWireEndpoints(wid, params.wireStates[wid]);
    wireInfo[wid] = info;
    if (info.connected && info.from && info.to) {
      solver.stampResistor(info.from, info.to, info.rOhm);
    }
  }

  // Pilot holding coil: 10.4 Ω across TP ↔ TH_TP when gas valve mounted and knob is PILOT or ON
  // (during dead Ω check we still keep it present when knob !== 'OFF')
  if (!params.gasValveRemoved && (params.gasKnob === 'PILOT' || params.gasKnob === 'ON')) {
    solver.stampResistor('TP', 'TH_TP', PITCO_DIAGNOSTIC_THRESHOLDS.pilotCoilOhm);
  }

  // Series safety switches (healthy 0.08 Ω each; corroded spades add +1.4 Ω HL & +1.1 Ω TSTAT = +2.5 Ω total;
  // physically removed switches stamp open 1e9 Ω)
  const hiLimitEffective = params.hiLimitClosed && !params.hiLimitRemoved;
  const drainEffective = params.drainSwitchClosed && !params.drainSwitchRemoved;
  const tstatEffective = params.tstatClosed && !params.operatingTstatRemoved;
  const rHiLimit = hiLimitEffective ? (params.corrodedSpades ? 1.48 : 0.08) : 1e9;
  const rDrain = drainEffective ? 0.08 : 1e9;
  const rTstat = tstatEffective ? (params.corrodedSpades ? 1.18 : 0.08) : 1e9;

  solver.stampResistor('HL_1', 'HL_2', rHiLimit);
  solver.stampResistor('DRAIN_1', 'DRAIN_2', rDrain);
  solver.stampResistor('TSTAT_1', 'TSTAT_2', rTstat);

  // Main gas valve operator coil: 2.0 Ω across TH ↔ TH_TP (or open OL if coil failed or valve removed)
  const rMainCoil =
    params.mainValveCoilOpen || params.gasValveRemoved ? 1e9 : PITCO_DIAGNOSTIC_THRESHOLDS.mainCoilOhm;
  solver.stampResistor('TH', 'TH_TP', rMainCoil);

  // Optional meter probe shunt resistance
  if (!deadOhmmeterMode && params.probe && params.probe.nodeA !== params.probe.nodeB) {
    solver.stampResistor(params.probe.nodeA, params.probe.nodeB, params.probe.resistanceOhm);
  }

  return { vocMv, internalR, wireInfo };
}

/**
 * Pitco SG14 self-powered DC millivolt control loop solved via MNA (ω = 0).
 * Models all 9 terminals (TP, TH_TP, TH, HL_1, HL_2, DRAIN_1, DRAIN_2, TSTAT_1, TSTAT_2)
 * and 6 player-rewirable leads (W_TP_VALVE_POS, W_TP_VALVE_NEG, W_TP_HL1, W_HL2_DRAIN1,
 * W_DRAIN2_TSTAT1, W_TSTAT2_TH).
 */
export function solvePitcoMillivoltCircuit(
  params: PitcoMillivoltCircuitParams
): PitcoMillivoltCircuitResult {
  const solver = new MnaSolver('TH_TP');
  const { vocMv, internalR, wireInfo } = stampPitcoTopology(solver, params, false);
  const solution = solver.solve(0);

  const thermopileLoadedMv = cAbs(getNodeDiff(solution, 'TP', 'TH_TP')) * 1000;
  const gasValveCoilMv = cAbs(getNodeDiff(solution, 'TH', 'TH_TP')) * 1000;
  const hiLimitDropMv = cAbs(getNodeDiff(solution, 'HL_1', 'HL_2')) * 1000;
  const drainSwitchDropMv = cAbs(getNodeDiff(solution, 'DRAIN_1', 'DRAIN_2')) * 1000;
  const tstatDropMv = cAbs(getNodeDiff(solution, 'TSTAT_1', 'TSTAT_2')) * 1000;

  const branchCurrentsMa: Record<string, number> = {};
  for (const wid of PITCO_WIRE_IDS) {
    const info = wireInfo[wid];
    if (info.connected && info.from && info.to) {
      const vDiff = cAbs(getNodeDiff(solution, info.from, info.to));
      branchCurrentsMa[wid] = (vDiff / info.rOhm) * 1000;
    } else {
      branchCurrentsMa[wid] = 0;
    }
  }

  const loopCurrentMa =
    params.mainValveCoilOpen || params.gasValveRemoved
      ? 0
      : gasValveCoilMv / PITCO_DIAGNOSTIC_THRESHOLDS.mainCoilOhm;

  const nodeVoltagesMv = {} as Record<PitcoTerminalId, number>;
  for (const nid of PITCO_TERMINAL_IDS) {
    nodeVoltagesMv[nid] = cAbs(getNodeDiff(solution, nid, 'TH_TP')) * 1000;
  }

  const hiLimitEffective = params.hiLimitClosed && !params.hiLimitRemoved;
  const drainEffective = params.drainSwitchClosed && !params.drainSwitchRemoved;
  const tstatEffective = params.tstatClosed && !params.operatingTstatRemoved;

  const pilotCoilHolds =
    !params.gasValveRemoved &&
    !params.thermopileRemoved &&
    (params.gasKnob === 'PILOT' || params.gasKnob === 'ON') &&
    params.pilotLit &&
    thermopileLoadedMv >= PITCO_DIAGNOSTIC_THRESHOLDS.pilotHoldMinMv &&
    hiLimitEffective;

  const mainValvePullsIn =
    !params.gasValveRemoved &&
    !params.thermopileRemoved &&
    params.gasKnob === 'ON' &&
    params.pilotLit &&
    !params.mainValveCoilOpen &&
    hiLimitEffective &&
    drainEffective &&
    tstatEffective &&
    gasValveCoilMv >= PITCO_DIAGNOSTIC_THRESHOLDS.mainValvePullInMinMv;

  return {
    solution,
    openCircuitMv: vocMv,
    internalResistanceOhm: internalR,
    thermopileLoadedMv,
    gasValveCoilMv,
    hiLimitDropMv,
    drainSwitchDropMv,
    tstatDropMv,
    loopCurrentMa,
    mainValvePullsIn,
    pilotCoilHolds,
    branchCurrentsMa,
    nodeVoltagesMv
  };
}

export function measurePitcoDeadResistanceOhm(
  params: PitcoMillivoltCircuitParams,
  nodeA: string,
  nodeB: string
): number {
  if (nodeA === nodeB) return 0;
  const solver = new MnaSolver(nodeB);
  stampPitcoTopology(solver, params, true);
  // Inject 1 mA DC test current into nodeA (leaving nodeB)
  solver.stampCurrentSource(nodeB, nodeA, cMake(0.001, 0));
  const sol = solver.solve(0);
  const v = cAbs(getNodeDiff(sol, nodeA, nodeB));
  return v / 0.001;
}

export interface PitcoMeterInputs {
  mode: MeterMode;
  redNode: string | null;
  blackNode: string | null;
  clampedWireId: string | null;
  leadResistanceOhm?: number;
}

/**
 * Evaluates multimeter readings directly against the Pitco SG14 DC millivolt MNA network.
 * Millivolt potentials (< 1 V) never blow the 600 V HRC ceramic fuse, while active Ω checks
 * above 150 mV are rejected with a clear message to turn the pilot/gas knob OFF or isolate the lead.
 */
export function evaluatePitcoMeter(
  params: PitcoMillivoltCircuitParams,
  meter: PitcoMeterInputs
): MeterReading {
  const leadR = meter.leadResistanceOhm ?? 0.2;
  const base: MeterReading = {
    mode: meter.mode,
    value: null,
    unit: '',
    displayText: meter.mode === 'OFF' ? 'OFF' : '---',
    isOverLimit: false,
    isGhostVoltageWarning: false,
    continuityBeep: false,
    fuseBlown: false,
    redNode: meter.redNode,
    blackNode: meter.blackNode,
    clampedWireId: meter.clampedWireId
  };

  if (meter.mode === 'OFF') return base;

  if (meter.mode === 'AMPS_CLAMP') {
    const res = solvePitcoMillivoltCircuit(params);
    const ma = meter.clampedWireId ? (res.branchCurrentsMa[meter.clampedWireId] ?? 0) : 0;
    const amps = ma / 1000;
    return {
      ...base,
      value: amps,
      unit: 'A',
      displayText: `${amps.toFixed(3)} A`,
      note: meter.clampedWireId
        ? `DC mV loop current: ${ma.toFixed(1)} mA (AC clamp has low resolution on DC mV)`
        : 'Select a Pitco millivolt wire to measure loop current'
    };
  }

  if (!meter.redNode || !meter.blackNode) {
    return {
      ...base,
      note: 'Touch RED & BLACK probes to Pitco terminals (TP, TH_TP, TH, HL_1/2, DRAIN_1/2, TSTAT_1/2)'
    };
  }

  if (meter.redNode === meter.blackNode) {
    if (meter.mode === 'OHMS_AUTO' || meter.mode === 'OHMS_200' || meter.mode === 'OHMS_20K' || meter.mode === 'CONT') {
      return {
        ...base,
        value: leadR,
        unit: 'Ω',
        displayText: `${leadR.toFixed(1)} Ω`,
        continuityBeep: meter.mode === 'CONT',
        note: 'Good lead check (≤ 0.3 Ω)'
      };
    }
    return {
      ...base,
      value: 0,
      unit: meter.mode === 'VDC_2000MV' ? 'mV' : meter.mode === 'CAP_UF' ? 'µF' : 'V',
      displayText: meter.mode === 'VDC_2000MV' ? '0.0 mV' : meter.mode === 'CAP_UF' ? '0.0 µF' : '0.0 V'
    };
  }

  if (meter.mode === 'CAP_UF') {
    return {
      ...base,
      value: 0,
      unit: 'µF',
      displayText: '0.0 µF',
      note: 'No capacitor on standing-pilot millivolt fryer'
    };
  }

  const probed = solvePitcoMillivoltCircuit({
    ...params,
    probe: { nodeA: meter.redNode, nodeB: meter.blackNode, resistanceOhm: 10_000_000 }
  });
  const vDiff = getNodeDiff(probed.solution, meter.redNode, meter.blackNode);
  const absV = cAbs(vDiff);
  const signedMv = vDiff.re * 1000;
  const absMv = absV * 1000;

  if (meter.mode === 'VDC_2000MV') {
    const over = absMv > 2000;
    return {
      ...base,
      value: signedMv,
      unit: 'mV',
      displayText: over ? 'OL' : `${signedMv.toFixed(1)} mV`,
      isOverLimit: over,
      note:
        absMv > PITCO_DIAGNOSTIC_THRESHOLDS.corrodedSwitchDropWarnMv &&
        absMv <= 260 &&
        (meter.redNode.startsWith('HL_') || meter.redNode.startsWith('TSTAT_'))
          ? `Excessive switch/spade drop (> ${PITCO_DIAGNOSTIC_THRESHOLDS.corrodedSwitchDropWarnMv} mV) — clean corroded terminals!`
          : undefined
    };
  }

  if (meter.mode === 'VDC_20V') {
    const signedV = vDiff.re;
    const over = absV > 20;
    return {
      ...base,
      value: signedV,
      unit: 'V',
      displayText: over ? 'OL' : `${signedV.toFixed(3)} V`,
      isOverLimit: over,
      note: 'Tip: Switch dial to mV DC for 0.1 mV resolution on thermopile loops.'
    };
  }

  if (
    meter.mode === 'VAC_AUTO' ||
    meter.mode === 'VAC_600' ||
    meter.mode === 'VAC_200' ||
    meter.mode === 'VAC_LOZ'
  ) {
    return {
      ...base,
      value: 0,
      unit: 'V',
      displayText: '0.0 V',
      note: 'Self-powered DC millivolt circuit — switch dial to mV DC!'
    };
  }

  // Resistance / Continuity checks
  if (
    meter.mode === 'OHMS_AUTO' ||
    meter.mode === 'OHMS_200' ||
    meter.mode === 'OHMS_20K' ||
    meter.mode === 'CONT'
  ) {
    if (absMv > PITCO_DIAGNOSTIC_THRESHOLDS.pilotHoldMinMv) {
      return {
        ...base,
        unit: 'Ω',
        displayText: 'LIVE mV',
        isOverLimit: true,
        note: `Active ${absMv.toFixed(0)} mV DC detected — turn gas knob OFF or isolate lead before checking Ω (fuse safe < 1 V).`
      };
    }

    const rRaw = measurePitcoDeadResistanceOhm(params, meter.redNode, meter.blackNode);
    const rTotal = rRaw + leadR;
    if (rTotal > 40e6) {
      return {
        ...base,
        value: null,
        unit: 'Ω',
        displayText: 'OL',
        isOverLimit: true,
        note: 'Open circuit (> 40 MΩ)'
      };
    }

    const overManual =
      (meter.mode === 'OHMS_200' && rTotal > 200) ||
      (meter.mode === 'OHMS_20K' && rTotal > 20_000);

    let unit: MeterReading['unit'] = 'Ω';
    let displayText: string;
    if (overManual) {
      displayText = 'OL';
    } else if (rTotal >= 1e6) {
      unit = 'MΩ';
      displayText = `${(rTotal / 1e6).toFixed(2)} MΩ`;
    } else if (rTotal >= 1000) {
      unit = 'kΩ';
      displayText = `${(rTotal / 1000).toFixed(2)} kΩ`;
    } else {
      displayText = `${rTotal.toFixed(2)} Ω`;
    }

    return {
      ...base,
      value: rTotal,
      unit,
      displayText,
      isOverLimit: overManual,
      continuityBeep: meter.mode === 'CONT' && rTotal <= 30,
      note: rTotal <= 30 ? 'Continuity OK (includes 0.2 Ω test lead)' : undefined
    };
  }

  return base;
}
