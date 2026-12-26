import * as THREE from 'three';
import type { KitchenLayoutPreset, Season, SimSnapshot, TimeOfDay, WeatherMood } from '@hvac/schema';
import { mergeVertexColoredParts, type VertexColoredPart } from '../meshBatcher.js';
import { MicroMapSet, ResolvedGraphicsConfig } from '../graphicsPresets.js';
import type { LoadedGlbAsset } from '../gltfLoader.js';
import type { ModelRegistry } from '../modelRegistry.js';
import { disposeObjectSubtree } from '../disposal.js';

export interface Aabb3 {
  id: string;
  min: [number, number, number];
  max: [number, number, number];
}

export interface ClearanceViolation {
  zoneId: string;
  propId: string;
  overlap: [number, number, number];
}

export interface KitchenModulePlacement {
  id: string;
  modelKey:
    | 'kitchen_floor_tile'
    | 'kitchen_wall_backsplash'
    | 'kitchen_hood_type1'
    | 'kitchen_gas_drop'
    | 'kitchen_prop_prep_table';
  position: [number, number, number];
  rotationY?: number;
  scale?: [number, number, number];
}

export interface KitchenLayoutSpec {
  preset: KitchenLayoutPreset;
  label: string;
  walkBoundsX: [number, number];
  walkBoundsZ: [number, number];
  hoodLightPos: [number, number, number];
  placements: readonly KitchenModulePlacement[];
  propBoxes: readonly Aabb3[];
}

/**
 * Protected no-spawn clearance volumes for the Pitco SG14 commercial gas fryer.
 * Every modular kitchen preset MUST pass `validateKitchenLayoutClearance()` with 0 violations.
 */
