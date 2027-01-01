import {
  CareerCalendarState,
  DailyWeatherRoll,
  EnvironmentSeedSource,
  getApplianceKind,
  KitchenLayoutPreset,
  ScenarioEnvironmentConfig,
  Season,
  TimeOfDay,
  WeatherMood,
  YardLayoutPreset
} from '@hvac/schema';
import {
  defaultDateLabelForSeason,
  formatCalendarDate,
  formatDateIsoLabel,
  isDateLabelConsistentWithSeason,
  seasonFromDateIso,
  seasonFromDateLabel,
  seasonFromMonth
} from './calendar.js';
import { getClimateRegionProfile } from './climateProfiles.js';
import { dateStringToSeed, mulberry32 } from './faultGenerator.js';
import { getUsCityById, rollDailyCityWeather } from './usClimateDistricts.js';
import { deriveAccessCode, normalizeSeedCode } from './seedPrng.js';

export const YARD_LAYOUT_PRESETS: readonly YardLayoutPreset[] = [
  'open_patio',
  'side_yard_alley',
  'left_corner_alcove',
  'right_breezeway_shrubs'
];

export const KITCHEN_LAYOUT_PRESETS: readonly KitchenLayoutPreset[] = [
  'wide_chain_cookline',
  'tight_diner_corner',
  'cluttered_prep_alcove'
];

const DEFAULT_YARD_PLACEMENT_SLOTS: Record<YardLayoutPreset, string> = {
  open_patio: 'pad_center',
  side_yard_alley: 'alley_center',
  left_corner_alcove: 'alcove_left',
  right_breezeway_shrubs: 'breezeway_right'
};

const DEFAULT_KITCHEN_PLACEMENT_SLOTS: Record<KitchenLayoutPreset, string> = {
  wide_chain_cookline: 'cookline_center',
  tight_diner_corner: 'corner_left',
  cluttered_prep_alcove: 'prep_alcove'
};

/**
 * Hand-picked, spacious, well-lit, stable environments for guided tutorials and Mistake Labs.
 */
export const TUTORIAL_FIXED_ENVIRONMENTS: Record<string, ScenarioEnvironmentConfig> = {
  'OB-01': {
    seed: 'TUTORIAL-OB-01',
    seedSource: 'tutorial_fixed',
    layoutPreset: 'open_patio',
    unitPlacementSlot: 'pad_center',
    season: 'summer',
    timeOfDay: 'midday',
    weather: 'clear',
    ambientTempF: 84,
    calendarDateLabel: 'Jun 15'
  },
  'OB-02': {
    seed: 'TUTORIAL-OB-02',
    seedSource: 'tutorial_fixed',
    layoutPreset: 'open_patio',
    unitPlacementSlot: 'pad_center',
    season: 'summer',
    timeOfDay: 'midday',
    weather: 'clear',
    ambientTempF: 88,
    calendarDateLabel: 'Jun 15'
  },
  'OB-03': {
    seed: 'TUTORIAL-OB-03',
    seedSource: 'tutorial_fixed',
    layoutPreset: 'open_patio',
    unitPlacementSlot: 'pad_center',
    season: 'summer',
    timeOfDay: 'midday',
    weather: 'clear',
    ambientTempF: 94,
    calendarDateLabel: 'Jun 15'
  },
  'OB-04': {
    seed: 'TUTORIAL-OB-04',
    seedSource: 'tutorial_fixed',
    layoutPreset: 'open_patio',
    unitPlacementSlot: 'pad_center',
    season: 'summer',
    timeOfDay: 'midday',
    weather: 'clear',
    ambientTempF: 95,
    calendarDateLabel: 'Jun 15'
  },
  'FRY-01': {
    seed: 'TUTORIAL-FRY-01',
    seedSource: 'tutorial_fixed',
    layoutPreset: 'wide_chain_cookline',
    unitPlacementSlot: 'cookline_center',
    season: 'summer',
    timeOfDay: 'midday',
    weather: 'clear',
    ambientTempF: 86,
    calendarDateLabel: 'Jun 15'
  },
  'FRY-02': {
    seed: 'TUTORIAL-FRY-02',
    seedSource: 'tutorial_fixed',
    layoutPreset: 'wide_chain_cookline',
    unitPlacementSlot: 'cookline_center',
    season: 'summer',
    timeOfDay: 'midday',
    weather: 'clear',
    ambientTempF: 88,
    calendarDateLabel: 'Jun 15'
  },
  'FRY-03': {
    seed: 'TUTORIAL-FRY-03',
    seedSource: 'tutorial_fixed',
    layoutPreset: 'wide_chain_cookline',
    unitPlacementSlot: 'cookline_center',
    season: 'summer',
    timeOfDay: 'midday',
    weather: 'clear',
    ambientTempF: 90,
    calendarDateLabel: 'Jun 15'
  },
  'LAB-01': {
    seed: 'TUTORIAL-LAB-01',
    seedSource: 'tutorial_fixed',
    layoutPreset: 'open_patio',
    unitPlacementSlot: 'pad_center',
    season: 'summer',
    timeOfDay: 'midday',
    weather: 'clear',
    ambientTempF: 82,
    calendarDateLabel: 'Jun 15'
  },
  'LAB-02': {
    seed: 'TUTORIAL-LAB-02',
    seedSource: 'tutorial_fixed',
    layoutPreset: 'open_patio',
    unitPlacementSlot: 'pad_center',
    season: 'summer',
    timeOfDay: 'midday',
    weather: 'clear',
    ambientTempF: 88,
    calendarDateLabel: 'Jun 15'
  },
  'LAB-03': {
    seed: 'TUTORIAL-LAB-03',
    seedSource: 'tutorial_fixed',
    layoutPreset: 'open_patio',
    unitPlacementSlot: 'pad_center',
    season: 'summer',
    timeOfDay: 'midday',
    weather: 'clear',
    ambientTempF: 85,
    calendarDateLabel: 'Jun 15'
  },
  'LAB-04': {
    seed: 'TUTORIAL-LAB-04',
    seedSource: 'tutorial_fixed',
    layoutPreset: 'open_patio',
    unitPlacementSlot: 'pad_center',
    season: 'summer',
    timeOfDay: 'midday',
    weather: 'clear',
    ambientTempF: 86,
    calendarDateLabel: 'Jun 15'
  }
};

