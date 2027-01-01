import * as THREE from 'three';

/**
 * Drop-in override map so future Blender Meshopt .glb studio models can replace
 * procedural composite meshes with zero Tool Shop UI or stage rewrites.
 */
export const SHOP_TOOL_GLB_OVERRIDES: Partial<Record<string, string>> = {
  driver_manual_5_16: '/models/tools/driver_manual_516.glb',
  driver_ratchet_flip_bit: '/models/tools/driver_ratchet.glb',
  driver_milwaukee_m12: '/models/tools/driver_brushless_12v.glb',
  meter_klein_mm325: '/models/tools/meter_starter.glb',
  meter_compact_clamp: '/models/tools/meter_compact_clamp.glb',
  meter_pro_inrush_clamp: '/models/tools/meter_pro_inrush.glb',
  meter_fieldpiece_sc680: '/models/tools/meter_wireless_swivel.glb',
  manifold_yj_42004: '/models/tools/manifold_analog_2v.glb',
  manometer_dual_port_digital: '/models/tools/manometer_dual_port.glb',
  manifold_fieldpiece_sm482v: '/models/tools/manifold_smart_4port.glb',
  thermal_flir_edge_pro: '/models/tools/thermal_camera.glb'
};

interface BuiltToolResources {
  group: THREE.Group;
  textures: THREE.Texture[];
}

function makeMat(
  color: number,
  roughness: number,
  metalness: number,
  extra?: Partial<THREE.MeshStandardMaterialParameters>
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    envMapIntensity: metalness > 0.5 ? 1.35 : 0.72,
    ...extra
  });
}

