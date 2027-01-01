import * as THREE from 'three';
import type {
  ApplianceKind,
  ScenarioEnvironmentConfig,
  Season,
  TimeOfDay,
  UsDistrictId,
  WeatherMood
} from '@hvac/schema';
import type { ResolvedGraphicsConfig } from '../graphicsPresets.js';

export interface SeasonVisualPalette {
  foliageTintHex: number;
  lawnTintHex: number;
  foliageLabel: string;
}

export interface YardBiomePalette {
  biomeId: UsDistrictId;
  biomeLabel: string;
  groundColorHex: number;
  groundRoughness: number;
  foliageTintHex: number;
  staticTintHex: number;
  staticRoughness: number;
  showSnowPatches: boolean;
  useExpFog: boolean;
  expFogDensity: number;
  skyTintHex: number;
  skyTintStrength: number;
}

export const SEASON_VISUAL_PALETTES: Record<Season, SeasonVisualPalette> = {
  spring: {
    foliageTintHex: 0xc2f29b,
    lawnTintHex: 0xd0f0b4,
    foliageLabel: 'Lush Spring Emerald'
  },
  summer: {
    foliageTintHex: 0xffffff,
    lawnTintHex: 0xffffff,
    foliageLabel: 'Warm Sunlit Green'
  },
  fall: {
    foliageTintHex: 0xffa654,
    lawnTintHex: 0xd9c28a,
    foliageLabel: 'Crisp Amber / Rust'
  },
  winter: {
    foliageTintHex: 0x8fa9ab,
    lawnTintHex: 0x8da096,
    foliageLabel: 'Cool Muted Spruce'
  }
};

/**
 * Pure biome palette resolver driven directly by Pass 1's `UsDistrictId`, `Season`, `WeatherMood`,
 * and `TimeOfDay`. Keeps midday siding, WARNING sticker, and 3D multimeter LCD contrast crisp.
 */
