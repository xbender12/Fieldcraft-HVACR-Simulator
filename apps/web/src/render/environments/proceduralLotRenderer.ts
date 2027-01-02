import * as THREE from 'three';
import {
  ClutterBinPhysicsWorld,
  type BinColliderAabb,
  type BinCollisionEvent,
  type ClutterBinBody,
  type GeneratedPropertyLot,
  type LotPropInstance
} from '@hvac/sim-career';
import type { ModelRegistry } from '../modelRegistry.js';
import { mergeVertexColoredParts, type VertexColoredPart } from '../meshBatcher.js';
import { disposeObjectSubtree } from '../disposal.js';
import type { YardBiomePalette } from './atmosphereController.js';

type InstancedPropId = LotPropInstance['propId'];

interface ModularPropGroup {
  mesh: THREE.InstancedMesh;
  propId: InstancedPropId;
  tintableCanopy?: boolean;
  baseColor: THREE.Color;
}

const INSTANCED_PROP_IDS: readonly InstancedPropId[] = [
  'fern_a',
  'fern_b',
  'fern_c',
  'shrub_desert',
  'shrub_lush',
  'tree_canopy',
  'stepping_stone_a',
  'stepping_stone_b',
  'landscape_brick',
  'wood_plank',
  'boulder_small'
];

function extractSingleMaterialColor(obj: THREE.Mesh): THREE.Color {
  const m = Array.isArray(obj.material) ? obj.material[0] : obj.material;
  if (m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshBasicMaterial) {
    return m.color.clone();
  }
  return new THREE.Color(0xffffff);
}

/**
 * Merges every Mesh inside a loaded glTF scene subtree into a single vertex-colored mesh
 * (respecting `KHR_mesh_quantization` via `mergeVertexColoredParts`).
 */
function collapseSceneToSingleMesh(
  root: THREE.Object3D,
  opts: { name: string; roughness: number; metalness: number; forceDoubleSide?: boolean }
): THREE.Mesh | null {
  root.updateMatrixWorld(true);
  // Preserve `root`'s own scale (critical for KHR_mesh_quantization nodes like KEYPAD_BOX=0.08475 & DOOR_LEAF=1.05!)
  const rootPos = new THREE.Vector3();
  const rootQuat = new THREE.Quaternion();
  const rootScale = new THREE.Vector3();
  root.matrixWorld.decompose(rootPos, rootQuat, rootScale);
  const invRoot = new THREE.Matrix4().compose(rootPos, rootQuat, new THREE.Vector3(1, 1, 1)).invert();
  const parts: VertexColoredPart[] = [];
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const rel = new THREE.Matrix4().multiplyMatrices(invRoot, obj.matrixWorld);
    parts.push({
      geo: obj.geometry,
      color: extractSingleMaterialColor(obj),
      matrix: rel
    });
  });
  if (parts.length === 0) return null;
  const mergedGeo = mergeVertexColoredParts(parts);
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: opts.roughness,
    metalness: opts.metalness,
    envMapIntensity: 0.65,
    side: opts.forceDoubleSide ? THREE.DoubleSide : THREE.FrontSide
  });
  const mesh = new THREE.Mesh(mergedGeo, mat);
  mesh.name = opts.name;
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Lightweight, instanced 3D renderer for `GeneratedPropertyLot` (`v0.15.0` Pass 2).
 * - Batches ALL repeated foliage, pavers, bricks, planks & boulders into `THREE.InstancedMesh`
 *   so every generated property stays strictly `<= 45` draw calls.
 * - Merges architectural slabs (street, driveway, garage/corral walls, mulch beds, fences)
 *   into 1 static draw call (`ProceduralLotStatic_Matte`).
 * - Hosts interactive hinged `yard_gate` / `commercial_door_keypad` + `KEYPAD_BOX` LED.
 * - Drives `ClutterBinPhysicsWorld` with instanced `clutter_bin_a` & `clutter_bin_b` meshes,
 *   walk-bump kicks, and mouse grab & toss momentum.
 * - Does NOT alter `ModelRegistry.SHARED_MODEL_URLS` (`totalExpected: 33` preserved).
 */
export class ProceduralLotRenderer {
  public readonly root = new THREE.Group();
  public readonly interactiveMeshes: THREE.Object3D[] = [];
  public readonly occluderMeshes: THREE.Object3D[] = [];

  private readonly lotGroup = new THREE.Group();
  private readonly instancedGroups: ModularPropGroup[] = [];
  private staticPropsMesh: THREE.Mesh | null = null;
  private foliagePropsMesh: THREE.Mesh | null = null;
  private binInstA: THREE.InstancedMesh | null = null;
  private binInstB: THREE.InstancedMesh | null = null;
  private binAIds: string[] = [];
  private binBIds: string[] = [];

  private vanMesh: THREE.Mesh | null = null;
  private gatePivot: THREE.Group | null = null;
  private doorPivot: THREE.Group | null = null;
  private keypadLedMat: THREE.MeshStandardMaterial | null = null;
  private staticSlabMesh: THREE.Mesh | null = null;
  private fixedLadderMesh: THREE.Object3D | null = null;
  private vanLadderStowedMesh: THREE.Object3D | null = null;
  private extLadderDeployedMesh: THREE.Object3D | null = null;
  private ladderDropZoneMesh: THREE.Mesh | null = null;
  private walkinExhaustInst: THREE.InstancedMesh | null = null;
  private walkinDecoyMeshes: THREE.Object3D[] = [];
  private activeLadderState: 'on_van' | 'carrying' | 'deployed' | 'fixed' = 'fixed';

  private lot: GeneratedPropertyLot | null = null;
  private physics = new ClutterBinPhysicsWorld();
  private gateOpen = false;
  private doorUnlocked = false;
  private gateAngle = 0;
  private doorAngle = 0;
  private lastBiomePalette: YardBiomePalette | null = null;
  private culledForInterior = false;
  private active = false;
  private lastLoadedModularCount = 0;
  private loadGeneration = 0;

  private readonly _tmpMat = new THREE.Matrix4();
  private readonly _tmpPos = new THREE.Vector3();
  private readonly _tmpQuat = new THREE.Quaternion();
  private readonly _tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly _tmpScale = new THREE.Vector3();
  private readonly _yAxis = new THREE.Vector3(0, 1, 0);
  private readonly _tintColor = new THREE.Color();

