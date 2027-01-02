import * as THREE from 'three';
import { CameraPresetKey } from '@hvac/schema';

export type ControlMode = 'walk' | 'work';

interface Aabb {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

const STAND_EYE_HEIGHT = 1.62;
const CROUCH_EYE_HEIGHT = 0.88;
const PLAYER_RADIUS = 0.34;
const FOOTSTEP_STRIDE_M = 0.52;
const SPAWN_POS = new THREE.Vector3(1.82, STAND_EYE_HEIGHT, 3.05);
const SPAWN_YAW = 0.64;
const SPAWN_PITCH = -0.22;

const YARD_BOUNDS: Aabb = {
  minX: -2.05,
  maxX: 3.35,
  minZ: -0.15,
  maxZ: 4.25
};

// Carrier condenser + concrete pad padded by player radius
const CONDENSER_AABB: Aabb = {
  minX: -0.50 - PLAYER_RADIUS,
  maxX: 0.50 + PLAYER_RADIUS,
  minZ: -0.50 - PLAYER_RADIUS,
  maxZ: 0.50 + PLAYER_RADIUS
};

// Pad recovery/vacuum/scale rig (active when ManifoldActor is deployed)
const SERVICE_RIG_AABB: Aabb = {
  minX: 0.46,
  maxX: 1.34,
  minZ: -0.52,
  maxZ: 0.44
};

function overlapsAabb(x: number, z: number, box: Aabb): boolean {
  return x > box.minX && x < box.maxX && z > box.minZ && z < box.maxZ;
}

/**
 * First-Person Walk & Smooth Sliding AABB Collision Controller.
 * Drives desktop Walk Mode (`WASD` / Arrows + mouse look + `C` crouch + `Shift` brisk walk)
 * while staying cleanly decoupled from Three.js OrbitControls used in Precision Work Mode.
 */
export interface WalkBounds {
  x: [number, number];
  z: [number, number];
}

export class FpsController {
  public readonly position = SPAWN_POS.clone();
  public yaw = SPAWN_YAW;
  public pitch = SPAWN_PITCH;
  public crouched = false;

  private eyeHeight = STAND_EYE_HEIGHT;
  private bobPhase = 0;
  private strideAccum = 0;
  private mouseSensitivity = 1.0;

  public setMouseSensitivity(s: number): void {
    this.mouseSensitivity = THREE.MathUtils.clamp(Number.isFinite(s) ? s : 1.0, 0.3, 2.5);
  }

  private readonly keys = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    shift: false
  };

  private readonly euler = new THREE.Euler(0, 0, 0, 'YXZ');

  public clampToBounds(bounds?: WalkBounds | null): void {
    const minX = bounds ? bounds.x[0] : YARD_BOUNDS.minX;
    const maxX = bounds ? bounds.x[1] : YARD_BOUNDS.maxX;
    const minZ = bounds ? bounds.z[0] : YARD_BOUNDS.minZ;
    const maxZ = bounds ? bounds.z[1] : YARD_BOUNDS.maxZ;
    this.position.x = THREE.MathUtils.clamp(this.position.x, minX, maxX);
    this.position.z = THREE.MathUtils.clamp(this.position.z, minZ, maxZ);
    this.position.y = this.eyeHeight;
  }

  public getPlayerPose(): { x: number; z: number; yaw: number } {
    return { x: this.position.x, z: this.position.z, yaw: this.yaw };
  }

  public setSpawnPose(
    x: number,
    z: number,
    yaw: number,
    pitch: number,
    bounds?: WalkBounds | null
  ): void {
    this.position.set(x, STAND_EYE_HEIGHT, z);
    this.yaw = yaw;
    this.pitch = THREE.MathUtils.clamp(pitch, -1.25, 1.25);
    this.crouched = false;
    this.eyeHeight = STAND_EYE_HEIGHT;
    this.bobPhase = 0;
    this.strideAccum = 0;
    this.clampToBounds(bounds);
    this.clearKeys();
  }

  public resetToDefaultSpawn(bounds?: WalkBounds | null): void {
    this.position.copy(SPAWN_POS);
    this.yaw = SPAWN_YAW;
    this.pitch = SPAWN_PITCH;
    this.crouched = false;
    this.eyeHeight = STAND_EYE_HEIGHT;
    this.bobPhase = 0;
    this.strideAccum = 0;
    this.clampToBounds(bounds);
    this.clearKeys();
  }

  public clearKeys(): void {
    this.keys.forward = false;
    this.keys.backward = false;
    this.keys.left = false;
    this.keys.right = false;
    this.keys.shift = false;
  }

  public setKey(codeOrKey: string, down: boolean): boolean {
    const k = codeOrKey.toLowerCase();
    if (k === 'w' || k === 'arrowup') {
      this.keys.forward = down;
      return true;
    }
    if (k === 's' || k === 'arrowdown') {
      this.keys.backward = down;
      return true;
    }
    if (k === 'a' || k === 'arrowleft') {
      this.keys.left = down;
      return true;
    }
    if (k === 'd' || k === 'arrowright') {
      this.keys.right = down;
      return true;
    }
    if (k === 'shift') {
      this.keys.shift = down;
      return true;
    }
    return false;
  }

