import * as THREE from 'three';
import type { SimSnapshot } from '@hvac/schema';
import { mergeVertexColoredParts, type VertexColoredPart } from '../meshBatcher.js';
import { disposeObjectSubtree } from '../disposal.js';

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

export interface CarrierSwapPartSpec {
  key: CarrierSwapPartKey;
  displayName: string;
  shortName: string;
  partId: string;
  ghostKey: 'fuse_ghost_socket' | 'cap_ghost_socket' | 'contactor_ghost_socket';
  newKey: 'new_part_fuse_3a' | 'new_part_cap_dual' | 'new_part_contactor';
  oldKey: 'old_part_fuse_3a' | 'old_part_cap_dual' | 'old_part_contactor';
  socketPos: readonly [number, number, number];
  newRestPos: readonly [number, number, number];
  oldRestPos: readonly [number, number, number];
  halfExtents: readonly [number, number, number];
  snapRadius: number;
  ghostShape: 'box' | 'cylinder';
  ghostSize: readonly [number, number, number];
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
    ghostSize: [0.028, 0.026, 0.014]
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
    ghostSize: [0.036, 0.114, 0.036]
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
    ghostSize: [0.064, 0.090, 0.046]
  }
};

export interface SolidAabb {
  id: string;
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
}

export interface CarrierColliderOptions {
  elecPanelRemoved: boolean;
  bagPlaced: boolean;
  disconnectDoorOpen?: boolean;
}

/**
 * Returns the exact supporting top surface Y at world `(x, z)` so dropped or dragged
 * replacement parts rest flush on the Rubber Work Mat, concrete pad/apron, or lawn.
 */