function addMesh(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function makeLcdTexture(
  bg: string,
  fg: string,
  title: string,
  mainValue: string,
  subText: string,
  accent: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 160);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 5;
  ctx.strokeRect(4, 4, 248, 152);
  ctx.fillStyle = accent;
  ctx.font = 'bold 18px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(title, 16, 30);
  ctx.fillStyle = fg;
  ctx.font = 'bold 50px monospace';
  ctx.textAlign = 'right';
  ctx.fillText(mainValue, 238, 100);
  ctx.font = 'bold 16px monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = accent;
  ctx.fillText(subText, 16, 138);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeAnalogGaugeTexture(rimColor: string, label: string, unit: string, angleDeg: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(128, 128, 120, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 14;
  ctx.strokeStyle = rimColor;
  ctx.stroke();

  for (let i = 0; i <= 12; i++) {
    const a = THREE.MathUtils.degToRad(135 + (i / 12) * 270);
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * 84, 128 + Math.sin(a) * 84);
    ctx.lineTo(128 + Math.cos(a) * 104, 128 + Math.sin(a) * 104);
    ctx.strokeStyle = i % 3 === 0 ? '#0f172a' : '#64748b';
    ctx.lineWidth = i % 3 === 0 ? 6 : 3;
    ctx.stroke();
  }
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 28px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(label, 128, 86);
  ctx.fillStyle = rimColor;
  ctx.font = 'bold 20px monospace';
  ctx.fillText(unit, 128, 196);

  ctx.save();
  ctx.translate(128, 128);
  ctx.rotate(THREE.MathUtils.degToRad(angleDeg));
  ctx.beginPath();
  ctx.moveTo(-18, 0);
  ctx.lineTo(86, 0);
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 12, 0, Math.PI * 2);
  ctx.fillStyle = '#0f172a';
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeThermalPreviewTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(132, 92, 12, 128, 96, 120);
  grad.addColorStop(0, '#fff7cc');
  grad.addColorStop(0.24, '#f97316');
  grad.addColorStop(0.5, '#c026d3');
  grad.addColorStop(0.78, '#312e81');
  grad.addColorStop(1, '#09090b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 192);
  // Reticle crosshair + live peak tag
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(132, 92, 18, 0, Math.PI * 2);
  ctx.moveTo(106, 92);
  ctx.lineTo(158, 92);
  ctx.moveTo(132, 66);
  ctx.lineTo(132, 118);
  ctx.stroke();
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(10, 10, 114, 30);
  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 18px monospace';
  ctx.fillText('MAX 194°F', 16, 31);
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(10, 154, 88, 26);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('IRONBOW', 18, 172);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeBottleLabelTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0284c7';
  ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 28, 512, 12);
  ctx.fillRect(0, 216, 512, 12);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 58px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('BIG BLU', 256, 126);
  ctx.fillStyle = '#bae6fd';
  ctx.font = 'bold 26px monospace';
  ctx.fillText('MICRO-LEAK DETECTOR', 256, 174);
  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 20px monospace';
  ctx.fillText('NFPA 54 / EPA 608 SAFE', 256, 204);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function buildNutDriver(
  gripColor: number,
  accentColor: number,
  ratchet: boolean
): THREE.Group {
  const g = new THREE.Group();
  const gripMat = makeMat(gripColor, 0.72, 0.04);
  const rubberMat = makeMat(0x111827, 0.84, 0.04);
  const accentMat = makeMat(accentColor, 0.36, 0.45);
  const chromeMat = makeMat(0xe2e8f0, 0.16, 0.94);

  // Sculpted cushion-grip handle angled heroically for turntable showcase
  const inner = new THREE.Group();
  inner.rotation.z = -Math.PI * 0.18;
  inner.rotation.x = 0.08;

  addMesh(inner, new THREE.CylinderGeometry(0.036, 0.030, 0.19, 14), gripMat, 0, -0.06, 0);
  // Rubber fluted comfort bands
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    addMesh(
      inner,
      new THREE.BoxGeometry(0.011, 0.145, 0.012),
      rubberMat,
      Math.cos(a) * 0.034,
      -0.06,
      Math.sin(a) * 0.034,
      0,
      -a,
      0
    );
  }
  // End cap & bolster ring
  addMesh(inner, new THREE.SphereGeometry(0.031, 14, 10), accentMat, 0, -0.155, 0);
  addMesh(inner, new THREE.CylinderGeometry(0.039, 0.036, 0.022, 16), rubberMat, 0, 0.036, 0);
  if (ratchet) {
    // Reversible knurled ratchet collar + flip-bit indicator ring
    addMesh(inner, new THREE.CylinderGeometry(0.028, 0.032, 0.038, 16), accentMat, 0, 0.062, 0);
    addMesh(inner, new THREE.TorusGeometry(0.027, 0.0045, 8, 18), chromeMat, 0, 0.072, 0, Math.PI / 2, 0, 0);
  }
  // Hollow magnetic chrome shaft
  addMesh(inner, new THREE.CylinderGeometry(0.0085, 0.0085, 0.24, 14), chromeMat, 0, 0.175, 0);
  // 5/16" hex nut socket collar + tip
  addMesh(inner, new THREE.CylinderGeometry(0.0155, 0.0145, 0.045, 6), chromeMat, 0, 0.30, 0);
  if (ratchet) {
    addMesh(inner, new THREE.CylinderGeometry(0.0168, 0.0168, 0.011, 12), accentMat, 0, 0.285, 0);
  }
  addMesh(inner, new THREE.CylinderGeometry(0.009, 0.009, 0.014, 6), rubberMat, 0, 0.32, 0);

  g.add(inner);
  return g;
}

