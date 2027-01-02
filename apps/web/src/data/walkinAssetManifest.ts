/**
 * FieldCraft 3D — Walk-In Cooler, Remote Condensing Unit & Rooftop Kit Asset Manifest
 * ===================================================================================
 * Authoritative runtime contract for all 20 Blender-authored `.glb` assets shipped in
 * `v0.16.0` Pass 1 under:
 *   - `apps/web/public/models/walkin/`  (13 assets)
 *   - `apps/web/public/models/rooftop/` (7 assets)
 *
 * Every footprint, triangle count, child node, material hook, and `SOCK_*` glTF Y-up
 * coordinate is measured directly from the exported `.glb` binaries so Pass 2 (physics
 * & sim) and Pass 3 (scenes & UI) plug in without guessing dimensions.
 */

export type WalkinAssetCategory =
  | 'enclosure'
  | 'evaporator'
  | 'condenser'
  | 'indoor_part'
  | 'outdoor_part'
  | 'ladder'
  | 'rooftop_decoy'
  | 'rooftop_prop';

export type WalkinAssetPivot = 'bottom_center' | 'hinge_x0';

export type WalkinAssetId =
  | 'walkin_box'
  | 'walkin_evap'
  | 'evap_fan_motor'
  | 'txv_valve'
  | 'solenoid_valve'
  | 'room_thermostat'
  | 'defrost_timer'
  | 'walkin_condenser'
  | 'walkin_compressor'
  | 'condenser_fan_motor'
  | 'walkin_contactor'
  | 'walkin_start_kit'
  | 'dual_pressure_control'
  | 'ext_ladder_stowed'
  | 'ext_ladder_deployed'
  | 'fixed_roof_ladder'
  | 'decoy_rtu'
  | 'decoy_condenser_a'
  | 'decoy_condenser_b'
  | 'roof_curb_exhaust';

export type Vec3 = readonly [number, number, number];

export interface WalkinAssetFootprint {
  /** World-space width along X in meters (glTF Y-up). */
  width: number;
  /** World-space depth along Z in meters (glTF Y-up). */
  depth: number;
  /** World-space height along Y in meters (glTF Y-up). */
  height: number;
}

export interface WalkinAssetDef {
  id: WalkinAssetId;
  label: string;
  glbPath: `/models/walkin/${string}.glb` | `/models/rooftop/${string}.glb`;
  category: WalkinAssetCategory;
  /** Exact verified glTF Y-up bounding dimensions (meters). */
  footprint: WalkinAssetFootprint;
  pivot: WalkinAssetPivot;
  /** True when the asset is intended for `THREE.InstancedMesh` batching. */
  instanced: boolean;
  /** Verified triangle count after triangulation. */
  tris: number;
  /** Hard per-asset triangle ceiling enforced by automated tests. */
  maxTris: number;
  /** Named interactive, hinged, removable, or toggleable child mesh nodes. */
  interactiveNodes: readonly string[];
  /** Named materials supporting runtime swap/tint hooks (badge, coil, sight glass, frost, ID tag). */
  materialHooks: readonly string[];
  /** Exact glTF Y-up anchor coordinates keyed by `SOCK_*` empty name inside the `.glb`. */
  sockets: Readonly<Record<string, Vec3>>;
}

