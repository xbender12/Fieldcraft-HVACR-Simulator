import * as THREE from 'three';
import type { Season, TimeOfDay, UsDistrictId, WeatherMood, YardLayoutPreset } from '@hvac/schema';
import { mergeVertexColoredParts, type VertexColoredPart } from '../meshBatcher.js';
import type { MicroMapSet, ResolvedGraphicsConfig } from '../graphicsPresets.js';
import type { LoadedGlbAsset } from '../gltfLoader.js';
import { YARD_ANCHORS, type ModelRegistry } from '../modelRegistry.js';
import { disposeObjectSubtree } from '../disposal.js';
import { SEASON_VISUAL_PALETTES, type YardBiomePalette } from './atmosphereController.js';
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

export interface FenceRunSpec {
  id: string;
  start: [number, number];
  end: [number, number];
  yOffset?: number;
}

export interface YardLayoutSpec {
  preset: YardLayoutPreset;
  label: string;
  walkBoundsX: [number, number];
  walkBoundsZ: [number, number];
  fenceRuns: readonly FenceRunSpec[];
  placements: readonly YardModulePlacement[];
  propBoxes: readonly Aabb3[];
}

/**
 * Strictly monotonic ground layer top elevations (world meters, >= 2 mm separation)
 * and non-overlapping slab footprints preventing pebble clipping and coplanar Z-fighting.
 */
export const YARD_GROUND_LAYERS = {
  lawnTopY: -0.028,
  gravelBedTopY: -0.018,
  edgingTopY: -0.012,
  pebbleTopY: -0.010,
  padSkirtTopY: -0.006,
  apronTopY: -0.002,
  padExclusionBox: { minX: -0.54, maxX: 0.54, minZ: -0.54, maxZ: 0.54 },
  apronFootprint: { minX: -0.96, maxX: -0.02, minZ: 0.545, maxZ: 1.02 }
} as const;

/**
 * Generates flush, gap-free fence panel placements along straight runs using measured
 * `THREE.Box3` panel dimensions (`width`, `depth`). Extends each run by `panelDepth`
 * (`+0.5 * depth` on each end) so 90° corner posts interlock seamlessly.
 */
export function buildFenceRunPlacements(
  runs: readonly FenceRunSpec[],
  panelDims: { width: number; depth: number },
  baseY = -0.028
): YardModulePlacement[] {
  const safeWidth = Math.max(0.25, panelDims.width);
  const safeDepth = Math.max(0.02, panelDims.depth);
  const result: YardModulePlacement[] = [];

  for (const run of runs) {
    const dx = run.end[0] - run.start[0];
    const dz = run.end[1] - run.start[1];
    const rawLen = Math.hypot(dx, dz);
    if (rawLen < 0.05) continue;

    const dirX = dx / rawLen;
    const dirZ = dz / rawLen;
    // Half-post extension at both ends ensures 90° corners overlap cleanly without air gaps
    const totalLen = rawLen + safeDepth;
    const startX = run.start[0] - dirX * (safeDepth * 0.5);
    const startZ = run.start[1] - dirZ * (safeDepth * 0.5);

    const count = Math.max(1, Math.ceil(totalLen / safeWidth));
    const segLen = totalLen / count;
    const scaleX = segLen / safeWidth;
    const rotationY = Math.atan2(-dirZ, dirX);
    const y = baseY + (run.yOffset ?? 0);

    for (let i = 0; i < count; i++) {
      const dist = (i + 0.5) * segLen;
      result.push({
        id: `${run.id}_${i}`,
        modelKey: 'yard_fence_panel',
        position: [startX + dirX * dist, y, startZ + dirZ * dist],
        rotationY,
        scale: [scaleX, 1, 1]
      });
    }
  }
  return result;
}

/**
 * Promotes a potentially quantized/indexed geometry to non-indexed Float32 positions/normals,
 * transforms into world space, optionally skips triangles overlapping exclusion X/Z rects,
 * and applies vertical top alignment or slab re-mapping cleanly.
 */
