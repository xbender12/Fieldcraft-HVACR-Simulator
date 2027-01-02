import { z } from 'zod';

export const RefrigerantIdSchema = z.enum([
  'R-410A',
  'R-454B',
  'R-32',
  'R-404A',
  'R-448A',
  'R-449A',
  'R-134a',
  'R-290',
  'NONE'
]);

export const SafetyClassSchema = z.enum(['A1', 'A2L', 'A3', 'NONE']);

export const WireColorSchema = z.enum([
  'BK',
  'RD',
  'BL',
  'WH',
  'GN',
  'YL',
  'OR',
  'BR',
  'PR',
  'GY'
]);

export const ApplianceKindSchema = z.enum(['carrier_24sca536', 'pitco_sg14', 'walkin_cooler']);

export const ApplianceSchematicTypeSchema = z.enum(['ac_240v_24v', 'dc_millivolt', 'ac_208v_pumpdown']);

export const PitcoGasKnobStateSchema = z.enum(['OFF', 'PILOT', 'ON']);

export const CarrierSwapPartKeySchema = z.enum([
  'fuse_3a',
  'cap_dual',
  'contactor',
  'fan_motor'
]);

export const PitcoSwapPartKeySchema = z.enum([
  'thermopile',
  'hi_limit',
  'operating_tstat',
  'gas_valve',
  'drain_switch'
]);

export const WalkinSwapPartKeySchema = z.enum([
  'evap_fan_motor',
  'txv_valve',
  'solenoid_valve',
  'room_thermostat',
  'defrost_timer',
  'walkin_compressor',
  'condenser_fan_motor',
  'walkin_contactor',
  'walkin_start_kit',
  'dual_pressure_control'
]);

export const WalkinCondenserPlacementSchema = z.enum(['rooftop', 'top_mount']);
export const WalkinCondenserPlacementPrefSchema = z.enum(['seed_auto', 'rooftop', 'top_mount']);
export const WalkinLadderTypeSchema = z.enum(['fixed_roof_ladder', 'van_extension_ladder']);
export const WalkinLadderTypePrefSchema = z.enum(['seed_auto', 'fixed_roof_ladder', 'van_extension_ladder']);
export const WalkinLadderStateSchema = z.enum(['on_van', 'carrying', 'deployed', 'fixed']);

export const SwappablePartKeySchema = z.union([
  CarrierSwapPartKeySchema,
  PitcoSwapPartKeySchema,
  WalkinSwapPartKeySchema
]);

export const PhysicalPartStateSchema = z.object({
  mountedState: z.enum(['original', 'removed', 'new_installed']),
  stagedNew: z.boolean(),
  mountingScrewsRemoved: z.array(z.string()),
  requiredMountingScrews: z.array(z.string())
});

export const SeasonSchema = z.enum(['spring', 'summer', 'fall', 'winter']);

export const TimeOfDaySchema = z.enum(['morning', 'midday', 'golden_hour', 'dusk_night']);

export const WeatherMoodSchema = z.enum([
  'clear',
  'overcast',
  'breezy',
  'heatwave',
  'chilly',
  'rain',
  'cold_snap',
  'snow',
  'dust_haze'
]);

export const UsDistrictIdSchema = z.enum([
  'desert_southwest',
  'humid_gulf_south',
  'southeast_piedmont',
  'cold_northeast_midwest',
  'high_altitude_rockies',
  'pacific_marine'
]);

export const CityDifficultyRatingSchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
  z.literal(5)
]);

export const CityDifficultyLabelSchema = z.enum([
  'Easy',
  'Moderate',
  'Challenging',
  'Hard',
  'Extreme'
]);

export const CitySeasonClimateSchema = z.object({
  avgF: z.number(),
  minF: z.number(),
  maxF: z.number(),
  humidityPct: z.number().min(0).max(100)
});

export const UsDistrictDefSchema = z.object({
  id: UsDistrictIdSchema,
  name: z.string().min(1),
  shortName: z.string().min(1),
  colorHex: z.string().min(4),
  accentHex: z.string().min(4),
  ieccZones: z.string().min(1),
  summary: z.string().min(1),
  zoomViewBox: z.tuple([z.number(), z.number(), z.number(), z.number()]),
  labelPos: z.tuple([z.number(), z.number()])
});

