import { BlackBoxEvent, MeterMode, MeterReading, WALKIN_TERMINAL_IDS } from '@hvac/schema';
import { cAbs, cMake, cSub, Complex } from './complex.js';
import { MnaSolver } from './mnaSolver.js';

export interface WalkinElectricalParams {
  disconnectClosed: boolean;
  contactorCoilEnergized: boolean;
  contactorPitted: boolean;
  contactorWelded: boolean;
  contactorOpen: boolean;
  hpcClosed: boolean;
  lpcClosed: boolean;
  defrostActive: boolean;
  defrostClockDead: boolean;
  roomStatCalling: boolean;
  solenoidCoilOpen: boolean;
  startKitFailed: boolean;
  compressorLocked: boolean;
  compressorOpenWinding: boolean;
  compressorGrounded: boolean;
  compressorLoadFactor: number;
  condFanFailed: boolean;
  evapFanFailed: boolean;
  evapFanMounted?: boolean;
  solenoidMounted?: boolean;
  roomStatMounted?: boolean;
  timerMounted?: boolean;
  compressorMounted?: boolean;
  condFanMounted?: boolean;
  contactorMounted?: boolean;
  startKitMounted?: boolean;
  dualPressureMounted?: boolean;
}

export interface WalkinElectricalResult {
  nodeVoltages: Map<string, Complex>;
  nodeVoltagesMag: Record<string, number>;
  contactorPulledIn: boolean;
  compAmps: number;
  condFanAmps: number;
  evapFanAmps: number;
  solenoidAmps: number;
  totalL1Amps: number;
  branchCurrents: Record<string, number>;
  contactorPoleDropV: number;
  coilVoltageV: number;
  solenoidVoltageV: number;
  evapFanVoltageV: number;
  timer4VoltageV: number;
  coldOhms: (nodeA: string, nodeB: string) => number;
}

export function createDefaultWalkinElectricalParams(): WalkinElectricalParams {
  return {
    disconnectClosed: true,
    contactorCoilEnergized: true,
    contactorPitted: false,
    contactorWelded: false,
    contactorOpen: false,
    hpcClosed: true,
    lpcClosed: true,
    defrostActive: false,
    defrostClockDead: false,
    roomStatCalling: true,
    solenoidCoilOpen: false,
    startKitFailed: false,
    compressorLocked: false,
    compressorOpenWinding: false,
    compressorGrounded: false,
    compressorLoadFactor: 1.0,
    condFanFailed: false,
    evapFanFailed: false,
    evapFanMounted: true,
    solenoidMounted: true,
    roomStatMounted: true,
    timerMounted: true,
    compressorMounted: true,
    condFanMounted: true,
    contactorMounted: true,
    startKitMounted: true,
    dualPressureMounted: true
  };
}

const R_CLOSED = 0.02;
const R_OPEN = 1e8;
const R_BLEED = 1e8;
const OMEGA = 2 * Math.PI * 60;

