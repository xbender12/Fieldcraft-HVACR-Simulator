import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  buildSpadeTipGeometry,
  resolvePointAgainstWireColliders,
  resolveSegmentMidpoint,
  VerletCable,
  WIRE_COLLIDER_MARGIN,
  type WireCollider
} from './verletCable.js';

const BAY_BOUNDS: WireCollider = {
  kind: 'bounds',
  id: 'elec_bay_interior',
  minX: 0.084,
  maxX: 0.370,
  minY: 0.152,
  maxY: 0.630,
  minZ: 0.316,
  maxZ: 0.377
};

const CAP_CYL: WireCollider = {
  kind: 'cylinder',
  id: 'cap_dual_can',
  cx: 0.285,
  cz: 0.340,
  radius: 0.032,
  minY: 0.396,
  maxY: 0.516
};

const CONTACTOR_BOX: WireCollider = {
  kind: 'aabb',
  id: 'contactor_body',
  minX: 0.136,
  maxX: 0.204,
  minY: 0.402,
  maxY: 0.498,
  minZ: 0.312,
  maxZ: 0.368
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

    // Inside dual-run capacitor canister near the door plane -> redirects laterally instead of poking past door (maxZ - r)!
    const pCap = new THREE.Vector3(0.285, 0.460, 0.356);
    expect(resolvePointAgainstWireColliders(pCap, r, [BAY_BOUNDS, CAP_CYL], new THREE.Vector3(-0.7, 0, 0.7))).toBe(true);
    expect(pCap.z).toBeLessThanOrEqual(0.377 - r + 1e-4);
    expect(Math.abs(pCap.x - 0.285)).toBeGreaterThanOrEqual(0.032 + r + WIRE_COLLIDER_MARGIN - 1e-4);

    // Segment midpoint slicing straight through capacitor cylinder is pushed out smoothly (capped per pass, clears in 2 passes)
    const segA = new THREE.Vector3(0.230, 0.460, 0.340);
    const segB = new THREE.Vector3(0.340, 0.460, 0.340);
    expect(resolveSegmentMidpoint(segA, segB, false, false, r, [BAY_BOUNDS, CAP_CYL], new THREE.Vector3(-0.8, 0, 0.5))).toBe(true);
    expect(resolveSegmentMidpoint(segA, segB, false, false, r, [BAY_BOUNDS, CAP_CYL], new THREE.Vector3(-0.8, 0, 0.5))).toBe(true);
    expect(segA.z).toBeLessThanOrEqual(0.377 - r + 1e-4);
    expect(segB.z).toBeLessThanOrEqual(0.377 - r + 1e-4);
    const mid = segA.clone().add(segB).multiplyScalar(0.5);
    expect(Math.hypot(mid.x - 0.285, mid.z - 0.340)).toBeGreaterThanOrEqual(0.032);

    // Inside contactor body -> pushed cleanly out front (+Z) or side
    const pCon = new THREE.Vector3(0.170, 0.450, 0.360);
    expect(resolvePointAgainstWireColliders(pCon, r, [CONTACTOR_BOX])).toBe(true);
    const outsideCon =
      pCon.x <= 0.136 - r + 1e-4 ||
      pCon.x >= 0.204 + r - 1e-4 ||
      pCon.y <= 0.402 - r + 1e-4 ||
      pCon.y >= 0.498 + r - 1e-4 ||
      pCon.z >= 0.368 + r - 1e-4;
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
      // Free tip & visible female spade connector must have dropped downward under gravity
      expect(tip[1], `${s.id} free tip should drop downward`).toBeLessThan(s.startY - 0.02);
      expect(cable.spadeTipMesh.visible, `${s.id} detached spade tip must stay visible`).toBe(true);
      const spadePos = new THREE.Vector3();
      cable.getSpadeTipWorldPos(spadePos);
      expect(spadePos.distanceTo(new THREE.Vector3(tip[0], tip[1], tip[2]))).toBeLessThan(0.002);

      // Anchor point stays pinned at start
      expect(pts[0][0]).toBeCloseTo(s.pts[0].x, 3);
      expect(pts[0][1]).toBeCloseTo(s.pts[0].y, 3);

      // No point OR segment midpoint inside the electrical bay may penetrate the capacitor cylinder, backplate, or closed door!
      const allSamples = [...pts, ...cable.getBaySegmentMidpoints()];
      for (const [x, y, z] of allSamples) {
        if (z > 0.305 && y >= 0.396 - s.r && y <= 0.516 && x >= 0.20) {
          const dist = Math.hypot(x - 0.285, z - 0.340);
          expect(dist, `${s.id} sample (${x},${y},${z}) penetrated cap cylinder`).toBeGreaterThanOrEqual(0.032 + s.r - 0.001);
        }
        if (z > 0.305 && x >= 0.080 && x <= 0.374) {
          expect(z + s.r, `${s.id} poked through closed door`).toBeLessThanOrEqual(0.381);
        }
        if (s.id === 'W_T1_CAPC') {
          expect(z, `${s.id} sample behind bay backplate`).toBeGreaterThanOrEqual(0.316 - 0.001);
        }
      }

      cable.dispose();
    }
  });

  it('builds a valid spade tip geometry, routes connected wires clear, and arcs smoothly around capacitor when reconnecting', () => {
    const spadeGeo = buildSpadeTipGeometry(0.0044);
    expect(spadeGeo.getAttribute('position').count).toBeGreaterThan(20);
    spadeGeo.dispose();

    // Intentionally clip middle waypoint right through the capacitor cylinder
    const cable = new VerletCable(
      'W_HERM_COMPS',
      [
        new THREE.Vector3(-0.02, 0.38, 0.18),
        new THREE.Vector3(0.095, 0.54, 0.308),
        new THREE.Vector3(0.285, 0.460, 0.340),
        new THREE.Vector3(0.269, 0.527, 0.332)
      ],
      'YL',
      0.0044,
      {
        pinAnchorWorldPos: new THREE.Vector3(0.095, 0.54, 0.308),
        outwardDir: new THREE.Vector3(-0.74, 0, 0.67),
        colliders: COLLIDERS
      }
    );

    // Connected rest points must already be pushed clear of the capacitor body & strictly behind closed door
    for (const [x, y, z] of cable.getBayWorldPoints()) {
      expect(z + 0.0044, 'connected wire must stay behind closed cover').toBeLessThanOrEqual(0.381);
      if (z > 0.305 && y >= 0.405 && y <= 0.505 && x >= 0.21) {
        expect(Math.hypot(x - 0.285, z - 0.340)).toBeGreaterThanOrEqual(0.032 + 0.0044 - 0.001);
      }
    }

    // Detach and settle
    cable.setState('detached', 'end');
    for (let i = 0; i < 45; i++) cable.step(0.016, COLLIDERS);
    expect(cable.spadeTipMesh.visible).toBe(true);

    // Reconnect triggers in-bay lifted arc with zero mid-flight penetration AND zero door poke-through
    cable.setState('seated', 'end');
    expect(cable.isReconnecting()).toBe(true);
    let maxMidArcY = 0;
    for (let i = 0; i < 30; i++) {
      cable.step(0.016, COLLIDERS);
      const pts = cable.getWorldPoints();
      const tip = pts[pts.length - 1];
      if (tip[1] > maxMidArcY) maxMidArcY = tip[1];
      if (cable.isReconnecting()) {
        for (const [x, y, z] of [...cable.getBayWorldPoints(), ...cable.getBaySegmentMidpoints()]) {
          expect(z + 0.0044, `frame ${i} poked through closed door`).toBeLessThanOrEqual(0.381);
          if (z > 0.305 && y >= 0.405 && y <= 0.505 && x >= 0.21) {
            expect(Math.hypot(x - 0.285, z - 0.340), `frame ${i} penetrated cap`).toBeGreaterThanOrEqual(0.032 + 0.0044 - 0.001);
          }
        }
      }
    }
    expect(cable.isReconnecting()).toBe(false);
    expect(cable.spadeTipMesh.visible).toBe(false);
    expect(maxMidArcY).toBeGreaterThan(0.52);

    // setDynamicEndpoints must preserve the exterior spine (0..pin) intact!
    const origExt = cable.getExteriorWorldPoints();
    cable.setDynamicEndpoints(null, new THREE.Vector3(0.301, 0.527, 0.332), COLLIDERS);
    const nextExt = cable.getExteriorWorldPoints();
    expect(nextExt.length).toBe(origExt.length);
    for (let i = 0; i < origExt.length; i++) {
      expect(nextExt[i][0]).toBeCloseTo(origExt[i][0], 4);
      expect(nextExt[i][2]).toBeCloseTo(origExt[i][2], 4);
    }
    cable.dispose();
  });

  it('supports drag-and-tuck of detached wires and bounded mid-span slack nudging on connected wires', () => {
    const cable = new VerletCable(
      'W_COIL_C',
      [
        new THREE.Vector3(0.330, 0.19, 0.316),
        new THREE.Vector3(0.318, 0.22, 0.332),
        new THREE.Vector3(0.242, 0.32, 0.346),
        new THREE.Vector3(0.228, 0.40, 0.352),
        new THREE.Vector3(0.206, 0.450, 0.356)
      ],
      'BR',
      0.0024,
      { pinAnchorWorldPos: new THREE.Vector3(0.330, 0.19, 0.316), outwardDir: new THREE.Vector3(0.8, -0.1, 0.4), colliders: COLLIDERS }
    );

    // Connected mid-span slack nudge stays bounded <= 0.038 m and resets cleanly
    const bias = new THREE.Vector3();
    cable.nudgeMidSpan(new THREE.Vector3(0.09, 0, 0), COLLIDERS);
    cable.getSlackBias(bias);
    expect(bias.length()).toBeLessThanOrEqual(0.0385);
    expect(bias.x).toBeGreaterThan(0.02);
    cable.commitMidSpanNudge();
    expect(cable.isJiggling()).toBe(true);
    cable.resetSpring();
    cable.getSlackBias(bias);
    expect(bias.length()).toBe(0);

    // Detached drag & tuck stays strictly tucked inside the bay bounds with zero door poke
    cable.setState('detached', 'end');
    const tuckTarget = new THREE.Vector3(0.355, 0.34, 0.355);
    cable.beginDrag(tuckTarget, COLLIDERS);
    expect(cable.isDragging()).toBe(true);
    cable.updateDrag(tuckTarget, COLLIDERS);
    cable.updateDrag(tuckTarget, COLLIDERS);
    cable.commitTuck(COLLIDERS, false);
    expect(cable.isDragging()).toBe(false);
    expect(cable.isTucked()).toBe(true);
    for (let i = 0; i < 40; i++) cable.step(0.016, COLLIDERS);
    const tip = new THREE.Vector3();
    cable.getSpadeTipWorldPos(tip);
    expect(tip.x).toBeGreaterThan(0.31);
    expect(tip.z + 0.0024).toBeLessThanOrEqual(0.381);
    cable.dispose();
  });
});
