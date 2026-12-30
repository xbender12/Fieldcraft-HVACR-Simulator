import {
  CameraPresetKey,
  getApplianceKind,
  MeterMode,
  PITCO_DIAGNOSTIC_THRESHOLDS,
  PITCO_SWAP_PART_KEYS,
  PitcoSwapPartKey,
  SimSnapshot,
  SwappablePartKey
} from '@hvac/schema';
import {
  PITCO_PART_TERMINALS,
  PITCO_PART_WIRES,
  PITCO_WIRE_ENDPOINT_SPECS,
  WIRE_ENDPOINT_SPECS
} from '@hvac/sim-electrical';
import type { CarrierSwapPartKey } from '../render/appliances/carrierPartSwapController.js';

export interface PitcoSwapPartMeta {
  key: PitcoSwapPartKey;
  displayName: string;
  shortName: string;
  partId: string;
  oldKey: string;
  newKey: string;
  ghostKey: string;
  vanLabel: string;
  camPreset: CameraPresetKey;
}

export const PITCO_SWAP_PART_META: Record<PitcoSwapPartKey, PitcoSwapPartMeta> = {
  thermopile: {
    key: 'thermopile',
    displayName: 'Pitco 60125501 750 mV Thermopile',
    shortName: 'Thermopile',
    partId: 'thermopile',
    oldKey: 'old_part_thermopile',
    newKey: 'new_part_thermopile',
    ghostKey: 'thermopile_ghost_socket',
    vanLabel: 'Grab New Thermopile (60125501)',
    camPreset: 'gas_valve'
  },
  hi_limit: {
    key: 'hi_limit',
    displayName: 'Pitco PP10084 450°F Manual-Reset Hi-Limit',
    shortName: '450°F Hi-Limit',
    partId: 'hi_limit',
    oldKey: 'old_part_hi_limit',
    newKey: 'new_part_hi_limit',
    ghostKey: 'hi_limit_ghost_socket',
    vanLabel: 'Grab New 450°F Hi-Limit (PP10084)',
    camPreset: 'control_bay'
  },
  operating_tstat: {
    key: 'operating_tstat',
    displayName: 'Pitco P5047588 Operating Thermostat (200–400°F)',
    shortName: 'Operating Tstat',
    partId: 'operating_tstat',
    oldKey: 'old_part_operating_tstat',
    newKey: 'new_part_operating_tstat',
    ghostKey: 'operating_tstat_ghost_socket',
    vanLabel: 'Grab New Operating Tstat (P5047588)',
    camPreset: 'control_bay'
  },
  gas_valve: {
    key: 'gas_valve',
    displayName: 'Robertshaw 7000MVRLC Millivolt Gas Valve',
    shortName: 'Gas Valve',
    partId: 'gas_valve',
    oldKey: 'old_part_gas_valve',
    newKey: 'new_part_gas_valve',
    ghostKey: 'gas_valve_ghost_socket',
    vanLabel: 'Grab New Gas Valve (7000MVRLC)',
    camPreset: 'gas_valve'
  },
  drain_switch: {
    key: 'drain_switch',
    displayName: 'Drain-Valve Safety Interlock Switch',
    shortName: 'Drain Switch',
    partId: 'drain_switch',
    oldKey: 'old_part_drain_switch',
    newKey: 'new_part_drain_switch',
    ghostKey: 'drain_switch_ghost_socket',
    vanLabel: 'Grab New Drain Switch',
    camPreset: 'control_bay'
  }
};

export function isPitcoSwapPartKey(part: string): part is PitcoSwapPartKey {
  return (PITCO_SWAP_PART_KEYS as readonly string[]).includes(part);
}

export function getWireEndpointSpec(wireId: string): { fromDefault: string; toDefault: string; movableEnd: 'from' | 'to' | 'both' } | null {
  if (wireId in WIRE_ENDPOINT_SPECS) return WIRE_ENDPOINT_SPECS[wireId];
  if (wireId in PITCO_WIRE_ENDPOINT_SPECS) {
    return PITCO_WIRE_ENDPOINT_SPECS[wireId as keyof typeof PITCO_WIRE_ENDPOINT_SPECS];
  }
  return null;
}

const PITCO_FAULT_TO_SWAP_PART: Record<string, PitcoSwapPartKey> = {
  pitco_welded_tstat: 'operating_tstat',
  pitco_open_tstat: 'operating_tstat',
  pitco_weak_thermopile: 'thermopile',
  pitco_failed_gas_valve: 'gas_valve',
  pitco_open_drain_switch: 'drain_switch'
};

const CAP_SWAP_WIRES = ['W_T1_CAPC', 'W_CAPC_FANR', 'W_HERM_COMPS', 'W_FAN_FANS'] as const;
const CONTACTOR_SWAP_WIRES = [
  'W_DISC_L1',
  'W_DISC_L2',
  'W_T1_COMPC',
  'W_T1_FANC',
  'W_T2_COMPR',
  'W_T1_CAPC',
  'W_LPS_COIL',
  'W_COIL_C'
] as const;

export type BeaconStyle = 'default' | 'red' | 'black' | 'hasp';
export type HighlightKind = 'none' | 'macro' | 'micro';

const MACRO_TARGET_KEYS = new Set<string>([
  'bag_ring',
  'cover_schematic',
  'pad_rig',
  'tablet',
  'service_van'
]);

const ELEC_SCREW_IDS = ['SCREW_ELEC_1', 'SCREW_ELEC_2', 'SCREW_ELEC_3', 'SCREW_ELEC_4'] as const;

export function classifyHighlightKind(targetId: string | null): HighlightKind {
  if (!targetId) return 'none';
  return MACRO_TARGET_KEYS.has(targetId) ? 'macro' : 'micro';
}

export function resolveTargetCamPreset(targetId: string | null): CameraPresetKey | null {
  if (!targetId) return null;
  if (
    targetId === 'bag_ring' ||
    targetId === 'bag_body' ||
    targetId === 'tablet' ||
    targetId.startsWith('bag_tool_') ||
    targetId.startsWith('new_part_') ||
    targetId.startsWith('old_part_')
  ) {
    return 'bag';
  }
  if (
    targetId === 'disc_door' ||
    targetId === 'disc_handle' ||
    targetId === 'disc_hasp' ||
    targetId === 'disc_box' ||
    targetId === 'DISC_LINE_L1' ||
    targetId === 'DISC_LINE_L2'
  ) {
    return 'disconnect';
  }
  if (
    targetId === 'elec_cover' ||
    targetId === 'staged_part' ||
    targetId === 'cover_schematic' ||
    targetId.startsWith('SCREW_ELEC_') ||
    targetId === 'contactor_c25' ||
    targetId === 'cap_dual_45_5' ||
    targetId === 'fuse_3a_atc' ||
    targetId === 'fuse_ghost_socket' ||
    targetId === 'cap_ghost_socket' ||
    targetId === 'contactor_ghost_socket' ||
    targetId === 'CAP_STRAP_1' ||
    targetId === 'CON_MOUNT_1' ||
    targetId === 'CON_MOUNT_2' ||
    targetId === 'L1' ||
    targetId === 'L2' ||
    targetId === 'T1' ||
    targetId === 'T2' ||
    targetId === 'COIL_A' ||
    targetId === 'COIL_B' ||
    targetId === 'SEC_C' ||
    targetId === 'SEC_R' ||
    targetId === 'SEC_FUSE_OUT' ||
    targetId === 'TSTAT_Y' ||
    targetId === 'HPS_OUT' ||
    targetId === 'LPS_OUT' ||
    targetId === 'GHOST_FLOAT' ||
    targetId === 'GND' ||
    targetId === 'CAP_C' ||
    targetId === 'CAP_HERM' ||
    targetId === 'CAP_FAN'
  ) {
    return 'electrical';
  }
  if (targetId.startsWith('SCREW_TOP_')) return 'top_fan';
  if (targetId === 'valve_suction' || targetId === 'valve_liquid' || targetId === 'valves' || targetId === 'pad_rig') {
    return 'valves';
  }
  if (targetId === 'manifold_wheel_low' || targetId === 'manifold_wheel_high' || targetId === 'gauges') {
    return 'gauges';
  }
  if (targetId === 'meter_dial') return 'meter';
  if (targetId.startsWith('COMP_')) return 'compressor';
  if (
    targetId === 'fryer_door' ||
    targetId === 'hi_limit_reset' ||
    targetId === 'tstat_dial' ||
    targetId === 'drain_handle' ||
    targetId === 'HL_1' ||
    targetId === 'HL_2' ||
    targetId === 'TSTAT_1' ||
    targetId === 'TSTAT_2' ||
    targetId === 'DRAIN_1' ||
    targetId === 'DRAIN_2'
  ) {
    return 'control_bay';
  }
  if (
    targetId === 'gas_knob' ||
    targetId === 'gas_supply_valve' ||
    targetId === 'gas_valve' ||
    targetId === 'gas_valve_union' ||
    targetId === 'thermopile' ||
    targetId === 'thermopile_ghost_socket' ||
    targetId === 'gas_valve_ghost_socket' ||
    targetId === 'TP' ||
    targetId === 'TH_TP' ||
    targetId === 'TH'
  ) {
    return 'gas_valve';
  }
  if (
    targetId === 'hi_limit' ||
    targetId === 'operating_tstat' ||
    targetId === 'drain_switch' ||
    targetId === 'hi_limit_ghost_socket' ||
    targetId === 'operating_tstat_ghost_socket' ||
    targetId === 'drain_switch_ghost_socket'
  ) {
    return 'control_bay';
  }
  return null;
}

export function getMicroTargetLabel(targetId: string | null, nextNodeLead: 'red' | 'black' | null): string | null {
  if (!targetId || classifyHighlightKind(targetId) !== 'micro') return null;
  if (targetId.startsWith('SCREW_ELEC_')) {
    const idx = targetId.slice('SCREW_ELEC_'.length);
    return `5/16" Screw #${idx}`;
  }
  if (targetId.startsWith('SCREW_TOP_')) {
    const idx = targetId.slice('SCREW_TOP_'.length);
    return `Top Screw #${idx}`;
  }
  if (targetId === 'elec_cover') return 'Electrical Cover';
  if (targetId === 'bag_body') return 'Tool Bag — Click to Unzip [B]';
  if (targetId === 'bag_tool_driver') return '5/16" Driver — Grab';
  if (targetId === 'bag_tool_meter') return '3D Multimeter — Grab';
  if (targetId === 'bag_tool_manifold') return '3D Manifold — Grab';
  if (targetId === 'bag_tool_soap') return 'Big Blu Soap — Grab';
  if (targetId === 'disc_door') return 'Disconnect Door';
  if (targetId === 'disc_handle') return 'Pull-Out T-Handle';
  if (targetId === 'disc_hasp') return 'LOTO Hasp';
  if (targetId === 'valve_suction') return '7/8" Suction Valve';
  if (targetId === 'valve_liquid') return '3/8" Liquid Valve';
  if (targetId === 'manifold_wheel_low') return 'Blue Handwheel';
  if (targetId === 'manifold_wheel_high') return 'Red Handwheel';
  if (targetId === 'meter_dial') return 'Meter Dial';
  if (targetId === 'contactor_c25') return 'Click to pull failed C25 contactor';
  if (targetId === 'cap_dual_45_5') return 'Click to pull failed 45/5 µF cap';
  if (targetId === 'fuse_3a_atc') return 'Click to pull blown 3A fuse';
  if (targetId === 'fuse_ghost_socket') return '3A Fuse Socket — Drag or Click to Snap In';
  if (targetId === 'cap_ghost_socket') return '45/5 µF Cap Socket — Drag or Click to Snap In';
  if (targetId === 'contactor_ghost_socket') return 'C25 Contactor Socket — Drag or Click to Snap In';
  if (targetId === 'new_part_fuse_3a') return 'New 3A Fuse — Drag or Click to Install';
  if (targetId === 'new_part_cap_dual') return 'New 45/5 µF Cap — Drag or Click to Install';
  if (targetId === 'new_part_contactor') return 'New C25 Contactor — Drag or Click to Install';
  if (targetId === 'CAP_STRAP_1') return 'Cap Strap Screw (5/16")';
  if (targetId === 'CON_MOUNT_1' || targetId === 'CON_MOUNT_2') return 'Contactor Mount Screw (5/16")';
  if (targetId === 'staged_part') return 'Staged Replacement — Install';
  if (targetId === 'fryer_door') return 'Front Control Door';
  if (targetId === 'gas_knob') return 'Gas Valve Knob';
  if (targetId === 'gas_supply_valve') return 'Manual Gas Shutoff';
  if (targetId === 'gas_valve') return 'Gas Valve — Press [L]';
  if (targetId === 'gas_valve_union') return 'Gas Valve Union — Soap Leak Check [4]';
  if (targetId === 'thermopile') return 'Click to pull weak thermopile';
  if (targetId === 'hi_limit') return 'Click to pull failed 450°F hi-limit';
  if (targetId === 'operating_tstat') return 'Click to pull failed operating tstat';
  if (targetId === 'drain_switch') return 'Click to pull failed drain switch';
  if (targetId === 'thermopile_ghost_socket') return 'Thermopile Socket — Drag or Click to Snap In';
  if (targetId === 'hi_limit_ghost_socket') return 'Hi-Limit Socket — Drag or Click to Snap In';
  if (targetId === 'operating_tstat_ghost_socket') return 'Operating Tstat Socket — Drag or Click to Snap In';
  if (targetId === 'gas_valve_ghost_socket') return 'Gas Valve Socket — Drag or Click to Snap In';
  if (targetId === 'drain_switch_ghost_socket') return 'Drain Switch Socket — Drag or Click to Snap In';
  if (targetId.startsWith('new_part_')) {
    const pk = targetId.slice('new_part_'.length);
    if (isPitcoSwapPartKey(pk)) {
      return `New ${PITCO_SWAP_PART_META[pk].shortName} — Drag or Click to Install`;
    }
  }
  if (targetId === 'hi_limit_reset') return '450°F Hi-Limit Reset';
  if (targetId === 'tstat_dial') return 'Operating Tstat Dial';
  if (targetId === 'drain_handle') return 'Drain Valve Handle';
  const short = shortNodeLabel(targetId);
  if (nextNodeLead === 'red') return `${short} • RED`;
  if (nextNodeLead === 'black') return `${short} • BLK`;
  return short;
}

