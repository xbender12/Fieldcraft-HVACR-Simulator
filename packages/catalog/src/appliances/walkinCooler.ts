import { ApplianceDef, WALKIN_COOLER_APPLIANCE_ID } from '@hvac/schema';

export const WALKIN_COOLER_DEF: ApplianceDef = {
  id: WALKIN_COOLER_APPLIANCE_ID,
  displayName: 'Commercial Medium-Temp Walk-In Cooler (34–38°F)',
  oemModel: 'Heatcraft ADT090 / Remote Air-Cooled Condensing Unit',
  category: 'commercial_refrigeration',
  releaseWave: 2,
  glbAssetUrl: '/models/walkin/walkin_box.glb',
  ambientRangeF: [40, 115],
  nameplate: {
    volts: '208/230V',
    phase: '1-PH',
    hz: 60,
    rlaAmps: 11.4,
    lraAmps: 56.0,
    fanFlaAmps: 1.4,
    mcaAmps: 16.5,
    mopBreakerAmps: 25,
    factoryChargeOz: 128,
    designPressureHighPsi: 425,
    designPressureLowPsi: 180,
    serialNumber: 'WIC-ADT090-2026'
  },
  electricalSupply: {
    phases: 1,
    nominalVac: 240,
    frequencyHz: 60,
    mcaAmps: 16.5,
    mopBreakerAmps: 25
  },
  refrigerantCircuit: {
    refrigerant: 'R-404A',
    safetyClass: 'A1',
    factoryChargeLbs: 8.0,
    epaCategory: 'commercial_refrig',
    meteringDevice: 'txv_ext',
    hasRdsMitigation: false,
    targetSuperheatF: [6, 10],
    targetSubcoolingF: [8, 12]
  },
  cameraPresets: {
    exterior: [2.85, 2.15, 4.1, 0.0, 1.35, 0.0],
    bag: [0.95, 0.85, 2.85, 0.72, 0.14, 1.65],
    evaporator: [-0.15, 1.72, 0.85, -0.15, 2.18, -0.72],
    controls: [1.05, 1.56, 2.32, 0.68, 1.56, 1.15],
    condenser: [1.45, 3.35, 1.25, 0.10, 2.85, -0.25],
    electrical: [0.78, 3.02, 0.88, 0.36, 2.94, 0.12],
    gauges: [1.45, 2.92, 0.72, 0.56, 2.66, -0.12],
    meter: [0.95, 3.06, 0.88, 0.72, 2.96, 0.22]
  },
  parts: [
    {
      id: 'walkin_evap_unit',
      displayName: 'Heatcraft ADT090 Evaporator Unit Cooler',
      partClass: 'panel',
      gltfSocketName: 'SOCK_PART_EVAP',
      blockedByPartIds: [],
      requiredFasteners: [
        { socketName: 'SOCK_SCREW_WIC_EVAP_1', headType: 'hex_5_16', torqueInLb: 14 },
        { socketName: 'SOCK_SCREW_WIC_EVAP_2', headType: 'hex_5_16', torqueInLb: 14 }
      ],
      terminals: [
        { pinId: 'L1', socketName: 'SOCK_TERM_EVAP_L1', electricalNodeId: 'EFAN_1', safeVoltageLimitV: 240 },
        { pinId: 'N', socketName: 'SOCK_TERM_EVAP_N', electricalNodeId: 'EFAN_2', safeVoltageLimitV: 240 },
        { pinId: 'FAN', socketName: 'SOCK_TERM_EVAP_FAN', electricalNodeId: 'EFAN_1', safeVoltageLimitV: 240 },
        { pinId: 'SOL', socketName: 'SOCK_TERM_EVAP_SOL', electricalNodeId: 'SOL_1', safeVoltageLimitV: 240 }
      ],
      electricalModel: { type: 'switch', nominalParams: {} },
      replaceable: false,
      wholesaleCostUsd: 0,
      animationClips: []
    },
    {
      id: 'evap_fan_motor',
      displayName: 'Evaporator Fan Motor & 5-Blade Prop',
      partClass: 'motor_psc',
      gltfSocketName: 'SOCK_PART_EVAP_FAN_1',
      blockedByPartIds: ['walkin_evap_unit'],
      requiredFasteners: [],
      terminals: [
        { pinId: 'EFAN_1', socketName: 'SOCK_TERM_EVAP_FAN', electricalNodeId: 'EFAN_1', safeVoltageLimitV: 240 },
        { pinId: 'EFAN_2', socketName: 'SOCK_TERM_EVAP_N', electricalNodeId: 'EFAN_2', safeVoltageLimitV: 240 }
      ],
      electricalModel: { type: 'motor_1p', nominalParams: { rOhm: 140 } },
      replaceable: true,
      wholesaleCostUsd: 118,
      animationClips: []
    },
    {
      id: 'txv_valve',
      displayName: 'Sporlan Thermostatic Expansion Valve (TXV)',
      partClass: 'txv',
      gltfSocketName: 'SOCK_PART_TXV',
      blockedByPartIds: [],
      requiredFasteners: [],
      terminals: [],
      electricalModel: { type: 'switch', nominalParams: {} },
      replaceable: true,
      wholesaleCostUsd: 142,
      animationClips: []
    },
    {
      id: 'solenoid_valve',
      displayName: 'Liquid-Line Solenoid Valve & Coil',
      partClass: 'hot_gas_valve',
      gltfSocketName: 'SOCK_PART_SOLENOID',
      blockedByPartIds: [],
      requiredFasteners: [],
      terminals: [
        { pinId: 'SOL_1', socketName: 'SOCK_TERM_EVAP_SOL', electricalNodeId: 'SOL_1', safeVoltageLimitV: 240 },
        { pinId: 'SOL_2', socketName: 'SOCK_TERM_EVAP_N', electricalNodeId: 'SOL_2', safeVoltageLimitV: 240 }
      ],
      electricalModel: { type: 'inductor_coil', nominalParams: { rOhm: 280 } },
      replaceable: true,
      wholesaleCostUsd: 96,
      animationClips: []
    },
    {
      id: 'room_thermostat',
      displayName: 'Cooler Room Temperature Control',
      partClass: 'pressure_switch',
      gltfSocketName: 'SOCK_PART_ROOM_TSTAT',
      blockedByPartIds: [],
      requiredFasteners: [],
      terminals: [
        { pinId: 'TSTAT_1', socketName: 'SOCK_PART_ROOM_TSTAT', electricalNodeId: 'TSTAT_1', safeVoltageLimitV: 240 },
        { pinId: 'TSTAT_2', socketName: 'SOCK_PART_ROOM_TSTAT', electricalNodeId: 'TSTAT_2', safeVoltageLimitV: 240 }
      ],
      electricalModel: { type: 'switch', nominalParams: {} },
      replaceable: true,
      wholesaleCostUsd: 88,
      animationClips: []
    },
    {
      id: 'defrost_timer',
      displayName: 'Paragon 8145 Mechanical Defrost Time Clock',
      partClass: 'defrost_timer',
      gltfSocketName: 'SOCK_PART_DEFROST_TIMER',
      blockedByPartIds: [],
      requiredFasteners: [],
      terminals: [
        { pinId: '1', socketName: 'SOCK_TERM_TIMER_1', electricalNodeId: 'TIMER_1', safeVoltageLimitV: 240 },
        { pinId: '2', socketName: 'SOCK_TERM_TIMER_2', electricalNodeId: 'TIMER_2', safeVoltageLimitV: 240 },
        { pinId: 'N', socketName: 'SOCK_TERM_TIMER_N', electricalNodeId: 'TIMER_N', safeVoltageLimitV: 240 },
        { pinId: '4', socketName: 'SOCK_TERM_TIMER_4', electricalNodeId: 'TIMER_4', safeVoltageLimitV: 240 },
        { pinId: '3', socketName: 'SOCK_TERM_TIMER_3', electricalNodeId: 'TIMER_3', safeVoltageLimitV: 240 },
        { pinId: 'X', socketName: 'SOCK_TERM_TIMER_X', electricalNodeId: 'TIMER_X', safeVoltageLimitV: 240 }
      ],
      electricalModel: { type: 'switch', nominalParams: {} },
      replaceable: true,
      wholesaleCostUsd: 132,
      animationClips: []
    },
    {
      id: 'walkin_compressor',
      displayName: 'Commercial Scroll / Hermetic Compressor',
      partClass: 'compressor_1p',
      gltfSocketName: 'SOCK_PART_COMPRESSOR',
      blockedByPartIds: [],
      requiredFasteners: [],
      terminals: [
        { pinId: 'C', socketName: 'SOCK_TERM_COMP_C', electricalNodeId: 'COMP_C', safeVoltageLimitV: 240 },
        { pinId: 'S', socketName: 'SOCK_TERM_COMP_S', electricalNodeId: 'COMP_S', safeVoltageLimitV: 440 },
        { pinId: 'R', socketName: 'SOCK_TERM_COMP_R', electricalNodeId: 'COMP_R', safeVoltageLimitV: 240 }
      ],
      electricalModel: { type: 'motor_1p', nominalParams: { rCR: 1.4, rCS: 2.6 } },
      replaceable: true,
      wholesaleCostUsd: 685,
      animationClips: []
    },
    {
      id: 'condenser_fan_motor',
      displayName: 'Outdoor Condenser PSC Fan Motor & Blade',
      partClass: 'motor_psc',
      gltfSocketName: 'SOCK_PART_COND_FAN',
      blockedByPartIds: [],
      requiredFasteners: [],
      terminals: [
        { pinId: 'CFAN_1', socketName: 'SOCK_PART_COND_FAN', electricalNodeId: 'CFAN_1', safeVoltageLimitV: 240 },
        { pinId: 'CFAN_2', socketName: 'SOCK_PART_COND_FAN', electricalNodeId: 'CFAN_2', safeVoltageLimitV: 240 }
      ],
      electricalModel: { type: 'motor_1p', nominalParams: { rOhm: 88 } },
      replaceable: true,
      wholesaleCostUsd: 148,
      animationClips: []
    },
    {
      id: 'walkin_contactor',
      displayName: 'Commercial 3-Pole Definite Purpose Contactor',
      partClass: 'contactor_3p',
      gltfSocketName: 'SOCK_PART_CONTACTOR',
      blockedByPartIds: [],
      requiredFasteners: [],
      terminals: [
        { pinId: 'L1', socketName: 'SOCK_TERM_CON_L1', electricalNodeId: 'CON_L1', safeVoltageLimitV: 240 },
        { pinId: 'L2', socketName: 'SOCK_TERM_CON_L2', electricalNodeId: 'CON_L2', safeVoltageLimitV: 240 },
        { pinId: 'T1', socketName: 'SOCK_TERM_CON_T1', electricalNodeId: 'CON_T1', safeVoltageLimitV: 240 },
        { pinId: 'T2', socketName: 'SOCK_TERM_CON_T2', electricalNodeId: 'CON_T2', safeVoltageLimitV: 240 },
        { pinId: 'COIL_A', socketName: 'SOCK_TERM_CON_COIL_A', electricalNodeId: 'CON_COIL_A', safeVoltageLimitV: 240 },
        { pinId: 'COIL_B', socketName: 'SOCK_TERM_CON_COIL_B', electricalNodeId: 'CON_COIL_B', safeVoltageLimitV: 240 }
      ],
      electricalModel: { type: 'inductor_coil', nominalParams: { rOhm: 125 } },
      replaceable: true,
      wholesaleCostUsd: 46,
      animationClips: []
    },
    {
      id: 'walkin_start_kit',
      displayName: 'Start Cap / Run Cap & Potential Relay Kit',
      partClass: 'capacitor_start',
      gltfSocketName: 'SOCK_PART_START_KIT',
      blockedByPartIds: [],
      requiredFasteners: [],
      terminals: [
        { pinId: 'SC1', socketName: 'SOCK_PART_START_KIT', electricalNodeId: 'START_CAP_1', safeVoltageLimitV: 440 },
        { pinId: 'SC2', socketName: 'SOCK_PART_START_KIT', electricalNodeId: 'START_CAP_2', safeVoltageLimitV: 440 }
      ],
      electricalModel: { type: 'capacitor', nominalParams: { runUf: 25 } },
      replaceable: true,
      wholesaleCostUsd: 78,
      animationClips: []
    },
    {
      id: 'dual_pressure_control',
      displayName: 'Johnson P70 Dual LP/HP Pressure Control',
      partClass: 'pressure_switch',
      gltfSocketName: 'SOCK_PART_DUAL_PRESSURE',
      blockedByPartIds: [],
      requiredFasteners: [],
      terminals: [
        { pinId: 'HPC_IN', socketName: 'SOCK_PART_DUAL_PRESSURE', electricalNodeId: 'HPC_IN', safeVoltageLimitV: 240 },
        { pinId: 'HPC_OUT', socketName: 'SOCK_PART_DUAL_PRESSURE', electricalNodeId: 'HPC_OUT', safeVoltageLimitV: 240 },
        { pinId: 'LPC_IN', socketName: 'SOCK_PART_DUAL_PRESSURE', electricalNodeId: 'LPC_IN', safeVoltageLimitV: 240 },
        { pinId: 'LPC_OUT', socketName: 'SOCK_PART_DUAL_PRESSURE', electricalNodeId: 'LPC_OUT', safeVoltageLimitV: 240 }
      ],
      servicePorts: [
        { portId: 'suction', socketName: 'SOCK_PORT_SUC_SAE14', thread: 'SAE_1_4_RH', hasRemovableCore: true },
        { portId: 'liquid', socketName: 'SOCK_PORT_LIQ_SAE14', thread: 'SAE_1_4_RH', hasRemovableCore: true }
      ],
      electricalModel: { type: 'switch', nominalParams: {} },
      replaceable: true,
      wholesaleCostUsd: 158,
      animationClips: []
    }
  ],
  wires: [
    {
      id: 'WIRE_L1',
      fromPartId: 'walkin_contactor',
      fromPinId: 'L1',
      toPartId: 'walkin_contactor',
      toPinId: 'T1',
      awg: 12,
      color: 'BK',
      ferruleLabel: 'L1',
      isFieldWiring: true,
      verletControlPoints: [[0.33, 2.98, 0.08], [0.33, 2.92, 0.08]]
    },
    {
      id: 'WIRE_COMP',
      fromPartId: 'walkin_contactor',
      fromPinId: 'T1',
      toPartId: 'walkin_compressor',
      toPinId: 'C',
      awg: 12,
      color: 'BK',
      ferruleLabel: 'COMP',
      isFieldWiring: false,
      verletControlPoints: [[0.33, 2.92, 0.08], [0.24, 2.65, -0.30]]
    },
    {
      id: 'WIRE_CFAN',
      fromPartId: 'walkin_contactor',
      fromPinId: 'T1',
      toPartId: 'condenser_fan_motor',
      toPinId: 'CFAN_1',
      awg: 16,
      color: 'BR',
      ferruleLabel: 'CFAN',
      isFieldWiring: false,
      verletControlPoints: [[0.33, 2.92, 0.08], [-0.22, 2.88, -0.25]]
    },
    {
      id: 'WIRE_EFAN',
      fromPartId: 'defrost_timer',
      fromPinId: '1',
      toPartId: 'evap_fan_motor',
      toPinId: 'EFAN_1',
      awg: 16,
      color: 'RD',
      ferruleLabel: 'EFAN',
      isFieldWiring: false,
      verletControlPoints: [[0.86, 1.56, 1.21], [0.38, 2.18, -0.72]]
    },
    {
      id: 'WIRE_SOL',
      fromPartId: 'room_thermostat',
      fromPinId: 'TSTAT_2',
      toPartId: 'solenoid_valve',
      toPinId: 'SOL_1',
      awg: 18,
      color: 'BL',
      ferruleLabel: 'SOL',
      isFieldWiring: false,
      verletControlPoints: [[0.45, 1.56, 1.10], [-0.80, 2.14, -0.70]]
    }
  ],
  schematicRungs: [
    {
      rungNumber: 1,
      voltageDomain: 'LINE_240V',
      leftRailNodeId: 'DISC_L1',
      rightRailNodeId: 'DISC_L2',
      elements: [
        { partId: 'dual_pressure_control', symbolType: 'PRESSURE_SW', inNodeId: 'HPC_IN', outNodeId: 'LPC_OUT', label: 'HPC / LPC' },
        { partId: 'walkin_contactor', symbolType: 'COIL', inNodeId: 'CON_COIL_A', outNodeId: 'CON_COIL_B', label: 'CC1 Coil' }
      ]
    },
    {
      rungNumber: 2,
      voltageDomain: 'LINE_240V',
      leftRailNodeId: 'CON_T1',
      rightRailNodeId: 'CON_T2',
      elements: [
        { partId: 'walkin_compressor', symbolType: 'MOTOR', inNodeId: 'COMP_C', outNodeId: 'COMP_R', label: 'Compressor' },
        { partId: 'condenser_fan_motor', symbolType: 'MOTOR', inNodeId: 'CFAN_1', outNodeId: 'CFAN_2', label: 'Cond Fan' }
      ]
    },
    {
      rungNumber: 3,
      voltageDomain: 'LINE_240V',
      leftRailNodeId: 'TIMER_1',
      rightRailNodeId: 'CON_L2',
      elements: [
        { partId: 'defrost_timer', symbolType: 'NO_CONTACT', inNodeId: 'TIMER_1', outNodeId: 'TIMER_4', label: 'Timer 1-4' },
        { partId: 'room_thermostat', symbolType: 'THERMOSTAT', inNodeId: 'TSTAT_1', outNodeId: 'TSTAT_2', label: 'Room Stat' },
        { partId: 'solenoid_valve', symbolType: 'COIL', inNodeId: 'SOL_1', outNodeId: 'SOL_2', label: 'LLSV Coil' }
      ]
    },
    {
      rungNumber: 4,
      voltageDomain: 'LINE_240V',
      leftRailNodeId: 'CON_L1',
      rightRailNodeId: 'CON_L2',
      elements: [
        { partId: 'evap_fan_motor', symbolType: 'MOTOR', inNodeId: 'EFAN_1', outNodeId: 'EFAN_2', label: 'Evap Fans' }
      ]
    }
  ]
};
