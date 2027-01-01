import { describe, expect, it } from 'vitest';
import {
  getModularProp,
  getModularPropsByCategory,
  getModularPropsForZoneAndBiome,
  MODULAR_PROP_BY_ID,
  MODULAR_PROP_REGISTRY
} from '../src/propRegistry.js';

describe('Modular Prop & Kit Registry (v0.15.0 Pass 1)', () => {
  it('registers all 16 unique modular GLB assets with valid dimensions, paths, and budgets', () => {
    expect(MODULAR_PROP_REGISTRY).toHaveLength(16);

    const ids = new Set(MODULAR_PROP_REGISTRY.map((p) => p.id));
    expect(ids.size).toBe(16);

    for (const prop of MODULAR_PROP_REGISTRY) {
      expect(MODULAR_PROP_BY_ID[prop.id]).toBe(prop);
      expect(prop.glbPath).toBe(`/models/modular/${prop.id}.glb`);
      expect(prop.footprint.width).toBeGreaterThan(0);
      expect(prop.footprint.depth).toBeGreaterThan(0);
      expect(prop.footprint.height).toBeGreaterThan(0);
      expect(prop.allowedZones.length).toBeGreaterThan(0);
      expect(prop.biomeTags.length).toBeGreaterThan(0);
      expect(prop.physics.massKg).toBeGreaterThanOrEqual(0);
      expect(prop.physics.restitution).toBeGreaterThanOrEqual(0);
      expect(prop.physics.restitution).toBeLessThanOrEqual(1);

      const maxTris = prop.category === 'vehicle' ? 2500 : 800;
      expect(prop.tris).toBeGreaterThan(0);
      expect(prop.tris).toBeLessThan(maxTris);
    }
  });

  it('enforces hinge pivots, tintable tree canopy, and dynamic clutter bin physics', () => {
    expect(getModularProp('yard_gate').pivot).toBe('hinge_x0');
    expect(getModularProp('yard_gate').physics.bodyType).toBe('kinematic_hinge');
    expect(getModularProp('yard_gate').interactiveNodes).toContain('SOCK_GATE_LATCH');

    expect(getModularProp('commercial_door_keypad').pivot).toBe('hinge_x0');
    expect(getModularProp('commercial_door_keypad').interactiveNodes).toContain('DOOR_LEAF');
    expect(getModularProp('commercial_door_keypad').interactiveNodes).toContain('KEYPAD_BOX');

    expect(getModularProp('tree_canopy').tintableMaterial).toBe('Mat_TreeCanopy');

    for (const binId of ['clutter_bin_a', 'clutter_bin_b'] as const) {
      const bin = getModularProp(binId);
      expect(bin.physics.bodyType).toBe('dynamic');
      expect(bin.physics.massKg).toBeGreaterThan(0);
    }

    expect(getModularProp('service_van').category).toBe('vehicle');
    expect(getModularProp('service_van').allowedZones).toContain('driveway');
  });

  it('filters modular props cleanly by category, zone, and biome', () => {
    expect(getModularPropsByCategory('foliage').map((p) => p.id)).toEqual([
      'fern_a',
      'fern_b',
      'fern_c',
      'shrub_desert',
      'shrub_lush',
      'tree_canopy'
    ]);

    const desertGardenIds = getModularPropsForZoneAndBiome('garden', 'desert').map((p) => p.id);
    expect(desertGardenIds).toContain('shrub_desert');
    expect(desertGardenIds).not.toContain('shrub_lush');
    expect(desertGardenIds).not.toContain('fern_a');
    expect(desertGardenIds).toContain('stepping_stone_a');
    expect(desertGardenIds).toContain('boulder_small');

    const marineGardenIds = getModularPropsForZoneAndBiome('garden', 'marine').map((p) => p.id);
    expect(marineGardenIds).toContain('fern_a');
    expect(marineGardenIds).toContain('shrub_lush');
    expect(marineGardenIds).not.toContain('shrub_desert');
  });
});