  private glbCache = new Map<string, { scene: THREE.Group; dispose: () => void }>();
  private loadingPromise: Promise<void> | null = null;
  private disposed = false;

  constructor() {
    this.root.name = 'ProceduralLotRenderer';
    this.root.visible = false;
    this.root.add(this.lotGroup);
  }

  public isActive(): boolean {
    return this.active && this.lot !== null;
  }

  public getLot(): GeneratedPropertyLot | null {
    return this.lot;
  }

  public getLoadedModularCount(): number {
    return this.lastLoadedModularCount;
  }

  public isGateOpen(): boolean {
    return this.gateOpen;
  }

  public isDoorUnlocked(): boolean {
    return this.doorUnlocked;
  }

  public toggleGate(): boolean {
    if (!this.lot || this.lot.entryObstacle.kind !== 'yard_gate') return false;
    this.gateOpen = !this.gateOpen;
    return this.gateOpen;
  }

  public setGateOpen(open: boolean): void {
    this.gateOpen = open;
  }

  public unlockDoor(): boolean {
    if (!this.lot || this.lot.entryObstacle.kind !== 'commercial_door_keypad') return false;
    this.doorUnlocked = true;
    if (this.keypadLedMat) {
      this.keypadLedMat.color.setHex(0x22c55e);
      this.keypadLedMat.emissive.setHex(0x22c55e);
      this.keypadLedMat.emissiveIntensity = 1.4;
    }
    return true;
  }

  public getGrabbedBinId(): string | null {
    return this.physics.getGrabbedBinId();
  }

  public getBinIdFromHit(hitData: Record<string, unknown>, instanceId?: number): string | null {
    if (typeof instanceId !== 'number') return null;
    if (hitData.binGroup === 'a') return this.binAIds[instanceId] ?? null;
    if (hitData.binGroup === 'b') return this.binBIds[instanceId] ?? null;
    return null;
  }

  public grabBin(binId: string): boolean {
    return this.physics.grabBin(binId);
  }

  public updateGrabTarget(tx: number, ty: number, tz: number, dt: number): void {
    this.physics.updateGrabTarget(tx, ty, tz, dt, this.getBinPhysicsColliders());
  }

  public releaseGrab(overrideThrowVel?: { x: number; y: number; z: number }): void {
    this.physics.releaseGrab(overrideThrowVel);
  }

  public kickBin(binId: string, dirX: number, dirZ: number, strength = 3.8): boolean {
    const len = Math.max(0.001, Math.hypot(dirX, dirZ));
    return this.physics.applyImpulse(
      binId,
      (dirX / len) * strength,
      2.3,
      (dirZ / len) * strength,
      (dirZ / len) * 2.2,
      (-dirX / len) * 2.2
    );
  }

  public getBinStates(): Array<{
    id: string;
    propId: string;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    sleeping: boolean;
    grabbed: boolean;
  }> {
    return this.physics.bodies.map((b) => ({
      id: b.id,
      propId: b.propId,
      x: Number(b.x.toFixed(3)),
      y: Number(b.y.toFixed(3)),
      z: Number(b.z.toFixed(3)),
      vx: Number(b.vx.toFixed(3)),
      vy: Number(b.vy.toFixed(3)),
      vz: Number(b.vz.toFixed(3)),
      sleeping: b.sleeping,
      grabbed: b.grabbed
    }));
  }

  public applyPlayerBump(px: number, pz: number, pvx: number, pvz: number): BinCollisionEvent[] {
    if (!this.active || !this.lot) return [];
    return this.physics.applyPlayerBump(px, pz, pvx, pvz, 0.36);
  }

  public getWalkColliders(): BinColliderAabb[] {
    if (!this.active || !this.lot) return [];
    const list: BinColliderAabb[] = this.lot.staticColliders.map((c) => ({
      id: c.id,
      minX: c.minX,
      maxX: c.maxX,
      minZ: c.minZ,
      maxZ: c.maxZ,
      height: c.height
    }));

    // Closed gate or locked commercial door blocks walking straight through!
    const eo = this.lot.entryObstacle;
    const isBlocked =
      eo.kind === 'yard_gate' ? !this.gateOpen && this.gateAngle < 0.7 : !this.doorUnlocked && this.doorAngle < 0.7;
    if (isBlocked) {
      list.push({
        id: eo.kind,
        minX: eo.x - 0.08,
        maxX: eo.x + eo.width + 0.08,
        minZ: eo.z - 0.16,
        maxZ: eo.z + 0.16,
        height: 2.1
      });
    }
    return list;
  }

  private getBinPhysicsColliders(): BinColliderAabb[] {
    const list = this.getWalkColliders();
    if (this.lot && this.lot.lotKind === 'residential') {
      list.push({
        id: 'carrier_unit_pad',
        minX: -0.58,
        maxX: 0.58,
        minZ: -0.58,
        maxZ: 0.62,
        height: 0.9
      });
    }
    return list;
  }

  public setInteriorWorkModeCulled(culled: boolean): void {
    this.culledForInterior = culled;
    if (!this.active) {
      this.root.visible = false;
      return;
    }
    // Always hide distant exterior scatter & slabs during ultra-close bay views to guarantee <= 45 DC!
    if (this.lot?.isPitcoInterior) {
      // Pitco interior close-ups hide exterior alley meshes cleanly
      this.lotGroup.visible = !culled;
      return;
    }
    if (this.lot?.isWalkinCommercial) {
      // Never hide staticSlabMesh on Walk-In commercial lots (it owns building walls & roof deck!)
      if (this.staticSlabMesh) this.staticSlabMesh.visible = true;
      for (const grp of this.instancedGroups) {
        grp.mesh.visible = !culled;
      }
      if (this.foliagePropsMesh) this.foliagePropsMesh.visible = !culled;
      if (this.vanMesh) this.vanMesh.visible = !culled;
      if (this.binInstA) this.binInstA.visible = !culled;
      if (this.binInstB) this.binInstB.visible = !culled;
      return;
    }
    for (const grp of this.instancedGroups) {
      grp.mesh.visible = !culled;
    }
    if (this.staticPropsMesh) this.staticPropsMesh.visible = !culled;
    if (this.foliagePropsMesh) this.foliagePropsMesh.visible = !culled;
    if (this.vanMesh) this.vanMesh.visible = !culled;
    if (this.binInstA) this.binInstA.visible = !culled;
    if (this.binInstB) this.binInstB.visible = !culled;
    if (this.gatePivot) this.gatePivot.visible = !culled;
    if (this.doorPivot) this.doorPivot.visible = !culled;
    if (this.staticSlabMesh) this.staticSlabMesh.visible = !culled;
  }

