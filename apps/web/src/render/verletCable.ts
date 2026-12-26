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

const UP_AXIS = new THREE.Vector3(0, 1, 0);

/**
 * Multi-waypoint Verlet elastic wire/harness builder using CatmullRomCurve3 + 6-segment TubeGeometry.
 * - Supports arbitrary waypoint routing around chassis corners and through rubber grommets.
 * - Aligns heat-shrink ferrule ID collars strictly along the wire tangent vector.
 */
export class VerletCable {
  public readonly group = new THREE.Group();
  public readonly mesh: THREE.Mesh;
  public readonly material: THREE.MeshStandardMaterial;
  public readonly ferruleMesh: THREE.Mesh;
  public readonly ferruleQuat = new THREE.Quaternion();
  public readonly wireId: string;
  public readonly wireColor: WireColor;
  public readonly radius: number;

  private points: THREE.Vector3[];
  private prevPoints: THREE.Vector3[];
  private restPoints: THREE.Vector3[];
  private springOffsets: THREE.Vector3[];
  private springVels: THREE.Vector3[];
  private _tmpPts: THREE.Vector3[];
  private jiggling = false;
  private restLen: number;
  private startAnchor: THREE.Vector3;
  private endAnchor: THREE.Vector3;
  private readonly origStartAnchor: THREE.Vector3;
  private readonly origEndAnchor: THREE.Vector3;
  private readonly origRestPoints: THREE.Vector3[];
  private detachedEnd = false;
  private detachedSettled = false;
  private detachedAgeSec = 0;
  private partialOffset = false;
  private heldHighlight = false;
  private hasCustomEndpoints = false;

