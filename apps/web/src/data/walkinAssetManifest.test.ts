import { describe, expect, it } from 'vitest';
import {
  getWalkinAsset,
  getWalkinAssetsByCategory,
  WALKIN_ASSET_BY_ID,
  WALKIN_LAYOUT_CLEARANCES,
  WALKIN_ROOFTOP_ASSETS
} from './walkinAssetManifest.js';

describe('Walk-In Cooler & Rooftop Kit Asset Manifest (v0.16.0 Pass 1)', () => {
  it('registers all 20 unique GLB assets with valid paths, positive footprints, and strict tri ceilings', () => {
    expect(WALKIN_ROOFTOP_ASSETS).toHaveLength(20);
    const ids = new Set(WALKIN_ROOFTOP_ASSETS.map((a) => a.id));
    expect(ids.size).toBe(20);

    for (const asset of WALKIN_ROOFTOP_ASSETS) {
      expect(WALKIN_ASSET_BY_ID[asset.id]).toBe(asset);
      expect(asset.glbPath.startsWith('/models/walkin/') || asset.glbPath.startsWith('/models/rooftop/')).toBe(true);
      expect(asset.glbPath.endsWith(`/${asset.id}.glb`)).toBe(true);
      expect(asset.footprint.width).toBeGreaterThan(0);
      expect(asset.footprint.depth).toBeGreaterThan(0);
      expect(asset.footprint.height).toBeGreaterThan(0);
      expect(asset.tris).toBeGreaterThan(0);
      expect(asset.tris).toBeLessThan(asset.maxTris);
      expect(asset.interactiveNodes.length).toBeGreaterThan(0);

      for (const [sockName, coords] of Object.entries(asset.sockets)) {
        expect(sockName.startsWith('SOCK_')).toBe(true);
        expect(coords).toHaveLength(3);
        for (const v of coords) {
          expect(Number.isFinite(v)).toBe(true);
        }
      }
    }
  });

  it('locks hero pivots, material hooks, and clearance envelopes for Pass 2/3 integration', () => {
    const box = getWalkinAsset('walkin_box');
    expect(box.maxTris).toBe(2500);
    expect(box.interactiveNodes).toContain('WALKIN_DOOR');
    expect(box.interactiveNodes).toContain('SAFETY_RELEASE_ROD');
    expect(box.interactiveNodes).toContain('STRIP_CURTAIN');
    expect(box.materialHooks).toContain('Mat_VinylCurtain');

    const evap = getWalkinAsset('walkin_evap');
    expect(evap.maxTris).toBe(2000);
    expect(evap.interactiveNodes).toContain('EVAP_FROST_ICE');
    expect(evap.materialHooks).toContain('Mat_Brand_Badge');
    expect(evap.materialHooks).toContain('Mat_FrostIce');

    const cond = getWalkinAsset('walkin_condenser');
    expect(cond.maxTris).toBe(2400);
    expect(cond.materialHooks).toEqual(
      expect.arrayContaining(['Mat_CondCoil', 'Mat_SightGlass', 'Mat_Brand_Badge', 'Mat_Unit_IdTag'])
    );
    expect(cond.sockets.SOCK_PORT_SUC_SAE14).toBeDefined();
    expect(cond.sockets.SOCK_PORT_LIQ_SAE14).toBeDefined();

    for (const part of [
      ...getWalkinAssetsByCategory('indoor_part'),
      ...getWalkinAssetsByCategory('outdoor_part')
    ]) {
      expect(part.maxTris).toBe(600);
      expect(part.tris).toBeLessThan(600);
    }

    expect(getWalkinAsset('defrost_timer').pivot).toBe('hinge_x0');
    expect(getWalkinAsset('roof_curb_exhaust').instanced).toBe(true);
    expect(getWalkinAssetsByCategory('rooftop_decoy')).toHaveLength(3);
    expect(WALKIN_LAYOUT_CLEARANCES.commercialRoofHeightM).toBeCloseTo(4.2, 2);
    expect(getWalkinAsset('ext_ladder_deployed').footprint.height).toBeGreaterThanOrEqual(4.2);
  });
});