export const PITCO_PROTECTED_ZONES: readonly Aabb3[] = [
  { id: 'pitco_footprint', min: [-0.25, 0, -0.92], max: [0.25, 1.20, 0.06] },
  { id: 'pitco_door_swing', min: [-0.60, 0.15, -0.05], max: [0.22, 0.85, 0.42] },
  { id: 'pitco_gas_access', min: [-0.22, 0.10, -1.10], max: [0.22, 0.88, -0.93] },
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

export function validateKitchenLayoutClearance(
  propBoxes: readonly Aabb3[],
  zones: readonly Aabb3[] = PITCO_PROTECTED_ZONES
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

export const DEFAULT_KITCHEN_COOKLINE_SLOTS: readonly KitchenModulePlacement[] = [
  { id: 'floor_c0', modelKey: 'kitchen_floor_tile', position: [-1.0, 0, -0.11] },
  { id: 'floor_c1', modelKey: 'kitchen_floor_tile', position: [1.0, 0, -0.11] },
  { id: 'floor_c2', modelKey: 'kitchen_floor_tile', position: [-1.0, 0, 1.89] },
  { id: 'floor_c3', modelKey: 'kitchen_floor_tile', position: [1.0, 0, 1.89] },
  { id: 'wall_back_l', modelKey: 'kitchen_wall_backsplash', position: [-1.0, 0, -1.11] },
  { id: 'wall_back_r', modelKey: 'kitchen_wall_backsplash', position: [1.0, 0, -1.11] },
  { id: 'wall_side_l0', modelKey: 'kitchen_wall_backsplash', position: [-2.0, 0, -0.11], rotationY: Math.PI / 2 },
  { id: 'wall_side_r0', modelKey: 'kitchen_wall_backsplash', position: [2.0, 0, -0.11], rotationY: -Math.PI / 2 },
  { id: 'wall_side_l1', modelKey: 'kitchen_wall_backsplash', position: [-2.0, 0, 1.89], rotationY: Math.PI / 2 },
  { id: 'wall_side_r1', modelKey: 'kitchen_wall_backsplash', position: [2.0, 0, 1.89], rotationY: -Math.PI / 2 },
  { id: 'hood_main', modelKey: 'kitchen_hood_type1', position: [0.35, 2.05, -1.11] },
  { id: 'gas_drop_main', modelKey: 'kitchen_gas_drop', position: [0, 0, -1.11] },
  { id: 'prep_table_r', modelKey: 'kitchen_prop_prep_table', position: [0.96, 0, -0.75] }
];

export const KITCHEN_LAYOUT_SPECS: Record<KitchenLayoutPreset, KitchenLayoutSpec> = {
  wide_chain_cookline: {
    preset: 'wide_chain_cookline',
    label: 'Wide Chain Cookline',
    walkBoundsX: [-1.72, 1.72],
    walkBoundsZ: [0.24, 2.35],
    hoodLightPos: [0.0, 1.96, -0.42],
    placements: DEFAULT_KITCHEN_COOKLINE_SLOTS,
    propBoxes: [
      { id: 'wall_side_l', min: [-2.08, 0, -1.11], max: [-1.96, 2.8, 2.89] },
      { id: 'wall_side_r', min: [1.96, 0, -1.11], max: [2.08, 2.8, 2.89] },
      { id: 'prep_table_r', min: [0.35, 0, -1.11], max: [1.57, 0.96, -0.39] }
    ]
  },
  tight_diner_corner: {
    preset: 'tight_diner_corner',
    label: 'Tight Diner Corner',
    walkBoundsX: [-1.08, 1.44],
    walkBoundsZ: [0.24, 2.25],
    hoodLightPos: [0.05, 1.96, -0.42],
    placements: [
      { id: 'floor_c0', modelKey: 'kitchen_floor_tile', position: [-1.0, 0, -0.11] },
      { id: 'floor_c1', modelKey: 'kitchen_floor_tile', position: [1.0, 0, -0.11] },
      { id: 'floor_c2', modelKey: 'kitchen_floor_tile', position: [-1.0, 0, 1.89] },
      { id: 'floor_c3', modelKey: 'kitchen_floor_tile', position: [1.0, 0, 1.89] },
      { id: 'wall_back_l', modelKey: 'kitchen_wall_backsplash', position: [-0.85, 0, -1.11] },
      { id: 'wall_back_r', modelKey: 'kitchen_wall_backsplash', position: [1.15, 0, -1.11] },
      { id: 'wall_side_l0', modelKey: 'kitchen_wall_backsplash', position: [-1.35, 0, -0.11], rotationY: Math.PI / 2 },
      { id: 'wall_side_r0', modelKey: 'kitchen_wall_backsplash', position: [1.72, 0, -0.11], rotationY: -Math.PI / 2 },
      { id: 'wall_side_l1', modelKey: 'kitchen_wall_backsplash', position: [-1.35, 0, 1.89], rotationY: Math.PI / 2 },
      { id: 'wall_side_r1', modelKey: 'kitchen_wall_backsplash', position: [1.72, 0, 1.89], rotationY: -Math.PI / 2 },
      { id: 'hood_main', modelKey: 'kitchen_hood_type1', position: [0.16, 2.05, -1.11] },
      { id: 'gas_drop_main', modelKey: 'kitchen_gas_drop', position: [0, 0, -1.11] },
      { id: 'prep_table_r', modelKey: 'kitchen_prop_prep_table', position: [0.88, 0, -0.75] }
    ],
    propBoxes: [
      { id: 'wall_side_l', min: [-1.43, 0, -1.11], max: [-1.31, 2.8, 2.89] },
      { id: 'wall_side_r', min: [1.68, 0, -1.11], max: [1.80, 2.8, 2.89] },
      { id: 'prep_table_r', min: [0.27, 0, -1.11], max: [1.49, 0.96, -0.39] }
    ]
  },
  cluttered_prep_alcove: {
    preset: 'cluttered_prep_alcove',
    label: 'Cluttered Prep Alcove',
    walkBoundsX: [-2.05, 1.60],
    walkBoundsZ: [0.24, 2.35],
    hoodLightPos: [-0.25, 1.96, -0.42],
    placements: [
      { id: 'floor_c0', modelKey: 'kitchen_floor_tile', position: [-1.6, 0, -0.11] },
      { id: 'floor_c1', modelKey: 'kitchen_floor_tile', position: [0.4, 0, -0.11] },
      { id: 'floor_c2', modelKey: 'kitchen_floor_tile', position: [2.0, 0, -0.11] },
      { id: 'floor_c3', modelKey: 'kitchen_floor_tile', position: [-1.6, 0, 1.89] },
      { id: 'floor_c4', modelKey: 'kitchen_floor_tile', position: [0.4, 0, 1.89] },
      { id: 'floor_c5', modelKey: 'kitchen_floor_tile', position: [2.0, 0, 1.89] },
      { id: 'wall_back_ll', modelKey: 'kitchen_wall_backsplash', position: [-2.0, 0, -1.11] },
      { id: 'wall_back_l', modelKey: 'kitchen_wall_backsplash', position: [-0.2, 0, -1.11] },
      { id: 'wall_back_r', modelKey: 'kitchen_wall_backsplash', position: [1.4, 0, -1.11] },
      { id: 'wall_side_l0', modelKey: 'kitchen_wall_backsplash', position: [-2.35, 0, -0.11], rotationY: Math.PI / 2 },
      { id: 'wall_side_r0', modelKey: 'kitchen_wall_backsplash', position: [1.85, 0, -0.11], rotationY: -Math.PI / 2 },
      { id: 'wall_side_l1', modelKey: 'kitchen_wall_backsplash', position: [-2.35, 0, 1.89], rotationY: Math.PI / 2 },
      { id: 'wall_side_r1', modelKey: 'kitchen_wall_backsplash', position: [1.85, 0, 1.89], rotationY: -Math.PI / 2 },
      // Double-wide overhead Type I exhaust hood canopy spanning prep alcove & fryer
      { id: 'hood_left', modelKey: 'kitchen_hood_type1', position: [-1.45, 2.05, -1.11] },
      { id: 'hood_main', modelKey: 'kitchen_hood_type1', position: [0.35, 2.05, -1.11] },
      { id: 'gas_drop_main', modelKey: 'kitchen_gas_drop', position: [0, 0, -1.11] },
      // Twin prep tables framing left & right safely outside bag mat (-0.92.. -0.02) and door swing!
      { id: 'prep_table_r', modelKey: 'kitchen_prop_prep_table', position: [0.90, 0, -0.75] },
      { id: 'prep_table_l', modelKey: 'kitchen_prop_prep_table', position: [-1.55, 0, -0.75] }
    ],
    propBoxes: [
      { id: 'wall_side_l', min: [-2.43, 0, -1.11], max: [-2.31, 2.8, 2.89] },
      { id: 'wall_side_r', min: [1.81, 0, -1.11], max: [1.93, 2.8, 2.89] },
      { id: 'prep_table_r', min: [0.29, 0, -1.11], max: [1.51, 0.96, -0.39] },
      { id: 'prep_table_l', min: [-2.16, 0, -1.11], max: [-0.94, 0.96, -0.39] }
    ]
  }
};

function createQuarryTileTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#3f3834';
  ctx.fillRect(0, 0, 512, 512);
  const cols = 4;
  const step = 512 / cols;
  for (let y = 0; y < cols; y++) {
    for (let x = 0; x < cols; x++) {
      const jitter = ((x * 7 + y * 13) % 5) - 2;
      ctx.fillStyle = `rgb(${132 + jitter * 4}, ${62 + jitter * 2}, ${49 + jitter * 2})`;
      ctx.fillRect(x * step + 4, y * step + 4, step - 8, step - 8);
      ctx.fillStyle = 'rgba(255,240,220,0.05)';
      ctx.fillRect(x * step + 8, y * step + 8, step - 16, 12);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.anisotropy = 4;
  return tex;
}

/**
 * Low-draw-call Modular Commercial Kitchen Environment (`2 DC` static GLB batch across ALL 3 presets!).
 * Supports runtime switching between `wide_chain_cookline`, `tight_diner_corner`, and `cluttered_prep_alcove`
 * with explicit geometry/material disposal so switching 10× leaks zero WebGL buffers.
 */
export class KitchenLayout {
  public readonly root = new THREE.Group();
  public readonly interactiveMeshes: THREE.Object3D[] = [];
  public readonly occluderMeshes: THREE.Object3D[] = [];

  private readonly proceduralGroup = new THREE.Group();
  private readonly glbGroup = new THREE.Group();
  private readonly gasValvePivot = new THREE.Group();
  private readonly hoodLight: THREE.PointLight;
  private readonly fillLight: THREE.PointLight;
  private readonly soapBubblesGroup = new THREE.Group();
  private soapBubbleMesh: THREE.InstancedMesh | null = null;

  private floorTex: THREE.CanvasTexture;
  private persistentGeos: THREE.BufferGeometry[] = [];
  private persistentMats: THREE.Material[] = [];

  // Templates retained once for the layout lifetime (never reloaded or leaked on preset switches)
  private glbTemplates = new Map<KitchenModulePlacement['modelKey'], LoadedGlbAsset>();
  private glbDynamicMeshes: THREE.Mesh[] = [];
  private glbDynamicGeos: THREE.BufferGeometry[] = [];
  private glbDynamicMats: THREE.Material[] = [];

  private activePreset: KitchenLayoutPreset = 'wide_chain_cookline';
  private baseHoodIntensity = 2.2;
  private baseFillIntensity = 0.72;
  private hoodMult = 1.0;
  private fillMult = 1.0;
  private envMapIntensity = 1.0;
  private gasValveMat: THREE.MeshStandardMaterial | null = null;
  private valveAngle = 0;

  // Separate static procedural groups so GLBs replace only their own fallback slice
  private floorFallback!: THREE.Mesh;
  private wallFallback!: THREE.Group;
  private hoodFallback!: THREE.Mesh;
  private prepFallback!: THREE.Group;
  private prepLeftFallback!: THREE.Group;
  private gasDropFallback!: THREE.Group;
  private wallSideLeftFallback!: THREE.Mesh;
  private wallSideRightFallback!: THREE.Mesh;

  constructor() {
    this.root.name = 'CommercialKitchenLayout';
    this.floorTex = createQuarryTileTexture();

    this.buildProceduralFloor();
    this.buildProceduralWalls();
    this.buildProceduralHood();
    this.buildProceduralGasDrop();
    this.buildProceduralPrepTables();
    this.buildGasUnionSoapBubbles();

    this.hoodLight = new THREE.PointLight(0xfff1d6, this.baseHoodIntensity, 6.8, 1.5);
    this.hoodLight.position.set(0.0, 1.96, -0.42);
    this.root.add(this.hoodLight);

    this.fillLight = new THREE.PointLight(0xeef6ff, this.baseFillIntensity, 4.4, 1.8);
    this.fillLight.position.set(-0.18, 0.58, 0.68);
    this.root.add(this.fillLight);

    this.root.add(this.proceduralGroup);
    this.root.add(this.glbGroup);
    this.root.add(this.soapBubblesGroup);
  }

  public getPreset(): KitchenLayoutPreset {
    return this.activePreset;
  }

  public getWalkBounds(): { x: [number, number]; z: [number, number] } {
    const spec = KITCHEN_LAYOUT_SPECS[this.activePreset];
    return { x: [...spec.walkBoundsX], z: [...spec.walkBoundsZ] };
  }

  private buildProceduralFloor(): void {
    const floorGeo = new THREE.PlaneGeometry(6.0, 4.4);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      map: this.floorTex,
      roughness: 0.78,
      metalness: 0.04,
      envMapIntensity: 0.75
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.set(0, -0.001, 0.92);
    floor.receiveShadow = true;
    this.floorFallback = floor;
    this.proceduralGroup.add(floor);
    this.persistentGeos.push(floorGeo);
    this.persistentMats.push(floorMat);
  }

  private buildProceduralWalls(): void {
    this.wallFallback = new THREE.Group();
    const parts: VertexColoredPart[] = [];
    const metalParts: VertexColoredPart[] = [];
    const temp: THREE.BufferGeometry[] = [];
    const addBox = (
      w: number, h: number, d: number,
      x: number, y: number, z: number,
      color: number,
      target: VertexColoredPart[]
    ) => {
      const g = new THREE.BoxGeometry(w, h, d);
      g.translate(x, y, z);
      temp.push(g);
      target.push({ geo: g, color });
    };

    // Rear backsplash
    addBox(6.0, 1.5, 0.04, 0, 0.75, -1.11, 0xa8b3bd, metalParts);
    addBox(6.0, 0.035, 0.055, 0, 1.5, -1.105, 0xcbd5e1, metalParts);
    addBox(6.0, 0.12, 0.025, 0, 0.06, -1.08, 0x7c8794, metalParts);
    addBox(0.62, 0.008, 0.18, 0.0, 0.003, -0.78, 0x64748b, metalParts);
    addBox(6.0, 1.4, 0.04, 0, 2.2, -1.11, 0xdbe2e8, parts);
    addBox(6.04, 0.05, 4.44, 0, 2.92, 1.1, 0x8f99a3, parts);
    for (const wx of [-2.0, -1.0, 0.0, 1.0, 2.0]) {
      addBox(0.012, 1.4, 0.046, wx, 2.2, -1.108, 0x94a3b8, parts);
    }

    const metalGeo = mergeVertexColoredParts(metalParts);
    const matteGeo = mergeVertexColoredParts(parts);
    temp.forEach((g) => g.dispose());

    const metalMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.34,
      metalness: 0.78,
      envMapIntensity: 0.85
    });
    const matteMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.84,
      metalness: 0.04,
      envMapIntensity: 0.5
    });

    const metalMesh = new THREE.Mesh(metalGeo, metalMat);
    metalMesh.receiveShadow = true;
    const matteMesh = new THREE.Mesh(matteGeo, matteMat);
    matteMesh.receiveShadow = true;

    // Movable fallback side walls so procedural mode matches all 3 presets
    const sideGeo = new THREE.BoxGeometry(0.04, 2.9, 4.4);
    const sideMat = new THREE.MeshStandardMaterial({ color: 0xb0bac4, roughness: 0.48, metalness: 0.42 });
    this.wallSideLeftFallback = new THREE.Mesh(sideGeo, sideMat);
    this.wallSideLeftFallback.position.set(-2.0, 1.45, 1.08);
    this.wallSideRightFallback = new THREE.Mesh(sideGeo, sideMat);
    this.wallSideRightFallback.position.set(2.0, 1.45, 1.08);

    this.wallFallback.add(metalMesh, matteMesh, this.wallSideLeftFallback, this.wallSideRightFallback);
    this.proceduralGroup.add(this.wallFallback);
    this.persistentGeos.push(metalGeo, matteGeo, sideGeo);
    this.persistentMats.push(metalMat, matteMat, sideMat);
  }

  private buildProceduralHood(): void {
    const parts: VertexColoredPart[] = [];
    const temp: THREE.BufferGeometry[] = [];
    const addBox = (w: number, h: number, d: number, x: number, y: number, z: number, color: number, rx = 0) => {
      const g = new THREE.BoxGeometry(w, h, d);
      if (rx !== 0) g.rotateX(rx);
      g.translate(x, y, z);
      temp.push(g);
      parts.push({ geo: g, color });
    };

    addBox(2.40, 0.56, 1.12, 0.15, 2.33, -0.52, 0xb8c2cc);
    addBox(2.42, 0.08, 0.05, 0.15, 2.06, 0.03, 0xd0d7df);
    for (let i = 0; i < 4; i++) {
      addBox(0.50, 0.42, 0.03, -0.68 + i * 0.56, 2.24, -0.90, 0x7c8794, 0.55);
    }
    addBox(0.58, 0.42, 0.44, 0.15, 2.75, -0.70, 0x9aa6b2);
    addBox(0.76, 0.035, 0.16, 0.0, 2.04, -0.48, 0xfff7e6);

    const geo = mergeVertexColoredParts(parts);
    temp.forEach((g) => g.dispose());
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.28,
      metalness: 0.82,
      envMapIntensity: 0.95
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.hoodFallback = mesh;
    this.proceduralGroup.add(mesh);
    this.persistentGeos.push(geo);
    this.persistentMats.push(mat);
  }

  private buildProceduralGasDrop(): void {
    this.gasDropFallback = new THREE.Group();
    const metalParts: VertexColoredPart[] = [];
    const matteParts: VertexColoredPart[] = [];
    const temp: THREE.BufferGeometry[] = [];
    const pushCyl = (
      rt: number, rb: number, h: number,
      x: number, y: number, z: number,
      color: number,
      target: VertexColoredPart[],
      rx = 0, rz = 0
    ) => {
      const g = new THREE.CylinderGeometry(rt, rb, h, 10);
      if (rx) g.rotateX(rx);
      if (rz) g.rotateZ(rz);
      g.translate(x, y, z);
      temp.push(g);
      target.push({ geo: g, color });
    };

    pushCyl(0.022, 0.022, 2.4, 0, 0.72, -1.03, 0x334155, metalParts, 0, Math.PI / 2);
    pushCyl(0.017, 0.017, 0.50, 0.0, 0.47, -1.03, 0x334155, metalParts);
    pushCyl(0.026, 0.026, 0.075, 0.0, 0.54, -1.03, 0xc8a24a, metalParts);
    const hoseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.0, 0.25, -1.01),
      new THREE.Vector3(0.0, 0.18, -0.94),
      new THREE.Vector3(0.0, 0.30, -0.91)
    ]);
    const hoseGeo = new THREE.TubeGeometry(hoseCurve, 12, 0.014, 8, false);
    temp.push(hoseGeo);
    matteParts.push({ geo: hoseGeo, color: 0xfacc15 });

    const metalGeo = mergeVertexColoredParts(metalParts);
    const hoseMerged = mergeVertexColoredParts(matteParts);
    temp.forEach((g) => g.dispose());

    const metalMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.80, envMapIntensity: 0.85 });
    const hoseMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0.15, envMapIntensity: 0.7 });
    this.gasDropFallback.add(new THREE.Mesh(metalGeo, metalMat), new THREE.Mesh(hoseMerged, hoseMat));
    this.proceduralGroup.add(this.gasDropFallback);
    this.persistentGeos.push(metalGeo, hoseMerged);
    this.persistentMats.push(metalMat, hoseMat);

    // Clickable red/green manual quarter-turn gas shutoff ball valve lever
    this.gasValvePivot.position.set(0.0, 0.56, -1.01);
    const handleGeo = new THREE.BoxGeometry(0.115, 0.022, 0.018);
    handleGeo.translate(0.045, 0, 0.014);
    this.gasValveMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45, metalness: 0.12 });
    const handleMesh = new THREE.Mesh(handleGeo, this.gasValveMat);
    handleMesh.userData = {
      kind: 'gas_supply_valve',
      label: 'Manual Gas Supply Shutoff Valve (Click to turn ON / OFF)'
    };
    this.gasValvePivot.add(handleMesh);
    this.interactiveMeshes.push(handleMesh);
    this.root.add(this.gasValvePivot);
    this.persistentGeos.push(handleGeo);
    this.persistentMats.push(this.gasValveMat);
  }

  private buildOneProceduralPrepTableGeo(): THREE.BufferGeometry {
    const parts: VertexColoredPart[] = [];
    const temp: THREE.BufferGeometry[] = [];
    const addBox = (w: number, h: number, d: number, x: number, y: number, z: number, color: number) => {
      const g = new THREE.BoxGeometry(w, h, d);
      g.translate(x, y, z);
      temp.push(g);
      parts.push({ geo: g, color });
    };
    addBox(1.20, 0.042, 0.72, 0, 0.84, 0, 0xc3ccd6);
    addBox(1.20, 0.11, 0.025, 0, 0.915, -0.348, 0xb6c0ca);
    addBox(1.12, 0.028, 0.64, 0, 0.25, 0, 0x94a3b8);
    for (const lx of [-0.54, 0.54]) {
      for (const lz of [-0.30, 0.30]) {
        const lg = new THREE.CylinderGeometry(0.020, 0.020, 0.84, 8);
        lg.translate(lx, 0.42, lz);
        temp.push(lg);
        parts.push({ geo: lg, color: 0xaab4be });
      }
    }
    const geo = mergeVertexColoredParts(parts);
    temp.forEach((g) => g.dispose());
    return geo;
  }

  private buildProceduralPrepTables(): void {
    const geo = this.buildOneProceduralPrepTableGeo();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.30, metalness: 0.80, envMapIntensity: 0.9 });

    this.prepFallback = new THREE.Group();
    const rightMesh = new THREE.Mesh(geo, mat);
    rightMesh.castShadow = true;
    rightMesh.receiveShadow = true;
    this.prepFallback.position.set(0.96, 0, -0.75);
    this.prepFallback.add(rightMesh);

    this.prepLeftFallback = new THREE.Group();
    const leftMesh = new THREE.Mesh(geo, mat);
    leftMesh.castShadow = true;
    leftMesh.receiveShadow = true;
    this.prepLeftFallback.position.set(-1.55, 0, -0.75);
    this.prepLeftFallback.visible = false;
    this.prepLeftFallback.add(leftMesh);

    this.proceduralGroup.add(this.prepFallback, this.prepLeftFallback);
    this.persistentGeos.push(geo);
    this.persistentMats.push(mat);
  }

  private buildGasUnionSoapBubbles(): void {
    this.soapBubblesGroup.position.set(0.0, 0.31, -0.90);
    this.soapBubblesGroup.visible = false;
    const geo = new THREE.SphereGeometry(0.011, 8, 6);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.25,
      transparent: true,
      opacity: 0.82,
      roughness: 0.15
    });
    const inst = new THREE.InstancedMesh(geo, mat, 10);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      dummy.position.set(Math.cos(a) * 0.022, (i % 3) * 0.012, Math.sin(a) * 0.022);
      dummy.scale.setScalar(0.75 + (i % 4) * 0.22);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    this.soapBubbleMesh = inst;
    this.soapBubblesGroup.add(inst);
    this.persistentGeos.push(geo);
    this.persistentMats.push(mat);
  }

  private disposeDynamicGlbBatch(): void {
    disposeObjectSubtree(this.glbGroup);
    for (const mesh of this.glbDynamicMeshes) {
      this.glbGroup.remove(mesh);
      const idx = this.occluderMeshes.indexOf(mesh);
      if (idx >= 0) this.occluderMeshes.splice(idx, 1);
    }
    this.glbDynamicMeshes = [];
    this.glbDynamicGeos = [];
    this.glbDynamicMats = [];
  }

  private rebuildGlbBatchForPreset(preset: KitchenLayoutPreset): void {
    this.disposeDynamicGlbBatch();
    const spec = KITCHEN_LAYOUT_SPECS[preset];

    // Keep procedural fallback synchronized if any GLB template hasn't loaded
    this.wallSideLeftFallback.position.x = preset === 'tight_diner_corner' ? -1.35 : preset === 'cluttered_prep_alcove' ? -2.35 : -2.0;
    this.wallSideRightFallback.position.x = preset === 'tight_diner_corner' ? 1.72 : preset === 'cluttered_prep_alcove' ? 1.85 : 2.0;
    this.prepFallback.position.x = preset === 'tight_diner_corner' ? 0.88 : preset === 'cluttered_prep_alcove' ? 0.90 : 0.96;
    this.prepLeftFallback.visible = preset === 'cluttered_prep_alcove';
    this.hoodLight.position.set(spec.hoodLightPos[0], spec.hoodLightPos[1], spec.hoodLightPos[2]);

    if (this.glbTemplates.size === 0) return;

    const matteParts: VertexColoredPart[] = [];
    const metalParts: VertexColoredPart[] = [];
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
      const forceMetal = slot.modelKey === 'kitchen_hood_type1' || slot.modelKey === 'kitchen_prop_prep_table';

      tmpPos.set(slot.position[0], slot.position[1], slot.position[2]);
      tmpQuat.setFromAxisAngle(yAxis, slot.rotationY ?? 0);
      if (slot.scale) tmpScale.set(slot.scale[0], slot.scale[1], slot.scale[2]);
      else tmpScale.set(1, 1, 1);
      tempMatrix.compose(tmpPos, tmpQuat, tmpScale);

      asset.scene.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
        const isStd = mat instanceof THREE.MeshStandardMaterial;
        const color =
          isStd || mat instanceof THREE.MeshBasicMaterial
            ? mat.color.clone()
            : new THREE.Color(0xffffff);
        const metalness = isStd ? mat.metalness : 0;
        const rel = new THREE.Matrix4().multiplyMatrices(invRoot, obj.matrixWorld);
        const combined = new THREE.Matrix4().multiplyMatrices(tempMatrix, rel);
        (forceMetal || metalness >= 0.45 ? metalParts : matteParts).push({
          geo: obj.geometry,
          color,
          matrix: combined
        });
      });
    }

    if (matteParts.length > 0) {
      const matteGeo = mergeVertexColoredParts(matteParts);
      const matteMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.78,
        metalness: 0.05,
        envMapIntensity: this.envMapIntensity
      });
      const matteMesh = new THREE.Mesh(matteGeo, matteMat);
      matteMesh.name = 'KitchenStatic_Matte';
      matteMesh.receiveShadow = true;
      this.glbGroup.add(matteMesh);
      this.occluderMeshes.push(matteMesh);
      this.glbDynamicMeshes.push(matteMesh);
      this.glbDynamicGeos.push(matteGeo);
      this.glbDynamicMats.push(matteMat);
    }

    if (metalParts.length > 0) {
      const metalGeo = mergeVertexColoredParts(metalParts);
      const metalMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.28,
        metalness: 0.84,
        envMapIntensity: this.envMapIntensity
      });
      const metalMesh = new THREE.Mesh(metalGeo, metalMat);
      metalMesh.name = 'KitchenStatic_Metal';
      metalMesh.castShadow = true;
      metalMesh.receiveShadow = true;
      this.glbGroup.add(metalMesh);
      this.occluderMeshes.push(metalMesh);
      this.glbDynamicMeshes.push(metalMesh);
      this.glbDynamicGeos.push(metalGeo);
      this.glbDynamicMats.push(metalMat);
    }

    // Hide fallback groups for each loaded template
    if (this.glbTemplates.has('kitchen_floor_tile')) this.floorFallback.visible = false;
    if (this.glbTemplates.has('kitchen_wall_backsplash')) this.wallFallback.visible = false;
    if (this.glbTemplates.has('kitchen_hood_type1')) this.hoodFallback.visible = false;
    if (this.glbTemplates.has('kitchen_gas_drop')) this.gasDropFallback.visible = false;
    if (this.glbTemplates.has('kitchen_prop_prep_table')) {
      this.prepFallback.visible = false;
      this.prepLeftFallback.visible = false;
    }
  }

  public applyLayoutPreset(
    preset: KitchenLayoutPreset,
    _season?: Season,
    _timeOfDay?: TimeOfDay
  ): boolean {
    if (preset === this.activePreset && this.glbDynamicMeshes.length > 0) return false;
    this.activePreset = preset;
    this.rebuildGlbBatchForPreset(preset);
    return true;
  }

  public async loadGlbAssets(registry: ModelRegistry): Promise<THREE.Object3D[]> {
    const keys: Array<KitchenModulePlacement['modelKey']> = [
      'kitchen_floor_tile',
      'kitchen_wall_backsplash',
      'kitchen_hood_type1',
      'kitchen_gas_drop',
      'kitchen_prop_prep_table'
    ];
    const results = await Promise.all(keys.map((k) => registry.getSharedGlb(k)));
    this.glbTemplates.forEach((a) => a.dispose());
    this.glbTemplates.clear();
    keys.forEach((k, i) => {
      const asset = results[i];
      if (asset) this.glbTemplates.set(k, asset);
    });
    this.rebuildGlbBatchForPreset(this.activePreset);
    return [];
  }

  public getGlbLoadedCount(): number {
    return this.glbTemplates.size;
  }

  public setAtmosphere(opts: {
    season: Season;
    timeOfDay: TimeOfDay;
    weather: WeatherMood;
    hoodIntensityMult: number;
    fillIntensityMult: number;
  }): void {
    this.hoodMult = opts.hoodIntensityMult;
    this.fillMult = opts.fillIntensityMult;
    this.hoodLight.intensity = this.baseHoodIntensity * this.hoodMult;
    this.fillLight.intensity = this.baseFillIntensity * this.fillMult;
  }

  public updateFromSnapshot(dt: number, elapsedSec: number, snap: SimSnapshot): void {
    const f = snap.fryer;
    const supplyOpen = f ? f.gasSupplyOpen : true;
    const targetAng = supplyOpen ? 0 : Math.PI * 0.5;
    this.valveAngle += (targetAng - this.valveAngle) * Math.min(1, dt * 14);
    this.gasValvePivot.rotation.z = this.valveAngle;

    if (this.gasValveMat) {
      this.gasValveMat.color.setHex(supplyOpen ? 0x16a34a : 0xdc2626);
    }

    const showBubbles = Boolean(f?.gasLeakSoapBubbles);
    this.soapBubblesGroup.visible = showBubbles;
    if (showBubbles && this.soapBubbleMesh) {
      const s = 0.92 + Math.sin(elapsedSec * 9.0) * 0.14;
      this.soapBubblesGroup.scale.setScalar(s);
    }
  }

  public applyGraphicsTier(config: ResolvedGraphicsConfig, _microMaps: MicroMapSet): void {
    this.envMapIntensity = config.envMapIntensity;
    this.baseHoodIntensity = config.preset === 'potato' ? 1.5 : 2.2;
    this.baseFillIntensity = config.preset === 'potato' ? 0.55 : 0.72;
    this.hoodLight.intensity = this.baseHoodIntensity * this.hoodMult;
    this.fillLight.intensity = this.baseFillIntensity * this.fillMult;
    for (const m of [...this.persistentMats, ...this.glbDynamicMats]) {
      if (m instanceof THREE.MeshStandardMaterial) {
        m.envMapIntensity = config.envMapIntensity;
      }
    }
  }

  public dispose(protectedTextures?: Set<THREE.Texture>): void {
    this.disposeDynamicGlbBatch();
    this.glbTemplates.forEach((a) => a.dispose());
    this.glbTemplates.clear();
    this.floorTex.dispose();
    disposeObjectSubtree(this.root, { textures: protectedTextures });
    this.persistentGeos = [];
    this.persistentMats = [];
    this.interactiveMeshes.length = 0;
    this.occluderMeshes.length = 0;
  }
}
