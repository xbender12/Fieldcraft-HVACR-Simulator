import * as THREE from 'three';

export type OverlayShape = 'box' | 'cylinder';

const MAX_INSTANCES = 16;

const VERT_SRC = /* glsl */ `
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  void main() {
    vec4 localPos = vec4(position, 1.0);
    vec3 localNormal = normal;
    #ifdef USE_INSTANCING
      localPos = instanceMatrix * localPos;
      localNormal = mat3(instanceMatrix) * localNormal;
    #endif
    vec4 mvPos = modelViewMatrix * localPos;
    vNormalView = normalize(normalMatrix * localNormal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const FRAG_SRC = /* glsl */ `
  uniform vec3 uColor;
  uniform float uBrightness;
  uniform float uPulse;
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  void main() {
    float ndv = abs(dot(normalize(vNormalView), normalize(vViewDir)));
    float fresnel = pow(1.0 - clamp(ndv, 0.0, 1.0), 1.85);
    float rim = 0.28 + fresnel * 0.92;
    float alpha = clamp(rim * (0.42 + 0.30 * uPulse) * uBrightness, 0.0, 0.95);
    vec3 col = uColor * (0.85 + 0.55 * uPulse) * uBrightness;
    gl_FragColor = vec4(col, alpha);
  }
`;

/**
 * Pooled instanced Fresnel shell overlay for highlighting one OR many InstancedMesh parts
 * simultaneously (all remaining hex screws/empty holes, terminal pins, lugs, valves, handwheels)
 * WITHOUT breaking instancing or adding extra draw calls.
 *
 * Cost: 0 draw calls when idle, strictly +1 draw call when active (even for 16 glowing fasteners!).
 * Zero per-frame allocations; explicit .dispose() on teardown.
 */
export class PartHighlightOverlay {
  public readonly group = new THREE.Group();
  private readonly boxInst: THREE.InstancedMesh;
  private readonly cylInst: THREE.InstancedMesh;
  private readonly mat: THREE.ShaderMaterial;
  private active = false;
  private activeShape: OverlayShape = 'box';
  private activeCount = 0;

  private readonly basePos: THREE.Vector3[] = Array.from({ length: MAX_INSTANCES }, () => new THREE.Vector3());
  private readonly baseQuat: THREE.Quaternion[] = Array.from({ length: MAX_INSTANCES }, () => new THREE.Quaternion());
  private readonly baseScale: THREE.Vector3[] = Array.from({ length: MAX_INSTANCES }, () => new THREE.Vector3(1, 1, 1));
  private readonly tmpScale = new THREE.Vector3();
  private readonly tmpMat = new THREE.Matrix4();
  private readonly baseColor = new THREE.Color('#00E5FF');
  private brightness = 1.0;

  constructor() {
    this.group.name = 'PART_HIGHLIGHT_OVERLAY';

    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: this.baseColor.clone() },
        uBrightness: { value: 1.0 },
        uPulse: { value: 0.5 }
      },
      vertexShader: VERT_SRC,
      fragmentShader: FRAG_SRC,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide
    });

    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    this.boxInst = new THREE.InstancedMesh(boxGeo, this.mat, MAX_INSTANCES);
    this.boxInst.name = 'PART_HIGHLIGHT_BOX_INST';
    this.boxInst.frustumCulled = false;
    this.boxInst.renderOrder = 18;
    this.boxInst.count = 0;
    this.boxInst.visible = false;
    this.group.add(this.boxInst);

    const cylGeo = new THREE.CylinderGeometry(0.0115, 0.0115, 0.018, 10);
    this.cylInst = new THREE.InstancedMesh(cylGeo, this.mat, MAX_INSTANCES);
    this.cylInst.name = 'PART_HIGHLIGHT_CYL_INST';
    this.cylInst.frustumCulled = false;
    this.cylInst.renderOrder = 18;
    this.cylInst.count = 0;
    this.cylInst.visible = false;
    this.group.add(this.cylInst);
  }

  public setStyle(colorHex: string, brightness: number): void {
    this.baseColor.set(colorHex);
    this.brightness = THREE.MathUtils.clamp(Number.isFinite(brightness) ? brightness : 1.0, 0.25, 2.0);
    (this.mat.uniforms.uColor.value as THREE.Color).copy(this.baseColor);
    this.mat.uniforms.uBrightness.value = this.brightness;
  }

  public setTarget(shape: OverlayShape, worldMatrix: THREE.Matrix4, scaleBoost = 1.24): void {
    this.tmpMat.copy(worldMatrix);
    this.setBatchTargets(shape, [this.tmpMat], 1, scaleBoost);
  }

  public setBatchTargets(
    shape: OverlayShape,
    worldMatrices: readonly THREE.Matrix4[],
    count: number,
    scaleBoost = 1.24
  ): void {
    const n = Math.min(MAX_INSTANCES, Math.max(0, Math.min(count, worldMatrices.length)));
    if (n === 0) {
      this.hide();
      return;
    }

    this.active = true;
    this.activeShape = shape;
    this.activeCount = n;

    for (let i = 0; i < n; i++) {
      worldMatrices[i].decompose(this.basePos[i], this.baseQuat[i], this.baseScale[i]);
      if (shape === 'box') {
        this.baseScale[i].set(
          Math.max(0.014, this.baseScale[i].x * scaleBoost),
          Math.max(0.016, this.baseScale[i].y * scaleBoost),
          Math.max(0.012, this.baseScale[i].z * scaleBoost)
        );
      } else {
        this.baseScale[i].multiplyScalar(scaleBoost);
      }
    }

    if (shape === 'box') {
      this.boxInst.count = n;
      this.boxInst.visible = true;
      this.cylInst.count = 0;
      this.cylInst.visible = false;
    } else {
      this.cylInst.count = n;
      this.cylInst.visible = true;
      this.boxInst.count = 0;
      this.boxInst.visible = false;
    }
  }

  public hide(): void {
    if (!this.active && this.activeCount === 0) return;
    this.active = false;
    this.activeCount = 0;
    this.boxInst.count = 0;
    this.boxInst.visible = false;
    this.cylInst.count = 0;
    this.cylInst.visible = false;
  }

  public isVisible(): boolean {
    return this.active && this.activeCount > 0;
  }

  public getActiveCount(): number {
    return this.activeCount;
  }

  public update(elapsed: number): void {
    if (!this.active || this.activeCount === 0) return;
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 5.2);
    this.mat.uniforms.uPulse.value = pulse;
    const breath = 1.0 + (pulse - 0.5) * 0.14;
    const inst = this.activeShape === 'box' ? this.boxInst : this.cylInst;

    for (let i = 0; i < this.activeCount; i++) {
      this.tmpScale.copy(this.baseScale[i]).multiplyScalar(breath);
      this.tmpMat.compose(this.basePos[i], this.baseQuat[i], this.tmpScale);
      inst.setMatrixAt(i, this.tmpMat);
    }
    inst.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    this.boxInst.geometry.dispose();
    this.cylInst.geometry.dispose();
    this.mat.dispose();
  }
}
