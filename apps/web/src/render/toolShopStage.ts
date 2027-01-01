import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { ToolRarity } from '@hvac/schema';
import { buildShopToolMesh, SHOP_TOOL_GLB_OVERRIDES } from './toolShopMeshes.js';
import { disposeObjectSubtree } from './disposal.js';

export const RARITY_STUDIO_HEX: Record<ToolRarity, number> = {
  common: 0x94a3b8,
  uncommon: 0x10b981,
  rare: 0x3b82f6,
  epic: 0xa855f7,
  legendary: 0xf59e0b
};

export interface ShopStudioStats {
  contextCreateCount: number;
  attached: boolean;
  selectedToolId: string | null;
  rarity: ToolRarity;
  drawCalls: number;
  triangles: number;
  contextLost: boolean;
  glbLoadedCount: number;
  glbLoadedToolIds: string[];
}

/**
 * Singleton pooled WebGL 2 studio turntable for the 3D Inspect Room Tool Shop.
 * Creates strictly ONE WebGLRenderer across unlimited open/close cycles so mobile
 * Safari and desktop browsers never leak WebGL contexts.
 */
class ToolShopStudioStage {
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private pmremEnvTex: THREE.Texture | null = null;
  private floorTex: THREE.CanvasTexture | null = null;
  private backdropTex: THREE.CanvasTexture | null = null;
  private turntable = new THREE.Group();
  private toolGroups = new Map<string, THREE.Group>();
  private toolTextures = new Map<string, THREE.Texture[]>();
  private gltfLoader: GLTFLoader | null = null;
  private glbLoadedIds = new Set<string>();
  private glbLoadingIds = new Set<string>();
  private disposed = false;

  private rimLeftLight: THREE.DirectionalLight | null = null;
  private rimRightLight: THREE.PointLight | null = null;
  private underglowLight: THREE.PointLight | null = null;
  private pedestalRingMat: THREE.MeshStandardMaterial | null = null;
  private underglowRingMat: THREE.MeshBasicMaterial | null = null;

  private container: HTMLElement | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private rafId: number | null = null;
  private lastPerfMs = 0;

  private contextCreateCount = 0;
  private contextLost = false;
  private selectedToolId: string | null = null;
  private currentRarity: ToolRarity = 'common';
  private targetAccent = new THREE.Color(RARITY_STUDIO_HEX.common);
  private currentAccent = new THREE.Color(RARITY_STUDIO_HEX.common);

  // Orbit turntable interaction state
  private yaw = 0.55;
  private pitch = 0.22;
  private distance = 1.18;
  private isDragging = false;
  private lastDragEndMs = 0;
  private lastPtrX = 0;
  private lastPtrY = 0;

  private readonly lookTarget = new THREE.Vector3(0, 0.28, 0);

  private readonly onPointerDown = (ev: PointerEvent) => {
    this.isDragging = true;
    this.lastPtrX = ev.clientX;
    this.lastPtrY = ev.clientY;
    try {
      (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId);
    } catch {
      // Ignore pointer capture quirks in headless browsers
    }
  };

  private readonly onPointerMove = (ev: PointerEvent) => {
    if (!this.isDragging) return;
    const dx = ev.clientX - this.lastPtrX;
    const dy = ev.clientY - this.lastPtrY;
    this.lastPtrX = ev.clientX;
    this.lastPtrY = ev.clientY;
    this.yaw -= dx * 0.011;
    this.pitch = Math.max(-0.22, Math.min(0.62, this.pitch + dy * 0.008));
  };

  private readonly onPointerUp = () => {
    if (!this.isDragging) return;
    this.isDragging = false;
    this.lastDragEndMs = performance.now();
  };

  private readonly onWheel = (ev: WheelEvent) => {
    ev.preventDefault();
    this.distance = Math.max(0.66, Math.min(1.52, this.distance + ev.deltaY * 0.0008));
  };

  private readonly onContextLost = (ev: Event) => {
    ev.preventDefault();
    this.contextLost = true;
  };

  private readonly onContextRestored = () => {
    this.contextLost = false;
  };

