import { Complex, cAbs, cArgDeg, cDiv, cMake, cSub } from './complex.js';
import { getNodeDiff, MnaSolution, MnaSolver } from './mnaSolver.js';

export const OMEGA_60HZ = 2 * Math.PI * 60;

export interface CondenserWireState {
  status: 'seated' | 'partial' | 'detached';
  partialResistanceOhm: number;
  fromNodeId?: string | null;
  toNodeId?: string | null;
}

export interface WireEndpointSpec {
  id: string;
  fromDefault: string;
  toDefault: string;
  movableEnd: 'from' | 'to' | 'both';
  domain: 'high_voltage' | 'control_24v';
  label: string;
  partGroup: 'contactor' | 'cap_dual' | 'fan_motor' | 'control';
}

export const WIRE_ENDPOINT_SPECS: Record<string, WireEndpointSpec> = {
  W_DISC_L1: {
    id: 'W_DISC_L1',
    fromDefault: 'DISC_LOAD_L1_INT',
    toDefault: 'L1',
    movableEnd: 'to',
    domain: 'high_voltage',
    label: 'Line L1 (Black 10 AWG)',
    partGroup: 'contactor'
  },
  W_DISC_L2: {
    id: 'W_DISC_L2',
    fromDefault: 'DISC_LOAD_L2_INT',
    toDefault: 'L2',
    movableEnd: 'to',
    domain: 'high_voltage',
    label: 'Line L2 (Red 10 AWG)',
    partGroup: 'contactor'
  },
  W_T1_CAPC: {
    id: 'W_T1_CAPC',
    fromDefault: 'T2',
    toDefault: 'CAP_C',
    movableEnd: 'both',
    domain: 'high_voltage',
    label: 'Shunt T2 → Cap C (Red 10 AWG)',
    partGroup: 'cap_dual'
  },
  W_T1_COMPC: {
    id: 'W_T1_COMPC',
    fromDefault: 'COMP_C',
    toDefault: 'T1',
    movableEnd: 'to',
    domain: 'high_voltage',
    label: 'Comp C (Black 10 AWG)',
    partGroup: 'contactor'
  },
  W_T2_COMPR: {
    id: 'W_T2_COMPR',
    fromDefault: 'COMP_R',
    toDefault: 'T2',
    movableEnd: 'to',
    domain: 'high_voltage',
    label: 'Comp R (Red 10 AWG)',
    partGroup: 'contactor'
  },
  W_HERM_COMPS: {
    id: 'W_HERM_COMPS',
    fromDefault: 'COMP_S',
    toDefault: 'CAP_HERM',
    movableEnd: 'to',
    domain: 'high_voltage',
    label: 'Comp S → Cap HERM (Yellow 12 AWG)',
    partGroup: 'cap_dual'
  },
  W_CAPC_FANR: {
    id: 'W_CAPC_FANR',
    fromDefault: 'FAN_R',
    toDefault: 'CAP_C',
    movableEnd: 'to',
    domain: 'high_voltage',
    label: 'Fan R → Cap C (Brown 12 AWG)',
    partGroup: 'cap_dual'
  },
  W_FAN_FANS: {
    id: 'W_FAN_FANS',
    fromDefault: 'FAN_S',
    toDefault: 'CAP_FAN',
    movableEnd: 'to',
    domain: 'high_voltage',
    label: 'Fan S → Cap FAN (Purple 12 AWG)',
    partGroup: 'cap_dual'
  },
  W_T1_FANC: {
    id: 'W_T1_FANC',
    fromDefault: 'FAN_C',
    toDefault: 'T1',
    movableEnd: 'to',
    domain: 'high_voltage',
    label: 'Fan C → T1 (Blue 12 AWG)',
    partGroup: 'fan_motor'
  },
  W_LPS_COIL: {
    id: 'W_LPS_COIL',
    fromDefault: 'LPS_OUT',
    toDefault: 'COIL_A',
    movableEnd: 'to',
    domain: 'control_24v',
    label: '24V Coil A (Orange 18 AWG)',
    partGroup: 'contactor'
  },
  W_COIL_C: {
    id: 'W_COIL_C',
    fromDefault: 'SEC_C',
    toDefault: 'COIL_B',
    movableEnd: 'to',
    domain: 'control_24v',
    label: '24V Coil B / C (Brown 18 AWG)',
    partGroup: 'contactor'
  }
};

