import * as THREE from 'three';
import { WireColor } from '@hvac/schema';

/** Authentic industrial insulation colors vs Okabe-Ito colorblind-safe palette (Blueprint Sec 1). */
export const WIRE_COLORS_FIELD: Record<WireColor, string> = {
  BK: '#18181b',
  RD: '#dc2626',
  BL: '#2563eb',
  WH: '#f1f5f9',
  GN: '#16a34a',
  YL: '#eab308',
  OR: '#f97316',
  BR: '#7c2d12',
  PR: '#7e22ce',
  GY: '#64748b'
};

export const WIRE_COLORS_OKABE_ITO: Record<WireColor, string> = {
  BK: '#000000',
  RD: '#D55E00', // Vermilion
  BL: '#0072B2', // Blue
  WH: '#F1F5F9',
  GN: '#009E73', // Bluish Green
  YL: '#F0E442', // Yellow
  OR: '#E69F00', // Orange
  BR: '#CC79A7', // Reddish Purple
  PR: '#56B4E9', // Sky Blue
  GY: '#64748B'
};

export function getWireHex(color: WireColor, colorblindMode: boolean): string {
  return colorblindMode ? WIRE_COLORS_OKABE_ITO[color] : WIRE_COLORS_FIELD[color];
}

/** Explicit physical clearance added around solid colliders (wireRadius + 4 mm). */
export const WIRE_COLLIDER_MARGIN = 0.0025;

const UP_AXIS = new THREE.Vector3(0, 1, 0);
const _midTmp = new THREE.Vector3();
const _midOrig = new THREE.Vector3();
const _tanTmp = new THREE.Vector3();
const _arcTmp = new THREE.Vector3();
const MAX_MID_PUSH = 0.025;
const _pinScratch = new THREE.Vector3();

export type WireCollider =
  | { kind: 'cylinder'; id: string; cx: number; cz: number; radius: number; minY: number; maxY: number }
  | { kind: 'aabb'; id: string; minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number }
  | { kind: 'bounds'; id: string; minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number };

export interface VerletCableOptions {
  /** World-space position of the grommet/conduit entry where the pigtail stays pinned when detached. */
  pinAnchorWorldPos?: THREE.Vector3;
  /** Outward peel direction away from the terminal boss when detached (defaults to +Z). */
  outwardDir?: THREE.Vector3;
  /** Insulated female quick-connect boot color (hex). */
  bootColor?: number;
  /** Optional initial solid colliders to push connected rest points clear immediately. */
  colliders?: readonly WireCollider[];
  /** Tip upright bottom-anchored wires downward/laterally on detach with heavier gravity (used on Pitco). */
  strongUprightDroop?: boolean;
}

/** Build a compact, crisp insulated female quick-connect spade connector (~40 tris). */
export function buildSpadeTipGeometry(wireRadius: number): THREE.BufferGeometry {
  const r = Math.max(0.0034, wireRadius * 1.45);
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.0001, -0.009),
    new THREE.Vector2(r * 0.72, -0.009),
    new THREE.Vector2(r * 0.78, -0.005),
    new THREE.Vector2(r * 1.18, -0.004),
    new THREE.Vector2(r * 1.24, 0.006),
    new THREE.Vector2(r * 1.38, 0.011),
    new THREE.Vector2(0.0001, 0.011)
  ];
  const geo = new THREE.LatheGeometry(profile, 6);
  geo.computeVertexNormals();
  return geo;
}

type BoundsCollider = Extract<WireCollider, { kind: 'bounds' }>;

/**
 * Clamp a point strictly inside an interior `bounds` collider (wire surface stays inside walls,
 * floor, back bulkhead & behind the closed access cover). Zero allocations; returns true if moved.
 */
export function clampPointToBounds(pt: THREE.Vector3, wireRadius: number, bay: BoundsCollider): boolean {
  const r = Math.max(0.001, wireRadius);
  let moved = false;
  const minX = bay.minX + r;
  const maxX = bay.maxX - r;
  const minY = bay.minY + r;
  const maxY = bay.maxY - r;
  const minZ = bay.minZ + r;
  const maxZ = bay.maxZ - r;
  if (pt.x < minX) { pt.x = minX; moved = true; }
  else if (pt.x > maxX) { pt.x = maxX; moved = true; }
  if (pt.y < minY) { pt.y = minY; moved = true; }
  else if (pt.y > maxY) { pt.y = maxY; moved = true; }
  if (pt.z < minZ) { pt.z = minZ; moved = true; }
  else if (pt.z > maxZ) { pt.z = maxZ; moved = true; }
  return moved;
}

/**
 * Pure collision resolver keeping Verlet wire nodes, segment midpoints & loose spade tips
 * outside solid capacitor canisters, contactors, grommets, and fuse holders while ALWAYS ending
 * strictly inside the interior `bounds` box (never pushed through the closed door / floor / back wall).
 * Solids are resolved first (redirecting laterally instead of toward the door), bounds clamp LAST.
 * Zero allocations — mutates `pt` in place.
 */
export function resolvePointAgainstWireColliders(
  pt: THREE.Vector3,
  wireRadius: number,
  colliders: readonly WireCollider[],
  preferredDir?: THREE.Vector3,
  ignoreIds?: ReadonlySet<string>
): boolean {
  let moved = false;
  const r = Math.max(0.001, wireRadius);
  const pad = r + WIRE_COLLIDER_MARGIN;
  let bay: BoundsCollider | null = null;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (c.kind === 'bounds' && !(ignoreIds && ignoreIds.has(c.id))) {
      bay = c;
      break;
    }
  }
  const maxZLimit = bay ? bay.maxZ - r : Infinity;
  const minZLimit = bay ? bay.minZ + r : -Infinity;

  for (let i = 0; i < colliders.length; i++) {
    const col = colliders[i];
    if (ignoreIds && ignoreIds.has(col.id)) continue;

    if (col.kind === 'bounds') {
      continue;
    } else if (col.kind === 'cylinder') {
      if (pt.y >= col.minY - pad && pt.y <= col.maxY + pad) {
        const dx = pt.x - col.cx;
        const dz = pt.z - col.cz;
        const distSq = dx * dx + dz * dz;
        const minR = col.radius + pad;
        if (distSq < minR * minR) {
          let nx = 0;
          let nz = 1;
          if (distSq > 1e-8) {
            const dist = Math.sqrt(distSq);
            nx = dx / dist;
            nz = dz / dist;
          } else if (preferredDir && (Math.abs(preferredDir.x) > 1e-4 || Math.abs(preferredDir.z) > 1e-4)) {
            const plen = Math.hypot(preferredDir.x, preferredDir.z) || 1;
            nx = preferredDir.x / plen;
            nz = preferredDir.z / plen;
          }
          const nextZ = col.cz + nz * minR;
          if (nextZ > maxZLimit || nextZ < minZLimit) {
            // Never push toward the closed door or backplate (which clamp back inside the can): slide laterally!
            const side = Math.abs(dx) > 1e-5 ? Math.sign(dx) : preferredDir && preferredDir.x !== 0 ? Math.sign(preferredDir.x) : 1;
            pt.x = col.cx + side * minR;
          } else {
            pt.x = col.cx + nx * minR;
            pt.z = nextZ;
          }
          moved = true;
        }
      }
    } else {
      const minX = col.minX - pad;
      const maxX = col.maxX + pad;
      const minY = col.minY - pad;
      const maxY = col.maxY + pad;
      const minZ = col.minZ - pad;
      const maxZ = col.maxZ + pad;
      if (
        pt.x > minX && pt.x < maxX &&
        pt.y > minY && pt.y < maxY &&
        pt.z > minZ && pt.z < maxZ
      ) {
        const pushNegX = pt.x - minX;
        const pushPosX = maxX - pt.x;
        const pushNegY = pt.y - minY;
        const pushPosY = maxY - pt.y;
        const pushPosZ = maxZ - pt.z;

        // Prefer pushing out front (+Z) or sides over burying behind (-Z) against the backplate
        let best = maxZ > maxZLimit ? Infinity : pushPosZ;
        let axis: 'nx' | 'px' | 'ny' | 'py' | 'pz' = 'pz';
        if (pushPosX < best) { best = pushPosX; axis = 'px'; }
        if (pushNegX < best) { best = pushNegX; axis = 'nx'; }
        if (pushPosY < best) { best = pushPosY; axis = 'py'; }
        if (pushNegY < best) { best = pushNegY; axis = 'ny'; }

        if (axis === 'nx') pt.x = minX;
        else if (axis === 'px') pt.x = maxX;
        else if (axis === 'ny') pt.y = minY;
        else if (axis === 'py') pt.y = maxY;
        else pt.z = maxZ;
        moved = true;
      }
    }
  }

  // Interior containment ALWAYS wins last: nothing may escape the bay box
  if (bay && clampPointToBounds(pt, r, bay)) moved = true;
  return moved;
}

