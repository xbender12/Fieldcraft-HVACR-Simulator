import { dateStringToSeed, mulberry32 } from './faultGenerator.js';

export type UnitAgeTier = 'clean' | 'light_patina' | 'weathered';

export interface CabinetFinishVariation {
  label: 'Carrier Slate' | 'Warm Putty' | 'Sun-Faded Gray';
  cabinetHex: number;
  coverHex: number;
  louverHex: number;
  roughnessDelta: number;
  finDustHex: number;
}

export interface LightingMoodVariation {
  label: 'Crisp Morning' | 'Bright Midday' | 'Golden Afternoon';
  sunPosition: [number, number, number];
  sunColorHex: number;
  sunIntensityScale: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensityScale: number;
  skyBgHex: number;
  fogHex: number;
}

export interface HousePaletteVariation {
  label: 'Beige' | 'Sage' | 'Cool Gray' | 'Warm Taupe';
  sidingHex: number;
  clapboardHex: number;
  trimHex: number;
  fenceHex: number;
  fenceRailHex: number;
  fencePostHex: number;
}

export interface JobsiteVariation {
  seedKey: string;
  seedHash: number;
  unitAge: UnitAgeTier;
  cabinetFinish: CabinetFinishVariation;
  lightingMood: LightingMoodVariation;
  housePalette: HousePaletteVariation;
  /** Colors for field-installed twist-on winged wire nuts (tan/red/orange/yellow). */
  wireNutColors: [number, number];
  /** 0.0 (brand new) to 1.0 (faded/weathered label). Always 0 during onboarding. */
  nameplateWear: number;
  /** Reserved hook for Career Tier 2+ non-canonical installer wire-color quirks (always false for OB-01..04). */
  installerWireColorQuirk: boolean;
}

const CABINET_FINISHES: readonly CabinetFinishVariation[] = [
  {
    label: 'Carrier Slate',
    cabinetHex: 0x8c96a0,
    coverHex: 0x94a3b8,
    louverHex: 0x64748b,
    roughnessDelta: 0.0,
    finDustHex: 0xcbd5e1
  },
  {
    label: 'Warm Putty',
    cabinetHex: 0xa39c8f,
    coverHex: 0xaba496,
    louverHex: 0x767066,
    roughnessDelta: 0.05,
    finDustHex: 0xc7c2b7
  },
  {
    label: 'Sun-Faded Gray',
    cabinetHex: 0x9aa4ae,
    coverHex: 0xa6b0ba,
    louverHex: 0x747e88,
    roughnessDelta: 0.09,
    finDustHex: 0xc0c6cc
  }
];

const LIGHTING_MOODS: readonly LightingMoodVariation[] = [
  {
    label: 'Crisp Morning',
    sunPosition: [3.4, 3.3, 2.2],
    sunColorHex: 0xfff6ea,
    sunIntensityScale: 0.96,
    hemiSkyHex: 0xd0e8ff,
    hemiGroundHex: 0x3b4858,
    hemiIntensityScale: 1.02,
    skyBgHex: 0xcce4f6,
    fogHex: 0xcce4f6
  },
  {
    label: 'Bright Midday',
    sunPosition: [2.2, 4.6, 2.6],
    sunColorHex: 0xfffdf5,
    sunIntensityScale: 1.0,
    hemiSkyHex: 0xd9ecff,
    hemiGroundHex: 0x3d4854,
    hemiIntensityScale: 1.0,
    skyBgHex: 0xcde2f3,
    fogHex: 0xcde2f3
  },
  {
    label: 'Golden Afternoon',
    sunPosition: [-2.8, 2.9, 3.1],
    sunColorHex: 0xffe4b8,
    sunIntensityScale: 0.98,
    hemiSkyHex: 0xe8dcf0,
    hemiGroundHex: 0x453e38,
    hemiIntensityScale: 0.94,
    skyBgHex: 0xdcd4cb,
    fogHex: 0xdcd4cb
  }
];

