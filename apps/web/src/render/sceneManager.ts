import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  ApplianceKind,
  CameraPresetKey,
  getApplianceKind,
  KitchenLayoutPreset,
  ScenarioEnvironmentConfig,
  SimSnapshot,
  SwappablePartKey
} from '@hvac/schema';
import { getAppliancePlugin } from '@hvac/catalog';
import { CarrierSplitAcRig } from './appliances/carrierSplitAc.js';
import type { SwapColliderOptions } from './appliances/partSwapController.js';
import { PitcoSg14Rig } from './appliances/pitcoSg14.js';
import { WalkInCoolerRig } from './appliances/walkinCooler.js';
import {
  createCarrierRenderAdapter,
  createPitcoRenderAdapter,
  createWalkInRenderAdapter,
  type RenderApplianceAdapter
} from './appliances/applianceRegistry.js';
import {
  KITCHEN_LAYOUT_SPECS,
  KitchenLayout,
  validateKitchenLayoutClearance
} from './environments/kitchenLayout.js';
import {
  stripLegacyCarrierBackdrop,
  syncServiceVanForPreset,
  validateLayoutClearance,
  YARD_LAYOUT_SPECS,
  YardLayout
} from './environments/yardLayout.js';
import { AtmosphereController } from './environments/atmosphereController.js';
import { OutdoorWeatherParticles } from './environments/weatherParticles.js';
import { ProceduralLotRenderer } from './environments/proceduralLotRenderer.js';
import {
  generatePropertyLot,
  type GeneratedPropertyLot
} from '@hvac/sim-career';
import { resolveYardBiomePalette } from './environments/atmosphereController.js';
import { disposeObjectSubtree } from './disposal.js';
import { ToolBagActor } from './toolBagActor.js';
import { MenuEnvironment } from './menuEnvironment.js';
import { MeterActor } from './meterActor.js';
import { ManifoldActor } from './manifoldActor.js';
import { TutorialBeacon } from './tutorialBeacon.js';
import { PartHighlightOverlay } from './partHighlightOverlay.js';
import { generateJobsiteVariation, type JobsiteVariation } from '@hvac/sim-career';
import { ModelRegistry } from './modelRegistry.js';
import { applyVariationToSceneLighting } from './jobsiteVariation.js';
import { ControlMode, FpsController } from './fpsController.js';
import { GraphicsQuality, LodMode } from '../storage/careerDb.js';
import { detectHardwareProfile, HardwareProfile } from './hardwareProfile.js';
import {
  LightingAndMaterialRig,
  ResolvedGraphicsConfig,
  ResolvedPresetName,
  resolveGraphicsConfig
} from './graphicsPresets.js';

export type SceneMode = 'menu' | 'play';

export interface AimTargetInfo {
  label: string;
  kind: string;
  zone: CameraPresetKey | 'service_van' | null;
}

export interface ControlStateInfo {
  mode: ControlMode;
  crouched: boolean;
  pointerLocked: boolean;
  aimTarget: AimTargetInfo | null;
}

export interface HighlightProjectionState {
  active: boolean;
  kind: 'none' | 'macro' | 'micro';
  targetId: string | null;
  label: string | null;
  anchorMode?: 'above' | 'beside';
  onScreen: boolean;
  screenX: number;
  screenY: number;
  offScreenPreset: CameraPresetKey | null;
}

export interface HighlightTargetSpec {
  kind: 'none' | 'macro' | 'micro';
  targetId: string | null;
  targetIds?: string[];
  label: string | null;
  style?: 'default' | 'red' | 'black' | 'hasp';
  camPreset?: CameraPresetKey | null;
}

export interface HoverTargetInfo {
  label: string;
  kind: string;
  nodeId?: string;
  wireId?: string;
  partId?: string;
  x: number;
  y: number;
}

export interface SceneCallbacks {
  onHoverObject: (info: HoverTargetInfo | null) => void;
  onClickObject: (data: Record<string, unknown>, shiftKey: boolean, button: number) => void;
  onControlModeChange?: (state: ControlStateInfo) => void;
  onFootstep?: (surface: 'grass' | 'concrete', crouched: boolean) => void;
  onOpenVanParts?: () => void;
  onHighlightProjection?: (state: HighlightProjectionState) => void;
  onPartSwapInstall?: (part: SwappablePartKey) => void;
  onPartSwapSelectChange?: (part: SwappablePartKey | null) => void;
  onPartSwapCue?: (cue: 'snap' | 'drop' | 'blocked', part: SwappablePartKey) => void;
  onWireDropLand?: (wireId: string, targetNodeId: string) => void;
  onOpenKeypad?: (accessCode: string) => void;
  onGateToggle?: (open: boolean) => void;
  onBinClatter?: (speed: number) => void;
  onArrivalReached?: () => void;
  onLotChanged?: (lot: GeneratedPropertyLot | null) => void;
}

export interface DebugStats {
  sceneMode: SceneMode;
  controlMode: ControlMode;
  crouched: boolean;
  pointerLocked: boolean;
  playerPos: [number, number, number];
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  glbFallbackCount: number;
  activeAmbientLoops: number;
  fps: number;
  hardwareTier: string;
  gpuLabel: string;
  graphicsQuality: GraphicsQuality;
  resolvedPreset: ResolvedPresetName;
  cameraTarget: [number, number, number];
  lodMode: LodMode;
  effectiveLodScale: number;
  contextLost: boolean;
}

/**
 * Vanilla Three.js 0.187.0 WebGL 2 Scene Manager:
 * - Zero deprecated THREE.Clock (uses performance.now() clamped dt <= 0.05)
 * - Dynamic DPR scaling (1.0-1.5 mobile, <= 2 desktop)
 * - document.hidden pause + webglcontextlost watchdog auto-rebuild (max 3)
 * - Explicit recursive GPU disposal
 * - window.__SIM_DEBUG__ QA harness
 */
export class SceneManager {
  private container: HTMLElement;
  private renderer!: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private jobsiteGroup = new THREE.Group();
  private menuEnv: MenuEnvironment;
  private lightingRig = new LightingAndMaterialRig();
  private modelRegistry: ModelRegistry | null = null;
  private currentVariation: JobsiteVariation = generateJobsiteVariation('OB-01', { isOnboarding: true });
  private resolvedConfig: ResolvedGraphicsConfig | null = null;
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private rig: CarrierSplitAcRig | null = null;
  private pitcoRig: PitcoSg14Rig | null = null;
  private walkinRig: WalkInCoolerRig | null = null;
  private kitchenLayout: KitchenLayout | null = null;
  private yardLayout: YardLayout | null = null;
  private applianceAdapters = new Map<ApplianceKind, RenderApplianceAdapter>();
  private audioTelemetryGetter: (() => number) | null = null;
  private atmosphereCtrl = new AtmosphereController();
  private weatherParticles: OutdoorWeatherParticles | null = null;
  private proceduralLot: ProceduralLotRenderer | null = null;
  private arrivalReached = true;
  private lastBinClatterMs = 0;
  private grabDistance = 1.65;
  private lastSpawnedLotKey = '';
  private hasExplicitEnvironment = false;
  private lastEnvKey = '';
  private lastShadowEnvKey = '';
  private activeApplianceKind: ApplianceKind = 'carrier_24sca536';
  private bagActor: ToolBagActor | null = null;
  private meterActor: MeterActor | null = null;
  private manifoldActor: ManifoldActor | null = null;
  private beacon: TutorialBeacon | null = null;
  private partOverlay: PartHighlightOverlay | null = null;
  private raycastTargets: THREE.Object3D[] = [];
  private occluderMeshes: THREE.Object3D[] = [];
  private raycastPool: THREE.Object3D[] = [];
  private beaconTargetKey: string | null = null;
  private highlightSpec: HighlightTargetSpec = { kind: 'none', targetId: null, label: null, style: 'default', camPreset: null };
  private highlightColorHex = '#00E5FF';
  private highlightBrightness = 1.0;
  private readonly beaconVec = new THREE.Vector3();
  private readonly overlayMat = new THREE.Matrix4();
  private readonly batchOverlayMats = Array.from({ length: 16 }, () => new THREE.Matrix4());
  private readonly projVec = new THREE.Vector3();
  private lastProjEmitKey = '';
  private lastProjX = -999;
  private lastProjY = -999;
  private lastHighlightOnScreen = false;
  private lastOffScreenPreset: CameraPresetKey | null = null;
  private graphicsQuality: GraphicsQuality = 'auto';
  private hardwareProfile!: HardwareProfile;
  private lodMode: LodMode = 'auto';
  private lodDistanceScale = 1.0;
  private mouseSensitivity = 1.0;
  private adaptiveDprDropped = false;
  private lowFpsAccumSec = 0;
  private aimAccumSec = 0;
  private fpsCtrl = new FpsController();
  private controlMode: ControlMode = 'work';
  private activeWorkZone: CameraPresetKey | null = 'exterior';
  private pointerLocked = false;
  private uiOverlayInteracting = false;
  private movementInputEnabled = true;
  private isDraggingLook = false;
  private dragLastPos = { x: 0, y: 0 };
  private ignoreWorldClickUntil = 0;
  private walkLockConsumedClick = false;
  private readonly workPanKeys = { up: false, down: false, left: false, right: false };
  private readonly preClickCamPos = new THREE.Vector3();
  private readonly preClickTarget = new THREE.Vector3();
  private hasPreClickSnapshot = false;
  private readonly _panRight = new THREE.Vector3();
  private readonly _panUp = new THREE.Vector3();
  private readonly _panFwd = new THREE.Vector3();
  private readonly _panDelta = new THREE.Vector3();
  private readonly _prevTarget = new THREE.Vector3();
  private readonly _fwdScratch = new THREE.Vector3();
  private currentAim: AimTargetInfo | null = null;
  private lastAimKey = '';
  private callbacks: SceneCallbacks;
  private resizeObserver: ResizeObserver | null = null;
  private resizeRafId: number | null = null;
  private toolDeploy = {
    meter: false,
    manifold: false,
    meterId: 'meter_klein_mm325',
    manifoldId: 'manifold_yj_42004'
  };

  private lastHoveredWireId: string | null = null;
  private menuBg = new THREE.Color(0x070b16);
  private menuFog = new THREE.Fog(0x070b16, 3.0, 9.5);
  private jobsiteBg = new THREE.Color(0xcde2f3);
  private jobsiteFog = new THREE.Fog(0xcde2f3, 14, 48);
  private jobsiteFogExp2 = new THREE.FogExp2(0xd6a77a, 0.046);

  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private rafId: number | null = null;
  private lastPerfMs = performance.now();
  private elapsedSec = 0;
  private isPaused = false;
  private contextLost = false;
  private contextLossTimer: number | null = null;
  private rebuildCount = 0;
  private fps = 60;
  private shakeAmp = 0;
  private shakeTimeLeft = 0;

  private camTargetGoal = new THREE.Vector3(0, 0.36, 0);
  private camPosGoal = new THREE.Vector3(1.55, 1.12, 2.05);
  private menuCamPos = new THREE.Vector3();
  private menuCamTarget = new THREE.Vector3();
  private transitioningCam = false;
  private sceneMode: SceneMode = 'menu';
  private lastShadowKey = '';

  private latestSnapshot: SimSnapshot | null = null;
  private visualOptions = { xray: false, flir: false, colorblind: false };
  private stepSimHook?: (dtMs: number) => void;