export function solveWalkinElectrical(params: WalkinElectricalParams): WalkinElectricalResult {
  const mna = new MnaSolver('GND');

  for (const id of WALKIN_TERMINAL_IDS) {
    if (id !== 'GND') mna.stampResistor(id, 'GND', R_BLEED);
  }

  // 208/240 VAC single-phase split supply (240V L1↔L2, 120V each leg to GND)
  mna.stampVoltageSource('DISC_L1', 'GND', cMake(120, 0));
  mna.stampVoltageSource('DISC_L2', 'GND', cMake(-120, 0));

  const rDisc = params.disconnectClosed ? R_CLOSED : R_OPEN;
  mna.stampResistor('DISC_L1', 'CON_L1', rDisc);
  mna.stampResistor('DISC_L2', 'CON_L2', rDisc);

  // Condensing unit control safety loop: CON_L1 -> HPC -> LPC -> Contactor Coil -> CON_L2
  const dpMounted = params.dualPressureMounted ?? true;
  mna.stampResistor('CON_L1', 'HPC_IN', 0.05);
  mna.stampResistor('HPC_IN', 'HPC_OUT', dpMounted && params.hpcClosed ? 0.05 : R_OPEN);
  mna.stampResistor('HPC_OUT', 'LPC_IN', 0.05);
  mna.stampResistor('LPC_IN', 'LPC_OUT', dpMounted && params.lpcClosed ? 0.05 : R_OPEN);
  mna.stampResistor('LPC_OUT', 'CON_COIL_A', 0.05);
  mna.stampResistor('CON_COIL_B', 'CON_L2', 0.05);

  const conMounted = params.contactorMounted ?? true;
  if (conMounted) {
    mna.stampImpedance('CON_COIL_A', 'CON_COIL_B', cMake(125, 280));
  }

  const polesClosed =
    conMounted &&
    !params.contactorOpen &&
    (params.contactorWelded ||
      (params.disconnectClosed &&
        params.hpcClosed &&
        params.lpcClosed &&
        dpMounted &&
        params.contactorCoilEnergized));

  const rPole = !polesClosed ? R_OPEN : params.contactorPitted ? 1.8 : 0.02;
  mna.stampResistor('CON_L1', 'CON_T1', rPole);
  mna.stampResistor('CON_L2', 'CON_T2', polesClosed ? 0.02 : R_OPEN);

  // Compressor + Start Kit branch
  const compMounted = params.compressorMounted ?? true;
  const startMounted = params.startKitMounted ?? true;
  const load = Math.max(0.75, Math.min(1.5, params.compressorLoadFactor || 1.0));
  const isLra = params.compressorLocked || params.startKitFailed || !startMounted;

  mna.stampResistor('CON_T1', 'COMP_C', compMounted ? 0.04 : R_OPEN);
  mna.stampResistor('CON_T2', 'COMP_R', compMounted ? 0.04 : R_OPEN);
  mna.stampResistor('COMP_R', 'START_CAP_1', startMounted ? 0.05 : R_OPEN);
  mna.stampResistor('START_CAP_2', 'COMP_S', startMounted && compMounted ? 0.05 : R_OPEN);

  if (compMounted && !params.compressorOpenWinding) {
    const zRun = isLra ? cMake(3.1, 2.2) : cMake(18.5 / load, 14.0 / load);
    const zStart = isLra ? cMake(16.0, 22.0) : cMake(28.0, 32.0);
    mna.stampImpedance('COMP_C', 'COMP_R', zRun);
    mna.stampImpedance('COMP_C', 'COMP_S', zStart);
    if (startMounted && !params.startKitFailed) {
      mna.stampCapacitor('START_CAP_1', 'START_CAP_2', 25e-6, OMEGA);
    } else {
      mna.stampResistor('START_CAP_1', 'START_CAP_2', R_OPEN);
    }
    if (params.compressorGrounded) {
      mna.stampResistor('COMP_C', 'GND', 12);
    }
  }

  // Condenser fan motor
  const cfanMounted = params.condFanMounted ?? true;
  mna.stampResistor('CON_T1', 'CFAN_1', cfanMounted ? 0.05 : R_OPEN);
  mna.stampResistor('CON_T2', 'CFAN_2', cfanMounted ? 0.05 : R_OPEN);
  if (cfanMounted && !params.condFanFailed) {
    mna.stampImpedance('CFAN_1', 'CFAN_2', cMake(88, 95));
  }

  // Indoor zone: Defrost Time Clock (Paragon 8145 style)
  const timerMounted = params.timerMounted ?? true;
  mna.stampResistor('CON_L1', 'TIMER_1', 0.05);
  mna.stampResistor('CON_L2', 'TIMER_N', 0.05);
  mna.stampResistor('TIMER_1', 'TIMER_2', timerMounted ? 0.05 : R_OPEN);
  if (timerMounted && !params.defrostClockDead) {
    mna.stampImpedance('TIMER_1', 'TIMER_N', cMake(2200, 1800));
  }
  const coolingCall = timerMounted && !params.defrostActive;
  mna.stampResistor('TIMER_1', 'TIMER_4', coolingCall ? 0.08 : R_OPEN);
  mna.stampResistor('TIMER_1', 'TIMER_3', timerMounted && params.defrostActive ? 0.08 : R_OPEN);

  // Room thermostat -> Liquid-line solenoid coil
  const tstatMounted = params.roomStatMounted ?? true;
  const solMounted = params.solenoidMounted ?? true;
  mna.stampResistor('TIMER_4', 'TSTAT_1', 0.05);
  mna.stampResistor('TSTAT_1', 'TSTAT_2', tstatMounted && params.roomStatCalling ? 0.05 : R_OPEN);
  mna.stampResistor('TSTAT_2', 'SOL_1', 0.05);
  mna.stampResistor('SOL_2', 'CON_L2', 0.05);
  if (solMounted && !params.solenoidCoilOpen) {
    mna.stampImpedance('SOL_1', 'SOL_2', cMake(280, 540));
  }

  // Evaporator fan motors (off-cycle defrost keeps fans running)
  const efanMounted = params.evapFanMounted ?? true;
  mna.stampResistor('CON_L1', 'EFAN_1', efanMounted ? 0.05 : R_OPEN);
  mna.stampResistor('CON_L2', 'EFAN_2', efanMounted ? 0.05 : R_OPEN);
  if (efanMounted && !params.evapFanFailed) {
    mna.stampImpedance('EFAN_1', 'EFAN_2', cMake(140, 110));
  }

  const sol = mna.solve(OMEGA);
  const v = (id: string): Complex => (id === 'GND' ? cMake(0, 0) : sol.nodeVoltages.get(id) ?? cMake(0, 0));
  const vDiff = (a: string, b: string) => cAbs(cSub(v(a), v(b)));

  const nodeVoltagesMag: Record<string, number> = {};
  for (const id of WALKIN_TERMINAL_IDS) {
    nodeVoltagesMag[id] = cAbs(v(id));
  }

  const vLoad = vDiff('CON_T1', 'CON_T2');
  const compAmps =
    compMounted && polesClosed && !params.compressorOpenWinding
      ? vLoad / cAbs(isLra ? cMake(3.1, 2.2) : cMake(18.5 / load, 14.0 / load))
      : 0;
  const condFanAmps =
    cfanMounted && polesClosed && !params.condFanFailed
      ? vDiff('CFAN_1', 'CFAN_2') / cAbs(cMake(88, 95))
      : 0;
  const evapFanAmps =
    efanMounted && params.disconnectClosed && !params.evapFanFailed
      ? vDiff('EFAN_1', 'EFAN_2') / cAbs(cMake(140, 110))
      : 0;
  const solenoidAmps =
    solMounted && !params.solenoidCoilOpen
      ? vDiff('SOL_1', 'SOL_2') / cAbs(cMake(280, 540))
      : 0;
  const totalL1Amps = compAmps + condFanAmps + evapFanAmps + solenoidAmps;

  const coldOhms = (a: string, b: string): number => {
    const pair = [a, b].sort().join('|');
    if (pair === 'COMP_C|COMP_R') return !compMounted || params.compressorOpenWinding ? Infinity : 1.4;
    if (pair === 'COMP_C|COMP_S') return !compMounted || params.compressorOpenWinding ? Infinity : 2.6;
    if (pair === 'COMP_R|COMP_S') return !compMounted || params.compressorOpenWinding ? Infinity : 4.0;
    if (pair === 'COMP_C|GND' || pair === 'COMP_R|GND' || pair === 'COMP_S|GND') {
      return params.compressorGrounded ? 12.0 : Infinity;
    }
    if (pair === 'SOL_1|SOL_2') return !solMounted || params.solenoidCoilOpen ? Infinity : 280.0;
    if (pair === 'CON_COIL_A|CON_COIL_B') return conMounted ? 125.0 : Infinity;
    if (pair === 'CFAN_1|CFAN_2') return !cfanMounted || params.condFanFailed ? Infinity : 88.0;
    if (pair === 'EFAN_1|EFAN_2') return !efanMounted || params.evapFanFailed ? Infinity : 140.0;
    if (pair === 'HPC_IN|HPC_OUT') return dpMounted && params.hpcClosed ? 0.05 : Infinity;
    if (pair === 'LPC_IN|LPC_OUT') return dpMounted && params.lpcClosed ? 0.05 : Infinity;
    if (pair === 'TSTAT_1|TSTAT_2') return tstatMounted && params.roomStatCalling ? 0.05 : Infinity;
    if (pair === 'CON_L1|CON_T1') return polesClosed ? rPole : Infinity;
    if (pair === 'CON_L2|CON_T2') return polesClosed ? 0.02 : Infinity;
    if (pair === 'TIMER_1|TIMER_4') return coolingCall ? 0.08 : Infinity;
    if (pair === 'TIMER_1|TIMER_3') return timerMounted && params.defrostActive ? 0.08 : Infinity;
    if (pair === 'DISC_L1|CON_L1' || pair === 'DISC_L2|CON_L2') return params.disconnectClosed ? 0.02 : Infinity;
    if (a === b) return 0;
    return Infinity;
  };

  return {
    nodeVoltages: sol.nodeVoltages,
    nodeVoltagesMag,
    contactorPulledIn: polesClosed,
    compAmps,
    condFanAmps,
    evapFanAmps,
    solenoidAmps,
    totalL1Amps,
    branchCurrents: {
      WIRE_COMP: compAmps,
      WIRE_CFAN: condFanAmps,
      WIRE_EFAN: evapFanAmps,
      WIRE_SOL: solenoidAmps,
      WIRE_L1: totalL1Amps,
      WIRE_BUNDLE_L1_L2: 0.0
    },
    contactorPoleDropV: polesClosed ? vDiff('CON_L1', 'CON_T1') : 0,
    coilVoltageV: vDiff('CON_COIL_A', 'CON_COIL_B'),
    solenoidVoltageV: vDiff('SOL_1', 'SOL_2'),
    evapFanVoltageV: vDiff('EFAN_1', 'EFAN_2'),
    timer4VoltageV: vDiff('TIMER_4', 'CON_L2'),
    coldOhms
  };
}

