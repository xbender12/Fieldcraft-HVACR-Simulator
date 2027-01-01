import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { ApplianceDef } from '@hvac/schema';

import { mergeVertexColoredParts } from './meshBatcher.js';
import { disposeObjectSubtree } from './disposal.js';

const GLB_MAGIC_UINT32 = 0x46546c67; // "glTF" in little-endian
const SOCKET_PREFIXES = [
  'SOCK_SCREW_',
  'SOCK_TERM_',
  'SOCK_PORT_',
  'SOCK_CLAMP_',
  'SOCK_PART_',
  'SOCK_YARD_'
] as const;

export interface TwoBucketBatchOptions {
  excludeSubtrees?: Array<THREE.Object3D | null | undefined>;
  matteRoughness?: number;
  matteMetalness?: number;
  metalRoughness?: number;
  metalMetalness?: number;
  envMapIntensity?: number;
  /** Metalness threshold separating Matte/Dielectric from Satin/Polished Metal (default 0.45). */
  metalThreshold?: number;
  namePrefix?: string;
  /** Whether produced batched meshes cast sun shadows (default true). */
  castShadow?: boolean;
}

export interface TwoBucketBatchResult {
  meshes: THREE.Mesh[];
  matteMesh: THREE.Mesh | null;
  metalMesh: THREE.Mesh | null;
  matteMat: THREE.MeshStandardMaterial | null;
  metalMat: THREE.MeshStandardMaterial | null;
}

/**
 * Collapses descendant opaque scalar-color primitives under `node` into at most TWO
 * vertex-colored draw calls:
 * - **Matte/Dielectric** (phenolic, rubber, painted sheet metal, insulation): roughness ~0.72 / metalness ~0.04
 * - **Satin/Polished Metal** (copper, brass, aluminum, galvanized/stainless steel): roughness ~0.26 / metalness ~0.86
 *
 * Strictly preserves excluded animated subtrees (`PLUNGER_ARMATURE`, doors, handles),
 * `SOCK_*` empties, transparent meshes (e.g. ATC fuse), and textured decals.
 */
export function collapseGlbNodeToTwoBucketMeshes(
  node: THREE.Object3D,
  options: TwoBucketBatchOptions = {}
): TwoBucketBatchResult {
  const empty: TwoBucketBatchResult = {
    meshes: [],
    matteMesh: null,
    metalMesh: null,
    matteMat: null,
    metalMat: null
  };

  const excludes = new Set<THREE.Object3D>();
  for (const e of options.excludeSubtrees ?? []) {
    if (e) excludes.add(e);
  }
  const threshold = options.metalThreshold ?? 0.45;
  const envMapIntensity = options.envMapIntensity ?? 1.0;
  const castShadow = options.castShadow ?? true;

  // Leaf-mesh fast path: single-primitive GLB nodes like PANEL_ELEC or DISC_HANDLE have zero children,
  // so return and register them directly instead of dropping them!
  if (node instanceof THREE.Mesh && node.children.length === 0) {
    const rawMat = Array.isArray(node.material) ? node.material[0] : node.material;
    if (
      (rawMat instanceof THREE.MeshStandardMaterial || rawMat instanceof THREE.MeshBasicMaterial) &&
      !rawMat.transparent &&
      !rawMat.map
    ) {
      const isStd = rawMat instanceof THREE.MeshStandardMaterial;
      const metalness = isStd ? rawMat.metalness : 0;
      const isMetal = metalness >= threshold;
      const nextMat = new THREE.MeshStandardMaterial({
        color: rawMat.color.clone(),
        roughness: isMetal ? (options.metalRoughness ?? 0.26) : (options.matteRoughness ?? 0.72),
        metalness: isMetal ? (options.metalMetalness ?? 0.86) : (options.matteMetalness ?? 0.04),
        envMapIntensity
      });
      node.material = nextMat;
      node.castShadow = castShadow;
      node.receiveShadow = true;
      rawMat.dispose();
      return {
        meshes: [node],
        matteMesh: isMetal ? null : node,
        metalMesh: isMetal ? node : null,
        matteMat: isMetal ? null : nextMat,
        metalMat: isMetal ? nextMat : null
      };
    }
    return empty;
  }

  const targetMeshes: THREE.Mesh[] = [];
  const collect = (obj: THREE.Object3D) => {
    for (const child of obj.children) {
      if (excludes.has(child)) continue;
      if (child instanceof THREE.Mesh) {
        const mat = Array.isArray(child.material) ? child.material[0] : child.material;
        // Leave transparent or textured decal meshes untouched
        if (mat instanceof THREE.MeshStandardMaterial && !mat.transparent && !mat.map) {
          targetMeshes.push(child);
        } else if (mat instanceof THREE.MeshBasicMaterial && !mat.transparent && !mat.map) {
          targetMeshes.push(child);
        }
      } else if (!child.name.startsWith('SOCK_')) {
        collect(child);
      }
    }
  };
  collect(node);
  if (targetMeshes.length === 0) return empty;

  node.updateWorldMatrix(true, true);
  const invNodeWorld = node.matrixWorld.clone().invert();

  const matteParts: Array<{ geo: THREE.BufferGeometry; color: THREE.Color; matrix: THREE.Matrix4 }> = [];
  const metalParts: Array<{ geo: THREE.BufferGeometry; color: THREE.Color; matrix: THREE.Matrix4 }> = [];

  for (const mesh of targetMeshes) {
    const relMatrix = new THREE.Matrix4().multiplyMatrices(invNodeWorld, mesh.matrixWorld);
    const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const isStd = mat instanceof THREE.MeshStandardMaterial;
    const color =
      isStd || mat instanceof THREE.MeshBasicMaterial
        ? mat.color.clone()
        : new THREE.Color(0xffffff);
    const metalness = isStd ? mat.metalness : 0;

    if (metalness >= threshold) {
      metalParts.push({ geo: mesh.geometry, color, matrix: relMatrix });
    } else {
      matteParts.push({ geo: mesh.geometry, color, matrix: relMatrix });
    }
  }

  // Dispose replaced primitive meshes cleanly
  const seenMats = new Set<THREE.Material>();
  for (const mesh of targetMeshes) {
    mesh.parent?.remove(mesh);
    mesh.geometry.dispose();
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      if (!seenMats.has(m)) {
        seenMats.add(m);
        m.dispose();
      }
    }
  }

  const prefix = options.namePrefix ?? (node.name || 'GLB');
  let matteMesh: THREE.Mesh | null = null;
  let matteMat: THREE.MeshStandardMaterial | null = null;
  let metalMesh: THREE.Mesh | null = null;
  let metalMat: THREE.MeshStandardMaterial | null = null;
  const meshes: THREE.Mesh[] = [];

  if (matteParts.length > 0) {
    matteMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: options.matteRoughness ?? 0.72,
      metalness: options.matteMetalness ?? 0.04,
      envMapIntensity
    });
    matteMesh = new THREE.Mesh(mergeVertexColoredParts(matteParts), matteMat);
    matteMesh.name = `${prefix}_Matte`;
    matteMesh.castShadow = castShadow;
    matteMesh.receiveShadow = true;
    node.add(matteMesh);
    meshes.push(matteMesh);
  }

  if (metalParts.length > 0) {
    metalMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: options.metalRoughness ?? 0.26,
      metalness: options.metalMetalness ?? 0.86,
      envMapIntensity
    });
    metalMesh = new THREE.Mesh(mergeVertexColoredParts(metalParts), metalMat);
    metalMesh.name = `${prefix}_Metal`;
    metalMesh.castShadow = castShadow;
    metalMesh.receiveShadow = true;
    node.add(metalMesh);
    meshes.push(metalMesh);
  }

  return { meshes, matteMesh, metalMesh, matteMat, metalMat };
}

