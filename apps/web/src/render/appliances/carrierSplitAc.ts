import * as THREE from 'three';
import { SimSnapshot, SwappablePartKey } from '@hvac/schema';
import { CARRIER_24SCA536_DEF } from '@hvac/catalog';
import { WIRE_ENDPOINT_SPECS } from '@hvac/sim-electrical';
import { createDecalTextures, DecalTextureSet } from '../textures.js';
import { getWireHex, VerletCable, type WireCollider } from '../verletCable.js';
import { mergeStaticGeometries, mergeVertexColoredParts, type VertexColoredPart } from '../meshBatcher.js';
import { MicroMapSet, ResolvedGraphicsConfig } from '../graphicsPresets.js';
import { FastenerMountManager, FastenerMountPlacement } from '../fastenerMount.js';
import type { JobsiteVariation } from '@hvac/sim-career';
import {
  collapseGlbNodeToTwoBucketMeshes,
  extractSingleMergedGeometryFromGlb,
  type LoadedGlbAsset
} from '../gltfLoader.js';
import type { ModelRegistry } from '../modelRegistry.js';
import {
  applyVariationToStaticBackdrop,
  type StaticBackdropColorRange
} from '../jobsiteVariation.js';
import { disposeObjectSubtree } from '../disposal.js';
import {
  CARRIER_SWAP_PART_KEYS,
  CARRIER_SWAP_SPECS,
  CarrierPartSwapController
} from './carrierPartSwapController.js';

/** Maps °F to FLIR Ironbow RGB color for authentic thermal camera vision */
function tempFToIronbow(tempF: number, minF = 70, maxF = 185): THREE.Color {
  const t = Math.max(0, Math.min(1, (tempF - minF) / Math.max(1, maxF - minF)));
  if (t < 0.25) return new THREE.Color().setRGB(t * 1.4, 0.05, 0.35 + t * 1.2);
  if (t < 0.5) {
    const u = (t - 0.25) / 0.25;
    return new THREE.Color().setRGB(0.35 + u * 0.55, 0.05 + u * 0.1, 0.65 - u * 0.55);
  }
  if (t < 0.78) {
    const u = (t - 0.5) / 0.28;
    return new THREE.Color().setRGB(0.9 + u * 0.1, 0.15 + u * 0.55, 0.1 - u * 0.1);
  }
  const u = (t - 0.78) / 0.22;
  return new THREE.Color().setRGB(1.0, 0.7 + u * 0.3, u * 0.88);
}

interface PendingPin {
  anchor: THREE.Object3D;
  nodeId: string;
  socketName: string;
  label: string;
  color: number;
  size: [number, number, number];
  isPrimary: boolean;
}

/**
 * Millimeter-accurate procedural 3D Carrier 24SCA536 3-Ton Split AC Condensing Unit
 * (batched for <= 45 mobile draw calls while preserving 100% per-pin & per-screw raycasting!).
 */
export class CarrierSplitAcRig {
  public readonly root = new THREE.Group();
  public readonly partSwapController = new CarrierPartSwapController();
  public readonly interactiveMeshes: THREE.Object3D[] = [];
  public readonly occluderMeshes: THREE.Object3D[] = [];
  public readonly terminalAnchors = new Map<string, THREE.Object3D>();
  public readonly socketAnchors = new Map<string, THREE.Object3D>();
  public readonly cables: VerletCable[] = [];

  private textures: DecalTextureSet;
  private cabinetMats: THREE.MeshStandardMaterial[] = [];
  private cabinetOrigColors: number[] = [];