export const UsCityProfileSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  stateCode: z.string().min(2).max(2),
  districtId: UsDistrictIdSchema,
  ieccZone: z.string().min(1),
  elevationFt: z.number().min(0).max(15000),
  avgHumidityPct: z.number().min(0).max(100),
  payMultiplier: z.number().min(0.8).max(1.5),
  difficulty: CityDifficultyRatingSchema,
  difficultyLabel: CityDifficultyLabelSchema,
  difficultyReason: z.string().min(1),
  commonWeatherSummary: z.string().min(1),
  seasons: z.object({
    spring: CitySeasonClimateSchema,
    summer: CitySeasonClimateSchema,
    fall: CitySeasonClimateSchema,
    winter: CitySeasonClimateSchema
  }),
  weatherBySeason: z.object({
    spring: z.record(z.number().nonnegative()),
    summer: z.record(z.number().nonnegative()),
    fall: z.record(z.number().nonnegative()),
    winter: z.record(z.number().nonnegative())
  }),
  faultWeights: z.record(z.number().nonnegative()),
  dominantFaultLabels: z.array(z.string().min(1)).min(1),
  mapPin: z.tuple([z.number(), z.number()])
});

export const DailyWeatherRollSchema = z.object({
  inGameDay: z.number().int().min(1),
  cityId: z.string().min(1),
  season: SeasonSchema,
  weather: WeatherMoodSchema,
  ambientTempF: z.number(),
  humidityPct: z.number().min(0).max(100),
  surgePct: z.number().min(0).max(50),
  surgeLabel: z.string().optional()
});

export const EnvironmentSeedSourceSchema = z.enum([
  'tutorial_fixed',
  'career_calendar',
  'daily_date',
  'sandbox_rng'
]);

export const YardLayoutPresetSchema = z.enum([
  'open_patio',
  'side_yard_alley',
  'left_corner_alcove',
  'right_breezeway_shrubs'
]);

export const KitchenLayoutPresetSchema = z.enum([
  'wide_chain_cookline',
  'tight_diner_corner',
  'cluttered_prep_alcove'
]);

export const EnvironmentLayoutPresetSchema = z.union([
  YardLayoutPresetSchema,
  KitchenLayoutPresetSchema
]);

export const ClimateSeasonRangeSchema = z.object({
  minF: z.number(),
  maxF: z.number(),
  typicalHumidityPct: z.number().min(0).max(100),
  sunPeakElevationDeg: z.number().min(0).max(90),
  kitchenMinF: z.number(),
  kitchenMaxF: z.number()
});

export const ClimateRegionProfileSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  stateCode: z.string().min(1).optional(),
  seasons: z.object({
    spring: ClimateSeasonRangeSchema,
    summer: ClimateSeasonRangeSchema,
    fall: ClimateSeasonRangeSchema,
    winter: ClimateSeasonRangeSchema
  })
});

export const CareerCalendarStateSchema = z.object({
  year: z.number().int(),
  dayOfYear: z.number().int().min(1).max(366),
  inGameDay: z.number().int().min(1),
  month: z.number().int().min(1).max(12),
  dayOfMonth: z.number().int().min(1).max(31),
  season: SeasonSchema,
  dateLabel: z.string().min(1),
  regionId: z.string().min(1)
});

export const ScenarioEnvironmentConfigSchema = z.object({
  seed: z.string().min(1),
  seedSource: EnvironmentSeedSourceSchema,
  layoutPreset: EnvironmentLayoutPresetSchema,
  unitPlacementSlot: z.string().min(1),
  season: SeasonSchema,
  timeOfDay: TimeOfDaySchema,
  weather: WeatherMoodSchema,
  ambientTempF: z.number(),
  calendarDateLabel: z.string().optional(),
  cityId: z.string().optional(),
  districtId: UsDistrictIdSchema.optional(),
  cityName: z.string().optional(),
  elevationFt: z.number().optional(),
  humidityPct: z.number().min(0).max(100).optional(),
  weatherSurgePct: z.number().min(0).max(50).optional(),
  weatherSurgeLabel: z.string().optional()
});

export const SignOffGateItemSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  passed: z.boolean()
});

export const SignOffGateSchema = z.object({
  canSignOff: z.boolean(),
  items: z.array(SignOffGateItemSchema)
});

export const SiteTypeSchema = z.enum([
  'residential_pad',
  'commercial_rooftop',
  'restaurant_cookline',
  'walk_in_storage',
  'commercial_kitchen'
]);

export const PartClassSchema = z.enum([
  'panel',
  'screw',
  'capacitor_dual',
  'capacitor_start',
  'contactor_1p',
  'contactor_2p',
  'contactor_3p',
  'transformer',
  'compressor_1p',
  'compressor_3p',
  'motor_psc',
  'motor_ecm',
  'defrost_timer',
  'dtfd_klixon',
  'txv',
  'schrader_core',
  'filter_drier',
  'sight_glass',
  'thermopile',
  'thermocouple',
  'gas_valve_mv',
  'high_limit',
  'flame_sensor',
  'phase_monitor',
  'water_pump',
  'hot_gas_valve',
  'heating_element',
  'tilt_switch',
  'disconnect',
  'fuse_atc',
  'pressure_switch',
  'condenser_coil',
  'drain_switch',
  'pilot_burner'
]);

