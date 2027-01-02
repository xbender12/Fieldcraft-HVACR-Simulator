import { describe, expect, it } from 'vitest';
import { resolveYardBiomePalette } from './atmosphereController.js';
import { APP_VERSION, PATCH_NOTES } from '../../data/patchNotes.js';

describe('v0.14.0 Pass 2 — 3D Yard Biomes & Milestone Patch Notes', () => {
  it('produces distinct biome palettes across Desert Southwest, Humid Gulf, Rockies/NE Winter, and Pacific Marine', () => {
    const desert = resolveYardBiomePalette('desert_southwest', 'summer', 'clear', 'midday');
    const gulf = resolveYardBiomePalette('humid_gulf_south', 'summer', 'clear', 'midday');
    const rockiesWinter = resolveYardBiomePalette('high_altitude_rockies', 'winter', 'snow', 'midday');
    const neFall = resolveYardBiomePalette('cold_northeast_midwest', 'fall', 'clear', 'midday');
    const pacificRain = resolveYardBiomePalette('pacific_marine', 'spring', 'rain', 'midday');
    const desertDust = resolveYardBiomePalette('desert_southwest', 'summer', 'dust_haze', 'midday');

    expect(desert.groundColorHex).not.toBe(gulf.groundColorHex);
    expect(desert.groundColorHex).toBe(0xc2a278); // warm tan gravel/xeriscape
    expect(desert.showSnowPatches).toBe(false);

    expect(gulf.groundColorHex).toBe(0x3f7531); // lush deep Gulf grass
    expect(rockiesWinter.showSnowPatches).toBe(true);
    expect(neFall.foliageTintHex).toBe(0xffa654); // crisp amber/rust fall foliage
    expect(neFall.showSnowPatches).toBe(false);

    expect(pacificRain.groundRoughness).toBeLessThan(0.5); // damp wet sheen
    expect(pacificRain.staticRoughness).toBeLessThan(0.45);
    expect(desertDust.useExpFog).toBe(true);
    expect(desertDust.expFogDensity).toBeGreaterThan(0.03);
  });

  it('consolidates player-facing Patch Notes cleanly under milestone cards', () => {
    expect(APP_VERSION).toBe('0.16.0');
    expect(PATCH_NOTES[0].version).toBe('0.16.0');
    expect(PATCH_NOTES.some((p) => p.version === '0.15.0')).toBe(true);
    expect(PATCH_NOTES.some((p) => p.version === '0.14.0')).toBe(true);
    expect(PATCH_NOTES.length).toBeLessThanOrEqual(13);
    expect(PATCH_NOTES.length).toBeGreaterThanOrEqual(8);
  });
});
