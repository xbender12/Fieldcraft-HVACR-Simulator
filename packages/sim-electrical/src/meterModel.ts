import { BlackBoxEvent, MeterMode, MeterReading } from '@hvac/schema';
import { cAbs } from './complex.js';
import {
  CondenserElectricalParams,
  measureDeadCapacitanceUf,
  measureDeadResistanceOhm,
  solveCondenserElectrical
} from './condenserCircuit.js';
import { getNodeDiff } from './mnaSolver.js';

export interface MeterProbeState {
  mode: MeterMode;
  redNode: string | null;
  blackNode: string | null;
  clampedWireId: string | null;
  fuseBlown: boolean;
  leadResistanceOhm: number; // 0.2 Ω realistic test lead resistance (<= 0.3 Ω)
  capStoredVolts: number; // Residual DC voltage on capacitor if not discharged
  isManualRanging: boolean;
  hasClampJaw: boolean;
  hasLoZ: boolean;
}

export interface MeterEvalResult {
  reading: MeterReading;
  fuseJustBlew: boolean;
  blackBoxEvent: BlackBoxEvent | null;
}

function emptyReading(meter: MeterProbeState, note?: string): MeterReading {
  return {
    mode: meter.mode,
    value: null,
    unit: '',
    displayText: meter.mode === 'OFF' ? 'OFF' : '---',
    isOverLimit: false,
    isGhostVoltageWarning: false,
    continuityBeep: false,
    fuseBlown: meter.fuseBlown,
    redNode: meter.redNode,
    blackNode: meter.blackNode,
    clampedWireId: meter.clampedWireId,
    note
  };
}

/**
 * Virtual True-RMS Multimeter & Clamp Meter stamped directly into the MNA solver.
 * Handles: 10 MΩ ghost voltage, 3 kΩ LoZ collapse, live-Ω ceramic fuse rupture,
 * manual range OL limits (Klein MM325), parallel-load capacitance skew, and L1+L2 net clamp flux.
 */
