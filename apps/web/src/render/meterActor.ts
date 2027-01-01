import * as THREE from 'three';
import { getApplianceKind, MeterMode, SimSnapshot } from '@hvac/schema';
import { mergeVertexColoredParts, VertexColoredPart } from './meshBatcher.js';
import { MicroMapSet, ResolvedGraphicsConfig } from './graphicsPresets.js';
import { collapseGlbNodeToTwoBucketMeshes, type LoadedGlbAsset } from './gltfLoader.js';
import type { ModelRegistry } from './modelRegistry.js';

export const METER_MODE_ORDER: MeterMode[] = [
  'VAC_600',
  'VAC_200',
  'VAC_LOZ',
  'VDC_2000MV',
  'VDC_20V',
  'OHMS_200',
  'OHMS_20K',
  'CONT',
  'CAP_UF',
  'AMPS_CLAMP'
];

const DIAL_LABELS: Array<{ label: string; angleDeg: number }> = [
  { label: 'OFF', angleDeg: -140 },
  { label: '600V~', angleDeg: -110 },
  { label: '200V~', angleDeg: -80 },
  { label: 'LoZ', angleDeg: -50 },
  { label: 'mV⎓', angleDeg: -20 },
  { label: 'VDC', angleDeg: 10 },
  { label: '200Ω', angleDeg: 40 },
  { label: '20kΩ', angleDeg: 70 },
  { label: 'CONT', angleDeg: 100 },
  { label: 'µF', angleDeg: 130 },
  { label: 'A~', angleDeg: 160 }
];