function clampOutdoorTempF(tempF: number): number {
  return Math.max(50, Math.min(112, Math.round(tempF)));
}

function clampKitchenTempF(tempF: number): number {
  return Math.max(74, Math.min(104, Math.round(tempF)));
}

function pickTimeOfDay(rng: () => number, season: Season): TimeOfDay {
  const r = rng();
  if (season === 'winter') {
    if (r < 0.28) return 'morning';
    if (r < 0.68) return 'midday';
    if (r < 0.88) return 'golden_hour';
    return 'dusk_night';
  }
  if (r < 0.25) return 'morning';
  if (r < 0.65) return 'midday';
  if (r < 0.90) return 'golden_hour';
  return 'dusk_night';
}

function pickWeatherMood(rng: () => number, season: Season, ambientTempF: number, isKitchen: boolean): WeatherMood {
  if (isKitchen) {
    return rng() < 0.72 ? 'clear' : 'overcast';
  }
  if (season === 'summer' && ambientTempF >= 96) return 'heatwave';
  if (season === 'winter' && ambientTempF <= 58) return 'chilly';
  const r = rng();
  if (r < 0.48) return 'clear';
  if (r < 0.76) return 'overcast';
  return 'breezy';
}

/**
 * Generates a deterministic seed key from a YYYY-MM-DD calendar date.
 */
export function getDailySeedForDate(dateIso?: string): string {
  const ymd = (dateIso && dateIso.trim().length >= 10 ? dateIso.trim().slice(0, 10) : '2026-12-26');
  return `DAILY-${ymd}`;
}

export interface GenerateScenarioEnvironmentOptions {
  applianceId: string;
  seedSource: EnvironmentSeedSource;
  ticketId?: string;
  seed?: string;
  calendar?: CareerCalendarState;
  dateIso?: string;
  cityId?: string;
  dailyWeather?: DailyWeatherRoll;
  overrides?: Partial<ScenarioEnvironmentConfig>;
}

/**
 * Unified deterministic seed engine for procedural environments, seasons, time of day,
 * weather moods, and climate-bound ambient temperatures.
 * Identical inputs ALWAYS produce the identical ScenarioEnvironmentConfig.
 */