export const WALKIN_ROOFTOP_ASSETS: readonly WalkinAssetDef[] = [
  // ── Walk-In Cooler Enclosure & Ceiling Evaporator ───────────────────────────
  {
    id: 'walkin_box',
    label: 'Commercial Cam-Lock Walk-In Cooler Box',
    glbPath: '/models/walkin/walkin_box.glb',
    category: 'enclosure',
    footprint: { width: 3.064, depth: 2.5365, height: 2.5 },
    pivot: 'bottom_center',
    instanced: false,
    tris: 1216,
    maxTris: 2500,
    interactiveNodes: [
      'WALKIN_BOX_SHELL',
      'WALKIN_DOOR',
      'SAFETY_RELEASE_ROD',
      'STRIP_CURTAIN',
      'CEILING_LIGHT'
    ],
    materialHooks: ['Mat_VinylCurtain', 'Mat_SafetyGlow', 'Mat_VaporGlobe', 'Mat_ThermDisplay'],
    sockets: {
      SOCK_DOOR_HINGE: [-0.707, 0.04, 1.18],
      SOCK_DOOR_LATCH: [0.117, 1.06, 1.26],
      SOCK_PART_DEFROST_TIMER: [0.86, 1.56, 1.21],
      SOCK_PART_EVAP: [-0.15, 2.4, -0.72],
      SOCK_PART_ROOM_TSTAT: [0.447, 1.56, 1.1],
      SOCK_TOPMOUNT_CONDENSER: [0.0, 2.5, -0.25]
    }
  },
  {
    id: 'walkin_evap',
    label: 'Low-Profile Dual-Fan Unit Cooler Evaporator (ADT090)',
    glbPath: '/models/walkin/walkin_evap.glb',
    category: 'evaporator',
    footprint: { width: 1.3075, depth: 0.4705, height: 0.404 },
    pivot: 'bottom_center',
    instanced: false,
    tris: 1544,
    maxTris: 2000,
    interactiveNodes: [
      'WALKIN_EVAP_BODY',
      'EVAP_COIL',
      'EVAP_FROST_ICE',
      'EVAP_FAN_GUARD',
      'EVAP_ELEC_PANEL',
      'EVAP_BRAND_BADGE'
    ],
    materialHooks: ['Mat_FrostIce', 'Mat_Brand_Badge', 'Mat_EvapCoilFins'],
    sockets: {
      SOCK_ELEC_BAY_EVAP: [0.51, 0.205, 0.02],
      SOCK_PART_EVAP_FAN_1: [-0.31, 0.21, 0.09],
      SOCK_PART_EVAP_FAN_2: [0.14, 0.21, 0.09],
      SOCK_PART_SOLENOID: [-0.65, 0.155, 0.02],
      SOCK_PART_TXV: [-0.56, 0.165, 0.02],
      SOCK_TERM_EVAP_FAN: [0.53, 0.235, -0.02],
      SOCK_TERM_EVAP_L1: [0.53, 0.235, 0.06],
      SOCK_TERM_EVAP_N: [0.53, 0.195, 0.06],
      SOCK_TERM_EVAP_SOL: [0.53, 0.195, -0.02]
    }
  },

  // ── Swappable Indoor Evaporator & Box Control Parts ─────────────────────────
  {
    id: 'evap_fan_motor',
    label: 'Shaded-Pole / ECM Evaporator Fan Motor & Blade',
    glbPath: '/models/walkin/evap_fan_motor.glb',
    category: 'indoor_part',
    footprint: { width: 0.2456, depth: 0.1294, height: 0.251 },
    pivot: 'bottom_center',
    instanced: false,
    tris: 228,
    maxTris: 600,
    interactiveNodes: ['EVAP_FAN_MOTOR_BODY', 'FAN_BLADE'],
    materialHooks: [],
    sockets: {}
  },
  {
    id: 'txv_valve',
    label: 'Brass Thermostatic Expansion Valve (TXV) w/ Sensing Bulb',
    glbPath: '/models/walkin/txv_valve.glb',
    category: 'indoor_part',
    footprint: { width: 0.109, depth: 0.07, height: 0.1317 },
    pivot: 'bottom_center',
    instanced: false,
    tris: 304,
    maxTris: 600,
    interactiveNodes: ['TXV_VALVE_BODY'],
    materialHooks: [],
    sockets: {}
  },
  {
    id: 'solenoid_valve',
    label: 'Liquid-Line Solenoid Valve w/ Removable Coil',
    glbPath: '/models/walkin/solenoid_valve.glb',
    category: 'indoor_part',
    footprint: { width: 0.11, depth: 0.048, height: 0.106 },
    pivot: 'bottom_center',
    instanced: false,
    tris: 220,
    maxTris: 600,
    interactiveNodes: ['SOLENOID_VALVE_BODY', 'SOLENOID_COIL'],
    materialHooks: ['Mat_SolenoidCoil'],
    sockets: {}
  },
  {
    id: 'room_thermostat',
    label: 'Walk-In Box Temperature Control (Dial/Digital)',
    glbPath: '/models/walkin/room_thermostat.glb',
    category: 'indoor_part',
    footprint: { width: 0.085, depth: 0.065, height: 0.19 },
    pivot: 'bottom_center',
    instanced: false,
    tris: 240,
    maxTris: 600,
    interactiveNodes: ['ROOM_THERMOSTAT_BODY'],
    materialHooks: ['Mat_TstatLed'],
    sockets: {}
  },
  {
    id: 'defrost_timer',
    label: 'Mechanical Defrost Time Clock (Paragon 8145)',
    glbPath: '/models/walkin/defrost_timer.glb',
    category: 'indoor_part',
    footprint: { width: 0.12, depth: 0.098, height: 0.198 },
    pivot: 'hinge_x0',
    instanced: false,
    tris: 428,
    maxTris: 600,
    interactiveNodes: ['DEFROST_TIMER_BODY', 'TIMER_COVER', 'TIMER_DIAL'],
    materialHooks: ['Mat_TripperRed'],
    sockets: {
      SOCK_TERM_TIMER_1: [-0.037, 0.036, -0.002],
      SOCK_TERM_TIMER_2: [-0.022, 0.036, -0.002],
      SOCK_TERM_TIMER_3: [0.023, 0.036, -0.002],
      SOCK_TERM_TIMER_4: [0.008, 0.036, -0.002],
      SOCK_TERM_TIMER_N: [-0.007, 0.036, -0.002],
      SOCK_TERM_TIMER_X: [0.038, 0.036, -0.002]
    }
  },

  // ── Remote Air-Cooled Condensing Unit ───────────────────────────────────────
  {
    id: 'walkin_condenser',
    label: 'Commercial Medium-Temp Remote Condensing Unit',
    glbPath: '/models/walkin/walkin_condenser.glb',
    category: 'condenser',
    footprint: { width: 1.12, depth: 0.87, height: 0.72 },
    pivot: 'bottom_center',
    instanced: false,
    tris: 940,
    maxTris: 2400,
    interactiveNodes: [
      'CONDENSER_CHASSIS',
      'COND_WEATHER_HOOD',
      'COND_ELEC_COVER',
      'COND_COIL',
      'SIGHT_GLASS_INDICATOR',
      'COND_BRAND_BADGE',
      'COND_ID_TAG'
    ],
    materialHooks: ['Mat_CondCoil', 'Mat_SightGlass', 'Mat_Brand_Badge', 'Mat_Unit_IdTag'],
    sockets: {
      SOCK_ELEC_BAY_COND: [0.39, 0.44, 0.345],
      SOCK_PART_COMPRESSOR: [0.24, 0.068, -0.18],
      SOCK_PART_COND_FAN: [-0.22, 0.38, 0.0],
      SOCK_PART_CONTACTOR: [0.33, 0.48, 0.325],
      SOCK_PART_DUAL_PRESSURE: [0.39, 0.34, 0.325],
      SOCK_PART_START_KIT: [0.44, 0.46, 0.325],
      SOCK_PORT_LIQ_SAE14: [0.545, 0.155, 0.06],
      SOCK_PORT_SUC_SAE14: [0.545, 0.155, 0.18]
    }
  },

  // ── Swappable Condensing Unit Parts ─────────────────────────────────────────
  {
    id: 'walkin_compressor',
    label: 'Hermetic / Scroll Commercial Refrigeration Compressor',
    glbPath: '/models/walkin/walkin_compressor.glb',
    category: 'outdoor_part',
    footprint: { width: 0.2275, depth: 0.239, height: 0.388 },
    pivot: 'bottom_center',
    instanced: false,
    tris: 492,
    maxTris: 600,
    interactiveNodes: ['WALKIN_COMPRESSOR_BODY'],
    materialHooks: [],
    sockets: {
      SOCK_TERM_COMP_C: [-0.018, 0.145, 0.134],
      SOCK_TERM_COMP_R: [0.018, 0.145, 0.134],
      SOCK_TERM_COMP_S: [0.0, 0.145, 0.134]
    }
  },
  {
    id: 'condenser_fan_motor',
    label: 'Outdoor Condenser PSC Fan Motor & 4-Blade Fan',
    glbPath: '/models/walkin/condenser_fan_motor.glb',
    category: 'outdoor_part',
    footprint: { width: 0.3544, depth: 0.1935, height: 0.3672 },
    pivot: 'bottom_center',
    instanced: false,
    tris: 284,
    maxTris: 600,
    interactiveNodes: ['COND_FAN_MOTOR_BODY', 'COND_FAN_BLADE'],
    materialHooks: [],
    sockets: {}
  },
  {
    id: 'walkin_contactor',
    label: 'Commercial 3-Pole Definite Purpose Contactor',
    glbPath: '/models/walkin/walkin_contactor.glb',
    category: 'outdoor_part',
    footprint: { width: 0.102, depth: 0.067, height: 0.072 },
    pivot: 'bottom_center',
    instanced: false,
    tris: 232,
    maxTris: 600,
    interactiveNodes: ['WALKIN_CONTACTOR_BODY', 'PLUNGER_ARMATURE'],
    materialHooks: [],
    sockets: {
      SOCK_TERM_CON_COIL_A: [-0.05, 0.036, -0.004],
      SOCK_TERM_CON_COIL_B: [0.05, 0.036, -0.004],
      SOCK_TERM_CON_L1: [-0.026, 0.062, 0.026],
      SOCK_TERM_CON_L2: [0.0, 0.062, 0.026],
      SOCK_TERM_CON_L3: [0.026, 0.062, 0.026],
      SOCK_TERM_CON_T1: [-0.026, 0.01, 0.026],
      SOCK_TERM_CON_T2: [0.0, 0.01, 0.026],
      SOCK_TERM_CON_T3: [0.026, 0.01, 0.026]
    }
  },
  {
    id: 'walkin_start_kit',
    label: 'Start Capacitor, Run Capacitor & Potential Relay Kit',
    glbPath: '/models/walkin/walkin_start_kit.glb',
    category: 'outdoor_part',
    footprint: { width: 0.1455, depth: 0.058, height: 0.13 },
    pivot: 'bottom_center',
    instanced: false,
    tris: 204,
    maxTris: 600,
    interactiveNodes: ['WALKIN_START_KIT_BODY'],
    materialHooks: [],
    sockets: {}
  },
  {
    id: 'dual_pressure_control',
    label: 'Dual LP/HP Pressure Control Switch (Johnson P70)',
    glbPath: '/models/walkin/dual_pressure_control.glb',
    category: 'outdoor_part',
    footprint: { width: 0.08, depth: 0.06, height: 0.162 },
    pivot: 'bottom_center',
    instanced: false,
    tris: 232,
    maxTris: 600,
    interactiveNodes: ['DUAL_PRESSURE_CONTROL_BODY'],
    materialHooks: ['Mat_ResetRed', 'Mat_ScalePlate'],
    sockets: {}
  },

  // ── Rooftop Access Ladders ──────────────────────────────────────────────────
  {
    id: 'ext_ladder_stowed',
    label: 'Fiberglass Extension Ladder (Stowed for Van Rack)',
    glbPath: '/models/rooftop/ext_ladder_stowed.glb',
    category: 'ladder',
    footprint: { width: 0.464, depth: 2.57, height: 0.142 },
    pivot: 'bottom_center',
    instanced: false,
    tris: 288,
    maxTris: 900,
    interactiveNodes: ['EXT_LADDER_STOWED'],
    materialHooks: [],
    sockets: {}
  },
  {
    id: 'ext_ladder_deployed',
    label: 'Fiberglass Extension Ladder (Deployed ~4.25m Roofline)',
    glbPath: '/models/rooftop/ext_ladder_deployed.glb',
    category: 'ladder',
    footprint: { width: 0.486, depth: 1.1126, height: 4.2696 },
    pivot: 'bottom_center',
    instanced: false,
    tris: 276,
    maxTris: 900,
    interactiveNodes: ['EXT_LADDER_DEPLOYED'],
    materialHooks: [],
    sockets: {
      SOCK_LADDER_BOTTOM: [0.0, 0.0, 0.5446],
      SOCK_LADDER_TOP: [0.0, 4.2114, -0.5446]
    }
  },
  {
    id: 'fixed_roof_ladder',
    label: 'Wall-Mounted Commercial Roof Service Ladder (OSHA Grab Rails)',
    glbPath: '/models/rooftop/fixed_roof_ladder.glb',
    category: 'ladder',
    footprint: { width: 0.548, depth: 0.232, height: 5.27 },
    pivot: 'bottom_center',
    instanced: false,
    tris: 604,
    maxTris: 1000,
    interactiveNodes: ['FIXED_ROOF_LADDER'],
    materialHooks: ['Mat_SafetyYellow'],
    sockets: {
      SOCK_LADDER_BOTTOM: [0.0, 0.0, 0.1],
      SOCK_LADDER_TOP: [0.0, 4.2, -0.08]
    }
  },

  // ── Rooftop Multi-Unit Decoys & Exhaust Dressing ────────────────────────────
  {
    id: 'decoy_rtu',
    label: 'Commercial Rooftop Package AC Unit (Decoy)',
    glbPath: '/models/rooftop/decoy_rtu.glb',
    category: 'rooftop_decoy',
    footprint: { width: 2.4894, depth: 1.54, height: 1.204 },
    pivot: 'bottom_center',
    instanced: false,
    tris: 556,
    maxTris: 1200,
    interactiveNodes: ['DECOY_RTU_BODY', 'RTU_BRAND_BADGE'],
    materialHooks: ['Mat_RtuBrandTeal'],
    sockets: {}
  },
  {
    id: 'decoy_condenser_a',
    label: 'Neighboring Vertical-Discharge Condensing Unit (Decoy A)',
    glbPath: '/models/rooftop/decoy_condenser_a.glb',
    category: 'rooftop_decoy',
    footprint: { width: 1.36, depth: 0.904, height: 1.068 },
    pivot: 'bottom_center',
    instanced: false,
    tris: 396,
    maxTris: 1200,
    interactiveNodes: ['DECOY_CONDENSER_A_BODY', 'DECOY_A_BRAND_BADGE'],
    materialHooks: ['Mat_DecoyABadge'],
    sockets: {}
  },
  {
    id: 'decoy_condenser_b',
    label: 'Neighboring Low-Profile Side-Discharge Condenser (Decoy B)',
    glbPath: '/models/rooftop/decoy_condenser_b.glb',
    category: 'rooftop_decoy',
    footprint: { width: 1.49, depth: 0.73, height: 0.62 },
    pivot: 'bottom_center',
    instanced: false,
    tris: 404,
    maxTris: 1200,
    interactiveNodes: ['DECOY_CONDENSER_B_BODY', 'DECOY_B_BRAND_BADGE'],
    materialHooks: ['Mat_DecoyBBadge'],
    sockets: {}
  },
  {
    id: 'roof_curb_exhaust',
    label: 'Commercial Kitchen Mushroom Upblast Exhaust Fan',
    glbPath: '/models/rooftop/roof_curb_exhaust.glb',
    category: 'rooftop_prop',
    footprint: { width: 0.939, depth: 0.88, height: 0.96 },
    pivot: 'bottom_center',
    instanced: true,
    tris: 228,
    maxTris: 600,
    interactiveNodes: ['ROOF_CURB_EXHAUST'],
    materialHooks: [],
    sockets: {}
  }
];

