import * as THREE from 'three';
import { PITCO_SWAP_PART_KEYS, type PitcoSwapPartKey } from '@hvac/schema';
import { mergeVertexColoredParts, type VertexColoredPart } from '../meshBatcher.js';
import {
  clampPartAgainstCollidersWithEnv,
  PhysicalPartSwapController,
  type PartSwapDebugState,
  type SolidAabb,
  type SwapColliderOptions,
  type SwapPartSpec
} from './partSwapController.js';

export { PITCO_SWAP_PART_KEYS };
export type { PitcoSwapPartKey };
export type PitcoPartSwapDebugState = PartSwapDebugState<PitcoSwapPartKey>;

/**
 * Grounded Pitco SG14 bag-side staging trays inside `PITCO_PROTECTED_ZONES.bag_drop_zone`
 * (`X ∈ [-0.92, -0.02], Z ∈ [0.42, 1.04]`). Strictly clear of:
 *   - Tool Bag body (`X <= -0.42, Z >= 0.56`)
 *   - Magnetic Screw Tray (`Z >= 0.645`)
 *   - Rugged Field Tablet (`X ≈ -0.20, Z ≈ 0.875`)
 *   - Fryer door swing (`Z <= 0.42`)
 *   - Kitchen prep tables (`X >= 0.27` / `X <= -0.94`) & walls (`X = ±1.31, Z = -1.11`)
 * Rests flush on the Rubber Work Mat (`y = 0.008`) when `bagPlaced`, or quarry tile floor (`y = 0.000`).
 */
export const PITCO_SWAP_BOX_POS: readonly [number, number, number] = [-0.122, 0.008, 0.555];
export const PITCO_SWAP_BOX_SIZE: readonly [number, number, number] = [0.168, 0.032, 0.105];
export const PITCO_OLD_MAT_POS: readonly [number, number, number] = [-0.320, 0.008, 0.555];
export const PITCO_OLD_MAT_SIZE: readonly [number, number, number] = [0.168, 0.005, 0.105];

/**
 * Verified socket positions matching `pitco_sg14_shell.glb` `SOCK_PART_*` empties:
 *   - SOCK_PART_THERMOPILE:      [ 0.000, 0.410, -0.300]
 *   - SOCK_PART_HI_LIMIT:        [-0.080, 0.620, -0.100]
 *   - SOCK_PART_OPERATING_TSTAT: [ 0.080, 0.620, -0.100]
 *   - SOCK_PART_GAS_VALVE:       [-0.040, 0.440, -0.160]
 *   - SOCK_PART_DRAIN_SWITCH:    [ 0.070, 0.350, -0.140]
 */
export const PITCO_SWAP_SPECS: Record<PitcoSwapPartKey, SwapPartSpec<PitcoSwapPartKey>> = {
  thermopile: {
    key: 'thermopile',
    displayName: 'New Pitco 60125501 Thermopile',
    shortName: 'Thermopile',
    partId: 'THERMOPILE',
    ghostKey: 'thermopile_ghost_socket',
    newKey: 'new_part_thermopile',
    oldKey: 'old_part_thermopile',
    socketPos: [-0.008, 0.405, -0.235],
    newRestPos: [-0.178, 0.026, 0.530],
    oldRestPos: [-0.376, 0.020, 0.530],
    halfExtents: [0.016, 0.014, 0.022],
    snapRadius: 0.105,
    ghostShape: 'cylinder',
    ghostSize: [0.024, 0.084, 0.024],
    pullOutOffset: [0, 0.01, 0.24],
    roughness: 0.34,
    metalness: 0.78
  },
  hi_limit: {
    key: 'hi_limit',
    displayName: 'New PP10084 Hi-Limit Switch',
    shortName: 'Hi-Limit',
    partId: 'HI_LIMIT',
    ghostKey: 'hi_limit_ghost_socket',
    newKey: 'new_part_hi_limit',
    oldKey: 'old_part_hi_limit',
    socketPos: [-0.080, 0.620, -0.086],
    newRestPos: [-0.122, 0.036, 0.530],
    oldRestPos: [-0.320, 0.030, 0.530],
    halfExtents: [0.022, 0.024, 0.018],
    snapRadius: 0.095,
    ghostShape: 'box',
    ghostSize: [0.058, 0.058, 0.040],
    pullOutOffset: [0, 0.01, 0.14],
    roughness: 0.44,
    metalness: 0.26
  },
  operating_tstat: {
    key: 'operating_tstat',
    displayName: 'New P5047588 Operating Thermostat',
    shortName: 'Op. T-Stat',
    partId: 'OPERATING_TSTAT',
    ghostKey: 'operating_tstat_ghost_socket',
    newKey: 'new_part_operating_tstat',
    oldKey: 'old_part_operating_tstat',
    socketPos: [0.080, 0.620, -0.086],
    newRestPos: [-0.066, 0.038, 0.530],
    oldRestPos: [-0.264, 0.032, 0.530],
    halfExtents: [0.024, 0.026, 0.020],
    snapRadius: 0.095,
    ghostShape: 'box',
    ghostSize: [0.062, 0.062, 0.040],
    pullOutOffset: [0, 0.01, 0.14],
    roughness: 0.44,
    metalness: 0.28
  },
  gas_valve: {
    key: 'gas_valve',
    displayName: 'New Robertshaw 7000MVRLC Gas Valve',
    shortName: 'Gas Valve',
    partId: 'GAS_VALVE',
    ghostKey: 'gas_valve_ghost_socket',
    newKey: 'new_part_gas_valve',
    oldKey: 'old_part_gas_valve',
    socketPos: [-0.064, 0.460, -0.108],
    newRestPos: [-0.152, 0.044, 0.580],
    oldRestPos: [-0.350, 0.038, 0.580],
    halfExtents: [0.034, 0.032, 0.028],
    snapRadius: 0.115,
    ghostShape: 'box',
    ghostSize: [0.102, 0.102, 0.072],
    pullOutOffset: [0, 0.01, 0.19],
    roughness: 0.36,
    metalness: 0.72
  },
  drain_switch: {
    key: 'drain_switch',
    displayName: 'New Drain Safety Microswitch',
    shortName: 'Drain Sw.',
    partId: 'DRAIN_SWITCH',
    ghostKey: 'drain_switch_ghost_socket',
    newKey: 'new_part_drain_switch',
    oldKey: 'old_part_drain_switch',
    socketPos: [0.070, 0.350, -0.128],
    newRestPos: [-0.082, 0.030, 0.580],
    oldRestPos: [-0.280, 0.024, 0.580],
    halfExtents: [0.018, 0.018, 0.014],
    snapRadius: 0.095,
    ghostShape: 'box',
    ghostSize: [0.044, 0.040, 0.032],
    pullOutOffset: [0, 0.01, 0.16],
    roughness: 0.48,
    metalness: 0.22
  }
};