function buildM12HexDriver(): THREE.Group {
  const g = new THREE.Group();
  const redMat = makeMat(0xdc2626, 0.42, 0.14);
  const darkMat = makeMat(0x0f172a, 0.82, 0.05);
  const metalMat = makeMat(0xdbeafe, 0.22, 0.92);
  const gunMat = makeMat(0x334155, 0.36, 0.78);
  const ledMat = makeMat(0xe0f2fe, 0.15, 0.1, { emissive: new THREE.Color(0xbae6fd), emissiveIntensity: 1.8 });

  // Upper brushless motor housing
  addMesh(g, new THREE.BoxGeometry(0.076, 0.088, 0.18), redMat, 0, 0.13, -0.02);
  addMesh(g, new THREE.CylinderGeometry(0.041, 0.041, 0.16, 16), redMat, 0, 0.13, -0.015, Math.PI / 2, 0, 0);
  // Black molded ventilation louvers
  for (let i = 0; i < 4; i++) {
    addMesh(g, new THREE.BoxGeometry(0.082, 0.007, 0.058), darkMat, 0, 0.112 + i * 0.014, -0.05);
  }
  // Brushed aluminum gear nose + 1/4" quick-release hex chuck + tri-LED bezel
  addMesh(g, new THREE.CylinderGeometry(0.029, 0.036, 0.052, 16), gunMat, 0, 0.13, 0.095, Math.PI / 2, 0, 0);
  addMesh(g, new THREE.CylinderGeometry(0.019, 0.022, 0.034, 16), darkMat, 0, 0.13, 0.132, Math.PI / 2, 0, 0);
  addMesh(g, new THREE.CylinderGeometry(0.013, 0.013, 0.016, 6), metalMat, 0, 0.13, 0.156, Math.PI / 2, 0, 0);
  addMesh(g, new THREE.CylinderGeometry(0.010, 0.010, 0.064, 6), metalMat, 0, 0.13, 0.192, Math.PI / 2, 0, 0);
  addMesh(g, new THREE.CylinderGeometry(0.014, 0.014, 0.026, 6), redMat, 0, 0.13, 0.228, Math.PI / 2, 0, 0);
  // Tri-LED ring nodes
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
    addMesh(g, new THREE.SphereGeometry(0.0055, 8, 8), ledMat, Math.cos(a) * 0.025, 0.13 + Math.sin(a) * 0.025, 0.122);
  }
  // Ergonomic angled grip + trigger + 12V battery foot
  addMesh(g, new THREE.BoxGeometry(0.056, 0.18, 0.068), redMat, 0, 0.015, -0.02, -0.18, 0, 0);
  addMesh(g, new THREE.BoxGeometry(0.060, 0.15, 0.034), darkMat, 0, 0.015, -0.038, -0.18, 0, 0);
  addMesh(g, new THREE.BoxGeometry(0.028, 0.042, 0.036), darkMat, 0, 0.065, 0.035, -0.18, 0, 0);
  // M12 battery pack base
  addMesh(g, new THREE.BoxGeometry(0.072, 0.048, 0.105), darkMat, 0, -0.09, -0.03);
  addMesh(g, new THREE.BoxGeometry(0.068, 0.012, 0.098), redMat, 0, -0.062, -0.03);
  // Belt clip
  addMesh(g, new THREE.BoxGeometry(0.006, 0.072, 0.022), metalMat, 0.042, -0.06, -0.04);

  return g;
}

