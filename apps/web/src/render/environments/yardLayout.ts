import * as THREE from 'three';
import type { Season, TimeOfDay, WeatherMood, YardLayoutPreset } from '@hvac/schema';
import { mergeVertexColoredParts, type VertexColoredPart } from '../meshBatcher.js';
import type { MicroMapSet, ResolvedGraphicsConfig } from '../graphicsPresets.js';
import type { LoadedGlbAsset } from '../gltfLoader.js';
import { YARD_ANCHORS, type ModelRegistry } from '../modelRegistry.js';
import { disposeObjectSubtree } from '../disposal.js';
import { SEASON_VISUAL_PALETTES } from './atmosphereController.js';
import type { Aabb3, ClearanceViolation } from './kitchenLayout.js';

export type YardModelKey =
  | 'yard_house_wall'
  | 'yard_house_accents'
  | 'yard_fence_panel'
  | 'yard_ground_pad'
  | 'yard_shrub_cluster';

export interface YardModulePlacement {
  id: string;
  modelKey: YardModelKey;
  position: [number, number, number];
  rotationY?: number;
  scale?: [number, number, number];
}

export interface YardLayoutSpec {
  preset: YardLayoutPreset;
  label: string;
  walkBoundsX: [number, number];
  walkBoundsZ: [number, number];
  placements: readonly YardModulePlacement[];
  propBoxes: readonly Aabb3[];
}

/**
 * Protected no-spawn clearance volumes for the Carrier 24SCA536 split AC condenser.
 * House wall sits strictly flush at `z = -0.58 m` across ALL 4 presets so the 60A NEMA 3R
 * disconnect at `(-0.66, 0.90, -0.53)`, conduit whip, and line-set stay 100% flush.
 */
export const CARRIER_PROTECTED_ZONES: readonly Aabb3[] = [
  { id: 'carrier_footprint', min: [-0.45, 0, -0.45], max: [0.45, 0.85, 0.45] },
  { id: 'carrier_front_cover', min: [0.05, 0.05, 0.35], max: [0.78, 0.75, 0.65] },
  { id: 'carrier_disconnect_access', min: [-0.86, 0.50, -0.57], max: [-0.45, 1.25, -0.22] },
  { id: 'bag_drop_zone', min: [-0.92, 0, 0.42], max: [-0.02, 0.38, 1.04] },
  { id: 'front_camera_sightline', min: [-0.40, 0.25, 0.45], max: [0.40, 1.25, 1.65] }
];

function aabbOverlap(a: Aabb3, b: Aabb3): [number, number, number] | null {
  const ox = Math.min(a.max[0], b.max[0]) - Math.max(a.min[0], b.min[0]);
  const oy = Math.min(a.max[1], b.max[1]) - Math.max(a.min[1], b.min[1]);
  const oz = Math.min(a.max[2], b.max[2]) - Math.max(a.min[2], b.min[2]);
  if (ox > 0.001 && oy > 0.001 && oz > 0.001) {
    return [ox, oy, oz];
  }
  return null;
}

export function validateLayoutClearance(
  propBoxes: readonly Aabb3[],
  zones: readonly Aabb3[] = CARRIER_PROTECTED_ZONES
): ClearanceViolation[] {
  const violations: ClearanceViolation[] = [];
  for (const prop of propBoxes) {
    for (const zone of zones) {
      const ov = aabbOverlap(prop, zone);
      if (ov) {
        violations.push({ zoneId: zone.id, propId: prop.id, overlap: ov });
      }
    }
  }
  return violations;
}

const HOUSE_WALL_Z = -0.58;

const BASE_HOUSE_AND_PAD: readonly YardModulePlacement[] = [
  { id: 'wall_main', modelKey: 'yard_house_wall', position: [0, -0.024, HOUSE_WALL_Z] },
  { id: 'wall_left', modelKey: 'yard_house_wall', position: [-3.0, -0.024, HOUSE_WALL_Z] },
  { id: 'wall_right', modelKey: 'yard_house_wall', position: [3.0, -0.024, HOUSE_WALL_Z] },
  { id: 'wall_far_r', modelKey: 'yard_house_wall', position: [6.0, -0.024, HOUSE_WALL_Z] },
  { id: 'wall_accents', modelKey: 'yard_house_accents', position: [0, -0.024, HOUSE_WALL_Z] },
  // 4 mm drop prevents Z-fighting with Carrier's concretePad top surface (Y = 0.000)
  // Grass rim top of yard_ground_pad sits at Y = -0.026 m flush with fallbackLawnMesh!
  { id: 'ground_pad', modelKey: 'yard_ground_pad', position: [0, -0.004, 0] }
];