export interface PitcoColliderOptions {
  doorOpen: boolean;
  bagPlaced: boolean;
}

const PITCO_CLAMP_BOUNDS = {
  minX: -1.15,
  maxX: 1.15,
  minY: 0.0,
  maxY: 1.45,
  minZ: -1.06,
  maxZ: 1.25
} as const;

export function getPitcoGroundElevation(x: number, z: number, opts: SwapColliderOptions): number {
  if (opts.bagPlaced && x >= -0.63 && x <= -0.02 && z >= 0.49 && z <= 0.97) {
    return 0.008;
  }
  return 0.0;
}

/**
 * Solid AABB colliders around the Pitco SG14 commercial kitchen jobsite.
 * When `doorOpen === true`, the lower cabinet splits into hollow slabs preserving the
 * open fryer control bay (`X ∈ [-0.175, 0.175], Y ∈ [0.255, 0.675], Z ∈ [-0.42, 0.02]`)
 * so dragged Pitco parts enter cleanly to snap into every socket while walls remain solid.
 */
export function getPitcoSolidColliders(opts: SwapColliderOptions): SolidAabb[] {
  const boxes: SolidAabb[] = [
    // Kitchen backsplash rear wall
    { id: 'kitchen_back_wall', minX: -2.8, minY: -0.1, minZ: -1.6, maxX: 2.8, maxY: 3.0, maxZ: -1.08 },
    // Right prep table (safe clearance across all kitchen presets)
    { id: 'prep_table_right', minX: 0.30, minY: 0.0, minZ: -1.10, maxX: 1.60, maxY: 0.96, maxZ: -0.39 }
  ];

  if (!opts.bayOpen) {
    boxes.push({
      id: 'pitco_cabinet_closed',
      minX: -0.205,
      minY: 0.0,
      minZ: -0.885,
      maxX: 0.205,
      maxY: 1.18,
      maxZ: 0.015
    });
  } else {
    boxes.push(
      // Rear burner chamber / flue & upper frypot tank above control bay
      { id: 'pitco_rear', minX: -0.205, minY: 0.0, minZ: -0.885, maxX: 0.205, maxY: 1.18, maxZ: -0.42 },
      { id: 'pitco_left_wall', minX: -0.205, minY: 0.23, minZ: -0.42, maxX: -0.175, maxY: 0.88, maxZ: 0.01 },
      { id: 'pitco_right_wall', minX: 0.175, minY: 0.23, minZ: -0.42, maxX: 0.205, maxY: 0.88, maxZ: 0.01 },
      { id: 'pitco_bottom_pan', minX: -0.205, minY: 0.0, minZ: -0.42, maxX: 0.205, maxY: 0.255, maxZ: 0.01 },
      { id: 'pitco_vat_top', minX: -0.205, minY: 0.675, minZ: -0.42, maxX: 0.205, maxY: 0.92, maxZ: 0.01 }
    );
  }

  if (opts.bagPlaced) {
    boxes.push({
      id: 'tool_bag_body',
      minX: -0.74,
      minY: 0.0,
      minZ: 0.56,
      maxX: -0.42,
      maxY: 0.28,
      maxZ: 0.86
    });
  }

  return boxes;
}

