/**
 * Smart 3-Layer Deterministic Procedural Lot Generator (`@hvac/sim-career`)
 * =========================================================================
 * Pure, zero-DOM / zero-Three.js spatial layout engine producing coherent
 * Residential (Carrier AC) and Commercial/Industrial (Pitco SG14 & commercial AC)
 * properties from shareable string seeds (e.g. `PHX-8492`).
 *
 * Layer 1 — Rule-Based Lot Grammar (street -> driveway+van -> building+entry -> path -> work pad)
 * Layer 2 — Exclusion Masks & Evenly Spaced Slotted Landscaping (garden beds + alternating pavers)
 * Layer 3 — Seeded 2D Value Noise Scatter (trees, shrubs, boulders tinted by climate/season)
 */

import type {
  DrivewaySide,
  PathStyle,
  PropertyLotKind,
  Season,
  UsDistrictId,
  WalkinCondenserPlacement,
  WalkinCondenserPlacementPref,
  WalkinLadderType,
  WalkinLadderTypePref
} from '@hvac/schema';
import {
  createSeededRng,
  deriveAccessCode,
  hashSeedString,
  normalizeSeedCode,
  valueNoise2D
} from './seedPrng.js';

export interface Rect2D {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface LotPropInstance {
  id: string;
  propId:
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
    | 'boulder_small';
  x: number;
  y: number;
  z: number;
  rotationY: number;
  scale: number;
  layer: 'garden' | 'path' | 'scatter' | 'border';
}

export interface LotGardenBed {
  id: string;
  rect: Rect2D;
  borderStyle: 'brick' | 'plank';
  slotCount: number;
}

export interface LotFenceSegment {
  id: string;
  startX: number;
  startZ: number;
  endX: number;
  endZ: number;
  height: number;
}

export interface LotEntryObstacle {
  kind: 'yard_gate' | 'commercial_door_keypad';
  /** Hinge X coordinate (matches Pass-1 `hinge_x0` pivot contract!). */
  x: number;
  z: number;
  rotationY: number;
  width: number;
  /** Center X of the walkable opening. */
  openingCenterX: number;
  /** Deterministic 4-digit PIN (commercial lots only). */
  accessCode?: string;
}

export interface LotClutterBinSpawn {
  id: string;
  propId: 'clutter_bin_a' | 'clutter_bin_b';
  x: number;
  y: number;
  z: number;
  rotationY: number;
  massKg: number;
  restitution: number;
  halfW: number;
  halfH: number;
  halfD: number;
}

export interface LotStaticCollider {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
}

export interface RooftopUnitPlacement {
  id: string;
  assetId: 'walkin_condenser' | 'decoy_rtu' | 'decoy_condenser_a' | 'decoy_condenser_b';
  isTarget: boolean;
  brandName: string;
  unitIdTag: string;
  label: string;
  x: number;
  y: number;
  z: number;
  rotationY: number;
  halfW: number;
  halfD: number;
  /** Healthy decoy specs shown when player probes or checks amps on a non-target unit. */
  decoySummary?: string;
}

export interface GeneratedWalkinCommercialLayout {
  condenserPlacement: WalkinCondenserPlacement;
  ladderType: WalkinLadderType;
  roofY: number;
  buildingInteriorRect: Rect2D;
  walkinBoxRect: Rect2D;
  roofRect: Rect2D;
  ladderSpot: {
    x: number;
    z: number;
    rotationY: number;
    wallSide: 'south' | 'east' | 'west';
  };
  lineSetPenetration: { x: number; z: number };
  targetBrandName: string;
  targetUnitIdTag: string;
  tagWeathered: boolean;
  roofUnits: RooftopUnitPlacement[];
  roofExhaustCurbs: Array<{ id: string; x: number; z: number; rotationY: number }>;
}

export interface GeneratedPropertyLot {
  propertySeed: string;
  seedInt: number;
  lotKind: PropertyLotKind;
  isPitcoInterior: boolean;
  isWalkinCommercial?: boolean;
  walkinLayout?: GeneratedWalkinCommercialLayout;
  districtId: UsDistrictId;
  season: Season;
  drivewaySide: DrivewaySide;
  pathStyle: PathStyle;
  /** Building siding & trim hex tints selected deterministically from seed. */
  buildingTintHex: string;
  trimTintHex: string;
  lotBounds: Rect2D;
  walkBounds: { x: [number, number]; z: [number, number] };
  streetRect: Rect2D;
  drivewayRect: Rect2D;
  buildingRects: Rect2D[];
  workPadRect: Rect2D;
  walkwayRects: Rect2D[];
  exclusionRects: Rect2D[];
  fenceSegments: LotFenceSegment[];
  entryObstacle: LotEntryObstacle;
  entrySwingRect: Rect2D;
  vanPose: { x: number; z: number; rotationY: number; rect: Rect2D };
  spawnPose: { x: number; z: number; yaw: number; pitch: number };
  gardenBeds: LotGardenBed[];
  props: LotPropInstance[];
  bins: LotClutterBinSpawn[];
  staticColliders: LotStaticCollider[];
}

export interface GenerateLotOptions {
  seed: string;
  lotKind: PropertyLotKind;
  isPitcoInterior?: boolean;
  isWalkinCommercial?: boolean;
  condenserPlacement?: WalkinCondenserPlacementPref;
  ladderType?: WalkinLadderTypePref;
  districtId?: UsDistrictId;
  season?: Season;
}

const WALKIN_BRAND_POOL = ['Kolpak Polar-Pak', 'Heatcraft Bohn', 'True Walk-In', 'Master-Bilt'] as const;
const DECOY_BRAND_POOL = ['Lennox Prodigy', 'Trane Odyssey', 'York Sunline', 'Carrier Weathermaker', 'Daikin Rebel'] as const;

const RESIDENTIAL_SIDING_PALETTE = ['#d8d4ca', '#c8cfd6', '#dfd5c3', '#c9d1c8', '#d6c7bc'];
const RESIDENTIAL_TRIM_PALETTE = ['#46505b', '#525962', '#5b4b3d', '#3e4c4a'];
const COMMERCIAL_WALL_PALETTE = ['#8d959e', '#9e9b93', '#7d8894', '#a3978a'];
const COMMERCIAL_TRIM_PALETTE = ['#303842', '#3d4045', '#2c3b47'];

/** Verified Pass-1 footprints matching `packages/catalog/src/propRegistry.ts`. */
const PROP_RADII: Record<LotPropInstance['propId'], number> = {
  fern_a: 0.30,
  fern_b: 0.26,
  fern_c: 0.33,
  shrub_desert: 0.39,
  shrub_lush: 0.48,
  tree_canopy: 1.05,
  stepping_stone_a: 0.29,
  stepping_stone_b: 0.28,
  landscape_brick: 0.18,
  wood_plank: 0.90,
  boulder_small: 0.32
};

function expandRect(r: Rect2D, pad: number, id = `${r.id}_pad`): Rect2D {
  return {
    id,
    minX: r.minX - pad,
    maxX: r.maxX + pad,
    minZ: r.minZ - pad,
    maxZ: r.maxZ + pad
  };
}

function rectsOverlap(a: Rect2D, b: Rect2D, eps = 0.005): boolean {
  return (
    a.maxX > b.minX + eps &&
    a.minX < b.maxX - eps &&
    a.maxZ > b.minZ + eps &&
    a.minZ < b.maxZ - eps
  );
}

function pointInRect(x: number, z: number, r: Rect2D, pad = 0): boolean {
  return (
    x >= r.minX - pad &&
    x <= r.maxX + pad &&
    z >= r.minZ - pad &&
    z <= r.maxZ + pad
  );
}

function isDesertDistrict(districtId: UsDistrictId): boolean {
  return districtId === 'desert_southwest';
}

function pickGardenPlants(
  districtId: UsDistrictId
): ReadonlyArray<'fern_a' | 'fern_b' | 'fern_c' | 'shrub_desert' | 'shrub_lush'> {
  if (isDesertDistrict(districtId)) {
    return ['shrub_desert'];
  }
  return ['fern_a', 'fern_b', 'fern_c'];
}

function buildGardenBedProps(
  bed: LotGardenBed,
  rng: () => number,
  districtId: UsDistrictId,
  startIdx: number
): { props: LotPropInstance[]; slotCount: number } {
  const out: LotPropInstance[] = [];
  const w = bed.rect.maxX - bed.rect.minX;
  const d = bed.rect.maxZ - bed.rect.minZ;
  const cx = (bed.rect.minX + bed.rect.maxX) * 0.5;
  const cz = (bed.rect.minZ + bed.rect.maxZ) * 0.5;
  let seq = startIdx;

  // Border edging (evenly spaced bricks or wood planks flush along bed perimeter)
  if (bed.borderStyle === 'plank') {
    if (w >= d) {
      out.push({
        id: `${bed.id}_pl_n`,
        propId: 'wood_plank',
        x: cx,
        y: -0.008,
        z: bed.rect.minZ,
        rotationY: 0,
        scale: Math.max(0.55, Math.min(1.25, w / 1.8)),
        layer: 'border'
      });
      out.push({
        id: `${bed.id}_pl_s`,
        propId: 'wood_plank',
        x: cx,
        y: -0.008,
        z: bed.rect.maxZ,
        rotationY: 0,
        scale: Math.max(0.55, Math.min(1.25, w / 1.8)),
        layer: 'border'
      });
    } else {
      out.push({
        id: `${bed.id}_pl_w`,
        propId: 'wood_plank',
        x: bed.rect.minX,
        y: -0.008,
        z: cz,
        rotationY: Math.PI / 2,
        scale: Math.max(0.55, Math.min(1.25, d / 1.8)),
        layer: 'border'
      });
      out.push({
        id: `${bed.id}_pl_e`,
        propId: 'wood_plank',
        x: bed.rect.maxX,
        y: -0.008,
        z: cz,
        rotationY: Math.PI / 2,
        scale: Math.max(0.55, Math.min(1.25, d / 1.8)),
        layer: 'border'
      });
    }
  } else {
    const pitch = 0.36;
    const nx = Math.max(2, Math.floor(w / pitch));
    for (let i = 0; i < nx; i++) {
      const bx = bed.rect.minX + (i + 0.5) * (w / nx);
      out.push({
        id: `${bed.id}_br_n_${i}`,
        propId: 'landscape_brick',
        x: bx,
        y: -0.015,
        z: bed.rect.minZ,
        rotationY: 0,
        scale: 1,
        layer: 'border'
      });
      out.push({
        id: `${bed.id}_br_s_${i}`,
        propId: 'landscape_brick',
        x: bx,
        y: -0.015,
        z: bed.rect.maxZ,
        rotationY: 0,
        scale: 1,
        layer: 'border'
      });
    }
    const nz = Math.max(1, Math.floor(d / pitch));
    for (let j = 0; j < nz; j++) {
      const bz = bed.rect.minZ + (j + 0.5) * (d / nz);
      out.push({
        id: `${bed.id}_br_w_${j}`,
        propId: 'landscape_brick',
        x: bed.rect.minX,
        y: -0.015,
        z: bz,
        rotationY: Math.PI / 2,
        scale: 1,
        layer: 'border'
      });
      out.push({
        id: `${bed.id}_br_e_${j}`,
        propId: 'landscape_brick',
        x: bed.rect.maxX,
        y: -0.015,
        z: bz,
        rotationY: Math.PI / 2,
        scale: 1,
        layer: 'border'
      });
    }
  }

  // Evenly spaced plant slots inside the bed (strictly inset by 0.28 m)
  const palette = pickGardenPlants(districtId);
  const innerW = Math.max(0.2, w - 0.52);
  const innerD = Math.max(0.2, d - 0.52);
  const pitch = isDesertDistrict(districtId) ? 0.85 : 0.68;
  const cols = Math.max(1, Math.floor(innerW / pitch) + 1);
  const rows = Math.max(1, Math.floor(innerD / pitch) + 1);

  let slotCount = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const px = cols === 1 ? cx : bed.rect.minX + 0.26 + (c / (cols - 1)) * innerW;
      const pz = rows === 1 ? cz : bed.rect.minZ + 0.26 + (r / (rows - 1)) * innerD;
      const propId = palette[Math.floor(rng() * palette.length)];
      out.push({
        id: `${bed.id}_plant_${seq++}`,
        propId,
        x: Number(px.toFixed(3)),
        y: -0.022,
        z: Number(pz.toFixed(3)),
        rotationY: Number((rng() * Math.PI * 2).toFixed(3)),
        scale: Number((0.9 + rng() * 0.22).toFixed(3)),
        layer: 'garden'
      });
      slotCount++;
    }
  }
  return { props: out, slotCount };
}