export interface CondenserElectricalParams {
  supplyVac: number; // Nominal 240 VAC
  disconnectClosed: boolean;
  thermostatCallY: boolean;
  hpsClosed: boolean;
  lpsClosed: boolean;
  fuseIntact: boolean;
  contactorResistanceOhm: number; // 0.02 healthy, 1.8 pitted
  contactorJammedClosed: boolean;
  contactorCoilOpen: boolean;
  contactorCoilShorted: boolean;
  contactorRemoved?: boolean;
  capRemoved?: boolean;
  fanMotorRemoved?: boolean;
  yWireShortToGround: boolean;
  capHermUf: number; // 45 nominal, 18 weak, 0 open
  capFanUf: number; // 5 nominal, 0 open
  compLockedRotor: boolean;
  compOverloadTripped: boolean;
  compGrounded: boolean;
  compLoadFactor: number; // Scales running impedance from thermo shaft load (0.8..1.3)
  fanBearingLocked: boolean;
  strayCapNf: number; // 1.2 nF default for ghost voltage node
  wireStates: Record<string, CondenserWireState>;
  activeJumpers: Array<{ nodeA: string; nodeB: string }>;
  // Optional probe impedance stamped directly into MNA
  probe?: {
    nodeA: string;
    nodeB: string;
    resistanceOhm: number;
  };
  // Optional current source injected directly into MNA (e.g., ohmmeter 1 mA DC)
  currentInjection?: {
    fromNode: string;
    toNode: string;
    current: Complex;
  };
  // Optional AC voltage stimulus for capacitance measurement on dead circuit
  capTestStimulus?: {
    nodeA: string;
    nodeB: string;
    voltage: Complex;
  };
}

export interface CondenserElectricalResult {
  acSolution: MnaSolution;
  contactorClosed: boolean;
  contactorChattering: boolean;
  coilVoltsVac: number;
  transformerSecVac: number;
  loadVoltsT1T2: number;
  contactorDropVac: number;
  capHermVolts: number;
  compPhaseShiftDeg: number;
  compCurrentAmps: number;
  compRunCurrent: Complex;
  compStartCurrent: Complex;
  compRunning: boolean;
  fanCurrentAmps: number;
  fanRunning: boolean;
  fuseBlownByShort: boolean;
  branchCurrents: Record<string, Complex>;
}

const OPEN_R = 1e11;
const CLOSED_R = 0.005;

export const DEFAULT_WIRE_IDS = [
  'W_DISC_L1',
  'W_DISC_L2',
  'W_T1_CAPC',
  'W_T2_COMPR',
  'W_T1_COMPC',
  'W_HERM_COMPS',
  'W_CAPC_FANR',
  'W_FAN_FANS',
  'W_T1_FANC',
  'W_Y_HPS',
  'W_HPS_LPS',
  'W_LPS_COIL',
  'W_COIL_C'
] as const;

export function createDefaultCondenserWireStates(): Record<string, CondenserWireState> {
  const map: Record<string, CondenserWireState> = {};
  for (const id of DEFAULT_WIRE_IDS) {
    const spec = WIRE_ENDPOINT_SPECS[id];
    map[id] = {
      status: 'seated',
      partialResistanceOhm: 0,
      fromNodeId: spec?.fromDefault,
      toNodeId: spec?.toDefault
    };
  }
  return map;
}

export function createDefaultCondenserElectricalParams(): CondenserElectricalParams {
  return {
    supplyVac: 240,
    disconnectClosed: true,
    thermostatCallY: true,
    hpsClosed: true,
    lpsClosed: true,
    fuseIntact: true,
    contactorResistanceOhm: 0.02,
    contactorJammedClosed: false,
    contactorCoilOpen: false,
    contactorCoilShorted: false,
    yWireShortToGround: false,
    capHermUf: 45,
    capFanUf: 5,
    compLockedRotor: false,
    compOverloadTripped: false,
    compGrounded: false,
    compLoadFactor: 1.0,
    fanBearingLocked: false,
    strayCapNf: 1.2,
    wireStates: createDefaultCondenserWireStates(),
    activeJumpers: []
  };
}