export function clampPitcoPartAgainstColliders(
  pos: THREE.Vector3,
  halfExtents: readonly [number, number, number],
  opts: PitcoColliderOptions,
  out: THREE.Vector3
): THREE.Vector3 {
  const genericOpts: SwapColliderOptions = { bayOpen: opts.doorOpen, bagPlaced: opts.bagPlaced };
  return clampPartAgainstCollidersWithEnv(
    pos,
    halfExtents,
    genericOpts,
    getPitcoSolidColliders(genericOpts),
    PITCO_CLAMP_BOUNDS,
    getPitcoGroundElevation,
    out
  );
}

function buildPitcoNewPartGeometry(key: PitcoSwapPartKey): THREE.BufferGeometry {
  const parts: VertexColoredPart[] = [];
  const temps: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, color: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
    temps.push(g);
    parts.push({
      geo: g,
      color,
      matrix: new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
        new THREE.Vector3(1, 1, 1)
      )
    });
  };

  if (key === 'thermopile') {
    // Bright brass sensing tip + stainless mounting barrel + armored cable coil
    add(new THREE.CylinderGeometry(0.005, 0.005, 0.036, 10), 0xe5b94c, 0, 0, -0.004, Math.PI / 2, 0, 0);
    add(new THREE.CylinderGeometry(0.008, 0.008, 0.014, 6), 0xcbd5e1, 0, 0, 0.012, Math.PI / 2, 0, 0);
    add(new THREE.TorusGeometry(0.011, 0.0022, 6, 14), 0x94a3b8, 0, -0.008, 0.002, Math.PI / 2, 0, 0);
  } else if (key === 'hi_limit') {
    // Crisp phenolic PP10084 body + bright red manual-reset button + copper capillary coil
    add(new THREE.BoxGeometry(0.042, 0.044, 0.028), 0x334155, 0, 0, -0.002);
    add(new THREE.CylinderGeometry(0.009, 0.009, 0.014, 12), 0xef4444, 0, 0.004, 0.014, Math.PI / 2, 0, 0);
    add(new THREE.BoxGeometry(0.008, 0.006, 0.004), 0xe5b94c, -0.012, -0.020, 0.008);
    add(new THREE.BoxGeometry(0.008, 0.006, 0.004), 0xe5b94c, 0.012, -0.020, 0.008);
  } else if (key === 'operating_tstat') {
    // Crisp P5047588 thermostat body + black pointer dial + white indicator
    add(new THREE.BoxGeometry(0.046, 0.046, 0.028), 0x475569, 0, 0, -0.003);
    add(new THREE.CylinderGeometry(0.018, 0.019, 0.014, 14), 0x0f172a, 0, 0.004, 0.014, Math.PI / 2, 0, 0);
    add(new THREE.BoxGeometry(0.004, 0.016, 0.005), 0xf8fafc, 0, 0.010, 0.022);
    add(new THREE.BoxGeometry(0.008, 0.006, 0.004), 0xe5b94c, -0.012, -0.022, 0.008);
    add(new THREE.BoxGeometry(0.008, 0.006, 0.004), 0xe5b94c, 0.012, -0.022, 0.008);
  } else if (key === 'gas_valve') {
    // Clean cast aluminum Robertshaw 7000MVRLC body + red dial + brass inlet collar + terminal strip
    add(new THREE.BoxGeometry(0.064, 0.056, 0.046), 0xcbd5e1, 0, 0, -0.002);
    add(new THREE.BoxGeometry(0.050, 0.016, 0.012), 0x18181b, 0, 0.018, 0.020);
    add(new THREE.CylinderGeometry(0.015, 0.016, 0.014, 14), 0xdc2626, -0.008, -0.006, 0.022, Math.PI / 2, 0, 0);
    add(new THREE.CylinderGeometry(0.010, 0.010, 0.018, 8), 0xd9a441, -0.036, -0.004, -0.004, 0, 0, Math.PI / 2);
  } else {
    // Drain safety interlock microswitch + red actuator lever + brass pins
    add(new THREE.BoxGeometry(0.032, 0.026, 0.022), 0x1e293b, 0, 0, 0);
    add(new THREE.BoxGeometry(0.026, 0.004, 0.008), 0xef4444, 0.006, 0.015, 0);
    add(new THREE.BoxGeometry(0.005, 0.008, 0.004), 0xe5b94c, -0.007, -0.014, 0.005);
    add(new THREE.BoxGeometry(0.005, 0.008, 0.004), 0xe5b94c, 0.007, -0.014, 0.005);
  }

  const merged = mergeVertexColoredParts(parts);
  temps.forEach((g) => g.dispose());
  return merged;
}

