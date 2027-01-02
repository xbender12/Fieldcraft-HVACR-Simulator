import * as THREE from 'three';
import {
  ApplianceKind,
  CameraPresetKey,
  KitchenLayoutPreset,
  ScenarioEnvironmentConfig,
  SimSnapshot,
  YardLayoutPreset
} from '@hvac/schema';
import { getAppliancePlugin } from '@hvac/catalog';
import { CarrierSplitAcRig } from './carrierSplitAc.js';
import { PitcoSg14Rig } from './pitcoSg14.js';
import { WalkInCoolerRig } from './walkinCooler.js';
import {
  KITCHEN_LAYOUT_SPECS,
  KitchenLayout
} from '../environments/kitchenLayout.js';
import {
  syncServiceVanForPreset,
  YARD_LAYOUT_SPECS,
  YardLayout
} from '../environments/yardLayout.js';
import { MicroMapSet, ResolvedGraphicsConfig } from '../graphicsPresets.js';

export interface MeterMountPose {
  position: [number, number, number];
  rotationY: number;
}

export interface WalkSpawnPose {
  position: [number, number, number];
  yaw: number;
  pitch: number;
}

export interface RenderApplianceAdapter {
  readonly kind: ApplianceKind;
  readonly supportsManifold: boolean;
  getCameraPresets: () => Partial<Record<CameraPresetKey, [number, number, number, number, number, number]>>;
  getMeterMountPose: () => MeterMountPose;
  getWalkSpawnPose: () => WalkSpawnPose | null;
  getDefaultBgHex: () => number;
  setVisible: (visible: boolean) => void;
  getInteractiveMeshes: () => THREE.Object3D[];
  getOccluderMeshes: () => THREE.Object3D[];
  getTerminalAnchors: () => Map<string, THREE.Object3D>;
  getWalkBounds: () => { x: [number, number]; z: [number, number] } | null;
  applyEnvironment: (env: ScenarioEnvironmentConfig) => boolean;
  applyGraphicsTier: (config: ResolvedGraphicsConfig, microMaps: MicroMapSet) => void;
  updateFromSnapshot: (
    dt: number,
    elapsedSec: number,
    snap: SimSnapshot,
    visualOptions: { xray: boolean; flir: boolean; colorblind: boolean },
    cameraPos: THREE.Vector3,
    lodScale: number
  ) => void;
  getBeaconWorldPos: (key: string, out: THREE.Vector3) => boolean;
  resetForNewTicket: () => void;
  dispose: (protectedTextures?: Set<THREE.Texture>) => void;
}

/**
 * Render-tuned Pitco SG14 camera presets aligned to the right-mounted 3D meter (`0.265, 0.56, 0.04`),
 * grounded Tool Bag ring (`-0.58, 0, 0.72`), and close-up front control bay door framing.
 */
const PITCO_RENDER_CAMERA_PRESETS: Partial<Record<CameraPresetKey, [number, number, number, number, number, number]>> = {
  ...getAppliancePlugin('pitco_sg14').cameraPresets,
  exterior: [0.65, 1.38, 1.85, 0.0, 0.62, -0.32],
  bag: [-0.02, 0.64, 1.66, -0.37, 0.10, 0.76],
  vat: [0.36, 1.38, 0.34, 0.0, 0.78, -0.36],
  control_bay: [0.06, 0.56, 0.68, 0.0, 0.46, -0.18],
  gas_valve: [-0.06, 0.44, 0.24, -0.015, 0.41, -0.18],
  burners: [0.10, 0.38, 0.34, 0.01, 0.34, -0.28],
  meter: [0.38, 0.62, 0.56, 0.265, 0.56, 0.04]
};

