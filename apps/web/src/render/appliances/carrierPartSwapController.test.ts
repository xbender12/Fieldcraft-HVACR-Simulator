import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ONBOARDING_TICKETS } from '@hvac/catalog';
import { createSimEngine } from '../../worker/simEngine.js';
import { CARRIER_PROTECTED_ZONES } from '../environments/yardLayout.js';
import {
  CARRIER_OLD_MAT_POS,
  CARRIER_OLD_MAT_SIZE,
  CARRIER_SWAP_BOX_POS,
  CARRIER_SWAP_BOX_SIZE,
  CARRIER_SWAP_PART_KEYS,
  CARRIER_SWAP_SPECS,
  CarrierPartSwapController,
  clampPartAgainstColliders,
  getCarrierGroundElevation
} from './carrierPartSwapController.js';

describe('CarrierPartSwapController — staging, collision, snap & gravity drop', () => {
  it('places the New Part Box and Old Parts Salvage Mat strictly inside bag_drop_zone and clear of bag, tray & tablet', () => {
    const bagZone = CARRIER_PROTECTED_ZONES.find((z) => z.id === 'bag_drop_zone')!;
    const checkRect = (cx: number, cz: number, w: number, d: number, label: string) => {
      const minX = cx - w * 0.5;
      const maxX = cx + w * 0.5;
      const minZ = cz - d * 0.5;
      const maxZ = cz + d * 0.5;
      expect(minX, `${label} minX`).toBeGreaterThanOrEqual(bagZone.min[0]);
      expect(maxX, `${label} maxX`).toBeLessThanOrEqual(bagZone.max[0]);
      expect(minZ, `${label} minZ`).toBeGreaterThanOrEqual(bagZone.min[2]);
      expect(maxZ, `${label} maxZ`).toBeLessThanOrEqual(bagZone.max[2]);
      // Must rest flush on Rubber Work Mat (Y = 0.008 m)
      expect(getCarrierGroundElevation(cx, cz), `${label} elevation`).toBe(0.008);
      // Clear of Tool Bag (X <= -0.42) & Magnetic Tray (Z >= 0.645)
      expect(minX, `${label} clear of tool bag`).toBeGreaterThan(-0.42);
      expect(maxZ, `${label} clear of magnetic tray`).toBeLessThan(0.645);
    };

    checkRect(CARRIER_SWAP_BOX_POS[0], CARRIER_SWAP_BOX_POS[2], CARRIER_SWAP_BOX_SIZE[0], CARRIER_SWAP_BOX_SIZE[2], 'New Part Box');
    checkRect(CARRIER_OLD_MAT_POS[0], CARRIER_OLD_MAT_POS[2], CARRIER_OLD_MAT_SIZE[0], CARRIER_OLD_MAT_SIZE[2], 'Old Parts Mat');

    // Box and salvage mat must not overlap each other
    const boxMinX = CARRIER_SWAP_BOX_POS[0] - CARRIER_SWAP_BOX_SIZE[0] * 0.5;
    const matMaxX = CARRIER_OLD_MAT_POS[0] + CARRIER_OLD_MAT_SIZE[0] * 0.5;
    expect(boxMinX).toBeGreaterThan(matMaxX + 0.02);

    // Each part rest spot lies inside its respective tray & strictly above ground by halfHeight
    for (const key of CARRIER_SWAP_PART_KEYS) {
      const sp = CARRIER_SWAP_SPECS[key];
      const gy = getCarrierGroundElevation(sp.newRestPos[0], sp.newRestPos[2]);
      expect(sp.newRestPos[1]).toBeGreaterThanOrEqual(gy + sp.halfExtents[1]);
      expect(sp.oldRestPos[1]).toBeGreaterThanOrEqual(gy + sp.halfExtents[0] * 0.25);
    }
  });

  it('prevents clipping below ground, into house wall, into closed cabinet, and allows reaching every open-bay socket', () => {
    const out = new THREE.Vector3();

    // Floor clamp
    for (const key of CARRIER_SWAP_PART_KEYS) {
      const sp = CARRIER_SWAP_SPECS[key];
      clampPartAgainstColliders(new THREE.Vector3(-0.15, -0.5, 0.7), sp.halfExtents, { elecPanelRemoved: true, bagPlaced: true }, out);
      expect(out.y).toBeGreaterThanOrEqual(getCarrierGroundElevation(out.x, out.z) + sp.halfExtents[1]);
    }

    // House wall clamp
    clampPartAgainstColliders(new THREE.Vector3(0.1, 0.5, -1.0), CARRIER_SWAP_SPECS.cap_dual.halfExtents, { elecPanelRemoved: true, bagPlaced: true }, out);
    expect(out.z).toBeGreaterThanOrEqual(-0.58 + CARRIER_SWAP_SPECS.cap_dual.halfExtents[2]);

    // Closed cabinet pushes cap out cleanly in front
    clampPartAgainstColliders(new THREE.Vector3(0.285, 0.455, 0.34), CARRIER_SWAP_SPECS.cap_dual.halfExtents, { elecPanelRemoved: false, bagPlaced: true }, out);
    expect(out.z).toBeGreaterThanOrEqual(0.405 + CARRIER_SWAP_SPECS.cap_dual.halfExtents[2] - 1e-5);

    // Open bay lets ALL 3 parts reach their exact Ghost Socket without ejection
    for (const key of CARRIER_SWAP_PART_KEYS) {
      const sp = CARRIER_SWAP_SPECS[key];
      const sock = new THREE.Vector3(sp.socketPos[0], sp.socketPos[1], sp.socketPos[2]);
      clampPartAgainstColliders(sock, sp.halfExtents, { elecPanelRemoved: true, bagPlaced: true }, out);
      expect(out.distanceTo(sock), `${key} must fit cleanly inside open bay`).toBeLessThan(0.005);
    }

    // Solid bay backplate blocks pushing deeper into compressor chamber
    clampPartAgainstColliders(new THREE.Vector3(0.285, 0.455, 0.25), CARRIER_SWAP_SPECS.cap_dual.halfExtents, { elecPanelRemoved: true, bagPlaced: true }, out);
    expect(out.z).toBeGreaterThanOrEqual(0.305 + CARRIER_SWAP_SPECS.cap_dual.halfExtents[2] - 1e-5);
  });

  it('animates pull-out -> ghost socket -> click-snap and gravity drop on mid-air release, then resets cleanly', () => {
    const engine = createSimEngine();
    const ob02 = ONBOARDING_TICKETS[1];
    engine.dispatch({ type: 'LOAD_TICKET', ticket: ob02, mode: 'career' });
    engine.dispatch({ type: 'PLACE_BAG' });
    for (const sid of ['SCREW_ELEC_1', 'SCREW_ELEC_2', 'SCREW_ELEC_3', 'SCREW_ELEC_4']) {
      engine.dispatch({ type: 'REMOVE_SCREW', screwId: sid });
    }
    engine.dispatch({ type: 'TOGGLE_PANEL', panel: 'elec', removed: true });

    const ctrl = new CarrierPartSwapController();
    ctrl.syncFromSnapshot(engine.getSnapshot(), true, 0.016, 0.1);
    expect(ctrl.getDebugState().newBoxVisible).toBe(false);
    expect(ctrl.getDebugState().ghostSocketsVisible).toEqual([]);

    // Pull blown fuse -> triggers old-part fly-out & reveals ghost socket
    engine.dispatch({ type: 'REMOVE_MOUNTED_PART', part: 'fuse_3a' });
    ctrl.syncFromSnapshot(engine.getSnapshot(), true, 0.016, 0.2);
    expect(ctrl.getDebugState().ghostSocketsVisible).toEqual(['fuse_3a']);
    for (let i = 0; i < 40; i++) {
      ctrl.syncFromSnapshot(engine.getSnapshot(), true, 0.02, 0.2 + i * 0.02);
    }
    expect(ctrl.getDebugState().settledOldParts).toEqual(['fuse_3a']);
    expect(ctrl.getDebugState().oldMatVisible).toBe(true);

    // Order new fuse -> New Part Box appears beside Tool Bag
    engine.dispatch({ type: 'STAGE_PART', part: 'fuse_3a' });
    ctrl.syncFromSnapshot(engine.getSnapshot(), true, 0.016, 1.0);
    expect(ctrl.getDebugState().newBoxVisible).toBe(true);
    expect(ctrl.getDebugState().stagedParts).toEqual(['fuse_3a']);

    // Release outside snap range -> gravity drop returns fuse smoothly to New Part Box
    const cam = new THREE.PerspectiveCamera(42, 16 / 9, 0.015, 90);
    cam.position.set(0.08, 0.54, 1.72);
    cam.lookAt(0.06, 0.29, 0.44);
    cam.updateMatrixWorld();
    ctrl.beginDrag('fuse_3a', cam);
    ctrl.getStagedMesh('fuse_3a').position.set(0.05, 0.48, 0.55);
    const cues: string[] = [];
    let installed: string | null = null;
    ctrl.endDrag(
      { elecPanelRemoved: true, bagPlaced: true },
      (p) => { installed = p; },
      (c) => cues.push(c)
    );
    expect(cues).toEqual(['drop']);
    expect(ctrl.getDebugState().animatingDropPart).toBe('fuse_3a');
    for (let i = 0; i < 60; i++) {
      ctrl.syncFromSnapshot(engine.getSnapshot(), true, 0.02, 1.1 + i * 0.02);
    }
    expect(ctrl.getDebugState().animatingDropPart).toBeNull();
    expect(ctrl.getStagedMesh('fuse_3a').position.y).toBeCloseTo(CARRIER_SWAP_SPECS.fuse_3a.newRestPos[1], 3);
    expect(installed).toBeNull();

    // Click-snap fallback flies into Ghost Socket and fires install callback
    expect(ctrl.triggerClickSnap('fuse_3a', (p) => { installed = p; }, (c) => cues.push(c))).toBe(true);
    for (let i = 0; i < 20; i++) {
      ctrl.syncFromSnapshot(engine.getSnapshot(), true, 0.02, 2.5 + i * 0.02);
    }
    expect(installed).toBe('fuse_3a');
    expect(cues).toContain('snap');

    ctrl.reset();
    expect(ctrl.getDebugState().newBoxVisible).toBe(false);
    expect(ctrl.getDebugState().oldMatVisible).toBe(false);
    expect(ctrl.getDebugState().settledOldParts).toEqual([]);
    expect(ctrl.getDebugState().ghostSocketsVisible).toEqual([]);
    ctrl.dispose();
  });
});
