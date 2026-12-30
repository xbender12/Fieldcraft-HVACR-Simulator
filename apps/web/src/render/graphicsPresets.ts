import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { HardwareProfile } from './hardwareProfile.js';

export type GraphicsPresetId = 'auto' | 'potato' | 'performance' | 'balanced' | 'max';
export type ResolvedPresetName = 'potato' | 'performance' | 'balanced' | 'max';

export interface ResolvedGraphicsConfig {
  preset: ResolvedPresetName;
  dprCap: number;
  antialias: boolean;
  shadowsEnabled: boolean;
  shadowMapSize: number;
  useIbl: boolean;
  envMapIntensity: number;
  useMicroMaps: boolean;
  useContactShadows: boolean;
  useFog: boolean;
  useEmissiveGlow: boolean;
  recommendedLodOverride: number | null;
}

export interface MicroMapSet {
  brushedMetalRoughness: THREE.CanvasTexture;
  paintedSteelRoughness: THREE.CanvasTexture;
  concreteRoughness: THREE.CanvasTexture;
  contactShadowTex: THREE.CanvasTexture;
}

/** Deterministic PRNG so procedural micro-maps are repeatable across devices. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function createBrushedMetalRoughness(): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const rand = mulberry32(0x1f3a5b);

  ctx.fillStyle = 'rgb(220,220,220)';
  ctx.fillRect(0, 0, size, size);

  // Horizontal fine brushed aluminum streaks (bright values preserve crisp metallic sheen)
  for (let y = 0; y < size; y++) {
    const rowTone = 192 + Math.floor(rand() * 54);
    ctx.fillStyle = `rgb(${rowTone},${rowTone},${rowTone})`;
    ctx.fillRect(0, y, size, 1);

    const streakCount = 2 + Math.floor(rand() * 3);
    for (let s = 0; s < streakCount; s++) {
      const sx = Math.floor(rand() * size);
      const sw = 28 + Math.floor(rand() * 140);
      const tone = 175 + Math.floor(rand() * 78);
      ctx.fillStyle = `rgba(${tone},${tone},${tone},0.55)`;
      ctx.fillRect(sx, y, sw, 1);
      if (sx + sw > size) {
        ctx.fillRect(0, y, sx + sw - size, 1);
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.needsUpdate = true;
  return tex;
}

function createPaintedSteelRoughness(): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const rand = mulberry32(0x4b7e21);

  // Low-frequency grid for soft powder-coat orange-peel undulation
  const gridN = 32;
  const grid = new Float32Array(gridN * gridN);
  for (let i = 0; i < grid.length; i++) grid[i] = rand();

  for (let y = 0; y < size; y++) {
    const gy = (y / size) * gridN;
    const y0 = Math.floor(gy) % gridN;
    const y1 = (y0 + 1) % gridN;
    const fy = gy - Math.floor(gy);
    const sy = fy * fy * (3 - 2 * fy);

    for (let x = 0; x < size; x++) {
      const gx = (x / size) * gridN;
      const x0 = Math.floor(gx) % gridN;
      const x1 = (x0 + 1) % gridN;
      const fx = gx - Math.floor(gx);
      const sx = fx * fx * (3 - 2 * fx);

      const n00 = grid[y0 * gridN + x0];
      const n10 = grid[y0 * gridN + x1];
      const n01 = grid[y1 * gridN + x0];
      const n11 = grid[y1 * gridN + x1];
      const top = n00 + (n10 - n00) * sx;
      const bot = n01 + (n11 - n01) * sx;
      const peel = top + (bot - top) * sy;
      const micro = rand() * 0.14;
      const v = Math.min(255, Math.max(190, Math.round(202 + peel * 40 + micro * 24)));

      const idx = (y * size + x) * 4;
      data[idx] = v;
      data[idx + 1] = v;
      data[idx + 2] = v;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.needsUpdate = true;
  return tex;
}

function createConcreteRoughness(): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const rand = mulberry32(0x9a3d17);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const fine = rand();
      const speck = fine > 0.96 ? -26 : fine < 0.04 ? 12 : (fine - 0.5) * 28;
      const v = Math.min(255, Math.max(195, Math.round(232 + speck)));
      const idx = (y * size + x) * 4;
      data[idx] = v;
      data[idx + 1] = v;
      data[idx + 2] = v;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Subtle trowel aggregate speckles
  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.8 + rand() * 2.2;
    const tone = rand() > 0.45 ? 245 : 204;
    ctx.fillStyle = `rgba(${tone},${tone},${tone},0.35)`;
    ctx.fillRect(x, y, r, r);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.needsUpdate = true;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  ctx.clearRect(0, 0, size, size);

  const half = size * 0.5;
  const grad = ctx.createRadialGradient(half, half, size * 0.08, half, half, half);
  grad.addColorStop(0.0, 'rgba(10, 16, 28, 0.72)');
  grad.addColorStop(0.45, 'rgba(10, 16, 28, 0.46)');
  grad.addColorStop(0.75, 'rgba(10, 16, 28, 0.16)');
  grad.addColorStop(1.0, 'rgba(10, 16, 28, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function resolveGraphicsConfig(
  quality: GraphicsPresetId,
  hardware: HardwareProfile,
  isMobile: boolean
): ResolvedGraphicsConfig {
  let resolved: ResolvedPresetName;
  if (quality === 'auto') {
    resolved = isMobile || hardware.tier === 'low' ? 'performance' : 'balanced';
  } else {
    resolved = quality;
  }

  switch (resolved) {
    case 'potato':
      return {
        preset: 'potato',
        dprCap: 1.0,
        antialias: false,
        shadowsEnabled: false,
        shadowMapSize: 512,
        useIbl: false,
        envMapIntensity: 0,
        useMicroMaps: false,
        useContactShadows: false,
        useFog: false,
        useEmissiveGlow: false,
        recommendedLodOverride: 0.55
      };
    case 'performance':
      return {
        preset: 'performance',
        dprCap: isMobile ? 1.25 : 1.35,
        antialias: !isMobile,
        shadowsEnabled: true,
        shadowMapSize: 1024,
        useIbl: true,
        envMapIntensity: 0.62,
        useMicroMaps: false,
        useContactShadows: false,
        useFog: true,
        useEmissiveGlow: false,
        recommendedLodOverride: null
      };
    case 'balanced':
      return {
        preset: 'balanced',
        dprCap: 1.75,
        antialias: true,
        shadowsEnabled: true,
        shadowMapSize: 2048,
        useIbl: true,
        envMapIntensity: 0.78,
        useMicroMaps: true,
        useContactShadows: true,
        useFog: true,
        useEmissiveGlow: false,
        recommendedLodOverride: null
      };
    case 'max':
      return {
        preset: 'max',
        dprCap: 2.0,
        antialias: true,
        shadowsEnabled: true,
        shadowMapSize: 2048,
        useIbl: true,
        envMapIntensity: 0.92,
        useMicroMaps: true,
        useContactShadows: true,
        useFog: true,
        useEmissiveGlow: true,
        recommendedLodOverride: 2.0
      };
  }
}

/**
 * Manages shared procedural PBR micro-maps, lazy-cached RoomEnvironment PMREM IBL,
 * ACES Filmic exposure/contrast tuning, demand-driven shadow sizing, fog toggling,
 * and clean rebuild/disposal across WebGL context loss.
 */