export function createCarrierRenderAdapter(
  rig: CarrierSplitAcRig,
  yardLayout: YardLayout
): RenderApplianceAdapter {
  const plugin = getAppliancePlugin('carrier_24sca536');
  return {
    kind: 'carrier_24sca536',
    supportsManifold: plugin.supportsManifold,
    getCameraPresets: () => plugin.cameraPresets,
    getMeterMountPose: () => ({
      position: [0.016, 0.345, 0.422],
      rotationY: 0.14
    }),
    getWalkSpawnPose: () => null,
    getDefaultBgHex: () => 0xcde2f3,
    setVisible(visible: boolean) {
      rig.root.visible = visible;
      yardLayout.root.visible = visible;
    },
    getInteractiveMeshes: () => [...rig.interactiveMeshes],
    getOccluderMeshes: () => [...rig.occluderMeshes, ...yardLayout.occluderMeshes],
    getTerminalAnchors: () => rig.terminalAnchors,
    getWalkBounds: () => yardLayout.getWalkBounds(),
    applyEnvironment(env: ScenarioEnvironmentConfig): boolean {
      const validYard: YardLayoutPreset =
        env.layoutPreset in YARD_LAYOUT_SPECS
          ? (env.layoutPreset as YardLayoutPreset)
          : 'open_patio';
      const layoutChanged = yardLayout.applyLayoutPreset(validYard, env.season, env.timeOfDay);
      if (yardLayout.hasGlbsLoaded()) {
        syncServiceVanForPreset(rig.root, validYard);
      }
      return layoutChanged;
    },
    applyGraphicsTier(config: ResolvedGraphicsConfig, microMaps: MicroMapSet) {
      rig.applyGraphicsTier(config, microMaps);
      yardLayout.applyGraphicsTier(config, microMaps);
    },
    updateFromSnapshot(dt, elapsedSec, snap, visualOptions, cameraPos, lodScale) {
      rig.updateFromSnapshot(dt, elapsedSec, snap, visualOptions, cameraPos, lodScale);
    },
    getBeaconWorldPos(key: string, out: THREE.Vector3): boolean {
      if (key === 'cabinet_right_louver') {
        out.set(0.395, 0.42, 0.02);
        return true;
      }
      return rig.getBeaconWorldPos(key, out);
    },
    resetForNewTicket() {
      rig.resetWorkspaceVisuals();
    },
    dispose(protectedTextures?: Set<THREE.Texture>) {
      rig.dispose(protectedTextures);
      yardLayout.dispose(protectedTextures);
    }
  };
}

export function createPitcoRenderAdapter(
  pitcoRig: PitcoSg14Rig,
  kitchenLayout: KitchenLayout
): RenderApplianceAdapter {
  const plugin = getAppliancePlugin('pitco_sg14');
  return {
    kind: 'pitco_sg14',
    supportsManifold: plugin.supportsManifold,
    getCameraPresets: () => PITCO_RENDER_CAMERA_PRESETS,
    getMeterMountPose: () => ({
      position: [0.265, 0.56, 0.04],
      rotationY: 0.22
    }),
    getWalkSpawnPose: () => ({
      position: [0.65, 1.62, 1.85],
      yaw: 0.34,
      pitch: -0.32
    }),
    getDefaultBgHex: () => 0x28303b,
    setVisible(visible: boolean) {
      pitcoRig.root.visible = visible;
      kitchenLayout.root.visible = visible;
    },
    getInteractiveMeshes: () => [...pitcoRig.interactiveMeshes, ...kitchenLayout.interactiveMeshes],
    getOccluderMeshes: () => [...pitcoRig.occluderMeshes, ...kitchenLayout.occluderMeshes],
    getTerminalAnchors: () => pitcoRig.terminalAnchors,
    getWalkBounds: () => kitchenLayout.getWalkBounds(),
    applyEnvironment(env: ScenarioEnvironmentConfig): boolean {
      const validKitchen: KitchenLayoutPreset =
        env.layoutPreset in KITCHEN_LAYOUT_SPECS
          ? (env.layoutPreset as KitchenLayoutPreset)
          : 'wide_chain_cookline';
      return kitchenLayout.applyLayoutPreset(validKitchen, env.season, env.timeOfDay);
    },
    applyGraphicsTier(config: ResolvedGraphicsConfig, microMaps: MicroMapSet) {
      pitcoRig.applyGraphicsTier(config, microMaps);
      kitchenLayout.applyGraphicsTier(config, microMaps);
    },
    updateFromSnapshot(dt, elapsedSec, snap, visualOptions) {
      kitchenLayout.updateFromSnapshot(dt, elapsedSec, snap);
      pitcoRig.updateFromSnapshot(dt, elapsedSec, snap, visualOptions);
    },
    getBeaconWorldPos(key: string, out: THREE.Vector3): boolean {
      return pitcoRig.getBeaconWorldPos(key, out);
    },
    resetForNewTicket() {
      pitcoRig.resetWorkspaceVisuals();
    },
    dispose(protectedTextures?: Set<THREE.Texture>) {
      pitcoRig.dispose(protectedTextures);
      kitchenLayout.dispose(protectedTextures);
    }
  };
}