export const METER_MODE_LABELS: Record<MeterMode, string> = {
  OFF: 'OFF',
  VAC_AUTO: 'V~ Auto',
  VAC_600: '600V~',
  VAC_200: '200V~',
  VAC_LOZ: 'LoZ',
  VDC_2000MV: 'mV DC',
  VDC_20V: 'VDC',
  OHMS_AUTO: 'Ω Auto',
  OHMS_200: '200Ω',
  OHMS_20K: '20kΩ',
  CONT: 'CONT',
  CAP_UF: 'µF',
  AMPS_CLAMP: 'A~'
};

export const SCHEMATIC_METER_MODES: MeterMode[] = [
  'OFF',
  'VAC_600',
  'VAC_200',
  'VAC_LOZ',
  'VDC_2000MV',
  'VDC_20V',
  'OHMS_200',
  'OHMS_20K',
  'CONT',
  'CAP_UF',
  'AMPS_CLAMP'
];

export const NODE_SHORT_LABELS: Record<string, string> = {
  DISC_LINE_L1: 'DL1',
  DISC_LINE_L2: 'DL2',
  L1: 'L1',
  L2: 'L2',
  T1: 'T1',
  T2: 'T2',
  COIL_A: 'COIL A',
  COIL_B: 'COIL B',
  SEC_C: 'SEC_C',
  CAP_C: 'CAP_C',
  CAP_HERM: 'HERM',
  CAP_FAN: 'FAN',
  SEC_R: 'R',
  SEC_FUSE_OUT: 'FU1',
  TSTAT_Y: 'Y',
  HPS_OUT: 'HPS',
  LPS_OUT: 'LPS',
  GHOST_FLOAT: 'GHOST',
  GND: 'GND',
  COMP_C: 'COMP C',
  COMP_S: 'COMP S',
  COMP_R: 'COMP R',
  FAN_C: 'FAN C',
  FAN_S: 'FAN S',
  FAN_R: 'FAN R',
  TP: 'TP',
  TH_TP: 'TH-TP',
  TH: 'TH',
  HL_1: 'HL1',
  HL_2: 'HL2',
  TSTAT_1: 'TS1',
  TSTAT_2: 'TS2',
  DRAIN_1: 'DR1',
  DRAIN_2: 'DR2'
};

export const NODE_PLAIN_ROLES: Record<string, string> = {
  DISC_LINE_L1: '60A Disconnect DL1 • Live 240V Incoming Line',
  DISC_LINE_L2: '60A Disconnect DL2 • Live 240V Incoming Line',
  L1: 'Contactor L1 • Switched Disconnect Load Side (Black)',
  L2: 'Contactor L2 • Shunted Line Leg (Red)',
  T1: 'Contactor T1 • Switched Load Output to Comp/Fan C',
  T2: 'Contactor T2 • Always-Live Shunted L2 Output (When Disc IN)',
  COIL_A: 'CC1 Coil A • 24VAC Control Input from LPS',
  COIL_B: 'CC1 Coil B • 24VAC Common Return (Right Side of Contactor)',
  SEC_C: '24V Common (C) • Transformer Secondary Common',
  CAP_C: 'Dual Cap C • Common Terminal (4-Blade Cluster)',
  CAP_HERM: 'Dual Cap HERM • Compressor Start Run Leg (45 µF, 3-Blade)',
  CAP_FAN: 'Dual Cap FAN • Condenser Fan Run Leg (5 µF, 2-Blade)',
  SEC_R: '24V R (FU1 In) • Transformer Secondary Hot Feed',
  SEC_FUSE_OUT: '24V FU1 Out • Protected Output to Thermostat R',
  TSTAT_Y: 'Thermostat Y • 24V Cooling Call Signal',
  HPS_OUT: 'HPS Out • High-Pressure Safety Test Point (610 PSI)',
  LPS_OUT: 'LPS Out • Low-Pressure Safety Test Point (48 PSI)',
  GHOST_FLOAT: 'Floating Wire • Stray-Capacitance Ghost Voltage Test Point',
  GND: 'Equipment Ground • Chassis Green Bonding Lug',
  COMP_C: 'Compressor C • Common Fusite Pin (with Internal OL)',
  COMP_S: 'Compressor S • Start Winding Fusite Pin',
  COMP_R: 'Compressor R • Run Winding Fusite Pin',
  FAN_C: 'Fan Motor C • Blue Common Lead',
  FAN_S: 'Fan Motor S • Purple Start Lead (to Cap FAN)',
  FAN_R: 'Fan Motor R • Black Run Lead (to T2/Cap C)',
  TP: 'Gas Valve TP • Thermopile Positive (+600 mV OC)',
  TH_TP: 'Gas Valve TH-TP • Thermopile Common Return (−)',
  TH: 'Gas Valve TH • Main Operator Coil Input (2.0 Ω)',
  HL_1: 'Hi-Limit HL1 • 450°F Manual Reset Switch Input',
  HL_2: 'Hi-Limit HL2 • Output to Drain Interlock Switch',
  TSTAT_1: 'Operating Tstat 1 • 200–400°F Capillary Switch Input',
  TSTAT_2: 'Operating Tstat 2 • Output to Main Gas Valve TH',
  DRAIN_1: 'Drain Interlock 1 • Microswitch Input (Closed Handle = Closed)',
  DRAIN_2: 'Drain Interlock 2 • Output to Operating Tstat'
};

export const WIRE_PLAIN_ROLES: Record<string, string> = {
  W_DISC_L1: 'W_DISC_L1 (Black) • Disconnect Load L1 → Contactor L1',
  W_DISC_L2: 'W_DISC_L2 (Red) • Disconnect Load L2 → Contactor L2',
  W_T1_CAPC: 'Red (T2 → C) • Shunted Contactor T2 → Cap Common C',
  W_T1_COMPC: 'W_T1_COMPC (Black) • Contactor T1 → Compressor C',
  W_T2_COMPR: 'W_T2_COMPR (Red) • Contactor T2 → Compressor R',
  W_HERM_COMPS: 'Yellow (Comp S → HERM) • Cap HERM (45 µF) → Compressor S',
  W_CAPC_FANR: 'Black (Fan R → C) • Cap C → Condenser Fan R',
  W_FAN_FANS: 'Brown (Fan S → FAN) • Cap FAN (5 µF) → Condenser Fan S',
  W_T1_FANC: 'W_T1_FANC (Blue) • Contactor T1 → Condenser Fan C',
  W_Y_HPS: 'W_Y_HPS (Yellow) • Thermostat Y → High-Pressure Switch',
  W_HPS_LPS: 'W_HPS_LPS (Orange) • HPS Out → Low-Pressure Switch',
  W_LPS_COIL: 'W_LPS_COIL (Orange) • LPS Out → Contactor 24V Coil A',
  W_COIL_C: '24V Common (Brown) • Transformer C → Contactor Coil B',
  W_TP_VALVE_POS: 'TP+ (Red Lead) • Thermopile + → Gas Valve TP',
  W_TP_VALVE_NEG: 'TP− (White Lead) • Thermopile − → Gas Valve TH-TP',
  W_TP_HL1: 'Red 16 AWG (TP → HL1) • Gas Valve TP → Hi-Limit 1',
  W_HL2_DRAIN1: 'Orange 16 AWG (HL2 → DR1) • Hi-Limit 2 → Drain Sw 1',
  W_DRAIN2_TSTAT1: 'Yellow 16 AWG (DR2 → TS1) • Drain Sw 2 → T-Stat 1',
  W_TSTAT2_TH: 'White 16 AWG (TS2 → TH) • T-Stat 2 → Gas Valve TH'
};

export interface WireTargetCue {
  colorName: string;
  shortLabel: string;
  expectedNode: string;
  expectedLabel: string;
}

const WIRE_TARGET_CUES: Record<string, WireTargetCue> = {
  W_T1_CAPC: { colorName: 'Red', shortLabel: 'Red (C)', expectedNode: 'CAP_C', expectedLabel: 'C' },
  W_CAPC_FANR: { colorName: 'Black', shortLabel: 'Black (C)', expectedNode: 'CAP_C', expectedLabel: 'C' },
  W_HERM_COMPS: { colorName: 'Yellow', shortLabel: 'Yellow (HERM)', expectedNode: 'CAP_HERM', expectedLabel: 'HERM' },
  W_FAN_FANS: { colorName: 'Brown', shortLabel: 'Brown (FAN)', expectedNode: 'CAP_FAN', expectedLabel: 'FAN' },
  W_DISC_L1: { colorName: 'Black', shortLabel: 'Black (L1)', expectedNode: 'L1', expectedLabel: 'L1' },
  W_DISC_L2: { colorName: 'Red', shortLabel: 'Red (L2)', expectedNode: 'L2', expectedLabel: 'L2' },
  W_T1_COMPC: { colorName: 'Black', shortLabel: 'Black (T1)', expectedNode: 'T1', expectedLabel: 'T1' },
  W_T1_FANC: { colorName: 'Blue', shortLabel: 'Blue (T1)', expectedNode: 'T1', expectedLabel: 'T1' },
  W_T2_COMPR: { colorName: 'Red', shortLabel: 'Red (T2)', expectedNode: 'T2', expectedLabel: 'T2' },
  W_LPS_COIL: { colorName: 'Orange', shortLabel: 'Orange (COIL A)', expectedNode: 'COIL_A', expectedLabel: 'COIL A' },
  W_COIL_C: { colorName: 'Brown', shortLabel: 'Brown (COIL B)', expectedNode: 'COIL_B', expectedLabel: 'COIL B' },
  W_TP_VALVE_POS: { colorName: 'Red', shortLabel: 'TP+ Red (TP)', expectedNode: 'TP', expectedLabel: 'TP' },
  W_TP_VALVE_NEG: { colorName: 'White', shortLabel: 'TP− White (TH-TP)', expectedNode: 'TH_TP', expectedLabel: 'TH-TP' },
  W_TP_HL1: { colorName: 'Red', shortLabel: 'Red (TP↔HL1)', expectedNode: 'HL_1', expectedLabel: 'HL1' },
  W_HL2_DRAIN1: { colorName: 'Orange', shortLabel: 'Orange (HL2↔DR1)', expectedNode: 'DRAIN_1', expectedLabel: 'DR1' },
  W_DRAIN2_TSTAT1: { colorName: 'Yellow', shortLabel: 'Yellow (DR2↔TS1)', expectedNode: 'TSTAT_1', expectedLabel: 'TS1' },
  W_TSTAT2_TH: { colorName: 'White', shortLabel: 'White (TS2↔TH)', expectedNode: 'TH', expectedLabel: 'TH' }
};

export function getWireTargetCue(wireId: string): WireTargetCue | null {
  return WIRE_TARGET_CUES[wireId] ?? null;
}

export function shortNodeLabel(nodeId: string | null | undefined): string {
  if (!nodeId) return '—';
  return NODE_SHORT_LABELS[nodeId] ?? nodeId;
}

export function formatGuidedHoverTooltip(
  hover: { label: string; kind: string; nodeId?: string; wireId?: string },
  tapProbeTarget: 'red' | 'black',
  guidedHints: boolean,
  heldWireId?: string | null,
  wireStatus?: 'seated' | 'partial' | 'detached'
): string {
  if (!guidedHints) return hover.label;
  if (hover.kind === 'loto_hasp') {
    return 'Steel LOTO Hasp — Click to lock out with red padlock';
  }
  if (hover.kind === 'gas_valve_union') {
    return 'Gas Valve Union — Click with [4] Big Blu Soap for NFPA 54 leak check';
  }
  if (hover.kind === 'terminal' && hover.nodeId) {
    if (heldWireId) {
      const cue = getWireTargetCue(heldWireId);
      const tgt = shortNodeLabel(hover.nodeId);
      return cue
        ? `Click to land ${cue.shortLabel} onto ${tgt}`
        : `Click to land ${heldWireId} onto ${tgt}`;
    }
    const role = NODE_PLAIN_ROLES[hover.nodeId] ?? hover.label;
    return `${role} — Click to touch ${tapProbeTarget === 'red' ? 'RED' : 'BLK'} probe`;
  }
  if (hover.kind === 'wire' && hover.wireId) {
    const cue = getWireTargetCue(hover.wireId);
    if (wireStatus === 'detached' && cue) {
      return `${cue.shortLabel} — click to pick up, then click ${cue.expectedLabel} terminal`;
    }
    const role = WIRE_PLAIN_ROLES[hover.wireId] ?? hover.label;
    return `${role} — Click to pull/hold spade`;
  }
  if (hover.kind === 'mount_screw') {
    return `${hover.label} — Click with 5/16" Driver to loosen/tighten`;
  }
  if (hover.kind === 'staged_part') {
    return `${hover.label}`;
  }
  return hover.label;
}

export interface MicroStep {
  label: string;
  done: boolean;
}

export interface ActiveObjectiveInfo {
  stepIndex: number;
  totalSteps: number;
  checkKey: string;
  instruction: string;
  substepCallout: string | null;
  microSteps: MicroStep[];
  beaconKey: string | null;
  beaconStyle: BeaconStyle;
  highlightKind: HighlightKind;
  highlightTargetId: string | null;
  highlightTargetIds: string[];
  microLabel: string | null;
  targetCamPreset: CameraPresetKey | null;
  requiredMeterModes: MeterMode[] | null;
  recommendedMeterMode: MeterMode | null;
  wrongModeWarning: string | null;
  requiredDockTool: 'driver' | 'meter' | 'manifold' | 'soap' | 'photo' | 'stow' | null;
  targetNodes: [string, string] | null;
  nextNodeId: string | null;
  nextNodeLead: 'red' | 'black' | null;
}

export function hasAnyToolDeployed(snap: SimSnapshot): boolean {
  const m = snap.electrical.meterReading;
  const mc = snap.thermo.manifoldConnected;
  return Boolean(
    snap.workspace.activeToolId ||
    m.redNode ||
    m.blackNode ||
    m.clampedWireId ||
    mc.suction ||
    mc.liquid
  );
}

