import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FRYER_ONBOARDING_TICKETS } from '@hvac/catalog';
import { PITCO_PART_WIRES } from '@hvac/sim-electrical';
import { createSimEngine } from '../../worker/simEngine.js';
import { PITCO_PROTECTED_ZONES } from '../environments/kitchenLayout.js';
import { resolvePointAgainstWireColliders, type WireCollider } from '../verletCable.js';
import {
  PITCO_OLD_MAT_POS,
  PITCO_OLD_MAT_SIZE,
  PITCO_SWAP_BOX_POS,
  PITCO_SWAP_BOX_SIZE,
  PITCO_SWAP_PART_KEYS,
  PITCO_SWAP_SPECS,
  PitcoPartSwapController,
  clampPitcoPartAgainstColliders,
  getPitcoGroundElevation
} from './pitcoPartSwapController.js';

describe('PitcoPartSwapController — kitchen staging, collision, snap & gravity drop', () => {
  it('places New Part Box and Old Salvage Mat strictly inside bag_drop_zone and clear of bag, tray, door & prep tables', () => {
    const bagZone = PITCO_PROTECTED_ZONES.find((z) => z.id === 'bag_drop_zone')!;
    const doorSwing = PITCO_PROTECTED_ZONES.find((z) => z.id === 'pitco_door_swing')!;
    const pitcoFoot = PITCO_PROTECTED_ZONES.find((z) => z.id === 'pitco_footprint')!;

    const checkRect = (cx: number, cz: number, w: number, d: number, label: string) => {
      const minX = cx - w * 0.5;
      const maxX = cx + w * 0.5;
      const minZ = cz - d * 0.5;
      const maxZ = cz + d * 0.5;
      expect(minX, `${label} minX`).toBeGreaterThanOrEqual(bagZone.min[0]);
      expect(maxX, `${label} maxX`).toBeLessThanOrEqual(bagZone.max[0]);
      expect(minZ, `${label} minZ`).toBeGreaterThanOrEqual(bagZone.min[2]);
      expect(maxZ, `${label} maxZ`).toBeLessThanOrEqual(bagZone.max[2]);

      // Clear of Tool Bag (X <= -0.42), Magnetic Tray (Z >= 0.645), fryer & door swing (Z <= 0.42)
      expect(minX, `${label} clear of tool bag`).toBeGreaterThan(-0.42);
      expect(maxZ, `${label} clear of magnetic tray`).toBeLessThan(0.645);
      expect(minZ, `${label} clear of door swing`).toBeGreaterThan(doorSwing.max[2]);
      expect(minZ, `${label} clear of fryer cabinet`).toBeGreaterThan(pitcoFoot.max[2]);

      // Rests flush on Rubber Work Mat when bagPlaced, or quarry tile floor when !bagPlaced
      expect(getPitcoGroundElevation(cx, cz, { bayOpen: true, bagPlaced: true })).toBe(0.008);
      expect(getPitcoGroundElevation(cx, cz, { bayOpen: true, bagPlaced: false })).toBe(0.0);
    };

    checkRect(PITCO_SWAP_BOX_POS[0], PITCO_SWAP_BOX_POS[2], PITCO_SWAP_BOX_SIZE[0], PITCO_SWAP_BOX_SIZE[2], 'Pitco New Part Box');
    checkRect(PITCO_OLD_MAT_POS[0], PITCO_OLD_MAT_POS[2], PITCO_OLD_MAT_SIZE[0], PITCO_OLD_MAT_SIZE[2], 'Pitco Old Salvage Mat');

    // Box and salvage mat must not overlap
    const boxMinX = PITCO_SWAP_BOX_POS[0] - PITCO_SWAP_BOX_SIZE[0] * 0.5;
    const matMaxX = PITCO_OLD_MAT_POS[0] + PITCO_OLD_MAT_SIZE[0] * 0.5;
    expect(boxMinX).toBeGreaterThan(matMaxX + 0.02);

    // Every Pitco part rest coordinate stays inside its tray & above ground
    for (const key of PITCO_SWAP_PART_KEYS) {
      const sp = PITCO_SWAP_SPECS[key];
      expect(sp.newRestPos[0]).toBeGreaterThanOrEqual(PITCO_SWAP_BOX_POS[0] - PITCO_SWAP_BOX_SIZE[0] * 0.5);
      expect(sp.newRestPos[0]).toBeLessThanOrEqual(PITCO_SWAP_BOX_POS[0] + PITCO_SWAP_BOX_SIZE[0] * 0.5);
      expect(sp.oldRestPos[0]).toBeGreaterThanOrEqual(PITCO_OLD_MAT_POS[0] - PITCO_OLD_MAT_SIZE[0] * 0.5);
      expect(sp.oldRestPos[0]).toBeLessThanOrEqual(PITCO_OLD_MAT_POS[0] + PITCO_OLD_MAT_SIZE[0] * 0.5);
      expect(sp.newRestPos[1]).toBeGreaterThanOrEqual(0.008 + sp.halfExtents[1]);
    }
  });

  it('clamps against floor, kitchen back wall, prep table, closed door & lets all 5 parts reach open-bay sockets', () => {
    const out = new THREE.Vector3();

    // Floor clamp
    for (const key of PITCO_SWAP_PART_KEYS) {
      const sp = PITCO_SWAP_SPECS[key];
      clampPitcoPartAgainstColliders(
        new THREE.Vector3(-0.15, -0.4, 0.72),
        sp.halfExtents,
        { doorOpen: true, bagPlaced: true },
        out
      );
      expect(out.y).toBeGreaterThanOrEqual(0.008 + sp.halfExtents[1] - 1e-5);
    }

    // Back wall clamp
    clampPitcoPartAgainstColliders(
      new THREE.Vector3(0.0, 0.5, -1.5),
      PITCO_SWAP_SPECS.gas_valve.halfExtents,
      { doorOpen: true, bagPlaced: true },
      out
    );
    expect(out.z).toBeGreaterThanOrEqual(-1.08 + PITCO_SWAP_SPECS.gas_valve.halfExtents[2] - 1e-5);

    // Closed cabinet pushes valve cleanly outside the cabinet AABB (front face when near door)
    clampPitcoPartAgainstColliders(
      new THREE.Vector3(-0.04, 0.44, -0.05),
      PITCO_SWAP_SPECS.gas_valve.halfExtents,
      { doorOpen: false, bagPlaced: true },
      out
    );
    expect(out.z).toBeGreaterThanOrEqual(0.015 + PITCO_SWAP_SPECS.gas_valve.halfExtents[2] - 1e-5);

    // Deeper inside closed cabinet still ejects strictly outside all solid walls
    const hv = PITCO_SWAP_SPECS.gas_valve.halfExtents;
    clampPitcoPartAgainstColliders(
      new THREE.Vector3(-0.04, 0.44, -0.16),
      hv,
      { doorOpen: false, bagPlaced: true },
      out
    );
    const outsideCab =
      out.x <= -0.205 - hv[0] + 1e-5 ||
      out.x >= 0.205 + hv[0] - 1e-5 ||
      out.z >= 0.015 + hv[2] - 1e-5 ||
      out.z <= -0.885 - hv[2] + 1e-5;
    expect(outsideCab).toBe(true);

    // Open fryer control bay lets ALL 5 Pitco parts reach their exact GLB socket without ejection
    for (const key of PITCO_SWAP_PART_KEYS) {
      const sp = PITCO_SWAP_SPECS[key];
      const sock = new THREE.Vector3(sp.socketPos[0], sp.socketPos[1], sp.socketPos[2]);
      clampPitcoPartAgainstColliders(sock, sp.halfExtents, { doorOpen: true, bagPlaced: true }, out);
      expect(out.distanceTo(sock), `${key} must fit cleanly inside open Pitco bay`).toBeLessThan(0.005);
    }
  });

  it('animates Pitco floor staging without bag, pull-out -> salvage mat -> ghost socket -> drop -> snap -> reset', () => {
    const engine = createSimEngine();
    const fry03 = FRYER_ONBOARDING_TICKETS.find((t) => t.ticketId === 'FRY-03');
    expect(fry03).toBeDefined();
    engine.dispatch({ type: 'LOAD_TICKET', ticket: fry03!, mode: 'career' });
    engine.dispatch({ type: 'TOGGLE_FRYER_DOOR', open: true });
    engine.dispatch({ type: 'TOGGLE_GAS_SUPPLY', open: false });

    const ctrl = new PitcoPartSwapController();
    ctrl.syncFromSnapshot(engine.getSnapshot(), true, 0.016, 0.1);
    expect(ctrl.getDebugState().newBoxVisible).toBe(false);
    expect(ctrl.getDebugState().ghostSocketsVisible).toEqual([]);

    // Detach thermopile leads, pull old thermopile, stage new thermopile BEFORE placing Tool Bag
    for (const wid of PITCO_PART_WIRES.thermopile) {
      engine.dispatch({ type: 'DETACH_WIRE', wireId: wid, hold: false });
    }
    engine.dispatch({ type: 'REMOVE_MOUNTED_PART', part: 'thermopile' });
    ctrl.syncFromSnapshot(engine.getSnapshot(), true, 0.016, 0.2);
    expect(ctrl.getDebugState().ghostSocketsVisible).toEqual(['thermopile']);

    for (let i = 0; i < 40; i++) {
      ctrl.syncFromSnapshot(engine.getSnapshot(), true, 0.02, 0.2 + i * 0.02);
    }
    expect(ctrl.getDebugState().settledOldParts).toEqual(['thermopile']);
    expect(ctrl.getDebugState().oldMatVisible).toBe(true);

    engine.dispatch({ type: 'STAGE_PART', part: 'thermopile' });
    ctrl.syncFromSnapshot(engine.getSnapshot(), true, 0.016, 1.0);
    expect(ctrl.getDebugState().newBoxVisible).toBe(true);
    expect(ctrl.getDebugState().stagedParts).toEqual(['thermopile']);
    const stagedY = ctrl.getStagedMesh('thermopile').position.y;
    const expectedY = engine.getSnapshot().workspace.bagPlaced
      ? PITCO_SWAP_SPECS.thermopile.newRestPos[1]
      : PITCO_SWAP_SPECS.thermopile.newRestPos[1] - 0.008;
    expect(stagedY).toBeCloseTo(expectedY, 3);

    // Mid-air release triggers gravity drop back onto the New Part Box
    const cam = new THREE.PerspectiveCamera(42, 16 / 9, 0.015, 90);
    cam.position.set(0.06, 0.56, 0.68);
    cam.lookAt(0, 0.46, -0.18);
    cam.updateMatrixWorld();
    ctrl.beginDrag('thermopile', cam);
    ctrl.getStagedMesh('thermopile').position.set(-0.08, 0.52, 0.25);
    const cues: string[] = [];
    let installed: string | null = null;
    ctrl.endDrag(
      { bayOpen: true, bagPlaced: engine.getSnapshot().workspace.bagPlaced },
      (p) => { installed = p; },
      (c) => cues.push(c)
    );
    expect(cues).toEqual(['drop']);
    expect(ctrl.getDebugState().animatingDropPart).toBe('thermopile');
    for (let i = 0; i < 60; i++) {
      ctrl.syncFromSnapshot(engine.getSnapshot(), true, 0.02, 1.1 + i * 0.02);
    }
    expect(ctrl.getDebugState().animatingDropPart).toBeNull();
    expect(installed).toBeNull();

    // Click-snap fallback completes installation into Ghost Socket
    expect(ctrl.triggerClickSnap('thermopile', (p) => { installed = p; }, (c) => cues.push(c))).toBe(true);
    for (let i = 0; i < 20; i++) {
      ctrl.syncFromSnapshot(engine.getSnapshot(), true, 0.02, 2.5 + i * 0.02);
    }
    expect(installed).toBe('thermopile');
    expect(cues).toContain('snap');

    ctrl.reset();
    expect(ctrl.getDebugState().newBoxVisible).toBe(false);
    expect(ctrl.getDebugState().oldMatVisible).toBe(false);
    expect(ctrl.getDebugState().settledOldParts).toEqual([]);
    expect(ctrl.getDebugState().ghostSocketsVisible).toEqual([]);
    ctrl.dispose();
  });

  it('keeps Pitco millivolt wire nodes strictly inside fryer bay bounds and outside the gas valve body', () => {
    const colliders: WireCollider[] = [
      { kind: 'bounds', id: 'pitco_bay_interior', minX: -0.172, maxX: 0.172, minY: 0.258, maxY: 0.658, minZ: -0.345, maxZ: -0.026 },
      { kind: 'aabb', id: 'gas_valve_body', minX: -0.102, maxX: 0.012, minY: 0.392, maxY: 0.486, minZ: -0.220, maxZ: -0.098 }
    ];
    const r = 0.0028;

    // Poking through closed front door plane clamps strictly inside maxZ - r
    const doorPt = new THREE.Vector3(0, 0.44, 0.15);
    resolvePointAgainstWireColliders(doorPt, r, colliders);
    expect(doorPt.z).toBeLessThanOrEqual(-0.026 - r + 1e-5);

    // Inside Robertshaw gas valve body pushes strictly outside valve AABB while staying inside bay
    const valvePt = new THREE.Vector3(-0.045, 0.44, -0.14);
    resolvePointAgainstWireColliders(valvePt, r, colliders);
    const insideValve =
      valvePt.x > -0.102 && valvePt.x < 0.012 &&
      valvePt.y > 0.392 && valvePt.y < 0.486 &&
      valvePt.z > -0.220 && valvePt.z < -0.098;
    expect(insideValve).toBe(false);
    expect(valvePt.z).toBeLessThanOrEqual(-0.026 - r + 1e-5);
  });
});
