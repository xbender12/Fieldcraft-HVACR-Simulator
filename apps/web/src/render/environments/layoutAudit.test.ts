import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { Season, TimeOfDay, WeatherMood } from '@hvac/schema';
import { CARRIER_24SCA536_DEF, PITCO_SG14_DEF } from '@hvac/catalog';
import {
  buildFenceRunPlacements,
  CARRIER_PROTECTED_ZONES,
  validateLayoutClearance,
  YARD_GROUND_LAYERS,
  YARD_LAYOUT_SPECS
} from './yardLayout.js';
import {
  KITCHEN_LAYOUT_SPECS,
  PITCO_PROTECTED_ZONES,
  validateKitchenLayoutClearance,
  type Aabb3
} from './kitchenLayout.js';
import { AtmosphereController } from './atmosphereController.js';
import { FpsController } from '../fpsController.js';
import { SHARED_MODEL_URLS, YARD_ANCHORS, PITCO_SOCKETS } from '../modelRegistry.js';

function pointInsideAabb(pt: readonly [number, number, number], box: Aabb3, pad = 0.02): boolean {
  return (
    pt[0] >= box.min[0] - pad &&
    pt[0] <= box.max[0] + pad &&
    pt[1] >= box.min[1] - pad &&
    pt[1] <= box.max[1] + pad &&
    pt[2] >= box.min[2] - pad &&
    pt[2] <= box.max[2] + pad
  );
}

function segmentIntersectsAabb(
  p0: readonly [number, number, number],
  p1: readonly [number, number, number],
  box: Aabb3
): boolean {
  let tMin = 0;
  let tMax = 1;
  for (let i = 0; i < 3; i++) {
    const dir = p1[i] - p0[i];
    if (Math.abs(dir) < 1e-8) {
      if (p0[i] < box.min[i] || p0[i] > box.max[i]) return false;
      continue;
    }
    let t1 = (box.min[i] - p0[i]) / dir;
    let t2 = (box.max[i] - p0[i]) / dir;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return false;
  }
  return true;
}

// Mirrors PITCO_RENDER_CAMERA_PRESETS in apps/web/src/render/appliances/applianceRegistry.ts
const PITCO_RENDER_CAMERA_PRESETS: Record<string, [number, number, number, number, number, number]> = {
  ...PITCO_SG14_DEF.cameraPresets,
  exterior: [0.65, 1.38, 1.85, 0.0, 0.62, -0.32],
  bag: [-0.02, 0.64, 1.66, -0.37, 0.10, 0.76],
  vat: [0.36, 1.38, 0.34, 0.0, 0.78, -0.36],
  control_bay: [0.06, 0.56, 0.68, 0.0, 0.46, -0.18],
  gas_valve: [-0.06, 0.44, 0.24, -0.015, 0.41, -0.18],
  burners: [0.10, 0.38, 0.34, 0.01, 0.34, -0.28],
  meter: [0.38, 0.62, 0.56, 0.265, 0.56, 0.04]
};