export function resolveYardBiomePalette(
  districtId: UsDistrictId | undefined,
  season: Season,
  weather: WeatherMood,
  timeOfDay: TimeOfDay
): YardBiomePalette {
  const id: UsDistrictId = districtId ?? 'southeast_piedmont';
  const dampMidday = season === 'summer' && timeOfDay === 'midday';

  // Base defaults per U.S. climate district
  let palette: YardBiomePalette;
  switch (id) {
    case 'desert_southwest':
      palette = {
        biomeId: id,
        biomeLabel: 'Desert Xeriscape',
        groundColorHex: 0xc2a278,
        groundRoughness: 0.94,
        foliageTintHex: 0x9ab08e,
        staticTintHex: dampMidday ? 0xebdcc6 : 0xf4e3cc,
        staticRoughness: 0.80,
        showSnowPatches: false,
        useExpFog: false,
        expFogDensity: 0.022,
        skyTintHex: 0xf4d8b4,
        skyTintStrength: 0.16
      };
      break;
    case 'humid_gulf_south':
      palette = {
        biomeId: id,
        biomeLabel: 'Humid Gulf Lush',
        groundColorHex: 0x3f7531,
        groundRoughness: 0.86,
        foliageTintHex: 0x9ef095,
        staticTintHex: dampMidday ? 0xdedbd2 : 0xffffff,
        staticRoughness: 0.70,
        showSnowPatches: false,
        useExpFog: false,
        expFogDensity: 0.020,
        skyTintHex: 0xdce8dc,
        skyTintStrength: 0.12
      };
      break;
    case 'pacific_marine':
      palette = {
        biomeId: id,
        biomeLabel: 'Pacific Marine',
        groundColorHex: 0x2f5a30,
        groundRoughness: 0.64,
        foliageTintHex: 0x7cb88c,
        staticTintHex: 0xd6e0ea,
        staticRoughness: 0.46,
        showSnowPatches: false,
        useExpFog: false,
        expFogDensity: 0.026,
        skyTintHex: 0xaabcc9,
        skyTintStrength: 0.24
      };
      break;
    case 'cold_northeast_midwest':
    case 'high_altitude_rockies': {
      const isWinterLike = season === 'winter' || weather === 'snow' || weather === 'cold_snap';
      palette = {
        biomeId: id,
        biomeLabel:
          id === 'high_altitude_rockies' ? 'Rockies Alpine' : 'Northern Four-Season',
        groundColorHex: isWinterLike
          ? 0xaebbc4
          : season === 'fall'
            ? 0x7f7545
            : season === 'spring'
              ? 0x5c8b43
              : 0x4f7c38,
        groundRoughness: isWinterLike ? 0.90 : 0.88,
        foliageTintHex: isWinterLike
          ? 0x9cb4be
          : season === 'fall'
            ? 0xffa654
            : season === 'spring'
              ? 0xbcf098
              : 0xffffff,
        staticTintHex: isWinterLike ? 0xedf4fb : dampMidday ? 0xdfdcd4 : 0xffffff,
        staticRoughness: isWinterLike ? 0.74 : 0.72,
        showSnowPatches: isWinterLike,
        useExpFog: false,
        expFogDensity: 0.020,
        skyTintHex: isWinterLike ? 0xdbe9f6 : 0xffffff,
        skyTintStrength: isWinterLike ? 0.20 : 0.0
      };
      break;
    }
    case 'southeast_piedmont':
    default:
      palette = {
        biomeId: 'southeast_piedmont',
        biomeLabel: 'Southeast Piedmont',
        groundColorHex:
          season === 'winter'
            ? 0x5b6c4c
            : season === 'fall'
              ? 0x7c7442
              : season === 'spring'
                ? 0x5f9142
                : 0x4c7e35,
        groundRoughness: 0.90,
        foliageTintHex: SEASON_VISUAL_PALETTES[season].foliageTintHex,
        staticTintHex: dampMidday ? 0xe0ddd5 : 0xffffff,
        staticRoughness: 0.72,
        showSnowPatches: false,
        useExpFog: false,
        expFogDensity: 0.020,
        skyTintHex: 0xffffff,
        skyTintStrength: 0.0
      };
      break;
  }

  // Active weather overlays across any outdoor yard biome
  if (weather === 'rain') {
    palette.groundRoughness = Math.min(palette.groundRoughness, 0.44);
    palette.staticRoughness = Math.min(palette.staticRoughness, 0.36);
    const groundCol = new THREE.Color(palette.groundColorHex).multiplyScalar(0.76);
    palette.groundColorHex = groundCol.getHex();
    const staticCol = new THREE.Color(palette.staticTintHex).multiplyScalar(0.88);
    palette.staticTintHex = staticCol.getHex();
  } else if (weather === 'snow') {
    palette.showSnowPatches = true;
    palette.groundColorHex = 0xc9d6e0;
    palette.groundRoughness = 0.92;
    palette.foliageTintHex = 0xb8ccd9;
    palette.staticTintHex = 0xeaf2fa;
  } else if (weather === 'dust_haze') {
    palette.useExpFog = true;
    palette.expFogDensity = 0.046;
    palette.skyTintHex = 0xd6a77a;
    palette.skyTintStrength = 0.46;
  } else if (weather === 'heatwave') {
    palette.skyTintHex = 0xffe0ad;
    palette.skyTintStrength = Math.max(palette.skyTintStrength, 0.18);
  } else if (weather === 'cold_snap') {
    palette.skyTintHex = 0xd2ebff;
    palette.skyTintStrength = Math.max(palette.skyTintStrength, 0.24);
  }

  return palette;
}

interface TimeOfDayLightSpec {
  skyHex: number;
  fogHex: number;
  sunPos: [number, number, number];
  sunColorHex: number;
  sunIntensity: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  exposureMult: number;
  sconceOn: boolean;
  sconceLightIntensity: number;
  sconceEmissiveIntensity: number;
  workFillIntensity: number;
}