function modeToAngleRad(mode: MeterMode): number {
  if (mode === 'OFF') {
    return -THREE.MathUtils.degToRad(DIAL_LABELS[0].angleDeg);
  }
  const idx = METER_MODE_ORDER.indexOf(mode);
  const entry = DIAL_LABELS[(idx >= 0 ? idx : 0) + 1];
  return -THREE.MathUtils.degToRad(entry.angleDeg);
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

/**
 * Purely 3D in-world interactive True-RMS Multimeter (Klein MM325 / Fluke 117 / Fieldpiece SC680).
 * Magnetically hung on the Carrier cabinet beside the electrical bay so players can read the live
 * LCD, click the rotary dial, press function buttons, and watch real red/black test leads drape
 * onto exact 3D terminal pins.
 *
 * Budget: <= 6 draw calls total.
 */
export class MeterActor {
  public readonly root = new THREE.Group();
  public readonly interactiveMeshes: THREE.Object3D[] = [];

  private readonly bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.56, metalness: 0.14 });
  private readonly dialPivot = new THREE.Group();
  private readonly leadsMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0.12 });
  private leadsMesh: THREE.Mesh | null = null;

  private readonly faceCanvas: HTMLCanvasElement;
  private readonly faceCtx: CanvasRenderingContext2D;
  private readonly faceTex: THREE.CanvasTexture;
  private faceMat!: THREE.MeshStandardMaterial;
  private dialMat!: THREE.MeshStandardMaterial;
  private dialAlert = false;
  private dialDirectHighlight = false;
  private highlightColorHex = '#00E5FF';
  private highlightBrightness = 1.0;
  private alertElapsed = 0;
  private readonly btnInst: THREE.InstancedMesh;

  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];

  private lastLcdKey = '';
  private lastLeadsKey = '';
  private leadSwayAmp = 0;
  private leadSwayTime = 0;
  private leadSwayActive = false;
  private lastRedNodeCache: string | null = null;
  private lastBlackNodeCache: string | null = null;
  private lastColorblindCache = false;
  private lastApplianceKind: 'carrier_24sca536' | 'pitco_sg14' = 'carrier_24sca536';
  private readonly _cabMin = new THREE.Vector3(-0.435, 0.01, -0.435);
  private readonly _cabMax = new THREE.Vector3(0.435, 0.775, 0.435);
  private dialAngle = modeToAngleRad('VAC_600');
  private lastBrandKey = '';
  private proceduralShellMesh!: THREE.Mesh;
  private proceduralDialMesh!: THREE.Mesh;
  private glbAsset: LoadedGlbAsset | null = null;
  private glbBodyMesh: THREE.Mesh | null = null;
  private glbBodyBaseColors: Float32Array | null = null;
  private lastTintKey = '';
  private glbDialMats: THREE.MeshStandardMaterial[] = [];
  private envMapIntensity = 1.0;

  constructor() {
    this.root.name = 'METER_3D_ACTOR';
    // Mounted magnetically beside the Carrier nameplate & open Electrical Bay (clear of Carrier decal!)
    this.root.position.set(0.016, 0.345, 0.422);
    this.root.rotation.y = 0.14;
    this.root.visible = false;

    const [fc, fctx] = makeCanvas(512, 980);
    this.faceCanvas = fc;
    this.faceCtx = fctx;
    this.faceTex = this.createFaceplateTexture();

    this.buildShell();
    this.buildFaceAndLcd();
    this.buildDial();
    this.btnInst = this.buildButtons();
    this.materials.push(this.bodyMat, this.leadsMat);
  }

  private buildShell(): void {
    const tempGeos: THREE.BufferGeometry[] = [];
    const parts: VertexColoredPart[] = [];
    const add = (
      geo: THREE.BufferGeometry,
      color: number,
      x: number,
      y: number,
      z: number,
      rx = 0,
      ry = 0,
      rz = 0
    ) => {
      tempGeos.push(geo);
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
        new THREE.Vector3(1, 1, 1)
      );
      parts.push({ geo, color, matrix: m });
    };

    // Molded protective holster + core body (Klein/Fluke/Fieldpiece style)
    add(new THREE.BoxGeometry(0.094, 0.174, 0.032), 0x1e293b, 0, 0, 0);
    add(new THREE.BoxGeometry(0.086, 0.164, 0.036), 0xeab308, 0, 0, 0.001);
    // Contoured ribbed rubber side grips
    add(new THREE.BoxGeometry(0.008, 0.118, 0.039), 0x0f172a, -0.047, -0.014, 0.001);
    add(new THREE.BoxGeometry(0.008, 0.118, 0.039), 0x0f172a, 0.047, -0.014, 0.001);
    for (const ry of [-0.048, -0.024, 0.0, 0.024]) {
      add(new THREE.BoxGeometry(0.011, 0.008, 0.041), 0x1e293b, -0.048, ry, 0.001);
      add(new THREE.BoxGeometry(0.011, 0.008, 0.041), 0x1e293b, 0.048, ry, 0.001);
    }
    // Tactile red/yellow upper brow hand-guard ridge
    add(new THREE.BoxGeometry(0.098, 0.010, 0.042), 0xdc2626, 0, 0.082, 0.002);
    add(new THREE.BoxGeometry(0.092, 0.004, 0.043), 0xeab308, 0, 0.0875, 0.002);
    // Angled side red thumb-lever jaw trigger on left upper shoulder
    add(new THREE.BoxGeometry(0.014, 0.032, 0.016), 0xdc2626, -0.050, 0.064, 0.003, 0, 0, 0.28);
    add(new THREE.BoxGeometry(0.017, 0.005, 0.017), 0xb91c1c, -0.053, 0.072, 0.003, 0, 0, 0.28);
    add(new THREE.BoxGeometry(0.017, 0.005, 0.017), 0xb91c1c, -0.049, 0.062, 0.003, 0, 0, 0.28);
    // Top magnetic strap hanger recessed behind rear body toward cabinet steel
    add(new THREE.BoxGeometry(0.022, 0.034, 0.006), 0x1e293b, 0, 0.068, -0.020);
    add(new THREE.BoxGeometry(0.026, 0.012, 0.012), 0x334155, 0, 0.082, -0.024);

    // Sleek tapered split True-RMS clamp jaws meeting cleanly at a visible top center seam
    const makeJaw = (side: -1 | 1): THREE.ExtrudeGeometry => {
      const s = new THREE.Shape();
      // Start at inner brow base -> curve outward -> taper sharply toward center seam
      s.moveTo(side * 0.012, 0.084);
      s.quadraticCurveTo(side * 0.030, 0.104, side * 0.021, 0.129);
      s.quadraticCurveTo(side * 0.014, 0.143, side * 0.0014, 0.146);
      // Inner curved pincer edge back down to jaw throat
      s.lineTo(side * 0.0014, 0.135);
      s.quadraticCurveTo(side * 0.011, 0.132, side * 0.015, 0.118);
      s.quadraticCurveTo(side * 0.018, 0.103, side * 0.009, 0.086);
      s.closePath();
      const eg = new THREE.ExtrudeGeometry(s, {
        depth: 0.016,
        bevelEnabled: true,
        bevelThickness: 0.0018,
        bevelSize: 0.0014,
        bevelSegments: 2,
        curveSegments: 10
      });
      eg.translate(0, 0, -0.008);
      return eg;
    };
    // Left fixed jaw & right movable jaw with dark forged body + metallic seam tips
    add(makeJaw(-1), 0x1e293b, 0, 0, 0.001);
    add(makeJaw(1), 0x2a3441, 0, 0, 0.001);
    // Metallic jaw-tip contact faces flanking the crisp ~2.8 mm center jaw seam
    add(new THREE.BoxGeometry(0.004, 0.011, 0.015), 0x94a3b8, -0.0032, 0.140, 0.001);
    add(new THREE.BoxGeometry(0.004, 0.011, 0.015), 0x94a3b8, 0.0032, 0.140, 0.001);
    // Subtle red pivot collar & molded inner jaw conductor mark lines
    add(new THREE.CylinderGeometry(0.0055, 0.0055, 0.020, 8), 0x475569, -0.020, 0.089, 0.001, Math.PI / 2, 0, 0);
    add(new THREE.BoxGeometry(0.006, 0.003, 0.019), 0xf8fafc, -0.016, 0.114, 0.001);
    add(new THREE.BoxGeometry(0.006, 0.003, 0.019), 0xf8fafc, 0.016, 0.114, 0.001);
    // Recessed insulated shrouds around bottom banana jacks: VΩµF (red) and COM (black)
    add(new THREE.CylinderGeometry(0.010, 0.010, 0.010, 12), 0x1e293b, -0.020, -0.088, 0.003);
    add(new THREE.CylinderGeometry(0.007, 0.007, 0.016, 10), 0xdc2626, -0.020, -0.089, 0.003);
    add(new THREE.CylinderGeometry(0.010, 0.010, 0.010, 12), 0x1e293b, 0.020, -0.088, 0.003);
    add(new THREE.CylinderGeometry(0.007, 0.007, 0.016, 10), 0x0f172a, 0.020, -0.089, 0.003);

    const geo = mergeVertexColoredParts(parts);
    tempGeos.forEach((g) => g.dispose());

    const mesh = new THREE.Mesh(geo, this.bodyMat);
    this.proceduralShellMesh = mesh;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData = { kind: 'meter_body', label: '3D Multimeter (Click to zoom onto LCD & dial)' };
    this.interactiveMeshes.push(mesh);
    this.root.add(mesh);
    this.geometries.push(geo);
  }

  private buildFaceAndLcd(): void {
    // Combined printed faceplate + live backlit LCD (1 draw call, 1 texture!)
    // Anti-glare matte olive LCD balance keeps readings razor-sharp even under summer midday sun
    const faceGeo = new THREE.PlaneGeometry(0.082, 0.158);
    const faceMat = new THREE.MeshStandardMaterial({
      map: this.faceTex,
      emissive: new THREE.Color(0xdce8d5),
      emissiveMap: this.faceTex,
      emissiveIntensity: 0.36,
      roughness: 0.88,
      metalness: 0.0,
      envMapIntensity: 0.08
    });
    this.faceMat = faceMat;
    const face = new THREE.Mesh(faceGeo, faceMat);
    face.position.set(0, -0.002, 0.0196);
    face.userData = { kind: 'meter_body', label: '3D Multimeter Faceplate (Click to zoom)' };
    this.interactiveMeshes.push(face);
    this.root.add(face);
    this.geometries.push(faceGeo);
    this.materials.push(faceMat);
  }

  private buildDial(): void {
    this.dialPivot.position.set(0, -0.032, 0.022);
    const knobG = new THREE.CylinderGeometry(0.018, 0.020, 0.009, 18);
    knobG.rotateX(Math.PI / 2);
    const barG = new THREE.BoxGeometry(0.006, 0.033, 0.011);
    barG.translate(0, 0.002, 0.004);
    const tipG = new THREE.BoxGeometry(0.0045, 0.010, 0.004);
    tipG.translate(0, 0.013, 0.0095);

    const dialGeo = mergeVertexColoredParts([
      { geo: knobG, color: 0x0f172a },
      { geo: barG, color: 0x334155 },
      { geo: tipG, color: 0xf8fafc }
    ]);
    knobG.dispose();
    barG.dispose();
    tipG.dispose();

    const dialMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.1 });
    this.dialMat = dialMat;
    const dialMesh = new THREE.Mesh(dialGeo, dialMat);
    this.proceduralDialMesh = dialMesh;
    dialMesh.userData = {
      kind: 'meter_dial',
      label: 'Rotary Dial (Left-click: next mode / Right-click: prev mode)'
    };
    this.interactiveMeshes.push(dialMesh);
    this.dialPivot.add(dialMesh);
    this.root.add(this.dialPivot);
    this.geometries.push(dialGeo);
    this.materials.push(dialMat);
  }

  private buildButtons(): THREE.InstancedMesh {
    const geo = new THREE.BoxGeometry(0.014, 0.009, 0.007);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.48, metalness: 0.08 });
    const inst = new THREE.InstancedMesh(geo, mat, 4);
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();

    const specs = [
      { action: 'lead_check', color: 0x38bdf8, x: -0.027, label: 'CHK: Lead Check (Probe-to-Probe ≤0.3Ω)' },
      { action: 'bleed_cap', color: 0xf59e0b, x: -0.009, label: 'BLD: Discharge Capacitor (Bleed Resistor)' },
      { action: 'isolate_herm', color: 0xa855f7, x: 0.009, label: 'ISO: Isolate / Reseat HERM Wire (µF Test)' },
      { action: 'clamp_or_fuse', color: 0xef4444, x: 0.027, label: 'CLM/FUSE: Cycle Amp Clamp Wire / Replace Blown Fuse' }
    ];

    const meta: Array<Record<string, unknown>> = [];
    specs.forEach((s, idx) => {
      dummy.position.set(s.x, 0.016, 0.0225);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
      col.setHex(s.color);
      inst.setColorAt(idx, col);
      meta.push({ kind: 'meter_btn', action: s.action, label: s.label });
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.userData = { instanceMeta: meta };
    this.interactiveMeshes.push(inst);
    this.root.add(inst);
    this.geometries.push(geo);
    this.materials.push(mat);
    return inst;
  }

  private createFaceplateTexture(): THREE.CanvasTexture {
    const c = this.faceCanvas;
    const ctx = this.faceCtx;
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, 512, 980);
    // Inner face yellow accent frame
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, 492, 960);

    // Header
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TRUE-RMS • CAT III 600V', 256, 52);

    // Button legends directly above the 4 instanced rubber buttons
    ctx.font = 'bold 22px monospace';
    const bCols = [88, 200, 312, 424];
    const bText = ['CHK', 'BLD', 'ISO', 'CLM'];
    const bHue = ['#7dd3fc', '#fcd34d', '#d8b4fe', '#fca5a5'];
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = bHue[i];
      ctx.fillText(bText[i], bCols[i], 338);
    }

    // Dial detent ring & crisp labels centered at (256, 685)
    const cx = 256;
    const cy = 685;
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, 138, 0, Math.PI * 2);
    ctx.stroke();

    ctx.font = 'bold 25px monospace';
    for (const d of DIAL_LABELS) {
      const rad = THREE.MathUtils.degToRad(d.angleDeg - 90);
      const tx = cx + Math.cos(rad) * 182;
      const ty = cy + Math.sin(rad) * 182;
      const rx1 = cx + Math.cos(rad) * 124;
      const ry1 = cy + Math.sin(rad) * 124;
      const rx2 = cx + Math.cos(rad) * 144;
      const ry2 = cy + Math.sin(rad) * 144;
      ctx.strokeStyle = d.label === 'LoZ' ? '#f59e0b' : d.label === 'OFF' ? '#94a3b8' : '#e2e8f0';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(rx1, ry1);
      ctx.lineTo(rx2, ry2);
      ctx.stroke();

      ctx.fillStyle = d.label === 'LoZ' ? '#fcd34d' : d.label === 'CONT' ? '#7dd3fc' : d.label === 'µF' ? '#d8b4fe' : '#f8fafc';
      ctx.fillText(d.label, tx, ty + 8);
    }

    // Jack labels at bottom
    ctx.font = 'bold 26px monospace';
    ctx.fillStyle = '#fca5a5';
    ctx.fillText('V Ω µF', 132, 945);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText('COM', 380, 945);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  }

  private lastBacklit = false;

  private drawLcd(snap: SimSnapshot, meterId: string): void {
    const m = snap.electrical.meterReading;
    const e = snap.electrical;
    const ctx = this.faceCtx;
    const alert = m.fuseBlown || m.isGhostVoltageWarning;
    const isBacklit =
      meterId === 'meter_compact_clamp' ||
      meterId === 'meter_pro_inrush_clamp' ||
      meterId === 'meter_fieldpiece_sc680';
    this.lastBacklit = isBacklit;
    const hasInrush =
      meterId === 'meter_pro_inrush_clamp' || meterId === 'meter_fieldpiece_sc680';

    if (this.faceMat) {
      this.faceMat.emissive.setHex(isBacklit ? 0x6eaec9 : 0xcfdcc6);
      this.faceMat.emissiveIntensity = isBacklit ? 0.14 : 0.22;
      this.faceMat.roughness = isBacklit ? 0.96 : 0.92;
      this.faceMat.envMapIntensity = isBacklit ? 0.02 : 0.04;
    }

    // Paint directly into faceplate LCD bay (x=36, y=76, w=440, h=222)
    ctx.save();
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(28, 68, 456, 238);
    ctx.fillStyle = alert ? '#f29b9b' : isBacklit ? '#72b4d0' : '#8fa382';
    ctx.fillRect(36, 76, 440, 222);
    ctx.strokeStyle = isBacklit ? '#082f49' : '#1c2618';
    ctx.lineWidth = 6;
    ctx.strokeRect(39, 79, 434, 216);

    // Top status strip
    ctx.fillStyle = isBacklit ? '#030a12' : '#111820';
    ctx.font = 'bold 22px monospace';
    ctx.textAlign = 'left';
    const shortModel = meterId.includes('sc680')
      ? 'SC680'
      : meterId.includes('inrush')
        ? 'INRUSH'
        : meterId.includes('compact')
          ? 'CLAMP+'
          : meterId.includes('117')
            ? 'F117'
            : 'MM325';
    const modeLabel = m.mode === 'VDC_2000MV' ? 'mV DC' : m.mode;
    ctx.fillText(`${shortModel}  ${modeLabel}`, 54, 110);

    ctx.textAlign = 'right';
    const badge = m.fuseBlown
      ? 'FUSE!'
      : m.isGhostVoltageWarning
        ? 'GHOST!'
        : hasInrush && (e.compInrushAmps ?? 0) > 0 && !snap.fryer
          ? `INR ${Math.round(e.compInrushAmps ?? 0)}A`
          : snap.fryer
            ? snap.fryer.pilotLit ? 'PILOT ON' : 'PILOT OFF'
            : e.liveDeadLive.verified
              ? 'LDL ✓'
              : `${Math.round(e.capStoredVolts)}V CAP`;
    ctx.fillText(badge, 458, 110);

    // Main digital readout
    ctx.textAlign = 'right';
    ctx.fillStyle = isBacklit ? '#030a12' : '#111820';
    ctx.font = 'bold 78px monospace';
    ctx.fillText(m.displayText.slice(0, 10), 454, 208);

    // Bottom probe / clamp line
    ctx.textAlign = 'left';
    ctx.fillStyle = isBacklit ? '#030a12' : '#111820';
    ctx.font = 'bold 22px monospace';
    if (m.mode === 'AMPS_CLAMP') {
      ctx.fillText(`CLAMP: ${m.clampedWireId ?? 'NONE'}`, 54, 272);
    } else {
      ctx.fillText(`R:${(m.redNode ?? '—').slice(0, 9)}  B:${(m.blackNode ?? '—').slice(0, 9)}`, 54, 272);
    }
    ctx.restore();

    this.faceTex.needsUpdate = true;
  }

  private pushOutsideCabinet(wp: THREE.Vector3): void {
    const min = this._cabMin;
    const max = this._cabMax;
    if (
      wp.x > min.x && wp.x < max.x &&
      wp.y > min.y && wp.y < max.y &&
      wp.z > min.z && wp.z < max.z
    ) {
      const dxL = Math.abs(wp.x - min.x);
      const dxR = Math.abs(max.x - wp.x);
      const dzF = Math.abs(max.z - wp.z);
      const dzB = Math.abs(wp.z - min.z);
      const dyT = Math.abs(max.y - wp.y);
      const m = Math.min(dxL, dxR, dzF, dzB, dyT);
      if (m === dxL) wp.x = min.x - 0.018;
      else if (m === dxR) wp.x = max.x + 0.018;
      else if (m === dzF) wp.z = max.z + 0.018;
      else if (m === dzB) wp.z = min.z - 0.018;
      else wp.y = max.y + 0.018;
    }
  }

  private rebuildLeads(
    redNode: string | null,
    blackNode: string | null,
    terminalAnchors: Map<string, THREE.Object3D>,
    colorblind: boolean,
    swayOffset = 0
  ): void {
    if (this.leadsMesh) {
      this.leadsMesh.geometry.dispose();
      this.root.remove(this.leadsMesh);
      this.leadsMesh = null;
    }

    this.root.updateMatrixWorld(true);
    const parts: VertexColoredPart[] = [];
    const tempGeos: THREE.BufferGeometry[] = [];
    const redColor = colorblind ? 0xd55e00 : 0xdc2626;
    const blackColor = 0x111827;
    const tipColor = 0xe2e8f0;
    const blackRing = 0x38bdf8;

    const addLead = (
      jackLocal: THREE.Vector3,
      parkedLocal: THREE.Vector3,
      nodeId: string | null,
      wireCol: number,
      ringCol: number,
      sideSign: number
    ) => {
      const jackWorld = jackLocal.clone();
      this.root.localToWorld(jackWorld);

      const targetWorld = parkedLocal.clone();
      this.root.localToWorld(targetWorld);
      let placed = false;
      if (nodeId && terminalAnchors.has(nodeId)) {
        terminalAnchors.get(nodeId)!.getWorldPosition(targetWorld);
        placed = true;
      }

      const handleStartWorld = placed
        ? targetWorld.clone().add(new THREE.Vector3(0, 0, 0.052))
        : targetWorld.clone().add(new THREE.Vector3(0, -0.045, 0));

      const curvePts: THREE.Vector3[] = [jackWorld];
      const isCarrier = this.lastApplianceKind === 'carrier_24sca536';
      const headingToDisc = isCarrier && placed && (targetWorld.x < -0.35 || targetWorld.z < -0.05);

      if (headingToDisc) {
        // Wrap cleanly around the front-left exterior corner of the Carrier cabinet (never clips sheet metal!)
        const laneOff = sideSign * 0.016;
        const dropY = Math.max(0.28, jackWorld.y - 0.06) + swayOffset * 0.5;
        const cornerWp = new THREE.Vector3(-0.468 + laneOff, dropY + 0.04, 0.468 + Math.abs(laneOff) * 0.6);
        const sideWp = new THREE.Vector3(-0.545 + laneOff, (dropY + targetWorld.y) * 0.5 + swayOffset, 0.06);
        const approachWp = new THREE.Vector3(targetWorld.x - 0.01 + laneOff * 0.5, targetWorld.y - 0.055 + swayOffset * 0.4, targetWorld.z + 0.115);
        this.pushOutsideCabinet(cornerWp);
        this.pushOutsideCabinet(sideWp);
        this.pushOutsideCabinet(approachWp);
        curvePts.push(cornerWp, sideWp, approachWp);
      } else if (!isCarrier && placed) {
        // Pitco SG14: route cleanly forward around the right front corner into the open control bay (zero clipping!)
        const laneOff = sideSign * 0.014;
        const frontCorner = new THREE.Vector3(0.23 + laneOff, jackWorld.y - 0.06 + swayOffset * 0.4, 0.14);
        const bayEntry = new THREE.Vector3(
          targetWorld.x + 0.04 + laneOff * 0.5,
          Math.max(0.36, targetWorld.y - 0.04) + swayOffset * 0.4,
          Math.max(0.06, targetWorld.z + 0.16)
        );
        curvePts.push(frontCorner, bayEntry);
      } else {
        const midWorld = jackWorld.clone().lerp(handleStartWorld, 0.5);
        midWorld.y -= (placed ? 0.05 : 0.02) - swayOffset;
        midWorld.z += placed ? 0.046 : 0.022;
        midWorld.x += swayOffset * sideSign * 0.6;
        if (isCarrier) this.pushOutsideCabinet(midWorld);
        curvePts.push(midWorld);
      }
      curvePts.push(handleStartWorld);

      // 2-pass AABB push-out on sampled intermediate points converted back to meter-local space
      const worldCurve = new THREE.CatmullRomCurve3(curvePts);
      const safeLocalPts: THREE.Vector3[] = [];
      const sampleCount = headingToDisc ? 14 : 8;
      for (let i = 0; i <= sampleCount; i++) {
        const p = worldCurve.getPoint(i / sampleCount);
        if (isCarrier && i > 0 && i < sampleCount) {
          this.pushOutsideCabinet(p);
          this.pushOutsideCabinet(p);
        }
        this.root.worldToLocal(p);
        safeLocalPts.push(p);
      }

      const curve = new THREE.CatmullRomCurve3(safeLocalPts);
      const tubeG = new THREE.TubeGeometry(curve, headingToDisc ? 22 : 14, 0.0028, 6, false);
      tempGeos.push(tubeG);
      parts.push({ geo: tubeG, color: wireCol });

      const targetLocal = targetWorld.clone();
      this.root.worldToLocal(targetLocal);
      const handleStartLocal = handleStartWorld.clone();
      this.root.worldToLocal(handleStartLocal);

      // Probe handle + safety finger-guard collar + metallic needle tip
      const dir = targetLocal.clone().sub(handleStartLocal).normalize();
      const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      const handleCenter = handleStartLocal.clone().lerp(targetLocal, 0.42);
      const handleG = new THREE.CylinderGeometry(0.0042, 0.0052, 0.032, 8);
      handleG.applyMatrix4(new THREE.Matrix4().compose(handleCenter, quat, new THREE.Vector3(1, 1, 1)));
      tempGeos.push(handleG);
      parts.push({ geo: handleG, color: wireCol });

      const guardCenter = handleStartLocal.clone().lerp(targetLocal, 0.66);
      const guardG = new THREE.CylinderGeometry(0.0076, 0.0076, 0.004, 10);
      guardG.applyMatrix4(new THREE.Matrix4().compose(guardCenter, quat, new THREE.Vector3(1, 1, 1)));
      tempGeos.push(guardG);
      parts.push({ geo: guardG, color: wireCol });

      const tipCenter = handleStartLocal.clone().lerp(targetLocal, 0.88);
      const tipG = new THREE.CylinderGeometry(0.0012, 0.0020, 0.014, 6);
      tipG.applyMatrix4(new THREE.Matrix4().compose(tipCenter, quat, new THREE.Vector3(1, 1, 1)));
      tempGeos.push(tipG);
      parts.push({ geo: tipG, color: tipColor });

      if (placed) {
        const ringG = new THREE.TorusGeometry(0.0085, 0.002, 6, 12);
        ringG.translate(targetLocal.x, targetLocal.y, targetLocal.z + 0.002);
        tempGeos.push(ringG);
        parts.push({ geo: ringG, color: ringCol });
      }
    };

    addLead(
      new THREE.Vector3(-0.020, -0.094, 0.004),
      new THREE.Vector3(-0.058, 0.012, 0.008),
      redNode,
      redColor,
      0xef4444,
      -1
    );
    addLead(
      new THREE.Vector3(0.020, -0.094, 0.004),
      new THREE.Vector3(0.058, 0.012, 0.008),
      blackNode,
      blackColor,
      blackRing,
      1
    );

    const merged = mergeVertexColoredParts(parts);
    tempGeos.forEach((g) => g.dispose());
    this.leadsMesh = new THREE.Mesh(merged, this.leadsMat);
    this.root.add(this.leadsMesh);
  }

  public reset(): void {
    this.root.visible = false;
    this.dialAlert = false;
    this.dialDirectHighlight = false;
    this.alertElapsed = 0;
    this.lastLcdKey = '';
    this.lastLeadsKey = '';
    this.leadSwayActive = false;
    this.leadSwayAmp = 0;
    this.leadSwayTime = 0;
    this.lastRedNodeCache = null;
    this.lastBlackNodeCache = null;
    if (this.leadsMesh) {
      this.leadsMesh.geometry.dispose();
      this.root.remove(this.leadsMesh);
      this.leadsMesh = null;
    }
    if (this.dialMat) {
      this.dialMat.emissive.setHex(0x000000);
      this.dialMat.emissiveIntensity = 0;
    }
    for (const m of this.glbDialMats) {
      m.emissive.setHex(0x000000);
      m.emissiveIntensity = 0;
    }
  }

  public setDialAlert(active: boolean): void {
    this.dialAlert = active;
    if (!active && !this.dialDirectHighlight) {
      if (this.dialMat) {
        this.dialMat.emissive.setHex(0x000000);
        this.dialMat.emissiveIntensity = 0;
      }
      for (const m of this.glbDialMats) {
        m.emissive.setHex(0x000000);
        m.emissiveIntensity = 0;
      }
    }
  }

  public setHighlightConfig(colorHex: string, brightness: number): void {
    this.highlightColorHex = colorHex;
    this.highlightBrightness = THREE.MathUtils.clamp(Number.isFinite(brightness) ? brightness : 1.0, 0.25, 2.0);
  }

  public setDirectHighlight(active: boolean): void {
    this.dialDirectHighlight = active;
    if (!active && !this.dialAlert) {
      if (this.dialMat) {
        this.dialMat.emissive.setHex(0x000000);
        this.dialMat.emissiveIntensity = 0;
      }
      for (const m of this.glbDialMats) {
        m.emissive.setHex(0x000000);
        m.emissiveIntensity = 0;
      }
    }
  }

  public getDialWorldPos(out: THREE.Vector3): boolean {
    if (!this.root.visible) return false;
    this.dialPivot.getWorldPosition(out);
    return true;
  }

  public update(
    dt: number,
    snap: SimSnapshot,
    equippedMeterId: string,
    terminalAnchors: Map<string, THREE.Object3D>,
    colorblind: boolean,
    visible: boolean,
    cameraPos?: THREE.Vector3
  ): void {
    this.root.visible = visible;
    if (!visible) return;
    // Hide tiny rubber function button instances in distant overview (100% visible & clickable in Meter & Elec Bay!)
    this.btnInst.visible = !cameraPos || cameraPos.distanceTo(this.root.position) < 1.45;

    const m = snap.electrical.meterReading;
    const e = snap.electrical;

    if (this.dialAlert || this.dialDirectHighlight) {
      this.alertElapsed += dt;
      const col = this.dialDirectHighlight ? this.highlightColorHex : '#f59e0b';
      const mult = this.dialDirectHighlight ? this.highlightBrightness : 1.0;
      const inten = (0.45 + Math.sin(this.alertElapsed * 6.5) * 0.35) * mult;
      if (this.dialMat) {
        this.dialMat.emissive.set(col);
        this.dialMat.emissiveIntensity = inten;
      }
      for (const m of this.glbDialMats) {
        m.emissive.set(col);
        m.emissiveIntensity = inten;
      }
    }

    // Smooth rotary dial rotation to active mode detent (faster auto-range settle on upgraded meters)
    const fastDial =
      equippedMeterId === 'meter_compact_clamp' ||
      equippedMeterId === 'meter_pro_inrush_clamp' ||
      equippedMeterId === 'meter_fieldpiece_sc680';
    const targetAng = modeToAngleRad(m.mode);
    let diff = targetAng - this.dialAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.dialAngle += diff * Math.min(1, dt * (fastDial ? 26 : 14));
    this.dialPivot.rotation.z = this.dialAngle;

    // Redraw dynamic LCD only when reading or state changes
    const lcdKey = `${equippedMeterId}|${m.displayText}|${m.mode}|${m.redNode}|${m.blackNode}|${m.fuseBlown}|${m.isGhostVoltageWarning}|${m.clampedWireId}|${Math.round(e.capStoredVolts)}|${e.liveDeadLive.verified}|${Math.round(e.compInrushAmps ?? 0)}`;
    if (lcdKey !== this.lastLcdKey || equippedMeterId !== this.lastBrandKey) {
      this.lastLcdKey = lcdKey;
      this.lastBrandKey = equippedMeterId;
      this.drawLcd(snap, equippedMeterId);
      this.tintGlbBodyForMeter(equippedMeterId);
    }

    // Rebuild draped 3D red/black test leads on probe/appliance change + subtle damped sway recoil
    const appKind = getApplianceKind(snap.applianceId);
    const kindChanged = appKind !== this.lastApplianceKind;
    this.lastApplianceKind = appKind;
    const leadsKey = `${appKind}|${m.redNode ?? ''}|${m.blackNode ?? ''}|${colorblind ? 1 : 0}`;
    if (leadsKey !== this.lastLeadsKey || kindChanged) {
      const hadPrev = this.lastLeadsKey !== '';
      this.lastLeadsKey = leadsKey;
      this.lastRedNodeCache = m.redNode;
      this.lastBlackNodeCache = m.blackNode;
      this.lastColorblindCache = colorblind;
      if (hadPrev) {
        this.leadSwayActive = true;
        this.leadSwayAmp = 0.022;
        this.leadSwayTime = 0;
      }
      this.rebuildLeads(m.redNode, m.blackNode, terminalAnchors, colorblind, 0);
    } else if (this.leadSwayActive) {
      this.leadSwayTime += dt;
      const env = Math.exp(-this.leadSwayTime * 8.5);
      const sway = Math.sin(this.leadSwayTime * 28) * this.leadSwayAmp * env;
      if (env < 0.02) {
        this.leadSwayActive = false;
        this.rebuildLeads(this.lastRedNodeCache, this.lastBlackNodeCache, terminalAnchors, this.lastColorblindCache, 0);
      } else {
        this.rebuildLeads(this.lastRedNodeCache, this.lastBlackNodeCache, terminalAnchors, this.lastColorblindCache, sway);
      }
    }
  }

  public async loadGlbAssets(registry: ModelRegistry): Promise<THREE.Object3D[]> {
    const asset = await registry.getSharedGlb('multimeter_clamp');
    if (!asset) return [];
    this.glbAsset = asset;
    const added: THREE.Object3D[] = [];
    const bodyNode = asset.scene.getObjectByName('METER_BODY');
    const dialNode = asset.scene.getObjectByName('METER_DIAL');

    if (bodyNode) {
      const res = collapseGlbNodeToTwoBucketMeshes(bodyNode, {
        excludeSubtrees: [dialNode],
        namePrefix: 'MeterBody',
        metalThreshold: 1.01,
        matteRoughness: 0.44,
        matteMetalness: 0.22,
        envMapIntensity: this.envMapIntensity,
        castShadow: false
      });
      for (const m of res.meshes) {
        m.userData = { kind: 'meter_body', label: '3D Multimeter (Click to zoom onto LCD & dial)' };
        this.interactiveMeshes.push(m);
        added.push(m);
      }
      if (res.matteMesh) {
        this.glbBodyMesh = res.matteMesh;
        this.cacheGlbBodyBaseColors();
        this.tintGlbBodyForMeter(this.lastBrandKey || 'meter_klein_mm325');
      }
      this.proceduralShellMesh.visible = false;
      this.root.add(bodyNode);
    }

    if (dialNode) {
      const dRes = collapseGlbNodeToTwoBucketMeshes(dialNode, {
        namePrefix: 'MeterDial',
        metalThreshold: 1.01,
        matteRoughness: 0.44,
        matteMetalness: 0.08,
        envMapIntensity: this.envMapIntensity,
        castShadow: false
      });
      for (const m of dRes.meshes) {
        m.userData = { kind: 'meter_dial', label: 'Rotary Dial (Left-click: next mode / Right-click: prev mode)' };
        this.interactiveMeshes.push(m);
        added.push(m);
      }
      if (dRes.matteMat) this.glbDialMats.push(dRes.matteMat);
      dialNode.position.set(0, 0, 0);
      this.proceduralDialMesh.visible = false;
      this.dialPivot.add(dialNode);
    }

    return added;
  }

  public getGlbLoadedCount(): number {
    return this.glbAsset ? 1 : 0;
  }

  public applyGraphicsTier(config: ResolvedGraphicsConfig, _microMaps: MicroMapSet): void {
    this.envMapIntensity = config.envMapIntensity;
    for (const m of this.materials) {
      if (m instanceof THREE.MeshStandardMaterial) {
        m.envMapIntensity = m === this.faceMat ? 0.08 : config.envMapIntensity;
      }
    }
    this.faceMat.emissiveIntensity = this.lastBacklit
      ? 0.14
      : config.useEmissiveGlow
        ? 0.26
        : 0.20;
  }

  private cacheGlbBodyBaseColors(): void {
    const col = this.glbBodyMesh?.geometry.getAttribute('color') as THREE.BufferAttribute | undefined;
    if (!col) return;
    this.glbBodyBaseColors = new Float32Array(col.count * 3);
    for (let i = 0; i < col.count; i++) {
      this.glbBodyBaseColors[i * 3] = col.getX(i);
      this.glbBodyBaseColors[i * 3 + 1] = col.getY(i);
      this.glbBodyBaseColors[i * 3 + 2] = col.getZ(i);
    }
  }

  private tintGlbBodyForMeter(meterId: string): void {
    if (!this.glbBodyMesh || !this.glbBodyBaseColors || this.lastTintKey === meterId) return;
    const col = this.glbBodyMesh.geometry.getAttribute('color') as THREE.BufferAttribute | undefined;
    if (!col) return;
    this.lastTintKey = meterId;

    // Tint warm yellow body shell vertices to match equipped meter tier (0 extra draw calls)
    let targetHex: number | null = null;
    if (meterId === 'meter_klein_mm325') targetHex = 0xf97316;
    else if (meterId === 'meter_pro_inrush_clamp') targetHex = 0x0284c7;
    else if (meterId === 'meter_fieldpiece_sc680') targetHex = 0xfacc15;
    else if (meterId === 'meter_compact_clamp') targetHex = 0xeab308;

    const target = targetHex !== null ? new THREE.Color(targetHex) : null;
    const base = this.glbBodyBaseColors;
    for (let i = 0; i < col.count; i++) {
      const br = base[i * 3];
      const bg = base[i * 3 + 1];
      const bb = base[i * 3 + 2];
      // Detect warm yellow faceplate/shell vertices while preserving dark holster & red trigger
      if (target && br > 0.35 && bg > 0.25 && bb < 0.20) {
        const lum = Math.min(1.25, Math.max(0.55, (br * 0.299 + bg * 0.587 + bb * 0.114) / 0.52));
        col.setXYZ(i, Math.min(1, target.r * lum), Math.min(1, target.g * lum), Math.min(1, target.b * lum));
      } else {
        col.setXYZ(i, br, bg, bb);
      }
    }
    col.needsUpdate = true;
  }

  public dispose(): void {
    if (this.leadsMesh) this.leadsMesh.geometry.dispose();
    this.faceTex.dispose();
    this.glbAsset?.dispose();
    this.glbAsset = null;
    this.glbBodyMesh = null;
    this.glbBodyBaseColors = null;
    this.lastTintKey = '';
    this.glbDialMats = [];
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
  }
}
