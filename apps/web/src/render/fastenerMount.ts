import * as THREE from 'three';
import { ApplianceDef, PartFastenerRef } from '@hvac/schema';

export type FastenerPanelKey = 'elec' | 'top' | string;

export interface FastenerMountPlacement {
  partId: string;
  panelKey: FastenerPanelKey;
  socketName: string;
  screwId: string;
  label: string;
  matrix: THREE.Matrix4;
  normal: THREE.Vector3;
}

type ScrewAnimPhase =
  | 'seated'
  | 'unscrewing'
  | 'flying_to_tray'
  | 'in_tray'
  | 'flying_to_socket'
  | 'screwing_in';

interface ScrewAnimState {
  phase: ScrewAnimPhase;
  elapsed: number;
  extractDur: number;
  arcDur: number;
  traySlot: number;
  basePos: THREE.Vector3;
  baseQuat: THREE.Quaternion;
  normal: THREE.Vector3;
  extractedPos: THREE.Vector3;
  holeMatrix: THREE.Matrix4;
}

/**
 * Reusable ApplianceDef-driven fastener socket & reinstall-hitbox manager.
 * Guarantees every current and future appliance (Carrier AC, Pitco fryer, walk-in cooler,
 * ice machine, furnace, RTU) gets:
 * - Zero-GC helical screw spin + axial extraction + magnetic tray arc (+0 extra DCs)
 * - Unobstructed proud empty-hole reinstall hitboxes (0 DC idle, +1 DC only when empty holes await reinstall)
 * - Batch world-matrix resolution for simultaneous fastener-group Fresnel highlighting
 * - Exact tray-slot screw IDs so clicking loose screws in the magnetic tray reinstalls them too
 */
export class FastenerMountManager {
  public readonly group = new THREE.Group();
  public readonly screwInstMesh: THREE.InstancedMesh;
  public readonly screwHitInstMesh: THREE.InstancedMesh;
  public readonly holeHitInstMesh: THREE.InstancedMesh;

  private readonly placements: FastenerMountPlacement[];
  private readonly headTypes: PartFastenerRef['headType'][];
  private readonly screwIndexMap = new Map<string, number>();
  private readonly socketToScrewId = new Map<string, string>();
  private readonly screwAnims: ScrewAnimState[] = [];
  private readonly traySlotPositions: THREE.Vector3[];

