import * as THREE from 'three';
import { mergeVertexColoredParts, VertexColoredPart } from './meshBatcher.js';
import { MicroMapSet, ResolvedGraphicsConfig } from './graphicsPresets.js';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function finalizeTexture(c: HTMLCanvasElement, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  if (repeatX > 1 || repeatY > 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Dedicated nocturnal HVAC Service Shop Bay / Diagnostic Workbench 3D environment
 * for the Main Menu screen.
 *
 * Strictly batched via `mergeVertexColoredParts` so the entire scene renders in <= 15 draw calls
 * while matching the chill lo-fi ambient atmospheric goth house soundtrack.
 * Scale: 1 unit = 1 meter, Y = 0 is the shop floor.
 */
export class MenuEnvironment {
  public readonly root = new THREE.Group();

  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];
  private textures: THREE.Texture[] = [];

  private pendantLight: THREE.PointLight;
  private bulbMat: THREE.MeshBasicMaterial;
  private dustPoints: THREE.Points;
  private dustBaseY: Float32Array;
  private dustPhase: Float32Array;
  private dustLodScale = 1.0;
  private isPotatoPreset = false;

  constructor() {
    this.root.name = 'MenuWorkshopEnv';

    const tempGeos: THREE.BufferGeometry[] = [];
    const matteParts: VertexColoredPart[] = [];
    const metalParts: VertexColoredPart[] = [];

    const trackTemp = <T extends THREE.BufferGeometry>(g: T): T => {
      tempGeos.push(g);
      return g;
    };

    const addPart = (
      target: VertexColoredPart[],
      geo: THREE.BufferGeometry,
      color: number,
      x: number,
      y: number,
      z: number,
      rx = 0,
      ry = 0,
      rz = 0,
      sx = 1,
      sy = 1,
      sz = 1
    ) => {
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
        new THREE.Vector3(sx, sy, sz)
      );
      target.push({ geo: trackTemp(geo), color, matrix: m });
    };

    // 1. Sealed Dark Concrete Shop Floor (1 DC)
    const floorTex = this.createConcreteFloorTexture();
    this.textures.push(floorTex);
    const floorGeo = new THREE.PlaneGeometry(11, 11);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.76,
      metalness: 0.12
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.root.add(floor);
    this.geometries.push(floorGeo);
    this.materials.push(floorMat);

    // 2. Back & Side Corrugated Shop Architecture (matte batch)
    // Back main wall
    addPart(matteParts, new THREE.BoxGeometry(8.4, 3.6, 0.08), 0x151b29, 0, 1.8, -1.29);
    // Right wall
    addPart(matteParts, new THREE.BoxGeometry(0.08, 3.6, 6.2), 0x121826, 2.65, 1.8, 1.8);
    // Far left wall (encloses deep shadows without crowding menu card)
    addPart(matteParts, new THREE.BoxGeometry(0.08, 3.6, 6.2), 0x101522, -2.95, 1.8, 1.8);
    // Subtle vertical corrugated wall ribs along back wall
    for (let i = -14; i <= 10; i++) {
      const rx = i * 0.28;
      addPart(matteParts, new THREE.BoxGeometry(0.035, 3.4, 0.025), 0x1d2536, rx, 1.7, -1.24);
    }
    // Concrete baseboard curb along back & right wall
    addPart(matteParts, new THREE.BoxGeometry(8.4, 0.14, 0.12), 0x262e3d, 0, 0.07, -1.21);
    addPart(matteParts, new THREE.BoxGeometry(0.12, 0.14, 6.2), 0x262e3d, 2.59, 0.07, 1.8);
    // Steel structural columns
    addPart(matteParts, new THREE.BoxGeometry(0.16, 3.6, 0.16), 0x1f2736, -1.95, 1.8, -1.19);
    addPart(matteParts, new THREE.BoxGeometry(0.16, 3.6, 0.16), 0x1f2736, 2.52, 1.8, -1.19);
    // Overhead ceiling beam
    addPart(matteParts, new THREE.BoxGeometry(6.0, 0.18, 0.18), 0x141a26, 0, 2.95, -0.52);

    // Transom window frame & mullions (z = -1.21, y = 2.28)
    addPart(matteParts, new THREE.BoxGeometry(2.58, 0.05, 0.08), 0x0f1420, 0.25, 2.58, -1.20);
    addPart(matteParts, new THREE.BoxGeometry(2.58, 0.05, 0.08), 0x0f1420, 0.25, 1.98, -1.20);
    for (const mx of [-1.02, -0.38, 0.25, 0.88, 1.52]) {
      addPart(matteParts, new THREE.BoxGeometry(0.045, 0.60, 0.08), 0x0f1420, mx, 2.28, -1.20);
    }

    // 3. Heavy Industrial HVAC Diagnostic Workbench (x = 0.25, z = -0.52, 1.80 x 0.88 x 0.76 m)
    const bx = 0.25;
    const bz = -0.52;
    // 4 steel legs
    for (const lx of [bx - 0.84, bx + 0.84]) {
      for (const lz of [bz - 0.33, bz + 0.33]) {
        addPart(matteParts, new THREE.BoxGeometry(0.06, 0.83, 0.06), 0x1f2736, lx, 0.415, lz);
        // Rubber leveling feet
        addPart(matteParts, new THREE.BoxGeometry(0.08, 0.025, 0.08), 0x0b0e14, lx, 0.012, lz);
      }
    }
    // Lower frame rails & steel shelf (y = 0.22)
    addPart(matteParts, new THREE.BoxGeometry(1.74, 0.04, 0.05), 0x1f2736, bx, 0.22, bz - 0.33);
    addPart(matteParts, new THREE.BoxGeometry(1.74, 0.04, 0.05), 0x1f2736, bx, 0.22, bz + 0.33);
    addPart(matteParts, new THREE.BoxGeometry(0.05, 0.04, 0.70), 0x1f2736, bx - 0.84, 0.22, bz);
    addPart(matteParts, new THREE.BoxGeometry(0.05, 0.04, 0.70), 0x1f2736, bx + 0.84, 0.22, bz);
    addPart(matteParts, new THREE.BoxGeometry(1.66, 0.025, 0.64), 0x263042, bx, 0.225, bz);
    // Upper under-top apron
    addPart(matteParts, new THREE.BoxGeometry(1.74, 0.07, 0.04), 0x1a2230, bx, 0.79, bz + 0.32);
    addPart(matteParts, new THREE.BoxGeometry(1.74, 0.07, 0.04), 0x1a2230, bx, 0.79, bz - 0.32);
    // Oiled butcher-block top (striped planks for low-poly warmth)
    const plankColors = [0x825838, 0x734d30, 0x8b5f3d, 0x6f4a2e, 0x7e5435];
    for (let i = 0; i < 5; i++) {
      const pz = bz - 0.312 + i * 0.156;
      addPart(matteParts, new THREE.BoxGeometry(1.84, 0.055, 0.152), plankColors[i], bx, 0.855, pz);
    }
    // Pegboard backsplash uprights & panel
    addPart(matteParts, new THREE.BoxGeometry(0.05, 0.88, 0.05), 0x1f2736, bx - 0.86, 1.32, bz - 0.36);
    addPart(matteParts, new THREE.BoxGeometry(0.05, 0.88, 0.05), 0x1f2736, bx + 0.86, 1.32, bz - 0.36);
    addPart(matteParts, new THREE.BoxGeometry(1.72, 0.76, 0.03), 0x1d2534, bx, 1.28, bz - 0.38);
    // Subtle pegboard horizontal slat accents
    for (let r = 0; r < 6; r++) {
      addPart(matteParts, new THREE.BoxGeometry(1.60, 0.008, 0.008), 0x2a3448, bx, 0.98 + r * 0.11, bz - 0.362);
    }
    // Upper steel shelf above pegboard
    addPart(matteParts, new THREE.BoxGeometry(1.80, 0.035, 0.24), 0x232c3d, bx, 1.69, bz - 0.29);
    // Small parts bins on outer edges of upper shelf (leaving center wall sign clear)
    addPart(matteParts, new THREE.BoxGeometry(0.22, 0.14, 0.18), 0x0284c7, bx - 0.72, 1.78, bz - 0.29);
    addPart(matteParts, new THREE.BoxGeometry(0.24, 0.13, 0.18), 0xb45309, bx + 0.72, 1.775, bz - 0.29);

    // 4. Crimson Rolling Mechanics Tool Chest (x = -1.12, z = -0.56)
    const cx = -1.12;
    const cz = -0.56;
    // 4 rubber casters
    for (const wx of [cx - 0.30, cx + 0.30]) {
      for (const wz of [cz - 0.18, cz + 0.18]) {
        addPart(matteParts, new THREE.CylinderGeometry(0.05, 0.05, 0.04, 12), 0x0f1218, wx, 0.05, wz, 0, 0, Math.PI / 2);
      }
    }
    // Cabinet shell & rubber top mat
    addPart(matteParts, new THREE.BoxGeometry(0.72, 0.80, 0.48), 0x8f1d1d, cx, 0.50, cz);
    addPart(matteParts, new THREE.BoxGeometry(0.74, 0.025, 0.50), 0x161b24, cx, 0.912, cz);
    // 6 drawer fronts with dark horizontal shadow reveals
    const drawerHeights = [0.08, 0.08, 0.09, 0.11, 0.13, 0.16];
    let dy = 0.84;
    for (const dh of drawerHeights) {
      const centerY = dy - dh * 0.5;
      addPart(matteParts, new THREE.BoxGeometry(0.64, dh - 0.015, 0.025), 0xb91c1c, cx, centerY, cz + 0.242);
      // Chrome handle bar
      addPart(metalParts, new THREE.BoxGeometry(0.46, 0.016, 0.022), 0xe2e8f0, cx, centerY + dh * 0.12, cz + 0.264);
      dy -= dh + 0.016;
    }
    // Side push handle
    addPart(metalParts, new THREE.BoxGeometry(0.02, 0.02, 0.36), 0xcbd5e1, cx - 0.42, 0.78, cz);
    addPart(metalParts, new THREE.BoxGeometry(0.06, 0.02, 0.02), 0xcbd5e1, cx - 0.39, 0.78, cz - 0.15);
    addPart(metalParts, new THREE.BoxGeometry(0.06, 0.02, 0.02), 0xcbd5e1, cx - 0.39, 0.78, cz + 0.15);

    // 5. Three Refrigerant Cylinders (R-454B, R-410A, Recovery)
    // R-454B gray w/ red A2L shoulder band (floor right of bench)
    addPart(matteParts, new THREE.CylinderGeometry(0.125, 0.125, 0.36, 16), 0x64748b, 1.38, 0.20, -0.52);
    addPart(matteParts, new THREE.CylinderGeometry(0.125, 0.125, 0.055, 16), 0xdc2626, 1.38, 0.39, -0.52);
    addPart(matteParts, new THREE.SphereGeometry(0.124, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), 0x64748b, 1.38, 0.415, -0.52);
    addPart(matteParts, new THREE.CylinderGeometry(0.075, 0.08, 0.07, 12), 0x475569, 1.38, 0.54, -0.52);
    addPart(metalParts, new THREE.CylinderGeometry(0.018, 0.018, 0.06, 10), 0xd97706, 1.38, 0.55, -0.52);
    // R-410A rose-pink cylinder (lower workbench shelf)
    addPart(matteParts, new THREE.CylinderGeometry(0.115, 0.115, 0.32, 16), 0xc06384, 0.72, 0.40, -0.52);
    addPart(matteParts, new THREE.SphereGeometry(0.114, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), 0xc06384, 0.72, 0.555, -0.52);
    addPart(matteParts, new THREE.CylinderGeometry(0.068, 0.072, 0.065, 12), 0x9f4f6b, 0.72, 0.67, -0.52);
    addPart(metalParts, new THREE.CylinderGeometry(0.015, 0.015, 0.05, 10), 0xd97706, 0.72, 0.68, -0.52);
    // Yellow/gray EPA recovery tank (floor right)
    addPart(matteParts, new THREE.CylinderGeometry(0.135, 0.135, 0.24, 16), 0x475569, 1.78, 0.14, -0.44);
    addPart(matteParts, new THREE.CylinderGeometry(0.135, 0.135, 0.14, 16), 0xd4a017, 1.78, 0.33, -0.44);
    addPart(matteParts, new THREE.SphereGeometry(0.134, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), 0xd4a017, 1.78, 0.395, -0.44);
    addPart(matteParts, new THREE.CylinderGeometry(0.085, 0.09, 0.08, 12), 0xb8860b, 1.78, 0.535, -0.44);
    addPart(metalParts, new THREE.CylinderGeometry(0.016, 0.016, 0.06, 10), 0xd97706, 1.78, 0.545, -0.44);

    // 6. Workbench HVAC Tools & Equipment
    // Veto-style black/amber service bag on bench left corner
    addPart(matteParts, new THREE.BoxGeometry(0.28, 0.24, 0.22), 0x161a22, -0.40, 1.00, -0.54, 0, 0.28, 0);
    addPart(matteParts, new THREE.BoxGeometry(0.29, 0.045, 0.23), 0xf59e0b, -0.40, 0.905, -0.54, 0, 0.28, 0);
    addPart(matteParts, new THREE.BoxGeometry(0.26, 0.10, 0.04), 0x262d3a, -0.37, 0.99, -0.43, -0.18, 0.28, 0);
    addPart(matteParts, new THREE.BoxGeometry(0.14, 0.03, 0.03), 0xd97706, -0.40, 1.155, -0.54, 0, 0.28, 0);

    // Spare Eaton-style black contactor on bench
    addPart(matteParts, new THREE.BoxGeometry(0.068, 0.075, 0.085), 0x1e2430, -0.06, 0.92, -0.38, 0, -0.35, 0);
    addPart(metalParts, new THREE.BoxGeometry(0.052, 0.018, 0.065), 0xcbd5e1, -0.06, 0.96, -0.38, 0, -0.35, 0);

    // Yellow/black clamp multimeter on small bench stand
    const mx = 0.18;
    const my = 0.99;
    const mz = -0.34;
    addPart(matteParts, new THREE.BoxGeometry(0.092, 0.175, 0.042), 0xeab308, mx, my, mz, -0.34, -0.18, 0);
    addPart(matteParts, new THREE.BoxGeometry(0.098, 0.11, 0.034), 0x18181b, mx, my - 0.01, mz - 0.005, -0.34, -0.18, 0);
    // Clamp jaws on top of meter
    addPart(matteParts, new THREE.TorusGeometry(0.028, 0.009, 8, 16, Math.PI * 1.4), 0x1f242d, mx, my + 0.105, mz - 0.038, -0.34, -0.18, 0.9);
    // Rotary dial knob
    addPart(matteParts, new THREE.CylinderGeometry(0.022, 0.022, 0.014, 14), 0x1f242d, mx, my - 0.032, mz + 0.024, Math.PI / 2 - 0.34, -0.18, 0);

    // Analog Manifold Gauge Body & Stand (x = 0.56, z = -0.56)
    const gx = 0.56;
    const gz = -0.56;
    addPart(matteParts, new THREE.BoxGeometry(0.24, 0.06, 0.055), 0x334155, gx, 0.96, gz);
    // Blue low-side rubber boot & red high-side rubber boot
    addPart(matteParts, new THREE.CylinderGeometry(0.058, 0.058, 0.042, 18), 0x1d4ed8, gx - 0.078, 1.04, gz, Math.PI / 2, 0, 0);
    addPart(matteParts, new THREE.CylinderGeometry(0.058, 0.058, 0.042, 18), 0xb91c1c, gx + 0.078, 1.04, gz, Math.PI / 2, 0, 0);
    // Small brass manifold handwheel stems & flare fittings
    addPart(metalParts, new THREE.CylinderGeometry(0.012, 0.012, 0.05, 10), 0xd97706, gx - 0.135, 0.96, gz, 0, 0, Math.PI / 2);
    addPart(metalParts, new THREE.CylinderGeometry(0.012, 0.012, 0.05, 10), 0xd97706, gx + 0.135, 0.96, gz, 0, 0, Math.PI / 2);
    addPart(metalParts, new THREE.CylinderGeometry(0.010, 0.010, 0.05, 10), 0xd97706, gx, 0.915, gz);
    addPart(matteParts, new THREE.CylinderGeometry(0.022, 0.022, 0.022, 10), 0x1d4ed8, gx - 0.165, 0.96, gz, 0, 0, Math.PI / 2);
    addPart(matteParts, new THREE.CylinderGeometry(0.022, 0.022, 0.022, 10), 0xb91c1c, gx + 0.165, 0.96, gz, 0, 0, Math.PI / 2);
    // Draped blue/yellow/red charging hoses merged into matte batch
    const hoseSpecs: Array<{ pts: THREE.Vector3[]; color: number }> = [
      {
        color: 0x2563eb,
        pts: [
          new THREE.Vector3(gx - 0.078, 0.93, gz + 0.02),
          new THREE.Vector3(gx - 0.14, 0.89, gz + 0.16),
          new THREE.Vector3(gx - 0.02, 0.89, gz + 0.24)
        ]
      },
      {
        color: 0xeab308,
        pts: [
          new THREE.Vector3(gx, 0.91, gz + 0.02),
          new THREE.Vector3(gx + 0.03, 0.89, gz + 0.18),
          new THREE.Vector3(gx + 0.16, 0.89, gz + 0.22)
        ]
      },
      {
        color: 0xdc2626,
        pts: [
          new THREE.Vector3(gx + 0.078, 0.93, gz + 0.02),
          new THREE.Vector3(gx + 0.18, 0.89, gz + 0.12),
          new THREE.Vector3(gx + 0.28, 0.89, gz + 0.20)
        ]
      }
    ];
    for (const h of hoseSpecs) {
      const curve = new THREE.CatmullRomCurve3(h.pts);
      addPart(matteParts, new THREE.TubeGeometry(curve, 12, 0.0085, 6, false), h.color, 0, 0, 0);
    }

    // Compact blue vacuum pump on lower workbench shelf
    addPart(matteParts, new THREE.BoxGeometry(0.28, 0.16, 0.13), 0x1e293b, -0.22, 0.32, -0.54);
    addPart(matteParts, new THREE.CylinderGeometry(0.068, 0.068, 0.16, 12), 0x0284c7, -0.11, 0.34, -0.54, 0, 0, Math.PI / 2);
    addPart(matteParts, new THREE.BoxGeometry(0.18, 0.025, 0.03), 0x0f172a, -0.18, 0.44, -0.54);
    addPart(metalParts, new THREE.CylinderGeometry(0.015, 0.015, 0.05, 8), 0xd97706, -0.06, 0.42, -0.54);

    // Shop stool tucked slightly front-right
    const sx = 1.04;
    const sz = 0.22;
    addPart(matteParts, new THREE.CylinderGeometry(0.175, 0.165, 0.055, 18), 0x1e2430, sx, 0.58, sz);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      addPart(
        matteParts,
        new THREE.CylinderGeometry(0.013, 0.013, 0.60, 8),
        0x334155,
        sx + Math.cos(a) * 0.13,
        0.28,
        sz + Math.sin(a) * 0.13,
        Math.sin(a) * 0.18,
        0,
        -Math.cos(a) * 0.18
      );
    }
    addPart(matteParts, new THREE.TorusGeometry(0.165, 0.010, 6, 18), 0x334155, sx, 0.20, sz, Math.PI / 2, 0, 0);

    // Overhead dark conical industrial pendant shade (x = 0.28, y = 2.15, z = -0.46)
    addPart(matteParts, new THREE.ConeGeometry(0.27, 0.20, 22, 1, true), 0x181f2c, 0.28, 2.15, -0.46);
    addPart(matteParts, new THREE.CylinderGeometry(0.055, 0.075, 0.08, 16), 0x10151f, 0.28, 2.27, -0.46);
    addPart(matteParts, new THREE.CylinderGeometry(0.011, 0.011, 0.90, 8), 0x111827, 0.28, 2.75, -0.46);

    // 7. Metallic Hardware & Copper/Brass Batch
    // 2 Brushed-aluminum 45/5 uF dual-run capacitors standing on bench
    for (const capX of [-0.10, 0.02]) {
      addPart(metalParts, new THREE.CylinderGeometry(0.032, 0.032, 0.108, 16), 0xcbd5e1, capX, 0.936, -0.66);
      // Terminal spades on top
      addPart(metalParts, new THREE.BoxGeometry(0.008, 0.016, 0.004), 0xe2e8f0, capX - 0.012, 0.996, -0.66);
      addPart(metalParts, new THREE.BoxGeometry(0.008, 0.016, 0.004), 0xe2e8f0, capX + 0.012, 0.996, -0.66);
      addPart(metalParts, new THREE.BoxGeometry(0.008, 0.016, 0.004), 0xe2e8f0, capX, 0.996, -0.648);
    }

    // Stacked coils of bright copper refrigeration tubing (pegboard + bench)
    for (let k = 0; k < 3; k++) {
      addPart(
        metalParts,
        new THREE.TorusGeometry(0.115 - k * 0.012, 0.010, 8, 24),
        0xd97745,
        -0.16,
        1.34,
        -0.84 + k * 0.018
      );
      addPart(
        metalParts,
        new THREE.TorusGeometry(0.14 - k * 0.013, 0.010, 8, 24),
        0xd97745,
        0.86,
        0.895 + k * 0.018,
        -0.44,
        Math.PI / 2,
        0,
        0
      );
    }

    // Pegboard row of chrome wrenches & nut-drivers
    for (let i = 0; i < 6; i++) {
      const wx = 0.24 + i * 0.095;
      const wh = 0.16 + (i % 3) * 0.04;
      addPart(metalParts, new THREE.BoxGeometry(0.018, wh, 0.008), 0xd1d5db, wx, 1.32 - wh * 0.18, -0.86);
      addPart(metalParts, new THREE.TorusGeometry(0.016, 0.006, 6, 12), 0xd1d5db, wx, 1.32 + wh * 0.34, -0.86);
    }

    // Horizontal steel electrical conduit pipe along back wall
    addPart(metalParts, new THREE.CylinderGeometry(0.014, 0.014, 5.2, 10), 0x94a3b8, 0.2, 1.92, -1.21, 0, 0, Math.PI / 2);

    // Build merged matte mesh (1 DC)
    const matteGeo = mergeVertexColoredParts(matteParts);
    const matteMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.62,
      metalness: 0.2
    });
    const matteMesh = new THREE.Mesh(matteGeo, matteMat);
    matteMesh.castShadow = true;
    matteMesh.receiveShadow = true;
    this.root.add(matteMesh);
    this.geometries.push(matteGeo);
    this.materials.push(matteMat);

    // Build merged metallic mesh (1 DC)
    const metalGeo = mergeVertexColoredParts(metalParts);
    const metalMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.24,
      metalness: 0.88
    });
    const metalMesh = new THREE.Mesh(metalGeo, metalMat);
    metalMesh.castShadow = true;
    metalMesh.receiveShadow = false;
    this.root.add(metalMesh);
    this.geometries.push(metalGeo);
    this.materials.push(metalMat);

    // Immediately dispose all temporary unmerged geometries
    for (const g of tempGeos) g.dispose();

    // 8. Atmospheric Emissive Accents & Procedural Decals
    // Warm pendant filament bulb (1 DC)
    const bulbGeo = new THREE.SphereGeometry(0.055, 14, 12);
    this.bulbMat = new THREE.MeshBasicMaterial({ color: 0xffd79a });
    const bulb = new THREE.Mesh(bulbGeo, this.bulbMat);
    bulb.position.set(0.28, 2.08, -0.46);
    this.root.add(bulb);
    this.geometries.push(bulbGeo);
    this.materials.push(this.bulbMat);

    // Backlit twilight-indigo transom garage window panes (1 DC)
    const winGeo = new THREE.PlaneGeometry(2.54, 0.56);
    const winMat = new THREE.MeshBasicMaterial({ color: 0x243b6b });
    const winMesh = new THREE.Mesh(winGeo, winMat);
    winMesh.position.set(0.25, 2.28, -1.23);
    this.root.add(winMesh);
    this.geometries.push(winGeo);
    this.materials.push(winMat);

    // Procedural backlit LED wall status board (1 DC) — clearly above pegboard shelf
    const boardTex = this.createStatusBoardTexture();
    this.textures.push(boardTex);
    const boardGeo = new THREE.PlaneGeometry(0.98, 0.25);
    const boardMat = new THREE.MeshBasicMaterial({ map: boardTex });
    const board = new THREE.Mesh(boardGeo, boardMat);
    board.position.set(0.25, 1.98, -1.14);
    this.root.add(board);
    this.geometries.push(boardGeo);
    this.materials.push(boardMat);

    // Glowing backlit multimeter LCD screen (1 DC)
    const lcdTex = this.createMeterLcdTexture();
    this.textures.push(lcdTex);
    const lcdGeo = new THREE.PlaneGeometry(0.068, 0.042);
    const lcdMat = new THREE.MeshBasicMaterial({ map: lcdTex });
    const lcd = new THREE.Mesh(lcdGeo, lcdMat);
    lcd.position.set(mx + 0.004, my + 0.036, mz + 0.011);
    lcd.rotation.set(-0.34, -0.18, 0);
    this.root.add(lcd);
    this.geometries.push(lcdGeo);
    this.materials.push(lcdMat);

    // Backlit manifold twin gauge dials (1 DC)
    const dialTex = this.createManifoldDialsTexture();
    this.textures.push(dialTex);
    const dialGeo = new THREE.PlaneGeometry(0.26, 0.11);
    const dialMat = new THREE.MeshBasicMaterial({ map: dialTex, transparent: true });
    const dial = new THREE.Mesh(dialGeo, dialMat);
    dial.position.set(gx, 1.04, gz + 0.023);
    this.root.add(dial);
    this.geometries.push(dialGeo);
    this.materials.push(dialMat);

    // Subtle floating warm-amber shop dust motes (1 DC)
    const dustCount = 48;
    const dustPos = new Float32Array(dustCount * 3);
    this.dustBaseY = new Float32Array(dustCount);
    this.dustPhase = new Float32Array(dustCount);
    for (let i = 0; i < dustCount; i++) {
      // Deterministic spread inside the pendant light cone
      const u = ((i * 73) % 97) / 97;
      const v = ((i * 41) % 89) / 89;
      const w = ((i * 29) % 83) / 83;
      const angle = u * Math.PI * 2;
      const radius = 0.08 + v * 0.85;
      dustPos[i * 3] = 0.28 + Math.cos(angle) * radius;
      const baseY = 0.96 + w * 1.08;
      dustPos[i * 3 + 1] = baseY;
      dustPos[i * 3 + 2] = -0.46 + Math.sin(angle) * radius * 0.72;
      this.dustBaseY[i] = baseY;
      this.dustPhase[i] = u * Math.PI * 2;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dustTex = this.createSoftDotTexture();
    this.textures.push(dustTex);
    const dustMat = new THREE.PointsMaterial({
      color: 0xffd59e,
      map: dustTex,
      size: 0.032,
      transparent: true,
      opacity: 0.45,
      depthWrite: false
    });
    this.dustPoints = new THREE.Points(dustGeo, dustMat);
    this.root.add(this.dustPoints);
    this.geometries.push(dustGeo);
    this.materials.push(dustMat);

    // 9. Dedicated Nocturnal Menu Lighting Rig
    const hemi = new THREE.HemisphereLight(0x4b6399, 0x101728, 0.92);
    this.root.add(hemi);

    const key = new THREE.DirectionalLight(0xffc994, 2.35);
    key.position.set(0.65, 2.55, 0.95);
    key.castShadow = true;
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
    key.shadow.mapSize.set(isMobile ? 1024 : 2048, isMobile ? 1024 : 2048);
    key.shadow.camera.near = 0.4;
    key.shadow.camera.far = 7.5;
    key.shadow.camera.left = -2.4;
    key.shadow.camera.right = 2.4;
    key.shadow.camera.top = 2.4;
    key.shadow.camera.bottom = -2.4;
    this.root.add(key);

    this.pendantLight = new THREE.PointLight(0xffb870, 1.95, 5.2, 1.3);
    this.pendantLight.position.set(0.28, 2.00, -0.42);
    this.pendantLight.castShadow = false;
    this.root.add(this.pendantLight);

    const rimLight = new THREE.PointLight(0x38bdf8, 1.35, 6.2, 1.4);
    rimLight.position.set(-0.35, 2.15, -0.92);
    rimLight.castShadow = false;
    this.root.add(rimLight);
  }

  private createConcreteFloorTexture(): THREE.CanvasTexture {
    const [c, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = '#181e2c';
    ctx.fillRect(0, 0, 512, 512);
    // Subtle speckle
    for (let i = 0; i < 3600; i++) {
      const x = (i * 97 + (i % 13) * 19) % 512;
      const y = (i * 53 + (i % 29) * 11) % 512;
      const shade = 20 + (i % 20);
      ctx.fillStyle = `rgb(${shade}, ${shade + 5}, ${shade + 14})`;
      ctx.fillRect(x, y, 2, 2);
    }
    // Expansion joints
    ctx.strokeStyle = 'rgba(7, 11, 22, 0.85)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 508, 508);
    ctx.beginPath();
    ctx.moveTo(256, 0);
    ctx.lineTo(256, 512);
    ctx.moveTo(0, 256);
    ctx.lineTo(512, 256);
    ctx.stroke();
    return finalizeTexture(c, 5, 5);
  }

  private createStatusBoardTexture(): THREE.CanvasTexture {
    const [c, ctx] = makeCanvas(512, 128);
    ctx.fillStyle = '#090e1a';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 5;
    ctx.strokeRect(4, 4, 504, 120);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 34px monospace';
    ctx.fillText('BAY 04 // NIGHT SHIFT', 34, 56);
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 22px monospace';
    ctx.fillText('72°F  44% RH  24/7 DISPATCH', 34, 96);
    return finalizeTexture(c);
  }

  private createMeterLcdTexture(): THREE.CanvasTexture {
    const [c, ctx] = makeCanvas(256, 160);
    ctx.fillStyle = '#0c3547';
    ctx.fillRect(0, 0, 256, 160);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 248, 152);
    ctx.fillStyle = '#7dd3fc';
    ctx.font = 'bold 54px monospace';
    ctx.fillText('240.2', 24, 90);
    ctx.font = 'bold 22px monospace';
    ctx.fillText('VAC  AUTO  TRMS', 24, 134);
    return finalizeTexture(c);
  }

  private createManifoldDialsTexture(): THREE.CanvasTexture {
    const [c, ctx] = makeCanvas(512, 220);
    ctx.clearRect(0, 0, 512, 220);
    const drawGauge = (cx: number, accent: string, psi: string, label: string) => {
      ctx.beginPath();
      ctx.arc(cx, 110, 88, 0, Math.PI * 2);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.lineWidth = 8;
      ctx.strokeStyle = accent;
      ctx.stroke();
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 34px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(psi, cx, 114);
      ctx.fillStyle = accent;
      ctx.font = 'bold 20px monospace';
      ctx.fillText(label, cx, 150);
    };
    drawGauge(104, '#38bdf8', '118', 'LOW PSI');
    drawGauge(408, '#f87171', '342', 'HIGH PSI');
    return finalizeTexture(c);
  }

  private createSoftDotTexture(): THREE.CanvasTexture {
    const [c, ctx] = makeCanvas(64, 64);
    const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255, 240, 210, 1)');
    grad.addColorStop(0.4, 'rgba(255, 213, 158, 0.65)');
    grad.addColorStop(1, 'rgba(255, 213, 158, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    return finalizeTexture(c);
  }

  public getCameraPose(
    aspect: number,
    elapsedSec: number,
    outPos: THREE.Vector3,
    outTarget: THREE.Vector3
  ): void {
    const t = elapsedSec;
    if (aspect >= 1.1) {
      // Desktop landscape: frame illuminated workbench & tool chest cleanly across right ~65%
      outPos.set(
        0.74 + Math.sin(t * 0.18) * 0.18,
        1.48 + Math.sin(t * 0.13) * 0.04,
        2.18 + Math.cos(t * 0.16) * 0.10
      );
      outTarget.set(-0.18, 1.02, -0.45);
    } else {
      // Mobile portrait: pull back so sign, pendant, workbench, and lower shelf frame cleanly
      outPos.set(
        0.34 + Math.sin(t * 0.18) * 0.14,
        1.62 + Math.sin(t * 0.13) * 0.04,
        2.95 + Math.cos(t * 0.16) * 0.08
      );
      outTarget.set(0.15, 1.05, -0.46);
    }
  }

  public setLodScale(lodScale: number): void {
    this.dustLodScale = lodScale;
    this.dustPoints.visible = !this.isPotatoPreset && this.dustLodScale >= 0.7;
  }

  public applyGraphicsTier(config: ResolvedGraphicsConfig, _microMaps: MicroMapSet): void {
    this.isPotatoPreset = config.preset === 'potato';
    for (const m of this.materials) {
      if (m instanceof THREE.MeshStandardMaterial) {
        m.envMapIntensity = config.envMapIntensity;
      }
    }
    this.dustPoints.visible = !this.isPotatoPreset && this.dustLodScale >= 0.7;
  }

  public update(_dt: number, elapsedSec: number): void {
    // Gentle warm overhead lamp breathing
    const pulse = 1 + Math.sin(elapsedSec * 1.4) * 0.045 + Math.sin(elapsedSec * 3.7) * 0.015;
    this.pendantLight.intensity = 1.95 * pulse;
    const shade = 0.95 + Math.sin(elapsedSec * 1.4) * 0.05;
    this.bulbMat.color.setRGB(1.0 * shade, 0.84 * shade, 0.60 * shade);

    // Subtle floating dust motes
    const posAttr = this.dustPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    for (let i = 0; i < this.dustBaseY.length; i++) {
      arr[i * 3 + 1] = this.dustBaseY[i] + Math.sin(elapsedSec * 0.35 + this.dustPhase[i]) * 0.06;
    }
    posAttr.needsUpdate = true;
  }

  public dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    for (const t of this.textures) t.dispose();
    this.geometries = [];
    this.materials = [];
    this.textures = [];
  }
}