const TIME_OF_DAY_OUTDOOR_SPECS: Record<TimeOfDay, TimeOfDayLightSpec> = {
  morning: {
    skyHex: 0xc7e0f5,
    fogHex: 0xd2e5f5,
    sunPos: [4.2, 2.7, 3.1],
    sunColorHex: 0xfff3dc,
    sunIntensity: 1.38,
    hemiSkyHex: 0xe6f2ff,
    hemiGroundHex: 0x566454,
    hemiIntensity: 0.96,
    exposureMult: 1.0,
    sconceOn: false,
    sconceLightIntensity: 0,
    sconceEmissiveIntensity: 0,
    workFillIntensity: 0
  },
  midday: {
    skyHex: 0xcde2f3,
    fogHex: 0xcde2f3,
    sunPos: [2.6, 4.4, 2.8],
    sunColorHex: 0xfff8e6,
    sunIntensity: 1.42,
    hemiSkyHex: 0xeef5fc,
    hemiGroundHex: 0x4b5c4d,
    hemiIntensity: 0.90,
    exposureMult: 0.91,
    sconceOn: false,
    sconceLightIntensity: 0,
    sconceEmissiveIntensity: 0,
    workFillIntensity: 0
  },
  golden_hour: {
    skyHex: 0xdca977,
    fogHex: 0xd9ae82,
    sunPos: [-4.2, 1.85, 2.9],
    sunColorHex: 0xffc67a,
    sunIntensity: 1.32,
    hemiSkyHex: 0xf7cfa0,
    hemiGroundHex: 0x3f362d,
    hemiIntensity: 0.72,
    exposureMult: 0.96,
    sconceOn: true,
    sconceLightIntensity: 1.35,
    sconceEmissiveIntensity: 1.25,
    workFillIntensity: 0.40
  },
  dusk_night: {
    skyHex: 0x0b1526,
    fogHex: 0x0c172a,
    sunPos: [2.3, 3.5, 2.5],
    sunColorHex: 0x7da2d4,
    sunIntensity: 0.22,
    hemiSkyHex: 0x263a5c,
    hemiGroundHex: 0x0f172a,
    hemiIntensity: 0.26,
    exposureMult: 0.84,
    sconceOn: true,
    sconceLightIntensity: 3.1,
    sconceEmissiveIntensity: 2.35,
    workFillIntensity: 2.15
  }
};

export interface OutdoorAtmosphereHooks {
  setSeasonAndLighting: (opts: {
    season: Season;
    timeOfDay: TimeOfDay;
    weather: WeatherMood;
    districtId?: UsDistrictId;
    biomePalette: YardBiomePalette;
    sconceOn: boolean;
    sconceLightIntensity: number;
    sconceEmissiveIntensity: number;
    workFillIntensity: number;
  }) => void;
}

export interface KitchenAtmosphereHooks {
  setAtmosphere: (opts: {
    season: Season;
    timeOfDay: TimeOfDay;
    weather: WeatherMood;
    hoodIntensityMult: number;
    fillIntensityMult: number;
  }) => void;
}

export interface AtmosphereSceneRefs {
  scene: THREE.Scene;
  renderer: THREE.WebGLRenderer;
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  jobsiteBg: THREE.Color;
  jobsiteFog: THREE.Fog;
  jobsiteFogExp2?: THREE.FogExp2;
}

export interface AppliedAtmosphereSummary {
  season: Season;
  timeOfDay: TimeOfDay;
  weather: WeatherMood;
  districtId?: UsDistrictId;
  biomeLabel: string;
  useExpFog: boolean;
  skyHex: string;
  sconceOn: boolean;
  sunIntensity: number;
  hemiIntensity: number;
}

const DEFAULT_ENV: ScenarioEnvironmentConfig = {
  seed: 'OB-01',
  seedSource: 'tutorial_fixed',
  layoutPreset: 'open_patio',
  unitPlacementSlot: 'carrier_pad_main',
  season: 'summer',
  timeOfDay: 'midday',
  weather: 'clear',
  ambientTempF: 88
};

