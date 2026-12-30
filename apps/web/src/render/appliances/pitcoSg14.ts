import * as THREE from 'three';
import { SimSnapshot, WireColor } from '@hvac/schema';
import { mergeVertexColoredParts, type VertexColoredPart } from '../meshBatcher.js';
import { VerletCable } from '../verletCable.js';
import { MicroMapSet, ResolvedGraphicsConfig } from '../graphicsPresets.js';
import { collapseGlbNodeToTwoBucketMeshes, type LoadedGlbAsset } from '../gltfLoader.js';
import { PITCO_ANIMATED_NODES, PITCO_SOCKETS, type ModelRegistry } from '../modelRegistry.js';
import { disposeObjectSubtree } from '../disposal.js';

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
  id: string;
  color: WireColor;
  fromNode: string;
  toNode: string;
  waypoints: Array<[number, number, number]>;
}

const PITCO_WIRE_SPECS: readonly PitcoWireSpec[] = [
  {
    id: 'W_TP_VALVE_POS',
    color: 'RD',
    fromNode: 'TP',
    toNode: 'TP',
    waypoints: [[0.035, 0.34, -0.27], [0.005, 0.39, -0.23], [-0.045, 0.44, -0.175]]
  },
  {
    id: 'W_TP_VALVE_NEG',
    color: 'WH',
    fromNode: 'TH_TP',
    toNode: 'TH_TP',
    waypoints: [[0.042, 0.34, -0.27], [0.018, 0.40, -0.22], [-0.015, 0.44, -0.175]]
  },
  {
    id: 'W_TP_HL1',
    color: 'YL',
    fromNode: 'TP',
    toNode: 'HL_1',
    waypoints: [[-0.045, 0.44, -0.175], [-0.075, 0.51, -0.16], [0.055, 0.585, -0.16]]
  },
  {
    id: 'W_HL2_DRAIN1',
    color: 'BL',
    fromNode: 'HL_2',
    toNode: 'DRAIN_1',
    waypoints: [[0.085, 0.585, -0.16], [0.135, 0.50, -0.16], [0.11, 0.365, -0.16]]
  },
  {
    id: 'W_DRAIN2_TSTAT1',
    color: 'OR',
    fromNode: 'DRAIN_2',
    toNode: 'TSTAT_1',
    waypoints: [[0.11, 0.345, -0.16], [0.14, 0.46, -0.155], [-0.085, 0.585, -0.16]]
  },
  {
    id: 'W_TSTAT2_TH',
    color: 'RD',
    fromNode: 'TSTAT_2',
    toNode: 'TH',
    waypoints: [[-0.055, 0.585, -0.16], [-0.025, 0.52, -0.155], [0.015, 0.44, -0.175]]
  }
];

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
 * pilot/burner flames, oil boiling/smoke FX, and FLIR Ironbow thermal mapping.
 */
export class PitcoSg14Rig {
  public readonly root = new THREE.Group();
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
  private readonly _pinDummy = new THREE.Object3D();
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

  private wires = new Map<string, VerletCable>();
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