function wireR(params: CondenserElectricalParams, wireId: string, baseR = CLOSED_R): number {
  const ws = params.wireStates[wireId];
  if (!ws || ws.status === 'seated') return baseR;
  if (ws.status === 'partial') return baseR + (ws.partialResistanceOhm || 2.2);
  return OPEN_R;
}

function isWireSeated(params: CondenserElectricalParams, wireId: string): boolean {
  const ws = params.wireStates[wireId];
  return !ws || ws.status !== 'detached';
}

function getActiveWireNodes(
  params: CondenserElectricalParams,
  wireId: string
): { from: string; to: string; resistance: number } | null {
  const spec = WIRE_ENDPOINT_SPECS[wireId];
  if (!spec) return null;
  const ws = params.wireStates[wireId];
  if (ws && ws.status === 'detached') return null;
  const from = ws && ws.fromNodeId !== undefined ? ws.fromNodeId : spec.fromDefault;
  const to = ws && ws.toNodeId !== undefined ? ws.toNodeId : spec.toDefault;
  if (!from || !to) return null;
  const baseR = wireId === 'W_DISC_L1' || wireId === 'W_DISC_L2' || wireId === 'W_COIL_C' ? 0.0005 : CLOSED_R;
  const resistance = ws && ws.status === 'partial' ? baseR + (ws.partialResistanceOhm || 2.2) : baseR;
  return { from, to, resistance };
}

function isWireConnectedTo(
  params: CondenserElectricalParams,
  wireId: string,
  nodeA: string,
  nodeB: string
): boolean {
  const ep = getActiveWireNodes(params, wireId);
  if (!ep) return false;
  return (ep.from === nodeA && ep.to === nodeB) || (ep.from === nodeB && ep.to === nodeA);
}

function hasEffectiveCapRunPath(params: CondenserElectricalParams): {
  compStartOk: boolean;
  fanStartOk: boolean;
  fanMiswiredToHerm: boolean;
} {
  if (params.capRemoved) {
    return { compStartOk: false, fanStartOk: false, fanMiswiredToHerm: false };
  }
  const capCFed = isWireConnectedTo(params, 'W_T1_CAPC', 'T2', 'CAP_C');
  const compStartOk = capCFed && isWireConnectedTo(params, 'W_HERM_COMPS', 'COMP_S', 'CAP_HERM');
  const fanStartOk = capCFed && isWireConnectedTo(params, 'W_FAN_FANS', 'FAN_S', 'CAP_FAN');
  const fanMiswiredToHerm = isWireConnectedTo(params, 'W_FAN_FANS', 'FAN_S', 'CAP_HERM');
  return { compStartOk, fanStartOk, fanMiswiredToHerm };
}