const LAWN_Y = -0.0265;
const SHRUB_Y = -0.032;
const FENCE_Y = -0.028;

export const YARD_LAYOUT_SPECS: Record<YardLayoutPreset, YardLayoutSpec> = {
  open_patio: {
    preset: 'open_patio',
    label: 'Open Backyard Patio',
    walkBoundsX: [-2.1, 3.8],
    walkBoundsZ: [0.25, 4.2],
    placements: [
      ...BASE_HOUSE_AND_PAD,
      { id: 'fence_r0', modelKey: 'yard_fence_panel', position: [4.25, FENCE_Y, 0.62], rotationY: Math.PI / 2 },
      { id: 'fence_r1', modelKey: 'yard_fence_panel', position: [4.25, FENCE_Y, 3.02], rotationY: Math.PI / 2 },
      { id: 'fence_b0', modelKey: 'yard_fence_panel', position: [-2.2, FENCE_Y, 4.65] },
      { id: 'fence_b1', modelKey: 'yard_fence_panel', position: [0.2, FENCE_Y, 4.65] },
      { id: 'fence_b2', modelKey: 'yard_fence_panel', position: [2.6, FENCE_Y, 4.65] },
      { id: 'shrub_r0', modelKey: 'yard_shrub_cluster', position: [2.25, SHRUB_Y, -0.14], scale: [1.05, 1.05, 1.05] },
      { id: 'shrub_r1', modelKey: 'yard_shrub_cluster', position: [3.22, SHRUB_Y, -0.12], rotationY: 0.45, scale: [0.92, 0.92, 0.92] },
      { id: 'shrub_l0', modelKey: 'yard_shrub_cluster', position: [-2.05, SHRUB_Y, -0.14], rotationY: -0.35, scale: [0.96, 0.96, 0.96] },
      { id: 'shrub_far_r', modelKey: 'yard_shrub_cluster', position: [3.55, SHRUB_Y, 1.65], rotationY: 1.5, scale: [1.08, 1.08, 1.08] }
    ],
    propBoxes: [
      { id: 'fence_r', min: [4.19, 0, -0.58], max: [4.31, 1.85, 4.22] },
      { id: 'fence_b', min: [-3.4, 0, 4.59], max: [3.8, 1.85, 4.71] },
      { id: 'shrub_r0', min: [1.65, 0, -0.49], max: [2.85, 0.72, 0.21] },
      { id: 'shrub_l0', min: [-2.60, 0, -0.46], max: [-1.50, 0.70, 0.18] }
    ]
  },
  side_yard_alley: {
    preset: 'side_yard_alley',
    label: 'Narrow Side-Yard Alley',
    walkBoundsX: [-1.95, 3.4],
    walkBoundsZ: [0.25, 2.02],
    placements: [
      ...BASE_HOUSE_AND_PAD,
      // Parallel cedar privacy fence facing the house wall (leaves Walk cam & Tool Bag completely unblocked)
      { id: 'fence_alley_0', modelKey: 'yard_fence_panel', position: [-2.8, FENCE_Y, 2.35] },
      { id: 'fence_alley_1', modelKey: 'yard_fence_panel', position: [-0.4, FENCE_Y, 2.35] },
      { id: 'fence_alley_2', modelKey: 'yard_fence_panel', position: [2.0, FENCE_Y, 2.35] },
      { id: 'fence_alley_3', modelKey: 'yard_fence_panel', position: [4.4, FENCE_Y, 2.35] },
      { id: 'shrub_l0', modelKey: 'yard_shrub_cluster', position: [-2.05, SHRUB_Y, -0.14], scale: [0.95, 0.95, 0.95] },
      { id: 'shrub_r0', modelKey: 'yard_shrub_cluster', position: [2.15, SHRUB_Y, -0.14], rotationY: 0.2, scale: [0.98, 0.98, 0.98] },
      { id: 'shrub_alley_l', modelKey: 'yard_shrub_cluster', position: [-1.75, SHRUB_Y, 1.92], rotationY: 3.14, scale: [0.88, 0.88, 0.88] },
      { id: 'shrub_alley_r', modelKey: 'yard_shrub_cluster', position: [2.55, SHRUB_Y, 1.92], rotationY: 2.9, scale: [0.92, 0.92, 0.92] }
    ],
    propBoxes: [
      { id: 'fence_alley', min: [-4.0, 0, 2.29], max: [5.6, 1.85, 2.41] },
      { id: 'shrub_l0', min: [-2.60, 0, -0.45], max: [-1.50, 0.68, 0.17] },
      { id: 'shrub_r0', min: [1.58, 0, -0.46], max: [2.72, 0.70, 0.18] },
      { id: 'shrub_alley_l', min: [-2.26, 0, 1.63], max: [-1.24, 0.63, 2.21] },
      { id: 'shrub_alley_r', min: [2.02, 0, 1.62], max: [3.08, 0.66, 2.22] }
    ]
  },
  left_corner_alcove: {
    preset: 'left_corner_alcove',
    label: 'Left Corner Alcove',
    walkBoundsX: [-1.42, 3.8],
    walkBoundsZ: [0.25, 4.0],
    placements: [
      ...BASE_HOUSE_AND_PAD,
      // Return fence wing framing disconnect side at x = -1.75 m (safely clear of disconnect & bag mat!)
      { id: 'fence_left_wing_0', modelKey: 'yard_fence_panel', position: [-1.75, FENCE_Y, 0.62], rotationY: Math.PI / 2 },
      { id: 'fence_left_wing_1', modelKey: 'yard_fence_panel', position: [-1.75, FENCE_Y, 3.02], rotationY: Math.PI / 2 },
      { id: 'fence_r0', modelKey: 'yard_fence_panel', position: [4.25, FENCE_Y, 0.62], rotationY: Math.PI / 2 },
      { id: 'fence_r1', modelKey: 'yard_fence_panel', position: [4.25, FENCE_Y, 3.02], rotationY: Math.PI / 2 },
      { id: 'shrub_l_wing', modelKey: 'yard_shrub_cluster', position: [-1.32, SHRUB_Y, 1.88], rotationY: 1.57, scale: [0.88, 0.88, 0.88] },
      { id: 'shrub_r0', modelKey: 'yard_shrub_cluster', position: [2.25, SHRUB_Y, -0.14], scale: [1.05, 1.05, 1.05] },
      { id: 'shrub_r1', modelKey: 'yard_shrub_cluster', position: [3.22, SHRUB_Y, -0.12], rotationY: 0.4, scale: [0.95, 0.95, 0.95] }
    ],
    propBoxes: [
      { id: 'fence_left_wing', min: [-1.81, 0, -0.58], max: [-1.69, 1.85, 4.22] },
      { id: 'fence_r', min: [4.19, 0, -0.58], max: [4.31, 1.85, 4.22] },
      { id: 'shrub_l_wing', min: [-1.61, 0, 1.37], max: [-1.03, 0.64, 2.39] },
      { id: 'shrub_r0', min: [1.65, 0, -0.49], max: [2.85, 0.72, 0.21] }
    ]
  },
  right_breezeway_shrubs: {
    preset: 'right_breezeway_shrubs',
    label: 'Right Breezeway Garden',
    walkBoundsX: [-2.1, 1.50],
    walkBoundsZ: [0.25, 4.0],
    placements: [
      ...BASE_HOUSE_AND_PAD,
      // Right-side breezeway fence return at x = +1.85 m (clear of gauges camera x=1.28 & valves +0.45!)
      { id: 'fence_right_wing_0', modelKey: 'yard_fence_panel', position: [1.85, FENCE_Y, 0.62], rotationY: Math.PI / 2 },
      { id: 'fence_right_wing_1', modelKey: 'yard_fence_panel', position: [1.85, FENCE_Y, 3.02], rotationY: Math.PI / 2 },
      { id: 'fence_b0', modelKey: 'yard_fence_panel', position: [-1.8, FENCE_Y, 4.45] },
      { id: 'fence_b1', modelKey: 'yard_fence_panel', position: [0.6, FENCE_Y, 4.45] },
      // Stepped seasonal garden shrubs framing the right breezeway clear of the valves/gauges sightline
      { id: 'shrub_step_0', modelKey: 'yard_shrub_cluster', position: [1.46, SHRUB_Y, 0.96], rotationY: -1.57, scale: [0.85, 0.9, 0.85] },
      { id: 'shrub_step_1', modelKey: 'yard_shrub_cluster', position: [1.46, SHRUB_Y, 1.98], rotationY: -1.45, scale: [0.95, 1.05, 0.95] },
      { id: 'shrub_step_2', modelKey: 'yard_shrub_cluster', position: [1.46, SHRUB_Y, 3.04], rotationY: -1.52, scale: [0.82, 0.88, 0.82] },
      { id: 'shrub_l0', modelKey: 'yard_shrub_cluster', position: [-2.05, SHRUB_Y, -0.14], rotationY: -0.35, scale: [0.96, 0.96, 0.96] }
    ],
    propBoxes: [
      { id: 'fence_right_wing', min: [1.79, 0, -0.58], max: [1.91, 1.85, 4.22] },
      { id: 'fence_b', min: [-3.0, 0, 4.39], max: [1.8, 1.85, 4.51] },
      { id: 'shrub_step_0', min: [1.18, 0, 0.47], max: [1.74, 0.65, 1.45] },
      { id: 'shrub_step_1', min: [1.15, 0, 1.43], max: [1.77, 0.76, 2.53] },
      { id: 'shrub_step_2', min: [1.19, 0, 2.57], max: [1.73, 0.63, 3.51] },
      { id: 'shrub_l0', min: [-2.60, 0, -0.46], max: [-1.50, 0.70, 0.18] }
    ]
  }
};