export function getMicroStepsForKey(checkKey: string, snap: SimSnapshot): MicroStep[] {
  const ws = snap.workspace;
  const e = snap.electrical;
  const t = snap.thermo;
  const mc = t.manifoldConnected;

  switch (checkKey) {
    case 'elec_panel_removed':
      return [
        { label: `Remove 4 × 5/16" hex screws (${ws.elecScrewsRemoved.length}/4)`, done: ws.elecScrewsRemoved.length >= 4 },
        { label: 'Lift electrical access cover off', done: ws.elecPanelRemoved }
      ];
    case 'disc_off_loto':
    case 'lab_disc_off':
      return [
        { label: 'Open 60A disconnect box door', done: ws.disconnectDoorOpen },
        { label: 'Pull ON/OFF block OUT', done: !e.disconnectClosed },
        ...(checkKey === 'disc_off_loto'
          ? [{ label: 'Snap on red LOTO padlock', done: e.lotoInstalled }]
          : [])
      ];
    case 'live_dead_live':
      return [
        { label: 'Test LINE DL1 ↔ DL2 (~240V Live)', done: e.liveDeadLive.testedKnownLiveBefore },
        { label: 'Test LOAD L1 ↔ L2 (0V Dead)', done: e.liveDeadLive.testedTargetDead },
        { label: 'Re-test LINE DL1 ↔ DL2 (Verify meter)', done: e.liveDeadLive.testedKnownLiveAfter }
      ];
    case 'panel_reinstalled':
      return [
        { label: 'Click cover to put it back on', done: !ws.elecPanelRemoved },
        { label: `Reinstall 4 × screws (${4 - ws.elecScrewsRemoved.length}/4)`, done: ws.elecScrewsRemoved.length === 0 }
      ];
    case 'returned_to_service':
      return [
        { label: 'Remove red LOTO padlock', done: !e.lotoInstalled },
        { label: 'Push 60A disconnect block back IN (ON)', done: e.disconnectClosed },
        { label: 'Close 60A NEMA 3R box door', done: !ws.disconnectDoorOpen },
        { label: 'Stow all tools — click "Stow All [X]" on bottom bar', done: !hasAnyToolDeployed(snap) },
        { label: 'Zip up Tool Bag — click open bag flap (or press [B])', done: !ws.bagOpen }
      ];
    case 'faults_cleared':
      return [
        { label: 'Resolve active unit fault(s)', done: snap.activeFaultIds.length === 0 },
        { label: 'Reinstall electrical cover & 4 screws', done: !ws.elecPanelRemoved && ws.elecScrewsRemoved.length === 0 },
        { label: 'Stow all tools — click "Stow All [X]" on bottom bar', done: !hasAnyToolDeployed(snap) },
        { label: 'Zip up Tool Bag — click open bag flap (or press [B])', done: !ws.bagOpen }
      ];
    case 'wiring_photo_snapped':
      return [
        { label: 'Click "Photo [P]" on bottom bar (Before Wiring Photo)', done: snap.completedOnboardingSteps.includes('wiring_photo_snapped') }
      ];
    case 'verify_dead_0v':
      return [
        { label: 'Open 60A disconnect box door', done: ws.disconnectDoorOpen || !e.disconnectClosed },
        { label: 'Pull ON/OFF block OUT', done: !e.disconnectClosed },
        { label: 'Snap on red LOTO padlock', done: e.lotoInstalled },
        { label: 'Probe L1 ↔ L2 in VAC mode to verify 0.0 V', done: Boolean(e.verifiedPowerOff0v) }
      ];
    case 'cap_discharged':
      return [
        { label: 'Equip Insulated Driver / Discharge Tool [1] (or Meter [BLD])', done: Boolean(ws.activeToolId?.startsWith('driver_') || e.capDischargeLegs.hermDischarged || e.capDischargeLegs.fanDischarged) },
        { label: 'Bridge C ↔ HERM to drain compressor cap leg', done: Boolean(e.capDischargeLegs.hermDischarged) },
        { label: 'Bridge C ↔ FAN to drain fan cap leg (0 V safe)', done: Boolean(e.capDischargeLegs.fanDischarged) }
      ];
    case 'tested_cap':
      return [
        { label: 'Click [ISO] on Meter (detach HERM)', done: e.wires.W_HERM_COMPS?.status === 'detached' },
        { label: 'Set dial to µF & probe HERM ↔ C', done: snap.completedOnboardingSteps.includes('tested_cap') }
      ];
    case 'manifold_connected':
      return [
        { label: 'Hook Blue Suction hose → 7/8" valve', done: mc.suction },
        { label: 'Hook Red Liquid hose → 3/8" valve', done: mc.liquid },
        { label: 'Click Blue/Red handwheel to purge', done: mc.purged }
      ];
    case 'fuse_replaced': {
      const fp = snap.workspace.physicalParts?.fuse_3a;
      return [
        { label: 'Pull blown 3A fuse to salvage mat beside bag', done: Boolean(fp && fp.mountedState !== 'original') },
        { label: 'Order new 3A fuse (Tablet [T] → Van Parts → New Part Box)', done: Boolean(fp?.stagedNew || fp?.mountedState === 'new_installed') },
        { label: 'Drag or click new 3A fuse into glowing green Ghost Socket', done: Boolean(snap.workspace.fuseReplaced || fp?.mountedState === 'new_installed') }
      ];
    }
    case 'cap_swapped': {
      const cp = snap.workspace.physicalParts?.cap_dual;
      const detached = CAP_SWAP_WIRES.filter((wid) => e.wires[wid]?.status === 'detached').length;
      const unbolted = (cp?.mountingScrewsRemoved.length ?? 0) > 0;
      const pulled = Boolean(cp && cp.mountedState !== 'original');
      const installed = cp?.mountedState === 'new_installed';
      const missingCapNodes = installed ? getMissingOrMiswiredNodesForPart('cap_dual', snap) : [];
      return [
        { label: 'Unplug C, HERM & FAN wires off old cap', done: pulled || (installed ? detached === 0 : detached === CAP_SWAP_WIRES.length) },
        { label: 'Remove capacitor strap screw (5/16" Driver)', done: pulled || (installed ? !unbolted : unbolted) },
        { label: 'Pull old cap to salvage mat beside bag', done: pulled },
        { label: 'Order new 45/5 µF cap (Tablet [T] → Van Parts)', done: Boolean(cp?.stagedNew || installed) },
        { label: 'Drag or click new cap into green Ghost Socket', done: installed },
        { label: 'Fasten strap screw & reconnect C/HERM/FAN wires', done: installed && !unbolted && detached === 0 && missingCapNodes.length === 0 }
      ];
    }
    case 'contactor_swapped': {
      const cp = snap.workspace.physicalParts?.contactor;
      const detached = CONTACTOR_SWAP_WIRES.filter((wid) => e.wires[wid]?.status === 'detached').length;
      const mountOut = cp?.mountingScrewsRemoved.length ?? 0;
      const pulled = Boolean(cp && cp.mountedState !== 'original');
      const installed = cp?.mountedState === 'new_installed';
      const missingConNodes = installed ? getMissingOrMiswiredNodesForPart('contactor', snap) : [];
      return [
        { label: 'Unplug L1/L2/T1/T2 & Coil wires off old contactor', done: pulled || (installed ? detached === 0 : detached === CONTACTOR_SWAP_WIRES.length) },
        { label: 'Remove 2 contactor mount screws (5/16" Driver)', done: pulled || (installed ? mountOut === 0 : mountOut >= 2) },
        { label: 'Pull old contactor to salvage mat beside bag', done: pulled },
        { label: 'Order new C25 contactor (Tablet [T] → Van Parts)', done: Boolean(cp?.stagedNew || installed) },
        { label: 'Drag or click new contactor into green Ghost Socket', done: installed },
        { label: 'Fasten 2 mount screws & reconnect all wires', done: installed && mountOut === 0 && detached === 0 && missingConNodes.length === 0 }
      ];
    }
    case 'core_replaced':
      return [
        { label: 'Install new Schrader core (Van Parts)', done: ws.coreReplaced },
        { label: `Evacuate ≤ 500 µm (${Math.round(mc.vacuumMicrons)} µm)`, done: mc.vacuumMicrons <= 500 },
        { label: 'Run vacuum decay hold test', done: mc.vacuumDecayPassed || mc.vacuumDecayActive }
      ];
    case 'fry_door_opened':
      return [
        { label: 'Open Pitco SG14 front access door', done: Boolean(snap.fryer?.doorOpen) }
      ];
    case 'fry_probed_oc_mv':
      return [
        { label: 'Set gas knob to PILOT', done: snap.fryer?.gasKnob === 'PILOT' },
        { label: 'Set 3D Meter dial to mV DC', done: e.meterReading.mode === 'VDC_2000MV' },
        { label: 'Probe TP ↔ TH_TP (expect 550–750 mV OC)', done: snap.completedOnboardingSteps.includes('fry_probed_oc_mv') }
      ];
    case 'fry_probed_loaded_mv':
      return [
        { label: 'Turn gas knob to ON (main coil load)', done: snap.fryer?.gasKnob === 'ON' },
        { label: 'Set 3D Meter dial to mV DC', done: e.meterReading.mode === 'VDC_2000MV' },
        { label: 'Probe TP ↔ TH_TP or TH ↔ TH_TP', done: snap.completedOnboardingSteps.includes('fry_probed_loaded_mv') }
      ];
    case 'fry_probed_series_drop':
      return [
        { label: 'Set Meter dial to mV DC', done: e.meterReading.mode === 'VDC_2000MV' },
        { label: 'Probe across HL_1 ↔ HL_2 (or TSTAT_1 ↔ TSTAT_2)', done: snap.completedOnboardingSteps.includes('fry_probed_series_drop') }
      ];
    case 'fry_gas_off':
      return [
        { label: 'Shut off manual gas supply or set knob OFF', done: Boolean(snap.fryer && (!snap.fryer.gasSupplyOpen || snap.fryer.gasKnob === 'OFF')) }
      ];
    case 'fry_fault_repaired': {
      const f = snap.fryer;
      const activePitcoSwaps = getActivePitcoSwapParts(snap);
      if (activePitcoSwaps.length > 0) {
        const ws = snap.workspace;
        const allPulledOrNew = activePitcoSwaps.every((pk) => ws.physicalParts?.[pk]?.mountedState !== 'original');
        const allStagedOrNew = activePitcoSwaps.every(
          (pk) => ws.physicalParts?.[pk]?.stagedNew || ws.physicalParts?.[pk]?.mountedState === 'new_installed'
        );
        const allNewInstalled = activePitcoSwaps.every((pk) => ws.physicalParts?.[pk]?.mountedState === 'new_installed');
        const anyDetached = activePitcoSwaps.some((pk) =>
          PITCO_PART_WIRES[pk].some((wid) => e.wires[wid]?.status === 'detached')
        );
        const anyMiswired = ws.miswiredWireIds.some((wid) =>
          activePitcoSwaps.some((pk) => (PITCO_PART_WIRES[pk] as readonly string[]).includes(wid))
        );
        const names = activePitcoSwaps.map((pk) => PITCO_SWAP_PART_META[pk].shortName).join(' & ');
        return [
          {
            label: `Unplug leads & pull failed ${names}`,
            done: allPulledOrNew
          },
          {
            label: `Grab new ${names} (Tablet [T] → Van Parts → beside bag)`,
            done: allStagedOrNew
          },
          {
            label: `Snap new ${names} into glowing green Ghost Socket(s)`,
            done: allNewInstalled
          },
          {
            label: 'Reconnect all millivolt spade leads',
            done: allNewInstalled && !anyDetached && !anyMiswired
          },
          ...(f?.gasFittingsDisturbed
            ? [{ label: 'Soap-check gas valve union with [4] Soap (NFPA 54)', done: Boolean(f.gasLeakSoapChecked) }]
            : []),
          ...(f?.hiLimitTripped || snap.activeFaultIds.includes('pitco_tripped_hi_limit')
            ? [{
                label: `Reset ${PITCO_DIAGNOSTIC_THRESHOLDS.hiLimitTripF}°F Hi-Limit (cooled < ${PITCO_DIAGNOSTIC_THRESHOLDS.hiLimitResetBelowF}°F)`,
                done: Boolean(!f?.hiLimitTripped)
              }]
            : [])
        ];
      }
      return [
        { label: `Clear active fryer faults (${snap.activeFaultIds.length} remaining)`, done: snap.activeFaultIds.length === 0 },
        ...(f?.gasFittingsDisturbed
          ? [{ label: 'Soap-check gas valve union with [4] Soap (NFPA 54)', done: Boolean(f.gasLeakSoapChecked) }]
          : []),
        ...(f?.hiLimitTripped
          ? [{
              label: `Reset ${PITCO_DIAGNOSTIC_THRESHOLDS.hiLimitTripF}°F Hi-Limit (once cooled < ${PITCO_DIAGNOSTIC_THRESHOLDS.hiLimitResetBelowF}°F)`,
              done: !f.hiLimitTripped
            }]
          : [])
      ];
    }
    case 'fry_returned_to_service': {
      const f = snap.fryer;
      return [
        ...(f?.gasFittingsDisturbed
          ? [{ label: 'Soap-check disturbed gas valve union ([4] Soap)', done: Boolean(f.gasLeakSoapChecked) }]
          : []),
        { label: 'Gas supply ON & pilot lit', done: Boolean(f?.gasSupplyOpen && f?.pilotLit) },
        { label: 'Gas knob switched to ON', done: f?.gasKnob === 'ON' },
        { label: 'Drain valve closed & front door shut', done: Boolean(f?.drainValveClosed && !f?.doorOpen) },
        { label: 'Stow all tools — click "Stow All [X]"', done: !hasAnyToolDeployed(snap) },
        { label: 'Zip up Tool Bag — press [B] or click flap', done: !ws.bagOpen }
      ];
    }
    default:
      return [];
  }
}

export function getGeneralWrongRangeWarning(snap: SimSnapshot): string | null {
  const m = snap.electrical.meterReading;
  if (m.mode !== 'VAC_200') return null;
  const r = m.redNode ?? '';
  const b = m.blackNode ?? '';
  const touchingLine =
    (r === 'DISC_LINE_L1' || r === 'DISC_LINE_L2' || b === 'DISC_LINE_L1' || b === 'DISC_LINE_L2') ||
    (snap.electrical.disconnectClosed &&
      ((r === 'L1' && b === 'L2') || (r === 'L2' && b === 'L1') || (r === 'T1' && b === 'T2') || (r === 'T2' && b === 'T1')));
  if (touchingLine || m.isOverLimit) {
    return 'Switch meter to 600V~ first — currently VAC_200 (240V exceeds 200V range)';
  }
  return null;
}

