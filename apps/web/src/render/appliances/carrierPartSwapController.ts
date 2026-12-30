import * as THREE from 'three';
import { mergeVertexColoredParts, type VertexColoredPart } from '../meshBatcher.js';
import {
  clampPartAgainstCollidersWithEnv,
  PhysicalPartSwapController,
  type PartSwapDebugState as GenericPartSwapDebugState,
  type SolidAabb,
  type SwapColliderOptions,
  type SwapPartSpec
} from './partSwapController.js';

export type { SolidAabb } from './partSwapController.js';

export type CarrierSwapPartKey = 'fuse_3a' | 'cap_dual' | 'contactor';

export const CARRIER_SWAP_PART_KEYS: readonly CarrierSwapPartKey[] = [
  'fuse_3a',
  'cap_dual',
  'contactor'
];

export const CARRIER_SWAP_BOX_POS: readonly [number, number, number] = [-0.13, 0.008, 0.592];
export const CARRIER_SWAP_BOX_SIZE: readonly [number, number, number] = [0.165, 0.032, 0.092];
export const CARRIER_OLD_MAT_POS: readonly [number, number, number] = [-0.33, 0.008, 0.592];
export const CARRIER_OLD_MAT_SIZE: readonly [number, number, number] = [0.165, 0.005, 0.092];

export interface CarrierSwapPartSpec extends SwapPartSpec<CarrierSwapPartKey> {
  ghostKey: 'fuse_ghost_socket' | 'cap_ghost_socket' | 'contactor_ghost_socket';
  newKey: 'new_part_fuse_3a' | 'new_part_cap_dual' | 'new_part_contactor';
  oldKey: 'old_part_fuse_3a' | 'old_part_cap_dual' | 'old_part_contactor';
}

export const CARRIER_SWAP_SPECS: Record<CarrierSwapPartKey, CarrierSwapPartSpec> = {
  fuse_3a: {
    key: 'fuse_3a',
    displayName: 'New 3A ATC Fuse',
    shortName: '3A Fuse',
    partId: 'fuse_3a_atc',
    ghostKey: 'fuse_ghost_socket',
    newKey: 'new_part_fuse_3a',
    oldKey: 'old_part_fuse_3a',
    socketPos: [0.180, 0.285, 0.332],
    newRestPos: [-0.185, 0.024, 0.592],
    oldRestPos: [-0.382, 0.018, 0.592],
    halfExtents: [0.014, 0.012, 0.010],
    snapRadius: 0.095,
    ghostShape: 'box',
    ghostSize: [0.028, 0.026, 0.014],
    roughness: 0.46,
    metalness: 0.14
  },
  cap_dual: {
    key: 'cap_dual',
    displayName: 'New 45/5 µF Dual Capacitor',
    shortName: '45/5 µF Cap',
    partId: 'cap_dual_45_5',
    ghostKey: 'cap_ghost_socket',
    newKey: 'new_part_cap_dual',
    oldKey: 'old_part_cap_dual',
    socketPos: [0.285, 0.455, 0.340],
    newRestPos: [-0.130, 0.067, 0.592],
    oldRestPos: [-0.330, 0.063, 0.592],
    halfExtents: [0.034, 0.055, 0.034],
    snapRadius: 0.115,
    ghostShape: 'cylinder',
    ghostSize: [0.036, 0.114, 0.036],
    roughness: 0.30,
    metalness: 0.65
  },
  contactor: {
    key: 'contactor',
    displayName: 'New Eaton C25 Contactor',
    shortName: 'C25 Contactor',
    partId: 'contactor_c25',
    ghostKey: 'contactor_ghost_socket',
    newKey: 'new_part_contactor',
    oldKey: 'old_part_contactor',
    socketPos: [0.170, 0.450, 0.335],
    newRestPos: [-0.072, 0.056, 0.592],
    oldRestPos: [-0.274, 0.052, 0.592],
    halfExtents: [0.032, 0.044, 0.028],
    snapRadius: 0.115,
    ghostShape: 'box',
    ghostSize: [0.064, 0.090, 0.046],
    roughness: 0.46,
    metalness: 0.34
  }
};

export interface CarrierColliderOptions {
  elecPanelRemoved: boolean;
  bagPlaced: boolean;
  disconnectDoorOpen?: boolean;
}

