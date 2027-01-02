import * as THREE from 'three';
import { SimSnapshot } from '@hvac/schema';
import { mergeVertexColoredParts, VertexColoredPart } from './meshBatcher.js';
import { MicroMapSet, ResolvedGraphicsConfig } from './graphicsPresets.js';
import {
  collapseGlbNodeToTwoBucketMeshes,
  extractSingleMergedGeometryFromGlb,
  type LoadedGlbAsset
} from './gltfLoader.js';
import type { ModelRegistry } from './modelRegistry.js';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function pressureToCanvasAngle(psig: number, maxPsi: number): number {
  const clamped = Math.max(-14.7, Math.min(maxPsi, psig));
  const minVal = maxPsi === 500 ? -14.7 : 0;
  const t = (clamped - minVal) / (maxPsi - minVal);
  // Sweep from 140 deg (bottom-left) clockwise to 400 deg (bottom-right) in canvas coords
  return THREE.MathUtils.degToRad(140 + t * 260);
}

/**
 * Purely 3D in-world interactive Manifold Gauge Set (Yellow Jacket 42004 Analog / Fieldpiece SM482V Digital)
 * hanging on the Carrier cabinet rim directly above the service valves, plus the ground-resting
 * pad service rig (Recovery Machine, Vacuum Pump, Micron Gauge, Scale + Refrigerant Cylinder).
 *
 * Optimized to strictly 5 draw calls total:
 * 1) Merged static manifold + pad rig + refrigerant cylinder
 * 2) Dynamic dial/SM482V LCD face (with smooth sweeping painted analog needles!)
 * 3) Instanced blue/red rotating handwheels
 * 4) Merged blue/red/yellow charging hoses
 * 5) Instanced illuminated pad service rig buttons
 */
export class ManifoldActor {
  public readonly root = new THREE.Group();
  public readonly interactiveMeshes: THREE.Object3D[] = [];