/**
 * Surgically removes legacy yard backdrop triangles (lawn, driveway, house wall, window,
 * gutter, cedar fences) from CarrierSplitAcRig's merged static mesh while preserving every
 * Carrier-unit triangle (pad lip, U-bends, compressor feet, line-set, wall plate, whip).
 */
export function stripLegacyCarrierBackdrop(carrierRoot: THREE.Object3D): void {
  const candidates: THREE.Mesh[] = [];
  carrierRoot.traverse((obj) => {
    if (
      obj instanceof THREE.InstancedMesh &&
      obj.count === 4 &&
      !obj.name &&
      obj.geometry.getAttribute('color')
    ) {
      // Legacy 4-instance foundation_shrub InstancedMesh
      const m = new THREE.Matrix4();
      const p = new THREE.Vector3();
      obj.getMatrixAt(0, m);
      p.setFromMatrixPosition(m);
      if (Math.abs(p.x - 2.25) < 0.25 && Math.abs(p.z + 0.18) < 0.25) {
        obj.visible = false;
      }
    }
    if (obj instanceof THREE.Mesh && obj.name === 'WallProps_Static') {
      obj.visible = false;
    }
    if (obj instanceof THREE.Mesh && !obj.name && !(obj instanceof THREE.InstancedMesh)) {
      const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      if (
        mat instanceof THREE.MeshStandardMaterial &&
        mat.vertexColors &&
        obj.geometry.getAttribute('position') &&
        obj.geometry.getAttribute('color') &&
        !obj.geometry.index
      ) {
        obj.geometry.computeBoundingBox();
        const bb = obj.geometry.boundingBox;
        if (bb && bb.max.x - bb.min.x > 10 && bb.max.z - bb.min.z > 10) {
          candidates.push(obj);
        }
      }
    }
  });

  for (const mesh of candidates) {
    const oldGeo = mesh.geometry;
    const pos = oldGeo.getAttribute('position') as THREE.BufferAttribute;
    const norm = oldGeo.getAttribute('normal') as THREE.BufferAttribute | undefined;
    const col = oldGeo.getAttribute('color') as THREE.BufferAttribute;
    const triCount = Math.floor(pos.count / 3);

    const keepFlags = new Uint8Array(triCount);
    let keptTris = 0;

    for (let t = 0; t < triCount; t++) {
      const i0 = t * 3;
      let minX = Infinity, maxX = -Infinity;
      let minY = Infinity, maxY = -Infinity;
      let minZ = Infinity, maxZ = -Infinity;
      for (let k = 0; k < 3; k++) {
        const vx = pos.getX(i0 + k);
        const vy = pos.getY(i0 + k);
        const vz = pos.getZ(i0 + k);
        if (vx < minX) minX = vx;
        if (vx > maxX) maxX = vx;
        if (vy < minY) minY = vy;
        if (vy > maxY) maxY = vy;
        if (vz < minZ) minZ = vz;
        if (vz > maxZ) maxZ = vz;
      }
      const spanX = maxX - minX;
      const spanZ = maxZ - minZ;

      const isGround = maxY <= -0.075 && (spanX > 1.5 || spanZ > 1.5);
      const isDrivewayOrStep = maxY <= -0.015 && (minX < -0.52 || maxZ > 0.55);
      const isFence = minX > 2.5 || maxX < -3.5 || minZ > 3.5;
      const isHouseFacade =
        maxZ <= -0.15 &&
        (minX < -0.80 || maxX > 0.65 || spanX > 1.2 || maxY > 1.1);

      if (!isGround && !isDrivewayOrStep && !isFence && !isHouseFacade) {
        keepFlags[t] = 1;
        keptTris++;
      }
    }

    if (keptTris === triCount || keptTris === 0) continue;

    const newPos = new Float32Array(keptTris * 9);
    const newNorm = norm ? new Float32Array(keptTris * 9) : null;
    const newCol = new Float32Array(keptTris * 9);

    let out = 0;
    for (let t = 0; t < triCount; t++) {
      if (!keepFlags[t]) continue;
      const i0 = t * 3;
      for (let k = 0; k < 3; k++) {
        const src = i0 + k;
        const dst = out * 3;
        newPos[dst] = pos.getX(src);
        newPos[dst + 1] = pos.getY(src);
        newPos[dst + 2] = pos.getZ(src);
        if (newNorm && norm) {
          newNorm[dst] = norm.getX(src);
          newNorm[dst + 1] = norm.getY(src);
          newNorm[dst + 2] = norm.getZ(src);
        }
        newCol[dst] = col.getX(src);
        newCol[dst + 1] = col.getY(src);
        newCol[dst + 2] = col.getZ(src);
        out++;
      }
    }

    const compactGeo = new THREE.BufferGeometry();
    compactGeo.setAttribute('position', new THREE.BufferAttribute(newPos, 3));
    if (newNorm) compactGeo.setAttribute('normal', new THREE.BufferAttribute(newNorm, 3));
    compactGeo.setAttribute('color', new THREE.BufferAttribute(newCol, 3));
    compactGeo.computeBoundingBox();
    compactGeo.computeBoundingSphere();

    mesh.geometry = compactGeo;
    mesh.name = 'CarrierUnit_KeptHardware';
    oldGeo.dispose();
  }
}

