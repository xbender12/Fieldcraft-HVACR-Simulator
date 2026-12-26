import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Safely merges multiple static BufferGeometries into one geometry (1 draw call).
 * Normalizes indexed state, computes normals if missing, strips optional mismatched attributes,
 * and disposes all temporary clones immediately.
 */
export function mergeStaticGeometries(geometries: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const clones: THREE.BufferGeometry[] = [];
  for (const raw of geometries) {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    if (g.getAttribute('uv')) g.deleteAttribute('uv');
    if (g.getAttribute('color')) g.deleteAttribute('color');
    clones.push(g);
  }
  const merged = mergeGeometries(clones, false);
  clones.forEach((c) => c.dispose());
  if (!merged) {
    throw new Error('mergeStaticGeometries failed: incompatible geometry attributes');
  }
  return merged;
}

export interface VertexColoredPart {
  geo: THREE.BufferGeometry;
  color?: number | string | THREE.Color;
  matrix?: THREE.Matrix4;
}

/**
 * Merges static geometries of different solid colors into a single vertex-colored BufferGeometry
 * rendered with ONE draw call (`new THREE.MeshStandardMaterial({ vertexColors: true })`).
 */
export function mergeVertexColoredParts(parts: VertexColoredPart[]): THREE.BufferGeometry {
  const clones: THREE.BufferGeometry[] = [];
  const tmpColor = new THREE.Color();

  for (const p of parts) {
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
    // Promote quantized KHR_mesh_quantization integer buffers (e.g. Int16 normalized [-1..1])
    // to Float32 BEFORE applyMatrix4 so world transforms > 1.0 m (Service Van, Pad Rig, etc.) never clamp!
    const posAttr = g.getAttribute('position');
    if (posAttr && (!(posAttr.array instanceof Float32Array) || posAttr.normalized)) {
      const f32 = new Float32Array(posAttr.count * posAttr.itemSize);
      for (let i = 0; i < posAttr.count; i++) {
        f32[i * 3] = posAttr.getX(i);
        f32[i * 3 + 1] = posAttr.getY(i);
        f32[i * 3 + 2] = posAttr.getZ(i);
      }
      g.setAttribute('position', new THREE.BufferAttribute(f32, posAttr.itemSize));
    }
    const normAttr = g.getAttribute('normal');
    if (normAttr && (!(normAttr.array instanceof Float32Array) || normAttr.normalized)) {
      const nf32 = new Float32Array(normAttr.count * normAttr.itemSize);
      for (let i = 0; i < normAttr.count; i++) {
        nf32[i * 3] = normAttr.getX(i);
        nf32[i * 3 + 1] = normAttr.getY(i);
        nf32[i * 3 + 2] = normAttr.getZ(i);
      }
      g.setAttribute('normal', new THREE.BufferAttribute(nf32, normAttr.itemSize));
    }
    if (p.matrix) g.applyMatrix4(p.matrix);
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    if (g.getAttribute('uv')) g.deleteAttribute('uv');

    if (p.color !== undefined) {
      tmpColor.set(p.color as THREE.ColorRepresentation);
      const posCount = g.getAttribute('position').count;
      const colors = new Float32Array(posCount * 3);
      for (let i = 0; i < posCount; i++) {
        colors[i * 3] = tmpColor.r;
        colors[i * 3 + 1] = tmpColor.g;
        colors[i * 3 + 2] = tmpColor.b;
      }
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    } else if (!g.getAttribute('color')) {
      const posCount = g.getAttribute('position').count;
      const colors = new Float32Array(posCount * 3);
      colors.fill(1);
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    }
    clones.push(g);
  }

  const merged = mergeGeometries(clones, false);
  clones.forEach((c) => c.dispose());
  if (!merged) {
    throw new Error('mergeVertexColoredParts failed: incompatible geometry attributes');
  }
  return merged;
}