/**
 * Push out the midpoint of segment (a, b) so chords cannot slice across cylinders or AABBs.
 * Zero allocations.
 */
export function resolveSegmentMidpoint(
  a: THREE.Vector3,
  b: THREE.Vector3,
  aPinned: boolean,
  bPinned: boolean,
  wireRadius: number,
  colliders: readonly WireCollider[],
  preferredDir?: THREE.Vector3,
  ignoreIds?: ReadonlySet<string>
): boolean {
  if (aPinned && bPinned) return false;
  _midOrig.set((a.x + b.x) * 0.5, (a.y + b.y) * 0.5, (a.z + b.z) * 0.5);
  _midTmp.copy(_midOrig);
  const moved = resolvePointAgainstWireColliders(_midTmp, wireRadius, colliders, preferredDir, ignoreIds);
  if (!moved) return false;
  let dx = _midTmp.x - _midOrig.x;
  let dy = _midTmp.y - _midOrig.y;
  let dz = _midTmp.z - _midOrig.z;
  const dLen = Math.hypot(dx, dy, dz);
  if (dLen > MAX_MID_PUSH) {
    const s = MAX_MID_PUSH / dLen;
    dx *= s; dy *= s; dz *= s;
  }
  if (!aPinned && !bPinned) {
    a.x += dx; a.y += dy; a.z += dz;
    b.x += dx; b.y += dy; b.z += dz;
  } else if (!aPinned) {
    a.x += dx * 2; a.y += dy * 2; a.z += dz * 2;
  } else {
    b.x += dx * 2; b.y += dy * 2; b.z += dz * 2;
  }
  // Keep adjusted free endpoints inside the interior box
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (c.kind === 'bounds' && !(ignoreIds && ignoreIds.has(c.id))) {
      if (!aPinned) clampPointToBounds(a, wireRadius, c);
      if (!bPinned) clampPointToBounds(b, wireRadius, c);
      break;
    }
  }
  return true;
}

function defaultBootColor(wireColor: WireColor): number {
  switch (wireColor) {
    case 'BL': return 0x2563eb;
    case 'RD':
    case 'BR':
    case 'OR': return 0xdc2626;
    default: return 0xeab308;
  }
}

/**
 * Multi-waypoint Verlet / PBD elastic wire builder using CatmullRomCurve3 + 6-segment TubeGeometry.
 * - Connected routes stay pushed outside solid bay colliders (`wireRadius + 4 mm`).
 * - Detached wires keep an insulated female quick-connect `spadeTipMesh` visibly dangling in open space.
 * - Reconnecting wires lift and arc smoothly *around* solid components every frame with node + midpoint push-out.
 * - Sleeps cleanly when settled so idle wires incur zero per-frame simulation or draw-call overhead.
 */
export class VerletCable {
  public readonly group = new THREE.Group();
  public readonly mesh: THREE.Mesh;
  public readonly material: THREE.MeshStandardMaterial;
  public readonly ferruleMesh: THREE.Mesh;
  public readonly ferruleQuat = new THREE.Quaternion();
  public readonly spadeTipMesh: THREE.Mesh;
  public readonly spadeTipMat: THREE.MeshStandardMaterial;
  public readonly spadeTipPos = new THREE.Vector3();
  public readonly spadeTipQuat = new THREE.Quaternion();
  public readonly bootColor: number;
  public readonly wireId: string;
  public readonly wireColor: WireColor;
  public readonly radius: number;

  private points: THREE.Vector3[];
  private prevPoints: THREE.Vector3[];
  private restPoints: THREE.Vector3[];
  private segLens: number[];
  private detachedSegLens: number[];
  private springOffsets: THREE.Vector3[];
  private springVels: THREE.Vector3[];
  private _tmpPts: THREE.Vector3[];
  private jiggling = false;
  private startAnchor: THREE.Vector3;
  private endAnchor: THREE.Vector3;
  private readonly origStartAnchor: THREE.Vector3;
  private readonly origEndAnchor: THREE.Vector3;
  private readonly origRestPoints: THREE.Vector3[];
  private detachedEnd = false;
  private detachedSide: 'start' | 'end' = 'end';
  private detachedSettled = false;
  private detachedAgeSec = 0;
  private partialOffset = false;
  private heldHighlight = false;
  private hasCustomEndpoints = false;
  private readonly grommetPinIndex: number;
  private readonly outwardDir: THREE.Vector3;
  private readonly _ignoreSetScratch = new Set<string>();
  private readonly _midSamples: Array<[number, number, number]> = [];
  private boundsCollider: BoundsCollider | null = null;
  private bayContained = false;
  private bayAtStart = false;
  private readonly strongUprightDroop: boolean;

  // Interactive drag-to-connect, loose wire tucking & connected mid-span slack bias (zero allocs)
  private dragging = false;
  private readonly dragTarget = new THREE.Vector3();
  private tuckedTipPos: THREE.Vector3 | null = null;
  private readonly slackBias = new THREE.Vector3();
  private readonly _tuckScratch = new THREE.Vector3();

  // Reconnecting outward arc state (zero allocations during animation)
  private reconnectActive = false;
  private reconnectElapsed = 0;
  private readonly reconnectDuration = 0.34;
  private reconnectSide: 'start' | 'end' = 'end';
  private readonly reconnectStartTip = new THREE.Vector3();
  private readonly reconnectTargetTip = new THREE.Vector3();
  private readonly reconnectFromPts: THREE.Vector3[];