export function syncServiceVanForPreset(
  carrierRoot: THREE.Object3D,
  preset: YardLayoutPreset
): void {
  const showVan = preset === 'open_patio' || preset === 'right_breezeway_shrubs';
  carrierRoot.traverse((obj) => {
    if (obj.name === 'GLB_SERVICE_VAN') {
      obj.visible = showVan;
    } else if (obj.userData?.kind === 'service_van') {
      obj.visible = showVan;
    }
  });
}

/**
 * Low-draw-call Modular Outdoor Residential Yard Assembler:
 * - Static house wall, accents, gutters, fences & pad batched into **1 DC** (`YardStatic_Matte`).
 * - Seasonal shrubs + wide lawn skirt batched into **1 DC** (`YardFoliage_Matte` tintable per season!).
 * - Independent `PORCH_SCONCE_LAMP` (`0 DC` daytime, `1 DC` golden_hour/dusk_night) + warm local `PointLight`
 *   & dusk electrical-bay readability fill light so wires and lugs stay 100% legible at night.
 * - Total outdoor yard cost: **2 DC daytime / 3 DC dusk_night**.
 */
export class YardLayout {
  public readonly root = new THREE.Group();
  public readonly occluderMeshes: THREE.Object3D[] = [];

  private readonly glbGroup = new THREE.Group();
  private readonly proceduralGroup = new THREE.Group();
  private readonly sconceLight: THREE.PointLight;
  private readonly workFillLight: THREE.PointLight;
  private porchSconceLamp: THREE.Mesh | null = null;
  private porchSconceMat: THREE.MeshStandardMaterial;
  private lawnMat: THREE.MeshStandardMaterial;