/**
 * Pure Three.js Time-of-Day, Seasonal & Weather Atmosphere Controller.
 * Drives sky/fog/sun/hemi/exposure, seasonal yard foliage tint, dusk/night porch sconce
 * & electrical bay readability fill, and crisp indoor kitchen under-hood lighting.
 */
export class AtmosphereController {
  private currentEnv: ScenarioEnvironmentConfig = { ...DEFAULT_ENV };
  private lastSummary: AppliedAtmosphereSummary = {
    season: 'summer',
    timeOfDay: 'midday',
    weather: 'clear',
    biomeLabel: 'Southeast Piedmont',
    useExpFog: false,
    skyHex: '#cde2f3',
    sconceOn: false,
    sunIntensity: 1.56,
    hemiIntensity: 1.08
  };

  private readonly tmpSky = new THREE.Color();
  private readonly tmpFog = new THREE.Color();
  private readonly tmpTint = new THREE.Color();

  public getEnvironment(): ScenarioEnvironmentConfig {
    return { ...this.currentEnv };
  }

  public getSummary(): AppliedAtmosphereSummary {
    return { ...this.lastSummary };
  }

  public apply(
    env: ScenarioEnvironmentConfig,
    applianceKind: ApplianceKind,
    sceneMode: 'menu' | 'play',
    refs: AtmosphereSceneRefs,
    gfx: ResolvedGraphicsConfig | null,
    outdoorHooks?: OutdoorAtmosphereHooks | null,
    kitchenHooks?: KitchenAtmosphereHooks | null
  ): AppliedAtmosphereSummary {
    this.currentEnv = { ...env };
    const { season, timeOfDay, weather } = env;
    const baseExposure =
      gfx?.preset === 'potato'
        ? 0.96
        : gfx?.preset === 'performance'
          ? 0.92
          : gfx?.preset === 'max'
            ? 0.86
            : 0.88;

    if (applianceKind === 'pitco_sg14') {
      // Commercial kitchen stays brightly lit under the Type I hood at ALL hours!
      const bgHex =
        timeOfDay === 'dusk_night'
          ? 0x1b2330
          : timeOfDay === 'golden_hour'
            ? 0x2e2d34
            : timeOfDay === 'morning'
              ? 0x27323f
              : 0x28303b;
      refs.jobsiteBg.setHex(bgHex);
      refs.jobsiteFog.color.setHex(bgHex);
      refs.jobsiteFog.near = 10;
      refs.jobsiteFog.far = 36;

      refs.sunLight.position.set(0.6, 3.8, 2.2);
      refs.sunLight.color.setHex(timeOfDay === 'golden_hour' ? 0xffe8c7 : 0xf8fafc);
      refs.sunLight.intensity = timeOfDay === 'dusk_night' ? 0.58 : 0.72;
      refs.hemiLight.color.setHex(0xeef4fa);
      refs.hemiLight.groundColor.setHex(0x475059);
      refs.hemiLight.intensity = timeOfDay === 'dusk_night' ? 0.78 : 0.88;

      if (sceneMode === 'play') {
        refs.scene.background = refs.jobsiteBg;
        refs.scene.fog = gfx?.useFog ? refs.jobsiteFog : null;
        refs.scene.environmentIntensity = 1.0;
        refs.renderer.toneMappingExposure = baseExposure;
      }

      // Safe indoor no-op: do NOT mutate outdoor yard hooks while Pitco SG14 is active.
      const hoodMult = timeOfDay === 'dusk_night' ? 1.12 : timeOfDay === 'golden_hour' ? 1.05 : 1.0;
      const fillMult = timeOfDay === 'dusk_night' ? 1.16 : 1.0;
      kitchenHooks?.setAtmosphere({
        season,
        timeOfDay,
        weather,
        hoodIntensityMult: hoodMult,
        fillIntensityMult: fillMult
      });

      this.lastSummary = {
        season,
        timeOfDay,
        weather,
        biomeLabel: 'Commercial Kitchen',
        useExpFog: false,
        skyHex: `#${refs.jobsiteBg.getHexString()}`,
        sconceOn: false,
        sunIntensity: Number(refs.sunLight.intensity.toFixed(2)),
        hemiIntensity: Number(refs.hemiLight.intensity.toFixed(2))
      };
      return this.getSummary();
    }

    // Outdoor Carrier 24SCA536 Residential Yard (Biome + Season + Weather)
    const biomePalette = resolveYardBiomePalette(env.districtId, season, weather, timeOfDay);
    const tod = TIME_OF_DAY_OUTDOOR_SPECS[timeOfDay] ?? TIME_OF_DAY_OUTDOOR_SPECS.midday;
    this.tmpSky.setHex(tod.skyHex);
    this.tmpFog.setHex(tod.fogHex);

    if (biomePalette.skyTintStrength > 0 && timeOfDay !== 'dusk_night') {
      this.tmpTint.setHex(biomePalette.skyTintHex);
      this.tmpSky.lerp(this.tmpTint, biomePalette.skyTintStrength);
      this.tmpFog.lerp(this.tmpTint, biomePalette.skyTintStrength);
    }

    let sunScale = 1.0;
    let hemiScale = 1.0;
    let fogNear = 14;
    let fogFar = 48;

    // Slight seasonal sun-elevation modulation (lower sun in winter/fall, higher in summer)
    let elevMult = 1.0;
    if (season === 'winter') elevMult = 0.72;
    else if (season === 'fall') elevMult = 0.84;
    else if (season === 'spring') elevMult = 0.94;

    if (weather === 'overcast') {
      this.tmpTint.setHex(timeOfDay === 'dusk_night' ? 0x16202e : 0xb6c1cc);
      this.tmpSky.lerp(this.tmpTint, 0.52);
      this.tmpFog.lerp(this.tmpTint, 0.58);
      sunScale = 0.62;
      hemiScale = 1.18;
      fogNear = 9;
      fogFar = 32;
    } else if (weather === 'heatwave') {
      if (timeOfDay !== 'dusk_night') {
        this.tmpTint.setHex(0xffd79c);
        this.tmpSky.lerp(this.tmpTint, 0.24);
        this.tmpFog.lerp(this.tmpTint, 0.30);
      }
      sunScale = 0.88;
      hemiScale = 0.92;
      fogNear = 11;
      fogFar = 38;
    } else if (weather === 'chilly') {
      if (timeOfDay !== 'dusk_night') {
        this.tmpTint.setHex(0xcbe0f2);
        this.tmpSky.lerp(this.tmpTint, 0.26);
        this.tmpFog.lerp(this.tmpTint, 0.28);
      }
      sunScale = 0.94;
      hemiScale = 1.04;
    } else if (weather === 'rain') {
      this.tmpTint.setHex(timeOfDay === 'dusk_night' ? 0x101824 : 0x6b7c93);
      this.tmpSky.lerp(this.tmpTint, 0.68);
      this.tmpFog.lerp(this.tmpTint, 0.72);
      sunScale = 0.42;
      hemiScale = 1.12;
      fogNear = 8;
      fogFar = 28;
    } else if (weather === 'cold_snap') {
      if (timeOfDay !== 'dusk_night') {
        this.tmpTint.setHex(0xd4ecff);
        this.tmpSky.lerp(this.tmpTint, 0.34);
        this.tmpFog.lerp(this.tmpTint, 0.32);
      }
      sunScale = 1.02;
      hemiScale = 1.08;
      fogNear = 16;
      fogFar = 54;
    } else if (weather === 'snow') {
      this.tmpTint.setHex(timeOfDay === 'dusk_night' ? 0x1b2638 : 0xcfdce8);
      this.tmpSky.lerp(this.tmpTint, 0.72);
      this.tmpFog.lerp(this.tmpTint, 0.76);
      sunScale = 0.55;
      hemiScale = 1.26;
      fogNear = 7;
      fogFar = 25;
    } else if (weather === 'dust_haze') {
      if (timeOfDay !== 'dusk_night') {
        this.tmpTint.setHex(0xd6a77a);
        this.tmpSky.lerp(this.tmpTint, 0.58);
        this.tmpFog.lerp(this.tmpTint, 0.64);
      } else {
        this.tmpTint.setHex(0x3a2a1d);
        this.tmpSky.lerp(this.tmpTint, 0.35);
        this.tmpFog.lerp(this.tmpTint, 0.40);
      }
      sunScale = 0.82;
      hemiScale = 0.96;
      fogNear = 7;
      fogFar = 26;
    }

    const sunMult = gfx?.preset === 'potato' ? 0.92 : 1.0;
    const sunIntensity = tod.sunIntensity * sunScale * sunMult;
    const hemiIntensity = tod.hemiIntensity * hemiScale;

    refs.jobsiteBg.copy(this.tmpSky);
    refs.jobsiteFog.color.copy(this.tmpFog);
    refs.jobsiteFog.near = fogNear;
    refs.jobsiteFog.far = fogFar;
    if (refs.jobsiteFogExp2) {
      refs.jobsiteFogExp2.color.copy(this.tmpFog);
      refs.jobsiteFogExp2.density = biomePalette.expFogDensity;
    }

    refs.sunLight.position.set(
      tod.sunPos[0],
      Math.max(1.5, tod.sunPos[1] * elevMult),
      tod.sunPos[2]
    );
    refs.sunLight.color.setHex(tod.sunColorHex);
    refs.sunLight.intensity = sunIntensity;

    refs.hemiLight.color.setHex(tod.hemiSkyHex);
    refs.hemiLight.groundColor.setHex(tod.hemiGroundHex);
    refs.hemiLight.intensity = hemiIntensity;

    if (sceneMode === 'play') {
      refs.scene.background = refs.jobsiteBg;
      refs.scene.fog = gfx?.useFog
        ? biomePalette.useExpFog && refs.jobsiteFogExp2
          ? refs.jobsiteFogExp2
          : refs.jobsiteFog
        : null;
      // Scale PMREM RoomEnvironment IBL cleanly by time of day so dusk_night shows true twilight
      // contrast with warm porch sconce & bay work-fill instead of bright daytime white IBL glare.
      refs.scene.environmentIntensity =
        timeOfDay === 'dusk_night' ? 0.14 : timeOfDay === 'golden_hour' ? 0.65 : 1.0;
      // Extra gentle glare trim strictly on summer midday outdoor scenes without darkening dusk/night or Pitco
      const summerMiddayTrim =
        season === 'summer' && timeOfDay === 'midday'
          ? weather === 'heatwave'
            ? 0.82
            : 0.90
          : 1.0;
      refs.renderer.toneMappingExposure = baseExposure * tod.exposureMult * summerMiddayTrim;
    }

    outdoorHooks?.setSeasonAndLighting({
      season,
      timeOfDay,
      weather,
      districtId: env.districtId,
      biomePalette,
      sconceOn: tod.sconceOn,
      sconceLightIntensity: tod.sconceLightIntensity,
      sconceEmissiveIntensity: tod.sconceEmissiveIntensity,
      workFillIntensity: tod.workFillIntensity
    });

    this.lastSummary = {
      season,
      timeOfDay,
      weather,
      districtId: env.districtId,
      biomeLabel: biomePalette.biomeLabel,
      useExpFog: Boolean(gfx?.useFog && biomePalette.useExpFog && refs.jobsiteFogExp2),
      skyHex: `#${refs.jobsiteBg.getHexString()}`,
      sconceOn: tod.sconceOn,
      sunIntensity: Number(sunIntensity.toFixed(2)),
      hemiIntensity: Number(hemiIntensity.toFixed(2))
    };
    return this.getSummary();
  }
}