function stampCondenserNetwork(
  solver: MnaSolver,
  params: CondenserElectricalParams,
  contactorClosed: boolean,
  omega: number,
  isDeadPass: boolean
): {
  compRunZ: Complex;
  compStartZ: Complex;
  fanRunZ: Complex;
  fanStartZ: Complex;
  secSourceIdx: number;
} {
  solver.clear();

  // Ensure all key nodes & isolated staged-part nodes exist for deterministic probing & zero singularities
  const nodes = [
    'DISC_LINE_L1',
    'DISC_LINE_L2',
    'DISC_LOAD_L1_INT',
    'DISC_LOAD_L2_INT',
    'L1',
    'L2',
    'T1',
    'T2',
    'CAP_C',
    'CAP_HERM',
    'CAP_FAN',
    'COMP_C',
    'COMP_S',
    'COMP_R',
    'FAN_C',
    'FAN_S',
    'FAN_R',
    'SEC_R',
    'SEC_FUSE_OUT',
    'TSTAT_Y',
    'HPS_OUT',
    'LPS_OUT',
    'COIL_A',
    'COIL_B',
    'SEC_C',
    'GHOST_FLOAT',
    'STAGE_CAP_C',
    'STAGE_CAP_HERM',
    'STAGE_CAP_FAN',
    'STAGE_CON_L1',
    'STAGE_CON_L2',
    'STAGE_CON_T1',
    'STAGE_CON_T2',
    'STAGE_CON_COIL_A',
    'STAGE_CON_COIL_B',
    'STAGE_FAN_C',
    'STAGE_FAN_S',
    'STAGE_FAN_R'
  ];
  for (const n of nodes) solver.ensureNode(n);

  // High-impedance bleed resistors on dynamic/staged nodes keep MNA strictly non-singular when wires/parts are pulled
  const bleedNodes = [
    'DISC_LOAD_L1_INT', 'DISC_LOAD_L2_INT', 'L1', 'L2', 'T1', 'T2',
    'CAP_C', 'CAP_HERM', 'CAP_FAN', 'COIL_A', 'COIL_B',
    'FAN_C', 'FAN_S', 'FAN_R',
    'STAGE_CAP_C', 'STAGE_CAP_HERM', 'STAGE_CAP_FAN',
    'STAGE_CON_L1', 'STAGE_CON_L2', 'STAGE_CON_T1', 'STAGE_CON_T2',
    'STAGE_CON_COIL_A', 'STAGE_CON_COIL_B',
    'STAGE_FAN_C', 'STAGE_FAN_S', 'STAGE_FAN_R'
  ];
  for (const bn of bleedNodes) solver.stampResistor(bn, 'GND', 1e9);

  // Supply (split-phase 240 VAC: L1 = +120V, L2 = -120V w.r.t. GND)
  // Note: 24V transformer lives inside the indoor air handler fed from the breaker panel,
  // so pulling the outdoor condenser disconnect kills 240V L1/L2 while 24V control stays alive!
  if (!isDeadPass && params.supplyVac > 0) {
    const leg = params.supplyVac / 2;
    solver.stampVoltageSource('DISC_LINE_L1', 'GND', cMake(leg, 0));
    solver.stampVoltageSource('DISC_LINE_L2', 'GND', cMake(-leg, 0));
  }

  // Stray capacitance coupling (1.2 nF parallel conduit wire next to 120 VAC hot)
  if (params.strayCapNf > 0) {
    solver.stampCapacitor('DISC_LINE_L1', 'GHOST_FLOAT', params.strayCapNf * 1e-9, omega);
  }

  // 60A pull-out disconnect switches (L1 & L2) into internal load stubs
  const discR = params.disconnectClosed ? CLOSED_R : OPEN_R;
  solver.stampResistor('DISC_LINE_L1', 'DISC_LOAD_L1_INT', discR);
  solver.stampResistor('DISC_LINE_L2', 'DISC_LOAD_L2_INT', discR);

  // 1-Pole + Shunt Contactor (Eaton C25CNB130T) — omitted physically when removed!
  if (!params.contactorRemoved) {
    // L2 -> T2 is permanently shunted (real-world 1-pole safety trap!)
    solver.stampResistor('L2', 'T2', CLOSED_R);
    // L1 -> T1 switches on coil energization
    const l1T1R = contactorClosed ? Math.max(0.005, params.contactorResistanceOhm) : OPEN_R;
    solver.stampResistor('L1', 'T1', l1T1R);

    // Contactor 24V Coil (healthy ~14.5 Ω DC, ~32 Ω reactance at 60 Hz)
    if (params.contactorCoilOpen) {
      solver.stampResistor('COIL_A', 'COIL_B', OPEN_R);
    } else if (params.contactorCoilShorted) {
      solver.stampResistor('COIL_A', 'COIL_B', 0.4);
    } else {
      const coilL = 32 / OMEGA_60HZ;
      solver.stampInductor('COIL_A', 'COIL_B', 14.5, coilL, omega);
    }
  }

  // Isolated Staged Contactor (ready for wire-for-wire transfer beside bay)
  solver.stampResistor('STAGE_CON_L2', 'STAGE_CON_T2', CLOSED_R);
  solver.stampInductor('STAGE_CON_COIL_A', 'STAGE_CON_COIL_B', 14.5, 32 / OMEGA_60HZ, omega);

  // Indoor 40VA 240V->24V transformer secondary (referenced to GND on SEC_C)
  let secSourceIdx = -1;
  if (!isDeadPass && params.supplyVac > 0) {
    const secV = params.supplyVac / 10; // 24 VAC nominal
    secSourceIdx = solver.stampVoltageSource('SEC_R', 'SEC_C', cMake(secV, 0));
    solver.stampResistor('SEC_C', 'GND', CLOSED_R);
  } else {
    solver.stampResistor('SEC_R', 'SEC_C', 1.2); // Transformer secondary winding DC resistance when unpowered
    solver.stampResistor('SEC_C', 'GND', CLOSED_R);
  }

  // 3A ATC Fuse + Thermostat Y + HPS + LPS
  solver.stampResistor('SEC_R', 'SEC_FUSE_OUT', params.fuseIntact ? 0.08 : OPEN_R);
  solver.stampResistor('SEC_FUSE_OUT', 'TSTAT_Y', params.thermostatCallY ? 0.05 : OPEN_R);

  if (params.yWireShortToGround) {
    solver.stampResistor('TSTAT_Y', 'GND', 0.35);
  }

  solver.stampResistor('TSTAT_Y', 'HPS_OUT', params.hpsClosed ? wireR(params, 'W_Y_HPS', 0.04) : OPEN_R);
  solver.stampResistor('HPS_OUT', 'LPS_OUT', params.lpsClosed ? wireR(params, 'W_HPS_LPS', 0.04) : OPEN_R);

  // Dynamic player-landable wires (actual endpoints feed straight into MNA!)
  for (const wid of Object.keys(WIRE_ENDPOINT_SPECS)) {
    const ep = getActiveWireNodes(params, wid);
    if (!ep) continue;
    solver.stampResistor(ep.from, ep.to, ep.resistance);
  }

  // Dual-run capacitor sections (omitted physically when removed!)
  if (!params.capRemoved) {
    if (params.capHermUf > 0.01) {
      solver.stampCapacitor('CAP_C', 'CAP_HERM', params.capHermUf * 1e-6, omega);
    } else {
      solver.stampResistor('CAP_C', 'CAP_HERM', OPEN_R);
    }
    if (params.capFanUf > 0.01) {
      solver.stampCapacitor('CAP_C', 'CAP_FAN', params.capFanUf * 1e-6, omega);
    } else {
      solver.stampResistor('CAP_C', 'CAP_FAN', OPEN_R);
    }
  }

  // Isolated Staged Replacement Capacitor (45/5 µF)
  solver.stampCapacitor('STAGE_CAP_C', 'STAGE_CAP_HERM', 45e-6, omega);
  solver.stampCapacitor('STAGE_CAP_C', 'STAGE_CAP_FAN', 5e-6, omega);

  // Copeland ZP36K5E-PFV Scroll Compressor windings
  const capPaths = hasEffectiveCapRunPath(params);
  const load = Math.max(0.75, Math.min(1.45, params.compLoadFactor));
  let compRunZ: Complex;
  let compStartZ: Complex;

  if (omega === 0) {
    // Cold DC ohmmeter winding resistances: C-R = 1.1 Ω, C-S = 1.9 Ω, S-R = 3.0 Ω
    compRunZ = cMake(1.1, 0);
    compStartZ = cMake(1.9, 0);
  } else if (params.compLockedRotor || params.capHermUf < 8 || !capPaths.compStartOk) {
    // Locked rotor / failed start winding torque or miswired/missing cap -> LRA impedance
    compRunZ = cMake(2.9, 1.9);
    compStartZ = cMake(16.0, 20.0);
  } else {
    // Calibrated running AC impedances matching Blueprint Section 6B
    const invScale = 1 / (0.85 + 0.15 * load);
    compRunZ = cMake(13.98 * invScale, 10.94 * invScale);
    compStartZ = cMake(21.935 * invScale, 28.038 * invScale);
  }

  // Internal thermal overload opens COMP_C -> internal star point!
  solver.ensureNode('COMP_INT');
  solver.stampResistor('COMP_C', 'COMP_INT', params.compOverloadTripped ? OPEN_R : CLOSED_R);
  solver.stampImpedance('COMP_INT', 'COMP_R', compRunZ);
  solver.stampImpedance('COMP_INT', 'COMP_S', compStartZ);

  if (params.compGrounded) {
    solver.stampResistor('COMP_INT', 'GND', 0.18);
  } else {
    solver.stampResistor('COMP_INT', 'GND', 80e6);
  }

  // Condenser Fan Motor (PSC) — omitted physically when removed!
  let fanRunZ: Complex;
  let fanStartZ: Complex;
  if (omega === 0) {
    fanRunZ = cMake(28, 0);
    fanStartZ = cMake(42, 0);
  } else if (params.fanBearingLocked || params.capFanUf < 1.5 || !capPaths.fanStartOk) {
    fanRunZ = cMake(65, 45);
    fanStartZ = cMake(180, 140);
  } else {
    fanRunZ = cMake(165, 130);
    fanStartZ = cMake(240, 210);
  }
  if (!params.fanMotorRemoved) {
    solver.stampImpedance('FAN_C', 'FAN_R', fanRunZ);
    solver.stampImpedance('FAN_C', 'FAN_S', fanStartZ);
  }

  // Active alligator jumpers
  for (const j of params.activeJumpers) {
    solver.stampResistor(j.nodeA, j.nodeB, 0.02);
  }

  // Probe impedance (e.g. 10 MΩ DMM or 3 kΩ LoZ)
  if (params.probe) {
    solver.stampResistor(params.probe.nodeA, params.probe.nodeB, params.probe.resistanceOhm);
  }

  // DC current injection (e.g. ohmmeter 1 mA)
  if (params.currentInjection) {
    solver.stampCurrentSource(
      params.currentInjection.fromNode,
      params.currentInjection.toNode,
      params.currentInjection.current
    );
  }

  // AC voltage stimulus for µF capacitance measurement
  if (params.capTestStimulus) {
    solver.stampVoltageSource(
      params.capTestStimulus.nodeA,
      params.capTestStimulus.nodeB,
      params.capTestStimulus.voltage
    );
  }

  return { compRunZ, compStartZ, fanRunZ, fanStartZ, secSourceIdx };
}