function getLotoSubstep(snap: SimSnapshot, includePadlock: boolean): {
  beaconKey: string;
  beaconStyle: BeaconStyle;
  callout: string;
} {
  const ws = snap.workspace;
  const e = snap.electrical;
  if (!ws.disconnectDoorOpen && e.disconnectClosed) {
    return {
      beaconKey: 'disc_door',
      beaconStyle: 'default',
      callout: 'Click the 60A disconnect door to swing it open'
    };
  }
  if (e.disconnectClosed) {
    return {
      beaconKey: 'disc_handle',
      beaconStyle: 'default',
      callout: 'Click the black ON/OFF pull-out T-handle to pull it OUT'
    };
  }
  if (includePadlock && !e.lotoInstalled) {
    return {
      beaconKey: 'disc_hasp',
      beaconStyle: 'hasp',
      callout: 'Click the bottom steel padlock hasp to snap your red LOTO padlock'
    };
  }
  return {
    beaconKey: 'disc_hasp',
    beaconStyle: 'default',
    callout: '60A disconnect is safely pulled OUT'
  };
}

function resolveProbeTarget(
  pair: [string, string],
  snap: SimSnapshot,
  tapProbeTarget: 'red' | 'black'
): { nextNodeId: string; nextNodeLead: 'red' | 'black'; beaconKey: string; beaconStyle: BeaconStyle; callout: string } {
  const [nodeA, nodeB] = pair;
  const m = snap.electrical.meterReading;
  const redOnPair = m.redNode === nodeA || m.redNode === nodeB;
  const blkOnPair = m.blackNode === nodeA || m.blackNode === nodeB;

  if (!redOnPair) {
    const pick = blkOnPair && m.blackNode === nodeA ? nodeB : nodeA;
    return {
      nextNodeId: pick,
      nextNodeLead: 'red',
      beaconKey: pick,
      beaconStyle: 'red',
      callout: `NEXT: Touch ${shortNodeLabel(pick)} with RED probe`
    };
  }

  const other = m.redNode === nodeA ? nodeB : nodeA;
  const lead: 'red' | 'black' = blkOnPair ? tapProbeTarget : 'black';
  const nextNode = blkOnPair && lead === 'red' ? m.redNode! : other;
  return {
    nextNodeId: nextNode,
    nextNodeLead: lead,
    beaconKey: nextNode,
    beaconStyle: lead === 'red' ? 'red' : 'black',
    callout: `NEXT: Touch ${shortNodeLabel(nextNode)} with ${lead === 'red' ? 'RED' : 'BLK'} probe`
  };
}

interface PartSwapGuidance {
  beaconKey: string | null;
  batchTargetIds: string[];
  batchMicroLabel: string | null;
  substepCallout: string;
  requiredDockTool: 'driver' | null;
  wrongTerminalWarning?: string | null;
}

function getAttachedNodesForPart(part: 'cap_dual' | 'contactor', snap: SimSnapshot): string[] {
  const wireIds = part === 'cap_dual' ? CAP_SWAP_WIRES : CONTACTOR_SWAP_WIRES;
  const nodeFilter =
    part === 'cap_dual'
      ? new Set(['CAP_C', 'CAP_HERM', 'CAP_FAN'])
      : new Set(['L1', 'L2', 'T1', 'T2', 'COIL_A', 'COIL_B', 'SEC_C']);
  const nodes = new Set<string>();
  for (const wid of wireIds) {
    const spec = WIRE_ENDPOINT_SPECS[wid];
    const ws = snap.electrical.wires[wid];
    if (!spec || !ws || ws.status === 'detached') continue;
    const f = ws.fromNodeId ?? spec.fromDefault;
    const t = ws.toNodeId ?? spec.toDefault;
    if (f && nodeFilter.has(f)) nodes.add(f === 'SEC_C' ? 'COIL_B' : f);
    if (t && nodeFilter.has(t)) nodes.add(t === 'SEC_C' ? 'COIL_B' : t);
  }
  return Array.from(nodes);
}

function getMissingOrMiswiredNodesForPart(part: 'cap_dual' | 'contactor', snap: SimSnapshot): string[] {
  const wireIds = part === 'cap_dual' ? CAP_SWAP_WIRES : CONTACTOR_SWAP_WIRES;
  const nodeFilter =
    part === 'cap_dual'
      ? new Set(['CAP_C', 'CAP_HERM', 'CAP_FAN'])
      : new Set(['L1', 'L2', 'T1', 'T2', 'COIL_A', 'COIL_B']);
  const nodes = new Set<string>();
  for (const wid of wireIds) {
    const spec = WIRE_ENDPOINT_SPECS[wid];
    const ws = snap.electrical.wires[wid];
    if (!spec || !ws) continue;
    const f = ws.fromNodeId ?? spec.fromDefault;
    const t = ws.toNodeId ?? spec.toDefault;
    const ok =
      ws.status !== 'detached' &&
      ((f === spec.fromDefault && t === spec.toDefault) ||
        (f === spec.toDefault && t === spec.fromDefault));
    if (!ok) {
      if (nodeFilter.has(spec.fromDefault)) nodes.add(spec.fromDefault);
      if (nodeFilter.has(spec.toDefault)) nodes.add(spec.toDefault);
    }
  }
  return Array.from(nodes);
}

function resolveCarrierPartSwapGuidance(
  part: CarrierSwapPartKey,
  snap: SimSnapshot,
  selectedSwapPart: SwappablePartKey | null
): PartSwapGuidance | null {
  const ws = snap.workspace;
  const pp = ws.physicalParts?.[part];
  if (!pp) return null;

  const meta = {
    fuse_3a: {
      short: '3A fuse',
      oldKey: 'fuse_3a_atc',
      newKey: 'new_part_fuse_3a',
      ghostKey: 'fuse_ghost_socket',
      vanLabel: 'Grab New 3A ATC Fuse'
    },
    cap_dual: {
      short: '45/5 µF cap',
      oldKey: 'cap_dual_45_5',
      newKey: 'new_part_cap_dual',
      ghostKey: 'cap_ghost_socket',
      vanLabel: 'Grab New 45/5 µF Cap'
    },
    contactor: {
      short: 'C25 contactor',
      oldKey: 'contactor_c25',
      newKey: 'new_part_contactor',
      ghostKey: 'contactor_ghost_socket',
      vanLabel: 'Grab New C25 Contactor'
    }
  }[part];

  if (!ws.bagPlaced) {
    return {
      beaconKey: 'bag_ring',
      batchTargetIds: [],
      batchMicroLabel: null,
      substepCallout: `Set down your Tool Bag first so parts have a clean staging zone`,
      requiredDockTool: null
    };
  }

  // Phase A: Original part still mounted -> unplug wires -> remove mount screws -> pull old part
  if (pp.mountedState === 'original') {
    if (part !== 'fuse_3a') {
      const attached = getAttachedNodesForPart(part, snap);
      if (attached.length > 0) {
        return {
          beaconKey: attached[0],
          batchTargetIds: attached,
          batchMicroLabel: `Unplug ${meta.short} wires (${attached.length} terminals left)`,
          substepCallout: `Step 1: Unplug all wires from the glowing ${meta.short} terminals (${attached.map(shortNodeLabel).join(', ')})`,
          requiredDockTool: null
        };
      }
      const remainingScrews = pp.requiredMountingScrews.filter((s) => !pp.mountingScrewsRemoved.includes(s));
      if (remainingScrews.length > 0) {
        return {
          beaconKey: remainingScrews[0],
          batchTargetIds: remainingScrews,
          batchMicroLabel:
            remainingScrews.length === 1
              ? `1× Mount Screw — Remove`
              : `${remainingScrews.length}× Mount Screws — Remove`,
          substepCallout: `Step 2: Use 5/16" Driver [1] to loosen ${remainingScrews.length} mounting screw(s)`,
          requiredDockTool: ws.activeToolId?.startsWith('driver_') ? null : 'driver'
        };
      }
    }
    return {
      beaconKey: meta.oldKey,
      batchTargetIds: [],
      batchMicroLabel: part === 'fuse_3a' ? 'Click to pull blown 3A fuse' : `Click to pull failed ${meta.short}`,
      substepCallout:
        part === 'fuse_3a'
          ? 'Step 1: Click the blown 3A fuse to pull it out onto the salvage mat beside your bag and reveal the green Ghost Socket'
          : `Pull the failed ${meta.short} — it lands on the salvage mat beside your bag and reveals the green Ghost Socket`,
      requiredDockTool: null
    };
  }

  // Phase B: Empty Ghost Socket -> order new part into New Part Box beside bag -> drag or click into Ghost Socket
  if (pp.mountedState === 'removed') {
    if (!pp.stagedNew) {
      return {
        beaconKey: 'tablet',
        batchTargetIds: [],
        batchMicroLabel: null,
        substepCallout:
          part === 'fuse_3a'
            ? 'Step 2: Open Tablet [T] → Van Parts → Grab New 3A ATC Fuse (spawns in the New Part Box beside your Tool Bag)'
            : `Open Tablet [T] → Van Parts → ${meta.vanLabel} (spawns in the New Part Box beside your Tool Bag)`,
        requiredDockTool: null
      };
    }
    if (selectedSwapPart === part) {
      return {
        beaconKey: meta.ghostKey,
        batchTargetIds: [],
        batchMicroLabel: `${meta.short} Ghost Socket — Click to Snap In`,
        substepCallout:
          part === 'fuse_3a'
            ? 'Step 3: Holding new 3A fuse — click (or drag into) the glowing green Ghost Socket to snap it in!'
            : `Holding new ${meta.short} — click (or drag into) the glowing green Ghost Socket to snap it in!`,
        requiredDockTool: null
      };
    }
    return {
      beaconKey: meta.newKey,
      batchTargetIds: [],
      batchMicroLabel: `New ${meta.short} — Drag or Click to Install`,
      substepCallout:
        part === 'fuse_3a'
          ? 'Step 3: Drag the new 3A fuse from the box beside your bag into the green Ghost Socket (or click it, then click the socket)'
          : `Drag the new ${meta.short} from the box beside your bag into the green Ghost Socket (or click it, then click the socket)`,
      requiredDockTool: null
    };
  }

  // Phase C: New part installed -> fasten mount screws & reconnect wires
  if (part !== 'fuse_3a') {
    if (pp.mountingScrewsRemoved.length > 0) {
      return {
        beaconKey: pp.mountingScrewsRemoved[0],
        batchTargetIds: [...pp.mountingScrewsRemoved],
        batchMicroLabel: `Fasten ${pp.mountingScrewsRemoved.length}× Mount Screw(s)`,
        substepCallout: `Use 5/16" Driver [1] to tighten the ${pp.mountingScrewsRemoved.length} mounting screw(s) on the new ${meta.short}`,
        requiredDockTool: ws.activeToolId?.startsWith('driver_') ? null : 'driver'
      };
    }
    const miswiredDetails: Array<{ wireId: string; wrongNode: string; cue: WireTargetCue }> = [];
    const detachedWires: Array<{ wireId: string; targetNode: string; cue: WireTargetCue }> = [];
    const wireIds = part === 'cap_dual' ? CAP_SWAP_WIRES : CONTACTOR_SWAP_WIRES;
    const nodeFilter =
      part === 'cap_dual'
        ? new Set(['CAP_C', 'CAP_HERM', 'CAP_FAN'])
        : new Set(['L1', 'L2', 'T1', 'T2', 'COIL_A', 'COIL_B']);
    for (const wid of wireIds) {
      const spec = WIRE_ENDPOINT_SPECS[wid];
      const ws = snap.electrical.wires[wid];
      const cue = getWireTargetCue(wid);
      if (!spec || !ws || !cue) continue;
      if (ws.status === 'detached') {
        // Strictly highlight the UNCONNECTED end (never the already-anchored end!)
        const rawUnconnected =
          ws.fromNodeId === null
            ? spec.fromDefault
            : ws.toNodeId === null
              ? spec.toDefault
              : nodeFilter.has(spec.toDefault)
                ? spec.toDefault
                : spec.fromDefault;
        const tgt = nodeFilter.has(rawUnconnected)
          ? rawUnconnected
          : nodeFilter.has(spec.toDefault)
            ? spec.toDefault
            : nodeFilter.has(spec.fromDefault)
              ? spec.fromDefault
              : cue.expectedNode;
        detachedWires.push({ wireId: wid, targetNode: tgt, cue });
      } else {
        const f = ws.fromNodeId ?? spec.fromDefault;
        const t = ws.toNodeId ?? spec.toDefault;
        const ok =
          (f === spec.fromDefault && t === spec.toDefault) ||
          (f === spec.toDefault && t === spec.fromDefault);
        if (!ok) {
          const wrongNode =
            nodeFilter.has(t) && t !== spec.toDefault && t !== spec.fromDefault
              ? t
              : nodeFilter.has(f) && f !== spec.fromDefault && f !== spec.toDefault
                ? f
                : nodeFilter.has(t)
                  ? t
                  : f;
          miswiredDetails.push({
            wireId: wid,
            wrongNode,
            cue
          });
        }
      }
    }
    if (miswiredDetails.length > 0) {
      const m = miswiredDetails[0];
      const wLabel = shortNodeLabel(m.wrongNode);
      const msg = `Wrong terminal: ${m.cue.colorName} (${m.cue.expectedLabel}) wire is on ${wLabel} — click ${wLabel} to lift it and move to ${m.cue.expectedLabel}!`;
      return {
        beaconKey: m.wrongNode,
        batchTargetIds: [m.wrongNode],
        batchMicroLabel: 'Wrong terminal — click to move wire',
        substepCallout: msg,
        wrongTerminalWarning: msg,
        requiredDockTool: null
      };
    }
    if (detachedWires.length > 0) {
      const uniqueTargets = Array.from(new Set(detachedWires.map((d) => d.targetNode)));
      const next = detachedWires[0];
      const capHint = part === 'cap_dual' ? ' (C takes Red + Black)' : '';
      return {
        beaconKey: next.targetNode,
        batchTargetIds: uniqueTargets,
        batchMicroLabel: `Reconnect ${meta.short} wires (${detachedWires.length} left)`,
        substepCallout: `Click glowing ${shortNodeLabel(next.targetNode)} to land ${next.cue.colorName} (${next.cue.expectedLabel}) wire — ${detachedWires.length} wire(s) left${capHint}`,
        requiredDockTool: null
      };
    }
    const missingNodes = getMissingOrMiswiredNodesForPart(part, snap);
    if (missingNodes.length > 0) {
      return {
        beaconKey: missingNodes[0],
        batchTargetIds: missingNodes,
        batchMicroLabel: `Reconnect ${meta.short} wires (${missingNodes.length} left)`,
        substepCallout: `Reconnect matching wires onto ${missingNodes.map(shortNodeLabel).join(', ')} — open Photos (N) or Tablet [T] → Photos → Pin Reference (draggable & resizable)!`,
        requiredDockTool: null
      };
    }
  }

  return null;
}

