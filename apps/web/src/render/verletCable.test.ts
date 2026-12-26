import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  resolvePointAgainstWireColliders,
  VerletCable,
  type WireCollider
} from './verletCable.js';

const BAY_BOUNDS: WireCollider = {
  kind: 'bounds',
  id: 'elec_bay_interior',
  minX: 0.082,
  maxX: 0.380,
  minY: 0.150,
  maxY: 0.630,
  minZ: 0.315,
  maxZ: 0.428
};

const CAP_CYL: WireCollider = {
  kind: 'cylinder',
  id: 'cap_dual_can',
  cx: 0.285,
  cz: 0.340,
  radius: 0.0365,
  minY: 0.396,
  maxY: 0.520
};

const CONTACTOR_BOX: WireCollider = {
  kind: 'aabb',
  id: 'contactor_body',
  minX: 0.134,
  maxX: 0.206,
  minY: 0.400,
  maxY: 0.500,
  minZ: 0.310,
  maxZ: 0.372
};

const FUSE_BOX: WireCollider = {
  kind: 'aabb',
  id: 'fuse_holder',
  minX: 0.155,
  maxX: 0.205,
  minY: 0.264,
  maxY: 0.304,
  minZ: 0.312,
  maxZ: 0.352
};

const COLLIDERS: readonly WireCollider[] = [BAY_BOUNDS, FUSE_BOX, CAP_CYL, CONTACTOR_BOX];

