/**
 * Playfully Light & Slightly Floaty Clutter Bin Physics (`@hvac/sim-career`)
 * =========================================================================
 * Deterministic rigid-body impulse solver tuned to ~63% Earth gravity feel
 * (`-6.2 m/s²`), lively bounce, soft tumble, and clean sleep/settle stability.
 * Zero DOM / Three.js imports; strictly NaN-safe.
 */

import type { LotClutterBinSpawn } from './lotGenerator.js';

export interface BinColliderAabb {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height?: number;
}

export interface ClutterBinBody {
  id: string;
  propId: 'clutter_bin_a' | 'clutter_bin_b';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  wx: number;
  wy: number;
  wz: number;
  halfW: number;
  halfH: number;
  halfD: number;
  massKg: number;
  restitution: number;
  radius: number;
  sleeping: boolean;
  grabbed: boolean;
  onGround: boolean;
}

export interface BinCollisionEvent {
  binId: string;
  speed: number;
  surface: 'ground' | 'wall' | 'bin';
}

export const FLOATY_BIN_GRAVITY = -6.2; // ~63% Earth gravity for playful floaty toss feel
const AIR_DRAG = 0.28;
const GROUND_FRICTION = 3.8;
const ANGULAR_DAMP = 2.6;
const MAX_SPEED = 14.0;
const MAX_ANG_SPEED = 9.0;

function clampFinite(v: number, min: number, max: number, fallback = 0): number {
  if (!Number.isFinite(v)) return fallback;
  return Math.max(min, Math.min(max, v));
}

export class ClutterBinPhysicsWorld {
  public readonly bodies: ClutterBinBody[] = [];
  private bounds = { minX: -6.4, maxX: 6.4, minZ: -0.4, maxZ: 11.4 };
  private grabbedBinId: string | null = null;
  private grabLastPos = { x: 0, y: 0.8, z: 0 };
  private grabVel = { x: 0, y: 0, z: 0 };

  constructor(
    spawns: readonly LotClutterBinSpawn[] = [],
    bounds?: { minX: number; maxX: number; minZ: number; maxZ: number }
  ) {
    if (bounds) this.bounds = { ...bounds };
    this.reset(spawns, bounds);
  }

  public reset(
    spawns: readonly LotClutterBinSpawn[],
    bounds?: { minX: number; maxX: number; minZ: number; maxZ: number }
  ): void {
    if (bounds) this.bounds = { ...bounds };
    this.bodies.length = 0;
    this.grabbedBinId = null;
    for (const s of spawns) {
      const radius = Math.max(s.halfW, s.halfD) * 0.92;
      this.bodies.push({
        id: s.id,
        propId: s.propId,
        x: s.x,
        y: Math.max(s.halfH, s.y),
        z: s.z,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: s.rotationY,
        rz: 0,
        wx: 0,
        wy: 0,
        wz: 0,
        halfW: s.halfW,
        halfH: s.halfH,
        halfD: s.halfD,
        massKg: Math.max(1, s.massKg),
        restitution: clampFinite(s.restitution, 0.05, 0.85, 0.4),
        radius,
        sleeping: true,
        grabbed: false,
        onGround: true
      });
    }
  }

  public getBody(id: string): ClutterBinBody | undefined {
    return this.bodies.find((b) => b.id === id);
  }

  public getGrabbedBinId(): string | null {
    return this.grabbedBinId;
  }

  public wakeAll(): void {
    for (const b of this.bodies) {
      b.sleeping = false;
    }
  }

  public hasAwakeBodies(): boolean {
    for (const b of this.bodies) {
      if (!b.sleeping || b.grabbed) return true;
    }
    return false;
  }

