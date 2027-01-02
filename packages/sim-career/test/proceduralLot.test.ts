import { describe, expect, it } from 'vitest';
import type { UsDistrictId } from '@hvac/schema';
import {
  ClutterBinPhysicsWorld,
  createSeededRng,
  deriveAccessCode,
  deriveChildSeed,
  FLOATY_BIN_GRAVITY,
  generatePropertyLot,
  generateShareableSeed,
  hashSeedString,
  validateGeneratedLot,
  valueNoise2D
} from '../src/index.js';

const ALL_DISTRICTS: readonly UsDistrictId[] = [
  'desert_southwest',
  'humid_gulf_south',
  'southeast_piedmont',
  'cold_northeast_midwest',
  'high_altitude_rockies',
  'pacific_marine'
];

describe('Deterministic Seed PRNG & Shareable Codes (v0.15.0)', () => {
  it('hashes shareable strings deterministically and normalizes case/whitespace', () => {
    expect(hashSeedString('PHX-8492')).toBe(hashSeedString('  phx-8492 '));
    expect(hashSeedString('PHX-8492')).not.toBe(hashSeedString('PHX-8493'));

    const rngA = createSeededRng('PHX-8492');
    const rngB = createSeededRng('PHX-8492');
    for (let i = 0; i < 10; i++) {
      expect(rngA()).toBe(rngB());
    }

    const childA = deriveChildSeed('MASTER-1001', 'D1-AC-phx', 'AZ');
    const childB = deriveChildSeed('MASTER-1001', 'D1-AC-phx', 'AZ');
    const childC = deriveChildSeed('MASTER-1002', 'D1-AC-phx', 'AZ');
    expect(childA).toBe(childB);
    expect(childA).toMatch(/^AZ-\d{4}$/);
    expect(childA).not.toBe(childC);

    const generated = generateShareableSeed('DEN', createSeededRng(42));
    expect(generated).toMatch(/^DEN-\d{4}$/);
    expect(deriveAccessCode('COM-5120')).toMatch(/^\d{4}$/);
    expect(deriveAccessCode('COM-5120')).toBe(deriveAccessCode('COM-5120'));
  });

  it('produces deterministic 2D smooth value noise within [0, 1]', () => {
    const n1 = valueNoise2D(2.3, -4.7, hashSeedString('PHX-8492'));
    const n2 = valueNoise2D(2.3, -4.7, hashSeedString('PHX-8492'));
    expect(n1).toBe(n2);
    expect(n1).toBeGreaterThanOrEqual(0);
    expect(n1).toBeLessThanOrEqual(1);
  });
});

describe('Smart 3-Layer Procedural Lot Generator (v0.15.0)', () => {
  it('reproduces identical Residential and Commercial lots for the same seed and diverges across seeds', () => {
    const resA = generatePropertyLot({ seed: 'PHX-8492', lotKind: 'residential', districtId: 'desert_southwest', season: 'summer' });
    const resB = generatePropertyLot({ seed: 'phx-8492', lotKind: 'residential', districtId: 'desert_southwest', season: 'summer' });
    expect(resA).toEqual(resB);

    const resC = generatePropertyLot({ seed: 'SEA-1137', lotKind: 'residential', districtId: 'pacific_marine', season: 'spring' });
    expect(resC.propertySeed).not.toBe(resA.propertySeed);
    expect(JSON.stringify(resC.props)).not.toBe(JSON.stringify(resA.props));

    const comA = generatePropertyLot({ seed: 'COM-7741', lotKind: 'commercial', isPitcoInterior: true, districtId: 'cold_northeast_midwest', season: 'winter' });
    const comB = generatePropertyLot({ seed: 'COM-7741', lotKind: 'commercial', isPitcoInterior: true, districtId: 'cold_northeast_midwest', season: 'winter' });
    expect(comA).toEqual(comB);
    expect(comA.entryObstacle.accessCode).toMatch(/^\d{4}$/);
  });

  it('satisfies architectural exclusion invariants across 36+ seeds and all 6 districts', () => {
    for (let i = 0; i < 12; i++) {
      const districtId = ALL_DISTRICTS[i % ALL_DISTRICTS.length];
      const resLot = generatePropertyLot({
        seed: `RES-${1000 + i * 73}`,
        lotKind: 'residential',
        districtId,
        season: i % 2 === 0 ? 'summer' : 'winter'
      });
      expect(validateGeneratedLot(resLot), `Residential ${resLot.propertySeed} failed`).toEqual([]);

      // Biome check: desert uses agave shrubs, never ferns
      if (districtId === 'desert_southwest') {
        expect(resLot.props.some((p) => p.propId.startsWith('fern_'))).toBe(false);
      } else {
        expect(resLot.props.some((p) => p.propId.startsWith('fern_'))).toBe(true);
      }

      const comAcLot = generatePropertyLot({
        seed: `COMAC-${2000 + i * 59}`,
        lotKind: 'commercial',
        isPitcoInterior: false,
        districtId,
        season: 'fall'
      });
      expect(validateGeneratedLot(comAcLot), `Commercial AC ${comAcLot.propertySeed} failed`).toEqual([]);

      const pitcoLot = generatePropertyLot({
        seed: `PITCO-${3000 + i * 41}`,
        lotKind: 'commercial',
        isPitcoInterior: true,
        districtId,
        season: 'spring'
      });
      expect(validateGeneratedLot(pitcoLot), `Pitco ${pitcoLot.propertySeed} failed`).toEqual([]);
    }
  });
});