export class LightingAndMaterialRig {
  private microMaps: MicroMapSet | null = null;
  private pmremGenerator: THREE.PMREMGenerator | null = null;
  private roomEnv: RoomEnvironment | null = null;
  private pmremRT: THREE.WebGLRenderTarget | null = null;
  private activeConfig: ResolvedGraphicsConfig | null = null;
  private disposed = false;

  public getMicroMaps(): MicroMapSet {
    if (!this.microMaps) {
      this.microMaps = {
        brushedMetalRoughness: createBrushedMetalRoughness(),
        paintedSteelRoughness: createPaintedSteelRoughness(),
        concreteRoughness: createConcreteRoughness(),
        contactShadowTex: createContactShadowTexture()
      };
    }
    return this.microMaps;
  }

  public getActiveConfig(): ResolvedGraphicsConfig | null {
    return this.activeConfig;
  }

  /** Returns shared micro-map & PMREM textures owned by this rig so subtree disposers never free them early. */
  public getProtectedTextures(): Set<THREE.Texture> {
    const out = new Set<THREE.Texture>();
    if (this.microMaps) {
      out.add(this.microMaps.brushedMetalRoughness);
      out.add(this.microMaps.paintedSteelRoughness);
      out.add(this.microMaps.concreteRoughness);
      out.add(this.microMaps.contactShadowTex);
    }
    if (this.pmremRT?.texture) {
      out.add(this.pmremRT.texture);
    }
    return out;
  }

  private ensurePmremTarget(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
    if (this.pmremRT) return this.pmremRT;
    this.pmremGenerator = new THREE.PMREMGenerator(renderer);
    this.pmremGenerator.compileEquirectangularShader();
    this.roomEnv = new RoomEnvironment();
    this.pmremRT = this.pmremGenerator.fromScene(this.roomEnv, 0.04);
    return this.pmremRT;
  }

  private disposeIbl(): void {
    if (this.pmremRT) {
      this.pmremRT.dispose();
      this.pmremRT = null;
    }
    if (this.roomEnv) {
      this.roomEnv.dispose();
      this.roomEnv = null;
    }
    if (this.pmremGenerator) {
      this.pmremGenerator.dispose();
      this.pmremGenerator = null;
    }
  }