  constructor() {
    this.root.name = 'PitcoSG14Rig';
    this.buildProceduralShell();
    this.buildProceduralPartsAndControls();
    this.buildTerminalAnchorsAndPins();
    this.buildVerletWires();
    this.buildFlamesAndSmokeFx();

    this.root.add(this.proceduralShellGroup);
    this.root.add(this.proceduralPartsGroup);
    this.root.add(this.glbShellGroup);
    this.root.add(this.glbPartsGroup);
    this.root.add(this.cablesGroup);
    this.root.add(this.fxGroup);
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
    // Left wall, right wall, rear panel, floor pan, upper front header bezel, vat apron
    addBox(0.022, 0.635, 0.876, -0.1875, 0.5465, -0.438, 0xc3ccd6, ssParts);
    addBox(0.022, 0.635, 0.876, 0.1875, 0.5465, -0.438, 0xc3ccd6, ssParts);
    addBox(0.397, 0.635, 0.024, 0, 0.5465, -0.864, 0xa8b3bd, ssParts);
    addBox(0.397, 0.026, 0.876, 0, 0.242, -0.438, 0x9aa6b2, ssParts);
    // Top front lip / control deck bullnose above door
    addBox(0.397, 0.195, 0.024, 0, 0.766, -0.012, 0xd0d7df, ssParts);
    // Upper stainless vat outer rim (4 walls forming deep open fry tank)
    addBox(0.397, 0.032, 0.036, 0, 0.864, -0.018, 0xd5dce3, ssParts);
    addBox(0.397, 0.032, 0.044, 0, 0.864, -0.70, 0xd5dce3, ssParts);
    addBox(0.036, 0.032, 0.68, -0.18, 0.864, -0.358, 0xd5dce3, ssParts);
    addBox(0.036, 0.032, 0.68, 0.18, 0.864, -0.358, 0xd5dce3, ssParts);
    // Inner frypot sloped floor / cold zone walls
    addBox(0.324, 0.21, 0.022, 0, 0.74, -0.042, 0x8d99a6, ssParts);
    addBox(0.324, 0.21, 0.022, 0, 0.74, -0.66, 0x8d99a6, ssParts);
    addBox(0.324, 0.02, 0.62, 0, 0.64, -0.35, 0x73808e, ssParts);
    // Twin wire fry baskets hanging on rear basket hanger bar
    addBox(0.36, 0.018, 0.02, 0, 1.03, -0.74, 0xdbe2e8, ssParts);
    for (const bx of [-0.085, 0.085]) {
      addBox(0.145, 0.135, 0.29, bx, 0.90, -0.46, 0x94a3b8, ssParts);
      // Insulated blue rubber basket handle
      addBox(0.026, 0.026, 0.20, bx, 0.99, -0.22, 0x1d4ed8, darkParts);
    }

    // Drain pipe stub exiting lower bay front-left
    addCyl(0.020, 0.020, 0.16, -0.09, 0.30, -0.08, 0x7c8794, ssParts, Math.PI / 2);

    const ssGeo = mergeVertexColoredParts(ssParts);
    const darkGeo = mergeVertexColoredParts(darkParts);

    // Separate rear flue riser so FLIR Ironbow highlights hot flue exhaust independently!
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

    // 4× horizontal tube-fired heat-exchanger tubes inside frypot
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

    // Front header brand badge
    const badgeTex = createFryerBadgeTexture();
    this.textures.push(badgeTex);
    const badgeGeo = new THREE.PlaneGeometry(0.28, 0.105);
    const badgeMat = new THREE.MeshStandardMaterial({ map: badgeTex, roughness: 0.42, metalness: 0.12 });
    const badge = new THREE.Mesh(badgeGeo, badgeMat);
    badge.position.set(0, 0.77, 0.002);
    this.proceduralShellGroup.add(badge);
    this.geometries.push(badgeGeo);
    this.materials.push(badgeMat);

    // Animated glistening frying OIL_SURFACE plane inside vat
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

    // Left-hinged solid front access door (`FRYER_DOOR`) — TRUE solid-door raycast occluder!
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
    // Recessed chrome finger handle bar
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
    // 1. Robertshaw 7000MVRLC standing-pilot gas valve body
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

    // Phenolic terminal strip (`TP`, `TH-TP`, `TH`) on upper front of valve
    const stripGeo = new THREE.BoxGeometry(0.092, 0.026, 0.018);
    const stripMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.72, metalness: 0.06 });
    const strip = new THREE.Mesh(stripGeo, stripMat);
    strip.position.set(-0.015, 0.44, -0.178);
    this.proceduralPartsGroup.add(strip);
    this.geometries.push(stripGeo);
    this.materials.push(stripMat);

    // Rotating GAS_KNOB (`OFF` → `PILOT` → `ON`)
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

    // Dedicated small yellow piezo/lighter ignition button beside pilot tube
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

    // 2. Operating Thermostat (`200–400°F`) + rotating TSTAT_DIAL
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

    // 3. 450°F Manual-Reset Hi-Limit Switch (`PP10084`) + red HI_LIMIT_RESET_BTN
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

    // 4. Drain Valve Handle (`DRAIN_HANDLE`) + Drain Safety Interlock Microswitch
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

    // 5. Pilot hood + Thermopile probe rod (lower combustion bay)
    const tpGeo = new THREE.CylinderGeometry(0.0055, 0.0055, 0.072, 8);
    const tpMat = new THREE.MeshStandardMaterial({ color: 0xc8a24a, roughness: 0.32, metalness: 0.88 });
    const tpMesh = new THREE.Mesh(tpGeo, tpMat);
    tpMesh.position.set(0.038, 0.33, -0.27);
    this.proceduralPartsGroup.add(tpMesh);
    this.geometries.push(tpGeo);
    this.materials.push(tpMat);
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

    // Single InstancedMesh for all 9 Pitco brass screw terminals (1 DC instead of 9 DC!)
    this.terminalInst = new THREE.InstancedMesh(pinGeo, pinMat, pinDefs.length);
    this.terminalInst.name = 'PitcoTerminals_Inst';
    const instMeta: Array<Record<string, unknown>> = [];
    this.terminalPinMeta = [];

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
    for (const spec of PITCO_WIRE_SPECS) {
      const pts = spec.waypoints.map(([x, y, z]) => new THREE.Vector3(x, y, z));
      const cable = new VerletCable(spec.id, pts, spec.color, 0.0028);
      cable.mesh.userData = {
        kind: 'wire',
        wireId: spec.id,
        label: `${spec.id} Millivolt Lead (Click to detach / re-land)`
      };
      this.wires.set(spec.id, cable);
      this.cablesGroup.add(cable.group);
      this.interactiveMeshes.push(cable.mesh);
    }
  }

  private buildFlamesAndSmokeFx(): void {
    // Standing pilot flame cone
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

    // 4 main tube burner flame ribbons merged into 1 draw call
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

    // Pooled instanced overheat oil smoke puffs (0 DC when vatOilSmokeLevel <= 0)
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
        // Detach old procedural door/handle from interactive/occluder lists so only the GLB door panel raycasts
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
        // Explicit left-hinge pin pivot (`#51`) — subtract pivot instead of zeroing so quantized GLB stays flush!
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
        // Explicit drain valve pivot (`#51`) — preserve quantized GLB offset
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
      // Reposition InstancedMesh terminal pins & anchors onto exact GLB SOCK_TERM_* empties
      partsAsset.scene.updateMatrixWorld(true);
      const tmpWp = new THREE.Vector3();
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
        }
      });
      this.terminalInst.instanceMatrix.needsUpdate = true;
      this.terminalInst.computeBoundingSphere();

      // Re-anchor all 6 VerletCable endpoints along clean Robertshaw valve perimeter bends
      // (eliminating the stiff diagonal X across the valve body & front tubing!)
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

      const glbRoutes: Record<string, THREE.Vector3[] | null> = {
        W_TP_VALVE_POS: pTP
          ? [tpSockPos.clone(), new THREE.Vector3(-0.118, 0.405, -0.22), new THREE.Vector3(-0.118, 0.416, -0.108), pTP]
          : null,
        W_TP_VALVE_NEG: pTHTP
          ? [tpSockPos.clone(), new THREE.Vector3(-0.112, 0.396, -0.22), new THREE.Vector3(-0.112, 0.406, -0.104), pTHTP]
          : null,
        W_TP_HL1: pTP && pHL1
          ? [pTP, new THREE.Vector3(-0.118, 0.472, -0.092), new THREE.Vector3(-0.118, 0.548, -0.104), pHL1]
          : null,
        W_HL2_DRAIN1: pHL2 && pDR1
          ? [
              pHL2,
              new THREE.Vector3(-0.048, 0.546, -0.098),
              new THREE.Vector3(0.024, 0.534, -0.098),
              new THREE.Vector3(0.116, 0.502, -0.112),
              new THREE.Vector3(0.116, 0.378, -0.132),
              pDR1
            ]
          : null,
        W_DRAIN2_TSTAT1: pDR2 && pTS1
          ? [
              pDR2,
              new THREE.Vector3(0.128, 0.386, -0.122),
              new THREE.Vector3(0.128, 0.518, -0.108),
              pTS1
            ]
          : null,
        W_TSTAT2_TH: pTS2 && pTH
          ? [
              pTS2,
              new THREE.Vector3(0.090, 0.540, -0.094),
              new THREE.Vector3(0.008, 0.520, -0.090),
              new THREE.Vector3(-0.020, 0.478, -0.084),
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
            cable.setDynamicEndpoints(startPos, endPos);
          }
        }
      }

      // Seat the red drain-switch arm onto a grounded steel mounting bracket & actuator plunger linkage (+1 DC)
      const bracketParts: VertexColoredPart[] = [];
      const bTmp: THREE.BufferGeometry[] = [];
      const addB = (w: number, h: number, d: number, x: number, y: number, z: number, col: number) => {
        const g = new THREE.BoxGeometry(w, h, d);
        g.translate(x, y, z);
        bTmp.push(g);
        bracketParts.push({ geo: g, color: col });
      };
      // L-bracket anchored against drain valve collar (x=0.027) supporting the black microswitch (x=0.056..0.088, y=0.346)
      addB(0.006, 0.044, 0.026, 0.032, 0.344, -0.140, 0x94a3b8);
      addB(0.060, 0.005, 0.026, 0.060, 0.324, -0.140, 0x94a3b8);
      // Plunger stem & hinge collar seating the red drain-switch lever arm (0.047..0.057, 0.359..0.365) cleanly onto switch body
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

    // Occlusion-cull interior control bay hardware/wires/pins when front door is completely closed!
    const showInterior = doorOpen || opts.xray || this.doorAngle < -0.05;
    this.glbPartsGroup.visible = showInterior && this.glbPartsGroup.children.length > 0;
    this.proceduralPartsGroup.visible = showInterior && this.glbPartsGroup.children.length === 0;
    this.cablesGroup.visible = showInterior;
    this.terminalInst.visible = showInterior;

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

    // Pilot flame animation (only visible when interior bay is open/X-ray)
    const pilotQual = f?.pilotFlameQuality ?? 'off';
    this.pilotFlameMesh.visible = showInterior && pilotQual !== 'off';
    if (showInterior && pilotQual !== 'off') {
      const flicker = 0.88 + Math.sin(elapsedSec * 28) * 0.12 + Math.sin(elapsedSec * 13) * 0.08;
      const isLazy = pilotQual === 'lazy_yellow';
      this.pilotFlameMat.color.setHex(isLazy ? 0xfacc15 : 0x38bdf8);
      this.pilotFlameMesh.scale.set(isLazy ? 0.85 : 1.0, flicker * (isLazy ? 0.72 : 1.08), 1.0);
    }

    // Main tube burner glow & flames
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

    // Oil surface color, subtle boil ripple & smoke puffs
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

    // Wire states, spring jiggle & CVD palette
    const heldId = snap.workspace.heldWireId;
    for (const [id, cable] of this.wires) {
      const ws = snap.electrical.wires[id];
      if (ws) cable.setState(ws.status);
      if (opts.colorblind !== this.lastColorblind) {
        cable.setColorblindMode(opts.colorblind);
      }
      cable.setHeldHighlight(heldId === id);
      cable.stepSpring(dt);
      cable.step(dt);
    }
    this.lastColorblind = opts.colorblind;

    // X-Ray & FLIR Ironbow modes (dirty-checked)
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

  public getBeaconWorldPos(key: string, out: THREE.Vector3): boolean {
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
      this.drainHandlePivot.getWorldPosition(out);
      return true;
    }
    if (key === 'fryer_door') {
      out.set(0.0, 0.48, 0.08);
      return true;
    }
    if (key === 'gas_knob' || key === 'gas_valve') {
      this.gasKnobPivot.getWorldPosition(out);
      out.z += 0.03;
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
    this.wires.forEach((c) => c.resetSpring());
    this.lastFlir = false;
    this.lastXray = false;
    this.lastColorblind = false;
  }

  public dispose(protectedTextures?: Set<THREE.Texture>): void {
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