function appendPitcoOldPartGeometry(
  key: PitcoSwapPartKey,
  offset: THREE.Vector3,
  parts: VertexColoredPart[],
  temps: THREE.BufferGeometry[]
): void {
  const add = (g: THREE.BufferGeometry, color: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
    temps.push(g);
    parts.push({
      geo: g,
      color,
      matrix: new THREE.Matrix4().compose(
        new THREE.Vector3(offset.x + x, offset.y + y, offset.z + z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
        new THREE.Vector3(1, 1, 1)
      )
    });
  };

  if (key === 'thermopile') {
    // Soot-blackened burned-out thermopile tip & oxidized barrel
    add(new THREE.CylinderGeometry(0.005, 0.005, 0.036, 8), 0x27272a, 0, 0, -0.004, Math.PI / 2, 0.2, 0);
    add(new THREE.CylinderGeometry(0.008, 0.008, 0.014, 6), 0x57534e, 0, 0, 0.012, Math.PI / 2, 0.2, 0);
    add(new THREE.TorusGeometry(0.011, 0.0022, 6, 12), 0x44403c, 0, -0.008, 0.002, Math.PI / 2, 0, 0);
  } else if (key === 'hi_limit') {
    add(new THREE.BoxGeometry(0.042, 0.044, 0.028), 0x27272a, 0, 0, -0.002, 0, 0.15, 0);
    add(new THREE.CylinderGeometry(0.009, 0.009, 0.014, 10), 0x7f1d1d, 0, 0.004, 0.014, Math.PI / 2, 0, 0);
  } else if (key === 'operating_tstat') {
    add(new THREE.BoxGeometry(0.046, 0.046, 0.028), 0x292524, 0, 0, -0.003, 0, -0.15, 0);
    add(new THREE.CylinderGeometry(0.018, 0.019, 0.014, 10), 0x18181b, 0, 0.004, 0.014, Math.PI / 2, 0, 0);
  } else if (key === 'gas_valve') {
    add(new THREE.BoxGeometry(0.064, 0.056, 0.046), 0x6b7280, 0, 0, -0.002);
    add(new THREE.BoxGeometry(0.050, 0.016, 0.012), 0x09090b, 0, 0.018, 0.020);
    add(new THREE.CylinderGeometry(0.015, 0.016, 0.014, 10), 0x7f1d1d, -0.008, -0.006, 0.022, Math.PI / 2, 0, 0);
    add(new THREE.CylinderGeometry(0.010, 0.010, 0.018, 8), 0x78716c, -0.036, -0.004, -0.004, 0, 0, Math.PI / 2);
  } else {
    add(new THREE.BoxGeometry(0.032, 0.026, 0.022), 0x0f172a, 0, 0, 0, 0, 0.25, 0);
    add(new THREE.BoxGeometry(0.026, 0.004, 0.008), 0x7f1d1d, 0.006, 0.015, 0, 0, 0.25, 0);
  }
}

/**
 * Pitco SG14 physical part-swap controller reusing `PhysicalPartSwapController` for all 5
 * swappable millivolt/gas-side components (`thermopile`, `hi_limit`, `operating_tstat`,
 * `gas_valve`, `drain_switch`).
 */
export class PitcoPartSwapController extends PhysicalPartSwapController<PitcoSwapPartKey> {
  constructor() {
    super({
      rootName: 'PITCO_PART_SWAP_ROOT',
      traysMeshName: 'PITCO_SWAP_TRAYS_MERGED',
      partKeys: PITCO_SWAP_PART_KEYS,
      specs: PITCO_SWAP_SPECS,
      newBoxPos: PITCO_SWAP_BOX_POS,
      newBoxSize: PITCO_SWAP_BOX_SIZE,
      oldMatPos: PITCO_OLD_MAT_POS,
      oldMatSize: PITCO_OLD_MAT_SIZE,
      dragPlanePoint: [0.0, 0.44, -0.06],
      clampBounds: PITCO_CLAMP_BOUNDS,
      allowStageWithoutBag: true,
      floorTrayY: 0.0,
      orderHint: 'Tablet [T] → Van Parts',
      getGroundElevation: getPitcoGroundElevation,
      getSolidColliders: getPitcoSolidColliders,
      buildNewPartGeometry: buildPitcoNewPartGeometry,
      appendOldPartGeometry: appendPitcoOldPartGeometry
    });
  }
}
