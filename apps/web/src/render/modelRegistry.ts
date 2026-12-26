import * as THREE from 'three';
import {
  disposeGlbSubtree,
  extractNamedSockets,
  extractSingleMergedGeometryFromGlb,
  GlbAssetLoader,
  type LoadedGlbAsset,
  type LoadGlbOptions
} from './gltfLoader.js';

export const SHARED_MODEL_URLS = {
  eaton_c25_contactor: '/models/shared/eaton_c25_contactor.glb',
  dual_run_cap_45_5: '/models/shared/dual_run_cap_45_5.glb',
  nema3r_disconnect_60a: '/models/shared/nema3r_disconnect_60a.glb',
  loto_padlock: '/models/shared/loto_padlock.glb',
  atc_fuse_holder: '/models/shared/atc_fuse_holder.glb',
  hex_screw_5_16: '/models/shared/hex_screw_5_16.glb',
  spade_boot_250: '/models/shared/spade_boot_250.glb',
  wing_wire_nut: '/models/shared/wing_wire_nut.glb',
  ground_lug: '/models/shared/ground_lug.glb',
  copeland_scroll_comp: '/models/shared/copeland_scroll_comp.glb',
  service_valves_drier: '/models/shared/service_valves_drier.glb',
  carrier_24sca536_shell: '/models/appliances/carrier_24sca536_shell.glb',
  // Reusable 3D field tools & equipment rigs
  veto_tool_bag: '/models/tools/veto_tool_bag.glb',
  field_tablet: '/models/tools/field_tablet.glb',
  multimeter_clamp: '/models/tools/multimeter_clamp.glb',
  manifold_gauges: '/models/tools/manifold_gauges.glb',
  pad_service_rig: '/models/tools/pad_service_rig.glb',
  // Reusable service van & residential yard props
  service_van: '/models/props/service_van.glb',
  electric_meter_base: '/models/props/electric_meter_base.glb',
  outdoor_hose_spigot: '/models/props/outdoor_hose_spigot.glb',
  foundation_shrub: '/models/props/foundation_shrub.glb',
  // Pitco SG14 commercial gas fryer & modular commercial kitchen kit
  pitco_sg14_shell: '/models/pitco/pitco_sg14_shell.glb',
  pitco_sg14_parts: '/models/pitco/pitco_sg14_parts.glb',
  kitchen_floor_tile: '/models/kitchen/kitchen_floor_tile.glb',
  kitchen_wall_backsplash: '/models/kitchen/kitchen_wall_backsplash.glb',
  kitchen_hood_type1: '/models/kitchen/kitchen_hood_type1.glb',
  kitchen_gas_drop: '/models/kitchen/kitchen_gas_drop.glb',
  kitchen_prop_prep_table: '/models/kitchen/kitchen_prop_prep_table.glb',
  // Modular outdoor residential yard kit
  yard_house_wall: '/models/yard/yard_house_wall.glb',
  yard_fence_panel: '/models/yard/yard_fence_panel.glb',
  yard_ground_pad: '/models/yard/yard_ground_pad.glb',
  yard_shrub_cluster: '/models/yard/yard_shrub_cluster.glb',
  yard_house_accents: '/models/yard/yard_house_accents.glb'
} as const;

export type SharedModelId = keyof typeof SHARED_MODEL_URLS;

const REGISTERED_MODEL_URLS = new Set<string>(Object.values(SHARED_MODEL_URLS));

export interface GlbFallbackStats {
  glbFallbackCount: number;
  glbFallbackReasons: string[];
}