export function evaluateWalkinMeter(
  solved: WalkinElectricalResult,
  params: WalkinElectricalParams,
  mode: MeterMode,
  redNode: string | null,
  blackNode: string | null,
  clampedWireId: string | null,
  fuseBlown: boolean
): { reading: MeterReading; fuseJustBlew: boolean; blackBoxEvent: BlackBoxEvent | null } {
  const base: MeterReading = {
    mode,
    value: null,
    unit: mode === 'AMPS_CLAMP' ? 'A' : mode === 'CAP_UF' ? 'µF' : mode.startsWith('OHMS') || mode === 'CONT' ? 'Ω' : 'V',
    displayText: mode === 'OFF' ? 'OFF' : '---',
    isOverLimit: false,
    isGhostVoltageWarning: false,
    continuityBeep: false,
    fuseBlown,
    redNode,
    blackNode,
    clampedWireId
  };

  if (mode === 'OFF') return { reading: base, fuseJustBlew: false, blackBoxEvent: null };
  if (fuseBlown && (mode.startsWith('OHMS') || mode === 'CONT')) {
    return { reading: { ...base, displayText: 'FUSE!' }, fuseJustBlew: false, blackBoxEvent: null };
  }

  if (mode === 'AMPS_CLAMP') {
    const amps = clampedWireId ? solved.branchCurrents[clampedWireId] ?? 0 : 0;
    return {
      reading: {
        ...base,
        unit: 'A',
        value: amps,
        displayText: `${amps.toFixed(1)} A`
      },
      fuseJustBlew: false,
      blackBoxEvent: null
    };
  }

  if (!redNode || !blackNode) {
    return {
      reading: {
        ...base,
        displayText: mode.startsWith('VAC') ? '0.0 V' : 'OL'
      },
      fuseJustBlew: false,
      blackBoxEvent: null
    };
  }

  const vA = redNode === 'GND' ? cMake(0, 0) : solved.nodeVoltages.get(redNode) ?? cMake(0, 0);
  const vB = blackNode === 'GND' ? cMake(0, 0) : solved.nodeVoltages.get(blackNode) ?? cMake(0, 0);
  const vDiff = cAbs(cSub(vA, vB));

  if (mode.startsWith('VAC')) {
    return {
      reading: {
        ...base,
        unit: 'V',
        value: vDiff,
        displayText: `${vDiff.toFixed(1)} V`
      },
      fuseJustBlew: false,
      blackBoxEvent: null
    };
  }

  if (mode.startsWith('VDC')) {
    const mv = mode === 'VDC_2000MV';
    return {
      reading: {
        ...base,
        unit: mv ? 'mV' : 'V',
        value: 0,
        displayText: mv ? '0 mV' : '0.00 V'
      },
      fuseJustBlew: false,
      blackBoxEvent: null
    };
  }

  if (mode.startsWith('OHMS') || mode === 'CONT') {
    if (vDiff > 15) {
      return {
        reading: {
          ...base,
          fuseBlown: true,
          displayText: 'FUSE!'
        },
        fuseJustBlew: true,
        blackBoxEvent: {
          id: `walkin_live_ohm_${Date.now()}`,
          kind: 'meter_fuse_blown',
          title: 'Meter Fuse Blown — Live Resistance Check',
          timestampMs: Date.now(),
          chainSteps: [
            `Probed ${redNode} ↔ ${blackNode} in ${mode} with ${vDiff.toFixed(1)} VAC live.`,
            'Low-impedance ohmmeter test bus shorted across energized commercial 240V supply.',
            'Pull disconnect, install LOTO padlock, verify Live-Dead-Live (0 VAC), replace meter fuse.'
          ],
          citation: 'NFPA 70E-2024 Art. 120.6(7)',
          penaltyUsd: 25
        }
      };
    }
    const r = solved.coldOhms(redNode, blackNode);
    const totalR = Number.isFinite(r) ? r + 0.2 : Infinity;
    return {
      reading: {
        ...base,
        unit: 'Ω',
        value: Number.isFinite(totalR) ? totalR : null,
        isOverLimit: !Number.isFinite(totalR),
        continuityBeep: mode === 'CONT' && Number.isFinite(totalR) && totalR < 30,
        displayText: Number.isFinite(totalR)
          ? mode === 'CONT' && totalR < 30
            ? `BEEP ${totalR.toFixed(1)} Ω`
            : `${totalR.toFixed(1)} Ω`
          : 'OL'
      },
      fuseJustBlew: false,
      blackBoxEvent: null
    };
  }

  if (mode === 'CAP_UF') {
    if (vDiff > 15) {
      return { reading: { ...base, displayText: 'LIVE!' }, fuseJustBlew: false, blackBoxEvent: null };
    }
    const pair = [redNode, blackNode].sort().join('|');
    if (pair === 'START_CAP_1|START_CAP_2') {
      const uf = !params.startKitFailed && (params.startKitMounted ?? true) ? 25.0 : 2.1;
      return {
        reading: { ...base, unit: 'µF', value: uf, displayText: `${uf.toFixed(1)} µF` },
        fuseJustBlew: false,
        blackBoxEvent: null
      };
    }
    return {
      reading: { ...base, unit: 'µF', value: 0, displayText: '0.0 µF' },
      fuseJustBlew: false,
      blackBoxEvent: null
    };
  }

  return { reading: base, fuseJustBlew: false, blackBoxEvent: null };
}