  private readonly zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
  private readonly _tmpPos = new THREE.Vector3();
  private readonly _tmpQuat = new THREE.Quaternion();
  private readonly _tmpSpinQuat = new THREE.Quaternion();
  private readonly _tmpMat = new THREE.Matrix4();
  private readonly _unitScale = new THREE.Vector3(1, 1, 1);
  private readonly _yAxis = new THREE.Vector3(0, 1, 0);
  private readonly _trayQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2.2));

  private hasInit = false;
  private lastTicketId = '';
  private lastRemovedKey = '';
  private lastHoleKey = '';
  private lastScrewHitKey = '';
  private settledTrayMask = 0;
  private readonly traySlotScrewIds: Array<string | null> = Array.from({ length: 8 }, () => null);

  constructor(
    applianceDef: ApplianceDef,
    placements: FastenerMountPlacement[],
    traySlotPositions: THREE.Vector3[]
  ) {
    this.group.name = `FASTENER_MOUNTS_${applianceDef.id}`;
    this.placements = placements;
    this.traySlotPositions = traySlotPositions;

    // Resolve authoritative headType directly from ApplianceDef.parts[].requiredFasteners
    const fastenerBySocket = new Map<string, PartFastenerRef>();
    for (const part of applianceDef.parts) {
      for (const f of part.requiredFasteners) {
        fastenerBySocket.set(f.socketName, f);
      }
    }

    this.headTypes = placements.map((p) => fastenerBySocket.get(p.socketName)?.headType ?? 'hex_5_16');

    const screwGeo = new THREE.CylinderGeometry(0.009, 0.009, 0.014, 6);
    const screwMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.92 });
    this.screwInstMesh = new THREE.InstancedMesh(screwGeo, screwMat, Math.max(1, placements.length));
    this.screwInstMesh.name = 'FASTENER_SCREW_INST';
    this.screwInstMesh.frustumCulled = false;

    // Forgiving invisible click-proxy colliders for seated cover screws (material.visible=false => 0 DC, raycast intact!)
    const screwHitGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.026, 8);
    const screwHitMat = new THREE.MeshBasicMaterial({
      visible: false
    });
    this.screwHitInstMesh = new THREE.InstancedMesh(screwHitGeo, screwHitMat, Math.max(1, placements.length));
    this.screwHitInstMesh.name = 'FASTENER_SCREW_HIT_INST';
    this.screwHitInstMesh.frustumCulled = false;

    // Forgiving invisible hitboxes slightly proud of the panel face so reinstalled panels never occlude empty holes (0 DC!)
    const holeGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.028, 8);
    const holeMat = new THREE.MeshBasicMaterial({
      visible: false
    });
    this.holeHitInstMesh = new THREE.InstancedMesh(holeGeo, holeMat, Math.max(1, placements.length));
    this.holeHitInstMesh.name = 'FASTENER_HOLE_HIT_INST';
    this.holeHitInstMesh.frustumCulled = false;
    this.holeHitInstMesh.visible = false;

    const screwMeta: Array<Record<string, unknown>> = [];
    const holeMeta: Array<Record<string, unknown>> = [];

    placements.forEach((p, idx) => {
      this.screwIndexMap.set(p.screwId, idx);
      this.socketToScrewId.set(p.socketName, p.screwId);
      this.screwInstMesh.setMatrixAt(idx, p.matrix);

      const basePos = new THREE.Vector3();
      const baseQuat = new THREE.Quaternion();
      const dummyScale = new THREE.Vector3();
      p.matrix.decompose(basePos, baseQuat, dummyScale);

      const normal = p.normal.clone().normalize();
      const extractedPos = basePos.clone().addScaledVector(normal, 0.034);
      const holePos = basePos.clone().addScaledVector(normal, 0.010);
      const holeMatrix = new THREE.Matrix4().compose(holePos, baseQuat, this._unitScale);

      this.screwHitInstMesh.setMatrixAt(idx, p.panelKey === 'elec' ? holeMatrix : this.zeroMatrix);
      this.holeHitInstMesh.setMatrixAt(idx, this.zeroMatrix);

      this.screwAnims.push({
        phase: 'seated',
        elapsed: 0,
        extractDur: 1.2,
        arcDur: 0.42,
        traySlot: -1,
        basePos,
        baseQuat,
        normal,
        extractedPos,
        holeMatrix
      });

      const headType = this.headTypes[idx];
      screwMeta.push({
        kind: 'screw',
        screwId: p.screwId,
        panelKey: p.panelKey,
        socketName: p.socketName,
        headType,
        label: p.label
      });
      holeMeta.push({
        kind: 'screw_hole',
        screwId: p.screwId,
        panelKey: p.panelKey,
        socketName: p.socketName,
        headType,
        label: `Empty ${p.label} Hole — Click with Nut Driver to reinstall`
      });
    });

    this.screwInstMesh.instanceMatrix.needsUpdate = true;
    this.screwHitInstMesh.instanceMatrix.needsUpdate = true;
    this.holeHitInstMesh.instanceMatrix.needsUpdate = true;
    this.screwInstMesh.userData = { instanceMeta: screwMeta };
    this.screwHitInstMesh.userData = { instanceMeta: screwMeta };
    this.holeHitInstMesh.userData = { instanceMeta: holeMeta };

    this.group.add(this.screwInstMesh);
    this.group.add(this.screwHitInstMesh);
    this.group.add(this.holeHitInstMesh);
  }

  public getInteractiveMeshes(): THREE.Object3D[] {
    return [this.screwInstMesh, this.screwHitInstMesh, this.holeHitInstMesh];
  }

  public getSettledTrayMask(): number {
    return this.settledTrayMask;
  }

  public getTraySlotScrewIds(): Array<string | null> {
    return this.traySlotScrewIds;
  }

  public hasFastenerId(id: string): boolean {
    return this.screwIndexMap.has(id) || this.socketToScrewId.has(id);
  }

  private resolveIndex(id: string): number | undefined {
    const direct = this.screwIndexMap.get(id);
    if (direct !== undefined) return direct;
    const mapped = this.socketToScrewId.get(id);
    return mapped ? this.screwIndexMap.get(mapped) : undefined;
  }

  public getFastenerWorldPos(id: string, out: THREE.Vector3): boolean {
    const idx = this.resolveIndex(id);
    if (idx === undefined) return false;
    out.copy(this.screwAnims[idx].basePos);
    return true;
  }

  /**
   * Populates world matrices for every requested fastener ID (seated or empty hole)
   * and outputs their centroid into `outCentroid` for single group micro-label placement.
   */
  public resolveBatchOverlayTargets(
    ids: readonly string[],
    outMats: THREE.Matrix4[],
    outCentroid: THREE.Vector3
  ): number {
    let count = 0;
    outCentroid.set(0, 0, 0);

    for (let i = 0; i < ids.length && count < outMats.length; i++) {
      const idx = this.resolveIndex(ids[i]);
      if (idx === undefined) continue;
      const anim = this.screwAnims[idx];
      if (anim.phase === 'in_tray' || anim.phase === 'flying_to_tray' || anim.phase === 'flying_to_socket') {
        outMats[count].compose(anim.basePos, anim.baseQuat, this._unitScale);
      } else {
        this.screwInstMesh.getMatrixAt(idx, outMats[count]);
      }
      this._tmpPos.setFromMatrixPosition(outMats[count]);
      outCentroid.add(this._tmpPos);
      count += 1;
    }

    if (count > 0) {
      outCentroid.multiplyScalar(1 / count);
    }
    return count;
  }

  private allocateTraySlot(): number {
    let used = 0;
    for (let i = 0; i < this.screwAnims.length; i++) {
      const slot = this.screwAnims[i].traySlot;
      if (slot >= 0) used |= 1 << slot;
    }
    for (let s = 0; s < 8; s++) {
      if ((used & (1 << s)) === 0) return s;
    }
    return 0;
  }

  public update(
    dt: number,
    ticketId: string,
    removedScrewIds: Set<string>,
    panelSeatedByKey: Record<string, boolean>,
    driverExtractDurSecOrImpact: number | boolean,
    cameraPos: THREE.Vector3 | undefined,
    lodScale: number,
    anyBayOpen: boolean
  ): boolean {
    const ticketChanged = ticketId !== this.lastTicketId;
    const extractDurForTool =
      typeof driverExtractDurSecOrImpact === 'number'
        ? Math.max(0.18, driverExtractDurSecOrImpact)
        : driverExtractDurSecOrImpact
          ? 0.35
          : 1.2;
    const removedKey = Array.from(removedScrewIds).sort().join(',');
    let screwMatricesDirty = false;
    let anyAnimating = false;

    if (!this.hasInit || ticketChanged) {
      this.hasInit = true;
      this.lastTicketId = ticketId;
      this.lastRemovedKey = removedKey;
      this.settledTrayMask = 0;
      for (let s = 0; s < 8; s++) this.traySlotScrewIds[s] = null;

      let slotCounter = 0;
      for (let i = 0; i < this.placements.length; i++) {
        const p = this.placements[i];
        const anim = this.screwAnims[i];
        anim.elapsed = 0;
        if (removedScrewIds.has(p.screwId) && slotCounter < 8) {
          anim.phase = 'in_tray';
          anim.traySlot = slotCounter++;
          this.settledTrayMask |= 1 << anim.traySlot;
          this.traySlotScrewIds[anim.traySlot] = p.screwId;
          this.screwInstMesh.setMatrixAt(i, this.zeroMatrix);
        } else {
          anim.phase = 'seated';
          anim.traySlot = -1;
          this.screwInstMesh.setMatrixAt(i, p.matrix);
        }
      }
      screwMatricesDirty = true;
    } else if (removedKey !== this.lastRemovedKey) {
      this.lastRemovedKey = removedKey;
      for (let i = 0; i < this.placements.length; i++) {
        const p = this.placements[i];
        const anim = this.screwAnims[i];
        const isRemoved = removedScrewIds.has(p.screwId);
        const targetIsTray =
          anim.phase === 'unscrewing' || anim.phase === 'flying_to_tray' || anim.phase === 'in_tray';
        if (isRemoved && !targetIsTray) {
          if (anim.traySlot < 0) anim.traySlot = this.allocateTraySlot();
          anim.phase = 'unscrewing';
          anim.elapsed = 0;
          anim.extractDur = extractDurForTool;
          anim.arcDur = 0.42;
        } else if (!isRemoved && targetIsTray) {
          if (anim.traySlot < 0) anim.traySlot = 0;
          anim.phase = 'flying_to_socket';
          anim.elapsed = 0;
          anim.extractDur = extractDurForTool;
          anim.arcDur = 0.38;
        }
      }
    }

    let nextTrayMask = 0;
    for (let s = 0; s < 8; s++) this.traySlotScrewIds[s] = null;

    for (let i = 0; i < this.placements.length; i++) {
      const p = this.placements[i];
      const anim = this.screwAnims[i];
      if (anim.phase === 'in_tray') {
        if (anim.traySlot >= 0) {
          nextTrayMask |= 1 << anim.traySlot;
          this.traySlotScrewIds[anim.traySlot] = p.screwId;
        }
        continue;
      }
      if (anim.phase === 'seated') continue;

      anyAnimating = true;
      screwMatricesDirty = true;
      anim.elapsed += dt;

      if (anim.phase === 'unscrewing') {
        const u = Math.min(1, anim.elapsed / Math.max(0.05, anim.extractDur));
        const e = u * u * (3 - 2 * u);
        this._tmpPos.copy(anim.basePos).addScaledVector(anim.normal, 0.034 * e);
        this._tmpSpinQuat.setFromAxisAngle(this._yAxis, -e * Math.PI * 7);
        this._tmpQuat.copy(anim.baseQuat).multiply(this._tmpSpinQuat);
        this._tmpMat.compose(this._tmpPos, this._tmpQuat, this._unitScale);
        this.screwInstMesh.setMatrixAt(i, this._tmpMat);
        if (u >= 1) {
          anim.phase = 'flying_to_tray';
          anim.elapsed = 0;
        }
      } else if (anim.phase === 'flying_to_tray') {
        const u = Math.min(1, anim.elapsed / Math.max(0.05, anim.arcDur));
        const e = 1 - (1 - u) * (1 - u) * (1 - u);
        const dest = this.traySlotPositions[Math.max(0, Math.min(7, anim.traySlot))];
        this._tmpPos.lerpVectors(anim.extractedPos, dest, e);
        this._tmpPos.y += Math.sin(u * Math.PI) * 0.16;
        this._tmpQuat.copy(anim.baseQuat).slerp(this._trayQuat, e);
        this._tmpMat.compose(this._tmpPos, this._tmpQuat, this._unitScale);
        this.screwInstMesh.setMatrixAt(i, this._tmpMat);
        if (u >= 1) {
          anim.phase = 'in_tray';
          anim.elapsed = 0;
          if (anim.traySlot >= 0) {
            nextTrayMask |= 1 << anim.traySlot;
            this.traySlotScrewIds[anim.traySlot] = p.screwId;
          }
          this.screwInstMesh.setMatrixAt(i, this.zeroMatrix);
        }
      } else if (anim.phase === 'flying_to_socket') {
        const u = Math.min(1, anim.elapsed / Math.max(0.05, anim.arcDur));
        const e = 1 - (1 - u) * (1 - u) * (1 - u);
        const start = this.traySlotPositions[Math.max(0, Math.min(7, anim.traySlot))];
        this._tmpPos.lerpVectors(start, anim.extractedPos, e);
        this._tmpPos.y += Math.sin(u * Math.PI) * 0.16;
        this._tmpQuat.copy(this._trayQuat).slerp(anim.baseQuat, e);
        this._tmpMat.compose(this._tmpPos, this._tmpQuat, this._unitScale);
        this.screwInstMesh.setMatrixAt(i, this._tmpMat);
        if (u >= 1) {
          anim.phase = 'screwing_in';
          anim.elapsed = 0;
        }
      } else if (anim.phase === 'screwing_in') {
        const u = Math.min(1, anim.elapsed / Math.max(0.05, anim.extractDur));
        const e = u * u * (3 - 2 * u);
        this._tmpPos.copy(anim.basePos).addScaledVector(anim.normal, 0.034 * (1 - e));
        this._tmpSpinQuat.setFromAxisAngle(this._yAxis, e * Math.PI * 7);
        this._tmpQuat.copy(anim.baseQuat).multiply(this._tmpSpinQuat);
        this._tmpMat.compose(this._tmpPos, this._tmpQuat, this._unitScale);
        this.screwInstMesh.setMatrixAt(i, this._tmpMat);
        if (u >= 1) {
          anim.phase = 'seated';
          anim.elapsed = 0;
          anim.traySlot = -1;
          this.screwInstMesh.setMatrixAt(i, p.matrix);
        }
      }
    }
    this.settledTrayMask = nextTrayMask;
    if (screwMatricesDirty) {
      this.screwInstMesh.instanceMatrix.needsUpdate = true;
      this.screwInstMesh.computeBoundingSphere();
    }

    // Toggle proud empty-hole reinstall hitboxes ONLY when panel is seated & screw is removed (0 DC idle!)
    const holeKey = `${removedKey}|${Object.entries(panelSeatedByKey)
      .map(([k, v]) => `${k}:${v ? 1 : 0}`)
      .join(',')}`;
    if (holeKey !== this.lastHoleKey) {
      this.lastHoleKey = holeKey;
      let anyHoleActive = false;
      for (let i = 0; i < this.placements.length; i++) {
        const p = this.placements[i];
        const showHole = removedScrewIds.has(p.screwId) && (panelSeatedByKey[p.panelKey] ?? true);
        if (showHole) {
          anyHoleActive = true;
          this.holeHitInstMesh.setMatrixAt(i, this.screwAnims[i].holeMatrix);
        } else {
          this.holeHitInstMesh.setMatrixAt(i, this.zeroMatrix);
        }
      }
      this.holeHitInstMesh.instanceMatrix.needsUpdate = true;
      this.holeHitInstMesh.computeBoundingSphere();
      this.holeHitInstMesh.visible = anyHoleActive;
    }

    // Sync generous invisible click-proxy colliders strictly for seated electrical cover screws
    if (holeKey !== this.lastScrewHitKey) {
      this.lastScrewHitKey = holeKey;
      let anyProxyActive = false;
      for (let i = 0; i < this.placements.length; i++) {
        const p = this.placements[i];
        const showProxy =
          p.panelKey === 'elec' &&
          !removedScrewIds.has(p.screwId) &&
          (panelSeatedByKey[p.panelKey] ?? true);
        if (showProxy) {
          anyProxyActive = true;
          this.screwHitInstMesh.setMatrixAt(i, this.screwAnims[i].holeMatrix);
        } else {
          this.screwHitInstMesh.setMatrixAt(i, this.zeroMatrix);
        }
      }
      this.screwHitInstMesh.instanceMatrix.needsUpdate = true;
      this.screwHitInstMesh.computeBoundingSphere();
      this.screwHitInstMesh.visible = anyProxyActive;
    }

    const camDist = cameraPos ? cameraPos.distanceTo(this.screwAnims[0]?.basePos ?? this._tmpPos.set(0, 0.36, 0)) : 1.0;
    const alwaysFull = lodScale >= 1.95 || camDist < 1.2;
    // Keep interactive panel screws visible & clickable across the full work/yard viewing range (+1 DC total for all 8 screws)
    this.screwInstMesh.visible = alwaysFull || anyBayOpen || anyAnimating || camDist < Math.max(3.8, 3.8 * lodScale);
    return anyAnimating;
  }

  public setScrewGeometry(geo: THREE.BufferGeometry): void {
    const oldGeo = this.screwInstMesh.geometry;
    this.screwInstMesh.geometry = geo;
    const mat = this.screwInstMesh.material as THREE.MeshStandardMaterial;
    if (geo.getAttribute('color')) {
      mat.vertexColors = true;
      mat.color.setHex(0xffffff);
      mat.needsUpdate = true;
    }
    this.screwInstMesh.computeBoundingSphere();
    oldGeo.dispose();
  }

  public dispose(): void {
    this.screwInstMesh.geometry.dispose();
    (this.screwInstMesh.material as THREE.Material).dispose();
    this.screwHitInstMesh.geometry.dispose();
    (this.screwHitInstMesh.material as THREE.Material).dispose();
    this.holeHitInstMesh.geometry.dispose();
    (this.holeHitInstMesh.material as THREE.Material).dispose();
  }
}