function getActivePitcoSwapParts(snap: SimSnapshot): PitcoSwapPartKey[] {
  const parts = new Set<PitcoSwapPartKey>();
  for (const fid of snap.activeFaultIds) {
    const mapped = PITCO_FAULT_TO_SWAP_PART[fid];
    if (mapped) parts.add(mapped);
  }
  for (const pk of PITCO_SWAP_PART_KEYS) {
    const pp = snap.workspace.physicalParts?.[pk];
    if (!pp) continue;
    if (pp.mountedState === 'removed' || pp.stagedNew) {
      parts.add(pk);
    } else if (pp.mountedState === 'new_installed') {
      const anyDetached = PITCO_PART_WIRES[pk].some((wid) => snap.electrical.wires[wid]?.status === 'detached');
      const anyMiswired = snap.workspace.miswiredWireIds.some((wid) =>
        (PITCO_PART_WIRES[pk] as readonly string[]).includes(wid)
      );
      if (anyDetached || anyMiswired) parts.add(pk);
    }
  }
  return Array.from(parts);
}

function getAttachedPitcoNodesForPart(part: PitcoSwapPartKey, snap: SimSnapshot): string[] {
  const wireIds = PITCO_PART_WIRES[part];
  const partTerms = new Set<string>(PITCO_PART_TERMINALS[part]);
  const nodes = new Set<string>();
  for (const wid of wireIds) {
    const spec = PITCO_WIRE_ENDPOINT_SPECS[wid];
    const ws = snap.electrical.wires[wid];
    if (!spec || !ws || ws.status === 'detached') continue;
    const f = ws.fromNodeId ?? spec.fromDefault;
    const t = ws.toNodeId ?? spec.toDefault;
    if (partTerms.size === 0) {
      // Thermopile leads terminate on gas valve TP / TH_TP
      if (t) nodes.add(t);
    } else {
      if (f && partTerms.has(f)) nodes.add(f);
      if (t && partTerms.has(t)) nodes.add(t);
    }
  }
  return Array.from(nodes);
}

function resolvePitcoPartSwapGuidance(
  part: PitcoSwapPartKey,
  snap: SimSnapshot,
  selectedSwapPart: SwappablePartKey | null
): PartSwapGuidance | null {
  const ws = snap.workspace;
  const pp = ws.physicalParts?.[part];
  if (!pp) return null;
  const meta = PITCO_SWAP_PART_META[part];

  if (!ws.bagPlaced) {
    return {
      beaconKey: 'bag_ring',
      batchTargetIds: [],
      batchMicroLabel: null,
      substepCallout: 'Set down your Tool Bag first so replacement fryer parts have a clean staging box',
      requiredDockTool: null
    };
  }

  if (pp.mountedState === 'original') {
    const attached = getAttachedPitcoNodesForPart(part, snap);
    if (attached.length > 0) {
      return {
        beaconKey: attached[0],
        batchTargetIds: attached,
        batchMicroLabel: `Unplug ${meta.shortName} leads (${attached.length} left)`,
        substepCallout: `Unplug millivolt lead(s) from ${meta.shortName}: ${attached.map(shortNodeLabel).join(', ')}`,
        requiredDockTool: null
      };
    }
    return {
      beaconKey: part,
      batchTargetIds: [],
      batchMicroLabel: `Click to pull failed ${meta.shortName}`,
      substepCallout: `Pull the failed ${meta.shortName} to the salvage mat beside your bag to reveal the green Ghost Socket`,
      requiredDockTool: null
    };
  }

  if (pp.mountedState === 'removed') {
    if (!pp.stagedNew) {
      return {
        beaconKey: 'tablet',
        batchTargetIds: [],
        batchMicroLabel: null,
        substepCallout: `Open Tablet [T] → Van Parts → ${meta.vanLabel} (spawns beside your Tool Bag)`,
        requiredDockTool: null
      };
    }
    if (selectedSwapPart === part) {
      return {
        beaconKey: meta.ghostKey,
        batchTargetIds: [],
        batchMicroLabel: `${meta.shortName} Ghost Socket — Click to Snap In`,
        substepCallout: `Holding new ${meta.shortName} — click (or drag into) the glowing green Ghost Socket to snap it in!`,
        requiredDockTool: null
      };
    }
    return {
      beaconKey: meta.newKey,
      batchTargetIds: [],
      batchMicroLabel: `New ${meta.shortName} — Drag or Click to Install`,
      substepCallout: `Drag the new ${meta.shortName} from the box beside your bag into the green Ghost Socket (or click it, then click the socket)`,
      requiredDockTool: null
    };
  }

  // New part installed -> check for miswired or detached leads
  const wireIds = PITCO_PART_WIRES[part];
  const partTerms = new Set<string>(PITCO_PART_TERMINALS[part]);
  for (const wid of wireIds) {
    const spec = PITCO_WIRE_ENDPOINT_SPECS[wid];
    const wst = snap.electrical.wires[wid];
    const cue = getWireTargetCue(wid);
    if (!spec || !wst || !cue) continue;
    if (wst.status === 'detached') {
      const targetNode =
        wst.toNodeId === null
          ? spec.toDefault
          : wst.fromNodeId === null
            ? spec.fromDefault
            : partTerms.size > 0 && partTerms.has(spec.toDefault)
              ? spec.toDefault
              : spec.fromDefault;
      return {
        beaconKey: targetNode,
        batchTargetIds: [targetNode],
        batchMicroLabel: `Reconnect ${cue.shortLabel} → ${shortNodeLabel(targetNode)}`,
        substepCallout: `Reconnect ${cue.shortLabel} onto glowing ${shortNodeLabel(targetNode)}`,
        requiredDockTool: null
      };
    }
    const f = wst.fromNodeId ?? spec.fromDefault;
    const t = wst.toNodeId ?? spec.toDefault;
    const ok =
      (f === spec.fromDefault && t === spec.toDefault) ||
      (f === spec.toDefault && t === spec.fromDefault);
    if (!ok) {
      const wrongNode = t !== spec.toDefault && t !== spec.fromDefault ? t : f;
      const msg = `Wrong terminal: ${cue.shortLabel} is on ${shortNodeLabel(wrongNode)} — click to lift & move to ${cue.expectedLabel}!`;
      return {
        beaconKey: wrongNode,
        batchTargetIds: [wrongNode],
        batchMicroLabel: 'Wrong terminal — click to move lead',
        substepCallout: msg,
        wrongTerminalWarning: msg,
        requiredDockTool: null
      };
    }
  }

  return null;
}