function buildMeterModel(
  bodyColor: number,
  holsterColor: number,
  withClampJaw: boolean,
  withSwivelHead: boolean,
  lcdTex: THREE.CanvasTexture,
  lcdEmissive: number,
  accentColor: number
): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = makeMat(bodyColor, 0.48, 0.14);
  const holsterMat = makeMat(holsterColor, 0.78, 0.05);
  const darkMat = makeMat(0x0f172a, 0.75, 0.12);
  const metalMat = makeMat(0xdbeafe, 0.18, 0.94);
  const accentMat = makeMat(accentColor, 0.42, 0.25);

  // Main body + protective side ribs
  addMesh(g, new THREE.BoxGeometry(0.118, 0.228, 0.046), holsterMat, 0, 0, 0);
  addMesh(g, new THREE.BoxGeometry(0.106, 0.214, 0.052), bodyMat, 0, 0, 0.002);
  for (const sy of [-0.06, -0.025, 0.01, 0.045]) {
    addMesh(g, new THREE.BoxGeometry(0.126, 0.012, 0.048), darkMat, 0, sy, 0);
  }

  // Backlit LCD window
  const lcdMat = makeMat(0xffffff, 0.25, 0.05, {
    map: lcdTex,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: lcdTex,
    emissiveIntensity: lcdEmissive
  });
  addMesh(g, new THREE.BoxGeometry(0.094, 0.068, 0.006), darkMat, 0, 0.062, 0.027);
  addMesh(g, new THREE.PlaneGeometry(0.086, 0.056), lcdMat, 0, 0.062, 0.0315);

  // 4 tactile function buttons
  for (let i = 0; i < 4; i++) {
    addMesh(g, new THREE.BoxGeometry(0.018, 0.013, 0.009), i === 0 ? accentMat : darkMat, -0.033 + i * 0.022, 0.014, 0.029);
  }

  // Central rotary range dial
  addMesh(g, new THREE.CylinderGeometry(0.031, 0.034, 0.012, 24), darkMat, 0, -0.034, 0.028, Math.PI / 2, 0, 0);
  addMesh(g, new THREE.BoxGeometry(0.011, 0.056, 0.016), bodyMat, 0, -0.034, 0.033, 0, 0, -0.35);
  addMesh(g, new THREE.BoxGeometry(0.005, 0.016, 0.006), metalMat, -0.007, -0.014, 0.042, 0, 0, -0.35);

  // Recessed banana jack shrouds
  addMesh(g, new THREE.CylinderGeometry(0.014, 0.014, 0.022, 12), makeMat(0xdc2626, 0.55, 0.05), -0.028, -0.118, 0.004);
  addMesh(g, new THREE.CylinderGeometry(0.014, 0.014, 0.022, 12), darkMat, 0.028, -0.118, 0.004);

  if (withClampJaw) {
    const jawGroup = new THREE.Group();
    jawGroup.position.set(0, 0.118, 0);
    if (withSwivelHead) {
      // Fieldpiece SC680 swivel turret ring
      addMesh(jawGroup, new THREE.CylinderGeometry(0.036, 0.042, 0.024, 18), accentMat, 0, 0.005, 0);
      jawGroup.rotation.y = 0.22;
    }
    const makeJaw = (side: -1 | 1): THREE.ExtrudeGeometry => {
      const s = new THREE.Shape();
      s.moveTo(side * 0.016, 0.0);
      s.quadraticCurveTo(side * 0.052, 0.036, side * 0.038, 0.092);
      s.quadraticCurveTo(side * 0.024, 0.120, side * 0.0025, 0.126);
      s.lineTo(side * 0.0025, 0.106);
      s.quadraticCurveTo(side * 0.022, 0.100, side * 0.028, 0.068);
      s.quadraticCurveTo(side * 0.032, 0.036, side * 0.014, 0.008);
      s.closePath();
      const geo = new THREE.ExtrudeGeometry(s, {
        depth: 0.026,
        bevelEnabled: true,
        bevelThickness: 0.003,
        bevelSize: 0.002,
        bevelSegments: 2
      });
      geo.translate(0, 0, -0.013);
      return geo;
    };
    addMesh(jawGroup, makeJaw(-1), darkMat, 0, 0.012, 0);
    addMesh(jawGroup, makeJaw(1), holsterMat, 0, 0.012, 0);
    // Metallic jaw tips
    addMesh(jawGroup, new THREE.BoxGeometry(0.008, 0.022, 0.024), metalMat, -0.006, 0.124, 0);
    addMesh(jawGroup, new THREE.BoxGeometry(0.008, 0.022, 0.024), metalMat, 0.006, 0.124, 0);
    // Red thumb trigger lever
    addMesh(jawGroup, new THREE.BoxGeometry(0.022, 0.052, 0.026), makeMat(0xdc2626, 0.45, 0.1), -0.068, -0.01, 0.002, 0, 0, 0.34);
    g.add(jawGroup);
  }
  return g;
}