  public applyMouseDelta(dx: number, dy: number): void {
    const sens = 0.0022 * this.mouseSensitivity;
    this.yaw -= dx * sens;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * sens, -1.35, 1.35);
  }

  public toggleCrouch(): boolean {
    this.crouched = !this.crouched;
    return this.crouched;
  }

  /**
   * Aligns FPS pose cleanly when standing up from Precision Work Mode, optionally stepping
   * back along the horizontal camera forward axis and pushing cleanly outside all colliders.
   */
  public setPoseFromCamera(
    camera: THREE.PerspectiveCamera,
    stepBackMeters = 0.55,
    bounds?: WalkBounds | null,
    isOutdoor = true
  ): void {
    const fwd = new THREE.Vector3();
    camera.getWorldDirection(fwd);
    const flatLen = Math.hypot(fwd.x, fwd.z);
    if (flatLen > 0.001) {
      this.yaw = Math.atan2(-fwd.x, -fwd.z);
    }
    this.pitch = THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(fwd.y, -1, 1)), -1.25, 1.25);

    const bx = flatLen > 0.001 ? (-fwd.x / flatLen) * stepBackMeters : 0;
    const bz = flatLen > 0.001 ? (-fwd.z / flatLen) * stepBackMeters : stepBackMeters;
    this.position.x = camera.position.x + bx;
    this.position.z = camera.position.z + bz;
    this.clampToBounds(bounds);

    // Push outside Carrier condenser + pad AABB cleanly (outdoor only)
    if (isOutdoor && overlapsAabb(this.position.x, this.position.z, CONDENSER_AABB)) {
      const dxLeft = Math.abs(this.position.x - CONDENSER_AABB.minX);
      const dxRight = Math.abs(CONDENSER_AABB.maxX - this.position.x);
      const dzFront = Math.abs(CONDENSER_AABB.maxZ - this.position.z);
      const minD = Math.min(dxLeft, dxRight, dzFront);
      if (minD === dzFront) this.position.z = CONDENSER_AABB.maxZ + 0.06;
      else if (minD === dxRight) this.position.x = CONDENSER_AABB.maxX + 0.06;
      else this.position.x = CONDENSER_AABB.minX - 0.06;
    }

    // Push outside parked Service Van side if needed (outdoor only)
    if (isOutdoor && this.position.z >= 0.72 && this.position.x < -1.78) {
      this.position.x = -1.76;
    }

    this.crouched = false;
    this.eyeHeight = STAND_EYE_HEIGHT;
    this.clampToBounds(bounds);
    this.applyToCamera(camera, 0);
  }

  private resolveAxis(
    x: number,
    z: number,
    manifoldDeployed: boolean,
    bounds?: WalkBounds | null,
    isOutdoor = true,
    extraColliders?: readonly Aabb[] | null,
    skipLegacyVanBox = false
  ): boolean {
    const minX = bounds ? bounds.x[0] : YARD_BOUNDS.minX;
    const maxX = bounds ? bounds.x[1] : YARD_BOUNDS.maxX;
    const minZ = bounds ? bounds.z[0] : YARD_BOUNDS.minZ;
    const maxZ = bounds ? bounds.z[1] : YARD_BOUNDS.maxZ;
    if (x < minX || x > maxX) return false;
    if (z < minZ || z > maxZ) return false;
    if (isOutdoor && overlapsAabb(x, z, CONDENSER_AABB)) return false;
    if (isOutdoor && manifoldDeployed && overlapsAabb(x, z, SERVICE_RIG_AABB)) return false;
    // Parked white HVAC service van along left driveway (outdoor legacy yard only)
    if (isOutdoor && !skipLegacyVanBox && z >= 0.72 && x < -1.78) return false;
    if (extraColliders && extraColliders.length > 0) {
      for (const box of extraColliders) {
        if (
          x > box.minX - PLAYER_RADIUS &&
          x < box.maxX + PLAYER_RADIUS &&
          z > box.minZ - PLAYER_RADIUS &&
          z < box.maxZ + PLAYER_RADIUS
        ) {
          return false;
        }
      }
    }
    return true;
  }

  public applyToCamera(camera: THREE.PerspectiveCamera, bobOffset: number): void {
    camera.position.set(this.position.x, this.eyeHeight + bobOffset, this.position.z);
    this.euler.set(this.pitch, this.yaw, 0);
    camera.rotation.copy(this.euler);
  }

  public update(
    dt: number,
    camera: THREE.PerspectiveCamera,
    manifoldDeployed: boolean,
    onFootstep?: (surface: 'grass' | 'concrete', crouched: boolean) => void,
    bounds?: WalkBounds | null,
    isOutdoor = true,
    extraColliders?: readonly Aabb[] | null,
    skipLegacyVanBox = false
  ): { vx: number; vz: number } {
    const moveFwd = (this.keys.forward ? 1 : 0) - (this.keys.backward ? 1 : 0);
    const moveRight = (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0);

    let movedDist = 0;
    let outVx = 0;
    let outVz = 0;
    if (moveFwd !== 0 || moveRight !== 0) {
      const len = Math.hypot(moveFwd, moveRight);
      const nf = moveFwd / len;
      const nr = moveRight / len;

      const speed = this.crouched ? 1.15 : this.keys.shift ? 3.0 : 2.1;
      const fwdX = -Math.sin(this.yaw);
      const fwdZ = -Math.cos(this.yaw);
      const rightX = Math.cos(this.yaw);
      const rightZ = -Math.sin(this.yaw);

      const dx = (fwdX * nf + rightX * nr) * speed * dt;
      const dz = (fwdZ * nf + rightZ * nr) * speed * dt;

      const startX = this.position.x;
      const startZ = this.position.z;

      // Substep horizontal movement so sprinting never tunnels through thin walls or closed doors
      const totalDist = Math.hypot(dx, dz);
      const steps = Math.max(1, Math.ceil(totalDist / 0.10));
      const stepX = dx / steps;
      const stepZ = dz / steps;
      for (let i = 0; i < steps; i++) {
        const nextX = this.position.x + stepX;
        if (this.resolveAxis(nextX, this.position.z, manifoldDeployed, bounds, isOutdoor, extraColliders, skipLegacyVanBox)) {
          this.position.x = nextX;
        }
        const nextZ = this.position.z + stepZ;
        if (this.resolveAxis(this.position.x, nextZ, manifoldDeployed, bounds, isOutdoor, extraColliders, skipLegacyVanBox)) {
          this.position.z = nextZ;
        }
      }

      const movedX = this.position.x - startX;
      const movedZ = this.position.z - startZ;
      movedDist = Math.hypot(movedX, movedZ);
      const safeDt = Math.max(0.001, dt);
      outVx = movedX / safeDt;
      outVz = movedZ / safeDt;
    }

    // Smooth crouch height interpolation
    const targetEye = this.crouched ? CROUCH_EYE_HEIGHT : STAND_EYE_HEIGHT;
    this.eyeHeight += (targetEye - this.eyeHeight) * Math.min(1, dt * 11);
    this.position.y = this.eyeHeight;

    // Subtle vertical head-bob + footstep cadence
    let bobOffset = 0;
    if (movedDist > 0.0005) {
      this.bobPhase += movedDist * 9.2;
      bobOffset = Math.sin(this.bobPhase) * (this.crouched ? 0.007 : 0.012);
      this.strideAccum += movedDist;
      if (this.strideAccum >= FOOTSTEP_STRIDE_M) {
        this.strideAccum -= FOOTSTEP_STRIDE_M;
        const onConcrete =
          this.position.x < -1.55 ||
          (this.position.x >= -0.9 && this.position.x <= 0.9 && this.position.z <= 1.25);
        onFootstep?.(onConcrete ? 'concrete' : 'grass', this.crouched);
      }
    } else {
      this.bobPhase = 0;
    }

    this.applyToCamera(camera, bobOffset);
    return { vx: outVx, vz: outVz };
  }

  /**
   * Returns the nearest interactive work zone when pressing E without a direct raycast hit.
   * Always falls back to the closest appliance work zone even beyond 2.6 m (e.g. default spawn)
   * so pressing E in Walk Mode seamlessly transitions to Work Mode.
   */
  public getNearestWorkZone(opts?: {
    isPitco?: boolean;
    maxDist?: number;
  }): CameraPresetKey | 'service_van' | null {
    const isPitco = Boolean(opts?.isPitco);
    const maxDist = opts?.maxDist ?? Infinity;
    const zones: Array<{ key: CameraPresetKey | 'service_van'; x: number; z: number; maxOnlyDist?: number }> = isPitco
      ? [
          { key: 'control_bay', x: 0.0, z: -0.18 },
          { key: 'gas_valve', x: -0.015, z: -0.18 },
          { key: 'vat', x: 0.0, z: -0.36 },
          { key: 'bag', x: -0.58, z: 0.72 }
        ]
      : [
          { key: 'electrical', x: 0.23, z: 0.39 },
          { key: 'valves', x: 0.48, z: -0.28 },
          { key: 'disconnect', x: -0.66, z: -0.34 },
          { key: 'bag', x: -0.58, z: 0.72 },
          // Only enter Van Parts when standing right beside the cargo door
          { key: 'service_van', x: -2.05, z: 2.05, maxOnlyDist: 2.2 }
        ];
    let best: CameraPresetKey | 'service_van' | null = null;
    let bestDist = maxDist;
    for (const z of zones) {
      const d = Math.hypot(this.position.x - z.x, this.position.z - z.z);
      if (z.maxOnlyDist !== undefined && d > z.maxOnlyDist) continue;
      if (d < bestDist) {
        bestDist = d;
        best = z.key;
      }
    }
    return best ?? (isPitco ? 'control_bay' : 'electrical');
  }
}
