import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mergeVertexColoredParts } from './meshBatcher.js';
import { MicroMapSet, ResolvedGraphicsConfig } from './graphicsPresets.js';
import { collapseGlbNodeToTwoBucketMeshes, extractSingleMergedGeometryFromGlb, type LoadedGlbAsset } from './gltfLoader.js';
import type { ModelRegistry } from './modelRegistry.js';

function createBagFabricTexture(withBadge: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  // Dark slate-charcoal 1200D Ballistic Cordura base
  ctx.fillStyle = '#2d3748';
  ctx.fillRect(0, 0, 512, 512);

  // Fine crosshatch woven fibers + subtle ripstop grid
  for (let y = 0; y < 512; y += 4) {
    ctx.fillStyle = y % 8 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(0, y, 512, 2);
  }
  for (let x = 0; x < 512; x += 4) {
    ctx.fillStyle = x % 8 === 0 ? 'rgba(255,255,255,0.028)' : 'rgba(0,0,0,0.055)';
    ctx.fillRect(x, 0, 2, 512);
  }
  ctx.strokeStyle = 'rgba(15,23,42,0.22)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 512; i += 32) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke();
  }

  // Slight tonal pocket shading panels
  const pocketGrad = ctx.createLinearGradient(0, 0, 0, 512);
  pocketGrad.addColorStop(0, 'rgba(15,23,42,0.20)');
  pocketGrad.addColorStop(0.5, 'rgba(148,163,184,0.05)');
  pocketGrad.addColorStop(1, 'rgba(15,23,42,0.34)');
  ctx.fillStyle = pocketGrad;
  ctx.fillRect(0, 0, 512, 512);

  // Heavy double-stitched amber/orange perimeter & pocket seam lines
  ctx.save();
  ctx.strokeStyle = '#f97316';
  ctx.lineWidth = 4;
  ctx.setLineDash([12, 6]);
  ctx.strokeRect(20, 20, 472, 472);
  ctx.strokeRect(32, 224, 448, 256);
  ctx.restore();

  // Horizontal nylon zipper track & metallic teeth strip near top
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 46, 512, 26);
  ctx.fillStyle = '#94a3b8';
  for (let x = 8; x < 504; x += 10) {
    ctx.fillRect(x, 53, 5, 5);
    ctx.fillRect(x + 5, 60, 5, 5);
  }
  // Dual matte zipper pulls
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(226, 48, 18, 22);
  ctx.fillRect(268, 48, 18, 22);
  ctx.fillStyle = '#f97316';
  ctx.fillRect(229, 70, 12, 18);
  ctx.fillRect(271, 70, 12, 18);

  if (withBadge) {
    // Vertical ribbed webbing straps framing front pockets
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(102, 224, 24, 268);
    ctx.fillRect(386, 224, 24, 268);
    ctx.fillStyle = '#475569';
    ctx.fillRect(102, 260, 24, 6);
    ctx.fillRect(386, 260, 24, 6);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(160, 280, 192, 150);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 3;
    ctx.strokeRect(160, 280, 192, 150);

    // Molded rubber Veto-style FIELDCRAFT TECH-MC oval badge
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.ellipse(256, 158, 118, 46, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 5;
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FIELDCRAFT', 256, 155);
    ctx.fillStyle = '#fb923c';
    ctx.font = 'bold 17px monospace';
    ctx.fillText('TECH-MC PRO', 256, 180);

    // Tiny metal rivets
    ctx.fillStyle = '#cbd5e1';
    for (const [rx, ry] of [[40, 240], [472, 240], [40, 462], [472, 462]]) {
      ctx.beginPath(); ctx.arc(rx, ry, 7, 0, Math.PI * 2); ctx.fill();
    }
  } else {
    // Pocket stitch divisions for side/front lower apron
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 5;
    for (const px of [128, 256, 384]) {
      ctx.beginPath(); ctx.moveTo(px, 224); ctx.lineTo(px, 492); ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createTabletScreenTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 384;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#0b1220';
  ctx.fillRect(0, 0, 384, 256);

  // Header OS bar
  ctx.fillStyle = '#0284c7';
  ctx.fillRect(0, 0, 384, 38);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 17px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('FIELDCRAFT OS  •  WO-01', 14, 25);

  // Status chips
  ctx.fillStyle = '#15803d';
  ctx.fillRect(14, 52, 98, 24);
  ctx.fillStyle = '#dcfce7';
  ctx.font = 'bold 12px monospace';
  ctx.fillText('24SCA536', 28, 68);

  ctx.fillStyle = '#9a3412';
  ctx.fillRect(122, 52, 100, 24);
  ctx.fillStyle = '#ffedd5';
  ctx.fillText('R-454B A2L', 132, 68);

  ctx.fillStyle = '#1e293b';
  ctx.fillRect(232, 52, 138, 24);
  ctx.fillStyle = '#7dd3fc';
  ctx.fillText('240V 1-PH 60Hz', 242, 68);

  // Simulated work order rows
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(14, 90, 356, 98);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.strokeRect(14, 90, 356, 98);
  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 13px monospace';
  ctx.fillText('SERVICE CHECKLIST', 26, 114);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '12px monospace';
  ctx.fillText('✓ Tool bag staged on pad', 26, 138);
  ctx.fillText('○ Pull 60A disc & LOTO', 26, 158);
  ctx.fillText('○ Live-Dead-Live verified', 26, 178);

  // Open button footer
  ctx.fillStyle = '#0ea5e9';
  ctx.fillRect(14, 202, 356, 40);
  ctx.fillStyle = '#082f49';
  ctx.font = 'bold 16px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TAP OR PRESS [T] TO OPEN TABLET', 192, 228);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function mergeUvGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const clones = geos.map((raw) => {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    if (g.getAttribute('color')) g.deleteAttribute('color');
    return g;
  });
  const merged = mergeGeometries(clones, false);
  clones.forEach((c) => c.dispose());
  if (!merged) {
    throw new Error('mergeUvGeometries failed: incompatible attributes');
  }
  return merged;
}

/**
 * Tactile 3D "Set Down Your Tool Bag" actor (budget-friendly draw calls):
 * - Ground placement snap ring
 * - Textured hollow open-front 1200D Cordura bag + molded base pan + hinged stitched flap
 * - 4 distinct recognizable low-poly pocket tools (individual meshes toggling on equip)
 * - Anti-slip rubber mat + stainless magnetic tray (8 instanced screw slots)
 * - Rugged 3D Field Service Tablet with powered-on OS screen texture
 */
export class ToolBagActor {
  public readonly root = new THREE.Group();
  public readonly placementRing: THREE.Mesh;
  public readonly bagGroup = new THREE.Group();
  public readonly matAndDishMesh: THREE.Mesh;
  public readonly trayGroup = new THREE.Group();
  public readonly tabletMesh: THREE.Mesh;
  public readonly occluderMeshes: THREE.Object3D[] = [];

  private readonly flapPivot = new THREE.Group();
  public readonly trayScrewInst: THREE.InstancedMesh;
  private readonly trayBaseMatrices: THREE.Matrix4[] = [];
  private lastTrayMetaKey = '';
  private readonly toolMeshes: Array<{ id: string; mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial }> = [];
  private readonly glbToolMats = new Map<string, THREE.MeshStandardMaterial[]>();
  private stowedToolsBatchMesh: THREE.Mesh | null = null;
  private readonly stowedToolsBatchMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.44,
    metalness: 0.24
  });
  private lastStowedBatchKey = '';
  private lastActiveToolGlow: {
    toolId: string | null;
    meshVisible: boolean;
    matCount: number;
    emissiveIntensity: number;
  } = { toolId: null, meshVisible: false, matCount: 0, emissiveIntensity: 0 };
  private readonly zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
  private readonly _toolBox = new THREE.Box3();
  private readonly bagBodyTex: THREE.CanvasTexture;
  private readonly bagFlapTex: THREE.CanvasTexture;
  private readonly tabletScreenTex: THREE.CanvasTexture;
  private readonly tabletScreenMat: THREE.MeshStandardMaterial;
  private readonly contactShadowMesh: THREE.Mesh;
  private readonly contactShadowMat: THREE.MeshBasicMaterial;
  private contactShadowsEnabled = false;
  private lastBagPlaced = false;
  private lastBagOpen = false;
  private lastToolVisibility: Array<{ id: string; visible: boolean; clickable: boolean }> = [];
  private openProgress = 0;
  private lastTrayCount = -1;
  private readonly trayWorldPos = new THREE.Vector3(-0.22, 0.02, 0.72);
  private highlightKey: string | null = null;
  private highlightColorHex = '#00E5FF';
  private highlightBrightness = 1.0;
  private baseTabletEmissive = 0;
  private glbAssets: LoadedGlbAsset[] = [];
  private proceduralFrameMesh!: THREE.Mesh;
  private proceduralShellMesh!: THREE.Mesh;
  private proceduralFlapMesh!: THREE.Mesh;
  private readonly flapHighlightMats: THREE.MeshStandardMaterial[] = [];
  private proceduralTabMesh!: THREE.Mesh;
  private glbToolMap = new Map<string, THREE.Object3D>();
  private glbLoadedCount = 0;
  private bagStationMerged = false;

  constructor() {
    this.root.name = 'TOOL_BAG_ROOT';

    this.bagBodyTex = createBagFabricTexture(false);
    this.bagFlapTex = createBagFabricTexture(true);
    this.tabletScreenTex = createTabletScreenTexture();

    // Ground placement ring (visible before player sets bag down)
    const ringGeo = new THREE.RingGeometry(0.18, 0.23, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.85,
      depthTest: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      side: THREE.DoubleSide
    });
    this.placementRing = new THREE.Mesh(ringGeo, ringMat);
    this.placementRing.position.set(-0.58, 0.008, 0.72);
    this.placementRing.userData = { kind: 'bag_ring', label: 'Set Down Tool Bag' };
    // Filled invisible interior disc so clicking anywhere ON or INSIDE the circle sets down the bag
    const hitDiscGeo = new THREE.CircleGeometry(0.24, 24);
    hitDiscGeo.rotateX(-Math.PI / 2);
    const hitDiscMat = new THREE.MeshBasicMaterial({
      visible: false,
      side: THREE.DoubleSide
    });
    const hitDisc = new THREE.Mesh(hitDiscGeo, hitDiscMat);
    hitDisc.position.y = 0.001;
    hitDisc.userData = { kind: 'bag_ring', label: 'Set Down Tool Bag' };
    this.placementRing.add(hitDisc);
    this.root.add(this.placementRing);

    // Merged rubber work mat with anti-slip tread ribs + stainless magnetic tray dish (1 DC!)
    const matParts: Array<{ geo: THREE.BufferGeometry; color: number; matrix?: THREE.Matrix4 }> = [];
    const matTemp: THREE.BufferGeometry[] = [];
    const addMat = (g: THREE.BufferGeometry, color: number, x: number, y: number, z: number) => {
      matTemp.push(g);
      matParts.push({ geo: g, color, matrix: new THREE.Matrix4().makeTranslation(x, y, z) });
    };
    addMat(new THREE.BoxGeometry(0.58, 0.008, 0.42), 0x1e293b, -0.34, 0.004, 0.76);
    for (let i = 0; i < 6; i++) {
      addMat(new THREE.BoxGeometry(0.52, 0.003, 0.008), 0x334155, -0.34, 0.009, 0.60 + i * 0.064);
    }
    addMat(new THREE.CylinderGeometry(0.075, 0.068, 0.022, 24), 0xcbd5e1, -0.22, 0.019, 0.72);
    addMat(new THREE.CylinderGeometry(0.062, 0.060, 0.006, 20), 0x94a3b8, -0.22, 0.029, 0.72);
    this.matAndDishMesh = new THREE.Mesh(
      mergeVertexColoredParts(matParts),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.32 })
    );
    matTemp.forEach((g) => g.dispose());
    this.matAndDishMesh.castShadow = false;
    this.matAndDishMesh.receiveShadow = true;
    this.matAndDishMesh.visible = false;
    this.root.add(this.matAndDishMesh);

    // Bag assembly
    this.bagGroup.position.set(-0.58, 0.0, 0.72);
    this.bagGroup.rotation.y = 0.45;
    this.bagGroup.visible = false;

    // 1. Structural frame: molded polypropylene base pan, piping, divider, D-rings, arched padded handle (1 DC!)
    const bagTemp: THREE.BufferGeometry[] = [];
    const bagParts: Array<{ geo: THREE.BufferGeometry; color: number; matrix?: THREE.Matrix4 }> = [];
    const addBag = (
      geo: THREE.BufferGeometry,
      color: number,
      x: number,
      y: number,
      z: number,
      rx = 0,
      ry = 0,
      rz = 0
    ) => {
      bagTemp.push(geo);
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
        new THREE.Vector3(1, 1, 1)
      );
      bagParts.push({ geo, color, matrix: m });
    };
    addBag(new THREE.BoxGeometry(0.34, 0.042, 0.22), 0x0f172a, 0, 0.021, 0);
    addBag(new THREE.BoxGeometry(0.346, 0.012, 0.226), 0x1e293b, 0, 0.044, 0);
    // Dark interior pocket floor & rear divider ridge
    addBag(new THREE.BoxGeometry(0.28, 0.012, 0.14), 0x111827, 0, 0.052, 0.02);
    addBag(new THREE.BoxGeometry(0.31, 0.036, 0.028), 0x1e293b, 0, 0.242, -0.024);
    // Signature amber/orange bottom & top piping trims
    addBag(new THREE.BoxGeometry(0.328, 0.012, 0.204), 0xf97316, 0, 0.054, 0);
    addBag(new THREE.BoxGeometry(0.326, 0.010, 0.092), 0xf97316, 0, 0.238, -0.055);
    // Metallic shoulder-strap D-rings
    addBag(new THREE.TorusGeometry(0.015, 0.004, 6, 12), 0xcbd5e1, -0.165, 0.22, -0.02, 0, Math.PI / 2, 0);
    addBag(new THREE.TorusGeometry(0.015, 0.004, 6, 12), 0xcbd5e1, 0.165, 0.22, -0.02, 0, Math.PI / 2, 0);
    // Arched padded ergonomic handle with riser struts & brushed steel end collars
    addBag(new THREE.CylinderGeometry(0.009, 0.009, 0.055, 8), 0x1e293b, -0.09, 0.268, -0.024);
    addBag(new THREE.CylinderGeometry(0.009, 0.009, 0.055, 8), 0x1e293b, 0.09, 0.268, -0.024);
    addBag(new THREE.CylinderGeometry(0.015, 0.015, 0.195, 10), 0xf97316, 0, 0.294, -0.024, 0, 0, Math.PI / 2);
    addBag(new THREE.CylinderGeometry(0.0165, 0.0165, 0.012, 10), 0xcbd5e1, -0.092, 0.294, -0.024, 0, 0, Math.PI / 2);
    addBag(new THREE.CylinderGeometry(0.0165, 0.0165, 0.012, 10), 0xcbd5e1, 0.092, 0.294, -0.024, 0, 0, Math.PI / 2);

    const frameGeo = mergeVertexColoredParts(bagParts);
    bagTemp.forEach((g) => g.dispose());
    const frameMesh = new THREE.Mesh(
      frameGeo,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 })
    );
    this.proceduralFrameMesh = frameMesh;
    frameMesh.castShadow = false;
    frameMesh.receiveShadow = true;
    frameMesh.userData = { kind: 'tool_bag', label: 'Tool Bag (Click to open/close)' };
    this.occluderMeshes.push(frameMesh);
    this.bagGroup.add(frameMesh);

    // 2. Hollow U-shaped UV-mapped 1200D Cordura shell (open front pocket bay reveals tools cleanly! 1 DC!)
    const shellTemps: THREE.BufferGeometry[] = [];
    const pushShell = (w: number, h: number, d: number, x: number, y: number, z: number) => {
      const g = new THREE.BoxGeometry(w, h, d);
      g.translate(x, y, z);
      shellTemps.push(g);
    };
    // Rear padded wall
    pushShell(0.32, 0.20, 0.085, 0, 0.145, -0.055);
    // Left & right gusseted side walls + outer side pockets
    pushShell(0.028, 0.20, 0.115, -0.146, 0.145, 0.038);
    pushShell(0.028, 0.20, 0.115, 0.146, 0.145, 0.038);
    pushShell(0.018, 0.12, 0.115, -0.168, 0.115, 0.0);
    pushShell(0.018, 0.12, 0.115, 0.168, 0.115, 0.0);
    // Lower front pocket apron (leaves upper front bay completely open!)
    pushShell(0.312, 0.095, 0.022, 0, 0.094, 0.086);

    const shellGeo = mergeUvGeometries(shellTemps);
    shellTemps.forEach((g) => g.dispose());
    const shellMesh = new THREE.Mesh(
      shellGeo,
      new THREE.MeshStandardMaterial({ map: this.bagBodyTex, roughness: 0.88, metalness: 0.04 })
    );
    this.proceduralShellMesh = shellMesh;
    shellMesh.castShadow = true;
    shellMesh.receiveShadow = true;
    shellMesh.userData = { kind: 'tool_bag', label: 'Tool Bag (Click to open/close)' };
    this.occluderMeshes.push(shellMesh);
    this.bagGroup.add(shellMesh);

    // 3. Hinged clamshell front flap with woven Cordura, zipper & FIELDCRAFT badge (1 DC!)
    this.flapPivot.position.set(0, 0.048, 0.102);
    const flapMat = new THREE.MeshStandardMaterial({ map: this.bagFlapTex, roughness: 0.86, metalness: 0.06 });
    this.flapHighlightMats.push(flapMat);
    const flap = new THREE.Mesh(
      new THREE.BoxGeometry(0.315, 0.188, 0.018),
      flapMat
    );
    this.proceduralFlapMesh = flap;
    flap.position.y = 0.094;
    flap.castShadow = false;
    flap.userData = { kind: 'tool_bag', label: 'Tool Bag Flap (Click to open/close)' };
    this.occluderMeshes.push(flap);
    this.flapPivot.add(flap);
    this.bagGroup.add(this.flapPivot);

    // 4. Four distinct, recognizable low-poly pocket tools standing upright in the open bay (individual mats for clean tutorial glow!)
    const makeTool = (
      id: string,
      label: string,
      pos: [number, number, number],
      partsBuilder: (add: (g: THREE.BufferGeometry, color: number, x: number, y: number, z: number, rx?: number, ry?: number, rz?: number) => void) => void
    ) => {
      const temps: THREE.BufferGeometry[] = [];
      const parts: Array<{ geo: THREE.BufferGeometry; color: number; matrix?: THREE.Matrix4 }> = [];
      const add = (g: THREE.BufferGeometry, color: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
        temps.push(g);
        const m = new THREE.Matrix4().compose(
          new THREE.Vector3(x, y, z),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
          new THREE.Vector3(1, 1, 1)
        );
        parts.push({ geo: g, color, matrix: m });
      };
      partsBuilder(add);
      const geo = mergeVertexColoredParts(parts);
      temps.forEach((g) => g.dispose());
      const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.28 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(pos[0], pos[1], pos[2]);
      mesh.castShadow = false;
      mesh.visible = false;
      mesh.userData = { kind: 'bag_tool', toolId: id, label };
      this.toolMeshes.push({ id, mesh, mat });
      this.bagGroup.add(mesh);
    };

    // Tool A: 5/16" Magnetic Hex Nut Driver (Klein-style cushioned yellow/black grip + steel shaft + hex socket)
    makeTool('driver_manual_5_16', '5/16" Nut Driver', [-0.102, 0.088, 0.032], (add) => {
      add(new THREE.CylinderGeometry(0.015, 0.014, 0.088, 10), 0xfacc15, 0, 0.044, 0);
      add(new THREE.CylinderGeometry(0.016, 0.016, 0.018, 10), 0x18181b, 0, 0.022, 0);
      add(new THREE.SphereGeometry(0.015, 10, 8), 0x18181b, 0, 0.088, 0);
      add(new THREE.CylinderGeometry(0.005, 0.005, 0.082, 8), 0xcbd5e1, 0, 0.128, 0);
      add(new THREE.CylinderGeometry(0.009, 0.009, 0.020, 6), 0x64748b, 0, 0.168, 0);
    });

    // Tool B: Klein MM325 Multimeter (orange rubber holster, dark body, sage LCD, rotary dial, banana jacks)
    makeTool('meter_klein_mm325', 'Klein MM325 Multimeter', [-0.034, 0.092, 0.028], (add) => {
      add(new THREE.BoxGeometry(0.056, 0.118, 0.028), 0xf97316, 0, 0.059, 0);
      add(new THREE.BoxGeometry(0.048, 0.108, 0.030), 0x1f2937, 0, 0.059, 0.002);
      add(new THREE.BoxGeometry(0.038, 0.028, 0.004), 0xbcd3c3, 0, 0.088, 0.017);
      add(new THREE.CylinderGeometry(0.015, 0.015, 0.008, 12), 0x0f172a, 0, 0.050, 0.018, Math.PI / 2, 0, 0);
      add(new THREE.BoxGeometry(0.004, 0.024, 0.006), 0xf8fafc, 0, 0.050, 0.022, 0, 0, 0.45);
      add(new THREE.CylinderGeometry(0.004, 0.004, 0.006, 8), 0xdc2626, -0.011, 0.022, 0.017, Math.PI / 2, 0, 0);
      add(new THREE.CylinderGeometry(0.004, 0.004, 0.006, 8), 0x0f172a, 0.011, 0.022, 0.017, Math.PI / 2, 0, 0);
    });

    // Tool C: Yellow Jacket Dual-Gauge Manifold (forged brass block, blue/red circular gauges, white dials, handwheels)
    makeTool('manifold_yj_42004', 'Yellow Jacket Manifold', [0.036, 0.095, 0.024], (add) => {
      add(new THREE.BoxGeometry(0.058, 0.024, 0.022), 0xd9a441, 0, 0.038, 0);
      // Low (Blue) & High (Red) circular gauge cans + white faces
      add(new THREE.CylinderGeometry(0.018, 0.018, 0.014, 14), 0x2563eb, -0.019, 0.072, 0, Math.PI / 2, 0, 0);
      add(new THREE.CylinderGeometry(0.014, 0.014, 0.016, 14), 0xf8fafc, -0.019, 0.072, 0.001, Math.PI / 2, 0, 0);
      add(new THREE.CylinderGeometry(0.018, 0.018, 0.014, 14), 0xdc2626, 0.019, 0.072, 0, Math.PI / 2, 0, 0);
      add(new THREE.CylinderGeometry(0.014, 0.014, 0.016, 14), 0xf8fafc, 0.019, 0.072, 0.001, Math.PI / 2, 0, 0);
      // Mini side handwheels & hanging hook
      add(new THREE.CylinderGeometry(0.008, 0.008, 0.012, 8), 0x1d4ed8, -0.034, 0.038, 0, 0, 0, Math.PI / 2);
      add(new THREE.CylinderGeometry(0.008, 0.008, 0.012, 8), 0xb91c1c, 0.034, 0.038, 0, 0, 0, Math.PI / 2);
      add(new THREE.TorusGeometry(0.010, 0.0025, 6, 10, Math.PI), 0xcbd5e1, 0, 0.095, 0);
    });

    // Tool D: Big Blu Leak Soap Squeeze Bottle (cyan cylinder, white band, navy stripe, screw cap, angled nozzle)
    makeTool('leak_big_blu', 'Big Blu Soap Bubbles', [0.104, 0.088, 0.032], (add) => {
      add(new THREE.CylinderGeometry(0.021, 0.021, 0.086, 14), 0x06b6d4, 0, 0.043, 0);
      add(new THREE.CylinderGeometry(0.0218, 0.0218, 0.036, 14), 0xf8fafc, 0, 0.045, 0);
      add(new THREE.CylinderGeometry(0.0222, 0.0222, 0.010, 14), 0x0369a1, 0, 0.056, 0);
      add(new THREE.CylinderGeometry(0.010, 0.020, 0.022, 12), 0x06b6d4, 0, 0.096, 0);
      add(new THREE.CylinderGeometry(0.011, 0.011, 0.016, 10), 0xf1f5f9, 0, 0.112, 0);
      add(new THREE.CylinderGeometry(0.003, 0.005, 0.028, 8), 0xf1f5f9, 0.008, 0.128, 0, 0, 0, -0.35);
    });

    this.root.add(this.bagGroup);

    // 8 Instanced Magnetic Parts Tray Screw Slots (1 draw call!)
    this.trayGroup.position.set(-0.22, 0.008, 0.72);
    this.trayGroup.visible = false;

    const dummy = new THREE.Object3D();
    const screwGeo = new THREE.CylinderGeometry(0.007, 0.007, 0.014, 6);
    const screwMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.9 });
    this.trayScrewInst = new THREE.InstancedMesh(screwGeo, screwMat, 8);
    this.trayScrewInst.frustumCulled = false;
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      dummy.position.set(Math.cos(ang) * 0.036, 0.026, Math.sin(ang) * 0.036);
      dummy.rotation.set(0, 0, Math.PI / 2.2);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      this.trayBaseMatrices.push(dummy.matrix.clone());
      this.trayScrewInst.setMatrixAt(i, this.zeroMatrix);
    }
    this.trayScrewInst.instanceMatrix.needsUpdate = true;
    this.trayGroup.add(this.trayScrewInst);
    this.root.add(this.trayGroup);

    // 3D Rugged Field Service Tablet resting on work mat with corner bumpers + crisp OS screen texture
    const tabParts: Array<{ geo: THREE.BufferGeometry; color: number; matrix?: THREE.Matrix4 }> = [];
    const tabTemp: THREE.BufferGeometry[] = [];
    const addTab = (g: THREE.BufferGeometry, color: number, x: number, y: number, z: number) => {
      tabTemp.push(g);
      tabParts.push({ geo: g, color, matrix: new THREE.Matrix4().makeTranslation(x, y, z) });
    };
    addTab(new THREE.BoxGeometry(0.168, 0.014, 0.116), 0x0f172a, 0, 0, 0);
    for (const bx of [-0.080, 0.080]) {
      for (const bz of [-0.054, 0.054]) {
        addTab(new THREE.BoxGeometry(0.022, 0.018, 0.022), 0x334155, bx, 0, bz);
      }
    }
    const tabGeo = mergeVertexColoredParts(tabParts);
    tabTemp.forEach((g) => g.dispose());
    this.tabletMesh = new THREE.Mesh(
      tabGeo,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, metalness: 0.18 })
    );
    this.proceduralTabMesh = this.tabletMesh;
    this.tabletMesh.position.set(-0.20, 0.016, 0.875);
    this.tabletMesh.rotation.set(0.06, -0.14, 0);
    this.tabletMesh.castShadow = false;
    this.tabletMesh.visible = false;
    this.tabletMesh.userData = {
      kind: 'service_tablet',
      label: 'Field Service Tablet (Click or press T)'
    };

    const tabScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.144, 0.094),
      new THREE.MeshStandardMaterial({
        map: this.tabletScreenTex,
        emissive: new THREE.Color(0xffffff),
        emissiveMap: this.tabletScreenTex,
        emissiveIntensity: 0,
        roughness: 0.28,
        metalness: 0.05
      })
    );
    this.tabletScreenMat = tabScreen.material as THREE.MeshStandardMaterial;
    tabScreen.rotation.x = -Math.PI / 2;
    tabScreen.position.y = 0.008;
    tabScreen.userData = this.tabletMesh.userData;
    this.tabletMesh.add(tabScreen);
    this.root.add(this.tabletMesh);

    // Subtle feathered contact shadow quad beneath tool bag & rubber work mat (outside raycast bagGroup!)
    const csGeo = new THREE.PlaneGeometry(0.96, 0.64);
    csGeo.rotateX(-Math.PI / 2);
    this.contactShadowMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0.48,
      depthWrite: false
    });
    this.contactShadowMesh = new THREE.Mesh(csGeo, this.contactShadowMat);
    this.contactShadowMesh.position.set(-0.42, 0.0012, 0.75);
    this.contactShadowMesh.visible = false;
    this.root.add(this.contactShadowMesh);
  }

  public applyGraphicsTier(config: ResolvedGraphicsConfig, microMaps: MicroMapSet): void {
    this.contactShadowsEnabled = config.useContactShadows;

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

    this.baseTabletEmissive = config.useEmissiveGlow ? 0.18 : 0;
    if (this.highlightKey !== 'tablet') {
      this.tabletScreenMat.emissiveIntensity = this.baseTabletEmissive;
    }

    if (config.useContactShadows && this.contactShadowMat.map !== microMaps.contactShadowTex) {
      this.contactShadowMat.map = microMaps.contactShadowTex;
      this.contactShadowMat.needsUpdate = true;
    }
    this.contactShadowMesh.visible = this.contactShadowsEnabled && this.lastBagPlaced;
  }

  private resolveHighlightToolId(key: string | null): string | null {
    if (key === 'bag_tool_driver') return 'driver_manual_5_16';
    if (key === 'bag_tool_meter') return 'meter_klein_mm325';
    if (key === 'bag_tool_manifold') return 'manifold_yj_42004';
    if (key === 'bag_tool_soap') return 'leak_big_blu';
    return null;
  }

  public getToolWorldPos(key: string, out: THREE.Vector3): boolean {
    const toolId = this.resolveHighlightToolId(key);
    if (!toolId) return false;
    const glb = this.glbToolMap.get(toolId);
    const proc = this.toolMeshes.find((t) => t.id === toolId)?.mesh;
    const target = glb ?? proc;
    if (!target || !this.bagGroup.visible) return false;
    target.updateWorldMatrix(true, true);
    this._toolBox.setFromObject(target);
    if (!this._toolBox.isEmpty()) {
      this._toolBox.getCenter(out);
    } else {
      target.getWorldPosition(out);
    }
    return true;
  }

  public getToolLabelAnchorWorldPos(key: string, out: THREE.Vector3): boolean {
    const toolId = this.resolveHighlightToolId(key);
    if (!toolId) return false;
    const glb = this.glbToolMap.get(toolId);
    const proc = this.toolMeshes.find((t) => t.id === toolId)?.mesh;
    const target = glb ?? proc;
    if (!target || !this.bagGroup.visible) return false;
    target.updateWorldMatrix(true, true);
    this._toolBox.setFromObject(target);
    if (!this._toolBox.isEmpty()) {
      out.set(
        (this._toolBox.min.x + this._toolBox.max.x) * 0.5,
        this._toolBox.max.y + 0.024,
        (this._toolBox.min.z + this._toolBox.max.z) * 0.5
      );
    } else {
      target.getWorldPosition(out);
      out.y += 0.14;
    }
    return true;
  }

  public reset(): void {
    this.lastBagPlaced = false;
    this.lastBagOpen = false;
    this.lastToolVisibility = [];
    this.lastStowedBatchKey = '';
    if (this.stowedToolsBatchMesh) {
      this.stowedToolsBatchMesh.visible = false;
    }
    this.openProgress = 0;
    this.lastTrayCount = -1;
    this.lastTrayMetaKey = '';
    this.highlightKey = null;
    this.flapPivot.rotation.x = 0;
    this.placementRing.visible = true;
    this.bagGroup.visible = false;
    this.matAndDishMesh.visible = false;
    this.trayGroup.visible = false;
    this.tabletMesh.visible = false;
    this.contactShadowMesh.visible = false;
    this.trayScrewInst.visible = false;
    for (let i = 0; i < 8; i++) {
      this.trayScrewInst.setMatrixAt(i, this.zeroMatrix);
    }
    this.trayScrewInst.instanceMatrix.needsUpdate = true;
    for (const tm of this.toolMeshes) {
      tm.mesh.visible = false;
      tm.mat.emissive.setHex(0x000000);
      tm.mat.emissiveIntensity = 0;
      const glbTool = this.glbToolMap.get(tm.id);
      if (glbTool) glbTool.visible = false;
      for (const gm of this.glbToolMats.get(tm.id) ?? []) {
        gm.emissive.setHex(0x000000);
        gm.emissiveIntensity = 0;
      }
    }
    if (this.tabletScreenMat) {
      this.tabletScreenMat.emissive.setHex(0xffffff);
      this.tabletScreenMat.emissiveIntensity = this.baseTabletEmissive;
    }
    for (const fm of this.flapHighlightMats) {
      fm.emissive.setHex(0x000000);
      fm.emissiveIntensity = 0;
    }
  }

  public setHighlightTarget(key: string | null, colorHex?: string, brightness?: number): void {
    this.highlightKey = key;
    if (colorHex) this.highlightColorHex = colorHex;
    if (typeof brightness === 'number' && Number.isFinite(brightness)) {
      this.highlightBrightness = THREE.MathUtils.clamp(brightness, 0.25, 2.0);
    }
    if (key !== 'tablet' && this.tabletScreenMat) {
      this.tabletScreenMat.emissive.setHex(0xffffff);
      this.tabletScreenMat.emissiveIntensity = this.baseTabletEmissive;
    }
    for (const fm of this.flapHighlightMats) {
      if (key === 'bag_body' && this.lastBagPlaced && !this.lastBagOpen) {
        fm.emissive.set(this.highlightColorHex);
        fm.emissiveIntensity = 0.26 * this.highlightBrightness;
      } else {
        fm.emissive.setHex(0x000000);
        fm.emissiveIntensity = 0;
      }
    }
    const targetToolId = this.resolveHighlightToolId(key);
    const previewPulse = 0.62 * this.highlightBrightness;
    for (const tm of this.toolMeshes) {
      const gmats = this.glbToolMats.get(tm.id) ?? [];
      if (this.lastBagOpen && tm.id === targetToolId) {
        tm.mat.emissive.set(this.highlightColorHex);
        tm.mat.emissiveIntensity = previewPulse;
        for (const gm of gmats) {
          gm.emissive.set(this.highlightColorHex);
          gm.emissiveIntensity = previewPulse;
        }
      } else {
        tm.mat.emissive.setHex(0x000000);
        tm.mat.emissiveIntensity = 0;
        for (const gm of gmats) {
          gm.emissive.setHex(0x000000);
          gm.emissiveIntensity = 0;
        }
      }
    }
  }

  private rebuildStowedToolsBatch(stowedIds: readonly string[]): void {
    const useGlb = this.glbToolMap.size > 0;
    const parts: Array<{ geo: THREE.BufferGeometry; color?: THREE.Color; matrix?: THREE.Matrix4 }> = [];
    this.bagGroup.updateWorldMatrix(true, true);
    const invBagWorld = new THREE.Matrix4().copy(this.bagGroup.matrixWorld).invert();

    for (const id of stowedIds) {
      if (useGlb) {
        const tn = this.glbToolMap.get(id);
        if (!tn) continue;
        tn.updateWorldMatrix(true, true);
        tn.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh)) return;
          const rel = new THREE.Matrix4().multiplyMatrices(invBagWorld, obj.matrixWorld);
          const hasVC = Boolean(obj.geometry.getAttribute('color'));
          const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
          const col =
            !hasVC && (mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshBasicMaterial)
              ? mat.color.clone()
              : undefined;
          parts.push({ geo: obj.geometry, color: col, matrix: rel });
        });
      } else {
        const tm = this.toolMeshes.find((t) => t.id === id);
        if (!tm) continue;
        tm.mesh.updateMatrix();
        parts.push({ geo: tm.mesh.geometry, matrix: tm.mesh.matrix.clone() });
      }
    }

    if (parts.length === 0) {
      if (this.stowedToolsBatchMesh) {
        this.stowedToolsBatchMesh.visible = false;
      }
      return;
    }

    const merged = mergeVertexColoredParts(parts);
    if (!this.stowedToolsBatchMesh) {
      this.stowedToolsBatchMesh = new THREE.Mesh(merged, this.stowedToolsBatchMat);
      this.stowedToolsBatchMesh.name = 'BagStowedTools_Merged';
      this.stowedToolsBatchMesh.castShadow = false;
      this.stowedToolsBatchMesh.userData = {
        kind: 'tool_bag',
        label: 'Tool Bag (Click to open/close)'
      };
      this.bagGroup.add(this.stowedToolsBatchMesh);
    } else {
      this.stowedToolsBatchMesh.geometry.dispose();
      this.stowedToolsBatchMesh.geometry = merged;
    }
  }

  public getBagToolsVisibility(): {
    bagPlaced: boolean;
    bagOpen: boolean;
    tools: Array<{ id: string; visible: boolean; clickable: boolean }>;
  } {
    const tools =
      this.lastToolVisibility.length > 0
        ? this.lastToolVisibility.map((t) => ({ ...t }))
        : this.toolMeshes.map((tm) => {
            const glbTool = this.glbToolMap.get(tm.id);
            const visible = Boolean(this.bagGroup.visible && (glbTool ? glbTool.visible : tm.mesh.visible));
            return {
              id: tm.id,
              visible,
              clickable: visible && this.lastBagPlaced && this.lastBagOpen
            };
          });
    return {
      bagPlaced: this.lastBagPlaced,
      bagOpen: this.lastBagOpen,
      tools
    };
  }

  public getActiveToolGlowInfo(): {
    toolId: string | null;
    meshVisible: boolean;
    matCount: number;
    emissiveIntensity: number;
    colorHex: string;
  } {
    return { ...this.lastActiveToolGlow, colorHex: this.highlightColorHex };
  }

  public update(
    dt: number,
    elapsed: number,
    state: {
      bagPlaced: boolean;
      bagOpen: boolean;
      activeToolId: string | null;
      trayScrewCount: number;
    },
    cameraPos?: THREE.Vector3,
    lodScale = 1.0,
    settledTrayMask?: number,
    traySlotScrewIds?: ReadonlyArray<string | null>,
    deployed?: { meter: boolean; manifold: boolean }
  ): void {
    this.placementRing.visible = !state.bagPlaced;
    if (!state.bagPlaced) {
      const s = 1 + Math.sin(elapsed * 4) * 0.08;
      this.placementRing.scale.set(s, s, 1);
    }

    this.bagGroup.visible = state.bagPlaced;
    this.matAndDishMesh.visible = state.bagPlaced && !this.bagStationMerged;
    this.trayGroup.visible = state.bagPlaced;
    this.tabletMesh.visible = state.bagPlaced;
    this.lastBagPlaced = state.bagPlaced;
    this.lastBagOpen = state.bagOpen;
    const bagNear = !cameraPos || cameraPos.distanceTo(this.bagGroup.position) <= (state.bagOpen ? 3.8 : 1.75);
    this.contactShadowMesh.visible = this.contactShadowsEnabled && state.bagPlaced && !bagNear;

    const targetOpen = state.bagOpen ? 1 : 0;
    this.openProgress += (targetOpen - this.openProgress) * Math.min(1, dt * 8);
    this.flapPivot.rotation.x = this.openProgress * 1.62;

    if (this.highlightKey === 'tablet' && state.bagPlaced && this.tabletScreenMat) {
      this.tabletScreenMat.emissive.set(this.highlightColorHex);
      this.tabletScreenMat.emissiveIntensity = (0.35 + Math.sin(elapsed * 5.2) * 0.25) * this.highlightBrightness;
    }
    const glowFlap = this.highlightKey === 'bag_body' && state.bagPlaced && !state.bagOpen;
    for (const fm of this.flapHighlightMats) {
      if (glowFlap) {
        fm.emissive.set(this.highlightColorHex);
        fm.emissiveIntensity = (0.22 + Math.sin(elapsed * 5.2) * 0.14) * this.highlightBrightness;
      } else if (fm.emissiveIntensity !== 0) {
        fm.emissive.setHex(0x000000);
        fm.emissiveIntensity = 0;
      }
    }

    // Open-top tool bag invariant: keep every stowed pocket tool visually rendered whenever
    // bagPlaced === true, regardless of whether the front flap is open or closed (only hide when
    // equipped/deployed). When the flap is closed (!bagOpen), batch all stowed tools into 1 DC
    // (BagStowedTools_Merged, -3 DC) since clicking/glowing individual tools is gated on bagOpen.
    const bagContentsVisible = state.bagPlaced;
    const useBatchedClosed = bagContentsVisible && !state.bagOpen;
    const glowToolId = this.resolveHighlightToolId(this.highlightKey);
    const toolPulse = (0.60 + Math.sin(elapsed * 5.6) * 0.36) * this.highlightBrightness;
    this.lastActiveToolGlow = { toolId: glowToolId, meshVisible: false, matCount: 0, emissiveIntensity: 0 };
    const visSnapshot: Array<{ id: string; visible: boolean; clickable: boolean }> = [];
    const stowedIds: string[] = [];
    for (const tm of this.toolMeshes) {
      const matchesDriver = tm.id === 'driver_manual_5_16' && state.activeToolId?.startsWith('driver_');
      const matchesMeter = tm.id === 'meter_klein_mm325' && (state.activeToolId?.startsWith('meter_') || !!deployed?.meter);
      const matchesManifold = tm.id === 'manifold_yj_42004' && (state.activeToolId?.startsWith('manifold_') || !!deployed?.manifold);
      const matchesLeak =
        tm.id === 'leak_big_blu' &&
        (state.activeToolId?.startsWith('leak_') || state.activeToolId?.startsWith('thermal_'));
      const vis = bagContentsVisible && !(matchesDriver || matchesMeter || matchesManifold || matchesLeak);
      if (vis) stowedIds.push(tm.id);
      const glbTool = this.glbToolMap.get(tm.id);
      const showIndividual = vis && !useBatchedClosed;
      tm.mesh.visible = glbTool ? false : showIndividual;
      if (glbTool) glbTool.visible = showIndividual;
      const gmats = this.glbToolMats.get(tm.id) ?? [];
      visSnapshot.push({
        id: tm.id,
        visible: vis,
        clickable: vis && state.bagPlaced && state.bagOpen
      });

      if (showIndividual && state.bagOpen && tm.id === glowToolId) {
        tm.mat.emissive.set(this.highlightColorHex);
        tm.mat.emissiveIntensity = toolPulse;
        for (const gm of gmats) {
          gm.emissive.set(this.highlightColorHex);
          gm.emissiveIntensity = toolPulse;
        }
        this.lastActiveToolGlow = {
          toolId: tm.id,
          meshVisible: vis,
          matCount: glbTool ? gmats.length : 1,
          emissiveIntensity: toolPulse
        };
      } else {
        tm.mat.emissive.setHex(0x000000);
        tm.mat.emissiveIntensity = 0;
        for (const gm of gmats) {
          gm.emissive.setHex(0x000000);
          gm.emissiveIntensity = 0;
        }
      }
    }
    this.lastToolVisibility = visSnapshot;

    if (useBatchedClosed && stowedIds.length > 0) {
      const batchKey = `${this.glbToolMap.size > 0 ? 'glb' : 'proc'}|${stowedIds.join(',')}`;
      if (batchKey !== this.lastStowedBatchKey) {
        this.lastStowedBatchKey = batchKey;
        this.rebuildStowedToolsBatch(stowedIds);
      }
      if (this.stowedToolsBatchMesh) {
        this.stowedToolsBatchMesh.visible = true;
      }
    } else if (this.stowedToolsBatchMesh) {
      this.stowedToolsBatchMesh.visible = false;
    }

    // Never issue a draw call for an empty magnetic screw tray instanced mesh
    const hasSettledScrews =
      settledTrayMask !== undefined ? settledTrayMask !== 0 : state.trayScrewCount > 0;
    if (state.bagPlaced) {
      this.trayScrewInst.visible = hasSettledScrews;
    } else {
      this.trayScrewInst.visible = false;
    }
    void lodScale;

    // Sync clickable per-instance metadata so clicking a loose screw in the tray reinstalls it
    if (traySlotScrewIds) {
      const metaKey = traySlotScrewIds.map((s) => s ?? '').join('|');
      if (metaKey !== this.lastTrayMetaKey) {
        this.lastTrayMetaKey = metaKey;
        this.trayScrewInst.userData = {
          instanceMeta: traySlotScrewIds.map((screwId, idx) =>
            screwId
              ? {
                  kind: 'tray_screw',
                  traySlot: idx,
                  screwId,
                  panelKey: screwId.startsWith('SCREW_TOP') ? 'top' : 'elec',
                  label: `Loose ${screwId.startsWith('SCREW_TOP') ? '1/4"' : '5/16"'} Screw (${screwId}) — Click to reinstall`
                }
              : null
          )
        };
      }
    }

    // Populate magnetic tray screws strictly when settled mask (or count fallback) changes
    if (settledTrayMask !== undefined) {
      if (settledTrayMask !== this.lastTrayCount - 1000) {
        this.lastTrayCount = settledTrayMask + 1000;
        for (let i = 0; i < 8; i++) {
          const occupied = (settledTrayMask & (1 << i)) !== 0;
          this.trayScrewInst.setMatrixAt(i, occupied ? this.trayBaseMatrices[i] : this.zeroMatrix);
        }
        this.trayScrewInst.instanceMatrix.needsUpdate = true;
        this.trayScrewInst.computeBoundingSphere();
      }
    } else if (state.trayScrewCount !== this.lastTrayCount) {
      this.lastTrayCount = state.trayScrewCount;
      for (let i = 0; i < 8; i++) {
        this.trayScrewInst.setMatrixAt(i, i < state.trayScrewCount ? this.trayBaseMatrices[i] : this.zeroMatrix);
      }
      this.trayScrewInst.instanceMatrix.needsUpdate = true;
      this.trayScrewInst.computeBoundingSphere();
    }
  }

  public setScrewGeometry(geo: THREE.BufferGeometry): void {
    const oldGeo = this.trayScrewInst.geometry;
    this.trayScrewInst.geometry = geo;
    const mat = this.trayScrewInst.material as THREE.MeshStandardMaterial;
    if (geo.getAttribute('color')) {
      mat.vertexColors = true;
      mat.color.setHex(0xffffff);
      mat.needsUpdate = true;
    }
    this.trayScrewInst.computeBoundingSphere();
    oldGeo.dispose();
  }

  public async loadGlbAssets(registry: ModelRegistry): Promise<THREE.Object3D[]> {
    const added: THREE.Object3D[] = [];
    const [bagAsset, tabAsset] = await Promise.all([
      registry.getSharedGlb('veto_tool_bag'),
      registry.getSharedGlb('field_tablet')
    ]);

    if (bagAsset) {
      this.glbAssets.push(bagAsset);
      this.glbLoadedCount += 1;
      bagAsset.scene.name = 'GLB_VETO_BAG';
      const bodyNode = bagAsset.scene.getObjectByName('BAG_BODY');
      const flapNode = bagAsset.scene.getObjectByName('BAG_FLAP');
      const toolDefs: Array<[string, string, string]> = [
        ['TOOL_DRIVER', 'driver_manual_5_16', '5/16" Nut Driver'],
        ['TOOL_METER', 'meter_klein_mm325', 'Klein MM325 Multimeter'],
        ['TOOL_MANIFOLD', 'manifold_yj_42004', 'Yellow Jacket Manifold'],
        ['TOOL_SOAP', 'leak_big_blu', 'Big Blu Soap Bubbles']
      ];

      if (bodyNode) {
        // Merge GLB BAG_BODY + rubber work mat & stainless tray dish into 1 static mesh (-1 DC!)
        const bagWrap = new THREE.Group();
        bagWrap.add(bodyNode);
        const bodyGeo = extractSingleMergedGeometryFromGlb(bagWrap, false);
        this.bagGroup.updateMatrixWorld(true);
        const invBagWorld = this.bagGroup.matrixWorld.clone().invert();
        const mergeParts: Array<{ geo: THREE.BufferGeometry; matrix?: THREE.Matrix4 }> = [];
        const tempGeos: THREE.BufferGeometry[] = [];
        if (bodyGeo) {
          tempGeos.push(bodyGeo);
          mergeParts.push({ geo: bodyGeo });
        }
        if (this.matAndDishMesh?.geometry) {
          mergeParts.push({ geo: this.matAndDishMesh.geometry, matrix: invBagWorld });
        }
        if (mergeParts.length > 0) {
          const stationGeo = mergeVertexColoredParts(mergeParts);
          tempGeos.forEach((g) => g.dispose());
          const stationMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.74,
            metalness: 0.14
          });
          const stationMesh = new THREE.Mesh(stationGeo, stationMat);
          stationMesh.name = 'BagStation_Merged';
          stationMesh.castShadow = false;
          stationMesh.receiveShadow = true;
          stationMesh.userData = { kind: 'tool_bag', label: 'Tool Bag (Click to open/close)' };
          this.proceduralFrameMesh.visible = false;
          this.proceduralShellMesh.visible = false;
          this.matAndDishMesh.visible = false;
          this.bagStationMerged = true;
          this.occluderMeshes.push(stationMesh);
          this.bagGroup.add(stationMesh);
          added.push(stationMesh);
        }
      }
      if (flapNode) {
        const fRes = collapseGlbNodeToTwoBucketMeshes(flapNode, { namePrefix: 'BagFlap', metalThreshold: 1.01, matteRoughness: 0.84, matteMetalness: 0.06, castShadow: false });
        for (const fm of [fRes.matteMat, fRes.metalMat]) {
          if (fm && !this.flapHighlightMats.includes(fm)) this.flapHighlightMats.push(fm);
        }
        for (const m of fRes.meshes) {
          m.userData = { kind: 'tool_bag', label: 'Tool Bag Flap (Click to open/close)' };
          this.occluderMeshes.push(m);
          added.push(m);
        }
        // Align BAG_FLAP bottom edge to flapPivot (y = 0.048, z = 0.105) so closed flap sits flush
        // on the base pan (never underground) and open flap drops forward cleanly onto the work mat.
        flapNode.position.set(0, 0.095, 0.003);
        this.proceduralFlapMesh.visible = false;
        this.flapPivot.add(flapNode);
      }
      for (const [nodeName, toolId, label] of toolDefs) {
        const tn = bagAsset.scene.getObjectByName(nodeName);
        if (!tn) continue;
        const tRes = collapseGlbNodeToTwoBucketMeshes(tn, { namePrefix: nodeName, metalThreshold: 1.01, matteRoughness: 0.44, matteMetalness: 0.24, castShadow: false });
        const seenMat = new Set<THREE.MeshStandardMaterial>();
        const mats: THREE.MeshStandardMaterial[] = [];
        for (const m of [tRes.matteMat, tRes.metalMat]) {
          if (m && !seenMat.has(m)) {
            seenMat.add(m);
            mats.push(m);
          }
        }
        tn.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh)) return;
          const list = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const raw of list) {
            if (raw instanceof THREE.MeshStandardMaterial && !seenMat.has(raw)) {
              seenMat.add(raw);
              mats.push(raw);
            }
          }
        });
        this.glbToolMats.set(toolId, mats);
        for (const m of tRes.meshes) {
          m.userData = { kind: 'bag_tool', toolId, label };
          added.push(m);
        }
        tn.visible = this.lastBagPlaced && this.lastBagOpen;
        this.glbToolMap.set(toolId, tn);
        this.bagGroup.add(tn);
      }
      this.lastStowedBatchKey = ''; // Force batch rebuild with newly loaded GLB tool geometries
    }

    if (tabAsset) {
      this.glbAssets.push(tabAsset);
      this.glbLoadedCount += 1;
      tabAsset.scene.name = 'GLB_FIELD_TABLET';
      const cRes = collapseGlbNodeToTwoBucketMeshes(tabAsset.scene, {
        namePrefix: 'TabletChassis',
        metalThreshold: 1.01,
        matteRoughness: 0.52,
        matteMetalness: 0.16,
        castShadow: false
      });
      for (const m of cRes.meshes) {
        m.userData = { kind: 'service_tablet', label: 'Field Service Tablet (Click or press T)' };
        added.push(m);
      }
      const pMat = this.proceduralTabMesh.material as THREE.MeshStandardMaterial;
      pMat.visible = false;
      this.tabletMesh.add(tabAsset.scene);
    }

    return added;
  }

  public getGlbLoadedCount(): number {
    return this.glbLoadedCount;
  }

  public dispose(): void {
    this.bagBodyTex.dispose();
    this.bagFlapTex.dispose();
    this.tabletScreenTex.dispose();
    this.contactShadowMat.map = null;
    if (!this.stowedToolsBatchMesh) this.stowedToolsBatchMat.dispose();
    for (const a of this.glbAssets) a.dispose();
    this.glbAssets = [];
    this.glbToolMap.clear();
    this.glbToolMats.clear();
    const seenGeo = new Set<THREE.BufferGeometry>();
    const seenMats = new Set<THREE.Material>();
    this.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
        if (!seenGeo.has(obj.geometry)) {
          seenGeo.add(obj.geometry);
          obj.geometry.dispose();
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (!seenMats.has(m)) {
            seenMats.add(m);
            m.dispose();
          }
        }
      }
    });
  }
}
