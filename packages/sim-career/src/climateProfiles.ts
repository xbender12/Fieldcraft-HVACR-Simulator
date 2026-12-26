import { ClimateRegionProfile } from '@hvac/schema';

export const DEFAULT_CLIMATE_REGION_ID = 'us_temperate_baseline';

/**
 * Extensible U.S. regional climate profiles powering seasonal outdoor ambient
 * temperatures, sun peak angles, humidity cues, and commercial cookline ranges.
 * ZERO DOM, browser, or Three.js imports.
 */
export const CLIMATE_REGION_PROFILES: Record<string, ClimateRegionProfile> = {
  [DEFAULT_CLIMATE_REGION_ID]: {
    id: DEFAULT_CLIMATE_REGION_ID,
    label: 'U.S. Temperate Baseline',
    stateCode: 'US',
    seasons: {
      spring: {
        minF: 58,
        maxF: 78,
        typicalHumidityPct: 52,
        sunPeakElevationDeg: 58,
        kitchenMinF: 76,
        kitchenMaxF: 90
      },
      summer: {
        minF: 82,
        maxF: 104,
        typicalHumidityPct: 55,
        sunPeakElevationDeg: 72,
        kitchenMinF: 84,
        kitchenMaxF: 104
      },
      fall: {
        minF: 54,
        maxF: 76,
        typicalHumidityPct: 48,
        sunPeakElevationDeg: 44,
        kitchenMinF: 76,
        kitchenMaxF: 90
      },
      winter: {
        minF: 34,
        maxF: 56,
        typicalHumidityPct: 42,
        sunPeakElevationDeg: 28,
        kitchenMinF: 74,
        kitchenMaxF: 86
      }
    }
  },
  us_az_southwest: {
    id: 'us_az_southwest',
    label: 'Arizona / Desert Southwest',
    stateCode: 'AZ',
    seasons: {
      spring: {
        minF: 68,
        maxF: 92,
        typicalHumidityPct: 24,
        sunPeakElevationDeg: 64,
        kitchenMinF: 80,
        kitchenMaxF: 96
      },
      summer: {
        minF: 94,
        maxF: 112,
        typicalHumidityPct: 28,
        sunPeakElevationDeg: 78,
        kitchenMinF: 88,
        kitchenMaxF: 104
      },
      fall: {
        minF: 66,
        maxF: 90,
        typicalHumidityPct: 26,
        sunPeakElevationDeg: 50,
        kitchenMinF: 78,
        kitchenMaxF: 94
      },
      winter: {
        minF: 48,
        maxF: 70,
        typicalHumidityPct: 32,
        sunPeakElevationDeg: 34,
        kitchenMinF: 74,
        kitchenMaxF: 88
      }
    }
  },
  us_mn_upper_midwest: {
    id: 'us_mn_upper_midwest',
    label: 'Minnesota / Upper Midwest',
    stateCode: 'MN',
    seasons: {
      spring: {
        minF: 44,
        maxF: 68,
        typicalHumidityPct: 58,
        sunPeakElevationDeg: 52,
        kitchenMinF: 74,
        kitchenMaxF: 88
      },
      summer: {
        minF: 74,
        maxF: 94,
        typicalHumidityPct: 64,
        sunPeakElevationDeg: 66,
        kitchenMinF: 82,
        kitchenMaxF: 100
      },
      fall: {
        minF: 40,
        maxF: 64,
        typicalHumidityPct: 56,
        sunPeakElevationDeg: 38,
        kitchenMinF: 74,
        kitchenMaxF: 86
      },
      winter: {
        minF: 8,
        maxF: 32,
        typicalHumidityPct: 50,
        sunPeakElevationDeg: 22,
        kitchenMinF: 74,
        kitchenMaxF: 84
      }
    }
  },
  us_fl_subtropical: {
    id: 'us_fl_subtropical',
    label: 'Florida / Humid Subtropical',
    stateCode: 'FL',
    seasons: {
      spring: {
        minF: 72,
        maxF: 88,
        typicalHumidityPct: 68,
        sunPeakElevationDeg: 68,
        kitchenMinF: 82,
        kitchenMaxF: 96
      },
      summer: {
        minF: 84,
        maxF: 98,
        typicalHumidityPct: 78,
        sunPeakElevationDeg: 82,
        kitchenMinF: 86,
        kitchenMaxF: 104
      },
      fall: {
        minF: 70,
        maxF: 86,
        typicalHumidityPct: 70,
        sunPeakElevationDeg: 56,
        kitchenMinF: 80,
        kitchenMaxF: 96
      },
      winter: {
        minF: 58,
        maxF: 76,
        typicalHumidityPct: 62,
        sunPeakElevationDeg: 40,
        kitchenMinF: 76,
        kitchenMaxF: 90
      }
    }
  }
};

export function getClimateRegionProfile(regionId?: string): ClimateRegionProfile {
  if (regionId && CLIMATE_REGION_PROFILES[regionId]) {
    return CLIMATE_REGION_PROFILES[regionId];
  }
  return CLIMATE_REGION_PROFILES[DEFAULT_CLIMATE_REGION_ID];
}