function transformAndFilterGroundGeo(
  rawGeo: THREE.BufferGeometry,
  worldMat: THREE.Matrix4,
  opts: {
    targetTopY?: number;
    remapXZ?: {
      srcMinX: number; srcMaxX: number; srcMinZ: number; srcMaxZ: number;
      dstMinX: number; dstMaxX: number; dstMinZ: number; dstMaxZ: number;
    };
    excludeRects?: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }>;
  }
): THREE.BufferGeometry | null {
  const geo = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo.clone();
  const srcPos = geo.getAttribute('position') as THREE.BufferAttribute;
  if (!srcPos || srcPos.count === 0) {
    geo.dispose();
    return null;
  }
  const srcNorm = geo.getAttribute('normal') as THREE.BufferAttribute | undefined;
  const vCount = srcPos.count;

  const posArr = new Float32Array(vCount * 3);
  const normArr = srcNorm ? new Float32Array(vCount * 3) : null;
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const normalMat = new THREE.Matrix3().getNormalMatrix(worldMat);

  let maxY = -Infinity;
  let minY = Infinity;
  for (let i = 0; i < vCount; i++) {
    v.fromBufferAttribute(srcPos, i).applyMatrix4(worldMat);
    posArr[i * 3] = v.x;
    posArr[i * 3 + 1] = v.y;
    posArr[i * 3 + 2] = v.z;
    if (v.y > maxY) maxY = v.y;
    if (v.y < minY) minY = v.y;
    if (normArr && srcNorm) {
      n.fromBufferAttribute(srcNorm, i).applyMatrix3(normalMat).normalize();
      normArr[i * 3] = n.x;
      normArr[i * 3 + 1] = n.y;
      normArr[i * 3 + 2] = n.z;
    }
  }

  // Optional X/Z slab footprint remap (e.g. pull Concrete_Apron strictly clear of Concrete_Pad & edging)
  if (opts.remapXZ) {
    const r = opts.remapXZ;
    const sw = Math.max(1e-5, r.srcMaxX - r.srcMinX);
    const sd = Math.max(1e-5, r.srcMaxZ - r.srcMinZ);
    const dw = r.dstMaxX - r.dstMinX;
    const dd = r.dstMaxZ - r.dstMinZ;
    for (let i = 0; i < vCount; i++) {
      const tx = THREE.MathUtils.clamp((posArr[i * 3] - r.srcMinX) / sw, 0, 1);
      const tz = THREE.MathUtils.clamp((posArr[i * 3 + 2] - r.srcMinZ) / sd, 0, 1);
      posArr[i * 3] = r.dstMinX + tx * dw;
      posArr[i * 3 + 2] = r.dstMinZ + tz * dd;
    }
  }

  // Shift entire primitive vertically so its top sits strictly at targetTopY (zero shared-y z-fighting!)
  if (typeof opts.targetTopY === 'number' && Number.isFinite(maxY)) {
    const dy = opts.targetTopY - maxY;
    for (let i = 0; i < vCount; i++) {
      posArr[i * 3 + 1] += dy;
    }
  }

  geo.dispose();

  // Filter out pebble triangles whose footprint overlaps concrete slabs
  let finalPos = posArr;
  let finalNorm = normArr;
  if (opts.excludeRects && opts.excludeRects.length > 0) {
    const triCount = Math.floor(vCount / 3);
    const keep = new Uint8Array(triCount);
    let kept = 0;
    for (let t = 0; t < triCount; t++) {
      const b = t * 9;
      let tMinX = Infinity, tMaxX = -Infinity, tMinZ = Infinity, tMaxZ = -Infinity;
      for (let k = 0; k < 3; k++) {
        const px = posArr[b + k * 3];
        const pz = posArr[b + k * 3 + 2];
        if (px < tMinX) tMinX = px;
        if (px > tMaxX) tMaxX = px;
        if (pz < tMinZ) tMinZ = pz;
        if (pz > tMaxZ) tMaxZ = pz;
      }
      let hitsExclusion = false;
      for (const ex of opts.excludeRects) {
        if (tMaxX >= ex.minX && tMinX <= ex.maxX && tMaxZ >= ex.minZ && tMinZ <= ex.maxZ) {
          hitsExclusion = true;
          break;
        }
      }
      if (!hitsExclusion) {
        keep[t] = 1;
        kept++;
      }
    }
    if (kept === 0) return null;
    if (kept < triCount) {
      finalPos = new Float32Array(kept * 9);
      finalNorm = normArr ? new Float32Array(kept * 9) : null;
      let o = 0;
      for (let t = 0; t < triCount; t++) {
        if (!keep[t]) continue;
        finalPos.set(posArr.subarray(t * 9, t * 9 + 9), o * 9);
        if (finalNorm && normArr) {
          finalNorm.set(normArr.subarray(t * 9, t * 9 + 9), o * 9);
        }
        o++;
      }
    }
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(finalPos, 3));
  if (finalNorm) out.setAttribute('normal', new THREE.BufferAttribute(finalNorm, 3));
  out.computeBoundingBox();
  out.computeBoundingSphere();
  void minY;
  return out;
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
  { id: 'wall_accents', modelKey: 'yard_house_accents', position: [0, -0.024, HOUSE_WALL_Z] },
  // 4 mm drop prevents Z-fighting with Carrier's concretePad top surface (Y = 0.000)
  // Grass rim top of yard_ground_pad sits at Y = -0.026 m flush with fallbackLawnMesh!
  { id: 'ground_pad', modelKey: 'yard_ground_pad', position: [0, -0.004, 0] }
];