function buildSteppingStonePath(
  walkways: readonly Rect2D[],
  rng: () => number
): LotPropInstance[] {
  const stones: LotPropInstance[] = [];
  let idx = 0;
  const pitch = 0.72;
  for (const seg of walkways) {
    const w = seg.maxX - seg.minX;
    const d = seg.maxZ - seg.minZ;
    const horizontal = w > d;
    const len = horizontal ? w : d;
    const count = Math.max(1, Math.floor(len / pitch));
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      const x = horizontal ? seg.minX + t * w : (seg.minX + seg.maxX) * 0.5;
      const z = horizontal ? (seg.minZ + seg.maxZ) * 0.5 : seg.minZ + t * d;
      const propId = idx % 2 === 0 ? 'stepping_stone_a' : 'stepping_stone_b';
      const jitter = (rng() - 0.5) * 0.04;
      stones.push({
        id: `paver_${idx}`,
        propId,
        x: Number((x + (horizontal ? 0 : jitter)).toFixed(3)),
        y: -0.020,
        z: Number((z + (horizontal ? jitter : 0)).toFixed(3)),
        rotationY: Number(((horizontal ? 0 : Math.PI / 2) + (rng() - 0.5) * 0.16).toFixed(3)),
        scale: Number((0.94 + rng() * 0.12).toFixed(3)),
        layer: 'path'
      });
      idx++;
    }
  }
  return stones;
}