  private readonly staticMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.48,
    metalness: 0.30
  });
  private staticBodyMesh: THREE.Mesh | null = null;
  private digitalBodyMesh!: THREE.Mesh;
  private glbAnalogWrap: THREE.Group | null = null;
  private glbDigitalWrap: THREE.Group | null = null;
  private isDigitalActive = false;
  private readonly wheelsInst: THREE.InstancedMesh;
  private readonly rigBtnInst: THREE.InstancedMesh;
  private readonly hosesMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.55,
    metalness: 0.1
  });
  private hosesMesh: THREE.Mesh | null = null;

  private readonly dialCanvas: HTMLCanvasElement;
  private readonly dialCtx: CanvasRenderingContext2D;
  private readonly dialTex: THREE.CanvasTexture;
  private faceMesh!: THREE.Mesh;
  private faceMat!: THREE.MeshStandardMaterial;

  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];

  private lowWheelSpin = 0;
  private highWheelSpin = 0;
  private lastLowSpinDrawn = -1;
  private lastHighSpinDrawn = -1;
  private displayLowPsig = 0;
  private displayHighPsig = 0;
  private lastRefKey = '';
  private lastDialKey = '';
  private lastHosesKey = '';
  private lastRigBtnKey = '';
  private glbManifoldAsset: LoadedGlbAsset | null = null;
  private glbDigitalAsset: LoadedGlbAsset | null = null;
  private glbRigAsset: LoadedGlbAsset | null = null;
  private padRigMergedMesh: THREE.Mesh | null = null;
  private padRigCylRange: { start: number; count: number } | null = null;
  private readonly rigCenter = new THREE.Vector3(0.90, 0.08, -0.06);
  private envMapIntensity = 1.0;

  private readonly mTransform = new THREE.Matrix4().compose(
    new THREE.Vector3(0.44, 0.46, -0.28),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0)),
    new THREE.Vector3(1, 1, 1)
  );

  constructor() {
    this.root.name = 'MANIFOLD_3D_ACTOR';
    this.root.visible = false;

    const [dc, dctx] = makeCanvas(512, 288);
    this.dialCanvas = dc;
    this.dialCtx = dctx;
    this.dialTex = new THREE.CanvasTexture(dc);
    this.dialTex.colorSpace = THREE.SRGBColorSpace;
    this.dialTex.anisotropy = 4;

    this.materials.push(this.staticMat, this.hosesMat);
    this.rebuildStaticBody('R-454B');
    this.buildDigitalManifoldBody();
    this.buildGaugeFace();
    this.wheelsInst = this.buildHandwheels();
    this.rigBtnInst = this.buildPadRigButtons();
    this.syncManifoldHousingVisibility(false);
  }

  private buildDigitalManifoldBody(): void {
    const tempGeos: THREE.BufferGeometry[] = [];
    const parts: VertexColoredPart[] = [];
    const addLocal = (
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
      const localM = new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
        new THREE.Vector3(1, 1, 1)
      );
      parts.push({ geo, color, matrix: new THREE.Matrix4().multiplyMatrices(this.mTransform, localM) });
    };

    // Fieldpiece SM482V rugged rectangular rubberized digital manifold chassis (NO round analog cans!)
    addLocal(new THREE.BoxGeometry(0.252, 0.148, 0.036), 0x111827, 0, -0.008, 0.004);
    addLocal(new THREE.BoxGeometry(0.246, 0.142, 0.008), 0x1e293b, 0, -0.008, 0.021);
    // Yellow/slate protective side rubber bumper strips
    addLocal(new THREE.BoxGeometry(0.012, 0.142, 0.042), 0xeab308, -0.126, -0.008, 0.004);
    addLocal(new THREE.BoxGeometry(0.012, 0.142, 0.042), 0xeab308, 0.126, -0.008, 0.004);
    addLocal(new THREE.BoxGeometry(0.264, 0.012, 0.040), 0x1e293b, 0, 0.068, 0.004);
    // Forged brass lower manifold block, compact trimmed hanger hook, ribbed sight-glass collar, and 3 bottom 1/4" SAE ports
    addLocal(new THREE.BoxGeometry(0.19, 0.036, 0.036), 0xd9a441, 0, -0.088, 0);
    addLocal(new THREE.CylinderGeometry(0.004, 0.004, 0.048, 8), 0xcbd5e1, 0, 0.092, -0.015);
    addLocal(new THREE.BoxGeometry(0.018, 0.010, 0.042), 0xcbd5e1, 0, 0.116, -0.030);
    addLocal(new THREE.CylinderGeometry(0.014, 0.014, 0.014, 6), 0xd9a441, 0, -0.088, 0.020, Math.PI / 2, 0, 0);
    addLocal(new THREE.CylinderGeometry(0.010, 0.010, 0.026, 6), 0xd97706, -0.064, -0.114, 0);
    addLocal(new THREE.CylinderGeometry(0.010, 0.010, 0.026, 6), 0xd97706, 0, -0.114, 0);
    addLocal(new THREE.CylinderGeometry(0.010, 0.010, 0.026, 6), 0xd97706, 0.064, -0.114, 0);
    // Rear hose-holder parking stubs for clean unhooked hose storage
    addLocal(new THREE.CylinderGeometry(0.006, 0.006, 0.022, 6), 0xcbd5e1, -0.034, -0.108, -0.012);
    addLocal(new THREE.CylinderGeometry(0.006, 0.006, 0.022, 6), 0xcbd5e1, 0.034, -0.108, -0.012);

    const geo = mergeVertexColoredParts(parts);
    tempGeos.forEach((g) => g.dispose());
    this.digitalBodyMesh = new THREE.Mesh(geo, this.staticMat);
    this.digitalBodyMesh.castShadow = true;
    this.digitalBodyMesh.receiveShadow = true;
    this.digitalBodyMesh.visible = false;
    this.digitalBodyMesh.userData = {
      kind: 'manifold_body',
      label: 'Fieldpiece SM482V Digital Manifold (Click to zoom onto LCD)'
    };
    this.interactiveMeshes.push(this.digitalBodyMesh);
    this.root.add(this.digitalBodyMesh);
  }

  private syncManifoldHousingVisibility(isProDigital: boolean): void {
    const modeChanged = this.isDigitalActive !== isProDigital;
    this.isDigitalActive = isProDigital;
    if (this.glbDigitalWrap) {
      this.glbDigitalWrap.visible = isProDigital;
    }
    this.digitalBodyMesh.visible = isProDigital && !this.glbDigitalWrap;
    if (this.glbAnalogWrap) {
      this.glbAnalogWrap.visible = !isProDigital;
    }
    if (this.staticBodyMesh) {
      // Hide combined procedural fallback when GLBs load OR when digital housing replaces analog cans
      this.staticBodyMesh.visible = !isProDigital && !(this.glbManifoldAsset && this.glbRigAsset);
    }
    // Fit live LCD cleanly inside the SM482V GLB recessed bezel (above the 5 tactile buttons)
    if (this.faceMesh) {
      const useGlbDigital = isProDigital && Boolean(this.glbDigitalWrap);
      const localM = new THREE.Matrix4().compose(
        useGlbDigital
          ? new THREE.Vector3(0, 0.008, 0.019)
          : new THREE.Vector3(0, -0.008, 0.027),
        new THREE.Quaternion(),
        useGlbDigital ? new THREE.Vector3(0.86, 0.72, 1.0) : new THREE.Vector3(1, 1, 1)
      );
      this.faceMesh.matrixAutoUpdate = false;
      this.faceMesh.matrix.multiplyMatrices(this.mTransform, localM);
      this.faceMesh.matrixWorldNeedsUpdate = true;
    }
    if (modeChanged && this.wheelsInst) {
      this.updateWheelMatrices(
        Math.max(0, this.lastLowSpinDrawn),
        Math.max(0, this.lastHighSpinDrawn)
      );
    }
  }

  public getManifoldVisualMode(): {
    isProDigital: boolean;
    analogBodyVisible: boolean;
    digitalBodyVisible: boolean;
  } {
    const analogVis = Boolean(
      this.glbAnalogWrap?.visible ||
      (!this.glbManifoldAsset && this.staticBodyMesh?.visible)
    );
    const digitalVis = Boolean(this.glbDigitalWrap?.visible || this.digitalBodyMesh?.visible);
    return {
      isProDigital: this.isDigitalActive,
      analogBodyVisible: analogVis,
      digitalBodyVisible: digitalVis
    };
  }

  private rebuildStaticBody(refrigerant: string): void {
    const tempGeos: THREE.BufferGeometry[] = [];
    const parts: VertexColoredPart[] = [];

    const addLocal = (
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
      const localM = new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
        new THREE.Vector3(1, 1, 1)
      );
      parts.push({ geo, color, matrix: new THREE.Matrix4().multiplyMatrices(this.mTransform, localM) });
    };

    const addWorld = (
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

    // Manifold block, ribbed brass sight-glass collar, compact trimmed hanger hook, rubber gauge boots, lower digital bar, hex flare ports
    addLocal(new THREE.BoxGeometry(0.19, 0.036, 0.036), 0xd9a441, 0, -0.056, 0);
    addLocal(new THREE.CylinderGeometry(0.004, 0.004, 0.068, 8), 0xcbd5e1, 0, 0.078, -0.015);
    addLocal(new THREE.BoxGeometry(0.018, 0.010, 0.042), 0xcbd5e1, 0, 0.112, -0.030);
    addLocal(new THREE.CylinderGeometry(0.054, 0.054, 0.034, 20), 0x1d4ed8, -0.064, 0.018, 0.002, Math.PI / 2, 0, 0);
    addLocal(new THREE.CylinderGeometry(0.054, 0.054, 0.034, 20), 0xb91c1c, 0.064, 0.018, 0.002, Math.PI / 2, 0, 0);
    // Crisp chrome bezel rings framing the blue & red analog gauge faces
    addLocal(new THREE.TorusGeometry(0.049, 0.0038, 6, 20), 0xe2e8f0, -0.064, 0.018, 0.020);
    addLocal(new THREE.TorusGeometry(0.049, 0.0038, 6, 20), 0xe2e8f0, 0.064, 0.018, 0.020);
    addLocal(new THREE.BoxGeometry(0.22, 0.032, 0.024), 0x0f172a, 0, -0.056, 0.014);
    // Ribbed brass sight-glass collar & cyan glass lens
    addLocal(new THREE.CylinderGeometry(0.016, 0.016, 0.014, 6), 0xd9a441, 0, -0.018, 0.014, Math.PI / 2, 0, 0);
    addLocal(new THREE.CylinderGeometry(0.011, 0.011, 0.016, 12), 0x38bdf8, 0, -0.018, 0.016, Math.PI / 2, 0, 0);
    // 3 bottom 1/4" SAE hex brass flare fittings
    addLocal(new THREE.CylinderGeometry(0.010, 0.010, 0.026, 6), 0xd97706, -0.064, -0.082, 0);
    addLocal(new THREE.CylinderGeometry(0.010, 0.010, 0.026, 6), 0xd97706, 0, -0.082, 0);
    addLocal(new THREE.CylinderGeometry(0.010, 0.010, 0.026, 6), 0xd97706, 0.064, -0.082, 0);

    // Grounded Pad Service Rig Mat (sits flush on lawn y = -0.077, well clear of house wall z = -0.495 & flipped cover!)
    const baseY = -0.069;
    addWorld(new THREE.BoxGeometry(0.46, 0.008, 0.72), 0x1e293b, 0.88, -0.073, -0.06);

    // Pad Service Rig (detailed Recovery Machine, Vacuum Pump, Micron Gauge, Digital Scale + Domed Cylinder)
    // 1. Recovery machine with top handle, louver cooling fins & mini dial (front of mat, z = +0.16)
    addWorld(new THREE.BoxGeometry(0.18, 0.16, 0.13), 0x1e293b, 0.90, baseY + 0.08, 0.16);
    addWorld(new THREE.BoxGeometry(0.19, 0.04, 0.14), 0xeab308, 0.90, baseY + 0.155, 0.16);
    addWorld(new THREE.BoxGeometry(0.11, 0.02, 0.025), 0x0f172a, 0.90, baseY + 0.195, 0.16);
    for (const fy of [0.05, 0.075, 0.10]) {
      addWorld(new THREE.BoxGeometry(0.186, 0.006, 0.09), 0x334155, 0.90, baseY + fy, 0.16);
    }
    addWorld(new THREE.CylinderGeometry(0.022, 0.022, 0.012, 12), 0xf8fafc, 0.90, baseY + 0.13, 0.228, Math.PI / 2, 0, 0);
    // 2. Blue Deep-Vacuum Pump with finned motor, oil sight glass, gas ballast knob & brass intake tee (mid mat, z = -0.04)
    addWorld(new THREE.BoxGeometry(0.16, 0.12, 0.11), 0x1e293b, 0.90, baseY + 0.06, -0.04);
    addWorld(new THREE.CylinderGeometry(0.052, 0.052, 0.11, 14), 0x0284c7, 0.92, baseY + 0.08, -0.04, 0, 0, Math.PI / 2);
    addWorld(new THREE.BoxGeometry(0.12, 0.02, 0.02), 0x0f172a, 0.90, baseY + 0.14, -0.04);
    addWorld(new THREE.CylinderGeometry(0.014, 0.014, 0.010, 12), 0xfef08a, 0.92, baseY + 0.055, 0.018, Math.PI / 2, 0, 0);
    addWorld(new THREE.CylinderGeometry(0.012, 0.012, 0.032, 6), 0xd9a441, 0.84, baseY + 0.125, -0.04);
    addWorld(new THREE.CylinderGeometry(0.010, 0.010, 0.022, 8), 0xd97706, 0.84, baseY + 0.105, -0.005, Math.PI / 2, 0, 0);
    // 3. Micron Gauge box with recessed cyan readout bezel (beside vacuum pump)
    addWorld(new THREE.BoxGeometry(0.052, 0.085, 0.032), 0x0f172a, 0.76, baseY + 0.045, -0.04);
    addWorld(new THREE.BoxGeometry(0.038, 0.026, 0.006), 0x38bdf8, 0.76, baseY + 0.062, -0.023);
    // 4. Digital Charging Scale platform + angled readout bezel (rear mat, z = -0.28 — >10 cm clear of house wall!)
    addWorld(new THREE.BoxGeometry(0.22, 0.025, 0.22), 0x334155, 0.92, baseY + 0.0125, -0.28);
    addWorld(new THREE.BoxGeometry(0.11, 0.018, 0.04), 0x0f172a, 1.02, baseY + 0.022, -0.28);
    // Domed Refrigerant Cylinder + shoulder ring + collar handle + brass handwheel
    const cylColor =
      refrigerant === 'R-410A'
        ? 0xc06384
        : refrigerant === 'R-404A'
          ? 0xf97316
          : refrigerant === 'R-448A'
            ? 0xd97706
            : refrigerant === 'R-449A'
              ? 0xb4976b
              : refrigerant === 'R-134a'
                ? 0x38bdf8
                : 0x94a3b8;
    addWorld(new THREE.CylinderGeometry(0.085, 0.085, 0.20, 16), cylColor, 0.92, baseY + 0.125, -0.28);
    addWorld(new THREE.SphereGeometry(0.085, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), cylColor, 0.92, baseY + 0.222, -0.28);
    if (refrigerant === 'R-454B' || refrigerant === 'R-32') {
      addWorld(new THREE.CylinderGeometry(0.086, 0.086, 0.036, 16), 0xdc2626, 0.92, baseY + 0.215, -0.28);
    }
    addWorld(new THREE.CylinderGeometry(0.056, 0.062, 0.055, 12), 0x475569, 0.92, baseY + 0.305, -0.28);
    addWorld(new THREE.CylinderGeometry(0.012, 0.012, 0.042, 6), 0xd9a441, 0.92, baseY + 0.32, -0.28);

    const geo = mergeVertexColoredParts(parts);
    tempGeos.forEach((g) => g.dispose());

    if (this.staticBodyMesh) {
      // Reuse the same Mesh so SceneManager.raycastPool never holds a stale dead reference
      this.staticBodyMesh.geometry.dispose();
      this.staticBodyMesh.geometry = geo;
    } else {
      this.staticBodyMesh = new THREE.Mesh(geo, this.staticMat);
      this.staticBodyMesh.castShadow = true;
      this.staticBodyMesh.receiveShadow = true;
      this.staticBodyMesh.userData = {
        kind: 'manifold_body',
        label: '3D Manifold Gauges & Pad Rig (Click to zoom onto dials)'
      };
      this.interactiveMeshes.push(this.staticBodyMesh);
      this.root.add(this.staticBodyMesh);
    }
  }

  private buildGaugeFace(): void {
    const faceGeo = new THREE.PlaneGeometry(0.236, 0.132);
    const faceMat = new THREE.MeshStandardMaterial({
      map: this.dialTex,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: this.dialTex,
      emissiveIntensity: 0,
      transparent: true,
      roughness: 0.42,
      metalness: 0.02
    });
    this.faceMat = faceMat;
    const face = new THREE.Mesh(faceGeo, faceMat);
    this.faceMesh = face;
    face.applyMatrix4(
      new THREE.Matrix4().multiplyMatrices(
        this.mTransform,
        new THREE.Matrix4().makeTranslation(0, -0.008, 0.027)
      )
    );
    face.userData = { kind: 'manifold_body', label: 'Manifold Dials (Click to zoom onto gauges)' };
    this.interactiveMeshes.push(face);
    this.root.add(face);
    this.geometries.push(faceGeo);
    this.materials.push(faceMat);
  }

  private buildHandwheels(): THREE.InstancedMesh {
    // Sculpted 5-lobe ergonomic star-grip HVAC manifold handwheel (merged hub + 5 lobes!)
    const wheelParts: VertexColoredPart[] = [];
    const wheelTemp: THREE.BufferGeometry[] = [];
    const hubG = new THREE.CylinderGeometry(0.013, 0.013, 0.022, 12);
    hubG.rotateZ(Math.PI / 2);
    wheelTemp.push(hubG);
    wheelParts.push({ geo: hubG, color: 0xffffff });
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2;
      const lobeG = new THREE.CylinderGeometry(0.008, 0.008, 0.022, 8);
      lobeG.rotateZ(Math.PI / 2);
      lobeG.translate(0, Math.cos(ang) * 0.016, Math.sin(ang) * 0.016);
      wheelTemp.push(lobeG);
      wheelParts.push({ geo: lobeG, color: 0xffffff });
    }
    const geo = mergeVertexColoredParts(wheelParts);
    wheelTemp.forEach((g) => g.dispose());

    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42, metalness: 0.2 });
    const inst = new THREE.InstancedMesh(geo, mat, 2);

    inst.setColorAt(0, new THREE.Color(0x2563eb));
    inst.setColorAt(1, new THREE.Color(0xdc2626));
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;

    inst.userData = {
      instanceMeta: [
        { kind: 'manifold_wheel', side: 'low', label: 'Blue Low-Side Handwheel (Click: Purge Hoses / Meter +8oz Liquid)' },
        { kind: 'manifold_wheel', side: 'high', label: 'Red High-Side Handwheel (Click: Purge / Equalize Manifold)' }
      ]
    };
    this.interactiveMeshes.push(inst);
    this.root.add(inst);
    this.geometries.push(geo);
    this.materials.push(mat);
    this.updateWheelMatrices(0, 0, inst);
    return inst;
  }

  private updateWheelMatrices(lowSpin: number, highSpin: number, target = this.wheelsInst): void {
    const useGlbDigital = this.isDigitalActive && Boolean(this.glbDigitalWrap);
    const wheelY = useGlbDigital ? -0.114 : this.isDigitalActive ? -0.088 : -0.056;
    const wheelX = useGlbDigital ? 0.134 : 0.112;
    const wheelZ = useGlbDigital ? -0.010 : 0;
    const wheelScale = useGlbDigital ? 1.25 : 1.0;
    const compose = (x: number, spin: number) => {
      const localM = new THREE.Matrix4().compose(
        new THREE.Vector3(x, wheelY, wheelZ),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(spin, 0, 0)),
        new THREE.Vector3(wheelScale, wheelScale, wheelScale)
      );
      return new THREE.Matrix4().multiplyMatrices(this.mTransform, localM);
    };
    target.setMatrixAt(0, compose(-wheelX, lowSpin));
    target.setMatrixAt(1, compose(wheelX, highSpin));
    target.instanceMatrix.needsUpdate = true;
  }

  private buildPadRigButtons(): THREE.InstancedMesh {
    const baseY = -0.069;
    const geo = new THREE.BoxGeometry(0.048, 0.032, 0.036);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const inst = new THREE.InstancedMesh(geo, mat, 6);
    const dummy = new THREE.Object3D();

    const specs: Array<{
      pos: readonly [number, number, number];
      scale?: readonly [number, number, number];
      meta: Record<string, unknown>;
    }> = [
      {
        pos: [0.99, baseY + 0.10, 0.16],
        meta: { kind: 'service_rig_btn', action: 'recovery', label: 'Recovery Machine (Click: Start / Stop Recovery)' }
      },
      {
        pos: [0.99, baseY + 0.10, -0.04],
        meta: { kind: 'service_rig_btn', action: 'vacuum', label: 'Deep Vacuum Pump (Click: Start / Stop Vacuum)' }
      },
      {
        pos: [0.76, baseY + 0.102, -0.04],
        meta: { kind: 'service_rig_btn', action: 'decay', label: 'Micron Gauge (Click: Start 60s Decay Hold Test)' }
      },
      {
        pos: [0.92, baseY + 0.305, -0.28],
        meta: { kind: 'service_rig_btn', action: 'charge', label: 'Cylinder Valve (Click: +8oz Liquid / Right-click: +8oz Vapor)' }
      },
      // Clickable blue/red hose quick-couplers directly on the manifold bottom flare ports (+0 DC!)
      {
        pos: [0.44, 0.378, -0.216],
        scale: [0.52, 0.85, 0.58],
        meta: { kind: 'service_port', side: 'suction', label: 'Blue Suction Hose Coupler (Click: Connect / Disconnect to 7/8" Valve)' }
      },
      {
        pos: [0.44, 0.378, -0.344],
        scale: [0.52, 0.85, 0.58],
        meta: { kind: 'service_port', side: 'liquid', label: 'Red Liquid Hose Coupler (Click: Connect / Disconnect to 3/8" Valve)' }
      }
    ];

    const meta: Array<Record<string, unknown>> = [];
    specs.forEach((s, idx) => {
      dummy.position.set(s.pos[0], s.pos[1], s.pos[2]);
      if (s.scale) dummy.scale.set(s.scale[0], s.scale[1], s.scale[2]);
      else dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
      meta.push(s.meta);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.userData = { instanceMeta: meta };
    this.interactiveMeshes.push(inst);
    this.root.add(inst);
    this.geometries.push(geo);
    this.materials.push(mat);
    return inst;
  }

  private drawDials(snap: SimSnapshot, isProDigital: boolean): void {
    const t = snap.thermo;
    const mc = t.manifoldConnected;
    const sucOn = mc.suction;
    const liqOn = mc.liquid;
    const anyOn = sucOn || liqOn;
    const ctx = this.dialCtx;
    ctx.clearRect(0, 0, 512, 288);

    const statusLine1 = !anyOn
      ? 'CLICK BLUE/RED FITTINGS OR VALVES TO HOOK HOSES'
      : !mc.purged
        ? 'CLICK BLUE OR RED HANDWHEEL TO PURGE HOSES'
        : `SLT ${t.suctionLineTempF.toFixed(1)}°F | LLT ${t.liquidLineTempF.toFixed(1)}°F | ΔT ${t.drierDeltaTF.toFixed(1)}°F`;

    if (isProDigital) {
      // Fieldpiece SM482V Glowing 4-Port Digital LCD
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(10, 12, 492, 264);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 6;
      ctx.strokeRect(14, 16, 484, 256);

      ctx.fillStyle = '#7dd3fc';
      ctx.font = 'bold 20px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`SM482V  •  ${t.refrigerant}`, 28, 46);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#fcd34d';
      ctx.fillText(`${t.chargeOz.toFixed(0)}/${t.factoryChargeOz} oz`, 484, 46);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#60a5fa';
      ctx.font = 'bold 20px monospace';
      ctx.fillText('LOW (DEW)', 28, 84);
      ctx.font = 'bold 54px monospace';
      ctx.fillText(
        !sucOn
          ? 'UNHOOK'
          : t.suctionPsig < 0
            ? `${t.suctionInHgVac.toFixed(1)}"`
            : `${t.suctionPsig.toFixed(1)}`,
        28,
        134
      );
      ctx.font = 'bold 18px monospace';
      ctx.fillText(
        sucOn ? `Sat ${t.evapSatDewF.toFixed(1)}°F | SH ${t.superheatF.toFixed(1)}°F` : 'Blue hose → 7/8"',
        28,
        166
      );

      ctx.textAlign = 'right';
      ctx.fillStyle = '#f87171';
      ctx.font = 'bold 20px monospace';
      ctx.fillText('HIGH (BUB)', 484, 84);
      ctx.font = 'bold 54px monospace';
      ctx.fillText(!liqOn ? 'UNHOOK' : `${t.liquidPsig.toFixed(1)}`, 484, 134);
      ctx.font = 'bold 18px monospace';
      ctx.fillText(
        liqOn ? `Sat ${t.condSatBubbleF.toFixed(1)}°F | SC ${t.subcoolingF.toFixed(1)}°F` : 'Red hose → 3/8"',
        484,
        166
      );

      ctx.fillStyle = '#1e293b';
      ctx.fillRect(24, 190, 464, 68);
      ctx.textAlign = 'center';
      ctx.fillStyle = !anyOn || !mc.purged ? '#fcd34d' : '#e2e8f0';
      ctx.font = 'bold 16px monospace';
      ctx.fillText(statusLine1, 256, 218);
      ctx.fillStyle = mc.vacuumMicrons <= 500 ? '#86efac' : '#fde047';
      ctx.font = 'bold 20px monospace';
      ctx.fillText(
        `VAC: ${Math.round(mc.vacuumMicrons)} µm${mc.vacuumDecayActive ? ` (HOLD ${Math.round(mc.vacuumDecayElapsedSec)}s)` : mc.vacuumDecayPassed ? ' ✓ PASS' : ''}`,
        256,
        248
      );
    } else {
      // Authentic Yellow Jacket 42004 Blue Compound & Red High-Side Analog Dials with painted needles!
      const drawGauge = (
        cx: number,
        cy: number,
        rim: string,
        maxPsi: number,
        needlePsig: number,
        valText: string,
        subText: string,
        title: string
      ) => {
        ctx.beginPath();
        ctx.arc(cx, cy, 94, 0, Math.PI * 2);
        ctx.fillStyle = '#f8fafc';
        ctx.fill();
        ctx.lineWidth = 10;
        ctx.strokeStyle = rim;
        ctx.stroke();

        // Scale ticks
        for (let i = 0; i <= 10; i++) {
          const ang = THREE.MathUtils.degToRad(140 + (i / 10) * 260);
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(ang) * 70, cy + Math.sin(ang) * 70);
          ctx.lineTo(cx + Math.cos(ang) * 84, cy + Math.sin(ang) * 84);
          ctx.strokeStyle = i < 2 && maxPsi === 500 ? '#16a34a' : '#0f172a';
          ctx.lineWidth = i % 2 === 0 ? 4 : 2;
          ctx.stroke();
        }
        ctx.textAlign = 'center';
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 20px monospace';
        ctx.fillText(title, cx, cy - 38);
        ctx.fillStyle = rim;
        ctx.font = 'bold 16px monospace';
        ctx.fillText(`${t.refrigerant}`, cx, cy - 18);
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 22px monospace';
        ctx.fillText(valText, cx, cy + 44);
        ctx.fillStyle = '#475569';
        ctx.font = 'bold 14px monospace';
        ctx.fillText(subText, cx, cy + 66);

        // Sweeping calibrated needle (0 extra draw calls!)
        const nAng = pressureToCanvasAngle(needlePsig, maxPsi);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(nAng);
        ctx.beginPath();
        ctx.moveTo(-16, 0);
        ctx.lineTo(74, 0);
        ctx.strokeStyle = 'rgba(15,23,42,0.28)';
        ctx.lineWidth = 8;
        ctx.lineCap = 'round';
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-14, 0);
        ctx.lineTo(72, 0);
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 5;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, 9, 0, Math.PI * 2);
        ctx.fillStyle = '#0f172a';
        ctx.fill();
        ctx.restore();
      };

      drawGauge(
        122,
        104,
        '#2563eb',
        500,
        this.displayLowPsig,
        !sucOn ? '0' : t.suctionPsig < 0 ? `${t.suctionInHgVac.toFixed(0)}"` : `${t.suctionPsig.toFixed(0)}`,
        sucOn ? `Sat ${t.evapSatDewF.toFixed(0)}°F` : 'UNHOOKED',
        'LOW'
      );
      drawGauge(
        390,
        104,
        '#dc2626',
        800,
        this.displayHighPsig,
        !liqOn ? '0' : `${t.liquidPsig.toFixed(0)}`,
        liqOn ? `Sat ${t.condSatBubbleF.toFixed(0)}°F` : 'UNHOOKED',
        'HIGH'
      );

      ctx.fillStyle = '#0f172a';
      ctx.fillRect(16, 214, 480, 62);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 3;
      ctx.strokeRect(16, 214, 480, 62);
      ctx.textAlign = 'center';
      ctx.fillStyle = !anyOn || !mc.purged ? '#fcd34d' : '#e2e8f0';
      ctx.font = 'bold 16px monospace';
      ctx.fillText(statusLine1, 256, 240);
      ctx.fillStyle = mc.vacuumMicrons <= 500 ? '#86efac' : '#fde047';
      ctx.font = 'bold 17px monospace';
      ctx.fillText(
        `VAC: ${Math.round(mc.vacuumMicrons)} µm  •  Use Tablet PT Chart for SH/SC`,
        256,
        265
      );
    }

    this.dialTex.needsUpdate = true;
  }

  private rebuildHoses(sucConnected: boolean, liqConnected: boolean, colorblind: boolean): void {
    if (this.hosesMesh) {
      this.hosesMesh.geometry.dispose();
      this.root.remove(this.hosesMesh);
      this.hosesMesh = null;
    }

    const parts: VertexColoredPart[] = [];
    const tempGeos: THREE.BufferGeometry[] = [];
    const blueCol = colorblind ? 0x0072b2 : 0x2563eb;
    const redCol = colorblind ? 0xd55e00 : 0xdc2626;
    const yelCol = colorblind ? 0xf0e442 : 0xeab308;

    const addHose = (pts: THREE.Vector3[], color: number, endHorizontalX = false) => {
      const curve = new THREE.CatmullRomCurve3(pts);
      const geo = new THREE.TubeGeometry(curve, 14, 0.0062, 6, false);
      tempGeos.push(geo);
      parts.push({ geo, color });
      // Knurled brass hex flare nuts at BOTH ends of every hose (oriented to match port axis)
      const startNut = new THREE.CylinderGeometry(0.0095, 0.0095, 0.016, 6);
      startNut.translate(pts[0].x, pts[0].y, pts[0].z);
      tempGeos.push(startNut);
      parts.push({ geo: startNut, color: 0xd9a441 });

      const end = pts[pts.length - 1];
      const endNut = new THREE.CylinderGeometry(0.0095, 0.0095, 0.016, 6);
      if (endHorizontalX) endNut.rotateZ(Math.PI / 2);
      endNut.translate(end.x, end.y, end.z);
      tempGeos.push(endNut);
      parts.push({ geo: endNut, color: 0xd9a441 });
    };

    if (sucConnected) {
      addHose(
        [
          new THREE.Vector3(0.44, 0.37, -0.216),
          new THREE.Vector3(0.56, 0.23, -0.17),
          new THREE.Vector3(0.473, 0.132, -0.22)
        ],
        blueCol,
        true
      );
    } else {
      addHose(
        [
          new THREE.Vector3(0.44, 0.37, -0.216),
          new THREE.Vector3(0.456, 0.285, -0.210),
          new THREE.Vector3(0.460, 0.195, -0.220),
          new THREE.Vector3(0.445, 0.240, -0.244),
          new THREE.Vector3(0.428, 0.352, -0.246)
        ],
        blueCol
      );
    }

    if (liqConnected) {
      addHose(
        [
          new THREE.Vector3(0.44, 0.37, -0.344),
          new THREE.Vector3(0.56, 0.23, -0.39),
          new THREE.Vector3(0.466, 0.132, -0.34)
        ],
        redCol,
        true
      );
    } else {
      addHose(
        [
          new THREE.Vector3(0.44, 0.37, -0.344),
          new THREE.Vector3(0.456, 0.285, -0.350),
          new THREE.Vector3(0.460, 0.195, -0.340),
          new THREE.Vector3(0.445, 0.240, -0.316),
          new THREE.Vector3(0.428, 0.352, -0.314)
        ],
        redCol
      );
    }

    // Route yellow center charging hose downward behind the 7/8" suction valve box toward the pad rig
    addHose(
      [
        new THREE.Vector3(0.44, 0.37, -0.28),
        new THREE.Vector3(0.55, 0.27, -0.30),
        new THREE.Vector3(0.64, 0.055, -0.26),
        new THREE.Vector3(0.75, 0.032, -0.10),
        new THREE.Vector3(0.84, -0.069 + 0.141, -0.04)
      ],
      yelCol
    );

    const merged = mergeVertexColoredParts(parts);
    tempGeos.forEach((g) => g.dispose());
    this.hosesMesh = new THREE.Mesh(merged, this.hosesMat);
    this.root.add(this.hosesMesh);
  }

  public pulseWheel(side: 'low' | 'high'): void {
    if (side === 'low') this.lowWheelSpin += Math.PI * 0.75;
    else this.highWheelSpin += Math.PI * 0.75;
  }

  public getHandwheelTarget(
    side: 'low' | 'high',
    outPos: THREE.Vector3,
    outMat: THREE.Matrix4
  ): boolean {
    if (!this.root.visible) return false;
    const idx = side === 'low' ? 0 : 1;
    this.wheelsInst.getMatrixAt(idx, outMat);
    outMat.premultiply(this.wheelsInst.matrixWorld);
    outPos.setFromMatrixPosition(outMat);
    return true;
  }

  public update(
    dt: number,
    snap: SimSnapshot,
    equippedManifoldId: string,
    colorblind: boolean,
    visible: boolean,
    cameraPos?: THREE.Vector3
  ): void {
    this.root.visible = visible;
    if (!visible) return;
    // Hide tiny illuminated rig buttons in distant views or front Elec Bay (100% visible & clickable on right/Valves/Gauges side!)
    this.rigBtnInst.visible =
      !cameraPos || (cameraPos.x > 0.36 && cameraPos.distanceTo(this.rigCenter) < 1.65);

    const t = snap.thermo;
    const isProDigital = equippedManifoldId.includes('sm482v') || snap.mode === 'sandbox';

    if (t.refrigerant !== this.lastRefKey) {
      this.lastRefKey = t.refrigerant;
      this.rebuildStaticBody(t.refrigerant);
      this.tintPadRigCylinder(t.refrigerant);
    }
    this.syncManifoldHousingVisibility(isProDigital);

    // True hose-coupled needle damping (0 psig until hose connects to service valve!)
    const targetLowPsig = t.manifoldConnected.suction ? t.suctionPsig : 0;
    const targetHighPsig = t.manifoldConnected.liquid ? t.liquidPsig : 0;
    this.displayLowPsig += (targetLowPsig - this.displayLowPsig) * Math.min(1, dt * 8);
    this.displayHighPsig += (targetHighPsig - this.displayHighPsig) * Math.min(1, dt * 8);

    // Smooth handwheel spin feedback
    const lerp = Math.min(1, dt * 9);
    const nextLow = this.lastLowSpinDrawn < 0 ? 0 : this.lastLowSpinDrawn + (this.lowWheelSpin - this.lastLowSpinDrawn) * lerp;
    const nextHigh = this.lastHighSpinDrawn < 0 ? 0 : this.lastHighSpinDrawn + (this.highWheelSpin - this.lastHighSpinDrawn) * lerp;
    if (Math.abs(nextLow - this.lastLowSpinDrawn) > 0.002 || Math.abs(nextHigh - this.lastHighSpinDrawn) > 0.002) {
      this.lastLowSpinDrawn = nextLow;
      this.lastHighSpinDrawn = nextHigh;
      this.updateWheelMatrices(nextLow, nextHigh);
    }

    // Update dynamic dial/LCD texture only when values change noticeably
    const dialKey = `${isProDigital ? 1 : 0}|${t.refrigerant}|${t.manifoldConnected.suction ? 1 : 0}|${t.manifoldConnected.liquid ? 1 : 0}|${t.manifoldConnected.purged ? 1 : 0}|${this.displayLowPsig.toFixed(0)}|${this.displayHighPsig.toFixed(0)}|${t.suctionPsig.toFixed(1)}|${t.liquidPsig.toFixed(1)}|${t.suctionLineTempF.toFixed(1)}|${t.liquidLineTempF.toFixed(1)}|${t.drierDeltaTF.toFixed(1)}|${Math.round(t.manifoldConnected.vacuumMicrons)}|${t.manifoldConnected.vacuumDecayActive}|${t.manifoldConnected.vacuumDecayPassed}|${Math.round(t.chargeOz)}`;
    if (dialKey !== this.lastDialKey) {
      this.lastDialKey = dialKey;
      this.drawDials(snap, isProDigital);
    }

    // Update hoses only when connection or CVD changes
    const hosesKey = `${t.manifoldConnected.suction ? 1 : 0}|${t.manifoldConnected.liquid ? 1 : 0}|${colorblind ? 1 : 0}`;
    if (hosesKey !== this.lastHosesKey) {
      this.lastHosesKey = hosesKey;
      this.rebuildHoses(t.manifoldConnected.suction, t.manifoldConnected.liquid, colorblind);
    }

    // Update pad rig status buttons + clickable hose quick-coupler colors
    const btnKey = `${t.manifoldConnected.recoveryRunning ? 1 : 0}|${t.manifoldConnected.vacuumRunning ? 1 : 0}|${t.manifoldConnected.vacuumDecayActive ? 1 : 0}|${t.manifoldConnected.vacuumDecayPassed ? 1 : 0}|${t.manifoldConnected.suction ? 1 : 0}|${t.manifoldConnected.liquid ? 1 : 0}|${t.refrigerant}`;
    if (btnKey !== this.lastRigBtnKey) {
      this.lastRigBtnKey = btnKey;
      const col = new THREE.Color();
      col.setHex(t.manifoldConnected.recoveryRunning ? 0x22c55e : 0x64748b);
      this.rigBtnInst.setColorAt(0, col);
      col.setHex(t.manifoldConnected.vacuumRunning ? 0x38bdf8 : 0x64748b);
      this.rigBtnInst.setColorAt(1, col);
      col.setHex(
        t.manifoldConnected.vacuumDecayPassed
          ? 0x22c55e
          : t.manifoldConnected.vacuumDecayActive
            ? 0xf59e0b
            : 0x64748b
      );
      this.rigBtnInst.setColorAt(2, col);
      col.setHex(
        t.refrigerant === 'R-410A'
          ? 0xf472b6
          : t.refrigerant === 'R-404A'
            ? 0xf97316
            : t.refrigerant === 'R-448A'
              ? 0xf59e0b
              : t.refrigerant === 'R-449A'
                ? 0xcab286
                : t.refrigerant === 'R-134a'
                  ? 0x38bdf8
                  : 0xef4444
      );
      this.rigBtnInst.setColorAt(3, col);
      col.setHex(t.manifoldConnected.suction ? 0x3b82f6 : 0x94a3b8);
      this.rigBtnInst.setColorAt(4, col);
      col.setHex(t.manifoldConnected.liquid ? 0xef4444 : 0x94a3b8);
      this.rigBtnInst.setColorAt(5, col);
      if (this.rigBtnInst.instanceColor) this.rigBtnInst.instanceColor.needsUpdate = true;
    }
  }

  public async loadGlbAssets(registry: ModelRegistry): Promise<THREE.Object3D[]> {
    const added: THREE.Object3D[] = [];
    const [manAsset, rigAsset, digAsset] = await Promise.all([
      registry.getSharedGlb('manifold_gauges'),
      registry.getSharedGlb('pad_service_rig'),
      registry.getSharedGlb('/models/tools/manifold_smart_4port.glb')
    ]);

    if (digAsset) {
      this.glbDigitalAsset = digAsset;
      const dWrap = new THREE.Group();
      dWrap.name = 'GLB_DIGITAL_MANIFOLD_WRAP';
      const localAlign = new THREE.Matrix4().compose(
        new THREE.Vector3(0, -0.008, -0.010),
        new THREE.Quaternion(),
        new THREE.Vector3(1.52, 1.52, 1.0)
      );
      dWrap.applyMatrix4(new THREE.Matrix4().multiplyMatrices(this.mTransform, localAlign));
      const dRes = collapseGlbNodeToTwoBucketMeshes(digAsset.scene, {
        namePrefix: 'ManifoldDigital',
        // Keep single draw call matching manifold_gauges so unit+meter+manifold stays <= 45 DC
        metalThreshold: 1.01,
        matteRoughness: 0.38,
        matteMetalness: 0.34,
        envMapIntensity: this.envMapIntensity,
        castShadow: false
      });
      for (const m of dRes.meshes) {
        m.userData = {
          kind: 'manifold_body',
          label: 'Fieldpiece SM482V Digital Manifold (Click to zoom onto LCD)'
        };
        this.interactiveMeshes.push(m);
        added.push(m);
      }
      if (dRes.matteMat) this.materials.push(dRes.matteMat);
      if (dRes.metalMat) this.materials.push(dRes.metalMat);
      dWrap.add(digAsset.scene);
      dWrap.visible = this.isDigitalActive;
      this.glbDigitalWrap = dWrap;
      this.root.add(dWrap);
    }

    if (manAsset) {
      this.glbManifoldAsset = manAsset;
      const bodyNode = manAsset.scene.getObjectByName('MANIFOLD_BODY');
      const wheelNode = manAsset.scene.getObjectByName('WHEEL_LOBE_GEO');
      if (wheelNode) {
        const wheelWrap = new THREE.Group();
        wheelWrap.add(wheelNode);
        const wheelGeo = extractSingleMergedGeometryFromGlb(wheelWrap, true);
        if (wheelGeo) {
          const old = this.wheelsInst.geometry;
          this.wheelsInst.geometry = wheelGeo;
          this.wheelsInst.computeBoundingSphere();
          old.dispose();
        }
      }
      if (bodyNode) {
        const mWrap = new THREE.Group();
        mWrap.name = 'GLB_MANIFOLD_WRAP';
        mWrap.applyMatrix4(this.mTransform);
        const res = collapseGlbNodeToTwoBucketMeshes(bodyNode, {
          namePrefix: 'ManifoldBody',
          metalThreshold: 1.01,
          matteRoughness: 0.36,
          matteMetalness: 0.40,
          envMapIntensity: this.envMapIntensity
        });
        for (const m of res.meshes) {
          // Trim/cap tall thin hanger rod neatly inside frame (max local Y = 0.114 m above block center)
          const posAttr = m.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
          if (posAttr) {
            let trimmed = false;
            const maxLocalY = 0.114;
            for (let i = 0; i < posAttr.count; i++) {
              if (posAttr.getY(i) > maxLocalY) {
                posAttr.setY(i, maxLocalY);
                trimmed = true;
              }
            }
            if (trimmed) {
              posAttr.needsUpdate = true;
              m.geometry.computeVertexNormals();
              m.geometry.computeBoundingBox();
              m.geometry.computeBoundingSphere();
            }
          }
          m.userData = { kind: 'manifold_body', label: '3D Manifold Gauges & Pad Rig (Click to zoom onto dials)' };
          this.interactiveMeshes.push(m);
          added.push(m);
        }
        mWrap.add(bodyNode);
        this.glbAnalogWrap = mWrap;
        this.root.add(mWrap);
      }
    }

    if (rigAsset) {
      this.glbRigAsset = rigAsset;
      const padNode = rigAsset.scene.getObjectByName('PAD_RIG_BODY');
      const cylNode = rigAsset.scene.getObjectByName('CYLINDER_BODY');
      const rigParts: VertexColoredPart[] = [];
      const tmpGeos: THREE.BufferGeometry[] = [];
      let cylVertStart = 0;
      let cylVertCount = 0;

      if (padNode) {
        const w = new THREE.Group();
        w.add(padNode);
        const pg = extractSingleMergedGeometryFromGlb(w, false);
        if (pg) {
          tmpGeos.push(pg);
          rigParts.push({ geo: pg });
        }
      }
      if (cylNode) {
        const w = new THREE.Group();
        w.add(cylNode);
        const cg = extractSingleMergedGeometryFromGlb(w, false);
        if (cg) {
          const offset = tmpGeos.reduce((sum, g) => sum + g.getAttribute('position').count, 0);
          cylVertStart = offset;
          cylVertCount = cg.getAttribute('position').count;
          tmpGeos.push(cg);
          rigParts.push({ geo: cg });
        }
      }
      if (rigParts.length > 0) {
        const mergedRigGeo = mergeVertexColoredParts(rigParts);
        tmpGeos.forEach((g) => g.dispose());
        const rigMat = new THREE.MeshStandardMaterial({
          vertexColors: true,
          roughness: 0.48,
          metalness: 0.26,
          envMapIntensity: this.envMapIntensity
        });
        this.materials.push(rigMat);
        const rigMesh = new THREE.Mesh(mergedRigGeo, rigMat);
        rigMesh.name = 'PadRig_Merged';
        rigMesh.castShadow = true;
        rigMesh.receiveShadow = true;
        rigMesh.userData = { kind: 'manifold_body', label: '3D Manifold Gauges & Pad Rig (Click to zoom onto dials)' };
        this.padRigMergedMesh = rigMesh;
        if (cylVertCount > 0) {
          this.padRigCylRange = { start: cylVertStart, count: cylVertCount };
          // Cache original cylinder vertex colors on first build
          this.cachePadRigCylBaseColors();
          this.tintPadRigCylinder(this.lastRefKey || 'R-454B');
        }
        this.interactiveMeshes.push(rigMesh);
        added.push(rigMesh);
        this.root.add(rigMesh);
      }
    }

    this.syncManifoldHousingVisibility(this.isDigitalActive);
    if (this.wheelsInst) {
      this.updateWheelMatrices(
        Math.max(0, this.lastLowSpinDrawn),
        Math.max(0, this.lastHighSpinDrawn)
      );
    }

    return added;
  }

  public getGlbLoadedCount(): number {
    return (this.glbManifoldAsset ? 1 : 0) + (this.glbRigAsset ? 1 : 0);
  }

  public applyGraphicsTier(config: ResolvedGraphicsConfig, _microMaps: MicroMapSet): void {
    this.envMapIntensity = config.envMapIntensity;
    for (const m of this.materials) {
      if (m instanceof THREE.MeshStandardMaterial) {
        m.envMapIntensity = config.envMapIntensity;
      }
    }
    this.faceMat.emissiveIntensity = config.useEmissiveGlow ? 0.22 : 0;
  }

  private padRigCylBaseColors: Float32Array | null = null;

  private cachePadRigCylBaseColors(): void {
    if (!this.padRigMergedMesh || !this.padRigCylRange) return;
    const col = this.padRigMergedMesh.geometry.getAttribute('color') as THREE.BufferAttribute | undefined;
    if (!col) return;
    const { start, count } = this.padRigCylRange;
    this.padRigCylBaseColors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      this.padRigCylBaseColors[i * 3] = col.getX(start + i);
      this.padRigCylBaseColors[i * 3 + 1] = col.getY(start + i);
      this.padRigCylBaseColors[i * 3 + 2] = col.getZ(start + i);
    }
  }

  private tintPadRigCylinder(refrigerant: string): void {
    if (!this.padRigMergedMesh || !this.padRigCylRange || !this.padRigCylBaseColors) return;
    const col = this.padRigMergedMesh.geometry.getAttribute('color') as THREE.BufferAttribute | undefined;
    if (!col) return;
    const { start, count } = this.padRigCylRange;
    const [tr, tg, tb] =
      refrigerant === 'R-410A'
        ? [0.96, 0.80, 0.87]
        : refrigerant === 'R-404A'
          ? [1.0, 0.72, 0.42]
          : refrigerant === 'R-448A'
            ? [0.98, 0.78, 0.46]
            : refrigerant === 'R-449A'
              ? [0.92, 0.85, 0.70]
              : refrigerant === 'R-134a'
                ? [0.58, 0.86, 1.0]
                : [1.0, 1.0, 1.0];
    for (let i = 0; i < count; i++) {
      col.setXYZ(
        start + i,
        this.padRigCylBaseColors[i * 3] * tr,
        this.padRigCylBaseColors[i * 3 + 1] * tg,
        this.padRigCylBaseColors[i * 3 + 2] * tb
      );
    }
    col.needsUpdate = true;
  }

  public reset(): void {
    this.root.visible = false;
    this.lowWheelSpin = 0;
    this.highWheelSpin = 0;
    this.lastLowSpinDrawn = -1;
    this.lastHighSpinDrawn = -1;
    this.displayLowPsig = 0;
    this.displayHighPsig = 0;
    this.lastDialKey = '';
    this.lastHosesKey = '';
    this.lastRigBtnKey = '';
    this.updateWheelMatrices(0, 0);
  }

  public dispose(): void {
    if (this.staticBodyMesh) this.staticBodyMesh.geometry.dispose();
    if (this.digitalBodyMesh) this.digitalBodyMesh.geometry.dispose();
    if (this.padRigMergedMesh) this.padRigMergedMesh.geometry.dispose();
    if (this.hosesMesh) this.hosesMesh.geometry.dispose();
    this.glbManifoldAsset?.dispose();
    this.glbDigitalAsset?.dispose();
    this.glbRigAsset?.dispose();
    this.glbManifoldAsset = null;
    this.glbDigitalAsset = null;
    this.glbRigAsset = null;
    this.glbDigitalWrap = null;
    this.padRigMergedMesh = null;
    this.padRigCylRange = null;
    this.padRigCylBaseColors = null;
    this.dialTex.dispose();
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
  }
}