export function getActiveObjective(
  snap: SimSnapshot,
  tapProbeTarget: 'red' | 'black',
  selectedSwapPart: SwappablePartKey | null = null
): ActiveObjectiveInfo | null {
  const steps = snap.ticket.onboardingSteps;
  if (!snap.ticket.isOnboarding || !steps || steps.length === 0) return null;

  const doneSet = new Set(snap.completedOnboardingSteps);
  const stepIndex = steps.findIndex((s) => !doneSet.has(s.checkKey));
  if (stepIndex === -1) return null;

  const current = steps[stepIndex];
  const checkKey = current.checkKey;
  const ws = snap.workspace;
  const e = snap.electrical;
  const currentMode = e.meterReading.mode;

  let beaconKey: string | null = null;
  let batchTargetIds: string[] = [];
  let batchMicroLabel: string | null = null;
  let beaconStyle: BeaconStyle = 'default';
  let substepCallout: string | null = null;
  let requiredMeterModes: MeterMode[] | null = null;
  let recommendedMeterMode: MeterMode | null = null;
  let requiredDockTool: 'driver' | 'meter' | 'manifold' | 'soap' | 'photo' | 'stow' | null = null;
  let targetNodes: [string, string] | null = null;
  let nextNodeId: string | null = null;
  let nextNodeLead: 'red' | 'black' | null = null;
  let swapWrongTerminalWarning: string | null = null;

  switch (checkKey) {
    case 'bag_placed':
      beaconKey = 'bag_ring';
      substepCallout = 'Click the glowing ground ring (or press B) to set down your tool bag';
      break;
    case 'driver_equipped':
      requiredDockTool = 'driver';
      if (ws.bagOpen) {
        beaconKey = 'bag_tool_driver';
        batchMicroLabel = '5/16" Driver — Grab';
        substepCallout = 'Click the glowing 5/16" Nut Driver inside your open bag (or press 1)';
      } else {
        beaconKey = 'bag_body';
        substepCallout = 'Open your tool bag and grab the 5/16" nut driver (or press 1)';
      }
      break;
    case 'elec_panel_removed':
      if (ws.elecScrewsRemoved.length < 4) {
        if (!ws.activeToolId?.startsWith('driver_')) {
          requiredDockTool = 'driver';
        }
        if (ws.bagOpen && !ws.activeToolId?.startsWith('driver_')) {
          beaconKey = 'bag_tool_driver';
          batchMicroLabel = '5/16" Driver — Grab';
          substepCallout = 'Click the glowing 5/16" Nut Driver inside your open bag (or press 1)';
        } else {
          const remaining = ELEC_SCREW_IDS.filter((id) => !ws.elecScrewsRemoved.includes(id));
          beaconKey = remaining[0] ?? 'SCREW_ELEC_1';
          batchTargetIds = [...remaining];
          batchMicroLabel =
            remaining.length === 1
              ? '1× 5/16" Screw — Remove'
              : `${remaining.length}× 5/16" Screws — Remove`;
          substepCallout = `Remove remaining ${remaining.length} × 5/16" hex screws`;
        }
      } else {
        beaconKey = 'elec_cover';
        batchMicroLabel = 'Electrical Cover — Lift Off';
        substepCallout = 'Click the electrical access cover to lift it off';
      }
      break;
    case 'disc_off_loto': {
      const sub = getLotoSubstep(snap, true);
      beaconKey = sub.beaconKey;
      beaconStyle = sub.beaconStyle;
      substepCallout = sub.callout;
      break;
    }
    case 'lab_disc_off': {
      const sub = getLotoSubstep(snap, false);
      beaconKey = sub.beaconKey;
      beaconStyle = sub.beaconStyle;
      substepCallout = sub.callout;
      break;
    }
    case 'live_dead_live': {
      if (!ws.activeToolId?.startsWith('meter_')) requiredDockTool = 'meter';
      requiredMeterModes = ['VAC_600', 'VAC_LOZ'];
      recommendedMeterMode = 'VAC_600';
      if (!e.liveDeadLive.testedKnownLiveBefore || e.liveDeadLive.testedTargetDead) {
        targetNodes = ['DISC_LINE_L1', 'DISC_LINE_L2'];
      } else {
        targetNodes = ['L1', 'L2'];
      }
      if (ws.bagOpen && !ws.activeToolId?.startsWith('meter_')) {
        beaconKey = 'bag_tool_meter';
        batchMicroLabel = '3D Multimeter — Grab';
        substepCallout = 'Click the glowing 3D Multimeter inside your open bag (or press 2)';
      } else {
        const p = resolveProbeTarget(targetNodes, snap, tapProbeTarget);
        beaconKey = p.beaconKey;
        beaconStyle = p.beaconStyle;
        nextNodeId = p.nextNodeId;
        nextNodeLead = p.nextNodeLead;
        substepCallout = p.callout;
      }
      break;
    }
    case 'schematic_opened':
      if (getApplianceKind(snap.applianceId) === 'pitco_sg14') {
        beaconKey = snap.fryer?.doorOpen ? 'gas_valve' : 'fryer_door';
        substepCallout = snap.fryer?.doorOpen
          ? 'Press [L] (or click "L: Schematic" on the bottom bar) to open the 2D Millivolt Ladder'
          : 'Open the Pitco SG14 front door first to inspect the control bay';
      } else {
        beaconKey = ws.elecPanelRemoved ? 'cover_schematic' : 'elec_cover';
        substepCallout = ws.elecPanelRemoved
          ? 'Click the wiring diagram sticker on the removed cover (or press L)'
          : 'Remove the electrical cover first to see its wiring diagram';
      }
      break;
    case 'probed_coil': {
      if (!ws.activeToolId?.startsWith('meter_')) requiredDockTool = 'meter';
      requiredMeterModes = ['VAC_600', 'VAC_200', 'VAC_LOZ'];
      recommendedMeterMode = 'VAC_600';
      targetNodes = ['COIL_A', 'COIL_B'];
      if (ws.bagOpen && !ws.activeToolId?.startsWith('meter_')) {
        beaconKey = 'bag_tool_meter';
        batchMicroLabel = '3D Multimeter — Grab';
        substepCallout = 'Click the glowing 3D Multimeter inside your open bag (or press 2)';
      } else {
        const p = resolveProbeTarget(targetNodes, snap, tapProbeTarget);
        beaconKey = p.beaconKey;
        beaconStyle = p.beaconStyle;
        nextNodeId = p.nextNodeId;
        nextNodeLead = p.nextNodeLead;
        substepCallout = p.callout;
      }
      break;
    }
    case 'probed_l1_t1': {
      if (!ws.activeToolId?.startsWith('meter_')) requiredDockTool = 'meter';
      requiredMeterModes = ['VAC_600', 'VAC_200', 'VAC_LOZ'];
      recommendedMeterMode = 'VAC_600';
      targetNodes = ['L1', 'T1'];
      if (ws.bagOpen && !ws.activeToolId?.startsWith('meter_')) {
        beaconKey = 'bag_tool_meter';
        batchMicroLabel = '3D Multimeter — Grab';
        substepCallout = 'Click the glowing 3D Multimeter inside your open bag (or press 2)';
      } else {
        const p = resolveProbeTarget(targetNodes, snap, tapProbeTarget);
        beaconKey = p.beaconKey;
        beaconStyle = p.beaconStyle;
        nextNodeId = p.nextNodeId;
        nextNodeLead = p.nextNodeLead;
        substepCallout = p.callout;
      }
      break;
    }
    case 'wiring_photo_snapped':
      beaconKey = null;
      requiredDockTool = 'photo';
      substepCallout = 'Click "Photo [P]" on the bottom bar (or press [P]) to capture your Before Wiring Photo';
      break;
    case 'verify_dead_0v': {
      if (e.disconnectClosed || !e.lotoInstalled) {
        const sub = getLotoSubstep(snap, true);
        beaconKey = sub.beaconKey;
        beaconStyle = sub.beaconStyle;
        substepCallout = sub.callout;
      } else {
        if (!ws.activeToolId?.startsWith('meter_')) requiredDockTool = 'meter';
        requiredMeterModes = ['VAC_600', 'VAC_200', 'VAC_LOZ'];
        recommendedMeterMode = 'VAC_600';
        targetNodes = ['L1', 'L2'];
        if (ws.bagOpen && !ws.activeToolId?.startsWith('meter_')) {
          beaconKey = 'bag_tool_meter';
          batchMicroLabel = '3D Multimeter — Grab';
          substepCallout = 'Click the glowing 3D Multimeter inside your open bag (or press 2)';
        } else {
          const p = resolveProbeTarget(targetNodes, snap, tapProbeTarget);
          beaconKey = p.beaconKey;
          beaconStyle = p.beaconStyle;
          nextNodeId = p.nextNodeId;
          nextNodeLead = p.nextNodeLead;
          substepCallout = `Verify 0V dead before touching capacitor: ${p.callout}`;
        }
      }
      break;
    }
    case 'cap_discharged': {
      if (e.disconnectClosed || !e.lotoInstalled) {
        const sub = getLotoSubstep(snap, true);
        beaconKey = sub.beaconKey;
        beaconStyle = sub.beaconStyle;
        substepCallout = sub.callout;
      } else if (!ws.activeToolId?.startsWith('driver_')) {
        requiredDockTool = 'driver';
        beaconKey = 'CAP_C';
        batchTargetIds = ['CAP_C', 'CAP_HERM'];
        batchMicroLabel = 'Bridge C ↔ HERM — Equip Driver [1]';
        substepCallout = 'Equip Insulated Driver / Discharge Tool [1] (or click [BLD] on Meter) to discharge C ↔ HERM then C ↔ FAN';
      } else if (!e.capDischargeLegs.hermDischarged) {
        beaconKey = 'CAP_HERM';
        batchTargetIds = ['CAP_C', 'CAP_HERM'];
        batchMicroLabel = 'Bridge C ↔ HERM — Click to Discharge';
        substepCallout = '1/2: Click glowing C or HERM terminal with Insulated Driver [1] to bridge & discharge C ↔ HERM';
      } else {
        beaconKey = 'CAP_FAN';
        batchTargetIds = ['CAP_C', 'CAP_FAN'];
        batchMicroLabel = 'Bridge C ↔ FAN — Click to Discharge';
        substepCallout = '2/2: Click glowing C or FAN terminal with Insulated Driver [1] to bridge & discharge C ↔ FAN';
      }
      break;
    }
    case 'tested_cap':
    case 'lab_cap_skewed':
    case 'lab_cap_isolated': {
      if (!ws.activeToolId?.startsWith('meter_')) requiredDockTool = 'meter';
      requiredMeterModes = ['CAP_UF'];
      recommendedMeterMode = 'CAP_UF';
      targetNodes = ['CAP_C', 'CAP_HERM'];
      if (ws.bagOpen && !ws.activeToolId?.startsWith('meter_')) {
        beaconKey = 'bag_tool_meter';
        batchMicroLabel = '3D Multimeter — Grab';
        substepCallout = 'Click the glowing 3D Multimeter inside your open bag (or press 2)';
      } else if (e.wires.W_HERM_COMPS?.status !== 'detached') {
        const p = resolveProbeTarget(targetNodes, snap, tapProbeTarget);
        beaconKey = 'CAP_HERM';
        beaconStyle = p.beaconStyle;
        nextNodeId = p.nextNodeId;
        nextNodeLead = p.nextNodeLead;
        substepCallout = 'Click [BLD] to bleed safely, then [ISO] to detach HERM before measuring µF';
      } else {
        const p = resolveProbeTarget(targetNodes, snap, tapProbeTarget);
        beaconKey = p.beaconKey;
        beaconStyle = p.beaconStyle;
        nextNodeId = p.nextNodeId;
        nextNodeLead = p.nextNodeLead;
        substepCallout = p.callout;
      }
      break;
    }
    case 'lab_ghost_10m': {
      if (!ws.activeToolId?.startsWith('meter_')) requiredDockTool = 'meter';
      requiredMeterModes = ['VAC_600', 'VAC_200'];
      recommendedMeterMode = 'VAC_600';
      targetNodes = ['GHOST_FLOAT', 'GND'];
      const p = resolveProbeTarget(targetNodes, snap, tapProbeTarget);
      beaconKey = p.beaconKey;
      beaconStyle = p.beaconStyle;
      nextNodeId = p.nextNodeId;
      nextNodeLead = p.nextNodeLead;
      const onGhost =
        (e.meterReading.redNode === 'GHOST_FLOAT' || e.meterReading.blackNode === 'GHOST_FLOAT') &&
        (e.meterReading.redNode === 'GND' || e.meterReading.blackNode === 'GND');
      substepCallout = onGhost
        ? p.callout
        : 'Press [L] to open 2D Ladder → click "Probe Ghost Trap" in VAC mode';
      break;
    }
    case 'lab_ghost_loz': {
      if (!ws.activeToolId?.startsWith('meter_')) requiredDockTool = 'meter';
      requiredMeterModes = ['VAC_LOZ'];
      recommendedMeterMode = 'VAC_LOZ';
      targetNodes = ['GHOST_FLOAT', 'GND'];
      const p = resolveProbeTarget(targetNodes, snap, tapProbeTarget);
      beaconKey = p.beaconKey;
      beaconStyle = p.beaconStyle;
      nextNodeId = p.nextNodeId;
      nextNodeLead = p.nextNodeLead;
      substepCallout = p.callout;
      break;
    }
    case 'lab_fuse_popped': {
      if (!ws.activeToolId?.startsWith('meter_')) requiredDockTool = 'meter';
      requiredMeterModes = ['OHMS_200', 'OHMS_20K', 'CONT'];
      recommendedMeterMode = 'OHMS_200';
      targetNodes = ['DISC_LINE_L1', 'DISC_LINE_L2'];
      if (ws.bagOpen && !ws.activeToolId?.startsWith('meter_')) {
        beaconKey = 'bag_tool_meter';
        batchMicroLabel = '3D Multimeter — Grab';
        substepCallout = 'Click the glowing 3D Multimeter inside your open bag (or press 2)';
      } else {
        const p = resolveProbeTarget(targetNodes, snap, tapProbeTarget);
        beaconKey = p.beaconKey;
        beaconStyle = p.beaconStyle;
        nextNodeId = p.nextNodeId;
        nextNodeLead = p.nextNodeLead;
        substepCallout = p.callout;
      }
      break;
    }
    case 'lab_fuse_replaced':
      if (!ws.activeToolId?.startsWith('meter_')) requiredDockTool = 'meter';
      beaconKey = 'meter_dial';
      batchMicroLabel = 'Meter [CLM/FUSE] — Replace Fuse';
      substepCallout = 'Click [CLM/FUSE] on the 3D Meter (or Replace Fuse in the Mini-Meter)';
      break;
    case 'lab_clamp_bundle':
    case 'lab_clamp_single':
      if (!ws.activeToolId?.startsWith('meter_')) requiredDockTool = 'meter';
      requiredMeterModes = ['AMPS_CLAMP'];
      recommendedMeterMode = 'AMPS_CLAMP';
      beaconKey = 'meter_dial';
      substepCallout =
        checkKey === 'lab_clamp_bundle'
          ? 'Switch meter to A~ and clamp BUNDLE_L1_L2'
          : 'Cycle clamp to single conductor W_T1_COMPC';
      break;
    case 'fuse_replaced': {
      const g = resolveCarrierPartSwapGuidance('fuse_3a', snap, selectedSwapPart);
      if (g) {
        beaconKey = g.beaconKey;
        batchTargetIds = g.batchTargetIds;
        batchMicroLabel = g.batchMicroLabel;
        substepCallout = g.substepCallout;
        requiredDockTool = g.requiredDockTool;
      }
      break;
    }
    case 'cap_swapped': {
      const g = resolveCarrierPartSwapGuidance('cap_dual', snap, selectedSwapPart);
      if (g) {
        beaconKey = g.beaconKey;
        batchTargetIds = g.batchTargetIds;
        batchMicroLabel = g.batchMicroLabel;
        substepCallout = g.substepCallout;
        requiredDockTool = g.requiredDockTool;
        if (g.wrongTerminalWarning) swapWrongTerminalWarning = g.wrongTerminalWarning;
      }
      break;
    }
    case 'contactor_swapped': {
      const g = resolveCarrierPartSwapGuidance('contactor', snap, selectedSwapPart);
      if (g) {
        beaconKey = g.beaconKey;
        batchTargetIds = g.batchTargetIds;
        batchMicroLabel = g.batchMicroLabel;
        substepCallout = g.substepCallout;
        requiredDockTool = g.requiredDockTool;
        if (g.wrongTerminalWarning) swapWrongTerminalWarning = g.wrongTerminalWarning;
      }
      break;
    }
    case 'manifold_connected':
      if (!ws.activeToolId?.startsWith('manifold_')) requiredDockTool = 'manifold';
      if (ws.bagOpen && !ws.activeToolId?.startsWith('manifold_')) {
        beaconKey = 'bag_tool_manifold';
        batchMicroLabel = '3D Manifold — Grab';
        substepCallout = 'Click the glowing 3D Manifold inside your open bag (or press 3)';
      } else if (!snap.thermo.manifoldConnected.suction) {
        beaconKey = 'valve_suction';
        substepCallout = 'Connect Blue Suction hose to the 7/8" suction service valve';
      } else if (!snap.thermo.manifoldConnected.liquid) {
        beaconKey = 'valve_liquid';
        substepCallout = 'Connect Red Liquid hose to the 3/8" liquid service valve';
      } else {
        beaconKey = 'manifold_wheel_low';
        substepCallout = 'Click the Blue handwheel to purge the manifold hoses';
      }
      break;
    case 'soap_applied':
      if (!ws.activeToolId?.startsWith('leak_')) requiredDockTool = 'soap';
      if (ws.bagOpen && !ws.activeToolId?.startsWith('leak_')) {
        beaconKey = 'bag_tool_soap';
        batchMicroLabel = 'Big Blu Soap — Grab';
        substepCallout = 'Click the glowing Big Blu Soap bottle inside your open bag (or press 4)';
      } else {
        beaconKey = 'valve_suction';
        substepCallout = 'Click the 7/8" suction service valve to spray Big Blu soap bubbles';
      }
      break;
    case 'recovered_zero':
      beaconKey = 'pad_rig';
      substepCallout = 'Pull 60A disconnect OFF and click REC on the pad rig to recover to 0 psig';
      break;
    case 'core_replaced':
      if (!ws.coreReplaced) {
        beaconKey = 'tablet';
        substepCallout = 'Open Service Tablet [T] → Van Parts → Replace Schrader Core';
      } else {
        beaconKey = 'pad_rig';
        substepCallout =
          snap.thermo.manifoldConnected.vacuumMicrons > 500
            ? `Click VAC on the pad rig to pull vacuum ≤ 500 µm (now ${Math.round(snap.thermo.manifoldConnected.vacuumMicrons)} µm)`
            : 'Click DKY on the pad rig to run vacuum decay hold test';
      }
      break;
    case 'panel_reinstalled':
      if (ws.elecPanelRemoved) {
        beaconKey = 'elec_cover';
        batchMicroLabel = 'Electrical Cover — Reinstall';
        substepCallout = 'Click the removed access cover beside the unit to seat it back on';
      } else if (ws.elecScrewsRemoved.length > 0) {
        if (!ws.activeToolId?.startsWith('driver_')) {
          requiredDockTool = 'driver';
        }
        if (ws.bagOpen && !ws.activeToolId?.startsWith('driver_')) {
          beaconKey = 'bag_tool_driver';
          batchMicroLabel = '5/16" Driver — Grab';
          substepCallout = 'Click the glowing 5/16" Nut Driver inside your open bag (or press 1)';
        } else {
          const remaining = ELEC_SCREW_IDS.filter((id) => ws.elecScrewsRemoved.includes(id));
          beaconKey = remaining[0] ?? 'SCREW_ELEC_1';
          batchTargetIds = [...remaining];
          batchMicroLabel =
            remaining.length === 1
              ? '1× 5/16" Screw — Reinstall'
              : `${remaining.length}× 5/16" Screws — Reinstall`;
          substepCallout = ws.activeToolId?.startsWith('driver_')
            ? 'Click all glowing empty screw holes (or loose screws in magnetic tray) to fasten'
            : 'Equip 5/16" Nut Driver [1], then click the glowing screw holes (or tray screws) to fasten';
        }
      } else {
        beaconKey = null;
      }
      break;
    case 'returned_to_service':
      if (e.lotoInstalled) {
        beaconKey = 'disc_hasp';
        beaconStyle = 'hasp';
        batchMicroLabel = 'Red LOTO Padlock — Remove';
        substepCallout = 'Click the red LOTO padlock to remove it before restoring power';
      } else if (!e.disconnectClosed) {
        beaconKey = 'disc_handle';
        batchMicroLabel = 'Pull-Out Block — Push IN (ON)';
        substepCallout = 'Click the black ON/OFF pull-out block to push it back IN';
      } else if (ws.disconnectDoorOpen) {
        beaconKey = 'disc_door';
        batchMicroLabel = 'Disconnect Door — Close';
        substepCallout = 'Click the 60A disconnect box door to close and latch it';
      } else if (hasAnyToolDeployed(snap)) {
        beaconKey = null;
        requiredDockTool = 'stow';
        substepCallout = 'Stow all tools back into your bag — click "Stow All [X]" on the bottom bar (or click each tool back into the bag)';
      } else if (ws.bagOpen) {
        beaconKey = 'bag_body';
        substepCallout = 'Zip up and lift your Tool Bag — click the open bag flap (or press [B]) to pack up';
      } else {
        beaconKey = null;
        substepCallout = 'All set! Open Tablet [T] → Sign Off Work Order';
      }
      break;
    case 'faults_cleared': {
      if (snap.activeFaultIds.length > 0) {
        const hasFuse = snap.activeFaultIds.includes('ac_blown_3a_fuse');
        const hasCap =
          snap.activeFaultIds.includes('ac_weak_cap_18') ||
          snap.activeFaultIds.includes('ac_open_cap_bulged') ||
          snap.activeFaultIds.includes('ac_open_fan_cap');
        const hasCon =
          snap.activeFaultIds.includes('ac_pitted_contactor') ||
          snap.activeFaultIds.includes('ac_open_contactor_coil');
        const swapKey: CarrierSwapPartKey | null = hasFuse
          ? 'fuse_3a'
          : hasCap
            ? 'cap_dual'
            : hasCon
              ? 'contactor'
              : null;
        if (swapKey) {
          const g = resolveCarrierPartSwapGuidance(swapKey, snap, selectedSwapPart);
          if (g) {
            beaconKey = g.beaconKey;
            batchTargetIds = g.batchTargetIds;
            batchMicroLabel = g.batchMicroLabel;
            substepCallout = g.substepCallout;
            requiredDockTool = g.requiredDockTool;
            break;
          }
        }
        if (snap.activeFaultIds.length === 1 && snap.activeFaultIds[0] === 'ac_leaking_schrader') {
          beaconKey = 'pad_rig';
          substepCallout = 'Weigh in R-454B as LIQUID ONLY (~104 oz) using CHG on the pad rig';
        } else {
          beaconKey = 'tablet';
          substepCallout = 'Open Tablet [T] → Van Parts to order replacement part(s) beside your Tool Bag';
        }
      } else if (ws.elecPanelRemoved) {
        beaconKey = 'elec_cover';
        batchMicroLabel = 'Electrical Cover — Reinstall';
        substepCallout = 'Click the removed access cover beside the unit to seat it back on';
      } else if (ws.elecScrewsRemoved.length > 0) {
        if (!ws.activeToolId?.startsWith('driver_')) {
          requiredDockTool = 'driver';
        }
        if (ws.bagOpen && !ws.activeToolId?.startsWith('driver_')) {
          beaconKey = 'bag_tool_driver';
          batchMicroLabel = '5/16" Driver — Grab';
          substepCallout = 'Click the glowing 5/16" Nut Driver inside your open bag (or press 1)';
        } else {
          const remaining = ELEC_SCREW_IDS.filter((id) => ws.elecScrewsRemoved.includes(id));
          beaconKey = remaining[0] ?? 'SCREW_ELEC_1';
          batchTargetIds = [...remaining];
          batchMicroLabel =
            remaining.length === 1
              ? '1× 5/16" Screw — Reinstall'
              : `${remaining.length}× 5/16" Screws — Reinstall`;
          substepCallout = 'Reinstall the remaining electrical cover screws (click empty holes or tray screws)';
        }
      } else if (hasAnyToolDeployed(snap)) {
        beaconKey = null;
        requiredDockTool = 'stow';
        substepCallout = 'Stow all tools back into your bag — click "Stow All [X]" on the bottom bar';
      } else if (ws.bagOpen) {
        beaconKey = 'bag_body';
        substepCallout = 'Zip up and lift your Tool Bag — click the open bag flap (or press [B]) to pack up';
      } else {
        beaconKey = null;
        substepCallout = 'Open Tablet [T] → Sign Off Work Order';
      }
      break;
    }
    case 'fry_door_opened':
      beaconKey = 'fryer_door';
      batchMicroLabel = 'Front Control Door — Open';
      substepCallout = 'Click the stainless lower front door (or Control Bay button) to swing it open';
      break;
    case 'fry_probed_oc_mv': {
      if (!ws.activeToolId?.startsWith('meter_')) requiredDockTool = 'meter';
      requiredMeterModes = ['VDC_2000MV'];
      recommendedMeterMode = 'VDC_2000MV';
      targetNodes = ['TP', 'TH_TP'];
      if (snap.fryer && snap.fryer.gasKnob !== 'PILOT') {
        beaconKey = 'gas_knob';
        batchMicroLabel = 'Gas Knob — Set to PILOT';
        substepCallout = 'Click the Robertshaw gas knob until it rests at PILOT (or use Tablet → Work Order)';
      } else if (ws.bagOpen && !ws.activeToolId?.startsWith('meter_')) {
        beaconKey = 'bag_tool_meter';
        batchMicroLabel = '3D Multimeter — Grab';
        substepCallout = 'Click the glowing 3D Multimeter inside your open bag (or press 2)';
      } else {
        const p = resolveProbeTarget(targetNodes, snap, tapProbeTarget);
        beaconKey = p.beaconKey;
        beaconStyle = p.beaconStyle;
        nextNodeId = p.nextNodeId;
        nextNodeLead = p.nextNodeLead;
        substepCallout = p.callout;
      }
      break;
    }
    case 'fry_probed_loaded_mv': {
      if (!ws.activeToolId?.startsWith('meter_')) requiredDockTool = 'meter';
      requiredMeterModes = ['VDC_2000MV'];
      recommendedMeterMode = 'VDC_2000MV';
      targetNodes = ['TP', 'TH_TP'];
      if (snap.fryer && snap.fryer.gasKnob !== 'ON') {
        beaconKey = 'gas_knob';
        batchMicroLabel = 'Gas Knob — Turn to ON';
        substepCallout = 'Turn the gas knob to ON to load the 2.0 Ω main gas valve coil, then read mV DC';
      } else if (ws.bagOpen && !ws.activeToolId?.startsWith('meter_')) {
        beaconKey = 'bag_tool_meter';
        batchMicroLabel = '3D Multimeter — Grab';
        substepCallout = 'Click the glowing 3D Multimeter inside your open bag (or press 2)';
      } else {
        const p = resolveProbeTarget(targetNodes, snap, tapProbeTarget);
        beaconKey = p.beaconKey;
        beaconStyle = p.beaconStyle;
        nextNodeId = p.nextNodeId;
        nextNodeLead = p.nextNodeLead;
        substepCallout = p.callout;
      }
      break;
    }
    case 'fry_probed_series_drop': {
      if (!ws.activeToolId?.startsWith('meter_')) requiredDockTool = 'meter';
      requiredMeterModes = ['VDC_2000MV'];
      recommendedMeterMode = 'VDC_2000MV';
      targetNodes = ['HL_1', 'HL_2'];
      if (ws.bagOpen && !ws.activeToolId?.startsWith('meter_')) {
        beaconKey = 'bag_tool_meter';
        batchMicroLabel = '3D Multimeter — Grab';
        substepCallout = 'Click the glowing 3D Multimeter inside your open bag (or press 2)';
      } else {
        const p = resolveProbeTarget(targetNodes, snap, tapProbeTarget);
        beaconKey = p.beaconKey;
        beaconStyle = p.beaconStyle;
        nextNodeId = p.nextNodeId;
        nextNodeLead = p.nextNodeLead;
        substepCallout = p.callout;
      }
      break;
    }
    case 'fry_gas_off':
      beaconKey = 'gas_supply_valve';
      batchMicroLabel = 'Manual Gas Shutoff — OFF';
      substepCallout = 'Shut off manual gas supply (or set Gas Knob to OFF) before servicing combustion parts';
      break;
    case 'fry_fault_repaired': {
      const activeSwaps = getActivePitcoSwapParts(snap);
      const needsSoap = Boolean(snap.fryer?.gasFittingsDisturbed && !snap.fryer?.gasLeakSoapChecked);
      if (snap.activeFaultIds.length > 0 || activeSwaps.length > 0) {
        // Prioritize any removed/staged swap part first, then active faulty swappable part
        const prioritized = [
          ...activeSwaps.filter((pk) => snap.workspace.physicalParts?.[pk]?.mountedState === 'removed'),
          ...activeSwaps.filter((pk) => snap.workspace.physicalParts?.[pk]?.mountedState === 'original'),
          ...activeSwaps.filter((pk) => snap.workspace.physicalParts?.[pk]?.mountedState === 'new_installed')
        ];
        const nextSwap = prioritized.find((pk) => {
          const g = resolvePitcoPartSwapGuidance(pk, snap, selectedSwapPart);
          return g !== null;
        });
        if (nextSwap) {
          const g = resolvePitcoPartSwapGuidance(nextSwap, snap, selectedSwapPart);
          if (g) {
            beaconKey = g.beaconKey;
            batchTargetIds = g.batchTargetIds;
            batchMicroLabel = g.batchMicroLabel;
            substepCallout = g.substepCallout;
            requiredDockTool = g.requiredDockTool;
            if (g.wrongTerminalWarning) swapWrongTerminalWarning = g.wrongTerminalWarning;
            break;
          }
        }
        if (snap.activeFaultIds.length > 0) {
          beaconKey = 'tablet';
          substepCallout = 'Open Tablet [T] → Van Parts to repair/replace the remaining fryer fault(s)';
          break;
        }
      }
      if (needsSoap) {
        requiredDockTool = snap.workspace.activeToolId === 'leak_big_blu' ? null : 'soap';
        beaconKey = snap.workspace.bagOpen && snap.workspace.activeToolId !== 'leak_big_blu'
          ? 'bag_tool_soap'
          : 'gas_valve_union';
        batchMicroLabel = beaconKey === 'bag_tool_soap'
          ? 'Big Blu Soap — Grab'
          : 'Gas Valve Union — Soap Leak Check [4]';
        substepCallout = 'Equip [4] Big Blu Soap and click the gas valve union to complete the NFPA 54 leak check';
      } else if (snap.fryer?.hiLimitTripped) {
        beaconKey = 'hi_limit_reset';
        batchMicroLabel = `${PITCO_DIAGNOSTIC_THRESHOLDS.hiLimitTripF}°F Hi-Limit — Reset`;
        substepCallout = `Once oil cools below ${PITCO_DIAGNOSTIC_THRESHOLDS.hiLimitResetBelowF}°F, click the red Hi-Limit reset button (or Tablet → Van Parts)`;
      } else {
        beaconKey = null;
      }
      break;
    }
    case 'fry_returned_to_service': {
      const f = snap.fryer;
      if (f && f.gasFittingsDisturbed && !f.gasLeakSoapChecked) {
        requiredDockTool = snap.workspace.activeToolId === 'leak_big_blu' ? null : 'soap';
        beaconKey = 'gas_valve_union';
        batchMicroLabel = 'Gas Valve Union — Soap Leak Check [4]';
        substepCallout = 'Equip [4] Big Blu Soap and click the disturbed gas valve union (NFPA 54)';
      } else if (f && !f.gasSupplyOpen) {
        beaconKey = 'gas_supply_valve';
        batchMicroLabel = 'Manual Gas Supply — ON';
        substepCallout = 'Reopen the manual gas supply valve';
      } else if (f && !f.pilotLit) {
        beaconKey = 'gas_knob';
        batchMicroLabel = 'Pilot — Hold to Ignite';
        substepCallout = 'Use Tablet → Work Order → Ignite / Hold Pilot (or Shift+Click Gas Knob)';
      } else if (f && f.gasKnob !== 'ON') {
        beaconKey = 'gas_knob';
        batchMicroLabel = 'Gas Knob — Turn ON';
        substepCallout = 'Turn the gas knob to ON to confirm burner ignition';
      } else if (f && !f.drainValveClosed) {
        beaconKey = 'drain_handle';
        batchMicroLabel = 'Drain Valve — Close';
        substepCallout = 'Close the oil drain valve handle completely';
      } else if (f?.doorOpen) {
        beaconKey = 'fryer_door';
        batchMicroLabel = 'Front Control Door — Close';
        substepCallout = 'Swing the stainless front access door shut';
      } else if (hasAnyToolDeployed(snap)) {
        beaconKey = null;
        requiredDockTool = 'stow';
        substepCallout = 'Stow all tools back into your bag — click "Stow All [X]" on the bottom bar';
      } else if (ws.bagOpen) {
        beaconKey = 'bag_body';
        substepCallout = 'Zip up your Tool Bag — click the open bag flap (or press [B])';
      } else {
        beaconKey = null;
        substepCallout = 'All set! Open Tablet [T] → Sign Off Work Order';
      }
      break;
    }
    default:
      beaconKey = null;
  }

  let wrongModeWarning: string | null = null;
  if (swapWrongTerminalWarning) {
    wrongModeWarning = swapWrongTerminalWarning;
  } else if (requiredMeterModes && recommendedMeterMode && !requiredMeterModes.includes(currentMode)) {
    const recLabel = METER_MODE_LABELS[recommendedMeterMode];
    wrongModeWarning = `Switch meter to ${recLabel} first — currently ${currentMode}`;
  } else {
    wrongModeWarning = getGeneralWrongRangeWarning(snap);
  }

  const highlightTargetId = beaconKey;
  const highlightTargetIds =
    batchTargetIds.length > 0 ? batchTargetIds : highlightTargetId ? [highlightTargetId] : [];
  const highlightKind = classifyHighlightKind(highlightTargetId);
  const microLabel = batchMicroLabel ?? getMicroTargetLabel(highlightTargetId, nextNodeLead);
  const targetCamPreset = resolveTargetCamPreset(highlightTargetId);

  return {
    stepIndex,
    totalSteps: steps.length,
    checkKey,
    instruction: current.instruction,
    substepCallout,
    microSteps: getMicroStepsForKey(checkKey, snap),
    beaconKey,
    beaconStyle,
    highlightKind,
    highlightTargetId,
    highlightTargetIds,
    microLabel,
    targetCamPreset,
    requiredMeterModes,
    recommendedMeterMode,
    wrongModeWarning,
    requiredDockTool,
    targetNodes,
    nextNodeId,
    nextNodeLead
  };
}