  public deactivate(): void {
    this.active = false;
    this.lot = null;
    this.gateOpen = false;
    this.doorUnlocked = false;
    this.gateAngle = 0;
    this.doorAngle = 0;
    this.root.visible = false;
    this.clearBuiltLot();
    this.physics.reset([]);
  }

  public async preloadModularGlbs(registry: ModelRegistry): Promise<void> {
    if (this.disposed) return;
    if (this.loadingPromise) return this.loadingPromise;
    const allIds = [
      ...INSTANCED_PROP_IDS,
      'clutter_bin_a',
      'clutter_bin_b',
      'yard_gate',
      'commercial_door_keypad',
      'service_van'
    ];
    const rooftopIds = [
      'ext_ladder_stowed',
      'ext_ladder_deployed',
      'fixed_roof_ladder',
      'decoy_rtu',
      'decoy_condenser_a',
      'decoy_condenser_b',
      'roof_curb_exhaust'
    ];
    this.loadingPromise = (async () => {
      let loaded = 0;
      await Promise.all([
        ...allIds.map(async (id) => {
          if (this.glbCache.has(id)) {
            loaded++;
            return;
          }
          const url = `/models/modular/${id}.glb`;
          const asset = await registry.getSharedGlb(url);
          if (asset && !this.disposed) {
            this.glbCache.set(id, { scene: asset.scene, dispose: asset.dispose });
            loaded++;
          } else {
            asset?.dispose();
          }
        }),
        ...rooftopIds.map(async (id) => {
          if (this.glbCache.has(id)) return;
          const url = `/models/rooftop/${id}.glb`;
          const asset = await registry.getSharedGlb(url);
          if (asset && !this.disposed) {
            this.glbCache.set(id, { scene: asset.scene, dispose: asset.dispose });
          } else {
            asset?.dispose();
          }
        })
      ]);
      this.lastLoadedModularCount = loaded;
      // Rebuild immediately if a lot was queued before preload finished
      if (this.active && this.lot && !this.disposed) {
        this.rebuildMeshes(this.lot);
      }
    })();
    return this.loadingPromise;
  }

  public applyLot(lot: GeneratedPropertyLot, registry: ModelRegistry | null): void {
    this.lot = lot;
    this.active = true;
    this.gateOpen = false;
    this.doorUnlocked = false;
    this.gateAngle = 0;
    this.doorAngle = 0;
    this.culledForInterior = false;
    this.activeLadderState =
      lot.walkinLayout?.ladderType === 'fixed_roof_ladder' ? 'fixed' : 'on_van';
    this.root.visible = true;
    this.lotGroup.visible = true;

    this.physics.reset(lot.bins, {
      minX: lot.lotBounds.minX + 0.15,
      maxX: lot.lotBounds.maxX - 0.15,
      minZ: lot.isPitcoInterior ? 2.75 : lot.lotBounds.minZ + 0.15,
      maxZ: lot.lotBounds.maxZ - 0.25
    });

    if (registry && this.glbCache.size === 0) {
      void this.preloadModularGlbs(registry);
    }
    this.rebuildMeshes(lot);
    this.setInteriorWorkModeCulled(this.culledForInterior);
  }

  public applyBiomePalette(palette: YardBiomePalette): void {
    this.lastBiomePalette = palette;
    this.tintFoliageInstances(palette);
  }

  private tintFoliageInstances(palette: YardBiomePalette | null): void {
    if (!palette) return;
    const baseTint = new THREE.Color(palette.foliageTintHex);
    if (this.foliagePropsMesh) {
      (this.foliagePropsMesh.material as THREE.MeshStandardMaterial).color.copy(baseTint);
    }
    for (const grp of this.instancedGroups) {
      if (grp.propId === 'tree_canopy' && grp.tintableCanopy) {
        this._tintColor.copy(baseTint);
        const m = grp.mesh.material as THREE.MeshStandardMaterial;
        m.color.copy(this._tintColor);
      } else if (
        grp.propId === 'fern_a' ||
        grp.propId === 'fern_b' ||
        grp.propId === 'fern_c' ||
        grp.propId === 'shrub_lush' ||
        grp.propId === 'shrub_desert'
      ) {
        const m = grp.mesh.material as THREE.MeshStandardMaterial;
        m.color.copy(baseTint);
      }
    }
  }

  private clearBuiltLot(): void {
    disposeObjectSubtree(this.lotGroup);
    this.lotGroup.clear();
    this.instancedGroups.length = 0;
    this.staticPropsMesh = null;
    this.foliagePropsMesh = null;
    this.interactiveMeshes.length = 0;
    this.occluderMeshes.length = 0;
    this.binInstA = null;
    this.binInstB = null;
    this.binAIds = [];
    this.binBIds = [];
    this.vanMesh = null;
    this.gatePivot = null;
    this.doorPivot = null;
    this.keypadLedMat = null;
    this.staticSlabMesh = null;
    this.fixedLadderMesh = null;
    this.vanLadderStowedMesh = null;
    this.extLadderDeployedMesh = null;
    this.ladderDropZoneMesh = null;
    this.walkinExhaustInst = null;
    this.walkinDecoyMeshes.length = 0;
  }

  public syncWalkinLadderVisuals(ladderState: 'on_van' | 'carrying' | 'deployed' | 'fixed'): void {
    this.activeLadderState = ladderState;
    if (this.fixedLadderMesh) this.fixedLadderMesh.visible = ladderState === 'fixed';
    if (this.vanLadderStowedMesh) this.vanLadderStowedMesh.visible = ladderState === 'on_van';
    if (this.ladderDropZoneMesh) this.ladderDropZoneMesh.visible = ladderState === 'carrying';
    if (this.extLadderDeployedMesh) this.extLadderDeployedMesh.visible = ladderState === 'deployed';
  }