describe('Yard & Kitchen Layout Clearance & Sightline Audit', () => {
  it('validates all 4 Yard presets have 0 protected-zone violations and unobstructed camera presets', () => {
    const presets = Object.values(YARD_LAYOUT_SPECS);
    expect(presets).toHaveLength(4);

    for (const spec of presets) {
      const violations = validateLayoutClearance(spec.propBoxes, CARRIER_PROTECTED_ZONES);
      expect(violations, `Clearance violations in yard/${spec.preset}`).toEqual([]);

      for (const [camKey, vals] of Object.entries(CARRIER_24SCA536_DEF.cameraPresets)) {
        const camPos: [number, number, number] = [vals[0], vals[1], vals[2]];
        const camTarget: [number, number, number] = [vals[3], vals[4], vals[5]];
        for (const box of spec.propBoxes) {
          expect(
            pointInsideAabb(camPos, box, 0.04),
            `yard/${spec.preset} camera "${camKey}" at ${JSON.stringify(camPos)} overlaps ${box.id}`
          ).toBe(false);
          expect(
            segmentIntersectsAabb(camPos, camTarget, box),
            `yard/${spec.preset} camera "${camKey}" sightline blocked by ${box.id}`
          ).toBe(false);
        }
      }

      // Walk Mode default spawn must clamp strictly inside layout bounds and clear every propBox
      const fps = new FpsController();
      const bounds = { x: spec.walkBoundsX, z: spec.walkBoundsZ };
      fps.resetToDefaultSpawn(bounds);
      expect(fps.position.x).toBeGreaterThanOrEqual(bounds.x[0]);
      expect(fps.position.x).toBeLessThanOrEqual(bounds.x[1]);
      expect(fps.position.z).toBeGreaterThanOrEqual(bounds.z[0]);
      expect(fps.position.z).toBeLessThanOrEqual(bounds.z[1]);

      const spawnPt: [number, number, number] = [fps.position.x, fps.position.y, fps.position.z];
      for (const box of spec.propBoxes) {
        expect(
          pointInsideAabb(spawnPt, box, 0.02),
          `yard/${spec.preset} clamped walk spawn ${JSON.stringify(spawnPt)} overlaps ${box.id}`
        ).toBe(false);
      }

      // setPoseFromCamera must also clamp immediately into active layout walkBounds
      const cam = new THREE.PerspectiveCamera(42, 16 / 9, 0.015, 90);
      cam.position.set(1.82, 1.62, 3.85);
      cam.lookAt(0, 0.4, 0);
      fps.setPoseFromCamera(cam, 0.55, bounds, true);
      expect(fps.position.x).toBeGreaterThanOrEqual(bounds.x[0]);
      expect(fps.position.x).toBeLessThanOrEqual(bounds.x[1]);
      expect(fps.position.z).toBeGreaterThanOrEqual(bounds.z[0]);
      expect(fps.position.z).toBeLessThanOrEqual(bounds.z[1]);
    }
  });

  it('specifically confirms right_breezeway_shrubs clears gauges and valves camera presets', () => {
    const spec = YARD_LAYOUT_SPECS.right_breezeway_shrubs;
    const gauges = CARRIER_24SCA536_DEF.cameraPresets.gauges!;
    const valves = CARRIER_24SCA536_DEF.cameraPresets.valves!;
    for (const box of spec.propBoxes) {
      expect(pointInsideAabb([gauges[0], gauges[1], gauges[2]], box, 0.05), box.id).toBe(false);
      expect(pointInsideAabb([valves[0], valves[1], valves[2]], box, 0.05), box.id).toBe(false);
    }
  });

  it('validates all 3 Kitchen presets have 0 protected-zone violations and unobstructed camera presets', () => {
    const presets = Object.values(KITCHEN_LAYOUT_SPECS);
    expect(presets).toHaveLength(3);

    for (const spec of presets) {
      const violations = validateKitchenLayoutClearance(spec.propBoxes, PITCO_PROTECTED_ZONES);
      expect(violations, `Clearance violations in kitchen/${spec.preset}`).toEqual([]);

      for (const [camKey, vals] of Object.entries(PITCO_RENDER_CAMERA_PRESETS)) {
        const camPos: [number, number, number] = [vals[0], vals[1], vals[2]];
        const camTarget: [number, number, number] = [vals[3], vals[4], vals[5]];
        for (const box of spec.propBoxes) {
          expect(
            pointInsideAabb(camPos, box, 0.04),
            `kitchen/${spec.preset} camera "${camKey}" at ${JSON.stringify(camPos)} overlaps ${box.id}`
          ).toBe(false);
          expect(
            segmentIntersectsAabb(camPos, camTarget, box),
            `kitchen/${spec.preset} camera "${camKey}" sightline blocked by ${box.id}`
          ).toBe(false);
        }
      }

      // Pitco walk spawn (0.65, 1.62, 1.85) must sit cleanly inside every kitchen layout
      const fps = new FpsController();
      const bounds = { x: spec.walkBoundsX, z: spec.walkBoundsZ };
      fps.position.set(0.65, 1.62, 1.85);
      fps.clampToBounds(bounds);
      expect(fps.position.x).toBeGreaterThanOrEqual(bounds.x[0]);
      expect(fps.position.x).toBeLessThanOrEqual(bounds.x[1]);
      expect(fps.position.z).toBeGreaterThanOrEqual(bounds.z[0]);
      expect(fps.position.z).toBeLessThanOrEqual(bounds.z[1]);
      for (const box of spec.propBoxes) {
        expect(
          pointInsideAabb([fps.position.x, fps.position.y, fps.position.z], box, 0.02),
          `kitchen/${spec.preset} walk spawn overlaps ${box.id}`
        ).toBe(false);
      }
    }
  });

  it('keeps wall-mounted Carrier & Kitchen fixtures flush with wall planes across all 7 placements', () => {
    // Yard house wall sits at z = -0.58 m across every yard preset
    for (const spec of Object.values(YARD_LAYOUT_SPECS)) {
      const mainWall = spec.placements.find((p) => p.id === 'wall_main');
      expect(mainWall?.position[2]).toBe(-0.58);
      const pad = spec.placements.find((p) => p.id === 'ground_pad');
      // Ground pad offset -4 mm below Carrier pad top (Y=0) to guarantee zero z-fighting
      expect(pad?.position[1]).toBe(-0.004);
    }

    // Kitchen Type I hood and gas drop sit strictly flush with rear wall z = -1.11 m
    for (const spec of Object.values(KITCHEN_LAYOUT_SPECS)) {
      const hood = spec.placements.find((p) => p.id === 'hood_main');
      const gas = spec.placements.find((p) => p.id === 'gas_drop_main');
      expect(hood?.position[2]).toBe(-1.11);
      expect(hood?.position[1]).toBe(2.05);
      expect(gas?.position[2]).toBe(-1.11);
      expect(gas?.position[1]).toBe(0);
    }
  });

  it('provides dusk_night sconce/work-fill lighting outdoors and bright hood lighting indoors across all 4 times of day', () => {
    const ctrl = new AtmosphereController();
    const times: TimeOfDay[] = ['morning', 'midday', 'golden_hour', 'dusk_night'];
    const seasons: Season[] = ['spring', 'summer', 'fall', 'winter'];
    const weathers: WeatherMood[] = ['clear', 'overcast', 'heatwave', 'chilly', 'breezy'];

    const scene = new THREE.Scene();
    const sunLight = new THREE.DirectionalLight(0xffffff, 1);
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
    const jobsiteBg = new THREE.Color();
    const jobsiteFog = new THREE.Fog(0x000000, 10, 40);
    const renderer = { toneMappingExposure: 1 } as unknown as THREE.WebGLRenderer;

    let lastWorkFill = 0;
    let lastSconce = 0;
    let lastHoodMult = 0;
    let lastFillMult = 0;

    for (const timeOfDay of times) {
      for (const season of seasons) {
        const weather = weathers[times.indexOf(timeOfDay)];
        const outSummary = ctrl.apply(
          {
            seed: 'AUDIT',
            seedSource: 'tutorial_fixed',
            layoutPreset: 'open_patio',
            unitPlacementSlot: 'carrier_pad_main',
            season,
            timeOfDay,
            weather,
            ambientTempF: 78
          },
          'carrier_24sca536',
          'play',
          { scene, renderer, sunLight, hemiLight, jobsiteBg, jobsiteFog },
          null,
          {
            setSeasonAndLighting: (o) => {
              lastWorkFill = o.workFillIntensity;
              lastSconce = o.sconceLightIntensity;
            }
          },
          null
        );
        if (timeOfDay === 'dusk_night') {
          expect(outSummary.sconceOn).toBe(true);
          expect(lastSconce).toBeGreaterThanOrEqual(2.5);
          expect(lastWorkFill).toBeGreaterThanOrEqual(1.8);
        }

        const kitSummary = ctrl.apply(
          {
            seed: 'AUDIT',
            seedSource: 'tutorial_fixed',
            layoutPreset: 'wide_chain_cookline',
            unitPlacementSlot: 'pitco_pad_main',
            season,
            timeOfDay,
            weather,
            ambientTempF: 74
          },
          'pitco_sg14',
          'play',
          { scene, renderer, sunLight, hemiLight, jobsiteBg, jobsiteFog },
          null,
          null,
          {
            setAtmosphere: (o) => {
              lastHoodMult = o.hoodIntensityMult;
              lastFillMult = o.fillIntensityMult;
            }
          }
        );
        expect(kitSummary.sconceOn).toBe(false);
        expect(lastHoodMult).toBeGreaterThanOrEqual(1.0);
        expect(lastFillMult).toBeGreaterThanOrEqual(1.0);
        expect(kitSummary.hemiIntensity).toBeGreaterThanOrEqual(0.75);
      }
    }
  });

  it('registers all 33 unique GLB model URLs and socket anchor contracts', () => {
    const registeredUrls = Object.values(SHARED_MODEL_URLS);
    expect(registeredUrls).toHaveLength(33);
    expect(new Set(registeredUrls).size).toBe(33);
    for (const url of registeredUrls) {
      expect(url.startsWith('/models/')).toBe(true);
      expect(url.endsWith('.glb')).toBe(true);
    }
    expect(Object.values(PITCO_SOCKETS.parts)).toHaveLength(6);
    expect(Object.values(PITCO_SOCKETS.terminals)).toHaveLength(9);
    expect(Object.values(YARD_ANCHORS)).toHaveLength(4);
  });

  it('generates zero-gap fence runs and non-overlapping monotonic ground layers across all 4 yard presets', () => {
    const dims = { width: 2.408, depth: 0.108 };

    for (const spec of Object.values(YARD_LAYOUT_SPECS)) {
      const placed = buildFenceRunPlacements(spec.fenceRuns, dims, -0.028);
      expect(placed.length, `${spec.preset} should generate fence panels`).toBeGreaterThan(0);

      for (const run of spec.fenceRuns) {
        const segs = placed.filter((p) => p.id.startsWith(`${run.id}_`));
        expect(segs.length).toBeGreaterThan(0);

        const dx = run.end[0] - run.start[0];
        const dz = run.end[1] - run.start[1];
        const rawLen = Math.hypot(dx, dz);
        const dirX = dx / rawLen;
        const dirZ = dz / rawLen;
        const expectedTotal = rawLen + dims.depth;

        let prevEndProj = -dims.depth * 0.5;
        for (let i = 0; i < segs.length; i++) {
          const s = segs[i];
          const segWidth = dims.width * (s.scale?.[0] ?? 1);
          const centerProj = (s.position[0] - run.start[0]) * dirX + (s.position[2] - run.start[1]) * dirZ;
          const segStart = centerProj - segWidth * 0.5;
          const segEnd = centerProj + segWidth * 0.5;
          // Adjacent segments must meet flush (0 air gap)
          expect(Math.abs(segStart - prevEndProj), `${spec.preset} ${s.id} seam gap`).toBeLessThan(1e-5);
          prevEndProj = segEnd;
        }
        expect(Math.abs(prevEndProj - (expectedTotal - dims.depth * 0.5))).toBeLessThan(1e-5);
      }
    }

    // Ground layer elevations must stay strictly monotonic with >= 2 mm separation
    const y = YARD_GROUND_LAYERS;
    expect(y.gravelBedTopY - y.lawnTopY).toBeGreaterThanOrEqual(0.002);
    expect(y.edgingTopY - y.gravelBedTopY).toBeGreaterThanOrEqual(0.002);
    expect(y.pebbleTopY - y.edgingTopY).toBeGreaterThanOrEqual(0.002);
    expect(y.padSkirtTopY - y.pebbleTopY).toBeGreaterThanOrEqual(0.002);
    expect(y.apronTopY - y.padSkirtTopY).toBeGreaterThanOrEqual(0.002);
    expect(y.apronTopY).toBeLessThan(0);

    // Concrete apron footprint must stay strictly separated from Carrier pad skirt (no overlap/clipping)
    expect(y.apronFootprint.minZ).toBeGreaterThan(y.padExclusionBox.maxZ);
  });
});