/**
 * Generates a complete, architecturally coherent, deterministic property lot.
 */
export function generatePropertyLot(opts: GenerateLotOptions): GeneratedPropertyLot {
  const propertySeed = normalizeSeedCode(opts.seed, opts.lotKind === 'commercial' ? 'COM' : 'RES');
  const seedInt = hashSeedString(propertySeed);
  const rng = createSeededRng(seedInt);
  const districtId: UsDistrictId = opts.districtId ?? 'southeast_piedmont';
  const season: Season = opts.season ?? 'summer';
  const isPitcoInterior = opts.lotKind === 'commercial' && Boolean(opts.isPitcoInterior);
  const isWalkinCommercial = opts.lotKind === 'commercial' && Boolean(opts.isWalkinCommercial);

  const drivewaySide: DrivewaySide = rng() < 0.5 ? 'left' : 'right';
  const pathStyle: PathStyle = rng() < 0.5 ? 'straight' : 'l_turn';

  const buildingTintHex =
    opts.lotKind === 'commercial'
      ? COMMERCIAL_WALL_PALETTE[Math.floor(rng() * COMMERCIAL_WALL_PALETTE.length)]
      : RESIDENTIAL_SIDING_PALETTE[Math.floor(rng() * RESIDENTIAL_SIDING_PALETTE.length)];
  const trimTintHex =
    opts.lotKind === 'commercial'
      ? COMMERCIAL_TRIM_PALETTE[Math.floor(rng() * COMMERCIAL_TRIM_PALETTE.length)]
      : RESIDENTIAL_TRIM_PALETTE[Math.floor(rng() * RESIDENTIAL_TRIM_PALETTE.length)];

  const lotBounds: Rect2D = { id: 'lot', minX: -6.8, maxX: 6.8, minZ: -0.58, maxZ: 12.2 };
  const streetRect: Rect2D = { id: 'street', minX: -7.5, maxX: 7.5, minZ: 11.2, maxZ: 13.0 };

  let drivewayRect: Rect2D;
  let buildingRects: Rect2D[];
  let workPadRect: Rect2D;
  let fenceSegments: LotFenceSegment[];
  let entryObstacle: LotEntryObstacle;
  let entrySwingRect: Rect2D;
  let walkwayRects: Rect2D[];
  let vanPose: GeneratedPropertyLot['vanPose'];
  let spawnPose: GeneratedPropertyLot['spawnPose'];
  let walkBounds: GeneratedPropertyLot['walkBounds'];
  const gardenBeds: LotGardenBed[] = [];

  if (opts.lotKind === 'residential') {
    const dir = drivewaySide === 'left' ? -1 : 1;
    // Garage projects along driveway side so driveway connects directly into garage
    const garageRect: Rect2D =
      drivewaySide === 'left'
        ? { id: 'garage_wing', minX: -6.4, maxX: -2.2, minZ: -0.58, maxZ: 4.65 }
        : { id: 'garage_wing', minX: 2.2, maxX: 6.4, minZ: -0.58, maxZ: 4.65 };

    drivewayRect =
      drivewaySide === 'left'
        ? { id: 'driveway', minX: -5.9, maxX: -2.15, minZ: 4.65, maxZ: 11.2 }
        : { id: 'driveway', minX: 2.15, maxX: 5.9, minZ: 4.65, maxZ: 11.2 };

    buildingRects = [
      { id: 'house_main', minX: -6.4, maxX: 6.4, minZ: -3.2, maxZ: -0.58 },
      garageRect
    ];

    workPadRect = { id: 'work_pad', minX: -1.05, maxX: 1.05, minZ: -0.55, maxZ: 1.15 };

    const gateWidth = 1.064;
    const gateOpening = 1.12;
    const gateCenterX = dir * (pathStyle === 'straight' ? 0.65 : 1.05);
    const gateLeftX = gateCenterX - gateOpening * 0.5;
    const gateRightX = gateCenterX + gateOpening * 0.5;
    const fenceZ = 4.65;
    const farSideX = -dir * 6.2;

    if (drivewaySide === 'left') {
      fenceSegments = [
        { id: 'fence_gate_l', startX: -2.2, startZ: fenceZ, endX: gateLeftX, endZ: fenceZ, height: 1.85 },
        { id: 'fence_gate_r', startX: gateRightX, startZ: fenceZ, endX: farSideX, endZ: fenceZ, height: 1.85 },
        { id: 'fence_side_far', startX: farSideX, startZ: -0.58, endX: farSideX, endZ: 10.8, height: 1.85 }
      ];
    } else {
      fenceSegments = [
        { id: 'fence_gate_l', startX: farSideX, startZ: fenceZ, endX: gateLeftX, endZ: fenceZ, height: 1.85 },
        { id: 'fence_gate_r', startX: gateRightX, startZ: fenceZ, endX: 2.2, endZ: fenceZ, height: 1.85 },
        { id: 'fence_side_far', startX: farSideX, startZ: -0.58, endX: farSideX, endZ: 10.8, height: 1.85 }
      ];
    }

    entryObstacle = {
      kind: 'yard_gate',
      x: gateLeftX + 0.028,
      z: fenceZ,
      rotationY: 0,
      width: gateWidth,
      openingCenterX: gateCenterX
    };
    entrySwingRect = {
      id: 'entry_swing',
      minX: gateLeftX - 0.15,
      maxX: gateRightX + 0.15,
      minZ: fenceZ - 1.25,
      maxZ: fenceZ + 1.15
    };

    // Walkable corridor connecting van passenger door -> gate -> work pad
    const vanX = dir * 4.0;
    const vanZ = 8.15;
    const vanRect: Rect2D = {
      id: 'service_van',
      minX: vanX - 1.15,
      maxX: vanX + 1.15,
      minZ: vanZ - 2.68,
      maxZ: vanZ + 2.68
    };
    vanPose = { x: vanX, z: vanZ, rotationY: Math.PI, rect: vanRect };

    const approachMinX = Math.min(dir * 2.15, gateCenterX - 0.56);
    const approachMaxX = Math.max(dir * 2.15, gateCenterX + 0.56);
    walkwayRects = [
      // Outer connector from driveway side to gate threshold
      { id: 'walk_outer_z', minX: approachMinX, maxX: approachMaxX, minZ: 4.5, maxZ: 7.4 },
      { id: 'walk_drive_link', minX: Math.min(approachMinX, vanX - dir * 1.15), maxX: Math.max(approachMaxX, vanX - dir * 1.15), minZ: 6.2, maxZ: 7.4 }
    ];
    if (pathStyle === 'straight') {
      walkwayRects.push({
        id: 'walk_inner_straight',
        minX: gateCenterX - 0.56,
        maxX: gateCenterX + 0.56,
        minZ: 1.05,
        maxZ: 4.65
      });
    } else {
      walkwayRects.push(
        { id: 'walk_inner_a', minX: gateCenterX - 0.56, maxX: gateCenterX + 0.56, minZ: 2.35, maxZ: 4.65 },
        {
          id: 'walk_inner_b',
          minX: Math.min(gateCenterX - 0.56, -0.56),
          maxX: Math.max(gateCenterX + 0.56, 0.56),
          minZ: 2.0,
          maxZ: 3.1
        },
        { id: 'walk_inner_c', minX: -0.56, maxX: 0.56, minZ: 1.05, maxZ: 2.35 }
      );
    }

    // Spawn beside the van cargo door in driveway facing the gate
    const spawnX = vanX - dir * 1.65;
    const spawnZ = 7.45;
    const targetDx = gateCenterX - spawnX;
    const targetDz = fenceZ - spawnZ;
    spawnPose = {
      x: Number(spawnX.toFixed(2)),
      z: Number(spawnZ.toFixed(2)),
      yaw: Number(Math.atan2(-targetDx, -targetDz).toFixed(3)),
      pitch: -0.06
    };

    walkBounds = {
      x: drivewaySide === 'left' ? [-6.0, 5.85] : [-5.85, 6.0],
      z: [0.22, 10.9]
    };

    // Neatly spaced residential garden beds (strictly outside path, gate swing & work pad)
    const farDir = -dir;
    const bedSideXMin = farDir > 0 ? 2.15 : -4.95;
    const bedSideXMax = farDir > 0 ? 4.95 : -2.15;
    const frontBedStyle: 'brick' | 'plank' = rng() < 0.5 ? 'brick' : 'plank';
    gardenBeds.push({
      id: 'bed_foundation',
      rect: { id: 'bed_foundation', minX: bedSideXMin, maxX: bedSideXMax, minZ: -0.32, maxZ: 0.88 },
      borderStyle: frontBedStyle,
      slotCount: 0
    });
    const walkBedXMin = farDir > 0 ? 2.15 : -4.65;
    const walkBedXMax = farDir > 0 ? 4.65 : -2.15;
    gardenBeds.push({
      id: 'bed_front_curb',
      rect: { id: 'bed_front_curb', minX: walkBedXMin, maxX: walkBedXMax, minZ: 5.55, maxZ: 6.75 },
      borderStyle: frontBedStyle === 'brick' ? 'plank' : 'brick',
      slotCount: 0
    });
  } else {
    // ── Commercial / Industrial Lot (Pitco SG14 back alley OR Commercial Carrier AC corral) ──
    const doorZ = isPitcoInterior ? 2.65 : 4.65;
    const dir = drivewaySide === 'left' ? -1 : 1;
    const doorCenterX = isPitcoInterior ? -0.15 : dir * 0.55;
    const doorOpening = 1.06;
    const doorLeftX = doorCenterX - doorOpening * 0.5;
    const doorRightX = doorCenterX + doorOpening * 0.5;
    const accessCode = deriveAccessCode(propertySeed);

    // Leave a clean side landscape apron opposite the van so commercial planters never overlap the driveway!
    drivewayRect =
      drivewaySide === 'left'
        ? { id: 'driveway', minX: -5.8, maxX: 2.35, minZ: doorZ + 0.15, maxZ: 11.2 }
        : { id: 'driveway', minX: -2.35, maxX: 5.8, minZ: doorZ + 0.15, maxZ: 11.2 };
    buildingRects = isPitcoInterior
      ? [
          { id: 'kitchen_west', minX: -6.2, maxX: -2.02, minZ: -1.4, maxZ: doorZ },
          { id: 'kitchen_east', minX: 2.02, maxX: 6.2, minZ: -1.4, maxZ: doorZ },
          { id: 'kitchen_north', minX: -6.2, maxX: 6.2, minZ: -3.2, maxZ: -1.15 }
        ]
      : [
          { id: 'comm_main', minX: -6.4, maxX: 6.4, minZ: -3.2, maxZ: -0.58 },
          drivewaySide === 'left'
            ? { id: 'comm_wing', minX: -6.4, maxX: -2.35, minZ: -0.58, maxZ: doorZ }
            : { id: 'comm_wing', minX: 2.35, maxX: 6.4, minZ: -0.58, maxZ: doorZ }
        ];

    workPadRect = isPitcoInterior
      ? { id: 'work_pad', minX: -1.05, maxX: 1.55, minZ: -1.0, maxZ: 1.25 }
      : { id: 'work_pad', minX: -1.05, maxX: 1.05, minZ: -0.55, maxZ: 1.15 };

    // Commercial back security wall / alley enclosure flush around the keypad door
    fenceSegments = isPitcoInterior
      ? [
          { id: 'alley_wall_l', startX: -6.2, startZ: doorZ, endX: doorLeftX, endZ: doorZ, height: 2.8 },
          { id: 'alley_wall_r', startX: doorRightX, startZ: doorZ, endX: 6.2, endZ: doorZ, height: 2.8 },
          { id: 'alley_side_l', startX: -6.2, startZ: doorZ, endX: -6.2, endZ: 11.2, height: 2.1 },
          { id: 'alley_side_r', startX: 6.2, startZ: doorZ, endX: 6.2, endZ: 11.2, height: 2.1 }
        ]
      : [
          { id: 'corral_l', startX: -6.2, startZ: doorZ, endX: doorLeftX, endZ: doorZ, height: 2.2 },
          { id: 'corral_r', startX: doorRightX, startZ: doorZ, endX: 6.2, endZ: doorZ, height: 2.2 },
          { id: 'corral_side_l', startX: -6.2, startZ: -0.58, endX: -6.2, endZ: 11.2, height: 2.0 },
          { id: 'corral_side_r', startX: 6.2, startZ: -0.58, endX: 6.2, endZ: 11.2, height: 2.0 }
        ];

    entryObstacle = {
      kind: 'commercial_door_keypad',
      x: doorLeftX + 0.03,
      z: doorZ,
      rotationY: 0,
      width: 1.0,
      openingCenterX: doorCenterX,
      accessCode
    };
    entrySwingRect = {
      id: 'entry_swing',
      minX: doorLeftX - 0.15,
      maxX: doorRightX + 0.35,
      minZ: doorZ - 1.25,
      maxZ: doorZ + 1.25
    };

    const vanX = dir * 3.15;
    const vanZ = 8.05;
    const vanRect: Rect2D = {
      id: 'service_van',
      minX: vanX - 1.15,
      maxX: vanX + 1.15,
      minZ: vanZ - 2.68,
      maxZ: vanZ + 2.68
    };
    vanPose = { x: vanX, z: vanZ, rotationY: Math.PI, rect: vanRect };

    walkwayRects = [
      { id: 'walk_alley_entry', minX: doorCenterX - 0.72, maxX: doorCenterX + 0.72, minZ: doorZ - 0.2, maxZ: 6.85 },
      {
        id: 'walk_van_to_entry',
        minX: Math.min(doorCenterX - 0.65, vanX - dir * 1.1),
        maxX: Math.max(doorCenterX + 0.65, vanX - dir * 1.1),
        minZ: 5.85,
        maxZ: 7.2
      }
    ];
    if (!isPitcoInterior) {
      walkwayRects.push({
        id: 'walk_corral_to_pad',
        minX: Math.min(doorCenterX - 0.56, -0.56),
        maxX: Math.max(doorCenterX + 0.56, 0.56),
        minZ: 1.05,
        maxZ: doorZ
      });
    }

    const spawnX = vanX - dir * 1.75;
    const spawnZ = 7.15;
    const dx = doorCenterX - spawnX;
    const dz = doorZ - spawnZ;
    spawnPose = {
      x: Number(spawnX.toFixed(2)),
      z: Number(spawnZ.toFixed(2)),
      yaw: Number(Math.atan2(-dx, -dz).toFixed(3)),
      pitch: -0.05
    };

    walkBounds = {
      x: isPitcoInterior ? [-5.75, 5.75] : [-5.75, 5.75],
      z: [0.24, 10.9]
    };

    // Commercial side planter beds tucked neatly along alley edges (clear of ladder drop zone & doorway)
    const planterX = -dir * 4.35;
    gardenBeds.push({
      id: 'comm_planter_a',
      rect: {
        id: 'comm_planter_a',
        minX: planterX - 1.05,
        maxX: planterX + 1.05,
        minZ: doorZ + (isWalkinCommercial ? 2.65 : 0.55),
        maxZ: doorZ + (isWalkinCommercial ? 3.75 : 1.65)
      },
      borderStyle: 'brick',
      slotCount: 0
    });
  }

  // Reserve a clean ladder drop-zone rect on Walk-In commercial lots before Layer 2/3 placement
  const ladderClearRect: Rect2D | null = isWalkinCommercial
    ? (() => {
        const dir = drivewaySide === 'left' ? -1 : 1;
        const lx = -dir * 2.85;
        return {
          id: 'ex_ladder_zone',
          minX: lx - 0.85,
          maxX: lx + 0.85,
          minZ: entryObstacle.z,
          maxZ: entryObstacle.z + 1.65
        };
      })()
    : null;

  // ── Layer 2: Strict Exclusion Masks & Slotted Landscaping ───────────────────
  const exclusionRects: Rect2D[] = [
    expandRect(drivewayRect, 0.28, 'ex_driveway'),
    expandRect(vanPose.rect, 0.45, 'ex_van'),
    expandRect(workPadRect, 0.35, 'ex_workpad'),
    expandRect(entrySwingRect, 0.12, 'ex_entry'),
    ...(ladderClearRect ? [ladderClearRect] : []),
    ...walkwayRects.map((w, i) => expandRect(w, 0.22, `ex_walk_${i}`)),
    ...buildingRects.map((b, i) => expandRect(b, 0.20, `ex_bldg_${i}`))
  ];

  // For residential, expand driveway exclusion only where it isn't meant to border garden beds cleanly
  const props: LotPropInstance[] = [];
  for (const bed of gardenBeds) {
    // Only keep garden beds that don't collide with work pad, entry swing, van, or ladder zone
    const conflicts = [
      workPadRect,
      entrySwingRect,
      vanPose.rect,
      ...(ladderClearRect ? [ladderClearRect] : [])
    ].some((r) => rectsOverlap(bed.rect, r));
    if (conflicts) continue;
    const built = buildGardenBedProps(bed, rng, districtId, props.length);
    bed.slotCount = built.slotCount;
    props.push(...built.props);
  }

  // Alternating stepping stones on residential walkway
  if (opts.lotKind === 'residential') {
    props.push(...buildSteppingStonePath(walkwayRects, rng));
  }

  // ── Layer 3: Seeded 2D Value Noise Scatter ──────────────────────────────────
  const occupiedCircles: Array<{ x: number; z: number; r: number }> = [];
  for (const p of props) {
    if (p.layer === 'garden') {
      occupiedCircles.push({ x: p.x, z: p.z, r: PROP_RADII[p.propId] });
    }
  }

  const desert = isDesertDistrict(districtId);
  const shrubProp: 'shrub_desert' | 'shrub_lush' = desert ? 'shrub_desert' : 'shrub_lush';
  const candidatePoints: Array<{ x: number; z: number }> = [];
  for (let gx = lotBounds.minX + 1.25; gx <= lotBounds.maxX - 1.25; gx += 1.25) {
    for (let gz = lotBounds.minZ + 1.1; gz <= lotBounds.maxZ - 1.25; gz += 1.25) {
      const jx = gx + (rng() - 0.5) * 0.55;
      const jz = gz + (rng() - 0.5) * 0.55;
      candidatePoints.push({ x: jx, z: jz });
    }
  }

  let scatterCount = 0;
  const maxScatter = opts.lotKind === 'commercial' ? 8 : 16;
  for (const pt of candidatePoints) {
    if (scatterCount >= maxScatter) break;
    // Strict exclusion against driveway, van, walkway, entry swing, work pad, buildings & garden beds
    if (exclusionRects.some((r) => pointInRect(pt.x, pt.z, r, 0.0))) continue;
    if (gardenBeds.some((b) => pointInRect(pt.x, pt.z, b.rect, 0.35))) continue;

    // Never drop foliage inside Pitco interior kitchen OR Walk-In commercial restaurant building
    if ((isPitcoInterior || isWalkinCommercial) && pt.z < entryObstacle.z + 0.35) continue;

    const n = valueNoise2D(pt.x * 0.38, pt.z * 0.38, seedInt);
    if (n < 0.48) continue;

    let chosen: LotPropInstance['propId'] | null = null;
    const isOuterPerimeter =
      Math.abs(pt.x) > 4.65 || pt.z > 8.6 || (opts.lotKind === 'residential' && pt.z < 3.6 && Math.abs(pt.x) > 2.8);

    if (n > 0.78 && isOuterPerimeter && opts.lotKind === 'residential') {
      chosen = 'tree_canopy';
    } else if (n > 0.62) {
      chosen = shrubProp;
    } else if (n > 0.50 && rng() < 0.55) {
      chosen = 'boulder_small';
    }
    if (!chosen) continue;

    const radius = PROP_RADII[chosen];
    // Respect full prop footprint clearance against every exclusion zone (trees need extra wall clearance)
    const zonePad = chosen === 'tree_canopy' ? 0.65 : radius * 0.72;
    if (exclusionRects.some((r) => pointInRect(pt.x, pt.z, r, zonePad))) continue;
    if (occupiedCircles.some((c) => Math.hypot(pt.x - c.x, pt.z - c.z) < c.r + radius + 0.18)) continue;

    occupiedCircles.push({ x: pt.x, z: pt.z, r: radius });
    props.push({
      id: `scat_${scatterCount++}`,
      propId: chosen,
      x: Number(pt.x.toFixed(3)),
      y: chosen === 'boulder_small' ? -0.022 : -0.026,
      z: Number(pt.z.toFixed(3)),
      rotationY: Number((rng() * Math.PI * 2).toFixed(3)),
      scale: Number((chosen === 'tree_canopy' ? 0.88 + rng() * 0.24 : 0.82 + rng() * 0.34).toFixed(3)),
      layer: 'scatter'
    });
  }

  // ── Playful Physics Clutter Bins (3–6 placed near gate/door approach) ───────
  const binCount = 3 + Math.floor(rng() * 4); // 3..6
  const bins: LotClutterBinSpawn[] = [];
  const entryZ = entryObstacle.z;
  const entryX = entryObstacle.openingCenterX;
  for (let i = 0; i < binCount; i++) {
    const isRollCart = i % 2 === 1;
    const propId = isRollCart ? 'clutter_bin_b' : 'clutter_bin_a';
    const halfW = isRollCart ? 0.265 : 0.31;
    const halfH = isRollCart ? 0.4615 : 0.193;
    const halfD = isRollCart ? 0.2935 : 0.21;

    // Scatter organically along the approach side of the gate/service door
    let bx = entryX + (i - (binCount - 1) * 0.5) * 0.68 + (rng() - 0.5) * 0.16;
    let bz = entryZ + 0.72 + (i % 3) * 0.48 + (rng() - 0.5) * 0.14;

    // Keep bins outside van & work pad & non-overlapping with previously spawned bins
    if (pointInRect(bx, bz, vanPose.rect, 0.55)) {
      bx = entryX + (bx > vanPose.x ? 1 : -1) * 0.85;
    }
    bx = Math.max(walkBounds.x[0] + 0.65, Math.min(walkBounds.x[1] - 0.65, bx));
    bz = Math.max(entryZ + 0.55, Math.min(9.5, bz));

    for (let attempt = 0; attempt < 12; attempt++) {
      const collidesBin = bins.some(
        (other) => Math.hypot(bx - other.x, bz - other.z) < halfW + other.halfW + 0.14
      );
      const hitsBed = gardenBeds.some((b) => pointInRect(bx, bz, b.rect, 0.38));
      const hitsLadder = ladderClearRect ? pointInRect(bx, bz, ladderClearRect, 0.15) : false;
      const hitsSpawn = Math.hypot(bx - spawnPose.x, bz - spawnPose.z) < 1.15;
      if (!collidesBin && !pointInRect(bx, bz, vanPose.rect, 0.5) && !hitsBed && !hitsLadder && !hitsSpawn) break;
      const sideSign = attempt % 2 === 0 ? 1 : -1;
      bx = Math.max(
        walkBounds.x[0] + 0.65,
        Math.min(walkBounds.x[1] - 0.65, entryX + sideSign * (0.55 + (attempt % 4) * 0.42))
      );
      bz = Math.max(entryZ + 0.55, Math.min(9.5, entryZ + 0.85 + Math.floor(attempt / 2) * 0.48));
    }

    bins.push({
      id: `bin_${i}`,
      propId,
      x: Number(bx.toFixed(3)),
      y: halfH,
      z: Number(bz.toFixed(3)),
      rotationY: Number(((rng() - 0.5) * 1.4).toFixed(3)),
      massKg: isRollCart ? 22 : 14,
      restitution: isRollCart ? 0.38 : 0.44,
      halfW,
      halfH,
      halfD
    });
  }

  // ── Static Colliders for Walk Mode & Bin Physics ────────────────────────────
  const staticColliders: LotStaticCollider[] = [
    ...buildingRects.map((b) => ({
      id: b.id,
      minX: b.minX,
      maxX: b.maxX,
      minZ: b.minZ,
      maxZ: b.maxZ,
      height: 2.8
    })),
    {
      id: 'service_van',
      minX: vanPose.rect.minX,
      maxX: vanPose.rect.maxX,
      minZ: vanPose.rect.minZ,
      maxZ: vanPose.rect.maxZ,
      height: 2.2
    },
    ...fenceSegments.map((seg) => {
      const pad = 0.08;
      return {
        id: seg.id,
        minX: Math.min(seg.startX, seg.endX) - pad,
        maxX: Math.max(seg.startX, seg.endX) + pad,
        minZ: Math.min(seg.startZ, seg.endZ) - pad,
        maxZ: Math.max(seg.startZ, seg.endZ) + pad,
        height: seg.height
      };
    })
  ];

  // ── Walk-In Cooler Restaurant Back-of-House & Rooftop Layout ───────────────
  let walkinLayout: GeneratedWalkinCommercialLayout | undefined;
  if (isWalkinCommercial) {
    const roofY = 3.25;
    const condenserPlacement: WalkinCondenserPlacement =
      opts.condenserPlacement === 'rooftop' || opts.condenserPlacement === 'top_mount'
        ? opts.condenserPlacement
        : rng() < 0.65
          ? 'rooftop'
          : 'top_mount';
    const ladderType: WalkinLadderType =
      opts.ladderType === 'fixed_roof_ladder' || opts.ladderType === 'van_extension_ladder'
        ? opts.ladderType
        : rng() < 0.5
          ? 'fixed_roof_ladder'
          : 'van_extension_ladder';

    const targetBrandName = WALKIN_BRAND_POOL[Math.floor(rng() * WALKIN_BRAND_POOL.length)];
    const targetUnitIdTag = `WIC-${String(100 + Math.floor(rng() * 899))}`;
    const tagWeathered = rng() < 0.4;

    const buildingInteriorRect: Rect2D = {
      id: 'walkin_kitchen_room',
      minX: -4.8,
      maxX: 4.8,
      minZ: -3.0,
      maxZ: entryObstacle.z
    };
    const boxCenterX = rng() < 0.5 ? -0.35 : 0.35;
    const walkinBoxRect: Rect2D = {
      id: 'walkin_box',
      minX: Number((boxCenterX - 1.53).toFixed(3)),
      maxX: Number((boxCenterX + 1.53).toFixed(3)),
      minZ: -1.45,
      maxZ: 1.09
    };
    const roofRect: Rect2D = {
      id: 'restaurant_roof',
      minX: -5.2,
      maxX: 5.2,
      minZ: -3.3,
      maxZ: entryObstacle.z + 0.15
    };

    // Alley wall ladder spot clear of keypad door & parked van
    const dir = drivewaySide === 'left' ? -1 : 1;
    const ladderX = -dir * 2.85;
    const ladderSpot = {
      x: Number(ladderX.toFixed(2)),
      z: Number((entryObstacle.z + 0.22).toFixed(2)),
      rotationY: 0,
      wallSide: 'south' as const
    };
    const lineSetPenetration = {
      x: Number((boxCenterX + 0.42).toFixed(2)),
      z: -0.22
    };

    const roofUnits: RooftopUnitPlacement[] = [];
    if (condenserPlacement === 'top_mount') {
      roofUnits.push({
        id: 'target_walkin_cond',
        assetId: 'walkin_condenser',
        isTarget: true,
        brandName: targetBrandName,
        unitIdTag: targetUnitIdTag,
        label: `${targetBrandName} (${targetUnitIdTag}) — Top-Mount Condenser`,
        x: boxCenterX,
        y: 2.5,
        z: -0.25,
        rotationY: 0,
        halfW: 0.58,
        halfD: 0.46
      });
    } else {
      // Target condensing unit aligned close above walk-in box footprint & line-set penetration
      const targetX = Number((boxCenterX + (rng() - 0.5) * 0.45).toFixed(2));
      const targetZ = Number((-0.25 + (rng() - 0.5) * 0.45).toFixed(2));
      roofUnits.push({
        id: 'target_walkin_cond',
        assetId: 'walkin_condenser',
        isTarget: true,
        brandName: targetBrandName,
        unitIdTag: targetUnitIdTag,
        label: `${targetBrandName} (${targetUnitIdTag}) — Cooler Condenser`,
        x: targetX,
        y: roofY,
        z: targetZ,
        rotationY: 0,
        halfW: 0.62,
        halfD: 0.50
      });

      // Spawn 2–4 decoy rooftop units (total 3–5 rooftop units) clearly separated from target & ladder
      const decoyCount = 2 + Math.floor(rng() * 3); // 2..4 decoys => 3..5 total
      const decoyPool: Array<'decoy_rtu' | 'decoy_condenser_a' | 'decoy_condenser_b'> = [
        'decoy_rtu',
        'decoy_condenser_a',
        'decoy_condenser_b',
        'decoy_condenser_a'
      ];
      const decoySlots: Array<{ x: number; z: number; rot: number }> = [
        { x: -3.25, z: -1.4, rot: 0 },
        { x: 3.15, z: -1.3, rot: Math.PI },
        { x: 2.95, z: 1.4, rot: -Math.PI / 2 },
        { x: -3.35, z: 1.35, rot: Math.PI / 2 }
      ];
      const usedBrands = new Set<string>([targetBrandName]);
      for (let i = 0; i < decoyCount; i++) {
        const assetId = decoyPool[i % decoyPool.length];
        const slot = decoySlots[i];
        const candidates = DECOY_BRAND_POOL.filter((b) => !usedBrands.has(b));
        const brand = candidates[Math.floor(rng() * candidates.length)] ?? DECOY_BRAND_POOL[i % DECOY_BRAND_POOL.length];
        usedBrands.add(brand);
        const tag = assetId === 'decoy_rtu' ? `RTU-${i + 1}` : `AC-${i + 1}`;
        const amps = (7.4 + rng() * 6.5).toFixed(1);
        const specLine =
          assetId === 'decoy_rtu'
            ? `208/230V Dining RTU • ${amps}A steady • unaffected by cooler controls`
            : `Healthy Comfort AC • 118/315 psig • ${amps}A steady • wrong unit`;
        roofUnits.push({
          id: `decoy_unit_${i + 1}`,
          assetId,
          isTarget: false,
          brandName: brand,
          unitIdTag: tag,
          label: `${brand} (${tag})`,
          x: slot.x,
          y: roofY,
          z: slot.z,
          rotationY: slot.rot,
          halfW: assetId === 'decoy_rtu' ? 0.95 : 0.62,
          halfD: assetId === 'decoy_rtu' ? 0.72 : 0.56,
          decoySummary: specLine
        });
      }
    }

    const exhaustCount = 2 + Math.floor(rng() * 3); // 2..4 instanced roof exhaust curbs
    const exhaustCandidates = [
      { x: -1.85, z: -2.45 },
      { x: 1.75, z: -2.45 },
      { x: 0.95, z: 2.0 },
      { x: -1.35, z: 2.0 }
    ];
    const roofExhaustCurbs = exhaustCandidates.slice(0, exhaustCount).map((pos, idx) => ({
      id: `exhaust_curb_${idx}`,
      x: pos.x,
      z: pos.z,
      rotationY: 0
    }));

    walkinLayout = {
      condenserPlacement,
      ladderType,
      roofY,
      buildingInteriorRect,
      walkinBoxRect,
      roofRect,
      ladderSpot,
      lineSetPenetration,
      targetBrandName,
      targetUnitIdTag,
      tagWeathered,
      roofUnits,
      roofExhaustCurbs
    };
  }

  return {
    propertySeed,
    seedInt,
    lotKind: opts.lotKind,
    isPitcoInterior,
    isWalkinCommercial,
    walkinLayout,
    districtId,
    season,
    drivewaySide,
    pathStyle,
    buildingTintHex,
    trimTintHex,
    lotBounds,
    walkBounds,
    streetRect,
    drivewayRect,
    buildingRects,
    workPadRect,
    walkwayRects,
    exclusionRects,
    fenceSegments,
    entryObstacle,
    entrySwingRect,
    vanPose,
    spawnPose,
    gardenBeds,
    props,
    bins,
    staticColliders
  };
}