function buildAnalogManifold(textures: THREE.Texture[]): THREE.Group {
  const g = new THREE.Group();
  const brassMat = makeMat(0xd9a441, 0.24, 0.88);
  const chromeMat = makeMat(0xe2e8f0, 0.18, 0.94);
  const blueBoot = makeMat(0x1d4ed8, 0.56, 0.08);
  const redBoot = makeMat(0xb91c1c, 0.56, 0.08);
  const darkMat = makeMat(0x0f172a, 0.72, 0.15);

  // Forged brass bar + hanging hook + sight glass + 3 SAE ports
  addMesh(g, new THREE.BoxGeometry(0.28, 0.048, 0.048), brassMat, 0, -0.05, 0);
  addMesh(g, new THREE.CylinderGeometry(0.006, 0.006, 0.11, 8), chromeMat, 0, 0.13, -0.01);
  addMesh(g, new THREE.TorusGeometry(0.026, 0.006, 8, 16, Math.PI * 1.4), chromeMat, 0, 0.20, -0.01, 0, 0, -0.5);
  addMesh(g, new THREE.CylinderGeometry(0.018, 0.018, 0.022, 14), makeMat(0x38bdf8, 0.12, 0.15), 0, -0.05, 0.022, Math.PI / 2, 0, 0);
  for (const px of [-0.09, 0, 0.09]) {
    addMesh(g, new THREE.CylinderGeometry(0.015, 0.015, 0.036, 6), brassMat, px, -0.09, 0);
  }

  // Round Low & High analog gauge cans
  const lowTex = makeAnalogGaugeTexture('#2563eb', 'LOW', 'R-454B', -30);
  const highTex = makeAnalogGaugeTexture('#dc2626', 'HIGH', 'PSIG', 15);
  textures.push(lowTex, highTex);

  addMesh(g, new THREE.CylinderGeometry(0.078, 0.078, 0.048, 28), blueBoot, -0.092, 0.055, 0.005, Math.PI / 2, 0, 0);
  addMesh(g, new THREE.TorusGeometry(0.071, 0.006, 10, 28), chromeMat, -0.092, 0.055, 0.029);
  addMesh(g, new THREE.CircleGeometry(0.068, 28), makeMat(0xffffff, 0.25, 0.05, { map: lowTex }), -0.092, 0.055, 0.032);

  addMesh(g, new THREE.CylinderGeometry(0.078, 0.078, 0.048, 28), redBoot, 0.092, 0.055, 0.005, Math.PI / 2, 0, 0);
  addMesh(g, new THREE.TorusGeometry(0.071, 0.006, 10, 28), chromeMat, 0.092, 0.055, 0.029);
  addMesh(g, new THREE.CircleGeometry(0.068, 28), makeMat(0xffffff, 0.25, 0.05, { map: highTex }), 0.092, 0.055, 0.032);

  // Side valve handwheels
  addMesh(g, new THREE.CylinderGeometry(0.032, 0.028, 0.028, 6), blueBoot, -0.165, -0.05, 0, 0, 0, Math.PI / 2);
  addMesh(g, new THREE.CylinderGeometry(0.032, 0.028, 0.028, 6), redBoot, 0.165, -0.05, 0, 0, 0, Math.PI / 2);
  addMesh(g, new THREE.BoxGeometry(0.03, 0.016, 0.016), darkMat, 0, 0.04, 0);

  return g;
}

