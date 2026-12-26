import * as THREE from 'three';
import { type JobsiteVariation } from '@hvac/sim-career';

export interface StaticBackdropColorRange {
  startVertex: number;
  vertexCount: number;
  role: 'siding' | 'clapboard' | 'trim' | 'fence' | 'fenceRail' | 'fencePost';
}

/**
 * Applies a deterministic `JobsiteVariation` palette directly onto the batched
 * `staticBackdropMesh` vertex colors at strictly `+0` draw calls!
 */
export function applyVariationToStaticBackdrop(
  mesh: THREE.Mesh | null,
  ranges: readonly StaticBackdropColorRange[],
  variation: JobsiteVariation
): void {
  if (!mesh) return;
  const colAttr = mesh.geometry.getAttribute('color') as THREE.BufferAttribute | undefined;
  if (!colAttr) return;

  const hp = variation.housePalette;
  const tmp = new THREE.Color();

  for (const range of ranges) {
    switch (range.role) {
      case 'siding':
        tmp.setHex(hp.sidingHex);
        break;
      case 'clapboard':
        tmp.setHex(hp.clapboardHex);
        break;
      case 'trim':
        tmp.setHex(hp.trimHex);
        break;
      case 'fence':
        tmp.setHex(hp.fenceHex);
        break;
      case 'fenceRail':
        tmp.setHex(hp.fenceRailHex);
        break;
      case 'fencePost':
        tmp.setHex(hp.fencePostHex);
        break;
    }
    const end = range.startVertex + range.vertexCount;
    for (let i = range.startVertex; i < end; i++) {
      colAttr.setXYZ(i, tmp.r, tmp.g, tmp.b);
    }
  }
  colAttr.needsUpdate = true;
}

/**
 * Applies seeded lighting mood onto scene directional/hemisphere lights, sky, and fog
 * without disrupting the active `LightingAndMaterialRig` preset tier intensities.
 */
export function applyVariationToSceneLighting(
  variation: JobsiteVariation,
  sunLight: THREE.DirectionalLight,
  hemiLight: THREE.HemisphereLight,
  jobsiteBg: THREE.Color,
  jobsiteFog: THREE.Fog,
  scene: THREE.Scene,
  sceneMode: 'menu' | 'play',
  useFog: boolean
): void {
  const mood = variation.lightingMood;
  sunLight.position.set(mood.sunPosition[0], mood.sunPosition[1], mood.sunPosition[2]);
  sunLight.color.setHex(mood.sunColorHex);
  sunLight.intensity *= mood.sunIntensityScale;

  hemiLight.color.setHex(mood.hemiSkyHex);
  hemiLight.groundColor.setHex(mood.hemiGroundHex);
  hemiLight.intensity *= mood.hemiIntensityScale;

  jobsiteBg.setHex(mood.skyBgHex);
  jobsiteFog.color.setHex(mood.fogHex);

  if (sceneMode === 'play') {
    scene.background = jobsiteBg;
    scene.fog = useFog ? jobsiteFog : null;
  }
}