  private pendingPartDrag: { part: SwappablePartKey; startX: number; startY: number; active: boolean } | null = null;
  private pendingWireDrag: {
    wireId: string;
    isDetached: boolean;
    startX: number;
    startY: number;
    active: boolean;
    snapNodeId: string | null;
    lastPlanePos: THREE.Vector3;
    downHitData: Record<string, unknown>;
  } | null = null;
  private readonly wireDragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.352);
  private readonly _wireDragPt = new THREE.Vector3();
  private readonly _wireSnapVec = new THREE.Vector3();
  private photoCanvas: HTMLCanvasElement | null = null;
  private photoCtx: CanvasRenderingContext2D | null = null;

  constructor(container: HTMLElement, callbacks: SceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.scene.background = this.menuBg;
    this.scene.fog = this.menuFog;

    const w = container.clientWidth || 800;
    const h = container.clientHeight || 600;
    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.015, 90);
    this.camera.position.set(1.55, 1.12, 2.05);

    this.initRenderer(w, h);
    this.hardwareProfile = detectHardwareProfile(this.renderer.getContext());
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 0.05;
    this.controls.maxDistance = 30.0;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.target.set(0, 0.36, 0);
    this.applyOrbitMouseConfig(this.controls);
    this.controls.addEventListener('start', () => {
      this.transitioningCam = false;
    });

    // Dedicated nocturnal workshop environment for Main Menu
    this.menuEnv = new MenuEnvironment();
    this.scene.add(this.menuEnv.root);

    // Lightweight 2-light industrial studio rig inside isolated jobsite group (mobile-friendly!)
    this.jobsiteGroup.name = 'JobsiteSceneGroup';
    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x475569, 1.15);
    this.hemiLight = hemi;
    this.jobsiteGroup.add(hemi);
    const sun = new THREE.DirectionalLight(0xfffbeb, 1.65);
    sun.position.set(2.6, 4.2, 2.8);
    sun.castShadow = true;
    const isMobile = window.innerWidth < 768;
    sun.shadow.mapSize.set(isMobile ? 1024 : 2048, isMobile ? 1024 : 2048);
    sun.shadow.camera.near = 0.5;
    sun.shadow.camera.far = 12;
    const d = 1.8;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.radius = 3.5;
    this.sunLight = sun;
    this.jobsiteGroup.add(sun);
    // Lazy-loaded on entering Play mode so Main Menu boots cleanly with only 9 DC & minimal VRAM!
    this.scene.add(this.jobsiteGroup);

    this.setSceneMode('menu');
    this.setGraphicsQuality(this.graphicsQuality);
    this.bindEvents();
    this.exposeDebugHarness();
    this.startLoop();
  }

  public ensureJobsiteReady(): void {
    if (this.rig) return;
    this.rig = new CarrierSplitAcRig('R-454B');
    this.yardLayout = new YardLayout();
    const carrierAdapter = createCarrierRenderAdapter(this.rig, this.yardLayout);
    this.applianceAdapters.set('carrier_24sca536', carrierAdapter);
    carrierAdapter.setVisible(this.activeApplianceKind === 'carrier_24sca536');
    this.bagActor = new ToolBagActor();
    this.meterActor = new MeterActor();
    this.manifoldActor = new ManifoldActor();
    this.beacon = new TutorialBeacon();
    this.beacon.setCustomStyle(this.highlightColorHex, this.highlightBrightness);
    this.partOverlay = new PartHighlightOverlay();
    this.partOverlay.setStyle(this.highlightColorHex, this.highlightBrightness);
    this.rig.setHighlightConfig(this.highlightColorHex, this.highlightBrightness);
    this.meterActor.setHighlightConfig(this.highlightColorHex, this.highlightBrightness);

    this.jobsiteGroup.add(this.yardLayout.root);
    this.jobsiteGroup.add(this.rig.root);
    this.jobsiteGroup.add(this.bagActor.root);
    this.jobsiteGroup.add(this.meterActor.root);
    this.jobsiteGroup.add(this.manifoldActor.root);
    this.jobsiteGroup.add(this.beacon.mesh);
    this.jobsiteGroup.add(this.partOverlay.group);
    this.weatherParticles = new OutdoorWeatherParticles();
    this.weatherParticles.setDensityScale(this.graphicsQuality, this.getEffectiveLodScale());
    this.jobsiteGroup.add(this.weatherParticles.root);

    this.proceduralLot = new ProceduralLotRenderer();
    this.jobsiteGroup.add(this.proceduralLot.root);
    if (this.modelRegistry) {
      void this.proceduralLot.preloadModularGlbs(this.modelRegistry).then(() => {
        if (this.proceduralLot?.isActive()) {
          this.rebuildRaycastPool();
          this.renderer.shadowMap.needsUpdate = true;
        }
      });
    }

    this.raycastTargets = [
      ...this.rig.interactiveMeshes,
      ...this.meterActor.interactiveMeshes,
      ...this.manifoldActor.interactiveMeshes,
      this.bagActor.placementRing,
      this.bagActor.tabletMesh,
      this.bagActor.trayScrewInst,
      ...this.bagActor.bagGroup.children
    ];
    this.rebuildRaycastPool();

    // Pre-compile all jobsite shaders once during Loading Screen to eliminate Frame-1 stutter!
    const prevVis = this.jobsiteGroup.visible;
    this.jobsiteGroup.visible = true;
    this.renderer.compile(this.scene, this.camera);
    this.jobsiteGroup.visible = prevVis;
    this.renderer.shadowMap.needsUpdate = true;
    this.setGraphicsQuality(this.graphicsQuality);

    // Swap in verified Blender OEM hero, tools, service van & modular yard kit via cached ModelRegistry
    if (this.modelRegistry) {
      const reg = this.modelRegistry;
      void Promise.all([
        this.rig.loadHeroGlbAssets(reg, (screwGeo) => {
          this.bagActor?.setScrewGeometry(screwGeo);
        }),
        this.bagActor.loadGlbAssets(reg),
        this.meterActor.loadGlbAssets(reg),
        this.manifoldActor.loadGlbAssets(reg),
        this.yardLayout.loadGlbAssets(reg)
      ]).then(([rigAdded, bagAdded, meterAdded, manAdded]) => {
        if (this.rig && this.yardLayout?.hasGlbsLoaded()) {
          stripLegacyCarrierBackdrop(this.rig.root);
          syncServiceVanForPreset(this.rig.root, this.yardLayout.getPreset());
          if (this.hasExplicitEnvironment) {
            this.reapplyCurrentAtmosphere();
          }
        }
        const allAdded = [...rigAdded, ...bagAdded, ...meterAdded, ...manAdded];
        if (allAdded.length > 0) {
          this.raycastTargets.push(...allAdded);
          this.rig?.applyVariation(this.currentVariation);
          this.renderer.shadowMap.needsUpdate = true;
        }
        this.rebuildRaycastPool();
      });
    }
  }

  private ensureKitchenReady(): void {
    if (this.pitcoRig && this.kitchenLayout) return;
    this.kitchenLayout = new KitchenLayout();
    this.pitcoRig = new PitcoSg14Rig();
    const pitcoAdapter = createPitcoRenderAdapter(this.pitcoRig, this.kitchenLayout);
    this.applianceAdapters.set('pitco_sg14', pitcoAdapter);
    pitcoAdapter.setVisible(this.activeApplianceKind === 'pitco_sg14');
    this.jobsiteGroup.add(this.kitchenLayout.root);
    this.jobsiteGroup.add(this.pitcoRig.root);

    if (this.resolvedConfig) {
      const mm = this.lightingRig.getMicroMaps();
      pitcoAdapter.applyGraphicsTier(this.resolvedConfig, mm);
    }

    if (this.modelRegistry) {
      const reg = this.modelRegistry;
      void Promise.all([
        this.kitchenLayout.loadGlbAssets(reg),
        this.pitcoRig.loadGlbAssets(reg)
      ]).then(() => {
        if (this.hasExplicitEnvironment) {
          const cur = this.atmosphereCtrl.getEnvironment();
          if (cur.layoutPreset in KITCHEN_LAYOUT_SPECS) {
            this.kitchenLayout?.applyLayoutPreset(
              cur.layoutPreset as KitchenLayoutPreset,
              cur.season,
              cur.timeOfDay
            );
          }
          this.reapplyCurrentAtmosphere();
        }
        this.rebuildRaycastPool();
        this.renderer.shadowMap.needsUpdate = true;
      });
    }
    this.rebuildRaycastPool();
  }

  private ensureWalkInReady(): void {
    if (this.walkinRig) return;
    this.walkinRig = new WalkInCoolerRig();
    const walkinAdapter = createWalkInRenderAdapter(this.walkinRig);
    this.applianceAdapters.set('walkin_cooler', walkinAdapter);
    walkinAdapter.setVisible(this.activeApplianceKind === 'walkin_cooler');
    this.jobsiteGroup.add(this.walkinRig.root);

    if (this.resolvedConfig) {
      walkinAdapter.applyGraphicsTier(this.resolvedConfig, this.lightingRig.getMicroMaps());
    }
    if (this.modelRegistry) {
      void this.walkinRig.loadGlbAssets(this.modelRegistry).then(() => {
        this.rebuildRaycastPool();
        this.renderer.shadowMap.needsUpdate = true;
      });
    }
    this.rebuildRaycastPool();
  }

  private getActiveAdapter(): RenderApplianceAdapter | null {
    return this.applianceAdapters.get(this.activeApplianceKind) ?? null;
  }

  private getActivePresetTable(): Partial<Record<CameraPresetKey, [number, number, number, number, number, number]>> {
    return (
      this.getActiveAdapter()?.getCameraPresets() ??
      getAppliancePlugin(this.activeApplianceKind).cameraPresets
    );
  }

  private syncWalkinActorMountPoses(): void {
    const active = this.getActiveAdapter();
    if (!active || active.kind !== 'walkin_cooler') return;
    const meterPose = active.getMeterMountPose();
    if (this.meterActor) {
      this.meterActor.root.position.set(
        meterPose.position[0],
        meterPose.position[1],
        meterPose.position[2]
      );
      this.meterActor.root.rotation.y = meterPose.rotationY;
    }
    if (this.manifoldActor && this.walkinRig) {
      const co = this.walkinRig.getCondenserWorldOrigin();
      this.manifoldActor.root.position.set(co.x + 0.05, co.y, co.z + 0.05);
    }
  }

  private setActiveApplianceKind(kind: ApplianceKind): void {
    if (kind === this.activeApplianceKind) return;
    this.clearHoverState();
    this.cancelPartDrag();
    this.cancelWireDrag();
    this.callbacks.onPartSwapSelectChange?.(null);
    this.activeApplianceKind = kind;
    if (kind === 'pitco_sg14') {
      this.ensureKitchenReady();
    } else if (kind === 'walkin_cooler') {
      this.ensureWalkInReady();
      this.proceduralLot?.deactivate();
      this.lastSpawnedLotKey = '';
    }
    for (const [adapterKind, adapter] of this.applianceAdapters.entries()) {
      adapter.setVisible(adapterKind === kind);
    }
    const active = this.getActiveAdapter();
    if (active) {
      const bgHex = active.getDefaultBgHex();
      this.jobsiteBg.setHex(bgHex);
      this.jobsiteFog.color.setHex(bgHex);
      const meterPose = active.getMeterMountPose();
      if (this.meterActor) {
        this.meterActor.root.position.set(
          meterPose.position[0],
          meterPose.position[1],
          meterPose.position[2]
        );
        this.meterActor.root.rotation.y = meterPose.rotationY;
      }
      if (this.manifoldActor) {
        this.manifoldActor.root.visible = active.supportsManifold && this.toolDeploy.manifold;
        if (kind === 'walkin_cooler') {
          this.syncWalkinActorMountPoses();
        } else {
          this.manifoldActor.root.position.set(0, 0, 0);
        }
      }
    }
    if (this.hasExplicitEnvironment) {
      this.reapplyCurrentAtmosphere();
    } else if (this.sceneMode === 'play') {
      this.scene.background = this.jobsiteBg;
      this.scene.fog = this.resolvedConfig?.useFog ? this.jobsiteFog : null;
    }
    this.rebuildRaycastPool();
    this.renderer.shadowMap.needsUpdate = true;
  }

  private reapplyCurrentAtmosphere(): void {
    const env = this.atmosphereCtrl.getEnvironment();
    const isPitco = this.activeApplianceKind === 'pitco_sg14';
    this.atmosphereCtrl.apply(
      env,
      this.activeApplianceKind,
      this.sceneMode,
      {
        scene: this.scene,
        renderer: this.renderer,
        sunLight: this.sunLight,
        hemiLight: this.hemiLight,
        jobsiteBg: this.jobsiteBg,
        jobsiteFog: this.jobsiteFog,
        jobsiteFogExp2: this.jobsiteFogExp2
      },
      this.resolvedConfig,
      isPitco ? null : this.yardLayout,
      isPitco ? this.kitchenLayout : null
    );
    this.weatherParticles?.setWeather(env.weather, this.sceneMode === 'play' && !isPitco);
  }

  public applyScenarioEnvironment(env: ScenarioEnvironmentConfig): void {
    this.hasExplicitEnvironment = true;
    const isPitco = this.activeApplianceKind === 'pitco_sg14';
    const isWalkin = this.activeApplianceKind === 'walkin_cooler';
    const useProceduralLot = env.seedSource !== 'tutorial_fixed';
    const fenceSuppressChanged = this.yardLayout?.setSuppressOuterFences(useProceduralLot && !isPitco && !isWalkin) ?? false;
    this.rig?.setProceduralLotActive(useProceduralLot && !isPitco && !isWalkin);
    const layoutChanged = (this.getActiveAdapter()?.applyEnvironment(env) ?? false) || fenceSuppressChanged;
    let lotRebuilt = false;
    if (useProceduralLot && this.proceduralLot) {
      const lotKind = isWalkin ? 'commercial' : (env.lotKind ?? (isPitco ? 'commercial' : 'residential'));
      const propSeed = env.propertySeed ?? env.seed;
      const lotKey = `${lotKind}|${isWalkin ? 'walkin' : isPitco ? 'pitco' : 'carrier'}|${propSeed}|${env.districtId ?? ''}|${env.season}|${env.condenserPlacement ?? 'seed_auto'}|${env.ladderType ?? 'seed_auto'}`;
      if (!this.proceduralLot.isActive() || this.lastSpawnedLotKey !== lotKey) {
        this.lastSpawnedLotKey = lotKey;
        const generated = generatePropertyLot({
          seed: propSeed,
          lotKind,
          isPitcoInterior: isPitco,
          isWalkinCommercial: isWalkin,
          condenserPlacement: env.condenserPlacement,
          ladderType: env.ladderType,
          districtId: env.districtId ?? 'southeast_piedmont',
          season: env.season
        });
        this.proceduralLot.applyLot(generated, this.modelRegistry);
        const palette = resolveYardBiomePalette(env.districtId, env.season, env.weather, env.timeOfDay);
        this.proceduralLot.applyBiomePalette(palette);
        this.callbacks.onLotChanged?.(generated);
        if (generated.walkinLayout && this.walkinRig) {
          const wl = generated.walkinLayout;
          const target = wl.roofUnits.find((u) => u.isTarget);
          this.walkinRig.setCondenserPlacement(
            wl.condenserPlacement,
            wl.condenserPlacement === 'rooftop' && target ? [target.x, target.y, target.z] : undefined
          );
          this.syncWalkinActorMountPoses();
          this.walkinRig.applyBrandBadge(wl.targetBrandName, wl.targetUnitIdTag, wl.tagWeathered);
          this.weatherParticles?.setIndoorExclusionBox({
            minX: wl.buildingInteriorRect.minX,
            maxX: wl.buildingInteriorRect.maxX,
            minY: 0,
            maxY: wl.roofY,
            minZ: wl.buildingInteriorRect.minZ,
            maxZ: wl.buildingInteriorRect.maxZ
          });
        } else {
          this.weatherParticles?.setIndoorExclusionBox(null);
        }
        if (!isPitco && this.rig) {
          this.rig.root.traverse((obj) => {
            if (obj.name === 'GLB_SERVICE_VAN' || obj.userData?.kind === 'service_van') {
              obj.visible = false;
            }
          });
        }
        if (generated.isPitcoInterior) {
          this.arrivalReached = true;
          const kSpawn = this.getActiveAdapter()?.getWalkSpawnPose() ?? null;
          const kBounds = this.getActiveAdapter()?.getWalkBounds() ?? null;
          if (!this.isTouchOrMobile() && this.sceneMode === 'play' && kSpawn) {
            this.controlMode = 'walk';
            this.controls.enabled = false;
            this.fpsCtrl.setSpawnPose(
              kSpawn.position[0],
              kSpawn.position[2],
              kSpawn.yaw,
              kSpawn.pitch,
              kBounds
            );
            this.fpsCtrl.applyToCamera(this.camera, 0);
            this.renderer.domElement.style.cursor = 'crosshair';
            this.emitControlState();
          }
        } else {
          this.arrivalReached = false;
          const wb = this.proceduralLot.getLot()?.walkBounds ?? null;
          if (!this.isTouchOrMobile() && this.sceneMode === 'play') {
            this.controlMode = 'walk';
            this.controls.enabled = false;
            this.fpsCtrl.setSpawnPose(
              generated.spawnPose.x,
              generated.spawnPose.z,
              generated.spawnPose.yaw,
              generated.spawnPose.pitch,
              wb
            );
            this.fpsCtrl.applyToCamera(this.camera, 0);
            this.renderer.domElement.style.cursor = 'crosshair';
            this.emitControlState();
          }
        }
        lotRebuilt = true;
      } else {
        const palette = resolveYardBiomePalette(env.districtId, env.season, env.weather, env.timeOfDay);
        this.proceduralLot.applyBiomePalette(palette);
      }
    } else if (this.proceduralLot?.isActive()) {
      this.proceduralLot.deactivate();
      this.weatherParticles?.setIndoorExclusionBox(null);
      this.walkinRig?.setCondenserPlacement('top_mount');
      this.syncWalkinActorMountPoses();
      this.lastSpawnedLotKey = '';
      this.arrivalReached = true;
      this.callbacks.onLotChanged?.(null);
      lotRebuilt = true;
    }

    this.atmosphereCtrl.apply(
      env,
      this.activeApplianceKind,
      this.sceneMode,
      {
        scene: this.scene,
        renderer: this.renderer,
        sunLight: this.sunLight,
        hemiLight: this.hemiLight,
        jobsiteBg: this.jobsiteBg,
        jobsiteFog: this.jobsiteFog,
        jobsiteFogExp2: this.jobsiteFogExp2
      },
      this.resolvedConfig,
      isPitco ? null : this.yardLayout,
      isPitco ? this.kitchenLayout : null
    );
    this.weatherParticles?.setWeather(env.weather, this.sceneMode === 'play' && !isPitco);

    if (layoutChanged || lotRebuilt) {
      this.rebuildRaycastPool();
    }
    const walkBounds = this.proceduralLot?.isActive()
      ? (this.proceduralLot.getLot()?.walkBounds ?? null)
      : (this.getActiveAdapter()?.getWalkBounds() ?? null);
    if (walkBounds) {
      this.fpsCtrl.clampToBounds(walkBounds);
      if (this.controlMode === 'walk') {
        this.fpsCtrl.applyToCamera(this.camera, 0);
      }
    }
    const shadowEnvKey = `${env.districtId ?? ''}|${env.season}|${env.timeOfDay}|${this.activeApplianceKind}`;
    const sunKeyChanged = shadowEnvKey !== this.lastShadowEnvKey;
    if (sunKeyChanged) this.lastShadowEnvKey = shadowEnvKey;
    if (layoutChanged || lotRebuilt || sunKeyChanged) {
      this.renderer.shadowMap.needsUpdate = true;
    }
  }

  public getEnvironmentState(): Record<string, unknown> {
    const yardPreset = this.yardLayout?.getPreset() ?? 'open_patio';
    const kitchenPreset = this.kitchenLayout?.getPreset() ?? 'wide_chain_cookline';
    return {
      environment: this.atmosphereCtrl.getEnvironment(),
      atmosphere: this.atmosphereCtrl.getSummary(),
      yardPreset,
      kitchenPreset,
      yardGlbCount: this.yardLayout?.getGlbLoadedCount() ?? 0,
      kitchenGlbCount: this.kitchenLayout?.getGlbLoadedCount() ?? 0,
      weatherParticles: this.weatherParticles?.getTelemetry() ?? {
        activeMode: 'none',
        activeParticleCount: 0,
        visible: false
      },
      carrierClearanceViolations: validateLayoutClearance(YARD_LAYOUT_SPECS[yardPreset].propBoxes),
      kitchenClearanceViolations: validateKitchenLayoutClearance(
        KITCHEN_LAYOUT_SPECS[kitchenPreset].propBoxes
      )
    };
  }

  private rebuildRaycastPool(): void {
    const active = this.getActiveAdapter();
    const targets: THREE.Object3D[] = active ? active.getInteractiveMeshes() : [];
    if (this.meterActor) targets.push(...this.meterActor.interactiveMeshes);
    if ((active?.supportsManifold ?? true) && this.manifoldActor) {
      targets.push(...this.manifoldActor.interactiveMeshes);
    }
    if (this.bagActor) {
      targets.push(
        this.bagActor.placementRing,
        this.bagActor.tabletMesh,
        this.bagActor.trayScrewInst,
        ...this.bagActor.bagGroup.children
      );
    }
    if (this.proceduralLot?.isActive()) {
      targets.push(...this.proceduralLot.interactiveMeshes);
    }
    this.raycastTargets = targets;

    const occluders: THREE.Object3D[] = active ? active.getOccluderMeshes() : [];
    if (this.bagActor) occluders.push(...this.bagActor.occluderMeshes);
    if (this.meterActor) occluders.push(...this.meterActor.interactiveMeshes);
    if ((active?.supportsManifold ?? true) && this.manifoldActor) {
      occluders.push(...this.manifoldActor.interactiveMeshes);
    }
    if (this.proceduralLot?.isActive()) occluders.push(...this.proceduralLot.occluderMeshes);
    this.occluderMeshes = occluders;

    const seen = new Set<THREE.Object3D>();
    const pool: THREE.Object3D[] = [];
    for (const obj of this.raycastTargets) {
      if (!seen.has(obj)) {
        seen.add(obj);
        pool.push(obj);
      }
    }
    for (const obj of this.occluderMeshes) {
      if (!seen.has(obj)) {
        seen.add(obj);
        pool.push(obj);
      }
    }
    this.raycastPool = pool;
  }

  private applyOrbitMouseConfig(ctrl: OrbitControls): void {
    ctrl.enablePan = true;
    ctrl.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.ROTATE,
      RIGHT: THREE.MOUSE.PAN
    };
    ctrl.rotateSpeed = 0.85 * this.mouseSensitivity;
    ctrl.enableZoom = true;
  }

  public setMouseSensitivity(s: number): void {
    const clamped = THREE.MathUtils.clamp(Number.isFinite(s) ? s : 1.0, 0.3, 2.5);
    this.mouseSensitivity = clamped;
    this.fpsCtrl.setMouseSensitivity(clamped);
    this.controls.rotateSpeed = 0.85 * clamped;
  }

  private clearWorkPanKeys(): void {
    this.workPanKeys.up = false;
    this.workPanKeys.down = false;
    this.workPanKeys.left = false;
    this.workPanKeys.right = false;
  }

  private handleWindowBlur = (): void => {
    this.fpsCtrl.clearKeys();
    this.clearWorkPanKeys();
    this.isDraggingLook = false;
    this.hasPreClickSnapshot = false;
    this.clearHoverState();
    this.cancelPartDrag();
  };

  private clearHoverState(): void {
    this.lastHoveredWireId = null;
    this.rig?.setHoveredKind(null);
    this.callbacks.onHoverObject?.(null);
  }

  private isMacroBeaconOccludedByClosedDoor(targetId: string): boolean {
    if (this.activeApplianceKind !== 'pitco_sg14') return false;
    if (this.latestSnapshot?.fryer?.doorOpen) return false;
    return (
      targetId !== 'fryer_door' &&
      targetId !== 'bag_ring' &&
      targetId !== 'bag' &&
      targetId !== 'bag_body' &&
      targetId !== 'tablet' &&
      targetId !== 'gas_supply_valve'
    );
  }

  private getActiveSwapController():
    | {
        hasPart: (p: string) => boolean;
        beginDrag: (p: never, cam: THREE.Camera) => void;
        updateDrag: (rc: THREE.Raycaster, opts: SwapColliderOptions) => unknown;
        endDrag: (
          opts: SwapColliderOptions,
          onDone: (p: SwappablePartKey) => void,
          onCue?: (cue: 'snap' | 'drop' | 'blocked', p: SwappablePartKey) => void
        ) => void;
        cancelDrag: () => void;
        triggerClickSnap: (
          p: never,
          onDone: (p: SwappablePartKey) => void,
          onCue?: (cue: 'snap' | 'drop' | 'blocked', p: SwappablePartKey) => void
        ) => boolean;
        getSelectedPart: () => SwappablePartKey | null;
        setSelectedPart: (p: never) => void;
        getDebugState: () => unknown;
      }
    | null {
    if (this.activeApplianceKind === 'pitco_sg14') {
      return (this.pitcoRig?.partSwapController ?? null) as ReturnType<SceneManager['getActiveSwapController']>;
    }
    if (this.activeApplianceKind === 'walkin_cooler') {
      return null;
    }
    return (this.rig?.partSwapController ?? null) as ReturnType<SceneManager['getActiveSwapController']>;
  }

  private getActiveSwapColliderOpts(): SwapColliderOptions {
    if (this.activeApplianceKind === 'pitco_sg14') {
      return {
        bayOpen: Boolean(this.latestSnapshot?.fryer?.doorOpen),
        bagPlaced: Boolean(this.latestSnapshot?.workspace.bagPlaced)
      };
    }
    return {
      bayOpen: Boolean(this.latestSnapshot?.workspace.elecPanelRemoved),
      bagPlaced: Boolean(this.latestSnapshot?.workspace.bagPlaced),
      disconnectDoorOpen: Boolean(this.latestSnapshot?.workspace.disconnectDoorOpen)
    };
  }

  private getActiveWireRig() {
    if (this.activeApplianceKind === 'walkin_cooler') return null;
    return this.activeApplianceKind === 'pitco_sg14' ? this.pitcoRig : this.rig;
  }

  private cancelPartDrag(): void {
    if (!this.pendingPartDrag) return;
    const wasActive = this.pendingPartDrag.active;
    this.pendingPartDrag = null;
    if (wasActive) {
      this.getActiveSwapController()?.cancelDrag();
    }
    this.controls.enabled = this.sceneMode === 'play' && this.controlMode === 'work';
    if (this.sceneMode === 'play' && this.controlMode === 'work') {
      this.renderer.domElement.style.cursor = 'grab';
    }
  }

  public triggerClickSnapPart(part: SwappablePartKey): boolean {
    const ctrl = this.getActiveSwapController();
    if (!ctrl || !ctrl.hasPart(part)) return false;
    const ok = ctrl.triggerClickSnap(
      part as never,
      (p) => this.callbacks.onPartSwapInstall?.(p),
      (cue, p) => this.callbacks.onPartSwapCue?.(cue, p)
    );
    if (ok) this.callbacks.onPartSwapSelectChange?.(null);
    return ok;
  }

  public focusPartSwapView(): void {
    this.clearHoverState();
    this.controlMode = 'work';
    this.fpsCtrl.clearKeys();
    this.clearWorkPanKeys();
    this.exitPointerLockSafe();
    this.controls.enabled = true;
    this.currentAim = null;
    this.lastAimKey = '';
    if (this.activeApplianceKind === 'pitco_sg14') {
      this.activeWorkZone = 'control_bay';
      this.camPosGoal.set(-0.14, 0.88, 1.88);
      this.camTargetGoal.set(-0.10, 0.24, 0.24);
    } else {
      this.activeWorkZone = 'electrical';
      this.camPosGoal.set(0.06, 0.62, 1.88);
      this.camTargetGoal.set(0.04, 0.23, 0.42);
    }
    this.transitioningCam = true;
    this.renderer.domElement.style.cursor = 'grab';
    this.emitControlState();
  }

  public setGraphicsQuality(quality: GraphicsQuality): void {
    this.graphicsQuality = quality;
    this.adaptiveDprDropped = false;
    this.lowFpsAccumSec = 0;
    const isMobile = this.isTouchOrMobile();
    const nativeDpr = window.devicePixelRatio || 1;
    const config = resolveGraphicsConfig(quality, this.hardwareProfile, isMobile);
    this.resolvedConfig = config;

    const dpr = Math.min(nativeDpr, config.dprCap);
    this.renderer.setPixelRatio(dpr);

    this.lightingRig.applyPreset(
      this.renderer,
      this.scene,
      this.sunLight,
      this.hemiLight,
      config,
      this.sceneMode,
      this.jobsiteFog,
      this.menuFog
    );
    applyVariationToSceneLighting(
      this.currentVariation,
      this.sunLight,
      this.hemiLight,
      this.jobsiteBg,
      this.jobsiteFog,
      this.scene,
      this.sceneMode,
      config.useFog
    );
    if (this.activeApplianceKind === 'pitco_sg14') {
      this.jobsiteBg.setHex(0x28303b);
      this.jobsiteFog.color.setHex(0x28303b);
      if (this.sceneMode === 'play') {
        this.scene.background = this.jobsiteBg;
        this.scene.fog = config.useFog ? this.jobsiteFog : null;
      }
    }

    const microMaps = this.lightingRig.getMicroMaps();
    this.menuEnv.applyGraphicsTier(config, microMaps);
    for (const adapter of this.applianceAdapters.values()) {
      adapter.applyGraphicsTier(config, microMaps);
    }
    if (this.hasExplicitEnvironment) {
      this.reapplyCurrentAtmosphere();
    }
    this.bagActor?.applyGraphicsTier(config, microMaps);
    this.meterActor?.applyGraphicsTier(config, microMaps);
    this.manifoldActor?.applyGraphicsTier(config, microMaps);
    this.menuEnv.setLodScale(this.getEffectiveLodScale());
    this.weatherParticles?.setDensityScale(config.preset, this.getEffectiveLodScale());
  }

  public getHardwareProfile(): HardwareProfile {
    return this.hardwareProfile;
  }

  public setLodSettings(mode: LodMode, customScale: number): void {
    this.lodMode = mode;
    this.lodDistanceScale = Math.max(0.5, Math.min(2.0, customScale));
    this.menuEnv.setLodScale(this.getEffectiveLodScale());
    this.weatherParticles?.setDensityScale(
      this.resolvedConfig?.preset ?? this.graphicsQuality,
      this.getEffectiveLodScale()
    );
  }

  private getEffectiveLodScale(): number {
    let base = 1.0;
    if (this.lodMode === 'low') base = 0.55;
    else if (this.lodMode === 'medium') base = 1.0;
    else if (this.lodMode === 'high') base = 1.5;
    else if (this.lodMode === 'ultra') base = 2.0;
    else if (this.lodMode === 'custom') base = this.lodDistanceScale;
    else {
      base =
        this.resolvedConfig?.recommendedLodOverride != null
          ? this.resolvedConfig.recommendedLodOverride
          : this.hardwareProfile.recommendedLodScale;
    }

    if (this.lodMode === 'auto' && this.adaptiveDprDropped) {
      base = Math.max(0.5, base - 0.25);
    }
    return base;
  }

  public armWorldClickGuard(ms = 180): void {
    this.ignoreWorldClickUntil = Math.max(this.ignoreWorldClickUntil, performance.now() + ms);
    this.isDraggingLook = false;
    this.hasPreClickSnapshot = false;
    this.walkLockConsumedClick = false;
  }

  public setMeterDialAlert(active: boolean): void {
    this.meterActor?.setDialAlert(active);
  }

  public setHighlightAppearance(colorHex: string, brightness: number): void {
    this.highlightColorHex = colorHex;
    this.highlightBrightness = THREE.MathUtils.clamp(Number.isFinite(brightness) ? brightness : 1.0, 0.25, 2.0);
    this.beacon?.setCustomStyle(this.highlightColorHex, this.highlightBrightness);
    this.partOverlay?.setStyle(this.highlightColorHex, this.highlightBrightness);
    this.rig?.setHighlightConfig(this.highlightColorHex, this.highlightBrightness);
    this.pitcoRig?.setHighlightConfig(this.highlightColorHex, this.highlightBrightness);
    this.meterActor?.setHighlightConfig(this.highlightColorHex, this.highlightBrightness);
    this.bagActor?.setHighlightTarget(
      this.highlightSpec.targetId,
      this.highlightColorHex,
      this.highlightBrightness
    );
  }

  public setHighlightTarget(spec: HighlightTargetSpec): void {
    this.highlightSpec = spec;
    const targetId = spec.kind === 'none' ? null : spec.targetId;
    this.beaconTargetKey = spec.kind === 'macro' ? targetId : null;

    this.rig?.setHighlightConfig(this.highlightColorHex, this.highlightBrightness);
    this.rig?.setHighlightTarget(spec.kind === 'micro' && this.activeApplianceKind === 'carrier_24sca536' ? targetId : null);
    this.pitcoRig?.setHighlightConfig(this.highlightColorHex, this.highlightBrightness);
    this.pitcoRig?.setHighlightTarget(spec.kind === 'micro' && this.activeApplianceKind === 'pitco_sg14' ? targetId : null);
    this.walkinRig?.setHighlightConfig(this.highlightColorHex, this.highlightBrightness);
    this.walkinRig?.setHighlightTarget(spec.kind === 'micro' && this.activeApplianceKind === 'walkin_cooler' ? targetId : null);
    this.meterActor?.setHighlightConfig(this.highlightColorHex, this.highlightBrightness);
    this.meterActor?.setDirectHighlight(spec.kind === 'micro' && targetId === 'meter_dial');
    this.bagActor?.setHighlightTarget(
      spec.kind === 'macro' || (spec.kind === 'micro' && targetId?.startsWith('bag_tool_'))
        ? targetId
        : null,
      this.highlightColorHex,
      this.highlightBrightness
    );

    if (this.beacon) {
      this.beacon.setStyle(spec.style ?? 'default');
      this.beacon.setCustomStyle(this.highlightColorHex, this.highlightBrightness);
      const activeAdapter = this.getActiveAdapter();
      if (
        spec.kind === 'macro' &&
        targetId &&
        activeAdapter &&
        !((targetId === 'bag_ring' || targetId === 'bag') && this.latestSnapshot?.workspace.bagPlaced) &&
        !this.isMacroBeaconOccludedByClosedDoor(targetId)
      ) {
        const found = activeAdapter.getBeaconWorldPos(targetId, this.beaconVec);
        this.beacon.setTarget(found ? this.beaconVec : null);
      } else {
        this.beacon.setTarget(null);
      }
    }

    if (spec.kind !== 'micro' || !targetId) {
      this.partOverlay?.hide();
    }
    this.lastProjEmitKey = '';
  }

  public setTutorialBeacon(
    targetKey: string | null,
    style: 'default' | 'red' | 'black' | 'hasp' = 'default'
  ): void {
    this.setHighlightTarget({
      kind: targetKey ? 'macro' : 'none',
      targetId: targetKey,
      label: null,
      style
    });
  }

  private initRenderer(w: number, h: number): void {
    const isMobile = window.innerWidth < 768;
    this.renderer = new THREE.WebGLRenderer({
      antialias: !isMobile,
      powerPreference: 'high-performance'
    });
    const dpr = isMobile ? Math.min(window.devicePixelRatio || 1, 1.5) : Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);

    this.modelRegistry?.dispose();
    this.modelRegistry = new ModelRegistry(this.renderer);

    const canvas = this.renderer.domElement;
    canvas.addEventListener('webglcontextlost', this.handleContextLost, false);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored, false);
  }

  public getModelRegistry(): ModelRegistry | null {
    return this.modelRegistry;
  }

  public setVisualSeed(
    seedInput: string | number,
    options?: { isOnboarding?: boolean; careerTier?: number }
  ): JobsiteVariation {
    const variation = generateJobsiteVariation(seedInput, options);
    this.currentVariation = variation;
    this.rig?.applyVariation(variation);
    if (this.resolvedConfig) {
      this.lightingRig.applyPreset(
        this.renderer,
        this.scene,
        this.sunLight,
        this.hemiLight,
        this.resolvedConfig,
        this.sceneMode,
        this.jobsiteFog,
        this.menuFog
      );
      applyVariationToSceneLighting(
        variation,
        this.sunLight,
        this.hemiLight,
        this.jobsiteBg,
        this.jobsiteFog,
        this.scene,
        this.sceneMode,
        this.resolvedConfig.useFog
      );
      if (this.hasExplicitEnvironment) {
        this.reapplyCurrentAtmosphere();
      } else if (this.activeApplianceKind === 'pitco_sg14') {
        this.jobsiteBg.setHex(0x28303b);
        this.jobsiteFog.color.setHex(0x28303b);
        if (this.sceneMode === 'play') {
          this.scene.background = this.jobsiteBg;
          this.scene.fog = this.resolvedConfig.useFog ? this.jobsiteFog : null;
        }
      }
    }
    this.renderer.shadowMap.needsUpdate = true;
    return variation;
  }

  public getJobsiteVariation(): JobsiteVariation {
    return this.currentVariation;
  }

  private attachCanvasListeners(dom: HTMLCanvasElement): void {
    dom.addEventListener('pointermove', this.handlePointerMove);
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('pointercancel', this.handlePointerCancel);
    dom.addEventListener('pointerleave', this.handlePointerLeave);
    dom.addEventListener('contextmenu', this.handleContextMenu);
  }

  private detachCanvasListeners(dom: HTMLCanvasElement): void {
    dom.removeEventListener('webglcontextlost', this.handleContextLost, false);
    dom.removeEventListener('webglcontextrestored', this.handleContextRestored, false);
    dom.removeEventListener('pointermove', this.handlePointerMove);
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('pointercancel', this.handlePointerCancel);
    dom.removeEventListener('pointerleave', this.handlePointerLeave);
    dom.removeEventListener('contextmenu', this.handleContextMenu);
  }

  private handleContextLost = (ev: Event): void => {
    if (ev.target && ev.target !== this.renderer.domElement) return;
    ev.preventDefault();
    if (this.contextLost) return;
    this.contextLost = true;
    if (this.contextLossTimer !== null) {
      window.clearTimeout(this.contextLossTimer);
      this.contextLossTimer = null;
    }
    this.contextLossTimer = window.setTimeout(() => {
      this.contextLossTimer = null;
      if (this.contextLost && !document.hidden && this.rebuildCount < 3) {
        this.rebuildCount += 1;
        const oldCanvas = this.renderer.domElement;
        this.detachCanvasListeners(oldCanvas);

        const prevTarget = this.controls.target.clone();
        const prevEnabled = this.controls.enabled;
        const prevEnableDamping = this.controls.enableDamping;
        const prevDampingFactor = this.controls.dampingFactor;
        const prevMinDistance = this.controls.minDistance;
        const prevMaxDistance = this.controls.maxDistance;
        const prevMaxPolarAngle = this.controls.maxPolarAngle;

        this.controls.dispose();
        this.modelRegistry?.dispose();
        this.modelRegistry = null;
        if (this.sunLight?.shadow.map) {
          this.sunLight.shadow.map.dispose();
          this.sunLight.shadow.map = null;
        }
        this.renderer.renderLists.dispose();
        try {
          this.renderer.forceContextLoss();
        } catch {
          // ignore
        }
        this.renderer.dispose();

        this.initRenderer(this.container.clientWidth || 800, this.container.clientHeight || 600);
        this.attachCanvasListeners(this.renderer.domElement);

        this.controls = new OrbitControls(this.camera, this.renderer.domElement);
        this.controls.enableDamping = prevEnableDamping;
        this.controls.dampingFactor = prevDampingFactor;
        this.controls.minDistance = prevMinDistance;
        this.controls.maxDistance = prevMaxDistance;
        this.controls.maxPolarAngle = prevMaxPolarAngle;
        this.applyOrbitMouseConfig(this.controls);
        this.controls.target.copy(prevTarget);
        this.controls.enabled = prevEnabled;
        this.controls.addEventListener('start', () => {
          this.transitioningCam = false;
        });
        this.controls.update();

        this.lightingRig.rebuildAfterContextLoss(
          this.renderer,
          this.scene,
          this.sunLight,
          this.hemiLight,
          this.sceneMode,
          this.jobsiteFog,
          this.menuFog
        );
        this.setGraphicsQuality(this.graphicsQuality);

        this.renderer.shadowMap.needsUpdate = true;
        this.lastPerfMs = performance.now();
        this.contextLost = false;
      }
    }, 1000);
  };

  private handleContextRestored = (): void => {
    this.contextLost = false;
  };

  private handleVisibilityChange = (): void => {
    this.isPaused = document.hidden;
    if (!this.isPaused) {
      this.lastPerfMs = performance.now();
    }
  };

  public resize(): void {
    this.handleResize();
  }

  private handleResize = (): void => {
    const w = this.container.clientWidth || 800;
    const h = this.container.clientHeight || 600;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private updatePointer(ev: PointerEvent | MouseEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private isHitAllowedByEnclosureState(data: Record<string, unknown>): boolean {
    const snap = this.latestSnapshot;
    if (!snap) return true;
    const ws = snap.workspace;
    const e = snap.electrical;
    const kind = String(data.kind ?? '');

    if (kind === 'bag_tool') {
      return ws.bagPlaced && ws.bagOpen;
    }

    if (kind === 'staged_new_part' || kind === 'old_removed_part') {
      return this.activeApplianceKind === 'pitco_sg14' ? true : ws.bagPlaced;
    }

    if (kind === 'part_ghost_socket') {
      return this.activeApplianceKind === 'pitco_sg14'
        ? Boolean(snap.fryer?.doorOpen)
        : ws.elecPanelRemoved;
    }

    if (this.activeApplianceKind === 'walkin_cooler') {
      if (
        kind === 'walkin_door' ||
        kind === 'walkin_panel' ||
        kind === 'walkin_part' ||
        kind === 'walkin_staged_part' ||
        kind === 'service_port' ||
        kind === 'manifold_body' ||
        kind === 'manifold_wheel' ||
        kind === 'meter_body' ||
        kind === 'meter_dial' ||
        kind === 'meter_btn' ||
        kind === 'terminal' ||
        kind === 'rooftop_decoy' ||
        kind === 'roof_ladder' ||
        kind === 'van_ladder_stowed' ||
        kind === 'ladder_drop_zone'
      ) {
        return true;
      }
    }

    if (this.activeApplianceKind === 'pitco_sg14' && snap.fryer) {
      if (!snap.fryer.doorOpen) {
        if (
          kind === 'gas_knob' ||
          kind === 'pilot_ignite' ||
          kind === 'tstat_dial' ||
          kind === 'hi_limit_reset' ||
          kind === 'drain_handle' ||
          kind === 'gas_valve_union' ||
          kind === 'wire' ||
          kind === 'terminal' ||
          (kind === 'part' && String(data.partId ?? '') === 'GAS_VALVE')
        ) {
          return false;
        }
      }
      return true;
    }

    if (kind === 'staged_part') {
      const part = String(data.part ?? '');
      if (part === 'fan_motor') return ws.topGrilleRemoved;
      return ws.elecPanelRemoved;
    }

    if (kind === 'fuse_ghost_socket') {
      return ws.elecPanelRemoved;
    }

    if (kind === 'mount_screw') {
      const part = String(data.part ?? '');
      if (part === 'fan_motor') return ws.topGrilleRemoved;
      return ws.elecPanelRemoved;
    }

    if (!ws.elecPanelRemoved) {
      if (kind === 'wiring_schematic' || kind === 'wire' || kind === 'wire_batch') return false;
      if (kind === 'part') {
        const pid = String(data.partId ?? '');
        if (pid === 'contactor_c25' || pid === 'cap_dual_45_5' || pid === 'fuse_3a_atc' || pid === 'tstat_block') {
          return false;
        }
      }
      if (kind === 'terminal') {
        const nid = String(data.nodeId ?? '');
        const sock = String(data.socketName ?? '');
        const isDisconnectLoadLug = sock === 'SOCK_TERM_DISC_LOAD_L1' || sock === 'SOCK_TERM_DISC_LOAD_L2';
        if (
          !isDisconnectLoadLug &&
          (nid === 'L1' || nid === 'L2' || nid === 'T1' || nid === 'T2' ||
          nid === 'COIL_A' || nid === 'COIL_B' || nid === 'SEC_C' ||
          nid === 'CAP_C' || nid === 'CAP_HERM' || nid === 'CAP_FAN' ||
          nid === 'SEC_R' || nid === 'SEC_FUSE_OUT' || nid === 'TSTAT_Y' ||
          nid === 'HPS_OUT' || nid === 'LPS_OUT' || nid === 'GHOST_FLOAT' || nid === 'GND' ||
          nid.startsWith('STAGE_CAP_') || nid.startsWith('STAGE_CON_'))
        ) {
          return false;
        }
      }
    }

    if (!ws.topGrilleRemoved) {
      if (kind === 'terminal' && String(data.nodeId ?? '').startsWith('STAGE_FAN_')) {
        return false;
      }
    }

    if (!ws.disconnectDoorOpen) {
      if (kind === 'disconnect_block') return false;
      if (kind === 'loto_hasp' && !e.lotoInstalled) return false;
      if (kind === 'terminal') {
        const nid = String(data.nodeId ?? '');
        const sock = String(data.socketName ?? '');
        if (
          nid === 'DISC_LINE_L1' ||
          nid === 'DISC_LINE_L2' ||
          sock === 'SOCK_TERM_DISC_LOAD_L1' ||
          sock === 'SOCK_TERM_DISC_LOAD_L2'
        ) {
          return false;
        }
      }
    }

    if (!ws.topGrilleRemoved && !ws.fusiteCoverRemoved) {
      if (kind === 'part' && String(data.partId ?? '') === 'comp_zp36') return false;
      if (kind === 'terminal') {
        const nid = String(data.nodeId ?? '');
        if (nid === 'COMP_C' || nid === 'COMP_S' || nid === 'COMP_R') return false;
      }
    }

    return true;
  }

  private getHit(): { data: Record<string, unknown> } | null {
    if (this.sceneMode === 'menu' || this.raycastPool.length === 0) return null;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.raycastPool, true);
    const selectedSwapPart = this.getActiveSwapController()?.getSelectedPart() ?? null;
    let firstValid: { data: Record<string, unknown>; dist: number; point: THREE.Vector3 } | null = null;
    let firstSolidDist: number | null = null;
    let sawClosedBagTool = false;

    for (const h of hits) {
      let cur: THREE.Object3D | null = h.object;
      let visible = true;
      while (cur) {
        if (!cur.visible) {
          visible = false;
          break;
        }
        cur = cur.parent;
      }
      if (!visible) continue;

      let data: Record<string, unknown> | null = null;
      const instMeta = h.object.userData?.instanceMeta as Array<Record<string, unknown> | null> | undefined;
      if (instMeta && typeof h.instanceId === 'number') {
        const meta = instMeta[h.instanceId];
        if (meta) data = meta;
        else continue;
      } else if (h.object.userData?.kind) {
        if (h.object.userData.kind === 'clutter_bin' && this.proceduralLot) {
          const binId = this.proceduralLot.getBinIdFromHit(h.object.userData, h.instanceId);
          data = { ...h.object.userData, binId };
        } else {
          data = h.object.userData;
        }
      }

      // Skip invisible non-interactive helper meshes
      if (!data) {
        const mesh = h.object as THREE.Mesh;
        const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
        if (mat && 'transparent' in mat && mat.transparent && 'opacity' in mat && Number(mat.opacity) <= 0.05) {
          continue;
        }
        // Solid non-interactive sheet-metal occluder (walls, louvers, corner posts, bulkhead, disc box)!
        if (firstValid) {
          if (h.distance > firstValid.dist + 0.045) break;
          continue;
        }
        if (firstSolidDist === null) firstSolidDist = h.distance;
        // Stop searching past +0.03 m behind the closest solid wall (only allow flush screws/holes slightly inside!)
        if (h.distance > firstSolidDist + 0.03) break;
        continue;
      }

      // Authoritative enclosure state guard (blocks clicking interior parts behind closed panels/doors/bag)
      if (!this.isHitAllowedByEnclosureState(data)) {
        if (
          String(data.kind ?? '') === 'bag_tool' &&
          this.latestSnapshot?.workspace.bagPlaced &&
          !this.latestSnapshot.workspace.bagOpen &&
          firstSolidDist === null
        ) {
          sawClosedBagTool = true;
        }
        continue;
      }

      // Guard open Pitco fryer door hitbox strictly to the swung-out left door panel (never lower-right bay/drain!)
      if (
        this.activeApplianceKind === 'pitco_sg14' &&
        this.latestSnapshot?.fryer?.doorOpen &&
        String(data.kind ?? '') === 'fryer_door' &&
        !(this.pitcoRig
          ? this.pitcoRig.isPointOnOpenDoor(h.point)
          : h.point.x <= -0.172 && h.point.z >= -0.024)
      ) {
        continue;
      }

      // Resolve batched seated electrical harness wires to exact wireId for hover/jiggle
      if (data.kind === 'wire_batch' && this.rig) {
        if (!this.latestSnapshot?.workspace.elecPanelRemoved) continue;
        const resolved = this.rig.resolveClosestWire(h.point);
        if (!resolved) continue;
        data = { kind: 'wire', wireId: resolved.wireId, label: resolved.label };
      }

      // Resolve merged forged-brass suction/liquid service valve mesh by world Z hit coordinate
      if (data.kind === 'service_port' && data.side === 'auto_z') {
        const side = h.point.z > -0.28 ? 'suction' : 'liquid';
        data = {
          ...data,
          side,
          label:
            side === 'suction'
              ? 'Suction Service Valve (7/8" Vapor / 1/4" SAE Port)'
              : 'Liquid Service Valve (3/8" Liquid / 1/4" SAE Port)'
        };
      }

      const kind = String(data.kind ?? '');
      const isMatchingGhostSocket =
        selectedSwapPart !== null &&
        kind === 'part_ghost_socket' &&
        String(data.part ?? '') === selectedSwapPart;
      const isFastenerTarget = kind === 'screw' || kind === 'screw_hole' || kind === 'tray_screw';
      const isSmallBayTarget = kind === 'terminal' || kind === 'mount_screw';
      if (firstSolidDist !== null) {
        const fastenerTolerance = this.transitioningCam ? 0.05 : 0.032;
        if (isFastenerTarget && h.distance <= firstSolidDist + fastenerTolerance) {
          return { data };
        }
        // Solid opaque wall is closer than this interactive hit — block completely!
        break;
      }

      if (isMatchingGhostSocket) {
        // When holding a replacement part, clicking its glowing green Ghost Socket always wins over closer dangling wires/terminals
        return { data };
      }

      if (!firstValid) {
        firstValid = { data, dist: h.distance, point: h.point };
        if (isFastenerTarget) return { data };
      } else if (isFastenerTarget && h.distance <= firstValid.dist + 0.045) {
        // Never allow the reinstalled panel hitbox to swallow clicks aimed at empty screw holes or seated screws
        return { data };
      } else if (
        isSmallBayTarget &&
        (firstValid.data.kind === 'part' || firstValid.data.kind === 'wire_batch' || firstValid.data.kind === 'wire') &&
        h.distance <= firstValid.dist + 0.045
      ) {
        // Prefer small terminals / mount screws over broad component body or wire batch hitboxes
        firstValid = { data, dist: h.distance, point: h.point };
      } else if (!selectedSwapPart && h.distance > firstValid.dist + 0.045) {
        break;
      }
    }
    if (firstValid) {
      if (
        firstValid.data.kind === 'part' &&
        firstValid.data.partId === 'cap_dual_45_5' &&
        this.activeApplianceKind === 'carrier_24sca536' &&
        this.rig
      ) {
        const capTerm = this.rig.resolveCapTopTerminal(firstValid.point);
        if (capTerm) {
          return {
            data: {
              kind: 'terminal',
              nodeId: capTerm.nodeId,
              socketName: capTerm.socketName,
              label: capTerm.label
            }
          };
        }
      }
      if (
        firstValid.data.kind === 'part' &&
        firstValid.data.partId === 'contactor_c25' &&
        this.activeApplianceKind === 'carrier_24sca536' &&
        this.rig
      ) {
        const conTerm = this.rig.resolveContactorTerminal(firstValid.point);
        if (conTerm) {
          return {
            data: {
              kind: 'terminal',
              nodeId: conTerm.nodeId,
              socketName: conTerm.socketName,
              label: conTerm.label
            }
          };
        }
      }
      return { data: firstValid.data };
    }
    if (sawClosedBagTool) {
      return { data: { kind: 'tool_bag', label: 'Tool Bag (Click to open/close)' } };
    }
    return null;
  }

  private hitKindToZone(data: Record<string, unknown>): CameraPresetKey | 'service_van' | null {
    const kind = String(data.kind ?? '');
    if (kind === 'service_van') return 'service_van';
    if (kind === 'yard_gate' || kind === 'keypad_box' || kind === 'commercial_door' || kind === 'clutter_bin') {
      return null;
    }
    if (kind === 'meter_body' || kind === 'meter_dial' || kind === 'meter_btn') return 'meter';
    if (kind === 'manifold_body' || kind === 'manifold_wheel') return 'gauges';
    if (kind === 'service_port' || kind === 'service_rig_btn') return 'valves';
    if (kind === 'disconnect_block' || kind === 'loto_hasp') return 'disconnect';
    if (kind === 'bag_ring' || kind === 'tool_bag' || kind === 'bag_tool' || kind === 'service_tablet') return 'bag';
    if (kind === 'screw' || kind === 'screw_hole' || kind === 'tray_screw') {
      return String(data.screwId ?? '').includes('TOP') ? 'top_fan' : 'electrical';
    }
    if (kind === 'panel') {
      const p = String(data.panel ?? '');
      if (p === 'disconnect_door') return 'disconnect';
      if (p === 'top') return 'top_fan';
      if (p === 'fusite') return 'compressor';
      return 'electrical';
    }
    if (kind === 'terminal' || kind === 'wiring_schematic' || kind === 'wire' || kind === 'wire_batch') return 'electrical';
    if (kind === 'staged_part' || kind === 'mount_screw') {
      return String(data.part ?? '') === 'fan_motor' ? 'top_fan' : 'electrical';
    }
    if (kind === 'fuse_ghost_socket' || kind === 'part_ghost_socket') return 'electrical';
    if (kind === 'staged_new_part' || kind === 'old_removed_part') return 'bag';
    if (kind === 'part') {
      const pid = String(data.partId ?? '');
      if (pid === 'comp_zp36') return 'compressor';
      if (pid === 'filter_drier') return 'valves';
      return 'electrical';
    }
    if (kind === 'condenser_coil') return 'exterior';
    return null;
  }

  private emitControlState(): void {
    this.callbacks.onControlModeChange?.({
      mode: this.controlMode,
      crouched: this.fpsCtrl.crouched,
      pointerLocked: this.pointerLocked,
      aimTarget: this.currentAim
    });
  }

  private isTouchOrMobile(): boolean {
    return window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768;
  }

  private updateCenterAim(): void {
    this.pointer.set(0, 0);
    const hit = this.getHit();
    const nextAim: AimTargetInfo | null = hit
      ? {
          label: String(hit.data.label || hit.data.kind),
          kind: String(hit.data.kind),
          zone: this.hitKindToZone(hit.data)
        }
      : null;
    const key = nextAim ? `${nextAim.kind}|${nextAim.label}` : '';
    if (key !== this.lastAimKey) {
      this.lastAimKey = key;
      this.currentAim = nextAim;
      this.emitControlState();
    }
  }

  public setUiOverlayInteracting(active: boolean): void {
    this.uiOverlayInteracting = active;
    if (active) {
      this.controls.enabled = false;
      this.isDraggingLook = false;
      this.hasPreClickSnapshot = false;
      this.clearHoverState();
    } else {
      this.controls.enabled = this.sceneMode === 'play' && this.controlMode === 'work';
    }
  }

  private handlePointerMove = (ev: PointerEvent): void => {
    if (this.uiOverlayInteracting || this.sceneMode !== 'play') return;
    if (this.proceduralLot?.getGrabbedBinId()) {
      this._fwdScratch.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
      const tx = this.camera.position.x + this._fwdScratch.x * this.grabDistance;
      const ty = this.camera.position.y + this._fwdScratch.y * this.grabDistance - 0.12;
      const tz = this.camera.position.z + this._fwdScratch.z * this.grabDistance;
      this.proceduralLot.updateGrabTarget(tx, ty, tz, 0.016);
      return;
    }
    if (this.controlMode === 'walk') {
      if (this.pointerLocked) {
        this.fpsCtrl.applyMouseDelta(ev.movementX || 0, ev.movementY || 0);
        return;
      }
      if (this.isDraggingLook) {
        const dx = ev.clientX - this.dragLastPos.x;
        const dy = ev.clientY - this.dragLastPos.y;
        this.dragLastPos = { x: ev.clientX, y: ev.clientY };
        this.fpsCtrl.applyMouseDelta(dx, dy);
      }
      return;
    }

    if (this.pendingWireDrag) {
      const wireRig = this.getActiveWireRig();
      if (wireRig) {
        const wd = this.pendingWireDrag;
        const moveDist = Math.hypot(ev.clientX - wd.startX, ev.clientY - wd.startY);
        if (!wd.active && moveDist > 5) {
          wd.active = true;
          this.controls.enabled = false;
          this.transitioningCam = false;
          this.renderer.domElement.style.cursor = 'grabbing';
          if (wd.isDetached) wireRig.beginWireDrag(wd.wireId, wd.lastPlanePos);
        }
        if (wd.active) {
          this.updatePointer(ev);
          this.raycaster.setFromCamera(this.pointer, this.camera);
          if (this.raycaster.ray.intersectPlane(this.wireDragPlane, this._wireDragPt)) {
            const res = wireRig.updateWireDrag(wd.wireId, this._wireDragPt, wd.lastPlanePos, this.latestSnapshot);
            wd.lastPlanePos.copy(this._wireDragPt);
            wd.snapNodeId = res.snapNodeId;
            if (res.snapNodeId && res.snapLabel) {
              this.callbacks.onHoverObject({
                label: `Drop to connect → ${res.snapLabel}`,
                kind: 'wire_snap',
                nodeId: res.snapNodeId,
                x: ev.clientX,
                y: ev.clientY
              });
            } else {
              this.callbacks.onHoverObject({
                label: wd.isDetached ? 'Release to tuck wire inside bay (or drop on glowing lug)' : 'Nudge wire slack aside',
                kind: 'wire',
                wireId: wd.wireId,
                x: ev.clientX,
                y: ev.clientY
              });
            }
          }
          return;
        }
        return;
      }
    }

    if (this.pendingPartDrag) {
      const swapCtrl = this.getActiveSwapController();
      if (swapCtrl) {
        const moveDist = Math.hypot(
          ev.clientX - this.pendingPartDrag.startX,
          ev.clientY - this.pendingPartDrag.startY
        );
        if (!this.pendingPartDrag.active && moveDist > 5) {
          this.pendingPartDrag.active = true;
          swapCtrl.beginDrag(this.pendingPartDrag.part as never, this.camera);
          this.callbacks.onPartSwapSelectChange?.(null);
          this.callbacks.onHoverObject(null);
          this.renderer.domElement.style.cursor = 'grabbing';
        }
        if (this.pendingPartDrag.active) {
          this.updatePointer(ev);
          this.raycaster.setFromCamera(this.pointer, this.camera);
          swapCtrl.updateDrag(this.raycaster, this.getActiveSwapColliderOpts());
          return;
        }
        return;
      }
    }

    this.updatePointer(ev);
    const hit = this.getHit();
    this.rig?.setHoveredKind(hit ? String(hit.data.kind) : null);
    const hoveredWireId = hit?.data.kind === 'wire' && typeof hit.data.wireId === 'string' ? hit.data.wireId : null;
    if (hoveredWireId && hoveredWireId !== this.lastHoveredWireId) {
      this.rig?.nudgeWire(hoveredWireId, 0.008);
    }
    this.lastHoveredWireId = hoveredWireId;
    if (hit) {
      this.renderer.domElement.style.cursor = 'pointer';
      this.callbacks.onHoverObject({
        label: String(hit.data.label || hit.data.kind),
        kind: String(hit.data.kind),
        nodeId: typeof hit.data.nodeId === 'string' ? hit.data.nodeId : undefined,
        wireId: typeof hit.data.wireId === 'string' ? hit.data.wireId : undefined,
        partId: typeof hit.data.partId === 'string' ? hit.data.partId : undefined,
        x: ev.clientX,
        y: ev.clientY
      });
    } else {
      this.renderer.domElement.style.cursor = 'grab';
      this.callbacks.onHoverObject(null);
    }
  };

  private pointerDownPos = { x: 0, y: 0 };
  private handlePointerDown = (ev: PointerEvent): void => {
    if (this.uiOverlayInteracting) return;
    this.pointerDownPos = { x: ev.clientX, y: ev.clientY };
    if (performance.now() < this.ignoreWorldClickUntil) {
      this.walkLockConsumedClick = true;
      this.hasPreClickSnapshot = false;
      this.isDraggingLook = false;
      return;
    }
    if (this.sceneMode === 'play' && this.controlMode === 'walk') {
      if (ev.button === 0 && !this.pointerLocked) {
        this.walkLockConsumedClick = true;
        if (!this.isTouchOrMobile()) {
          this.requestWalkPointerLock();
        }
        this.isDraggingLook = true;
        this.dragLastPos = { x: ev.clientX, y: ev.clientY };
      } else if (ev.button === 0 && this.pointerLocked) {
        this.walkLockConsumedClick = false;
        if (this.proceduralLot?.isActive()) {
          this.pointer.set(0, 0);
          const aimHit = this.getHit();
          if (aimHit?.data.kind === 'clutter_bin' && typeof aimHit.data.binId === 'string') {
            this.proceduralLot.grabBin(aimHit.data.binId);
            this.grabDistance = 1.65;
            this.callbacks.onHoverObject(null);
            return;
          }
        }
      }
      return;
    }
    if (this.sceneMode === 'play' && this.controlMode === 'work') {
      if (ev.button === 2) {
        this.hasPreClickSnapshot = false;
        return;
      }
      if (ev.button === 1) {
        ev.preventDefault();
        return;
      }
      if (ev.button === 0) {
        if (this.proceduralLot?.isActive() && this.movementInputEnabled) {
          this.updatePointer(ev);
          const binHit = this.getHit();
          if (binHit?.data.kind === 'clutter_bin' && typeof binHit.data.binId === 'string') {
            this.proceduralLot.grabBin(binHit.data.binId);
            this.grabDistance = 2.4;
            this.controls.enabled = false;
            this.transitioningCam = false;
            this.hasPreClickSnapshot = false;
            this.renderer.domElement.style.cursor = 'grabbing';
            return;
          }
        }
        const swapCtrl = this.getActiveSwapController();
        const wireRig = this.getActiveWireRig();
        if (this.movementInputEnabled && (swapCtrl || wireRig)) {
          this.updatePointer(ev);
          const downHit = this.getHit();
          if (
            swapCtrl &&
            downHit?.data.kind === 'staged_new_part' &&
            typeof downHit.data.part === 'string' &&
            swapCtrl.hasPart(downHit.data.part)
          ) {
            this.pendingPartDrag = {
              part: downHit.data.part as SwappablePartKey,
              startX: ev.clientX,
              startY: ev.clientY,
              active: false
            };
            this.transitioningCam = false;
            this.controls.enabled = false;
            this.hasPreClickSnapshot = false;
            return;
          }
          const isPitco = this.activeApplianceKind === 'pitco_sg14';
          const bayOpen = isPitco
            ? Boolean(this.latestSnapshot?.fryer?.doorOpen)
            : Boolean(this.latestSnapshot?.workspace.elecPanelRemoved);
          const meterHeld = Boolean(this.latestSnapshot?.workspace.activeToolId?.startsWith('meter_'));
          if (
            wireRig &&
            bayOpen &&
            !meterHeld &&
            (downHit?.data.kind === 'wire' || downHit?.data.kind === 'wire_batch') &&
            typeof downHit.data.wireId === 'string'
          ) {
            const planeZ = isPitco && this.pitcoRig ? this.pitcoRig.getWireDragPlaneZ() : 0.352;
            this.wireDragPlane.setComponents(0, 0, 1, -planeZ);
            this.raycaster.setFromCamera(this.pointer, this.camera);
            if (this.raycaster.ray.intersectPlane(this.wireDragPlane, this._wireDragPt)) {
              const wid = downHit.data.wireId;
              this.pendingWireDrag = {
                wireId: wid,
                isDetached: wireRig.isWireDetached(wid),
                startX: ev.clientX,
                startY: ev.clientY,
                active: false,
                snapNodeId: null,
                lastPlanePos: this._wireDragPt.clone(),
                downHitData: downHit.data
              };
              this.preClickCamPos.copy(this.camera.position);
              this.preClickTarget.copy(this.controls.target);
              this.hasPreClickSnapshot = true;
              return;
            }
          }
        }
        this.preClickCamPos.copy(this.camera.position);
        this.preClickTarget.copy(this.controls.target);
        this.hasPreClickSnapshot = true;
      }
    }
  };

  private cancelWireDrag(): void {
    if (!this.pendingWireDrag) return;
    const wd = this.pendingWireDrag;
    this.pendingWireDrag = null;
    if (wd.active) {
      this.getActiveWireRig()?.endWireDrag(wd.wireId, false);
    }
    this.partOverlay?.setStyle(this.highlightColorHex, this.highlightBrightness);
    this.controls.enabled = this.sceneMode === 'play' && this.controlMode === 'work';
    this.renderer.domElement.style.cursor = 'grab';
  }

  private handlePointerLeave = (): void => {
    this.clearHoverState();
  };

  private handlePointerCancel = (): void => {
    this.isDraggingLook = false;
    this.hasPreClickSnapshot = false;
    this.walkLockConsumedClick = false;
    this.clearHoverState();
    this.cancelPartDrag();
    this.cancelWireDrag();
  };

  private handlePointerUp = (ev: PointerEvent): void => {
    if (this.uiOverlayInteracting) return;
    this.isDraggingLook = false;
    if (this.proceduralLot?.getGrabbedBinId()) {
      const grabbedId = this.proceduralLot.getGrabbedBinId()!;
      const holdDist = Math.hypot(ev.clientX - this.pointerDownPos.x, ev.clientY - this.pointerDownPos.y);
      this._fwdScratch.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
      if (holdDist <= 6) {
        this.proceduralLot.releaseGrab({ x: 0, y: 0, z: 0 });
        this.proceduralLot.kickBin(grabbedId, this._fwdScratch.x, this._fwdScratch.z, 3.6);
        this.emitBinClatter(3.6);
      } else {
        this.proceduralLot.releaseGrab();
      }
      this.controls.enabled = this.sceneMode === 'play' && this.controlMode === 'work';
      this.renderer.domElement.style.cursor = this.controlMode === 'walk' ? 'crosshair' : 'grab';
      this.hasPreClickSnapshot = false;
      return;
    }
    if (this.pendingWireDrag) {
      const wireRig = this.getActiveWireRig();
      const wd = this.pendingWireDrag;
      this.pendingWireDrag = null;
      this.partOverlay?.setStyle(this.highlightColorHex, this.highlightBrightness);
      this.controls.enabled = this.sceneMode === 'play' && this.controlMode === 'work';
      this.renderer.domElement.style.cursor = 'grab';
      if (wd.active) {
        const snapped = Boolean(wd.isDetached && wd.snapNodeId);
        wireRig?.endWireDrag(wd.wireId, snapped);
        if (snapped && wd.snapNodeId) {
          this.callbacks.onWireDropLand?.(wd.wireId, wd.snapNodeId);
        }
        this.callbacks.onHoverObject(null);
        this.hasPreClickSnapshot = false;
        return;
      }
      this.callbacks.onHoverObject(null);
      this.hasPreClickSnapshot = false;
      this.callbacks.onClickObject(wd.downHitData, ev.shiftKey, ev.button);
      return;
    }

    if (this.pendingPartDrag) {
      const swapCtrl = this.getActiveSwapController();
      const drag = this.pendingPartDrag;
      this.pendingPartDrag = null;
      this.controls.enabled = this.sceneMode === 'play' && this.controlMode === 'work';
      this.renderer.domElement.style.cursor = 'grab';
      if (swapCtrl) {
        if (drag.active) {
          swapCtrl.endDrag(
            this.getActiveSwapColliderOpts(),
            (p) => this.callbacks.onPartSwapInstall?.(p),
            (cue, p) => this.callbacks.onPartSwapCue?.(cue, p)
          );
        } else {
          const curSel = swapCtrl.getSelectedPart();
          const nextSel = curSel === drag.part ? null : drag.part;
          swapCtrl.setSelectedPart(nextSel as never);
          this.callbacks.onPartSwapSelectChange?.(nextSel);
        }
      }
      this.hasPreClickSnapshot = false;
      return;
    }
    if (performance.now() < this.ignoreWorldClickUntil) {
      this.hasPreClickSnapshot = false;
      this.walkLockConsumedClick = false;
      return;
    }
    if (this.sceneMode !== 'play') {
      this.hasPreClickSnapshot = false;
      return;
    }

    if (this.controlMode === 'walk') {
      this.hasPreClickSnapshot = false;
      if (this.walkLockConsumedClick || !this.pointerLocked) {
        this.walkLockConsumedClick = false;
        return;
      }
      this.pointer.set(0, 0);
      const hit = this.getHit();
      if (hit?.data) {
        if (hit.data.kind === 'yard_gate' && this.proceduralLot) {
          const open = this.proceduralLot.toggleGate();
          this.callbacks.onGateToggle?.(open);
          this.callbacks.onHoverObject(null);
          return;
        }
        if ((hit.data.kind === 'keypad_box' || hit.data.kind === 'commercial_door') && this.proceduralLot) {
          if (!this.proceduralLot.isDoorUnlocked()) {
            const code = this.proceduralLot.getLot()?.entryObstacle.accessCode ?? '0000';
            this.callbacks.onOpenKeypad?.(code);
          }
          this.callbacks.onHoverObject(null);
          return;
        }
        this.callbacks.onClickObject(hit.data, ev.shiftKey, ev.button);
      }
      return;
    }

    if (ev.button === 1 || ev.button === 2) {
      this.hasPreClickSnapshot = false;
      return;
    }

    const dist = Math.hypot(ev.clientX - this.pointerDownPos.x, ev.clientY - this.pointerDownPos.y);
    const shouldRestorePreClick = ev.button === 0 && dist <= 7 && this.hasPreClickSnapshot;
    const savedValid = this.hasPreClickSnapshot;
    this.hasPreClickSnapshot = false;
    if (dist > 7) return; // Dragged to orbit camera

    this.updatePointer(ev);
    const hit = this.getHit();
    if (hit?.data) {
      if (shouldRestorePreClick && savedValid) {
        this.camera.position.copy(this.preClickCamPos);
        this.controls.target.copy(this.preClickTarget);
        this.controls.update();
      }
      if (hit.data.kind === 'wire' && typeof hit.data.wireId === 'string') {
        this.rig?.nudgeWire(hit.data.wireId, 0.022);
      }
      if (hit.data.kind === 'yard_gate' && this.proceduralLot) {
        const open = this.proceduralLot.toggleGate();
        this.callbacks.onGateToggle?.(open);
        this.callbacks.onHoverObject(null);
        return;
      }
      if ((hit.data.kind === 'keypad_box' || hit.data.kind === 'commercial_door') && this.proceduralLot) {
        if (!this.proceduralLot.isDoorUnlocked()) {
          const code = this.proceduralLot.getLot()?.entryObstacle.accessCode ?? '0000';
          this.callbacks.onOpenKeypad?.(code);
        }
        this.callbacks.onHoverObject(null);
        return;
      }
      this.callbacks.onClickObject(hit.data, ev.shiftKey, ev.button);
      const hk = String(hit.data.kind ?? '');
      if (hk === 'bag_ring' || hk === 'screw' || hk === 'screw_hole' || hk === 'tray_screw' || hk === 'panel' || hk === 'bag_tool' || hk === 'loto_hasp' || hk === 'fuse_ghost_socket' || hk === 'part_ghost_socket') {
        this.callbacks.onHoverObject(null);
      }
    }
  };

  private handlePointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    if (this.pointerLocked) {
      this.clearHoverState();
      this.renderer.domElement.style.cursor = 'none';
    } else if (this.controlMode === 'walk') {
      this.renderer.domElement.style.cursor = 'crosshair';
    }
    this.emitControlState();
  };

  private handleKeyDown = (ev: KeyboardEvent): void => {
    if (this.sceneMode !== 'play' || !this.movementInputEnabled) return;
    const t = ev.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return;

    const k = ev.key.toLowerCase();
    if (this.controlMode === 'walk') {
      if (k === 'c' && !ev.repeat) {
        this.toggleCrouch();
        return;
      }
      if (this.fpsCtrl.setKey(ev.key, true) && ev.key.startsWith('Arrow')) {
        ev.preventDefault();
      }
      return;
    }

    if (this.controlMode === 'work') {
      if (k === 'w' || k === 'arrowup') {
        this.workPanKeys.up = true;
        if (ev.key.startsWith('Arrow')) ev.preventDefault();
      } else if (k === 's' || k === 'arrowdown') {
        this.workPanKeys.down = true;
        if (ev.key.startsWith('Arrow')) ev.preventDefault();
      } else if (k === 'a' || k === 'arrowleft') {
        this.workPanKeys.left = true;
        if (ev.key.startsWith('Arrow')) ev.preventDefault();
      } else if (k === 'd' || k === 'arrowright') {
        this.workPanKeys.right = true;
        if (ev.key.startsWith('Arrow')) ev.preventDefault();
      }
    }
  };

  private handleKeyUp = (ev: KeyboardEvent): void => {
    this.fpsCtrl.setKey(ev.key, false);
    const k = ev.key.toLowerCase();
    if (k === 'w' || k === 'arrowup') this.workPanKeys.up = false;
    else if (k === 's' || k === 'arrowdown') this.workPanKeys.down = false;
    else if (k === 'a' || k === 'arrowleft') this.workPanKeys.left = false;
    else if (k === 'd' || k === 'arrowright') this.workPanKeys.right = false;
  };

  private handleContextMenu = (ev: MouseEvent): void => {
    ev.preventDefault();
  };

  private handleGlobalPointerRelease = (ev: PointerEvent): void => {
    if (this.pendingPartDrag && (ev.button === 0 || ev.type === 'pointercancel')) {
      const swapCtrl = this.getActiveSwapController();
      if (this.pendingPartDrag.active && ev.type === 'pointerup' && swapCtrl) {
        this.pendingPartDrag = null;
        this.controls.enabled = this.sceneMode === 'play' && this.controlMode === 'work';
        this.renderer.domElement.style.cursor = 'grab';
        swapCtrl.endDrag(
          this.getActiveSwapColliderOpts(),
          (p) => this.callbacks.onPartSwapInstall?.(p),
          (cue, p) => this.callbacks.onPartSwapCue?.(cue, p)
        );
      } else {
        this.cancelPartDrag();
      }
    }
  };

  private bindEvents(): void {
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
    window.addEventListener('blur', this.handleWindowBlur);
    window.addEventListener('pointerup', this.handleGlobalPointerRelease);
    window.addEventListener('pointercancel', this.handleGlobalPointerRelease);
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        if (this.resizeRafId !== null) return;
        this.resizeRafId = window.requestAnimationFrame(() => {
          this.resizeRafId = null;
          this.handleResize();
        });
      });
      this.resizeObserver.observe(this.container);
    }
    this.attachCanvasListeners(this.renderer.domElement);
  }

  public setSnapshot(snap: SimSnapshot): void {
    this.latestSnapshot = snap;
    const nextKind = getApplianceKind(snap.applianceId);
    if (this.rig && nextKind !== this.activeApplianceKind) {
      this.setActiveApplianceKind(nextKind);
    }
    if (snap.environment && this.rig) {
      const env = snap.environment;
      const key = `${nextKind}|${env.seed}|${env.propertySeed ?? ''}|${env.lotKind ?? ''}|${env.layoutPreset}|${env.season}|${env.timeOfDay}|${env.weather}|${env.cityId ?? ''}|${env.districtId ?? ''}|${env.condenserPlacement ?? ''}|${env.ladderType ?? ''}`;
      if (key !== this.lastEnvKey) {
        this.lastEnvKey = key;
        this.applyScenarioEnvironment(env);
      }
    }
  }

  public setVisualOptions(opts: { xray: boolean; flir: boolean; colorblind: boolean }): void {
    this.visualOptions = opts;
  }

  public setToolDeployment(opts: {
    meter: boolean;
    manifold: boolean;
    meterId: string;
    manifoldId: string;
  }): void {
    this.toolDeploy = opts;
  }

  public resetWorkspaceForNewTicket(ticket: {
    ticketId: string;
    applianceId?: string;
    isOnboarding?: boolean;
    careerTier?: number;
  }): void {
    if (ticket.applianceId && this.rig) {
      this.setActiveApplianceKind(getApplianceKind(ticket.applianceId));
    }
    this.toolDeploy = {
      ...this.toolDeploy,
      meter: false,
      manifold: false
    };
    this.lastHoveredWireId = null;
    this.latestSnapshot = null;
    this.cancelPartDrag();
    this.cancelWireDrag();
    this.callbacks.onPartSwapSelectChange?.(null);
    this.callbacks.onHoverObject(null);
    this.setHighlightTarget({ kind: 'none', targetId: null, label: null });
    this.meterActor?.reset();
    this.manifoldActor?.reset();
    this.bagActor?.reset();
    for (const adapter of this.applianceAdapters.values()) {
      adapter.resetForNewTicket();
    }
    this.setVisualSeed(ticket.ticketId, {
      isOnboarding: !!ticket.isOnboarding,
      careerTier: ticket.careerTier ?? 1
    });
    this.lastShadowKey = '';
    this.lastEnvKey = '';
    this.lastSpawnedLotKey = '';
    this.proceduralLot?.deactivate();
    this.arrivalReached = true;
    this.callbacks.onLotChanged?.(null);
    this.lastProjEmitKey = '';
    this.renderer.shadowMap.needsUpdate = true;
  }

  public stowAllTools(): void {
    this.toolDeploy = {
      ...this.toolDeploy,
      meter: false,
      manifold: false
    };
    this.meterActor?.reset();
    this.manifoldActor?.reset();
    this.lastShadowKey = '';
    this.renderer.shadowMap.needsUpdate = true;
  }

  public pulseManifoldWheel(side: 'low' | 'high'): void {
    this.manifoldActor?.pulseWheel(side);
  }

  public triggerPanelRattle(panel: 'elec' | 'top' = 'elec'): void {
    this.rig?.triggerPanelRattle(panel);
  }

  public captureViewportSnapshot(): string | null {
    if (this.contextLost || !this.renderer?.domElement) return null;
    try {
      // PreserveDrawingBuffer is false for mobile perf -> render synchronously right before copying!
      this.renderer.render(this.scene, this.camera);
      const src = this.renderer.domElement;
      const maxW = 800;
      const maxH = 500;
      const aspect = src.width / Math.max(1, src.height);
      let tw = maxW;
      let th = Math.round(maxW / aspect);
      if (th > maxH) {
        th = maxH;
        tw = Math.round(maxH * aspect);
      }
      if (!this.photoCanvas) {
        this.photoCanvas = document.createElement('canvas');
        this.photoCtx = this.photoCanvas.getContext('2d');
      }
      if (!this.photoCanvas || !this.photoCtx) return null;
      this.photoCanvas.width = Math.max(1, tw);
      this.photoCanvas.height = Math.max(1, th);
      this.photoCtx.drawImage(src, 0, 0, this.photoCanvas.width, this.photoCanvas.height);
      return this.photoCanvas.toDataURL('image/jpeg', 0.85);
    } catch {
      return null;
    }
  }

  public getActiveWorkZone(): CameraPresetKey | null {
    return this.activeWorkZone;
  }

  public setStepSimHook(fn: (dtMs: number) => void): void {
    this.stepSimHook = fn;
  }

  public setAudioTelemetryGetter(fn: () => number): void {
    this.audioTelemetryGetter = fn;
  }

  public triggerMicroImpulse(ampPx = 1.5, durationMs = 40): void {
    this.shakeAmp = ampPx * 0.002;
    this.shakeTimeLeft = durationMs / 1000;
  }

  public setSceneMode(mode: SceneMode): void {
    if (mode === 'play') this.ensureJobsiteReady();
    this.clearHoverState();
    this.sceneMode = mode;
    const isMenu = mode === 'menu';
    this.menuEnv.root.visible = isMenu;
    this.jobsiteGroup.visible = !isMenu;
    this.weatherParticles?.setWeather(
      this.atmosphereCtrl.getEnvironment().weather,
      !isMenu && this.activeApplianceKind !== 'pitco_sg14'
    );
    this.scene.background = isMenu ? this.menuBg : this.jobsiteBg;
    this.transitioningCam = false;
    this.fpsCtrl.clearKeys();
    this.clearWorkPanKeys();
    this.hasPreClickSnapshot = false;

    if (this.resolvedConfig) {
      this.lightingRig.applyPreset(
        this.renderer,
        this.scene,
        this.sunLight,
        this.hemiLight,
        this.resolvedConfig,
        mode,
        this.jobsiteFog,
        this.menuFog
      );
      applyVariationToSceneLighting(
        this.currentVariation,
        this.sunLight,
        this.hemiLight,
        this.jobsiteBg,
        this.jobsiteFog,
        this.scene,
        mode,
        this.resolvedConfig.useFog
      );
      if (this.activeApplianceKind === 'pitco_sg14') {
        this.jobsiteBg.setHex(0x28303b);
        this.jobsiteFog.color.setHex(0x28303b);
        if (mode === 'play') {
          this.scene.background = this.jobsiteBg;
          this.scene.fog = this.resolvedConfig.useFog ? this.jobsiteFog : null;
        }
      }
    } else {
      this.scene.fog = isMenu ? this.menuFog : this.jobsiteFog;
      this.renderer.toneMappingExposure = isMenu ? 1.12 : 1.05;
    }

    if (isMenu) {
      this.cancelPartDrag();
      this.callbacks.onPartSwapSelectChange?.(null);
      this.exitPointerLockSafe();
      this.controls.enabled = false;
      this.currentAim = null;
      this.lastAimKey = '';
      this.callbacks.onHoverObject(null);
      this.renderer.domElement.style.cursor = 'default';
      this.menuEnv.getCameraPose(this.camera.aspect, this.elapsedSec, this.menuCamPos, this.menuCamTarget);
      this.camera.position.copy(this.menuCamPos);
      this.camera.lookAt(this.menuCamTarget);
      this.renderer.shadowMap.needsUpdate = true;
      this.emitControlState();
    } else {
      const presetTable = this.getActivePresetTable();
      const p = presetTable.exterior;
      if (!this.isTouchOrMobile()) {
        // Desktop starts directly in First-Person Walk Mode!
        this.controlMode = 'walk';
        this.controls.enabled = false;
        const activeAdapter = this.getActiveAdapter();
        const walkBounds = activeAdapter?.getWalkBounds() ?? null;
        const spawn = activeAdapter?.getWalkSpawnPose() ?? null;
        if (spawn) {
          this.fpsCtrl.position.set(spawn.position[0], spawn.position[1], spawn.position[2]);
          this.fpsCtrl.yaw = spawn.yaw;
          this.fpsCtrl.pitch = spawn.pitch;
          this.fpsCtrl.clampToBounds(walkBounds);
        } else {
          this.fpsCtrl.resetToDefaultSpawn(walkBounds);
        }
        this.fpsCtrl.applyToCamera(this.camera, 0);
        this.renderer.domElement.style.cursor = 'crosshair';
      } else {
        // Mobile / touch falls back cleanly to tap-to-focus OrbitControls
        this.controlMode = 'work';
        this.controls.enabled = true;
        if (p) {
          this.camera.position.set(p[0], p[1], p[2]);
          this.controls.target.set(p[3], p[4], p[5]);
          this.camPosGoal.set(p[0], p[1], p[2]);
          this.camTargetGoal.set(p[3], p[4], p[5]);
          this.controls.update();
        }
        this.renderer.domElement.style.cursor = 'grab';
      }
      this.lastShadowKey = '';
      this.renderer.shadowMap.needsUpdate = true;
      this.emitControlState();
    }
  }

  public requestWalkPointerLock(): void {
    try {
      const el = this.renderer.domElement as HTMLCanvasElement & {
        requestPointerLock?: () => Promise<void> | void;
      };
      const maybePromise = el.requestPointerLock?.();
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(() => {
          // Headless / sandbox browsers may reject pointer lock; drag-look fallback stays active.
        });
      }
    } catch {
      // Ignore pointer lock rejection cleanly
    }
  }

  private exitPointerLockSafe(): void {
    try {
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
    } catch {
      // ignore
    }
  }

  public setMovementInputEnabled(enabled: boolean): void {
    this.movementInputEnabled = enabled;
    if (!enabled) {
      this.fpsCtrl.clearKeys();
      this.clearWorkPanKeys();
      this.exitPointerLockSafe();
    }
  }

  public enterWorkMode(preset?: CameraPresetKey): void {
    this.clearHoverState();
    if (!this.isEntryObstacleLocked()) {
      this.markArrivalReached();
    }
    this.controlMode = 'work';
    this.fpsCtrl.clearKeys();
    this.clearWorkPanKeys();
    this.exitPointerLockSafe();
    this.pointerLocked = false;
    this.controls.enabled = true;
    this.currentAim = null;
    this.lastAimKey = '';
    this.renderer.domElement.style.cursor = 'grab';
    if (preset) {
      this.activeWorkZone = preset;
      const p = this.getActivePresetTable()[preset];
      if (p) {
        this.camPosGoal.set(p[0], p[1], p[2]);
        this.camTargetGoal.set(p[3], p[4], p[5]);
        this.transitioningCam = true;
      }
    } else {
      this.camera.getWorldDirection(this._fwdScratch);
      this.controls.target.copy(this.camera.position).addScaledVector(this._fwdScratch, 0.85);
      this.controls.update();
    }
    this.emitControlState();
  }

  public enterWalkMode(): void {
    this.clearWorkPanKeys();
    this.hasPreClickSnapshot = false;
    this.controlMode = 'walk';
    this.transitioningCam = false;
    this.controls.enabled = false;
    this.clearHoverState();
    const activeAdapter = this.getActiveAdapter();
    const walkBounds = activeAdapter?.getWalkBounds() ?? null;
    const isOutdoor = this.activeApplianceKind !== 'pitco_sg14';
    this.fpsCtrl.setPoseFromCamera(this.camera, 0.55, walkBounds, isOutdoor);
    this.renderer.domElement.style.cursor = this.pointerLocked ? 'none' : 'crosshair';
    this.emitControlState();
  }

  public toggleCrouch(): void {
    if (this.controlMode !== 'walk') return;
    this.fpsCtrl.toggleCrouch();
    this.emitControlState();
  }

  private emitBinClatter(speed: number): void {
    const now = performance.now();
    if (now - this.lastBinClatterMs < 110) return;
    this.lastBinClatterMs = now;
    this.callbacks.onBinClatter?.(speed);
  }

  public unlockEntryObstacle(): boolean {
    if (!this.proceduralLot?.isActive()) return false;
    const lot = this.proceduralLot.getLot();
    if (!lot) return false;
    if (lot.entryObstacle.kind === 'yard_gate') {
      this.proceduralLot.setGateOpen(true);
      this.callbacks.onGateToggle?.(true);
      return true;
    }
    const ok = this.proceduralLot.unlockDoor();
    if (ok) this.callbacks.onGateToggle?.(true);
    return ok;
  }

  public toggleGate(): boolean {
    if (!this.proceduralLot?.isActive()) return false;
    const open = this.proceduralLot.toggleGate();
    this.callbacks.onGateToggle?.(open);
    return open;
  }

  public isEntryObstacleLocked(): boolean {
    if (!this.proceduralLot?.isActive()) return false;
    const lot = this.proceduralLot.getLot();
    if (!lot || lot.isPitcoInterior) return false;
    return lot.entryObstacle.kind === 'yard_gate'
      ? !this.proceduralLot.isGateOpen()
      : !this.proceduralLot.isDoorUnlocked();
  }

  public markArrivalReached(): void {
    if (this.arrivalReached) return;
    this.arrivalReached = true;
    this.callbacks.onArrivalReached?.();
  }

  public climbToRoof(onRoof = true): boolean {
    const wl = this.proceduralLot?.getLot()?.walkinLayout;
    if (!wl) {
      this.setCameraPreset(onRoof ? 'compressor' : 'exterior');
      return true;
    }
    const tgt = wl.roofUnits.find((u) => u.isTarget);
    this.exitPointerLockSafe();
    this.pointerLocked = false;
    this.transitioningCam = false;
    this.proceduralLot?.setInteriorWorkModeCulled(false);
    this.controlMode = 'work';
    this.controls.enabled = true;
    this.renderer.domElement.style.cursor = 'grab';
    if (onRoof && tgt) {
      if (!this.arrivalReached) {
        this.arrivalReached = true;
        this.callbacks.onArrivalReached?.();
      }
      this.activeWorkZone = 'compressor';
      this.camera.position.set(tgt.x + 1.55, tgt.y + 1.25, tgt.z + 1.85);
      this.controls.target.set(tgt.x, tgt.y + 0.35, tgt.z);
      this.controls.update();
      this.emitControlState();
    } else {
      this.setCameraPreset('exterior');
      this.emitControlState();
    }
    return true;
  }

  public interactAimedOrEnterWork(): CameraPresetKey | 'service_van' | 'yard_gate' | 'keypad_box' | 'clutter_bin' | 'blocked_entry' | 'van_ladder_stowed' | 'ladder_drop_zone' | 'roof_ladder' | 'rooftop_decoy' | 'walkin_door' | 'walkin_panel' | 'fryer_door' | null {
    if (this.controlMode !== 'walk') return null;
    this.updateCenterAim();
    if (this.currentAim?.kind === 'yard_gate' && this.proceduralLot) {
      const open = this.proceduralLot.toggleGate();
      this.callbacks.onGateToggle?.(open);
      return 'yard_gate';
    }
    if (
      (this.currentAim?.kind === 'walkin_door' ||
        this.currentAim?.kind === 'walkin_panel' ||
        this.currentAim?.kind === 'fryer_door') &&
      this.currentAim
    ) {
      const aimKind = this.currentAim.kind;
      this.pointer.set(0, 0);
      const aimHit = this.getHit();
      if (aimHit?.data) {
        this.callbacks.onClickObject(aimHit.data, false, 0);
        return aimKind;
      }
    }
    if (
      (this.currentAim?.kind === 'van_ladder_stowed' ||
        this.currentAim?.kind === 'ladder_drop_zone' ||
        this.currentAim?.kind === 'roof_ladder' ||
        this.currentAim?.kind === 'rooftop_decoy') &&
      this.currentAim
    ) {
      const aimKind = this.currentAim.kind;
      const aimLabel = this.currentAim.label;
      const aimUnitId = (this.currentAim as { unitId?: string }).unitId;
      this.callbacks.onClickObject(
        {
          kind: aimKind,
          label: aimLabel,
          unitId: aimUnitId
        },
        false,
        0
      );
      return aimKind;
    }
    if ((this.currentAim?.kind === 'keypad_box' || this.currentAim?.kind === 'commercial_door') && this.proceduralLot) {
      if (!this.proceduralLot.isDoorUnlocked()) {
        this.callbacks.onOpenKeypad?.(this.proceduralLot.getLot()?.entryObstacle.accessCode ?? '0000');
      }
      return 'keypad_box';
    }
    if (this.currentAim?.kind === 'clutter_bin' && this.proceduralLot) {
      this.pointer.set(0, 0);
      const hit = this.getHit();
      if (hit?.data.binId && typeof hit.data.binId === 'string') {
        this._fwdScratch.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
        this.proceduralLot.kickBin(hit.data.binId, this._fwdScratch.x, this._fwdScratch.z, 3.8);
        this.emitBinClatter(3.8);
      }
      return 'clutter_bin';
    }
    const isPitco = this.activeApplianceKind === 'pitco_sg14';
    const zone = this.currentAim?.zone ?? this.fpsCtrl.getNearestWorkZone({ isPitco });
    if (!zone) return null;
    if (zone === 'service_van') {
      this.exitPointerLockSafe();
      this.pointerLocked = false;
      this.emitControlState();
      this.callbacks.onOpenVanParts?.();
      return 'service_van';
    }
    if (!this.arrivalReached && this.isEntryObstacleLocked()) {
      return 'blocked_entry';
    }
    this.enterWorkMode(zone);
    return zone;
  }

  public setCameraPreset(key: CameraPresetKey): CameraPresetKey {
    this.clearHoverState();
    let targetKey: CameraPresetKey = key;
    if (
      this.activeApplianceKind === 'pitco_sg14' &&
      key === 'burners' &&
      this.latestSnapshot?.fryer &&
      !this.latestSnapshot.fryer.doorOpen
    ) {
      if (this.latestSnapshot.workspace?.requireManualDoorOpen) {
        // Respect onboarding manual door-open step: frame door handle & highlight instead of zooming into louvers
        targetKey = 'control_bay';
        this.activeWorkZone = 'control_bay';
        this.setHighlightTarget({
          kind: 'macro',
          targetId: 'fryer_door',
          label: 'Open Control Door First',
          style: 'default',
          camPreset: 'control_bay'
        });
      } else {
        // Auto-open the Pitco door smoothly so the burners view sees straight inside the bay
        this.callbacks.onClickObject(
          { kind: 'fryer_door', label: 'Pitco SG14 Front Control Door' },
          false,
          0
        );
      }
    }
    if (targetKey === 'van') {
      const lot = this.proceduralLot?.getLot();
      const vx = lot ? lot.vanPose.x : -2.6;
      const vz = lot ? lot.vanPose.z : 2.8;
      const spx = lot ? lot.spawnPose.x : -1.2;
      const spz = lot ? lot.spawnPose.z : 3.2;
      this.activeWorkZone = 'van';
      this.proceduralLot?.setInteriorWorkModeCulled(false);
      if (this.controlMode === 'walk') {
        this.enterWorkMode();
      }
      this.camPosGoal.set(spx + (spx > vx ? 1.8 : -1.8), 2.1, spz + 1.4);
      this.camTargetGoal.set(vx, 0.9, vz);
      this.transitioningCam = true;
      return 'van';
    }
    const isCloseBayPreset =
      targetKey === 'electrical' ||
      targetKey === 'meter' ||
      targetKey === 'disconnect' ||
      targetKey === 'valves' ||
      targetKey === 'gauges' ||
      targetKey === 'compressor' ||
      targetKey === 'control_bay' ||
      targetKey === 'gas_valve' ||
      targetKey === 'burners';
    this.proceduralLot?.setInteriorWorkModeCulled(isCloseBayPreset);
    const p = this.getActivePresetTable()[targetKey];
    if (!p) return this.activeWorkZone ?? targetKey;
    this.activeWorkZone = targetKey;
    if (this.controlMode === 'walk') {
      this.enterWorkMode(targetKey);
      return targetKey;
    }
    this.camPosGoal.set(p[0], p[1], p[2]);
    this.camTargetGoal.set(p[3], p[4], p[5]);
    this.transitioningCam = true;
    return targetKey;
  }

  public getStats(): DebugStats {
    return {
      sceneMode: this.sceneMode,
      controlMode: this.controlMode,
      crouched: this.fpsCtrl.crouched,
      pointerLocked: this.pointerLocked,
      playerPos: [
        Number(this.fpsCtrl.position.x.toFixed(2)),
        Number(this.fpsCtrl.position.y.toFixed(2)),
        Number(this.fpsCtrl.position.z.toFixed(2))
      ],
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      geometries: this.renderer.info.memory.geometries,
      textures: this.renderer.info.memory.textures,
      glbFallbackCount: this.modelRegistry?.getFallbackStats().glbFallbackCount ?? 0,
      activeAmbientLoops: this.audioTelemetryGetter ? this.audioTelemetryGetter() : 0,
      fps: Math.round(this.fps),
      hardwareTier: this.hardwareProfile.tier,
      gpuLabel: this.hardwareProfile.gpuLabel,
      graphicsQuality: this.graphicsQuality,
      resolvedPreset: this.resolvedConfig?.preset ?? 'balanced',
      cameraTarget: [
        Number(this.controls.target.x.toFixed(3)),
        Number(this.controls.target.y.toFixed(3)),
        Number(this.controls.target.z.toFixed(3))
      ],
      lodMode: this.lodMode,
      effectiveLodScale: Number(this.getEffectiveLodScale().toFixed(2)),
      contextLost: this.contextLost
    };
  }

  private exposeDebugHarness(): void {
    const dbg: Record<string, unknown> = {
      getStats: () => this.getStats(),
      getCameraPos: () => [
        Number(this.camera.position.x.toFixed(3)),
        Number(this.camera.position.y.toFixed(3)),
        Number(this.camera.position.z.toFixed(3))
      ],
      getSceneMode: () => this.sceneMode,
      getSnapshot: () => this.latestSnapshot,
      setCameraPreset: (k: CameraPresetKey) => this.setCameraPreset(k),
      setControlMode: (m: ControlMode) => (m === 'walk' ? this.enterWalkMode() : this.enterWorkMode()),
      enterWorkMode: (preset?: CameraPresetKey) => this.enterWorkMode(preset),
      enterWalkMode: () => this.enterWalkMode(),
      toggleCrouch: () => this.toggleCrouch(),
      setGraphicsQuality: (q: GraphicsQuality) => this.setGraphicsQuality(q),
      setMouseSensitivity: (s: number) => this.setMouseSensitivity(s),
      armWorldClickGuard: (ms = 180) => this.armWorldClickGuard(ms),
      stepSim: (dtMs: number) => this.stepSimHook?.(dtMs),
      triggerContextLoss: () => this.handleContextLost(new Event('webglcontextlost')),
      inspectParts: () => Array.from(this.getActiveAdapter()?.getTerminalAnchors().keys() ?? []),
      getHighlightState: () => {
        const toolGlow = this.bagActor?.getActiveToolGlowInfo() ?? {
          toolId: null,
          meshVisible: false,
          matCount: 0,
          emissiveIntensity: 0,
          colorHex: this.highlightColorHex
        };
        const rigGlow =
          this.activeApplianceKind === 'pitco_sg14'
            ? (this.pitcoRig?.getActiveEmissiveGlowInfo() ?? { matCount: 0, emissiveIntensity: 0 })
            : (this.rig?.getActiveEmissiveGlowInfo() ?? { targetKey: null, matCount: 0, emissiveIntensity: 0 });
        const toolGlowVisible = toolGlow.meshVisible && toolGlow.emissiveIntensity > 0;
        const meterDialActive = this.highlightSpec.kind === 'micro' && this.highlightSpec.targetId === 'meter_dial';
        const directEmissiveActive = toolGlowVisible || rigGlow.emissiveIntensity > 0 || meterDialActive;
        const directEmissiveIntensity = toolGlowVisible
          ? toolGlow.emissiveIntensity
          : rigGlow.emissiveIntensity > 0
            ? rigGlow.emissiveIntensity
            : meterDialActive
              ? 1
              : 0;
        return {
          kind: this.highlightSpec.kind,
          targetId: this.highlightSpec.targetId,
          targetIds: this.highlightSpec.targetIds ?? (this.highlightSpec.targetId ? [this.highlightSpec.targetId] : []),
          batchCount: this.partOverlay?.getActiveCount() ?? 0,
          label: this.highlightSpec.label,
          macroBeaconVisible: this.beacon ? this.beacon.isVisible() : false,
          microOverlayVisible: this.partOverlay ? this.partOverlay.isVisible() : false,
          microActive: this.highlightSpec.kind === 'micro' && !!this.highlightSpec.targetId,
          directEmissiveActive,
          directEmissiveIntensity: Number(directEmissiveIntensity.toFixed(3)),
          toolGlowVisible,
          onScreen: this.lastHighlightOnScreen,
          offScreenPreset: this.lastOffScreenPreset,
          color: this.highlightColorHex,
          brightness: this.highlightBrightness
        };
      },
      projectTargetToScreen: (targetId: string) => {
        let ok = false;
        if (targetId.startsWith('bag_tool_') && this.bagActor) {
          ok = this.bagActor.getToolWorldPos(targetId, this.beaconVec);
        } else {
          ok = this.getActiveAdapter()?.getBeaconWorldPos(targetId, this.beaconVec) ?? false;
        }
        if (!ok) return null;
        this.camera.updateMatrixWorld();
        this.projVec.copy(this.beaconVec).project(this.camera);
        const rect = this.renderer.domElement.getBoundingClientRect();
        const x = rect.left + (this.projVec.x * 0.5 + 0.5) * rect.width;
        const y = rect.top + (-this.projVec.y * 0.5 + 0.5) * rect.height;
        const visible =
          this.projVec.z >= -1 &&
          this.projVec.z <= 1 &&
          x >= rect.left &&
          x <= rect.right &&
          y >= rect.top &&
          y <= rect.bottom;
        return { x: Math.round(x), y: Math.round(y), visible };
      },
      probeRaycastAtScreen: (clientX: number, clientY: number) => {
        const rect = this.renderer.domElement.getBoundingClientRect();
        this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
        return this.getHit()?.data ?? null;
      },
      getGlbHeroStatus: () =>
        this.rig?.getGlbHeroStatus() ?? {
          loadedCount: 0,
          totalExpected: 12,
          contactorLoaded: false,
          capLoaded: false,
          disconnectLoaded: false,
          compLoaded: false,
          valvesLoaded: false,
          shellLoaded: false,
          plungerFound: false,
          socketCount: 0
        },
      setEnvironment: (env: ScenarioEnvironmentConfig) => {
        this.applyScenarioEnvironment(env);
        return this.getEnvironmentState();
      },
      getEnvironmentState: () => this.getEnvironmentState(),
      getLoadedGlbSummary: () => {
        const applianceCount = this.rig?.getGlbHeroStatus().loadedCount ?? 0;
        const propCount = this.rig?.getGlbPropLoadedCount() ?? 0;
        const toolCount =
          (this.bagActor?.getGlbLoadedCount() ?? 0) +
          (this.meterActor?.getGlbLoadedCount() ?? 0) +
          (this.manifoldActor?.getGlbLoadedCount() ?? 0);
        const pitcoCount = this.pitcoRig?.getGlbLoadedCount() ?? 0;
        const kitchenCount = this.kitchenLayout?.getGlbLoadedCount() ?? 0;
        const yardCount = this.yardLayout?.getGlbLoadedCount() ?? 0;
        const fallback = this.modelRegistry?.getFallbackStats() ?? {
          glbFallbackCount: 0,
          glbFallbackReasons: []
        };
        return {
          applianceCount,
          toolCount,
          propCount,
          pitcoCount,
          kitchenCount,
          yardCount,
          totalLoaded: applianceCount + toolCount + propCount + pitcoCount + kitchenCount + yardCount,
          totalExpected: 33,
          modularLoadedCount: this.proceduralLot?.getLoadedModularCount() ?? 0,
          glbFallbackCount: fallback.glbFallbackCount,
          glbFallbackReasons: fallback.glbFallbackReasons
        };
      },
      getPropertyLotState: () => ({
        active: this.proceduralLot?.isActive() ?? false,
        lot: this.proceduralLot?.getLot() ?? null,
        gateOpen: this.proceduralLot?.isGateOpen() ?? false,
        doorUnlocked: this.proceduralLot?.isDoorUnlocked() ?? false,
        arrivalReached: this.arrivalReached,
        bins: this.proceduralLot?.getBinStates() ?? [],
        playerPose: this.fpsCtrl.getPlayerPose(),
        drawCalls: this.renderer.info.render.calls
      }),
      getDrawCallBreakdown: () => {
        const visibleMeshes: string[] = [];
        const shadowCasters: string[] = [];
        const walk = (obj: THREE.Object3D, parentVisible: boolean) => {
          const vis = parentVisible && obj.visible;
          if (!vis) return;
          if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh || obj instanceof THREE.Points || obj instanceof THREE.LineSegments) {
            const label = obj.name || obj.type;
            visibleMeshes.push(label);
            if (obj.castShadow) shadowCasters.push(label);
          }
          for (const child of obj.children) walk(child, vis);
        };
        walk(this.scene, true);
        return {
          drawCalls: this.renderer.info.render.calls,
          visibleMeshes,
          shadowCasters
        };
      },
      unlockEntryObstacle: () => this.unlockEntryObstacle(),
      getWalkinRooftopState: () => {
        const lot = this.proceduralLot?.getLot();
        const wl = lot?.walkinLayout;
        const w = this.latestSnapshot?.walkin;
        const tgt = wl?.roofUnits.find((u) => u.isTarget);
        return {
          condenserPlacement: w?.condenserPlacement ?? wl?.condenserPlacement ?? 'top_mount',
          ladderType: w?.ladderType ?? wl?.ladderType ?? 'fixed_roof_ladder',
          ladderState: w?.ladderState ?? this.proceduralLot?.getWalkinLadderState() ?? 'fixed',
          roofReached: Boolean(w?.roofReached),
          roofUnitCount: wl?.roofUnits.length ?? 1,
          targetUnitPos: tgt ? [tgt.x, tgt.y, tgt.z] : null,
          decoyIds: (wl?.roofUnits ?? []).filter((u) => !u.isTarget).map((u) => `${u.brandName} (${u.unitIdTag})`),
          drawCalls: this.renderer.info.render.calls,
          weatherIndoorExcluded: Boolean(
            wl && this.weatherParticles?.isIndoorExcluded(
              (wl.buildingInteriorRect.minX + wl.buildingInteriorRect.maxX) * 0.5,
              1.5,
              (wl.buildingInteriorRect.minZ + wl.buildingInteriorRect.maxZ) * 0.5
            )
          )
        };
      },
      climbToRoof: (onRoof = true) => this.climbToRoof(onRoof),
      openKeypadForActiveLot: () => {
        if (!this.proceduralLot?.isActive()) return false;
        const lot = this.proceduralLot.getLot();
        if (!lot || lot.entryObstacle.kind !== 'commercial_door_keypad') return false;
        this.callbacks.onOpenKeypad?.(lot.entryObstacle.accessCode ?? '0000');
        return true;
      },
      teleportToUnit: () => {
        const wb = this.proceduralLot?.getLot()?.walkBounds ?? this.getActiveAdapter()?.getWalkBounds() ?? null;
        this.fpsCtrl.setSpawnPose(0.65, 1.85, 0.34, -0.18, wb);
        this.fpsCtrl.applyToCamera(this.camera, 0);
        this.markArrivalReached();
      },
      simulateBinToss: (binId?: string) => {
        if (!this.proceduralLot?.isActive()) return false;
        const list = this.proceduralLot.getBinStates();
        const target = binId ?? list[0]?.id;
        if (!target) return false;
        this.proceduralLot.kickBin(target, 0.7, 0.7, 4.4);
        this.emitBinClatter(4.4);
        return true;
      },
      setVisualSeed: (seed: string | number, options?: { isOnboarding?: boolean; careerTier?: number }) =>
        this.setVisualSeed(seed, options),
      getJobsiteVariation: () => this.getJobsiteVariation(),
      getManifoldVisualMode: () =>
        this.manifoldActor?.getManifoldVisualMode() ?? {
          isProDigital: false,
          analogBodyVisible: false,
          digitalBodyVisible: false
        },
      getPartSwapState: () => this.getActiveSwapController()?.getDebugState() ?? null,
      focusPartSwapView: () => this.focusPartSwapView(),
      getDetachedWirePositions: () => this.getActiveWireRig()?.getDetachedWirePositions() ?? {},
      getBayWireAudit: () =>
        this.getActiveWireRig()?.getBayWireAudit() ?? {
          totalWires: 0,
          detachedCount: 0,
          reconnectingCount: 0,
          doorPokeCount: 0,
          bayOutOfBoundsCount: 0,
          capPenetrationCount: 0,
          whipEscapeCount: 0,
          grommetViolationCount: 0,
          totalViolations: 0,
          wires: []
        },
      getWireDragState: () =>
        this.pendingWireDrag
          ? {
              active: this.pendingWireDrag.active,
              wireId: this.pendingWireDrag.wireId,
              isDetached: this.pendingWireDrag.isDetached,
              snapNodeId: this.pendingWireDrag.snapNodeId
            }
          : null,
      projectWireSpadeToScreen: (wireId: string) => {
        const wireRig = this.getActiveWireRig();
        if (!wireRig || !wireRig.getWireSpadeWorldPos(wireId, this.beaconVec)) return null;
        this.camera.updateMatrixWorld();
        this.projVec.copy(this.beaconVec).project(this.camera);
        const rect = this.renderer.domElement.getBoundingClientRect();
        const x = rect.left + (this.projVec.x * 0.5 + 0.5) * rect.width;
        const y = rect.top + (-this.projVec.y * 0.5 + 0.5) * rect.height;
        return {
          x: Math.round(x),
          y: Math.round(y),
          visible:
            this.projVec.z >= -1 &&
            this.projVec.z <= 1 &&
            x >= rect.left &&
            x <= rect.right &&
            y >= rect.top &&
            y <= rect.bottom
        };
      },
      getToolDeployState: () => ({
        meterDeployed: this.toolDeploy.meter,
        manifoldDeployed: this.toolDeploy.manifold,
        meterVisible: !!this.meterActor?.root.visible,
        manifoldVisible: !!this.manifoldActor?.root.visible,
        bagVisible: !!this.bagActor?.bagGroup.visible,
        bagRingVisible: !!this.bagActor?.placementRing.visible
      }),
      getBagToolsVisibility: () =>
        this.bagActor?.getBagToolsVisibility() ?? {
          bagPlaced: false,
          bagOpen: false,
          tools: []
        },
      probeGlbFallback: async (url: string) => {
        if (!this.modelRegistry) return null;
        const asset = await this.modelRegistry.getGlbLoader().loadPartOrApplianceGlb(url);
        if (!asset) return null;
        const info = { url: asset.url, socketCount: asset.sockets.size };
        asset.dispose();
        return info;
      },
      captureViewportSnapshot: () => this.captureViewportSnapshot()
    };
    Object.defineProperties(dbg, {
      cameraTarget: {
        enumerable: true,
        get: () => [
          Number(this.controls.target.x.toFixed(3)),
          Number(this.controls.target.y.toFixed(3)),
          Number(this.controls.target.z.toFixed(3))
        ]
      },
      resolvedPreset: {
        enumerable: true,
        get: () => this.resolvedConfig?.preset ?? 'balanced'
      }
    });
    (window as unknown as Record<string, unknown>).__SIM_DEBUG__ = dbg;
  }

  private startLoop(): void {
    const tick = () => {
      this.rafId = requestAnimationFrame(tick);
      if (this.isPaused || this.contextLost) return;

      const now = performance.now();
      const rawDt = (now - this.lastPerfMs) / 1000;
      this.lastPerfMs = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));
      this.elapsedSec += dt;
      this.fps = this.fps * 0.9 + (1 / Math.max(0.001, rawDt)) * 0.1;

      if (this.sceneMode === 'menu') {
        this.menuEnv.update(dt, this.elapsedSec);
        this.menuEnv.getCameraPose(this.camera.aspect, this.elapsedSec, this.menuCamPos, this.menuCamTarget);
        this.camera.position.copy(this.menuCamPos);
        this.camera.lookAt(this.menuCamTarget);
        this.renderer.render(this.scene, this.camera);
        return;
      }

      if (this.controlMode === 'walk') {
        const activeAdapter = this.getActiveAdapter();
        const lotActive = Boolean(this.proceduralLot?.isActive());
        const walkBounds = lotActive
          ? (this.proceduralLot!.getLot()?.walkBounds ?? null)
          : (activeAdapter?.getWalkBounds() ?? null);
        const isOutdoor = lotActive ? !(this.proceduralLot!.getLot()?.isPitcoInterior) : this.activeApplianceKind !== 'pitco_sg14';
        const extraColliders = lotActive ? this.proceduralLot!.getWalkColliders() : null;
        const vel = this.fpsCtrl.update(
          dt,
          this.camera,
          (activeAdapter?.supportsManifold ?? true) && this.toolDeploy.manifold,
          (surface, crouched) => this.callbacks.onFootstep?.(surface, crouched),
          walkBounds,
          isOutdoor,
          extraColliders,
          lotActive
        );
        if (lotActive) {
          const bumps = this.proceduralLot!.applyPlayerBump(
            this.fpsCtrl.position.x,
            this.fpsCtrl.position.z,
            vel.vx,
            vel.vz
          );
          if (bumps.length > 0) this.emitBinClatter(bumps[0].speed);
          if (!this.arrivalReached) {
            const distToUnit = Math.hypot(this.fpsCtrl.position.x, this.fpsCtrl.position.z);
            const entryClear =
              this.proceduralLot!.getLot()?.entryObstacle.kind === 'yard_gate'
                ? this.proceduralLot!.isGateOpen() || distToUnit <= 2.75
                : this.proceduralLot!.isDoorUnlocked();
            if (distToUnit <= 2.75 && entryClear) {
              this.markArrivalReached();
            }
          }
        }
        if (
          walkBounds &&
          (this.fpsCtrl.position.x < walkBounds.x[0] ||
            this.fpsCtrl.position.x > walkBounds.x[1] ||
            this.fpsCtrl.position.z < walkBounds.z[0] ||
            this.fpsCtrl.position.z > walkBounds.z[1])
        ) {
          this.fpsCtrl.clampToBounds(walkBounds);
          this.fpsCtrl.applyToCamera(this.camera, 0);
        }
        // Throttle passive reticle aim raycasting to 12 Hz (click/E always raycasts immediately)
        this.aimAccumSec += dt;
        if (this.aimAccumSec >= 0.083) {
          this.aimAccumSec = 0;
          this.updateCenterAim();
        }
      } else {
        if (this.transitioningCam) {
          const lerpAlpha = 1 - Math.exp(-dt * 9);
          this.camera.position.lerp(this.camPosGoal, lerpAlpha);
          this.controls.target.lerp(this.camTargetGoal, lerpAlpha);
          if (this.camera.position.distanceTo(this.camPosGoal) < 0.01) {
            this.transitioningCam = false;
          }
        }
        // Smooth camera-relative screen-space WASD pan in Precision Work Mode (zero allocations!)
        const panX = (this.workPanKeys.right ? 1 : 0) - (this.workPanKeys.left ? 1 : 0);
        const panY = (this.workPanKeys.up ? 1 : 0) - (this.workPanKeys.down ? 1 : 0);
        if (panX !== 0 || panY !== 0) {
          this.transitioningCam = false;
          const invLen = panX !== 0 && panY !== 0 ? 0.70710678 : 1.0;
          this.camera.matrixWorld.extractBasis(this._panRight, this._panUp, this._panFwd);
          const dist = this.camera.position.distanceTo(this.controls.target);
          const speed = 0.72 * this.mouseSensitivity * Math.max(0.45, dist * 0.65) * dt;
          this._panDelta
            .set(0, 0, 0)
            .addScaledVector(this._panRight, panX * invLen * speed)
            .addScaledVector(this._panUp, panY * invLen * speed);
          this._prevTarget.copy(this.controls.target);
          this.controls.target.add(this._panDelta);

          const zonePreset = this.activeWorkZone
            ? this.getActivePresetTable()[this.activeWorkZone]
            : null;
          const zx = zonePreset ? zonePreset[3] : 0;
          const zz = zonePreset ? zonePreset[5] : 0;
          const minX = Math.max(-1.6, zx - 0.95);
          const maxX = Math.min(1.8, zx + 0.95);
          const minZ = Math.max(-0.9, zz - 0.95);
          const maxZ = Math.min(1.6, zz + 0.95);
          this.controls.target.x = THREE.MathUtils.clamp(this.controls.target.x, minX, maxX);
          this.controls.target.z = THREE.MathUtils.clamp(this.controls.target.z, minZ, maxZ);
          this.controls.target.y = THREE.MathUtils.clamp(this.controls.target.y, 0.05, 1.55);

          // Shift camera by exact clamped delta so view never drifts against bounds
          this._panDelta.subVectors(this.controls.target, this._prevTarget);
          this.camera.position.add(this._panDelta);
        }
        if (this.shakeTimeLeft > 0) {
          this.shakeTimeLeft -= dt;
          this.camera.position.x += (Math.random() - 0.5) * this.shakeAmp;
          this.camera.position.y += (Math.random() - 0.5) * this.shakeAmp;
        }
        this.controls.update();
      }

      // Adaptive DPR safeguard on Auto quality if sustained FPS dips below 28
      if (this.graphicsQuality === 'auto' && !this.adaptiveDprDropped && this.fps < 28) {
        this.lowFpsAccumSec += dt;
        if (this.lowFpsAccumSec > 2.5) {
          this.adaptiveDprDropped = true;
          this.renderer.setPixelRatio(1.0);
        }
      } else if (this.fps >= 32) {
        this.lowFpsAccumSec = 0;
      }

      if (this.latestSnapshot && this.rig && this.bagActor && this.meterActor && this.manifoldActor) {
        const ws = this.latestSnapshot.workspace;
        const activeAdapter = this.getActiveAdapter();
        const isPitco = this.activeApplianceKind === 'pitco_sg14';
        const supportsManifold = activeAdapter?.supportsManifold ?? !isPitco;
        const shadowKey = `${this.activeApplianceKind}|${ws.elecPanelRemoved}|${ws.topGrilleRemoved}|${ws.bagPlaced}|${ws.bagOpen}|${ws.disconnectDoorOpen}|${this.latestSnapshot.fryer?.doorOpen ?? false}|${this.toolDeploy.meter}|${this.toolDeploy.manifold}`;
        if (shadowKey !== this.lastShadowKey) {
          this.lastShadowKey = shadowKey;
          this.renderer.shadowMap.needsUpdate = true;
        }
        const effectiveLod = this.getEffectiveLodScale();
        activeAdapter?.updateFromSnapshot(
          dt,
          this.elapsedSec,
          this.latestSnapshot,
          this.visualOptions,
          this.camera.position,
          effectiveLod
        );
        if (this.activeApplianceKind === 'walkin_cooler' && this.latestSnapshot.walkin && this.proceduralLot?.isActive()) {
          this.proceduralLot.syncWalkinLadderVisuals(this.latestSnapshot.walkin.ladderState);
        }
        this.bagActor.update(
          dt,
          this.elapsedSec,
          ws,
          this.camera.position,
          effectiveLod,
          this.activeApplianceKind === 'carrier_24sca536' ? this.rig.getSettledTrayMask() : 0,
          this.activeApplianceKind === 'carrier_24sca536' ? this.rig.getTraySlotScrewIds() : [],
          { meter: this.toolDeploy.meter, manifold: supportsManifold && this.toolDeploy.manifold }
        );
        this.meterActor.update(
          dt,
          this.latestSnapshot,
          this.toolDeploy.meterId,
          activeAdapter?.getTerminalAnchors() ?? this.rig.terminalAnchors,
          this.visualOptions.colorblind,
          this.toolDeploy.meter,
          this.camera.position
        );
        this.manifoldActor.update(
          dt,
          this.latestSnapshot,
          this.toolDeploy.manifoldId,
          this.visualOptions.colorblind,
          supportsManifold && this.toolDeploy.manifold,
          this.camera.position
        );
        if (this.sceneMode === 'play' && !isPitco) {
          this.weatherParticles?.update(dt, this.camera.position, this.activeWorkZone);
        }
        // Update Macro Beacon OR Direct Micro Part Glow (supports simultaneous batch fastener highlights!)
        let hasProjPos = false;
        let isBatchFasteners = false;
        let anchorMode: 'above' | 'beside' = 'beside';
        // Active wire drag snap highlight (green #22c55e, reuses pooled PartHighlightOverlay at +0 DC!)
        const activeWireRig = this.getActiveWireRig();
        if (this.pendingWireDrag?.active && this.pendingWireDrag.snapNodeId && activeWireRig) {
          const ov = activeWireRig.resolveOverlayTarget(
            this.pendingWireDrag.snapNodeId,
            this._wireSnapVec,
            this.overlayMat
          );
          if (ov.mode === 'overlay') {
            this.beacon?.setTarget(null);
            this.partOverlay?.setStyle('#22c55e', 1.4);
            this.partOverlay?.setTarget(ov.shape, this.overlayMat, ov.scaleBoost);
            this.partOverlay?.update(this.elapsedSec);
            hasProjPos = false;
            this.lastProjEmitKey = '';
          }
        } else if (this.highlightSpec.kind === 'macro' && this.highlightSpec.targetId) {
          if (this.beacon) {
            // Immediately clear cyan ring & green placement beacon cone the instant bagPlaced === true
            const tid = this.highlightSpec.targetId;
            const hideBagBeacon = (tid === 'bag_ring' || tid === 'bag') && ws.bagPlaced;
            const hideClosedPitcoInteriorBeacon = this.isMacroBeaconOccludedByClosedDoor(tid);
            if (hideBagBeacon || hideClosedPitcoInteriorBeacon) {
              this.beacon.setTarget(null);
              hasProjPos = false;
            } else {
              const ok = activeAdapter?.getBeaconWorldPos(tid, this.beaconVec) ?? false;
              this.beacon.setTarget(ok ? this.beaconVec : null);
              hasProjPos = ok;
            }
          }
          this.partOverlay?.hide();
        } else if (this.highlightSpec.kind === 'micro' && this.highlightSpec.targetId) {
          this.beacon?.setTarget(null);
          const tid = this.highlightSpec.targetId;
          const tids =
            this.highlightSpec.targetIds && this.highlightSpec.targetIds.length > 0
              ? this.highlightSpec.targetIds
              : [tid];
          if (tid.startsWith('bag_tool_')) {
            this.partOverlay?.hide();
            anchorMode = 'above';
            hasProjPos = this.bagActor.getToolLabelAnchorWorldPos(tid, this.beaconVec);
          } else if (tid === 'bag_body') {
            this.partOverlay?.hide();
            anchorMode = 'above';
            hasProjPos = activeAdapter?.getBeaconWorldPos('bag_body', this.beaconVec) ?? false;
          } else if (this.activeApplianceKind === 'walkin_cooler' && this.walkinRig) {
            this.partOverlay?.hide();
            hasProjPos = this.walkinRig.getBeaconWorldPos(tid, this.beaconVec);
          } else if (isPitco && this.pitcoRig) {
            const ov = this.pitcoRig.resolveOverlayTarget(tid, this.beaconVec, this.overlayMat);
            if (ov.mode === 'overlay') {
              this.partOverlay?.setTarget(ov.shape, this.overlayMat, ov.scaleBoost);
              hasProjPos = true;
            } else {
              this.partOverlay?.hide();
              hasProjPos = this.pitcoRig.getBeaconWorldPos(tid, this.beaconVec);
            }
          } else if (tids.every((id) => id.startsWith('SCREW_') || id.startsWith('SOCK_SCREW_'))) {
            isBatchFasteners = true;
            const count = this.rig.resolveBatchOverlayTargets(tids, this.batchOverlayMats, this.beaconVec);
            if (count > 0) {
              this.partOverlay?.setBatchTargets('cylinder', this.batchOverlayMats, count, 1.48);
              this.beaconVec.y += 0.04;
              hasProjPos = true;
            } else {
              this.partOverlay?.hide();
            }
          } else if (tids.every((id) => id === 'CAP_STRAP_1' || id === 'CON_MOUNT_1' || id === 'CON_MOUNT_2')) {
            isBatchFasteners = true;
            const count = this.rig.resolveBatchMountScrewOverlayTargets(tids, this.batchOverlayMats, this.beaconVec);
            if (count > 0) {
              this.partOverlay?.setBatchTargets('cylinder', this.batchOverlayMats, count, 1.65);
              this.beaconVec.y += 0.035;
              hasProjPos = true;
            } else {
              this.partOverlay?.hide();
            }
          } else if (tids.length > 1 && tids.every((id) => this.rig?.terminalAnchors.has(id))) {
            const count = this.rig.resolveBatchTerminalOverlayTargets(tids, this.batchOverlayMats, this.beaconVec);
            if (count > 0) {
              this.partOverlay?.setBatchTargets('box', this.batchOverlayMats, count, 1.42);
              this.beaconVec.y += 0.045;
              hasProjPos = true;
            } else {
              this.partOverlay?.hide();
            }
          } else if (tid === 'manifold_wheel_low' || tid === 'manifold_wheel_high') {
            const side = tid === 'manifold_wheel_low' ? 'low' : 'high';
            if (this.manifoldActor.getHandwheelTarget(side, this.beaconVec, this.overlayMat)) {
              this.partOverlay?.setTarget('cylinder', this.overlayMat, 1.32);
              hasProjPos = true;
            } else {
              this.partOverlay?.hide();
              hasProjPos = this.rig.getBeaconWorldPos('gauges', this.beaconVec);
            }
          } else if (tid === 'meter_dial') {
            this.partOverlay?.hide();
            hasProjPos = this.meterActor.getDialWorldPos(this.beaconVec);
          } else {
            const ov = this.rig.resolveOverlayTarget(tid, this.beaconVec, this.overlayMat);
            if (ov.mode === 'overlay') {
              this.partOverlay?.setTarget(ov.shape, this.overlayMat, ov.scaleBoost);
              hasProjPos = true;
            } else {
              this.partOverlay?.hide();
              hasProjPos = this.rig.getBeaconWorldPos(tid, this.beaconVec);
            }
          }
        } else {
          this.beacon?.setTarget(null);
          this.partOverlay?.hide();
        }
        this.beacon?.update(this.elapsedSec);
        this.partOverlay?.update(this.elapsedSec);
        if (this.proceduralLot?.isActive()) {
          const binEvents = this.proceduralLot.update(dt);
          if (binEvents.length > 0) this.emitBinClatter(binEvents[0].speed);
        }

        // Zero-allocation screen projection for micro-label & off-screen cam-rail pulse
        if (this.highlightSpec.kind !== 'none' && this.highlightSpec.targetId && hasProjPos) {
          this.camera.updateMatrixWorld();
          this.projVec.copy(this.beaconVec).project(this.camera);
          const inFront = this.projVec.z >= -1 && this.projVec.z <= 1;
          const cw = this.container.clientWidth || window.innerWidth;
          const ch = this.container.clientHeight || window.innerHeight;
          const sx = Math.round((this.projVec.x * 0.5 + 0.5) * cw);
          const sy = Math.round((-this.projVec.y * 0.5 + 0.5) * ch);
          const onScreen = inFront && sx >= 24 && sx <= cw - 24 && sy >= 56 && sy <= ch - 76;
          // Also mark off-screen when user is viewing a different work zone close-up for a specific preset
          const targetPreset = this.highlightSpec.camPreset ?? null;
          const offByZone =
            !onScreen ||
            (this.controlMode === 'work' &&
              targetPreset !== null &&
              this.activeWorkZone !== null &&
              this.activeWorkZone !== 'exterior' &&
              targetPreset !== this.activeWorkZone &&
              (targetPreset === 'disconnect' || this.activeWorkZone === 'disconnect'));
          const offScreenPreset = offByZone ? targetPreset : null;

          this.lastHighlightOnScreen = onScreen && !offByZone;
          this.lastOffScreenPreset = offScreenPreset;

          const stateKey = `${this.highlightSpec.kind}|${this.highlightSpec.targetId}|${isBatchFasteners ? this.highlightSpec.targetIds?.length ?? 1 : 1}|${this.lastHighlightOnScreen ? 1 : 0}|${offScreenPreset ?? ''}`;
          const movedEnough = Math.abs(sx - this.lastProjX) > 2 || Math.abs(sy - this.lastProjY) > 2;
          if (stateKey !== this.lastProjEmitKey || (this.lastHighlightOnScreen && movedEnough)) {
            this.lastProjEmitKey = stateKey;
            this.lastProjX = sx;
            this.lastProjY = sy;
            this.callbacks.onHighlightProjection?.({
              active: true,
              kind: this.highlightSpec.kind,
              targetId: this.highlightSpec.targetId,
              label: this.highlightSpec.label,
              anchorMode,
              onScreen: this.lastHighlightOnScreen,
              screenX: sx,
              screenY: sy,
              offScreenPreset
            });
          }
        } else if (this.lastProjEmitKey !== 'idle') {
          this.lastProjEmitKey = 'idle';
          this.lastHighlightOnScreen = false;
          this.lastOffScreenPreset = null;
          this.callbacks.onHighlightProjection?.({
            active: false,
            kind: 'none',
            targetId: null,
            label: null,
            onScreen: false,
            screenX: 0,
            screenY: 0,
            offScreenPreset: null
          });
        }
      }

      this.renderer.render(this.scene, this.camera);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public dispose(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    if (this.contextLossTimer !== null) {
      window.clearTimeout(this.contextLossTimer);
      this.contextLossTimer = null;
    }
    this.photoCanvas = null;
    this.photoCtx = null;
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    window.removeEventListener('blur', this.handleWindowBlur);
    window.removeEventListener('pointerup', this.handleGlobalPointerRelease);
    window.removeEventListener('pointercancel', this.handleGlobalPointerRelease);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.detachCanvasListeners(this.renderer.domElement);
    if (this.resizeRafId !== null) {
      window.cancelAnimationFrame(this.resizeRafId);
      this.resizeRafId = null;
    }
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.controls.dispose();
    const protectedTex = this.lightingRig.getProtectedTextures();
    this.scene.environment = null;
    if (this.sunLight?.shadow.map) {
      this.sunLight.shadow.map.dispose();
      this.sunLight.shadow.map = null;
    }
    this.modelRegistry?.dispose();
    this.modelRegistry = null;
    this.menuEnv.dispose();
    for (const adapter of this.applianceAdapters.values()) {
      adapter.dispose(protectedTex);
    }
    this.applianceAdapters.clear();
    this.rig = null;
    this.yardLayout = null;
    this.pitcoRig = null;
    this.kitchenLayout = null;
    this.walkinRig = null;
    this.bagActor?.dispose();
    this.meterActor?.dispose();
    this.manifoldActor?.dispose();
    this.beacon?.dispose();
    this.partOverlay?.dispose();
    this.weatherParticles?.dispose();
    this.weatherParticles = null;
    this.proceduralLot?.dispose();
    this.proceduralLot = null;
    disposeObjectSubtree(this.scene, { textures: protectedTex });
    this.lightingRig.dispose();
    this.raycastTargets = [];
    this.occluderMeshes = [];
    this.raycastPool = [];
    this.renderer.renderLists.dispose();
    this.renderer.dispose();
  }
}
