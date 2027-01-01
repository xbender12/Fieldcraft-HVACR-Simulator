import * as THREE from 'three';
import type { PhysicalPartState, SimSnapshot } from '@hvac/schema';
import { mergeVertexColoredParts, type VertexColoredPart } from '../meshBatcher.js';
import { disposeObjectSubtree } from '../disposal.js';

export interface SolidAabb {
  id: string;
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
}

export interface SwapColliderOptions {
  /** Whether the appliance's service panel / control door is open (hollow bay). */
  bayOpen: boolean;
  /** Whether the Tool Bag and rubber work mat are placed in the work zone. */
  bagPlaced: boolean;
  /** Optional extra flag preserved for Carrier backwards compatibility. */
  disconnectDoorOpen?: boolean;
}

export interface SwapPartSpec<K extends string = string> {
  key: K;
  displayName: string;
  shortName: string;
  partId: string;
  ghostKey: string;
  newKey: string;
  oldKey: string;
  socketPos: readonly [number, number, number];
  newRestPos: readonly [number, number, number];
  oldRestPos: readonly [number, number, number];
  halfExtents: readonly [number, number, number];
  snapRadius: number;
  ghostShape: 'box' | 'cylinder';
  ghostSize: readonly [number, number, number];
  /** Optional local pull-out offset applied when animating old part out of bay (defaults to [0, +0.02, +0.14]). */
  pullOutOffset?: readonly [number, number, number];
  /** Optional material overrides for the staged new part mesh. */
  roughness?: number;
  metalness?: number;
}

export interface PartSwapDebugState<K extends string = string> {
  newBoxVisible: boolean;
  oldMatVisible: boolean;
  stagedParts: K[];
  removedParts: K[];
  settledOldParts: K[];
  selectedPart: K | null;
  draggingPart: K | null;
  dragWorldPos: [number, number, number] | null;
  inSnapRange: boolean;
  animatingSnapPart: K | null;
  animatingDropPart: K | null;
  ghostSocketsVisible: K[];
}

export interface PartSwapClampBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface PartSwapControllerConfig<K extends string> {
  rootName: string;
  traysMeshName: string;
  partKeys: readonly K[];
  specs: Record<K, SwapPartSpec<K>>;
  newBoxPos: readonly [number, number, number];
  newBoxSize: readonly [number, number, number];
  oldMatPos: readonly [number, number, number];
  oldMatSize: readonly [number, number, number];
  dragPlanePoint: readonly [number, number, number];
  clampBounds: PartSwapClampBounds;
  /** If true, staged box, salvage mat & parts remain grounded even when the Tool Bag has not been placed yet. */
  allowStageWithoutBag?: boolean;
  /** Optional base Y offset when staging directly on floor (`!bagPlaced`) vs rubber work mat (`bagPlaced`). */
  floorTrayY?: number;
  /** Optional tablet hint text shown on empty ghost socket hover label. */
  orderHint?: string;
  getGroundElevation: (x: number, z: number, opts: SwapColliderOptions) => number;
  getSolidColliders: (opts: SwapColliderOptions) => SolidAabb[];
  buildNewPartGeometry: (key: K) => THREE.BufferGeometry;
  appendOldPartGeometry: (
    key: K,
    offset: THREE.Vector3,
    parts: VertexColoredPart[],
    temps: THREE.BufferGeometry[]
  ) => void;
}

/**
 * Pure 2-pass Minkowski-expanded minimum-penetration push-out + ground/wall clamping
 * so dragged parts slide naturally around solid surfaces and never clip or sink.
 */