/**
 * Extracts all opaque meshes from a tiny hardware GLB (hex screw, spade boot, wire nut, ground lug)
 * into a single normalized vertex-colored BufferGeometry suitable for `THREE.InstancedMesh`.
 */
export function extractSingleMergedGeometryFromGlb(
  root: THREE.Object3D,
  forceWhiteForTint = false
): THREE.BufferGeometry | null {
  root.updateWorldMatrix(true, true);
  const invRoot = root.matrixWorld.clone().invert();
  const parts: Array<{ geo: THREE.BufferGeometry; color: THREE.Color; matrix: THREE.Matrix4 }> = [];
  const white = new THREE.Color(0xffffff);

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    const color = forceWhiteForTint
      ? white.clone()
      : mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshBasicMaterial
        ? mat.color.clone()
        : white.clone();
    const rel = new THREE.Matrix4().multiplyMatrices(invRoot, obj.matrixWorld);
    parts.push({ geo: obj.geometry, color, matrix: rel });
  });

  if (parts.length === 0) return null;
  return mergeVertexColoredParts(parts);
}

export interface LoadedGlbAsset {
  url: string;
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  sockets: Map<string, THREE.Object3D>;
  terminalSockets: Map<string, THREE.Object3D>;
  dispose: () => void;
}

export interface LoadGlbOptions {
  /** Optional ApplianceDef used to map SOCK_TERM_* nodes onto electricalNodeId keys. */
  applianceDef?: ApplianceDef;
  /** Optional existing anchor maps to populate directly (shared with procedural rigs). */
  socketAnchors?: Map<string, THREE.Object3D>;
  terminalAnchors?: Map<string, THREE.Object3D>;
  /** Required SOCK_* empty names that must exist in the loaded GLB; missing entries trigger fallback telemetry. */
  requiredSockets?: readonly string[];
  /** Override base path for Basis KTX2 transcoder files (default '/basis/'). */
  transcoderPath?: string;
}

/**
 * Recursively disposes all geometries, materials, and textures owned by a loaded glTF scene subtree.
 */
export function disposeGlbSubtree(root: THREE.Object3D): void {
  disposeObjectSubtree(root);
}