  public applyPreset(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    sunLight: THREE.DirectionalLight,
    hemiLight: THREE.HemisphereLight,
    config: ResolvedGraphicsConfig,
    sceneMode: 'menu' | 'play',
    jobsiteFog: THREE.Fog,
    menuFog: THREE.Fog
  ): void {
    if (this.disposed) return;
    this.activeConfig = config;

    // 1. Filmic tone mapping & grounded outdoor exposure per tier
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    if (config.preset === 'potato') {
      renderer.toneMappingExposure = sceneMode === 'menu' ? 1.04 : 0.96;
    } else if (config.preset === 'performance') {
      renderer.toneMappingExposure = sceneMode === 'menu' ? 1.0 : 0.92;
    } else if (config.preset === 'balanced') {
      renderer.toneMappingExposure = sceneMode === 'menu' ? 0.98 : 0.88;
    } else {
      renderer.toneMappingExposure = sceneMode === 'menu' ? 0.98 : 0.86;
    }

    // 2. Lazy-cached RoomEnvironment PMREM IBL (dispose target when switching to IBL-off preset to keep VRAM tight)
    if (config.useIbl) {
      const rt = this.ensurePmremTarget(renderer);
      scene.environment = rt.texture;
    } else {
      scene.environment = null;
      this.disposeIbl();
    }

    // 3. Key/fill light contrast tuned so aluminum/copper/brass pop against dark matte plastics & grounded siding
    if (config.preset === 'potato') {
      sunLight.color.setHex(0xfff7e6);
      sunLight.intensity = 1.65;
      hemiLight.color.setHex(0xdbeafe);
      hemiLight.groundColor.setHex(0x334155);
      hemiLight.intensity = 0.90;
    } else if (config.preset === 'performance') {
      sunLight.color.setHex(0xfff4de);
      sunLight.intensity = 1.58;
      hemiLight.color.setHex(0xcce4ff);
      hemiLight.groundColor.setHex(0x334155);
      hemiLight.intensity = 0.82;
    } else if (config.preset === 'balanced') {
      sunLight.color.setHex(0xfff2d6);
      sunLight.intensity = 1.72;
      hemiLight.color.setHex(0xbfe0ff);
      hemiLight.groundColor.setHex(0x2d3748);
      hemiLight.intensity = 0.74;
    } else {
      sunLight.color.setHex(0xfff0cc);
      sunLight.intensity = 1.85;
      hemiLight.color.setHex(0xb8ddff);
      hemiLight.groundColor.setHex(0x252f3f);
      hemiLight.intensity = 0.70;
    }

    // 4. Demand-driven shadow map resizing, soft PCF radius & enable state
    const shadowStateChanged =
      renderer.shadowMap.enabled !== config.shadowsEnabled ||
      sunLight.castShadow !== config.shadowsEnabled;
    renderer.shadowMap.enabled = config.shadowsEnabled;
    sunLight.castShadow = config.shadowsEnabled;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.02;
    sunLight.shadow.radius =
      config.preset === 'max' ? 4.0 : config.preset === 'balanced' ? 3.5 : 2.75;

    const sizeChanged =
      sunLight.shadow.mapSize.x !== config.shadowMapSize ||
      sunLight.shadow.mapSize.y !== config.shadowMapSize;
    if (!config.shadowsEnabled && sunLight.shadow.map) {
      sunLight.shadow.map.dispose();
      sunLight.shadow.map = null;
    } else if (sizeChanged) {
      if (sunLight.shadow.map) {
        sunLight.shadow.map.dispose();
        sunLight.shadow.map = null;
      }
      sunLight.shadow.mapSize.set(config.shadowMapSize, config.shadowMapSize);
    }
    if (config.shadowsEnabled && (shadowStateChanged || sizeChanged)) {
      renderer.shadowMap.needsUpdate = true;
    }

    // 5. Fog toggle
    scene.fog = config.useFog ? (sceneMode === 'menu' ? menuFog : jobsiteFog) : null;
  }

  public rebuildAfterContextLoss(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    sunLight: THREE.DirectionalLight,
    hemiLight: THREE.HemisphereLight,
    sceneMode: 'menu' | 'play',
    jobsiteFog: THREE.Fog,
    menuFog: THREE.Fog
  ): void {
    if (this.disposed) return;

    // Tear down stale PMREM & shadow target references before rebuilding on the new GL context
    this.disposeIbl();
    scene.environment = null;
    if (sunLight.shadow.map) {
      sunLight.shadow.map.dispose();
      sunLight.shadow.map = null;
    }

    if (this.microMaps) {
      this.microMaps.brushedMetalRoughness.needsUpdate = true;
      this.microMaps.paintedSteelRoughness.needsUpdate = true;
      this.microMaps.concreteRoughness.needsUpdate = true;
      this.microMaps.contactShadowTex.needsUpdate = true;
    }

    if (this.activeConfig) {
      this.applyPreset(
        renderer,
        scene,
        sunLight,
        hemiLight,
        this.activeConfig,
        sceneMode,
        jobsiteFog,
        menuFog
      );
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.disposeIbl();
    if (this.microMaps) {
      this.microMaps.brushedMetalRoughness.dispose();
      this.microMaps.paintedSteelRoughness.dispose();
      this.microMaps.concreteRoughness.dispose();
      this.microMaps.contactShadowTex.dispose();
      this.microMaps = null;
    }
    this.activeConfig = null;
  }
}