export function translateLiveReading(snap: SimSnapshot): string | null {
  const m = snap.electrical.meterReading;
  const e = snap.electrical;
  const t = snap.thermo;
  const f = snap.fryer;

  if (f && m.redNode && m.blackNode) {
    const pair = [m.redNode, m.blackNode].sort().join('|');
    const mv = m.value ?? 0;
    if (m.mode === 'VDC_2000MV') {
      if (pair === 'TH_TP|TP') {
        if (mv < 50) return `${mv.toFixed(0)} mV — Pilot is OUT or thermopile is open/cold.`;
        if (mv < 200) return `${mv.toFixed(0)} mV — COLLAPSED under load! Weak thermopile or clogged pilot.`;
        if (mv >= 325 && !f.mainBurnersFiring) return `${mv.toFixed(0)} mV healthy source — check series safety loop & main coil.`;
        return `${mv.toFixed(0)} mV DC across thermopile (${f.mainBurnersFiring ? 'under main valve load' : 'open-circuit / pilot hold'}).`;
      }
      if (pair === 'TH|TH_TP') {
        if (mv >= 200 && !f.mainBurnersFiring && f.gasKnob === 'ON') {
          return `${mv.toFixed(0)} mV reaching main coil (2.0 Ω) but burners are dark — likely FAILED GAS VALVE coil!`;
        }
        if (mv < 50 && f.tstatClosed) {
          return `${mv.toFixed(0)} mV at main valve TH — loop is open upstream (check Hi-Limit, Drain Sw, Tstat).`;
        }
        return `${mv.toFixed(0)} mV DC feeding main gas valve operator coil.`;
      }
      if (pair === 'HL_1|HL_2' || pair === 'TSTAT_1|TSTAT_2' || pair === 'DRAIN_1|DRAIN_2') {
        if (mv > 250) return `${mv.toFixed(0)} mV across switch = OPEN switch! (Hi-Limit tripped, drain open, or Tstat open.)`;
        if (mv > 50) return `${mv.toFixed(0)} mV drop across CLOSED switch! High resistance (>50–100 mV) = corroded spade terminals!`;
        return `${mv.toFixed(0)} mV drop across closed switch — clean, low-resistance contact.`;
      }
    }
  }

  if (m.mode === 'AMPS_CLAMP') {
    if (m.clampedWireId === 'BUNDLE_L1_L2') {
      return `Clamped paired L1+L2 cable → ${(m.value ?? 0).toFixed(2)} A! Opposite currents cancel magnetically — always clamp ONE wire.`;
    }
    if (m.clampedWireId === 'W_T1_COMPC') {
      return `Single conductor W_T1_COMPC reads ${(m.value ?? 0).toFixed(1)} A — true compressor draw (RLA rated 14.6 A).`;
    }
  }

  if (m.redNode && m.blackNode) {
    const pair = [m.redNode, m.blackNode].sort().join('|');
    const v = m.value ?? 0;

    if (m.mode === 'VAC_LOZ' && pair === 'GHOST_FLOAT|GND') {
      return `LoZ (3 kΩ load) collapsed the phantom voltage down to ${v.toFixed(2)} VAC — proving it was a ghost reading!`;
    }
    if (m.isGhostVoltageWarning) {
      return `Reading ${v.toFixed(1)}V on a floating wire? That's capacitive "ghost voltage" — switch to LoZ to bleed it away!`;
    }
    if (pair === 'DISC_LINE_L1|DISC_LINE_L2' && m.mode.startsWith('VAC')) {
      return v > 180
        ? `LINE reads ${v.toFixed(0)} VAC — healthy live 240V utility supply confirmed.`
        : `LINE reads ${v.toFixed(1)} VAC — main breaker may be off.`;
    }
    if ((pair === 'L1|L2' || pair === 'T1|T2') && m.mode.startsWith('VAC')) {
      return v < 2
        ? `LOAD reads ${v.toFixed(1)} VAC — circuit is safely dead (zero energy).`
        : `LOAD reads ${v.toFixed(0)} VAC — CAREFUL! 240V is still live here!`;
    }
    if (pair === 'L1|T1' && m.mode.startsWith('VAC')) {
      if (!e.contactorClosed) return `Contactor is OPEN, so ${v.toFixed(0)} VAC across L1–T1 is normal.`;
      return v > 3
        ? `Drop is ${v.toFixed(1)} VAC across CLOSED contacts! Healthy is < 0.5V — contactor is badly pitted!`
        : `Drop is ${v.toFixed(2)} VAC across closed contacts — nice clean connection (< 0.5V).`;
    }
    if ((pair === 'COIL_A|COIL_B' || pair === 'COIL_A|SEC_C') && m.mode.startsWith('VAC')) {
      return v < 5
        ? `Coil reads ${v.toFixed(1)} VAC — 24V power isn't reaching CC1 (check 3A fuse, Y, HPS & LPS!).`
        : `Coil reads ${v.toFixed(1)} VAC — healthy 24V control signal energizing contactor.`;
    }
    if (m.mode === 'CAP_UF' && (pair === 'CAP_C|CAP_HERM' || pair === 'CAP_C|CAP_FAN')) {
      if (pair === 'CAP_C|CAP_HERM' && e.wires.W_HERM_COMPS?.status === 'seated') {
        return `HERM wire is still connected! Reading ${v.toFixed(1)} µF may be skewed by motor windings — click [ISO] to isolate.`;
      }
      const target = pair === 'CAP_C|CAP_HERM' ? 45 : 5;
      const pct = ((v - target) / target) * 100;
      return Math.abs(pct) > 6
        ? `Measured ${v.toFixed(1)} µF (rated ${target} µF, ${pct.toFixed(0)}% drift) — outside ±6% tolerance, replace cap!`
        : `Measured ${v.toFixed(1)} µF (rated ${target} µF) — healthy and inside tolerance.`;
    }
  }

  if (t.manifoldConnected.suction && t.manifoldConnected.liquid && t.manifoldConnected.purged) {
    if (t.superheatF > 20) {
      return `Superheat is ${t.superheatF.toFixed(1)}°F (high > 14°F) — coil is starved of refrigerant (likely low charge/leak)!`;
    }
    if (t.superheatF < 6 && e.compRunning) {
      return `Superheat is ${t.superheatF.toFixed(1)}°F (low < 8°F) — risk of liquid refrigerant flooding compressor.`;
    }
    if (t.drierDeltaTF > 3) {
      return `Filter drier ΔT is ${t.drierDeltaTF.toFixed(1)}°F — a restricted drier acts like a mini metering device!`;
    }
  }

  return null;
}