  public getWalkinLadderState(): 'on_van' | 'carrying' | 'deployed' | 'fixed' {
    return this.activeLadderState;
  }

  public getRooftopTargetCameraPose(): { pos: [number, number, number]; target: [number, number, number] } | null {
    const wl = this.lot?.walkinLayout;
    if (!wl) return null;
    const tgt = wl.roofUnits.find((u) => u.isTarget);
    if (!tgt) return null;
    return {
      pos: [tgt.x + 1.85, tgt.y + 1.65, tgt.z + 2.35],
      target: [tgt.x, tgt.y + 0.35, tgt.z]
    };
  }

  private buildWalkinRooftopKit(
    lot: GeneratedPropertyLot,
    staticParts: VertexColoredPart[],
    slabTempGeos: THREE.BufferGeometry[]
  ): void {
    const wl = lot.walkinLayout;
    if (!wl) return;
    const rr = wl.roofRect;
    const rw = rr.maxX - rr.minX;
    const rd = rr.maxZ - rr.minZ;
    const rcx = (rr.minX + rr.maxX) * 0.5;
    const rcz = (rr.minZ + rr.maxZ) * 0.5;

    const pushBox = (w: number, h: number, d: number, x: number, y: number, z: number, colorHex: number) => {
      const g = new THREE.BoxGeometry(w, h, d);
      slabTempGeos.push(g);
      const m = new THREE.Matrix4().makeTranslation(x, y, z);
      staticParts.push({ geo: g, color: new THREE.Color(colorHex), matrix: m });
    };

    // Flat TPO membrane roof deck + raised parapet walls (merged into 1 static slab mesh = +0 DC!)
    pushBox(rw, 0.14, rd, rcx, wl.roofY - 0.07, rcz, 0x9ca3af);
    pushBox(rw + 0.2, 0.42, 0.18, rcx, wl.roofY + 0.21, rr.minZ, 0x64748b);
    pushBox(rw + 0.2, 0.42, 0.18, rcx, wl.roofY + 0.21, rr.maxZ, 0x64748b);
    pushBox(0.18, 0.42, rd, rr.minX, wl.roofY + 0.21, rcz, 0x64748b);
    pushBox(0.18, 0.42, rd, rr.maxX, wl.roofY + 0.21, rcz, 0x64748b);

    // Line-set roof penetration curb directly above walk-in cooler box
    pushBox(0.28, 0.34, 0.28, wl.lineSetPenetration.x, wl.roofY + 0.17, wl.lineSetPenetration.z, 0x475569);
    // Insulated suction & liquid copper chase running toward target condenser
    const tgt = wl.roofUnits.find((u) => u.isTarget);
    if (tgt) {
      const lx = (wl.lineSetPenetration.x + tgt.x) * 0.5;
      const lz = (wl.lineSetPenetration.z + tgt.z) * 0.5;
      const len = Math.max(0.15, Math.hypot(tgt.x - wl.lineSetPenetration.x, tgt.z - wl.lineSetPenetration.z));
      pushBox(len, 0.09, 0.14, lx, wl.roofY + 0.09, lz, 0x1e293b);
    }

    // Instanced rooftop exhaust curbs (1 DC for all curbs!)
    const exhaustAsset = this.glbCache.get('roof_curb_exhaust');
    if (exhaustAsset && wl.roofExhaustCurbs.length > 0) {
      const collapsed = collapseSceneToSingleMesh(exhaustAsset.scene, {
        name: 'INST_ROOF_EXHAUST',
        roughness: 0.48,
        metalness: 0.52
      });
      if (collapsed) {
        const inst = new THREE.InstancedMesh(collapsed.geometry, collapsed.material, wl.roofExhaustCurbs.length);
        inst.castShadow = false;
        inst.receiveShadow = true;
        wl.roofExhaustCurbs.forEach((curb, idx) => {
          this._tmpPos.set(curb.x, wl.roofY, curb.z);
          this._tmpQuat.setFromAxisAngle(this._yAxis, curb.rotationY);
          this._tmpScale.set(1, 1, 1);
          this._tmpMat.compose(this._tmpPos, this._tmpQuat, this._tmpScale);
          inst.setMatrixAt(idx, this._tmpMat);
        });
        inst.instanceMatrix.needsUpdate = true;
        this.lotGroup.add(inst);
        this.walkinExhaustInst = inst;
      }
    }

    // Decoy rooftop units (non-target RTUs / comfort condensers)
    for (const u of wl.roofUnits) {
      if (u.isTarget) continue;
      const asset = this.glbCache.get(u.assetId);
      let mesh: THREE.Mesh | null = null;
      if (asset) {
        mesh = collapseSceneToSingleMesh(asset.scene, {
          name: `DECOY_${u.unitIdTag}`,
          roughness: 0.54,
          metalness: 0.36
        });
      }
      if (!mesh) {
        const fbGeo = new THREE.BoxGeometry(u.halfW * 2, 0.9, u.halfD * 2);
        fbGeo.translate(0, 0.45, 0);
        mesh = new THREE.Mesh(
          fbGeo,
          new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.6, metalness: 0.3 })
        );
      }
      mesh.position.set(u.x, u.y, u.z);
      mesh.rotation.y = u.rotationY;
      mesh.userData = {
        kind: 'rooftop_decoy',
        unitId: `${u.brandName} (${u.unitIdTag})`,
        label: `${u.brandName} (${u.unitIdTag}) — Inspect / Probe`
      };
      this.lotGroup.add(mesh);
      this.interactiveMeshes.push(mesh);
      this.walkinDecoyMeshes.push(mesh);
    }

    // Ladder access meshes (fixed wall ladder vs. van extension ladder flow)
    const ls = wl.ladderSpot;
    if (wl.ladderType === 'fixed_roof_ladder') {
      const fixedAsset = this.glbCache.get('fixed_roof_ladder');
      let fixedMesh: THREE.Mesh | null = null;
      if (fixedAsset) {
        fixedMesh = collapseSceneToSingleMesh(fixedAsset.scene, {
          name: 'FIXED_ROOF_LADDER',
          roughness: 0.45,
          metalness: 0.65
        });
      }
      if (!fixedMesh) {
        const g = new THREE.BoxGeometry(0.54, 4.2, 0.18);
        g.translate(0, 2.1, 0);
        fixedMesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45, metalness: 0.5 }));
      }
      fixedMesh.position.set(ls.x, 0, ls.z);
      fixedMesh.rotation.y = ls.rotationY;
      fixedMesh.userData = {
        kind: 'roof_ladder',
        action: 'climb',
        label: 'Fixed Roof Ladder — Click / [E] to Climb to Roof'
      };
      this.lotGroup.add(fixedMesh);
      this.interactiveMeshes.push(fixedMesh);
      // Full-frame zero-DC invisible raycast hitbox parented to ladder so visibility stays synced
      const hitMat = new THREE.MeshBasicMaterial();
      hitMat.visible = false;
      const hitBox = new THREE.Mesh(new THREE.BoxGeometry(0.66, 4.25, 0.36), hitMat);
      hitBox.position.set(0, 2.1, 0.06);
      hitBox.userData = { ...fixedMesh.userData };
      fixedMesh.add(hitBox);
      this.interactiveMeshes.push(hitBox);
      this.fixedLadderMesh = fixedMesh;
    } else {
      // Stowed extension ladder on Service Van roof rack
      const stowedAsset = this.glbCache.get('ext_ladder_stowed');
      let stowedMesh: THREE.Mesh | null = null;
      if (stowedAsset) {
        stowedMesh = collapseSceneToSingleMesh(stowedAsset.scene, {
          name: 'VAN_EXT_LADDER_STOWED',
          roughness: 0.5,
          metalness: 0.35
        });
      }
      if (!stowedMesh) {
        const g = new THREE.BoxGeometry(0.46, 0.14, 2.55);
        stowedMesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5 }));
      }
      stowedMesh.position.set(lot.vanPose.x, 2.26, lot.vanPose.z);
      stowedMesh.rotation.y = lot.vanPose.rotationY;
      stowedMesh.userData = {
        kind: 'van_ladder_stowed',
        action: 'grab',
        label: 'Extension Ladder (Van Rack) — Click / [E] to Grab'
      };
      this.lotGroup.add(stowedMesh);
      this.interactiveMeshes.push(stowedMesh);
      this.vanLadderStowedMesh = stowedMesh;

      // Grounded placement zone against exterior wall (shown while carrying)
      const dzGeo = new THREE.BoxGeometry(0.85, 0.04, 0.95);
      const dzMat = new THREE.MeshStandardMaterial({
        color: 0x22c55e,
        emissive: 0x16a34a,
        emissiveIntensity: 0.85,
        transparent: true,
        opacity: 0.6
      });
      const dzMesh = new THREE.Mesh(dzGeo, dzMat);
      dzMesh.position.set(ls.x, 0.03, ls.z + 0.52);
      dzMesh.userData = {
        kind: 'ladder_drop_zone',
        action: 'place',
        label: 'Roof-Access Wall — Click / [E] to Place Extension Ladder'
      };
      this.lotGroup.add(dzMesh);
      this.interactiveMeshes.push(dzMesh);
      this.ladderDropZoneMesh = dzMesh;

      // Deployed extension ladder snapped against roofline (OSHA 4:1 pitch)
      const depAsset = this.glbCache.get('ext_ladder_deployed');
      let depMesh: THREE.Mesh | null = null;
      if (depAsset) {
        depMesh = collapseSceneToSingleMesh(depAsset.scene, {
          name: 'EXT_LADDER_DEPLOYED',
          roughness: 0.5,
          metalness: 0.35
        });
      }
      if (!depMesh) {
        const g = new THREE.BoxGeometry(0.48, 4.25, 0.16);
        g.translate(0, 2.12, 0);
        g.rotateX(-0.24);
        depMesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5 }));
      }
      depMesh.position.set(ls.x, 0, ls.z + 0.54);
      depMesh.rotation.y = ls.rotationY;
      depMesh.userData = {
        kind: 'roof_ladder',
        action: 'climb',
        label: 'Deployed Extension Ladder — Click / [E] to Climb to Roof'
      };
      this.lotGroup.add(depMesh);
      this.interactiveMeshes.push(depMesh);
      // Full-frame zero-DC invisible hitbox parented to deployed ladder so visibility stays synced
      const hitMat = new THREE.MeshBasicMaterial();
      hitMat.visible = false;
      const hitBox = new THREE.Mesh(new THREE.BoxGeometry(0.66, 4.25, 0.36), hitMat);
      hitBox.position.set(0, 2.1, -0.12);
      hitBox.rotation.x = -0.24;
      hitBox.userData = { ...depMesh.userData };
      depMesh.add(hitBox);
      this.interactiveMeshes.push(hitBox);
      this.extLadderDeployedMesh = depMesh;
    }

    this.syncWalkinLadderVisuals(
      wl.ladderType === 'fixed_roof_ladder' ? 'fixed' : this.activeLadderState === 'fixed' ? 'on_van' : this.activeLadderState
    );
  }

  private rebuildMeshes(lot: GeneratedPropertyLot): void {
    this.loadGeneration++;
    this.clearBuiltLot();

    // 1. Collect Static Architectural Lot Slabs (street, driveway, walls, fences, mulch beds)
    const staticParts: VertexColoredPart[] = [];
    const foliageParts: VertexColoredPart[] = [];
    const idMat = new THREE.Matrix4();
    const slabTempGeos: THREE.BufferGeometry[] = [];
    this.collectStaticSlabParts(lot, staticParts, slabTempGeos, idMat);

    // 2. Service Van (`service_van.glb`, 1 DC)
    const vanAsset = this.glbCache.get('service_van');
    if (vanAsset) {
      const mesh = collapseSceneToSingleMesh(vanAsset.scene, {
        name: 'MODULAR_SERVICE_VAN',
        roughness: 0.44,
        metalness: 0.24
      });
      if (mesh) {
        mesh.castShadow = false;
        mesh.position.set(lot.vanPose.x, -0.015, lot.vanPose.z);
        mesh.rotation.y = lot.vanPose.rotationY;
        mesh.userData = {
          kind: 'service_van',
          label: 'Service Van — Click / [E] for Van Parts'
        };
        this.lotGroup.add(mesh);
        this.interactiveMeshes.push(mesh);
        this.occluderMeshes.push(mesh);
        this.vanMesh = mesh;
      }
    }

    // 3. Entry Obstacle (`yard_gate.glb` OR `commercial_door_keypad.glb`)
    if (lot.entryObstacle.kind === 'yard_gate') {
      this.buildYardGate(lot);
    } else {
      this.buildCommercialKeypadDoor(lot);
    }

    // 3b. Walk-In Cooler Restaurant Roof, Parapet, Exhaust Curbs, Decoys & Ladders
    if (lot.walkinLayout) {
      this.buildWalkinRooftopKit(lot, staticParts, slabTempGeos);
    }

    // 4. Append all static non-foliage modular kit instances into the SAME `ProceduralLotStatic_Matte` mesh (1 DC total!)
    //    and batch biome/season-tintable foliage into `ProceduralLot_Foliage_Tint` (1 DC).
    for (const p of lot.props) {
      const asset = this.glbCache.get(p.propId);
      if (!asset) continue;
      asset.scene.updateMatrixWorld(true);
      const inv = asset.scene.matrixWorld.clone().invert();
      this._tmpPos.set(p.x, p.y, p.z);
      this._tmpQuat.setFromAxisAngle(this._yAxis, p.rotationY);
      if (p.propId === 'wood_plank') {
        this._tmpScale.set(p.scale, 1, 1);
      } else {
        this._tmpScale.setScalar(p.scale);
      }
      this._tmpMat.compose(this._tmpPos, this._tmpQuat, this._tmpScale);

      const isFoliageProp = p.propId.startsWith('fern_') || p.propId.startsWith('shrub_');
      asset.scene.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        const mName = (Array.isArray(obj.material) ? obj.material[0]?.name : obj.material?.name) ?? '';
        const rel = new THREE.Matrix4().multiplyMatrices(inv, obj.matrixWorld);
        const worldMat = new THREE.Matrix4().multiplyMatrices(this._tmpMat, rel);
        const col = extractSingleMaterialColor(obj);
        const targetIsFoliage =
          isFoliageProp || (p.propId === 'tree_canopy' && (mName.includes('Canopy') || obj.name.includes('CANOPY')));
        if (targetIsFoliage) {
          foliageParts.push({ geo: obj.geometry, color: col, matrix: worldMat });
        } else {
          staticParts.push({ geo: obj.geometry, color: col, matrix: worldMat });
        }
      });
    }

    if (staticParts.length > 0) {
      const geo = mergeVertexColoredParts(staticParts);
      slabTempGeos.forEach((g) => g.dispose());
      const mat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.87,
        metalness: 0.03,
        envMapIntensity: 0.42
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = 'ProceduralLotStatic_Matte';
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      this.lotGroup.add(mesh);
      this.occluderMeshes.push(mesh);
      this.staticSlabMesh = mesh;
      this.staticPropsMesh = null;
    } else {
      slabTempGeos.forEach((g) => g.dispose());
    }

    if (foliageParts.length > 0) {
      const geo = mergeVertexColoredParts(foliageParts);
      const mat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.82,
        metalness: 0.02,
        envMapIntensity: 0.45,
        side: THREE.DoubleSide
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = 'ProceduralLot_Foliage_Tint';
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      this.lotGroup.add(mesh);
      this.foliagePropsMesh = mesh;
    }

    // 5. Instanced Playful Physics Clutter Bins (`clutter_bin_a`, `clutter_bin_b`)
    this.buildInstancedBins();
    this.tintFoliageInstances(this.lastBiomePalette);
  }

  private collectStaticSlabParts(
    lot: GeneratedPropertyLot,
    parts: VertexColoredPart[],
    tmpGeos: THREE.BufferGeometry[],
    idMat: THREE.Matrix4
  ): void {

    const addBox = (
      w: number,
      h: number,
      d: number,
      cx: number,
      topY: number,
      cz: number,
      colorHex: string | number
    ) => {
      const g = new THREE.BoxGeometry(w, h, d);
      g.translate(cx, topY - h * 0.5, cz);
      tmpGeos.push(g);
      parts.push({ geo: g, color: new THREE.Color(colorHex).getHex(), matrix: idMat });
    };

    // Street strip
    const st = lot.streetRect;
    addBox(st.maxX - st.minX, 0.04, st.maxZ - st.minZ, (st.minX + st.maxX) * 0.5, -0.022, (st.minZ + st.maxZ) * 0.5, '#3b424c');
    // Surrounding commercial lot apron so blue skybox never shows around planters/door/walls (+0 DC merged)
    if (lot.lotKind === 'commercial') {
      addBox(24, 0.05, 22, 0, -0.028, 3.8, '#4a525d');
      // Dark steel threshold bar flush under commercial service door
      addBox(lot.entryObstacle.width + 0.14, 0.032, 0.24, lot.entryObstacle.openingCenterX, 0.016, lot.entryObstacle.z, '#1f2937');
    }
    // Driveway / Loading alley pad
    const dr = lot.drivewayRect;
    addBox(dr.maxX - dr.minX, 0.036, dr.maxZ - dr.minZ, (dr.minX + dr.maxX) * 0.5, -0.015, (dr.minZ + dr.maxZ) * 0.5, lot.lotKind === 'commercial' ? '#5e656f' : '#959ea8');

    // Architectural building masses (garage wing / commercial walls — zero floating slabs!)
    for (const b of lot.buildingRects) {
      if (lot.isPitcoInterior && b.id === 'kitchen_north') continue; // kitchen layout already owns indoor rear wall
      // Step house_main / comm_main back behind yard_house_wall.glb (Z=-0.58) so zero Z-fighting hits siding, sconces, or disconnect!
      const maxZ = b.id === 'house_main' || b.id === 'comm_main' ? b.maxZ - 0.18 : b.maxZ;
      addBox(
        b.maxX - b.minX,
        2.85,
        maxZ - b.minZ,
        (b.minX + b.maxX) * 0.5,
        2.83,
        (b.minZ + maxZ) * 0.5,
        lot.buildingTintHex
      );
      // Roof cap / fascia trim
      addBox(
        b.maxX - b.minX + 0.14,
        0.18,
        maxZ - b.minZ + 0.14,
        (b.minX + b.maxX) * 0.5,
        2.95,
        (b.minZ + maxZ) * 0.5,
        lot.trimTintHex
      );
    }

    // Perimeter fence segments (cedar posts + rails) or commercial alley wall segments
    for (const seg of lot.fenceSegments) {
      const dx = seg.endX - seg.startX;
      const dz = seg.endZ - seg.startZ;
      const len = Math.hypot(dx, dz);
      if (len < 0.08) continue;
      const angle = Math.atan2(dz, dx);
      const thickness = lot.lotKind === 'commercial' ? 0.16 : 0.075;
      const g = new THREE.BoxGeometry(len, seg.height, thickness);
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3((seg.startX + seg.endX) * 0.5, seg.height * 0.5 - 0.02, (seg.startZ + seg.endZ) * 0.5),
        new THREE.Quaternion().setFromAxisAngle(this._yAxis, -angle),
        new THREE.Vector3(1, 1, 1)
      );
      tmpGeos.push(g);
      parts.push({
        geo: g,
        color: new THREE.Color(lot.lotKind === 'commercial' ? lot.buildingTintHex : '#8c6139').getHex(),
        matrix: m
      });
      if (lot.lotKind === 'residential') {
        // Add crisp cedar fence end & intermediate posts + top cap rail (+0 DC merged!)
        const capGeo = new THREE.BoxGeometry(len + 0.04, 0.06, 0.11);
        const capMat = new THREE.Matrix4().compose(
          new THREE.Vector3((seg.startX + seg.endX) * 0.5, seg.height - 0.01, (seg.startZ + seg.endZ) * 0.5),
          new THREE.Quaternion().setFromAxisAngle(this._yAxis, -angle),
          new THREE.Vector3(1, 1, 1)
        );
        tmpGeos.push(capGeo);
        parts.push({ geo: capGeo, color: new THREE.Color('#6b4827').getHex(), matrix: capMat });
        const postCount = Math.max(2, Math.floor(len / 2.2) + 1);
        for (let i = 0; i < postCount; i++) {
          const t = postCount === 1 ? 0 : i / (postCount - 1);
          const pGeo = new THREE.BoxGeometry(0.11, seg.height + 0.08, 0.11);
          pGeo.translate(seg.startX + dx * t, seg.height * 0.5, seg.startZ + dz * t);
          tmpGeos.push(pGeo);
          parts.push({ geo: pGeo, color: new THREE.Color('#5a3b1f').getHex(), matrix: idMat });
        }
      }
    }

    // Mulch soil bed bases inside garden beds
    for (const bed of lot.gardenBeds) {
      const r = bed.rect;
      addBox(r.maxX - r.minX, 0.026, r.maxZ - r.minZ, (r.minX + r.maxX) * 0.5, -0.016, (r.minZ + r.maxZ) * 0.5, '#594230');
    }

    // Extended walkway base gravel strip connecting driveway -> entry -> pad on residential lots
    if (lot.lotKind === 'residential') {
      for (const w of lot.walkwayRects) {
        addBox(w.maxX - w.minX, 0.016, w.maxZ - w.minZ, (w.minX + w.maxX) * 0.5, -0.023, (w.minZ + w.maxZ) * 0.5, '#a8a296');
      }
    }
  }

  private buildYardGate(lot: GeneratedPropertyLot): void {
    const asset = this.glbCache.get('yard_gate');
    const pivot = new THREE.Group();
    pivot.name = 'YARD_GATE_PIVOT';
    pivot.position.set(lot.entryObstacle.x, 0, lot.entryObstacle.z);

    if (asset) {
      const gateMesh = collapseSceneToSingleMesh(asset.scene, {
        name: 'MODULAR_YARD_GATE',
        roughness: 0.72,
        metalness: 0.16
      });
      if (gateMesh) {
        gateMesh.castShadow = false;
        // Align hinge edge cleanly to local X=0 and base cleanly to Y=0 (post-quantize center offset)
        gateMesh.geometry.computeBoundingBox();
        if (gateMesh.geometry.boundingBox) {
          gateMesh.position.x = -gateMesh.geometry.boundingBox.min.x;
          gateMesh.position.y = -gateMesh.geometry.boundingBox.min.y;
        }
        gateMesh.userData = {
          kind: 'yard_gate',
          label: 'Side-Yard Gate — Click / [E] to Unlatch'
        };
        pivot.add(gateMesh);
        this.interactiveMeshes.push(gateMesh);
        this.occluderMeshes.push(gateMesh);
      }
    } else {
      const fbGeo = new THREE.BoxGeometry(lot.entryObstacle.width, 1.85, 0.06);
      fbGeo.translate(lot.entryObstacle.width * 0.5, 0.925, 0);
      const fbMat = new THREE.MeshStandardMaterial({ color: 0x8c6139, roughness: 0.8 });
      const fb = new THREE.Mesh(fbGeo, fbMat);
      fb.userData = { kind: 'yard_gate', label: 'Side-Yard Gate — Click / [E] to Unlatch' };
      pivot.add(fb);
      this.interactiveMeshes.push(fb);
    }

    this.lotGroup.add(pivot);
    this.gatePivot = pivot;
  }

  private buildCommercialKeypadDoor(lot: GeneratedPropertyLot): void {
    const eo = lot.entryObstacle;
    const pivot = new THREE.Group();
    pivot.name = 'COMMERCIAL_DOOR_PIVOT';
    pivot.position.set(eo.x, 0, eo.z);

    const asset = this.glbCache.get('commercial_door_keypad');
    if (asset) {
      asset.scene.updateMatrixWorld(true);
      const doorNode = asset.scene.getObjectByName('DOOR_LEAF');
      const kpNode = asset.scene.getObjectByName('KEYPAD_BOX');

      if (doorNode) {
        const doorMesh = collapseSceneToSingleMesh(doorNode, {
          name: 'MODULAR_COMMERCIAL_DOOR',
          roughness: 0.44,
          metalness: 0.48
        });
        if (doorMesh) {
          doorMesh.geometry.computeBoundingBox();
          if (doorMesh.geometry.boundingBox) {
            doorMesh.position.x = -doorMesh.geometry.boundingBox.min.x;
            doorMesh.position.y = -doorMesh.geometry.boundingBox.min.y - 0.015;
          }
          doorMesh.userData = {
            kind: 'commercial_door',
            label: 'Service Door (Use Keypad)'
          };
          pivot.add(doorMesh);
          this.interactiveMeshes.push(doorMesh);
          this.occluderMeshes.push(doorMesh);
        }
      }

      if (kpNode) {
        const kpMesh = collapseSceneToSingleMesh(kpNode, {
          name: 'MODULAR_KEYPAD_BOX',
          roughness: 0.56,
          metalness: 0.28
        });
        if (kpMesh) {
          kpMesh.position.set(eo.x + eo.width + 0.14, 1.28, eo.z + 0.08);
          kpMesh.userData = {
            kind: 'keypad_box',
            label: 'Door Keypad — Click / [E] to Enter Code',
            accessCode: eo.accessCode ?? '0000'
          };
          this.lotGroup.add(kpMesh);
          this.interactiveMeshes.push(kpMesh);
        }
      }
    } else {
      const fbGeo = new THREE.BoxGeometry(eo.width, 2.1, 0.06);
      fbGeo.translate(eo.width * 0.5, 1.05, 0);
      const fbMat = new THREE.MeshStandardMaterial({ color: 0x505d6b, roughness: 0.48, metalness: 0.45 });
      const fb = new THREE.Mesh(fbGeo, fbMat);
      fb.userData = { kind: 'commercial_door', label: 'Service Door (Use Keypad)' };
      pivot.add(fb);
      this.interactiveMeshes.push(fb);
    }

    // Crisp status LED indicator (Red locked -> Green unlocked)
    const ledGeo = new THREE.BoxGeometry(0.045, 0.022, 0.014);
    const ledMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 1.35,
      roughness: 0.25
    });
    const ledMesh = new THREE.Mesh(ledGeo, ledMat);
    ledMesh.position.set(eo.x + eo.width + 0.14, 1.345, eo.z + 0.118);
    ledMesh.userData = {
      kind: 'keypad_box',
      label: 'Door Keypad — Click / [E] to Enter Code',
      accessCode: eo.accessCode ?? '0000'
    };
    this.lotGroup.add(ledMesh);
    this.interactiveMeshes.push(ledMesh);
    this.keypadLedMat = ledMat;

    this.lotGroup.add(pivot);
    this.doorPivot = pivot;
  }

  private buildInstancedBins(): void {
    const binsA = this.physics.bodies.filter((b) => b.propId === 'clutter_bin_a');
    const binsB = this.physics.bodies.filter((b) => b.propId === 'clutter_bin_b');
    this.binAIds = binsA.map((b) => b.id);
    this.binBIds = binsB.map((b) => b.id);

    const buildGroup = (
      bodies: ClutterBinBody[],
      assetId: 'clutter_bin_a' | 'clutter_bin_b',
      binGroup: 'a' | 'b',
      label: string
    ): THREE.InstancedMesh | null => {
      if (bodies.length === 0) return null;
      const asset = this.glbCache.get(assetId);
      if (!asset) return null;
      const collapsed = collapseSceneToSingleMesh(asset.scene, {
        name: `INST_${assetId.toUpperCase()}`,
        roughness: 0.64,
        metalness: 0.06
      });
      if (!collapsed) return null;
      // Center geometry vertically around body center so physics tumble rotates naturally around COM
      collapsed.geometry.computeBoundingBox();
      if (collapsed.geometry.boundingBox) {
        const halfH = bodies[0].halfH;
        collapsed.geometry.translate(0, -halfH, 0);
      }
      const inst = new THREE.InstancedMesh(collapsed.geometry, collapsed.material, bodies.length);
      inst.name = `INST_${assetId.toUpperCase()}`;
      inst.castShadow = false;
      inst.receiveShadow = true;
      inst.userData = {
        kind: 'clutter_bin',
        binGroup,
        label
      };
      this.lotGroup.add(inst);
      this.interactiveMeshes.push(inst);
      return inst;
    };

    this.binInstA = buildGroup(
      binsA,
      'clutter_bin_a',
      'a',
      'Storage Tote — Click to Kick / Hold to Toss'
    );
    this.binInstB = buildGroup(
      binsB,
      'clutter_bin_b',
      'b',
      'Roll-Cart Bin — Click to Kick / Hold to Toss'
    );
    this.syncBinMatrices(true);
  }

  private syncBinMatrices(force = false): void {
    if (!force && !this.physics.hasAwakeBodies()) return;
    const writeGroup = (inst: THREE.InstancedMesh | null, ids: string[]) => {
      if (!inst) return;
      for (let i = 0; i < ids.length; i++) {
        const b = this.physics.getBody(ids[i]);
        if (!b) continue;
        this._tmpPos.set(b.x, b.y, b.z);
        this._tmpEuler.set(b.rx, b.ry, b.rz);
        this._tmpQuat.setFromEuler(this._tmpEuler);
        this._tmpScale.set(1, 1, 1);
        this._tmpMat.compose(this._tmpPos, this._tmpQuat, this._tmpScale);
        inst.setMatrixAt(i, this._tmpMat);
      }
      inst.instanceMatrix.needsUpdate = true;
    };
    writeGroup(this.binInstA, this.binAIds);
    writeGroup(this.binInstB, this.binBIds);
  }

  public update(dt: number): BinCollisionEvent[] {
    if (!this.active || !this.lot) return [];

    // Smooth gate/door swing animation
    if (this.gatePivot) {
      const target = this.gateOpen ? -Math.PI * 0.58 : 0;
      if (Math.abs(this.gateAngle - target) > 0.002) {
        this.gateAngle += (target - this.gateAngle) * Math.min(1, dt * 6.5);
        this.gatePivot.rotation.y = this.gateAngle;
      }
    }
    if (this.doorPivot) {
      const target = this.doorUnlocked ? -Math.PI * 0.58 : 0;
      if (Math.abs(this.doorAngle - target) > 0.002) {
        this.doorAngle += (target - this.doorAngle) * Math.min(1, dt * 5.2);
        this.doorPivot.rotation.y = this.doorAngle;
      }
    }

    const wasAwake = this.physics.hasAwakeBodies();
    const events = this.physics.step(dt, this.getBinPhysicsColliders());
    if (wasAwake || this.physics.hasAwakeBodies()) {
      this.syncBinMatrices(true);
    }
    return events;
  }

  public dispose(): void {
    this.disposed = true;
    this.clearBuiltLot();
    for (const entry of this.glbCache.values()) {
      entry.dispose();
    }
    this.glbCache.clear();
  }
}