export const PITCO_SOCKETS = {
  terminals: {
    TP: 'SOCK_TERM_GAS_VALVE_TP',
    TH_TP: 'SOCK_TERM_GAS_VALVE_TH_TP',
    TH: 'SOCK_TERM_GAS_VALVE_TH',
    HL_1: 'SOCK_TERM_HI_LIMIT_HL_1',
    HL_2: 'SOCK_TERM_HI_LIMIT_HL_2',
    TSTAT_1: 'SOCK_TERM_TSTAT_TSTAT_1',
    TSTAT_2: 'SOCK_TERM_TSTAT_TSTAT_2',
    DRAIN_1: 'SOCK_TERM_DRAIN_DRAIN_1',
    DRAIN_2: 'SOCK_TERM_DRAIN_DRAIN_2'
  },
  parts: {
    GAS_VALVE: 'SOCK_PART_GAS_VALVE',
    THERMOPILE: 'SOCK_PART_THERMOPILE',
    HI_LIMIT: 'SOCK_PART_HI_LIMIT',
    OPERATING_TSTAT: 'SOCK_PART_OPERATING_TSTAT',
    PILOT_ORIFICE: 'SOCK_PART_PILOT_ORIFICE',
    DRAIN_SWITCH: 'SOCK_PART_DRAIN_SWITCH'
  }
} as const;

export const PITCO_ANIMATED_NODES = {
  FRYER_DOOR: 'FRYER_DOOR',
  OIL_SURFACE: 'OIL_SURFACE',
  DRAIN_HANDLE: 'DRAIN_HANDLE',
  GAS_KNOB: 'GAS_KNOB',
  TSTAT_DIAL: 'TSTAT_DIAL',
  HI_LIMIT_RESET_BTN: 'HI_LIMIT_RESET_BTN'
} as const;

export const YARD_ANCHORS = {
  WALL_DISC: 'SOCK_YARD_WALL_DISC',
  WALL_SCONCE: 'SOCK_YARD_WALL_SCONCE',
  PAD_CENTER: 'SOCK_YARD_PAD_CENTER',
  BAG_CLEARANCE: 'SOCK_YARD_BAG_CLEARANCE'
} as const;

/**
 * Clones a cached glTF scene subtree with independent geometry & material instances
 * so runtime FLIR/X-Ray/glow mutations never corrupt cached templates.
 */
function cloneSceneWithOwnResources(source: THREE.Group): THREE.Group {
  const cloned = source.clone(true);
  const matCache = new Map<THREE.Material, THREE.Material>();
  cloned.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
      obj.geometry = obj.geometry.clone();
      if (Array.isArray(obj.material)) {
        obj.material = obj.material.map((m) => {
          const hit = matCache.get(m);
          if (hit) return hit;
          const copy = m.clone();
          matCache.set(m, copy);
          return copy;
        });
      } else if (obj.material) {
        const hit = matCache.get(obj.material);
        if (hit) {
          obj.material = hit;
        } else {
          const copy = obj.material.clone();
          matCache.set(obj.material, copy);
          obj.material = copy;
        }
      }
    }
  });
  return cloned;
}

/**
 * Cached runtime registry for shared OEM Blender `.glb` assemblies and instanced hardware geometries.
 * Loads each `.glb` once, caches parsed templates across appliances, clones safely per consumer,
 * and disposes every cached GPU buffer and KTX2 worker cleanly on teardown or context loss.
 */
export class ModelRegistry {
  private readonly loader: GlbAssetLoader;
  private readonly templateCache = new Map<string, LoadedGlbAsset | null>();
  private readonly inflight = new Map<string, Promise<LoadedGlbAsset | null>>();
  private readonly instGeoCache = new Map<string, THREE.BufferGeometry | null>();
  private fallbackCount = 0;
  private readonly fallbackReasons: string[] = [];
  private readonly recordedFallbackKeys = new Set<string>();
  private disposed = false;

  constructor(renderer: THREE.WebGLRenderer, transcoderPath = '/basis/') {
    this.loader = new GlbAssetLoader(renderer, transcoderPath);
  }

  public getGlbLoader(): GlbAssetLoader {
    return this.loader;
  }

  public getFallbackStats(): GlbFallbackStats {
    return {
      glbFallbackCount: this.fallbackCount,
      glbFallbackReasons: [...this.fallbackReasons]
    };
  }

  private recordFallback(dedupeKey: string, reason: string): void {
    if (this.recordedFallbackKeys.has(dedupeKey)) return;
    this.recordedFallbackKeys.add(dedupeKey);
    this.fallbackCount += 1;
    this.fallbackReasons.push(reason);
  }