  private glbTemplates = new Map<YardModelKey, LoadedGlbAsset>();
  private glbDynamicMeshes: THREE.Mesh[] = [];
  private glbDynamicGeos: THREE.BufferGeometry[] = [];
  private glbDynamicMats: THREE.Material[] = [];
  private foliageMat: THREE.MeshStandardMaterial | null = null;

  private persistentGeos: THREE.BufferGeometry[] = [];
  private persistentMats: THREE.Material[] = [];

  private activePreset: YardLayoutPreset = 'open_patio';
  private activeSeason: Season = 'summer';
  private activeTimeOfDay: TimeOfDay = 'midday';
  private envMapIntensity = 1.0;
  private sconceOn = false;
  private sconceLightBase = 0;
  private workFillBase = 0;
  private glbsLoaded = false;

  // Fallback meshes shown only until GLBs finish loading
  private fallbackHouseWall!: THREE.Mesh;
  private fallbackFenceGroup = new THREE.Group();
  private fallbackLawnMesh!: THREE.Mesh;

  constructor() {
    this.root.name = 'ResidentialYardLayout';

    this.porchSconceMat = new THREE.MeshStandardMaterial({
      color: 0xffe4b5,
      emissive: 0xffc76e,
      emissiveIntensity: 0,
      roughness: 0.25,
      metalness: 0.05
    });
    this.persistentMats.push(this.porchSconceMat);

    // Wide suburban lawn skirt flush with yard_ground_pad.glb grass rim (`Y = -0.026 m`, `#5a823c`)
    const lawnGeo = new THREE.PlaneGeometry(24, 24);
    lawnGeo.rotateX(-Math.PI / 2);
    this.lawnMat = new THREE.MeshStandardMaterial({
      color: 0x5a823c,
      roughness: 0.92,
      metalness: 0.01,
      envMapIntensity: 0.35
    });
    this.fallbackLawnMesh = new THREE.Mesh(lawnGeo, this.lawnMat);
    this.fallbackLawnMesh.position.set(0, LAWN_Y, 1.5);
    this.fallbackLawnMesh.receiveShadow = true;
    this.root.add(this.fallbackLawnMesh);
    this.persistentGeos.push(lawnGeo);
    this.persistentMats.push(this.lawnMat);

    this.buildProceduralFallback();

    // Focused warm porch sconce light + warm dusk electrical bay readability fill
    this.sconceLight = new THREE.PointLight(0xffcb78, 0, 5.5, 1.7);
    this.sconceLight.position.set(0.90, 1.88, -0.32);
    this.root.add(this.sconceLight);

    this.workFillLight = new THREE.PointLight(0xffdfa8, 0, 2.8, 1.85);
    this.workFillLight.position.set(0.14, 0.56, 0.68);
    this.root.add(this.workFillLight);

    this.root.add(this.proceduralGroup);
    this.root.add(this.glbGroup);
    this.applySeasonTint('summer');
  }