  constructor(
    wireId: string,
    waypoints: THREE.Vector3[],
    wireColor: WireColor,
    radius = 0.0045,
    opts?: VerletCableOptions
  ) {
    this.wireId = wireId;
    this.wireColor = wireColor;
    this.radius = radius;
    this.bootColor = opts?.bootColor ?? defaultBootColor(wireColor);
    this.outwardDir = opts?.outwardDir
      ? opts.outwardDir.clone().normalize()
      : new THREE.Vector3(0, 0, 1);
    this.strongUprightDroop = Boolean(opts?.strongUprightDroop);

    const safePts = waypoints.length >= 2
      ? waypoints.map((p) => p.clone())
      : [new THREE.Vector3(), new THREE.Vector3(0, -0.05, 0.02)];

    this.startAnchor = safePts[0].clone();
    this.endAnchor = safePts[safePts.length - 1].clone();
    this.origStartAnchor = this.startAnchor.clone();
    this.origEndAnchor = this.endAnchor.clone();

    // Split sampling when a grommet pin sits mid-route: 3 pts chassis + 7 pts dense bay pigtail
    let sampled: THREE.Vector3[];
    let pinIdx = 0;
    if (opts?.pinAnchorWorldPos && safePts.length >= 3) {
      let bestWp = 0;
      let bestDistSq = Infinity;
      for (let i = 0; i < safePts.length - 1; i++) {
        const dSq = safePts[i].distanceToSquared(opts.pinAnchorWorldPos);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestWp = i;
        }
      }
      if (bestWp > 0 && bestWp < safePts.length - 1) {
        const preCurve = new THREE.CatmullRomCurve3(safePts.slice(0, bestWp + 1));
        const postCurve = new THREE.CatmullRomCurve3(safePts.slice(bestWp));
        const prePts = preCurve.getPoints(Math.max(14, Math.min(28, bestWp * 2))); // dense whip spine (never collapsed)
        const postPts = postCurve.getPoints(6); // 7 pts (skip duplicate pin)
        sampled = [...prePts, ...postPts.slice(1)];
        pinIdx = prePts.length - 1;
      } else {
        const curve = new THREE.CatmullRomCurve3(safePts);
        sampled = curve.getPoints(Math.max(7, Math.min(10, safePts.length + 4)) - 1);
        pinIdx = 0;
      }
    } else {
      const curve = new THREE.CatmullRomCurve3(safePts);
      sampled = curve.getPoints(Math.max(7, Math.min(10, safePts.length + 4)) - 1);
      if (opts?.pinAnchorWorldPos) {
        let bestDistSq = Infinity;
        const maxPin = Math.max(0, sampled.length - 3);
        for (let i = 0; i <= maxPin; i++) {
          const dSq = sampled[i].distanceToSquared(opts.pinAnchorWorldPos);
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            pinIdx = i;
          }
        }
      }
    }

    this.grommetPinIndex = pinIdx;
    this.points = sampled.map((p) => p.clone());
    this.prevPoints = sampled.map((p) => p.clone());
    this.restPoints = sampled.map((p) => p.clone());
    this.origRestPoints = sampled.map((p) => p.clone());
    this.springOffsets = sampled.map(() => new THREE.Vector3());
    this.springVels = sampled.map(() => new THREE.Vector3());
    this._tmpPts = sampled.map((p) => p.clone());
    this.reconnectFromPts = sampled.map((p) => p.clone());
    this.segLens = new Array(Math.max(0, sampled.length - 1)).fill(0.02);
    this.detachedSegLens = new Array(Math.max(0, sampled.length - 1)).fill(0.02);
    this.recomputeSegLens();

    if (opts?.colliders && opts.colliders.length > 0) {
      this.resolveConnectedRestPoints(opts.colliders);
      for (let i = 0; i < this.restPoints.length; i++) {
        this.origRestPoints[i].copy(this.restPoints[i]);
      }
    }

    this.material = new THREE.MeshStandardMaterial({
      color: new THREE.Color(WIRE_COLORS_FIELD[wireColor]),
      roughness: 0.52,
      metalness: 0.06
    });

    const curve = new THREE.CatmullRomCurve3(this.restPoints);
    const tubularSegs = Math.max(14, safePts.length * 4);
    const geo = new THREE.TubeGeometry(curve, tubularSegs, radius, 6, false);
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.userData = { kind: 'wire', wireId, label: `${wireId} Wire (Click to pull / land spade)` };
    this.group.add(this.mesh);

    // Slim white heat-shrink ferrule collar aligned along curve tangent
    const ferruleGeo = new THREE.CylinderGeometry(radius * 1.24, radius * 1.24, 0.013, 8);
    const ferruleMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 });
    this.ferruleMesh = new THREE.Mesh(ferruleGeo, ferruleMat);
    this.alignFerrule(curve);
    this.group.add(this.ferruleMesh);

    // Insulated female quick-connect spade tip (visible whenever dangling or reconnecting)
    const spadeGeo = buildSpadeTipGeometry(radius);
    this.spadeTipMat = new THREE.MeshStandardMaterial({
      color: this.bootColor,
      roughness: 0.44,
      metalness: 0.14
    });
    this.spadeTipMesh = new THREE.Mesh(spadeGeo, this.spadeTipMat);
    this.spadeTipMesh.visible = false;
    this.spadeTipMesh.userData = {
      kind: 'wire',
      wireId,
      label: `${wireId} Spade Connector (Click to reconnect)`
    };
    this.syncSpadeTip(curve);
    this.group.add(this.spadeTipMesh);
  }

  private recomputeSegLens(): void {
    const n = this.restPoints.length;
    this.segLens.length = Math.max(0, n - 1);
    this.detachedSegLens.length = Math.max(0, n - 1);
    for (let i = 0; i < n - 1; i++) {
      const len = Math.max(0.004, this.restPoints[i].distanceTo(this.restPoints[i + 1]));
      this.segLens[i] = len;
      this.detachedSegLens[i] = i >= this.grommetPinIndex ? Math.max(len, 0.018) : len;
    }
  }

  private buildIgnoreSetForAnchor(
    anchor: THREE.Vector3,
    colliders: readonly WireCollider[],
    out: Set<string>
  ): void {
    out.clear();
    const nearTol = 0.016;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (c.kind === 'bounds') continue;
      if (c.kind === 'cylinder') {
        if (
          anchor.y >= c.minY - nearTol &&
          anchor.y <= c.maxY + nearTol &&
          Math.hypot(anchor.x - c.cx, anchor.z - c.cz) <= c.radius + nearTol
        ) {
          out.add(c.id);
        }
      } else if (
        anchor.x >= c.minX - nearTol && anchor.x <= c.maxX + nearTol &&
        anchor.y >= c.minY - nearTol && anchor.y <= c.maxY + nearTol &&
        anchor.z >= c.minZ - nearTol && anchor.z <= c.maxZ + nearTol
      ) {
        out.add(c.id);
      }
    }
  }

  private alignFerrule(curve: THREE.CatmullRomCurve3): void {
    const t = 0.22;
    const fp = curve.getPoint(t);
    const tangent = curve.getTangent(t).normalize();
    this.ferruleMesh.position.copy(fp);
    if (tangent.lengthSq() > 0.0001) {
      this.ferruleQuat.setFromUnitVectors(UP_AXIS, tangent);
      this.ferruleMesh.quaternion.copy(this.ferruleQuat);
    }
  }

  private syncSpadeTip(curve: THREE.CatmullRomCurve3): void {
    const activeSide = this.reconnectActive ? this.reconnectSide : this.detachedSide;
    const t = activeSide === 'start' ? 0 : 1;
    const pts = this.detachedEnd || this.reconnectActive ? this.points : this.restPoints;
    const tip = activeSide === 'start' ? pts[0] : pts[pts.length - 1];
    this.spadeTipPos.copy(tip);
    curve.getTangent(t, _tanTmp);
    if (activeSide === 'start') _tanTmp.negate();
    if (_tanTmp.lengthSq() < 1e-6) _tanTmp.set(0, -1, 0.25).normalize();
    else _tanTmp.normalize();
    this.spadeTipQuat.setFromUnitVectors(UP_AXIS, _tanTmp);
    this.spadeTipMesh.position.copy(this.spadeTipPos);
    this.spadeTipMesh.quaternion.copy(this.spadeTipQuat);
    this.spadeTipMesh.visible = this.detachedEnd || this.reconnectActive;
  }

  public setColorblindMode(cb: boolean): void {
    this.material.color.set(getWireHex(this.wireColor, cb));
  }

  private captureBounds(colliders: readonly WireCollider[]): void {
    if (this.boundsCollider) return;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (c.kind === 'bounds') {
        this.boundsCollider = c;
        const tol = 0.012;
        const inside = (p: THREE.Vector3) =>
          p.x >= c.minX - tol && p.x <= c.maxX + tol &&
          p.y >= c.minY - tol && p.y <= c.maxY + tol &&
          p.z >= c.minZ - tol && p.z <= c.maxZ + tol;
        this.bayAtStart =
          this.grommetPinIndex > 0 && inside(this.origStartAnchor) && !inside(this.origEndAnchor);
        this.bayContained =
          this.grommetPinIndex > 0 || (inside(this.origStartAnchor) && inside(this.origEndAnchor));
        return;
      }
    }
  }

  public resolveConnectedRestPoints(colliders: readonly WireCollider[]): void {
    this.captureBounds(colliders);
    if (!colliders || colliders.length === 0) return;
    const n = this.restPoints.length;
    if (n < 3) return;
    const startSim = this.bayAtStart ? 1 : this.grommetPinIndex + 1;
    const endSim = this.bayAtStart ? this.grommetPinIndex - 1 : n - 2;
    if (startSim > endSim) return;

    const anchorRef = this.bayAtStart ? this.startAnchor : this.endAnchor;
    this.buildIgnoreSetForAnchor(anchorRef, colliders, this._ignoreSetScratch);
    const ignoreEnd = this._ignoreSetScratch;

    const segStart = this.bayAtStart ? 0 : startSim - 1;
    const segEnd = this.bayAtStart ? this.grommetPinIndex - 1 : n - 2;

    // 8 PBD iterations keeping chassis run untouched and bay run clear of every solid collider
    for (let iter = 0; iter < 8; iter++) {
      for (let i = startSim; i <= endSim; i++) {
        const pt = this.restPoints[i];
        // Gentle Laplacian smoothness so curves stay neat
        const prev = this.restPoints[i - 1];
        const next = this.restPoints[i + 1];
        pt.x += ((prev.x + next.x) * 0.5 - pt.x) * 0.14;
        pt.y += ((prev.y + next.y) * 0.5 - pt.y) * 0.14;
        pt.z += ((prev.z + next.z) * 0.5 - pt.z) * 0.14;

        // Ignore colliders only within 16 mm of seated terminal landing
        const nearEnd = pt.distanceToSquared(anchorRef) <= 0.016 * 0.016;
        resolvePointAgainstWireColliders(
          pt,
          this.radius,
          colliders,
          this.outwardDir,
          nearEnd ? ignoreEnd : undefined
        );
      }
      for (let i = segStart; i <= segEnd; i++) {
        const a = this.restPoints[i];
        const b = this.restPoints[i + 1];
        const nearEnd = this.bayAtStart
          ? a.distanceToSquared(anchorRef) <= 0.016 * 0.016
          : b.distanceToSquared(anchorRef) <= 0.016 * 0.016;
        const aPinned = this.bayAtStart ? i === 0 : i <= this.grommetPinIndex;
        const bPinned = this.bayAtStart ? i + 1 >= this.grommetPinIndex : i + 1 >= n - 1;
        resolveSegmentMidpoint(
          a,
          b,
          aPinned,
          bPinned,
          this.radius,
          colliders,
          this.outwardDir,
          nearEnd ? ignoreEnd : undefined
        );
      }
      this.restPoints[0].copy(this.startAnchor);
      this.restPoints[n - 1].copy(this.endAnchor);
    }

    this.recomputeSegLens();
    if (!this.detachedEnd && !this.reconnectActive) {
      for (let i = 0; i < n; i++) {
        this.points[i].copy(this.restPoints[i]);
        this.prevPoints[i].copy(this.restPoints[i]);
      }
      if (this.mesh) this.rebuildGeometry();
    }
  }

  public setState(
    status: 'seated' | 'partial' | 'detached',
    detachedSide: 'start' | 'end' = 'end',
    skipReconnectAnim = false
  ): void {
    const nextDetached = status === 'detached';
    const nextPartial = status === 'partial';
    if (
      this.detachedEnd === nextDetached &&
      this.partialOffset === nextPartial &&
      (!nextDetached || this.detachedSide === detachedSide)
    ) {
      return;
    }
    const wasDetached = this.detachedEnd;
    const prevSide = this.detachedSide;

    this.detachedEnd = nextDetached;
    this.detachedSide = detachedSide;
    this.detachedSettled = false;
    this.detachedAgeSec = 0;
    this.partialOffset = nextPartial;

    if (nextDetached) {
      this.reconnectActive = false;
      this.jiggling = false;
      this.dragging = false;
      this.tuckedTipPos = null;
      const n = this.points.length;
      for (let i = 0; i < n; i++) {
        this.points[i].copy(this.restPoints[i]);
        this.prevPoints[i].copy(this.restPoints[i]);
      }
      if (detachedSide === 'end') {
        const pin = this.grommetPinIndex;
        const span = Math.max(1, n - 1 - pin);
        const uprightTip = this.strongUprightDroop && this.points[n - 1].y > this.points[pin].y + 0.03;
        for (let i = pin + 1; i < n; i++) {
          const t = (i - pin) / span;
          this.points[i].x += (this.outwardDir.x * 0.028 + (uprightTip ? 0.024 : 0)) * t;
          this.points[i].y += (uprightTip ? -0.028 : 0.006 + this.outwardDir.y * 0.010) * t;
          this.points[i].z += this.outwardDir.z * 0.028 * t;
          if (this.boundsCollider && this.bayContained) {
            clampPointToBounds(this.points[i], this.radius, this.boundsCollider);
          }
          this.prevPoints[i].copy(this.points[i]);
        }
      } else {
        const pin = n - 1;
        const span = Math.max(1, pin);
        const uprightTip = this.strongUprightDroop && this.points[0].y > this.points[pin].y + 0.03;
        for (let i = 0; i < pin; i++) {
          const t = (pin - i) / span;
          this.points[i].x += (this.outwardDir.x * 0.028 + (uprightTip ? 0.024 : 0)) * t;
          this.points[i].y += (uprightTip ? -0.028 : 0.006 + this.outwardDir.y * 0.010) * t;
          this.points[i].z += this.outwardDir.z * 0.028 * t;
          if (this.boundsCollider && this.bayContained) {
            clampPointToBounds(this.points[i], this.radius, this.boundsCollider);
          }
          this.prevPoints[i].copy(this.points[i]);
        }
      }
    } else if (wasDetached && !skipReconnectAnim) {
      // Smooth lifted in-bay reconnecting arc around solid components
      this.dragging = false;
      this.tuckedTipPos = null;
      this.reconnectActive = true;
      this.reconnectElapsed = 0;
      this.reconnectSide = prevSide;
      this.jiggling = false;
      const n = this.points.length;
      for (let i = 0; i < n; i++) {
        this.reconnectFromPts[i].copy(this.points[i]);
      }
      if (prevSide === 'start') {
        this.reconnectStartTip.copy(this.points[0]);
        this.reconnectTargetTip.copy(this.startAnchor);
      } else {
        this.reconnectStartTip.copy(this.points[n - 1]);
        this.reconnectTargetTip.copy(this.endAnchor);
      }
    } else {
      this.reconnectActive = false;
      this.impulse(0.018);
    }
    this.rebuildGeometry();
  }

  public getWorldPoints(): Array<[number, number, number]> {
    const src = this.detachedEnd || this.reconnectActive ? this.points : this.restPoints;
    return src.map((p) => [
      Number(p.x.toFixed(4)),
      Number(p.y.toFixed(4)),
      Number(p.z.toFixed(4))
    ]);
  }

  /** Returns midpoints of bay-side segments for collision auditing (no extra allocs on callers if reused). */
  public getBaySegmentMidpoints(): Array<[number, number, number]> {
    const src = this.detachedEnd || this.reconnectActive ? this.points : this.restPoints;
    const startIdx = this.bayAtStart ? 0 : this.detachedSide === 'start' ? 0 : this.grommetPinIndex;
    const endIdx = this.bayAtStart ? this.grommetPinIndex : src.length - 1;
    this._midSamples.length = 0;
    for (let i = startIdx; i < endIdx; i++) {
      const a = src[i];
      const b = src[i + 1];
      this._midSamples.push([
        Number(((a.x + b.x) * 0.5).toFixed(4)),
        Number(((a.y + b.y) * 0.5).toFixed(4)),
        Number(((a.z + b.z) * 0.5).toFixed(4))
      ]);
    }
    return this._midSamples;
  }

  public getSpadeTipWorldPos(out: THREE.Vector3): THREE.Vector3 {
    return out.copy(this.spadeTipPos);
  }

  /** True when this harness is routed inside the electrical bay (audit & containment apply). */
  public isBayContained(): boolean {
    return this.bayContained;
  }

  /** World points strictly after the grommet pin (bay pigtail), or all points for bay-only wires. */
  public getBayWorldPoints(): Array<[number, number, number]> {
    const src = this.detachedEnd || this.reconnectActive ? this.points : this.restPoints;
    const out: Array<[number, number, number]> = [];
    if (this.bayAtStart) {
      for (let i = 0; i < this.grommetPinIndex && i < src.length; i++) {
        out.push([src[i].x, src[i].y, src[i].z]);
      }
      return out;
    }
    const first = this.grommetPinIndex > 0 ? this.grommetPinIndex + 1 : 0;
    for (let i = first; i < src.length; i++) out.push([src[i].x, src[i].y, src[i].z]);
    return out;
  }

  /** Chassis / whip spine points up to and including the grommet pin (empty for bay-only wires). */
  public getExteriorWorldPoints(): Array<[number, number, number]> {
    const src = this.detachedEnd || this.reconnectActive ? this.points : this.restPoints;
    const out: Array<[number, number, number]> = [];
    if (this.grommetPinIndex <= 0) return out;
    if (this.bayAtStart) {
      for (let i = this.grommetPinIndex; i < src.length; i++) {
        out.push([src[i].x, src[i].y, src[i].z]);
      }
      return out;
    }
    for (let i = 0; i <= this.grommetPinIndex && i < src.length; i++) out.push([src[i].x, src[i].y, src[i].z]);
    return out;
  }

  public isDetached(): boolean {
    return this.detachedEnd;
  }

  public isDetachedMoving(): boolean {
    return this.detachedEnd && !this.detachedSettled;
  }

  public isReconnecting(): boolean {
    return this.reconnectActive;
  }

  public isJiggling(): boolean {
    return this.jiggling;
  }

  public isCustomRouted(): boolean {
    return this.hasCustomEndpoints;
  }

  public isHeld(): boolean {
    return this.heldHighlight;
  }

  public isDragging(): boolean {
    return this.dragging;
  }

  public isTucked(): boolean {
    return this.tuckedTipPos !== null;
  }

  public getSlackBias(out: THREE.Vector3): THREE.Vector3 {
    return out.copy(this.slackBias);
  }

  /** Begin interactive dragging of a detached spade tip inside the bay. */
  public beginDrag(worldPos: THREE.Vector3, colliders?: readonly WireCollider[]): void {
    if (!this.detachedEnd) return;
    if (colliders) this.captureBounds(colliders);
    this.dragging = true;
    this.detachedSettled = false;
    this.detachedAgeSec = 0;
    this.dragTarget.copy(worldPos);
    if (colliders && colliders.length > 0) {
      resolvePointAgainstWireColliders(this.dragTarget, this.radius, colliders, this.outwardDir);
    } else if (this.boundsCollider) {
      clampPointToBounds(this.dragTarget, this.radius, this.boundsCollider);
    }
    this.rebuildGeometry();
  }

  /** Move a dragged detached wire spade smoothly inside the bay with gentle spring follow. */
  public updateDrag(worldPos: THREE.Vector3, colliders?: readonly WireCollider[]): void {
    if (!this.detachedEnd || !this.dragging) return;
    if (colliders) this.captureBounds(colliders);
    this.dragTarget.copy(worldPos);
    if (colliders && colliders.length > 0) {
      resolvePointAgainstWireColliders(this.dragTarget, this.radius, colliders, this.outwardDir);
    } else if (this.boundsCollider) {
      clampPointToBounds(this.dragTarget, this.radius, this.boundsCollider);
    }

    const n = this.points.length;
    const simFromStart = this.detachedSide === 'start';
    const pinIdx = simFromStart ? n - 1 : this.grommetPinIndex;
    const tipIdx = simFromStart ? 0 : n - 1;
    const pinPos = simFromStart ? this.endAnchor : this.restPoints[pinIdx];
    const span = Math.max(1, Math.abs(tipIdx - pinIdx));

    this.points[tipIdx].lerp(this.dragTarget, 0.72);
    for (let i = 1; i < span; i++) {
      const idx = simFromStart ? pinIdx - i : pinIdx + i;
      const t = i / span;
      this._tuckScratch.lerpVectors(pinPos, this.points[tipIdx], t);
      this._tuckScratch.y -= Math.sin(t * Math.PI) * 0.014;
      this.prevPoints[idx].copy(this.points[idx]);
      this.points[idx].lerp(this._tuckScratch, 0.55);
      if (colliders && colliders.length > 0) {
        resolvePointAgainstWireColliders(this.points[idx], this.radius, colliders, this.outwardDir);
      }
    }
    for (let iter = 0; iter < 3; iter++) {
      if (colliders && colliders.length > 0) {
        const segStart = simFromStart ? 0 : pinIdx;
        for (let i = segStart; i < n - 1; i++) {
          resolveSegmentMidpoint(
            this.points[i],
            this.points[i + 1],
            simFromStart ? i === pinIdx : i <= pinIdx,
            simFromStart ? i + 1 === pinIdx : i + 1 === tipIdx,
            this.radius,
            colliders,
            this.outwardDir
          );
        }
      }
      if (simFromStart) this.points[n - 1].copy(this.endAnchor);
      else this.points[pinIdx].copy(this.restPoints[pinIdx]);
    }
    this.rebuildGeometry();
  }

  /** Finish dragging a detached wire: tuck cleanly at its released position with gentle settling jiggle. */
  public commitTuck(colliders?: readonly WireCollider[], snapped = false): void {
    this.dragging = false;
    if (snapped) {
      this.tuckedTipPos = null;
      return;
    }
    if (!this.detachedEnd) return;
    if (colliders) this.captureBounds(colliders);
    const tipIdx = this.detachedSide === 'start' ? 0 : this.points.length - 1;
    const clamped = this.points[tipIdx].clone();
    if (colliders && colliders.length > 0) {
      resolvePointAgainstWireColliders(clamped, this.radius, colliders, this.outwardDir);
    } else if (this.boundsCollider) {
      clampPointToBounds(clamped, this.radius, this.boundsCollider);
    }
    this.tuckedTipPos = clamped;
    this.points[tipIdx].copy(clamped);
    this.detachedSettled = false;
    this.detachedAgeSec = 0;
    this.rebuildGeometry();
  }

  /** Push/tuck a connected wire's mid-span slack bend aside inside the bay. */
  public nudgeMidSpan(deltaWorld: THREE.Vector3, colliders?: readonly WireCollider[]): void {
    if (this.detachedEnd || this.reconnectActive) return;
    if (colliders) this.captureBounds(colliders);
    this.slackBias.add(deltaWorld);
    const maxBias = 0.038;
    const len = this.slackBias.length();
    if (len > maxBias) this.slackBias.multiplyScalar(maxBias / len);
    this.rebuildGeometry();
  }

  /** Release mid-span slack nudge with a subtle damped flexible jiggle. */
  public commitMidSpanNudge(): void {
    if (this.detachedEnd || this.reconnectActive) return;
    this.impulse(0.010);
  }

  public setHeldHighlight(held: boolean): void {
    if (this.heldHighlight === held) return;
    this.heldHighlight = held;
    if (held) {
      this.material.emissive.setHex(0x00e5ff);
      this.material.emissiveIntensity = 0.65;
      this.spadeTipMat.emissive.setHex(0x00e5ff);
      this.spadeTipMat.emissiveIntensity = 0.65;
    } else {
      this.material.emissive.setHex(0x000000);
      this.material.emissiveIntensity = 0;
      this.spadeTipMat.emissive.setHex(0x000000);
      this.spadeTipMat.emissiveIntensity = 0;
    }
  }

  public setDynamicEndpoints(
    startPos: THREE.Vector3 | null,
    endPos: THREE.Vector3 | null,
    colliders?: readonly WireCollider[]
  ): boolean {
    const targetStart = startPos ?? this.origStartAnchor;
    const targetEnd = endPos ?? this.origEndAnchor;
    const isDefault =
      targetStart.distanceToSquared(this.origStartAnchor) < 1e-6 &&
      targetEnd.distanceToSquared(this.origEndAnchor) < 1e-6;
    if (isDefault && !this.hasCustomEndpoints) return false;
    if (
      targetStart.distanceToSquared(this.startAnchor) < 1e-6 &&
      targetEnd.distanceToSquared(this.endAnchor) < 1e-6
    ) {
      return false;
    }
    this.startAnchor.copy(targetStart);
    this.endAnchor.copy(targetEnd);
    this.detachedSettled = false;
    this.detachedAgeSec = 0;
    this.slackBias.set(0, 0, 0);
    this.hasCustomEndpoints = !isDefault;
    if (isDefault) {
      for (let i = 0; i < this.restPoints.length; i++) {
        this.restPoints[i].copy(this.origRestPoints[i]);
      }
      this.recomputeSegLens();
    } else {
      const n = this.restPoints.length;
      const pin = this.grommetPinIndex;
      // Preserve the entire chassis/whip/grommet spine 0..pin; re-route ONLY the bay pigtail pin..n-1
      const pinPos = _pinScratch.copy(pin > 0 ? this.restPoints[pin] : this.startAnchor);
      if (pin === 0) this.restPoints[0].copy(this.startAnchor);
      const topLanding = this.endAnchor.y > 0.51;
      const approachY = topLanding ? this.endAnchor.y + 0.018 : this.endAnchor.y;
      const approachZ = Math.min(this.endAnchor.z, 0.364);
      const span = Math.max(1, n - 1 - pin);
      for (let i = pin + 1; i < n; i++) {
        const t = (i - pin) / span;
        const p = this.restPoints[i];
        if (t < 0.85) {
          const u = t / 0.85;
          p.x = pinPos.x + (this.endAnchor.x - pinPos.x) * u;
          p.y = pinPos.y + (approachY - pinPos.y) * u + Math.sin(u * Math.PI) * 0.012;
          p.z = pinPos.z + (approachZ - pinPos.z) * u;
        } else {
          const u = (t - 0.85) / 0.15;
          p.x = this.endAnchor.x;
          p.y = approachY + (this.endAnchor.y - approachY) * u;
          p.z = approachZ + (this.endAnchor.z - approachZ) * u;
        }
      }
      this.restPoints[n - 1].copy(this.endAnchor);
      if (colliders && colliders.length > 0) {
        this.resolveConnectedRestPoints(colliders);
      } else {
        this.recomputeSegLens();
      }
    }
    if (!this.detachedEnd && !this.reconnectActive) {
      for (let i = 0; i < this.points.length; i++) {
        this.points[i].copy(this.restPoints[i]);
        this.prevPoints[i].copy(this.restPoints[i]);
      }
    }
    this.rebuildGeometry();
    return true;
  }

  /**
   * Replaces the full rest-state waypoint spine (resampled to match the existing node count)
   * so GLB-anchored harnesses can follow clean perimeter bends instead of straight diagonals.
   */
  public setRouteWaypoints(waypoints: readonly THREE.Vector3[]): void {
    if (waypoints.length < 2) return;
    const n = this.restPoints.length;
    const curve = new THREE.CatmullRomCurve3(waypoints.map((p) => p.clone()));
    for (let i = 0; i < n; i++) {
      const t = n <= 1 ? 0 : i / (n - 1);
      curve.getPoint(t, this.restPoints[i]);
      this.origRestPoints[i].copy(this.restPoints[i]);
    }
    this.startAnchor.copy(this.restPoints[0]);
    this.endAnchor.copy(this.restPoints[n - 1]);
    this.origStartAnchor.copy(this.startAnchor);
    this.origEndAnchor.copy(this.endAnchor);
    this.hasCustomEndpoints = false;
    this.detachedSettled = false;
    this.detachedAgeSec = 0;
    this.slackBias.set(0, 0, 0);
    this.recomputeSegLens();
    if (!this.detachedEnd && !this.reconnectActive) {
      for (let i = 0; i < this.points.length; i++) {
        this.points[i].copy(this.restPoints[i]);
        this.prevPoints[i].copy(this.restPoints[i]);
      }
    }
    this.rebuildGeometry();
  }

  public impulse(strength = 0.016, dir?: THREE.Vector3): void {
    if (this.detachedEnd || this.reconnectActive) return;
    const n = this.springVels.length;
    if (n < 3) return;
    const dx = dir ? dir.x : 0.65;
    const dy = dir ? dir.y : 0.35;
    const dz = dir ? dir.z : 0.85;
    const len = Math.hypot(dx, dy, dz) || 1;
    for (let i = Math.max(1, this.grommetPinIndex + 1); i < n - 1; i++) {
      const bell = Math.sin((Math.PI * i) / (n - 1));
      const v = strength * 18 * bell;
      this.springVels[i].x += (dx / len) * v;
      this.springVels[i].y += (dy / len) * v;
      this.springVels[i].z += (dz / len) * v;
    }
    this.jiggling = true;
  }

  public resetSpring(): void {
    this.jiggling = false;
    this.dragging = false;
    this.tuckedTipPos = null;
    this.slackBias.set(0, 0, 0);
    this.reconnectActive = false;
    this.reconnectElapsed = 0;
    this.detachedSettled = false;
    this.detachedAgeSec = 0;
    for (let i = 0; i < this.springOffsets.length; i++) {
      this.springOffsets[i].set(0, 0, 0);
      this.springVels[i].set(0, 0, 0);
    }
    this.rebuildGeometry();
  }

  public stepSpring(dt: number): boolean {
    if (this.detachedEnd || this.reconnectActive) {
      this.jiggling = false;
      return false;
    }
    if (!this.jiggling) return false;
    const k = 175;
    const c = 10.5;
    let maxEnergy = 0;
    for (let i = Math.max(1, this.grommetPinIndex + 1); i < this.springOffsets.length - 1; i++) {
      const o = this.springOffsets[i];
      const v = this.springVels[i];
      v.x += (-k * o.x - c * v.x) * dt;
      v.y += (-k * o.y - c * v.y) * dt;
      v.z += (-k * o.z - c * v.z) * dt;
      o.x += v.x * dt;
      o.y += v.y * dt;
      o.z += v.z * dt;
      const e = Math.abs(o.x) + Math.abs(o.y) + Math.abs(o.z) + (Math.abs(v.x) + Math.abs(v.y) + Math.abs(v.z)) * 0.04;
      if (e > maxEnergy) maxEnergy = e;
    }
    if (maxEnergy < 0.0003) {
      this.jiggling = false;
      for (let i = 0; i < this.springOffsets.length; i++) {
        this.springOffsets[i].set(0, 0, 0);
        this.springVels[i].set(0, 0, 0);
      }
      this.rebuildGeometry();
      return false;
    }
    this.rebuildGeometry();
    return true;
  }

  public getDistanceSqToPoint(p: THREE.Vector3): number {
    const pts = this.detachedEnd || this.reconnectActive ? this.points : this.restPoints;
    let best = Infinity;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const abx = b.x - a.x;
      const aby = b.y - a.y;
      const abz = b.z - a.z;
      const abLenSq = abx * abx + aby * aby + abz * abz || 0.00001;
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / abLenSq));
      const cx = a.x + abx * t - p.x;
      const cy = a.y + aby * t - p.y;
      const cz = a.z + abz * t - p.z;
      const dSq = cx * cx + cy * cy + cz * cz;
      if (dSq < best) best = dSq;
    }
    if (this.detachedEnd || this.reconnectActive) {
      const tipDSq = this.spadeTipPos.distanceToSquared(p);
      if (tipDSq < best) best = tipDSq;
    }
    return best;
  }

  public step(dt: number, colliders?: readonly WireCollider[]): void {
    if (colliders) this.captureBounds(colliders);
    if (this.reconnectActive) {
      this.stepReconnect(dt, colliders);
      return;
    }
    if (this.dragging) {
      return;
    }
    if (!this.detachedEnd || this.detachedSettled) return;

    const tucked = this.tuckedTipPos;
    const gravity = tucked ? -0.35 * dt * dt : (this.strongUprightDroop ? -5.5 : -3.2) * dt * dt;
    const peelBias = tucked ? 0 : 0.00016;
    const bendK = 0.12;
    const n = this.points.length;
    const simFromStart = this.detachedSide === 'start';
    const pinIdx = simFromStart ? n - 1 : this.grommetPinIndex;
    const tipIdx = simFromStart ? 0 : n - 1;
    const startSim = simFromStart ? 0 : pinIdx + 1;
    const endSim = simFromStart ? n - 2 : n - 1;

    for (let i = startSim; i <= endSim; i++) {
      const cur = this.points[i];
      const prev = this.prevPoints[i];
      const vx = (cur.x - prev.x) * (tucked ? 0.78 : 0.87);
      const vy = (cur.y - prev.y) * (tucked ? 0.78 : 0.87);
      const vz = (cur.z - prev.z) * (tucked ? 0.78 : 0.87);
      prev.copy(cur);
      cur.x += vx + this.outwardDir.x * peelBias;
      cur.y += vy + gravity;
      cur.z += vz + this.outwardDir.z * peelBias;
    }
    if (tucked) {
      // Soft damped spring keeps a tucked wire right where the player placed it
      this.points[tipIdx].lerp(tucked, 0.24);
    }

    const applyPins = () => {
      if (simFromStart) {
        this.points[n - 1].copy(this.endAnchor);
      } else {
        for (let i = 0; i <= pinIdx; i++) {
          this.points[i].copy(this.restPoints[i]);
        }
        this.points[0].copy(this.startAnchor);
      }
    };

    const segStart = simFromStart ? 0 : pinIdx;
    const segEnd = n - 2;
    applyPins();

    for (let iter = 0; iter < 6; iter++) {
      // Smooth bend stiffness so dangling leads don't kink sharply
      for (let i = startSim; i <= endSim; i++) {
        if (i > 0 && i < n - 1) {
          const prev = this.points[i - 1];
          const next = this.points[i + 1];
          const cur = this.points[i];
          cur.x += ((prev.x + next.x) * 0.5 - cur.x) * bendK;
          cur.y += ((prev.y + next.y) * 0.5 - cur.y) * bendK;
          cur.z += ((prev.z + next.z) * 0.5 - cur.z) * bendK;
        }
      }
      for (let i = segStart; i <= segEnd; i++) {
        const a = this.points[i];
        const b = this.points[i + 1];
        const targetLen = this.detachedSegLens[i] ?? this.segLens[i] ?? 0.02;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dz = b.z - a.z;
        const dist = Math.hypot(dx, dy, dz) || 0.0001;
        const diff = (dist - targetLen) / dist;
        const aPinned = simFromStart ? i === pinIdx : i <= pinIdx;
        const bPinned = simFromStart ? i + 1 === pinIdx : i + 1 <= pinIdx;
        if (aPinned && !bPinned) {
          b.x -= dx * diff;
          b.y -= dy * diff;
          b.z -= dz * diff;
        } else if (!aPinned && bPinned) {
          a.x += dx * diff;
          a.y += dy * diff;
          a.z += dz * diff;
        } else if (!aPinned && !bPinned) {
          a.x += dx * diff * 0.5;
          a.y += dy * diff * 0.5;
          a.z += dz * diff * 0.5;
          b.x -= dx * diff * 0.5;
          b.y -= dy * diff * 0.5;
          b.z -= dz * diff * 0.5;
        }
      }
      if (colliders && colliders.length > 0) {
        for (let i = startSim; i <= endSim; i++) {
          resolvePointAgainstWireColliders(this.points[i], this.radius, colliders, this.outwardDir);
        }
        for (let i = segStart; i <= segEnd; i++) {
          const aPinned = simFromStart ? i === pinIdx : i <= pinIdx;
          const bPinned = simFromStart ? i + 1 === pinIdx : i + 1 <= pinIdx;
          resolveSegmentMidpoint(
            this.points[i],
            this.points[i + 1],
            aPinned,
            bPinned,
            this.radius,
            colliders,
            this.outwardDir
          );
        }
      }
      applyPins();
    }

    if (colliders && colliders.length > 0) {
      for (let i = startSim; i <= endSim; i++) {
        resolvePointAgainstWireColliders(this.points[i], this.radius, colliders, this.outwardDir);
      }
      for (let i = segStart; i <= segEnd; i++) {
        const aPinned = simFromStart ? i === pinIdx : i <= pinIdx;
        const bPinned = simFromStart ? i + 1 === pinIdx : i + 1 <= pinIdx;
        resolveSegmentMidpoint(
          this.points[i],
          this.points[i + 1],
          aPinned,
          bPinned,
          this.radius,
          colliders,
          this.outwardDir
        );
      }
      applyPins();
    }

    let maxMove = 0;
    for (let i = startSim; i <= endSim; i++) {
      const cur = this.points[i];
      const prev = this.prevPoints[i];
      const mv = Math.abs(cur.x - prev.x) + Math.abs(cur.y - prev.y) + Math.abs(cur.z - prev.z);
      if (mv > maxMove) maxMove = mv;
    }
    this.detachedAgeSec += dt;
    const minSettleAge = this.strongUprightDroop ? 0.55 : 0.38;
    const maxSettleAge = this.strongUprightDroop ? 1.25 : 0.85;
    const moveEps = this.strongUprightDroop ? 0.0005 : 0.0008;
    if ((this.detachedAgeSec >= minSettleAge && maxMove < moveEps) || this.detachedAgeSec >= maxSettleAge) {
      this.detachedSettled = true;
    }
    this.rebuildGeometry();
  }

  private stepReconnect(dt: number, colliders?: readonly WireCollider[]): void {
    if (colliders) this.captureBounds(colliders);
    this.reconnectElapsed += dt;
    const u = Math.min(1, this.reconnectElapsed / this.reconnectDuration);
    const ease = u * u * (3 - 2 * u);
    const arcLift = Math.sin(u * Math.PI);
    const n = this.points.length;
    const simFromStart = this.reconnectSide === 'start';
    const pinIdx = simFromStart ? n - 1 : this.grommetPinIndex;
    const startSim = simFromStart ? 1 : pinIdx + 1;
    const endSim = simFromStart ? n - 2 : n - 2;

    if (colliders && colliders.length > 0) {
      this.buildIgnoreSetForAnchor(this.reconnectTargetTip, colliders, this._ignoreSetScratch);
    } else {
      this._ignoreSetScratch.clear();
    }
    const ignoreTarget = this._ignoreSetScratch;

    // Clean in-bay lift: up + lateral (never forward toward the closed access cover)
    const lateralSign = this.outwardDir.x >= 0 ? 1 : -1;
    _arcTmp.lerpVectors(this.reconnectStartTip, this.reconnectTargetTip, ease);
    _arcTmp.x += lateralSign * 0.022 * arcLift;
    _arcTmp.y += 0.028 * arcLift;
    _arcTmp.z += 0.012 * arcLift;

    for (let i = 0; i < n; i++) {
      this.points[i].lerpVectors(this.reconnectFromPts[i], this.restPoints[i], ease);
      if ((simFromStart && i < pinIdx) || (!simFromStart && i > pinIdx)) {
        const w = simFromStart ? (pinIdx - i) / Math.max(1, pinIdx) : (i - pinIdx) / Math.max(1, n - 1 - pinIdx);
        this.points[i].x += lateralSign * 0.016 * arcLift * w;
        this.points[i].y += 0.020 * arcLift * w;
        this.points[i].z += 0.008 * arcLift * w;
      }
    }

    const applyArcPins = () => {
      if (simFromStart) {
        this.points[0].copy(_arcTmp);
        this.points[n - 1].copy(this.endAnchor);
      } else {
        for (let i = 0; i <= pinIdx; i++) this.points[i].copy(this.restPoints[i]);
        this.points[0].copy(this.startAnchor);
        this.points[n - 1].copy(_arcTmp);
      }
    };

    const segStart = simFromStart ? 0 : pinIdx;
    const segEnd = n - 2;
    applyArcPins();

    if (colliders && colliders.length > 0) {
      for (let iter = 0; iter < 5; iter++) {
        for (let i = segStart; i <= segEnd; i++) {
          const a = this.points[i];
          const b = this.points[i + 1];
          const targetLen = this.segLens[i] ?? 0.02;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dz = b.z - a.z;
          const dist = Math.hypot(dx, dy, dz) || 0.0001;
          const diff = (dist - targetLen) / dist;
          const aPinned = simFromStart ? i === 0 || i === pinIdx : i <= pinIdx;
          const bPinned = simFromStart ? i + 1 === pinIdx : i + 1 === n - 1;
          if (aPinned && !bPinned) {
            b.x -= dx * diff; b.y -= dy * diff; b.z -= dz * diff;
          } else if (!aPinned && bPinned) {
            a.x += dx * diff; a.y += dy * diff; a.z += dz * diff;
          } else if (!aPinned && !bPinned) {
            a.x += dx * diff * 0.5; a.y += dy * diff * 0.5; a.z += dz * diff * 0.5;
            b.x -= dx * diff * 0.5; b.y -= dy * diff * 0.5; b.z -= dz * diff * 0.5;
          }
        }
        for (let i = startSim; i <= endSim; i++) {
          const nearEnd = this.points[i].distanceToSquared(this.reconnectTargetTip) <= 0.016 * 0.016;
          resolvePointAgainstWireColliders(
            this.points[i],
            this.radius,
            colliders,
            this.outwardDir,
            nearEnd ? ignoreTarget : undefined
          );
        }
        for (let i = segStart; i <= segEnd; i++) {
          const aPinned = simFromStart ? i === 0 || i === pinIdx : i <= pinIdx;
          const bPinned = simFromStart ? i + 1 === pinIdx : i + 1 === n - 1;
          const nearEnd =
            this.points[i].distanceToSquared(this.reconnectTargetTip) <= 0.016 * 0.016 ||
            this.points[i + 1].distanceToSquared(this.reconnectTargetTip) <= 0.016 * 0.016;
          resolveSegmentMidpoint(
            this.points[i],
            this.points[i + 1],
            aPinned,
            bPinned,
            this.radius,
            colliders,
            this.outwardDir,
            nearEnd ? ignoreTarget : undefined
          );
        }
        applyArcPins();
      }
      // Keep the moving tip itself clear during the middle of the arc
      if (u < 0.88) {
        resolvePointAgainstWireColliders(
          simFromStart ? this.points[0] : this.points[n - 1],
          this.radius,
          colliders,
          this.outwardDir
        );
      }
    }

    if (u >= 1) {
      this.reconnectActive = false;
      this.reconnectElapsed = 0;
      for (let i = 0; i < n; i++) {
        this.points[i].copy(this.restPoints[i]);
        this.prevPoints[i].copy(this.restPoints[i]);
      }
      this.impulse(0.014);
    }
    this.rebuildGeometry();
  }

  private rebuildGeometry(): void {
    if (!this.mesh) return;
    const pts = this._tmpPts;
    if (this.detachedEnd || this.reconnectActive) {
      for (let i = 0; i < this.points.length; i++) pts[i].copy(this.points[i]);
    } else {
      const first = Math.max(1, this.grommetPinIndex + 1);
      const span = Math.max(1, this.restPoints.length - 1 - Math.max(0, this.grommetPinIndex));
      for (let i = 0; i < this.restPoints.length; i++) {
        pts[i].copy(this.restPoints[i]).add(this.springOffsets[i]);
        if (i >= first && i < this.restPoints.length - 1 && this.slackBias.lengthSq() > 1e-8) {
          const bell = Math.sin((Math.PI * (i - Math.max(0, this.grommetPinIndex))) / span);
          pts[i].x += this.slackBias.x * bell;
          pts[i].y += this.slackBias.y * bell;
          pts[i].z += this.slackBias.z * bell;
        }
      }
      pts[0].copy(this.startAnchor);
      pts[pts.length - 1].copy(this.endAnchor);
      if (this.partialOffset) {
        pts[pts.length - 1].z += 0.014;
      }
    }
    if (this.boundsCollider && this.bayContained) {
      // Final render-time containment: spring jiggle / spline overshoot can never poke through the door or floor
      const bc = this.boundsCollider;
      const first = this.bayAtStart ? 1 : this.grommetPinIndex > 0 ? this.grommetPinIndex + 1 : 1;
      const last = this.bayAtStart ? this.grommetPinIndex : pts.length - 1;
      for (let i = first; i < last; i++) clampPointToBounds(pts[i], this.radius, bc);
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const oldGeo = this.mesh.geometry;
    this.mesh.geometry = new THREE.TubeGeometry(curve, Math.max(14, pts.length * 3), this.radius, 6, false);
    oldGeo.dispose();
    this.alignFerrule(curve);
    this.syncSpadeTip(curve);
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.ferruleMesh.geometry.dispose();
    (this.ferruleMesh.material as THREE.Material).dispose();
    this.spadeTipMesh.geometry.dispose();
    this.spadeTipMat.dispose();
  }
}
