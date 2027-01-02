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
  private condHoodObj: THREE.Object3D | null = null;
  private condElecObj: THREE.Object3D | null = null;
  private timerCoverObj: THREE.Object3D | null = null;
  private evapFanBlade: THREE.Object3D | null = null;
  private condFanBlade: THREE.Object3D | null = null;
  private frostMesh: THREE.Mesh | null = null;
  private sightGlassMat: THREE.MeshStandardMaterial | null = null;
  private condCoilMat: THREE.MeshStandardMaterial | null = null;
  private readonly partGroups = new Map<WalkinSwapPartKey, THREE.Group>();
  private readonly ghostSockets = new Map<WalkinSwapPartKey, THREE.Mesh>();
  private readonly stagedBoxes = new Map<WalkinSwapPartKey, THREE.Mesh>();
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
        }
        this.tagPanelObject(this.evapGuardObj, 'evap_guard', 'Evap Fan Guard (Click to toggle)');
        this.tagPanelObject(this.evapElecObj, 'evap_elec', 'Evap Control Cover (Click to toggle)');
        scene.traverse((o: THREE.Object3D) => {
          if (o instanceof THREE.Mesh) {
            o.castShadow = false;
            o.receiveShadow = true;
          }
        });
        this.root.add(scene);
        added.push(scene);
      } else if (id === 'walkin_condenser') {
        const scene = asset.scene;
        scene.position.copy(COND_ORIGIN);
        this.condHoodObj = scene.getObjectByName('COND_WEATHER_HOOD') ?? null;
        this.condElecObj = scene.getObjectByName('COND_ELEC_COVER') ?? null;
        this.tagPanelObject(this.condHoodObj, 'cond_hood', 'Condenser Weather Hood (Click to toggle)');
        this.tagPanelObject(this.condElecObj, 'cond_elec', 'Condenser Elec Cover (Click to toggle)');
        scene.traverse((o: THREE.Object3D) => {
          if (o instanceof THREE.Mesh) {
            o.castShadow = false;
            o.receiveShadow = true;
            if (o.name === 'SIGHT_GLASS_INDICATOR' && o.material instanceof THREE.MeshStandardMaterial) {
              this.sightGlassMat = o.material;
            }
            if (o.name === 'COND_COIL' && o.material instanceof THREE.MeshStandardMaterial) {
              this.condCoilMat = o.material;
            }
          }
        });
        this.root.add(scene);
        added.push(scene);
      } else if (WALKIN_SWAP_PART_KEYS.includes(id as WalkinSwapPartKey)) {
        const partKey = id as WalkinSwapPartKey;
        const grp = new THREE.Group();
        grp.name = `PART_${partKey}`;
        grp.position.copy(PART_WORLD_POS[partKey]);
        grp.add(asset.scene);
        if (partKey === 'evap_fan_motor') {
          this.evapFanBlade = asset.scene.getObjectByName('FAN_BLADE') ?? null;
        } else if (partKey === 'condenser_fan_motor') {
          this.condFanBlade = asset.scene.getObjectByName('COND_FAN_BLADE') ?? null;
        } else if (partKey === 'defrost_timer') {
          this.timerCoverObj = asset.scene.getObjectByName('TIMER_COVER') ?? null;
          this.tagPanelObject(this.timerCoverObj, 'timer_cover', 'Paragon 8145 Timer Cover (Click to toggle)');
        }
        asset.scene.traverse((o: THREE.Object3D) => {
          if (o instanceof THREE.Mesh) {
            o.castShadow = false;
            if (!o.userData?.kind) {
              o.userData = {
                kind: 'walkin_part',
                partKey,
                label: `${PART_LABELS[partKey]} (Click to remove / inspect)`
              };
              this.interactiveMeshes.push(o);
            }
          }
        });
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
        const heat = Math.max(0, Math.min(1, (w.surfaceTemps.condCoilF - 70) / 80));
        this.tmpColor.setRGB(0.2 + heat * 0.8, 0.15 + (1 - Math.abs(heat - 0.5) * 2) * 0.6, 0.8 - heat * 0.7);
        this.condCoilMat.color.copy(this.tmpColor);
      } else {
        const dirt = Math.max(0, Math.min(1, w.condCoilDirtyPct / 100));
        this.tmpColor.setRGB(0.75 - dirt * 0.36, 0.78 - dirt * 0.42, 0.80 - dirt * 0.48);
        this.condCoilMat.color.copy(this.tmpColor);
      }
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

    // Physical part swap states (mounted vs empty pulsing ghost socket vs staged new part box)
    const ghostPulse = 0.45 + 0.4 * Math.sin(elapsedSec * 5.5);
    this.ghostMat.color.set(this.highlightColorHex);
    this.ghostMat.emissive.set(this.highlightColorHex);
    this.ghostMat.emissiveIntensity = ghostPulse * Math.max(0.35, this.highlightBrightness);

    for (const partKey of WALKIN_SWAP_PART_KEYS) {
      const pp = snap.workspace.physicalParts[partKey];
      const mountedGrp = this.partGroups.get(partKey);
      const ghost = this.ghostSockets.get(partKey);
      const staged = this.stagedBoxes.get(partKey);
      const isRemoved = pp?.mountedState === 'removed';
      if (mountedGrp) mountedGrp.visible = !isRemoved;
      if (ghost) ghost.visible = isRemoved;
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
    if (key in PART_WORLD_POS) {
      out.copy(PART_WORLD_POS[key as WalkinSwapPartKey]);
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