const LAWN_Y = YARD_GROUND_LAYERS.lawnTopY;
const SHRUB_Y = -0.030;
const FENCE_Y = -0.028;

export const YARD_LAYOUT_SPECS: Record<YardLayoutPreset, YardLayoutSpec> = {
  open_patio: {
    preset: 'open_patio',
    label: 'Open Backyard Patio',
    walkBoundsX: [-2.1, 3.8],
    walkBoundsZ: [0.25, 4.2],
    fenceRuns: [
      { id: 'fence_r', start: [4.25, -0.58], end: [4.25, 4.65] },
      { id: 'fence_l', start: [-4.45, -0.58], end: [-4.45, 4.65] },
      { id: 'fence_b', start: [-4.45, 4.65], end: [4.25, 4.65], yOffset: 0.0005 }
    ],
    placements: [
      ...BASE_HOUSE_AND_PAD,
      { id: 'shrub_r0', modelKey: 'yard_shrub_cluster', position: [2.25, SHRUB_Y, -0.14], scale: [1.05, 1.05, 1.05] },
      { id: 'shrub_r1', modelKey: 'yard_shrub_cluster', position: [3.22, SHRUB_Y, -0.12], rotationY: 0.45, scale: [0.92, 0.92, 0.92] },
      { id: 'shrub_l0', modelKey: 'yard_shrub_cluster', position: [-2.05, SHRUB_Y, -0.14], rotationY: -0.35, scale: [0.96, 0.96, 0.96] },
      { id: 'shrub_far_r', modelKey: 'yard_shrub_cluster', position: [3.55, SHRUB_Y, 1.65], rotationY: 1.5, scale: [1.08, 1.08, 1.08] }
    ],
    propBoxes: [
      { id: 'fence_r', min: [4.19, 0, -0.58], max: [4.31, 1.85, 4.65] },
      { id: 'fence_l', min: [-4.51, 0, -0.58], max: [-4.39, 1.85, 4.65] },
      { id: 'fence_b', min: [-4.45, 0, 4.59], max: [4.25, 1.85, 4.71] },
      { id: 'shrub_r0', min: [1.65, 0, -0.49], max: [2.85, 0.72, 0.21] },
      { id: 'shrub_l0', min: [-2.60, 0, -0.46], max: [-1.50, 0.70, 0.18] }
    ]
  },
  side_yard_alley: {
    preset: 'side_yard_alley',
    label: 'Narrow Side-Yard Alley',
    walkBoundsX: [-1.95, 3.4],
    walkBoundsZ: [0.25, 2.02],
    fenceRuns: [
      { id: 'fence_r_wing', start: [4.25, -0.58], end: [4.25, 2.35] },
      { id: 'fence_l_wing', start: [-3.80, -0.58], end: [-3.80, 2.35] },
      { id: 'fence_alley', start: [-3.80, 2.35], end: [4.25, 2.35], yOffset: 0.0005 }
    ],
    placements: [
      ...BASE_HOUSE_AND_PAD,
      { id: 'shrub_l0', modelKey: 'yard_shrub_cluster', position: [-2.05, SHRUB_Y, -0.14], scale: [0.95, 0.95, 0.95] },
      { id: 'shrub_r0', modelKey: 'yard_shrub_cluster', position: [2.15, SHRUB_Y, -0.14], rotationY: 0.2, scale: [0.98, 0.98, 0.98] },
      { id: 'shrub_alley_l', modelKey: 'yard_shrub_cluster', position: [-1.75, SHRUB_Y, 1.92], rotationY: 3.14, scale: [0.88, 0.88, 0.88] },
      { id: 'shrub_alley_r', modelKey: 'yard_shrub_cluster', position: [2.55, SHRUB_Y, 1.92], rotationY: 2.9, scale: [0.92, 0.92, 0.92] }
    ],
    propBoxes: [
      { id: 'fence_r_wing', min: [4.19, 0, -0.58], max: [4.31, 1.85, 2.35] },
      { id: 'fence_l_wing', min: [-3.86, 0, -0.58], max: [-3.74, 1.85, 2.35] },
      { id: 'fence_alley', min: [-3.80, 0, 2.29], max: [4.25, 1.85, 2.41] },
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
    fenceRuns: [
      // Return fence wing framing disconnect side at x = -1.75 m (safely clear of disconnect & bag mat!)
      { id: 'fence_left_wing', start: [-1.75, -0.58], end: [-1.75, 4.45] },
      { id: 'fence_r', start: [4.25, -0.58], end: [4.25, 4.45] },
      { id: 'fence_b', start: [-1.75, 4.45], end: [4.25, 4.45], yOffset: 0.0005 }
    ],
    placements: [
      ...BASE_HOUSE_AND_PAD,
      { id: 'shrub_l_wing', modelKey: 'yard_shrub_cluster', position: [-1.32, SHRUB_Y, 1.88], rotationY: 1.57, scale: [0.88, 0.88, 0.88] },
      { id: 'shrub_r0', modelKey: 'yard_shrub_cluster', position: [2.25, SHRUB_Y, -0.14], scale: [1.05, 1.05, 1.05] },
      { id: 'shrub_r1', modelKey: 'yard_shrub_cluster', position: [3.22, SHRUB_Y, -0.12], rotationY: 0.4, scale: [0.95, 0.95, 0.95] }
    ],
    propBoxes: [
      { id: 'fence_left_wing', min: [-1.81, 0, -0.58], max: [-1.69, 1.85, 4.45] },
      { id: 'fence_r', min: [4.19, 0, -0.58], max: [4.31, 1.85, 4.45] },
      { id: 'fence_b', min: [-1.75, 0, 4.39], max: [4.25, 1.85, 4.51] },
      { id: 'shrub_l_wing', min: [-1.61, 0, 1.37], max: [-1.03, 0.64, 2.39] },
      { id: 'shrub_r0', min: [1.65, 0, -0.49], max: [2.85, 0.72, 0.21] }
    ]
  },
  right_breezeway_shrubs: {
    preset: 'right_breezeway_shrubs',
    label: 'Right Breezeway Garden',
    walkBoundsX: [-2.1, 1.50],
    walkBoundsZ: [0.25, 4.0],
    fenceRuns: [
      // Right-side breezeway fence return at x = +1.85 m (clear of gauges camera x=1.28 & valves +0.45!)
      { id: 'fence_right_wing', start: [1.85, -0.58], end: [1.85, 4.45] },
      { id: 'fence_b', start: [-3.00, 4.45], end: [1.85, 4.45], yOffset: 0.0005 }
    ],
    placements: [
      ...BASE_HOUSE_AND_PAD,
      // Stepped seasonal garden shrubs framing the right breezeway clear of the valves/gauges sightline
      { id: 'shrub_step_0', modelKey: 'yard_shrub_cluster', position: [1.46, SHRUB_Y, 0.96], rotationY: -1.57, scale: [0.85, 0.9, 0.85] },
      { id: 'shrub_step_1', modelKey: 'yard_shrub_cluster', position: [1.46, SHRUB_Y, 1.98], rotationY: -1.45, scale: [0.95, 1.05, 0.95] },
      { id: 'shrub_step_2', modelKey: 'yard_shrub_cluster', position: [1.46, SHRUB_Y, 3.04], rotationY: -1.52, scale: [0.82, 0.88, 0.82] },
      { id: 'shrub_l0', modelKey: 'yard_shrub_cluster', position: [-2.05, SHRUB_Y, -0.14], rotationY: -0.35, scale: [0.96, 0.96, 0.96] }
    ],
    propBoxes: [
      { id: 'fence_right_wing', min: [1.79, 0, -0.58], max: [1.91, 1.85, 4.45] },
      { id: 'fence_b', min: [-3.00, 0, 4.39], max: [1.85, 1.85, 4.51] },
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
  private snowPatchMesh: THREE.Mesh | null = null;
  private activeBiomePalette: YardBiomePalette | null = null;

  private glbTemplates = new Map<YardModelKey, LoadedGlbAsset>();
  private glbDynamicMeshes: THREE.Mesh[] = [];
  private glbDynamicGeos: THREE.BufferGeometry[] = [];
  private glbDynamicMats: THREE.Material[] = [];
  private staticMat: THREE.MeshStandardMaterial | null = null;
  private foliageMat: THREE.MeshStandardMaterial | null = null;
  private foliageGeo: THREE.BufferGeometry | null = null;
  private foliageBaseColors: Float32Array | null = null;
  private lawnVertexCount = 0;

  private persistentGeos: THREE.BufferGeometry[] = [];
  private persistentMats: THREE.Material[] = [];

  private activePreset: YardLayoutPreset = 'open_patio';
  private suppressOuterFences = false;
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

    this.buildSnowPatches();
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

  private buildSnowPatches(): void {
    // 1 pooled draw call (visible ONLY in Winter / snow / cold_snap in cold districts; 0 DC otherwise!)
    const driftSpecs: Array<[number, number, number, number, number]> = [
      // [x, z, rx, rz, rotY] — strictly outside Carrier pad, bag mat & driveway
      [1.85, 1.35, 1.35, 0.85, 0.25],
      [2.65, 2.85, 1.65, 1.05, -0.35],
      [-1.35, 2.95, 1.45, 0.92, 0.42],
      [0.45, 3.35, 1.85, 0.95, -0.15],
      [1.95, -0.05, 0.88, 0.42, 0.08],
      [-1.65, 0.35, 0.65, 0.46, -0.22]
    ];
    const parts: VertexColoredPart[] = [];
    const tmpGeos: THREE.BufferGeometry[] = [];
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const yAxis = new THREE.Vector3(0, 1, 0);
    const p = new THREE.Vector3();
    const sc = new THREE.Vector3();
    for (const [x, z, rx, rz, rotY] of driftSpecs) {
      const g = new THREE.CylinderGeometry(0.82, 1.0, 0.036, 10, 1);
      tmpGeos.push(g);
      p.set(x, LAWN_Y + 0.008, z);
      q.setFromAxisAngle(yAxis, rotY);
      sc.set(rx, 1, rz);
      m.compose(p, q, sc);
      parts.push({ geo: g, color: 0xeef5fc, matrix: m.clone() });
    }
    const mergedGeo = mergeVertexColoredParts(parts);
    tmpGeos.forEach((g) => g.dispose());
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.01,
      envMapIntensity: 0.35
    });
    const mesh = new THREE.Mesh(mergedGeo, mat);
    mesh.name = 'YardSnowPatches';
    mesh.receiveShadow = true;
    mesh.visible = false;
    this.snowPatchMesh = mesh;
    this.root.add(mesh);
    this.persistentGeos.push(mergedGeo);
    this.persistentMats.push(mat);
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

  public setSuppressOuterFences(suppress: boolean): boolean {
    if (this.suppressOuterFences === suppress) return false;
    this.suppressOuterFences = suppress;
    if (this.glbsLoaded) {
      this.rebuildForPreset(this.activePreset);
      return true;
    }
    return false;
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
    this.staticMat = null;
    this.foliageMat = null;
    this.foliageGeo = null;
    this.foliageBaseColors = null;
    this.lawnVertexCount = 0;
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

    // Fold the wide biome ground plane directly into YardFoliage_Matte (`-1 DC` vs separate mesh!)
    // Record its exact vertex range `[0..lawnVertexCount)` + base shrub/stone vertex colors so
    // `applyBiomePalette()` tints the ground independently of shrubs & river stones at 0 extra DC!
    const lawnMatrix = new THREE.Matrix4().makeTranslation(0, LAWN_Y, 1.5);
    const lawnVertCount = this.fallbackLawnMesh.geometry.index
      ? this.fallbackLawnMesh.geometry.index.count
      : this.fallbackLawnMesh.geometry.getAttribute('position').count;
    this.lawnVertexCount = lawnVertCount;
    foliageParts.push({
      geo: this.fallbackLawnMesh.geometry,
      color: this.activeBiomePalette?.groundColorHex ?? 0x5a823c,
      matrix: lawnMatrix
    });

    const tempMatrix = new THREE.Matrix4();
    const identityMat = new THREE.Matrix4();
    const tmpQuat = new THREE.Quaternion();
    const tmpPos = new THREE.Vector3();
    const tmpScale = new THREE.Vector3(1, 1, 1);
    const yAxis = new THREE.Vector3(0, 1, 0);
    const tempGeosToDispose: THREE.BufferGeometry[] = [];

    // Helper to add grounded static concrete/edging strips directly into YardStatic_Matte (+0 DC!)
    const pushStaticBox = (
      w: number,
      h: number,
      d: number,
      cx: number,
      topY: number,
      cz: number,
      color: number
    ) => {
      const g = new THREE.BoxGeometry(w, h, d);
      g.translate(cx, topY - h * 0.5, cz);
      tempGeosToDispose.push(g);
      staticParts.push({ geo: g, color, matrix: identityMat });
    };

    // Grounded concrete foundation skirt sealing bottom of house walls flush into lawn (zero gap under vents)
    pushStaticBox(9.0, 0.044, 0.18, 0.0, 0.002, HOUSE_WALL_Z - 0.072, 0x4b5563);

    // Non-overlapping gravel bed landscape edging rails (flush with house wall, interrupted cleanly at apron!)
    const edgeCol = 0x2f353d;
    const edgeTop = YARD_GROUND_LAYERS.edgingTopY;
    const edgeH = 0.020;
    const edgeT = 0.024;
    // Right border (x=+0.75, z=-0.56..+0.76)
    pushStaticBox(edgeT, edgeH, 1.32, 0.752, edgeTop, 0.10, edgeCol);
    // Front border east of apron (x=-0.015..+0.76, z=+0.75)
    pushStaticBox(0.775, edgeH, edgeT, 0.3725, edgeTop, 0.752, edgeCol);
    // Left border north of apron (x=-0.75, z=-0.56..+0.54)
    pushStaticBox(edgeT, edgeH, 1.10, -0.752, edgeTop, -0.01, edgeCol);

    // Grounded concrete driveway apron beneath legacy Career/Daily Call service_van (+0 DC)
    if (!this.suppressOuterFences && (preset === 'open_patio' || preset === 'right_breezeway_shrubs')) {
      pushStaticBox(2.60, 0.030, 4.30, -3.12, -0.020, 2.47, 0x9aa3ae);
      pushStaticBox(2.58, 0.004, 0.022, -3.12, -0.0185, 1.80, 0x64748b);
      pushStaticBox(2.58, 0.004, 0.022, -3.12, -0.0185, 3.25, 0x64748b);
    }

    // Dynamically measure yard_fence_panel.glb via THREE.Box3 so segments & 90° corners sit dead-flush!
    let fenceDims = { width: 2.408, depth: 0.108 };
    const fenceAsset = this.glbTemplates.get('yard_fence_panel');
    if (fenceAsset) {
      fenceAsset.scene.updateMatrixWorld(true);
      const fenceBox = new THREE.Box3().setFromObject(fenceAsset.scene);
      const fenceSize = new THREE.Vector3();
      fenceBox.getSize(fenceSize);
      if (fenceSize.x > 0.25 && fenceSize.z > 0.02) {
        fenceDims = { width: fenceSize.x, depth: fenceSize.z };
      }
    }
    const baseSlots = this.suppressOuterFences
      ? spec.placements.filter((s) => s.modelKey !== 'yard_shrub_cluster')
      : spec.placements;
    const allSlots: YardModulePlacement[] = this.suppressOuterFences
      ? [...baseSlots]
      : [...baseSlots, ...buildFenceRunPlacements(spec.fenceRuns, fenceDims, FENCE_Y)];

    for (const slot of allSlots) {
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
      const isGroundPad = slot.modelKey === 'yard_ground_pad';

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
        const matName = mat?.name ?? '';
        const isStd = mat instanceof THREE.MeshStandardMaterial;
        const color =
          isStd || mat instanceof THREE.MeshBasicMaterial
            ? mat.color.clone()
            : new THREE.Color(0xffffff);
        const rel = new THREE.Matrix4().multiplyMatrices(invRoot, obj.matrixWorld);
        const combined = new THREE.Matrix4().multiplyMatrices(tempMatrix, rel);

        if (isGroundPad) {
          // Eliminate redundant grass primitive overlapping YardFoliage_Matte's wide lawn skirt
          if (matName === 'Yard_Lawn_Grass') return;

          let processed: THREE.BufferGeometry | null = null;
          if (matName === 'Pea_Gravel_Bed') {
            processed = transformAndFilterGroundGeo(obj.geometry, combined, {
              targetTopY: YARD_GROUND_LAYERS.gravelBedTopY
            });
          } else if (matName === 'Landscape_Edging') {
            // Replaced above with non-overlapping edging rails interrupted cleanly at Concrete_Apron
            return;
          } else if (matName === 'Pea_Pebble_Light' || matName === 'Pea_Pebble_Warm') {
            processed = transformAndFilterGroundGeo(obj.geometry, combined, {
              targetTopY: YARD_GROUND_LAYERS.pebbleTopY,
              excludeRects: [
                YARD_GROUND_LAYERS.padExclusionBox,
                {
                  minX: YARD_GROUND_LAYERS.apronFootprint.minX - 0.01,
                  maxX: YARD_GROUND_LAYERS.apronFootprint.maxX + 0.01,
                  minZ: YARD_GROUND_LAYERS.apronFootprint.minZ - 0.01,
                  maxZ: YARD_GROUND_LAYERS.apronFootprint.maxZ + 0.01
                }
              ]
            });
          } else if (matName === 'Concrete_Pad' || matName === 'Concrete_Groove') {
            processed = transformAndFilterGroundGeo(obj.geometry, combined, {
              targetTopY:
                matName === 'Concrete_Pad'
                  ? YARD_GROUND_LAYERS.padSkirtTopY
                  : YARD_GROUND_LAYERS.padSkirtTopY - 0.004
            });
          } else if (matName === 'Concrete_Apron') {
            processed = transformAndFilterGroundGeo(obj.geometry, combined, {
              targetTopY: YARD_GROUND_LAYERS.apronTopY,
              remapXZ: {
                srcMinX: -1.05, srcMaxX: -0.10, srcMinZ: 0.35, srcMaxZ: 1.05,
                dstMinX: YARD_GROUND_LAYERS.apronFootprint.minX,
                dstMaxX: YARD_GROUND_LAYERS.apronFootprint.maxX,
                dstMinZ: YARD_GROUND_LAYERS.apronFootprint.minZ,
                dstMaxZ: YARD_GROUND_LAYERS.apronFootprint.maxZ
              }
            });
          }

          if (processed) {
            tempGeosToDispose.push(processed);
            staticParts.push({ geo: processed, color, matrix: identityMat });
            return;
          }
          return;
        }

        if (isFoliage) {
          if (matName === 'River_Stone_B') {
            const offsetMat = combined.clone().premultiply(new THREE.Matrix4().makeTranslation(0, 0.004, 0.012));
            foliageParts.push({ geo: obj.geometry, color, matrix: offsetMat });
            return;
          }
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
      this.staticMat = matteMat;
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
      foliageMesh.castShadow = false;
      foliageMesh.receiveShadow = true;
      this.glbGroup.add(foliageMesh);
      this.foliageMat = foliageMat;
      this.foliageGeo = foliageGeo;
      const baseColAttr = foliageGeo.getAttribute('color') as THREE.BufferAttribute | undefined;
      this.foliageBaseColors = baseColAttr
        ? new Float32Array(baseColAttr.array as Float32Array)
        : null;
      this.glbDynamicMeshes.push(foliageMesh);
      this.glbDynamicGeos.push(foliageGeo);
      this.glbDynamicMats.push(foliageMat);
      this.fallbackLawnMesh.visible = false;
    }

    tempGeosToDispose.forEach((g) => g.dispose());
    this.proceduralGroup.visible = false;
    if (this.activeBiomePalette) {
      this.applyBiomePalette(this.activeBiomePalette);
    } else {
      this.applySeasonTint(this.activeSeason);
    }
  }

  public applyBiomePalette(palette: YardBiomePalette): void {
    this.activeBiomePalette = palette;
    this.lawnMat.color.setHex(palette.groundColorHex);
    this.lawnMat.roughness = palette.groundRoughness;
    if (
      this.foliageMat &&
      this.foliageGeo &&
      this.foliageBaseColors &&
      this.lawnVertexCount > 0
    ) {
      this.foliageMat.color.setHex(0xffffff);
      this.foliageMat.roughness = Math.max(0.55, Math.min(0.95, palette.groundRoughness));
      const colAttr = this.foliageGeo.getAttribute('color') as THREE.BufferAttribute | undefined;
      if (colAttr) {
        const gCol = new THREE.Color(palette.groundColorHex);
        const fTint = new THREE.Color(palette.foliageTintHex);
        const endLawn = Math.min(colAttr.count, this.lawnVertexCount);
        for (let i = 0; i < endLawn; i++) {
          colAttr.setXYZ(i, gCol.r, gCol.g, gCol.b);
        }
        const base = this.foliageBaseColors;
        for (let i = endLawn; i < colAttr.count; i++) {
          const o = i * 3;
          colAttr.setXYZ(i, base[o] * fTint.r, base[o + 1] * fTint.g, base[o + 2] * fTint.b);
        }
        colAttr.needsUpdate = true;
      }
    } else if (this.foliageMat) {
      this.foliageMat.color.setHex(palette.foliageTintHex);
    }
    if (this.staticMat) {
      this.staticMat.color.setHex(palette.staticTintHex);
      this.staticMat.roughness = palette.staticRoughness;
    }
    if (this.snowPatchMesh) {
      this.snowPatchMesh.visible = palette.showSnowPatches;
    }
  }

  public applySeasonTint(season: Season): void {
    this.activeSeason = season;
    const pal = SEASON_VISUAL_PALETTES[season];
    if (this.foliageMat) {
      this.foliageMat.color.setHex(pal.foliageTintHex);
    }
    if (this.staticMat) {
      // Gently dampen bright summer midday glare on white house siding without darkening dusk/night or Pitco
      const dampMidday = this.activeSeason === 'summer' && this.activeTimeOfDay === 'midday';
      this.staticMat.color.setHex(dampMidday ? 0xe0ddd5 : 0xffffff);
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
    districtId?: UsDistrictId;
    biomePalette: YardBiomePalette;
    sconceOn: boolean;
    sconceLightIntensity: number;
    sconceEmissiveIntensity: number;
    workFillIntensity: number;
  }): void {
    this.activeSeason = opts.season;
    this.activeTimeOfDay = opts.timeOfDay;
    this.applyBiomePalette(opts.biomePalette);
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