export function getCarrierGroundElevation(x: number, z: number): number {
  // Rubber Work Mat beside the Tool Bag (top surface Y = 0.008 m)
  if (x >= -0.63 && x <= -0.05 && z >= 0.55 && z <= 0.97) {
    return 0.008;
  }
  // Carrier equipment concrete pad (top surface Y = 0.000 m)
  if (x >= -0.48 && x <= 0.48 && z >= -0.48 && z <= 0.48) {
    return 0.0;
  }
  // Front kneeling concrete apron (top surface Y = -0.002 m)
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
    // Exterior house wall backing
    { id: 'house_wall', minX: -4.0, minY: -0.1, minZ: -1.2, maxX: 4.0, maxY: 3.0, maxZ: -0.58 },
    // 60A NEMA 3R wall-mounted disconnect box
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
    // 5-slab hollow cabinet preserving open electrical bay alcove
    boxes.push(
      { id: 'cab_rear', minX: -0.405, minY: 0.0, minZ: -0.405, maxX: 0.405, maxY: 0.745, maxZ: 0.305 },
      { id: 'cab_left', minX: -0.405, minY: 0.0, minZ: 0.305, maxX: 0.075, maxY: 0.745, maxZ: 0.405 },
      { id: 'cab_right', minX: 0.365, minY: 0.0, minZ: 0.305, maxX: 0.405, maxY: 0.745, maxZ: 0.405 },
      { id: 'cab_bottom', minX: 0.075, minY: 0.0, minZ: 0.305, maxX: 0.365, maxY: 0.165, maxZ: 0.405 },
      { id: 'cab_top', minX: 0.075, minY: 0.645, minZ: 0.305, maxX: 0.365, maxY: 0.745, maxZ: 0.405 },
      // Leaning removed electrical access cover on right side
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
 * so dragged parts slide naturally around solid surfaces and never clip or sink.
 */
export function clampPartAgainstColliders(
  pos: THREE.Vector3,
  halfExtents: readonly [number, number, number],
  opts: CarrierColliderOptions,
  out: THREE.Vector3
): THREE.Vector3 {
  out.copy(pos);
  const hx = halfExtents[0];
  const hy = halfExtents[1];
  const hz = halfExtents[2];

  // Keep within reachable jobsite bounds
  out.x = THREE.MathUtils.clamp(out.x, -1.25, 1.25);
  out.y = THREE.MathUtils.clamp(out.y, -0.05, 1.45);
  out.z = THREE.MathUtils.clamp(out.z, -0.58 + hz, 1.25);

  const colliders = getCarrierSolidColliders(opts);
  for (let pass = 0; pass < 2; pass++) {
    for (const box of colliders) {
      const minX = box.minX - hx;
      const maxX = box.maxX + hx;
      const minY = box.minY - hy;
      const maxY = box.maxY + hy;
      const minZ = box.minZ - hz;
      const maxZ = box.maxZ + hz;

      if (
        out.x > minX && out.x < maxX &&
        out.y > minY && out.y < maxY &&
        out.z > minZ && out.z < maxZ
      ) {
        const pushNegX = out.x - minX;
        const pushPosX = maxX - out.x;
        const pushPosY = maxY - out.y;
        const pushNegZ = out.z - minZ;
        const pushPosZ = maxZ - out.z;

        // Never push downward below ground — prefer front/side/upward slide
        let bestPen = pushPosZ;
        let axis: 'nx' | 'px' | 'py' | 'nz' | 'pz' = 'pz';

        if (pushPosY < bestPen) {
          bestPen = pushPosY;
          axis = 'py';
        }
        if (pushPosX < bestPen) {
          bestPen = pushPosX;
          axis = 'px';
        }
        if (pushNegX < bestPen) {
          bestPen = pushNegX;
          axis = 'nx';
        }
        if (pushNegZ < bestPen && box.id !== 'house_wall') {
          bestPen = pushNegZ;
          axis = 'nz';
        }

        if (axis === 'nx') out.x = minX;
        else if (axis === 'px') out.x = maxX;
        else if (axis === 'py') out.y = maxY;
        else if (axis === 'nz') out.z = minZ;
        else out.z = maxZ;
      }
    }
  }

  // Final hard ground & wall guarantees
  const groundY = getCarrierGroundElevation(out.x, out.z);
  if (out.y < groundY + hy) out.y = groundY + hy;
  if (out.z < -0.58 + hz) out.z = -0.58 + hz;
  return out;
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
    // Crisp purple 3A ATC blade fuse + twin bright silver blades on small grip tab
    add(new THREE.BoxGeometry(0.022, 0.017, 0.008), 0x9333ea, 0, 0.003, 0);
    add(new THREE.BoxGeometry(0.024, 0.004, 0.010), 0xc084fc, 0, 0.012, 0);
    add(new THREE.BoxGeometry(0.004, 0.010, 0.004), 0xe2e8f0, -0.006, -0.008, 0);
    add(new THREE.BoxGeometry(0.004, 0.010, 0.004), 0xe2e8f0, 0.006, -0.008, 0);
  } else if (key === 'cap_dual') {
    // Brushed aluminum 45/5 uF dual-run capacitor + blue OEM band + 4-3-2 brass spade blades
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
    // Crisp Eaton C25 1P+Shunt contactor with copper shunt bar & brass box lugs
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
    // Smoked/charred blown 3A fuse (visually distinct from bright purple new fuse)
    add(new THREE.BoxGeometry(0.022, 0.016, 0.008), 0x3f3f46, 0, 0, 0, Math.PI / 2, 0.25, 0);
    add(new THREE.BoxGeometry(0.012, 0.006, 0.005), 0x18181b, 0, 0.002, 0, Math.PI / 2, 0.25, 0);
    add(new THREE.BoxGeometry(0.004, 0.009, 0.003), 0x94a3b8, -0.006, 0, 0.011, Math.PI / 2, 0.25, 0);
    add(new THREE.BoxGeometry(0.004, 0.009, 0.003), 0x94a3b8, 0.006, 0, 0.011, Math.PI / 2, 0.25, 0);
  } else if (key === 'cap_dual') {
    // Oxidized/bulged failed capacitor with dark scorched rim
    add(new THREE.CylinderGeometry(0.031, 0.031, 0.098, 16), 0x8b8e91, 0, -0.005, 0, 0, 0.4, 0);
    add(new THREE.CylinderGeometry(0.0315, 0.0315, 0.022, 16), 0x713f12, 0, 0.004, 0, 0, 0.4, 0);
    add(new THREE.SphereGeometry(0.029, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0x6b7280, 0, 0.043, 0);
    add(new THREE.BoxGeometry(0.006, 0.012, 0.002), 0x78716c, 0, 0.056, 0.012);
    add(new THREE.BoxGeometry(0.006, 0.012, 0.002), 0x78716c, -0.014, 0.056, -0.008);
    add(new THREE.BoxGeometry(0.006, 0.012, 0.002), 0x78716c, 0.014, 0.056, -0.008);
  } else {
    // Dusty/soot-pitted failed contactor with darkened lug faces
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

function buildOldPartMesh(key: CarrierSwapPartKey): THREE.Mesh {
  const parts: VertexColoredPart[] = [];
  const temps: THREE.BufferGeometry[] = [];
  appendOldPartGeometry(key, new THREE.Vector3(0, 0, 0), parts, temps);
  const geo = mergeVertexColoredParts(parts);
  temps.forEach((g) => g.dispose());
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.20 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = `OLD_FLY_${key.toUpperCase()}`;
  mesh.castShadow = true;
  mesh.visible = false;
  return mesh;
}

export interface PartSwapDebugState {
  newBoxVisible: boolean;
  oldMatVisible: boolean;
  stagedParts: CarrierSwapPartKey[];
  removedParts: CarrierSwapPartKey[];
  settledOldParts: CarrierSwapPartKey[];
  selectedPart: CarrierSwapPartKey | null;
  draggingPart: CarrierSwapPartKey | null;
  dragWorldPos: [number, number, number] | null;
  inSnapRange: boolean;
  animatingSnapPart: CarrierSwapPartKey | null;
  animatingDropPart: CarrierSwapPartKey | null;
  ghostSocketsVisible: CarrierSwapPartKey[];
}

interface SnapAnim {
  part: CarrierSwapPartKey;
  from: THREE.Vector3;
  to: THREE.Vector3;
  t: number;
  duration: number;
  onComplete?: (part: CarrierSwapPartKey) => void;
}

interface DropAnim {
  part: CarrierSwapPartKey;
  pos: THREE.Vector3;
  vy: number;
  target: THREE.Vector3;
  bounced: boolean;
  onLand?: (part: CarrierSwapPartKey) => void;
}

interface PullAnim {
  part: CarrierSwapPartKey;
  from: THREE.Vector3;
  pullOut: THREE.Vector3;
  to: THREE.Vector3;
  t: number;
  duration: number;
}

/**
 * Unified Carrier 24SCA536 part-swap controller shared by the 3A ATC fuse, 45/5 µF dual-run
 * capacitor, and Eaton C25 contactor. Handles grounded bag-side staging, animated old-part
 * removal onto the salvage mat, pulsing green Ghost Sockets, collider-clamped drag-and-drop,
 * socket snapping, kinematic gravity drops, and click-to-snap fallback.
 */
export class CarrierPartSwapController {
  public readonly root = new THREE.Group();
  private swapTraysMesh: THREE.Mesh | null = null;
  private readonly swapTraysMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.78,
    metalness: 0.14
  });
  private newBoxVisibleFlag = false;
  private oldMatVisibleFlag = false;
  private lastSwapTraysKey = '';
  private readonly stagedMeshes = {} as Record<CarrierSwapPartKey, THREE.Mesh>;
  private readonly stagedMats = {} as Record<CarrierSwapPartKey, THREE.MeshStandardMaterial>;
  private readonly flyingOldMeshes = {} as Record<CarrierSwapPartKey, THREE.Mesh>;
  private readonly ghostSocketMeshes = {} as Record<CarrierSwapPartKey, THREE.Mesh>;
  private readonly ghostSocketMats = {} as Record<CarrierSwapPartKey, THREE.MeshStandardMaterial>;
  private readonly interactiveMeshesList: THREE.Object3D[] = [];

  private prevMountedState: Record<CarrierSwapPartKey, 'original' | 'removed' | 'new_installed'> = {
    fuse_3a: 'original',
    cap_dual: 'original',
    contactor: 'original'
  };
  private stagedSet = new Set<CarrierSwapPartKey>();
  private removedSet = new Set<CarrierSwapPartKey>();
  private settledOldSet = new Set<CarrierSwapPartKey>();
  private hasSyncedOnce = false;

  private selectedPart: CarrierSwapPartKey | null = null;
  private draggingPart: CarrierSwapPartKey | null = null;
  private inSnapRange = false;
  private snapAnim: SnapAnim | null = null;
  private dropAnim: DropAnim | null = null;
  private pullAnims: PullAnim[] = [];

  private highlightTargetKey: string | null = null;
  private highlightColorHex = '#00E5FF';
  private highlightBrightness = 1.0;

  // Reusable zero-GC scratch math fields
  private readonly _dragPlane = new THREE.Plane();
  private readonly _dragPlaneNormal = new THREE.Vector3();
  private readonly _dragPlanePoint = new THREE.Vector3(0.08, 0.34, 0.44);
  private readonly _rawHit = new THREE.Vector3();
  private readonly _clampedPos = new THREE.Vector3();
  private readonly _dragTarget = new THREE.Vector3();
  private readonly _socketVec = new THREE.Vector3();
  private readonly _rayClosest = new THREE.Vector3();
  private readonly _arcPos = new THREE.Vector3();
  private readonly _tmpColor = new THREE.Color();

  constructor() {
    this.root.name = 'CARRIER_PART_SWAP_ROOT';

    // 1. Build staged new part meshes, flying old part meshes & pulsing emerald ghost sockets
    //    (New Part Box & Old Parts Salvage Mat merge into ONE dynamic `swapTraysMesh` = <= 1 DC total!)
    for (const key of CARRIER_SWAP_PART_KEYS) {
      const spec = CARRIER_SWAP_SPECS[key];

      const mat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: key === 'cap_dual' ? 0.30 : 0.46,
        metalness: key === 'cap_dual' ? 0.65 : key === 'contactor' ? 0.34 : 0.14
      });
      const mesh = new THREE.Mesh(buildNewPartGeometry(key), mat);
      mesh.name = `STAGED_NEW_${key.toUpperCase()}`;
      mesh.position.set(spec.newRestPos[0], spec.newRestPos[1], spec.newRestPos[2]);
      mesh.castShadow = true;
      mesh.visible = false;
      mesh.userData = {
        kind: 'staged_new_part',
        part: key,
        label: `${spec.displayName} — Drag or click to install`
      };
      this.stagedMeshes[key] = mesh;
      this.stagedMats[key] = mat;
      this.interactiveMeshesList.push(mesh);
      this.root.add(mesh);

      const flyOld = buildOldPartMesh(key);
      this.flyingOldMeshes[key] = flyOld;
      this.root.add(flyOld);

      const gMat = new THREE.MeshStandardMaterial({
        color: 0x22c55e,
        emissive: 0x10b981,
        emissiveIntensity: 0.9,
        transparent: true,
        opacity: 0.52,
        roughness: 0.25,
        metalness: 0.05,
        depthWrite: false
      });
      const gGeo =
        spec.ghostShape === 'cylinder'
          ? new THREE.CylinderGeometry(spec.ghostSize[0], spec.ghostSize[0], spec.ghostSize[1], 20)
          : new THREE.BoxGeometry(spec.ghostSize[0], spec.ghostSize[1], spec.ghostSize[2]);
      const gMesh = new THREE.Mesh(gGeo, gMat);
      gMesh.name = `${key.toUpperCase()}_GHOST_SOCKET`;
      gMesh.position.set(spec.socketPos[0], spec.socketPos[1], spec.socketPos[2]);
      gMesh.visible = false;
      gMesh.userData = {
        kind: 'part_ghost_socket',
        part: key,
        label: `Empty ${spec.shortName} Socket — Drag or click new part to install`
      };
      this.ghostSocketMeshes[key] = gMesh;
      this.ghostSocketMats[key] = gMat;
      this.interactiveMeshesList.push(gMesh);
      this.root.add(gMesh);
    }
  }

  public getInteractiveMeshes(): THREE.Object3D[] {
    return this.interactiveMeshesList;
  }

  public getStagedMesh(part: CarrierSwapPartKey): THREE.Mesh {
    return this.stagedMeshes[part];
  }

  public setHighlightConfig(colorHex: string, brightness: number): void {
    this.highlightColorHex = colorHex;
    this.highlightBrightness = THREE.MathUtils.clamp(Number.isFinite(brightness) ? brightness : 1.0, 0.25, 2.0);
  }

  public setHighlightTarget(key: string | null): void {
    this.highlightTargetKey = key;
    for (const k of CARRIER_SWAP_PART_KEYS) {
      const spec = CARRIER_SWAP_SPECS[k];
      if (key !== spec.newKey && this.selectedPart !== k) {
        this.stagedMats[k].emissive.setHex(0x000000);
        this.stagedMats[k].emissiveIntensity = 0;
      }
    }
  }

  public getActiveEmissiveGlowInfo(): { matCount: number; emissiveIntensity: number } {
    for (const k of CARRIER_SWAP_PART_KEYS) {
      const spec = CARRIER_SWAP_SPECS[k];
      if (this.highlightTargetKey === spec.newKey) {
        return { matCount: 1, emissiveIntensity: this.stagedMats[k].emissiveIntensity };
      }
      if (this.highlightTargetKey === spec.ghostKey) {
        return { matCount: 1, emissiveIntensity: this.ghostSocketMats[k].emissiveIntensity };
      }
    }
    return { matCount: 0, emissiveIntensity: 0 };
  }

  public getSelectedPart(): CarrierSwapPartKey | null {
    return this.selectedPart;
  }

  public setSelectedPart(part: CarrierSwapPartKey | null): void {
    if (this.selectedPart === part) return;
    if (this.selectedPart) {
      const prev = this.selectedPart;
      if (this.draggingPart !== prev && this.snapAnim?.part !== prev && this.dropAnim?.part !== prev) {
        const sp = CARRIER_SWAP_SPECS[prev];
        this.stagedMeshes[prev].position.set(sp.newRestPos[0], sp.newRestPos[1], sp.newRestPos[2]);
      }
      this.stagedMats[prev].emissive.setHex(0x000000);
      this.stagedMats[prev].emissiveIntensity = 0;
    }
    this.selectedPart = part;
  }

  public isDragging(): boolean {
    return this.draggingPart !== null;
  }

  public beginDrag(part: CarrierSwapPartKey, camera: THREE.Camera): void {
    if (!this.stagedSet.has(part)) return;
    this.draggingPart = part;
    this.selectedPart = null;
    this.inSnapRange = false;
    if (this.dropAnim?.part === part) this.dropAnim = null;
    if (this.snapAnim?.part === part) this.snapAnim = null;

    // Camera-facing vertical-tilted work plane spanning box <-> open bay front
    camera.getWorldDirection(this._dragPlaneNormal).negate();
    this._dragPlaneNormal.y *= 0.25;
    if (this._dragPlaneNormal.lengthSq() < 1e-4) this._dragPlaneNormal.set(0, 0, 1);
    this._dragPlaneNormal.normalize();
    this._dragPlane.setFromNormalAndCoplanarPoint(this._dragPlaneNormal, this._dragPlanePoint);

    const mesh = this.stagedMeshes[part];
    mesh.position.y += 0.045;
    mesh.updateMatrixWorld(true);
  }

  public updateDrag(
    raycaster: THREE.Raycaster,
    opts: CarrierColliderOptions
  ): { inSnapRange: boolean; clampedPos: [number, number, number] } | null {
    const part = this.draggingPart;
    if (!part) return null;
    const spec = CARRIER_SWAP_SPECS[part];
    const mesh = this.stagedMeshes[part];

    // Check direct magnetic attraction toward matching EMPTY Ghost Socket first
    this._socketVec.set(spec.socketPos[0], spec.socketPos[1], spec.socketPos[2]);
    let snap = false;
    if (opts.elecPanelRemoved && this.removedSet.has(part)) {
      const distSq = raycaster.ray.distanceSqToPoint(this._socketVec);
      if (distSq <= spec.snapRadius * spec.snapRadius) {
        snap = true;
        this._clampedPos.copy(this._socketVec);
        this._clampedPos.z += spec.halfExtents[2] + 0.025;
      }
    }

    if (!snap) {
      if (raycaster.ray.intersectPlane(this._dragPlane, this._rawHit)) {
        clampPartAgainstColliders(this._rawHit, spec.halfExtents, opts, this._clampedPos);
      } else {
        // Ray nearly parallel to plane: project onto distance along ray matching current depth
        raycaster.ray.closestPointToPoint(mesh.position, this._rayClosest);
        clampPartAgainstColliders(this._rayClosest, spec.halfExtents, opts, this._clampedPos);
      }
    }

    this.inSnapRange = snap;
    mesh.position.lerp(this._clampedPos, 0.42);
    // Double-clamp mesh position so fast dragging never clips through floor or walls during lerp
    clampPartAgainstColliders(mesh.position, spec.halfExtents, opts, this._dragTarget);
    if (!snap) {
      mesh.position.copy(this._dragTarget);
    }

    return {
      inSnapRange: this.inSnapRange,
      clampedPos: [
        Number(mesh.position.x.toFixed(3)),
        Number(mesh.position.y.toFixed(3)),
        Number(mesh.position.z.toFixed(3))
      ]
    };
  }

  public endDrag(
    opts: CarrierColliderOptions,
    onSnapComplete: (part: CarrierSwapPartKey) => void,
    onCue?: (cue: 'snap' | 'drop' | 'blocked', part: CarrierSwapPartKey) => void
  ): void {
    const part = this.draggingPart;
    if (!part) return;
    this.draggingPart = null;
    const spec = CARRIER_SWAP_SPECS[part];
    const mesh = this.stagedMeshes[part];

    if (this.inSnapRange && opts.elecPanelRemoved && this.removedSet.has(part)) {
      this.inSnapRange = false;
      this.startSnapAnim(part, mesh.position, onSnapComplete, 0.20);
      onCue?.('snap', part);
      return;
    }

    this.inSnapRange = false;
    // Notify if player dropped right over an occupied mount (old part still bolted in!)
    this._socketVec.set(spec.socketPos[0], spec.socketPos[1], spec.socketPos[2]);
    if (opts.elecPanelRemoved && !this.removedSet.has(part) && mesh.position.distanceTo(this._socketVec) < spec.snapRadius + 0.08) {
      onCue?.('blocked', part);
    } else {
      onCue?.('drop', part);
    }
    this.startGravityDrop(part, mesh.position);
  }

  public cancelDrag(): void {
    const part = this.draggingPart;
    if (!part) return;
    this.draggingPart = null;
    this.inSnapRange = false;
    this.startGravityDrop(part, this.stagedMeshes[part].position);
  }

  public triggerClickSnap(
    part: CarrierSwapPartKey,
    onSnapComplete: (part: CarrierSwapPartKey) => void,
    onCue?: (cue: 'snap' | 'drop' | 'blocked', part: CarrierSwapPartKey) => void
  ): boolean {
    if (!this.stagedSet.has(part) || !this.removedSet.has(part)) return false;
    this.selectedPart = null;
    this.draggingPart = null;
    this.dropAnim = null;
    this.inSnapRange = false;
    const mesh = this.stagedMeshes[part];
    this.startSnapAnim(part, mesh.position, onSnapComplete, 0.26);
    onCue?.('snap', part);
    return true;
  }

  private startSnapAnim(
    part: CarrierSwapPartKey,
    from: THREE.Vector3,
    onComplete: (part: CarrierSwapPartKey) => void,
    duration: number
  ): void {
    const spec = CARRIER_SWAP_SPECS[part];
    this.snapAnim = {
      part,
      from: from.clone(),
      to: new THREE.Vector3(spec.socketPos[0], spec.socketPos[1], spec.socketPos[2]),
      t: 0,
      duration,
      onComplete
    };
  }

  private startGravityDrop(part: CarrierSwapPartKey, from: THREE.Vector3): void {
    const spec = CARRIER_SWAP_SPECS[part];
    this.dropAnim = {
      part,
      pos: from.clone(),
      vy: 0.22,
      target: new THREE.Vector3(spec.newRestPos[0], spec.newRestPos[1], spec.newRestPos[2]),
      bounced: false
    };
  }

  private rebuildSwapTraysMesh(showNewBox: boolean, showOldMat: boolean): void {
    const key = `${showNewBox ? 1 : 0}|${showOldMat ? 1 : 0}|${Array.from(this.settledOldSet).sort().join(',')}`;
    if (key === this.lastSwapTraysKey) return;
    this.lastSwapTraysKey = key;

    if (!showNewBox && !showOldMat) {
      if (this.swapTraysMesh) this.swapTraysMesh.visible = false;
      return;
    }

    const parts: VertexColoredPart[] = [];
    const temps: THREE.BufferGeometry[] = [];
    const add = (g: THREE.BufferGeometry, color: number, x: number, y: number, z: number) => {
      temps.push(g);
      parts.push({ geo: g, color, matrix: new THREE.Matrix4().makeTranslation(x, y, z) });
    };

    if (showNewBox) {
      const [bw, bh, bd] = CARRIER_SWAP_BOX_SIZE;
      const [bx, by, bz] = CARRIER_SWAP_BOX_POS;
      // Kraft corrugated bottom + white foam tray liner
      add(new THREE.BoxGeometry(bw, 0.005, bd), 0xd6b07c, bx, by + 0.0025, bz);
      add(new THREE.BoxGeometry(bw - 0.010, 0.004, bd - 0.010), 0xf1f5f9, bx, by + 0.006, bz);
      // Side walls & tall back wall with cobalt-blue OEM trim band; low front lip so parts grab cleanly!
      add(new THREE.BoxGeometry(bw, bh, 0.005), 0xcda46e, bx, by + bh * 0.5, bz - bd * 0.5 + 0.0025);
      add(new THREE.BoxGeometry(bw, 0.009, 0.006), 0x0284c7, bx, by + bh - 0.006, bz - bd * 0.5 + 0.0025);
      add(new THREE.BoxGeometry(0.005, bh * 0.85, bd), 0xc89d66, bx - bw * 0.5 + 0.0025, by + bh * 0.425, bz);
      add(new THREE.BoxGeometry(0.005, bh * 0.85, bd), 0xc89d66, bx + bw * 0.5 - 0.0025, by + bh * 0.425, bz);
      add(new THREE.BoxGeometry(bw, 0.014, 0.005), 0xd6b07c, bx, by + 0.007, bz + bd * 0.5 - 0.0025);
      add(new THREE.BoxGeometry(bw, 0.004, 0.006), 0x0284c7, bx, by + 0.012, bz + bd * 0.5 - 0.0025);
    }

    if (showOldMat) {
      const [mw, mh, md] = CARRIER_OLD_MAT_SIZE;
      const [mx, my, mz] = CARRIER_OLD_MAT_POS;
      // Dark charcoal salvage mat with amber caution border (visually distinct from blue/kraft New Part Box)
      add(new THREE.BoxGeometry(mw, mh, md), 0x1e293b, mx, my + mh * 0.5, mz);
      add(new THREE.BoxGeometry(mw, 0.003, 0.006), 0xd97706, mx, my + mh + 0.001, mz - md * 0.5 + 0.003);
      add(new THREE.BoxGeometry(mw, 0.003, 0.006), 0xd97706, mx, my + mh + 0.001, mz + md * 0.5 - 0.003);
      add(new THREE.BoxGeometry(0.006, 0.003, md), 0xd97706, mx - mw * 0.5 + 0.003, my + mh + 0.001, mz);
      add(new THREE.BoxGeometry(0.006, 0.003, md), 0xd97706, mx + mw * 0.5 - 0.003, my + mh + 0.001, mz);

      for (const pk of this.settledOldSet) {
        const sp = CARRIER_SWAP_SPECS[pk];
        appendOldPartGeometry(
          pk,
          new THREE.Vector3(sp.oldRestPos[0], sp.oldRestPos[1], sp.oldRestPos[2]),
          parts,
          temps
        );
      }
    }

    const merged = mergeVertexColoredParts(parts);
    temps.forEach((g) => g.dispose());
    if (!this.swapTraysMesh) {
      this.swapTraysMesh = new THREE.Mesh(merged, this.swapTraysMat);
      this.swapTraysMesh.name = 'CARRIER_SWAP_TRAYS_MERGED';
      this.swapTraysMesh.receiveShadow = true;
      this.swapTraysMesh.castShadow = true;
      this.root.add(this.swapTraysMesh);
    } else {
      this.swapTraysMesh.geometry.dispose();
      this.swapTraysMesh.geometry = merged;
    }
    this.swapTraysMesh.visible = true;
  }

  public syncFromSnapshot(
    snap: SimSnapshot,
    showBayInterior: boolean,
    dt: number,
    elapsed: number
  ): void {
    const pp = snap.workspace.physicalParts;
    if (!pp) return;
    const bagPlaced = snap.workspace.bagPlaced;

    this.stagedSet.clear();
    this.removedSet.clear();

    let anyStaged = false;
    let oldDirty = false;

    for (const key of CARRIER_SWAP_PART_KEYS) {
      const state = pp[key];
      const spec = CARRIER_SWAP_SPECS[key];
      if (!state) continue;

      if (state.stagedNew) {
        this.stagedSet.add(key);
        anyStaged = true;
      }
      if (state.mountedState === 'removed') {
        this.removedSet.add(key);
      }

      // Detect pull-out transitions ('original' -> 'removed') to fly old part smoothly onto salvage mat
      const prev = this.prevMountedState[key];
      if (this.hasSyncedOnce && prev === 'original' && state.mountedState === 'removed') {
        const pullOut = new THREE.Vector3(spec.socketPos[0], spec.socketPos[1] + 0.02, spec.socketPos[2] + 0.14);
        this.pullAnims.push({
          part: key,
          from: new THREE.Vector3(spec.socketPos[0], spec.socketPos[1], spec.socketPos[2]),
          pullOut,
          to: new THREE.Vector3(spec.oldRestPos[0], spec.oldRestPos[1], spec.oldRestPos[2]),
          t: 0,
          duration: 0.55
        });
        this.flyingOldMeshes[key].position.set(spec.socketPos[0], spec.socketPos[1], spec.socketPos[2]);
        this.flyingOldMeshes[key].visible = true;
        oldDirty = true;
      } else if (!this.hasSyncedOnce && state.mountedState !== 'original') {
        this.settledOldSet.add(key);
        oldDirty = true;
      } else if (state.mountedState === 'original') {
        if (this.settledOldSet.delete(key)) oldDirty = true;
        for (let pi = this.pullAnims.length - 1; pi >= 0; pi--) {
          if (this.pullAnims[pi].part === key) {
            this.flyingOldMeshes[key].visible = false;
            this.pullAnims.splice(pi, 1);
            oldDirty = true;
          }
        }
      }
      this.prevMountedState[key] = state.mountedState;

      // Update Ghost Socket visibility & pulsing emerald glow (0 DC while seated!)
      const gMesh = this.ghostSocketMeshes[key];
      const gMat = this.ghostSocketMats[key];
      const showGhost = showBayInterior && state.mountedState === 'removed';
      gMesh.visible = showGhost;
      if (showGhost) {
        const pulse = 0.5 + 0.5 * Math.sin(elapsed * 6.0);
        const readyToSnap = state.stagedNew || this.snapAnim?.part === key;
        const draggingThis = this.draggingPart === key;
        const isHighlighted = this.highlightTargetKey === spec.ghostKey;
        const boost = isHighlighted || (draggingThis && this.inSnapRange) ? 1.55 : readyToSnap ? 1.0 : 0.65;
        gMat.opacity = Math.min(0.9, (0.36 + pulse * 0.28) * boost);
        gMat.emissive.setHex(draggingThis && this.inSnapRange ? 0x4ade80 : 0x10b981);
        gMat.emissiveIntensity = (0.68 + pulse * 0.72) * boost;
        gMesh.userData.label = readyToSnap
          ? `Empty ${spec.shortName} Socket — Drag or click new part to snap in`
          : `Empty ${spec.shortName} Socket — Order new ${spec.shortName} from Tablet [T] → Van Parts`;
      }

      // Staged new part mesh visibility & resting/selected bob
      const mesh = this.stagedMeshes[key];
      const mat = this.stagedMats[key];
      const keepVisibleForAnim = this.snapAnim?.part === key || this.dropAnim?.part === key;
      mesh.visible = (state.stagedNew && bagPlaced) || keepVisibleForAnim;

      if (!state.stagedNew && !keepVisibleForAnim && this.selectedPart === key) {
        this.selectedPart = null;
      }

      if (
        mesh.visible &&
        this.draggingPart !== key &&
        this.snapAnim?.part !== key &&
        this.dropAnim?.part !== key
      ) {
        const isSel = this.selectedPart === key;
        const lift = isSel ? 0.042 + Math.sin(elapsed * 5.0) * 0.008 : 0;
        mesh.position.set(spec.newRestPos[0], spec.newRestPos[1] + lift, spec.newRestPos[2]);
        mesh.rotation.set(0, isSel ? Math.sin(elapsed * 3.0) * 0.16 : 0, 0);
      }

      // Tutorial highlight or selected-part emissive pulse
      if (mesh.visible) {
        if (this.highlightTargetKey === spec.newKey || this.selectedPart === key) {
          const p = (0.42 + Math.sin(elapsed * 5.4) * 0.28) * this.highlightBrightness;
          mat.emissive.copy(this._tmpColor.set(this.selectedPart === key ? '#22c55e' : this.highlightColorHex));
          mat.emissiveIntensity = p;
        } else {
          mat.emissive.setHex(0x000000);
          mat.emissiveIntensity = 0;
        }
      }
    }

    this.hasSyncedOnce = true;

    // Step animated old-part pull-out & arc to salvage mat
    for (let i = this.pullAnims.length - 1; i >= 0; i--) {
      const anim = this.pullAnims[i];
      anim.t += dt;
      const p = Math.min(1, anim.t / anim.duration);
      const fm = this.flyingOldMeshes[anim.part];
      if (p < 0.28) {
        const u = p / 0.28;
        const e = 1 - (1 - u) * (1 - u);
        fm.position.lerpVectors(anim.from, anim.pullOut, e);
        fm.rotation.set(e * 0.25, 0, 0);
      } else {
        const u = (p - 0.28) / 0.72;
        const e = u * u * (3 - 2 * u);
        this._arcPos.lerpVectors(anim.pullOut, anim.to, e);
        this._arcPos.y += Math.sin(e * Math.PI) * 0.12;
        fm.position.copy(this._arcPos);
        fm.rotation.set((1 - e) * 0.25, e * 0.45, 0);
      }
      if (p >= 1) {
        fm.visible = false;
        this.settledOldSet.add(anim.part);
        this.pullAnims.splice(i, 1);
        oldDirty = true;
      }
    }

    // Step snap-in animation into Ghost Socket
    if (this.snapAnim) {
      const a = this.snapAnim;
      a.t += dt;
      const u = Math.min(1, a.t / a.duration);
      const e = 1 - Math.pow(1 - u, 3);
      this._arcPos.lerpVectors(a.from, a.to, e);
      this._arcPos.z += Math.sin(e * Math.PI) * 0.04;
      this.stagedMeshes[a.part].position.copy(this._arcPos);
      this.stagedMeshes[a.part].rotation.set(0, 0, 0);
      if (u >= 1) {
        const done = a.onComplete;
        const pk = a.part;
        this.snapAnim = null;
        this.stagedMeshes[pk].visible = false;
        done?.(pk);
      }
    }

    // Step kinematic gravity drop back onto the New Part Box beside the Tool Bag (no floating!)
    if (this.dropAnim) {
      const d = this.dropAnim;
      d.vy -= 9.8 * dt;
      d.pos.y += d.vy * dt;
      const hEase = 1 - Math.exp(-dt * 9.5);
      d.pos.x += (d.target.x - d.pos.x) * hEase;
      d.pos.z += (d.target.z - d.pos.z) * hEase;

      if (d.pos.y <= d.target.y) {
        d.pos.y = d.target.y;
        if (!d.bounced && Math.abs(d.vy) > 0.75) {
          d.bounced = true;
          d.vy = -d.vy * 0.24;
        } else {
          d.pos.copy(d.target);
          const landedCb = d.onLand;
          const pk = d.part;
          this.dropAnim = null;
          this.stagedMeshes[pk].position.copy(d.target);
          landedCb?.(pk);
        }
      }
      if (this.dropAnim) {
        this.stagedMeshes[d.part].position.copy(d.pos);
      }
    }

    this.newBoxVisibleFlag = bagPlaced && (anyStaged || this.snapAnim !== null || this.dropAnim !== null);
    this.oldMatVisibleFlag = bagPlaced && (this.settledOldSet.size > 0 || this.pullAnims.length > 0);
    if (oldDirty || this.newBoxVisibleFlag || this.oldMatVisibleFlag || this.swapTraysMesh?.visible) {
      this.rebuildSwapTraysMesh(this.newBoxVisibleFlag, this.oldMatVisibleFlag);
    }
  }

  public getBeaconWorldPos(key: string, out: THREE.Vector3): boolean {
    for (const k of CARRIER_SWAP_PART_KEYS) {
      const spec = CARRIER_SWAP_SPECS[k];
      if (key === spec.ghostKey) {
        out.set(spec.socketPos[0], spec.socketPos[1], spec.socketPos[2]);
        return true;
      }
      if (key === spec.newKey) {
        const m = this.stagedMeshes[k];
        if (m.visible) m.getWorldPosition(out);
        else out.set(spec.newRestPos[0], spec.newRestPos[1], spec.newRestPos[2]);
        return true;
      }
      if (key === spec.oldKey) {
        out.set(spec.oldRestPos[0], spec.oldRestPos[1], spec.oldRestPos[2]);
        return true;
      }
    }
    return false;
  }

  public getDebugState(): PartSwapDebugState {
    const dp = this.draggingPart;
    const dragWorldPos: [number, number, number] | null = dp
      ? [
          Number(this.stagedMeshes[dp].position.x.toFixed(3)),
          Number(this.stagedMeshes[dp].position.y.toFixed(3)),
          Number(this.stagedMeshes[dp].position.z.toFixed(3))
        ]
      : null;

    return {
      newBoxVisible: this.newBoxVisibleFlag,
      oldMatVisible: this.oldMatVisibleFlag,
      stagedParts: Array.from(this.stagedSet),
      removedParts: Array.from(this.removedSet),
      settledOldParts: Array.from(this.settledOldSet),
      selectedPart: this.selectedPart,
      draggingPart: this.draggingPart,
      dragWorldPos,
      inSnapRange: this.inSnapRange,
      animatingSnapPart: this.snapAnim?.part ?? null,
      animatingDropPart: this.dropAnim?.part ?? null,
      ghostSocketsVisible: CARRIER_SWAP_PART_KEYS.filter((k) => this.ghostSocketMeshes[k].visible)
    };
  }

  public reset(): void {
    this.prevMountedState = { fuse_3a: 'original', cap_dual: 'original', contactor: 'original' };
    this.stagedSet.clear();
    this.removedSet.clear();
    this.settledOldSet.clear();
    this.lastSwapTraysKey = '';
    this.newBoxVisibleFlag = false;
    this.oldMatVisibleFlag = false;
    this.hasSyncedOnce = false;
    this.selectedPart = null;
    this.draggingPart = null;
    this.inSnapRange = false;
    this.snapAnim = null;
    this.dropAnim = null;
    this.pullAnims = [];
    this.highlightTargetKey = null;
    if (this.swapTraysMesh) {
      this.swapTraysMesh.visible = false;
    }
    for (const k of CARRIER_SWAP_PART_KEYS) {
      const sp = CARRIER_SWAP_SPECS[k];
      this.stagedMeshes[k].visible = false;
      this.stagedMeshes[k].position.set(sp.newRestPos[0], sp.newRestPos[1], sp.newRestPos[2]);
      this.stagedMeshes[k].rotation.set(0, 0, 0);
      this.stagedMats[k].emissive.setHex(0x000000);
      this.stagedMats[k].emissiveIntensity = 0;
      this.flyingOldMeshes[k].visible = false;
      this.ghostSocketMeshes[k].visible = false;
    }
  }

  public dispose(): void {
    this.reset();
    disposeObjectSubtree(this.root);
  }
}
