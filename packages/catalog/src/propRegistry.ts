/**
 * FieldCraft 3D — Modular Outdoor & Commercial Prop Kit Registry
 * ==============================================================
 * Pure, headless data catalog (zero DOM / Three.js imports) describing every
 * Blender-authored modular `.glb` asset under `apps/web/public/models/modular/`.
 *
 * HOW TO ADD A NEW MODULAR PROP (1 .glb + 1 entry):
 * 1. Author the asset in Blender (`1 unit = 1 meter`, bottom-center pivot `Z = 0`,
 *    or hinge-edge pivot `X = 0, Z = 0` for swinging doors/gates), apply transforms,
 *    use linear-RGB PBR materials (no embedded PNG/JPEG/WebP textures), and stay
 *    under budget (`< 800` tris for props, `< 2,500` tris for vehicles).
 * 2. Save source `.blend` to `assets/blender/modular/<id>.blend` and export `.glb`
 *    to `apps/web/public/models/modular/<id>.glb`.
 * 3. Run:
 *      node tools/asset-pipeline/optimize-assets.mjs --dir apps/web/public/models/modular
 *      npm run validate:assets
 * 4. Add the new ID to `ModularPropId` and append ONE entry to `MODULAR_PROP_REGISTRY`
 *    below with its verified footprint (`width`, `depth`, `height` in meters),
 *    `allowedZones`, `biomeTags`, `instanced` flag, and `physics` defaults.
 *    Pass 2's procedural seed generator will automatically discover and place it.
 */

export type ModularPropCategory = 'foliage' | 'hardscape' | 'obstacle' | 'vehicle';

export type ModularPropZone = 'driveway' | 'path' | 'garden' | 'yard' | 'alley' | 'entry';

export type ModularPropBiomeTag = 'desert' | 'humid' | 'cold' | 'marine' | 'all';

export type ModularPropPivot = 'bottom_center' | 'hinge_x0';

export type ModularPropPhysicsBodyType = 'static' | 'dynamic' | 'kinematic_hinge';

export type ModularPropId =
  | 'fern_a'
  | 'fern_b'
  | 'fern_c'
  | 'shrub_desert'
  | 'shrub_lush'
  | 'tree_canopy'
  | 'stepping_stone_a'
  | 'stepping_stone_b'
  | 'landscape_brick'
  | 'wood_plank'
  | 'boulder_small'
  | 'yard_gate'
  | 'commercial_door_keypad'
  | 'clutter_bin_a'
  | 'clutter_bin_b'
  | 'service_van';

export interface ModularPropFootprint {
  /** World-space width along X in meters. */
  width: number;
  /** World-space depth along Z (glTF Y-up) in meters. */
  depth: number;
  /** World-space height along Y (glTF Y-up) in meters. */
  height: number;
}

export interface ModularPropPhysicsDefaults {
  bodyType: ModularPropPhysicsBodyType;
  /** Mass in kg (`0` for static / kinematic props). */
  massKg: number;
  /** Coefficient of restitution (`0.0` to `1.0`). */
  restitution: number;
}

export interface ModularPropDef {
  id: ModularPropId;
  label: string;
  glbPath: `/models/modular/${ModularPropId}.glb`;
  category: ModularPropCategory;
  /** Exact verified glTF Y-up bounding dimensions (meters). */
  footprint: ModularPropFootprint;
  /** Authoritative pivot convention for procedural placement & swing animation. */
  pivot: ModularPropPivot;
  /** Optional slot group allowing seeded swaps among identical-footprint variants. */
  variantGroup?: string;
  /** Property zones where the procedural seed generator may place this prop. */
  allowedZones: readonly ModularPropZone[];
  /** Biomes compatible with this prop (`'all'` matches every climate district). */
  biomeTags: readonly ModularPropBiomeTag[];
  /** True when the prop should be batched via `THREE.InstancedMesh` to save draw calls. */
  instanced: boolean;
  /** Optional named material Pass 2 can tint per biome/season without affecting other slots. */
  tintableMaterial?: string;
  /** Optional named interactive mesh nodes / `SOCK_*` empties inside the `.glb`. */
  interactiveNodes?: readonly string[];
  /** Verified triangle count after triangulation. */
  tris: number;
  physics: ModularPropPhysicsDefaults;
}