  private makeFloorSheenTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d')!;
    const grad = ctx.createRadialGradient(256, 256, 18, 256, 256, 250);
    grad.addColorStop(0, '#334155');
    grad.addColorStop(0.32, '#1e293b');
    grad.addColorStop(0.7, '#0f172a');
    grad.addColorStop(1, '#070b14');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);
    // Concentric brushed machining rings
    ctx.strokeStyle = 'rgba(255,255,255,0.035)';
    ctx.lineWidth = 1.5;
    for (let r = 28; r < 245; r += 16) {
      ctx.beginPath();
      ctx.arc(256, 256, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private makeBackdropTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#070a12');
    grad.addColorStop(0.45, '#111827');
    grad.addColorStop(0.82, '#0b1220');
    grad.addColorStop(1, '#05080f');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);
    // Subtle vertical brushed metal streaks
    ctx.strokeStyle = 'rgba(255,255,255,0.022)';
    ctx.lineWidth = 1;
    for (let x = 0; x < 512; x += 6) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 256);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private ensureInitialized(): void {
    if (this.renderer && this.scene && this.camera) return;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'default'
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.domElement.className = 'shop-studio-canvas';
    renderer.domElement.setAttribute('aria-label', '3D Tool Inspect Turntable');
    renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored);

    this.contextCreateCount += 1;
    this.renderer = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070a12);
    scene.fog = new THREE.FogExp2(0x070a12, 0.22);

    // Lightweight RoomEnvironment PMREM reflection map (PMREMGenerator disposed right after)
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    this.pmremEnvTex = envTarget.texture;
    scene.environment = this.pmremEnvTex;
    roomEnv.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(34, 16 / 10, 0.05, 18);
    this.scene = scene;
    this.camera = camera;

    // Dark brushed studio backdrop cylinder
    this.backdropTex = this.makeBackdropTexture();
    const domeGeo = new THREE.CylinderGeometry(3.4, 3.4, 3.2, 32, 1, true);
    const domeMat = new THREE.MeshBasicMaterial({
      map: this.backdropTex,
      side: THREE.BackSide
    });
    const dome = new THREE.Mesh(domeGeo, domeMat);
    dome.position.y = 0.8;
    scene.add(dome);

    // Reflective dark metallic studio floor
    this.floorTex = this.makeFloorSheenTexture();
    const floorGeo = new THREE.CircleGeometry(3.2, 48);
    const floorMat = new THREE.MeshStandardMaterial({
      map: this.floorTex,
      roughness: 0.34,
      metalness: 0.68,
      envMapIntensity: 0.85
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.055;
    scene.add(floor);

    // Stepped circular display pedestal + rarity accent ring + subtle underglow
    const pedBaseMat = new THREE.MeshStandardMaterial({
      color: 0x161f30,
      roughness: 0.28,
      metalness: 0.82
    });
    const pedBase = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.055, 48), pedBaseMat);
    pedBase.position.y = -0.028;
    scene.add(pedBase);

    const pedTopMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.18,
      metalness: 0.86
    });
    const pedTop = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.33, 0.012, 48), pedTopMat);
    pedTop.position.y = 0.002;
    scene.add(pedTop);

    this.pedestalRingMat = new THREE.MeshStandardMaterial({
      color: RARITY_STUDIO_HEX.common,
      emissive: new THREE.Color(RARITY_STUDIO_HEX.common),
      emissiveIntensity: 1.55,
      roughness: 0.25,
      metalness: 0.4
    });
    const accentRing = new THREE.Mesh(new THREE.TorusGeometry(0.342, 0.0065, 10, 64), this.pedestalRingMat);
    accentRing.rotation.x = Math.PI / 2;
    accentRing.position.y = -0.002;
    scene.add(accentRing);

    this.underglowRingMat = new THREE.MeshBasicMaterial({
      color: RARITY_STUDIO_HEX.common,
      transparent: true,
      opacity: 0.26,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const underglow = new THREE.Mesh(new THREE.RingGeometry(0.38, 0.62, 48), this.underglowRingMat);
    underglow.rotation.x = -Math.PI / 2;
    underglow.position.y = -0.051;
    scene.add(underglow);

    // Three-point + rarity dual-rim studio lighting
    scene.add(new THREE.AmbientLight(0xdbeafe, 0.42));

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.3);
    keyLight.position.set(1.6, 2.4, 2.0);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xcbd5e1, 0.9);
    fillLight.position.set(-1.2, 1.4, 1.6);
    scene.add(fillLight);

    this.rimLeftLight = new THREE.DirectionalLight(RARITY_STUDIO_HEX.common, 2.4);
    this.rimLeftLight.position.set(-1.8, 1.1, -1.5);
    scene.add(this.rimLeftLight);

    this.rimRightLight = new THREE.PointLight(RARITY_STUDIO_HEX.common, 1.9, 5.5);
    this.rimRightLight.position.set(1.25, 0.75, -1.1);
    scene.add(this.rimRightLight);

    this.underglowLight = new THREE.PointLight(RARITY_STUDIO_HEX.common, 0.95, 2.2);
    this.underglowLight.position.set(0, 0.08, 0);
    scene.add(this.underglowLight);

    scene.add(this.turntable);
  }

  public attach(container: HTMLElement, toolId: string, rarity: ToolRarity): void {
    this.ensureInitialized();
    const renderer = this.renderer!;

    if (this.container && this.container !== container) {
      this.detach();
    }
    this.container = container;
    if (renderer.domElement.parentElement !== container) {
      container.innerHTML = '';
      container.appendChild(renderer.domElement);
    }

    renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    renderer.domElement.addEventListener('pointermove', this.onPointerMove);
    renderer.domElement.addEventListener('pointerup', this.onPointerUp);
    renderer.domElement.addEventListener('pointercancel', this.onPointerUp);
    renderer.domElement.addEventListener('wheel', this.onWheel, { passive: false });

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
    this.setTool(toolId, rarity);

    this.lastPerfMs = performance.now();
    this.startLoop();
  }

  public detach(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    if (this.renderer) {
      const dom = this.renderer.domElement;
      dom.removeEventListener('pointerdown', this.onPointerDown);
      dom.removeEventListener('pointermove', this.onPointerMove);
      dom.removeEventListener('pointerup', this.onPointerUp);
      dom.removeEventListener('pointercancel', this.onPointerUp);
      dom.removeEventListener('wheel', this.onWheel);
      if (dom.parentElement) dom.parentElement.removeChild(dom);
    }
    this.isDragging = false;
    this.container = null;
  }

  public resetView(): void {
    this.yaw = 0.55;
    this.pitch = 0.22;
    this.distance = 1.18;
  }

  public setTool(toolId: string, rarity: ToolRarity): void {
    this.ensureInitialized();
    this.selectedToolId = toolId;
    this.currentRarity = rarity;
    this.targetAccent.setHex(RARITY_STUDIO_HEX[rarity] ?? RARITY_STUDIO_HEX.common);

    if (!this.toolGroups.has(toolId)) {
      const built = buildShopToolMesh(toolId);
      this.toolGroups.set(toolId, built.group);
      this.toolTextures.set(toolId, built.textures);
      this.turntable.add(built.group);
    }

    const glbUrl = SHOP_TOOL_GLB_OVERRIDES[toolId];
    if (glbUrl && !this.glbLoadedIds.has(toolId) && !this.glbLoadingIds.has(toolId)) {
      void this.loadShopGlb(toolId, glbUrl);
    }

    for (const [id, grp] of this.toolGroups.entries()) {
      grp.visible = id === toolId;
    }
  }

  private ensureGltfLoader(): GLTFLoader {
    if (!this.gltfLoader) {
      const loader = new GLTFLoader();
      loader.setMeshoptDecoder(MeshoptDecoder);
      this.gltfLoader = loader;
    }
    return this.gltfLoader;
  }

  private async loadShopGlb(toolId: string, url: string): Promise<void> {
    this.glbLoadingIds.add(toolId);
    try {
      const gltf = await this.ensureGltfLoader().loadAsync(url);
      if (this.disposed || !this.scene) {
        disposeObjectSubtree(gltf.scene);
        return;
      }

      const raw = gltf.scene;
      // Showcase 3/4 pistol-grip silhouettes immediately on load
      if (toolId === 'driver_milwaukee_m12' || toolId === 'thermal_flir_edge_pro') {
        raw.rotation.y = 0.72;
      }

      raw.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (m instanceof THREE.MeshStandardMaterial) {
              m.envMapIntensity = m.metalness > 0.5 ? 1.35 : 0.78;
            }
          }
        }
      });

      const wrapper = new THREE.Group();
      wrapper.name = `SHOP_GLB_${toolId}`;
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
      wrapper.visible = this.selectedToolId === toolId;

      // Cleanly replace & dispose procedural fallback group + its CanvasTextures
      const prev = this.toolGroups.get(toolId);
      if (prev) {
        this.turntable.remove(prev);
        disposeObjectSubtree(prev);
      }
      const prevTex = this.toolTextures.get(toolId);
      if (prevTex) {
        for (const t of prevTex) t.dispose();
        this.toolTextures.delete(toolId);
      }

      this.toolGroups.set(toolId, wrapper);
      this.turntable.add(wrapper);
      this.glbLoadedIds.add(toolId);
    } catch {
      // Keep procedural fallback intact if offline or asset fails to load
    } finally {
      this.glbLoadingIds.delete(toolId);
    }
  }

  private resize(): void {
    if (!this.container || !this.renderer || !this.camera) return;
    const w = Math.max(180, Math.floor(this.container.clientWidth));
    const h = Math.max(160, Math.floor(this.container.clientHeight));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private startLoop(): void {
    if (this.rafId !== null) return;
    const tick = () => {
      if (!this.container || !this.renderer || !this.scene || !this.camera) {
        this.rafId = null;
        return;
      }
      this.rafId = requestAnimationFrame(tick);

      if (document.hidden || this.contextLost) {
        this.lastPerfMs = performance.now();
        return;
      }

      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastPerfMs) / 1000));
      this.lastPerfMs = now;

      // Gentle idle turntable spin (pauses while dragging, resumes 1.1 s after release)
      if (!this.isDragging && now - this.lastDragEndMs > 1100) {
        this.turntable.rotation.y += dt * 0.42;
      }

      // Smooth rarity rim/pedestal glow lerp
      this.currentAccent.lerp(this.targetAccent, Math.min(1, dt * 6));
      if (this.rimLeftLight) this.rimLeftLight.color.copy(this.currentAccent);
      if (this.rimRightLight) this.rimRightLight.color.copy(this.currentAccent);
      if (this.underglowLight) this.underglowLight.color.copy(this.currentAccent);
      if (this.pedestalRingMat) {
        this.pedestalRingMat.color.copy(this.currentAccent);
        this.pedestalRingMat.emissive.copy(this.currentAccent);
      }
      if (this.underglowRingMat) {
        this.underglowRingMat.color.copy(this.currentAccent);
        this.underglowRingMat.opacity = 0.22 + Math.sin(now * 0.0024) * 0.05;
      }

      // Subtle floating hover bob on active showcase tool
      const activeGroup = this.selectedToolId ? this.toolGroups.get(this.selectedToolId) : null;
      if (activeGroup) {
        activeGroup.position.y = Math.sin(now * 0.002) * 0.008;
      }

      // Update orbit camera
      const cp = Math.cos(this.pitch);
      this.camera.position.set(
        Math.sin(this.yaw) * cp * this.distance,
        this.lookTarget.y + Math.sin(this.pitch) * this.distance,
        Math.cos(this.yaw) * cp * this.distance
      );
      this.camera.lookAt(this.lookTarget);

      this.renderer.render(this.scene, this.camera);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public getStats(): ShopStudioStats {
    const info = this.renderer?.info.render;
    return {
      contextCreateCount: this.contextCreateCount,
      attached: this.container !== null,
      selectedToolId: this.selectedToolId,
      rarity: this.currentRarity,
      drawCalls: info?.calls ?? 0,
      triangles: info?.triangles ?? 0,
      contextLost: this.contextLost,
      glbLoadedCount: this.glbLoadedIds.size,
      glbLoadedToolIds: Array.from(this.glbLoadedIds).sort()
    };
  }

  public dispose(): void {
    this.disposed = true;
    this.detach();
    if (this.scene) {
      this.scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshBasicMaterial) {
              m.dispose();
            }
          }
        }
      });
    }
    for (const texList of this.toolTextures.values()) {
      for (const t of texList) t.dispose();
    }
    this.toolTextures.clear();
    this.toolGroups.clear();
    this.glbLoadedIds.clear();
    this.glbLoadingIds.clear();
    this.gltfLoader = null;
    this.floorTex?.dispose();
    this.floorTex = null;
    this.backdropTex?.dispose();
    this.backdropTex = null;
    this.pmremEnvTex?.dispose();
    this.pmremEnvTex = null;
    if (this.renderer) {
      this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
      this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);
      this.renderer.renderLists.dispose();
      this.renderer.dispose();
      this.renderer = null;
    }
    this.scene = null;
    this.camera = null;
  }
}

let singletonStage: ToolShopStudioStage | null = null;

export function getToolShopStage(): ToolShopStudioStage {
  if (!singletonStage) {
    singletonStage = new ToolShopStudioStage();
  }
  return singletonStage;
}

export function getShopStudioStats(): ShopStudioStats {
  if (!singletonStage) {
    return {
      contextCreateCount: 0,
      attached: false,
      selectedToolId: null,
      rarity: 'common',
      drawCalls: 0,
      triangles: 0,
      contextLost: false,
      glbLoadedCount: 0,
      glbLoadedToolIds: []
    };
  }
  return singletonStage.getStats();
}

export function disposeToolShopStage(): void {
  if (singletonStage) {
    singletonStage.dispose();
    singletonStage = null;
  }
}