  /**
   * Kicks/tips a bin softly when the player walks into it or taps it.
   */
  public applyPlayerBump(
    px: number,
    pz: number,
    pvx: number,
    pvz: number,
    playerRadius = 0.34
  ): BinCollisionEvent[] {
    const events: BinCollisionEvent[] = [];
    const playerSpeed = Math.hypot(pvx, pvz);

    for (const b of this.bodies) {
      if (b.grabbed) continue;
      if (b.y - b.halfH > 1.35) continue; // tossed overhead

      const dx = b.x - px;
      const dz = b.z - pz;
      const dist = Math.hypot(dx, dz);
      const minDist = playerRadius + b.radius;
      if (dist >= minDist) continue;

      const nx = dist > 1e-4 ? dx / dist : 1;
      const nz = dist > 1e-4 ? dz / dist : 0;
      const pen = minDist - dist;

      // Separate cleanly out of player capsule
      b.x += nx * (pen + 0.01);
      b.z += nz * (pen + 0.01);

      const kickScale = b.massKg > 18 ? 0.82 : 1.08;
      const impulse = Math.max(1.85, Math.min(5.8, playerSpeed * 1.65 + 1.15)) * kickScale;
      b.vx += nx * impulse + pvx * 0.35;
      b.vz += nz * impulse + pvz * 0.35;
      b.vy = Math.max(b.vy, 1.35 * kickScale);

      // Playful tip & spin
      b.wx += nz * (1.8 + kickScale * 1.2);
      b.wz -= nx * (1.8 + kickScale * 1.2);
      b.wy += (nx * pvz - nz * pvx) * 0.85;
      b.sleeping = false;
      b.onGround = false;

      events.push({ binId: b.id, speed: impulse, surface: 'bin' });
    }
    return events;
  }

  /**
   * Direct nudge/kick helper (used by short click or QA test).
   */
  public applyImpulse(
    binId: string,
    ix: number,
    iy: number,
    iz: number,
    spinX = 1.6,
    spinZ = -1.2
  ): boolean {
    const b = this.getBody(binId);
    if (!b) return false;
    b.vx = clampFinite(b.vx + ix, -MAX_SPEED, MAX_SPEED);
    b.vy = clampFinite(b.vy + iy, -MAX_SPEED, MAX_SPEED);
    b.vz = clampFinite(b.vz + iz, -MAX_SPEED, MAX_SPEED);
    b.wx = clampFinite(b.wx + spinX, -MAX_ANG_SPEED, MAX_ANG_SPEED);
    b.wz = clampFinite(b.wz + spinZ, -MAX_ANG_SPEED, MAX_ANG_SPEED);
    b.sleeping = false;
    b.onGround = false;
    return true;
  }

  public grabBin(binId: string): boolean {
    const b = this.getBody(binId);
    if (!b) return false;
    if (this.grabbedBinId && this.grabbedBinId !== binId) {
      this.releaseGrab();
    }
    this.grabbedBinId = binId;
    b.grabbed = true;
    b.sleeping = false;
    b.onGround = false;
    this.grabLastPos = { x: b.x, y: b.y, z: b.z };
    this.grabVel = { x: 0, y: 0, z: 0 };
    return true;
  }