const HOUSE_PALETTES: readonly HousePaletteVariation[] = [
  {
    label: 'Beige',
    sidingHex: 0xd6d3cb,
    clapboardHex: 0xc7c3ba,
    trimHex: 0xe2e8f0,
    fenceHex: 0x7c5335,
    fenceRailHex: 0x644127,
    fencePostHex: 0x5c3a21
  },
  {
    label: 'Sage',
    sidingHex: 0xb7c2b3,
    clapboardHex: 0xa4b09f,
    trimHex: 0xf1f5f0,
    fenceHex: 0x73563c,
    fenceRailHex: 0x5d442f,
    fencePostHex: 0x523b28
  },
  {
    label: 'Cool Gray',
    sidingHex: 0xc4ccd4,
    clapboardHex: 0xb0b9c2,
    trimHex: 0xf8fafc,
    fenceHex: 0x6e5b4b,
    fenceRailHex: 0x59493c,
    fencePostHex: 0x4b3d32
  },
  {
    label: 'Warm Taupe',
    sidingHex: 0xc8bdb1,
    clapboardHex: 0xb6aa9d,
    trimHex: 0xf0ece6,
    fenceHex: 0x805130,
    fenceRailHex: 0x694226,
    fencePostHex: 0x5b371e
  }
];

const WIRE_NUT_POOL: readonly number[] = [0xf59e0b, 0xdc2626, 0xeab308, 0xf97316, 0xb45309];

/**
 * Generates deterministic visual variation for a jobsite at zero extra `.glb` cost
 * using the existing Mulberry32 PRNG.
 * Onboarding tickets (`OB-01..04`) keep canonical wire colors and crisp nameplates.
 */
export function generateJobsiteVariation(
  seedInput: string | number,
  options?: { isOnboarding?: boolean; careerTier?: number }
): JobsiteVariation {
  const seedKey = String(seedInput || 'OB-01');
  const seedHash = typeof seedInput === 'number' ? seedInput >>> 0 : dateStringToSeed(`VAR-${seedKey}`);
  const rng = mulberry32(seedHash);

  const isOnboarding = options?.isOnboarding ?? seedKey.startsWith('OB-');
  const careerTier = options?.careerTier ?? 1;

  const ageRoll = rng();
  const unitAge: UnitAgeTier = isOnboarding
    ? ageRoll < 0.6
      ? 'clean'
      : 'light_patina'
    : ageRoll < 0.34
      ? 'clean'
      : ageRoll < 0.72
        ? 'light_patina'
        : 'weathered';

  const baseFinish = CABINET_FINISHES[Math.floor(rng() * CABINET_FINISHES.length)];
  const ageRoughBoost = unitAge === 'clean' ? 0 : unitAge === 'light_patina' ? 0.05 : 0.11;
  const cabinetFinish: CabinetFinishVariation = {
    ...baseFinish,
    roughnessDelta: Math.min(0.22, baseFinish.roughnessDelta + ageRoughBoost)
  };

  const lightingMood = LIGHTING_MOODS[Math.floor(rng() * LIGHTING_MOODS.length)];
  const housePalette = HOUSE_PALETTES[Math.floor(rng() * HOUSE_PALETTES.length)];

  const nutA = WIRE_NUT_POOL[Math.floor(rng() * WIRE_NUT_POOL.length)];
  const nutB = WIRE_NUT_POOL[Math.floor(rng() * WIRE_NUT_POOL.length)];

  const nameplateWear = isOnboarding
    ? 0
    : unitAge === 'clean'
      ? 0.05
      : unitAge === 'light_patina'
        ? 0.25 + rng() * 0.2
        : 0.55 + rng() * 0.35;

  const installerWireColorQuirk = !isOnboarding && careerTier >= 2 && rng() < 0.18;

  return {
    seedKey,
    seedHash,
    unitAge,
    cabinetFinish,
    lightingMood,
    housePalette,
    wireNutColors: [nutA, nutB],
    nameplateWear: Number(nameplateWear.toFixed(2)),
    installerWireColorQuirk
  };
}