export const SchematicSymbolTypeSchema = z.enum([
  'NO_CONTACT',
  'NC_CONTACT',
  'COIL',
  'MOTOR',
  'CAPACITOR',
  'TRANSFORMER_PRI',
  'TRANSFORMER_SEC',
  'THERMOSTAT',
  'PRESSURE_SW',
  'HIGH_LIMIT',
  'HEATER',
  'THERMOPILE',
  'GAS_VALVE',
  'FUSE',
  'DISCONNECT',
  'DRAIN_SW'
]);

export const CameraPresetKeySchema = z.enum([
  'bag',
  'exterior',
  'disconnect',
  'electrical',
  'meter',
  'condenser',
  'compressor',
  'valves',
  'gauges',
  'evaporator',
  'controls',
  'top_fan',
  'rear',
  'vat',
  'control_bay',
  'gas_valve',
  'burners'
]);

export const ToolCategorySchema = z.enum([
  'bag',
  'meter',
  'manifold',
  'manometer',
  'driver',
  'wrench',
  'leak_detector',
  'recovery',
  'vacuum',
  'nitrogen',
  'thermal',
  'safety'
]);

export const ToolRaritySchema = z.enum(['common', 'uncommon', 'rare', 'epic', 'legendary']);

export const CareerRankSchema = z.enum([
  'Apprentice',
  'Journeyman',
  'Lead Tech',
  'Master Tech'
]);

export const JobGradeSchema = z.enum(['S', 'A', 'B', 'C']);

export const ToolStatsSchema = z.object({
  speed: z.number().min(0).max(100),
  precision: z.number().min(0).max(100),
  capability: z.number().min(0).max(100)
});

export const PartNodeSchema = z.object({
  id: z.string().min(1),
  displayName: z.string().optional(),
  partClass: PartClassSchema,
  gltfSocketName: z.string().min(1),
  blockedByPartIds: z.array(z.string()),
  requiredFasteners: z.array(
    z.object({
      socketName: z.string(),
      headType: z.enum(['hex_5_16', 'hex_1_4', 'phillips_2', 'flare_7_16', 'flare_11_32']),
      torqueInLb: z.number().nonnegative()
    })
  ),
  terminals: z.array(
    z.object({
      pinId: z.string(),
      socketName: z.string(),
      electricalNodeId: z.string(),
      safeVoltageLimitV: z.number().nonnegative()
    })
  ),
  servicePorts: z
    .array(
      z.object({
        portId: z.enum(['suction', 'liquid', 'manifold_tap']),
        socketName: z.string(),
        thread: z.enum(['SAE_1_4_RH', 'SAE_5_16_RH', 'A2L_CGA670_LH', 'NPT_1_8', 'MPT_1_4', 'NONE']),
        hasRemovableCore: z.boolean()
      })
    )
    .optional(),
  electricalModel: z.object({
    type: z.enum([
      'resistor',
      'capacitor',
      'inductor_coil',
      'motor_1p',
      'motor_3p',
      'switch',
      'transformer',
      'dc_source_mv',
      'flame_rectifier'
    ]),
    nominalParams: z.record(z.number())
  }),
  replaceable: z.boolean(),
  wholesaleCostUsd: z.number().nonnegative(),
  animationClips: z.array(
    z.object({
      id: z.string(),
      driver: z.enum(['gltf_skeletal', 'gltf_morph', 'procedural_tween', 'procedural_spin', 'shader_uniform']),
      clipName: z.string().optional(),
      durationMs: z.number().nonnegative(),
      triggerCondition: z.string(),
      audioSynthCue: z.string().optional(),
      hapticPatternMs: z.array(z.number()).optional(),
      maxBones: z.number().max(24).optional()
    })
  )
});

export const WireConnectionSchema = z.object({
  id: z.string().min(1),
  fromPartId: z.string().min(1),
  fromPinId: z.string().min(1),
  toPartId: z.string().min(1),
  toPinId: z.string().min(1),
  awg: z.union([z.literal(10), z.literal(12), z.literal(14), z.literal(16), z.literal(18)]),
  color: WireColorSchema,
  ferruleLabel: z.string().min(1),
  isFieldWiring: z.boolean(),
  strayCapacitancePf: z.number().nonnegative().optional(),
  ampClampSocket: z.string().optional(),
  verletControlPoints: z.array(z.tuple([z.number(), z.number(), z.number()])).min(2)
});

