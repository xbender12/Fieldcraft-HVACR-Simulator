import * as THREE from 'three';
import type { WeatherMood } from '@hvac/schema';
import type { GraphicsQuality } from '../../storage/careerDb.js';

export type ActiveWeatherParticleMode = 'none' | 'rain' | 'snow' | 'dust_haze';

export interface WeatherParticleTelemetry {
  activeMode: ActiveWeatherParticleMode;
  activeParticleCount: number;
  visible: boolean;
}

const MAX_RAIN = 320;
const MAX_SNOW = 280;
const MAX_DUST = 220;

const CLOSE_UP_WORK_ZONES = new Set<string>([
  'electrical',
  'meter',
  'disconnect',
  'valves',
  'gauges',
  'compressor'
]);

const YARD_MIN_X = -5.4;
const YARD_MAX_X = 5.4;
const YARD_MIN_Y = 0.05;
const YARD_MAX_Y = 6.8;
const YARD_MIN_Z = -3.4;
const YARD_MAX_Z = 10.6;

// Strict Carrier AC cabinet & open electrical bay exclusion volume
const BAY_EX_MIN_X = -0.58;
const BAY_EX_MAX_X = 0.72;
const BAY_EX_MIN_Y = 0.0;
const BAY_EX_MAX_Y = 1.05;
const BAY_EX_MIN_Z = -0.55;
const BAY_EX_MAX_Z = 0.80;

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createSoftRadialTexture(): THREE.CanvasTexture {
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
    grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
    grad.addColorStop(0.55, 'rgba(255, 255, 255, 0.55)');
    grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Pooled, low-draw-call active outdoor weather system (`<= 1` active draw call, `0` DC idle/indoors).
 * Strictly suppresses particles inside the Carrier AC open electrical bay, near close-up cameras,
 * on the Main Menu, and inside the Pitco SG14 commercial kitchen.
 */
export class OutdoorWeatherParticles {
  public readonly root = new THREE.Group();

  private readonly rainLines: THREE.LineSegments;
  private readonly rainGeo: THREE.BufferGeometry;
  private readonly rainMat: THREE.LineBasicMaterial;
  private readonly rainPos: Float32Array;
  private readonly rainSeeds: Float32Array;

  private readonly snowPoints: THREE.Points;
  private readonly snowGeo: THREE.BufferGeometry;
  private readonly snowMat: THREE.PointsMaterial;
  private readonly snowPos: Float32Array;
  private readonly snowPhase: Float32Array;

  private readonly dustPoints: THREE.Points;
  private readonly dustGeo: THREE.BufferGeometry;
  private readonly dustMat: THREE.PointsMaterial;
  private readonly dustPos: Float32Array;
  private readonly dustPhase: Float32Array;

  private readonly softTex: THREE.CanvasTexture;

  private activeMode: ActiveWeatherParticleMode = 'none';
  private densityFactor = 1.0;
  private elapsedSec = 0;
  private indoorExclusionBox: {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    minZ: number;
    maxZ: number;
  } | null = null;

  public setIndoorExclusionBox(
    box: { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number } | null
  ): void {
    this.indoorExclusionBox = box;
  }

  public isIndoorExcluded(x: number, y: number, z: number): boolean {
    const b = this.indoorExclusionBox;
    if (!b) return false;
    return x >= b.minX && x <= b.maxX && y >= b.minY && y <= b.maxY && z >= b.minZ && z <= b.maxZ;
  }

  constructor() {
    this.root.name = 'OutdoorWeatherParticles';
    this.softTex = createSoftRadialTexture();
    const rng = seededRand(20270101);

    // 1. Rain Streaks (LineSegments, 2 verts per streak)
    this.rainPos = new Float32Array(MAX_RAIN * 6);
    this.rainSeeds = new Float32Array(MAX_RAIN * 4); // baseX, baseY, baseZ, speed
    for (let i = 0; i < MAX_RAIN; i++) {
      const x = YARD_MIN_X + rng() * (YARD_MAX_X - YARD_MIN_X);
      const y = YARD_MIN_Y + rng() * (YARD_MAX_Y - YARD_MIN_Y);
      const z = YARD_MIN_Z + rng() * (YARD_MAX_Z - YARD_MIN_Z);
      const speed = 5.4 + rng() * 2.2;
      this.rainSeeds[i * 4] = x;
      this.rainSeeds[i * 4 + 1] = y;
      this.rainSeeds[i * 4 + 2] = z;
      this.rainSeeds[i * 4 + 3] = speed;
      this.writeRainStreak(i, x, y, z);
    }
    this.rainGeo = new THREE.BufferGeometry();
    this.rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPos, 3));
    this.rainMat = new THREE.LineBasicMaterial({
      color: 0xcce3f8,
      transparent: true,
      opacity: 0.48,
      depthWrite: false
    });
    this.rainLines = new THREE.LineSegments(this.rainGeo, this.rainMat);
    this.rainLines.frustumCulled = false;
    this.rainLines.visible = false;
    this.rainLines.renderOrder = 3;
    this.root.add(this.rainLines);

    // 2. Drifting Snowflakes (Points)
    this.snowPos = new Float32Array(MAX_SNOW * 3);
    this.snowPhase = new Float32Array(MAX_SNOW * 2); // phase, fallSpeed
    for (let i = 0; i < MAX_SNOW; i++) {
      const x = YARD_MIN_X + rng() * (YARD_MAX_X - YARD_MIN_X);
      const y = YARD_MIN_Y + rng() * (YARD_MAX_Y - YARD_MIN_Y);
      const z = YARD_MIN_Z + rng() * (YARD_MAX_Z - YARD_MIN_Z);
      this.snowPos[i * 3] = x;
      this.snowPos[i * 3 + 1] = y;
      this.snowPos[i * 3 + 2] = z;
      this.snowPhase[i * 2] = rng() * Math.PI * 2;
      this.snowPhase[i * 2 + 1] = 0.55 + rng() * 0.48;
    }
    this.snowGeo = new THREE.BufferGeometry();
    this.snowGeo.setAttribute('position', new THREE.BufferAttribute(this.snowPos, 3));
    this.snowMat = new THREE.PointsMaterial({
      color: 0xf2f8ff,
      map: this.softTex,
      size: 0.068,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.85,
      depthWrite: false
    });
    this.snowPoints = new THREE.Points(this.snowGeo, this.snowMat);
    this.snowPoints.frustumCulled = false;
    this.snowPoints.visible = false;
    this.snowPoints.renderOrder = 3;
    this.root.add(this.snowPoints);

    // 3. Desert Dust Motes (Points)
    this.dustPos = new Float32Array(MAX_DUST * 3);
    this.dustPhase = new Float32Array(MAX_DUST * 2); // phase, driftSpeed
    for (let i = 0; i < MAX_DUST; i++) {
      const x = YARD_MIN_X + rng() * (YARD_MAX_X - YARD_MIN_X);
      const y = YARD_MIN_Y + rng() * 3.1;
      const z = YARD_MIN_Z + rng() * (YARD_MAX_Z - YARD_MIN_Z);
      this.dustPos[i * 3] = x;
      this.dustPos[i * 3 + 1] = y;
      this.dustPos[i * 3 + 2] = z;
      this.dustPhase[i * 2] = rng() * Math.PI * 2;
      this.dustPhase[i * 2 + 1] = 0.85 + rng() * 0.75;
    }
    this.dustGeo = new THREE.BufferGeometry();
    this.dustGeo.setAttribute('position', new THREE.BufferAttribute(this.dustPos, 3));
    this.dustMat = new THREE.PointsMaterial({
      color: 0xe6be8a,
      map: this.softTex,
      size: 0.085,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.42,
      depthWrite: false
    });
    this.dustPoints = new THREE.Points(this.dustGeo, this.dustMat);
    this.dustPoints.frustumCulled = false;
    this.dustPoints.visible = false;
    this.dustPoints.renderOrder = 3;
    this.root.add(this.dustPoints);

    this.applyDrawRanges();
  }

  private writeRainStreak(idx: number, x: number, y: number, z: number): void {
    const o = idx * 6;
    this.rainPos[o] = x;
    this.rainPos[o + 1] = y;
    this.rainPos[o + 2] = z;
    this.rainPos[o + 3] = x - 0.04;
    this.rainPos[o + 4] = y - 0.24;
    this.rainPos[o + 5] = z + 0.015;
  }

  private activeCountForMax(maxCount: number): number {
    if (this.activeMode === 'none') return 0;
    return Math.max(24, Math.min(maxCount, Math.round(maxCount * this.densityFactor)));
  }

  private applyDrawRanges(): void {
    const rainCount = Math.max(24, Math.min(MAX_RAIN, Math.round(MAX_RAIN * this.densityFactor)));
    const snowCount = Math.max(24, Math.min(MAX_SNOW, Math.round(MAX_SNOW * this.densityFactor)));
    const dustCount = Math.max(24, Math.min(MAX_DUST, Math.round(MAX_DUST * this.densityFactor)));
    this.rainGeo.setDrawRange(0, rainCount * 2);
    this.snowGeo.setDrawRange(0, snowCount);
    this.dustGeo.setDrawRange(0, dustCount);
  }

  public setDensityScale(preset: GraphicsQuality | string, lodScale = 1.0): void {
    let base = 1.0;
    if (preset === 'potato') base = 0.45;
    else if (preset === 'performance') base = 0.65;
    else if (preset === 'max') base = 1.25;
    this.densityFactor = THREE.MathUtils.clamp(base * THREE.MathUtils.clamp(lodScale, 0.55, 1.35), 0.35, 1.0);
    this.applyDrawRanges();
  }

  public setWeather(weather: WeatherMood, isOutdoorPlay: boolean): void {
    let nextMode: ActiveWeatherParticleMode = 'none';
    if (isOutdoorPlay) {
      if (weather === 'rain') nextMode = 'rain';
      else if (weather === 'snow') nextMode = 'snow';
      else if (weather === 'dust_haze') nextMode = 'dust_haze';
    }
    this.activeMode = nextMode;
    this.rainLines.visible = nextMode === 'rain';
    this.snowPoints.visible = nextMode === 'snow';
    this.dustPoints.visible = nextMode === 'dust_haze';
    this.root.visible = nextMode !== 'none';
    this.applyDrawRanges();
  }

  private enforceExclusion(
    x: number,
    y: number,
    z: number,
    camPos: THREE.Vector3,
    isCloseUp: boolean
  ): [number, number, number] {
    // Strictly exclude restaurant back-of-house kitchen & walk-in cooler box interior
    const indoor = this.indoorExclusionBox;
    if (
      indoor &&
      x >= indoor.minX &&
      x <= indoor.maxX &&
      y >= indoor.minY &&
      y <= indoor.maxY &&
      z >= indoor.minZ &&
      z <= indoor.maxZ
    ) {
      y = indoor.maxY + 0.25;
    }
    // Keep open Carrier electrical bay & immediate unit cavity clear of streaks/flakes
    if (
      x > BAY_EX_MIN_X &&
      x < BAY_EX_MAX_X &&
      y > BAY_EX_MIN_Y &&
      y < BAY_EX_MAX_Y &&
      z > BAY_EX_MIN_Z &&
      z < BAY_EX_MAX_Z
    ) {
      z = BAY_EX_MAX_Z + 0.25;
    }
    if (isCloseUp) {
      const dx = x - camPos.x;
      const dy = y - camPos.y;
      const dz = z - camPos.z;
      if (dx * dx + dy * dy + dz * dz < 0.30) {
        z = Math.min(YARD_MAX_Z, z + 0.95);
      }
    }
    return [x, y, z];
  }

  public update(dtRaw: number, camPos: THREE.Vector3, activeWorkZone: string | null): void {
    if (this.activeMode === 'none' || !this.root.visible) return;
    // Hide all outdoor particles while camera is strictly inside restaurant/walk-in box
    if (this.isIndoorExcluded(camPos.x, camPos.y, camPos.z)) {
      this.rainLines.visible = false;
      this.snowPoints.visible = false;
      this.dustPoints.visible = false;
      return;
    }
    this.rainLines.visible = this.activeMode === 'rain';
    this.snowPoints.visible = this.activeMode === 'snow';
    this.dustPoints.visible = this.activeMode === 'dust_haze';
    const dt = Math.min(0.05, Math.max(0, dtRaw));
    if (dt === 0) return;
    this.elapsedSec += dt;
    const isCloseUp = Boolean(activeWorkZone && CLOSE_UP_WORK_ZONES.has(activeWorkZone));

    if (this.activeMode === 'rain') {
      const count = this.activeCountForMax(MAX_RAIN);
      for (let i = 0; i < count; i++) {
        const s = i * 4;
        let x = this.rainSeeds[s] - 0.85 * dt;
        let y = this.rainSeeds[s + 1] - this.rainSeeds[s + 3] * dt;
        let z = this.rainSeeds[s + 2];
        if (y < YARD_MIN_Y) y = YARD_MAX_Y;
        if (x < YARD_MIN_X) x = YARD_MAX_X;
        this.rainSeeds[s] = x;
        this.rainSeeds[s + 1] = y;
        const [ex, ey, ez] = this.enforceExclusion(x, y, z, camPos, isCloseUp);
        this.writeRainStreak(i, ex, ey, ez);
      }
      (this.rainGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      return;
    }

    if (this.activeMode === 'snow') {
      const count = this.activeCountForMax(MAX_SNOW);
      for (let i = 0; i < count; i++) {
        const o = i * 3;
        const phase = this.snowPhase[i * 2];
        const fallSpeed = this.snowPhase[i * 2 + 1];
        let x = this.snowPos[o] + Math.sin(this.elapsedSec * 0.9 + phase) * 0.24 * dt;
        let y = this.snowPos[o + 1] - fallSpeed * dt;
        let z = this.snowPos[o + 2] + Math.cos(this.elapsedSec * 0.65 + phase) * 0.14 * dt;
        if (y < YARD_MIN_Y) y = YARD_MAX_Y;
        if (x < YARD_MIN_X) x = YARD_MAX_X;
        else if (x > YARD_MAX_X) x = YARD_MIN_X;
        if (z < YARD_MIN_Z) z = YARD_MAX_Z;
        else if (z > YARD_MAX_Z) z = YARD_MIN_Z;
        this.snowPos[o] = x;
        this.snowPos[o + 1] = y;
        this.snowPos[o + 2] = z;
        const [ex, ey, ez] = this.enforceExclusion(x, y, z, camPos, isCloseUp);
        this.snowPos[o] = ex;
        this.snowPos[o + 1] = ey;
        this.snowPos[o + 2] = ez;
      }
      (this.snowGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      return;
    }

    if (this.activeMode === 'dust_haze') {
      const count = this.activeCountForMax(MAX_DUST);
      for (let i = 0; i < count; i++) {
        const o = i * 3;
        const phase = this.dustPhase[i * 2];
        const drift = this.dustPhase[i * 2 + 1];
        let x = this.dustPos[o] + drift * dt;
        let y = this.dustPos[o + 1] + Math.sin(this.elapsedSec * 0.8 + phase) * 0.08 * dt;
        let z = this.dustPos[o + 2] + Math.cos(this.elapsedSec * 0.5 + phase) * 0.09 * dt;
        if (x > YARD_MAX_X) x = YARD_MIN_X;
        if (y < YARD_MIN_Y + 0.12) y = 2.6;
        else if (y > 3.2) y = YARD_MIN_Y + 0.2;
        if (z < YARD_MIN_Z) z = YARD_MAX_Z;
        else if (z > YARD_MAX_Z) z = YARD_MIN_Z;
        const [ex, ey, ez] = this.enforceExclusion(x, y, z, camPos, isCloseUp);
        this.dustPos[o] = ex;
        this.dustPos[o + 1] = ey;
        this.dustPos[o + 2] = ez;
      }
      (this.dustGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  public getTelemetry(): WeatherParticleTelemetry {
    const activeParticleCount =
      this.activeMode === 'rain'
        ? this.activeCountForMax(MAX_RAIN)
        : this.activeMode === 'snow'
          ? this.activeCountForMax(MAX_SNOW)
          : this.activeMode === 'dust_haze'
            ? this.activeCountForMax(MAX_DUST)
            : 0;
    return {
      activeMode: this.activeMode,
      activeParticleCount,
      visible: this.root.visible
    };
  }

  public dispose(): void {
    this.rainGeo.dispose();
    this.rainMat.dispose();
    this.snowGeo.dispose();
    this.snowMat.dispose();
    this.dustGeo.dispose();
    this.dustMat.dispose();
    this.softTex.dispose();
  }
}