  public updateGrabTarget(
    tx: number,
    ty: number,
    tz: number,
    dt: number,
    colliders: readonly BinColliderAabb[] = []
  ): void {
    if (!this.grabbedBinId) return;
    const b = this.getBody(this.grabbedBinId);
    if (!b) return;
    const safeDt = Math.max(0.008, Math.min(0.05, Number.isFinite(dt) ? dt : 0.016));

    let clampedX = clampFinite(tx, this.bounds.minX + b.radius, this.bounds.maxX - b.radius, b.x);
    let clampedZ = clampFinite(tz, this.bounds.minZ + b.radius, this.bounds.maxZ - b.radius, b.z);
    const clampedY = clampFinite(ty, b.halfH + 0.06, 3.2, b.y);

    // Keep held bin cleanly outside solid walls/fences/van
    for (const c of colliders) {
      if (clampedY - b.halfH > (c.height ?? 3.0)) continue;
      const closestX = Math.max(c.minX, Math.min(clampedX, c.maxX));
      const closestZ = Math.max(c.minZ, Math.min(clampedZ, c.maxZ));
      const dx = clampedX - closestX;
      const dz = clampedZ - closestZ;
      const d = Math.hypot(dx, dz);
      if (d < b.radius) {
        if (d > 1e-4) {
          clampedX = closestX + (dx / d) * b.radius;
          clampedZ = closestZ + (dz / d) * b.radius;
        } else {
          clampedZ = c.maxZ + b.radius;
        }
      }
    }

    const alpha = Math.min(1, safeDt * 18);
    b.x += (clampedX - b.x) * alpha;
    b.y += (clampedY - b.y) * alpha;
    b.z += (clampedZ - b.z) * alpha;
    // Gently damp spin while held in mid-air
    b.rx *= 0.88;
    b.rz *= 0.88;

    const rawVx = (b.x - this.grabLastPos.x) / safeDt;
    const rawVy = (b.y - this.grabLastPos.y) / safeDt;
    const rawVz = (b.z - this.grabLastPos.z) / safeDt;
    this.grabVel.x = this.grabVel.x * 0.45 + clampFinite(rawVx, -MAX_SPEED, MAX_SPEED) * 0.55;
    this.grabVel.y = this.grabVel.y * 0.45 + clampFinite(rawVy, -MAX_SPEED, MAX_SPEED) * 0.55;
    this.grabVel.z = this.grabVel.z * 0.45 + clampFinite(rawVz, -MAX_SPEED, MAX_SPEED) * 0.55;
    this.grabLastPos = { x: b.x, y: b.y, z: b.z };
  }

  public releaseGrab(overrideThrowVel?: { x: number; y: number; z: number }): void {
    if (!this.grabbedBinId) return;
    const b = this.getBody(this.grabbedBinId);
    this.grabbedBinId = null;
    if (!b) return;
    b.grabbed = false;
    b.sleeping = false;
    b.onGround = false;

    const tv = overrideThrowVel ?? this.grabVel;
    // Subtle playful loft boost on toss
    b.vx = clampFinite(tv.x * 1.15, -MAX_SPEED, MAX_SPEED);
    b.vy = clampFinite(Math.max(tv.y * 1.1, 0.9), -MAX_SPEED, MAX_SPEED);
    b.vz = clampFinite(tv.z * 1.15, -MAX_SPEED, MAX_SPEED);
    b.wx = clampFinite(b.vz * 0.72, -MAX_ANG_SPEED, MAX_ANG_SPEED);
    b.wz = clampFinite(-b.vx * 0.72, -MAX_ANG_SPEED, MAX_ANG_SPEED);
    b.wy = clampFinite((b.vx - b.vz) * 0.25, -MAX_ANG_SPEED, MAX_ANG_SPEED);
  }