export const WALKIN_ASSET_BY_ID: Readonly<Record<WalkinAssetId, WalkinAssetDef>> = Object.freeze(
  Object.fromEntries(WALKIN_ROOFTOP_ASSETS.map((a) => [a.id, a])) as Record<
    WalkinAssetId,
    WalkinAssetDef
  >
);

/**
 * Authoritative mounting, ladder stow, and service-clearance envelopes (meters)
 * consumed by Pass 2 & Pass 3 layout placement without magic numbers.
 */
export const WALKIN_LAYOUT_CLEARANCES = {
  /** Minimum standing floor clearance directly beneath `walkin_evap` inside `walkin_box`. */
  interiorStandingUnderEvapM: { width: 1.6, depth: 1.4, height: 2.0 },
  /** Recommended mounting offset for `walkin_evap` top relative to `SOCK_PART_EVAP` ceiling anchor. */
  evapTopDropFromCeilingM: 0.01,
  /** Top-mount condensing unit curb clearance above `walkin_box` roof slab (`SOCK_TOPMOUNT_CONDENSER`). */
  topMountCondenserServiceMarginM: { front: 0.65, sides: 0.55, back: 0.5, ceiling: 1.2 },
  /** Rooftop perimeter & decoy spacing (meters) so players can walk smoothly between units. */
  rooftopUnitSpacingM: 1.35,
  rooftopParapetSetbackM: 1.2,
  /** Commercial roofline height targeted by `ext_ladder_deployed` & `fixed_roof_ladder`. */
  commercialRoofHeightM: 4.2,
  /** Stow offset relative to `service_van.glb` center (`height = 2.196 m` roof rack). */
  vanRackLadderStowOffsetM: [0.45, 2.21, -0.35] as Vec3
} as const;

export function getWalkinAsset(id: WalkinAssetId): WalkinAssetDef {
  return WALKIN_ASSET_BY_ID[id];
}

export function getWalkinAssetsByCategory(category: WalkinAssetCategory): WalkinAssetDef[] {
  return WALKIN_ROOFTOP_ASSETS.filter((a) => a.category === category);
}