export type PartSwapDebugState = GenericPartSwapDebugState<CarrierSwapPartKey>;

const CARRIER_CLAMP_BOUNDS = {
  minX: -1.25,
  maxX: 1.25,
  minY: -0.05,
  maxY: 1.45,
  minZ: -0.58,
  maxZ: 1.25
} as const;

/**
 * Returns the exact supporting top surface Y at world `(x, z)` so dropped or dragged
 * replacement parts rest flush on the Rubber Work Mat, concrete pad/apron, or lawn.
 */
export function getCarrierGroundElevation(x: number, z: number): number {
  if (x >= -0.63 && x <= -0.05 && z >= 0.55 && z <= 0.97) {
    return 0.008;
  }
  if (x >= -0.48 && x <= 0.48 && z >= -0.48 && z <= 0.48) {
    return 0.0;
  }
  if (x >= -1.06 && x <= -0.14 && z >= 0.545 && z <= 1.06) {
    return -0.002;
  }
  return -0.028;
}

/**
 * Solid AABB colliders around the Carrier 24SCA536 jobsite.
 * When `elecPanelRemoved === true`, the cabinet splits into 5 exact slabs leaving the
 * electrical control bay alcove (`X ∈ [0.075, 0.365], Y ∈ [0.165, 0.645], Z ∈ [0.305, 0.405]`)
 * hollow so dragged parts enter the bay cleanly while walls/backplate remain 100% solid.
 */