  public step(dtSec: number, colliders: readonly BinColliderAabb[] = []): BinCollisionEvent[] {
    const safeDt = Math.max(0, Math.min(0.05, Number.isFinite(dtSec) ? dtSec : 0));
    if (safeDt <= 0 || !this.hasAwakeBodies()) return [];

    const events: BinCollisionEvent[] = [];
    const substeps = 2;
    const h = safeDt / substeps;

    for (let s = 0; s < substeps; s++) {
      // 1. Integrate non-grabbed awake bodies
      for (const b of this.bodies) {
        if (b.sleeping || b.grabbed) continue;

        b.vy += FLOATY_BIN_GRAVITY * h;
        const linDamp = Math.max(0, 1 - AIR_DRAG * h);
        b.vx *= linDamp;
        b.vz *= linDamp;

        b.x += b.vx * h;
        b.y += b.vy * h;
        b.z += b.vz * h;

        b.rx += b.wx * h;
        b.ry += b.wy * h;
        b.rz += b.wz * h;

        const angDamp = Math.max(0, 1 - ANGULAR_DAMP * h);
        b.wx *= angDamp;
        b.wy *= angDamp;
        b.wz *= angDamp;

        // Softly settle tilt toward upright/flat once slow
        b.rx *= Math.max(0, 1 - 1.8 * h);
        b.rz *= Math.max(0, 1 - 1.8 * h);

        // Ground contact
        if (b.y <= b.halfH) {
          b.y = b.halfH;
          if (b.vy < -0.55) {
            const impactSpeed = Math.abs(b.vy);
            b.vy = -b.vy * b.restitution;
            b.wx += b.vz * 0.22;
            b.wz -= b.vx * 0.22;
            if (impactSpeed > 0.75) {
              events.push({ binId: b.id, speed: impactSpeed, surface: 'ground' });
            }
            b.onGround = false;
          } else {
            b.vy = 0;
            b.onGround = true;
          }
          const fric = Math.max(0, 1 - GROUND_FRICTION * h);
          b.vx *= fric;
          b.vz *= fric;
        } else {
          b.onGround = false;
        }

        // Lot outer bounds
        if (b.x < this.bounds.minX + b.radius) {
          b.x = this.bounds.minX + b.radius;
          if (b.vx < -0.2) events.push({ binId: b.id, speed: Math.abs(b.vx), surface: 'wall' });
          b.vx = Math.abs(b.vx) * b.restitution;
        } else if (b.x > this.bounds.maxX - b.radius) {
          b.x = this.bounds.maxX - b.radius;
          if (b.vx > 0.2) events.push({ binId: b.id, speed: Math.abs(b.vx), surface: 'wall' });
          b.vx = -Math.abs(b.vx) * b.restitution;
        }
        if (b.z < this.bounds.minZ + b.radius) {
          b.z = this.bounds.minZ + b.radius;
          if (b.vz < -0.2) events.push({ binId: b.id, speed: Math.abs(b.vz), surface: 'wall' });
          b.vz = Math.abs(b.vz) * b.restitution;
        } else if (b.z > this.bounds.maxZ - b.radius) {
          b.z = this.bounds.maxZ - b.radius;
          if (b.vz > 0.2) events.push({ binId: b.id, speed: Math.abs(b.vz), surface: 'wall' });
          b.vz = -Math.abs(b.vz) * b.restitution;
        }

        // Static world colliders (walls, fences, van, closed gate/door, equipment pad)
        for (const c of colliders) {
          if (b.y - b.halfH > (c.height ?? 3.0)) continue;
          const closestX = Math.max(c.minX, Math.min(b.x, c.maxX));
          const closestZ = Math.max(c.minZ, Math.min(b.z, c.maxZ));
          const dx = b.x - closestX;
          const dz = b.z - closestZ;
          const dist = Math.hypot(dx, dz);
          if (dist < b.radius) {
            let nx = 0;
            let nz = 1;
            let pen = b.radius - dist;
            if (dist > 1e-4) {
              nx = dx / dist;
              nz = dz / dist;
            } else {
              const dL = Math.abs(b.x - c.minX);
              const dR = Math.abs(c.maxX - b.x);
              const dN = Math.abs(b.z - c.minZ);
              const dS = Math.abs(c.maxZ - b.z);
              const m = Math.min(dL, dR, dN, dS);
              if (m === dL) { nx = -1; nz = 0; pen = dL + b.radius; }
              else if (m === dR) { nx = 1; nz = 0; pen = dR + b.radius; }
              else if (m === dN) { nx = 0; nz = -1; pen = dN + b.radius; }
              else { nx = 0; nz = 1; pen = dS + b.radius; }
            }
            b.x += nx * pen;
            b.z += nz * pen;
            const vn = b.vx * nx + b.vz * nz;
            if (vn < 0) {
              const impactSpeed = Math.abs(vn);
              b.vx -= (1 + b.restitution) * vn * nx;
              b.vz -= (1 + b.restitution) * vn * nz;
              if (impactSpeed > 0.65) {
                events.push({ binId: b.id, speed: impactSpeed, surface: 'wall' });
              }
            }
          }
        }
      }

      // 2. Bin-to-bin separation & elastic impulse exchange
      for (let i = 0; i < this.bodies.length; i++) {
        const a = this.bodies[i];
        for (let j = i + 1; j < this.bodies.length; j++) {
          const b = this.bodies[j];
          if (a.sleeping && b.sleeping) continue;
          if (Math.abs(a.y - b.y) > a.halfH + b.halfH + 0.05) continue;

          const dx = b.x - a.x;
          const dz = b.z - a.z;
          const dist = Math.hypot(dx, dz);
          const minDist = a.radius + b.radius;
          if (dist >= minDist) continue;

          const nx = dist > 1e-4 ? dx / dist : 1;
          const nz = dist > 1e-4 ? dz / dist : 0;
          const pen = minDist - dist;
          const invA = a.grabbed ? 0 : 1 / a.massKg;
          const invB = b.grabbed ? 0 : 1 / b.massKg;
          const invSum = invA + invB;
          if (invSum <= 0) continue;

          a.x -= nx * pen * (invA / invSum);
          a.z -= nz * pen * (invA / invSum);
          b.x += nx * pen * (invB / invSum);
          b.z += nz * pen * (invB / invSum);

          const rvx = b.vx - a.vx;
          const rvz = b.vz - a.vz;
          const velAlongNormal = rvx * nx + rvz * nz;
          if (velAlongNormal < 0) {
            const e = Math.min(a.restitution, b.restitution);
            const jImp = (-(1 + e) * velAlongNormal) / invSum;
            if (!a.grabbed) {
              a.vx -= jImp * invA * nx;
              a.vz -= jImp * invA * nz;
              a.sleeping = false;
            }
            if (!b.grabbed) {
              b.vx += jImp * invB * nx;
              b.vz += jImp * invB * nz;
              b.sleeping = false;
            }
            const relSpeed = Math.abs(velAlongNormal);
            if (relSpeed > 0.65) {
              events.push({ binId: b.id, speed: relSpeed, surface: 'bin' });
            }
          }
        }
      }
    }

    // 3. Final NaN guard + sleep threshold check
    for (const b of this.bodies) {
      b.x = clampFinite(b.x, this.bounds.minX, this.bounds.maxX, 0);
      b.y = clampFinite(b.y, b.halfH, 8.0, b.halfH);
      b.z = clampFinite(b.z, this.bounds.minZ, this.bounds.maxZ, 4.0);
      b.vx = clampFinite(b.vx, -MAX_SPEED, MAX_SPEED, 0);
      b.vy = clampFinite(b.vy, -MAX_SPEED, MAX_SPEED, 0);
      b.vz = clampFinite(b.vz, -MAX_SPEED, MAX_SPEED, 0);
      b.rx = clampFinite(b.rx, -Math.PI, Math.PI, 0);
      b.ry = clampFinite(b.ry, -Math.PI * 100, Math.PI * 100, 0);
      b.rz = clampFinite(b.rz, -Math.PI, Math.PI, 0);
      b.wx = clampFinite(b.wx, -MAX_ANG_SPEED, MAX_ANG_SPEED, 0);
      b.wy = clampFinite(b.wy, -MAX_ANG_SPEED, MAX_ANG_SPEED, 0);
      b.wz = clampFinite(b.wz, -MAX_ANG_SPEED, MAX_ANG_SPEED, 0);

      if (!b.grabbed && b.onGround) {
        const linSpeed = Math.hypot(b.vx, b.vy, b.vz);
        const angSpeed = Math.hypot(b.wx, b.wy, b.wz);
        if (linSpeed < 0.06 && angSpeed < 0.12 && Math.abs(b.rx) < 0.05 && Math.abs(b.rz) < 0.05) {
          b.vx = 0;
          b.vy = 0;
          b.vz = 0;
          b.wx = 0;
          b.wy = 0;
          b.wz = 0;
          b.rx = 0;
          b.rz = 0;
          b.sleeping = true;
        }
      }
    }

    return events;
  }
}