/**
 * Architectural & clearance invariant checker used in unit tests and QA diagnostics.
 * Returns an empty array when every exclusion rule holds.
 */
export function validateGeneratedLot(lot: GeneratedPropertyLot): string[] {
  const errors: string[] = [];

  if (lot.bins.length < 3 || lot.bins.length > 6) {
    errors.push(`Expected 3..6 clutter bins, got ${lot.bins.length}`);
  }
  if (lot.lotKind === 'commercial') {
    if (!lot.entryObstacle.accessCode || !/^\d{4}$/.test(lot.entryObstacle.accessCode)) {
      errors.push(`Commercial lot missing valid 4-digit accessCode: ${lot.entryObstacle.accessCode}`);
    }
    if (lot.entryObstacle.kind !== 'commercial_door_keypad') {
      errors.push(`Commercial lot must use commercial_door_keypad obstacle`);
    }
  } else if (lot.entryObstacle.kind !== 'yard_gate') {
    errors.push(`Residential lot must use yard_gate obstacle`);
  }

  // No scatter or garden plant prop may overlap driveway, van, walkway, entry swing, or work pad
  const hardExclusions: Rect2D[] = [
    lot.drivewayRect,
    lot.vanPose.rect,
    lot.workPadRect,
    lot.entrySwingRect,
    ...lot.walkwayRects
  ];
  for (const prop of lot.props) {
    if (prop.layer === 'path') continue;
    const r = prop.layer === 'border' ? 0.02 : PROP_RADII[prop.propId] * 0.65;
    for (const ex of hardExclusions) {
      if (pointInRect(prop.x, prop.z, ex, r)) {
        errors.push(`Prop ${prop.id} (${prop.propId}) overlaps ${ex.id}`);
      }
    }
  }

  // Spawn pose must be outside the service van collider
  if (pointInRect(lot.spawnPose.x, lot.spawnPose.z, lot.vanPose.rect, 0.25)) {
    errors.push(`Player spawnPose overlaps service_van rect`);
  }

  // Walk-In Cooler commercial restaurant & rooftop invariants
  if (lot.walkinLayout) {
    const wl = lot.walkinLayout;
    const target = wl.roofUnits.find((u) => u.isTarget);
    if (!target) {
      errors.push('Walk-In commercial lot missing target condenser unit');
    } else if (wl.condenserPlacement === 'rooftop') {
      if (wl.roofUnits.length < 3 || wl.roofUnits.length > 5) {
        errors.push(`Expected 3..5 rooftop units, got ${wl.roofUnits.length}`);
      }
      const boxCx = (wl.walkinBoxRect.minX + wl.walkinBoxRect.maxX) * 0.5;
      const boxCz = (wl.walkinBoxRect.minZ + wl.walkinBoxRect.maxZ) * 0.5;
      const dist = Math.hypot(target.x - boxCx, target.z - boxCz);
      if (dist > 1.2) {
        errors.push(`Target rooftop condenser too far from walk-in box center (${dist.toFixed(2)}m > 1.2m)`);
      }
      for (let i = 0; i < wl.roofUnits.length; i++) {
        for (let j = i + 1; j < wl.roofUnits.length; j++) {
          const a = wl.roofUnits[i];
          const b = wl.roofUnits[j];
          const ox = Math.abs(a.x - b.x) < a.halfW + b.halfW - 0.05;
          const oz = Math.abs(a.z - b.z) < a.halfD + b.halfD - 0.05;
          if (ox && oz) {
            errors.push(`Rooftop units overlap: ${a.id} and ${b.id}`);
          }
        }
      }
    }
    if (pointInRect(wl.ladderSpot.x, wl.ladderSpot.z, lot.vanPose.rect, 0.25)) {
      errors.push('Walk-in ladder spot overlaps service van');
    }
    for (const p of lot.props) {
      if (pointInRect(p.x, p.z, wl.buildingInteriorRect, -0.05)) {
        errors.push(`Prop ${p.id} (${p.propId}) spawned inside walk-in building interior`);
      }
    }
    for (const b of lot.gardenBeds) {
      if (pointInRect(wl.ladderSpot.x, wl.ladderSpot.z, b.rect, 0.75)) {
        errors.push(`Garden bed ${b.id} overlaps walk-in ladder spot`);
      }
    }
    for (const bin of lot.bins) {
      if (lot.gardenBeds.some((b) => pointInRect(bin.x, bin.z, b.rect, 0.25))) {
        errors.push(`Clutter bin ${bin.id} overlaps a garden bed`);
      }
    }
  }

  return errors;
}
