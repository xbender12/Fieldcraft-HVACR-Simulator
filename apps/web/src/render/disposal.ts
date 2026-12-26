import * as THREE from 'three';

export interface ProtectedWebGLResources {
  textures?: Set<THREE.Texture>;
  materials?: Set<THREE.Material>;
  geometries?: Set<THREE.BufferGeometry>;
}

const MATERIAL_TEXTURE_KEYS = [
  'map',
  'roughnessMap',
  'metalnessMap',
  'normalMap',
  'emissiveMap',
  'aoMap',
  'alphaMap',
  'bumpMap',
  'displacementMap',
  'lightMap',
  'envMap'
] as const;

function disposeMaterialTextures(
  material: THREE.Material,
  protectedTextures?: Set<THREE.Texture>,
  seenTextures?: Set<THREE.Texture>
): void {
  const matRecord = material as unknown as Record<string, unknown>;

  const handleTextureProp = (key: string, val: unknown): void => {
    if (!(val instanceof THREE.Texture)) return;
    if (protectedTextures?.has(val)) {
      // Detach shared/protected texture before material disposal without freeing the shared texture
      matRecord[key] = null;
      return;
    }
    if (!seenTextures?.has(val)) {
      seenTextures?.add(val);
      val.dispose();
    }
    matRecord[key] = null;
  };

  for (const key of MATERIAL_TEXTURE_KEYS) {
    handleTextureProp(key, matRecord[key]);
  }
  for (const [key, val] of Object.entries(matRecord)) {
    if (val instanceof THREE.Texture) {
      handleTextureProp(key, val);
    }
  }
}

/**
 * Recursively disposes every non-protected BufferGeometry, Material, and Material Texture map
 * (`map`, `roughnessMap`, `metalnessMap`, `normalMap`, `emissiveMap`, `aoMap`, `alphaMap`, etc.)
 * in a Three.js Object3D subtree while detaching protected shared resources safely.
 */
export function disposeObjectSubtree(
  root: THREE.Object3D,
  protectedResources?: ProtectedWebGLResources
): void {
  const protectedTex = protectedResources?.textures;
  const protectedMats = protectedResources?.materials;
  const protectedGeos = protectedResources?.geometries;

  const seenGeos = new Set<THREE.BufferGeometry>();
  const seenMats = new Set<THREE.Material>();
  const seenTex = new Set<THREE.Texture>();

  root.traverse((obj) => {
    const renderable = obj as THREE.Object3D & {
      geometry?: THREE.BufferGeometry;
      material?: THREE.Material | THREE.Material[];
    };

    if (renderable.geometry instanceof THREE.BufferGeometry) {
      const geo = renderable.geometry;
      if (!protectedGeos?.has(geo) && !seenGeos.has(geo)) {
        seenGeos.add(geo);
        geo.dispose();
      }
    }

    if (renderable.material) {
      const mats = Array.isArray(renderable.material)
        ? renderable.material
        : [renderable.material];
      for (const m of mats) {
        if (!m || protectedMats?.has(m) || seenMats.has(m)) continue;
        seenMats.add(m);
        disposeMaterialTextures(m, protectedTex, seenTex);
        m.dispose();
      }
    }
  });
}