const WALKIN_BASE_COND_ORIGIN = { x: 0.0, y: 2.5, z: -0.25 };

export function createWalkInRenderAdapter(walkinRig: WalkInCoolerRig): RenderApplianceAdapter {
  const plugin = getAppliancePlugin('walkin_cooler');
  const getCondOffset = () => {
    const cur = walkinRig.getCondenserWorldOrigin();
    return {
      x: cur.x - WALKIN_BASE_COND_ORIGIN.x,
      y: cur.y - WALKIN_BASE_COND_ORIGIN.y,
      z: cur.z - WALKIN_BASE_COND_ORIGIN.z
    };
  };
  return {
    kind: 'walkin_cooler',
    supportsManifold: plugin.supportsManifold,
    getCameraPresets: () => {
      const o = getCondOffset();
      const c = walkinRig.getCondenserWorldOrigin();
      return {
        ...plugin.cameraPresets,
        exterior: [1.6, 1.95, 3.6, -0.15, 1.35, 0.2],
        controls: [1.15, 1.65, 2.55, 0.55, 1.56, 1.15],
        compressor: [c.x + 1.55, c.y + 1.25, c.z + 1.85, c.x, c.y + 0.35, c.z],
        electrical: [0.95 + o.x, 3.25 + o.y, 1.45 + o.z, 0.36 + o.x, 2.95 + o.y, 0.08 + o.z],
        gauges: [1.65 + o.x, 3.05 + o.y, 0.72 + o.z, 0.45 + o.x, 2.68 + o.y, -0.05 + o.z],
        bag: [-0.85, 1.15, 2.95, -1.35, 0.25, 1.55],
        meter: [0.95 + o.x, 3.15 + o.y, 1.15 + o.z, 0.55 + o.x, 2.92 + o.y, 0.14 + o.z]
      };
    },
    getMeterMountPose: () => {
      const o = getCondOffset();
      return {
        position: [0.58 + o.x, 2.92 + o.y, 0.18 + o.z],
        rotationY: 0.28
      };
    },
    getWalkSpawnPose: () => ({
      position: [2.8, 1.62, 4.2],
      yaw: 0.58,
      pitch: -0.14
    }),
    getDefaultBgHex: () => 0xcde2f3,
    setVisible(visible: boolean) {
      walkinRig.root.visible = visible;
    },
    getInteractiveMeshes: () => [...walkinRig.interactiveMeshes],
    getOccluderMeshes: () => [...walkinRig.occluderMeshes],
    getTerminalAnchors: () => walkinRig.terminalAnchors,
    getWalkBounds: () => ({ x: [-4.5, 4.5], z: [-3.5, 5.5] }),
    applyEnvironment() {
      return false;
    },
    applyGraphicsTier(config: ResolvedGraphicsConfig, microMaps: MicroMapSet) {
      walkinRig.applyGraphicsTier(config, microMaps);
    },
    updateFromSnapshot(dt, elapsedSec, snap, visualOptions, cameraPos, lodScale) {
      walkinRig.updateFromSnapshot(dt, elapsedSec, snap, visualOptions, cameraPos, lodScale);
    },
    getBeaconWorldPos(key: string, out: THREE.Vector3): boolean {
      return walkinRig.getBeaconWorldPos(key, out);
    },
    resetForNewTicket() {
      walkinRig.resetWorkspaceVisuals();
    },
    dispose(protectedTextures?: Set<THREE.Texture>) {
      walkinRig.dispose(protectedTextures);
    }
  };
}
