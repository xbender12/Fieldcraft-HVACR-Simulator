import { ApplianceDef, PITCO_SG14_APPLIANCE_ID } from '@hvac/schema';

/**
 * Pitco Solstice SG14 Standing-Pilot Commercial Gas Fryer (Self-Powered Millivolt DC)
 * Real-world OEM dimensions: 397 × 876 × 1172 mm (15-5/8" × 34-1/2" × 46-1/8").
 * Oil capacity: 40–50 lb. Burner input: 110,000 BTU/hr (4.0" W.C. NG / 10.0" W.C. LP).
 * Scale: 1 mm = 0.001 m, origin Y = 0 at cabinet bottom-front-center floor contact.
 * Socket naming matches `PITCO_SOCKETS` in `apps/web/src/render/modelRegistry.ts` verbatim.
 */
export const PITCO_SG14_DEF: ApplianceDef = {
  id: PITCO_SG14_APPLIANCE_ID,
  displayName: 'Pitco SG14 Commercial Gas Fryer',
  oemModel: 'SG14 (Solstice Tube)',
  category: 'hot_side_kitchen',
  releaseWave: 2,
  glbAssetUrl: '/models/pitco/pitco_sg14_shell.glb',
  ambientRangeF: [65, 110],
  nameplate: {
    volts: 'SELF-GEN MV',
    phase: 'DC-MV',
    hz: 0,
    rlaAmps: 0,
    lraAmps: 0,
    fanFlaAmps: 0,
    mcaAmps: 0,
    mopBreakerAmps: 0,
    factoryChargeOz: 0,
    designPressureHighPsi: 0.5,
    designPressureLowPsi: 0.14,
    serialNumber: 'G26F140982'
  },
  electricalSupply: {
    phases: 0,
    nominalVac: 0,
    frequencyHz: 0,
    mcaAmps: 0,
    mopBreakerAmps: 0
  },
  parts: [
    {
      id: 'FRYER_DOOR',
      displayName: 'Lower Front Hinged Access Door',
      partClass: 'panel',
      gltfSocketName: 'SOCK_PART_FRYER_DOOR',
      blockedByPartIds: [],
      requiredFasteners: [
        { socketName: 'SOCK_SCREW_FRYER_DOOR_1', headType: 'phillips_2', torqueInLb: 10 },
        { socketName: 'SOCK_SCREW_FRYER_DOOR_2', headType: 'phillips_2', torqueInLb: 10 }
      ],
      terminals: [],
      electricalModel: { type: 'resistor', nominalParams: {} },
      replaceable: false,
      wholesaleCostUsd: 65,
      animationClips: [
        {
          id: 'door_swing',
          driver: 'procedural_tween',
          durationMs: 420,
          triggerCondition: 'doorOpen == true',
          audioSynthCue: 'panel_slide'
        }
      ]
    },
    {
      id: 'GAS_VALVE',
      displayName: 'Robertshaw 7000MVRLC Millivolt Gas Valve',
      partClass: 'gas_valve_mv',
      gltfSocketName: 'SOCK_PART_GAS_VALVE',
      blockedByPartIds: ['FRYER_DOOR'],
      requiredFasteners: [],
      terminals: [
        {
          pinId: 'TP',
          socketName: 'SOCK_TERM_GAS_VALVE_TP',
          electricalNodeId: 'TP',
          safeVoltageLimitV: 1
        },
        {
          pinId: 'TH_TP',
          socketName: 'SOCK_TERM_GAS_VALVE_TH_TP',
          electricalNodeId: 'TH_TP',
          safeVoltageLimitV: 1
        },
        {
          pinId: 'TH',
          socketName: 'SOCK_TERM_GAS_VALVE_TH',
          electricalNodeId: 'TH',
          safeVoltageLimitV: 1
        }
      ],
      servicePorts: [
        {
          portId: 'manifold_tap',
          socketName: 'SOCK_PORT_MANIFOLD_TAP',
          thread: 'NPT_1_8',
          hasRemovableCore: false
        }
      ],
      electricalModel: {
        type: 'inductor_coil',
        nominalParams: { mainCoilOhm: 2.0, pilotCoilOhm: 10.4, pullInMv: 200 }
      },
      replaceable: true,
      wholesaleCostUsd: 118,
      animationClips: [
        {
          id: 'knob_turn',
          driver: 'procedural_tween',
          durationMs: 260,
          triggerCondition: 'gasKnob != OFF',
          audioSynthCue: 'disconnect_pull'
        }
      ]
    },
    {
      id: 'THERMOPILE',
      displayName: 'Pitco 60125501 750 mV Thermopile (36")',
      partClass: 'thermopile',
      gltfSocketName: 'SOCK_PART_THERMOPILE',
      blockedByPartIds: ['FRYER_DOOR'],
      requiredFasteners: [],
      terminals: [],
      electricalModel: {
        type: 'dc_source_mv',
        nominalParams: { vocMv: 650, internalOhm: 2.2 }
      },
      replaceable: true,
      wholesaleCostUsd: 38,
      animationClips: []
    },
    {
      id: 'HI_LIMIT',
      displayName: 'Pitco PP10084 450°F Manual-Reset Hi-Limit',
      partClass: 'high_limit',
      gltfSocketName: 'SOCK_PART_HI_LIMIT',
      blockedByPartIds: ['FRYER_DOOR'],
      requiredFasteners: [],
      terminals: [
        {
          pinId: 'HL_1',
          socketName: 'SOCK_TERM_HI_LIMIT_HL_1',
          electricalNodeId: 'HL_1',
          safeVoltageLimitV: 1
        },
        {
          pinId: 'HL_2',
          socketName: 'SOCK_TERM_HI_LIMIT_HL_2',
          electricalNodeId: 'HL_2',
          safeVoltageLimitV: 1
        }
      ],
      electricalModel: {
        type: 'switch',
        nominalParams: { tripTempF: 450, resetDeltaF: 45, closedOhm: 0.08 }
      },
      replaceable: true,
      wholesaleCostUsd: 42,
      animationClips: [
        {
          id: 'reset_press',
          driver: 'procedural_tween',
          durationMs: 140,
          triggerCondition: 'hiLimitTripped == false',
          audioSynthCue: 'contactor_clunk'
        }
      ]
    },
    {
      id: 'OPERATING_TSTAT',
      displayName: 'Pitco P5047588 Operating Thermostat (200–400°F)',
      partClass: 'dtfd_klixon',
      gltfSocketName: 'SOCK_PART_OPERATING_TSTAT',
      blockedByPartIds: ['FRYER_DOOR'],
      requiredFasteners: [],
      terminals: [
        {
          pinId: 'TSTAT_1',
          socketName: 'SOCK_TERM_TSTAT_TSTAT_1',
          electricalNodeId: 'TSTAT_1',
          safeVoltageLimitV: 1
        },
        {
          pinId: 'TSTAT_2',
          socketName: 'SOCK_TERM_TSTAT_TSTAT_2',
          electricalNodeId: 'TSTAT_2',
          safeVoltageLimitV: 1
        }
      ],
      electricalModel: {
        type: 'switch',
        nominalParams: { minTempF: 200, maxTempF: 400, hysteresisF: 5, closedOhm: 0.08 }
      },
      replaceable: true,
      wholesaleCostUsd: 68,
      animationClips: [
        {
          id: 'dial_turn',
          driver: 'procedural_tween',
          durationMs: 240,
          triggerCondition: 'operatingDialTempF > 0'
        }
      ]
    },
    {
      id: 'PILOT_ORIFICE',
      displayName: 'Standing Pilot Burner & Orifice Assembly',
      partClass: 'pilot_burner',
      gltfSocketName: 'SOCK_PART_PILOT_ORIFICE',
      blockedByPartIds: ['FRYER_DOOR'],
      requiredFasteners: [],
      terminals: [],
      electricalModel: { type: 'resistor', nominalParams: {} },
      replaceable: true,
      wholesaleCostUsd: 24,
      animationClips: []
    },
    {
      id: 'DRAIN_SWITCH',
      displayName: 'Drain-Valve Safety Interlock Switch',
      partClass: 'drain_switch',
      gltfSocketName: 'SOCK_PART_DRAIN_SWITCH',
      blockedByPartIds: ['FRYER_DOOR'],
      requiredFasteners: [],
      terminals: [
        {
          pinId: 'DRAIN_1',
          socketName: 'SOCK_TERM_DRAIN_DRAIN_1',
          electricalNodeId: 'DRAIN_1',
          safeVoltageLimitV: 1
        },
        {
          pinId: 'DRAIN_2',
          socketName: 'SOCK_TERM_DRAIN_DRAIN_2',
          electricalNodeId: 'DRAIN_2',
          safeVoltageLimitV: 1
        }
      ],
      electricalModel: {
        type: 'switch',
        nominalParams: { closedOhm: 0.08 }
      },
      replaceable: true,
      wholesaleCostUsd: 29,
      animationClips: []
    }
  ],
  wires: [
    {
      id: 'W_TP_VALVE_POS',
      fromPartId: 'THERMOPILE',
      fromPinId: 'POS',
      toPartId: 'GAS_VALVE',
      toPinId: 'TP',
      awg: 16,
      color: 'RD',
      ferruleLabel: 'TP+',
      isFieldWiring: false,
      verletControlPoints: [
        [0.02, 0.56, -0.24],
        [0.00, 0.50, -0.15],
        [-0.04, 0.46, -0.09]
      ]
    },
    {
      id: 'W_TP_VALVE_NEG',
      fromPartId: 'THERMOPILE',
      fromPinId: 'NEG',
      toPartId: 'GAS_VALVE',
      toPinId: 'TH_TP',
      awg: 16,
      color: 'WH',
      ferruleLabel: 'TH-TP',
      isFieldWiring: false,
      verletControlPoints: [
        [0.03, 0.56, -0.24],
        [0.01, 0.50, -0.15],
        [-0.02, 0.46, -0.09]
      ]
    },
    {
      id: 'W_TP_HL1',
      fromPartId: 'GAS_VALVE',
      fromPinId: 'TP',
      toPartId: 'HI_LIMIT',
      toPinId: 'HL_1',
      awg: 16,
      color: 'RD',
      ferruleLabel: 'HL-1',
      isFieldWiring: false,
      verletControlPoints: [
        [-0.04, 0.46, -0.09],
        [-0.09, 0.54, -0.08],
        [-0.09, 0.62, -0.08]
      ]
    },
    {
      id: 'W_HL2_DRAIN1',
      fromPartId: 'HI_LIMIT',
      fromPinId: 'HL_2',
      toPartId: 'DRAIN_SWITCH',
      toPinId: 'DRAIN_1',
      awg: 16,
      color: 'OR',
      ferruleLabel: 'DR-1',
      isFieldWiring: false,
      verletControlPoints: [
        [-0.07, 0.62, -0.08],
        [-0.04, 0.52, -0.13],
        [0.02, 0.39, -0.14]
      ]
    },
    {
      id: 'W_DRAIN2_TSTAT1',
      fromPartId: 'DRAIN_SWITCH',
      fromPinId: 'DRAIN_2',
      toPartId: 'OPERATING_TSTAT',
      toPinId: 'TSTAT_1',
      awg: 16,
      color: 'YL',
      ferruleLabel: 'TS-1',
      isFieldWiring: false,
      verletControlPoints: [
        [0.03, 0.39, -0.14],
        [0.09, 0.51, -0.11],
        [0.08, 0.62, -0.09]
      ]
    },
    {
      id: 'W_TSTAT2_TH',
      fromPartId: 'OPERATING_TSTAT',
      fromPinId: 'TSTAT_2',
      toPartId: 'GAS_VALVE',
      toPinId: 'TH',
      awg: 16,
      color: 'BK',
      ferruleLabel: 'TH',
      isFieldWiring: false,
      verletControlPoints: [
        [0.06, 0.62, -0.09],
        [0.02, 0.54, -0.09],
        [-0.01, 0.46, -0.09]
      ]
    }
  ],
  schematicRungs: [
    {
      rungNumber: 101,
      voltageDomain: 'DC_MV',
      leftRailNodeId: 'TP',
      rightRailNodeId: 'TH_TP',
      elements: [
        {
          partId: 'THERMOPILE',
          symbolType: 'THERMOPILE',
          inNodeId: 'TP',
          outNodeId: 'TH_TP',
          label: 'TP 60125501 (750 mV)'
        }
      ]
    },
    {
      rungNumber: 102,
      voltageDomain: 'DC_MV',
      leftRailNodeId: 'TP',
      rightRailNodeId: 'TH_TP',
      elements: [
        {
          partId: 'HI_LIMIT',
          symbolType: 'HIGH_LIMIT',
          inNodeId: 'HL_1',
          outNodeId: 'HL_2',
          label: 'HL PP10084 (450°F)'
        },
        {
          partId: 'DRAIN_SWITCH',
          symbolType: 'DRAIN_SW',
          inNodeId: 'DRAIN_1',
          outNodeId: 'DRAIN_2',
          label: 'DRAIN SW'
        },
        {
          partId: 'OPERATING_TSTAT',
          symbolType: 'THERMOSTAT',
          inNodeId: 'TSTAT_1',
          outNodeId: 'TSTAT_2',
          label: 'TSTAT (200–400°F)'
        },
        {
          partId: 'GAS_VALVE',
          symbolType: 'GAS_VALVE',
          inNodeId: 'TH',
          outNodeId: 'TH_TP',
          label: 'MAIN COIL (2.0 Ω)'
        }
      ]
    }
  ],
  cameraPresets: {
    exterior: [1.18, 1.38, 1.35, 0.0, 0.60, -0.40],
    bag: [-0.88, 0.64, 1.36, -0.58, 0.14, 0.72],
    vat: [0.36, 1.44, 0.56, 0.0, 0.78, -0.40],
    control_bay: [0.16, 0.58, 0.88, 0.0, 0.50, -0.10],
    gas_valve: [-0.02, 0.48, 0.58, -0.05, 0.46, -0.09],
    burners: [0.02, 0.58, 0.62, 0.0, 0.58, -0.24],
    meter: [-0.34, 0.64, 0.62, -0.16, 0.54, -0.08]
  }
};
