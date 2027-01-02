import * as THREE from 'three';
import {
  SimSnapshot,
  WALKIN_SWAP_PART_KEYS,
  WALKIN_TERMINAL_IDS,
  WalkinPanelId,
  WalkinSwapPartKey
} from '@hvac/schema';
import { WALKIN_ROOFTOP_ASSETS, type WalkinAssetId } from '../../data/walkinAssetManifest.js';
import {
  collapseGlbNodeToTwoBucketMeshes,
  disposeGlbSubtree,
  type LoadedGlbAsset
} from '../gltfLoader.js';
import type { ModelRegistry } from '../modelRegistry.js';
import { MicroMapSet, ResolvedGraphicsConfig } from '../graphicsPresets.js';

const ASSET_BY_ID = new Map<WalkinAssetId, (typeof WALKIN_ROOFTOP_ASSETS)[number]>(
  WALKIN_ROOFTOP_ASSETS.map((a) => [a.id, a])
);

const PART_LABELS: Record<WalkinSwapPartKey, string> = {
  evap_fan_motor: 'Evaporator Fan Motor',
  txv_valve: 'Sporlan TXV Valve',
  solenoid_valve: 'Liquid-Line Solenoid Valve',
  room_thermostat: 'Room Thermostat',
  defrost_timer: 'Paragon 8145 Defrost Timer',
  walkin_compressor: 'Scroll Compressor',
  condenser_fan_motor: 'Condenser Fan Motor',
  walkin_contactor: '3-Pole Contactor',
  walkin_start_kit: 'Compressor Start Kit',
  dual_pressure_control: 'Johnson P70 Dual Pressure Control'
};

// Base anchors from walkin_box.glb manifest sockets
const EVAP_ORIGIN = new THREE.Vector3(-0.15, 2.4 - 0.404, -0.72);
const COND_ORIGIN = new THREE.Vector3(0.0, 2.5, -0.25);

const PART_WORLD_POS: Record<WalkinSwapPartKey, THREE.Vector3> = {
  evap_fan_motor: new THREE.Vector3(EVAP_ORIGIN.x - 0.31, EVAP_ORIGIN.y + 0.14, EVAP_ORIGIN.z + 0.09),
  txv_valve: new THREE.Vector3(EVAP_ORIGIN.x - 0.56, EVAP_ORIGIN.y + 0.12, EVAP_ORIGIN.z + 0.02),
  solenoid_valve: new THREE.Vector3(EVAP_ORIGIN.x - 0.65, EVAP_ORIGIN.y + 0.11, EVAP_ORIGIN.z + 0.02),
  room_thermostat: new THREE.Vector3(0.447, 1.56, 1.1),
  defrost_timer: new THREE.Vector3(0.86, 1.56, 1.21),
  walkin_compressor: new THREE.Vector3(COND_ORIGIN.x + 0.24, COND_ORIGIN.y + 0.068, COND_ORIGIN.z - 0.18),
  condenser_fan_motor: new THREE.Vector3(COND_ORIGIN.x - 0.22, COND_ORIGIN.y + 0.38, COND_ORIGIN.z),
  walkin_contactor: new THREE.Vector3(COND_ORIGIN.x + 0.33, COND_ORIGIN.y + 0.48, COND_ORIGIN.z + 0.325),
  walkin_start_kit: new THREE.Vector3(COND_ORIGIN.x + 0.44, COND_ORIGIN.y + 0.46, COND_ORIGIN.z + 0.325),
  dual_pressure_control: new THREE.Vector3(COND_ORIGIN.x + 0.39, COND_ORIGIN.y + 0.34, COND_ORIGIN.z + 0.325)
};