/**
 * Traverses a loaded glTF scene graph and binds all named `SOCK_*` empties into
 * the shared `socketAnchors` and `terminalAnchors` contract.
 */
export function extractNamedSockets(
  root: THREE.Object3D,
  socketAnchors = new Map<string, THREE.Object3D>(),
  terminalAnchors = new Map<string, THREE.Object3D>(),
  applianceDef?: ApplianceDef
): { sockets: Map<string, THREE.Object3D>; terminalSockets: Map<string, THREE.Object3D> } {
  const sockets = new Map<string, THREE.Object3D>();
  const terminalSockets = new Map<string, THREE.Object3D>();

  const socketToNodeId = new Map<string, string>();
  if (applianceDef) {
    for (const part of applianceDef.parts) {
      for (const term of part.terminals) {
        socketToNodeId.set(term.socketName, term.electricalNodeId);
      }
    }
  }

  root.traverse((node) => {
    const name = node.name;
    if (!name) return;
    if (!SOCKET_PREFIXES.some((prefix) => name.startsWith(prefix))) return;

    sockets.set(name, node);
    socketAnchors.set(name, node);

    if (name.startsWith('SOCK_TERM_')) {
      const nodeId = socketToNodeId.get(name) ?? name.slice('SOCK_TERM_'.length);
      terminalSockets.set(nodeId, node);
      if (!terminalAnchors.has(nodeId)) {
        terminalAnchors.set(nodeId, node);
      }
    }
  });

  return { sockets, terminalSockets };
}

/**
 * Reusable runtime GLB loader configured for EXT_meshopt_compression + KTX2 (Basis Universal).
 * Falls back cleanly (returns `null`, zero console errors) when a `.glb` is missing or served
 * as an SPA HTML fallback so procedural rigs remain seamlessly active.
 */
export class GlbAssetLoader {
  private readonly gltfLoader: GLTFLoader;
  private readonly ktx2Loader: KTX2Loader;
  private disposed = false;

  constructor(renderer: THREE.WebGLRenderer, transcoderPath = '/basis/') {
    this.ktx2Loader = new KTX2Loader();
    this.ktx2Loader.setTranscoderPath(transcoderPath);
    this.ktx2Loader.detectSupport(renderer);

    this.gltfLoader = new GLTFLoader();
    this.gltfLoader.setKTX2Loader(this.ktx2Loader);
    this.gltfLoader.setMeshoptDecoder(MeshoptDecoder);
  }

  public async loadPartOrApplianceGlb(
    url: string,
    options: LoadGlbOptions = {}
  ): Promise<LoadedGlbAsset | null> {
    if (this.disposed || !url) return null;

    let buffer: ArrayBuffer;
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
      // Reject Vite/PWA SPA HTML fallbacks cleanly with zero parse errors
      if (contentType.includes('text/html')) return null;
      buffer = await res.arrayBuffer();
      if (buffer.byteLength < 12) return null;
      const magic = new DataView(buffer, 0, 4).getUint32(0, true);
      if (url.toLowerCase().endsWith('.glb') && magic !== GLB_MAGIC_UINT32) {
        return null;
      }
    } catch {
      return null;
    }

    if (this.disposed) return null;

    const resourceBase = url.slice(0, url.lastIndexOf('/') + 1);
    let gltf: GLTF;
    try {
      gltf = await new Promise<GLTF>((resolve, reject) => {
        this.gltfLoader.parse(buffer, resourceBase, resolve, reject);
      });
    } catch {
      return null;
    }

    if (this.disposed) {
      disposeGlbSubtree(gltf.scene);
      return null;
    }

    gltf.scene.updateMatrixWorld(true);
    const { sockets, terminalSockets } = extractNamedSockets(
      gltf.scene,
      options.socketAnchors,
      options.terminalAnchors,
      options.applianceDef
    );

    if (options.requiredSockets && options.requiredSockets.length > 0) {
      const missing = options.requiredSockets.filter((req) => !sockets.has(req));
      if (missing.length > 0) {
        disposeGlbSubtree(gltf.scene);
        return null;
      }
    }

    return {
      url,
      scene: gltf.scene,
      animations: gltf.animations,
      sockets,
      terminalSockets,
      dispose: () => disposeGlbSubtree(gltf.scene)
    };
  }

  /** Disposes the KTX2Loader transcoder workers and GPU resources cleanly. */
  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.ktx2Loader.dispose();
  }
}

/**
 * Convenience one-shot loader that creates a temporary GlbAssetLoader, loads the model,
 * and disposes the KTX2 transcoder immediately afterward. For repeated loads, reuse
 * `SceneManager.getGlbLoader()` instead.
 */
export async function loadPartOrApplianceGlb(
  url: string,
  renderer: THREE.WebGLRenderer,
  options: LoadGlbOptions = {}
): Promise<LoadedGlbAsset | null> {
  const loader = new GlbAssetLoader(renderer, options.transcoderPath);
  try {
    return await loader.loadPartOrApplianceGlb(url, options);
  } finally {
    loader.dispose();
  }
}