function buildDigitalManifold(textures: THREE.Texture[]): THREE.Group {
  const g = new THREE.Group();
  const darkMat = makeMat(0x111827, 0.62, 0.14);
  const bumperMat = makeMat(0xeab308, 0.56, 0.08);
  const brassMat = makeMat(0xd9a441, 0.24, 0.88);
  const chromeMat = makeMat(0xe2e8f0, 0.18, 0.94);
  const blueWheel = makeMat(0x2563eb, 0.45, 0.12);
  const redWheel = makeMat(0xdc2626, 0.45, 0.12);

  addMesh(g, new THREE.BoxGeometry(0.32, 0.195, 0.048), darkMat, 0, 0.01, 0);
  addMesh(g, new THREE.BoxGeometry(0.018, 0.185, 0.054), bumperMat, -0.162, 0.01, 0);
  addMesh(g, new THREE.BoxGeometry(0.018, 0.185, 0.054), bumperMat, 0.162, 0.01, 0);
  addMesh(g, new THREE.BoxGeometry(0.34, 0.016, 0.052), makeMat(0x334155, 0.55, 0.3), 0, 0.108, 0);

  const tex = makeLcdTexture('#082f49', '#7dd3fc', 'SM482V  4-PORT', 'SH 9.8°F', 'SC 10.2°F  •  420 µm', '#38bdf8');
  textures.push(tex);
  addMesh(
    g,
    new THREE.PlaneGeometry(0.268, 0.132),
    makeMat(0xffffff, 0.2, 0.05, {
      map: tex,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: tex,
      emissiveIntensity: 0.95
    }),
    0,
    0.018,
    0.025
  );

  // Brass 4-port manifold block & hanger hook
  addMesh(g, new THREE.BoxGeometry(0.25, 0.048, 0.046), brassMat, 0, -0.106, 0);
  for (const px of [-0.09, -0.03, 0.03, 0.09]) {
    addMesh(g, new THREE.CylinderGeometry(0.014, 0.014, 0.038, 6), brassMat, px, -0.146, 0);
  }
  addMesh(g, new THREE.CylinderGeometry(0.006, 0.006, 0.08, 8), chromeMat, 0, 0.15, -0.01);
  addMesh(g, new THREE.TorusGeometry(0.024, 0.006, 8, 16, Math.PI * 1.4), chromeMat, 0, 0.20, -0.01, 0, 0, -0.5);

  // Side 5-lobe style handwheels
  addMesh(g, new THREE.CylinderGeometry(0.035, 0.031, 0.03, 6), blueWheel, -0.155, -0.106, 0, 0, 0, Math.PI / 2);
  addMesh(g, new THREE.CylinderGeometry(0.035, 0.031, 0.03, 6), redWheel, 0.155, -0.106, 0, 0, 0, Math.PI / 2);

  return g;
}

function buildManometer(textures: THREE.Texture[]): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = makeMat(0x1e293b, 0.56, 0.15);
  const yellowMat = makeMat(0xf59e0b, 0.55, 0.08);
  const brassMat = makeMat(0xd9a441, 0.25, 0.88);
  const darkMat = makeMat(0x0f172a, 0.8, 0.1);

  addMesh(g, new THREE.BoxGeometry(0.11, 0.21, 0.044), bodyMat, 0, 0, 0);
  addMesh(g, new THREE.BoxGeometry(0.118, 0.024, 0.048), yellowMat, 0, 0.098, 0);
  addMesh(g, new THREE.BoxGeometry(0.118, 0.024, 0.048), yellowMat, 0, -0.098, 0);

  const tex = makeLcdTexture('#064e3b', '#a7f3d0', 'MANOMETER  WC', '4.00"', 'NG SPEC: 3.5–4.5"', '#34d399');
  textures.push(tex);
  addMesh(
    g,
    new THREE.PlaneGeometry(0.086, 0.068),
    makeMat(0xffffff, 0.22, 0.05, {
      map: tex,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: tex,
      emissiveIntensity: 0.88
    }),
    0,
    0.04,
    0.023
  );
  // 2 dual-port brass hose barbs at top
  addMesh(g, new THREE.CylinderGeometry(0.011, 0.013, 0.044, 12), brassMat, -0.028, 0.13, 0);
  addMesh(g, new THREE.CylinderGeometry(0.011, 0.013, 0.044, 12), brassMat, 0.028, 0.13, 0);
  // Buttons
  for (let i = 0; i < 3; i++) {
    addMesh(g, new THREE.BoxGeometry(0.022, 0.016, 0.01), i === 1 ? yellowMat : darkMat, -0.028 + i * 0.028, -0.032, 0.024);
  }
  return g;
}