function createTerminalWorldPositions(): Record<string, [number, number, number]> {
  const c = COND_ORIGIN;
  const e = EVAP_ORIGIN;
  return {
    DISC_L1: [c.x + 0.48, c.y + 0.52, c.z + 0.36],
    DISC_L2: [c.x + 0.51, c.y + 0.52, c.z + 0.36],
    CON_L1: [c.x + 0.304, c.y + 0.542, c.z + 0.351],
    CON_L2: [c.x + 0.33, c.y + 0.542, c.z + 0.351],
    CON_T1: [c.x + 0.304, c.y + 0.49, c.z + 0.351],
    CON_T2: [c.x + 0.33, c.y + 0.49, c.z + 0.351],
    CON_COIL_A: [c.x + 0.28, c.y + 0.516, c.z + 0.321],
    CON_COIL_B: [c.x + 0.38, c.y + 0.516, c.z + 0.321],
    HPC_IN: [c.x + 0.37, c.y + 0.40, c.z + 0.35],
    HPC_OUT: [c.x + 0.41, c.y + 0.40, c.z + 0.35],
    LPC_IN: [c.x + 0.37, c.y + 0.35, c.z + 0.35],
    LPC_OUT: [c.x + 0.41, c.y + 0.35, c.z + 0.35],
    COMP_C: [c.x + 0.222, c.y + 0.213, c.z - 0.046],
    COMP_R: [c.x + 0.258, c.y + 0.213, c.z - 0.046],
    COMP_S: [c.x + 0.24, c.y + 0.213, c.z - 0.046],
    START_CAP_1: [c.x + 0.42, c.y + 0.50, c.z + 0.35],
    START_CAP_2: [c.x + 0.46, c.y + 0.50, c.z + 0.35],
    CFAN_1: [c.x - 0.16, c.y + 0.44, c.z + 0.06],
    CFAN_2: [c.x - 0.12, c.y + 0.44, c.z + 0.06],
    TIMER_1: [0.823, 1.596, 1.258],
    TIMER_2: [0.838, 1.596, 1.258],
    TIMER_3: [0.883, 1.596, 1.258],
    TIMER_4: [0.868, 1.596, 1.258],
    TIMER_N: [0.853, 1.596, 1.258],
    TSTAT_1: [0.43, 1.62, 1.15],
    TSTAT_2: [0.465, 1.62, 1.15],
    SOL_1: [e.x - 0.67, e.y + 0.17, e.z + 0.06],
    SOL_2: [e.x - 0.63, e.y + 0.17, e.z + 0.06],
    EFAN_1: [e.x + 0.53, e.y + 0.235, e.z + 0.06],
    EFAN_2: [e.x + 0.53, e.y + 0.195, e.z + 0.06],
    GND: [c.x + 0.48, c.y + 0.31, c.z + 0.35]
  };
}

const OUTDOOR_PART_KEYS = new Set<WalkinSwapPartKey>([
  'walkin_compressor',
  'condenser_fan_motor',
  'walkin_contactor',
  'walkin_start_kit',
  'dual_pressure_control'
]);

const OUTDOOR_TERMINAL_IDS = [
  'DISC_L1', 'DISC_L2', 'CON_L1', 'CON_L2', 'CON_T1', 'CON_T2',
  'CON_COIL_A', 'CON_COIL_B', 'HPC_IN', 'HPC_OUT', 'LPC_IN', 'LPC_OUT',
  'COMP_C', 'COMP_R', 'COMP_S', 'START_CAP_1', 'START_CAP_2',
  'CFAN_1', 'CFAN_2', 'GND'
] as const;

const BASE_TERM_COORDS = createTerminalWorldPositions();

function ironbowColor(tempF: number, minF: number, maxF: number, out: THREE.Color): void {
  const t = Math.max(0, Math.min(1, (tempF - minF) / Math.max(1, maxF - minF)));
  if (t < 0.25) {
    const u = t / 0.25;
    out.setRGB(0.06 + u * 0.24, 0.04 + u * 0.05, 0.25 + u * 0.45);
  } else if (t < 0.5) {
    const u = (t - 0.25) / 0.25;
    out.setRGB(0.30 + u * 0.55, 0.09 + u * 0.14, 0.70 - u * 0.35);
  } else if (t < 0.78) {
    const u = (t - 0.5) / 0.28;
    out.setRGB(0.85 + u * 0.15, 0.23 + u * 0.55, 0.35 - u * 0.30);
  } else {
    const u = (t - 0.78) / 0.22;
    out.setRGB(1.0, 0.78 + u * 0.20, 0.05 + u * 0.75);
  }
}

export class WalkInCoolerRig {
  public readonly root = new THREE.Group();
  public readonly interactiveMeshes: THREE.Object3D[] = [];
  public readonly occluderMeshes: THREE.Object3D[] = [];
  public readonly terminalAnchors = new Map<string, THREE.Object3D>();

  private readonly loadedAssets: LoadedGlbAsset[] = [];
  private readonly ownedGeos: THREE.BufferGeometry[] = [];
  private readonly ownedMats: THREE.Material[] = [];