describe('Floaty Clutter Bin Physics World (v0.15.0)', () => {
  it('simulates ~63% floaty gravity, bounce, wall/bin collisions, grab/toss, and sleep without NaN', () => {
    expect(FLOATY_BIN_GRAVITY).toBeCloseTo(-6.2, 2);
    const lot = generatePropertyLot({ seed: 'PHX-8492', lotKind: 'residential', districtId: 'desert_southwest' });
    const world = new ClutterBinPhysicsWorld(lot.bins, {
      minX: lot.lotBounds.minX,
      maxX: lot.lotBounds.maxX,
      minZ: lot.lotBounds.minZ,
      maxZ: lot.lotBounds.maxZ
    });

    expect(world.bodies.length).toBeGreaterThanOrEqual(3);
    const first = world.bodies[0];
    const startX = first.x;
    const startZ = first.z;

    // 1. Player bump kicks the bin smoothly
    const bumpEvents = world.applyPlayerBump(first.x - 0.35, first.z, 2.5, 0.2, 0.36);
    expect(bumpEvents.length).toBeGreaterThan(0);
    expect(first.sleeping).toBe(false);

    // 2. Step 600 frames (~10s) and verify motion, bounce, zero NaN, and eventual settle/sleep
    let sawAirborne = false;
    for (let i = 0; i < 600; i++) {
      world.step(1 / 60, lot.staticColliders);
      for (const b of world.bodies) {
        expect(Number.isFinite(b.x)).toBe(true);
        expect(Number.isFinite(b.y)).toBe(true);
        expect(Number.isFinite(b.z)).toBe(true);
        expect(b.y).toBeGreaterThanOrEqual(b.halfH - 0.001);
        if (b.id === first.id && b.y > b.halfH + 0.04) sawAirborne = true;
      }
    }
    expect(sawAirborne).toBe(true);
    expect(Math.hypot(first.x - startX, first.z - startZ)).toBeGreaterThan(0.1);
    expect(first.sleeping).toBe(true);

    // 3. Mouse grab & flick toss momentum
    expect(world.grabBin(first.id)).toBe(true);
    world.updateGrabTarget(first.x + 0.3, 1.4, first.z + 0.2, 0.016, lot.staticColliders);
    world.releaseGrab({ x: 3.5, y: 2.0, z: 1.5 });
    expect(first.sleeping).toBe(false);
    expect(first.vy).toBeGreaterThan(1.0);
    for (let i = 0; i < 400; i++) {
      world.step(1 / 60, lot.staticColliders);
    }
    expect(first.y).toBeCloseTo(first.halfH, 3);
    expect(Number.isFinite(first.x) && Number.isFinite(first.z)).toBe(true);
  });

  it('generates deterministic Walk-In Cooler commercial restaurant & rooftop lots with spatial alignment and ladder invariants', () => {
    const a = generatePropertyLot({
      seed: 'PHX-9012',
      lotKind: 'commercial',
      isWalkinCommercial: true,
      condenserPlacement: 'rooftop',
      ladderType: 'van_extension_ladder',
      districtId: 'desert_southwest',
      season: 'summer'
    });
    const b = generatePropertyLot({
      seed: 'PHX-9012',
      lotKind: 'commercial',
      isWalkinCommercial: true,
      condenserPlacement: 'rooftop',
      ladderType: 'van_extension_ladder',
      districtId: 'desert_southwest',
      season: 'summer'
    });
    expect(a.walkinLayout).toBeDefined();
    expect(a.walkinLayout).toEqual(b.walkinLayout);
    expect(validateGeneratedLot(a)).toEqual([]);
    expect(a.walkinLayout!.condenserPlacement).toBe('rooftop');
    expect(a.walkinLayout!.ladderType).toBe('van_extension_ladder');
    expect(a.walkinLayout!.roofUnits.length).toBeGreaterThanOrEqual(3);
    expect(a.walkinLayout!.roofUnits.length).toBeLessThanOrEqual(5);
    const target = a.walkinLayout!.roofUnits.find((u) => u.isTarget)!;
    expect(target.brandName).toBe(a.walkinLayout!.targetBrandName);

    const topMount = generatePropertyLot({
      seed: 'ATL-3301',
      lotKind: 'commercial',
      isWalkinCommercial: true,
      condenserPlacement: 'top_mount',
      ladderType: 'fixed_roof_ladder',
      districtId: 'southeast_piedmont',
      season: 'spring'
    });
    expect(validateGeneratedLot(topMount)).toEqual([]);
    expect(topMount.walkinLayout!.condenserPlacement).toBe('top_mount');
    expect(topMount.walkinLayout!.ladderType).toBe('fixed_roof_ladder');
    expect(topMount.walkinLayout!.roofUnits.length).toBe(1);
    expect(topMount.walkinLayout!.roofUnits[0].y).toBe(2.5);

    // Regression: verify zero interior scatter, ladder/planter overlap, or bin/planter overlap across 20 seeds
    for (let i = 0; i < 20; i++) {
      const lot = generatePropertyLot({
        seed: `WIC-${1000 + i * 73}`,
        lotKind: 'commercial',
        isWalkinCommercial: true,
        districtId: i % 2 === 0 ? 'desert_southwest' : 'southeast_piedmont',
        season: 'summer'
      });
      expect(validateGeneratedLot(lot)).toEqual([]);
    }
  });
});