  private buildProceduralFallback(): void {
    const wallGeo = new THREE.BoxGeometry(12, 2.85, 0.16);
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xd6d3cb, roughness: 0.82, metalness: 0.03 });
    this.fallbackHouseWall = new THREE.Mesh(wallGeo, wallMat);
    this.fallbackHouseWall.position.set(0.5, 1.425, HOUSE_WALL_Z - 0.08);
    this.fallbackHouseWall.receiveShadow = true;
    this.proceduralGroup.add(this.fallbackHouseWall);
    this.proceduralGroup.add(this.fallbackFenceGroup);
    this.persistentGeos.push(wallGeo);
    this.persistentMats.push(wallMat);

    // Procedural fallback porch sconce lamp bulb (`0 DC` daytime!)
    const bulbGeo = new THREE.BoxGeometry(0.11, 0.15, 0.08);
    const bulb = new THREE.Mesh(bulbGeo, this.porchSconceMat);
    bulb.name = 'PORCH_SCONCE_LAMP';
    bulb.userData = { isFallback: true };
    bulb.position.set(0.90, 1.908, HOUSE_WALL_Z + 0.11);
    bulb.visible = false;
    this.porchSconceLamp = bulb;
    this.root.add(bulb);
    this.persistentGeos.push(bulbGeo);
  }

  public getPreset(): YardLayoutPreset {
    return this.activePreset;
  }

  public getWalkBounds(): { x: [number, number]; z: [number, number] } {
    const spec = YARD_LAYOUT_SPECS[this.activePreset];
    return { x: [...spec.walkBoundsX], z: [...spec.walkBoundsZ] };
  }

  public getGlbLoadedCount(): number {
    return this.glbTemplates.size;
  }

  public hasGlbsLoaded(): boolean {
    return this.glbsLoaded;
  }

  private disposeDynamicBatch(): void {
    disposeObjectSubtree(this.glbGroup);
    for (const mesh of this.glbDynamicMeshes) {
      this.glbGroup.remove(mesh);
      const idx = this.occluderMeshes.indexOf(mesh);
      if (idx >= 0) this.occluderMeshes.splice(idx, 1);
    }
    this.glbDynamicMeshes = [];
    this.glbDynamicGeos = [];
    this.glbDynamicMats = [];
    this.foliageMat = null;
  }

  private rebuildForPreset(preset: YardLayoutPreset): void {
    this.disposeDynamicBatch();
    const spec = YARD_LAYOUT_SPECS[preset];

    // If GLBs haven't arrived yet, keep minimal fallback wall/fence/lawn silhouette visible
    if (this.glbTemplates.size === 0) {
      this.proceduralGroup.visible = true;
      this.fallbackLawnMesh.visible = true;
      return;
    }

    const staticParts: VertexColoredPart[] = [];
    const foliageParts: VertexColoredPart[] = [];

    // Fold the wide suburban lawn skirt directly into YardFoliage_Matte (`-1 DC` vs separate mesh!)
    const lawnMatrix = new THREE.Matrix4().makeTranslation(0, LAWN_Y, 1.5);
    foliageParts.push({
      geo: this.fallbackLawnMesh.geometry,
      color: 0x5a823c,
      matrix: lawnMatrix
    });

    const tempMatrix = new THREE.Matrix4();
    const tmpQuat = new THREE.Quaternion();
    const tmpPos = new THREE.Vector3();
    const tmpScale = new THREE.Vector3(1, 1, 1);
    const yAxis = new THREE.Vector3(0, 1, 0);

    for (const slot of spec.placements) {
      const asset = this.glbTemplates.get(slot.modelKey);
      if (!asset) continue;
      asset.scene.updateMatrixWorld(true);
      const invRoot = asset.scene.matrixWorld.clone().invert();

      tmpPos.set(slot.position[0], slot.position[1], slot.position[2]);
      tmpQuat.setFromAxisAngle(yAxis, slot.rotationY ?? 0);
      if (slot.scale) tmpScale.set(slot.scale[0], slot.scale[1], slot.scale[2]);
      else tmpScale.set(1, 1, 1);
      tempMatrix.compose(tmpPos, tmpQuat, tmpScale);

      const isFoliage = slot.modelKey === 'yard_shrub_cluster';

      asset.scene.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        // Skip independent emissive porch sconce lamp so it toggles cleanly 0 DC day / 1 DC night!
        let cur: THREE.Object3D | null = obj;
        let isLamp = false;
        while (cur && cur !== asset.scene) {
          if (cur.name.includes('PORCH_SCONCE_LAMP')) {
            isLamp = true;
            break;
          }
          cur = cur.parent;
        }
        if (isLamp && slot.id === 'wall_accents') {
          if (this.porchSconceLamp) {
            obj.geometry.computeBoundingBox();
            const rel = new THREE.Matrix4().multiplyMatrices(invRoot, obj.matrixWorld);
            const worldMat = new THREE.Matrix4().multiplyMatrices(tempMatrix, rel);
            if (obj.geometry.boundingBox) {
              // Transform local quantized [-1..1] box into true world meters before measuring size!
              const wb = obj.geometry.boundingBox.clone().applyMatrix4(worldMat);
              const center = new THREE.Vector3();
              const size = new THREE.Vector3();
              wb.getCenter(center);
              wb.getSize(size);
              this.porchSconceLamp.position.copy(center);
              if (size.x > 0.01 && size.y > 0.01 && size.z > 0.01) {
                const sx = THREE.MathUtils.clamp(size.x * 1.04, 0.06, 0.24);
                const sy = THREE.MathUtils.clamp(size.y * 1.04, 0.08, 0.30);
                const sz = THREE.MathUtils.clamp(size.z * 1.04, 0.05, 0.18);
                this.porchSconceLamp.scale.set(sx / 0.11, sy / 0.15, sz / 0.08);
              }
            } else {
              this.porchSconceLamp.position.setFromMatrixPosition(worldMat);
            }
            this.porchSconceLamp.userData.isFallback = false;
          }
          return;
        }
        if (isLamp) return;

        const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
        const isStd = mat instanceof THREE.MeshStandardMaterial;
        const color =
          isStd || mat instanceof THREE.MeshBasicMaterial
            ? mat.color.clone()
            : new THREE.Color(0xffffff);
        const rel = new THREE.Matrix4().multiplyMatrices(invRoot, obj.matrixWorld);
        const combined = new THREE.Matrix4().multiplyMatrices(tempMatrix, rel);

        if (isFoliage) {
          foliageParts.push({ geo: obj.geometry, color, matrix: combined });
        } else {
          // Batch house walls, gutters, downspouts, fences & pad into ONE satin-matte draw call (-1 DC!)
          staticParts.push({ geo: obj.geometry, color, matrix: combined });
        }
      });
    }

    if (staticParts.length > 0) {
      const matteGeo = mergeVertexColoredParts(staticParts);
      const matteMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.72,
        metalness: 0.14,
        envMapIntensity: this.envMapIntensity
      });
      const matteMesh = new THREE.Mesh(matteGeo, matteMat);
      matteMesh.name = 'YardStatic_Matte';
      matteMesh.receiveShadow = true;
      matteMesh.castShadow = true;
      this.glbGroup.add(matteMesh);
      this.occluderMeshes.push(matteMesh);
      this.glbDynamicMeshes.push(matteMesh);
      this.glbDynamicGeos.push(matteGeo);
      this.glbDynamicMats.push(matteMat);
    }

    if (foliageParts.length > 0) {
      const foliageGeo = mergeVertexColoredParts(foliageParts);
      const foliageMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        color: SEASON_VISUAL_PALETTES[this.activeSeason].foliageTintHex,
        roughness: 0.90,
        metalness: 0.01,
        envMapIntensity: this.envMapIntensity * 0.55
      });
      const foliageMesh = new THREE.Mesh(foliageGeo, foliageMat);
      foliageMesh.name = 'YardFoliage_Matte';
      foliageMesh.castShadow = true;
      foliageMesh.receiveShadow = true;
      this.glbGroup.add(foliageMesh);
      this.foliageMat = foliageMat;
      this.glbDynamicMeshes.push(foliageMesh);
      this.glbDynamicGeos.push(foliageGeo);
      this.glbDynamicMats.push(foliageMat);
      this.fallbackLawnMesh.visible = false;
    }

    this.proceduralGroup.visible = false;
    this.applySeasonTint(this.activeSeason);
  }

  public applySeasonTint(season: Season): void {
    this.activeSeason = season;
    const pal = SEASON_VISUAL_PALETTES[season];
    if (this.foliageMat) {
      this.foliageMat.color.setHex(pal.foliageTintHex);
    }
    const baseLawn = new THREE.Color(0x5a823c);
    const lawnTint = new THREE.Color(pal.lawnTintHex);
    this.lawnMat.color.copy(baseLawn).multiply(lawnTint);
  }

  private applyEnvReflectionScale(): void {
    const scale =
      this.activeTimeOfDay === 'dusk_night'
        ? 0.20
        : this.activeTimeOfDay === 'golden_hour'
          ? 0.72
          : 1.0;
    const targetEnv = this.envMapIntensity * scale;
    for (const m of [...this.persistentMats, ...this.glbDynamicMats]) {
      if (m instanceof THREE.MeshStandardMaterial && m !== this.porchSconceMat) {
        if (m === this.lawnMat) m.envMapIntensity = 0.35 * scale;
        else if (m === this.foliageMat) m.envMapIntensity = targetEnv * 0.55;
        else m.envMapIntensity = targetEnv;
      }
    }
  }

  public setSeasonAndLighting(opts: {
    season: Season;
    timeOfDay: TimeOfDay;
    weather: WeatherMood;
    sconceOn: boolean;
    sconceLightIntensity: number;
    sconceEmissiveIntensity: number;
    workFillIntensity: number;
  }): void {
    this.activeTimeOfDay = opts.timeOfDay;
    this.applySeasonTint(opts.season);
    this.applyEnvReflectionScale();
    this.sconceOn = opts.sconceOn;
    this.sconceLightBase = opts.sconceLightIntensity;
    this.workFillBase = opts.workFillIntensity;

    if (this.porchSconceLamp) {
      this.porchSconceLamp.visible = opts.sconceOn;
    }
    this.porchSconceMat.emissiveIntensity = opts.sconceEmissiveIntensity;
    this.sconceLight.intensity = opts.sconceLightIntensity;
    this.workFillLight.intensity = opts.workFillIntensity;
  }

  public applyLayoutPreset(
    preset: YardLayoutPreset,
    season?: Season,
    timeOfDay?: TimeOfDay
  ): boolean {
    if (season) this.activeSeason = season;
    if (timeOfDay) this.activeTimeOfDay = timeOfDay;
    if (preset === this.activePreset && this.glbDynamicMeshes.length > 0) {
      this.applySeasonTint(this.activeSeason);
      return false;
    }
    this.activePreset = preset;
    this.rebuildForPreset(preset);
    return true;
  }

  public async loadGlbAssets(registry: ModelRegistry): Promise<void> {
    const keys: YardModelKey[] = [
      'yard_house_wall',
      'yard_house_accents',
      'yard_fence_panel',
      'yard_ground_pad',
      'yard_shrub_cluster'
    ];
    const requiredByKey: Partial<Record<YardModelKey, readonly string[]>> = {
      yard_house_wall: [YARD_ANCHORS.WALL_DISC, YARD_ANCHORS.WALL_SCONCE],
      yard_ground_pad: [YARD_ANCHORS.PAD_CENTER, YARD_ANCHORS.BAG_CLEARANCE]
    };
    const results = await Promise.all(
      keys.map((k) =>
        registry.getSharedGlb(k, requiredByKey[k] ? { requiredSockets: requiredByKey[k] } : {})
      )
    );
    this.glbTemplates.forEach((a) => a.dispose());
    this.glbTemplates.clear();
    keys.forEach((k, i) => {
      const asset = results[i];
      if (asset) this.glbTemplates.set(k, asset);
    });
    this.glbsLoaded = this.glbTemplates.size > 0;
    this.rebuildForPreset(this.activePreset);
    // Re-sync sconce lamp visibility state after load
    if (this.porchSconceLamp) {
      this.porchSconceLamp.visible = this.sconceOn;
    }
    void this.activeTimeOfDay;
  }

  public applyGraphicsTier(config: ResolvedGraphicsConfig, _microMaps: MicroMapSet): void {
    this.envMapIntensity = config.envMapIntensity;
    this.applyEnvReflectionScale();
    this.sconceLight.intensity = this.sconceLightBase;
    this.workFillLight.intensity = this.workFillBase;
  }

  public dispose(protectedTextures?: Set<THREE.Texture>): void {
    this.disposeDynamicBatch();
    this.glbTemplates.forEach((a) => a.dispose());
    this.glbTemplates.clear();
    disposeObjectSubtree(this.root, { textures: protectedTextures });
    this.persistentGeos = [];
    this.persistentMats = [];
    this.occluderMeshes.length = 0;
  }
}