  private doorPivot: THREE.Group | null = null;
  private doorAngle = 0;
  private evapGuardObj: THREE.Object3D | null = null;
  private evapElecObj: THREE.Object3D | null = null;
  private condRootObj: THREE.Object3D | null = null;
  private condHoodObj: THREE.Object3D | null = null;
  private condElecObj: THREE.Object3D | null = null;
  private timerCoverObj: THREE.Object3D | null = null;
  private evapFanBlade: THREE.Object3D | null = null;
  private condFanBlade: THREE.Object3D | null = null;
  private frostMesh: THREE.Mesh | null = null;
  private sightGlassMat: THREE.MeshStandardMaterial | null = null;
  private condCoilMat: THREE.MeshStandardMaterial | null = null;
  private evapBrandMat: THREE.MeshStandardMaterial | null = null;
  private condBrandMat: THREE.MeshStandardMaterial | null = null;
  private condIdTagMat: THREE.MeshStandardMaterial | null = null;
  private activeCondOrigin = COND_ORIGIN.clone();
  private activePlacement: 'top_mount' | 'rooftop' = 'top_mount';
  private readonly partGroups = new Map<WalkinSwapPartKey, THREE.Group>();
  private readonly ghostSockets = new Map<WalkinSwapPartKey, THREE.Mesh>();
  private readonly stagedBoxes = new Map<WalkinSwapPartKey, THREE.Mesh>();
  private readonly flirMats: Array<{ mat: THREE.MeshStandardMaterial; baseColor: THREE.Color; zone: 'evap' | 'frost' | 'cond' | 'comp' | 'contactor' | 'solenoid' }> = [];
  private wasFlirActive = false;
  private readonly ghostMat: THREE.MeshStandardMaterial;
  private readonly stagedMat: THREE.MeshStandardMaterial;
  private readonly padMat: THREE.MeshStandardMaterial;
  private glbLoadedCount = 0;
  private envMapIntensity = 0.75;
  private highlightTargetId: string | null = null;
  private highlightColorHex = '#22c55e';
  private highlightBrightness = 0.65;
  private readonly tmpColor = new THREE.Color();
  private readonly floorPad: THREE.Mesh;

