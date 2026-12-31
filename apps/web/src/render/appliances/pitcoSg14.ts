import * as THREE from 'three';
import { SimSnapshot, WireColor } from '@hvac/schema';
import { PITCO_WIRE_ENDPOINT_SPECS, type PitcoWireId } from '@hvac/sim-electrical';
import { mergeVertexColoredParts, type VertexColoredPart } from '../meshBatcher.js';
import { VerletCable, type WireCollider } from '../verletCable.js';
import { MicroMapSet, ResolvedGraphicsConfig } from '../graphicsPresets.js';
import { collapseGlbNodeToTwoBucketMeshes, type LoadedGlbAsset } from '../gltfLoader.js';
import { PITCO_ANIMATED_NODES, PITCO_SOCKETS, type ModelRegistry } from '../modelRegistry.js';
import { disposeObjectSubtree } from '../disposal.js';
import { PitcoPartSwapController } from './pitcoPartSwapController.js';

/** Maps °F to FLIR Ironbow RGB color for authentic thermal camera vision */
function tempFToIronbow(tempF: number, minF = 70, maxF = 460): THREE.Color {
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

interface PitcoWireSpec {
  id: PitcoWireId;
  color: WireColor;
  fromNode: string;
  toNode: string;
  waypoints: Array<[number, number, number]>;
}

const PITCO_WIRE_SPECS: readonly PitcoWireSpec[] = [
  {
    id: 'W_TP_VALVE_POS',
    color: 'RD',
    fromNode: 'TP_LEAD_POS',
    toNode: 'TP',
    waypoints: [[0.035, 0.34, -0.27], [-0.095, 0.36, -0.22], [-0.095, 0.43, -0.165], [-0.045, 0.44, -0.165]]
  },
  {
    id: 'W_TP_VALVE_NEG',
    color: 'WH',
    fromNode: 'TP_LEAD_NEG',
    toNode: 'TH_TP',
    waypoints: [[0.042, 0.34, -0.27], [-0.025, 0.35, -0.22], [-0.015, 0.40, -0.165], [-0.015, 0.44, -0.165]]
  },
  {
    id: 'W_TP_HL1',
    color: 'YL',
    fromNode: 'TP',
    toNode: 'HL_1',
    waypoints: [[-0.045, 0.44, -0.165], [-0.045, 0.53, -0.158], [0.055, 0.54, -0.158], [0.055, 0.585, -0.16]]
  },
  {
    id: 'W_HL2_DRAIN1',
    color: 'BL',
    fromNode: 'HL_2',
    toNode: 'DRAIN_1',
    waypoints: [[0.085, 0.585, -0.16], [0.145, 0.555, -0.152], [0.148, 0.375, -0.152], [0.11, 0.365, -0.158]]
  },
  {
    id: 'W_DRAIN2_TSTAT1',
    color: 'OR',
    fromNode: 'DRAIN_2',
    toNode: 'TSTAT_1',
    waypoints: [[0.11, 0.345, -0.158], [0.132, 0.365, -0.148], [0.132, 0.525, -0.148], [-0.085, 0.535, -0.156], [-0.085, 0.585, -0.16]]
  },
  {
    id: 'W_TSTAT2_TH',
    color: 'RD',
    fromNode: 'TSTAT_2',
    toNode: 'TH',
    waypoints: [[-0.055, 0.585, -0.16], [-0.055, 0.515, -0.150], [0.015, 0.495, -0.150], [0.015, 0.44, -0.165]]
  }
];

const PITCO_TERMINAL_LABELS: Record<string, string> = {
  TP: 'TP',
  TH_TP: 'TH-TP',
  TH: 'TH',
  HL_1: 'HL1',
  HL_2: 'HL2',
  DRAIN_1: 'DRAIN1',
  DRAIN_2: 'DRAIN2',
  TSTAT_1: 'TSTAT1',
  TSTAT_2: 'TSTAT2'
};

const PITCO_CANDIDATE_TERMINALS = [
  'TP',
  'TH_TP',
  'TH',
  'HL_1',
  'HL_2',
  'DRAIN_1',
  'DRAIN_2',
  'TSTAT_1',
  'TSTAT_2'
] as const;

const SOAP_BUBBLE_COUNT = 14;

function createFryerBadgeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 176);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 54px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PITCO', 256, 76);
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 26px monospace';
  ctx.fillText('SOLSTICE SG14 • 110k BTU', 256, 120);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = 'bold 18px monospace';
  ctx.fillText('MILLIVOLT • 4.0" W.C. NG', 256, 156);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createGasKnobLabelTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(128, 128, 112, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 34px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('OFF', 128, 52);
  ctx.fillStyle = '#fde047';
  ctx.fillText('PILOT', 66, 182);
  ctx.fillStyle = '#4ade80';
  ctx.fillText('ON', 194, 182);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Pitco SG14 Solstice 14" Tube-Fired Standing-Pilot Commercial Gas Fryer (`397 × 876 × 1172 mm`).
 * Loads Blender-authored `pitco_sg14_shell.glb` & `pitco_sg14_parts.glb` via `ModelRegistry` with
 * complete millimeter-accurate procedural fallback, true solid-door occlusion, animated controls,
 * physical 5-part swap controller (`thermopile`, `hi_limit`, `operating_tstat`, `gas_valve`,
 * `drain_switch`), collider-contained millivolt `VerletCable` drag-and-drop leads, NFPA 54
 * `gas_valve_union` soap-bubble leak target, pilot/burner flames, oil boiling/smoke FX, and
 * FLIR Ironbow thermal mapping.
 */
export class PitcoSg14Rig {
  public readonly root = new THREE.Group();
  public readonly partSwapController = new PitcoPartSwapController();
  public readonly interactiveMeshes: THREE.Object3D[] = [];
  public readonly occluderMeshes: THREE.Object3D[] = [];
  public readonly terminalAnchors = new Map<string, THREE.Object3D>();
  public readonly socketAnchors = new Map<string, THREE.Object3D>();

  private readonly proceduralShellGroup = new THREE.Group();
  private readonly proceduralPartsGroup = new THREE.Group();
  private readonly glbShellGroup = new THREE.Group();
  private readonly glbPartsGroup = new THREE.Group();
  private readonly cablesGroup = new THREE.Group();
  private readonly fxGroup = new THREE.Group();

  private doorPivot = new THREE.Group();
  private gasKnobPivot = new THREE.Group();
  private tstatDialPivot = new THREE.Group();
  private drainHandlePivot = new THREE.Group();
  private hiLimitBtnMesh: THREE.Mesh | null = null;
  private hiLimitBaseZ = -0.156;
  private oilSurfaceMesh: THREE.Mesh | null = null;
  private terminalInst!: THREE.InstancedMesh;
  private terminalPinMeta: Array<{ nodeId: string; socketName: string; label: string }> = [];
  private readonly terminalMatrices = new Map<string, THREE.Matrix4>();
  private readonly _pinDummy = new THREE.Object3D();

  // Tactile NFPA 54 gas valve inlet/union fitting + instanced soap bubbles (0 DC idle / +1 DC active)
  private gasValveUnionMesh!: THREE.Mesh;
  private gasValveUnionMat!: THREE.MeshStandardMaterial;
  private soapBubbleInst!: THREE.InstancedMesh;
  private soapBubbleSeeds: Array<{ angle: number; r: number; oy: number; phase: number; baseScale: number }> = [];
  private soapBubblesActive = false;

  private oilMat!: THREE.MeshStandardMaterial;
  private pilotFlameMesh!: THREE.Mesh;
  private pilotFlameMat!: THREE.MeshBasicMaterial;
  private mainBurnerFlameMesh!: THREE.Mesh;
  private mainBurnerFlameMat!: THREE.MeshBasicMaterial;
  private heatTubesMesh!: THREE.Mesh;
  private heatTubesMat!: THREE.MeshStandardMaterial;
  private flueMat!: THREE.MeshStandardMaterial;
  private cabinetMat!: THREE.MeshStandardMaterial;
  private valveBodyMat!: THREE.MeshStandardMaterial;
  private hiLimitBodyMat!: THREE.MeshStandardMaterial;
  private smokeInst!: THREE.InstancedMesh;
  private smokeSeeds: Array<{ ox: number; oz: number; phase: number; speed: number }> = [];

  private readonly _dummy = new THREE.Object3D();
  private readonly _tmpPos = new THREE.Vector3();
  private readonly _tmpColor = new THREE.Color();
  private readonly _tmpQuat = new THREE.Quaternion();
  private readonly _tmpScale = new THREE.Vector3();
  private readonly _drainBoxTmp = new THREE.Box3();

  private wires = new Map<PitcoWireId, VerletCable>();
  private readonly wireCollidersScratch: WireCollider[] = [];
  private readonly wireBayBounds: Extract<WireCollider, { kind: 'bounds' }> = {
    kind: 'bounds',
    id: 'pitco_bay_interior',
    minX: -0.172,
    maxX: 0.172,
    minY: 0.292,
    maxY: 0.658,
    minZ: -0.345,
    maxZ: -0.056
  };
  private glbPartsLoaded = false;

  private glbAssets: LoadedGlbAsset[] = [];
  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];
  private textures: THREE.Texture[] = [];

  private doorAngle = 0;
  private knobAngle = 0;
  private tstatAngle = 0;
  private drainAngle = 0;
  private hiLimitPop = 0;
  private lastFlir = false;
  private lastXray = false;
  private lastColorblind = false;
  private envMapIntensity = 1.0;

  private highlightTargetKey: string | null = null;
  private highlightColorHex = '#00E5FF';
  private highlightBrightness = 1.0;

  constructor() {
    this.root.name = 'PitcoSG14Rig';
    this.buildProceduralShell();
    this.buildProceduralPartsAndControls();
    this.buildGasValveUnionAndSoapBubbles();
    this.buildTerminalAnchorsAndPins();
    this.rebuildWireColliders();
    this.buildVerletWires();
    this.buildFlamesAndSmokeFx();

    this.root.add(this.proceduralShellGroup);
    this.root.add(this.proceduralPartsGroup);
    this.root.add(this.glbShellGroup);
    this.root.add(this.glbPartsGroup);
    this.root.add(this.cablesGroup);
    this.root.add(this.fxGroup);
    this.root.add(this.partSwapController.root);

    this.interactiveMeshes.push(...this.partSwapController.getInteractiveMeshes());
  }

  private rebuildWireColliders(): void {
    this.wireCollidersScratch.length = 0;
    this.wireCollidersScratch.push(this.wireBayBounds);
    if (this.glbPartsLoaded) {
      // Exact Robertshaw 7000MVRLC body behind front terminal strip (z = -0.078) & control housings
      this.wireCollidersScratch.push(
        { kind: 'aabb', id: 'gas_valve_body', minX: -0.102, maxX: 0.012, minY: 0.392, maxY: 0.486, minZ: -0.220, maxZ: -0.098 },
        { kind: 'aabb', id: 'hi_limit_body', minX: -0.108, maxX: -0.052, minY: 0.592, maxY: 0.652, minZ: -0.145, maxZ: -0.090 },
        { kind: 'aabb', id: 'tstat_body', minX: 0.052, maxX: 0.108, minY: 0.592, maxY: 0.652, minZ: -0.145, maxZ: -0.090 },
        { kind: 'cylinder', id: 'burner_tube_pilot', cx: 0.0, cz: -0.295, radius: 0.016, minY: 0.310, maxY: 0.415 }
      );
    } else {
      // Procedural Robertshaw gas valve body behind terminal strip (z = -0.165) & burner tubing
      this.wireCollidersScratch.push(
        { kind: 'aabb', id: 'gas_valve_body', minX: -0.074, maxX: 0.044, minY: 0.361, maxY: 0.459, minZ: -0.249, maxZ: -0.181 },
        { kind: 'cylinder', id: 'burner_tube_pilot', cx: 0.038, cz: -0.270, radius: 0.012, minY: 0.290, maxY: 0.368 }
      );
    }
  }

  private buildProceduralShell(): void {
    const ssParts: VertexColoredPart[] = [];
    const darkParts: VertexColoredPart[] = [];
    const temp: THREE.BufferGeometry[] = [];

    const addBox = (
      w: number, h: number, d: number,
      x: number, y: number, z: number,
      color: number,
      target: VertexColoredPart[]
    ) => {
      const g = new THREE.BoxGeometry(w, h, d);
      g.translate(x, y, z);
      temp.push(g);
      target.push({ geo: g, color });
    };

    const addCyl = (
      rt: number, rb: number, h: number,
      x: number, y: number, z: number,
      color: number,
      target: VertexColoredPart[],
      rx = 0
    ) => {
      const g = new THREE.CylinderGeometry(rt, rb, h, 10);
      if (rx) g.rotateX(rx);
      g.translate(x, y, z);
      temp.push(g);
      target.push({ geo: g, color });
    };

    // 4× 9" adjustable stainless steel legs (y = 0..0.229 m)
    for (const lx of [-0.165, 0.165]) {
      for (const lz of [-0.76, -0.08]) {
        addCyl(0.022, 0.018, 0.229, lx, 0.1145, lz, 0xb8c2cc, ssParts);
        addCyl(0.032, 0.032, 0.018, lx, 0.009, lz, 0x334155, darkParts);
      }
    }

    // Hollow cabinet wrapper around control bay (open front face Z = 0, Y = 0.23..0.67)
    addBox(0.022, 0.635, 0.876, -0.1875, 0.5465, -0.438, 0xc3ccd6, ssParts);
    addBox(0.022, 0.635, 0.876, 0.1875, 0.5465, -0.438, 0xc3ccd6, ssParts);
    addBox(0.397, 0.635, 0.024, 0, 0.5465, -0.864, 0xa8b3bd, ssParts);
    addBox(0.397, 0.026, 0.876, 0, 0.242, -0.438, 0x9aa6b2, ssParts);
    addBox(0.397, 0.195, 0.024, 0, 0.766, -0.012, 0xd0d7df, ssParts);
    addBox(0.397, 0.032, 0.036, 0, 0.864, -0.018, 0xd5dce3, ssParts);
    addBox(0.397, 0.032, 0.044, 0, 0.864, -0.70, 0xd5dce3, ssParts);
    addBox(0.036, 0.032, 0.68, -0.18, 0.864, -0.358, 0xd5dce3, ssParts);
    addBox(0.036, 0.032, 0.68, 0.18, 0.864, -0.358, 0xd5dce3, ssParts);
    addBox(0.324, 0.21, 0.022, 0, 0.74, -0.042, 0x8d99a6, ssParts);
    addBox(0.324, 0.21, 0.022, 0, 0.74, -0.66, 0x8d99a6, ssParts);
    addBox(0.324, 0.02, 0.62, 0, 0.64, -0.35, 0x73808e, ssParts);
    addBox(0.36, 0.018, 0.02, 0, 1.03, -0.74, 0xdbe2e8, ssParts);
    for (const bx of [-0.085, 0.085]) {
      addBox(0.145, 0.135, 0.29, bx, 0.90, -0.46, 0x94a3b8, ssParts);
      addBox(0.026, 0.026, 0.20, bx, 0.99, -0.22, 0x1d4ed8, darkParts);
    }

    addCyl(0.020, 0.020, 0.16, -0.09, 0.30, -0.08, 0x7c8794, ssParts, Math.PI / 2);

    const ssGeo = mergeVertexColoredParts(ssParts);
    const darkGeo = mergeVertexColoredParts(darkParts);

    const flueParts: VertexColoredPart[] = [];
    const fg = new THREE.BoxGeometry(0.36, 0.308, 0.145);
    fg.translate(0, 1.018, -0.80);
    temp.push(fg);
    flueParts.push({ geo: fg, color: 0xb0bac5 });
    const flueDeflector = new THREE.BoxGeometry(0.365, 0.022, 0.175);
    flueDeflector.translate(0, 1.168, -0.79);
    temp.push(flueDeflector);
    flueParts.push({ geo: flueDeflector, color: 0x94a3b8 });
    const flueGeo = mergeVertexColoredParts(flueParts);

    const tubeParts: VertexColoredPart[] = [];
    for (let i = 0; i < 4; i++) {
      const tx = -0.112 + i * 0.075;
      const tg = new THREE.CylinderGeometry(0.024, 0.024, 0.54, 10);
      tg.rotateX(Math.PI / 2);
      tg.translate(tx, 0.725, -0.35);
      temp.push(tg);
      tubeParts.push({ geo: tg, color: 0x6b7280 });
    }
    const tubeGeo = mergeVertexColoredParts(tubeParts);

    temp.forEach((g) => g.dispose());

    this.cabinetMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.28,
      metalness: 0.84,
      envMapIntensity: 0.95
    });
    const darkMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.78,
      metalness: 0.08,
      envMapIntensity: 0.45
    });
    this.flueMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.34,
      metalness: 0.78,
      envMapIntensity: 0.85
    });
    this.heatTubesMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.42,
      metalness: 0.72,
      emissive: new THREE.Color(0x000000),
      emissiveIntensity: 0,
      envMapIntensity: 0.75
    });

    const ssMesh = new THREE.Mesh(ssGeo, this.cabinetMat);
    ssMesh.castShadow = true;
    ssMesh.receiveShadow = true;
    const darkMesh = new THREE.Mesh(darkGeo, darkMat);
    darkMesh.castShadow = true;
    const flueMesh = new THREE.Mesh(flueGeo, this.flueMat);
    flueMesh.castShadow = true;
    this.heatTubesMesh = new THREE.Mesh(tubeGeo, this.heatTubesMat);

    this.proceduralShellGroup.add(ssMesh, darkMesh, flueMesh, this.heatTubesMesh);
    this.occluderMeshes.push(ssMesh);
    this.geometries.push(ssGeo, darkGeo, flueGeo, tubeGeo);
    this.materials.push(this.cabinetMat, darkMat, this.flueMat, this.heatTubesMat);

    const badgeTex = createFryerBadgeTexture();
    this.textures.push(badgeTex);
    const badgeGeo = new THREE.PlaneGeometry(0.28, 0.105);
    const badgeMat = new THREE.MeshStandardMaterial({ map: badgeTex, roughness: 0.42, metalness: 0.12 });
    const badge = new THREE.Mesh(badgeGeo, badgeMat);
    badge.position.set(0, 0.77, 0.002);
    this.proceduralShellGroup.add(badge);
    this.geometries.push(badgeGeo);
    this.materials.push(badgeMat);

    const oilGeo = new THREE.PlaneGeometry(0.32, 0.61, 8, 10);
    oilGeo.rotateX(-Math.PI / 2);
    this.oilMat = new THREE.MeshStandardMaterial({
      color: 0xd99626,
      roughness: 0.16,
      metalness: 0.06,
      emissive: new THREE.Color(0x000000),
      emissiveIntensity: 0,
      transparent: true,
      opacity: 0.94
    });
    this.oilSurfaceMesh = new THREE.Mesh(oilGeo, this.oilMat);
    this.oilSurfaceMesh.name = PITCO_ANIMATED_NODES.OIL_SURFACE;
    this.oilSurfaceMesh.position.set(0, 0.79, -0.35);
    this.oilSurfaceMesh.userData = {
      kind: 'fryer_vat',
      label: 'Fry Vat Oil Surface (Check bubbling / smoke / FLIR temp)'
    };
    this.proceduralShellGroup.add(this.oilSurfaceMesh);
    this.geometries.push(oilGeo);
    this.materials.push(this.oilMat);

    this.doorPivot.name = PITCO_ANIMATED_NODES.FRYER_DOOR;
    this.doorPivot.position.set(-0.192, 0.46, -0.004);
    const doorGeo = new THREE.BoxGeometry(0.384, 0.43, 0.018);
    doorGeo.translate(0.192, 0, 0.002);
    const doorMat = new THREE.MeshStandardMaterial({
      color: 0xc5ced7,
      roughness: 0.28,
      metalness: 0.85,
      envMapIntensity: 0.95
    });
    const doorMesh = new THREE.Mesh(doorGeo, doorMat);
    doorMesh.castShadow = true;
    doorMesh.receiveShadow = true;
    doorMesh.userData = {
      kind: 'fryer_door',
      label: 'Pitco SG14 Front Control Door (Click to open / close)'
    };
    const handleGeo = new THREE.BoxGeometry(0.018, 0.095, 0.028);
    const handleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.15 });
    const handleMesh = new THREE.Mesh(handleGeo, handleMat);
    handleMesh.position.set(0.34, 0.08, 0.018);
    handleMesh.userData = doorMesh.userData;

    this.doorPivot.add(doorMesh, handleMesh);
    this.proceduralShellGroup.add(this.doorPivot);
    this.interactiveMeshes.push(doorMesh, handleMesh);
    this.occluderMeshes.push(doorMesh);
    this.geometries.push(doorGeo, handleGeo);
    this.materials.push(doorMat, handleMat);
  }

  private buildProceduralPartsAndControls(): void {
    const vGeo = new THREE.BoxGeometry(0.118, 0.098, 0.068);
    this.valveBodyMat = new THREE.MeshStandardMaterial({
      color: 0x8f99a6,
      roughness: 0.36,
      metalness: 0.80
    });
    const valveBody = new THREE.Mesh(vGeo, this.valveBodyMat);
    valveBody.position.set(-0.015, 0.41, -0.215);
    valveBody.userData = {
      kind: 'part',
      partId: 'GAS_VALVE',
      label: 'Robertshaw 7000MVRLC Millivolt Gas Valve'
    };
    this.proceduralPartsGroup.add(valveBody);
    this.geometries.push(vGeo);
    this.materials.push(this.valveBodyMat);

    const stripGeo = new THREE.BoxGeometry(0.092, 0.026, 0.018);
    const stripMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.72, metalness: 0.06 });
    const strip = new THREE.Mesh(stripGeo, stripMat);
    strip.position.set(-0.015, 0.44, -0.178);
    this.proceduralPartsGroup.add(strip);
    this.geometries.push(stripGeo);
    this.materials.push(stripMat);

    this.gasKnobPivot.name = PITCO_ANIMATED_NODES.GAS_KNOB;
    this.gasKnobPivot.position.set(-0.015, 0.398, -0.172);
    const knobTex = createGasKnobLabelTexture();
    this.textures.push(knobTex);
    const dialPlateGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.008, 16);
    dialPlateGeo.rotateX(Math.PI / 2);
    const dialPlateMat = new THREE.MeshStandardMaterial({ map: knobTex, roughness: 0.5 });
    const dialPlate = new THREE.Mesh(dialPlateGeo, dialPlateMat);
    const barGeo = new THREE.BoxGeometry(0.014, 0.048, 0.020);
    barGeo.translate(0, 0.004, 0.010);
    const barMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.48, metalness: 0.08 });
    const bar = new THREE.Mesh(barGeo, barMat);
    dialPlate.userData = {
      kind: 'gas_knob',
      label: 'Gas Valve Knob (Click: OFF → PILOT → ON • Right/Shift-click: Hold Pilot Ignite)'
    };
    bar.userData = dialPlate.userData;
    this.gasKnobPivot.add(dialPlate, bar);
    this.proceduralPartsGroup.add(this.gasKnobPivot);
    this.interactiveMeshes.push(dialPlate, bar);
    this.geometries.push(dialPlateGeo, barGeo);
    this.materials.push(dialPlateMat, barMat);

    const ignGeo = new THREE.CylinderGeometry(0.012, 0.014, 0.018, 10);
    ignGeo.rotateX(Math.PI / 2);
    const ignMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.42 });
    const ignBtn = new THREE.Mesh(ignGeo, ignMat);
    ignBtn.position.set(-0.095, 0.398, -0.172);
    ignBtn.userData = {
      kind: 'pilot_ignite',
      label: 'Pilot Igniter / Hold Gas Knob (Click to light & heat thermopile)'
    };
    this.proceduralPartsGroup.add(ignBtn);
    this.interactiveMeshes.push(ignBtn);
    this.geometries.push(ignGeo);
    this.materials.push(ignMat);

    const tstatBodyGeo = new THREE.BoxGeometry(0.068, 0.056, 0.044);
    const tstatBodyMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65 });
    const tstatBody = new THREE.Mesh(tstatBodyGeo, tstatBodyMat);
    tstatBody.position.set(-0.070, 0.565, -0.185);
    this.proceduralPartsGroup.add(tstatBody);

    this.tstatDialPivot.name = PITCO_ANIMATED_NODES.TSTAT_DIAL;
    this.tstatDialPivot.position.set(-0.070, 0.565, -0.158);
    const tdGeo = new THREE.CylinderGeometry(0.025, 0.027, 0.020, 16);
    tdGeo.rotateX(Math.PI / 2);
    const tdMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45 });
    const tdMesh = new THREE.Mesh(tdGeo, tdMat);
    const tdPtrGeo = new THREE.BoxGeometry(0.005, 0.022, 0.006);
    tdPtrGeo.translate(0, 0.011, 0.011);
    const tdPtrMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
    const tdPtr = new THREE.Mesh(tdPtrGeo, tdPtrMat);
    tdMesh.userData = {
      kind: 'tstat_dial',
      label: 'Operating Thermostat Dial (Click: +25°F / Right-click: −25°F)'
    };
    tdPtr.userData = tdMesh.userData;
    this.tstatDialPivot.add(tdMesh, tdPtr);
    this.proceduralPartsGroup.add(this.tstatDialPivot);
    this.interactiveMeshes.push(tdMesh, tdPtr);
    this.geometries.push(tstatBodyGeo, tdGeo, tdPtrGeo);
    this.materials.push(tstatBodyMat, tdMat, tdPtrMat);

    const hlGeo = new THREE.BoxGeometry(0.062, 0.056, 0.044);
    this.hiLimitBodyMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6 });
    const hlBody = new THREE.Mesh(hlGeo, this.hiLimitBodyMat);
    hlBody.position.set(0.070, 0.565, -0.185);
    this.proceduralPartsGroup.add(hlBody);

    const hlBtnGeo = new THREE.CylinderGeometry(0.013, 0.013, 0.022, 12);
    hlBtnGeo.rotateX(Math.PI / 2);
    const hlBtnMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.42 });
    this.hiLimitBtnMesh = new THREE.Mesh(hlBtnGeo, hlBtnMat);
    this.hiLimitBtnMesh.name = PITCO_ANIMATED_NODES.HI_LIMIT_RESET_BTN;
    this.hiLimitBtnMesh.position.set(0.070, 0.565, -0.156);
    this.hiLimitBtnMesh.userData = {
      kind: 'hi_limit_reset',
      label: '450°F Manual-Reset Hi-Limit Button (Press after cooling < 405°F)'
    };
    this.proceduralPartsGroup.add(this.hiLimitBtnMesh);
    this.interactiveMeshes.push(this.hiLimitBtnMesh);
    this.geometries.push(hlGeo, hlBtnGeo);
    this.materials.push(this.hiLimitBodyMat, hlBtnMat);

    this.drainHandlePivot.name = PITCO_ANIMATED_NODES.DRAIN_HANDLE;
    this.drainHandlePivot.position.set(-0.09, 0.30, -0.05);
    const dhGeo = new THREE.BoxGeometry(0.115, 0.022, 0.018);
    dhGeo.translate(0.048, 0, 0.014);
    const dhMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.48 });
    const dhMesh = new THREE.Mesh(dhGeo, dhMat);
    dhMesh.userData = {
      kind: 'drain_handle',
      label: '1-1/4" Drain Valve Handle (Click to open / close)'
    };
    this.drainHandlePivot.add(dhMesh);
    this.proceduralPartsGroup.add(this.drainHandlePivot);
    this.interactiveMeshes.push(dhMesh);
    this.geometries.push(dhGeo);
    this.materials.push(dhMat);

    const dsGeo = new THREE.BoxGeometry(0.036, 0.036, 0.032);
    const dsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
    const dsMesh = new THREE.Mesh(dsGeo, dsMat);
    dsMesh.position.set(0.11, 0.355, -0.175);
    this.proceduralPartsGroup.add(dsMesh);
    this.geometries.push(dsGeo);
    this.materials.push(dsMat);

    const tpGeo = new THREE.CylinderGeometry(0.0055, 0.0055, 0.072, 8);
    const tpMat = new THREE.MeshStandardMaterial({ color: 0xc8a24a, roughness: 0.32, metalness: 0.88 });
    const tpMesh = new THREE.Mesh(tpGeo, tpMat);
    tpMesh.position.set(0.038, 0.33, -0.27);
    this.proceduralPartsGroup.add(tpMesh);
    this.geometries.push(tpGeo);
    this.materials.push(tpMat);
  }

  private buildGasValveUnionAndSoapBubbles(): void {
    // Forged brass 3/4" hex inlet union right on the Robertshaw gas valve supply side
    const uGeo = new THREE.CylinderGeometry(0.019, 0.019, 0.030, 6);
    uGeo.rotateZ(Math.PI / 2);
    this.gasValveUnionMat = new THREE.MeshStandardMaterial({
      color: 0xd9a441,
      roughness: 0.28,
      metalness: 0.86,
      emissive: new THREE.Color(0x000000),
      emissiveIntensity: 0
    });
    this.gasValveUnionMesh = new THREE.Mesh(uGeo, this.gasValveUnionMat);
    this.gasValveUnionMesh.name = 'PITCO_GAS_VALVE_UNION';
    this.gasValveUnionMesh.position.set(-0.088, 0.410, -0.215);
    this.gasValveUnionMesh.userData = {
      kind: 'gas_valve_union',
      label: 'Gas Valve Union (Soap-Check NFPA 54)'
    };
    this.fxGroup.add(this.gasValveUnionMesh);
    this.interactiveMeshes.push(this.gasValveUnionMesh);
    this.geometries.push(uGeo);
    this.materials.push(this.gasValveUnionMat);

    // Instanced soap-bubble ring (+1 DC ONLY while gasLeakSoapChecked || gasLeakSoapBubbles, 0 DC idle)
    const bGeo = new THREE.SphereGeometry(0.0085, 8, 6);
    const bMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: new THREE.Color(0x38bdf8),
      emissiveIntensity: 0.42,
      roughness: 0.08,
      metalness: 0.05,
      transparent: true,
      opacity: 0.88,
      depthWrite: false
    });
    this.soapBubbleInst = new THREE.InstancedMesh(bGeo, bMat, SOAP_BUBBLE_COUNT);
    this.soapBubbleInst.name = 'PITCO_SOAP_BUBBLES_INST';
    this.soapBubbleInst.visible = false;
    this.soapBubbleInst.frustumCulled = false;
    this.soapBubbleInst.renderOrder = 5;
    for (let i = 0; i < SOAP_BUBBLE_COUNT; i++) {
      this.soapBubbleSeeds.push({
        angle: (i / SOAP_BUBBLE_COUNT) * Math.PI * 2,
        r: 0.017 + (i % 3) * 0.004,
        oy: ((i % 4) - 1.5) * 0.007,
        phase: i * 0.71,
        baseScale: 0.75 + (i % 3) * 0.32
      });
      this._dummy.position.set(0, 0, 0);
      this._dummy.scale.setScalar(0.0001);
      this._dummy.updateMatrix();
      this.soapBubbleInst.setMatrixAt(i, this._dummy.matrix);
    }
    this.soapBubbleInst.instanceMatrix.needsUpdate = true;
    this.fxGroup.add(this.soapBubbleInst);
    this.geometries.push(bGeo);
    this.materials.push(bMat);
  }

  private buildTerminalAnchorsAndPins(): void {
    const pinDefs: Array<{ nodeId: string; socketName: string; pos: [number, number, number]; label: string }> = [
      { nodeId: 'TP', socketName: PITCO_SOCKETS.terminals.TP, pos: [-0.045, 0.44, -0.165], label: 'Gas Valve TP (Thermopile +)' },
      { nodeId: 'TH_TP', socketName: PITCO_SOCKETS.terminals.TH_TP, pos: [-0.015, 0.44, -0.165], label: 'Gas Valve TH-TP (Common −)' },
      { nodeId: 'TH', socketName: PITCO_SOCKETS.terminals.TH, pos: [0.015, 0.44, -0.165], label: 'Gas Valve TH (Main Valve Coil)' },
      { nodeId: 'HL_1', socketName: PITCO_SOCKETS.terminals.HL_1, pos: [0.055, 0.585, -0.16], label: 'Hi-Limit HL1 (From TP)' },
      { nodeId: 'HL_2', socketName: PITCO_SOCKETS.terminals.HL_2, pos: [0.085, 0.585, -0.16], label: 'Hi-Limit HL2 (To Drain Sw)' },
      { nodeId: 'TSTAT_1', socketName: PITCO_SOCKETS.terminals.TSTAT_1, pos: [-0.085, 0.585, -0.16], label: 'Tstat 1 (From Drain Sw)' },
      { nodeId: 'TSTAT_2', socketName: PITCO_SOCKETS.terminals.TSTAT_2, pos: [-0.055, 0.585, -0.16], label: 'Tstat 2 (To Gas Valve TH)' },
      { nodeId: 'DRAIN_1', socketName: PITCO_SOCKETS.terminals.DRAIN_1, pos: [0.11, 0.365, -0.158], label: 'Drain Sw 1 (From HL2)' },
      { nodeId: 'DRAIN_2', socketName: PITCO_SOCKETS.terminals.DRAIN_2, pos: [0.11, 0.345, -0.158], label: 'Drain Sw 2 (To Tstat 1)' }
    ];

    const pinGeo = new THREE.BoxGeometry(0.013, 0.013, 0.013);
    const pinMat = new THREE.MeshStandardMaterial({ color: 0xe5b94c, roughness: 0.28, metalness: 0.90 });
    this.geometries.push(pinGeo);
    this.materials.push(pinMat);

    this.terminalInst = new THREE.InstancedMesh(pinGeo, pinMat, pinDefs.length);
    this.terminalInst.name = 'PitcoTerminals_Inst';
    const instMeta: Array<Record<string, unknown>> = [];
    this.terminalPinMeta = [];
    this.terminalMatrices.clear();

    pinDefs.forEach((def, idx) => {
      const anchor = new THREE.Object3D();
      anchor.position.set(def.pos[0], def.pos[1], def.pos[2]);
      anchor.name = def.socketName;
      this.root.add(anchor);
      this.terminalAnchors.set(def.nodeId, anchor);
      this.socketAnchors.set(def.socketName, anchor);

      this._pinDummy.position.set(def.pos[0], def.pos[1], def.pos[2]);
      this._pinDummy.rotation.set(0, 0, 0);
      this._pinDummy.scale.set(1, 1, 1);
      this._pinDummy.updateMatrix();
      this.terminalInst.setMatrixAt(idx, this._pinDummy.matrix);
      this.terminalMatrices.set(def.nodeId, this._pinDummy.matrix.clone());

      this.terminalPinMeta.push({ nodeId: def.nodeId, socketName: def.socketName, label: def.label });
      instMeta.push({
        kind: 'terminal',
        nodeId: def.nodeId,
        socketName: def.socketName,
        label: def.label
      });
    });

    this.terminalInst.instanceMatrix.needsUpdate = true;
    this.terminalInst.userData = { instanceMeta: instMeta };
    this.root.add(this.terminalInst);
    this.interactiveMeshes.push(this.terminalInst);
  }

  private buildVerletWires(): void {
    const outward = new THREE.Vector3(0, -0.25, 0.96).normalize();
    for (const spec of PITCO_WIRE_SPECS) {
      const pts = spec.waypoints.map(([x, y, z]) => new THREE.Vector3(x, y, z));
      const cable = new VerletCable(spec.id, pts, spec.color, 0.0028, {
        outwardDir: outward,
        colliders: this.wireCollidersScratch,
        strongUprightDroop: true
      });
      const label = `${spec.id} Millivolt Lead (Drag to connect/tuck or click to pull)`;
      cable.mesh.userData = { kind: 'wire', wireId: spec.id, label };
      cable.spadeTipMesh.userData = { kind: 'wire', wireId: spec.id, label: `${spec.id} Spade Tip (Drag onto glowing terminal)` };
      this.wires.set(spec.id, cable);
      this.cablesGroup.add(cable.group);
      this.interactiveMeshes.push(cable.mesh, cable.spadeTipMesh);
    }
  }

  private buildFlamesAndSmokeFx(): void {
    const pGeo = new THREE.ConeGeometry(0.011, 0.036, 8);
    pGeo.rotateZ(Math.PI * 0.22);
    this.pilotFlameMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.92
    });
    this.pilotFlameMesh = new THREE.Mesh(pGeo, this.pilotFlameMat);
    this.pilotFlameMesh.position.set(0.022, 0.355, -0.27);
    this.fxGroup.add(this.pilotFlameMesh);

    const flameParts: VertexColoredPart[] = [];
    const temp: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 4; i++) {
      const fx = -0.112 + i * 0.075;
      const g = new THREE.BoxGeometry(0.034, 0.024, 0.36);
      g.translate(fx, 0.695, -0.34);
      temp.push(g);
      flameParts.push({ geo: g, color: 0xffffff });
    }
    const mbGeo = mergeVertexColoredParts(flameParts);
    temp.forEach((g) => g.dispose());
    this.mainBurnerFlameMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.85
    });
    this.mainBurnerFlameMesh = new THREE.Mesh(mbGeo, this.mainBurnerFlameMat);
    this.mainBurnerFlameMesh.visible = false;
    this.fxGroup.add(this.mainBurnerFlameMesh);

    const sGeo = new THREE.SphereGeometry(0.055, 7, 6);
    const sMat = new THREE.MeshStandardMaterial({
      color: 0xdbe2e8,
      transparent: true,
      opacity: 0.42,
      roughness: 1.0,
      depthWrite: false
    });
    this.smokeInst = new THREE.InstancedMesh(sGeo, sMat, 12);
    this.smokeInst.visible = false;
    for (let i = 0; i < 12; i++) {
      this.smokeSeeds.push({
        ox: ((i % 4) - 1.5) * 0.065,
        oz: -0.20 - (Math.floor(i / 4) * 0.14),
        phase: i / 12,
        speed: 0.32 + (i % 3) * 0.08
      });
    }
    this.fxGroup.add(this.smokeInst);

    this.geometries.push(pGeo, mbGeo, sGeo);
    this.materials.push(this.pilotFlameMat, this.mainBurnerFlameMat, sMat);
  }

  public async loadGlbAssets(registry: ModelRegistry): Promise<THREE.Object3D[]> {
    const added: THREE.Object3D[] = [];
    const [shellAsset, partsAsset] = await Promise.all([
      registry.getSharedGlb('pitco_sg14_shell', {
        socketAnchors: this.socketAnchors,
        terminalAnchors: this.terminalAnchors,
        requiredSockets: Object.values(PITCO_SOCKETS.parts)
      }),
      registry.getSharedGlb('pitco_sg14_parts', {
        socketAnchors: this.socketAnchors,
        terminalAnchors: this.terminalAnchors,
        requiredSockets: Object.values(PITCO_SOCKETS.terminals)
      })
    ]);

    if (shellAsset) {
      this.glbAssets.push(shellAsset);
      const glbDoor = shellAsset.scene.getObjectByName(PITCO_ANIMATED_NODES.FRYER_DOOR);
      const glbOil = shellAsset.scene.getObjectByName(PITCO_ANIMATED_NODES.OIL_SURFACE);
      const glbDrain = shellAsset.scene.getObjectByName(PITCO_ANIMATED_NODES.DRAIN_HANDLE);
      collapseGlbNodeToTwoBucketMeshes(shellAsset.scene, {
        excludeSubtrees: [glbDoor, glbOil, glbDrain],
        namePrefix: 'PitcoShell',
        metalRoughness: 0.28,
        metalMetalness: 0.85,
        envMapIntensity: this.envMapIntensity
      });
      if (glbDoor) {
        const oldDoorPivot = this.doorPivot;
        this.interactiveMeshes.splice(
          0,
          this.interactiveMeshes.length,
          ...this.interactiveMeshes.filter((o) => o.parent !== oldDoorPivot)
        );
        this.occluderMeshes.splice(
          0,
          this.occluderMeshes.length,
          ...this.occluderMeshes.filter((o) => o.parent !== oldDoorPivot)
        );
        this.doorPivot = new THREE.Group();
        this.doorPivot.position.set(-0.192, 0.475, -0.004);
        glbDoor.position.sub(this.doorPivot.position);
        const res = collapseGlbNodeToTwoBucketMeshes(glbDoor, {
          namePrefix: 'FryerDoor',
          metalRoughness: 0.28,
          metalMetalness: 0.85,
          envMapIntensity: this.envMapIntensity
        });
        for (const m of res.meshes) {
          m.geometry.computeBoundingBox();
          m.geometry.computeBoundingSphere();
          m.userData = { kind: 'fryer_door', label: 'Pitco SG14 Front Control Door (Click to open / close)' };
          this.interactiveMeshes.push(m);
          this.occluderMeshes.push(m);
          added.push(m);
        }
        this.doorPivot.add(glbDoor);
        shellAsset.scene.add(this.doorPivot);
      }
      if (glbDrain) {
        this.drainHandlePivot = new THREE.Group();
        this.drainHandlePivot.position.set(0, 0.372, -0.145);
        glbDrain.position.sub(this.drainHandlePivot.position);
        const res = collapseGlbNodeToTwoBucketMeshes(glbDrain, {
          namePrefix: 'DrainHandle',
          envMapIntensity: this.envMapIntensity
        });
        for (const m of res.meshes) {
          m.userData = { kind: 'drain_handle', label: '1-1/4" Drain Valve Handle (Click to open / close)' };
          this.interactiveMeshes.push(m);
          added.push(m);
        }
        this.drainHandlePivot.add(glbDrain);
        shellAsset.scene.add(this.drainHandlePivot);
      }
      if (glbOil instanceof THREE.Mesh) {
        this.oilSurfaceMesh = glbOil;
        this.oilSurfaceMesh.material = this.oilMat;
        this.oilSurfaceMesh.userData = {
          kind: 'fryer_vat',
          label: 'Fry Vat Oil Surface (Check bubbling / smoke / FLIR temp)'
        };
      }
      this.proceduralShellGroup.visible = false;
      this.glbShellGroup.add(shellAsset.scene);
    }

    if (partsAsset) {
      this.glbPartsLoaded = true;
      this.rebuildWireColliders();
      this.glbAssets.push(partsAsset);
      const glbKnob = partsAsset.scene.getObjectByName(PITCO_ANIMATED_NODES.GAS_KNOB);
      const glbTstat = partsAsset.scene.getObjectByName(PITCO_ANIMATED_NODES.TSTAT_DIAL);
      const glbHlBtn = partsAsset.scene.getObjectByName(PITCO_ANIMATED_NODES.HI_LIMIT_RESET_BTN);
      collapseGlbNodeToTwoBucketMeshes(partsAsset.scene, {
        excludeSubtrees: [glbKnob, glbTstat, glbHlBtn],
        namePrefix: 'PitcoParts',
        envMapIntensity: this.envMapIntensity
      });
      if (glbKnob) {
        this.gasKnobPivot = new THREE.Group();
        this.gasKnobPivot.position.set(-0.068, 0.474, -0.087);
        glbKnob.position.sub(this.gasKnobPivot.position);
        const res = collapseGlbNodeToTwoBucketMeshes(glbKnob, {
          namePrefix: 'GasKnob',
          envMapIntensity: this.envMapIntensity
        });
        for (const m of res.meshes) {
          m.userData = { kind: 'gas_knob', label: 'Gas Valve Knob (OFF → PILOT → ON)' };
          this.interactiveMeshes.push(m);
          added.push(m);
        }
        this.gasKnobPivot.add(glbKnob);
        partsAsset.scene.add(this.gasKnobPivot);
      }
      if (glbTstat) {
        this.tstatDialPivot = new THREE.Group();
        this.tstatDialPivot.position.set(0.080, 0.620, -0.088);
        glbTstat.position.sub(this.tstatDialPivot.position);
        const res = collapseGlbNodeToTwoBucketMeshes(glbTstat, {
          namePrefix: 'TstatDial',
          envMapIntensity: this.envMapIntensity
        });
        for (const m of res.meshes) {
          m.userData = { kind: 'tstat_dial', label: 'Operating Thermostat Dial (Click ±25°F)' };
          this.interactiveMeshes.push(m);
          added.push(m);
        }
        this.tstatDialPivot.add(glbTstat);
        partsAsset.scene.add(this.tstatDialPivot);
      }
      if (glbHlBtn instanceof THREE.Mesh) {
        this.hiLimitBtnMesh = glbHlBtn;
        this.hiLimitBaseZ = glbHlBtn.position.z;
        glbHlBtn.userData = { kind: 'hi_limit_reset', label: '450°F Manual-Reset Hi-Limit Button' };
        this.interactiveMeshes.push(glbHlBtn);
        added.push(glbHlBtn);
      }

      // Snap the tactile brass gas valve union target flush to the exposed front-left Robertshaw valve inlet
      this.gasValveUnionMesh.position.set(-0.098, 0.440, -0.114);

      // Reposition InstancedMesh terminal pins & anchors onto exact GLB SOCK_TERM_* empties
      partsAsset.scene.updateMatrixWorld(true);
      const tmpWp = new THREE.Vector3();
      this.terminalMatrices.clear();
      this.terminalPinMeta.forEach((meta, idx) => {
        const glbSock = partsAsset.scene.getObjectByName(meta.socketName);
        if (glbSock) {
          glbSock.getWorldPosition(tmpWp);
          this.root.worldToLocal(tmpWp);
          const anchor = this.terminalAnchors.get(meta.nodeId);
          if (anchor) anchor.position.copy(tmpWp);
          this._pinDummy.position.copy(tmpWp);
          this._pinDummy.rotation.set(0, 0, 0);
          this._pinDummy.scale.set(1, 1, 1);
          this._pinDummy.updateMatrix();
          this.terminalInst.setMatrixAt(idx, this._pinDummy.matrix);
          this.terminalMatrices.set(meta.nodeId, this._pinDummy.matrix.clone());
        } else {
          const anchor = this.terminalAnchors.get(meta.nodeId);
          if (anchor) {
            this._pinDummy.position.copy(anchor.position);
            this._pinDummy.rotation.set(0, 0, 0);
            this._pinDummy.scale.set(1, 1, 1);
            this._pinDummy.updateMatrix();
            this.terminalMatrices.set(meta.nodeId, this._pinDummy.matrix.clone());
          }
        }
      });
      this.terminalInst.instanceMatrix.needsUpdate = true;
      this.terminalInst.computeBoundingSphere();

      const tpSockPos = new THREE.Vector3(0, 0.41, -0.30);
      const glbTpPart =
        partsAsset.scene.getObjectByName(PITCO_SOCKETS.parts.THERMOPILE) ??
        this.glbShellGroup.getObjectByName(PITCO_SOCKETS.parts.THERMOPILE);
      if (glbTpPart) {
        glbTpPart.getWorldPosition(tmpWp);
        this.root.worldToLocal(tmpWp);
        tpSockPos.copy(tmpWp);
      }
      const getTermPos = (nodeId: string): THREE.Vector3 | null =>
        this.terminalAnchors.get(nodeId)?.position.clone() ?? null;
      const pTP = getTermPos('TP');
      const pTHTP = getTermPos('TH_TP');
      const pTH = getTermPos('TH');
      const pHL1 = getTermPos('HL_1');
      const pHL2 = getTermPos('HL_2');
      const pTS1 = getTermPos('TSTAT_1');
      const pTS2 = getTermPos('TSTAT_2');
      const pDR1 = getTermPos('DRAIN_1');
      const pDR2 = getTermPos('DRAIN_2');

      const glbRoutes: Record<PitcoWireId, THREE.Vector3[] | null> = {
        W_TP_VALVE_POS: pTP
          ? [tpSockPos.clone(), new THREE.Vector3(-0.128, 0.398, -0.235), new THREE.Vector3(-0.128, 0.414, -0.088), pTP]
          : null,
        W_TP_VALVE_NEG: pTHTP
          ? [tpSockPos.clone(), new THREE.Vector3(-0.120, 0.386, -0.235), new THREE.Vector3(-0.118, 0.384, -0.086), new THREE.Vector3(-0.068, 0.390, -0.076), pTHTP]
          : null,
        W_TP_HL1: pTP && pHL1
          ? [pTP, new THREE.Vector3(-0.130, 0.456, -0.084), new THREE.Vector3(-0.136, 0.532, -0.098), new THREE.Vector3(-0.126, 0.576, -0.106), pHL1]
          : null,
        W_HL2_DRAIN1: pHL2 && pDR1
          ? [
              pHL2,
              new THREE.Vector3(-0.066, 0.556, -0.112),
              new THREE.Vector3(0.000, 0.558, -0.116),
              new THREE.Vector3(0.136, 0.554, -0.120),
              new THREE.Vector3(0.150, 0.514, -0.124),
              new THREE.Vector3(0.150, 0.360, -0.138),
              pDR1
            ]
          : null,
        W_DRAIN2_TSTAT1: pDR2 && pTS1
          ? [
              pDR2,
              new THREE.Vector3(0.132, 0.356, -0.124),
              new THREE.Vector3(0.134, 0.512, -0.112),
              new THREE.Vector3(0.095, 0.532, -0.108),
              new THREE.Vector3(0.065, 0.542, -0.106),
              pTS1
            ]
          : null,
        W_TSTAT2_TH: pTS2 && pTH
          ? [
              pTS2,
              new THREE.Vector3(0.112, 0.542, -0.096),
              new THREE.Vector3(0.112, 0.438, -0.084),
              new THREE.Vector3(0.024, 0.432, -0.078),
              pTH
            ]
          : null
      };

      for (const spec of PITCO_WIRE_SPECS) {
        const cable = this.wires.get(spec.id);
        if (!cable) continue;
        const route = glbRoutes[spec.id];
        if (route) {
          cable.setRouteWaypoints(route);
        } else {
          const startPos =
            spec.id === 'W_TP_VALVE_POS' || spec.id === 'W_TP_VALVE_NEG'
              ? tpSockPos.clone()
              : getTermPos(spec.fromNode);
          const endPos = getTermPos(spec.toNode);
          if (startPos && endPos) {
            cable.setDynamicEndpoints(startPos, endPos, this.wireCollidersScratch);
          }
        }
        cable.resolveConnectedRestPoints(this.wireCollidersScratch);
      }

      const bracketParts: VertexColoredPart[] = [];
      const bTmp: THREE.BufferGeometry[] = [];
      const addB = (w: number, h: number, d: number, x: number, y: number, z: number, col: number) => {
        const g = new THREE.BoxGeometry(w, h, d);
        g.translate(x, y, z);
        bTmp.push(g);
        bracketParts.push({ geo: g, color: col });
      };
      addB(0.006, 0.044, 0.026, 0.032, 0.344, -0.140, 0x94a3b8);
      addB(0.060, 0.005, 0.026, 0.060, 0.324, -0.140, 0x94a3b8);
      addB(0.012, 0.016, 0.012, 0.053, 0.352, -0.140, 0xcbd5e1);
      addB(0.022, 0.004, 0.008, 0.064, 0.359, -0.140, 0xd9a441);
      const bracketGeo = mergeVertexColoredParts(bracketParts);
      bTmp.forEach((g) => g.dispose());
      const bracketMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.36,
        metalness: 0.78,
        envMapIntensity: this.envMapIntensity
      });
      const bracketMesh = new THREE.Mesh(bracketGeo, bracketMat);
      bracketMesh.name = 'DrainSwitchBracket';
      partsAsset.scene.add(bracketMesh);
      this.geometries.push(bracketGeo);
      this.materials.push(bracketMat);

      this.proceduralPartsGroup.visible = false;
      this.glbPartsGroup.add(partsAsset.scene);
    }

    return added;
  }

  public getGlbLoadedCount(): number {
    return this.glbAssets.length;
  }

  /**
   * Restricts raycast hits on the open Pitco front control door strictly to the swung-out
   * left door panel geometry so hovering over the open bay or drain switch never hits the door.
   */
  public isPointOnOpenDoor(worldPoint: THREE.Vector3): boolean {
    return (
      worldPoint.x <= -0.172 &&
      worldPoint.x >= -0.48 &&
      worldPoint.z >= -0.024 &&
      worldPoint.z <= 0.34 &&
      worldPoint.y >= 0.22 &&
      worldPoint.y <= 0.73
    );
  }

  public isWireDetached(wireId: string): boolean {
    return this.wires.get(wireId as PitcoWireId)?.isDetached() ?? false;
  }

  public getWireSpadeWorldPos(wireId: string, out: THREE.Vector3): boolean {
    const cable = this.wires.get(wireId as PitcoWireId);
    if (!cable) return false;
    cable.getSpadeTipWorldPos(out);
    return true;
  }

  public getDetachedWirePositions(): Record<string, Array<[number, number, number]>> {
    const out: Record<string, Array<[number, number, number]>> = {};
    for (const [id, cable] of this.wires) {
      if (cable.isDetached()) {
        out[id] = cable.getWorldPoints();
      }
    }
    return out;
  }

  public nudgeWire(wireId: string, strength = 0.014): void {
    this.wires.get(wireId as PitcoWireId)?.impulse(strength);
  }

  public beginWireDrag(wireId: string, worldPos: THREE.Vector3): void {
    const cable = this.wires.get(wireId as PitcoWireId);
    if (!cable || !cable.isDetached()) return;
    cable.beginDrag(worldPos, this.wireCollidersScratch);
  }

  public updateWireDrag(
    wireId: string,
    worldPos: THREE.Vector3,
    prevWorldPos: THREE.Vector3,
    snap?: SimSnapshot | null
  ): { snapNodeId: string | null; snapLabel: string | null } {
    const cable = this.wires.get(wireId as PitcoWireId);
    if (!cable) return { snapNodeId: null, snapLabel: null };

    if (cable.isDetached()) {
      cable.updateDrag(worldPos, this.wireCollidersScratch);
      const spec = PITCO_WIRE_ENDPOINT_SPECS[wireId as PitcoWireId];
      const ws = snap?.electrical.wires[wireId];
      const anchoredNode =
        ws?.fromNodeId && ws.toNodeId === null
          ? ws.fromNodeId
          : ws?.toNodeId && ws.fromNodeId === null
            ? ws.toNodeId
            : spec?.fromDefault ?? null;

      let bestNode: string | null = null;
      let bestDistSq = 0.044 * 0.044;
      for (const nid of PITCO_CANDIDATE_TERMINALS) {
        if (nid === anchoredNode) continue;
        const anchor = this.terminalAnchors.get(nid);
        if (!anchor) continue;
        anchor.getWorldPosition(this._tmpPos);
        const dx = worldPos.x - this._tmpPos.x;
        const dy = worldPos.y - this._tmpPos.y;
        const dSq = dx * dx + dy * dy;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestNode = nid;
        }
      }
      return {
        snapNodeId: bestNode,
        snapLabel: bestNode ? (PITCO_TERMINAL_LABELS[bestNode] ?? bestNode) : null
      };
    }

    // Connected millivolt lead: gently push/tuck mid-span slack inside the fryer bay
    this._tmpPos.subVectors(worldPos, prevWorldPos);
    this._tmpPos.z = 0;
    cable.nudgeMidSpan(this._tmpPos, this.wireCollidersScratch);
    return { snapNodeId: null, snapLabel: null };
  }

  public endWireDrag(wireId: string, snapped: boolean): void {
    const cable = this.wires.get(wireId as PitcoWireId);
    if (!cable) return;
    if (cable.isDetached()) {
      cable.commitTuck(this.wireCollidersScratch, snapped);
    } else {
      cable.commitMidSpanNudge();
    }
  }

  public getWireDragPlaneZ(): number {
    return this.glbPartsLoaded ? -0.095 : -0.155;
  }

  public resolveOverlayTarget(
    key: string,
    outPos: THREE.Vector3,
    outMat: THREE.Matrix4
  ): { mode: 'overlay'; shape: 'box' | 'cylinder'; scaleBoost: number } | { mode: 'none' } {
    if (key === 'gas_valve_union' && this.gasValveUnionMesh) {
      this.gasValveUnionMesh.getWorldPosition(outPos);
      this._tmpQuat.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
      this._tmpScale.set(0.044, 0.036, 0.044);
      outMat.compose(outPos, this._tmpQuat, this._tmpScale);
      return { mode: 'overlay', shape: 'cylinder', scaleBoost: 1.15 };
    }
    const termMat = this.terminalMatrices.get(key);
    if (termMat) {
      outPos.setFromMatrixPosition(termMat);
      this._tmpQuat.identity();
      this._tmpScale.set(0.014, 0.014, 0.014);
      outMat.compose(outPos, this._tmpQuat, this._tmpScale);
      return { mode: 'overlay', shape: 'box', scaleBoost: 1.45 };
    }
    return { mode: 'none' };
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
    const bay = this.wireBayBounds;
    const valveBox = this.wireCollidersScratch.find((c) => c.id === 'gas_valve_body');
    const tipTmp = new THREE.Vector3();
    let detachedCount = 0;
    let reconnectingCount = 0;
    let doorPokeCount = 0;
    let bayOutOfBoundsCount = 0;
    let capPenetrationCount = 0;
    const wires: Array<{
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
    }> = [];

    for (const [wireId, c] of this.wires) {
      if (c.isDetached()) detachedCount++;
      if (c.isReconnecting()) reconnectingCount++;
      c.getSpadeTipWorldPos(tipTmp);
      const pts = c.getWorldPoints();
      let maxZ = -99;
      let doorPoke = 0;
      let bayOutOfBounds = 0;
      let valvePen = 0;
      let minClear = 99;

      for (const p of pts) {
        if (p[2] > maxZ) maxZ = p[2];
        if (p[2] > bay.maxZ + 0.004) doorPoke++;
        if (
          p[0] < bay.minX - 0.004 || p[0] > bay.maxX + 0.004 ||
          p[1] < bay.minY - 0.004 || p[1] > bay.maxY + 0.004 ||
          p[2] < bay.minZ - 0.004
        ) {
          bayOutOfBounds++;
        }
        if (valveBox && valveBox.kind === 'aabb') {
          if (
            p[0] > valveBox.minX && p[0] < valveBox.maxX &&
            p[1] > valveBox.minY && p[1] < valveBox.maxY &&
            p[2] > valveBox.minZ && p[2] < valveBox.maxZ
          ) {
            valvePen++;
            minClear = 0;
          }
        }
      }

      doorPokeCount += doorPoke;
      bayOutOfBoundsCount += bayOutOfBounds;
      capPenetrationCount += valvePen;

      wires.push({
        wireId,
        status: c.isDetached() ? 'detached' : 'seated',
        meshVisible: this.cablesGroup.visible && c.mesh.visible,
        spadeVisible: c.spadeTipMesh.visible,
        mergedIntoBatch: false,
        spadeTipPos: [
          Number(tipTmp.x.toFixed(4)),
          Number(tipTmp.y.toFixed(4)),
          Number(tipTmp.z.toFixed(4))
        ],
        minCapClearanceM: Number(minClear.toFixed(4)),
        maxZ: Number(maxZ.toFixed(4)),
        maxBackplatePenetrationM: 0,
        doorPoke,
        bayOutOfBounds,
        capPenetration: valvePen,
        whipEscape: 0,
        grommetViolation: 0,
        violations: doorPoke + bayOutOfBounds + valvePen
      });
    }

    return {
      totalWires: this.wires.size,
      detachedCount,
      reconnectingCount,
      doorPokeCount,
      bayOutOfBoundsCount,
      capPenetrationCount,
      whipEscapeCount: 0,
      grommetViolationCount: 0,
      totalViolations: doorPokeCount + bayOutOfBoundsCount + capPenetrationCount,
      wires
    };
  }

  public setHighlightConfig(colorHex: string, brightness: number): void {
    this.highlightColorHex = colorHex;
    this.highlightBrightness = THREE.MathUtils.clamp(Number.isFinite(brightness) ? brightness : 1.0, 0.25, 2.0);
    this.partSwapController.setHighlightConfig(colorHex, this.highlightBrightness);
  }

  public setHighlightTarget(key: string | null): void {
    this.highlightTargetKey = key;
    this.partSwapController.setHighlightTarget(key);
    if (key !== 'gas_valve_union' && this.gasValveUnionMat) {
      this.gasValveUnionMat.emissive.setHex(0x000000);
      this.gasValveUnionMat.emissiveIntensity = 0;
    }
  }

  public getActiveEmissiveGlowInfo(): { matCount: number; emissiveIntensity: number } {
    if (this.highlightTargetKey === 'gas_valve_union' && this.gasValveUnionMat) {
      return { matCount: 1, emissiveIntensity: this.gasValveUnionMat.emissiveIntensity };
    }
    return this.partSwapController.getActiveEmissiveGlowInfo();
  }

  public updateFromSnapshot(
    dt: number,
    elapsedSec: number,
    snap: SimSnapshot,
    opts: { xray: boolean; flir: boolean; colorblind: boolean }
  ): void {
    const f = snap.fryer;
    const doorOpen = Boolean(f?.doorOpen);
    const targetDoor = doorOpen ? -Math.PI * 0.72 : 0;
    this.doorAngle += (targetDoor - this.doorAngle) * Math.min(1, dt * 11);
    this.doorPivot.rotation.y = this.doorAngle;

    const showInterior = doorOpen || opts.xray || this.doorAngle < -0.05;
    const pp = snap.workspace.physicalParts;
    const tstatMounted = pp?.operating_tstat?.mountedState !== 'removed';
    const hiLimitMounted = pp?.hi_limit?.mountedState !== 'removed';
    const gasValveMounted = pp?.gas_valve?.mountedState !== 'removed';
    this.glbPartsGroup.visible = showInterior && this.glbPartsGroup.children.length > 0;
    this.proceduralPartsGroup.visible = showInterior && this.glbPartsGroup.children.length === 0;
    this.tstatDialPivot.visible = showInterior && tstatMounted;
    if (this.hiLimitBtnMesh) this.hiLimitBtnMesh.visible = showInterior && hiLimitMounted;
    this.gasKnobPivot.visible = showInterior && gasValveMounted;
    this.cablesGroup.visible = showInterior;
    this.terminalInst.visible = showInterior;
    this.gasValveUnionMesh.visible = showInterior && gasValveMounted;

    // Physical part-swap staging trays, old-part salvage mat & pulsing emerald Ghost Sockets
    this.partSwapController.syncFromSnapshot(snap, showInterior, dt, elapsedSec);

    // Highlight glow for tactile gas valve union target (e.g., when gasFittingsDisturbed && !gasLeakSoapChecked)
    if (this.highlightTargetKey === 'gas_valve_union' && showInterior) {
      const pulse = (0.45 + Math.sin(elapsedSec * 5.6) * 0.30) * this.highlightBrightness;
      this.gasValveUnionMat.emissive.copy(this._tmpColor.set(this.highlightColorHex));
      this.gasValveUnionMat.emissiveIntensity = pulse;
    } else {
      this.gasValveUnionMat.emissive.setHex(0x000000);
      this.gasValveUnionMat.emissiveIntensity = 0;
    }

    // Animated instanced soap bubbles (+1 DC ONLY while active, 0 DC idle)
    const showSoap = Boolean(f && (f.gasLeakSoapChecked || f.gasLeakSoapBubbles) && showInterior);
    this.soapBubblesActive = showSoap;
    this.soapBubbleInst.visible = showSoap;
    if (showSoap) {
      const ux = this.gasValveUnionMesh.position.x;
      const uy = this.gasValveUnionMesh.position.y;
      const uz = this.gasValveUnionMesh.position.z;
      const isLeaking = Boolean(f?.gasLeakSoapBubbles);
      for (let i = 0; i < this.soapBubbleSeeds.length; i++) {
        const s = this.soapBubbleSeeds[i];
        const wobble = Math.sin(elapsedSec * (isLeaking ? 7.5 : 2.6) + s.phase);
        const swell = isLeaking ? 1.0 + Math.abs(wobble) * 0.85 : 0.85 + wobble * 0.16;
        const r = s.r + (isLeaking ? Math.abs(wobble) * 0.008 : 0);
        this._dummy.position.set(
          ux + s.oy,
          uy + Math.sin(s.angle) * r,
          uz + Math.cos(s.angle) * r
        );
        this._dummy.scale.setScalar(s.baseScale * swell);
        this._dummy.updateMatrix();
        this.soapBubbleInst.setMatrixAt(i, this._dummy.matrix);
      }
      this.soapBubbleInst.instanceMatrix.needsUpdate = true;
    }

    const knobTarget = f?.gasKnob === 'ON' ? -2.0 : f?.gasKnob === 'PILOT' ? 2.0 : 0;
    this.knobAngle += (knobTarget - this.knobAngle) * Math.min(1, dt * 12);
    this.gasKnobPivot.rotation.z = this.knobAngle;

    const dialNorm = ((f?.operatingDialTempF ?? 350) - 200) / 200;
    const tstatTarget = (dialNorm - 0.5) * 3.8;
    this.tstatAngle += (tstatTarget - this.tstatAngle) * Math.min(1, dt * 12);
    this.tstatDialPivot.rotation.z = -this.tstatAngle;

    const drainTarget = f && !f.drainValveClosed ? Math.PI * 0.48 : 0;
    this.drainAngle += (drainTarget - this.drainAngle) * Math.min(1, dt * 12);
    this.drainHandlePivot.rotation.z = this.drainAngle;

    if (this.hiLimitBtnMesh) {
      const popTarget = f?.hiLimitTripped ? 0.011 : 0;
      this.hiLimitPop += (popTarget - this.hiLimitPop) * Math.min(1, dt * 14);
      this.hiLimitBtnMesh.position.z = this.hiLimitBaseZ + this.hiLimitPop;
    }

    const pilotQual = f?.pilotFlameQuality ?? 'off';
    this.pilotFlameMesh.visible = showInterior && pilotQual !== 'off';
    if (showInterior && pilotQual !== 'off') {
      const flicker = 0.88 + Math.sin(elapsedSec * 28) * 0.12 + Math.sin(elapsedSec * 13) * 0.08;
      const isLazy = pilotQual === 'lazy_yellow';
      this.pilotFlameMat.color.setHex(isLazy ? 0xfacc15 : 0x38bdf8);
      this.pilotFlameMesh.scale.set(isLazy ? 0.85 : 1.0, flicker * (isLazy ? 0.72 : 1.08), 1.0);
    }

    const firing = Boolean(f?.mainBurnersFiring);
    this.mainBurnerFlameMesh.visible = showInterior && firing;
    if (firing) {
      const pulse = 0.82 + Math.sin(elapsedSec * 22) * 0.18;
      this.mainBurnerFlameMat.opacity = pulse * 0.88;
      if (!opts.flir) {
        this.heatTubesMat.emissive.setHex(0xea580c);
        this.heatTubesMat.emissiveIntensity = 0.25 + pulse * 0.22;
      }
    } else if (!opts.flir) {
      this.heatTubesMat.emissive.setHex(0x000000);
      this.heatTubesMat.emissiveIntensity = 0;
    }

    const boil = f?.oilBoilingActivity ?? 0;
    const smoke = f?.vatOilSmokeLevel ?? 0;
    if (this.oilSurfaceMesh && !opts.flir) {
      const hotRatio = Math.max(0, Math.min(1, ((f?.oilTempF ?? 75) - 200) / 260));
      this.oilMat.color.setRGB(0.86 - hotRatio * 0.28, 0.62 - hotRatio * 0.30, 0.18 - hotRatio * 0.10);
      this.oilSurfaceMesh.position.y = 0.79 + Math.sin(elapsedSec * (3 + boil * 14)) * (0.001 + boil * 0.005);
    }
    this.smokeInst.visible = smoke > 0.02;
    if (smoke > 0.02) {
      for (let i = 0; i < this.smokeSeeds.length; i++) {
        const s = this.smokeSeeds[i];
        const age = (s.phase + elapsedSec * s.speed) % 1;
        this._dummy.position.set(
          s.ox + Math.sin(elapsedSec * 2.2 + i) * 0.03 * age,
          0.83 + age * 0.85,
          s.oz + Math.cos(elapsedSec * 1.8 + i) * 0.02 * age
        );
        const sc = (0.45 + age * 1.4) * Math.min(1.2, smoke + 0.3);
        this._dummy.scale.setScalar(sc);
        this._dummy.updateMatrix();
        this.smokeInst.setMatrixAt(i, this._dummy.matrix);
      }
      this.smokeInst.instanceMatrix.needsUpdate = true;
    }

    // Wire states, spring jiggle, containment & CVD palette
    const heldId = snap.workspace.heldWireId;
    for (const [id, cable] of this.wires) {
      const ws = snap.electrical.wires[id];
      if (ws) {
        const spec = PITCO_WIRE_ENDPOINT_SPECS[id];
        const side: 'start' | 'end' =
          ws.status === 'detached' && ws.fromNodeId === null && spec.movableEnd !== 'to'
            ? 'start'
            : 'end';
        cable.setState(ws.status, side);
        if (ws.status !== 'detached') {
          const fromPos = ws.fromNodeId ? this.terminalAnchors.get(ws.fromNodeId)?.position ?? null : null;
          const toPos = ws.toNodeId ? this.terminalAnchors.get(ws.toNodeId)?.position ?? null : null;
          const defaultFrom = spec.fromDefault;
          const defaultTo = spec.toDefault;
          if (
            (ws.fromNodeId && ws.fromNodeId !== defaultFrom && fromPos) ||
            (ws.toNodeId && ws.toNodeId !== defaultTo && toPos)
          ) {
            cable.setDynamicEndpoints(fromPos, toPos, this.wireCollidersScratch);
          } else {
            cable.setDynamicEndpoints(null, null, this.wireCollidersScratch);
          }
        }
      }
      if (opts.colorblind !== this.lastColorblind) {
        cable.setColorblindMode(opts.colorblind);
      }
      cable.setHeldHighlight(heldId === id);
      cable.stepSpring(dt);
      cable.step(dt, this.wireCollidersScratch);
    }
    this.lastColorblind = opts.colorblind;

    if (opts.xray !== this.lastXray || opts.flir !== this.lastFlir || opts.flir) {
      this.lastXray = opts.xray;
      this.lastFlir = opts.flir;
      this.cabinetMat.transparent = opts.xray;
      this.cabinetMat.opacity = opts.xray ? 0.22 : 1.0;
      this.cabinetMat.depthWrite = !opts.xray;
      if (opts.flir && f) {
        const st = f.surfaceTemps;
        this.oilMat.color.copy(tempFToIronbow(st.vatOilF, 70, 460));
        this.flueMat.color.copy(tempFToIronbow(st.flueStackF, 90, 920));
        this.heatTubesMat.color.copy(tempFToIronbow(st.heatTubesF, 90, 720));
        this.valveBodyMat.color.copy(tempFToIronbow(st.gasValveBodyF, 75, 220));
        this.hiLimitBodyMat.color.copy(tempFToIronbow(st.hiLimitBulbF, 75, 450));
      } else {
        this.flueMat.color.setHex(0xffffff);
        this.heatTubesMat.color.setHex(0xffffff);
        this.valveBodyMat.color.setHex(0x8f99a6);
        this.hiLimitBodyMat.color.setHex(0x475569);
      }
    }
  }

  public getSoapBubblesActive(): boolean {
    return this.soapBubblesActive;
  }

  public getBeaconWorldPos(key: string, out: THREE.Vector3): boolean {
    if (this.partSwapController.getBeaconWorldPos(key, out)) {
      return true;
    }
    if (key === 'gas_valve_union') {
      this.gasValveUnionMesh.getWorldPosition(out);
      return true;
    }
    if (key === 'bag_ring' || key === 'bag') {
      out.set(-0.58, 0.08, 0.72);
      return true;
    }
    if (key === 'bag_body') {
      out.set(-0.58, 0.22, 0.72);
      return true;
    }
    if (key === 'tablet') {
      out.set(-0.20, 0.09, 0.875);
      return true;
    }
    if (key === 'gas_supply_valve') {
      out.set(0.0, 0.56, -1.01);
      return true;
    }
    if (key === 'drain_handle') {
      this._drainBoxTmp.setFromObject(this.drainHandlePivot);
      if (!this._drainBoxTmp.isEmpty()) {
        this._drainBoxTmp.getCenter(out);
      } else {
        this.drainHandlePivot.getWorldPosition(out);
      }
      return true;
    }
    if (key === 'fryer_door') {
      out.set(0.135, 0.565, 0.025);
      return true;
    }
    if (key === 'gas_knob' || key === 'gas_valve') {
      this.gasKnobPivot.getWorldPosition(out);
      out.z += 0.03;
      return true;
    }
    if (key === 'tstat_dial' || key === 'operating_tstat') {
      this.tstatDialPivot.getWorldPosition(out);
      return true;
    }
    if (key === 'hi_limit_reset') {
      if (this.hiLimitBtnMesh) {
        this.hiLimitBtnMesh.getWorldPosition(out);
      } else {
        out.set(0.070, 0.565, -0.13);
      }
      return true;
    }
    if (this.terminalAnchors.has(key)) {
      this.terminalAnchors.get(key)!.getWorldPosition(out);
      return true;
    }
    return false;
  }

  public applyGraphicsTier(config: ResolvedGraphicsConfig, _microMaps: MicroMapSet): void {
    this.envMapIntensity = config.envMapIntensity;
    for (const m of this.materials) {
      if (m instanceof THREE.MeshStandardMaterial) {
        m.envMapIntensity = config.envMapIntensity;
      }
    }
  }

  public resetWorkspaceVisuals(): void {
    this.doorAngle = 0;
    this.knobAngle = 0;
    this.tstatAngle = 0;
    this.drainAngle = 0;
    this.hiLimitPop = 0;
    this.doorPivot.rotation.y = 0;
    this.gasKnobPivot.rotation.z = 0;
    this.tstatDialPivot.rotation.z = 0;
    this.drainHandlePivot.rotation.z = 0;
    if (this.hiLimitBtnMesh) {
      this.hiLimitBtnMesh.position.z = this.hiLimitBaseZ;
    }
    this.pilotFlameMesh.visible = false;
    this.mainBurnerFlameMesh.visible = false;
    this.smokeInst.visible = false;
    this.soapBubblesActive = false;
    this.soapBubbleInst.visible = false;
    this.gasValveUnionMat.emissive.setHex(0x000000);
    this.gasValveUnionMat.emissiveIntensity = 0;
    this.highlightTargetKey = null;
    this.partSwapController.reset();
    this.wires.forEach((c) => {
      c.setState('seated', 'end', true);
      c.setDynamicEndpoints(null, null, this.wireCollidersScratch);
      c.setHeldHighlight(false);
      c.resetSpring();
    });
    this.lastFlir = false;
    this.lastXray = false;
    this.lastColorblind = false;
  }

  public dispose(protectedTextures?: Set<THREE.Texture>): void {
    this.partSwapController.dispose();
    this.wires.forEach((c) => c.dispose());
    this.wires.clear();
    this.glbAssets.forEach((a) => a.dispose());
    this.glbAssets = [];
    this.textures.forEach((t) => t.dispose());
    this.textures = [];
    disposeObjectSubtree(this.root, { textures: protectedTextures });
    this.geometries = [];
    this.materials = [];
  }
}