describe('VerletCable — solid collision & natural capacitor wire draping', () => {
  it('pushes points cleanly outside capacitor cylinder, contactor AABB, fuse holder, and bay bounds', () => {
    const r = 0.0044;

    // Inside dual-run capacitor canister -> pushed radially outward past radius + r + 0.002
    const pCap = new THREE.Vector3(0.285, 0.460, 0.340);
    expect(resolvePointAgainstWireColliders(pCap, r, [CAP_CYL], new THREE.Vector3(-0.7, 0, 0.7))).toBe(true);
    expect(Math.hypot(pCap.x - 0.285, pCap.z - 0.340)).toBeGreaterThanOrEqual(0.0365 + r + 0.0019);

    // Inside contactor body -> pushed cleanly out front (+Z) or side
    const pCon = new THREE.Vector3(0.170, 0.450, 0.360);
    expect(resolvePointAgainstWireColliders(pCon, r, [CONTACTOR_BOX])).toBe(true);
    const outsideCon =
      pCon.x <= 0.134 - r + 1e-4 ||
      pCon.x >= 0.206 + r - 1e-4 ||
      pCon.y <= 0.400 - r + 1e-4 ||
      pCon.y >= 0.500 + r - 1e-4 ||
      pCon.z >= 0.372 + r - 1e-4;
    expect(outsideCon).toBe(true);

    // Inside fuse holder -> pushed out
    const pFuse = new THREE.Vector3(0.180, 0.284, 0.340);
    expect(resolvePointAgainstWireColliders(pFuse, r, [FUSE_BOX])).toBe(true);
    expect(
      pFuse.x <= 0.155 - r + 1e-4 ||
        pFuse.x >= 0.205 + r - 1e-4 ||
        pFuse.y <= 0.264 - r + 1e-4 ||
        pFuse.y >= 0.304 + r - 1e-4 ||
        pFuse.z >= 0.352 + r - 1e-4
    ).toBe(true);

    // Behind backplate -> clamped forward inside electrical bay
    const pBack = new THREE.Vector3(0.240, 0.350, 0.250);
    expect(resolvePointAgainstWireColliders(pBack, r, [BAY_BOUNDS])).toBe(true);
    expect(pBack.z).toBeGreaterThanOrEqual(0.315 + r - 1e-4);
  });

  it('drapes all 4 Carrier capacitor wires downward/outward with ZERO penetration into the capacitor body', () => {
    const specs: Array<{
      id: string;
      pts: THREE.Vector3[];
      r: number;
      pinAt?: THREE.Vector3;
      outwardDir: THREE.Vector3;
      startY: number;
    }> = [
      {
        id: 'W_T1_CAPC',
        pts: [
          new THREE.Vector3(0.184, 0.494, 0.353),
          new THREE.Vector3(0.215, 0.535, 0.358),
          new THREE.Vector3(0.258, 0.548, 0.358),
          new THREE.Vector3(0.285, 0.527, 0.354)
        ],
        r: 0.0056,
        outwardDir: new THREE.Vector3(-0.55, 0, 0.83),
        startY: 0.527
      },
      {
        id: 'W_HERM_COMPS',
        pts: [
          new THREE.Vector3(-0.02, 0.38, 0.18),
          new THREE.Vector3(0.095, 0.54, 0.308),
          new THREE.Vector3(0.23, 0.555, 0.332),
          new THREE.Vector3(0.269, 0.527, 0.332)
        ],
        r: 0.0044,
        pinAt: new THREE.Vector3(0.095, 0.54, 0.308),
        outwardDir: new THREE.Vector3(-0.78, 0, 0.62),
        startY: 0.527
      },
      {
        id: 'W_CAPC_FANR',
        pts: [
          new THREE.Vector3(0.18, 0.692, 0.045),
          new THREE.Vector3(0.345, 0.692, 0.045),
          new THREE.Vector3(0.345, 0.665, 0.28),
          new THREE.Vector3(0.325, 0.57, 0.315),
          new THREE.Vector3(0.285, 0.527, 0.354)
        ],
        r: 0.0044,
        pinAt: new THREE.Vector3(0.325, 0.57, 0.315),
        outwardDir: new THREE.Vector3(0.68, 0, 0.73),
        startY: 0.527
      },
      {
        id: 'W_FAN_FANS',
        pts: [
          new THREE.Vector3(0.18, 0.695, 0.030),
          new THREE.Vector3(0.350, 0.695, 0.030),
          new THREE.Vector3(0.350, 0.665, 0.275),
          new THREE.Vector3(0.330, 0.57, 0.310),
          new THREE.Vector3(0.301, 0.527, 0.332)
        ],
        r: 0.0044,
        pinAt: new THREE.Vector3(0.330, 0.57, 0.310),
        outwardDir: new THREE.Vector3(0.88, 0, 0.48),
        startY: 0.527
      }
    ];

    for (const s of specs) {
      const cable = new VerletCable(s.id, s.pts, 'RD', s.r, {
        pinAnchorWorldPos: s.pinAt,
        outwardDir: s.outwardDir
      });
      cable.setState('detached', 'end');
      for (let i = 0; i < 60; i++) {
        cable.step(0.016, COLLIDERS);
      }
      const pts = cable.getWorldPoints();
      const tip = pts[pts.length - 1];
      // Free tip must have dropped downward under gravity
      expect(tip[1], `${s.id} free tip should drop downward`).toBeLessThan(s.startY - 0.02);

      // Anchor point stays pinned at start
      expect(pts[0][0]).toBeCloseTo(s.pts[0].x, 3);
      expect(pts[0][1]).toBeCloseTo(s.pts[0].y, 3);

      // No point inside the electrical bay may penetrate the capacitor cylinder or backplate
      for (const [x, y, z] of pts) {
        if (z > 0.305 && y >= 0.396 - s.r && y <= 0.520 + s.r && x >= 0.20) {
          const dist = Math.hypot(x - 0.285, z - 0.340);
          expect(dist, `${s.id} node (${x},${y},${z}) penetrated cap cylinder`).toBeGreaterThanOrEqual(0.0365 + s.r - 0.001);
        }
        if (s.id === 'W_T1_CAPC') {
          expect(z, `${s.id} node behind bay backplate`).toBeGreaterThanOrEqual(0.315 + s.r - 0.001);
        }
      }

      cable.dispose();
    }
  });
});
