import * as THREE from 'three';
import { mergeVertexColoredParts } from './meshBatcher.js';

/**
 * Lightweight 3D Guided Tutorial target beacon (1 draw call when visible, 0 when hidden).
 * Drawn with depthTest: true so it never bleeds through closed doors, cabinets, or walls,
 * without ever blocking raycasts (excluded from SceneManager.raycastTargets).
 */
export class TutorialBeacon {
  public readonly mesh: THREE.Mesh;
  private readonly mat: THREE.MeshBasicMaterial;
  private readonly targetPos = new THREE.Vector3();
  private readonly customColor = new THREE.Color('#00E5FF');
  private brightness = 1.0;
  private useCustomColor = false;
  private active = false;
  private style: 'default' | 'red' | 'black' | 'hasp' = 'default';

  constructor() {
    const ringGeo = new THREE.TorusGeometry(0.055, 0.008, 8, 24);
    ringGeo.rotateX(Math.PI / 2);

    const coneGeo = new THREE.ConeGeometry(0.028, 0.075, 10);
    coneGeo.rotateX(Math.PI);
    coneGeo.translate(0, 0.095, 0);

    const merged = mergeVertexColoredParts([
      { geo: ringGeo, color: 0x38bdf8 },
      { geo: coneGeo, color: 0xfde047 }
    ]);
    ringGeo.dispose();
    coneGeo.dispose();

    this.mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
      depthTest: true,
      depthWrite: false
    });

    this.mesh = new THREE.Mesh(merged, this.mat);
    this.mesh.name = 'TUTORIAL_BEACON';
    this.mesh.renderOrder = 10;
    this.mesh.visible = false;
  }

  public setStyle(style: 'default' | 'red' | 'black' | 'hasp'): void {
    this.style = style;
    if (this.useCustomColor) {
      this.mat.color.copy(this.customColor);
      return;
    }
    if (style === 'red') this.mat.color.setHex(0xff5555);
    else if (style === 'black') this.mat.color.setHex(0x38bdf8);
    else if (style === 'hasp') this.mat.color.setHex(0xfbbf24);
    else this.mat.color.setHex(0xffffff);
  }

  public setCustomStyle(colorHex: string, brightness: number): void {
    this.customColor.set(colorHex);
    this.brightness = THREE.MathUtils.clamp(Number.isFinite(brightness) ? brightness : 1.0, 0.25, 2.0);
    this.useCustomColor = true;
    this.mat.color.copy(this.customColor);
  }

  public isVisible(): boolean {
    return this.active && this.mesh.visible;
  }

  public setTarget(pos: THREE.Vector3 | null): void {
    if (!pos) {
      this.active = false;
      this.mesh.visible = false;
      return;
    }
    this.active = true;
    this.targetPos.copy(pos);
    this.mesh.visible = true;
  }

  public update(elapsed: number): void {
    if (!this.active) return;
    const isPin = this.style === 'red' || this.style === 'black';
    const baseScale = isPin ? 0.62 : this.style === 'hasp' ? 0.85 : 1.0;
    const bob = Math.sin(elapsed * 4.5) * (isPin ? 0.012 : 0.025);
    const pulse = baseScale * (1 + Math.sin(elapsed * 5.0) * 0.14);
    this.mesh.position.set(this.targetPos.x, this.targetPos.y + (isPin ? 0.015 : 0.03) + bob, this.targetPos.z);
    this.mesh.scale.set(pulse, isPin ? 0.68 : 1, pulse);
    this.mesh.rotation.y = elapsed * 1.4;
    const baseOpacity = (0.64 + Math.sin(elapsed * 5.0) * 0.22) * Math.min(1.25, 0.55 + this.brightness * 0.45);
    this.mat.opacity = Math.min(0.98, Math.max(0.22, baseOpacity));
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    this.mat.dispose();
  }
}