export type TabletTargetTab = 'workorder' | 'parts' | 'photos' | 'ptchart' | 'pocket' | 'dispatch' | 'shop';

export type TabletTargetAction =
  | 'swap_fuse_3a'
  | 'replace_schrader_core'
  | 'swap_contactor'
  | 'swap_cap_dual'
  | 'replace_filter_drier'
  | 'clean_condenser'
  | 'reset_hps'
  | 'tighten_spades'
  | 'cool_comp_ol'
  | 'toggle_disc'
  | 'toggle_loto'
  | 'clean_spades'
  | 'replace_thermopile'
  | 'replace_operating_tstat'
  | 'replace_pilot_orifice'
  | 'replace_drain_switch'
  | 'replace_gas_valve'
  | 'reset_hi_limit'
  | 'toggle_gas_supply'
  | 'toggle_fryer_door'
  | 'sign_off';

export interface TabletTutorialTarget {
  tab: TabletTargetTab;
  action: TabletTargetAction;
  label: string;
}

const FAULT_TO_TABLET_ACTION: Record<string, { action: TabletTargetAction; label: string }> = {
  ac_blown_3a_fuse: { action: 'swap_fuse_3a', label: 'Swap 3A Fuse' },
  ac_leaking_schrader: { action: 'replace_schrader_core', label: 'Replace Core' },
  ac_pitted_contactor: { action: 'swap_contactor', label: 'Swap Contactor' },
  ac_open_contactor_coil: { action: 'swap_contactor', label: 'Swap Contactor' },
  ac_weak_cap_18: { action: 'swap_cap_dual', label: 'Swap 45/5 µF Cap' },
  ac_open_cap_bulged: { action: 'swap_cap_dual', label: 'Swap 45/5 µF Cap' },
  ac_open_fan_cap: { action: 'swap_cap_dual', label: 'Swap 45/5 µF Cap' },
  ac_restricted_drier: { action: 'replace_filter_drier', label: 'Replace Drier' },
  ac_dirty_condenser: { action: 'clean_condenser', label: 'Wash Coil' },
  ac_hps_open_ghost: { action: 'reset_hps', label: 'Reset HPS' },
  ac_loose_spade: { action: 'tighten_spades', label: 'Reseat Spades' },
  ac_comp_hot_overload: { action: 'cool_comp_ol', label: 'Cool Comp OL' },
  pitco_corroded_spades: { action: 'clean_spades', label: 'Clean Spades' },
  pitco_weak_thermopile: { action: 'replace_thermopile', label: 'Replace Thermopile' },
  pitco_welded_tstat: { action: 'replace_operating_tstat', label: 'Replace Tstat' },
  pitco_open_tstat: { action: 'replace_operating_tstat', label: 'Replace Tstat' },
  pitco_clogged_pilot: { action: 'replace_pilot_orifice', label: 'Clean Pilot Orifice' },
  pitco_open_drain_switch: { action: 'replace_drain_switch', label: 'Replace Drain Switch' },
  pitco_failed_gas_valve: { action: 'replace_gas_valve', label: 'Replace Gas Valve' },
  pitco_tripped_hi_limit: { action: 'reset_hi_limit', label: 'Reset Hi-Limit' }
};

export function getTabletTutorialTarget(snap: SimSnapshot): TabletTutorialTarget | null {
  const steps = snap.ticket.onboardingSteps;
  if (!snap.ticket.isOnboarding || !steps || steps.length === 0) return null;

  const doneSet = new Set(snap.completedOnboardingSteps);
  const current = steps.find((s) => !doneSet.has(s.checkKey));
  if (!current) {
    return { tab: 'workorder', action: 'sign_off', label: 'Sign Off Work Order' };
  }

  switch (current.checkKey) {
    case 'fuse_replaced': {
      const fp = snap.workspace.physicalParts?.fuse_3a;
      if (fp && (fp.stagedNew || fp.mountedState === 'new_installed')) return null;
      return { tab: 'parts', action: 'swap_fuse_3a', label: 'Grab New 3A ATC Fuse' };
    }
    case 'cap_swapped': {
      const cp = snap.workspace.physicalParts?.cap_dual;
      if (cp && (cp.stagedNew || cp.mountedState === 'new_installed')) return null;
      return { tab: 'parts', action: 'swap_cap_dual', label: 'Grab New 45/5 µF Cap' };
    }
    case 'contactor_swapped': {
      const cp = snap.workspace.physicalParts?.contactor;
      if (cp && (cp.stagedNew || cp.mountedState === 'new_installed')) return null;
      return { tab: 'parts', action: 'swap_contactor', label: 'Grab New C25 Contactor' };
    }
    case 'core_replaced':
      if (!snap.workspace.coreReplaced) {
        return { tab: 'parts', action: 'replace_schrader_core', label: 'Replace Schrader Core' };
      }
      return null;
    case 'disc_off_loto':
      if (snap.electrical.disconnectClosed) {
        return { tab: 'workorder', action: 'toggle_disc', label: 'Turn Disconnect OFF' };
      }
      if (!snap.electrical.lotoInstalled) {
        return { tab: 'workorder', action: 'toggle_loto', label: 'Apply LOTO' };
      }
      return null;
    case 'lab_disc_off':
      return snap.electrical.disconnectClosed
        ? { tab: 'workorder', action: 'toggle_disc', label: 'Turn Disconnect OFF' }
        : null;
    case 'returned_to_service':
      if (snap.electrical.lotoInstalled) {
        return { tab: 'workorder', action: 'toggle_loto', label: 'Remove LOTO' };
      }
      if (!snap.electrical.disconnectClosed) {
        return { tab: 'workorder', action: 'toggle_disc', label: 'Turn Disconnect ON' };
      }
      if (!snap.workspace.disconnectDoorOpen && !hasAnyToolDeployed(snap) && !snap.workspace.bagOpen) {
        return { tab: 'workorder', action: 'sign_off', label: 'Sign Off Work Order' };
      }
      return null;
    case 'fry_door_opened':
      // Prompt players to open the physical 3D stainless front door rather than pulsing the Tablet Work Order tab
      return null;
    case 'fry_gas_off':
      return snap.fryer && snap.fryer.gasSupplyOpen && snap.fryer.gasKnob !== 'OFF'
        ? { tab: 'workorder', action: 'toggle_gas_supply', label: 'Gas Supply OFF' }
        : null;
    case 'fry_fault_repaired': {
      for (const fid of snap.activeFaultIds) {
        const swapPart = PITCO_FAULT_TO_SWAP_PART[fid];
        if (swapPart) {
          const pp = snap.workspace.physicalParts?.[swapPart];
          if (pp && (pp.stagedNew || pp.mountedState === 'new_installed')) continue;
        }
        const mapped = FAULT_TO_TABLET_ACTION[fid];
        if (mapped) return { tab: 'parts', action: mapped.action, label: mapped.label };
      }
      if (snap.fryer?.hiLimitTripped) {
        return { tab: 'parts', action: 'reset_hi_limit', label: 'Reset Hi-Limit' };
      }
      return null;
    }
    case 'fry_returned_to_service': {
      const f = snap.fryer;
      if (f && !f.gasSupplyOpen) {
        return { tab: 'workorder', action: 'toggle_gas_supply', label: 'Gas Supply ON' };
      }
      if (f?.doorOpen) {
        return { tab: 'workorder', action: 'toggle_fryer_door', label: 'Close Front Door' };
      }
      if (!hasAnyToolDeployed(snap) && !snap.workspace.bagOpen) {
        return { tab: 'workorder', action: 'sign_off', label: 'Sign Off Work Order' };
      }
      return null;
    }
    case 'faults_cleared': {
      for (const fid of snap.activeFaultIds) {
        const mapped = FAULT_TO_TABLET_ACTION[fid];
        if (mapped) {
          const pp = snap.workspace.physicalParts;
          if (mapped.action === 'swap_fuse_3a' && pp?.fuse_3a && (pp.fuse_3a.stagedNew || pp.fuse_3a.mountedState === 'new_installed')) continue;
          if (mapped.action === 'swap_cap_dual' && pp?.cap_dual && (pp.cap_dual.stagedNew || pp.cap_dual.mountedState === 'new_installed')) continue;
          if (mapped.action === 'swap_contactor' && pp?.contactor && (pp.contactor.stagedNew || pp.contactor.mountedState === 'new_installed')) continue;
          return { tab: 'parts', action: mapped.action, label: mapped.label };
        }
      }
      if (
        snap.activeFaultIds.length === 0 &&
        !snap.workspace.elecPanelRemoved &&
        snap.workspace.elecScrewsRemoved.length === 0 &&
        !hasAnyToolDeployed(snap) &&
        !snap.workspace.bagOpen
      ) {
        return { tab: 'workorder', action: 'sign_off', label: 'Sign Off Work Order' };
      }
      return null;
    }
    default:
      return null;
  }
}