export function solveCondenserElectrical(params: CondenserElectricalParams): CondenserElectricalResult {
  const solver = new MnaSolver('GND');

  // Pass 1: Determine coil voltage before deciding contactor mechanical state
  stampCondenserNetwork(solver, params, !params.contactorRemoved && params.contactorJammedClosed, OMEGA_60HZ, false);
  const preSol = solver.solve(OMEGA_60HZ);
  const coilVPre = params.contactorRemoved ? 0 : cAbs(getNodeDiff(preSol, 'COIL_A', 'COIL_B'));

  const contactorClosed =
    !params.contactorRemoved &&
    (params.contactorJammedClosed || (!params.contactorCoilOpen && coilVPre >= 18));
  const contactorChattering =
    !params.contactorRemoved &&
    !params.contactorJammedClosed &&
    !params.contactorCoilOpen &&
    coilVPre >= 14 &&
    coilVPre < 18;

  // Pass 2: Final AC solve with contactor in its physically driven state
  const stamped = stampCondenserNetwork(solver, params, contactorClosed, OMEGA_60HZ, false);
  const acSolution = solver.solve(OMEGA_60HZ);

  const coilVoltsVac = params.contactorRemoved ? 0 : cAbs(getNodeDiff(acSolution, 'COIL_A', 'COIL_B'));
  const transformerSecVac = cAbs(getNodeDiff(acSolution, 'SEC_R', 'SEC_C'));
  const loadVoltsT1T2 = cAbs(getNodeDiff(acSolution, 'T1', 'T2'));
  const contactorDropVac = params.contactorRemoved ? 0 : cAbs(getNodeDiff(acSolution, 'L1', 'T1'));
  const capHermVolts = params.capRemoved ? 0 : cAbs(getNodeDiff(acSolution, 'CAP_HERM', 'CAP_C'));

  // Secondary short detection (3A fuse blow check)
  const secCurrent =
    stamped.secSourceIdx >= 0 ? cAbs(acSolution.sourceCurrents[stamped.secSourceIdx] ?? cMake(0, 0)) : 0;
  const fuseBlownByShort = params.fuseIntact && secCurrent > 3.2;

  // Compressor winding currents
  const vCompRun = getNodeDiff(acSolution, 'COMP_INT', 'COMP_R');
  const vCompStart = getNodeDiff(acSolution, 'COMP_INT', 'COMP_S');
  const compRunCurrent = cDiv(vCompRun, stamped.compRunZ);
  const compStartCurrent = cDiv(vCompStart, stamped.compStartZ);
  const compTotal = cMake(
    compRunCurrent.re + compStartCurrent.re,
    compRunCurrent.im + compStartCurrent.im
  );
  const compCurrentAmps = cAbs(compTotal);

  const runAngle = cArgDeg(compRunCurrent);
  const startAngle = cArgDeg(compStartCurrent);
  let compPhaseShiftDeg = startAngle - runAngle;
  while (compPhaseShiftDeg < 0) compPhaseShiftDeg += 360;
  while (compPhaseShiftDeg > 180) compPhaseShiftDeg = Math.abs(compPhaseShiftDeg - 360);

  // Fan currents
  const vFanRun = params.fanMotorRemoved ? cMake(0, 0) : getNodeDiff(acSolution, 'FAN_C', 'FAN_R');
  const vFanStart = params.fanMotorRemoved ? cMake(0, 0) : getNodeDiff(acSolution, 'FAN_C', 'FAN_S');
  const fanRunI = params.fanMotorRemoved ? cMake(0, 0) : cDiv(vFanRun, stamped.fanRunZ);
  const fanStartI = params.fanMotorRemoved ? cMake(0, 0) : cDiv(vFanStart, stamped.fanStartZ);
  const fanTotal = cMake(fanRunI.re + fanStartI.re, fanRunI.im + fanStartI.im);
  const fanCurrentAmps = cAbs(fanTotal);

  const capPaths = hasEffectiveCapRunPath(params);
  const compRunning =
    contactorClosed &&
    params.disconnectClosed &&
    !params.compOverloadTripped &&
    !params.compLockedRotor &&
    !params.capRemoved &&
    capPaths.compStartOk &&
    params.capHermUf >= 8 &&
    loadVoltsT1T2 >= 170 &&
    compCurrentAmps > 4 &&
    cAbs(compStartCurrent) > 1.2;

  const fanRunning =
    contactorClosed &&
    params.disconnectClosed &&
    !params.fanMotorRemoved &&
    !params.fanBearingLocked &&
    !params.capRemoved &&
    capPaths.fanStartOk &&
    !capPaths.fanMiswiredToHerm &&
    params.capFanUf >= 1.5 &&
    loadVoltsT1T2 >= 170 &&
    cAbs(vFanRun) >= 140 &&
    fanCurrentAmps > 0.3;

  const vL1T1 = getNodeDiff(acSolution, 'L1', 'T1');
  const iL1 = params.contactorRemoved
    ? cMake(0, 0)
    : cDiv(vL1T1, cMake(Math.max(0.005, contactorClosed ? params.contactorResistanceOhm : OPEN_R), 0));
  const vL2T2 = getNodeDiff(acSolution, 'L2', 'T2');
  const iL2 = params.contactorRemoved ? cMake(0, 0) : cDiv(vL2T2, cMake(CLOSED_R, 0));

  const branchCurrents: Record<string, Complex> = {};
  for (const wid of Object.keys(WIRE_ENDPOINT_SPECS)) {
    const ep = getActiveWireNodes(params, wid);
    if (!ep) {
      branchCurrents[wid] = cMake(0, 0);
    } else {
      branchCurrents[wid] = cDiv(getNodeDiff(acSolution, ep.from, ep.to), cMake(ep.resistance, 0));
    }
  }
  // Use exact analytical winding totals when a wire is on its default endpoints;
  // when miswired, keep the true MNA-solved branch current computed above.
  const onDefault = (wid: string): boolean => {
    const spec = WIRE_ENDPOINT_SPECS[wid];
    if (!spec) return false;
    return isWireConnectedTo(params, wid, spec.fromDefault, spec.toDefault);
  };
  if (onDefault('W_DISC_L1')) branchCurrents.W_DISC_L1 = iL1;
  if (onDefault('W_DISC_L2')) branchCurrents.W_DISC_L2 = iL2;
  if (onDefault('W_T1_COMPC')) branchCurrents.W_T1_COMPC = compTotal;
  if (onDefault('W_T2_COMPR')) branchCurrents.W_T2_COMPR = compRunCurrent;
  if (onDefault('W_HERM_COMPS')) branchCurrents.W_HERM_COMPS = compStartCurrent;
  if (onDefault('W_T1_CAPC')) {
    branchCurrents.W_T1_CAPC = cMake(compStartCurrent.re + fanRunI.re, compStartCurrent.im + fanRunI.im);
  }
  if (onDefault('W_T1_FANC')) branchCurrents.W_T1_FANC = fanTotal;
  if (onDefault('W_CAPC_FANR')) branchCurrents.W_CAPC_FANR = fanRunI;
  if (onDefault('W_FAN_FANS')) branchCurrents.W_FAN_FANS = fanStartI;

  // Control wire current
  const vCoil = params.contactorRemoved ? cMake(0, 0) : getNodeDiff(acSolution, 'COIL_A', 'COIL_B');
  const iCoil =
    params.contactorRemoved || params.contactorCoilOpen || !getActiveWireNodes(params, 'W_LPS_COIL') || !getActiveWireNodes(params, 'W_COIL_C')
      ? cMake(0, 0)
      : cDiv(vCoil, cMake(params.contactorCoilShorted ? 0.4 : 14.5, params.contactorCoilShorted ? 0 : 32));
  branchCurrents.W_Y_HPS = iCoil;
  branchCurrents.W_HPS_LPS = iCoil;
  branchCurrents.W_LPS_COIL = iCoil;
  branchCurrents.W_COIL_C = iCoil;

  return {
    acSolution,
    contactorClosed,
    contactorChattering,
    coilVoltsVac,
    transformerSecVac,
    loadVoltsT1T2,
    contactorDropVac,
    capHermVolts,
    compPhaseShiftDeg,
    compCurrentAmps,
    compRunCurrent,
    compStartCurrent,
    compRunning,
    fanCurrentAmps,
    fanRunning,
    fuseBlownByShort,
    branchCurrents
  };
}