export function clampPartAgainstCollidersWithEnv(
  pos: THREE.Vector3,
  halfExtents: readonly [number, number, number],
  opts: SwapColliderOptions,
  colliders: readonly SolidAabb[],
  bounds: PartSwapClampBounds,
  getGroundElevation: (x: number, z: number, opts: SwapColliderOptions) => number,
  out: THREE.Vector3
): THREE.Vector3 {
  out.copy(pos);
  const hx = halfExtents[0];
  const hy = halfExtents[1];
  const hz = halfExtents[2];

  out.x = THREE.MathUtils.clamp(out.x, bounds.minX + hx, bounds.maxX - hx);
  out.y = THREE.MathUtils.clamp(out.y, bounds.minY, bounds.maxY);
  out.z = THREE.MathUtils.clamp(out.z, bounds.minZ + hz, bounds.maxZ - hz);

  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < colliders.length; i++) {
      const box = colliders[i];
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
        if (pushNegZ < bestPen && box.id !== 'house_wall' && box.id !== 'kitchen_back_wall') {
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

  const groundY = getGroundElevation(out.x, out.z, opts);
  if (out.y < groundY + hy) out.y = groundY + hy;
  if (out.z < bounds.minZ + hz) out.z = bounds.minZ + hz;
  return out;
}

interface SnapAnim<K extends string> {
  part: K;
  from: THREE.Vector3;
  to: THREE.Vector3;
  t: number;
  duration: number;
  onComplete?: (part: K) => void;
}

interface DropAnim<K extends string> {
  part: K;
  pos: THREE.Vector3;
  vy: number;
  target: THREE.Vector3;
  bounced: boolean;
  onLand?: (part: K) => void;
}

interface PullAnim<K extends string> {
  part: K;
  from: THREE.Vector3;
  pullOut: THREE.Vector3;
  to: THREE.Vector3;
  t: number;
  duration: number;
}

/**
 * Shared parameterized physical part-swap controller reused across appliances (Carrier 24SCA536
 * & Pitco SG14). Handles grounded staging box + amber salvage mat merged into <= 1 DC,
 * animated old-part pull-out arc, pulsing emerald Ghost Sockets, 2-pass Minkowski AABB
 * collision-clamped drag-and-drop, magnetic snap-in, gravity drop, and click-to-snap fallback.
 */
export class PhysicalPartSwapController<K extends string> {
  public readonly root = new THREE.Group();
  private readonly cfg: PartSwapControllerConfig<K>;
  private swapTraysMesh: THREE.Mesh | null = null;
  private readonly swapTraysMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.78,
    metalness: 0.14
  });
  private newBoxVisibleFlag = false;
  private oldMatVisibleFlag = false;
  private lastSwapTraysKey = '';
  private readonly stagedMeshes = {} as Record<K, THREE.Mesh>;
  private readonly stagedMats = {} as Record<K, THREE.MeshStandardMaterial>;
  private readonly flyingOldMeshes = {} as Record<K, THREE.Mesh>;
  private readonly ghostSocketMeshes = {} as Record<K, THREE.Mesh>;
  private readonly ghostSocketMats = {} as Record<K, THREE.MeshStandardMaterial>;
  private readonly interactiveMeshesList: THREE.Object3D[] = [];

  private readonly prevMountedState = {} as Record<K, 'original' | 'removed' | 'new_installed'>;
  private readonly stagedSet = new Set<K>();
  private readonly removedSet = new Set<K>();
  private readonly settledOldSet = new Set<K>();
  private hasSyncedOnce = false;
  private lastBagPlaced = false;

  private selectedPart: K | null = null;
  private draggingPart: K | null = null;
  private inSnapRange = false;
  private snapAnim: SnapAnim<K> | null = null;
  private dropAnim: DropAnim<K> | null = null;
  private pullAnims: PullAnim<K>[] = [];

  private highlightTargetKey: string | null = null;
  private highlightColorHex = '#00E5FF';
  private highlightBrightness = 1.0;

  // Reusable zero-GC scratch math fields
  private readonly _dragPlane = new THREE.Plane();
  private readonly _dragPlaneNormal = new THREE.Vector3();
  private readonly _dragPlanePoint = new THREE.Vector3();
  private readonly _rawHit = new THREE.Vector3();
  private readonly _clampedPos = new THREE.Vector3();
  private readonly _dragTarget = new THREE.Vector3();
  private readonly _socketVec = new THREE.Vector3();
  private readonly _rayClosest = new THREE.Vector3();
  private readonly _arcPos = new THREE.Vector3();
  private readonly _tmpColor = new THREE.Color();
  private readonly _restOffset = new THREE.Vector3();

  constructor(cfg: PartSwapControllerConfig<K>) {
    this.cfg = cfg;
    this.root.name = cfg.rootName;
    this._dragPlanePoint.set(cfg.dragPlanePoint[0], cfg.dragPlanePoint[1], cfg.dragPlanePoint[2]);

    for (const key of cfg.partKeys) {
      const spec = cfg.specs[key];
      this.prevMountedState[key] = 'original';

      const mat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: spec.roughness ?? 0.44,
        metalness: spec.metalness ?? 0.28
      });
      const mesh = new THREE.Mesh(cfg.buildNewPartGeometry(key), mat);
      mesh.name = `STAGED_NEW_${String(key).toUpperCase()}`;
      mesh.position.set(spec.newRestPos[0], spec.newRestPos[1], spec.newRestPos[2]);
      mesh.castShadow = false;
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

      const oldParts: VertexColoredPart[] = [];
      const oldTemps: THREE.BufferGeometry[] = [];
      cfg.appendOldPartGeometry(key, this._restOffset.set(0, 0, 0), oldParts, oldTemps);
      const oldGeo = mergeVertexColoredParts(oldParts);
      oldTemps.forEach((g) => g.dispose());
      const oldMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.20 });
      const flyOld = new THREE.Mesh(oldGeo, oldMat);
      flyOld.name = `OLD_FLY_${String(key).toUpperCase()}`;
      flyOld.castShadow = false;
      flyOld.visible = false;
      this.flyingOldMeshes[key] = flyOld;
      this.root.add(flyOld);

      const gMat = new THREE.MeshStandardMaterial({
        color: 0x22c55e,
        emissive: 0x10b981,
        emissiveIntensity: 1.05,
        transparent: true,
        opacity: 0.66,
        roughness: 0.25,
        metalness: 0.05,
        depthWrite: false
      });
      const gGeo =
        spec.ghostShape === 'cylinder'
          ? new THREE.CylinderGeometry(spec.ghostSize[0], spec.ghostSize[0], spec.ghostSize[1], 20)
          : new THREE.BoxGeometry(spec.ghostSize[0], spec.ghostSize[1], spec.ghostSize[2]);
      const gMesh = new THREE.Mesh(gGeo, gMat);
      gMesh.name = `${String(key).toUpperCase()}_GHOST_SOCKET`;
      gMesh.position.set(spec.socketPos[0], spec.socketPos[1], spec.socketPos[2]);
      gMesh.renderOrder = 4;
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

  private getTrayDeltaY(bagPlaced: boolean): number {
    if (bagPlaced || !this.cfg.allowStageWithoutBag || this.cfg.floorTrayY === undefined) return 0;
    return this.cfg.floorTrayY - this.cfg.newBoxPos[1];
  }

  public getInteractiveMeshes(): THREE.Object3D[] {
    return this.interactiveMeshesList;
  }

  public getStagedMesh(part: K): THREE.Mesh {
    return this.stagedMeshes[part];
  }

  public hasPart(part: string): part is K {
    return part in this.cfg.specs;
  }

  public setHighlightConfig(colorHex: string, brightness: number): void {
    this.highlightColorHex = colorHex;
    this.highlightBrightness = THREE.MathUtils.clamp(Number.isFinite(brightness) ? brightness : 1.0, 0.25, 2.0);
  }

  public setHighlightTarget(key: string | null): void {
    this.highlightTargetKey = key;
    for (const k of this.cfg.partKeys) {
      const spec = this.cfg.specs[k];
      if (key !== spec.newKey && this.selectedPart !== k) {
        this.stagedMats[k].emissive.setHex(0x000000);
        this.stagedMats[k].emissiveIntensity = 0;
      }
    }
  }

  public getActiveEmissiveGlowInfo(): { matCount: number; emissiveIntensity: number } {
    for (const k of this.cfg.partKeys) {
      const spec = this.cfg.specs[k];
      if (this.highlightTargetKey === spec.newKey) {
        return { matCount: 1, emissiveIntensity: this.stagedMats[k].emissiveIntensity };
      }
      if (this.highlightTargetKey === spec.ghostKey) {
        return { matCount: 1, emissiveIntensity: this.ghostSocketMats[k].emissiveIntensity };
      }
    }
    return { matCount: 0, emissiveIntensity: 0 };
  }

  public getSelectedPart(): K | null {
    return this.selectedPart;
  }

  public setSelectedPart(part: K | null): void {
    if (this.selectedPart === part) return;
    if (this.selectedPart) {
      const prev = this.selectedPart;
      if (this.draggingPart !== prev && this.snapAnim?.part !== prev && this.dropAnim?.part !== prev) {
        const sp = this.cfg.specs[prev];
        const dy = this.getTrayDeltaY(this.lastBagPlaced);
        this.stagedMeshes[prev].position.set(sp.newRestPos[0], sp.newRestPos[1] + dy, sp.newRestPos[2]);
      }
      this.stagedMats[prev].emissive.setHex(0x000000);
      this.stagedMats[prev].emissiveIntensity = 0;
    }
    this.selectedPart = part;
  }

  public isDragging(): boolean {
    return this.draggingPart !== null;
  }

  public beginDrag(part: K, camera: THREE.Camera): void {
    if (!this.stagedSet.has(part)) return;
    this.draggingPart = part;
    this.selectedPart = null;
    this.inSnapRange = false;
    if (this.dropAnim?.part === part) this.dropAnim = null;
    if (this.snapAnim?.part === part) this.snapAnim = null;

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
    opts: SwapColliderOptions
  ): { inSnapRange: boolean; clampedPos: [number, number, number] } | null {
    const part = this.draggingPart;
    if (!part) return null;
    const spec = this.cfg.specs[part];
    const mesh = this.stagedMeshes[part];
    const colliders = this.cfg.getSolidColliders(opts);

    this._socketVec.set(spec.socketPos[0], spec.socketPos[1], spec.socketPos[2]);
    let snap = false;
    if (opts.bayOpen && this.removedSet.has(part)) {
      const distSq = raycaster.ray.distanceSqToPoint(this._socketVec);
      if (distSq <= spec.snapRadius * spec.snapRadius) {
        snap = true;
        this._clampedPos.copy(this._socketVec);
        this._clampedPos.z += spec.halfExtents[2] + 0.025;
      }
    }

    if (!snap) {
      if (raycaster.ray.intersectPlane(this._dragPlane, this._rawHit)) {
        clampPartAgainstCollidersWithEnv(
          this._rawHit,
          spec.halfExtents,
          opts,
          colliders,
          this.cfg.clampBounds,
          this.cfg.getGroundElevation,
          this._clampedPos
        );
      } else {
        raycaster.ray.closestPointToPoint(mesh.position, this._rayClosest);
        clampPartAgainstCollidersWithEnv(
          this._rayClosest,
          spec.halfExtents,
          opts,
          colliders,
          this.cfg.clampBounds,
          this.cfg.getGroundElevation,
          this._clampedPos
        );
      }
    }

    this.inSnapRange = snap;
    mesh.position.lerp(this._clampedPos, 0.42);
    clampPartAgainstCollidersWithEnv(
      mesh.position,
      spec.halfExtents,
      opts,
      colliders,
      this.cfg.clampBounds,
      this.cfg.getGroundElevation,
      this._dragTarget
    );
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
    opts: SwapColliderOptions,
    onSnapComplete: (part: K) => void,
    onCue?: (cue: 'snap' | 'drop' | 'blocked', part: K) => void
  ): void {
    const part = this.draggingPart;
    if (!part) return;
    this.draggingPart = null;
    const spec = this.cfg.specs[part];
    const mesh = this.stagedMeshes[part];

    if (this.inSnapRange && opts.bayOpen && this.removedSet.has(part)) {
      this.inSnapRange = false;
      this.startSnapAnim(part, mesh.position, onSnapComplete, 0.20);
      onCue?.('snap', part);
      return;
    }

    this.inSnapRange = false;
    this._socketVec.set(spec.socketPos[0], spec.socketPos[1], spec.socketPos[2]);
    if (opts.bayOpen && !this.removedSet.has(part) && mesh.position.distanceTo(this._socketVec) < spec.snapRadius + 0.08) {
      onCue?.('blocked', part);
    } else {
      onCue?.('drop', part);
    }
    this.startGravityDrop(part, mesh.position, opts.bagPlaced);
  }

  public cancelDrag(): void {
    const part = this.draggingPart;
    if (!part) return;
    this.draggingPart = null;
    this.inSnapRange = false;
    this.startGravityDrop(part, this.stagedMeshes[part].position, this.lastBagPlaced);
  }

  public triggerClickSnap(
    part: K,
    onSnapComplete: (part: K) => void,
    onCue?: (cue: 'snap' | 'drop' | 'blocked', part: K) => void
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
    part: K,
    from: THREE.Vector3,
    onComplete: (part: K) => void,
    duration: number
  ): void {
    const spec = this.cfg.specs[part];
    this.snapAnim = {
      part,
      from: from.clone(),
      to: new THREE.Vector3(spec.socketPos[0], spec.socketPos[1], spec.socketPos[2]),
      t: 0,
      duration,
      onComplete
    };
  }

  private startGravityDrop(part: K, from: THREE.Vector3, bagPlaced: boolean): void {
    const spec = this.cfg.specs[part];
    const dy = this.getTrayDeltaY(bagPlaced);
    this.dropAnim = {
      part,
      pos: from.clone(),
      vy: 0.22,
      target: new THREE.Vector3(spec.newRestPos[0], spec.newRestPos[1] + dy, spec.newRestPos[2]),
      bounced: false
    };
  }

  private rebuildSwapTraysMesh(showNewBox: boolean, showOldMat: boolean, bagPlaced: boolean): void {
    const dy = this.getTrayDeltaY(bagPlaced);
    const key = `${showNewBox ? 1 : 0}|${showOldMat ? 1 : 0}|${dy.toFixed(3)}|${Array.from(this.settledOldSet).sort().join(',')}`;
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
      const [bw, bh, bd] = this.cfg.newBoxSize;
      const [bx, rawBy, bz] = this.cfg.newBoxPos;
      const by = rawBy + dy;
      add(new THREE.BoxGeometry(bw, 0.005, bd), 0xd6b07c, bx, by + 0.0025, bz);
      add(new THREE.BoxGeometry(bw - 0.010, 0.004, bd - 0.010), 0xf1f5f9, bx, by + 0.006, bz);
      add(new THREE.BoxGeometry(bw, bh, 0.005), 0xcda46e, bx, by + bh * 0.5, bz - bd * 0.5 + 0.0025);
      add(new THREE.BoxGeometry(bw, 0.009, 0.006), 0x0284c7, bx, by + bh - 0.006, bz - bd * 0.5 + 0.0025);
      add(new THREE.BoxGeometry(0.005, bh * 0.85, bd), 0xc89d66, bx - bw * 0.5 + 0.0025, by + bh * 0.425, bz);
      add(new THREE.BoxGeometry(0.005, bh * 0.85, bd), 0xc89d66, bx + bw * 0.5 - 0.0025, by + bh * 0.425, bz);
      add(new THREE.BoxGeometry(bw, 0.014, 0.005), 0xd6b07c, bx, by + 0.007, bz + bd * 0.5 - 0.0025);
      add(new THREE.BoxGeometry(bw, 0.004, 0.006), 0x0284c7, bx, by + 0.012, bz + bd * 0.5 - 0.0025);
    }

    if (showOldMat) {
      const [mw, mh, md] = this.cfg.oldMatSize;
      const [mx, rawMy, mz] = this.cfg.oldMatPos;
      const my = rawMy + dy;
      add(new THREE.BoxGeometry(mw, mh, md), 0x1e293b, mx, my + mh * 0.5, mz);
      add(new THREE.BoxGeometry(mw, 0.003, 0.006), 0xd97706, mx, my + mh + 0.001, mz - md * 0.5 + 0.003);
      add(new THREE.BoxGeometry(mw, 0.003, 0.006), 0xd97706, mx, my + mh + 0.001, mz + md * 0.5 - 0.003);
      add(new THREE.BoxGeometry(0.006, 0.003, md), 0xd97706, mx - mw * 0.5 + 0.003, my + mh + 0.001, mz);
      add(new THREE.BoxGeometry(0.006, 0.003, md), 0xd97706, mx + mw * 0.5 - 0.003, my + mh + 0.001, mz);

      for (const pk of this.settledOldSet) {
        const sp = this.cfg.specs[pk];
        this.cfg.appendOldPartGeometry(
          pk,
          this._restOffset.set(sp.oldRestPos[0], sp.oldRestPos[1] + dy, sp.oldRestPos[2]),
          parts,
          temps
        );
      }
    }

    const merged = mergeVertexColoredParts(parts);
    temps.forEach((g) => g.dispose());
    if (!this.swapTraysMesh) {
      this.swapTraysMesh = new THREE.Mesh(merged, this.swapTraysMat);
      this.swapTraysMesh.name = this.cfg.traysMeshName;
      this.swapTraysMesh.receiveShadow = true;
      this.swapTraysMesh.castShadow = false;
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
    const pp = snap.workspace.physicalParts as Partial<Record<K, PhysicalPartState>> | undefined;
    if (!pp) return;
    const bagPlaced = snap.workspace.bagPlaced;
    this.lastBagPlaced = bagPlaced;
    const canShowStaging = bagPlaced || Boolean(this.cfg.allowStageWithoutBag);
    const dy = this.getTrayDeltaY(bagPlaced);

    this.stagedSet.clear();
    this.removedSet.clear();

    let anyStaged = false;
    let oldDirty = false;
    const hintText = this.cfg.orderHint ?? 'Tablet [T] → Van Parts';

    for (const key of this.cfg.partKeys) {
      const state = pp[key];
      const spec = this.cfg.specs[key];
      if (!state) continue;

      if (state.stagedNew) {
        this.stagedSet.add(key);
        anyStaged = true;
      }
      if (state.mountedState === 'removed') {
        this.removedSet.add(key);
      }

      const prev = this.prevMountedState[key];
      if (this.hasSyncedOnce && prev === 'original' && state.mountedState === 'removed') {
        const po = spec.pullOutOffset ?? [0, 0.02, 0.14];
        const pullOut = new THREE.Vector3(
          spec.socketPos[0] + po[0],
          spec.socketPos[1] + po[1],
          spec.socketPos[2] + po[2]
        );
        this.pullAnims.push({
          part: key,
          from: new THREE.Vector3(spec.socketPos[0], spec.socketPos[1], spec.socketPos[2]),
          pullOut,
          to: new THREE.Vector3(spec.oldRestPos[0], spec.oldRestPos[1] + dy, spec.oldRestPos[2]),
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

      // Update pulsing emerald Ghost Socket (0 DC while seated!)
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
          : `Empty ${spec.shortName} Socket — Order new ${spec.shortName} from ${hintText}`;
      }

      const mesh = this.stagedMeshes[key];
      const mat = this.stagedMats[key];
      const keepVisibleForAnim = this.snapAnim?.part === key || this.dropAnim?.part === key;
      mesh.visible = (state.stagedNew && canShowStaging) || keepVisibleForAnim;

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
        mesh.position.set(spec.newRestPos[0], spec.newRestPos[1] + dy + lift, spec.newRestPos[2]);
        mesh.rotation.set(0, isSel ? Math.sin(elapsed * 3.0) * 0.16 : 0, 0);
      }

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

    this.newBoxVisibleFlag = canShowStaging && (anyStaged || this.snapAnim !== null || this.dropAnim !== null);
    this.oldMatVisibleFlag = canShowStaging && (this.settledOldSet.size > 0 || this.pullAnims.length > 0);
    if (oldDirty || this.newBoxVisibleFlag || this.oldMatVisibleFlag || this.swapTraysMesh?.visible) {
      this.rebuildSwapTraysMesh(this.newBoxVisibleFlag, this.oldMatVisibleFlag, bagPlaced);
    }
  }

  public getBeaconWorldPos(key: string, out: THREE.Vector3): boolean {
    const dy = this.getTrayDeltaY(this.lastBagPlaced);
    for (const k of this.cfg.partKeys) {
      const spec = this.cfg.specs[k];
      if (key === spec.ghostKey) {
        out.set(spec.socketPos[0], spec.socketPos[1], spec.socketPos[2]);
        return true;
      }
      if (key === spec.newKey) {
        const m = this.stagedMeshes[k];
        if (m.visible) m.getWorldPosition(out);
        else out.set(spec.newRestPos[0], spec.newRestPos[1] + dy, spec.newRestPos[2]);
        return true;
      }
      if (key === spec.oldKey) {
        out.set(spec.oldRestPos[0], spec.oldRestPos[1] + dy, spec.oldRestPos[2]);
        return true;
      }
    }
    return false;
  }

  public getDebugState(): PartSwapDebugState<K> {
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
      ghostSocketsVisible: this.cfg.partKeys.filter((k) => this.ghostSocketMeshes[k].visible)
    };
  }

  public reset(): void {
    this.stagedSet.clear();
    this.removedSet.clear();
    this.settledOldSet.clear();
    this.lastSwapTraysKey = '';
    this.newBoxVisibleFlag = false;
    this.oldMatVisibleFlag = false;
    this.hasSyncedOnce = false;
    this.lastBagPlaced = false;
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
    for (const k of this.cfg.partKeys) {
      this.prevMountedState[k] = 'original';
      const sp = this.cfg.specs[k];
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