  constructor(
    wireId: string,
    waypoints: THREE.Vector3[],
    wireColor: WireColor,
    radius = 0.0045
  ) {
    this.wireId = wireId;
    this.wireColor = wireColor;
    this.radius = radius;

    const safePts = waypoints.length >= 2
      ? waypoints.map((p) => p.clone())
      : [new THREE.Vector3(), new THREE.Vector3(0, -0.05, 0.02)];

    this.startAnchor = safePts[0].clone();
    this.endAnchor = safePts[safePts.length - 1].clone();
    this.origStartAnchor = this.startAnchor.clone();
    this.origEndAnchor = this.endAnchor.clone();

    const curve = new THREE.CatmullRomCurve3(safePts);
    const sampleCount = Math.max(7, Math.min(10, safePts.length + 4));
    this.points = curve.getPoints(sampleCount - 1);
    this.prevPoints = this.points.map((p) => p.clone());
    this.restPoints = this.points.map((p) => p.clone());
    this.origRestPoints = this.restPoints.map((p) => p.clone());
    this.springOffsets = this.points.map(() => new THREE.Vector3());
    this.springVels = this.points.map(() => new THREE.Vector3());
    this._tmpPts = this.points.map((p) => p.clone());

    let totalLen = 0;
    for (let i = 0; i < this.points.length - 1; i++) {
      totalLen += this.points[i].distanceTo(this.points[i + 1]);
    }
    this.restLen = Math.max(0.008, totalLen / Math.max(1, this.points.length - 1));

    this.material = new THREE.MeshStandardMaterial({
      color: new THREE.Color(WIRE_COLORS_FIELD[wireColor]),
      roughness: 0.52,
      metalness: 0.06
    });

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

  public setColorblindMode(cb: boolean): void {
    this.material.color.set(getWireHex(this.wireColor, cb));
  }

  public setState(status: 'seated' | 'partial' | 'detached'): void {
    const nextDetached = status === 'detached';
    const nextPartial = status === 'partial';
    if (this.detachedEnd === nextDetached && this.partialOffset === nextPartial) return;
    this.detachedEnd = nextDetached;
    this.detachedSettled = false;
    this.detachedAgeSec = 0;
    this.partialOffset = nextPartial;
    if (nextDetached) {
      this.jiggling = false;
    } else {
      this.impulse(0.018);
    }
    this.rebuildGeometry();
  }

  public isDetachedMoving(): boolean {
    return this.detachedEnd && !this.detachedSettled;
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

  public setHeldHighlight(held: boolean): void {
    if (this.heldHighlight === held) return;
    this.heldHighlight = held;
    if (held) {
      this.material.emissive.setHex(0x00e5ff);
      this.material.emissiveIntensity = 0.65;
    } else {
      this.material.emissive.setHex(0x000000);
      this.material.emissiveIntensity = 0;
    }
  }

  public setDynamicEndpoints(startPos: THREE.Vector3 | null, endPos: THREE.Vector3 | null): boolean {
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
    this.hasCustomEndpoints = !isDefault;
    if (isDefault) {
      for (let i = 0; i < this.restPoints.length; i++) {
        this.restPoints[i].copy(this.origRestPoints[i]);
      }
    } else {
      const n = this.restPoints.length;
      for (let i = 0; i < n; i++) {
        const t = i / Math.max(1, n - 1);
        this.restPoints[i].lerpVectors(this.startAnchor, this.endAnchor, t);
        // Gentle forward arc clear of backplate & neighboring parts
        const arch = Math.sin(t * Math.PI);
        this.restPoints[i].z += arch * 0.048;
        this.restPoints[i].y += arch * 0.018;
      }
    }
    if (!this.detachedEnd) {
      for (let i = 0; i < this.points.length; i++) {
        this.points[i].copy(this.restPoints[i]);
        this.prevPoints[i].copy(this.restPoints[i]);
      }
    }
    this.rebuildGeometry();
    return true;
  }

  public impulse(strength = 0.016, dir?: THREE.Vector3): void {
    if (this.detachedEnd) return;
    const n = this.springVels.length;
    if (n < 3) return;
    const dx = dir ? dir.x : 0.65;
    const dy = dir ? dir.y : 0.35;
    const dz = dir ? dir.z : 0.85;
    const len = Math.hypot(dx, dy, dz) || 1;
    for (let i = 1; i < n - 1; i++) {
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
    this.detachedSettled = false;
    this.detachedAgeSec = 0;
    for (let i = 0; i < this.springOffsets.length; i++) {
      this.springOffsets[i].set(0, 0, 0);
      this.springVels[i].set(0, 0, 0);
    }
    this.rebuildGeometry();
  }

  public stepSpring(dt: number): boolean {
    if (this.detachedEnd) {
      this.jiggling = false;
      return false;
    }
    if (!this.jiggling) return false;
    const k = 175;
    const c = 10.5;
    let maxEnergy = 0;
    for (let i = 1; i < this.springOffsets.length - 1; i++) {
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
    const pts = this.detachedEnd ? this.points : this.restPoints;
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
    return best;
  }

  public step(dt: number): void {
    if (!this.detachedEnd || this.detachedSettled) return;
    const gravity = -1.6 * dt * dt;
    let maxMove = 0;
    for (let i = 1; i < this.points.length; i++) {
      const cur = this.points[i];
      const prev = this.prevPoints[i];
      const vx = (cur.x - prev.x) * 0.92;
      const vy = (cur.y - prev.y) * 0.92;
      const vz = (cur.z - prev.z) * 0.92;
      prev.copy(cur);
      cur.x += vx;
      cur.y += vy + gravity;
      cur.z += vz;
    }
    this.points[0].copy(this.startAnchor);
    for (let iter = 0; iter < 3; iter++) {
      for (let i = 0; i < this.points.length - 1; i++) {
        const a = this.points[i];
        const b = this.points[i + 1];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dz = b.z - a.z;
        const dist = Math.hypot(dx, dy, dz) || 0.0001;
        const diff = (dist - this.restLen) / dist;
        if (i === 0) {
          b.x -= dx * diff;
          b.y -= dy * diff;
          b.z -= dz * diff;
        } else {
          a.x += dx * diff * 0.5;
          a.y += dy * diff * 0.5;
          a.z += dz * diff * 0.5;
          b.x -= dx * diff * 0.5;
          b.y -= dy * diff * 0.5;
          b.z -= dz * diff * 0.5;
        }
      }
      this.points[0].copy(this.startAnchor);
    }
    for (let i = 1; i < this.points.length; i++) {
      const cur = this.points[i];
      const prev = this.prevPoints[i];
      const mv = Math.abs(cur.x - prev.x) + Math.abs(cur.y - prev.y) + Math.abs(cur.z - prev.z);
      if (mv > maxMove) maxMove = mv;
    }
    this.detachedAgeSec += dt;
    if ((this.detachedAgeSec >= 0.30 && maxMove < 0.0015) || this.detachedAgeSec >= 0.50) {
      this.detachedSettled = true;
    }
    this.rebuildGeometry();
  }

  private rebuildGeometry(): void {
    const pts = this._tmpPts;
    if (this.detachedEnd) {
      for (let i = 0; i < this.points.length; i++) pts[i].copy(this.points[i]);
    } else {
      for (let i = 0; i < this.restPoints.length; i++) {
        pts[i].copy(this.restPoints[i]).add(this.springOffsets[i]);
      }
      pts[0].copy(this.startAnchor);
      pts[pts.length - 1].copy(this.endAnchor);
      if (this.partialOffset) {
        // Visibly proud loose spade indicator
        pts[pts.length - 1].z += 0.014;
      }
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const oldGeo = this.mesh.geometry;
    this.mesh.geometry = new THREE.TubeGeometry(curve, Math.max(14, pts.length * 3), this.radius, 6, false);
    oldGeo.dispose();
    this.alignFerrule(curve);
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.ferruleMesh.geometry.dispose();
    (this.ferruleMesh.material as THREE.Material).dispose();
  }
}
