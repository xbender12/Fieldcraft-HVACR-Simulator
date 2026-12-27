import { ApplianceDef } from '@hvac/schema';

/**
 * Carrier Comfort 24SCA536 3-Ton Split AC Condensing Unit (R-454B A2L, UL 60335-2-40)
 * Real-world OEM dimensions: 790 × 790 × 730 mm (31.1" × 31.1" × 28.7").
 * Socket naming strictly matches Blueprint Section 4 (SOCK_SCREW_*, SOCK_TERM_*, SOCK_PORT_*, SOCK_CLAMP_*, SOCK_PART_*).
 */
export const CARRIER_24SCA536_DEF: ApplianceDef = {
  id: 'carrier_24sca536_3ton',
  displayName: 'Carrier 24SCA536 3-Ton Split AC',
  oemModel: '24SCA536W003',
  category: 'comfort_hvac',
  releaseWave: 1,
  glbAssetUrl: '/models/carrier_24sca536.glb', // Procedural millimeter-accurate generator
  ambientRangeF: [55, 115],
  nameplate: {
    volts: '208/230V',
    phase: '1-PH',
    hz: 60,
    rlaAmps: 14.6,
    lraAmps: 79.0,
    fanFlaAmps: 1.2,
    mcaAmps: 19.5,
    mopBreakerAmps: 30,
    factoryChargeOz: 104,
    designPressureHighPsi: 650,
    designPressureLowPsi: 300,
    serialNumber: '3826E14892'
  },
  electricalSupply: {
    phases: 1,
    nominalVac: 240,
    frequencyHz: 60,
    mcaAmps: 19.5,
    mopBreakerAmps: 30
  },
  refrigerantCircuit: {
    refrigerant: 'R-454B',
    safetyClass: 'A2L',
    factoryChargeLbs: 6.5,
    epaCategory: 'exempt_res_lc',
    meteringDevice: 'txv_ext',
    hasRdsMitigation: true,
    targetSuperheatF: [10, 14],
    targetSubcoolingF: [9, 13]
  },
  parts: [
    {
      id: 'disconnect_60a',
      displayName: '60A Non-Fused Pull-Out Disconnect',
      partClass: 'disconnect',
      gltfSocketName: 'SOCK_PART_DISCONNECT',
      blockedByPartIds: [],
      requiredFasteners: [],
      terminals: [
        { pinId: 'LINE_L1', socketName: 'SOCK_TERM_DISC_LINE_L1', electricalNodeId: 'DISC_LINE_L1', safeVoltageLimitV: 250 },
        { pinId: 'LINE_L2', socketName: 'SOCK_TERM_DISC_LINE_L2', electricalNodeId: 'DISC_LINE_L2', safeVoltageLimitV: 250 },
        { pinId: 'LOAD_L1', socketName: 'SOCK_TERM_DISC_LOAD_L1', electricalNodeId: 'L1', safeVoltageLimitV: 250 },
        { pinId: 'LOAD_L2', socketName: 'SOCK_TERM_DISC_LOAD_L2', electricalNodeId: 'L2', safeVoltageLimitV: 250 },
        { pinId: 'GND', socketName: 'SOCK_TERM_DISC_GND', electricalNodeId: 'GND', safeVoltageLimitV: 0 }
      ],
      electricalModel: { type: 'switch', nominalParams: { closedOhm: 0.005 } },
      replaceable: false,
      wholesaleCostUsd: 18,
      animationClips: [
        { id: 'pull_out', driver: 'procedural_tween', durationMs: 320, triggerCondition: 'disconnectClosed == false', audioSynthCue: 'disconnect_pull' }
      ]
    },
    {
      id: 'panel_elec',
      displayName: 'Louvered Electrical Access Cover',
      partClass: 'panel',
      gltfSocketName: 'SOCK_PART_PANEL_ELEC',
      blockedByPartIds: [],
      requiredFasteners: [
        { socketName: 'SOCK_SCREW_PANEL_ELEC_1', headType: 'hex_5_16', torqueInLb: 15 },
        { socketName: 'SOCK_SCREW_PANEL_ELEC_2', headType: 'hex_5_16', torqueInLb: 15 },
        { socketName: 'SOCK_SCREW_PANEL_ELEC_3', headType: 'hex_5_16', torqueInLb: 15 },
        { socketName: 'SOCK_SCREW_PANEL_ELEC_4', headType: 'hex_5_16', torqueInLb: 15 }
      ],
      terminals: [],
      electricalModel: { type: 'resistor', nominalParams: {} },
      replaceable: false,
      wholesaleCostUsd: 35,
      animationClips: [
        { id: 'lift_lean', driver: 'procedural_tween', durationMs: 750, triggerCondition: 'elecPanelRemoved == true', audioSynthCue: 'panel_slide' }
      ]
    },
    {
      id: 'panel_top_grille',
      displayName: 'Top Fan Grille & Shroud',
      partClass: 'panel',
      gltfSocketName: 'SOCK_PART_PANEL_TOP',
      blockedByPartIds: [],
      requiredFasteners: [
        { socketName: 'SOCK_SCREW_TOP_1', headType: 'hex_1_4', torqueInLb: 12 },
        { socketName: 'SOCK_SCREW_TOP_2', headType: 'hex_1_4', torqueInLb: 12 },
        { socketName: 'SOCK_SCREW_TOP_3', headType: 'hex_1_4', torqueInLb: 12 },
        { socketName: 'SOCK_SCREW_TOP_4', headType: 'hex_1_4', torqueInLb: 12 }
      ],
      terminals: [],
      electricalModel: { type: 'resistor', nominalParams: {} },
      replaceable: false,
      wholesaleCostUsd: 48,
      animationClips: []
    },
    {
      id: 'contactor_c25',
      displayName: 'Eaton C25CNB130T 1P+Shunt 30A Contactor',
      partClass: 'contactor_1p',
      gltfSocketName: 'SOCK_PART_CON1',
      blockedByPartIds: ['panel_elec'],
      requiredFasteners: [],
      terminals: [
        { pinId: 'L1', socketName: 'SOCK_TERM_CON1_L1', electricalNodeId: 'L1', safeVoltageLimitV: 250 },
        { pinId: 'L2', socketName: 'SOCK_TERM_CON1_L2', electricalNodeId: 'L2', safeVoltageLimitV: 250 },
        { pinId: 'T1', socketName: 'SOCK_TERM_CON1_T1', electricalNodeId: 'T1', safeVoltageLimitV: 250 },
        { pinId: 'T2', socketName: 'SOCK_TERM_CON1_T2', electricalNodeId: 'T2', safeVoltageLimitV: 250 },
        { pinId: 'COIL_A', socketName: 'SOCK_TERM_CON1_COIL_A', electricalNodeId: 'COIL_A', safeVoltageLimitV: 30 },
        { pinId: 'COIL_B', socketName: 'SOCK_TERM_CON1_COIL_B', electricalNodeId: 'SEC_C', safeVoltageLimitV: 30 }
      ],
      electricalModel: { type: 'inductor_coil', nominalParams: { coilOhm: 14.5, contactOhm: 0.02 } },
      replaceable: true,
      wholesaleCostUsd: 22,
      animationClips: [
        { id: 'pull_in', driver: 'procedural_tween', durationMs: 18, triggerCondition: 'coilVolts >= 18', audioSynthCue: 'contactor_clunk', hapticPatternMs: [12] }
      ]
    },
    {
      id: 'cap_dual_45_5',
      displayName: '45/5 µF 440V Round Dual-Run Capacitor',
      partClass: 'capacitor_dual',
      gltfSocketName: 'SOCK_PART_CAP1',
      blockedByPartIds: ['panel_elec'],
      requiredFasteners: [],
      terminals: [
        { pinId: 'C', socketName: 'SOCK_TERM_CAP1_C', electricalNodeId: 'CAP_C', safeVoltageLimitV: 440 },
        { pinId: 'HERM', socketName: 'SOCK_TERM_CAP1_HERM', electricalNodeId: 'CAP_HERM', safeVoltageLimitV: 440 },
        { pinId: 'FAN', socketName: 'SOCK_TERM_CAP1_FAN', electricalNodeId: 'CAP_FAN', safeVoltageLimitV: 440 }
      ],
      electricalModel: { type: 'capacitor', nominalParams: { cHermUf: 45, cFanUf: 5, ratedVac: 440 } },
      replaceable: true,
      wholesaleCostUsd: 18,
      animationClips: [
        { id: 'cap_bulge', driver: 'gltf_morph', durationMs: 600, triggerCondition: 'capBulgeFactor > 0' }
      ]
    },
    {
      id: 'fuse_3a_atc',
      displayName: '3A Purple ATC Control Fuse',
      partClass: 'fuse_atc',
      gltfSocketName: 'SOCK_PART_FUSE1',
      blockedByPartIds: ['panel_elec'],
      requiredFasteners: [],
      terminals: [
        { pinId: 'IN', socketName: 'SOCK_TERM_FUSE_IN', electricalNodeId: 'SEC_R', safeVoltageLimitV: 30 },
        { pinId: 'OUT', socketName: 'SOCK_TERM_FUSE_OUT', electricalNodeId: 'SEC_FUSE_OUT', safeVoltageLimitV: 30 }
      ],
      electricalModel: { type: 'switch', nominalParams: { ratingAmps: 3 } },
      replaceable: true,
      wholesaleCostUsd: 2,
      animationClips: []
    },
    {
      id: 'tstat_block',
      displayName: '24V Control Strip (R / Y / C / Ghost)',
      partClass: 'panel',
      gltfSocketName: 'SOCK_PART_TSTAT_STRIP',
      blockedByPartIds: ['panel_elec'],
      requiredFasteners: [],
      terminals: [
        { pinId: 'R', socketName: 'SOCK_TERM_TSTAT_R', electricalNodeId: 'SEC_FUSE_OUT', safeVoltageLimitV: 30 },
        { pinId: 'Y', socketName: 'SOCK_TERM_TSTAT_Y', electricalNodeId: 'TSTAT_Y', safeVoltageLimitV: 30 },
        { pinId: 'C', socketName: 'SOCK_TERM_TSTAT_C', electricalNodeId: 'SEC_C', safeVoltageLimitV: 30 },
        { pinId: 'GHOST', socketName: 'SOCK_TERM_GHOST_FLOAT', electricalNodeId: 'GHOST_FLOAT', safeVoltageLimitV: 130 }
      ],
      electricalModel: { type: 'resistor', nominalParams: {} },
      replaceable: false,
      wholesaleCostUsd: 8,
      animationClips: []
    },
    {
      id: 'hps_switch',
      displayName: 'High-Pressure Safety Switch (610 PSI)',
      partClass: 'pressure_switch',
      gltfSocketName: 'SOCK_PART_HPS',
      blockedByPartIds: [],
      requiredFasteners: [],
      terminals: [
        { pinId: 'IN', socketName: 'SOCK_TERM_HPS_IN', electricalNodeId: 'TSTAT_Y', safeVoltageLimitV: 30 },
        { pinId: 'OUT', socketName: 'SOCK_TERM_HPS_OUT', electricalNodeId: 'HPS_OUT', safeVoltageLimitV: 30 }
      ],
      electricalModel: { type: 'switch', nominalParams: { cutOutPsi: 610, cutInPsi: 420 } },
      replaceable: true,
      wholesaleCostUsd: 24,
      animationClips: []
    },
    {
      id: 'lps_switch',
      displayName: 'Low-Pressure Safety Switch (48 PSI)',
      partClass: 'pressure_switch',
      gltfSocketName: 'SOCK_PART_LPS',
      blockedByPartIds: [],
      requiredFasteners: [],
      terminals: [
        { pinId: 'IN', socketName: 'SOCK_TERM_LPS_IN', electricalNodeId: 'HPS_OUT', safeVoltageLimitV: 30 },
        { pinId: 'OUT', socketName: 'SOCK_TERM_LPS_OUT', electricalNodeId: 'LPS_OUT', safeVoltageLimitV: 30 }
      ],
      electricalModel: { type: 'switch', nominalParams: { cutOutPsi: 48, cutInPsi: 95 } },
      replaceable: true,
      wholesaleCostUsd: 24,
      animationClips: []
    },
    {
      id: 'comp_zp36',
      displayName: 'Copeland ZP36K5E-PFV Scroll Compressor',
      partClass: 'compressor_1p',
      gltfSocketName: 'SOCK_PART_COMP1',
      blockedByPartIds: ['panel_top_grille'],
      requiredFasteners: [],
      terminals: [
        { pinId: 'C', socketName: 'SOCK_TERM_COMP1_C', electricalNodeId: 'COMP_C', safeVoltageLimitV: 250 },
        { pinId: 'S', socketName: 'SOCK_TERM_COMP1_S', electricalNodeId: 'COMP_S', safeVoltageLimitV: 400 },
        { pinId: 'R', socketName: 'SOCK_TERM_COMP1_R', electricalNodeId: 'COMP_R', safeVoltageLimitV: 250 }
      ],
      electricalModel: { type: 'motor_1p', nominalParams: { rCR: 1.1, rCS: 1.9, rSR: 3.0, rla: 14.6, lra: 79 } },
      replaceable: false,
      wholesaleCostUsd: 890,
      animationClips: [
        { id: 'comp_rock', driver: 'procedural_tween', durationMs: 100, triggerCondition: 'compRunning == true', audioSynthCue: 'comp_hum' }
      ]
    },
    {
      id: 'fan_psc',
      displayName: 'PSC Condenser Fan Motor (1/5 HP)',
      partClass: 'motor_psc',
      gltfSocketName: 'SOCK_PART_FAN1',
      blockedByPartIds: ['panel_top_grille'],
      requiredFasteners: [],
      terminals: [
        { pinId: 'C', socketName: 'SOCK_TERM_FAN1_C', electricalNodeId: 'FAN_C', safeVoltageLimitV: 250 },
        { pinId: 'S', socketName: 'SOCK_TERM_FAN1_S', electricalNodeId: 'FAN_S', safeVoltageLimitV: 350 },
        { pinId: 'R', socketName: 'SOCK_TERM_FAN1_R', electricalNodeId: 'FAN_R', safeVoltageLimitV: 250 }
      ],
      electricalModel: { type: 'motor_1p', nominalParams: { fla: 1.2, rpm: 825 } },
      replaceable: true,
      wholesaleCostUsd: 115,
      animationClips: [
        { id: 'fan_spin', driver: 'procedural_spin', durationMs: 1400, triggerCondition: 'fanRunning == true' }
      ]
    },
    {
      id: 'valves_service',
      displayName: 'Forged Brass Service Valves (7/8" & 3/8")',
      partClass: 'schrader_core',
      gltfSocketName: 'SOCK_PART_VALVES',
      blockedByPartIds: [],
      requiredFasteners: [],
      terminals: [],
      servicePorts: [
        { portId: 'suction', socketName: 'SOCK_PORT_SUC_SAE14', thread: 'SAE_1_4_RH', hasRemovableCore: true },
        { portId: 'liquid', socketName: 'SOCK_PORT_LIQ_SAE14', thread: 'SAE_1_4_RH', hasRemovableCore: true }
      ],
      electricalModel: { type: 'resistor', nominalParams: {} },
      replaceable: true,
      wholesaleCostUsd: 5,
      animationClips: []
    },
    {
      id: 'filter_drier',
      displayName: 'Sporlan C-083-S Bi-Flow Filter Drier',
      partClass: 'filter_drier',
      gltfSocketName: 'SOCK_PART_DRIER',
      blockedByPartIds: [],
      requiredFasteners: [],
      terminals: [],
      electricalModel: { type: 'resistor', nominalParams: {} },
      replaceable: true,
      wholesaleCostUsd: 28,
      animationClips: []
    },
    {
      id: 'condenser_coil',
      displayName: 'Aluminum Fin Condenser Coil',
      partClass: 'condenser_coil',
      gltfSocketName: 'SOCK_PART_COIL',
      blockedByPartIds: [],
      requiredFasteners: [],
      terminals: [],
      electricalModel: { type: 'resistor', nominalParams: {} },
      replaceable: false,
      wholesaleCostUsd: 620,
      animationClips: []
    }
  ],
  wires: [
    {
      id: 'W_DISC_L1',
      fromPartId: 'disconnect_60a',
      fromPinId: 'LOAD_L1',
      toPartId: 'contactor_c25',
      toPinId: 'L1',
      awg: 10,
      color: 'BK',
      ferruleLabel: 'L1-A',
      isFieldWiring: true,
      ampClampSocket: 'SOCK_CLAMP_W_DISC_L1',
      verletControlPoints: [[-0.25, 0.35, -0.1], [-0.22, 0.42, 0.08], [0.22, 0.45, 0.34]]
    },
    {
      id: 'W_DISC_L2',
      fromPartId: 'disconnect_60a',
      fromPinId: 'LOAD_L2',
      toPartId: 'contactor_c25',
      toPinId: 'L2',
      awg: 10,
      color: 'RD',
      ferruleLabel: 'L2-A',
      isFieldWiring: true,
      ampClampSocket: 'SOCK_CLAMP_W_DISC_L2',
      verletControlPoints: [[-0.23, 0.33, -0.1], [-0.20, 0.40, 0.10], [0.25, 0.45, 0.34]]
    },
    {
      id: 'W_T1_CAPC',
      fromPartId: 'contactor_c25',
      fromPinId: 'T2',
      toPartId: 'cap_dual_45_5',
      toPinId: 'C',
      awg: 12,
      color: 'RD',
      ferruleLabel: 'CAP-C',
      isFieldWiring: false,
      verletControlPoints: [[0.26, 0.44, 0.35], [0.28, 0.47, 0.36], [0.30, 0.50, 0.34]]
    },
    {
      id: 'W_T1_COMPC',
      fromPartId: 'contactor_c25',
      fromPinId: 'T1',
      toPartId: 'comp_zp36',
      toPinId: 'C',
      awg: 10,
      color: 'BK',
      ferruleLabel: 'COMP-C',
      isFieldWiring: false,
      ampClampSocket: 'SOCK_CLAMP_COMP_C',
      verletControlPoints: [[0.23, 0.44, 0.33], [0.16, 0.36, 0.18], [0.05, 0.24, 0.08]]
    },
    {
      id: 'W_T2_COMPR',
      fromPartId: 'contactor_c25',
      fromPinId: 'T2',
      toPartId: 'comp_zp36',
      toPinId: 'R',
      awg: 10,
      color: 'RD',
      ferruleLabel: 'COMP-R',
      isFieldWiring: false,
      verletControlPoints: [[0.26, 0.44, 0.33], [0.18, 0.34, 0.16], [0.07, 0.21, 0.08]]
    },
    {
      id: 'W_HERM_COMPS',
      fromPartId: 'cap_dual_45_5',
      fromPinId: 'HERM',
      toPartId: 'comp_zp36',
      toPinId: 'S',
      awg: 12,
      color: 'YL',
      ferruleLabel: 'HERM-S',
      isFieldWiring: false,
      verletControlPoints: [[0.30, 0.51, 0.33], [0.22, 0.41, 0.20], [0.03, 0.21, 0.08]]
    },
    {
      id: 'W_CAPC_FANR',
      fromPartId: 'cap_dual_45_5',
      fromPinId: 'C',
      toPartId: 'fan_psc',
      toPinId: 'R',
      awg: 16,
      color: 'BK',
      ferruleLabel: 'FAN-R',
      isFieldWiring: false,
      verletControlPoints: [[0.30, 0.52, 0.32], [0.28, 0.62, 0.22], [0.05, 0.67, 0.05]]
    },
    {
      id: 'W_FAN_FANS',
      fromPartId: 'cap_dual_45_5',
      fromPinId: 'FAN',
      toPartId: 'fan_psc',
      toPinId: 'S',
      awg: 16,
      color: 'BR',
      ferruleLabel: 'FAN-S',
      isFieldWiring: false,
      verletControlPoints: [[0.31, 0.52, 0.31], [0.29, 0.62, 0.20], [0.03, 0.67, 0.03]]
    },
    {
      id: 'W_T1_FANC',
      fromPartId: 'contactor_c25',
      fromPinId: 'T1',
      toPartId: 'fan_psc',
      toPinId: 'C',
      awg: 16,
      color: 'BL',
      ferruleLabel: 'FAN-C',
      isFieldWiring: false,
      verletControlPoints: [[0.24, 0.45, 0.32], [0.22, 0.60, 0.18], [0.0, 0.67, 0.04]]
    },
    {
      id: 'W_Y_HPS',
      fromPartId: 'tstat_block',
      fromPinId: 'Y',
      toPartId: 'hps_switch',
      toPinId: 'IN',
      awg: 18,
      color: 'YL',
      ferruleLabel: 'Y-24V',
      isFieldWiring: true,
      strayCapacitancePf: 1200,
      verletControlPoints: [[0.22, 0.30, 0.35], [0.18, 0.26, 0.24], [0.14, 0.20, 0.14]]
    },
    {
      id: 'W_HPS_LPS',
      fromPartId: 'hps_switch',
      fromPinId: 'OUT',
      toPartId: 'lps_switch',
      toPinId: 'IN',
      awg: 18,
      color: 'OR',
      ferruleLabel: 'HPS-LPS',
      isFieldWiring: false,
      verletControlPoints: [[0.14, 0.20, 0.14], [0.10, 0.18, 0.12], [0.06, 0.16, 0.14]]
    },
    {
      id: 'W_LPS_COIL',
      fromPartId: 'lps_switch',
      fromPinId: 'OUT',
      toPartId: 'contactor_c25',
      toPinId: 'COIL_A',
      awg: 18,
      color: 'YL',
      ferruleLabel: 'CC-A',
      isFieldWiring: false,
      verletControlPoints: [[0.06, 0.16, 0.14], [0.15, 0.28, 0.28], [0.20, 0.41, 0.35]]
    },
    {
      id: 'W_COIL_C',
      fromPartId: 'contactor_c25',
      fromPinId: 'COIL_B',
      toPartId: 'tstat_block',
      toPinId: 'C',
      awg: 18,
      color: 'BR',
      ferruleLabel: 'C-24V',
      isFieldWiring: true,
      verletControlPoints: [[0.28, 0.41, 0.35], [0.29, 0.35, 0.36], [0.26, 0.30, 0.35]]
    }
  ],
  schematicRungs: [
    {
      rungNumber: 101,
      voltageDomain: 'LINE_240V',
      leftRailNodeId: 'DISC_LINE_L1',
      rightRailNodeId: 'DISC_LINE_L2',
      elements: [
        { partId: 'disconnect_60a', symbolType: 'DISCONNECT', inNodeId: 'DISC_LINE_L1', outNodeId: 'L1', label: 'DISC 60A' },
        { partId: 'contactor_c25', symbolType: 'NO_CONTACT', inNodeId: 'L1', outNodeId: 'T1', crossRefRungs: [104], label: 'CC1 (L1-T1)' },
        { partId: 'comp_zp36', symbolType: 'MOTOR', inNodeId: 'T1', outNodeId: 'T2', label: 'COMP ZP36 (C-R/S)' }
      ]
    },
    {
      rungNumber: 102,
      voltageDomain: 'LINE_240V',
      leftRailNodeId: 'T1',
      rightRailNodeId: 'T2',
      elements: [
        { partId: 'cap_dual_45_5', symbolType: 'CAPACITOR', inNodeId: 'CAP_C', outNodeId: 'CAP_HERM', label: '45 µF HERM' },
        { partId: 'fan_psc', symbolType: 'MOTOR', inNodeId: 'FAN_C', outNodeId: 'FAN_R', label: 'OFM (5 µF)' }
      ]
    },
    {
      rungNumber: 103,
      voltageDomain: 'CTRL_24V',
      leftRailNodeId: 'SEC_R',
      rightRailNodeId: 'SEC_C',
      elements: [
        { partId: 'fuse_3a_atc', symbolType: 'FUSE', inNodeId: 'SEC_R', outNodeId: 'SEC_FUSE_OUT', label: 'FU1 3A' },
        { partId: 'tstat_block', symbolType: 'THERMOSTAT', inNodeId: 'SEC_FUSE_OUT', outNodeId: 'TSTAT_Y', label: 'TSTAT Y' },
        { partId: 'hps_switch', symbolType: 'PRESSURE_SW', inNodeId: 'TSTAT_Y', outNodeId: 'HPS_OUT', label: 'HPS 610' },
        { partId: 'lps_switch', symbolType: 'PRESSURE_SW', inNodeId: 'HPS_OUT', outNodeId: 'LPS_OUT', label: 'LPS 48' },
        { partId: 'contactor_c25', symbolType: 'COIL', inNodeId: 'LPS_OUT', outNodeId: 'SEC_C', crossRefRungs: [101], label: 'CC1 COIL' }
      ]
    }
  ],
  cameraPresets: {
    bag: [-0.02, 0.64, 1.66, -0.37, 0.10, 0.76],
    exterior: [1.55, 1.12, 2.05, 0.0, 0.36, 0.0],
    disconnect: [-0.92, 0.92, 0.72, -0.66, 0.85, -0.34],
    electrical: [0.18, 0.41, 1.38, 0.18, 0.39, 0.38],
    meter: [-0.015, 0.39, 0.74, -0.015, 0.37, 0.415],
    compressor: [0.58, 0.85, 0.78, 0.0, 0.32, 0.0],
    valves: [1.06, 0.38, -0.14, 0.48, 0.24, -0.30],
    gauges: [1.28, 0.50, -0.14, 0.52, 0.36, -0.24],
    top_fan: [0.75, 1.48, 0.82, 0.0, 0.68, 0.0]
  }
};

export const CARRIER_24SCA436_DEF: ApplianceDef = {
  ...CARRIER_24SCA536_DEF,
  id: 'carrier_24sca436_3ton',
  displayName: 'Carrier 24SCA436 3-Ton Split AC (R-410A)',
  oemModel: '24SCA436W003',
  refrigerantCircuit: {
    refrigerant: 'R-410A',
    safetyClass: 'A1',
    factoryChargeLbs: 6.8,
    epaCategory: 'exempt_res_lc',
    meteringDevice: 'txv_ext',
    hasRdsMitigation: false,
    targetSuperheatF: [10, 14],
    targetSubcoolingF: [9, 13]
  }
};