export function evaluateMeter(
  params: CondenserElectricalParams,
  meter: MeterProbeState
): MeterEvalResult {
  if (meter.mode === 'OFF') {
    return { reading: emptyReading(meter), fuseJustBlew: false, blackBoxEvent: null };
  }

  // Clamp ammeter mode (works without touching bare probe tips!)
  if (meter.mode === 'AMPS_CLAMP') {
    if (!meter.clampedWireId) {
      return {
        reading: {
          ...emptyReading(meter),
          unit: 'A',
          displayText: '0.00 A',
          value: 0,
          note: 'Clamp a single conductor (or L1+L2 bundle)'
        },
        fuseJustBlew: false,
        blackBoxEvent: null
      };
    }

    const res = solveCondenserElectrical(params);
    // Clamping L1+L2 together sums opposing phasors to ~0.0 A
    if (meter.clampedWireId === 'BUNDLE_L1_L2') {
      const i1 = res.branchCurrents.W_DISC_L1 ?? { re: 0, im: 0 };
      const i2 = res.branchCurrents.W_DISC_L2 ?? { re: 0, im: 0 };
      const net = cAbs({ re: i1.re + i2.re, im: i1.im + i2.im });
      return {
        reading: {
          mode: meter.mode,
          value: net,
          unit: 'A',
          displayText: `${net.toFixed(2)} A`,
          isOverLimit: false,
          isGhostVoltageWarning: false,
          continuityBeep: false,
          fuseBlown: meter.fuseBlown,
          redNode: meter.redNode,
          blackNode: meter.blackNode,
          clampedWireId: meter.clampedWireId,
          note: 'Net magnetic flux cancels on paired L1+L2 conductors!'
        },
        fuseJustBlew: false,
        blackBoxEvent: null
      };
    }

    const branchI = res.branchCurrents[meter.clampedWireId] ?? { re: 0, im: 0 };
    const amps = cAbs(branchI);
    return {
      reading: {
        mode: meter.mode,
        value: amps,
        unit: 'A',
        displayText: `${amps.toFixed(2)} A`,
        isOverLimit: false,
        isGhostVoltageWarning: false,
        continuityBeep: false,
        fuseBlown: meter.fuseBlown,
        redNode: meter.redNode,
        blackNode: meter.blackNode,
        clampedWireId: meter.clampedWireId,
        note: meter.clampedWireId === 'W_T1_COMPC' ? `RLA Nameplate: 14.6 A | Phase: ${res.compPhaseShiftDeg.toFixed(1)}°` : undefined
      },
      fuseJustBlew: false,
      blackBoxEvent: null
    };
  }

  // Probe-based modes require both probes placed
  if (!meter.redNode || !meter.blackNode) {
    return {
      reading: emptyReading(meter, 'Touch RED & BLACK probes to terminals'),
      fuseJustBlew: false,
      blackBoxEvent: null
    };
  }

  // Probe-to-probe continuity / lead check
  if (meter.redNode === meter.blackNode) {
    if (meter.mode === 'OHMS_AUTO' || meter.mode === 'OHMS_200' || meter.mode === 'OHMS_20K' || meter.mode === 'CONT') {
      if (meter.fuseBlown) {
        return {
          reading: {
            ...emptyReading(meter),
            unit: 'Ω',
            displayText: 'FUSE',
            isOverLimit: true,
            note: 'Meter ceramic fuse blown! Replace in Tool Bag.'
          },
          fuseJustBlew: false,
          blackBoxEvent: null
        };
      }
      return {
        reading: {
          mode: meter.mode,
          value: meter.leadResistanceOhm,
          unit: 'Ω',
          displayText: `${meter.leadResistanceOhm.toFixed(1)} Ω`,
          isOverLimit: false,
          isGhostVoltageWarning: false,
          continuityBeep: meter.mode === 'CONT' && meter.leadResistanceOhm <= 30,
          fuseBlown: false,
          redNode: meter.redNode,
          blackNode: meter.blackNode,
          clampedWireId: null,
          note: 'Good lead check (≤ 0.3 Ω per NFPA 70E)'
        },
        fuseJustBlew: false,
        blackBoxEvent: null
      };
    }
    return {
      reading: {
        mode: meter.mode,
        value: 0,
        unit: meter.mode === 'CAP_UF' ? 'µF' : 'V',
        displayText: meter.mode === 'CAP_UF' ? '0.0 µF' : '0.0 V',
        isOverLimit: false,
        isGhostVoltageWarning: false,
        continuityBeep: false,
        fuseBlown: meter.fuseBlown,
        redNode: meter.redNode,
        blackNode: meter.blackNode,
        clampedWireId: null
      },
      fuseJustBlew: false,
      blackBoxEvent: null
    };
  }

  // 1. Voltage Modes (10 MΩ standard vs 3 kΩ LoZ)
  if (
    meter.mode === 'VAC_AUTO' ||
    meter.mode === 'VAC_600' ||
    meter.mode === 'VAC_200' ||
    meter.mode === 'VAC_LOZ' ||
    meter.mode === 'VDC_2000MV' ||
    meter.mode === 'VDC_20V'
  ) {
    const isLoZ = meter.mode === 'VAC_LOZ';
    const probeR = isLoZ ? 3_000 : 10_000_000;
    const probedParams: CondenserElectricalParams = {
      ...params,
      probe: { nodeA: meter.redNode, nodeB: meter.blackNode, resistanceOhm: probeR }
    };
    const res = solveCondenserElectrical(probedParams);
    const vAc = cAbs(getNodeDiff(res.acSolution, meter.redNode, meter.blackNode));

    const involvesGhost = meter.redNode === 'GHOST_FLOAT' || meter.blackNode === 'GHOST_FLOAT';
    const isGhostVoltageWarning = involvesGhost && !isLoZ && vAc > 15;

    // Residual DC voltage on capacitor check in VDC mode
    const touchingCap =
      (meter.redNode === 'CAP_HERM' || meter.redNode === 'CAP_C' || meter.redNode === 'CAP_FAN') &&
      (meter.blackNode === 'CAP_HERM' || meter.blackNode === 'CAP_C' || meter.blackNode === 'CAP_FAN');

    if (meter.mode === 'VDC_2000MV' || meter.mode === 'VDC_20V') {
      const vDc = touchingCap ? meter.capStoredVolts : 0;
      const limit = meter.mode === 'VDC_2000MV' ? 2.0 : 20.0;
      const over = Math.abs(vDc) > limit;
      return {
        reading: {
          mode: meter.mode,
          value: meter.mode === 'VDC_2000MV' ? vDc * 1000 : vDc,
          unit: meter.mode === 'VDC_2000MV' ? 'mV' : 'V',
          displayText: over
            ? 'OL'
            : meter.mode === 'VDC_2000MV'
              ? `${(vDc * 1000).toFixed(0)} mV`
              : `${vDc.toFixed(2)} V`,
          isOverLimit: over,
          isGhostVoltageWarning: false,
          continuityBeep: false,
          fuseBlown: meter.fuseBlown,
          redNode: meter.redNode,
          blackNode: meter.blackNode,
          clampedWireId: null,
          note: touchingCap && vDc > 10 ? 'Stored capacitor charge detected — discharge with bleed resistor!' : undefined
        },
        fuseJustBlew: false,
        blackBoxEvent: null
      };
    }

    const overLimit = meter.mode === 'VAC_200' && vAc > 200;
    const displayText = overLimit
      ? 'OL'
      : vAc < 1
        ? `${vAc.toFixed(2)} V`
        : `${vAc.toFixed(1)} V`;

    return {
      reading: {
        mode: meter.mode,
        value: vAc,
        unit: 'V',
        displayText,
        isOverLimit: overLimit,
        isGhostVoltageWarning,
        continuityBeep: false,
        fuseBlown: meter.fuseBlown,
        redNode: meter.redNode,
        blackNode: meter.blackNode,
        clampedWireId: null,
        note: isGhostVoltageWarning
          ? 'Possible stray capacitive ghost voltage — switch to LoZ (3 kΩ) to verify!'
          : overLimit
            ? 'Manual range exceeded (200V) — switch dial to 600V~'
            : touchingCap && vAc > 280
              ? 'Normal resonant voltage boost across running capacitor!'
              : undefined
      },
      fuseJustBlew: false,
      blackBoxEvent: null
    };
  }

  // 2. Resistance / Continuity Modes (checks live voltage first -> fuse blow!)
  if (
    meter.mode === 'OHMS_AUTO' ||
    meter.mode === 'OHMS_200' ||
    meter.mode === 'OHMS_20K' ||
    meter.mode === 'CONT'
  ) {
    if (meter.fuseBlown) {
      return {
        reading: {
          ...emptyReading(meter),
          unit: 'Ω',
          displayText: 'FUSE',
          isOverLimit: true,
          note: 'Internal ceramic fuse is blown! Replace fuse to restore Ω/Continuity.'
        },
        fuseJustBlew: false,
        blackBoxEvent: null
      };
    }

    // Measure live voltage before injecting 1 mA DC test current
    const liveCheck = solveCondenserElectrical({
      ...params,
      probe: { nodeA: meter.redNode, nodeB: meter.blackNode, resistanceOhm: 10_000_000 }
    });
    const vLive = cAbs(getNodeDiff(liveCheck.acSolution, meter.redNode, meter.blackNode));

    if (vLive > 15) {
      const event: BlackBoxEvent = {
        id: `bb-fuse-${Date.now()}`,
        kind: 'meter_fuse_blown',
        title: 'LIVE OHMS — METER FUSE RUPTURED',
        timestampMs: Date.now(),
        chainSteps: [
          `Meter was left in ${meter.mode} mode (low-impedance resistance/continuity bridge).`,
          `Probes touched energized terminals (${meter.redNode} ↔ ${meter.blackNode}) at ${vLive.toFixed(1)} VAC.`,
          'Fault surge current exceeded the DMM HRC ceramic fuse rating and ruptured the fuse link.',
          'Always verify absence of voltage (NFPA 70E Live-Dead-Live) before switching to Ω or µF!'
        ],
        citation: 'NFPA 70E 2024 Art. 120.6 — Absence of Voltage Verification',
        penaltyUsd: 25
      };
      return {
        reading: {
          ...emptyReading(meter),
          fuseBlown: true,
          unit: 'Ω',
          displayText: 'POP! FUSE',
          isOverLimit: true,
          note: `Measured Ω on live ${vLive.toFixed(1)} VAC circuit! Fuse ruptured.`
        },
        fuseJustBlew: true,
        blackBoxEvent: event
      };
    }

    const rRaw = measureDeadResistanceOhm(params, liveCheck.contactorClosed, meter.redNode, meter.blackNode);
    const rTotal = rRaw + meter.leadResistanceOhm;

    if (rTotal > 40e6) {
      return {
        reading: {
          mode: meter.mode,
          value: null,
          unit: 'Ω',
          displayText: 'OL',
          isOverLimit: true,
          isGhostVoltageWarning: false,
          continuityBeep: false,
          fuseBlown: false,
          redNode: meter.redNode,
          blackNode: meter.blackNode,
          clampedWireId: null,
          note: 'Open loop (> 40 MΩ)'
        },
        fuseJustBlew: false,
        blackBoxEvent: null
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
      unit = 'Ω';
      displayText = `${rTotal.toFixed(2)} Ω`;
    }

    return {
      reading: {
        mode: meter.mode,
        value: rTotal,
        unit,
        displayText,
        isOverLimit: overManual,
        isGhostVoltageWarning: false,
        continuityBeep: meter.mode === 'CONT' && rTotal <= 30,
        fuseBlown: false,
        redNode: meter.redNode,
        blackNode: meter.blackNode,
        clampedWireId: null,
        note: overManual
          ? 'Manual range exceeded — turn dial higher!'
          : rTotal <= 30
            ? 'Continuity confirmed (subtract 0.2 Ω lead resistance)'
            : undefined
      },
      fuseJustBlew: false,
      blackBoxEvent: null
    };
  }

  // 3. Capacitance (µF) Mode
  if (meter.mode === 'CAP_UF') {
    const liveCheck = solveCondenserElectrical({
      ...params,
      probe: { nodeA: meter.redNode, nodeB: meter.blackNode, resistanceOhm: 10_000_000 }
    });
    const vLive = cAbs(getNodeDiff(liveCheck.acSolution, meter.redNode, meter.blackNode));

    if (vLive > 15) {
      return {
        reading: {
          ...emptyReading(meter),
          unit: 'µF',
          displayText: 'ERR LIVE',
          isOverLimit: true,
          note: `Energized circuit (${vLive.toFixed(1)} VAC)! Pull disconnect and discharge cap before testing µF.`
        },
        fuseJustBlew: false,
        blackBoxEvent: {
          id: `bb-caplive-${Date.now()}`,
          kind: 'meter_fuse_blown',
          title: 'CAPACITANCE TEST ON LIVE CIRCUIT',
          timestampMs: Date.now(),
          chainSteps: [
            'Attempted µF test while line power remained energized.',
            `Detected ${vLive.toFixed(1)} VAC across ${meter.redNode} ↔ ${meter.blackNode}.`,
            'Pull the 60A disconnect, perform Live-Dead-Live, and isolate at least one capacitor terminal.'
          ],
          citation: 'NFPA 70E 2024 Art. 120.6',
          penaltyUsd: 25
        }
      };
    }

    const { uf, skewedByParallelLoad } = measureDeadCapacitanceUf(
      params,
      liveCheck.contactorClosed,
      meter.redNode,
      meter.blackNode
    );

    const touchingCap =
      (meter.redNode === 'CAP_HERM' || meter.redNode === 'CAP_FAN' || meter.redNode === 'CAP_C') &&
      (meter.blackNode === 'CAP_HERM' || meter.blackNode === 'CAP_FAN' || meter.blackNode === 'CAP_C');

    return {
      reading: {
        mode: meter.mode,
        value: uf,
        unit: 'µF',
        displayText: `${uf.toFixed(1)} µF`,
        isOverLimit: false,
        isGhostVoltageWarning: false,
        continuityBeep: false,
        fuseBlown: meter.fuseBlown,
        redNode: meter.redNode,
        blackNode: meter.blackNode,
        clampedWireId: null,
        note: skewedByParallelLoad && touchingCap
          ? 'Parallel motor winding connected! Disconnect wire from HERM/FAN for true isolated reading.'
          : meter.capStoredVolts > 10 && touchingCap
            ? 'Warning: capacitor holds residual charge — discharge first!'
            : undefined
      },
      fuseJustBlew: false,
      blackBoxEvent: null
    };
  }

  return { reading: emptyReading(meter), fuseJustBlew: false, blackBoxEvent: null };
}