export const FaultSpecSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  applianceId: z.string().min(1),
  targetPartId: z.string().min(1),
  severity: z.enum(['beginner', 'intermediate', 'advanced']),
  category: z.enum(['electrical', 'refrigerant', 'airflow', 'combustion', 'mechanical', 'compliance']),
  parameterMutations: z.record(z.union([z.number(), z.boolean(), z.string()])),
  visualCueId: z.string(),
  symptoms: z.array(z.string()).min(1),
  rootCauseExplanation: z.string().min(1),
  recommendedRepairAction: z.string().min(1),
  requiredBaselineTools: z.array(ToolCategorySchema).min(1),
  linkedConceptIds: z.array(z.string()).min(1),
  compatibleSecondaryFaultIds: z.array(z.string())
});

export const QuizItemSchema = z.object({
  id: z.string().min(1),
  track: z.enum([
    'epa608_core',
    'epa608_type1',
    'epa608_type2',
    'epa608_type3',
    'a2l_r290',
    'electrical_ladder',
    'hot_side_mv'
  ]),
  conceptId: z.string().min(1),
  question: z.string().min(5),
  choices: z.tuple([z.string(), z.string(), z.string(), z.string()]),
  correctIndex: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
  explanation: z.string().min(5),
  authoritativeCitation: z.string().min(2)
});

export const ToolDefSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  brand: z.string().min(1),
  tier: z.enum(['baseline', 'mid', 'pro']),
  category: ToolCategorySchema,
  priceUsd: z.number().nonnegative(),
  loanerFeePerJobUsd: z.number().nonnegative().optional(),
  zeroLockoutBaselineId: z.string().min(1),
  speedMultiplier: z.number().positive(),
  summary: z.string().min(1),
  roiCalls: z.string().optional(),
  rarity: ToolRaritySchema.optional(),
  requiredRank: CareerRankSchema.optional(),
  stats: ToolStatsSchema.optional(),
  tradeBio: z.string().optional(),
  shopShowcase: z.boolean().optional(),
  capabilities: z.object({
    autoRanging: z.boolean().optional(),
    hasClampJaw: z.boolean().optional(),
    hasLoZ: z.boolean().optional(),
    hasWirelessHudSync: z.boolean().optional(),
    hasAutoShSc: z.boolean().optional(),
    has3PhaseRotation: z.boolean().optional(),
    hasThermalOverlay: z.boolean().optional(),
    a2lRated: z.boolean().optional(),
    a3Rated: z.boolean().optional(),
    maxBatteryMins: z.number().optional(),
    calibrationIntervalJobs: z.number().optional(),
    bagSlots: z.number().optional(),
    quickPockets: z.number().optional(),
    sensorLifeHours: z.number().optional()
  })
});

export const ApplianceDefSchema = z.object({
  id: z.string().min(1),
  displayName: z.string().min(1),
  oemModel: z.string().min(1),
  category: z.enum(['commercial_refrigeration', 'comfort_hvac', 'hot_side_kitchen']),
  releaseWave: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  glbAssetUrl: z.string(),
  ambientRangeF: z.tuple([z.number(), z.number()]),
  electricalSupply: z.object({
    phases: z.union([z.literal(0), z.literal(1), z.literal(3)]),
    nominalVac: z.number().nonnegative(),
    frequencyHz: z.union([z.literal(0), z.literal(60)]),
    mcaAmps: z.number().nonnegative(),
    mopBreakerAmps: z.number().nonnegative()
  }),
  refrigerantCircuit: z
    .object({
      refrigerant: RefrigerantIdSchema,
      safetyClass: SafetyClassSchema,
      factoryChargeLbs: z.number().positive(),
      epaCategory: z.enum(['comfort', 'commercial_refrig', 'ipr', 'small_appliance', 'exempt_res_lc']),
      meteringDevice: z.enum(['txv_ext', 'txv_int', 'cap_tube', 'fixed_orifice']),
      hasRdsMitigation: z.boolean(),
      targetSuperheatF: z.tuple([z.number(), z.number()]),
      targetSubcoolingF: z.tuple([z.number(), z.number()])
    })
    .optional(),
  parts: z.array(PartNodeSchema).min(1),
  wires: z.array(WireConnectionSchema).min(1),
  schematicRungs: z.array(
    z.object({
      rungNumber: z.number().int().positive(),
      voltageDomain: z.enum(['LINE_460V', 'LINE_240V', 'LINE_120V', 'CTRL_24V', 'DC_MV']),
      leftRailNodeId: z.string(),
      rightRailNodeId: z.string(),
      elements: z.array(
        z.object({
          partId: z.string(),
          symbolType: SchematicSymbolTypeSchema,
          inNodeId: z.string(),
          outNodeId: z.string(),
          crossRefRungs: z.array(z.number()).optional(),
          label: z.string()
        })
      )
    })
  )
});