export function generateScenarioEnvironment(
  opts: GenerateScenarioEnvironmentOptions
): ScenarioEnvironmentConfig {
  const isKitchen = getApplianceKind(opts.applianceId) === 'pitco_sg14';
  const hasOverrides = Boolean(opts.overrides && Object.keys(opts.overrides).length > 0);
  const fixed = opts.ticketId ? TUTORIAL_FIXED_ENVIRONMENTS[opts.ticketId] : undefined;

  if (fixed && (opts.seedSource === 'tutorial_fixed' || !(opts.seedSource === 'sandbox_rng' && hasOverrides))) {
    const merged: ScenarioEnvironmentConfig = {
      ...fixed,
      ...opts.overrides,
      seed: opts.overrides?.seed ?? opts.seed ?? fixed.seed,
      seedSource: opts.overrides?.seedSource ?? fixed.seedSource
    };
    if (!opts.overrides?.season && opts.overrides?.calendarDateLabel) {
      const derivedSeason = seasonFromDateLabel(opts.overrides.calendarDateLabel);
      if (derivedSeason) merged.season = derivedSeason;
    }
    if (!isDateLabelConsistentWithSeason(merged.calendarDateLabel, merged.season)) {
      merged.calendarDateLabel = defaultDateLabelForSeason(merged.season);
    }
    merged.ambientTempF = isKitchen
      ? clampKitchenTempF(merged.ambientTempF)
      : clampOutdoorTempF(merged.ambientTempF);
    return merged;
  }

  if (opts.seedSource === 'tutorial_fixed') {
    const layoutPreset = isKitchen ? 'wide_chain_cookline' : 'open_patio';
    const base: ScenarioEnvironmentConfig = {
      seed: opts.seed ?? `TUTORIAL-${opts.ticketId ?? opts.applianceId}`,
      seedSource: 'tutorial_fixed',
      layoutPreset,
      unitPlacementSlot: isKitchen
        ? DEFAULT_KITCHEN_PLACEMENT_SLOTS.wide_chain_cookline
        : DEFAULT_YARD_PLACEMENT_SLOTS.open_patio,
      season: 'summer',
      timeOfDay: 'midday',
      weather: 'clear',
      ambientTempF: isKitchen ? 86 : 88,
      calendarDateLabel: 'Jun 15',
      ...opts.overrides
    };
    if (!opts.overrides?.season && opts.overrides?.calendarDateLabel) {
      const derivedSeason = seasonFromDateLabel(opts.overrides.calendarDateLabel);
      if (derivedSeason) base.season = derivedSeason;
    }
    if (!isDateLabelConsistentWithSeason(base.calendarDateLabel, base.season)) {
      base.calendarDateLabel = defaultDateLabelForSeason(base.season);
    }
    base.ambientTempF = isKitchen
      ? clampKitchenTempF(base.ambientTempF)
      : clampOutdoorTempF(base.ambientTempF);
    return base;
  }

  const effectiveDailyIso =
    opts.dateIso && opts.dateIso.trim().length >= 10 ? opts.dateIso.trim().slice(0, 10) : '2026-12-26';

  const effectiveSeed =
    opts.seedSource === 'daily_date'
      ? (opts.seed ?? getDailySeedForDate(effectiveDailyIso))
      : opts.seedSource === 'career_calendar'
        ? (opts.seed ??
          `CAREER-D${opts.calendar?.inGameDay ?? 1}-${opts.calendar?.dateLabel ?? 'Jun 15'}-${opts.ticketId ?? opts.applianceId}`)
        : (opts.seed ?? `SANDBOX-${opts.ticketId ?? opts.applianceId}`);

  const rng = mulberry32(dateStringToSeed(`ENV-${opts.applianceId}-${effectiveSeed}`));
  const climate = getClimateRegionProfile(opts.calendar?.regionId);

  const layoutPreset = isKitchen
    ? KITCHEN_LAYOUT_PRESETS[Math.floor(rng() * KITCHEN_LAYOUT_PRESETS.length)]
    : YARD_LAYOUT_PRESETS[Math.floor(rng() * YARD_LAYOUT_PRESETS.length)];

  const unitPlacementSlot = isKitchen
    ? DEFAULT_KITCHEN_PLACEMENT_SLOTS[layoutPreset as KitchenLayoutPreset]
    : DEFAULT_YARD_PLACEMENT_SLOTS[layoutPreset as YardLayoutPreset];

  const seasonOrder: readonly Season[] = ['spring', 'summer', 'fall', 'winter'];
  const overrideLabelSeason = opts.overrides?.calendarDateLabel
    ? seasonFromDateLabel(opts.overrides.calendarDateLabel)
    : null;

  let season: Season;
  let calendarDateLabel: string;

  if (opts.overrides?.season) {
    season = opts.overrides.season;
    calendarDateLabel = isDateLabelConsistentWithSeason(opts.overrides.calendarDateLabel, season)
      ? opts.overrides.calendarDateLabel!
      : opts.calendar && isDateLabelConsistentWithSeason(opts.calendar.dateLabel, season)
        ? opts.calendar.dateLabel
        : defaultDateLabelForSeason(season);
  } else if (overrideLabelSeason && opts.overrides?.calendarDateLabel) {
    season = overrideLabelSeason;
    calendarDateLabel = opts.overrides.calendarDateLabel;
  } else if (opts.seedSource === 'daily_date') {
    season = seasonFromDateIso(effectiveDailyIso);
    calendarDateLabel = formatDateIsoLabel(effectiveDailyIso) ?? defaultDateLabelForSeason(season);
  } else if (opts.seedSource === 'career_calendar' && opts.calendar) {
    season = seasonFromMonth(opts.calendar.month);
    const derivedLabel =
      opts.calendar.dateLabel && isDateLabelConsistentWithSeason(opts.calendar.dateLabel, season)
        ? opts.calendar.dateLabel
        : formatCalendarDate(opts.calendar.year, opts.calendar.dayOfYear);
    calendarDateLabel = isDateLabelConsistentWithSeason(derivedLabel, season)
      ? derivedLabel
      : defaultDateLabelForSeason(season);
  } else if (opts.dateIso) {
    season = seasonFromDateIso(opts.dateIso);
    calendarDateLabel = formatDateIsoLabel(opts.dateIso) ?? defaultDateLabelForSeason(season);
  } else {
    season = seasonOrder[Math.floor(rng() * seasonOrder.length)];
    calendarDateLabel = defaultDateLabelForSeason(season);
  }

  const city = !isKitchen && (opts.cityId || opts.dailyWeather?.cityId)
    ? getUsCityById(opts.dailyWeather?.cityId ?? opts.cityId)
    : null;
  const cityWeather = !isKitchen && city
    ? (opts.dailyWeather ?? rollDailyCityWeather(city, season, opts.calendar?.inGameDay ?? 1, opts.calendar?.year ?? 2026))
    : null;

  const seasonRange = climate.seasons[season];
  const rawAmbient = isKitchen
    ? seasonRange.kitchenMinF + rng() * (seasonRange.kitchenMaxF - seasonRange.kitchenMinF)
    : cityWeather
      ? cityWeather.ambientTempF
      : seasonRange.minF + rng() * (seasonRange.maxF - seasonRange.minF);
  const ambientTempF = isKitchen
    ? clampKitchenTempF(rawAmbient)
    : cityWeather
      ? Math.max(10, Math.min(118, Math.round(rawAmbient)))
      : clampOutdoorTempF(rawAmbient);

  const timeOfDay = pickTimeOfDay(rng, season);
  const weather = isKitchen
    ? pickWeatherMood(rng, season, ambientTempF, true)
    : cityWeather
      ? cityWeather.weather
      : pickWeatherMood(rng, season, ambientTempF, false);

  const propertySeed = normalizeSeedCode(
    opts.overrides?.propertySeed ?? opts.overrides?.seed ?? effectiveSeed,
    isKitchen ? 'COM' : 'RES'
  );
  const lotKind =
    opts.overrides?.lotKind ?? (isKitchen ? 'commercial' : 'residential');
  const accessCode =
    lotKind === 'commercial'
      ? (opts.overrides?.accessCode ?? deriveAccessCode(propertySeed))
      : undefined;

  const config: ScenarioEnvironmentConfig = {
    seed: effectiveSeed,
    seedSource: opts.seedSource,
    layoutPreset,
    unitPlacementSlot,
    season,
    timeOfDay,
    weather,
    ambientTempF,
    calendarDateLabel,
    lotKind,
    propertySeed,
    ...(accessCode ? { accessCode } : {}),
    ...(city && cityWeather
      ? {
          cityId: city.id,
          districtId: city.districtId,
          cityName: `${city.name}, ${city.stateCode}`,
          elevationFt: city.elevationFt,
          humidityPct: cityWeather.humidityPct,
          weatherSurgePct: cityWeather.surgePct,
          weatherSurgeLabel: cityWeather.surgeLabel
        }
      : {}),
    ...opts.overrides
  };

  if (!isDateLabelConsistentWithSeason(config.calendarDateLabel, config.season)) {
    config.calendarDateLabel = defaultDateLabelForSeason(config.season);
  }

  config.ambientTempF = isKitchen
    ? clampKitchenTempF(config.ambientTempF)
    : config.cityId
      ? Math.max(10, Math.min(118, Math.round(config.ambientTempF)))
      : clampOutdoorTempF(config.ambientTempF);

  return config;
}