export function getCarrierSolidColliders(opts: CarrierColliderOptions): SolidAabb[] {
  const boxes: SolidAabb[] = [
    { id: 'house_wall', minX: -4.0, minY: -0.1, minZ: -1.2, maxX: 4.0, maxY: 3.0, maxZ: -0.58 },
    { id: 'disconnect_box', minX: -0.74, minY: 0.74, minZ: -0.52, maxX: -0.58, maxY: 0.96, maxZ: -0.39 }
  ];

  if (!opts.elecPanelRemoved) {
    boxes.push({
      id: 'carrier_cabinet_closed',
      minX: -0.405,
      minY: 0.0,
      minZ: -0.405,
      maxX: 0.405,
      maxY: 0.745,
      maxZ: 0.405
    });
  } else {
    boxes.push(
      { id: 'cab_rear', minX: -0.405, minY: 0.0, minZ: -0.405, maxX: 0.405, maxY: 0.745, maxZ: 0.305 },
      { id: 'cab_left', minX: -0.405, minY: 0.0, minZ: 0.305, maxX: 0.075, maxY: 0.745, maxZ: 0.405 },
      { id: 'cab_right', minX: 0.365, minY: 0.0, minZ: 0.305, maxX: 0.405, maxY: 0.745, maxZ: 0.405 },
      { id: 'cab_bottom', minX: 0.075, minY: 0.0, minZ: 0.305, maxX: 0.365, maxY: 0.165, maxZ: 0.405 },
      { id: 'cab_top', minX: 0.075, minY: 0.645, minZ: 0.305, maxX: 0.365, maxY: 0.745, maxZ: 0.405 },
      { id: 'elec_cover_leaning', minX: 0.46, minY: 0.0, minZ: 0.36, maxX: 0.66, maxY: 0.49, maxZ: 0.54 }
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

/**
 * Pure 2-pass Minkowski-expanded minimum-penetration push-out + ground/wall clamping
 * (kept backwards-compatible with Carrier unit tests).
 */
export function clampPartAgainstColliders(
  pos: THREE.Vector3,
  halfExtents: readonly [number, number, number],
  opts: CarrierColliderOptions,
  out: THREE.Vector3
): THREE.Vector3 {
  const genericOpts: SwapColliderOptions = {
    bayOpen: opts.elecPanelRemoved,
    bagPlaced: opts.bagPlaced,
    disconnectDoorOpen: opts.disconnectDoorOpen
  };
  return clampPartAgainstCollidersWithEnv(
    pos,
    halfExtents,
    genericOpts,
    getCarrierSolidColliders(opts),
    CARRIER_CLAMP_BOUNDS,
    (x, z) => getCarrierGroundElevation(x, z),
    out
  );
}

function buildNewPartGeometry(key: CarrierSwapPartKey): THREE.BufferGeometry {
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

  if (key === 'fuse_3a') {
    add(new THREE.BoxGeometry(0.022, 0.017, 0.008), 0x9333ea, 0, 0.003, 0);
    add(new THREE.BoxGeometry(0.024, 0.004, 0.010), 0xc084fc, 0, 0.012, 0);
    add(new THREE.BoxGeometry(0.004, 0.010, 0.004), 0xe2e8f0, -0.006, -0.008, 0);
    add(new THREE.BoxGeometry(0.004, 0.010, 0.004), 0xe2e8f0, 0.006, -0.008, 0);
  } else if (key === 'cap_dual') {
    add(new THREE.CylinderGeometry(0.031, 0.031, 0.098, 20), 0xdbe2ea, 0, -0.005, 0);
    add(new THREE.CylinderGeometry(0.0318, 0.0318, 0.032, 20), 0x0284c7, 0, 0.004, 0);
    add(new THREE.TorusGeometry(0.031, 0.0028, 8, 20), 0xf8fafc, 0, 0.044, 0, Math.PI / 2, 0, 0);
    add(new THREE.CylinderGeometry(0.010, 0.011, 0.007, 10), 0x0f172a, 0, 0.048, 0.013);
    add(new THREE.CylinderGeometry(0.009, 0.010, 0.007, 10), 0x0f172a, -0.014, 0.048, -0.008);
    add(new THREE.CylinderGeometry(0.009, 0.010, 0.007, 10), 0x0f172a, 0.014, 0.048, -0.008);
    add(new THREE.BoxGeometry(0.006, 0.014, 0.002), 0xd9a441, 0, 0.056, 0.013);
    add(new THREE.BoxGeometry(0.006, 0.014, 0.002), 0xd9a441, -0.014, 0.056, -0.008);
    add(new THREE.BoxGeometry(0.006, 0.014, 0.002), 0xd9a441, 0.014, 0.056, -0.008);
  } else {
    add(new THREE.BoxGeometry(0.064, 0.086, 0.004), 0xcbd5e1, 0, 0, -0.022);
    add(new THREE.BoxGeometry(0.052, 0.072, 0.032), 0x1e2024, 0, 0, -0.004);
    add(new THREE.BoxGeometry(0.044, 0.038, 0.010), 0x2a2e35, 0, 0, 0.016);
    add(new THREE.BoxGeometry(0.008, 0.080, 0.008), 0xd97706, 0.014, 0, 0.014);
    for (const lx of [-0.013, 0.013]) {
      for (const ly of [-0.034, 0.034]) {
        add(new THREE.BoxGeometry(0.013, 0.012, 0.010), 0xd9a441, lx, ly, 0.012);
      }
    }
    add(new THREE.BoxGeometry(0.018, 0.013, 0.008), 0x0f172a, 0, 0, 0.022);
    add(new THREE.BoxGeometry(0.010, 0.006, 0.003), 0xd9a441, -0.030, 0, 0.010);
    add(new THREE.BoxGeometry(0.010, 0.006, 0.003), 0xd9a441, 0.030, 0, 0.010);
  }

  const merged = mergeVertexColoredParts(parts);
  temps.forEach((g) => g.dispose());
  return merged;
}

function appendOldPartGeometry(
  key: CarrierSwapPartKey,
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

  if (key === 'fuse_3a') {
    add(new THREE.BoxGeometry(0.022, 0.016, 0.008), 0x3f3f46, 0, 0, 0, Math.PI / 2, 0.25, 0);
    add(new THREE.BoxGeometry(0.012, 0.006, 0.005), 0x18181b, 0, 0.002, 0, Math.PI / 2, 0.25, 0);
    add(new THREE.BoxGeometry(0.004, 0.009, 0.003), 0x94a3b8, -0.006, 0, 0.011, Math.PI / 2, 0.25, 0);
    add(new THREE.BoxGeometry(0.004, 0.009, 0.003), 0x94a3b8, 0.006, 0, 0.011, Math.PI / 2, 0.25, 0);
  } else if (key === 'cap_dual') {
    add(new THREE.CylinderGeometry(0.031, 0.031, 0.098, 16), 0x8b8e91, 0, -0.005, 0, 0, 0.4, 0);
    add(new THREE.CylinderGeometry(0.0315, 0.0315, 0.022, 16), 0x713f12, 0, 0.004, 0, 0, 0.4, 0);
    add(new THREE.SphereGeometry(0.029, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0x6b7280, 0, 0.043, 0);
    add(new THREE.BoxGeometry(0.006, 0.012, 0.002), 0x78716c, 0, 0.056, 0.012);
    add(new THREE.BoxGeometry(0.006, 0.012, 0.002), 0x78716c, -0.014, 0.056, -0.008);
    add(new THREE.BoxGeometry(0.006, 0.012, 0.002), 0x78716c, 0.014, 0.056, -0.008);
  } else {
    add(new THREE.BoxGeometry(0.064, 0.086, 0.004), 0x6b7280, 0, 0, -0.022);
    add(new THREE.BoxGeometry(0.052, 0.072, 0.032), 0x27272a, 0, 0, -0.004);
    add(new THREE.BoxGeometry(0.044, 0.038, 0.010), 0x18181b, 0, 0, 0.016);
    add(new THREE.BoxGeometry(0.008, 0.080, 0.008), 0x78350f, 0.014, 0, 0.014);
    for (const lx of [-0.013, 0.013]) {
      for (const ly of [-0.034, 0.034]) {
        add(new THREE.BoxGeometry(0.013, 0.012, 0.010), 0x57534e, lx, ly, 0.012);
      }
    }
    add(new THREE.BoxGeometry(0.018, 0.013, 0.008), 0x09090b, 0, 0, 0.022);
  }
}

/**
 * Unified Carrier 24SCA536 part-swap controller built on the shared `PhysicalPartSwapController`.
 * Preserves 100% API and behavior backwards compatibility with existing Carrier code & tests.
 */
export class CarrierPartSwapController extends PhysicalPartSwapController<CarrierSwapPartKey> {
  constructor() {
    super({
      rootName: 'CARRIER_PART_SWAP_ROOT',
      traysMeshName: 'CARRIER_SWAP_TRAYS_MERGED',
      partKeys: CARRIER_SWAP_PART_KEYS,
      specs: CARRIER_SWAP_SPECS,
      newBoxPos: CARRIER_SWAP_BOX_POS,
      newBoxSize: CARRIER_SWAP_BOX_SIZE,
      oldMatPos: CARRIER_OLD_MAT_POS,
      oldMatSize: CARRIER_OLD_MAT_SIZE,
      dragPlanePoint: [0.08, 0.34, 0.44],
      clampBounds: CARRIER_CLAMP_BOUNDS,
      allowStageWithoutBag: false,
      orderHint: 'Tablet [T] → Van Parts',
      getGroundElevation: (x, z) => getCarrierGroundElevation(x, z),
      getSolidColliders: (opts) =>
        getCarrierSolidColliders({
          elecPanelRemoved: opts.bayOpen,
          bagPlaced: opts.bagPlaced,
          disconnectDoorOpen: opts.disconnectDoorOpen
        }),
      buildNewPartGeometry,
      appendOldPartGeometry
    });
  }

  public override updateDrag(
    raycaster: THREE.Raycaster,
    opts: CarrierColliderOptions | SwapColliderOptions
  ): { inSnapRange: boolean; clampedPos: [number, number, number] } | null {
    const normalized: SwapColliderOptions =
      'elecPanelRemoved' in opts
        ? { bayOpen: opts.elecPanelRemoved, bagPlaced: opts.bagPlaced, disconnectDoorOpen: opts.disconnectDoorOpen }
        : opts;
    return super.updateDrag(raycaster, normalized);
  }

  public override endDrag(
    opts: CarrierColliderOptions | SwapColliderOptions,
    onSnapComplete: (part: CarrierSwapPartKey) => void,
    onCue?: (cue: 'snap' | 'drop' | 'blocked', part: CarrierSwapPartKey) => void
  ): void {
    const normalized: SwapColliderOptions =
      'elecPanelRemoved' in opts
        ? { bayOpen: opts.elecPanelRemoved, bagPlaced: opts.bagPlaced, disconnectDoorOpen: opts.disconnectDoorOpen }
        : opts;
    super.endDrag(normalized, onSnapComplete, onCue);
  }
}