function buildBigBluBottle(textures: THREE.Texture[]): THREE.Group {
  const g = new THREE.Group();
  const bottleMat = makeMat(0x0ea5e9, 0.32, 0.08);
  const capMat = makeMat(0xe2e8f0, 0.42, 0.05);
  const nozzleMat = makeMat(0xdc2626, 0.42, 0.1);
  const labelTex = makeBottleLabelTexture();
  textures.push(labelTex);
  const labelMat = makeMat(0xffffff, 0.36, 0.04, { map: labelTex });

  addMesh(g, new THREE.CylinderGeometry(0.062, 0.066, 0.19, 24), bottleMat, 0, -0.03, 0);
  addMesh(g, new THREE.CylinderGeometry(0.0645, 0.0655, 0.115, 24, 1, true), labelMat, 0, -0.035, 0);
  addMesh(g, new THREE.CylinderGeometry(0.034, 0.062, 0.055, 24), bottleMat, 0, 0.092, 0);
  addMesh(g, new THREE.CylinderGeometry(0.026, 0.030, 0.036, 18), capMat, 0, 0.136, 0);
  // Trigger spray head
  addMesh(g, new THREE.BoxGeometry(0.044, 0.038, 0.095), capMat, 0, 0.168, 0.02);
  addMesh(g, new THREE.BoxGeometry(0.014, 0.054, 0.018), nozzleMat, 0, 0.135, 0.044, 0.35, 0, 0);
  addMesh(g, new THREE.CylinderGeometry(0.008, 0.011, 0.022, 12), nozzleMat, 0, 0.172, 0.072, Math.PI / 2, 0, 0);
  return g;
}

function buildFlirCamera(textures: THREE.Texture[]): THREE.Group {
  const g = new THREE.Group();
  const darkMat = makeMat(0x111827, 0.72, 0.12);
  const slateMat = makeMat(0x334155, 0.48, 0.25);
  const goldMat = makeMat(0xf59e0b, 0.34, 0.72);
  const lensRingMat = makeMat(0xdbeafe, 0.18, 0.94);
  const irLensMat = makeMat(0x312e81, 0.08, 0.85, {
    emissive: new THREE.Color(0x6d28d9),
    emissiveIntensity: 0.55
  });

  // Rugged camera upper head
  addMesh(g, new THREE.BoxGeometry(0.118, 0.128, 0.145), darkMat, 0, 0.11, -0.01);
  addMesh(g, new THREE.BoxGeometry(0.124, 0.018, 0.12), goldMat, 0, 0.168, -0.01);
  addMesh(g, new THREE.BoxGeometry(0.124, 0.014, 0.088), slateMat, 0, 0.06, -0.01);
  // Germanium IR optic lens housing facing front
  addMesh(g, new THREE.CylinderGeometry(0.036, 0.042, 0.048, 22), slateMat, 0, 0.118, 0.078, Math.PI / 2, 0, 0);
  addMesh(g, new THREE.TorusGeometry(0.034, 0.0045, 10, 24), goldMat, 0, 0.118, 0.102);
  addMesh(g, new THREE.CircleGeometry(0.029, 22), irLensMat, 0, 0.118, 0.103);
  // Visual MSX secondary lens above IR optic
  addMesh(g, new THREE.CylinderGeometry(0.011, 0.011, 0.016, 14), lensRingMat, 0, 0.158, 0.068, Math.PI / 2, 0, 0);

  // Rear Ironbow radiometric preview LCD
  const irTex = makeThermalPreviewTexture();
  textures.push(irTex);
  addMesh(
    g,
    new THREE.PlaneGeometry(0.094, 0.072),
    makeMat(0xffffff, 0.2, 0.05, {
      map: irTex,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: irTex,
      emissiveIntensity: 0.92
    }),
    0,
    0.115,
    -0.084,
    0,
    Math.PI,
    0
  );

  // Pistol grip & trigger
  addMesh(g, new THREE.BoxGeometry(0.058, 0.175, 0.068), darkMat, 0, -0.02, -0.022, -0.2, 0, 0);
  addMesh(g, new THREE.BoxGeometry(0.062, 0.12, 0.026), slateMat, 0, -0.02, -0.046, -0.2, 0, 0);
  addMesh(g, new THREE.BoxGeometry(0.028, 0.044, 0.030), goldMat, 0, 0.025, 0.028, -0.2, 0, 0);
  // Battery heel
  addMesh(g, new THREE.BoxGeometry(0.068, 0.036, 0.092), darkMat, 0, -0.105, -0.042);

  return g;
}