export const MODULAR_PROP_REGISTRY: readonly ModularPropDef[] = [
  // ── Foliage & Slotted Garden Kit ────────────────────────────────────────────
  {
    id: 'fern_a',
    label: 'Boston Sword Fern (Spreading)',
    glbPath: '/models/modular/fern_a.glb',
    category: 'foliage',
    footprint: { width: 0.579, depth: 0.579, height: 0.472 },
    pivot: 'bottom_center',
    variantGroup: 'garden_fern',
    allowedZones: ['garden', 'yard'],
    biomeTags: ['humid', 'marine', 'cold'],
    instanced: true,
    tintableMaterial: 'Mat_Fern_Foliage',
    tris: 390,
    physics: { bodyType: 'static', massKg: 0, restitution: 0.0 }
  },
  {
    id: 'fern_b',
    label: 'Ostrich Fern (Upright Rosette)',
    glbPath: '/models/modular/fern_b.glb',
    category: 'foliage',
    footprint: { width: 0.451, depth: 0.52, height: 0.563 },
    pivot: 'bottom_center',
    variantGroup: 'garden_fern',
    allowedZones: ['garden', 'yard'],
    biomeTags: ['humid', 'marine', 'cold'],
    instanced: true,
    tintableMaterial: 'Mat_Fern_Foliage',
    tris: 390,
    physics: { bodyType: 'static', massKg: 0, restitution: 0.0 }
  },
  {
    id: 'fern_c',
    label: 'Woodland Fern (Wide Mound)',
    glbPath: '/models/modular/fern_c.glb',
    category: 'foliage',
    footprint: { width: 0.64, depth: 0.64, height: 0.434 },
    pivot: 'bottom_center',
    variantGroup: 'garden_fern',
    allowedZones: ['garden', 'yard'],
    biomeTags: ['humid', 'marine', 'cold'],
    instanced: true,
    tintableMaterial: 'Mat_Fern_Foliage',
    tris: 390,
    physics: { bodyType: 'static', massKg: 0, restitution: 0.0 }
  },
  {
    id: 'shrub_desert',
    label: 'Desert Agave / Sage Shrub',
    glbPath: '/models/modular/shrub_desert.glb',
    category: 'foliage',
    footprint: { width: 0.758, depth: 0.758, height: 0.693 },
    pivot: 'bottom_center',
    variantGroup: 'yard_shrub',
    allowedZones: ['garden', 'yard', 'path'],
    biomeTags: ['desert'],
    instanced: true,
    tintableMaterial: 'Mat_Shrub_Desert',
    tris: 374,
    physics: { bodyType: 'static', massKg: 0, restitution: 0.0 }
  },
  {
    id: 'shrub_lush',
    label: 'Temperate Broad-Leaf Yard Shrub',
    glbPath: '/models/modular/shrub_lush.glb',
    category: 'foliage',
    footprint: { width: 0.977, depth: 0.797, height: 0.707 },
    pivot: 'bottom_center',
    variantGroup: 'yard_shrub',
    allowedZones: ['garden', 'yard', 'path'],
    biomeTags: ['humid', 'marine', 'cold'],
    instanced: true,
    tintableMaterial: 'Mat_Shrub_Lush',
    tris: 400,
    physics: { bodyType: 'static', massKg: 0, restitution: 0.0 }
  },
  {
    id: 'tree_canopy',
    label: 'Stylized Canopy Yard Tree',
    glbPath: '/models/modular/tree_canopy.glb',
    category: 'foliage',
    footprint: { width: 3.139, depth: 2.574, height: 4.377 },
    pivot: 'bottom_center',
    allowedZones: ['yard'],
    biomeTags: ['all'],
    instanced: true,
    tintableMaterial: 'Mat_TreeCanopy',
    tris: 530,
    physics: { bodyType: 'static', massKg: 0, restitution: 0.0 }
  },

  // ── Reusable Atomic Hardscape Pieces ────────────────────────────────────────
  {
    id: 'stepping_stone_a',
    label: 'Slate Flagstone Paver A',
    glbPath: '/models/modular/stepping_stone_a.glb',
    category: 'hardscape',
    footprint: { width: 0.56, depth: 0.45, height: 0.06 },
    pivot: 'bottom_center',
    variantGroup: 'stepping_stone',
    allowedZones: ['path', 'garden', 'yard'],
    biomeTags: ['all'],
    instanced: true,
    tris: 44,
    physics: { bodyType: 'static', massKg: 0, restitution: 0.0 }
  },
  {
    id: 'stepping_stone_b',
    label: 'Warm Sandstone Paver B',
    glbPath: '/models/modular/stepping_stone_b.glb',
    category: 'hardscape',
    footprint: { width: 0.54, depth: 0.44, height: 0.061 },
    pivot: 'bottom_center',
    variantGroup: 'stepping_stone',
    allowedZones: ['path', 'garden', 'yard'],
    biomeTags: ['all'],
    instanced: true,
    tris: 50,
    physics: { bodyType: 'static', massKg: 0, restitution: 0.0 }
  },
  {
    id: 'landscape_brick',
    label: 'Garden-Bed Border Brick',
    glbPath: '/models/modular/landscape_brick.glb',
    category: 'hardscape',
    footprint: { width: 0.35, depth: 0.14, height: 0.12 },
    pivot: 'bottom_center',
    allowedZones: ['garden', 'path', 'yard'],
    biomeTags: ['all'],
    instanced: true,
    tris: 44,
    physics: { bodyType: 'static', massKg: 0, restitution: 0.0 }
  },
  {
    id: 'wood_plank',
    label: 'Chamfered Timber Plank (1.8 m)',
    glbPath: '/models/modular/wood_plank.glb',
    category: 'hardscape',
    footprint: { width: 1.8, depth: 0.18, height: 0.04 },
    pivot: 'bottom_center',
    allowedZones: ['garden', 'yard', 'path', 'alley'],
    biomeTags: ['all'],
    instanced: true,
    tris: 44,
    physics: { bodyType: 'static', massKg: 0, restitution: 0.0 }
  },
  {
    id: 'boulder_small',
    label: 'Small Granite Yard Boulder',
    glbPath: '/models/modular/boulder_small.glb',
    category: 'hardscape',
    footprint: { width: 0.577, depth: 0.526, height: 0.431 },
    pivot: 'bottom_center',
    allowedZones: ['garden', 'yard'],
    biomeTags: ['all'],
    instanced: true,
    tris: 80,
    physics: { bodyType: 'static', massKg: 0, restitution: 0.05 }
  },

  // ── Arrival Obstacles & Property Props ──────────────────────────────────────
  {
    id: 'yard_gate',
    label: 'Side-Yard Wood & Steel Gate',
    glbPath: '/models/modular/yard_gate.glb',
    category: 'obstacle',
    footprint: { width: 1.064, depth: 0.095, height: 1.85 },
    pivot: 'hinge_x0',
    allowedZones: ['entry', 'path', 'yard'],
    biomeTags: ['all'],
    instanced: false,
    interactiveNodes: ['GATE_LEAF', 'SOCK_HINGE_AXIS', 'SOCK_GATE_LATCH'],
    tris: 508,
    physics: { bodyType: 'kinematic_hinge', massKg: 0, restitution: 0.1 }
  },
  {
    id: 'commercial_door_keypad',
    label: 'Commercial Steel Service Door w/ Keypad',
    glbPath: '/models/modular/commercial_door_keypad.glb',
    category: 'obstacle',
    footprint: { width: 1.204, depth: 0.121, height: 2.1 },
    pivot: 'hinge_x0',
    allowedZones: ['entry', 'alley'],
    biomeTags: ['all'],
    instanced: false,
    interactiveNodes: [
      'DOOR_LEAF',
      'KEYPAD_BOX',
      'SOCK_HINGE_AXIS',
      'SOCK_DOOR_HANDLE',
      'SOCK_KEYPAD_MOUNT'
    ],
    tris: 488,
    physics: { bodyType: 'kinematic_hinge', massKg: 0, restitution: 0.1 }
  },
  {
    id: 'clutter_bin_a',
    label: 'Heavy-Duty Storage Tote (Yellow Lid)',
    glbPath: '/models/modular/clutter_bin_a.glb',
    category: 'obstacle',
    footprint: { width: 0.62, depth: 0.42, height: 0.386 },
    pivot: 'bottom_center',
    allowedZones: ['alley', 'yard', 'driveway', 'entry'],
    biomeTags: ['all'],
    instanced: false,
    tris: 220,
    physics: { bodyType: 'dynamic', massKg: 14, restitution: 0.15 }
  },
  {
    id: 'clutter_bin_b',
    label: 'Wheeled Roll-Cart Trash / Recycling Bin',
    glbPath: '/models/modular/clutter_bin_b.glb',
    category: 'obstacle',
    footprint: { width: 0.53, depth: 0.587, height: 0.923 },
    pivot: 'bottom_center',
    allowedZones: ['alley', 'yard', 'driveway', 'entry'],
    biomeTags: ['all'],
    instanced: false,
    tris: 352,
    physics: { bodyType: 'dynamic', massKg: 22, restitution: 0.12 }
  },

  // ── Vehicles ────────────────────────────────────────────────────────────────
  {
    id: 'service_van',
    label: 'White HVAC Service Van (Ladder Rack)',
    glbPath: '/models/modular/service_van.glb',
    category: 'vehicle',
    footprint: { width: 2.236, depth: 5.3, height: 2.196 },
    pivot: 'bottom_center',
    allowedZones: ['driveway', 'alley'],
    biomeTags: ['all'],
    instanced: false,
    tris: 1668,
    physics: { bodyType: 'static', massKg: 0, restitution: 0.05 }
  }
];

export const MODULAR_PROP_BY_ID: Readonly<Record<ModularPropId, ModularPropDef>> = Object.freeze(
  Object.fromEntries(MODULAR_PROP_REGISTRY.map((p) => [p.id, p])) as Record<
    ModularPropId,
    ModularPropDef
  >
);

export function getModularProp(id: ModularPropId): ModularPropDef {
  return MODULAR_PROP_BY_ID[id];
}

export function getModularPropsByCategory(category: ModularPropCategory): ModularPropDef[] {
  return MODULAR_PROP_REGISTRY.filter((p) => p.category === category);
}

export function getModularPropsForZoneAndBiome(
  zone: ModularPropZone,
  biome: Exclude<ModularPropBiomeTag, 'all'>
): ModularPropDef[] {
  return MODULAR_PROP_REGISTRY.filter(
    (p) =>
      p.allowedZones.includes(zone) &&
      (p.biomeTags.includes('all') || p.biomeTags.includes(biome))
  );
}