/**
 * Dead DC ohmmeter pass (omega = 0, independent voltage sources shorted out).
 * Injects 1 mA from nodeA -> nodeB and solves R = (V_a - V_b) / 0.001 A.
 */
export function measureDeadResistanceOhm(
  params: CondenserElectricalParams,
  contactorClosed: boolean,
  nodeA: string,
  nodeB: string
): number {
  if (nodeA === nodeB) return 0;
  const solver = new MnaSolver('GND');
  const p: CondenserElectricalParams = {
    ...params,
    probe: undefined,
    capTestStimulus: undefined,
    currentInjection: { fromNode: nodeB, toNode: nodeA, current: cMake(0.001, 0) }
  };
  stampCondenserNetwork(solver, p, contactorClosed, 0, true);
  const sol = solver.solve(0);
  const dv = cAbs(getNodeDiff(sol, nodeA, nodeB));
  return dv / 0.001;
}

/**
 * Capacitance measurement pass (omega = 2*pi*60, independent voltage sources shorted out).
 * Applies 1 VAC stimulus across (nodeA, nodeB) and computes C = Im(Y_meas) / omega.
 * Naturally returns skewed readings when parallel motor windings are not isolated!
 */
export function measureDeadCapacitanceUf(
  params: CondenserElectricalParams,
  contactorClosed: boolean,
  nodeA: string,
  nodeB: string
): { uf: number; skewedByParallelLoad: boolean } {
  if (nodeA === nodeB) return { uf: 0, skewedByParallelLoad: false };
  const solver = new MnaSolver('GND');
  const p: CondenserElectricalParams = {
    ...params,
    probe: undefined,
    currentInjection: undefined,
    capTestStimulus: { nodeA, nodeB, voltage: cMake(1, 0) }
  };
  stampCondenserNetwork(solver, p, contactorClosed, OMEGA_60HZ, true);
  const sol = solver.solve(OMEGA_60HZ);
  // Current leaving positive terminal of stimulus source (MNA sourceCurrent is oriented pos->neg inside source, so negate)
  const rawI = sol.sourceCurrents[0] ?? cMake(0, 0);
  const yMeas = cMake(-rawI.re, -rawI.im); // V = 1∠0°, so Y = I
  const measuredUf = (yMeas.im / OMEGA_60HZ) * 1e6;
  const parallelConductance = Math.abs(yMeas.re);
  return {
    uf: Math.max(0, measuredUf),
    skewedByParallelLoad: parallelConductance > 0.005
  };
}

export function getBranchCurrent(result: CondenserElectricalResult, wireId: string): Complex {
  return result.branchCurrents[wireId] ?? cMake(0, 0);
}

export function computeNodeDiffMag(sol: MnaSolution, a: string, b: string): number {
  return cAbs(cSub(sol.nodeVoltages.get(a) ?? cMake(0, 0), sol.nodeVoltages.get(b) ?? cMake(0, 0)));
}