export function buildShopToolMesh(toolId: string): BuiltToolResources {
  const textures: THREE.Texture[] = [];
  let raw: THREE.Group;

  switch (toolId) {
    case 'driver_manual_5_16':
      raw = buildNutDriver(0xeab308, 0x334155, false);
      break;
    case 'driver_ratchet_flip_bit':
      raw = buildNutDriver(0x2563eb, 0x34d399, true);
      break;
    case 'driver_milwaukee_m12':
      raw = buildM12HexDriver();
      raw.rotation.y = 0.85;
      break;
    case 'meter_klein_mm325': {
      const lcd = makeLcdTexture('#8fa382', '#111820', 'MM325 VAC', '241.2', 'TRUE-RMS  MAN', '#1c2618');
      textures.push(lcd);
      raw = buildMeterModel(0xf97316, 0x1e293b, false, false, lcd, 0.38, 0xfbbf24);
      break;
    }
    case 'meter_compact_clamp': {
      const lcd = makeLcdTexture('#dff4ff', '#091522', 'CLAMP+ A~', '12.4A', 'BACKLIT  AUTO', '#0284c7');
      textures.push(lcd);
      raw = buildMeterModel(0xeab308, 0x0f172a, true, false, lcd, 0.92, 0x10b981);
      break;
    }
    case 'meter_pro_inrush_clamp': {
      const lcd = makeLcdTexture('#e0f2fe', '#082f49', 'INRUSH MAX', '64.8A', 'LoZ • TRMS • µF', '#0ea5e9');
      textures.push(lcd);
      raw = buildMeterModel(0x0284c7, 0x111827, true, false, lcd, 1.0, 0x38bdf8);
      break;
    }
    case 'meter_fieldpiece_sc680': {
      const lcd = makeLcdTexture('#ecfeff', '#0c192c', 'SC680 BT', '11.9A', 'WIRELESS • LoZ', '#a855f7');
      textures.push(lcd);
      raw = buildMeterModel(0xeab308, 0x1e293b, true, true, lcd, 1.05, 0xa855f7);
      break;
    }
    case 'manifold_yj_42004':
      raw = buildAnalogManifold(textures);
      break;
    case 'manometer_dual_port_digital':
      raw = buildManometer(textures);
      break;
    case 'manifold_fieldpiece_sm482v':
      raw = buildDigitalManifold(textures);
      break;
    case 'leak_big_blu':
      raw = buildBigBluBottle(textures);
      break;
    case 'thermal_flir_edge_pro':
      raw = buildFlirCamera(textures);
      break;
    default:
      raw = buildNutDriver(0x64748b, 0x94a3b8, false);
      break;
  }

  // Normalize scale & center cleanly ~0.04 m above turntable pedestal top (Y = 0)
  const wrapper = new THREE.Group();
  wrapper.name = `SHOP_TOOL_${toolId}`;
  wrapper.add(raw);
  wrapper.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(raw);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);
  const maxDim = Math.max(size.x, size.y, size.z, 0.001);
  const scale = 0.50 / maxDim;
  raw.scale.setScalar(scale);
  raw.position.set(
    -center.x * scale,
    -box.min.y * scale + 0.045,
    -center.z * scale
  );

  return { group: wrapper, textures };
}