  private resolveUrl(idOrUrl: SharedModelId | string): string {
    return idOrUrl in SHARED_MODEL_URLS
      ? SHARED_MODEL_URLS[idOrUrl as SharedModelId]
      : idOrUrl;
  }

  private async fetchTemplate(url: string, label: string): Promise<LoadedGlbAsset | null> {
    if (this.disposed) return null;
    if (this.templateCache.has(url)) {
      return this.templateCache.get(url) ?? null;
    }
    const existing = this.inflight.get(url);
    if (existing) return existing;

    const promise = this.loader.loadPartOrApplianceGlb(url).then((asset) => {
      this.inflight.delete(url);
      if (this.disposed) {
        asset?.dispose();
        return null;
      }
      if (!asset && REGISTERED_MODEL_URLS.has(url)) {
        this.recordFallback(`fetch:${url}`, `GLB fetch/parse failed: ${label} (${url})`);
      }
      this.templateCache.set(url, asset);
      return asset;
    });
    this.inflight.set(url, promise);
    return promise;
  }

  /**
   * Loads (or retrieves from cache) a shared OEM `.glb` and returns an isolated clone
   * with all `SOCK_*` empties bound into the caller's anchor maps.
   */
  public async getSharedGlb(
    idOrUrl: SharedModelId | string,
    options: LoadGlbOptions = {}
  ): Promise<LoadedGlbAsset | null> {
    const url = this.resolveUrl(idOrUrl);
    const template = await this.fetchTemplate(url, String(idOrUrl));
    if (!template || this.disposed) return null;

    const scene = cloneSceneWithOwnResources(template.scene);
    scene.updateMatrixWorld(true);
    const { sockets, terminalSockets } = extractNamedSockets(
      scene,
      options.socketAnchors,
      options.terminalAnchors,
      options.applianceDef
    );

    if (options.requiredSockets && options.requiredSockets.length > 0) {
      const missing = options.requiredSockets.filter((req) => !sockets.has(req));
      if (missing.length > 0) {
        if (REGISTERED_MODEL_URLS.has(url)) {
          this.recordFallback(
            `sockets:${url}:${missing.join(',')}`,
            `GLB missing required socket(s) [${missing.join(', ')}]: ${String(idOrUrl)} (${url})`
          );
        }
        disposeGlbSubtree(scene);
        return null;
      }
    }

    return {
      url,
      scene,
      animations: template.animations,
      sockets,
      terminalSockets,
      dispose: () => disposeGlbSubtree(scene)
    };
  }

  /**
   * Loads (or retrieves from cache) a merged vertex-colored `BufferGeometry` clone
   * for tiny instanced hardware assets (`hex_screw_5_16`, `spade_boot_250`, `wing_wire_nut`, `ground_lug`).
   */
  public async getInstancedGeometry(
    idOrUrl: SharedModelId | string,
    forceWhiteForTint = false
  ): Promise<THREE.BufferGeometry | null> {
    const url = this.resolveUrl(idOrUrl);
    const cacheKey = `${url}|${forceWhiteForTint ? 'tint' : 'vc'}`;
    if (this.instGeoCache.has(cacheKey)) {
      const cached = this.instGeoCache.get(cacheKey);
      return cached ? cached.clone() : null;
    }

    const template = await this.fetchTemplate(url, String(idOrUrl));
    if (!template || this.disposed) return null;

    const merged = extractSingleMergedGeometryFromGlb(template.scene, forceWhiteForTint);
    this.instGeoCache.set(cacheKey, merged);
    return merged ? merged.clone() : null;
  }

  public getCachedCount(): number {
    let loaded = 0;
    for (const v of this.templateCache.values()) {
      if (v) loaded++;
    }
    return loaded;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const asset of this.templateCache.values()) {
      asset?.dispose();
    }
    this.templateCache.clear();
    this.inflight.clear();
    for (const geo of this.instGeoCache.values()) {
      geo?.dispose();
    }
    this.instGeoCache.clear();
    this.loader.dispose();
  }
}