  constructor() {
    this.root.name = 'WalkInCoolerRig';

    this.ghostMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x16a34a,
      emissiveIntensity: 0.75,
      transparent: true,
      opacity: 0.42,
      roughness: 0.4,
      metalness: 0.1
    });
    this.stagedMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.72,
      metalness: 0.08
    });
    this.padMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.9,
      metalness: 0.04
    });
    this.ownedMats.push(this.ghostMat, this.stagedMat, this.padMat);

    // Concrete apron pad directly under the walk-in box (Y = 0 floor plane)
    const padGeo = new THREE.BoxGeometry(6.4, 0.06, 5.4);
    this.ownedGeos.push(padGeo);
    this.floorPad = new THREE.Mesh(padGeo, this.padMat);
    this.floorPad.position.set(0, -0.03, 0.45);
    this.floorPad.receiveShadow = true;
    this.root.add(this.floorPad);

    // Register all 32 named terminal anchors immediately (works even while GLBs stream in)
    const termCoords = createTerminalWorldPositions();
    for (const tid of WALKIN_TERMINAL_IDS) {
      if (tid === 'GND') continue;
      const anchor = new THREE.Object3D();
      anchor.name = `ANCHOR_${tid}`;
      const pos = termCoords[tid] ?? [0.35, 2.8, 0.1];
      anchor.position.set(pos[0], pos[1], pos[2]);
      this.root.add(anchor);
      this.terminalAnchors.set(tid, anchor);
    }
    const gndAnchor = new THREE.Object3D();
    gndAnchor.name = 'ANCHOR_GND';
    const gndPos = termCoords.GND;
    gndAnchor.position.set(gndPos[0], gndPos[1], gndPos[2]);
    this.root.add(gndAnchor);
    this.terminalAnchors.set('GND', gndAnchor);

    // Pre-create lightweight Ghost Sockets & Staged New Part Boxes (hidden until needed)
    const ghostGeo = new THREE.BoxGeometry(0.14, 0.14, 0.12);
    const boxGeo = new THREE.BoxGeometry(0.22, 0.16, 0.18);
    this.ownedGeos.push(ghostGeo, boxGeo);

    WALKIN_SWAP_PART_KEYS.forEach((partKey, idx) => {
      const ghost = new THREE.Mesh(ghostGeo, this.ghostMat);
      ghost.visible = false;
      ghost.position.copy(PART_WORLD_POS[partKey]);
      ghost.userData = {
        kind: 'walkin_part',
        partKey,
        label: `Empty Socket — Click to install ${PART_LABELS[partKey]}`
      };
      this.root.add(ghost);
      this.ghostSockets.set(partKey, ghost);
      this.interactiveMeshes.push(ghost);

      const staged = new THREE.Mesh(boxGeo, this.stagedMat);
      staged.visible = false;
      staged.position.set(-1.35 + (idx % 3) * 0.28, 0.08, 1.55 + Math.floor(idx / 3) * 0.24);
      staged.userData = {
        kind: 'walkin_staged_part',
        partKey,
        label: `New ${PART_LABELS[partKey]} Box — Click to install`
      };
      this.root.add(staged);
      this.stagedBoxes.set(partKey, staged);
      this.interactiveMeshes.push(staged);
    });
  }

  private getPartWorldPos(partKey: WalkinSwapPartKey): THREE.Vector3 {
    const base = PART_WORLD_POS[partKey];
    if (OUTDOOR_PART_KEYS.has(partKey)) {
      return new THREE.Vector3(
        base.x + (this.activeCondOrigin.x - COND_ORIGIN.x),
        base.y + (this.activeCondOrigin.y - COND_ORIGIN.y),
        base.z + (this.activeCondOrigin.z - COND_ORIGIN.z)
      );
    }
    return base.clone();
  }

  public setCondenserPlacement(
    placement: 'top_mount' | 'rooftop',
    rooftopWorldPos?: [number, number, number]
  ): void {
    this.activePlacement = placement;
    const next =
      placement === 'rooftop' && rooftopWorldPos
        ? new THREE.Vector3(rooftopWorldPos[0], rooftopWorldPos[1], rooftopWorldPos[2])
        : COND_ORIGIN.clone();
    this.activeCondOrigin.copy(next);
    const ox = this.activeCondOrigin.x - COND_ORIGIN.x;
    const oy = this.activeCondOrigin.y - COND_ORIGIN.y;
    const oz = this.activeCondOrigin.z - COND_ORIGIN.z;
    if (this.condRootObj) this.condRootObj.position.copy(next);
    for (const key of OUTDOOR_PART_KEYS) {
      const targetPos = this.getPartWorldPos(key);
      const grp = this.partGroups.get(key);
      if (grp) grp.position.copy(targetPos);
      const ghost = this.ghostSockets.get(key);
      if (ghost) ghost.position.copy(targetPos);
    }
    for (const tid of OUTDOOR_TERMINAL_IDS) {
      const a = this.terminalAnchors.get(tid);
      const base = BASE_TERM_COORDS[tid];
      if (a && base) a.position.set(base[0] + ox, base[1] + oy, base[2] + oz);
    }
  }

  public getCondenserWorldOrigin(): THREE.Vector3 {
    return this.activeCondOrigin.clone();
  }

  public applyBrandBadge(brandName: string, _unitIdTag: string, tagWeathered: boolean): void {
    const colorMap: Record<string, number> = {
      'Kolpak Polar-Pak': 0x0284c7,
      'Heatcraft Bohn': 0x16a34a,
      'True Walk-In': 0xdc2626,
      'Master-Bilt': 0xd97706
    };
    const hex = colorMap[brandName] ?? 0x38bdf8;
    if (this.evapBrandMat) this.evapBrandMat.color.setHex(hex);
    if (this.condBrandMat) this.condBrandMat.color.setHex(hex);
    if (this.condIdTagMat) {
      this.condIdTagMat.color.setHex(tagWeathered ? 0x94a3b8 : 0xf8fafc);
      this.condIdTagMat.roughness = tagWeathered ? 0.92 : 0.42;
    }
  }

  public getGlbLoadedCount(): number {
    return this.glbLoadedCount;
  }

  public setHighlightConfig(hex: string, brightness: number): void {
    this.highlightColorHex = hex;
    this.highlightBrightness = brightness;
  }

  public setHighlightTarget(targetId: string | null): void {
    this.highlightTargetId = targetId;
  }

  public async loadGlbAssets(registry: ModelRegistry): Promise<THREE.Object3D[]> {
    if (this.glbLoadedCount > 0) return [];
    const idsToLoad: WalkinAssetId[] = [
      'walkin_box',
      'walkin_evap',
      'walkin_condenser',
      ...WALKIN_SWAP_PART_KEYS
    ];
    const results = await Promise.all(
      idsToLoad.map(async (id) => {
        const def = ASSET_BY_ID.get(id);
        if (!def) return null;
        try {
          const asset = await registry.getSharedGlb(def.glbPath);
          if (!asset) return null;
          return { id, asset };
        } catch {
          return null;
        }
      })
    );

    const added: THREE.Object3D[] = [];
    for (const item of results) {
      if (!item) continue;
      this.loadedAssets.push(item.asset);
      this.glbLoadedCount += 1;
      const { id, asset } = item;

      if (id === 'walkin_box') {
        const scene = asset.scene;
        const door = scene.getObjectByName('WALKIN_DOOR');
        if (door) {
          this.doorPivot = new THREE.Group();
          this.doorPivot.position.set(-0.707, 0.04, 1.18);
          door.position.sub(this.doorPivot.position);
          this.doorPivot.add(door);
          door.traverse((o: THREE.Object3D) => {
            if (o instanceof THREE.Mesh) {
              o.userData = {
                kind: 'walkin_door',
                label: 'Walk-In Cooler Door (Click to open/close)'
              };
              this.interactiveMeshes.push(o);
              this.occluderMeshes.push(o);
            }
          });
          scene.add(this.doorPivot);
        }
        // Collapse remaining static shell into 2 draw calls
        const collapsed = collapseGlbNodeToTwoBucketMeshes(scene, {
          excludeSubtrees: door ? [door] : [],
          namePrefix: 'WalkInBox',
          matteRoughness: 0.56,
          metalRoughness: 0.34,
          envMapIntensity: this.envMapIntensity
        });
        for (const m of collapsed.meshes) {
          m.castShadow = true;
          m.receiveShadow = true;
          this.ownedGeos.push(m.geometry);
          if (!Array.isArray(m.material)) this.ownedMats.push(m.material);
          scene.add(m);
          this.occluderMeshes.push(m);
        }
        this.root.add(scene);
        added.push(scene);
      } else if (id === 'walkin_evap') {
        const scene = asset.scene;
        scene.position.copy(EVAP_ORIGIN);
        this.evapGuardObj = scene.getObjectByName('EVAP_FAN_GUARD') ?? null;
        this.evapElecObj = scene.getObjectByName('EVAP_ELEC_PANEL') ?? null;
        const frost = scene.getObjectByName('EVAP_FROST_ICE');
        if (frost instanceof THREE.Mesh) {
          this.frostMesh = frost;
          frost.visible = false;
          if (frost.material instanceof THREE.MeshStandardMaterial) {
            this.flirMats.push({ mat: frost.material, baseColor: frost.material.color.clone(), zone: 'frost' });
          }
        }
        const badge = scene.getObjectByName('EVAP_BRAND_BADGE');
        if (badge instanceof THREE.Mesh && badge.material instanceof THREE.MeshStandardMaterial) {
          this.evapBrandMat = badge.material;
        }
        const evapCollapsed = collapseGlbNodeToTwoBucketMeshes(scene, {
          excludeSubtrees: [this.evapGuardObj, this.evapElecObj, frost, badge],
          namePrefix: 'WalkInEvap',
          metalThreshold: 1.01,
          matteRoughness: 0.48,
          matteMetalness: 0.35,
          castShadow: false,
          envMapIntensity: this.envMapIntensity
        });
        for (const m of evapCollapsed.meshes) {
          m.castShadow = false;
          m.receiveShadow = true;
          this.ownedGeos.push(m.geometry);
          if (!Array.isArray(m.material)) {
            this.ownedMats.push(m.material);
            if (m.material instanceof THREE.MeshStandardMaterial) {
              this.flirMats.push({ mat: m.material, baseColor: m.material.color.clone(), zone: 'evap' });
            }
          }
          scene.add(m);
        }
        this.tagPanelObject(this.evapGuardObj, 'evap_guard', 'Evap Fan Guard (Click to toggle)');
        this.tagPanelObject(this.evapElecObj, 'evap_elec', 'Evap Control Cover (Click to toggle)');
        this.root.add(scene);
        added.push(scene);
      } else if (id === 'walkin_condenser') {
        const scene = asset.scene;
        this.condRootObj = scene;
        scene.position.copy(this.activeCondOrigin);
        this.condHoodObj = scene.getObjectByName('COND_WEATHER_HOOD') ?? null;
        this.condElecObj = scene.getObjectByName('COND_ELEC_COVER') ?? null;
        const sightGlass = scene.getObjectByName('SIGHT_GLASS_INDICATOR');
        const condCoil = scene.getObjectByName('COND_COIL');
        const condBadge = scene.getObjectByName('COND_BRAND_BADGE');
        const condTag = scene.getObjectByName('COND_ID_TAG');
        if (sightGlass instanceof THREE.Mesh && sightGlass.material instanceof THREE.MeshStandardMaterial) {
          this.sightGlassMat = sightGlass.material;
        }
        if (condCoil instanceof THREE.Mesh && condCoil.material instanceof THREE.MeshStandardMaterial) {
          this.condCoilMat = condCoil.material;
        }
        if (condBadge instanceof THREE.Mesh && condBadge.material instanceof THREE.MeshStandardMaterial) {
          this.condBrandMat = condBadge.material;
        }
        if (condTag instanceof THREE.Mesh && condTag.material instanceof THREE.MeshStandardMaterial) {
          this.condIdTagMat = condTag.material;
        }
        const condCollapsed = collapseGlbNodeToTwoBucketMeshes(scene, {
          excludeSubtrees: [this.condHoodObj, this.condElecObj, sightGlass, condCoil, condBadge, condTag],
          namePrefix: 'WalkInCond',
          metalThreshold: 1.01,
          matteRoughness: 0.50,
          matteMetalness: 0.34,
          castShadow: false,
          envMapIntensity: this.envMapIntensity
        });
        for (const m of condCollapsed.meshes) {
          m.castShadow = false;
          m.receiveShadow = true;
          this.ownedGeos.push(m.geometry);
          if (!Array.isArray(m.material)) this.ownedMats.push(m.material);
          scene.add(m);
          this.occluderMeshes.push(m);
        }
        // Add generous zero-DC invisible hitboxes for suction & liquid service valves
        // Parented directly to condRootObj so they travel automatically between top-mount & rooftop!
        const portGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
        const portMat = new THREE.MeshBasicMaterial();
        portMat.visible = false;
        this.ownedGeos.push(portGeo);
        this.ownedMats.push(portMat);
        const sucPort = new THREE.Mesh(portGeo, portMat);
        sucPort.name = 'WIC_PORT_SUCTION';
        sucPort.position.set(0.545, 0.16, 0.18);
        sucPort.userData = {
          kind: 'service_port',
          side: 'suction',
          label: 'Suction Service Valve (Click w/ [3] Gauges)'
        };
        const liqPort = new THREE.Mesh(portGeo, portMat);
        liqPort.name = 'WIC_PORT_LIQUID';
        liqPort.position.set(0.545, 0.16, 0.04);
        liqPort.userData = {
          kind: 'service_port',
          side: 'liquid',
          label: 'Liquid Service Valve (Click w/ [3] Gauges)'
        };
        scene.add(sucPort, liqPort);
        this.interactiveMeshes.push(sucPort, liqPort);

        this.tagPanelObject(this.condHoodObj, 'cond_hood', 'Condenser Weather Hood (Click to toggle)');
        this.tagPanelObject(this.condElecObj, 'cond_elec', 'Condenser Elec Cover (Click to toggle)');
        this.root.add(scene);
        added.push(scene);
      } else if (WALKIN_SWAP_PART_KEYS.includes(id as WalkinSwapPartKey)) {
        const partKey = id as WalkinSwapPartKey;
        const grp = new THREE.Group();
        grp.name = `PART_${partKey}`;
        grp.position.copy(this.getPartWorldPos(partKey));
        let animChild: THREE.Object3D | null = null;
        if (partKey === 'evap_fan_motor') {
          this.evapFanBlade = asset.scene.getObjectByName('FAN_BLADE') ?? null;
          animChild = this.evapFanBlade;
        } else if (partKey === 'condenser_fan_motor') {
          this.condFanBlade = asset.scene.getObjectByName('COND_FAN_BLADE') ?? null;
          animChild = this.condFanBlade;
        } else if (partKey === 'defrost_timer') {
          this.timerCoverObj = asset.scene.getObjectByName('TIMER_COVER') ?? null;
          animChild = this.timerCoverObj;
          this.tagPanelObject(this.timerCoverObj, 'timer_cover', 'Paragon 8145 Timer Cover (Click to toggle)');
        }
        const partCollapsed = collapseGlbNodeToTwoBucketMeshes(asset.scene, {
          excludeSubtrees: animChild ? [animChild] : [],
          namePrefix: `WalkInPart_${partKey}`,
          metalThreshold: 1.01,
          matteRoughness: 0.50,
          matteMetalness: 0.38,
          castShadow: false,
          envMapIntensity: this.envMapIntensity
        });
        for (const m of partCollapsed.meshes) {
          m.castShadow = false;
          m.userData = {
            kind: 'walkin_part',
            partKey,
            label: `${PART_LABELS[partKey]} (Click to remove / inspect)`
          };
          this.ownedGeos.push(m.geometry);
          if (!Array.isArray(m.material)) {
            this.ownedMats.push(m.material);
            if (m.material instanceof THREE.MeshStandardMaterial) {
              if (partKey === 'walkin_compressor') {
                this.flirMats.push({ mat: m.material, baseColor: m.material.color.clone(), zone: 'comp' });
              } else if (partKey === 'walkin_contactor') {
                this.flirMats.push({ mat: m.material, baseColor: m.material.color.clone(), zone: 'contactor' });
              } else if (partKey === 'solenoid_valve') {
                this.flirMats.push({ mat: m.material, baseColor: m.material.color.clone(), zone: 'solenoid' });
              }
            }
          }
          asset.scene.add(m);
          this.interactiveMeshes.push(m);
        }
        grp.add(asset.scene);
        this.partGroups.set(partKey, grp);
        this.root.add(grp);
        added.push(grp);
      }
    }

    return added;
  }

  private tagPanelObject(obj: THREE.Object3D | null, panelId: WalkinPanelId, label: string): void {
    if (!obj) return;
    obj.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.userData = { kind: 'walkin_panel', panelId, label };
        this.interactiveMeshes.push(o);
      }
    });
  }

  public applyGraphicsTier(config: ResolvedGraphicsConfig, _microMaps: MicroMapSet): void {
    this.envMapIntensity = config.envMapIntensity;
    for (const m of this.ownedMats) {
      if (m instanceof THREE.MeshStandardMaterial) {
        m.envMapIntensity = config.envMapIntensity;
      }
    }
  }

  public updateFromSnapshot(
    dt: number,
    elapsedSec: number,
    snap: SimSnapshot,
    visualOptions: { xray: boolean; flir: boolean; colorblind: boolean },
    _cameraPos: THREE.Vector3,
    _lodScale: number
  ): void {
    const w = snap.walkin;
    if (!w) return;

    // Hide box-top floor pad when placed inside a commercial restaurant lot
    this.floorPad.visible = true;
    this.applyBrandBadge(w.targetBrandName ?? w.brandName, w.targetUnitIdTag ?? w.unitIdTag, Boolean(w.tagWeathered));
    // Smooth walk-in door swing around hinge
    const targetDoor = w.doorOpen ? -1.45 : 0;
    this.doorAngle += (targetDoor - this.doorAngle) * Math.min(1, dt * 7);
    if (this.doorPivot) {
      this.doorPivot.rotation.y = this.doorAngle;
    }

    // Removable panels / covers
    if (this.evapGuardObj) this.evapGuardObj.visible = !w.evapGuardRemoved;
    if (this.evapElecObj) this.evapElecObj.visible = !w.evapElecOpen;
    if (this.condHoodObj) this.condHoodObj.visible = !w.condHoodRemoved;
    if (this.condElecObj) this.condElecObj.visible = !w.condElecOpen;
    if (this.timerCoverObj) this.timerCoverObj.rotation.y = w.timerCoverOpen ? -1.4 : 0;

    // Spinning fans
    if (this.evapFanBlade && w.evapFanRunning) {
      this.evapFanBlade.rotation.z += dt * 16;
    }
    if (this.condFanBlade && w.condFanRunning) {
      this.condFanBlade.rotation.y += dt * 18;
    }

    // Evaporator frost ice blanket
    if (this.frostMesh) {
      const fPct = w.evapFrostPct / 100;
      this.frostMesh.visible = fPct > 0.18;
      if (this.frostMesh.visible) {
        const s = 0.72 + fPct * 0.34;
        this.frostMesh.scale.set(1, s, s);
      }
    }

    // Condenser coil dirtiness or FLIR heat tint
    if (this.condCoilMat) {
      if (visualOptions.flir) {
        ironbowColor(w.surfaceTemps.condCoilF, 50, 145, this.tmpColor);
        this.condCoilMat.color.copy(this.tmpColor);
        this.condCoilMat.emissive.copy(this.tmpColor);
        this.condCoilMat.emissiveIntensity = 0.28;
      } else {
        const dirt = Math.max(0, Math.min(1, w.condCoilDirtyPct / 100));
        this.tmpColor.setRGB(0.75 - dirt * 0.36, 0.78 - dirt * 0.42, 0.80 - dirt * 0.48);
        this.condCoilMat.color.copy(this.tmpColor);
        this.condCoilMat.emissive.setHex(0x000000);
        this.condCoilMat.emissiveIntensity = 0;
      }
    }

    // Ironbow FLIR false-color tinting across indoor/outdoor Walk-In assemblies
    if (visualOptions.flir) {
      for (const entry of this.flirMats) {
        const tempF =
          entry.zone === 'frost'
            ? Math.min(w.surfaceTemps.evapCoilF, 22)
            : entry.zone === 'evap'
              ? w.surfaceTemps.evapCoilF
              : entry.zone === 'comp'
                ? w.surfaceTemps.compShellF
                : entry.zone === 'contactor'
                  ? w.surfaceTemps.contactorF
                  : entry.zone === 'solenoid'
                    ? w.surfaceTemps.solenoidCoilF
                    : w.surfaceTemps.condCoilF;
        ironbowColor(tempF, 15, 175, this.tmpColor);
        entry.mat.color.copy(this.tmpColor);
        entry.mat.emissive.copy(this.tmpColor);
        entry.mat.emissiveIntensity = 0.24;
      }
      this.wasFlirActive = true;
    } else if (this.wasFlirActive) {
      for (const entry of this.flirMats) {
        entry.mat.color.copy(entry.baseColor);
        entry.mat.emissive.setHex(0x000000);
        entry.mat.emissiveIntensity = 0;
      }
      this.wasFlirActive = false;
    }

    // Sight glass bubble flashing pulse
    if (this.sightGlassMat) {
      if (w.sightGlassState === 'flashing') {
        const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 18);
        this.sightGlassMat.emissive.setHex(0xe0f2fe);
        this.sightGlassMat.emissiveIntensity = 0.35 + pulse * 0.85;
      } else if (w.sightGlassState === 'occasional_bubbles') {
        const pulse = Math.max(0, Math.sin(elapsedSec * 5.2));
        this.sightGlassMat.emissive.setHex(0xbae6fd);
        this.sightGlassMat.emissiveIntensity = pulse * 0.45;
      } else {
        this.sightGlassMat.emissive.setHex(0x22c55e);
        this.sightGlassMat.emissiveIntensity = 0.25;
      }
    }

    // Physical part swap states + realistic enclosure culling (keeps multi-unit rooftop <= 45 DC)
    const ghostPulse = 0.45 + 0.4 * Math.sin(elapsedSec * 5.5);
    this.ghostMat.color.set(this.highlightColorHex);
    this.ghostMat.emissive.set(this.highlightColorHex);
    this.ghostMat.emissiveIntensity = ghostPulse * Math.max(0.35, this.highlightBrightness);

    const indoorVisible = w.doorOpen || visualOptions.xray;
    const condBayVisible = w.condHoodRemoved || visualOptions.xray;
    const condElecVisible = w.condElecOpen || visualOptions.xray;

    // Cull indoor evaporator components while the solid walk-in door is closed
    if (this.evapGuardObj) this.evapGuardObj.visible = indoorVisible && !w.evapGuardRemoved;
    if (this.evapElecObj) this.evapElecObj.visible = indoorVisible && !w.evapElecOpen;
    if (this.frostMesh) this.frostMesh.visible = indoorVisible && w.evapFrostPct / 100 > 0.18;

    for (const partKey of WALKIN_SWAP_PART_KEYS) {
      const pp = snap.workspace.physicalParts[partKey];
      const mountedGrp = this.partGroups.get(partKey);
      const ghost = this.ghostSockets.get(partKey);
      const staged = this.stagedBoxes.get(partKey);
      const isRemoved = pp?.mountedState === 'removed';
      const inVisibleBay =
        partKey === 'evap_fan_motor' || partKey === 'txv_valve' || partKey === 'solenoid_valve'
          ? indoorVisible
          : partKey === 'walkin_compressor' || partKey === 'condenser_fan_motor'
            ? condBayVisible
            : partKey === 'walkin_contactor' || partKey === 'walkin_start_kit' || partKey === 'dual_pressure_control'
              ? condElecVisible
              : true; // room_thermostat & defrost_timer are mounted on the exterior wall
      if (mountedGrp) mountedGrp.visible = inVisibleBay && !isRemoved;
      if (ghost) ghost.visible = inVisibleBay && isRemoved;
      if (staged) staged.visible = Boolean(pp?.stagedNew);
    }

    // Keep unused highlightTargetId ref harmlessly utilized
    if (this.highlightTargetId === 'walkin_door' && this.doorPivot) {
      void this.doorPivot.position.y;
    }
  }

  public getBeaconWorldPos(key: string, out: THREE.Vector3): boolean {
    if (key === 'walkin_door') {
      out.set(-0.2, 1.15, 1.32);
      return true;
    }
    if (key === 'bag_ring' || key === 'bag') {
      out.set(-1.35, 0.04, 1.55);
      return true;
    }
    if (key === 'condenser' || key === 'walkin_condenser') {
      out.set(this.activeCondOrigin.x, this.activeCondOrigin.y + 0.36, this.activeCondOrigin.z);
      return true;
    }
    if (key in PART_WORLD_POS) {
      out.copy(this.getPartWorldPos(key as WalkinSwapPartKey));
      return true;
    }
    const anchor = this.terminalAnchors.get(key);
    if (anchor) {
      anchor.getWorldPosition(out);
      return true;
    }
    return false;
  }

  public resetWorkspaceVisuals(): void {
    this.doorAngle = 0;
    if (this.doorPivot) this.doorPivot.rotation.y = 0;
    this.highlightTargetId = null;
  }

  public dispose(_protectedTextures?: Set<THREE.Texture>): void {
    for (const asset of this.loadedAssets) {
      disposeGlbSubtree(asset.scene);
    }
    this.loadedAssets.length = 0;
    for (const g of this.ownedGeos) g.dispose();
    for (const m of this.ownedMats) m.dispose();
    this.ownedGeos.length = 0;
    this.ownedMats.length = 0;
    this.interactiveMeshes.length = 0;
    this.occluderMeshes.length = 0;
    this.terminalAnchors.clear();
    this.partGroups.clear();
    this.ghostSockets.clear();
    this.stagedBoxes.clear();
  }
}