  // Instanced batches (massive draw-call reduction!)
  private pendingPins: PendingPin[] = [];
  private terminalInstMesh!: THREE.InstancedMesh;
  private terminalInstanceMatrices = new Map<string, THREE.Matrix4>();
  private stagedPinEntries: Array<{ idx: number; nodeId: string; part: SwappablePartKey; baseMatrix: THREE.Matrix4 }> = [];
  private lastStagedPinKey = '';
  private stagingGroup = new THREE.Group();
  private stagingMesh: THREE.Mesh | null = null;
  private stagingMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.38 });
  private lastStagingKey = '';
  private activeStagedPart: SwappablePartKey | null = null;
  private mountScrewInstMesh!: THREE.InstancedMesh;
  private lastMountScrewKey = '';
  private readonly zeroMat4 = new THREE.Matrix4().makeScale(0, 0, 0);
  private readonly mountScrewDefs: Array<{
    part: SwappablePartKey;
    screwId: string;
    label: string;
    pos: [number, number, number];
    rotX: number;
  }> = [
    { part: 'cap_dual', screwId: 'CAP_STRAP_1', label: 'Capacitor Strap Screw (5/16")', pos: [0.323, 0.437, 0.314], rotX: Math.PI / 2 },
    { part: 'contactor', screwId: 'CON_MOUNT_1', label: 'Contactor Top Mount Screw (5/16")', pos: [0.137, 0.484, 0.312], rotX: Math.PI / 2 },
    { part: 'contactor', screwId: 'CON_MOUNT_2', label: 'Contactor Bottom Mount Screw (5/16")', pos: [0.203, 0.416, 0.312], rotX: Math.PI / 2 },
    { part: 'fan_motor', screwId: 'FAN_MOUNT_1', label: 'Fan Motor Nut #1 (5/16")', pos: [0.034, 0.742, 0.034], rotX: 0 },
    { part: 'fan_motor', screwId: 'FAN_MOUNT_2', label: 'Fan Motor Nut #2 (5/16")', pos: [-0.034, 0.742, 0.034], rotX: 0 },
    { part: 'fan_motor', screwId: 'FAN_MOUNT_3', label: 'Fan Motor Nut #3 (5/16")', pos: [-0.034, 0.742, -0.034], rotX: 0 },
    { part: 'fan_motor', screwId: 'FAN_MOUNT_4', label: 'Fan Motor Nut #4 (5/16")', pos: [0.034, 0.742, -0.034], rotX: 0 }
  ];
  private valveInst!: THREE.InstancedMesh;
  private valveWorldMatrices: THREE.Matrix4[] = [];
  private pendingFasteners: FastenerMountPlacement[] = [];
  private fastenerMounts!: FastenerMountManager;
  private readonly removedScrewScratch = new Set<string>();
  private readonly panelSeatedScratch: Record<string, boolean> = { elec: true, top: true };

  // Merged static seated wires + instanced ferrules
  private seatedWiresMesh: THREE.Mesh | null = null;
  private seatedWiresMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.55,
    metalness: 0.05
  });
  private ferruleInstMesh!: THREE.InstancedMesh;
  private lastWireBatchKey = '';

  // Animated sub-assemblies
  private elecPanelPivot = new THREE.Group();
  private topGrilleGroup = new THREE.Group();
  private fanBladePivot = new THREE.Group();
  private discDoorPivot = new THREE.Group();
  private discDoorMat!: THREE.MeshStandardMaterial;
  private discBlockMesh!: THREE.Mesh;
  private discBlockMat!: THREE.MeshStandardMaterial;
  private lotoHaspMat!: THREE.MeshStandardMaterial;
  private ghostPadlockMesh!: THREE.Mesh;
  private lotoPadlockGroup = new THREE.Group();
  private highlightTargetKey: string | null = null;
  private highlightColorHex = '#00E5FF';
  private highlightBrightness = 1.0;
  private hoveredKind: string | null = null;
  private contactorPlunger!: THREE.Mesh;
  private contactorArcMesh!: THREE.Mesh;
  private contactorBodyMat!: THREE.MeshStandardMaterial;
  private contactorGroup!: THREE.Group;
  private proceduralContactorBody!: THREE.Mesh;
  private contactorLegendMesh!: THREE.Mesh;
  private glbContactorAsset: LoadedGlbAsset | null = null;
  private glbContactorPlunger: THREE.Object3D | null = null;
  private glbPlungerRestZ = 0.0535;
  private glbContactorMats: THREE.MeshStandardMaterial[] = [];
  private glbContactorOrigColors: number[] = [];
  private glbContactorSocketCount = 0;

  // Modular shared & appliance GLB assets (all cached via ModelRegistry)
  private glbAssets: LoadedGlbAsset[] = [];
  private glbCapAsset: LoadedGlbAsset | null = null;
  private glbCapBulgeTop: THREE.Object3D | null = null;
  private glbCapBulgeRestY = 0.053;
  private glbCapMats: THREE.MeshStandardMaterial[] = [];
  private glbCapOrigColors: number[] = [];
  private glbDiscAsset: LoadedGlbAsset | null = null;
  private glbDiscDoorPivot: THREE.Object3D | null = null;
  private glbDiscHandle: THREE.Object3D | null = null;
  private glbDiscDoorMats: THREE.MeshStandardMaterial[] = [];
  private glbDiscHandleMats: THREE.MeshStandardMaterial[] = [];
  private glbDiscHaspMats: THREE.MeshStandardMaterial[] = [];
  private glbPadlockAsset: LoadedGlbAsset | null = null;
  private glbFuseAsset: LoadedGlbAsset | null = null;
  private glbFuseBladeNode: THREE.Object3D | null = null;
  private glbFuseBladeMat: THREE.MeshStandardMaterial | null = null;
  private glbGroundLugAsset: LoadedGlbAsset | null = null;
  private glbCompAsset: LoadedGlbAsset | null = null;
  private glbCompMats: THREE.MeshStandardMaterial[] = [];
  private glbCompOrigColors: number[] = [];
  private glbValvesAsset: LoadedGlbAsset | null = null;
  private glbDrierMat: THREE.MeshStandardMaterial | null = null;
  private glbShellAsset: LoadedGlbAsset | null = null;
  private glbFanPivot: THREE.Object3D | null = null;
  private glbPanelElecMesh: THREE.Object3D | null = null;
  private glbShellPaintMats: THREE.MeshStandardMaterial[] = [];
  private glbCoverPaintMats: THREE.MeshStandardMaterial[] = [];
  private spadeBootInst: THREE.InstancedMesh | null = null;
  private wingWireNutInst: THREE.InstancedMesh | null = null;
  private glbLoadedIds = new Set<string>();
  private glbTotalSockets = 0;

  // References for electrical bay occlusion culling (reclaims ~12-15 DC when panel closed!)
  private capGroup!: THREE.Group;
  private fuseGroup!: THREE.Group;
  private tstatGroup!: THREE.Group;
  private discBoxGroup!: THREE.Group;
  private capSideDecalMesh!: THREE.Mesh;
  private proceduralCapCan!: THREE.Mesh;
  private proceduralCompMesh!: THREE.Mesh;
  private proceduralDrierMesh!: THREE.Mesh;
  private proceduralShellMesh!: THREE.Mesh;
  private proceduralCoverMesh!: THREE.Mesh;
  private proceduralTopMerged!: THREE.Mesh;
  private proceduralFanMesh!: THREE.Mesh;
  private proceduralDiscDoor!: THREE.Mesh;
  private proceduralDiscBlock!: THREE.Mesh;
  private proceduralLockMesh!: THREE.Mesh;
  private proceduralFuseBody!: THREE.Mesh;
  private proceduralLotoHasp!: THREE.Mesh;
  private haspHitboxMesh!: THREE.Mesh;
  private discInnerLblMesh!: THREE.Mesh;
  private discHandleDecalMesh!: THREE.Mesh;
  private diagInnerMesh!: THREE.Mesh;
  private nfpaOuterMesh!: THREE.Mesh;
  private whipCurve!: THREE.CatmullRomCurve3;
  private whipAuditPts: THREE.Vector3[] | null = null;
  private mergedBackdropMesh: THREE.Mesh | null = null;
  private bayHardwareGeos: {
    spadeBoot: THREE.BufferGeometry | null;
    wingWireNut: THREE.BufferGeometry | null;
    groundLug: THREE.BufferGeometry | null;
    fuseHolder: THREE.BufferGeometry | null;
  } = { spadeBoot: null, wingWireNut: null, groundLug: null, fuseHolder: null };
  private readonly ferruleCylinderGeo = new THREE.CylinderGeometry(0.005, 0.005, 0.013, 8);
  private lastWireStatuses: Record<string, string> = {};
  private lastWireColorblind = false;
  private lastWirePartsMask = '11';
  private readonly wireCollidersScratch: WireCollider[] = [];
  private readonly wireBayBounds: WireCollider = {
    kind: 'bounds',
    id: 'elec_bay_interior',
    minX: 0.084,
    maxX: 0.370,
    minY: 0.152,
    maxY: 0.630,
    minZ: 0.316,
    maxZ: 0.377
  };
  private readonly wireCapCylinder: WireCollider = {
    kind: 'cylinder',
    id: 'cap_dual_can',
    cx: 0.285,
    cz: 0.340,
    radius: 0.032,
    minY: 0.396,
    maxY: 0.516
  };
  private readonly wireContactorBox: WireCollider = {
    kind: 'aabb',
    id: 'contactor_body',
    minX: 0.136,
    maxX: 0.204,
    minY: 0.402,
    maxY: 0.498,
    minZ: 0.312,
    maxZ: 0.368
  };
  private readonly wireFuseBox: WireCollider = {
    kind: 'aabb',
    id: 'fuse_holder',
    minX: 0.155,
    maxX: 0.205,
    minY: 0.264,
    maxY: 0.304,
    minZ: 0.312,
    maxZ: 0.352
  };
  private readonly wireGrommetLeftBox: WireCollider = {
    kind: 'aabb',
    id: 'grommet_lower_left',
    minX: 0.080,
    maxX: 0.106,
    minY: 0.168,
    maxY: 0.206,
    minZ: 0.304,
    maxZ: 0.326
  };
  private readonly wireGrommetRightBox: WireCollider = {
    kind: 'aabb',
    id: 'grommet_lower_right',
    minX: 0.314,
    maxX: 0.348,
    minY: 0.168,
    maxY: 0.206,
    minZ: 0.304,
    maxZ: 0.326
  };
  private proceduralUnitFallbackMesh: THREE.Mesh | null = null;
  private proceduralVanFallbackMesh: THREE.Mesh | null = null;
  private readonly staticBackdropRanges: StaticBackdropColorRange[] = [];
  private staticBackdropVertCursor = 0;
  private readonly staticUnitFallbackParts: Array<{ geo: THREE.BufferGeometry; color: number; matrix?: THREE.Matrix4 }> = [];
  private readonly staticVanFallbackParts: Array<{ geo: THREE.BufferGeometry; color: number; matrix?: THREE.Matrix4 }> = [];
  private shrubInstMesh: THREE.InstancedMesh | null = null;
  private frontDecalMesh: THREE.Mesh | null = null;
  private vanDoorMesh: THREE.Mesh | null = null;
  private glbServiceVanNode: THREE.Object3D | null = null;
  private proceduralLotActive = false;
  private glbPropLoadedCount = 0;
  private currentVariation: JobsiteVariation | null = null;
  private lastEnvMapIntensity = 1.0;
  private lastBayVisible: boolean | null = null;
  private capDomeMesh!: THREE.Mesh;
  private capCanMat!: THREE.MeshStandardMaterial;
  private capSmokeMesh!: THREE.Mesh;
  private fuseBodyMat!: THREE.MeshStandardMaterial;
  private compressorGroup = new THREE.Group();
  private compressorMat!: THREE.MeshStandardMaterial;
  private fusiteCoverMesh!: THREE.Mesh;
  private cottonwoodMesh!: THREE.Mesh;
  private oilLeakMesh!: THREE.Mesh;
  private frostCrustMesh!: THREE.Mesh;
  private soapBubbleInst!: THREE.InstancedMesh;
  private drierMat!: THREE.MeshStandardMaterial;
  private bayLight!: THREE.PointLight;
  private finsMesh!: THREE.InstancedMesh;
  private vanDoorTex?: THREE.CanvasTexture;
  private concretePadMat!: THREE.MeshStandardMaterial;
  private cabinetShellMat!: THREE.MeshStandardMaterial;
  private elecCoverMat!: THREE.MeshStandardMaterial;
  private fanBladeMat!: THREE.MeshStandardMaterial;
  private contactorArcMat!: THREE.MeshStandardMaterial;
  private contactShadowMesh!: THREE.Mesh;
  private contactShadowMat!: THREE.MeshBasicMaterial;
  private brushedMetalMats: THREE.MeshStandardMaterial[] = [];
  private paintedSteelMats: THREE.MeshStandardMaterial[] = [];
  private useEmissiveGlow = false;
  private contactShadowsEnabled = false;

  // Performance dirty flags & zero-GC reusable vectors
  private lastVisualModeKey = '';
  private elecPanelT = 0;
  private elecRattleTime = 0;
  private topRattleTime = 0;
  private readonly elecTargetClosed = new THREE.Vector3(0.225, 0.39, 0.392);
  private readonly elecStage1Pos = new THREE.Vector3(0.225, 0.438, 0.428);
  private readonly elecTargetOpen = new THREE.Vector3(0.56, 0.25, 0.45);
  private readonly unitCenter = new THREE.Vector3(0, 0.36, 0);
  private readonly _tmpPos = new THREE.Vector3();
  private readonly _tmpStartPos = new THREE.Vector3();
  private readonly _tmpEndPos = new THREE.Vector3();
  private readonly traySlotPositions: THREE.Vector3[] = Array.from({ length: 8 }, (_, i) => {
    const ang = (i / 8) * Math.PI * 2;
    return new THREE.Vector3(-0.22 + Math.cos(ang) * 0.036, 0.034, 0.72 + Math.sin(ang) * 0.036);
  });

  // Batched static backdrop/structural parts (ground, house wall, bayBack, tstat strip, disc box, whip, ref lines)
  private readonly staticBackdropParts: Array<{ geo: THREE.BufferGeometry; color: number; matrix?: THREE.Matrix4 }> = [];

  // X-Ray phase flow tube
  private xrayFlowGroup = new THREE.Group();
  private fanAngle = 0;

  constructor(refrigerant: 'R-454B' | 'R-410A' = 'R-454B') {
    this.root.name = 'CARRIER_24SCA536';
    this.textures = createDecalTextures(refrigerant);

    this.buildPadAndHouseWall();
    this.buildCabinetShell();
    this.buildCondenserCoilAndFan();
    this.buildControlBoxInterior();
    this.buildScrollCompressor();
    this.buildServiceValvesAndDrier();
    this.buildDisconnectBox();

    // Merge yard/house/fence/van/whip/lines into ONE draw call (always visible, RNG color-updated!)
    if (this.staticBackdropParts.length > 0) {
      const mergedBackdrop = new THREE.Mesh(
        mergeVertexColoredParts(this.staticBackdropParts),
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.22 })
      );
      mergedBackdrop.receiveShadow = true;
      this.staticBackdropParts.forEach((p) => p.geo.dispose());
      this.staticBackdropParts.length = 0;
      this.mergedBackdropMesh = mergedBackdrop;
      this.root.add(mergedBackdrop);
    }

    // Merge unit-side procedural fallback parts into ONE mesh hidden cleanly once Blender GLBs load!
    // (Eliminates all Z-fighting on disconnect/fuse/bay and reclaims ~3,500 duplicate triangles!)
    if (this.staticUnitFallbackParts.length > 0) {
      const fallbackMesh = new THREE.Mesh(
        mergeVertexColoredParts(this.staticUnitFallbackParts),
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, metalness: 0.28 })
      );
      fallbackMesh.receiveShadow = true;
      this.staticUnitFallbackParts.forEach((p) => p.geo.dispose());
      this.staticUnitFallbackParts.length = 0;
      this.proceduralUnitFallbackMesh = fallbackMesh;
      this.root.add(fallbackMesh);
    }

    if (this.staticVanFallbackParts.length > 0) {
      const vanFallback = new THREE.Mesh(
        mergeVertexColoredParts(this.staticVanFallbackParts),
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.56, metalness: 0.22 })
      );
      vanFallback.castShadow = true;
      vanFallback.receiveShadow = true;
      this.staticVanFallbackParts.forEach((p) => p.geo.dispose());
      this.staticVanFallbackParts.length = 0;
      this.proceduralVanFallbackMesh = vanFallback;
      this.root.add(vanFallback);
    }

    // Finalize batched InstancedMeshes for terminals & screws once all anchors are placed
    this.root.updateMatrixWorld(true);
    this.finalizeTerminalInstances();
    this.finalizeScrewInstances();

    this.buildVerletWiring();
    this.buildXrayAndProbes();
  }

  private pushStaticPart(
    geo: THREE.BufferGeometry,
    color: number,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0,
    rz = 0,
    role?: StaticBackdropColorRange['role']
  ): void {
    const vertCount = geo.index ? geo.index.count : geo.getAttribute('position').count;
    if (role) {
      this.staticBackdropRanges.push({
        startVertex: this.staticBackdropVertCursor,
        vertexCount: vertCount,
        role
      });
    }
    this.staticBackdropVertCursor += vertCount;
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(1, 1, 1)
    );
    this.staticBackdropParts.push({ geo, color, matrix: m });
  }

  private pushUnitFallbackPart(
    geo: THREE.BufferGeometry,
    color: number,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0,
    rz = 0
  ): void {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(1, 1, 1)
    );
    this.staticUnitFallbackParts.push({ geo, color, matrix: m });
  }

  private pushVanFallbackPart(
    geo: THREE.BufferGeometry,
    color: number,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0,
    rz = 0
  ): void {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(1, 1, 1)
    );
    this.staticVanFallbackParts.push({ geo, color, matrix: m });
  }

  private registerInteractive(obj: THREE.Object3D, data: Record<string, unknown>): void {
    obj.userData = { ...obj.userData, ...data };
    this.interactiveMeshes.push(obj);
  }

  private addTerminalPin(
    parent: THREE.Object3D,
    localPos: [number, number, number],
    nodeId: string,
    socketName: string,
    label: string,
    color = 0xd97706,
    size: [number, number, number] = [0.008, 0.016, 0.002],
    registerAsPrimaryProbe = true
  ): void {
    // Lightweight invisible Object3D anchor (0 draw calls!)
    const anchor = new THREE.Object3D();
    anchor.position.set(localPos[0], localPos[1], localPos[2]);
    anchor.name = socketName;
    parent.add(anchor);
    this.socketAnchors.set(socketName, anchor);
    if (registerAsPrimaryProbe || !this.terminalAnchors.has(nodeId)) {
      this.terminalAnchors.set(nodeId, anchor);
    }
    this.pendingPins.push({
      anchor,
      nodeId,
      socketName,
      label,
      color,
      size,
      isPrimary: registerAsPrimaryProbe
    });
  }

  private finalizeTerminalInstances(): void {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25, metalness: 0.9 });
    this.terminalInstMesh = new THREE.InstancedMesh(geo, mat, this.pendingPins.length);
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scl = new THREE.Vector3();
    const m = new THREE.Matrix4();
    const col = new THREE.Color();
    const meta: Array<Record<string, unknown>> = [];

    this.pendingPins.forEach((pin, idx) => {
      pin.anchor.getWorldPosition(pos);
      pin.anchor.getWorldQuaternion(quat);
      scl.set(pin.size[0], pin.size[1], pin.size[2]);
      m.compose(pos, quat, scl);
      const isStaged = pin.nodeId.startsWith('STAGE_FAN_');
      if (isStaged) {
        this.stagedPinEntries.push({ idx, nodeId: pin.nodeId, part: 'fan_motor', baseMatrix: m.clone() });
        this.terminalInstMesh.setMatrixAt(idx, this.zeroMat4);
      } else if (pin.nodeId.startsWith('STAGE_')) {
        // cap_dual & contactor now stage in the grounded New Part Box beside the Tool Bag
        this.terminalInstMesh.setMatrixAt(idx, this.zeroMat4);
      } else {
        this.terminalInstMesh.setMatrixAt(idx, m);
      }
      if (pin.isPrimary || !this.terminalInstanceMatrices.has(pin.nodeId)) {
        this.terminalInstanceMatrices.set(pin.nodeId, m.clone());
      }
      if (pin.nodeId === 'COIL_B' && !this.terminalInstanceMatrices.has('SEC_C')) {
        this.terminalInstanceMatrices.set('SEC_C', m.clone());
      }
      col.setHex(pin.color);
      this.terminalInstMesh.setColorAt(idx, col);
      meta.push({
        kind: 'terminal',
        nodeId: pin.nodeId,
        socketName: pin.socketName,
        label: pin.label
      });
    });

    this.terminalInstMesh.instanceMatrix.needsUpdate = true;
    this.terminalInstMesh.frustumCulled = false;
    if (this.terminalInstMesh.instanceColor) this.terminalInstMesh.instanceColor.needsUpdate = true;
    this.registerInteractive(this.terminalInstMesh, { instanceMeta: meta });
    this.root.add(this.terminalInstMesh);
  }

  private finalizeScrewInstances(): void {
    this.fastenerMounts = new FastenerMountManager(
      CARRIER_24SCA536_DEF,
      this.pendingFasteners,
      this.traySlotPositions
    );
    this.interactiveMeshes.push(...this.fastenerMounts.getInteractiveMeshes());
    this.root.add(this.fastenerMounts.group);

    // Component mounting screws/nuts (1 InstancedMesh, hidden when bay/top closed -> +0 DC idle!)
    const msGeo = new THREE.CylinderGeometry(0.0068, 0.0068, 0.011, 6);
    const msMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.9 });
    this.mountScrewInstMesh = new THREE.InstancedMesh(msGeo, msMat, this.mountScrewDefs.length);
    this.mountScrewInstMesh.name = 'COMPONENT_MOUNT_SCREWS';
    this.mountScrewInstMesh.frustumCulled = false;
    this.mountScrewInstMesh.visible = false;
    const msMeta: Array<Record<string, unknown>> = [];
    const msDummy = new THREE.Object3D();
    this.mountScrewDefs.forEach((def, i) => {
      msDummy.position.set(def.pos[0], def.pos[1], def.pos[2]);
      msDummy.rotation.set(def.rotX, 0, 0);
      msDummy.scale.set(1, 1, 1);
      msDummy.updateMatrix();
      this.mountScrewInstMesh.setMatrixAt(i, msDummy.matrix);
      msMeta.push({
        kind: 'mount_screw',
        part: def.part,
        screwId: def.screwId,
        label: def.label
      });
    });
    this.mountScrewInstMesh.instanceMatrix.needsUpdate = true;
    this.registerInteractive(this.mountScrewInstMesh, { instanceMeta: msMeta });
    this.root.add(this.mountScrewInstMesh);
    // Register stagingGroup once so lazy-built fan_motor stagingMesh is always included in SceneManager.raycastPool
    this.interactiveMeshes.push(this.stagingGroup);
    this.root.add(this.stagingGroup);
    // Unified Carrier AC swap controller (3A fuse, 45/5 µF dual cap, Eaton C25 contactor)
    for (const m of this.partSwapController.getInteractiveMeshes()) {
      this.interactiveMeshes.push(m);
    }
    this.root.add(this.partSwapController.root);
  }

  public getSettledTrayMask(): number {
    return this.fastenerMounts?.getSettledTrayMask() ?? 0;
  }

  public getTraySlotScrewIds(): Array<string | null> {
    return this.fastenerMounts?.getTraySlotScrewIds() ?? [];
  }

  public triggerPanelRattle(panel: 'elec' | 'top' = 'elec'): void {
    if (panel === 'elec') this.elecRattleTime = 0.28;
    else this.topRattleTime = 0.28;
  }

  private buildPadAndHouseWall(): void {
    // Concrete pad (960 × 76 × 960 mm) + chamfered edge trim & expansion groove
    this.concretePadMat = new THREE.MeshStandardMaterial({
      map: this.textures.concretePad,
      roughness: 0.92,
      metalness: 0.02
    });
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(0.96, 0.076, 0.96),
      this.concretePadMat
    );
    pad.position.set(0, -0.038, 0);
    pad.receiveShadow = true;
    this.root.add(pad);
    // Subtle chamfer lip + center expansion score line on concrete equipment pad
    this.pushStaticPart(new THREE.BoxGeometry(1.00, 0.016, 1.00), 0x9aa3ae, 0, -0.068, 0);
    this.pushStaticPart(new THREE.BoxGeometry(0.965, 0.004, 0.009), 0x64748b, 0, -0.001, 0);

    // Subtle feathered contact shadow quad beneath concrete pad (shown only on Balanced/Max -> 0 DC on Potato/Perf)
    const csGeo = new THREE.PlaneGeometry(1.24, 1.24);
    csGeo.rotateX(-Math.PI / 2);
    this.contactShadowMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0.52,
      depthWrite: false
    });
    this.contactShadowMesh = new THREE.Mesh(csGeo, this.contactShadowMat);
    this.contactShadowMesh.position.set(0, -0.0755, 0);
    this.contactShadowMesh.visible = false;
    this.root.add(this.contactShadowMesh);

    // Expanded residential backyard lawn (18 × 18 m, batched into staticBackdropMesh)
    const groundGeo = new THREE.PlaneGeometry(18, 18);
    groundGeo.rotateX(-Math.PI / 2);
    this.pushStaticPart(groundGeo, 0x3f543d, 0, -0.077, 1.5);

    // Upgraded Residential House Exterior (layered lap siding, corner trims, foundation vents, gutter, downspout & splash block)
    this.pushStaticPart(new THREE.BoxGeometry(9.6, 2.8, 0.16), 0xd6d3cb, -0.2, 1.32, -0.60, 0, 0, 0, 'siding');
    for (let s = 0; s < 11; s++) {
      this.pushStaticPart(new THREE.BoxGeometry(9.6, 0.032, 0.024), 0xc7c3ba, -0.2, 0.24 + s * 0.22, -0.514, 0.08, 0, 0, 'clapboard');
    }
    // Vertical corner trim boards framing the facade
    this.pushStaticPart(new THREE.BoxGeometry(0.14, 2.76, 0.05), 0xe2e8f0, -4.92, 1.34, -0.51, 0, 0, 0, 'trim');
    this.pushStaticPart(new THREE.BoxGeometry(0.14, 2.76, 0.05), 0xe2e8f0, 3.80, 1.34, -0.51, 0, 0, 0, 'trim');
    // Concrete foundation curb, lip cap & recessed crawlspace vents
    this.pushStaticPart(new THREE.BoxGeometry(9.6, 0.24, 0.19), 0x475569, -0.2, 0.04, -0.59);
    this.pushStaticPart(new THREE.BoxGeometry(9.64, 0.032, 0.22), 0x64748b, -0.2, 0.165, -0.58);
    for (const vxPos of [-1.75, 2.65]) {
      this.pushStaticPart(new THREE.BoxGeometry(0.42, 0.18, 0.03), 0x1e293b, vxPos, 0.04, -0.49);
      this.pushStaticPart(new THREE.BoxGeometry(0.38, 0.02, 0.04), 0x475569, vxPos, 0.06, -0.48);
      this.pushStaticPart(new THREE.BoxGeometry(0.38, 0.02, 0.04), 0x475569, vxPos, 0.01, -0.48);
    }
    // Overhanging roof soffit/fascia, aluminum rain gutter, vertical downspout & concrete splash block
    this.pushStaticPart(new THREE.BoxGeometry(9.8, 0.16, 0.48), 0x334155, -0.2, 2.74, -0.44);
    this.pushStaticPart(new THREE.BoxGeometry(9.8, 0.08, 0.04), 0xe2e8f0, -0.2, 2.68, -0.20, 0, 0, 0, 'trim');
    this.pushStaticPart(new THREE.BoxGeometry(9.8, 0.09, 0.10), 0xcbd5e1, -0.2, 2.64, -0.17);
    this.pushStaticPart(new THREE.BoxGeometry(0.08, 2.52, 0.08), 0xcbd5e1, 3.55, 1.38, -0.46);
    this.pushStaticPart(new THREE.BoxGeometry(0.08, 0.18, 0.34), 0xcbd5e1, 3.55, 2.58, -0.32, 0.45, 0, 0);
    this.pushStaticPart(new THREE.BoxGeometry(0.10, 0.12, 0.24), 0xcbd5e1, 3.55, 0.04, -0.35, -0.28, 0, 0);
    this.pushStaticPart(new THREE.BoxGeometry(0.24, 0.05, 0.44), 0x94a3b8, 3.55, -0.055, -0.18);
    // Recessed framed window with sloped exterior sill, header cap, mullions & sky-reflective dark glass
    this.pushStaticPart(new THREE.BoxGeometry(1.14, 0.98, 0.05), 0xe2e8f0, 1.65, 1.55, -0.50, 0, 0, 0, 'trim');
    this.pushStaticPart(new THREE.BoxGeometry(1.24, 0.06, 0.09), 0xf1f5f9, 1.65, 1.04, -0.47, 0.12, 0, 0, 'trim');
    this.pushStaticPart(new THREE.BoxGeometry(1.22, 0.06, 0.07), 0xf1f5f9, 1.65, 2.06, -0.48, 0, 0, 0, 'trim');
    this.pushStaticPart(new THREE.BoxGeometry(0.96, 0.80, 0.06), 0x1e2e44, 1.65, 1.55, -0.50);
    this.pushStaticPart(new THREE.BoxGeometry(0.03, 0.80, 0.07), 0xe2e8f0, 1.65, 1.55, -0.49, 0, 0, 0, 'trim');
    this.pushStaticPart(new THREE.BoxGeometry(0.96, 0.03, 0.07), 0xe2e8f0, 1.65, 1.55, -0.49, 0, 0, 0, 'trim');

    // Concrete driveway apron with expansion joints + chamfered stepping stones meeting condenser pad flush
    this.pushStaticPart(new THREE.BoxGeometry(3.2, 0.04, 6.8), 0x94a3b8, -3.3, -0.056, 2.6);
    this.pushStaticPart(new THREE.BoxGeometry(3.22, 0.005, 0.025), 0x64748b, -3.3, -0.035, 1.2);
    this.pushStaticPart(new THREE.BoxGeometry(3.22, 0.005, 0.025), 0x64748b, -3.3, -0.035, 3.6);
    this.pushStaticPart(new THREE.BoxGeometry(1.42, 0.036, 0.90), 0x94a3b8, -1.16, -0.057, 0.72);
    this.pushStaticPart(new THREE.BoxGeometry(0.46, 0.028, 0.42), 0xa3aeb8, -0.96, -0.056, 1.56);
    this.pushStaticPart(new THREE.BoxGeometry(0.46, 0.028, 0.42), 0xa3aeb8, -0.42, -0.056, 1.88);
    this.pushStaticPart(new THREE.BoxGeometry(0.46, 0.028, 0.42), 0xa3aeb8, 0.14, -0.056, 2.12);

    // Warm cedar backyard privacy fence with horizontal stringers, vertical posts & post caps
    const addFenceSpan = (x1: number, z1: number, x2: number, z2: number) => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      const ang = Math.atan2(x2 - x1, z2 - z1);
      const mx = (x1 + x2) * 0.5;
      const mz = (z1 + z2) * 0.5;
      this.pushStaticPart(new THREE.BoxGeometry(0.06, 1.55, len), 0x7c5335, mx, 0.70, mz, 0, ang, 0, 'fence');
      this.pushStaticPart(new THREE.BoxGeometry(0.09, 0.08, len), 0x644127, mx, 1.46, mz, 0, ang, 0, 'fenceRail');
      this.pushStaticPart(new THREE.BoxGeometry(0.09, 0.08, len), 0x644127, mx, 0.90, mz, 0, ang, 0, 'fenceRail');
      this.pushStaticPart(new THREE.BoxGeometry(0.09, 0.08, len), 0x644127, mx, 0.35, mz, 0, ang, 0, 'fenceRail');
      const posts = Math.max(2, Math.round(len / 2.2) + 1);
      for (let i = 0; i < posts; i++) {
        const t = i / (posts - 1);
        const px = x1 + (x2 - x1) * t;
        const pz = z1 + (z2 - z1) * t;
        this.pushStaticPart(new THREE.BoxGeometry(0.11, 1.66, 0.11), 0x5c3a21, px, 0.75, pz, 0, 0, 0, 'fencePost');
        this.pushStaticPart(new THREE.BoxGeometry(0.145, 0.036, 0.145), 0x4b2f1a, px, 1.59, pz, 0, 0, 0, 'fencePost');
      }
    };
    addFenceSpan(3.85, -0.55, 3.85, 4.75);
    addFenceSpan(-5.1, 4.75, 3.85, 4.75);
    addFenceSpan(-5.1, -0.55, -5.1, 4.75);

    // Procedural fallback HVAC Service Van (hidden cleanly once service_van.glb loads!)
    const vx = -3.15;
    const vz = 2.82;
    this.pushVanFallbackPart(new THREE.BoxGeometry(1.96, 1.82, 4.05), 0xf1f5f9, vx, 1.24, vz);
    this.pushVanFallbackPart(new THREE.BoxGeometry(1.98, 0.24, 4.08), 0x1e293b, vx, 0.42, vz);
    this.pushVanFallbackPart(new THREE.BoxGeometry(2.00, 0.14, 4.02), 0x0284c7, vx, 1.06, vz);
    this.pushVanFallbackPart(new THREE.BoxGeometry(1.92, 0.72, 0.78), 0xf1f5f9, vx, 0.80, vz - 2.26);
    this.pushVanFallbackPart(new THREE.BoxGeometry(1.12, 0.30, 0.04), 0x0f172a, vx, 0.72, vz - 2.66);
    this.pushVanFallbackPart(new THREE.BoxGeometry(0.28, 0.16, 0.05), 0xfef08a, vx - 0.72, 0.82, vz - 2.65);
    this.pushVanFallbackPart(new THREE.BoxGeometry(0.28, 0.16, 0.05), 0xfef08a, vx + 0.72, 0.82, vz - 2.65);
    this.pushVanFallbackPart(new THREE.BoxGeometry(0.12, 0.16, 0.06), 0xf59e0b, vx - 0.88, 0.82, vz - 2.64);
    this.pushVanFallbackPart(new THREE.BoxGeometry(0.12, 0.16, 0.06), 0xf59e0b, vx + 0.88, 0.82, vz - 2.64);
    this.pushVanFallbackPart(new THREE.BoxGeometry(1.78, 0.56, 0.08), 0x0f172a, vx, 1.48, vz - 2.02, 0.24, 0, 0);
    this.pushVanFallbackPart(new THREE.BoxGeometry(2.00, 0.48, 0.76), 0x0f172a, vx, 1.48, vz - 1.56);
    this.pushVanFallbackPart(new THREE.BoxGeometry(0.22, 0.28, 0.08), 0x1e293b, vx - 1.08, 1.24, vz - 1.88);
    this.pushVanFallbackPart(new THREE.BoxGeometry(0.22, 0.28, 0.08), 0x1e293b, vx + 1.08, 1.24, vz - 1.88);
    this.pushVanFallbackPart(new THREE.BoxGeometry(0.14, 0.44, 0.04), 0xdc2626, vx - 0.88, 1.02, vz + 2.03);
    this.pushVanFallbackPart(new THREE.BoxGeometry(0.14, 0.44, 0.04), 0xdc2626, vx + 0.88, 1.02, vz + 2.03);
    this.pushVanFallbackPart(new THREE.BoxGeometry(2.04, 0.22, 0.22), 0x1e293b, vx, 0.40, vz - 2.66);
    this.pushVanFallbackPart(new THREE.BoxGeometry(2.04, 0.22, 0.20), 0x1e293b, vx, 0.40, vz + 2.06);
    for (const wx of [vx - 0.94, vx + 0.94]) {
      for (const wz of [vz - 1.42, vz + 1.18]) {
        this.pushVanFallbackPart(new THREE.TorusGeometry(0.27, 0.095, 10, 24), 0x111827, wx, 0.329, wz, 0, Math.PI / 2, 0);
        this.pushVanFallbackPart(new THREE.CylinderGeometry(0.24, 0.24, 0.20, 20), 0x111827, wx, 0.329, wz, 0, 0, Math.PI / 2);
        this.pushVanFallbackPart(new THREE.CylinderGeometry(0.18, 0.18, 0.24, 20), 0xcbd5e1, wx, 0.329, wz, 0, 0, Math.PI / 2);
        this.pushVanFallbackPart(new THREE.CylinderGeometry(0.055, 0.055, 0.26, 10), 0x334155, wx, 0.329, wz, 0, 0, Math.PI / 2);
      }
    }
    this.pushVanFallbackPart(new THREE.CylinderGeometry(0.08, 0.09, 0.10, 10), 0xf59e0b, vx, 2.20, vz - 1.25);
    for (const rz of [vz - 0.8, vz + 0.4, vz + 1.5]) {
      this.pushVanFallbackPart(new THREE.BoxGeometry(1.88, 0.05, 0.06), 0xcbd5e1, vx, 2.21, rz);
    }
    this.pushVanFallbackPart(new THREE.BoxGeometry(0.05, 0.06, 3.25), 0xcbd5e1, vx + 0.42, 2.28, vz + 0.25);
    this.pushVanFallbackPart(new THREE.BoxGeometry(0.05, 0.06, 3.25), 0xcbd5e1, vx + 0.82, 2.28, vz + 0.25);
    for (let r = 0; r < 9; r++) {
      this.pushVanFallbackPart(new THREE.BoxGeometry(0.40, 0.03, 0.03), 0x94a3b8, vx + 0.62, 2.28, vz - 1.15 + r * 0.36);
    }

    // Clickable yard-facing side sliding cargo door with seamless stripe + FieldCraft branding (+1 DC)
    const vc = document.createElement('canvas');
    vc.width = 512;
    vc.height = 512;
    const vctx = vc.getContext('2d')!;
    vctx.fillStyle = '#f1f5f9';
    vctx.fillRect(0, 0, 512, 512);
    // Subtle door seam frame
    vctx.strokeStyle = '#94a3b8';
    vctx.lineWidth = 10;
    vctx.strokeRect(5, 5, 502, 502);
    // Continuation of FieldCraft sky-blue side livery stripe (aligned to door height)
    vctx.fillStyle = '#0284c7';
    vctx.fillRect(0, 294, 512, 52);
    // Company branding & Parts callout
    vctx.fillStyle = '#0f172a';
    vctx.font = 'bold 42px sans-serif';
    vctx.textAlign = 'center';
    vctx.fillText('FIELDCRAFT', 256, 178);
    vctx.fillStyle = '#0284c7';
    vctx.font = 'bold 26px monospace';
    vctx.fillText('HVAC / R SERVICE', 256, 222);
    vctx.fillStyle = '#ffffff';
    vctx.font = 'bold 22px monospace';
    vctx.fillText('[E] VAN PARTS STOCK', 256, 328);
    // Recessed dark door handle
    vctx.fillStyle = '#1e293b';
    vctx.fillRect(42, 376, 54, 18);
    const vanDoorTex = new THREE.CanvasTexture(vc);
    vanDoorTex.colorSpace = THREE.SRGBColorSpace;
    vanDoorTex.anisotropy = 4;
    this.vanDoorTex = vanDoorTex;

    const vanDoorMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.18, 1.42),
      new THREE.MeshStandardMaterial({ map: vanDoorTex, roughness: 0.44, metalness: 0.14 })
    );
    vanDoorMesh.rotation.y = Math.PI / 2;
    vanDoorMesh.position.set(-2.14, 1.136, vz - 0.35);
    this.vanDoorMesh = vanDoorMesh;
    this.registerInteractive(vanDoorMesh, {
      kind: 'service_van',
      label: 'Service Van Parts Stock (Click or press E for Van Parts)'
    });
    this.root.add(vanDoorMesh);
  }

  private buildCabinetShell(): void {
    const sheetMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      color: 0xffffff,
      roughness: 0.45,
      metalness: 0.35
    });
    this.cabinetShellMat = sheetMat;
    this.paintedSteelMats.push(sheetMat);
    this.cabinetMats.push(sheetMat);
    this.cabinetOrigColors.push(0xffffff);

    // Merge base pan + 4 corner posts + 4 wraparound louvered guards into ONE draw call!
    const shellParts: Array<{ geo: THREE.BufferGeometry; color: number; matrix?: THREE.Matrix4 }> = [];
    const tempGeos: THREE.BufferGeometry[] = [];
    const pushBox = (w: number, h: number, d: number, x: number, y: number, z: number, color: number) => {
      const g = new THREE.BoxGeometry(w, h, d);
      tempGeos.push(g);
      shellParts.push({ geo: g, color, matrix: new THREE.Matrix4().makeTranslation(x, y, z) });
    };
    pushBox(0.79, 0.045, 0.79, 0, 0.0225, 0, 0x334155);
    pushBox(0.062, 0.675, 0.062, -0.364, 0.379, -0.364, 0x8c96a0);
    pushBox(0.062, 0.675, 0.062, 0.364, 0.379, -0.364, 0x8c96a0);
    pushBox(0.062, 0.675, 0.062, -0.364, 0.379, 0.364, 0x8c96a0);
    pushBox(0.062, 0.675, 0.062, 0.364, 0.379, 0.364, 0x8c96a0);
    pushBox(0.73, 0.666, 0.014, 0, 0.375, -0.388, 0x8c96a0);
    pushBox(0.014, 0.666, 0.73, -0.388, 0.375, 0, 0x8c96a0);
    // Sealed right wall flush to front-right corner post with tight service valve cutout (z in [-0.365,-0.188], y in [0.098,0.218])
    pushBox(0.014, 0.490, 0.73, 0.388, 0.463, 0, 0x8c96a0);
    pushBox(0.014, 0.178, 0.553, 0.388, 0.131, 0.088, 0x8c96a0);
    pushBox(0.014, 0.056, 0.179, 0.388, 0.070, -0.275, 0x8c96a0);
    // Front-left wall + upper electrical header + lower skirt
    pushBox(0.445, 0.666, 0.014, -0.142, 0.375, 0.388, 0x8c96a0);
    pushBox(0.293, 0.070, 0.014, 0.218, 0.673, 0.388, 0x8c96a0);
    pushBox(0.293, 0.100, 0.014, 0.218, 0.092, 0.388, 0x8c96a0);
    // Internal electrical-bay sheet-metal bulkhead enclosing control box
    pushBox(0.320, 0.516, 0.012, 0.228, 0.390, 0.306, 0x475569);
    pushBox(0.012, 0.516, 0.086, 0.074, 0.390, 0.345, 0x475569);
    pushBox(0.014, 0.516, 0.086, 0.381, 0.390, 0.345, 0x475569);
    pushBox(0.320, 0.012, 0.086, 0.228, 0.642, 0.345, 0x475569);
    pushBox(0.320, 0.012, 0.086, 0.228, 0.138, 0.345, 0x475569);
    // Stamped horizontal louver guard ribs on back/left/right panels (authentic Carrier silhouette)
    for (let i = 0; i < 6; i++) {
      const ly = 0.14 + i * 0.085;
      pushBox(0.68, 0.020, 0.012, 0, ly, -0.399, 0x64748b);
      pushBox(0.012, 0.020, 0.68, -0.399, ly, 0, 0x64748b);
      if (ly < 0.225) {
        pushBox(0.012, 0.020, 0.52, 0.399, ly, 0.08, 0x64748b);
      } else {
        pushBox(0.012, 0.020, 0.68, 0.399, ly, 0, 0x64748b);
      }
    }
    // Lower/upper electrical bay perimeter flange lip
    pushBox(0.306, 0.014, 0.018, 0.223, 0.641, 0.387, 0x64748b);
    pushBox(0.306, 0.014, 0.018, 0.223, 0.139, 0.387, 0x64748b);

    const mergedShell = new THREE.Mesh(mergeVertexColoredParts(shellParts), sheetMat);
    this.proceduralShellMesh = mergedShell;
    tempGeos.forEach((g) => g.dispose());
    mergedShell.castShadow = true;
    mergedShell.receiveShadow = true;
    this.occluderMeshes.push(mergedShell);
    this.root.add(mergedShell);

    // Combined Carrier Nameplate + GHS A2L decal in ONE draw call (nudged left clear of 3D multimeter!)
    const frontDecal = new THREE.Mesh(
      new THREE.PlaneGeometry(0.28, 0.11),
      new THREE.MeshStandardMaterial({ map: this.textures.frontCabinetDecal, roughness: 0.48, transparent: true })
    );
    frontDecal.position.set(-0.205, 0.46, 0.397);
    this.frontDecalMesh = frontDecal;
    this.root.add(frontDecal);

    // Removable Louvered Electrical Access Cover
    this.elecCoverMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.42, metalness: 0.4 });
    this.paintedSteelMats.push(this.elecCoverMat);
    const cover = new THREE.Mesh(
      new THREE.BoxGeometry(0.30, 0.50, 0.016),
      this.elecCoverMat
    );
    this.proceduralCoverMesh = cover;
    cover.castShadow = true;
    cover.receiveShadow = true;
    this.registerInteractive(cover, {
      kind: 'panel',
      panel: 'elec',
      label: 'Electrical Access Cover (4× 5/16" Hex Screws)'
    });
    this.occluderMeshes.push(cover);
    this.elecPanelPivot.add(cover);

    // Wiring diagram sticker on INNER face (clickable when panel is removed & flipped face-up!)
    const diagInner = new THREE.Mesh(
      new THREE.PlaneGeometry(0.26, 0.34),
      new THREE.MeshStandardMaterial({ map: this.textures.wiringDiagram, roughness: 0.7 })
    );
    diagInner.rotation.y = Math.PI;
    diagInner.position.set(0, 0, -0.009);
    diagInner.visible = false;
    this.diagInnerMesh = diagInner;
    this.registerInteractive(diagInner, {
      kind: 'wiring_schematic',
      label: 'OEM Wiring Schematic (Click to inspect & trace live 2D flow)'
    });
    this.elecPanelPivot.add(diagInner);

    // NFPA 70E warning on OUTER face (matte paper/vinyl roughness resists summer midday glare!)
    const nfpaOuter = new THREE.Mesh(
      new THREE.PlaneGeometry(0.11, 0.07),
      new THREE.MeshStandardMaterial({ map: this.textures.nfpaLabel, roughness: 0.80, metalness: 0.0, envMapIntensity: 0.35 })
    );
    nfpaOuter.position.set(0, 0.14, 0.009);
    this.nfpaOuterMesh = nfpaOuter;
    this.registerInteractive(nfpaOuter, {
      kind: 'panel',
      panel: 'elec',
      label: 'Electrical Access Cover (4× 5/16" Hex Screws)'
    });
    this.elecPanelPivot.add(nfpaOuter);

    this.elecPanelPivot.position.set(0.225, 0.39, 0.392);
    this.root.add(this.elecPanelPivot);

    // Queue 4× 5/16" hex screws for data-driven FastenerMountManager (matches CARRIER_24SCA536_DEF sockets)
    const screwPos: Array<[string, string, number, number]> = [
      ['SCREW_ELEC_1', 'SOCK_SCREW_PANEL_ELEC_1', 0.095, 0.615],
      ['SCREW_ELEC_2', 'SOCK_SCREW_PANEL_ELEC_2', 0.355, 0.615],
      ['SCREW_ELEC_3', 'SOCK_SCREW_PANEL_ELEC_3', 0.095, 0.165],
      ['SCREW_ELEC_4', 'SOCK_SCREW_PANEL_ELEC_4', 0.355, 0.165]
    ];
    for (const [id, socketName, x, y] of screwPos) {
      const m = new THREE.Matrix4()
        .makeRotationX(Math.PI / 2)
        .setPosition(x, y, 0.405);
      this.pendingFasteners.push({
        partId: 'panel_elec',
        panelKey: 'elec',
        socketName,
        screwId: id,
        label: `5/16" Hex Screw (${id.replace('SCREW_ELEC_', '#')})`,
        matrix: m,
        normal: new THREE.Vector3(0, 0, 1)
      });
    }
  }

  private buildCondenserCoilAndFan(): void {
    // Instanced aluminum condenser fins arranged as a hollow 3-sided perimeter U-coil (1 draw call!)
    // Leaves central chamber clear so fan blades, PSC motor & Copeland scroll read cleanly from above.
    const finGeo = new THREE.BoxGeometry(0.036, 0.54, 0.004);
    const finMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.38, metalness: 0.72 });
    this.brushedMetalMats.push(finMat);
    const finCount = 36;
    const fins = new THREE.InstancedMesh(finGeo, finMat, finCount);
    const dummy = new THREE.Object3D();
    let fi = 0;
    // Left wall (12 fins along z = -0.28..+0.28)
    for (let i = 0; i < 12; i++) {
      dummy.position.set(-0.345, 0.34, -0.28 + (i / 11) * 0.56);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      fins.setMatrixAt(fi++, dummy.matrix);
    }
    // Back wall (12 fins along x = -0.28..+0.28)
    for (let i = 0; i < 12; i++) {
      dummy.position.set(-0.28 + (i / 11) * 0.56, 0.34, -0.345);
      dummy.rotation.set(0, Math.PI / 2, 0);
      dummy.updateMatrix();
      fins.setMatrixAt(fi++, dummy.matrix);
    }
    // Right wall (12 fins along z = -0.28..+0.12, stopping short of the front-right electrical bay)
    for (let i = 0; i < 12; i++) {
      dummy.position.set(0.345, 0.34, -0.28 + (i / 11) * 0.40);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      fins.setMatrixAt(fi++, dummy.matrix);
    }
    fins.instanceMatrix.needsUpdate = true;
    this.finsMesh = fins;
    this.root.add(fins);

    // Removable cottonwood fluff debris blanket
    this.cottonwoodMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.55, 0.76),
      new THREE.MeshStandardMaterial({ color: 0xd6cfc2, roughness: 1.0, transparent: true, opacity: 0.72 })
    );
    this.cottonwoodMesh.position.set(0, 0.35, -0.02);
    this.cottonwoodMesh.visible = false;
    this.registerInteractive(this.cottonwoodMesh, {
      kind: 'condenser_coil',
      label: 'Cottonwood-Matted Condenser Coil (Click to clean)'
    });
    this.root.add(this.cottonwoodMesh);

    // Copper coil U-bend header bundle along condenser edge (batched into staticBackdropMesh)
    for (let u = 0; u < 5; u++) {
      const uy = 0.14 + u * 0.095;
      const uBend = new THREE.TorusGeometry(0.022, 0.006, 6, 10, Math.PI);
      this.pushStaticPart(uBend, 0xb87333, 0.30, uy, -0.33, 0, Math.PI / 2, Math.PI / 2);
    }

    // Top Shroud, concentric wire fan grille rings, 4 radial cross-spokes & PSC fan motor housing (1 DC!)
    const shroudMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      color: 0xffffff,
      roughness: 0.48,
      metalness: 0.38
    });
    const topParts: Array<{ geo: THREE.BufferGeometry; color: number; matrix?: THREE.Matrix4 }> = [];
    const topTemps: THREE.BufferGeometry[] = [];
    const addTop = (g: THREE.BufferGeometry, color: number) => {
      topTemps.push(g);
      topParts.push({ geo: g, color });
    };
    // Real circular-cutout top shroud (0.81 x 0.81 m with centered Ø0.69 m hole so fan & compressor are visible!)
    const shroudShape = new THREE.Shape();
    const hs = 0.405;
    shroudShape.moveTo(-hs, -hs);
    shroudShape.lineTo(hs, -hs);
    shroudShape.lineTo(hs, hs);
    shroudShape.lineTo(-hs, hs);
    shroudShape.closePath();

    const fanHole = new THREE.Path();
    fanHole.absarc(0, 0, 0.345, 0, Math.PI * 2, true);
    shroudShape.holes.push(fanHole);

    const rimG = new THREE.ExtrudeGeometry(shroudShape, {
      depth: 0.055,
      bevelEnabled: false,
      curveSegments: 32
    });
    rimG.rotateX(Math.PI / 2);
    rimG.translate(0, 0.7325, 0);
    addTop(rimG, 0x64748b);
    // Raised circular discharge orifice lip
    const throatG = new THREE.TorusGeometry(0.345, 0.014, 8, 32);
    throatG.rotateX(Math.PI / 2);
    throatG.translate(0, 0.734, 0);
    addTop(throatG, 0x475569);
    for (const r of [0.11, 0.19, 0.27, 0.34]) {
      const tg = new THREE.TorusGeometry(r, 0.005, 6, 32);
      tg.rotateX(Math.PI / 2);
      tg.translate(0, 0.738, 0);
      addTop(tg, 0x1e293b);
    }
    // 4 radial wire-grille cross-spokes tying concentric rings together
    for (const ang of [0, Math.PI / 4, Math.PI / 2, (Math.PI * 3) / 4]) {
      const spG = new THREE.BoxGeometry(0.69, 0.007, 0.007);
      spG.rotateY(ang);
      spG.translate(0, 0.738, 0);
      addTop(spG, 0x1e293b);
    }
    // Black PSC condenser fan motor housing suspended beneath center grille + shaft collar + 4 silver mounting nuts
    const motorG = new THREE.CylinderGeometry(0.068, 0.068, 0.088, 16);
    motorG.translate(0, 0.692, 0);
    addTop(motorG, 0x0f172a);
    const shaftG = new THREE.CylinderGeometry(0.008, 0.008, 0.06, 8);
    shaftG.translate(0, 0.635, 0);
    addTop(shaftG, 0xe2e8f0);
    for (const ma of [Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4, (7 * Math.PI) / 4]) {
      const nutG = new THREE.CylinderGeometry(0.008, 0.008, 0.010, 6);
      nutG.translate(Math.cos(ma) * 0.048, 0.742, Math.sin(ma) * 0.048);
      addTop(nutG, 0xe2e8f0);
    }
    const topMerged = new THREE.Mesh(mergeVertexColoredParts(topParts), shroudMat);
    this.proceduralTopMerged = topMerged;
    this.occluderMeshes.push(topMerged);
    topTemps.forEach((g) => g.dispose());
    topMerged.castShadow = true;
    this.registerInteractive(topMerged, {
      kind: 'panel',
      panel: 'top',
      label: 'Top Fan'
    });
    this.cabinetMats.push(shroudMat);
    this.cabinetOrigColors.push(0xffffff);
    this.topGrilleGroup.add(topMerged);
    this.root.add(this.topGrilleGroup);

    // PSC fan motor internal terminal anchors (for wiring harness termination)
    this.addTerminalPin(this.root, [0.02, 0.64, 0.04], 'FAN_C', 'SOCK_TERM_FAN1_C', 'Fan Motor C (Blue)', 0x2563eb, [0.006, 0.008, 0.004]);
    this.addTerminalPin(this.root, [0.04, 0.64, 0.02], 'FAN_S', 'SOCK_TERM_FAN1_S', 'Fan Motor S (Purple)', 0x7e22ce, [0.006, 0.008, 0.004]);
    this.addTerminalPin(this.root, [0.03, 0.64, 0.05], 'FAN_R', 'SOCK_TERM_FAN1_R', 'Fan Motor R (Black)', 0x18181b, [0.006, 0.008, 0.004]);

    // Queue 4× 1/4" top grille hex screws for data-driven FastenerMountManager
    const topCoords: Array<[string, string, number, number]> = [
      ['SCREW_TOP_1', 'SOCK_SCREW_TOP_1', -0.35, -0.35],
      ['SCREW_TOP_2', 'SOCK_SCREW_TOP_2', 0.35, -0.35],
      ['SCREW_TOP_3', 'SOCK_SCREW_TOP_3', -0.35, 0.35],
      ['SCREW_TOP_4', 'SOCK_SCREW_TOP_4', 0.35, 0.35]
    ];
    for (const [id, socketName, x, z] of topCoords) {
      const m = new THREE.Matrix4().makeTranslation(x, 0.738, z);
      this.pendingFasteners.push({
        partId: 'panel_top_grille',
        panelKey: 'top',
        socketName,
        screwId: id,
        label: `1/4" Hex Screw (${id.replace('SCREW_TOP_', '#')})`,
        matrix: m,
        normal: new THREE.Vector3(0, 1, 0)
      });
    }

    // 3-Blade Swept Aluminum Fan Prop merged into ONE vertex-colored Mesh!
    this.fanBladePivot.position.set(0, 0.625, 0);
    const hubG = new THREE.CylinderGeometry(0.044, 0.044, 0.048, 16);
    const fanParts: Array<{ geo: THREE.BufferGeometry; color: number; matrix?: THREE.Matrix4 }> = [
      { geo: hubG, color: 0x1e293b }
    ];
    const bladeGeos: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 3; i++) {
      const armG = new THREE.BoxGeometry(0.095, 0.009, 0.022);
      const armM = new THREE.Matrix4()
        .makeRotationY((i * Math.PI * 2) / 3)
        .multiply(new THREE.Matrix4().makeTranslation(0.062, 0.005, 0));
      bladeGeos.push(armG);
      fanParts.push({ geo: armG, color: 0x94a3b8, matrix: armM });

      const bg = new THREE.BoxGeometry(0.25, 0.007, 0.115);
      const m = new THREE.Matrix4()
        .makeRotationY((i * Math.PI * 2) / 3)
        .multiply(new THREE.Matrix4().makeTranslation(0.165, 0, 0))
        .multiply(new THREE.Matrix4().makeRotationX(0.38));
      bladeGeos.push(bg);
      fanParts.push({ geo: bg, color: 0xcbd5e1, matrix: m });
    }
    this.fanBladeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.30, metalness: 0.72 });
    this.brushedMetalMats.push(this.fanBladeMat);
    const mergedFan = new THREE.Mesh(
      mergeVertexColoredParts(fanParts as Array<{ geo: THREE.BufferGeometry; color: number; matrix?: THREE.Matrix4 }>),
      this.fanBladeMat
    );
    this.proceduralFanMesh = mergedFan;
    hubG.dispose();
    bladeGeos.forEach((g) => g.dispose());
    this.fanBladePivot.add(mergedFan);
    this.root.add(this.fanBladePivot);
  }

  private buildControlBoxInterior(): void {
    // Slate interior backplate + rubber cable grommets + zip-tie loom clips + ATC fuse holder (hidden once GLBs load!)
    this.pushUnitFallbackPart(new THREE.BoxGeometry(0.28, 0.48, 0.012), 0x4b5563, 0.225, 0.39, 0.305);
    // 3 black rubber entry bushings/grommets
    this.pushUnitFallbackPart(new THREE.TorusGeometry(0.015, 0.005, 6, 12), 0x0f172a, 0.095, 0.19, 0.315);
    this.pushUnitFallbackPart(new THREE.TorusGeometry(0.015, 0.005, 6, 12), 0x0f172a, 0.095, 0.54, 0.315);
    this.pushUnitFallbackPart(new THREE.TorusGeometry(0.013, 0.004, 6, 12), 0x0f172a, 0.33, 0.19, 0.315);
    // Black cable-tie loom saddles along left/right backplate rails
    for (const cy of [0.28, 0.40, 0.50]) {
      this.pushUnitFallbackPart(new THREE.BoxGeometry(0.016, 0.010, 0.014), 0x0f172a, 0.105, cy, 0.316);
    }
    // Weatherproof black inline ATC fuse holder with twin wire entry grommets & backplate mounting ear
    this.pushUnitFallbackPart(new THREE.BoxGeometry(0.032, 0.020, 0.015), 0x111827, 0.18, 0.28, 0.319);
    this.pushUnitFallbackPart(new THREE.BoxGeometry(0.036, 0.005, 0.017), 0x1e293b, 0.18, 0.270, 0.320);
    this.pushUnitFallbackPart(new THREE.CylinderGeometry(0.005, 0.006, 0.008, 8), 0x0f172a, 0.160, 0.28, 0.321, 0, 0, Math.PI / 2);
    this.pushUnitFallbackPart(new THREE.CylinderGeometry(0.005, 0.006, 0.008, 8), 0x0f172a, 0.200, 0.28, 0.321, 0, 0, Math.PI / 2);
    // Silver ATC blade shoulders seated cleanly inside holder beneath the translucent purple fuse body
    this.pushUnitFallbackPart(new THREE.BoxGeometry(0.004, 0.010, 0.003), 0xe2e8f0, 0.174, 0.271, 0.328);
    this.pushUnitFallbackPart(new THREE.BoxGeometry(0.004, 0.010, 0.003), 0xe2e8f0, 0.186, 0.271, 0.328);
    // Stamped galvanized-steel bonding lug + serrated washer + bright green hex-head 10-32 grounding screw
    this.pushUnitFallbackPart(new THREE.BoxGeometry(0.022, 0.016, 0.004), 0xcbd5e1, 0.13, 0.21, 0.313);
    this.pushUnitFallbackPart(new THREE.CylinderGeometry(0.0045, 0.0045, 0.012, 8), 0xcbd5e1, 0.120, 0.21, 0.318, 0, 0, Math.PI / 2);
    this.pushUnitFallbackPart(new THREE.CylinderGeometry(0.007, 0.007, 0.002, 10), 0x94a3b8, 0.13, 0.21, 0.316, Math.PI / 2, 0, 0);
    this.pushUnitFallbackPart(new THREE.CylinderGeometry(0.0054, 0.0054, 0.007, 6), 0x16a34a, 0.13, 0.21, 0.320, Math.PI / 2, 0, 0);
    this.pushUnitFallbackPart(new THREE.BoxGeometry(0.007, 0.0016, 0.0018), 0x052e16, 0.13, 0.21, 0.324);

    // Helper for molded 0.250" female quick-connect crimp boots (+0 DC, hidden once instanced GLB boots load!)
    const addSpadeBoot = (x: number, y: number, z: number, color: number, rx = 0, ry = 0, rz = 0, neckSign = -1) => {
      this.pushUnitFallbackPart(new THREE.CylinderGeometry(0.0036, 0.0042, 0.011, 8), color, x, y, z, rx, ry, rz);
      const nx = x + Math.sin(-rz) * (neckSign * 0.006);
      const ny = y + Math.cos(-rz) * (neckSign * 0.006);
      this.pushUnitFallbackPart(new THREE.BoxGeometry(0.0074, 0.0038, 0.0046), 0xd9a441, nx, ny, z, rx, ry, rz);
    };
    // Helper for properly oriented ribbed/winged wire nuts (hidden once instanced GLB nuts load!)
    const addWireNut = (x: number, y: number, z: number, color: number, rz = 0) => {
      this.pushUnitFallbackPart(new THREE.CylinderGeometry(0.0040, 0.0070, 0.015, 10), color, x, y + 0.002, z, 0, 0, rz);
      this.pushUnitFallbackPart(new THREE.CylinderGeometry(0.0072, 0.0086, 0.005, 10), color, x, y - 0.007, z, 0, 0, rz);
      this.pushUnitFallbackPart(new THREE.BoxGeometry(0.019, 0.012, 0.0026), color, x, y + 0.002, z, 0, 0, rz);
      this.pushUnitFallbackPart(new THREE.CylinderGeometry(0.0030, 0.0040, 0.003, 8), color, x, y + 0.010, z, 0, 0, rz);
    };

    this.bayLight = new THREE.PointLight(0xf8fafc, 0.28, 1.15, 2.0);
    this.bayLight.position.set(0.20, 0.48, 0.62);
    this.root.add(this.bayLight);

    // 1. Eaton C25CNB130T 1P+Shunt Contactor (stepped phenolic housing, DIN ears, arc barriers, box lugs, shunt bar, coil bobbins!)
    const contactorGroup = new THREE.Group();
    contactorGroup.position.set(0.17, 0.45, 0.335);
    this.contactorGroup = contactorGroup;

    this.contactorBodyMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.08
    });
    const conParts: Array<{ geo: THREE.BufferGeometry; color: number; matrix?: THREE.Matrix4 }> = [];
    const conTemps: THREE.BufferGeometry[] = [];
    const addCon = (
      geo: THREE.BufferGeometry,
      color: number,
      x: number,
      y: number,
      z: number,
      rx = 0,
      ry = 0,
      rz = 0
    ) => {
      conTemps.push(geo);
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
        new THREE.Vector3(1, 1, 1)
      );
      conParts.push({ geo, color, matrix: m });
    };
    // Galvanized steel DIN mounting baseplate & slotted mounting ears
    addCon(new THREE.BoxGeometry(0.064, 0.088, 0.004), 0x94a3b8, 0, 0, -0.025);
    for (const ex of [-0.033, 0.033]) {
      for (const ey of [-0.034, 0.034]) {
        addCon(new THREE.BoxGeometry(0.007, 0.005, 0.0045), 0x94a3b8, ex, ey - 0.005, -0.025);
        addCon(new THREE.BoxGeometry(0.007, 0.005, 0.0045), 0x94a3b8, ex, ey + 0.005, -0.025);
      }
    }
    // Stepped matte charcoal-black phenolic housing (#1e2024)
    addCon(new THREE.BoxGeometry(0.052, 0.074, 0.034), 0x1e2024, 0, 0, -0.006);
    addCon(new THREE.BoxGeometry(0.048, 0.054, 0.016), 0x1e2024, 0, 0, 0.016);
    addCon(new THREE.BoxGeometry(0.044, 0.038, 0.010), 0x26292e, 0, 0, 0.025);
    // Raised vertical inter-pole arc barriers separating L1/T1 from L2/T2 and outer shoulders
    for (const bx of [-0.0245, 0, 0.0245]) {
      addCon(new THREE.BoxGeometry(0.0032, 0.024, 0.026), 0x14161a, bx, 0.037, 0.015);
      addCon(new THREE.BoxGeometry(0.0032, 0.024, 0.026), 0x14161a, bx, -0.037, 0.015);
    }
    // Recessed brass/steel box lugs (L1/L2, T1/T2) with slotted hex clamping screws
    for (const lx of [-0.013, 0.013]) {
      for (const ly of [-0.038, 0.038]) {
        // Brass box-lug frame & steel hex screw head with dark screw slot
        addCon(new THREE.BoxGeometry(0.014, 0.013, 0.011), 0xd9a441, lx, ly, 0.016);
        addCon(new THREE.CylinderGeometry(0.0044, 0.0044, 0.005, 6), 0xe2e8f0, lx, ly, 0.023, Math.PI / 2, 0, 0);
        addCon(new THREE.BoxGeometry(0.0072, 0.0014, 0.0018), 0x334155, lx, ly, 0.026);
      }
    }
    // Solid copper L2-T2 shunt bridge bar clearly visible along right pole
    addCon(new THREE.BoxGeometry(0.0068, 0.086, 0.0085), 0xd97706, 0.014, 0, 0.020);
    addCon(new THREE.BoxGeometry(0.0080, 0.026, 0.004), 0xc87533, 0.020, 0, 0.026);
    // Side-mounted 24V coil bobbin (amber/tan wound coil core + black shroud + brass 0.250" side spade tabs)
    for (const sx of [-1, 1]) {
      addCon(new THREE.CylinderGeometry(0.012, 0.012, 0.011, 10), 0xc27a2d, sx * 0.028, 0, -0.003, 0, 0, Math.PI / 2);
      addCon(new THREE.BoxGeometry(0.004, 0.028, 0.024), 0x111827, sx * 0.032, 0, -0.003);
      addCon(new THREE.BoxGeometry(0.009, 0.0068, 0.0018), 0xd9a441, sx * 0.031, 0, 0.016);
    }
    // Recessed rectangular plunger well bezel around center test plunger
    addCon(new THREE.BoxGeometry(0.028, 0.003, 0.006), 0x0f1115, 0, 0.010, 0.031);
    addCon(new THREE.BoxGeometry(0.028, 0.003, 0.006), 0x0f1115, 0, -0.010, 0.031);
    addCon(new THREE.BoxGeometry(0.003, 0.023, 0.006), 0x0f1115, -0.0125, 0, 0.031);
    addCon(new THREE.BoxGeometry(0.003, 0.023, 0.006), 0x0f1115, 0.0125, 0, 0.031);

    const conBody = new THREE.Mesh(mergeVertexColoredParts(conParts), this.contactorBodyMat);
    this.proceduralContactorBody = conBody;
    conTemps.forEach((g) => g.dispose());
    this.registerInteractive(conBody, {
      kind: 'part',
      partId: 'contactor_c25',
      label: 'Eaton C25CNB130T 1P+Shunt 30A Contactor'
    });
    contactorGroup.add(conBody);

    const legend = new THREE.Mesh(
      new THREE.PlaneGeometry(0.042, 0.020),
      new THREE.MeshStandardMaterial({ map: this.textures.contactorLegend, roughness: 0.5 })
    );
    legend.position.set(0, 0.022, 0.0310);
    this.contactorLegendMesh = legend;
    contactorGroup.add(legend);

    // Crisp recessed spring-loaded center black test plunger with beveled face
    const pBaseG = new THREE.BoxGeometry(0.020, 0.015, 0.012);
    const pBevelG = new THREE.BoxGeometry(0.016, 0.011, 0.004);
    pBevelG.translate(0, 0, 0.007);
    const pMarkG = new THREE.BoxGeometry(0.010, 0.0022, 0.0012);
    pMarkG.translate(0, 0, 0.0094);
    this.contactorPlunger = new THREE.Mesh(
      mergeVertexColoredParts([
        { geo: pBaseG, color: 0x0f172a },
        { geo: pBevelG, color: 0x1e293b },
        { geo: pMarkG, color: 0x94a3b8 }
      ]),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.1 })
    );
    pBaseG.dispose();
    pBevelG.dispose();
    pMarkG.dispose();
    this.contactorPlunger.position.set(0, 0.0, 0.032);
    contactorGroup.add(this.contactorPlunger);

    this.contactorArcMat = new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      emissive: new THREE.Color(0x38bdf8),
      emissiveIntensity: 0.65,
      roughness: 0.2,
      metalness: 0,
      transparent: true,
      opacity: 0.92
    });
    this.contactorArcMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.018, 10, 10),
      this.contactorArcMat
    );
    this.contactorArcMesh.position.set(-0.013, 0.015, 0.035);
    this.contactorArcMesh.visible = false;
    contactorGroup.add(this.contactorArcMesh);

    this.addTerminalPin(contactorGroup, [-0.014, -0.044, 0.018], 'L1', 'SOCK_TERM_CON1_L1', 'Contactor L1 (240V Line)', 0xd97706, [0.015, 0.016, 0.015]);
    this.addTerminalPin(contactorGroup, [0.014, -0.044, 0.018], 'L2', 'SOCK_TERM_CON1_L2', 'Contactor L2 (Shunted Line)', 0xd97706, [0.015, 0.016, 0.015]);
    this.addTerminalPin(contactorGroup, [-0.014, 0.044, 0.018], 'T1', 'SOCK_TERM_CON1_T1', 'Contactor T1 (Switched Load)', 0xd97706, [0.015, 0.016, 0.015]);
    this.addTerminalPin(contactorGroup, [0.014, 0.044, 0.018], 'T2', 'SOCK_TERM_CON1_T2', 'Contactor T2 (LIVE Shunt!)', 0xd97706, [0.015, 0.016, 0.015]);
    this.addTerminalPin(contactorGroup, [-0.036, 0.0, 0.018], 'COIL_A', 'SOCK_TERM_CON1_COIL_A', '24V Coil A (Left Side of Contactor)', 0xeab308, [0.018, 0.016, 0.016]);
    this.addTerminalPin(contactorGroup, [0.036, 0.0, 0.018], 'COIL_B', 'SOCK_TERM_CON1_COIL_B', '24V Coil B (Right Side of Contactor)', 0x92400e, [0.018, 0.016, 0.016]);
    const coilBAnchor = this.socketAnchors.get('SOCK_TERM_CON1_COIL_B');
    if (coilBAnchor) this.terminalAnchors.set('SEC_C', coilBAnchor);

    // 3D Staging Holder terminal pins (zero-scaled inside terminalInstMesh until matching part is staged -> +0 DC!)
    this.addTerminalPin(this.root, [0.435, 0.56, 0.45], 'STAGE_CAP_C', 'SOCK_STAGE_CAP_C', 'Staged Cap C (Common)', 0xd9a441, [0.007, 0.015, 0.004]);
    this.addTerminalPin(this.root, [0.419, 0.56, 0.43], 'STAGE_CAP_HERM', 'SOCK_STAGE_CAP_HERM', 'Staged Cap HERM (45 µF)', 0xd9a441, [0.007, 0.015, 0.004]);
    this.addTerminalPin(this.root, [0.451, 0.56, 0.43], 'STAGE_CAP_FAN', 'SOCK_STAGE_CAP_FAN', 'Staged Cap FAN (5 µF)', 0xd9a441, [0.007, 0.015, 0.004]);

    this.addTerminalPin(this.root, [0.421, 0.466, 0.455], 'STAGE_CON_L1', 'SOCK_STAGE_CON_L1', 'Staged Contactor L1', 0xd97706, [0.011, 0.012, 0.01]);
    this.addTerminalPin(this.root, [0.449, 0.466, 0.455], 'STAGE_CON_L2', 'SOCK_STAGE_CON_L2', 'Staged Contactor L2', 0xd97706, [0.011, 0.012, 0.01]);
    this.addTerminalPin(this.root, [0.421, 0.554, 0.455], 'STAGE_CON_T1', 'SOCK_STAGE_CON_T1', 'Staged Contactor T1', 0xd97706, [0.011, 0.012, 0.01]);
    this.addTerminalPin(this.root, [0.449, 0.554, 0.455], 'STAGE_CON_T2', 'SOCK_STAGE_CON_T2', 'Staged Contactor T2', 0xd97706, [0.011, 0.012, 0.01]);
    this.addTerminalPin(this.root, [0.403, 0.51, 0.45], 'STAGE_CON_COIL_A', 'SOCK_STAGE_CON_COIL_A', 'Staged Coil A', 0xeab308, [0.011, 0.008, 0.005]);
    this.addTerminalPin(this.root, [0.467, 0.51, 0.45], 'STAGE_CON_COIL_B', 'SOCK_STAGE_CON_COIL_B', 'Staged Coil B', 0x92400e, [0.011, 0.008, 0.005]);

    this.addTerminalPin(this.root, [-0.46, 0.80, 0.14], 'STAGE_FAN_C', 'SOCK_STAGE_FAN_C', 'Staged Fan C (Blue)', 0x2563eb, [0.008, 0.01, 0.006]);
    this.addTerminalPin(this.root, [-0.43, 0.80, 0.16], 'STAGE_FAN_S', 'SOCK_STAGE_FAN_S', 'Staged Fan S (Purple)', 0x7e22ce, [0.008, 0.01, 0.006]);
    this.addTerminalPin(this.root, [-0.49, 0.80, 0.16], 'STAGE_FAN_R', 'SOCK_STAGE_FAN_R', 'Staged Fan R (Black)', 0x18181b, [0.008, 0.01, 0.006]);
    // Molded 0.250" female quick-connect crimp boots on contactor coil & line/load landings
    addSpadeBoot(0.130, 0.450, 0.351, 0xeab308, 0, 0, Math.PI / 2, -1);
    addSpadeBoot(0.210, 0.450, 0.351, 0x2563eb, 0, 0, Math.PI / 2, 1);
    addSpadeBoot(0.156, 0.398, 0.353, 0xeab308, 0, 0, 0, 1);
    addSpadeBoot(0.184, 0.398, 0.353, 0xeab308, 0, 0, 0, 1);
    addSpadeBoot(0.156, 0.502, 0.353, 0xeab308, 0, 0, 0, -1);
    addSpadeBoot(0.184, 0.502, 0.353, 0xeab308, 0, 0, 0, -1);
    this.root.add(contactorGroup);

    // 2. 45/5 µF Round Dual-Run Capacitor (brushed aluminum can + wrap strap + rolled rim + sidewall label + 4-3-2 brass blades!)
    const capGroup = new THREE.Group();
    capGroup.position.set(0.285, 0.455, 0.34);
    this.capGroup = capGroup;

    this.capCanMat = new THREE.MeshStandardMaterial({ color: 0xdbe2ea, roughness: 0.28, metalness: 0.85 });
    this.brushedMetalMats.push(this.capCanMat);
    const canG = new THREE.CylinderGeometry(0.031, 0.031, 0.106, 24);
    const rimCapG = new THREE.TorusGeometry(0.031, 0.0028, 8, 24);
    rimCapG.rotateX(Math.PI / 2);
    rimCapG.translate(0, 0.052, 0);
    const strapBandG = new THREE.CylinderGeometry(0.0335, 0.0335, 0.016, 20, 1, true);
    strapBandG.translate(0, -0.018, 0);
    const earLG = new THREE.BoxGeometry(0.014, 0.016, 0.005);
    earLG.translate(-0.038, -0.018, -0.026);
    const earRG = new THREE.BoxGeometry(0.014, 0.016, 0.005);
    earRG.translate(0.038, -0.018, -0.026);
    const capCan = new THREE.Mesh(
      mergeStaticGeometries([canG, rimCapG, strapBandG, earLG, earRG]),
      this.capCanMat
    );
    this.proceduralCapCan = capCan;
    canG.dispose();
    rimCapG.dispose();
    strapBandG.dispose();
    earLG.dispose();
    earRG.dispose();
    this.registerInteractive(capCan, {
      kind: 'part',
      partId: 'cap_dual_45_5',
      label: '45/5 µF 440V Round Dual-Run Capacitor'
    });
    capGroup.add(capCan);

    // Crisp curved sidewall rating decal sleeve (45/5 µF ±5% 440VAC, 50/60 Hz, 40/70/21 — tuned to prevent ACES blowout!)
    const capSideDecal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0315, 0.0315, 0.056, 20, 1, true, -Math.PI * 0.48, Math.PI * 0.96),
      new THREE.MeshStandardMaterial({
        map: this.textures.capSideLabel,
        color: 0xe6ebf0,
        roughness: 0.52,
        metalness: 0.08
      })
    );
    capSideDecal.position.y = 0.019;
    this.capSideDecalMesh = capSideDecal;
    capGroup.add(capSideDecal);

    // 3 raised black phenolic insulator bosses separating C / HERM / FAN terminals (fallback only)
    this.pushUnitFallbackPart(new THREE.CylinderGeometry(0.0115, 0.013, 0.008, 12), 0x0f172a, 0.285, 0.517, 0.354);
    this.pushUnitFallbackPart(new THREE.CylinderGeometry(0.0105, 0.012, 0.008, 12), 0x0f172a, 0.269, 0.517, 0.332);
    this.pushUnitFallbackPart(new THREE.CylinderGeometry(0.0095, 0.011, 0.008, 12), 0x0f172a, 0.301, 0.517, 0.332);
    // Clean 4-3-2 brass spade blades rising from the 3 phenolic bosses (fallback only)
    const addBlade = (wx: number, wy: number, wz: number, ry = 0) => {
      this.pushUnitFallbackPart(new THREE.BoxGeometry(0.0056, 0.016, 0.0014), 0xd9a441, wx, wy, wz, 0, ry, 0);
    };
    // C: 4-blade cluster (center clickable pin + 3 fanned blades = 4)
    addBlade(0.285, 0.527, 0.360, 0);
    addBlade(0.278, 0.527, 0.354, Math.PI / 2);
    addBlade(0.292, 0.527, 0.354, Math.PI / 2);
    // HERM: 3-blade cluster (center clickable pin + 2 fanned blades = 3)
    addBlade(0.263, 0.527, 0.332, Math.PI / 2);
    addBlade(0.269, 0.527, 0.326, 0);
    // FAN: 2-blade cluster (center clickable pin + 1 paired blade = 2)
    addBlade(0.301, 0.527, 0.327, 0);
    // Molded female quick-connect crimp boots seated cleanly over cap blades (leaving brass blade shoulders clearly visible!)
    addSpadeBoot(0.285, 0.538, 0.354, 0xeab308, 0, 0, 0, -1);
    addSpadeBoot(0.269, 0.538, 0.332, 0x2563eb, 0, 0, 0, -1);
    addSpadeBoot(0.301, 0.538, 0.332, 0xdc2626, 0, 0, 0, -1);

    this.capDomeMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.030, 0.031, 0.008, 20),
      new THREE.MeshStandardMaterial({ map: this.textures.capTopLabel, roughness: 0.3, metalness: 0.6 })
    );
    this.capDomeMesh.position.y = 0.056;
    capGroup.add(this.capDomeMesh);

    this.addTerminalPin(capGroup, [0, 0.072, 0.014], 'CAP_C', 'SOCK_TERM_CAP1_C', 'Capacitor C (Common, 4-blade)', 0xd9a441, [0.011, 0.020, 0.011]);
    this.addTerminalPin(capGroup, [-0.016, 0.072, -0.008], 'CAP_HERM', 'SOCK_TERM_CAP1_HERM', 'Capacitor HERM (45 µF, 3-blade)', 0xd9a441, [0.011, 0.020, 0.011]);
    this.addTerminalPin(capGroup, [0.016, 0.072, -0.008], 'CAP_FAN', 'SOCK_TERM_CAP1_FAN', 'Capacitor FAN (5 µF, 2-blade)', 0xd9a441, [0.011, 0.020, 0.011]);

    this.capSmokeMesh = new THREE.Mesh(
      new THREE.ConeGeometry(0.032, 0.14, 10),
      new THREE.MeshBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.35 })
    );
    this.capSmokeMesh.position.y = 0.14;
    this.capSmokeMesh.visible = false;
    capGroup.add(this.capSmokeMesh);
    this.root.add(capGroup);

    // 3. Compact translucent-purple 3A ATC blade fuse (0.019 × 0.019 × 0.005 m) seated inside inline holder
    const fuseGroup = new THREE.Group();
    fuseGroup.position.set(0.18, 0.283, 0.328);
    this.fuseGroup = fuseGroup;
    this.fuseBodyMat = new THREE.MeshStandardMaterial({
      color: 0x9333ea,
      transparent: true,
      opacity: 0.78,
      roughness: 0.18,
      metalness: 0.05
    });
    const fuseBody = new THREE.Mesh(new THREE.BoxGeometry(0.019, 0.019, 0.005), this.fuseBodyMat);
    this.proceduralFuseBody = fuseBody;
    this.registerInteractive(fuseBody, {
      kind: 'part',
      partId: 'fuse_3a_atc',
      label: '3A Purple ATC Control Fuse (FU1)'
    });
    fuseGroup.add(fuseBody);

    this.addTerminalPin(fuseGroup, [-0.02, -0.003, 0.005], 'SEC_R', 'SOCK_TERM_FUSE_IN', '24V R (Transformer Hot)', 0xdc2626, [0.007, 0.009, 0.005]);
    this.addTerminalPin(fuseGroup, [0.02, -0.003, 0.005], 'SEC_FUSE_OUT', 'SOCK_TERM_FUSE_OUT', '24V Fuse Out (to Tstat)', 0xdc2626, [0.007, 0.009, 0.005]);
    addSpadeBoot(0.155, 0.280, 0.331, 0xdc2626, 0, 0, Math.PI / 2, -1);
    addSpadeBoot(0.205, 0.280, 0.331, 0xdc2626, 0, 0, Math.PI / 2, 1);
    this.root.add(fuseGroup);

    const tstatGroup = new THREE.Group();
    tstatGroup.position.set(0.27, 0.27, 0.328);
    this.tstatGroup = tstatGroup;
    // Dark terminal barrier strip + divider ribs + properly oriented ribbed/winged wire nuts (fallback only)
    this.pushUnitFallbackPart(new THREE.BoxGeometry(0.088, 0.036, 0.018), 0x0f172a, 0.27, 0.27, 0.328);
    for (const dx of [-0.019, 0.003, 0.024]) {
      this.pushUnitFallbackPart(new THREE.BoxGeometry(0.003, 0.036, 0.024), 0x334155, 0.27 + dx, 0.27, 0.330);
    }
    addWireNut(0.318, 0.226, 0.332, 0xf59e0b, 0.10);
    addWireNut(0.338, 0.226, 0.332, 0xdc2626, -0.08);
    // Molded crimp boots entering barrier strip from below
    addSpadeBoot(0.240, 0.256, 0.336, 0xdc2626, 0, 0, 0, 1);
    addSpadeBoot(0.262, 0.256, 0.336, 0x2563eb, 0, 0, 0, 1);
    addSpadeBoot(0.284, 0.256, 0.336, 0x2563eb, 0, 0, 0, 1);
    addSpadeBoot(0.304, 0.256, 0.336, 0xdc2626, 0, 0, 0, 1);
    this.addTerminalPin(tstatGroup, [-0.03, 0, 0.012], 'TSTAT_Y', 'SOCK_TERM_TSTAT_Y', 'Thermostat Y (24V Cool Call)', 0xeab308, [0.010, 0.014, 0.005]);
    this.addTerminalPin(tstatGroup, [-0.008, 0, 0.012], 'HPS_OUT', 'SOCK_TERM_HPS_OUT', 'HPS Output Test Point', 0xf97316, [0.010, 0.014, 0.005]);
    this.addTerminalPin(tstatGroup, [0.014, 0, 0.012], 'LPS_OUT', 'SOCK_TERM_LPS_OUT', 'LPS Output Test Point', 0x3b82f6, [0.010, 0.014, 0.005]);
    this.addTerminalPin(tstatGroup, [0.034, 0, 0.012], 'GHOST_FLOAT', 'SOCK_TERM_GHOST_FLOAT', 'Floating Conduit Wire (Ghost V Trap!)', 0x64748b, [0.010, 0.014, 0.005]);
    this.root.add(tstatGroup);

    this.addTerminalPin(this.root, [0.13, 0.21, 0.325], 'GND', 'SOCK_TERM_GND', 'Equipment Ground Lug (GND)', 0x16a34a, [0.016, 0.014, 0.010]);
  }

  private buildScrollCompressor(): void {
    this.compressorGroup.position.set(0.0, 0.05, -0.02);

    this.compressorMat = new THREE.MeshStandardMaterial({
      color: 0x1f2937,
      roughness: 0.45,
      metalness: 0.65
    });
    this.cabinetMats.push(this.compressorMat);
    this.cabinetOrigColors.push(0x1f2937);

    // Merge shell + welded seam rings + dome + hex Fusite fence into ONE draw call!
    const shellG = new THREE.CylinderGeometry(0.084, 0.084, 0.42, 20);
    shellG.translate(0, 0.22, 0);
    const weldTopG = new THREE.TorusGeometry(0.085, 0.004, 6, 20);
    weldTopG.rotateX(Math.PI / 2);
    weldTopG.translate(0, 0.425, 0);
    const weldBotG = new THREE.TorusGeometry(0.085, 0.004, 6, 20);
    weldBotG.rotateX(Math.PI / 2);
    weldBotG.translate(0, 0.04, 0);
    const domeG = new THREE.SphereGeometry(0.084, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2);
    domeG.translate(0, 0.43, 0);
    const fusiteG = new THREE.CylinderGeometry(0.038, 0.038, 0.026, 6);
    fusiteG.rotateX(Math.PI / 2);
    fusiteG.translate(0, 0.14, 0.088);

    const compMesh = new THREE.Mesh(
      mergeStaticGeometries([shellG, weldTopG, weldBotG, domeG, fusiteG]),
      this.compressorMat
    );
    this.proceduralCompMesh = compMesh;
    shellG.dispose();
    weldTopG.dispose();
    weldBotG.dispose();
    domeG.dispose();
    fusiteG.dispose();
    compMesh.castShadow = false;
    this.registerInteractive(compMesh, {
      kind: 'part',
      partId: 'comp_zp36',
      label: 'Copeland ZP36K5E-PFV Scroll Compressor'
    });
    this.compressorGroup.add(compMesh);

    // 4 black rubber vibration isolation feet + copper discharge stub + HPS (red) & LPS (blue) switches
    for (const fx of [-0.095, 0.095]) {
      for (const fz of [-0.095, 0.095]) {
        this.pushStaticPart(new THREE.CylinderGeometry(0.018, 0.022, 0.032, 10), 0x0f172a, fx, 0.056, -0.02 + fz);
      }
    }
    const disStub = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.56, -0.02),
      new THREE.Vector3(0.12, 0.54, -0.14),
      new THREE.Vector3(0.24, 0.36, -0.22),
      new THREE.Vector3(0.24, 0.18, -0.22)
    ]);
    this.pushStaticPart(new THREE.TubeGeometry(disStub, 16, 0.0085, 8, false), 0xb87333);
    // Inline High-Pressure Safety Switch (HPS, red cap) on discharge tube
    this.pushStaticPart(new THREE.CylinderGeometry(0.015, 0.015, 0.032, 10), 0xdc2626, 0.14, 0.24, 0.12);
    // Inline Low-Pressure Safety Switch (LPS, blue cap) on suction tube
    this.pushStaticPart(new THREE.CylinderGeometry(0.015, 0.015, 0.032, 10), 0x2563eb, 0.06, 0.22, 0.12);
    this.addTerminalPin(this.root, [0.14, 0.26, 0.135], 'HPS_OUT', 'SOCK_TERM_HPS_IN', 'HPS Input (Yellow from Y)', 0xeab308, [0.006, 0.008, 0.004], false);
    this.addTerminalPin(this.root, [0.06, 0.24, 0.135], 'LPS_OUT', 'SOCK_TERM_LPS_IN', 'LPS Input (Orange from HPS)', 0xf97316, [0.006, 0.008, 0.004], false);

    this.addTerminalPin(this.compressorGroup, [0, 0.16, 0.104], 'COMP_C', 'SOCK_TERM_COMP1_C', 'Compressor C (Common)', 0xd97706, [0.008, 0.012, 0.012]);
    this.addTerminalPin(this.compressorGroup, [-0.018, 0.128, 0.104], 'COMP_S', 'SOCK_TERM_COMP1_S', 'Compressor S (Start)', 0xd97706, [0.008, 0.012, 0.012]);
    this.addTerminalPin(this.compressorGroup, [0.018, 0.128, 0.104], 'COMP_R', 'SOCK_TERM_COMP1_R', 'Compressor R (Run)', 0xd97706, [0.008, 0.012, 0.012]);

    this.fusiteCoverMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.085, 0.085, 0.03),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 })
    );
    this.fusiteCoverMesh.position.set(0, 0.14, 0.11);
    this.registerInteractive(this.fusiteCoverMesh, {
      kind: 'panel',
      panel: 'fusite',
      label: 'Compressor Fusite Terminal Cover (Click to remove)'
    });
    this.compressorGroup.add(this.fusiteCoverMesh);

    this.root.add(this.compressorGroup);
  }

  private buildServiceValvesAndDrier(): void {
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.22, metalness: 0.88 });

    // Batch suction & liquid forged brass king service valves (body + hex stem cap + angled Schrader stub!)
    const vBoxG = new THREE.BoxGeometry(0.056, 0.064, 0.064);
    const vCapG = new THREE.CylinderGeometry(0.016, 0.016, 0.028, 6);
    vCapG.translate(0, 0.044, 0);
    const vPortG = new THREE.CylinderGeometry(0.011, 0.011, 0.044, 8);
    vPortG.rotateZ(-Math.PI / 2);
    vPortG.translate(0.038, -0.008, 0);
    const vFlareG = new THREE.CylinderGeometry(0.013, 0.013, 0.012, 6);
    vFlareG.rotateZ(-Math.PI / 2);
    vFlareG.translate(0.058, -0.008, 0);
    const valveGeo = mergeStaticGeometries([vBoxG, vCapG, vPortG, vFlareG]);
    vBoxG.dispose();
    vCapG.dispose();
    vPortG.dispose();
    vFlareG.dispose();
    const valveInst = new THREE.InstancedMesh(valveGeo, brassMat, 2);
    this.valveInst = valveInst;
    this.valveWorldMatrices = [];
    const vDummy = new THREE.Object3D();
    vDummy.position.set(0.415, 0.14, -0.22);
    vDummy.scale.set(1, 1, 1);
    vDummy.updateMatrix();
    valveInst.setMatrixAt(0, vDummy.matrix);
    this.valveWorldMatrices.push(
      new THREE.Matrix4().compose(
        new THREE.Vector3(0.435, 0.14, -0.22),
        new THREE.Quaternion(),
        new THREE.Vector3(0.088, 0.088, 0.072)
      )
    );
    vDummy.position.set(0.415, 0.14, -0.34);
    vDummy.scale.set(0.88, 0.88, 0.88);
    vDummy.updateMatrix();
    valveInst.setMatrixAt(1, vDummy.matrix);
    this.valveWorldMatrices.push(
      new THREE.Matrix4().compose(
        new THREE.Vector3(0.432, 0.14, -0.34),
        new THREE.Quaternion(),
        new THREE.Vector3(0.078, 0.078, 0.064)
      )
    );
    valveInst.instanceMatrix.needsUpdate = true;
    this.registerInteractive(valveInst, {
      instanceMeta: [
        { kind: 'service_port', side: 'suction', label: 'Suction Service Valve (7/8" Vapor / 1/4" SAE Port)' },
        { kind: 'service_port', side: 'liquid', label: 'Liquid Service Valve (3/8" Liquid / 1/4" SAE Port)' }
      ]
    });
    this.root.add(valveInst);

    // Insulated Armaflex suction line + bare copper liquid line + weather-seal wall escutcheon plate
    const sucLineG = new THREE.CylinderGeometry(0.024, 0.024, 0.38, 12);
    sucLineG.rotateX(Math.PI / 2);
    this.pushStaticPart(sucLineG, 0x0f172a, 0.415, 0.14, -0.41);
    const liqLineG = new THREE.CylinderGeometry(0.007, 0.007, 0.28, 10);
    liqLineG.rotateX(Math.PI / 2);
    this.pushStaticPart(liqLineG, 0xb87333, 0.415, 0.14, -0.45);
    this.pushStaticPart(new THREE.BoxGeometry(0.11, 0.11, 0.028), 0x475569, 0.415, 0.14, -0.515);

    // Oily leak sheen decal
    this.oilLeakMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, 0.008, 12),
      new THREE.MeshStandardMaterial({ color: 0x3f2e15, roughness: 0.12, metalness: 0.4, transparent: true, opacity: 0.78 })
    );
    this.oilLeakMesh.rotation.z = -Math.PI / 2;
    this.oilLeakMesh.position.set(0.468, 0.14, -0.22);
    this.oilLeakMesh.visible = false;
    this.root.add(this.oilLeakMesh);

    // Suction-valve / stub frost ice crust (visible when frostThicknessMm > 0.25; 0 DC when dry!)
    this.frostCrustMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.030, 0.19, 10),
      new THREE.MeshStandardMaterial({
        color: 0xe0f2fe,
        roughness: 0.72,
        metalness: 0.05,
        transparent: true,
        opacity: 0.88
      })
    );
    this.frostCrustMesh.rotation.x = Math.PI / 2;
    this.frostCrustMesh.position.set(0.415, 0.14, -0.31);
    this.frostCrustMesh.visible = false;
    this.root.add(this.frostCrustMesh);

    // Big Blu soap bubbles batched into 1 InstancedMesh!
    this.soapBubbleInst = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.01, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.72 }),
      6
    );
    this.soapBubbleInst.position.set(0.478, 0.14, -0.22);
    const d = new THREE.Object3D();
    for (let i = 0; i < 6; i++) {
      d.position.set((i % 3) * 0.008, (i % 2) * 0.014, (i - 2.5) * 0.006);
      const s = 0.7 + (i % 3) * 0.35;
      d.scale.set(s, s, s);
      d.updateMatrix();
      this.soapBubbleInst.setMatrixAt(i, d.matrix);
    }
    this.soapBubbleInst.instanceMatrix.needsUpdate = true;
    this.soapBubbleInst.visible = false;
    this.root.add(this.soapBubbleInst);

    // Inline Sporlan C-083-S Filter Drier with swaged copper-brazed end cones
    this.drierMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.34, metalness: 0.62 });
    const dBodyG = new THREE.CylinderGeometry(0.028, 0.028, 0.088, 16);
    const dConeFG = new THREE.CylinderGeometry(0.010, 0.028, 0.022, 14);
    dConeFG.translate(0, 0.055, 0);
    const dConeBG = new THREE.CylinderGeometry(0.028, 0.010, 0.022, 14);
    dConeBG.translate(0, -0.055, 0);
    const drier = new THREE.Mesh(mergeStaticGeometries([dBodyG, dConeFG, dConeBG]), this.drierMat);
    this.proceduralDrierMesh = drier;
    dBodyG.dispose();
    dConeFG.dispose();
    dConeBG.dispose();
    drier.rotation.x = Math.PI / 2;
    drier.position.set(0.415, 0.14, -0.44);
    this.registerInteractive(drier, {
      kind: 'part',
      partId: 'filter_drier',
      label: 'Sporlan C-083-S Liquid-Line Filter Drier'
    });
    this.root.add(drier);
  }

  private buildDisconnectBox(): void {
    const boxGroup = new THREE.Group();
    boxGroup.position.set(-0.66, 0.85, -0.46);
    this.discBoxGroup = boxGroup;

    const boxMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.45, metalness: 0.55 });
    // Disconnect box back housing + 4 thin perimeter rim walls meeting closed door rim flush (fallback only — hidden once GLB loads!)
    this.pushUnitFallbackPart(new THREE.BoxGeometry(0.14, 0.20, 0.085), 0x94a3b8, -0.66, 0.85, -0.46);
    this.pushUnitFallbackPart(new THREE.BoxGeometry(0.14, 0.008, 0.018), 0x94a3b8, -0.66, 0.946, -0.409);
    this.pushUnitFallbackPart(new THREE.BoxGeometry(0.14, 0.008, 0.018), 0x94a3b8, -0.66, 0.754, -0.409);
    this.pushUnitFallbackPart(new THREE.BoxGeometry(0.008, 0.184, 0.018), 0x94a3b8, -0.726, 0.85, -0.409);
    this.pushUnitFallbackPart(new THREE.BoxGeometry(0.008, 0.184, 0.018), 0x94a3b8, -0.594, 0.85, -0.409);
    this.pushUnitFallbackPart(new THREE.BoxGeometry(0.156, 0.016, 0.128), 0x64748b, -0.66, 0.957, -0.445, 0.20, 0, 0);
    this.pushUnitFallbackPart(new THREE.BoxGeometry(0.156, 0.008, 0.008), 0x475569, -0.66, 0.946, -0.386);
    // Recessed inner steel dead-front shield with rectangular pull-out cutout
    this.pushUnitFallbackPart(new THREE.BoxGeometry(0.132, 0.072, 0.004), 0x94a3b8, -0.66, 0.910, -0.415);
    this.pushUnitFallbackPart(new THREE.BoxGeometry(0.132, 0.072, 0.004), 0x94a3b8, -0.66, 0.790, -0.415);
    this.pushUnitFallbackPart(new THREE.BoxGeometry(0.036, 0.056, 0.004), 0x94a3b8, -0.708, 0.850, -0.415);
    this.pushUnitFallbackPart(new THREE.BoxGeometry(0.036, 0.056, 0.004), 0x94a3b8, -0.612, 0.850, -0.415);
    // Recessed aluminum/brass mechanical box lugs (LINE L1/L2, LOAD L1/L2) with hex screws
    for (const lx of [-0.025, 0.025]) {
      for (const ly of [0.055, -0.055]) {
        this.pushUnitFallbackPart(new THREE.BoxGeometry(0.020, 0.022, 0.014), 0xcbd5e1, -0.66 + lx, 0.85 + ly, -0.416);
        this.pushUnitFallbackPart(new THREE.CylinderGeometry(0.005, 0.005, 0.006, 6), 0x475569, -0.66 + lx, 0.85 + ly, -0.408, Math.PI / 2, 0, 0);
      }
    }
    // Threaded liquid-tight flex conduit connector + hex locknut + compression collar entering bottom knockout
    this.pushUnitFallbackPart(new THREE.CylinderGeometry(0.022, 0.022, 0.008, 6), 0xcbd5e1, -0.66, 0.746, -0.46);
    this.pushUnitFallbackPart(new THREE.CylinderGeometry(0.016, 0.016, 0.018, 10), 0x94a3b8, -0.66, 0.735, -0.46);
    this.pushUnitFallbackPart(new THREE.CylinderGeometry(0.020, 0.020, 0.014, 6), 0x64748b, -0.66, 0.722, -0.46);
    this.pushUnitFallbackPart(new THREE.CylinderGeometry(0.016, 0.015, 0.012, 10), 0x1e293b, -0.66, 0.712, -0.46);
    // Real steel bottom padlock hasp loop (vertical ring oriented so red LOTO padlock shackles cleanly through it!)
    this.pushUnitFallbackPart(new THREE.TorusGeometry(0.010, 0.0028, 8, 14), 0xcbd5e1, -0.66, 0.744, -0.392, 0, Math.PI / 2, 0);

    const innerLbl = new THREE.Mesh(
      new THREE.PlaneGeometry(0.125, 0.18),
      new THREE.MeshStandardMaterial({ map: this.textures.disconnectLabel, roughness: 0.5 })
    );
    innerLbl.position.set(0, 0, 0.044);
    innerLbl.visible = false;
    this.discInnerLblMesh = innerLbl;
    boxGroup.add(innerLbl);

    this.addTerminalPin(boxGroup, [-0.025, 0.055, 0.05], 'DISC_LINE_L1', 'SOCK_TERM_DISC_LINE_L1', 'Disconnect LINE L1 (ALWAYS LIVE!)', 0xb45309, [0.016, 0.018, 0.014], true);
    this.addTerminalPin(boxGroup, [0.025, 0.055, 0.05], 'DISC_LINE_L2', 'SOCK_TERM_DISC_LINE_L2', 'Disconnect LINE L2 (ALWAYS LIVE!)', 0xb45309, [0.016, 0.018, 0.014], true);
    // Register LOAD lugs with registerAsPrimaryProbe=false so Contactor L1/L2 stay primary inside Elec Bay!
    this.addTerminalPin(boxGroup, [-0.025, -0.055, 0.05], 'L1', 'SOCK_TERM_DISC_LOAD_L1', 'Disconnect LOAD L1', 0xd97706, [0.016, 0.018, 0.014], false);
    this.addTerminalPin(boxGroup, [0.025, -0.055, 0.05], 'L2', 'SOCK_TERM_DISC_LOAD_L2', 'Disconnect LOAD L2', 0xd97706, [0.016, 0.018, 0.014], false);

    // Molded pull-out block + ergonomic T-handle grip + crisp ON/OFF faceplate decal
    const blkG = new THREE.BoxGeometry(0.050, 0.042, 0.036);
    const neckG = new THREE.BoxGeometry(0.036, 0.028, 0.016);
    neckG.translate(0, 0, 0.016);
    const tGripG = new THREE.BoxGeometry(0.070, 0.034, 0.012);
    tGripG.translate(0, 0, 0.026);
    this.discBlockMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55 });
    this.discBlockMesh = new THREE.Mesh(
      mergeStaticGeometries([blkG, neckG, tGripG]),
      this.discBlockMat
    );
    this.proceduralDiscBlock = this.discBlockMesh;
    blkG.dispose();
    neckG.dispose();
    tGripG.dispose();
    const handleDecal = new THREE.Mesh(
      new THREE.PlaneGeometry(0.056, 0.030),
      new THREE.MeshStandardMaterial({ map: this.textures.disconnectHandleLabel, roughness: 0.45 })
    );
    handleDecal.position.set(0, 0, 0.0328);
    handleDecal.visible = false;
    this.discHandleDecalMesh = handleDecal;
    this.registerInteractive(handleDecal, {
      kind: 'disconnect_block',
      label: '60A Pull-Out Block (Click to pull OUT / push IN)'
    });
    this.discBlockMesh.add(handleDecal);
    this.discBlockMesh.position.set(0, 0, 0.023);
    this.registerInteractive(this.discBlockMesh, {
      kind: 'disconnect_block',
      label: '60A Pull-Out Block (Click to pull OUT / push IN)'
    });
    boxGroup.add(this.discBlockMesh);

    this.discDoorPivot.position.set(-0.072, 0, 0.058);
    this.discDoorMat = boxMat;
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.144, 0.204, 0.012), boxMat);
    this.proceduralDiscDoor = door;
    door.position.set(0.072, 0, 0.006);
    this.registerInteractive(door, {
      kind: 'panel',
      panel: 'disconnect_door',
      label: '60A Disconnect Door (Click to open/close)'
    });
    this.occluderMeshes.push(door);
    this.discDoorPivot.add(door);
    boxGroup.add(this.discDoorPivot);

    // Clickable LOTO hasp tab mounted at bottom lip meeting the steel padlock hasp loop
    this.lotoHaspMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.52, metalness: 0.45 });
    const lotoHasp = new THREE.Mesh(
      new THREE.BoxGeometry(0.024, 0.018, 0.016),
      this.lotoHaspMat
    );
    lotoHasp.position.set(0.0, -0.104, 0.068);
    this.proceduralLotoHasp = lotoHasp;
    this.registerInteractive(lotoHasp, {
      kind: 'loto_hasp',
      label: 'Steel LOTO Hasp — Click to lock out with red padlock'
    });
    boxGroup.add(lotoHasp);

    // Expanded invisible raycast hitbox on padlock hasp for forgiving beginner clicking (material.visible=false => 0 DC!)
    const haspHitbox = new THREE.Mesh(
      new THREE.BoxGeometry(0.068, 0.058, 0.056),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    haspHitbox.position.set(0.0, -0.106, 0.068);
    this.haspHitboxMesh = haspHitbox;
    this.registerInteractive(haspHitbox, {
      kind: 'loto_hasp',
      label: 'Steel LOTO Hasp — Click to lock out with red padlock'
    });
    boxGroup.add(haspHitbox);

    // Subtle translucent ghost padlock cue shown only while hovering the unlocked hasp
    const ghLbG = new THREE.BoxGeometry(0.036, 0.042, 0.018);
    const ghShG = new THREE.TorusGeometry(0.013, 0.0035, 6, 12, Math.PI);
    ghShG.translate(0, 0.022, 0);
    this.ghostPadlockMesh = new THREE.Mesh(
      mergeStaticGeometries([ghLbG, ghShG]),
      new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.38, depthWrite: false })
    );
    ghLbG.dispose();
    ghShG.dispose();
    this.ghostPadlockMesh.position.set(0.0, -0.132, 0.068);
    this.ghostPadlockMesh.visible = false;
    boxGroup.add(this.ghostPadlockMesh);

    // Merged red LOTO padlock shackling cleanly through the steel bottom hasp loop (1 vertex-colored draw call!)
    this.lotoPadlockGroup.position.set(0.0, -0.132, 0.068);
    const lbG = new THREE.BoxGeometry(0.036, 0.042, 0.018);
    const shG = new THREE.TorusGeometry(0.013, 0.0035, 6, 12, Math.PI);
    shG.translate(0, 0.022, 0);
    const lockMesh = new THREE.Mesh(
      mergeVertexColoredParts([
        { geo: lbG, color: 0xdc2626 },
        { geo: shG, color: 0xe2e8f0 }
      ]),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.4 })
    );
    this.proceduralLockMesh = lockMesh;
    lbG.dispose();
    shG.dispose();
    this.registerInteractive(lockMesh, {
      kind: 'loto_hasp',
      label: 'LOTO Padlock (Click to unlock / remove Lockout-Tagout)'
    });
    this.lotoPadlockGroup.add(lockMesh);
    this.lotoPadlockGroup.visible = false;
    boxGroup.add(this.lotoPadlockGroup);

    // Flexible liquid-tight conduit whip: stays >= 55 mm OUTSIDE the left louvers, wraps the front-left corner
    // low (y ~ 95 mm) and enters the lower-left knockout fitting — never crossing a louvered wall.
    const whipCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.66, 0.745, -0.46),
      new THREE.Vector3(-0.65, 0.42, -0.44),
      new THREE.Vector3(-0.61, 0.14, -0.32),
      new THREE.Vector3(-0.48, 0.095, -0.04),
      new THREE.Vector3(-0.46, 0.095, 0.28),
      new THREE.Vector3(-0.41, 0.095, 0.415),
      new THREE.Vector3(-0.16, 0.095, 0.418),
      new THREE.Vector3(0.045, 0.105, 0.408),
      new THREE.Vector3(0.082, 0.135, 0.362),
      new THREE.Vector3(0.095, 0.185, 0.326)
    ]);
    this.whipCurve = whipCurve;
    this.pushStaticPart(new THREE.TubeGeometry(whipCurve, 64, 0.014, 8, false), 0x475569);
    // 90° liquid-tight knockout connector + hex locknut at the lower-left cabinet entry (batched, +0 DC)
    this.pushStaticPart(new THREE.CylinderGeometry(0.0185, 0.0185, 0.018, 10), 0xcbd5e1, 0.066, 0.116, 0.405, Math.PI / 2, 0, 0);
    this.pushStaticPart(new THREE.CylinderGeometry(0.0225, 0.0225, 0.007, 6), 0x94a3b8, 0.068, 0.118, 0.396, Math.PI / 2, 0, 0);
    this.root.add(boxGroup);
  }

  private buildVerletWiring(): void {
    this.root.updateMatrixWorld(true);

    const wp = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    const sockPos = (sockName: string): THREE.Vector3 | null => {
      const obj = this.socketAnchors.get(sockName);
      if (!obj) return null;
      const v = new THREE.Vector3();
      obj.getWorldPosition(v);
      return v;
    };

    // Dense whip centerline samples: conductors ride strictly inside the 14 mm gray conduit (lateral offset <= 1.5 mm)
    const WHIP_SAMPLE_COUNT = 20;
    const whipPts = (lateralOffset: number) =>
      Array.from({ length: WHIP_SAMPLE_COUNT }, (_, k) => 0.02 + (0.96 * k) / (WHIP_SAMPLE_COUNT - 1)).map((t) => {
        const pt = this.whipCurve.getPoint(t);
        pt.x += lateralOffset;
        return pt;
      });

    // Multi-waypoint factory harness routing aligned strictly with WIRE_ENDPOINT_SPECS fromDefault -> toDefault
    const routeByWireId: Record<
      string,
      {
        startSock: string;
        endSock: string;
        vias: THREE.Vector3[];
        pinAt?: THREE.Vector3;
        outwardDir?: THREE.Vector3;
        bootColor?: number;
      }
    > = {
      W_DISC_L1: {
        startSock: 'SOCK_TERM_DISC_LOAD_L1',
        endSock: 'SOCK_TERM_CON1_L1',
        vias: [
          wp(-0.666, 0.768, -0.452),
          wp(-0.662, 0.748, -0.460),
          ...whipPts(-0.0015),
          wp(0.095, 0.19, 0.320),
          wp(0.105, 0.30, 0.335),
          wp(0.125, 0.38, 0.348)
        ],
        pinAt: wp(0.095, 0.19, 0.320),
        outwardDir: wp(-0.6, 0, 0.8)
      },
      W_DISC_L2: {
        startSock: 'SOCK_TERM_DISC_LOAD_L2',
        endSock: 'SOCK_TERM_CON1_L2',
        vias: [
          wp(-0.654, 0.768, -0.452),
          wp(-0.658, 0.748, -0.460),
          ...whipPts(0.0015),
          wp(0.095, 0.19, 0.324),
          wp(0.115, 0.29, 0.342),
          wp(0.165, 0.36, 0.356)
        ],
        pinAt: wp(0.095, 0.19, 0.324),
        outwardDir: wp(0.2, 0, 0.98)
      },
      W_T1_CAPC: {
        startSock: 'SOCK_TERM_CON1_T2',
        endSock: 'SOCK_TERM_CAP1_C',
        vias: [wp(0.215, 0.536, 0.358), wp(0.262, 0.550, 0.356)],
        outwardDir: wp(-0.92, -0.10, 0.38),
        bootColor: 0xdc2626
      },
      W_T1_COMPC: {
        startSock: 'SOCK_TERM_COMP1_C',
        endSock: 'SOCK_TERM_CON1_T1',
        vias: [wp(0.04, 0.44, 0.18), wp(0.095, 0.54, 0.316), wp(0.125, 0.52, 0.342)],
        pinAt: wp(0.095, 0.54, 0.316),
        outwardDir: wp(-0.5, 0, 0.86)
      },
      W_T2_COMPR: {
        startSock: 'SOCK_TERM_COMP1_R',
        endSock: 'SOCK_TERM_CON1_T2',
        vias: [wp(0.06, 0.41, 0.18), wp(0.095, 0.54, 0.316), wp(0.155, 0.535, 0.344)],
        pinAt: wp(0.095, 0.54, 0.316),
        outwardDir: wp(0.3, 0, 0.95)
      },
      W_HERM_COMPS: {
        startSock: 'SOCK_TERM_COMP1_S',
        endSock: 'SOCK_TERM_CAP1_HERM',
        vias: [wp(-0.02, 0.38, 0.18), wp(0.095, 0.54, 0.316), wp(0.23, 0.555, 0.336), wp(0.258, 0.549, 0.334)],
        pinAt: wp(0.095, 0.54, 0.316),
        outwardDir: wp(-0.94, -0.10, 0.32),
        bootColor: 0xeab308
      },
      W_CAPC_FANR: {
        startSock: 'SOCK_TERM_FAN1_R',
        endSock: 'SOCK_TERM_CAP1_C',
        // Route behind backplate -> Upper-Left black rubber grommet (0.095, 0.54, 0.316) -> upper bay perimeter -> CAP_C
        vias: [
          wp(0.14, 0.680, 0.10),
          wp(0.095, 0.640, 0.20),
          wp(0.095, 0.54, 0.316),
          wp(0.115, 0.596, 0.330),
          wp(0.245, 0.602, 0.336),
          wp(0.285, 0.578, 0.348)
        ],
        pinAt: wp(0.095, 0.54, 0.316),
        outwardDir: wp(-0.85, -0.10, 0.38),
        bootColor: 0x1e293b
      },
      W_FAN_FANS: {
        startSock: 'SOCK_TERM_FAN1_S',
        endSock: 'SOCK_TERM_CAP1_FAN',
        // Route behind backplate -> Upper-Left black rubber grommet (0.095, 0.54, 0.316) -> upper bay perimeter -> CAP_FAN
        vias: [
          wp(0.13, 0.675, 0.09),
          wp(0.095, 0.635, 0.19),
          wp(0.095, 0.54, 0.316),
          wp(0.120, 0.588, 0.326),
          wp(0.258, 0.592, 0.328),
          wp(0.301, 0.568, 0.332)
        ],
        pinAt: wp(0.095, 0.54, 0.316),
        outwardDir: wp(-0.92, -0.12, 0.26),
        bootColor: 0x92400e
      },
      W_T1_FANC: {
        startSock: 'SOCK_TERM_FAN1_C',
        endSock: 'SOCK_TERM_CON1_T1',
        // Route behind backplate -> Upper-Left black rubber grommet (0.095, 0.54, 0.316) -> T1
        vias: [
          wp(0.12, 0.670, 0.11),
          wp(0.095, 0.630, 0.20),
          wp(0.095, 0.54, 0.316),
          wp(0.128, 0.562, 0.332)
        ],
        pinAt: wp(0.095, 0.54, 0.316),
        outwardDir: wp(-0.2, -0.1, 0.8)
      },
      W_Y_HPS: {
        startSock: 'SOCK_TERM_TSTAT_Y',
        endSock: 'SOCK_TERM_HPS_IN',
        // Route inside bay -> Lower-Right black rubber grommet (0.330, 0.19, 0.316) -> behind bulkhead to HPS
        vias: [
          wp(0.258, 0.215, 0.332),
          wp(0.322, 0.195, 0.324),
          wp(0.330, 0.19, 0.316),
          wp(0.315, 0.19, 0.24),
          wp(0.19, 0.21, 0.21)
        ],
        pinAt: wp(0.330, 0.19, 0.316)
      },
      W_HPS_LPS: {
        startSock: 'SOCK_TERM_HPS_OUT',
        endSock: 'SOCK_TERM_LPS_IN',
        // Route inside bay -> Lower-Left black rubber grommet (0.095, 0.19, 0.316) -> behind bulkhead to LPS
        vias: [
          wp(0.245, 0.220, 0.334),
          wp(0.118, 0.195, 0.324),
          wp(0.095, 0.19, 0.316),
          wp(0.088, 0.205, 0.22)
        ],
        pinAt: wp(0.095, 0.19, 0.316)
      },
      W_LPS_COIL: {
        startSock: 'SOCK_TERM_LPS_OUT',
        endSock: 'SOCK_TERM_CON1_COIL_A',
        vias: [wp(0.095, 0.19, 0.318), wp(0.105, 0.34, 0.336), wp(0.118, 0.44, 0.348)],
        pinAt: wp(0.095, 0.19, 0.318),
        outwardDir: wp(-0.7, 0, 0.7)
      }
    };

    const initialColliders: WireCollider[] = [
      this.wireBayBounds,
      this.wireFuseBox,
      this.wireCapCylinder,
      this.wireContactorBox,
      this.wireGrommetLeftBox,
      this.wireGrommetRightBox
    ];

    for (const w of CARRIER_24SCA536_DEF.wires) {
      const route = routeByWireId[w.id];
      const sPos = route ? sockPos(route.startSock) : null;
      const ePos = route ? sockPos(route.endSock) : null;
      if (!sPos || !ePos) continue;

      const pts = [sPos, ...(route?.vias ?? []), ePos];
      const r = w.awg <= 10 ? 0.0056 : w.awg <= 12 ? 0.0044 : 0.0024;
      const cable = new VerletCable(w.id, pts, w.color, r, {
        pinAnchorWorldPos: route?.pinAt,
        outwardDir: route?.outwardDir,
        bootColor: route?.bootColor,
        colliders: initialColliders
      });
      cable.group.visible = false;
      this.cables.push(cable);
      this.root.add(cable.group);
    }

    // Brown 24V Common (lower-right 24V bushing -> COIL_B), Green Ground, and Red 24V Fuse leads (batched in same mesh!)
    const coilB = sockPos('SOCK_TERM_CON1_COIL_B');
    const gndEnd = sockPos('SOCK_TERM_GND');
    const fuseIn = sockPos('SOCK_TERM_FUSE_IN');
    const fuseOut = sockPos('SOCK_TERM_FUSE_OUT');
    if (coilB) {
      this.cables.push(
        new VerletCable(
          'W_COIL_C',
          [wp(0.33, 0.19, 0.316), wp(0.318, 0.22, 0.332), wp(0.242, 0.32, 0.346), wp(0.228, 0.40, 0.352), coilB],
          'BR',
          0.0024,
          { pinAnchorWorldPos: wp(0.33, 0.19, 0.316), outwardDir: wp(0.8, -0.1, 0.4), bootColor: 0x92400e, colliders: initialColliders }
        )
      );
    }
    if (gndEnd) {
      this.cables.push(
        new VerletCable('W_GND_BOND', [wp(0.095, 0.19, 0.316), wp(0.108, 0.20, 0.328), gndEnd], 'GN', 0.0044, { colliders: initialColliders })
      );
    }
    if (fuseIn) {
      this.cables.push(
        new VerletCable('W_R_FUSE_IN', [wp(0.33, 0.19, 0.316), wp(0.22, 0.22, 0.336), wp(0.155, 0.26, 0.338), fuseIn], 'RD', 0.0024, { colliders: initialColliders })
      );
    }
    if (fuseOut) {
      this.cables.push(
        new VerletCable('W_FUSE_OUT_STRIP', [fuseOut, wp(0.225, 0.295, 0.342), wp(0.330, 0.22, 0.332)], 'RD', 0.0024, { colliders: initialColliders })
      );
    }
    for (const c of this.cables) {
      c.group.visible = false;
      this.interactiveMeshes.push(c.mesh, c.spadeTipMesh);
      if (!c.group.parent) this.root.add(c.group);
    }

    // All slim white heat-shrink ferrule ID collars in ONE InstancedMesh (scaled per gauge to radius * 1.24, length 0.013 m!)
    this.ferruleInstMesh = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.005, 0.005, 0.013, 8),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 }),
      Math.max(1, this.cables.length)
    );
    this.root.add(this.ferruleInstMesh);
    this.rebuildBatchedWires(false, {});
  }

  private rebuildBatchedWires(colorblind: boolean, statuses: Record<string, string>): void {
    const parts: VertexColoredPart[] = [];
    const dummy = new THREE.Object3D();

    const useMergedBayHw = Boolean(
      this.bayHardwareGeos.spadeBoot ||
      this.bayHardwareGeos.wingWireNut ||
      this.bayHardwareGeos.groundLug ||
      this.bayHardwareGeos.fuseHolder
    );

    this.cables.forEach((c, idx) => {
      const isLiveCable = c.isDetachedMoving() || c.isReconnecting() || c.isJiggling() || c.isHeld() || c.isDragging();
      c.group.visible = isLiveCable;
      c.ferruleMesh.visible = false;
      c.spadeTipMesh.visible = isLiveCable && (c.isDetached() || c.isReconnecting());

      if (!isLiveCable) {
        parts.push({ geo: c.mesh.geometry, color: getWireHex(c.wireColor, colorblind) });
        if (c.isDetached()) {
          // Always keep settled detached insulated female spade connector visible inside the 1-DC batch!
          dummy.position.copy(c.spadeTipPos);
          dummy.quaternion.copy(c.spadeTipQuat);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          parts.push({ geo: c.spadeTipMesh.geometry, color: c.bootColor, matrix: dummy.matrix.clone() });
        }
        dummy.position.copy(c.ferruleMesh.position);
        dummy.quaternion.copy(c.ferruleQuat);
        const fr = (c.radius * 1.24) / 0.005;
        dummy.scale.set(fr, 1, fr);
        dummy.updateMatrix();
        if (useMergedBayHw) {
          parts.push({ geo: this.ferruleCylinderGeo, color: 0xf8fafc, matrix: dummy.matrix.clone() });
        }
      } else {
        dummy.scale.set(0, 0, 0);
        dummy.updateMatrix();
      }
      this.ferruleInstMesh.setMatrixAt(idx, useMergedBayHw ? new THREE.Matrix4().makeScale(0, 0, 0) : dummy.matrix);
    });
    this.ferruleInstMesh.instanceMatrix.needsUpdate = true;
    if (useMergedBayHw) this.ferruleInstMesh.visible = false;

    // Merge static bay hardware (spade boots, winged wire nuts, ground lug, fuse holder) into SAME 1-DC mesh!
    if (this.bayHardwareGeos.spadeBoot) {
      const seated = (wid: string) => statuses[wid] !== 'detached';
      const conPresent = this.lastWirePartsMask[0] === '1';
      const capPresent = this.lastWirePartsMask[1] === '1';
      const bootPlacements: Array<{ pos: [number, number, number]; color: number; rz?: number; show: boolean }> = [
        { pos: [0.130, 0.450, 0.351], color: 0xeab308, rz: Math.PI / 2, show: conPresent && seated('W_LPS_COIL') },
        { pos: [0.210, 0.450, 0.351], color: 0x2563eb, rz: -Math.PI / 2, show: conPresent && seated('W_COIL_C') },
        { pos: [0.156, 0.398, 0.353], color: 0xeab308, rz: 0, show: conPresent && seated('W_DISC_L1') },
        { pos: [0.184, 0.398, 0.353], color: 0xeab308, rz: 0, show: conPresent && seated('W_DISC_L2') },
        { pos: [0.156, 0.502, 0.353], color: 0xeab308, rz: Math.PI, show: conPresent && (seated('W_T1_COMPC') || seated('W_T1_FANC')) },
        { pos: [0.184, 0.502, 0.353], color: 0xeab308, rz: Math.PI, show: conPresent && (seated('W_T2_COMPR') || seated('W_T1_CAPC')) },
        { pos: [0.285, 0.538, 0.354], color: 0xeab308, rz: Math.PI, show: capPresent && (seated('W_T1_CAPC') || seated('W_CAPC_FANR')) },
        { pos: [0.269, 0.538, 0.332], color: 0x2563eb, rz: Math.PI, show: capPresent && seated('W_HERM_COMPS') },
        { pos: [0.301, 0.538, 0.332], color: 0xdc2626, rz: Math.PI, show: capPresent && seated('W_FAN_FANS') },
        { pos: [0.155, 0.280, 0.331], color: 0xdc2626, rz: Math.PI / 2, show: true },
        { pos: [0.205, 0.280, 0.331], color: 0xdc2626, rz: -Math.PI / 2, show: true },
        { pos: [0.240, 0.256, 0.336], color: 0xdc2626, rz: 0, show: true },
        { pos: [0.262, 0.256, 0.336], color: 0x2563eb, rz: 0, show: true },
        { pos: [0.284, 0.256, 0.336], color: 0x2563eb, rz: 0, show: true },
        { pos: [0.304, 0.256, 0.336], color: 0xdc2626, rz: 0, show: true }
      ];
      for (const bp of bootPlacements) {
        if (!bp.show) continue;
        dummy.position.set(bp.pos[0], bp.pos[1], bp.pos[2]);
        dummy.rotation.set(0, 0, bp.rz ?? 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        parts.push({ geo: this.bayHardwareGeos.spadeBoot, color: bp.color, matrix: dummy.matrix.clone() });
      }
    }
    if (this.bayHardwareGeos.wingWireNut) {
      const c0 = this.currentVariation?.wireNutColors[0] ?? 0xf59e0b;
      const c1 = this.currentVariation?.wireNutColors[1] ?? 0xdc2626;
      dummy.position.set(0.318, 0.228, 0.332);
      dummy.rotation.set(0, 0, 0.10);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      parts.push({ geo: this.bayHardwareGeos.wingWireNut, color: c0, matrix: dummy.matrix.clone() });
      dummy.position.set(0.338, 0.228, 0.332);
      dummy.rotation.set(0, 0, -0.08);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      parts.push({ geo: this.bayHardwareGeos.wingWireNut, color: c1, matrix: dummy.matrix.clone() });
    }
    if (this.bayHardwareGeos.groundLug) {
      parts.push({
        geo: this.bayHardwareGeos.groundLug,
        matrix: new THREE.Matrix4().makeTranslation(0.13, 0.21, 0.313)
      });
    }
    if (this.bayHardwareGeos.fuseHolder) {
      parts.push({
        geo: this.bayHardwareGeos.fuseHolder,
        matrix: new THREE.Matrix4().makeTranslation(0.18, 0.283, 0.328)
      });
    }

    if (parts.length > 0) {
      const merged = mergeVertexColoredParts(parts);
      if (!this.seatedWiresMesh) {
        this.seatedWiresMesh = new THREE.Mesh(merged, this.seatedWiresMat);
        this.seatedWiresMesh.userData = { kind: 'wire_batch', label: 'Electrical Harness Wire' };
        this.registerInteractive(this.seatedWiresMesh, this.seatedWiresMesh.userData);
        this.root.add(this.seatedWiresMesh);
      } else {
        this.seatedWiresMesh.geometry.dispose();
        this.seatedWiresMesh.geometry = merged;
      }
      this.seatedWiresMesh.visible = this.lastBayVisible !== false;
    } else if (this.seatedWiresMesh) {
      this.seatedWiresMesh.visible = false;
    }
  }

  public resolveClosestWire(worldPoint: THREE.Vector3): { wireId: string; label: string } | null {
    let best: VerletCable | null = null;
    let bestDistSq = Infinity;
    for (const c of this.cables) {
      const maxR = c.isDetached() ? 0.044 : 0.035;
      const dSq = c.getDistanceSqToPoint(worldPoint);
      if (dSq < maxR * maxR && dSq < bestDistSq) {
        bestDistSq = dSq;
        best = c;
      }
    }
    if (!best) return null;
    return {
      wireId: best.wireId,
      label: best.isDetached() ? `${best.wireId} Spade (Click to reconnect)` : `${best.wireId} Wire`
    };
  }

  public nudgeWire(wireId: string, strength = 0.014): void {
    const cable = this.cables.find((c) => c.wireId === wireId);
    if (!cable) return;
    cable.impulse(strength);
    this.lastWireBatchKey = '';
  }

  public isWireDetached(wireId: string): boolean {
    return this.cables.find((c) => c.wireId === wireId)?.isDetached() ?? false;
  }

  public getWireSpadeWorldPos(wireId: string, out: THREE.Vector3): boolean {
    const c = this.cables.find((x) => x.wireId === wireId);
    if (!c) return false;
    c.getSpadeTipWorldPos(out);
    return true;
  }

  public beginWireDrag(wireId: string, worldPos: THREE.Vector3): void {
    const c = this.cables.find((x) => x.wireId === wireId);
    if (!c) return;
    if (c.isDetached()) {
      c.beginDrag(worldPos, this.wireCollidersScratch);
      this.lastWireBatchKey = '';
    }
  }

  public updateWireDrag(
    wireId: string,
    worldPos: THREE.Vector3,
    prevWorldPos: THREE.Vector3,
    snap?: SimSnapshot | null
  ): { snapNodeId: string | null; snapLabel: string | null } {
    const c = this.cables.find((x) => x.wireId === wireId);
    if (!c) return { snapNodeId: null, snapLabel: null };
    if (c.isDetached()) {
      c.updateDrag(worldPos, this.wireCollidersScratch);
      this.lastWireBatchKey = '';
      const spec = WIRE_ENDPOINT_SPECS[wireId];
      if (!spec) return { snapNodeId: null, snapLabel: null };
      const ws = snap?.electrical.wires[wireId];
      const anchoredNode = ws?.fromNodeId ?? ws?.toNodeId ?? null;
      const isCtrl = spec.domain === 'control_24v';
      const candidates = isCtrl
        ? (['COIL_A', 'COIL_B', 'LPS_OUT'] as const)
        : (['L1', 'L2', 'T1', 'T2', 'CAP_C', 'CAP_HERM', 'CAP_FAN'] as const);
      let bestNode: string | null = null;
      let bestDistSq = 0.042 * 0.042;
      for (const nid of candidates) {
        if (nid === anchoredNode) continue;
        const a = this.terminalAnchors.get(nid);
        if (!a) continue;
        a.getWorldPosition(this._tmpPos);
        const dx = worldPos.x - this._tmpPos.x;
        const dy = worldPos.y - this._tmpPos.y;
        const dSq = dx * dx + dy * dy;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestNode = nid;
        }
      }
      const lbl =
        bestNode === 'COIL_B' ? 'COIL B'
          : bestNode === 'COIL_A' ? 'COIL A'
            : bestNode === 'CAP_C' ? 'C'
              : bestNode === 'CAP_HERM' ? 'HERM'
                : bestNode === 'CAP_FAN' ? 'FAN'
                  : bestNode;
      return { snapNodeId: bestNode, snapLabel: lbl };
    }
    // Connected wire: gentle mid-span slack nudge inside bay
    this._tmpPos.subVectors(worldPos, prevWorldPos);
    this._tmpPos.z = 0;
    c.nudgeMidSpan(this._tmpPos, this.wireCollidersScratch);
    this.lastWireBatchKey = '';
    return { snapNodeId: null, snapLabel: null };
  }

  public endWireDrag(wireId: string, snapped: boolean): void {
    const c = this.cables.find((x) => x.wireId === wireId);
    if (!c) return;
    if (c.isDetached()) {
      c.commitTuck(this.wireCollidersScratch, snapped);
    } else {
      c.commitMidSpanNudge();
    }
    this.lastWireBatchKey = '';
  }

  public resetWorkspaceVisuals(): void {
    this.elecPanelT = 0;
    this.elecRattleTime = 0;
    this.topRattleTime = 0;
    this.elecPanelPivot.position.copy(this.elecTargetClosed);
    this.elecPanelPivot.rotation.set(0, 0, 0);
    this.topGrilleGroup.position.y = 0;
    this.topGrilleGroup.rotation.z = 0;
    this.highlightTargetKey = null;
    this.setHighlightTarget(null);
    this.frostCrustMesh.visible = false;
    this.oilLeakMesh.visible = false;
    this.soapBubbleInst.visible = false;
    this.fanBladePivot.visible = true;
    this.fanBladePivot.rotation.set(0, this.fanAngle, 0);
    if (this.glbFanPivot) this.glbFanPivot.rotation.set(0, this.fanAngle, 0);
    if (this.stagingMesh) {
      this.stagingGroup.remove(this.stagingMesh);
      this.stagingMesh.geometry.dispose();
      this.stagingMesh = null;
    }
    this.activeStagedPart = null;
    this.lastStagingKey = '';
    this.lastStagedPinKey = '';
    this.lastMountScrewKey = '';
    this.partSwapController.reset();
    for (const c of this.cables) {
      c.setState('seated', 'end', true);
      c.resetSpring();
    }
    this.lastWireBatchKey = '';
    this.lastBayVisible = null;
    this.lastVisualModeKey = '';
  }

  private buildXrayAndProbes(): void {
    // Merge all 3 refrigerant loop paths into ONE vertex-colored Mesh (1 draw call when X-Ray ON!)
    const disCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.45, -0.02),
      new THREE.Vector3(0.08, 0.55, -0.22),
      new THREE.Vector3(0.28, 0.48, -0.26)
    ]);
    const liqCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.28, 0.14, -0.26),
      new THREE.Vector3(0.415, 0.14, -0.34),
      new THREE.Vector3(0.415, 0.14, -0.58)
    ]);
    const sucCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.415, 0.14, -0.58),
      new THREE.Vector3(0.415, 0.14, -0.22),
      new THREE.Vector3(0.08, 0.28, -0.08)
    ]);
    const g1 = new THREE.TubeGeometry(disCurve, 16, 0.012, 8, false);
    const g2 = new THREE.TubeGeometry(liqCurve, 16, 0.010, 8, false);
    const g3 = new THREE.TubeGeometry(sucCurve, 16, 0.016, 8, false);
    const flowMesh = new THREE.Mesh(
      mergeVertexColoredParts([
        { geo: g1, color: 0xef4444 },
        { geo: g2, color: 0x2563eb },
        { geo: g3, color: 0x38bdf8 }
      ]),
      new THREE.MeshBasicMaterial({ vertexColors: true })
    );
    g1.dispose();
    g2.dispose();
    g3.dispose();
    this.xrayFlowGroup.add(flowMesh);
    this.xrayFlowGroup.visible = false;
    this.root.add(this.xrayFlowGroup);
  }

  public getBeaconWorldPos(key: string, out: THREE.Vector3): boolean {
    if (key === 'bag_ring') {
      out.set(-0.58, 0.01, 0.72);
      return true;
    }
    if (key === 'bag_body') {
      out.set(-0.58, 0.30, 0.72);
      return true;
    }
    if (key === 'elec_cover') {
      this.elecPanelPivot.getWorldPosition(out);
      out.y += 0.04;
      return true;
    }
    if (key === 'elec_screws') {
      out.set(0.225, 0.62, 0.42);
      return true;
    }
    if (key === 'disc_box') {
      out.set(-0.66, 1.08, -0.44);
      return true;
    }
    if (key === 'disc_door') {
      out.set(-0.66, 0.90, -0.37);
      return true;
    }
    if (key === 'disc_handle') {
      out.set(-0.66, 0.85, -0.39);
      return true;
    }
    if (key === 'disc_hasp') {
      out.set(-0.66, 0.74, -0.38);
      return true;
    }
    if (key === 'cover_schematic') {
      out.set(0.56, 0.42, 0.46);
      return true;
    }
    if (key === 'valves' || key === 'valve_suction') {
      out.set(0.435, 0.16, -0.22);
      return true;
    }
    if (key === 'valve_liquid') {
      out.set(0.432, 0.16, -0.34);
      return true;
    }
    if (key === 'contactor_c25') {
      out.set(0.17, 0.45, 0.35);
      return true;
    }
    if (key === 'cap_dual_45_5') {
      out.set(0.285, 0.455, 0.34);
      return true;
    }
    if (key === 'fuse_3a_atc') {
      out.set(0.18, 0.283, 0.33);
      return true;
    }
    if (this.partSwapController.getBeaconWorldPos(key, out)) {
      return true;
    }
    if (key === 'staged_part') {
      if (this.activeStagedPart === 'fan_motor') out.set(-0.46, 0.78, 0.16);
      else out.set(-0.13, 0.06, 0.592);
      return true;
    }
    if (key.startsWith('SCREW_') || key.startsWith('SOCK_SCREW_')) {
      return this.fastenerMounts?.getFastenerWorldPos(key, out) ?? false;
    }
    if (key === 'gauges') {
      out.set(0.44, 0.58, -0.28);
      return true;
    }
    if (key === 'pad_rig') {
      out.set(0.90, 0.26, -0.04);
      return true;
    }
    if (key === 'tablet') {
      out.set(-0.20, 0.09, 0.875);
      return true;
    }
    const anchor = this.terminalAnchors.get(key);
    if (anchor) {
      anchor.getWorldPosition(out);
      return true;
    }
    return false;
  }

  public setHighlightConfig(colorHex: string, brightness: number): void {
    this.highlightColorHex = colorHex;
    this.highlightBrightness = THREE.MathUtils.clamp(Number.isFinite(brightness) ? brightness : 1.0, 0.25, 2.0);
    this.partSwapController.setHighlightConfig(colorHex, this.highlightBrightness);
  }

  /**
   * Resolves an instanced micro-target into a pooled PartHighlightOverlay shape + world matrix,
   * or returns 'mesh' for standalone meshes pulsed via emissive.
   */
  public resolveBatchOverlayTargets(
    keys: readonly string[],
    outMats: THREE.Matrix4[],
    outCentroid: THREE.Vector3
  ): number {
    return this.fastenerMounts?.resolveBatchOverlayTargets(keys, outMats, outCentroid) ?? 0;
  }

  public resolveCapTopTerminal(
    worldPoint: THREE.Vector3
  ): { nodeId: string; socketName: string; label: string } | null {
    if (worldPoint.y < 0.508) return null;
    const candidates: Array<{ nodeId: string; socketName: string; label: string }> = [
      { nodeId: 'CAP_C', socketName: 'SOCK_TERM_CAP1_C', label: 'Capacitor C (Common, 4-blade)' },
      { nodeId: 'CAP_HERM', socketName: 'SOCK_TERM_CAP1_HERM', label: 'Capacitor HERM (45 µF, 3-blade)' },
      { nodeId: 'CAP_FAN', socketName: 'SOCK_TERM_CAP1_FAN', label: 'Capacitor FAN (5 µF, 2-blade)' }
    ];
    let best: { nodeId: string; socketName: string; label: string } | null = null;
    let bestDistSq = 0.028 * 0.028;
    for (const c of candidates) {
      const a = this.terminalAnchors.get(c.nodeId);
      if (!a) continue;
      a.getWorldPosition(this._tmpPos);
      const dx = worldPoint.x - this._tmpPos.x;
      const dz = worldPoint.z - this._tmpPos.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = c;
      }
    }
    return best;
  }

  public getDetachedWirePositions(): Record<string, Array<[number, number, number]>> {
    const out: Record<string, Array<[number, number, number]>> = {};
    for (const c of this.cables) {
      if (c.isDetached()) {
        out[c.wireId] = c.getWorldPoints();
      }
    }
    return out;
  }

  public resolveContactorTerminal(
    worldPoint: THREE.Vector3
  ): { nodeId: string; socketName: string; label: string } | null {
    const candidates: Array<{ nodeId: string; socketName: string; label: string }> = [
      { nodeId: 'L1', socketName: 'SOCK_TERM_CON1_L1', label: 'Contactor L1 (240V Line)' },
      { nodeId: 'L2', socketName: 'SOCK_TERM_CON1_L2', label: 'Contactor L2 (Shunted Line)' },
      { nodeId: 'T1', socketName: 'SOCK_TERM_CON1_T1', label: 'Contactor T1 (Switched Load)' },
      { nodeId: 'T2', socketName: 'SOCK_TERM_CON1_T2', label: 'Contactor T2 (LIVE Shunt!)' },
      { nodeId: 'COIL_A', socketName: 'SOCK_TERM_CON1_COIL_A', label: '24V Coil A (Left Side of Contactor)' },
      { nodeId: 'COIL_B', socketName: 'SOCK_TERM_CON1_COIL_B', label: '24V Coil B (Right Side of Contactor)' }
    ];
    let best: { nodeId: string; socketName: string; label: string } | null = null;
    let bestDistSq = 0.028 * 0.028;
    for (const c of candidates) {
      const a = this.terminalAnchors.get(c.nodeId);
      if (!a) continue;
      a.getWorldPosition(this._tmpPos);
      const dx = worldPoint.x - this._tmpPos.x;
      const dy = worldPoint.y - this._tmpPos.y;
      const dSq = dx * dx + dy * dy;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = c;
      }
    }
    return best;
  }

  public getBayWireAudit(): {
    totalWires: number;
    detachedCount: number;
    reconnectingCount: number;
    doorPokeCount: number;
    bayOutOfBoundsCount: number;
    capPenetrationCount: number;
    whipEscapeCount: number;
    grommetViolationCount: number;
    totalViolations: number;
    wires: Array<{
      wireId: string;
      status: string;
      meshVisible: boolean;
      spadeVisible: boolean;
      mergedIntoBatch: boolean;
      spadeTipPos: [number, number, number];
      minCapClearanceM: number;
      maxZ: number;
      maxBackplatePenetrationM: number;
      doorPoke: number;
      bayOutOfBounds: number;
      capPenetration: number;
      whipEscape: number;
      grommetViolation: number;
      violations: number;
    }>;
  } {
    const cap = this.wireCapCylinder.kind === 'cylinder' ? this.wireCapCylinder : null;
    const bay = this.wireBayBounds.kind === 'bounds' ? this.wireBayBounds : null;
    if (!this.whipAuditPts && this.whipCurve) {
      this.whipAuditPts = this.whipCurve.getPoints(80);
    }
    const whipPts = this.whipAuditPts;
    const GROMMETS: ReadonlyArray<[number, number]> = [
      [0.095, 0.54],
      [0.095, 0.19],
      [0.330, 0.19]
    ];
    const tipTmp = new THREE.Vector3();
    let detachedCount = 0;
    let reconnectingCount = 0;
    let doorPokeCount = 0;
    let bayOutOfBoundsCount = 0;
    let capPenetrationCount = 0;
    let whipEscapeCount = 0;
    let grommetViolationCount = 0;
    const wires = this.cables.map((c) => {
      const isLive = c.isDetachedMoving() || c.isReconnecting() || c.isJiggling() || c.isHeld() || c.isDragging();
      const mergedIntoBatch = !isLive && Boolean(this.seatedWiresMesh?.visible);
      const meshVisible = isLive ? c.group.visible && c.mesh.visible : mergedIntoBatch;
      const spadeVisible = c.isDetached() || c.isReconnecting() ? (isLive ? c.spadeTipMesh.visible : mergedIntoBatch) : false;
      if (c.isDetached()) detachedCount++;
      if (c.isReconnecting()) reconnectingCount++;

      c.getSpadeTipWorldPos(tipTmp);
      const allPts = c.getWorldPoints();
      const baySamples = c.isBayContained() ? [...c.getBayWorldPoints(), ...c.getBaySegmentMidpoints()] : [];
      let minCapClearanceM = 99;
      let maxZ = -99;
      let maxBackplatePenetrationM = 0;
      let doorPoke = 0;
      let bayOutOfBounds = 0;
      let capPenetration = 0;
      let whipEscape = 0;
      let grommetViolation = 0;

      // Every segment crossing the bay backplate rectangle (z = 0.312) must pass through one of the 3 black rubber grommets
      for (let i = 0; i < allPts.length - 1; i++) {
        const a = allPts[i];
        const b = allPts[i + 1];
        const planeZ = 0.312;
        if ((a[2] - planeZ) * (b[2] - planeZ) <= 0 && Math.abs(b[2] - a[2]) > 1e-5) {
          const t = (planeZ - a[2]) / (b[2] - a[2]);
          const cx = a[0] + (b[0] - a[0]) * t;
          const cy = a[1] + (b[1] - a[1]) * t;
          if (cx < 0.074 || cx > 0.381 || cy < 0.138 || cy > 0.642) continue;
          let minG = Infinity;
          for (const [gx, gy] of GROMMETS) {
            const d = Math.hypot(cx - gx, cy - gy);
            if (d < minG) minG = d;
          }
          if (minG > 0.022) grommetViolation++;
        }
      }

      for (const [x, y, z] of baySamples) {
        if (z > maxZ) maxZ = z;
        // Closed electrical cover inner plane is ~0.383; wire surface must stay <= 0.381
        if (z + c.radius > 0.381) {
          doorPoke++;
        }
        if (
          x < 0.080 || x > 0.374 ||
          y < 0.144 || y > 0.636 ||
          z < 0.312 || z > 0.381
        ) {
          bayOutOfBounds++;
        }
        if (cap && z > 0.305 && y >= cap.minY - c.radius && y <= cap.maxY && x >= 0.21) {
          const dist = Math.hypot(x - cap.cx, z - cap.cz);
          const clearance = dist - (cap.radius + c.radius);
          if (clearance < minCapClearanceM) minCapClearanceM = clearance;
          if (clearance < -0.002) {
            capPenetration++;
          }
        }
        if (bay && x > bay.minX && x < bay.maxX && y > bay.minY && y < bay.maxY && z > 0.28 && z < bay.minZ) {
          const pen = bay.minZ - z;
          if (pen > maxBackplatePenetrationM) maxBackplatePenetrationM = pen;
        }
      }

      if (whipPts && (c.wireId === 'W_DISC_L1' || c.wireId === 'W_DISC_L2')) {
        const extSamples = c.getExteriorWorldPoints();
        for (const [x, y, z] of extSamples) {
          if (y >= 0.74) continue;
          if (z < 0.312 || x < 0.075) {
            let bestDSq = Infinity;
            for (let k = 0; k < whipPts.length - 1; k++) {
              const a = whipPts[k];
              const b = whipPts[k + 1];
              const abx = b.x - a.x;
              const aby = b.y - a.y;
              const abz = b.z - a.z;
              const abLenSq = abx * abx + aby * aby + abz * abz || 1e-6;
              const t = Math.max(0, Math.min(1, ((x - a.x) * abx + (y - a.y) * aby + (z - a.z) * abz) / abLenSq));
              const dx = x - (a.x + abx * t);
              const dy = y - (a.y + aby * t);
              const dz = z - (a.z + abz * t);
              const dSq = dx * dx + dy * dy + dz * dz;
              if (dSq < bestDSq) bestDSq = dSq;
            }
            const piercingLeftWall = x > -0.405 && x < 0.06 && z > -0.395 && z < 0.390;
            if (Math.sqrt(bestDSq) > 0.0085 || piercingLeftWall) {
              whipEscape++;
            }
          }
        }
      }

      doorPokeCount += doorPoke;
      bayOutOfBoundsCount += bayOutOfBounds;
      capPenetrationCount += capPenetration;
      whipEscapeCount += whipEscape;
      grommetViolationCount += grommetViolation;
      const violations = doorPoke + bayOutOfBounds + capPenetration + whipEscape + grommetViolation;
      return {
        wireId: c.wireId,
        status: this.lastWireStatuses[c.wireId] ?? 'seated',
        meshVisible,
        spadeVisible,
        mergedIntoBatch,
        spadeTipPos: [Number(tipTmp.x.toFixed(4)), Number(tipTmp.y.toFixed(4)), Number(tipTmp.z.toFixed(4))] as [number, number, number],
        minCapClearanceM: Number((minCapClearanceM === 99 ? 99 : minCapClearanceM).toFixed(4)),
        maxZ: Number((maxZ === -99 ? 0 : maxZ).toFixed(4)),
        maxBackplatePenetrationM: Number(maxBackplatePenetrationM.toFixed(4)),
        doorPoke,
        bayOutOfBounds,
        capPenetration,
        whipEscape,
        grommetViolation,
        violations
      };
    });
    const totalViolations = doorPokeCount + bayOutOfBoundsCount + capPenetrationCount + whipEscapeCount + grommetViolationCount;
    return {
      totalWires: wires.length,
      detachedCount,
      reconnectingCount,
      doorPokeCount,
      bayOutOfBoundsCount,
      capPenetrationCount,
      whipEscapeCount,
      grommetViolationCount,
      totalViolations,
      wires
    };
  }

  public resolveBatchTerminalOverlayTargets(
    keys: readonly string[],
    outMats: THREE.Matrix4[],
    outCentroid: THREE.Vector3
  ): number {
    let count = 0;
    outCentroid.set(0, 0, 0);
    for (const k of keys) {
      if (count >= outMats.length) break;
      const m = this.terminalInstanceMatrices.get(k);
      if (!m) continue;
      outMats[count].copy(m);
      this._tmpPos.setFromMatrixPosition(m);
      outCentroid.add(this._tmpPos);
      count++;
    }
    if (count > 0) outCentroid.multiplyScalar(1 / count);
    return count;
  }

  public resolveBatchMountScrewOverlayTargets(
    keys: readonly string[],
    outMats: THREE.Matrix4[],
    outCentroid: THREE.Vector3
  ): number {
    const keySet = new Set(keys);
    let count = 0;
    outCentroid.set(0, 0, 0);
    const dm = new THREE.Object3D();
    this.mountScrewDefs.forEach((def, idx) => {
      if (!keySet.has(def.screwId) || count >= outMats.length) return;
      this.mountScrewInstMesh.getMatrixAt(idx, outMats[count]);
      dm.matrix.copy(outMats[count]);
      dm.matrix.decompose(dm.position, dm.quaternion, dm.scale);
      if (dm.scale.lengthSq() < 1e-6) {
        dm.position.set(def.pos[0], def.pos[1], def.pos[2]);
        dm.rotation.set(def.rotX, 0, 0);
        dm.scale.setScalar(1.0);
        dm.updateMatrix();
        outMats[count].copy(dm.matrix);
      }
      outCentroid.add(dm.position);
      count++;
    });
    if (count > 0) outCentroid.multiplyScalar(1 / count);
    return count;
  }

  public resolveOverlayTarget(
    key: string,
    outPos: THREE.Vector3,
    outMat: THREE.Matrix4
  ): { mode: 'overlay'; shape: 'box' | 'cylinder'; scaleBoost: number } | { mode: 'none' } {
    if (key.startsWith('SCREW_') || key.startsWith('SOCK_SCREW_')) {
      const n = this.fastenerMounts?.resolveBatchOverlayTargets([key], [outMat], outPos) ?? 0;
      if (n > 0) {
        return { mode: 'overlay', shape: 'cylinder', scaleBoost: 1.48 };
      }
    }
    if (key === 'valve_suction' && this.valveWorldMatrices[0]) {
      outMat.copy(this.valveWorldMatrices[0]);
      outPos.setFromMatrixPosition(outMat);
      return { mode: 'overlay', shape: 'box', scaleBoost: 1.16 };
    }
    if (key === 'valve_liquid' && this.valveWorldMatrices[1]) {
      outMat.copy(this.valveWorldMatrices[1]);
      outPos.setFromMatrixPosition(outMat);
      return { mode: 'overlay', shape: 'box', scaleBoost: 1.16 };
    }
    if (key === 'disc_hasp' && this.haspHitboxMesh) {
      this.discBoxGroup.updateWorldMatrix(true, true);
      this.haspHitboxMesh.getWorldPosition(outPos);
      outMat.compose(outPos, this.discBoxGroup.quaternion, this._tmpPos.set(0.036, 0.030, 0.030));
      return { mode: 'overlay', shape: 'box', scaleBoost: 1.0 };
    }
    const termMat = this.terminalInstanceMatrices.get(key);
    if (termMat) {
      outMat.copy(termMat);
      outPos.setFromMatrixPosition(outMat);
      return { mode: 'overlay', shape: 'box', scaleBoost: 1.38 };
    }
    return { mode: 'none' };
  }

  public getActiveEmissiveGlowInfo(): {
    targetKey: string | null;
    matCount: number;
    emissiveIntensity: number;
  } {
    const key = this.highlightTargetKey;
    if (!key) return { targetKey: null, matCount: 0, emissiveIntensity: 0 };
    let candidates: Array<THREE.MeshStandardMaterial | null | undefined> = [];
    if (key === 'disc_door') candidates = [this.discDoorMat, ...this.glbDiscDoorMats];
    else if (key === 'disc_handle') candidates = [this.discBlockMat, ...this.glbDiscHandleMats];
    else if (key === 'disc_hasp') candidates = [this.lotoHaspMat, ...this.glbDiscHaspMats];
    else if (key === 'elec_cover') candidates = [this.elecCoverMat, ...this.glbCoverPaintMats];
    else if (key === 'contactor_c25') candidates = [this.contactorBodyMat, ...this.glbContactorMats];
    else if (key === 'cap_dual_45_5') candidates = [this.capCanMat, ...this.glbCapMats];
    else if (key === 'fuse_3a_atc') candidates = [this.fuseBodyMat, this.glbFuseBladeMat];
    else {
      const swapGlow = this.partSwapController.getActiveEmissiveGlowInfo();
      if (swapGlow.matCount > 0) {
        return { targetKey: key, matCount: swapGlow.matCount, emissiveIntensity: swapGlow.emissiveIntensity };
      }
    }

    let maxIntensity = 0;
    let count = 0;
    for (const m of candidates) {
      if (!m) continue;
      count += 1;
      if (m.emissiveIntensity > maxIntensity) maxIntensity = m.emissiveIntensity;
    }
    return { targetKey: key, matCount: count, emissiveIntensity: maxIntensity };
  }

  public setHoveredKind(kind: string | null): void {
    this.hoveredKind = kind;
  }

  public updateFromSnapshot(
    dt: number,
    elapsed: number,
    snap: SimSnapshot,
    options: { xray: boolean; flir: boolean; colorblind: boolean },
    cameraPos?: THREE.Vector3,
    lodScale = 1.0
  ): void {
    // 1. Reusable data-driven FastenerMountManager (helical spin + tray arc + empty-hole hitboxes!)
    const activeToolId = snap.workspace.activeToolId;
    const driverExtractDurSec =
      activeToolId === 'driver_milwaukee_m12'
        ? 0.35
        : activeToolId === 'driver_ratchet_flip_bit'
          ? 0.75
          : 1.2;
    const bayOpen = snap.workspace.elecPanelRemoved;
    this.removedScrewScratch.clear();
    for (const id of snap.workspace.elecScrewsRemoved) this.removedScrewScratch.add(id);
    for (const id of snap.workspace.topScrewsRemoved) this.removedScrewScratch.add(id);
    this.panelSeatedScratch.elec = !bayOpen;
    this.panelSeatedScratch.top = !snap.workspace.topGrilleRemoved;
    this.fastenerMounts.update(
      dt,
      snap.ticket.ticketId,
      this.removedScrewScratch,
      this.panelSeatedScratch,
      driverExtractDurSec,
      cameraPos,
      lodScale,
      bayOpen
    );

    // Customizable hardware-aware distance LOD culling (lodScale >= 1.95 disables culling completely)
    const camDist = cameraPos ? cameraPos.distanceTo(this.unitCenter) : 1.0;
    const alwaysFull = lodScale >= 1.95 || camDist < 1.2;
    this.bayLight.visible = alwaysFull || bayOpen || camDist < 2.2 * lodScale;
    this.terminalInstMesh.visible =
      (alwaysFull || bayOpen || snap.workspace.disconnectDoorOpen || snap.workspace.fusiteCoverRemoved || camDist <= 3.8) &&
      (lodScale >= 1.95 || camDist <= 2.25);
    if (this.ferruleInstMesh) {
      const hasMergedHw = Boolean(
        this.bayHardwareGeos.spadeBoot ||
        this.bayHardwareGeos.wingWireNut ||
        this.bayHardwareGeos.groundLug ||
        this.bayHardwareGeos.fuseHolder
      );
      this.ferruleInstMesh.visible =
        !hasMergedHw && (alwaysFull || bayOpen || options.xray || this.elecPanelT > 0.02) && (alwaysFull || camDist <= 2.2);
    }
    if (this.finsMesh) {
      this.finsMesh.visible =
        options.xray ||
        snap.workspace.topGrilleRemoved ||
        alwaysFull ||
        (camDist <= 4.6 && !(lodScale < 0.72 && camDist > 3.1));
    }
    if (this.frontDecalMesh) {
      this.frontDecalMesh.visible = camDist <= 4.2;
    }
    const lookingOverTop = !cameraPos || cameraPos.y > 0.72;
    this.compressorGroup.visible =
      snap.workspace.topGrilleRemoved || options.xray || (lookingOverTop && camDist <= 4.2);
    if (this.glbDiscHandle) {
      this.glbDiscHandle.visible = snap.workspace.disconnectDoorOpen || camDist <= 4.2;
    }

    if (this.contactShadowMesh && this.contactShadowMat) {
      this.contactShadowMesh.visible =
        this.contactShadowsEnabled && !options.xray && camDist >= 1.25;
    }
    const targetPanelT = bayOpen ? 1 : 0;
    const panelRate = dt / 0.62;
    if (this.elecPanelT < targetPanelT) this.elecPanelT = Math.min(targetPanelT, this.elecPanelT + panelRate);
    else if (this.elecPanelT > targetPanelT) this.elecPanelT = Math.max(targetPanelT, this.elecPanelT - panelRate);

    if (this.elecPanelT <= 0.32) {
      const u = this.elecPanelT / 0.32;
      const s = u * u * (3 - 2 * u);
      this._tmpPos.lerpVectors(this.elecTargetClosed, this.elecStage1Pos, s);
      this.elecPanelPivot.position.copy(this._tmpPos);
      this.elecPanelPivot.rotation.set(-0.08 * s, 0, 0);
    } else {
      const u = (this.elecPanelT - 0.32) / 0.68;
      const s = u * u * (3 - 2 * u);
      const liftArc = Math.sin(s * Math.PI);
      this._tmpPos.lerpVectors(this.elecStage1Pos, this.elecTargetOpen, s);
      this._tmpPos.y += liftArc * 0.085;
      this._tmpPos.z += liftArc * 0.055;
      this.elecPanelPivot.position.copy(this._tmpPos);
      this.elecPanelPivot.rotation.set(
        -0.08 + (0.24 - -0.08) * s,
        (Math.PI - 0.36) * s,
        liftArc * -0.10
      );
    }

    if (this.elecRattleTime > 0 && this.elecPanelT < 0.05) {
      this.elecRattleTime = Math.max(0, this.elecRattleTime - dt);
      const decay = this.elecRattleTime / 0.28;
      this.elecPanelPivot.position.x += Math.sin(elapsed * 72) * 0.004 * decay;
      this.elecPanelPivot.position.y += Math.cos(elapsed * 64) * 0.0025 * decay;
      this.elecPanelPivot.rotation.z = Math.sin(elapsed * 72) * 0.028 * decay;
    }

    const targetTopY = snap.workspace.topGrilleRemoved ? 0.55 : 0;
    this.topGrilleGroup.position.y += (targetTopY - this.topGrilleGroup.position.y) * Math.min(1, dt * 6);
    if (this.topRattleTime > 0 && !snap.workspace.topGrilleRemoved) {
      this.topRattleTime = Math.max(0, this.topRattleTime - dt);
      const decay = this.topRattleTime / 0.28;
      this.topGrilleGroup.position.y += Math.sin(elapsed * 68) * 0.004 * decay;
      this.topGrilleGroup.rotation.z = Math.sin(elapsed * 72) * 0.012 * decay;
    } else if (this.topGrilleGroup.rotation.z !== 0) {
      this.topGrilleGroup.rotation.z = 0;
    }
    this.fusiteCoverMesh.visible =
      !snap.workspace.fusiteCoverRemoved && (snap.workspace.topGrilleRemoved || options.xray);

    // Mutually cull cover decals & closed/far disconnect interior decals to save draw calls
    if (this.diagInnerMesh) this.diagInnerMesh.visible = bayOpen || this.elecPanelT >= 0.05;
    if (this.nfpaOuterMesh) {
      this.nfpaOuterMesh.visible = !(bayOpen && this.elecPanelT > 0.85) && camDist <= 4.2;
    }
    const discClose = snap.workspace.disconnectDoorOpen && camDist <= 1.35;
    if (this.discInnerLblMesh) this.discInnerLblMesh.visible = discClose;
    if (this.discHandleDecalMesh) this.discHandleDecalMesh.visible = discClose;
    if (this.haspHitboxMesh) {
      this.haspHitboxMesh.visible = snap.workspace.disconnectDoorOpen && !snap.electrical.lotoInstalled;
    }

    // 2. 60A Disconnect door, pull-out block & red LOTO padlock (clears closed door cleanly!)
    const doorAng = snap.workspace.disconnectDoorOpen ? -1.95 : 0;
    this.discDoorPivot.rotation.y += (doorAng - this.discDoorPivot.rotation.y) * Math.min(1, dt * 9);
    if (this.glbDiscDoorPivot) {
      this.glbDiscDoorPivot.rotation.y = this.discDoorPivot.rotation.y;
    }
    const blockZ = snap.electrical.disconnectClosed ? 0.023 : 0.072;
    this.discBlockMesh.position.z += (blockZ - this.discBlockMesh.position.z) * Math.min(1, dt * 10);
    if (this.glbDiscHandle) {
      this.glbDiscHandle.position.z = this.discBlockMesh.position.z;
    }
    this.lotoPadlockGroup.visible = snap.electrical.lotoInstalled;
    if (this.ghostPadlockMesh) {
      this.ghostPadlockMesh.visible = !snap.electrical.lotoInstalled && this.hoveredKind === 'loto_hasp';
    }
    const pulseEmissive = (0.38 + Math.sin(elapsed * 5.2) * 0.28) * this.highlightBrightness;
    if (this.highlightTargetKey === 'disc_door') {
      if (this.discDoorMat) {
        this.discDoorMat.emissive.set(this.highlightColorHex);
        this.discDoorMat.emissiveIntensity = pulseEmissive;
      }
      for (const m of this.glbDiscDoorMats) {
        m.emissive.set(this.highlightColorHex);
        m.emissiveIntensity = pulseEmissive;
      }
    } else if (this.highlightTargetKey === 'disc_handle') {
      if (this.discBlockMat) {
        this.discBlockMat.emissive.set(this.highlightColorHex);
        this.discBlockMat.emissiveIntensity = pulseEmissive + 0.12 * this.highlightBrightness;
      }
      for (const m of this.glbDiscHandleMats) {
        m.emissive.set(this.highlightColorHex);
        m.emissiveIntensity = pulseEmissive + 0.12 * this.highlightBrightness;
      }
    } else if (this.highlightTargetKey === 'disc_hasp') {
      if (this.lotoHaspMat) {
        this.lotoHaspMat.emissive.set(this.highlightColorHex);
        this.lotoHaspMat.emissiveIntensity = pulseEmissive + 0.20 * this.highlightBrightness;
      }
      for (const m of this.glbDiscHaspMats) {
        m.emissive.set(this.highlightColorHex);
        m.emissiveIntensity = pulseEmissive + 0.20 * this.highlightBrightness;
      }
    } else if (this.highlightTargetKey === 'elec_cover' && !options.flir) {
      if (this.elecCoverMat) {
        this.elecCoverMat.emissive.set(this.highlightColorHex);
        this.elecCoverMat.emissiveIntensity = pulseEmissive * 0.72;
      }
      for (const m of this.glbCoverPaintMats) {
        m.emissive.set(this.highlightColorHex);
        m.emissiveIntensity = pulseEmissive * 0.72;
      }
    } else if (this.highlightTargetKey === 'contactor_c25' && !options.flir) {
      if (this.contactorBodyMat) {
        this.contactorBodyMat.emissive.set(this.highlightColorHex);
        this.contactorBodyMat.emissiveIntensity = pulseEmissive;
      }
      for (const m of this.glbContactorMats) {
        m.emissive.set(this.highlightColorHex);
        m.emissiveIntensity = pulseEmissive;
      }
    } else if (this.highlightTargetKey === 'cap_dual_45_5' && !options.flir) {
      if (this.capCanMat) {
        this.capCanMat.emissive.set(this.highlightColorHex);
        this.capCanMat.emissiveIntensity = pulseEmissive * 0.85;
      }
      for (const m of this.glbCapMats) {
        m.emissive.set(this.highlightColorHex);
        m.emissiveIntensity = pulseEmissive * 0.85;
      }
    } else if (this.highlightTargetKey === 'fuse_3a_atc') {
      if (this.fuseBodyMat) {
        this.fuseBodyMat.emissive.set(this.highlightColorHex);
        this.fuseBodyMat.emissiveIntensity = pulseEmissive + 0.15 * this.highlightBrightness;
      }
      if (this.glbFuseBladeMat) {
        this.glbFuseBladeMat.emissive.set(this.highlightColorHex);
        this.glbFuseBladeMat.emissiveIntensity = pulseEmissive + 0.15 * this.highlightBrightness;
      }
    }

    // 3. Contactor armature pull-in & arc flash (drives both procedural & Blender PLUNGER_ARMATURE by 4.5 mm!)
    let plungerZ = 0.032;
    let glbOffset = 0;
    if (snap.electrical.contactorClosed) {
      plungerZ = 0.0265;
      glbOffset = -0.0045;
    } else if (snap.electrical.contactorChattering) {
      plungerZ = 0.0295 + Math.sin(elapsed * 120) * 0.003;
      glbOffset = -0.0022 + Math.sin(elapsed * 120) * 0.002;
    }
    this.contactorPlunger.position.z = plungerZ;
    if (this.glbContactorPlunger) {
      this.glbContactorPlunger.position.z = this.glbPlungerRestZ + glbOffset;
    }
    this.contactorArcMesh.visible = snap.electrical.contactorArcFlash;

    // 4. Dual-Run Capacitor bulge & smoke
    this.capDomeMesh.position.y = 0.056 + snap.electrical.capBulgeFactor * 0.008;
    if (this.glbCapBulgeTop) {
      this.glbCapBulgeTop.visible =
        snap.electrical.capBulgeFactor > 0.01 || lodScale >= 1.95 || camDist <= 2.15;
      this.glbCapBulgeTop.position.y = this.glbCapBulgeRestY + snap.electrical.capBulgeFactor * 0.008;
    }
    this.capSmokeMesh.visible = snap.electrical.capSmokeActive;
    if (snap.electrical.capSmokeActive) {
      this.capSmokeMesh.position.y = 0.13 + Math.sin(elapsed * 3) * 0.015;
      this.capSmokeMesh.rotation.y += dt * 1.2;
    }

    // 5. 3A purple fuse filament (syncs both procedural & GLB translucent blade!)
    const fuseCol = snap.electrical.fuseIntact ? 0x9333ea : 0x27272a;
    const fuseOp = snap.electrical.fuseIntact ? 0.82 : 0.65;
    this.fuseBodyMat.color.setHex(fuseCol);
    this.fuseBodyMat.opacity = fuseOp;
    if (this.glbFuseBladeMat) {
      this.glbFuseBladeMat.color.setHex(fuseCol);
      this.glbFuseBladeMat.opacity = fuseOp;
    }

    // 6. Condenser fan rotation (dead stop when RPM <= 0.5; strained shudder when stalled under power)
    if (snap.electrical.fanRpm > 0.5) {
      const radPerSec = (snap.electrical.fanRpm / 60) * Math.PI * 2;
      this.fanAngle += radPerSec * dt * 0.18;
      this.fanBladePivot.rotation.set(0, this.fanAngle, 0);
      if (this.glbFanPivot) this.glbFanPivot.rotation.set(0, this.fanAngle, 0);
    } else if (snap.electrical.fanWobble) {
      const wobble = Math.sin(elapsed * 55) * 0.035;
      this.fanBladePivot.rotation.set(0, this.fanAngle + wobble, 0);
      if (this.glbFanPivot) this.glbFanPivot.rotation.set(0, this.fanAngle + wobble, 0);
    } else {
      this.fanBladePivot.rotation.set(0, this.fanAngle, 0);
      if (this.glbFanPivot) this.glbFanPivot.rotation.set(0, this.fanAngle, 0);
    }

    // 6b. Electrical bay interior occlusion culling (reclaims ~12-15 DC when panel closed!)
    const showBayInterior = alwaysFull || bayOpen || options.xray || this.elecPanelT > 0.02;
    this.contactorLegendMesh.visible = showBayInterior && camDist < 1.35;
    if (this.capSideDecalMesh) this.capSideDecalMesh.visible = showBayInterior && camDist < 2.0;
    if (this.capDomeMesh) this.capDomeMesh.visible = showBayInterior && (lodScale >= 1.95 || camDist < 2.25);
    if (showBayInterior !== this.lastBayVisible) {
      this.lastBayVisible = showBayInterior;
      this.contactorGroup.visible = showBayInterior;
      this.capGroup.visible = showBayInterior;
      this.fuseGroup.visible = showBayInterior;
      this.tstatGroup.visible = showBayInterior;
      if (this.seatedWiresMesh) this.seatedWiresMesh.visible = showBayInterior;
      if (this.spadeBootInst) this.spadeBootInst.visible = false;
      if (this.wingWireNutInst) this.wingWireNutInst.visible = false;
      if (this.glbGroundLugAsset) this.glbGroundLugAsset.scene.visible = false;
    }

    // 7. Compressor vibration / LRA shudder
    if (snap.electrical.compLockedRotor) {
      this.compressorGroup.position.x = Math.sin(elapsed * 55) * 0.006;
      this.compressorGroup.position.z = -0.02 + Math.cos(elapsed * 48) * 0.005;
    } else if (snap.electrical.compRunning) {
      this.compressorGroup.position.x = Math.sin(elapsed * 90) * 0.0012;
      this.compressorGroup.position.z = -0.02;
    } else {
      this.compressorGroup.position.x = 0;
      this.compressorGroup.position.z = -0.02;
    }

    // 8. Cottonwood blanket, oil leak, suction frost crust & soap bubbles
    this.cottonwoodMesh.visible = snap.thermo.condenserBlockagePct > 25;
    this.oilLeakMesh.visible = snap.thermo.oilLeakCue;
    const frostMm = snap.thermo.frostThicknessMm;
    this.frostCrustMesh.visible = frostMm > 0.25;
    if (this.frostCrustMesh.visible) {
      const fs = Math.min(1.6, 0.88 + frostMm * 0.14);
      this.frostCrustMesh.scale.set(fs, 1, fs);
    }
    this.soapBubbleInst.visible = snap.workspace.soapBubblesVisible;
    if (snap.workspace.soapBubblesVisible) {
      const bs = 1 + Math.sin(elapsed * 6) * 0.25;
      this.soapBubbleInst.scale.set(bs, bs, bs);
    }

    // 9. Physical part visibility, 3D Staging Holder, mounting screws & dynamic Verlet wires
    const pp = snap.workspace.physicalParts;
    if (pp) {
      // Mounted parts hide physically when pulled out of the unit
      const fuseRemoved = pp.fuse_3a.mountedState === 'removed';
      if (this.glbFuseBladeNode) {
        this.proceduralFuseBody.visible = false;
        this.glbFuseBladeNode.visible = !fuseRemoved;
      } else {
        this.proceduralFuseBody.visible = !fuseRemoved;
      }
      // Keep fuseGroup visible while open so terminal pins remain accessible
      this.fuseGroup.visible = showBayInterior;
      // Unified Carrier swap controller drives grounded bag-side New Part Box, salvage mat & green Ghost Sockets
      this.partSwapController.syncFromSnapshot(snap, showBayInterior, dt, elapsed);

      const capRemoved = pp.cap_dual.mountedState === 'removed';
      this.capGroup.visible = showBayInterior && !capRemoved;

      const conRemoved = pp.contactor.mountedState === 'removed';
      this.contactorGroup.visible = showBayInterior && !conRemoved;

      const fanRemoved = pp.fan_motor.mountedState === 'removed';
      const canSeeFanBlades = snap.workspace.topGrilleRemoved || options.xray || !cameraPos || cameraPos.y >= 0.68;
      this.fanBladePivot.visible = !fanRemoved && canSeeFanBlades;

      // Legacy staging holder strictly reserved for fan_motor (fuse_3a, cap_dual & contactor stage beside Tool Bag!)
      const stagedPart: SwappablePartKey | null = pp.fan_motor.stagedNew ? 'fan_motor' : null;
      this.activeStagedPart = stagedPart;
      const stageKey = stagedPart ?? 'none';
      if (stageKey !== this.lastStagingKey) {
        this.lastStagingKey = stageKey;
        if (this.stagingMesh) {
          this.stagingGroup.remove(this.stagingMesh);
          this.stagingMesh.geometry.dispose();
          this.stagingMesh = null;
        }
        if (stagedPart === 'fan_motor') {
          const parts: VertexColoredPart[] = [];
          const temps: THREE.BufferGeometry[] = [];
          const addS = (g: THREE.BufferGeometry, color: number, x: number, y: number, z: number) => {
            temps.push(g);
            parts.push({ geo: g, color, matrix: new THREE.Matrix4().makeTranslation(x, y, z) });
          };
          addS(new THREE.BoxGeometry(0.16, 0.016, 0.16), 0x1e293b, -0.46, 0.72, 0.16);
          addS(new THREE.CylinderGeometry(0.064, 0.064, 0.088, 16), 0x0f172a, -0.46, 0.77, 0.16);
          addS(new THREE.CylinderGeometry(0.008, 0.008, 0.05, 8), 0xe2e8f0, -0.46, 0.825, 0.16);
          const m = new THREE.Mesh(mergeVertexColoredParts(parts), this.stagingMat);
          temps.forEach((g) => g.dispose());
          m.name = 'STAGING_HOLDER_MESH';
          m.userData = {
            kind: 'staged_part',
            part: 'fan_motor',
            label: 'Staged New 1/5 HP Fan Motor (Click to mount once old motor removed)'
          };
          this.stagingMesh = m;
          this.stagingGroup.add(m);
        }
      }
      if (this.stagingMesh) {
        this.stagingMesh.visible = stagedPart === 'fan_motor' && snap.workspace.topGrilleRemoved;
      }

      // Toggle staged fan_motor terminal pin instances inside terminalInstMesh
      const pinKey = `${snap.workspace.topGrilleRemoved ? 1 : 0}|${pp.fan_motor.stagedNew ? 1 : 0}`;
      if (pinKey !== this.lastStagedPinKey && this.terminalInstMesh) {
        this.lastStagedPinKey = pinKey;
        for (const entry of this.stagedPinEntries) {
          const showPin = pp.fan_motor.stagedNew && snap.workspace.topGrilleRemoved;
          this.terminalInstMesh.setMatrixAt(entry.idx, showPin ? entry.baseMatrix : this.zeroMat4);
        }
        this.terminalInstMesh.instanceMatrix.needsUpdate = true;
        this.terminalInstMesh.computeBoundingSphere();
      }

      // Sync component mounting screws (0 DC when bay/top closed or far exterior view, +1 DC only when close & open!)
      const showMountScrews = (bayOpen || snap.workspace.topGrilleRemoved) && (lodScale >= 1.95 || camDist < 2.25);
      this.mountScrewInstMesh.visible = showMountScrews;
      const msKey = `${bayOpen ? 1 : 0}|${snap.workspace.topGrilleRemoved ? 1 : 0}|${pp.cap_dual.mountingScrewsRemoved.join(',')}|${pp.contactor.mountingScrewsRemoved.join(',')}|${pp.fan_motor.mountingScrewsRemoved.join(',')}`;
      if (msKey !== this.lastMountScrewKey && this.mountScrewInstMesh) {
        this.lastMountScrewKey = msKey;
        const dm = new THREE.Object3D();
        this.mountScrewDefs.forEach((def, i) => {
          const panelOpen = def.part === 'fan_motor' ? snap.workspace.topGrilleRemoved : bayOpen;
          const removed = pp[def.part].mountingScrewsRemoved.includes(def.screwId);
          if (!panelOpen) {
            this.mountScrewInstMesh.setMatrixAt(i, this.zeroMat4);
          } else {
            dm.position.set(def.pos[0], def.pos[1], def.pos[2] + (removed && def.rotX > 0 ? 0.018 : 0));
            if (removed && def.rotX === 0) dm.position.y += 0.018;
            dm.rotation.set(def.rotX, 0, 0);
            dm.scale.setScalar(removed ? 0.78 : 1.0);
            dm.updateMatrix();
            this.mountScrewInstMesh.setMatrixAt(i, dm.matrix);
          }
        });
        this.mountScrewInstMesh.instanceMatrix.needsUpdate = true;
        this.mountScrewInstMesh.computeBoundingSphere();
      }
    }

    // 9b. Batched seated wires + dynamic dangling/jiggling/re-routed Verlet cables
    const ppNow = snap.workspace.physicalParts;
    const conPresent = ppNow ? ppNow.contactor.mountedState !== 'removed' : true;
    const capPresent = ppNow ? ppNow.cap_dual.mountedState !== 'removed' : true;
    const wirePartsMask = `${conPresent ? 1 : 0}${capPresent ? 1 : 0}`;
    this.wireCollidersScratch.length = 0;
    this.wireCollidersScratch.push(
      this.wireBayBounds,
      this.wireFuseBox,
      this.wireGrommetLeftBox,
      this.wireGrommetRightBox
    );
    if (capPresent) this.wireCollidersScratch.push(this.wireCapCylinder);
    if (conPresent) this.wireCollidersScratch.push(this.wireContactorBox);

    const statuses: Record<string, string> = {};
    const endpointKeys: string[] = [];
    let anyJiggleChanged = false;
    let anyEndpointChanged = false;
    for (const c of this.cables) {
      c.setColorblindMode(options.colorblind);
      const ws = snap.electrical.wires[c.wireId];
      const spec = WIRE_ENDPOINT_SPECS[c.wireId];
      const st = ws?.status ?? 'seated';
      statuses[c.wireId] = st;
      c.setHeldHighlight(snap.workspace.heldWireId === c.wireId);

      // Re-anchor cable smoothly if player landed it onto another terminal or staged part
      if (ws && spec) {
        let sPos: THREE.Vector3 | null = null;
        let ePos: THREE.Vector3 | null = null;
        if (ws.fromNodeId && ws.fromNodeId !== spec.fromDefault) {
          const sa = this.terminalAnchors.get(ws.fromNodeId);
          if (sa) {
            sa.getWorldPosition(this._tmpStartPos);
            sPos = this._tmpStartPos;
          }
        }
        if (ws.toNodeId && ws.toNodeId !== spec.toDefault) {
          const ea = this.terminalAnchors.get(ws.toNodeId);
          if (ea) {
            ea.getWorldPosition(this._tmpEndPos);
            ePos = this._tmpEndPos;
          }
        }
        if (c.setDynamicEndpoints(sPos, ePos, this.wireCollidersScratch)) anyEndpointChanged = true;
        endpointKeys.push(`${ws.fromNodeId ?? ''}>${ws.toNodeId ?? ''}`);
      }

      const detachedSide: 'start' | 'end' =
        ws && ws.fromNodeId === null && ws.toNodeId !== null ? 'start' : 'end';
      c.setState(st, detachedSide);
      const wasJiggling = c.isJiggling();
      c.stepSpring(dt);
      if (wasJiggling && !c.isJiggling()) anyJiggleChanged = true;
      const wasDetachedMoving = c.isDetachedMoving();
      const wasReconnecting = c.isReconnecting();
      c.step(dt, this.wireCollidersScratch);
      if (wasDetachedMoving && !c.isDetachedMoving()) anyJiggleChanged = true;
      if (wasReconnecting && !c.isReconnecting()) anyJiggleChanged = true;
    }
    const jiggleMask = this.cables.map((c) => (c.isDetachedMoving() || c.isReconnecting() || c.isJiggling() || c.isHeld() || c.isDragging() ? '1' : '0')).join('');
    const batchKey = `${options.colorblind ? 1 : 0}|${wirePartsMask}|${this.cables.map((c) => statuses[c.wireId]).join(',')}|${jiggleMask}|${endpointKeys.join(';')}`;
    if (anyJiggleChanged || anyEndpointChanged || batchKey !== this.lastWireBatchKey) {
      this.lastWireBatchKey = batchKey;
      this.lastWireColorblind = options.colorblind;
      this.lastWirePartsMask = wirePartsMask;
      this.lastWireStatuses = statuses;
      this.rebuildBatchedWires(options.colorblind, statuses);
    }

    // 10. X-Ray vs FLIR Ironbow modes (dirty-flag cached to avoid idle per-frame material churn)
    const vModeKey = `${options.xray ? 1 : 0}|${options.flir ? 1 : 0}`;
    if (vModeKey !== this.lastVisualModeKey) {
      this.lastVisualModeKey = vModeKey;
      this.xrayFlowGroup.visible = options.xray;
      if (options.xray) {
        for (const m of this.cabinetMats) {
          m.transparent = true;
          m.opacity = 0.18;
          m.depthWrite = false;
        }
        this.elecPanelPivot.visible = false;
      } else {
        this.elecPanelPivot.visible = true;
        this.cabinetMats.forEach((m, idx) => {
          m.transparent = false;
          m.opacity = 1.0;
          m.depthWrite = true;
          if (!options.flir) m.color.setHex(this.cabinetOrigColors[idx]);
        });
      }
      if (!options.flir) {
        this.contactorBodyMat.color.setHex(0xffffff);
        this.contactorBodyMat.emissive.setHex(0x000000);
        this.contactorBodyMat.emissiveIntensity = 0;
        this.glbContactorMats.forEach((m, idx) => {
          m.color.setHex(this.glbContactorOrigColors[idx]);
          m.emissive.setHex(0x000000);
          m.emissiveIntensity = 0;
        });
        this.glbCapMats.forEach((m, idx) => {
          m.color.setHex(this.glbCapOrigColors[idx]);
          m.emissive.setHex(0x000000);
          m.emissiveIntensity = 0;
        });
        this.glbCompMats.forEach((m, idx) => {
          m.color.setHex(this.glbCompOrigColors[idx]);
        });
        this.capCanMat.color.setHex(0xdbe2ea);
        this.drierMat.color.setHex(0x1d4ed8);
        if (this.glbDrierMat) this.glbDrierMat.color.setHex(0xffffff);
      }
    }

    if (options.flir) {
      const st = snap.thermo.surfaceTemps;
      const conIr = tempFToIronbow(st.contactorL1F);
      this.contactorBodyMat.color.copy(conIr);
      this.contactorBodyMat.emissive.copy(conIr);
      this.contactorBodyMat.emissiveIntensity = 0.85;
      for (const m of this.glbContactorMats) {
        m.color.copy(conIr);
        m.emissive.copy(conIr);
        m.emissiveIntensity = 0.85;
      }
      const capIr = tempFToIronbow(st.capacitorCanF);
      this.capCanMat.color.copy(capIr);
      for (const m of this.glbCapMats) m.color.copy(capIr);
      const compIr = tempFToIronbow(st.compressorShellF);
      this.compressorMat.color.copy(compIr);
      for (const m of this.glbCompMats) m.color.copy(compIr);
      const drierIr = tempFToIronbow(st.drierOutF - snap.thermo.drierDeltaTF * 1.4, 55, 130);
      this.drierMat.color.copy(drierIr);
      if (this.glbDrierMat) this.glbDrierMat.color.copy(drierIr);
      this.cabinetMats.forEach((m) => m.color.copy(tempFToIronbow(st.condenserTopF, 75, 165)));
    }
  }

  public setHighlightTarget(key: string | null): void {
    this.highlightTargetKey = key;
    this.partSwapController.setHighlightTarget(key);
    const clear = (mats: THREE.MeshStandardMaterial[]) => {
      for (const m of mats) {
        m.emissive.setHex(0x000000);
        m.emissiveIntensity = 0;
      }
    };
    if (key !== 'disc_door') {
      if (this.discDoorMat) {
        this.discDoorMat.emissive.setHex(0x000000);
        this.discDoorMat.emissiveIntensity = 0;
      }
      clear(this.glbDiscDoorMats);
    }
    if (key !== 'disc_handle') {
      if (this.discBlockMat) {
        this.discBlockMat.emissive.setHex(0x000000);
        this.discBlockMat.emissiveIntensity = 0;
      }
      clear(this.glbDiscHandleMats);
    }
    if (key !== 'disc_hasp') {
      if (this.lotoHaspMat) {
        this.lotoHaspMat.emissive.setHex(0x000000);
        this.lotoHaspMat.emissiveIntensity = 0;
      }
      clear(this.glbDiscHaspMats);
    }
    if (key !== 'elec_cover') {
      if (this.elecCoverMat) {
        this.elecCoverMat.emissive.setHex(0x000000);
        this.elecCoverMat.emissiveIntensity = 0;
      }
      clear(this.glbCoverPaintMats);
    }
    if (key !== 'contactor_c25') {
      if (this.contactorBodyMat) {
        this.contactorBodyMat.emissive.setHex(0x000000);
        this.contactorBodyMat.emissiveIntensity = 0;
      }
      clear(this.glbContactorMats);
    }
    if (key !== 'cap_dual_45_5') {
      if (this.capCanMat) {
        this.capCanMat.emissive.setHex(0x000000);
        this.capCanMat.emissiveIntensity = 0;
      }
      clear(this.glbCapMats);
    }
    if (key !== 'fuse_3a_atc') {
      if (this.fuseBodyMat) {
        this.fuseBodyMat.emissive.setHex(0x000000);
        this.fuseBodyMat.emissiveIntensity = 0;
      }
      if (this.glbFuseBladeMat) {
        this.glbFuseBladeMat.emissive.setHex(0x000000);
        this.glbFuseBladeMat.emissiveIntensity = 0;
      }
    }
  }

  public applyVariation(variation: JobsiteVariation): void {
    this.currentVariation = variation;
    applyVariationToStaticBackdrop(this.mergedBackdropMesh, this.staticBackdropRanges, variation);

    // Cabinet paint finish, roughness aging & fin dust tint (+0 extra DC!)
    if (this.cabinetShellMat) {
      this.cabinetShellMat.roughness = Math.min(0.85, 0.45 + variation.cabinetFinish.roughnessDelta);
    }
    if (this.elecCoverMat) {
      this.elecCoverMat.color.setHex(variation.cabinetFinish.coverHex);
      this.elecCoverMat.roughness = Math.min(0.85, 0.42 + variation.cabinetFinish.roughnessDelta);
    }
    for (const m of this.glbShellPaintMats) {
      m.color.setHex(variation.cabinetFinish.cabinetHex).lerp(new THREE.Color(0xffffff), 0.35);
      m.roughness = Math.min(0.88, 0.56 + variation.cabinetFinish.roughnessDelta);
    }
    for (const m of this.glbCoverPaintMats) {
      m.color.setHex(variation.cabinetFinish.coverHex);
      m.roughness = Math.min(0.85, 0.48 + variation.cabinetFinish.roughnessDelta);
    }
    if (this.finsMesh) {
      (this.finsMesh.material as THREE.MeshStandardMaterial).color.setHex(
        variation.cabinetFinish.finDustHex
      );
    }
    if (this.bayHardwareGeos.wingWireNut) {
      this.lastWireBatchKey = '';
      this.rebuildBatchedWires(this.lastWireColorblind, this.lastWireStatuses);
    }
  }

  public async loadHeroGlbAssets(
    registry: ModelRegistry,
    onScrewGeoLoaded?: (geo: THREE.BufferGeometry) => void
  ): Promise<THREE.Object3D[]> {
    const addedInteractive: THREE.Object3D[] = [];
    const registerAll = (meshes: THREE.Mesh[], data: Record<string, unknown>) => {
      for (const m of meshes) {
        m.userData = { ...data };
        this.interactiveMeshes.push(m);
        addedInteractive.push(m);
      }
    };
    const trackAsset = (id: string, asset: LoadedGlbAsset | null) => {
      if (!asset) return false;
      this.glbAssets.push(asset);
      this.glbLoadedIds.add(id);
      this.glbTotalSockets += asset.sockets.size;
      return true;
    };

    // Load all 12 modular shared + appliance GLBs in parallel via cached ModelRegistry
    const [
      conAsset,
      capAsset,
      discAsset,
      padlockAsset,
      fuseAsset,
      screwGeo,
      bootGeo,
      nutGeo,
      groundAsset,
      compAsset,
      valvesAsset,
      shellAsset
    ] = await Promise.all([
      registry.getSharedGlb('eaton_c25_contactor', {
        applianceDef: CARRIER_24SCA536_DEF,
        socketAnchors: this.socketAnchors,
        requiredSockets: [
          'SOCK_TERM_CON1_L1',
          'SOCK_TERM_CON1_L2',
          'SOCK_TERM_CON1_T1',
          'SOCK_TERM_CON1_T2',
          'SOCK_TERM_CON1_COIL_A',
          'SOCK_TERM_CON1_COIL_B'
        ]
      }),
      registry.getSharedGlb('dual_run_cap_45_5', {
        applianceDef: CARRIER_24SCA536_DEF,
        socketAnchors: this.socketAnchors,
        requiredSockets: ['SOCK_TERM_CAP1_C', 'SOCK_TERM_CAP1_HERM', 'SOCK_TERM_CAP1_FAN']
      }),
      registry.getSharedGlb('nema3r_disconnect_60a', {
        applianceDef: CARRIER_24SCA536_DEF,
        socketAnchors: this.socketAnchors,
        requiredSockets: [
          'SOCK_PART_LOTO_HASP',
          'SOCK_TERM_DISC_LINE_L1',
          'SOCK_TERM_DISC_LINE_L2',
          'SOCK_TERM_DISC_LOAD_L1',
          'SOCK_TERM_DISC_LOAD_L2'
        ]
      }),
      registry.getSharedGlb('loto_padlock'),
      registry.getSharedGlb('atc_fuse_holder', {
        applianceDef: CARRIER_24SCA536_DEF,
        socketAnchors: this.socketAnchors,
        requiredSockets: ['SOCK_TERM_FUSE_IN', 'SOCK_TERM_FUSE_OUT']
      }),
      registry.getInstancedGeometry('hex_screw_5_16', false),
      registry.getInstancedGeometry('spade_boot_250', true),
      registry.getInstancedGeometry('wing_wire_nut', true),
      registry.getSharedGlb('ground_lug', {
        applianceDef: CARRIER_24SCA536_DEF,
        socketAnchors: this.socketAnchors,
        requiredSockets: ['SOCK_TERM_GND']
      }),
      registry.getSharedGlb('copeland_scroll_comp', {
        applianceDef: CARRIER_24SCA536_DEF,
        socketAnchors: this.socketAnchors,
        requiredSockets: ['SOCK_TERM_COMP1_C', 'SOCK_TERM_COMP1_S', 'SOCK_TERM_COMP1_R']
      }),
      registry.getSharedGlb('service_valves_drier', {
        applianceDef: CARRIER_24SCA536_DEF,
        socketAnchors: this.socketAnchors,
        requiredSockets: ['SOCK_PORT_SUC_SAE14', 'SOCK_PORT_LIQ_SAE14']
      }),
      registry.getSharedGlb('carrier_24sca536_shell', {
        applianceDef: CARRIER_24SCA536_DEF,
        socketAnchors: this.socketAnchors,
        requiredSockets: [
          'SOCK_PART_PANEL_ELEC',
          'SOCK_PART_PANEL_TOP',
          'SOCK_PART_CON1',
          'SOCK_PART_CAP1',
          'SOCK_PART_COMP1',
          'SOCK_PART_FUSE1',
          'SOCK_SCREW_PANEL_ELEC_1',
          'SOCK_SCREW_PANEL_ELEC_2',
          'SOCK_SCREW_PANEL_ELEC_3',
          'SOCK_SCREW_PANEL_ELEC_4',
          'SOCK_SCREW_TOP_1',
          'SOCK_SCREW_TOP_2',
          'SOCK_SCREW_TOP_3',
          'SOCK_SCREW_TOP_4'
        ]
      })
    ]);

    // 1. Eaton C25CNB130T Contactor (2-bucket Metal copper/brass/DIN vs Matte phenolic + PLUNGER_ARMATURE)
    if (trackAsset('eaton_c25_contactor', conAsset) && conAsset) {
      conAsset.scene.position.set(0, -0.0405, -0.027);
      conAsset.scene.name = 'GLB_EATON_C25_CONTACTOR';
      this.contactorGroup.add(conAsset.scene);
      this.proceduralContactorBody.visible = false;
      this.contactorPlunger.visible = false;
      this.contactorLegendMesh.position.set(0, 0.021, 0.0285);
      this.contactorLegendMesh.scale.setScalar(0.82);

      this.glbContactorAsset = conAsset;
      this.glbContactorSocketCount = conAsset.sockets.size;
      this.glbContactorPlunger = conAsset.scene.getObjectByName('PLUNGER_ARMATURE') ?? null;
      if (this.glbContactorPlunger) this.glbPlungerRestZ = this.glbContactorPlunger.position.z;

      const bodyNode = conAsset.scene.getObjectByName('Eaton_C25_Body');
      if (bodyNode) {
        const res = collapseGlbNodeToTwoBucketMeshes(bodyNode, {
          excludeSubtrees: [this.glbContactorPlunger],
          envMapIntensity: this.lastEnvMapIntensity,
          namePrefix: 'C25_Body',
          castShadow: false
        });
        registerAll(res.meshes, { kind: 'part', partId: 'contactor_c25', label: 'Eaton C25CNB130T 1P+Shunt 30A Contactor' });
        for (const m of [res.matteMat, res.metalMat]) {
          if (m) {
            this.glbContactorMats.push(m);
            this.glbContactorOrigColors.push(0xffffff);
          }
        }
      }
      if (this.glbContactorPlunger) {
        const pRes = collapseGlbNodeToTwoBucketMeshes(this.glbContactorPlunger, {
          metalThreshold: 1.01,
          envMapIntensity: this.lastEnvMapIntensity,
          namePrefix: 'C25_Plunger',
          castShadow: false
        });
        registerAll(pRes.meshes, { kind: 'part', partId: 'contactor_c25', label: 'Eaton C25CNB130T 1P+Shunt 30A Contactor' });
        for (const m of [pRes.matteMat, pRes.metalMat]) {
          if (m) {
            this.glbContactorMats.push(m);
            this.glbContactorOrigColors.push(0xffffff);
          }
        }
      }
    }

    // 2. Dual-Run Capacitor 45/5 uF (2-bucket brushed aluminum + brass 4-3-2 spades vs black bosses + CAP_BULGE_TOP)
    if (trackAsset('dual_run_cap_45_5', capAsset) && capAsset) {
      capAsset.scene.name = 'GLB_DUAL_RUN_CAP';
      this.capGroup.add(capAsset.scene);
      this.proceduralCapCan.visible = false;
      // Keep top C / HERM / FAN legend readable above the GLB rolled rim
      this.capDomeMesh.visible = true;
      this.capDomeMesh.position.y = 0.060;
      const domeMat = this.capDomeMesh.material as THREE.MeshStandardMaterial;
      domeMat.polygonOffset = true;
      domeMat.polygonOffsetFactor = -1;
      domeMat.polygonOffsetUnits = -1;
      this.glbCapAsset = capAsset;
      this.glbCapBulgeTop = capAsset.scene.getObjectByName('CAP_BULGE_TOP') ?? null;
      if (this.glbCapBulgeTop) this.glbCapBulgeRestY = this.glbCapBulgeTop.position.y;
      const bodyNode = capAsset.scene.getObjectByName('DualCap_Body');
      if (bodyNode) {
        const res = collapseGlbNodeToTwoBucketMeshes(bodyNode, {
          excludeSubtrees: [this.glbCapBulgeTop],
          metalRoughness: 0.24,
          metalMetalness: 0.88,
          envMapIntensity: this.lastEnvMapIntensity,
          namePrefix: 'DualCap',
          castShadow: false
        });
        registerAll(res.meshes, { kind: 'part', partId: 'cap_dual_45_5', label: '45/5 µF 440V Round Dual-Run Capacitor' });
        for (const m of [res.matteMat, res.metalMat]) {
          if (m) {
            this.glbCapMats.push(m);
            this.glbCapOrigColors.push(0xffffff);
          }
        }
      }
      if (this.glbCapBulgeTop) {
        const lidRes = collapseGlbNodeToTwoBucketMeshes(this.glbCapBulgeTop, {
          metalThreshold: 0.0,
          metalRoughness: 0.24,
          metalMetalness: 0.88,
          envMapIntensity: this.lastEnvMapIntensity,
          namePrefix: 'DualCap_Lid',
          castShadow: false
        });
        registerAll(lidRes.meshes, { kind: 'part', partId: 'cap_dual_45_5', label: '45/5 µF 440V Round Dual-Run Capacitor' });
        if (lidRes.metalMat) {
          this.brushedMetalMats.push(lidRes.metalMat);
          this.glbCapMats.push(lidRes.metalMat);
          this.glbCapOrigColors.push(0xffffff);
        }
      }
    }

    // 3. 60A NEMA 3R Pull-Out Disconnect (hinged DISC_DOOR + sliding DISC_HANDLE + DISC_HASP)
    if (trackAsset('nema3r_disconnect_60a', discAsset) && discAsset) {
      discAsset.scene.name = 'GLB_NEMA3R_DISCONNECT';
      this.discBoxGroup.add(discAsset.scene);
      this.proceduralDiscDoor.visible = false;
      this.proceduralDiscBlock.visible = false;
      this.glbDiscAsset = discAsset;
      this.glbDiscDoorPivot = discAsset.scene.getObjectByName('DISC_DOOR') ?? null;
      this.glbDiscHandle = discAsset.scene.getObjectByName('DISC_HANDLE') ?? null;
      const haspNode = discAsset.scene.getObjectByName('DISC_HASP');
      const bodyNode = discAsset.scene.getObjectByName('Disconnect_Body');
      if (bodyNode) {
        // Batch DISC_HASP right into Disc_Body (-1 DC; haspHitbox handles clicking!)
        const res = collapseGlbNodeToTwoBucketMeshes(bodyNode, {
          excludeSubtrees: [this.glbDiscDoorPivot, this.glbDiscHandle],
          metalThreshold: 1.01,
          matteRoughness: 0.54,
          matteMetalness: 0.26,
          envMapIntensity: this.lastEnvMapIntensity,
          namePrefix: 'Disc_Body'
        });
        for (const m of res.meshes) {
          m.castShadow = true;
          m.receiveShadow = true;
          this.occluderMeshes.push(m);
        }
      }
      if (this.glbDiscDoorPivot) {
        this.glbDiscDoorPivot.rotation.set(0, 0, 0);
        const dRes = collapseGlbNodeToTwoBucketMeshes(this.glbDiscDoorPivot, {
          metalThreshold: 1.01,
          matteRoughness: 0.48,
          matteMetalness: 0.28,
          envMapIntensity: this.lastEnvMapIntensity,
          namePrefix: 'Disc_Door',
          castShadow: false
        });
        registerAll(dRes.meshes, { kind: 'panel', panel: 'disconnect_door', label: '60A Disconnect Door (Click to open/close)' });
        for (const m of dRes.meshes) this.occluderMeshes.push(m);
        for (const m of [dRes.matteMat, dRes.metalMat]) if (m) this.glbDiscDoorMats.push(m);
      }
      if (this.glbDiscHandle) {
        const hRes = collapseGlbNodeToTwoBucketMeshes(this.glbDiscHandle, {
          metalThreshold: 1.01,
          matteRoughness: 0.62,
          matteMetalness: 0.06,
          envMapIntensity: this.lastEnvMapIntensity,
          namePrefix: 'Disc_Handle',
          castShadow: false
        });
        registerAll(hRes.meshes, { kind: 'disconnect_block', label: '60A Pull-Out Block (Click to pull OUT / push IN)' });
        for (const m of [hRes.matteMat, hRes.metalMat]) if (m) this.glbDiscHandleMats.push(m);
      }
      if (haspNode && this.proceduralLotoHasp) {
        this.proceduralLotoHasp.visible = false;
      }
    }

    // 4. Red OSHA LOTO Padlock
    if (trackAsset('loto_padlock', padlockAsset) && padlockAsset) {
      padlockAsset.scene.name = 'GLB_LOTO_PADLOCK';
      this.lotoPadlockGroup.add(padlockAsset.scene);
      this.proceduralLockMesh.visible = false;
      this.glbPadlockAsset = padlockAsset;
      const res = collapseGlbNodeToTwoBucketMeshes(padlockAsset.scene, {
        metalThreshold: 1.01,
        matteRoughness: 0.42,
        matteMetalness: 0.14,
        envMapIntensity: this.lastEnvMapIntensity,
        namePrefix: 'Padlock',
        castShadow: false
      });
      registerAll(res.meshes, { kind: 'loto_hasp', label: 'LOTO Padlock (Click to unlock / remove Lockout-Tagout)' });
    }

    // 5. Weatherproof 3A ATC Fuse Holder (batched into seatedWiresMesh!) + Translucent Purple Blade (stays interactive!)
    if (trackAsset('atc_fuse_holder', fuseAsset) && fuseAsset) {
      fuseAsset.scene.name = 'GLB_ATC_FUSE_HOLDER';
      this.proceduralFuseBody.visible = false;
      this.glbFuseAsset = fuseAsset;
      const bladeNode = fuseAsset.scene.getObjectByName('FUSE_3A_BLADE');
      const bodyNode = fuseAsset.scene.getObjectByName('FuseHolder_Body');
      if (bladeNode) {
        // Keep blade inside fuseGroup with exact world placement
        bladeNode.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.userData = { kind: 'part', partId: 'fuse_3a_atc', label: '3A Purple ATC Control Fuse (FU1)' };
            this.interactiveMeshes.push(obj);
            addedInteractive.push(obj);
            const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
            if (mat instanceof THREE.MeshStandardMaterial) {
              mat.transparent = true;
              mat.opacity = 0.82;
              this.glbFuseBladeMat = mat;
            }
          }
        });
        this.fuseGroup.add(bladeNode);
        this.glbFuseBladeNode = bladeNode;
      }
      if (bodyNode) {
        const w = new THREE.Group();
        w.add(bodyNode);
        this.bayHardwareGeos.fuseHolder = extractSingleMergedGeometryFromGlb(w, false);
      }
    }

    // 6. Instanced Hardware Mini-Kit: 5/16" hex screws (+0 DC swap!)
    if (screwGeo) {
      this.glbLoadedIds.add('hex_screw_5_16');
      this.fastenerMounts.setScrewGeometry(screwGeo.clone());
      if (this.mountScrewInstMesh) {
        const old = this.mountScrewInstMesh.geometry;
        this.mountScrewInstMesh.geometry = screwGeo.clone();
        const mat = this.mountScrewInstMesh.material as THREE.MeshStandardMaterial;
        if (this.mountScrewInstMesh.geometry.getAttribute('color')) {
          mat.vertexColors = true;
          mat.color.setHex(0xffffff);
          mat.needsUpdate = true;
        }
        old.dispose();
      }
      onScrewGeoLoaded?.(screwGeo);
    }

    // 7. Static bay hardware mini-kit: spade boots + winged wire nuts + ground lug (ALL merged into seatedWiresMesh = 1 DC total!)
    if (bootGeo) {
      this.glbLoadedIds.add('spade_boot_250');
      this.bayHardwareGeos.spadeBoot = bootGeo;
    }
    if (nutGeo) {
      this.glbLoadedIds.add('wing_wire_nut');
      this.bayHardwareGeos.wingWireNut = nutGeo;
    }
    if (trackAsset('ground_lug', groundAsset) && groundAsset) {
      this.glbGroundLugAsset = groundAsset;
      this.bayHardwareGeos.groundLug = extractSingleMergedGeometryFromGlb(groundAsset.scene, false);
    }
    this.lastWireBatchKey = '';
    this.rebuildBatchedWires(this.lastWireColorblind, this.lastWireStatuses);

    // 10. Copeland ZP36K5E-PFV Scroll Compressor
    if (trackAsset('copeland_scroll_comp', compAsset) && compAsset) {
      compAsset.scene.name = 'GLB_COPELAND_COMP';
      this.compressorGroup.add(compAsset.scene);
      this.proceduralCompMesh.visible = false;
      this.glbCompAsset = compAsset;
      const bodyNode = compAsset.scene.getObjectByName('Copeland_ZP36_Body');
      if (bodyNode) {
        const res = collapseGlbNodeToTwoBucketMeshes(bodyNode, {
          metalThreshold: 1.01,
          matteRoughness: 0.44,
          matteMetalness: 0.34,
          envMapIntensity: this.lastEnvMapIntensity,
          namePrefix: 'Comp',
          castShadow: false
        });
        registerAll(res.meshes, { kind: 'part', partId: 'comp_zp36', label: 'Copeland ZP36K5E-PFV Scroll Compressor' });
        for (const m of [res.matteMat, res.metalMat]) {
          if (m) {
            this.glbCompMats.push(m);
            this.glbCompOrigColors.push(0xffffff);
            if (m === res.matteMat) this.cabinetMats.push(m);
            if (m === res.matteMat) this.cabinetOrigColors.push(0xffffff);
          }
        }
      }
    }

    // 11. Forged Brass Service Valves (merged into 1 DC, resolved by Z hit) & Sporlan C-083-S Filter Drier
    if (trackAsset('service_valves_drier', valvesAsset) && valvesAsset) {
      valvesAsset.scene.name = 'GLB_VALVES_DRIER';
      this.valveInst.visible = false;
      this.proceduralDrierMesh.visible = false;
      this.glbValvesAsset = valvesAsset;
      const vSuc = valvesAsset.scene.getObjectByName('VALVE_SUCTION');
      const vLiq = valvesAsset.scene.getObjectByName('VALVE_LIQUID');
      const drierNode = valvesAsset.scene.getObjectByName('FILTER_DRIER');
      const vParts: VertexColoredPart[] = [];
      const vTemp: THREE.BufferGeometry[] = [];
      for (const vn of [vSuc, vLiq]) {
        if (!vn) continue;
        const w = new THREE.Group();
        w.add(vn);
        const vg = extractSingleMergedGeometryFromGlb(w, false);
        if (vg) {
          vTemp.push(vg);
          vParts.push({ geo: vg });
        }
      }
      if (vParts.length > 0) {
        const vMesh = new THREE.Mesh(
          mergeVertexColoredParts(vParts),
          new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.24,
            metalness: 0.90,
            envMapIntensity: this.lastEnvMapIntensity
          })
        );
        vTemp.forEach((g) => g.dispose());
        vMesh.name = 'Valves_Brass';
        vMesh.castShadow = false;
        vMesh.receiveShadow = true;
        registerAll([vMesh], {
          kind: 'service_port',
          side: 'auto_z',
          label: 'Service Valve (Suction 7/8" / Liquid 3/8")'
        });
        this.root.add(vMesh);
      }
      if (drierNode) {
        const res = collapseGlbNodeToTwoBucketMeshes(drierNode, {
          metalThreshold: 1.01,
          matteRoughness: 0.34,
          matteMetalness: 0.50,
          envMapIntensity: this.lastEnvMapIntensity,
          namePrefix: 'Filter_Drier',
          castShadow: false
        });
        registerAll(res.meshes, { kind: 'part', partId: 'filter_drier', label: 'Sporlan C-083-S Liquid-Line Filter Drier' });
        if (res.matteMat) this.glbDrierMat = res.matteMat;
        this.root.add(drierNode);
      }
    }

    // 12. Carrier 24SCA536 Cabinet Shell, Open Top Shroud, Fan Blades & Removable Cover
    if (trackAsset('carrier_24sca536_shell', shellAsset) && shellAsset) {
      shellAsset.scene.name = 'GLB_CARRIER_SHELL';
      this.glbShellAsset = shellAsset;
      const cabNode = shellAsset.scene.getObjectByName('CABINET_SHELL');
      const topNode = shellAsset.scene.getObjectByName('TOP_SHROUD');
      const fanNode = shellAsset.scene.getObjectByName('FAN_BLADES');
      const panelNode = shellAsset.scene.getObjectByName('PANEL_ELEC');

      if (cabNode) {
        const res = collapseGlbNodeToTwoBucketMeshes(cabNode, {
          metalThreshold: 1.01,
          matteRoughness: 0.52,
          matteMetalness: 0.26,
          envMapIntensity: this.lastEnvMapIntensity,
          namePrefix: 'CabShell'
        });
        if (res.matteMat) {
          this.paintedSteelMats.push(res.matteMat);
          this.cabinetMats.push(res.matteMat);
          this.cabinetOrigColors.push(0xffffff);
          this.glbShellPaintMats.push(res.matteMat);
        }
        for (const m of res.meshes) this.occluderMeshes.push(m);
        this.proceduralShellMesh.visible = false;
        this.root.add(cabNode);
      }
      if (topNode) {
        const res = collapseGlbNodeToTwoBucketMeshes(topNode, {
          metalThreshold: 1.01,
          matteRoughness: 0.46,
          matteMetalness: 0.34,
          envMapIntensity: this.lastEnvMapIntensity,
          namePrefix: 'TopShroud'
        });
        registerAll(res.meshes, { kind: 'panel', panel: 'top', label: 'Top Fan' });
        for (const m of res.meshes) this.occluderMeshes.push(m);
        if (res.matteMat) {
          this.cabinetMats.push(res.matteMat);
          this.cabinetOrigColors.push(0xffffff);
        }
        this.proceduralTopMerged.visible = false;
        this.topGrilleGroup.add(topNode);
      }
      if (fanNode) {
        const res = collapseGlbNodeToTwoBucketMeshes(fanNode, {
          metalThreshold: 0.0,
          metalRoughness: 0.28,
          metalMetalness: 0.86,
          envMapIntensity: this.lastEnvMapIntensity,
          namePrefix: 'FanBlades',
          castShadow: false
        });
        if (res.metalMat) this.brushedMetalMats.push(res.metalMat);
        fanNode.position.set(0, 0, 0);
        this.proceduralFanMesh.visible = false;
        this.fanBladePivot.add(fanNode);
        this.glbFanPivot = fanNode;
      }
      if (panelNode) {
        const res = collapseGlbNodeToTwoBucketMeshes(panelNode, {
          metalThreshold: 1.01,
          matteRoughness: 0.46,
          matteMetalness: 0.30,
          envMapIntensity: this.lastEnvMapIntensity,
          namePrefix: 'PanelElec'
        });
        registerAll(res.meshes, { kind: 'panel', panel: 'elec', label: 'Electrical Access Cover (4× 5/16" Hex Screws)' });
        for (const m of res.meshes) this.occluderMeshes.push(m);
        if (res.matteMat) {
          this.paintedSteelMats.push(res.matteMat);
          this.glbCoverPaintMats.push(res.matteMat);
        }
        panelNode.position.set(0, 0, 0);
        this.proceduralCoverMesh.visible = false;
        this.elecPanelPivot.add(panelNode);
        this.glbPanelElecMesh = panelNode;
      }
    }

    // Hide procedural unit fallback batch cleanly once core GLBs are loaded (eliminates Z-fighting & duplicate tris!)
    if (
      this.proceduralUnitFallbackMesh &&
      this.glbLoadedIds.has('nema3r_disconnect_60a') &&
      this.glbLoadedIds.has('carrier_24sca536_shell') &&
      this.glbLoadedIds.has('atc_fuse_holder') &&
      this.glbLoadedIds.has('ground_lug')
    ) {
      this.proceduralUnitFallbackMesh.visible = false;
    }

    if (this.currentVariation) this.applyVariation(this.currentVariation);

    // Load reusable Service Van & residential backyard props via cached ModelRegistry
    const [vanAsset, meterAsset, spigotAsset, shrubGeo] = await Promise.all([
      registry.getSharedGlb('service_van'),
      registry.getSharedGlb('electric_meter_base'),
      registry.getSharedGlb('outdoor_hose_spigot'),
      registry.getInstancedGeometry('foundation_shrub', false)
    ]);
    if (vanAsset) {
      this.glbAssets.push(vanAsset);
      this.glbPropLoadedCount += 1;
      vanAsset.scene.position.set(-3.15, -0.020, 2.82);
      vanAsset.scene.name = 'GLB_SERVICE_VAN';
      vanAsset.scene.visible = !this.proceduralLotActive;
      collapseGlbNodeToTwoBucketMeshes(vanAsset.scene, {
        namePrefix: 'ServiceVan',
        metalThreshold: 1.01,
        matteRoughness: 0.44,
        matteMetalness: 0.22,
        envMapIntensity: this.lastEnvMapIntensity,
        castShadow: false
      });
      this.glbServiceVanNode = vanAsset.scene;
      if (this.proceduralVanFallbackMesh) this.proceduralVanFallbackMesh.visible = false;
      this.root.add(vanAsset.scene);
    }
    // Merge Electric Meter Base + Outdoor Hose Spigot into 1 static wall-prop draw call (-1 DC!)
    const wallParts: VertexColoredPart[] = [];
    const wallTemp: THREE.BufferGeometry[] = [];
    if (meterAsset) {
      this.glbAssets.push(meterAsset);
      this.glbPropLoadedCount += 1;
      const mg = extractSingleMergedGeometryFromGlb(meterAsset.scene, false);
      if (mg) {
        wallTemp.push(mg);
        wallParts.push({ geo: mg, matrix: new THREE.Matrix4().makeTranslation(-1.35, 1.05, -0.52) });
      }
    }
    if (spigotAsset) {
      this.glbAssets.push(spigotAsset);
      this.glbPropLoadedCount += 1;
      const sg = extractSingleMergedGeometryFromGlb(spigotAsset.scene, false);
      if (sg) {
        wallTemp.push(sg);
        wallParts.push({ geo: sg, matrix: new THREE.Matrix4().makeTranslation(1.18, 0.30, -0.51) });
      }
    }
    if (wallParts.length > 0) {
      const wallPropsMesh = new THREE.Mesh(
        mergeVertexColoredParts(wallParts),
        new THREE.MeshStandardMaterial({
          vertexColors: true,
          roughness: 0.42,
          metalness: 0.44,
          envMapIntensity: this.lastEnvMapIntensity
        })
      );
      wallTemp.forEach((g) => g.dispose());
      wallPropsMesh.name = 'WallProps_Static';
      wallPropsMesh.castShadow = false;
      wallPropsMesh.receiveShadow = true;
      this.root.add(wallPropsMesh);
    }
    if (shrubGeo) {
      this.glbPropLoadedCount += 1;
      const shrubMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.02 });
      const placements: Array<[number, number, number, number, number]> = [
        [2.25, -0.077, -0.18, 1.05, 0.4],
        [2.95, -0.077, -0.16, 0.88, 1.8],
        [-2.05, -0.077, -0.15, 0.95, 2.5],
        [3.35, -0.077, 1.35, 1.12, 0.9]
      ];
      const inst = new THREE.InstancedMesh(shrubGeo, shrubMat, placements.length);
      inst.castShadow = false;
      inst.receiveShadow = true;
      inst.visible = !this.proceduralLotActive;
      const dm = new THREE.Object3D();
      placements.forEach(([px, py, pz, s, ry], i) => {
        dm.position.set(px, py, pz);
        dm.rotation.set(0, ry, 0);
        dm.scale.setScalar(s);
        dm.updateMatrix();
        inst.setMatrixAt(i, dm.matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
      this.shrubInstMesh = inst;
      this.root.add(inst);
    }

    this.lastVisualModeKey = '';
    this.lastBayVisible = null; // Force deterministic visibility sync on next frame
    return addedInteractive;
  }

  public setProceduralLotActive(active: boolean): void {
    this.proceduralLotActive = active;
    if (this.shrubInstMesh) {
      this.shrubInstMesh.visible = !active;
    }
    if (this.glbServiceVanNode) {
      this.glbServiceVanNode.visible = !active;
    }
    if (this.proceduralVanFallbackMesh) {
      this.proceduralVanFallbackMesh.visible = !active && !this.glbServiceVanNode;
    }
    if (this.vanDoorMesh) {
      this.vanDoorMesh.visible = !active;
    }
  }

  public getGlbPropLoadedCount(): number {
    return this.glbPropLoadedCount;
  }

  public getGlbHeroStatus(): {
    loadedCount: number;
    totalExpected: number;
    contactorLoaded: boolean;
    capLoaded: boolean;
    disconnectLoaded: boolean;
    compLoaded: boolean;
    valvesLoaded: boolean;
    shellLoaded: boolean;
    plungerFound: boolean;
    socketCount: number;
  } {
    return {
      loadedCount: this.glbLoadedIds.size,
      totalExpected: 12,
      contactorLoaded: this.glbLoadedIds.has('eaton_c25_contactor'),
      capLoaded: this.glbLoadedIds.has('dual_run_cap_45_5'),
      disconnectLoaded: this.glbLoadedIds.has('nema3r_disconnect_60a'),
      compLoaded: this.glbLoadedIds.has('copeland_scroll_comp'),
      valvesLoaded: this.glbLoadedIds.has('service_valves_drier'),
      shellLoaded: this.glbLoadedIds.has('carrier_24sca536_shell'),
      plungerFound: this.glbContactorPlunger !== null,
      socketCount: this.glbTotalSockets
    };
  }

  public applyGraphicsTier(config: ResolvedGraphicsConfig, microMaps: MicroMapSet): void {
    this.useEmissiveGlow = config.useEmissiveGlow;
    this.lastEnvMapIntensity = config.envMapIntensity;

    const seenMats = new Set<THREE.Material>();
    this.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (seenMats.has(m)) continue;
          seenMats.add(m);
          if (m instanceof THREE.MeshStandardMaterial) {
            m.envMapIntensity = config.envMapIntensity;
          }
        }
      }
    });

    const nextBrushed = config.useMicroMaps ? microMaps.brushedMetalRoughness : null;
    for (const m of this.brushedMetalMats) {
      if (m.roughnessMap !== nextBrushed) {
        m.roughnessMap = nextBrushed;
        m.needsUpdate = true;
      }
    }

    const nextPainted = config.useMicroMaps ? microMaps.paintedSteelRoughness : null;
    for (const m of this.paintedSteelMats) {
      if (m.roughnessMap !== nextPainted) {
        m.roughnessMap = nextPainted;
        m.needsUpdate = true;
      }
    }

    const nextConcrete = config.useMicroMaps ? microMaps.concreteRoughness : null;
    if (this.concretePadMat && this.concretePadMat.roughnessMap !== nextConcrete) {
      this.concretePadMat.roughnessMap = nextConcrete;
      this.concretePadMat.needsUpdate = true;
    }

    if (this.contactShadowMesh && this.contactShadowMat) {
      this.contactShadowsEnabled = config.useContactShadows;
      if (config.useContactShadows && this.contactShadowMat.map !== microMaps.contactShadowTex) {
        this.contactShadowMat.map = microMaps.contactShadowTex;
        this.contactShadowMat.needsUpdate = true;
      }
      this.contactShadowMesh.visible = config.useContactShadows;
    }

    if (this.contactorArcMat) {
      this.contactorArcMat.emissiveIntensity = this.useEmissiveGlow ? 1.85 : 0.65;
    }
    if (this.contactorArcMesh) {
      this.contactorArcMesh.scale.setScalar(this.useEmissiveGlow ? 1.18 : 1.0);
    }
  }

  public dispose(protectedTextures?: Set<THREE.Texture>): void {
    // Collect any shared micro-maps before freeing actor materials so shared resources stay intact
    const protectedTex = new Set<THREE.Texture>(protectedTextures ?? []);
    for (const m of this.brushedMetalMats) {
      if (m.roughnessMap) protectedTex.add(m.roughnessMap);
      m.roughnessMap = null;
    }
    for (const m of this.paintedSteelMats) {
      if (m.roughnessMap) protectedTex.add(m.roughnessMap);
      m.roughnessMap = null;
    }
    if (this.concretePadMat) {
      if (this.concretePadMat.roughnessMap) protectedTex.add(this.concretePadMat.roughnessMap);
      this.concretePadMat.roughnessMap = null;
    }
    if (this.contactShadowMat) {
      if (this.contactShadowMat.map) protectedTex.add(this.contactShadowMat.map);
      this.contactShadowMat.map = null;
    }

    this.textures.dispose();
    this.vanDoorTex?.dispose();
    for (const a of this.glbAssets) a.dispose();
    this.glbAssets = [];
    this.glbContactorAsset = null;
    this.glbCapAsset = null;
    this.glbDiscAsset = null;
    this.glbPadlockAsset = null;
    this.glbFuseAsset = null;
    this.glbFuseBladeNode = null;
    this.glbFuseBladeMat = null;
    this.glbGroundLugAsset = null;
    this.glbCompAsset = null;
    this.glbValvesAsset = null;
    this.glbShellAsset = null;
    this.glbContactorPlunger = null;
    this.glbContactorMats = [];
    this.glbContactorOrigColors = [];
    this.glbCapMats = [];
    this.glbCapOrigColors = [];
    this.glbCompMats = [];
    this.glbCompOrigColors = [];
    this.glbDiscDoorMats = [];
    this.glbDiscHandleMats = [];
    this.glbDiscHaspMats = [];
    this.glbShellPaintMats = [];
    this.glbCoverPaintMats = [];
    this.glbLoadedIds.clear();
    for (const c of this.cables) c.dispose();
    this.ferruleCylinderGeo.dispose();
    this.bayHardwareGeos.spadeBoot?.dispose();
    this.bayHardwareGeos.wingWireNut?.dispose();
    this.bayHardwareGeos.groundLug?.dispose();
    this.bayHardwareGeos.fuseHolder?.dispose();
    this.bayHardwareGeos = { spadeBoot: null, wingWireNut: null, groundLug: null, fuseHolder: null };
    this.seatedWiresMat.dispose();
    if (this.seatedWiresMesh) this.seatedWiresMesh.geometry.dispose();
    this.stagingMat.dispose();
    if (this.stagingMesh) this.stagingMesh.geometry.dispose();
    this.partSwapController.dispose();
    disposeObjectSubtree(this.root, { textures: protectedTex });
  }
}
