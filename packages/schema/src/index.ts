export * from './validators.js';

// Pure TypeScript domain contracts & runtime simulation protocol.
// ZERO DOM or Three.js imports allowed.

export type TradeCategory =
  | 'commercial_refrigeration'
  | 'comfort_hvac'
  | 'hot_side_kitchen';

export type ApplianceKind = 'carrier_24sca536' | 'pitco_sg14' | 'walkin_cooler';

export type ApplianceSchematicType = 'ac_240v_24v' | 'dc_millivolt' | 'ac_208v_pumpdown';

export interface AppliancePluginMeta {
  kind: ApplianceKind;
  applianceIds: readonly string[];
  displayName: string;
  schematicType: ApplianceSchematicType;
  allowedToolCategories: readonly ToolCategory[];
  supportsManifold: boolean;
  supportsRefrigerant: boolean;
  supportsOutdoorEnvironment: boolean;
  defaultWorkPreset: CameraPresetKey;
  cameraPresets: Partial<Record<CameraPresetKey, [number, number, number, number, number, number]>>;
}

export const PITCO_SG14_APPLIANCE_ID = 'pitco_sg14_gas_fryer';
export const WALKIN_COOLER_APPLIANCE_ID = 'walkin_cooler_med_temp';

export function getApplianceKind(applianceId: string): ApplianceKind {
  if (applianceId === PITCO_SG14_APPLIANCE_ID || applianceId.startsWith('pitco_')) {
    return 'pitco_sg14';
  }
  if (applianceId === WALKIN_COOLER_APPLIANCE_ID || applianceId.startsWith('walkin_')) {
    return 'walkin_cooler';
  }
  return 'carrier_24sca536';
}

export const WALKIN_TERMINAL_IDS = [
  'DISC_L1',
  'DISC_L2',
  'CON_L1',
  'CON_L2',
  'CON_T1',
  'CON_T2',
  'CON_COIL_A',
  'CON_COIL_B',
  'HPC_IN',
  'HPC_OUT',
  'LPC_IN',
  'LPC_OUT',
  'COMP_C',
  'COMP_S',
  'COMP_R',
  'START_CAP_1',
  'START_CAP_2',
  'CFAN_1',
  'CFAN_2',
  'TIMER_1',
  'TIMER_2',
  'TIMER_N',
  'TIMER_4',
  'TIMER_3',
  'TIMER_X',
  'TSTAT_1',
  'TSTAT_2',
  'SOL_1',
  'SOL_2',
  'EFAN_1',
  'EFAN_2',
  'GND'
] as const;

export type WalkinTerminalId = (typeof WALKIN_TERMINAL_IDS)[number];

/**
 * Single source of truth for commercial medium-temp walk-in cooler diagnostic targets.
 * Consumed by @hvac/sim-thermo, @hvac/sim-electrical, worker simEngine, and CoolerPocketCardModal.
 */
export const WALKIN_DIAGNOSTIC_THRESHOLDS = {
  boxTempRangeF: [34, 38] as readonly [number, number],
  evapTdTargetF: 10,
  superheatRangeF: [6, 10] as readonly [number, number],
  subcoolingRangeF: [8, 12] as readonly [number, number],
  drierDeltaTWarnF: 5.0,
  defrostIntervalMin: 360,
  defrostDurationMin: 25,
  lpcHpcPsig: {
    'R-404A': { cutOut: 24, cutIn: 52, hpcCutOut: 385, hpcReset: 280 },
    'R-448A': { cutOut: 22, cutIn: 48, hpcCutOut: 405, hpcReset: 295 },
    'R-449A': { cutOut: 22, cutIn: 48, hpcCutOut: 400, hpcReset: 290 },
    'R-134a': { cutOut: 14, cutIn: 34, hpcCutOut: 235, hpcReset: 170 }
  } as const
} as const;

export const PITCO_TERMINAL_IDS = [
  'TP',
  'TH_TP',
  'TH',
  'HL_1',
  'HL_2',
  'TSTAT_1',
  'TSTAT_2',
  'DRAIN_1',
  'DRAIN_2'
] as const;

export type PitcoTerminalId = (typeof PITCO_TERMINAL_IDS)[number];

export const PITCO_PART_IDS = [
  'GAS_VALVE',
  'THERMOPILE',
  'HI_LIMIT',
  'OPERATING_TSTAT',
  'PILOT_ORIFICE',
  'DRAIN_SWITCH'
] as const;

export type PitcoPartId = (typeof PITCO_PART_IDS)[number];

export type PitcoGasKnobState = 'OFF' | 'PILOT' | 'ON';

/**
 * Single source of truth for Pitco Solstice SG14 standing-pilot millivolt & thermal thresholds.
 * Consumed by @hvac/sim-electrical (pitcoCircuit), @hvac/sim-thermo (oilVatModel),
 * apps/web/src/worker/simEngine, and the Hot-Side Pocket Reference Card.
 */
export const PITCO_DIAGNOSTIC_THRESHOLDS = {
  thermopileOcMinMv: 550,
  thermopileOcMaxMv: 750,
  thermopileNominalMv: 720,
  thermopileLoadedHealthyMv: 325,
  pilotHoldMinMv: 150,
  mainValvePullInMinMv: 200,
  mainCoilOhm: 2.0,
  pilotCoilOhm: 10.4,
  healthySwitchDropMaxMv: 25,
  corrodedSwitchDropWarnMv: 50,
  ngManifoldInWc: 4.0,
  lpManifoldInWc: 10.0,
  burnerBtuHr: 110000,
  operatingDialMinF: 200,
  operatingDialMaxF: 400,
  oilSmokeStartF: 375,
  hiLimitTripF: 450,
  hiLimitResetBelowF: 405
} as const;

export type Season = 'spring' | 'summer' | 'fall' | 'winter';

export type TimeOfDay = 'morning' | 'midday' | 'golden_hour' | 'dusk_night';

export type WeatherMood =
  | 'clear'
  | 'overcast'
  | 'breezy'
  | 'heatwave'
  | 'chilly'
  | 'rain'
  | 'cold_snap'
  | 'snow'
  | 'dust_haze';

export type UsDistrictId =
  | 'desert_southwest'
  | 'humid_gulf_south'
  | 'southeast_piedmont'
  | 'cold_northeast_midwest'
  | 'high_altitude_rockies'
  | 'pacific_marine';

export type CityDifficultyRating = 1 | 2 | 3 | 4 | 5;

export type CityDifficultyLabel = 'Easy' | 'Moderate' | 'Challenging' | 'Hard' | 'Extreme';

export interface CitySeasonClimate {
  avgF: number;
  minF: number;
  maxF: number;
  humidityPct: number;
}

export type CityWeatherProbabilities = Partial<Record<WeatherMood, number>>;

export interface UsDistrictDef {
  id: UsDistrictId;
  name: string;
  shortName: string;
  colorHex: string;
  accentHex: string;
  ieccZones: string;
  summary: string;
  zoomViewBox: [number, number, number, number];
  labelPos: [number, number];
}

export interface UsCityProfile {
  id: string;
  name: string;
  stateCode: string;
  districtId: UsDistrictId;
  ieccZone: string;
  elevationFt: number;
  avgHumidityPct: number;
  payMultiplier: number;
  difficulty: CityDifficultyRating;
  difficultyLabel: CityDifficultyLabel;
  difficultyReason: string;
  commonWeatherSummary: string;
  seasons: Record<Season, CitySeasonClimate>;
  weatherBySeason: Record<Season, CityWeatherProbabilities>;
  faultWeights: Record<string, number>;
  dominantFaultLabels: string[];
  mapPin: [number, number];
}

export interface DailyWeatherRoll {
  inGameDay: number;
  cityId: string;
  season: Season;
  weather: WeatherMood;
  ambientTempF: number;
  humidityPct: number;
  surgePct: number;
  surgeLabel?: string;
}

export interface RelocationCheckResult {
  allowed: boolean;
  isCurrentCity: boolean;
  requiredRank?: CareerRank;
  reason: string;
}

export type EnvironmentSeedSource =
  | 'tutorial_fixed'
  | 'career_calendar'
  | 'daily_date'
  | 'sandbox_rng';

export type YardLayoutPreset =
  | 'open_patio'
  | 'side_yard_alley'
  | 'left_corner_alcove'
  | 'right_breezeway_shrubs';

export type KitchenLayoutPreset =
  | 'wide_chain_cookline'
  | 'tight_diner_corner'
  | 'cluttered_prep_alcove';

export type EnvironmentLayoutPreset = YardLayoutPreset | KitchenLayoutPreset;

export type PropertyLotKind = 'residential' | 'commercial';

export type DrivewaySide = 'left' | 'right';

export type PathStyle = 'straight' | 'l_turn';

export interface ClimateSeasonRange {
  minF: number;
  maxF: number;
  typicalHumidityPct: number;
  sunPeakElevationDeg: number;
  kitchenMinF: number;
  kitchenMaxF: number;
}

export interface ClimateRegionProfile {
  id: string;
  label: string;
  stateCode?: string;
  seasons: Record<Season, ClimateSeasonRange>;
}

export interface CareerCalendarState {
  year: number;
  dayOfYear: number;
  inGameDay: number;
  month: number;
  dayOfMonth: number;
  season: Season;
  dateLabel: string;
  regionId: string;
}

export type WalkinCondenserPlacement = 'rooftop' | 'top_mount';
export type WalkinCondenserPlacementPref = 'seed_auto' | WalkinCondenserPlacement;
export type WalkinLadderType = 'fixed_roof_ladder' | 'van_extension_ladder';
export type WalkinLadderTypePref = 'seed_auto' | WalkinLadderType;
export type WalkinLadderState = 'on_van' | 'carrying' | 'deployed' | 'fixed';

export interface ScenarioEnvironmentConfig {
  seed: string;
  seedSource: EnvironmentSeedSource;
  layoutPreset: EnvironmentLayoutPreset;
  unitPlacementSlot: string;
  season: Season;
  timeOfDay: TimeOfDay;
  weather: WeatherMood;
  ambientTempF: number;
  calendarDateLabel?: string;
  cityId?: string;
  districtId?: UsDistrictId;
  cityName?: string;
  elevationFt?: number;
  humidityPct?: number;
  weatherSurgePct?: number;
  weatherSurgeLabel?: string;
  lotKind?: PropertyLotKind;
  propertySeed?: string;
  accessCode?: string;
  condenserPlacement?: WalkinCondenserPlacementPref;
  ladderType?: WalkinLadderTypePref;
}

export type RefrigerantId =
  | 'R-410A'
  | 'R-454B'
  | 'R-32'
  | 'R-404A'
  | 'R-448A'
  | 'R-449A'
  | 'R-134a'
  | 'R-290'
  | 'NONE';

export type SafetyClass = 'A1' | 'A2L' | 'A3' | 'NONE';

export type ThreadSpec =
  | 'SAE_1_4_RH'
  | 'SAE_5_16_RH'
  | 'A2L_CGA670_LH'
  | 'NPT_1_8'
  | 'MPT_1_4'
  | 'NONE';

export type WireColor =
  | 'BK'
  | 'RD'
  | 'BL'
  | 'WH'
  | 'GN'
  | 'YL'
  | 'OR'
  | 'BR'
  | 'PR'
  | 'GY';

export type PartClass =
  | 'panel'
  | 'screw'
  | 'capacitor_dual'
  | 'capacitor_start'
  | 'contactor_1p'
  | 'contactor_2p'
  | 'contactor_3p'
  | 'transformer'
  | 'compressor_1p'
  | 'compressor_3p'
  | 'motor_psc'
  | 'motor_ecm'
  | 'defrost_timer'
  | 'dtfd_klixon'
  | 'txv'
  | 'schrader_core'
  | 'filter_drier'
  | 'sight_glass'
  | 'thermopile'
  | 'thermocouple'
  | 'gas_valve_mv'
  | 'high_limit'
  | 'flame_sensor'
  | 'phase_monitor'
  | 'water_pump'
  | 'hot_gas_valve'
  | 'heating_element'
  | 'tilt_switch'
  | 'disconnect'
  | 'fuse_atc'
  | 'pressure_switch'
  | 'condenser_coil'
  | 'drain_switch'
  | 'pilot_burner';

export interface AnimationClipSpec {
  id: string;
  driver: 'gltf_skeletal' | 'gltf_morph' | 'procedural_tween' | 'procedural_spin' | 'shader_uniform';
  clipName?: string;
  durationMs: number;
  triggerCondition: string;
  audioSynthCue?: string;
  hapticPatternMs?: number[];
  maxBones?: number;
}

export interface PartFastenerRef {
  socketName: string;
  headType: 'hex_5_16' | 'hex_1_4' | 'phillips_2' | 'flare_7_16' | 'flare_11_32';
  torqueInLb: number;
}

export interface PartTerminalRef {
  pinId: string;
  socketName: string;
  electricalNodeId: string;
  safeVoltageLimitV: number;
}

export interface PartServicePortRef {
  portId: 'suction' | 'liquid' | 'manifold_tap';
  socketName: string;
  thread: ThreadSpec;
  hasRemovableCore: boolean;
}

export interface PartNode {
  id: string;
  displayName?: string;
  partClass: PartClass;
  gltfSocketName: string;
  blockedByPartIds: string[];
  requiredFasteners: PartFastenerRef[];
  terminals: PartTerminalRef[];
  servicePorts?: PartServicePortRef[];
  electricalModel: {
    type:
      | 'resistor'
      | 'capacitor'
      | 'inductor_coil'
      | 'motor_1p'
      | 'motor_3p'
      | 'switch'
      | 'transformer'
      | 'dc_source_mv'
      | 'flame_rectifier';
    nominalParams: Record<string, number>;
  };
  replaceable: boolean;
  wholesaleCostUsd: number;
  animationClips: AnimationClipSpec[];
}

export interface WireConnection {
  id: string;
  fromPartId: string;
  fromPinId: string;
  toPartId: string;
  toPinId: string;
  awg: 10 | 12 | 14 | 16 | 18;
  color: WireColor;
  ferruleLabel: string;
  isFieldWiring: boolean;
  strayCapacitancePf?: number;
  ampClampSocket?: string;
  verletControlPoints: Array<[number, number, number]>;
}

export type SchematicSymbolType =
  | 'NO_CONTACT'
  | 'NC_CONTACT'
  | 'COIL'
  | 'MOTOR'
  | 'CAPACITOR'
  | 'TRANSFORMER_PRI'
  | 'TRANSFORMER_SEC'
  | 'THERMOSTAT'
  | 'PRESSURE_SW'
  | 'HIGH_LIMIT'
  | 'HEATER'
  | 'THERMOPILE'
  | 'GAS_VALVE'
  | 'FUSE'
  | 'DISCONNECT'
  | 'DRAIN_SW';

export interface SchematicRungElement {
  partId: string;
  symbolType: SchematicSymbolType;
  inNodeId: string;
  outNodeId: string;
  crossRefRungs?: number[];
  label: string;
}

export interface SchematicRung {
  rungNumber: number;
  voltageDomain: 'LINE_460V' | 'LINE_240V' | 'LINE_120V' | 'CTRL_24V' | 'DC_MV';
  leftRailNodeId: string;
  rightRailNodeId: string;
  elements: SchematicRungElement[];
}

export type CameraPresetKey =
  | 'bag'
  | 'van'
  | 'exterior'
  | 'disconnect'
  | 'electrical'
  | 'meter'
  | 'condenser'
  | 'compressor'
  | 'valves'
  | 'gauges'
  | 'evaporator'
  | 'controls'
  | 'top_fan'
  | 'rear'
  | 'vat'
  | 'control_bay'
  | 'gas_valve'
  | 'burners';

export interface ApplianceDef {
  id: string;
  displayName: string;
  oemModel: string;
  category: TradeCategory;
  releaseWave: 1 | 2 | 3;
  glbAssetUrl: string;
  ambientRangeF: [number, number];
  nameplate?: {
    volts: string;
    phase: string;
    hz: number;
    rlaAmps: number;
    lraAmps: number;
    fanFlaAmps: number;
    mcaAmps: number;
    mopBreakerAmps: number;
    factoryChargeOz: number;
    designPressureHighPsi: number;
    designPressureLowPsi: number;
    serialNumber: string;
  };
  electricalSupply: {
    phases: 0 | 1 | 3;
    nominalVac: number;
    frequencyHz: 0 | 60;
    mcaAmps: number;
    mopBreakerAmps: number;
  };
  refrigerantCircuit?: {
    refrigerant: RefrigerantId;
    safetyClass: SafetyClass;
    factoryChargeLbs: number;
    epaCategory: 'comfort' | 'commercial_refrig' | 'ipr' | 'small_appliance' | 'exempt_res_lc';
    meteringDevice: 'txv_ext' | 'txv_int' | 'cap_tube' | 'fixed_orifice';
    hasRdsMitigation: boolean;
    targetSuperheatF: [number, number];
    targetSubcoolingF: [number, number];
  };
  parts: PartNode[];
  wires: WireConnection[];
  schematicRungs: SchematicRung[];
  cameraPresets: Partial<Record<CameraPresetKey, [number, number, number, number, number, number]>>;
}

export type ToolCategory =
  | 'bag'
  | 'meter'
  | 'manifold'
  | 'manometer'
  | 'driver'
  | 'wrench'
  | 'leak_detector'
  | 'recovery'
  | 'vacuum'
  | 'nitrogen'
  | 'thermal'
  | 'safety';

export type ToolRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

export type JobGrade = 'S' | 'A' | 'B' | 'C';

export const JOB_GRADE_MULTIPLIERS: Record<JobGrade, number> = {
  S: 1.25,
  A: 1.1,
  B: 1.0,
  C: 0.85
} as const;

export interface ToolStats {
  speed: number;
  precision: number;
  capability: number;
}

export interface ToolDef {
  id: string;
  name: string;
  brand: string;
  tier: 'baseline' | 'mid' | 'pro';
  category: ToolCategory;
  priceUsd: number;
  loanerFeePerJobUsd?: number;
  zeroLockoutBaselineId: string;
  speedMultiplier: number;
  summary: string;
  roiCalls?: string;
  rarity?: ToolRarity;
  requiredRank?: CareerRank;
  stats?: ToolStats;
  tradeBio?: string;
  shopShowcase?: boolean;
  capabilities: {
    autoRanging?: boolean;
    hasClampJaw?: boolean;
    hasLoZ?: boolean;
    hasWirelessHudSync?: boolean;
    hasAutoShSc?: boolean;
    has3PhaseRotation?: boolean;
    hasThermalOverlay?: boolean;
    a2lRated?: boolean;
    a3Rated?: boolean;
    maxBatteryMins?: number;
    calibrationIntervalJobs?: number;
    bagSlots?: number;
    quickPockets?: number;
    sensorLifeHours?: number;
  };
}

export interface ToolBagSlot {
  slotId: string;
  gltfSocketName: string;
  acceptedToolTypes: ToolCategory[];
  equippedToolId: string | null;
  isQuickPocket: boolean;
  currentWorldState: 'in_bag' | 'in_hand' | 'placed_on_mat' | 'left_in_unit';
}

export interface FaultSpec {
  id: string;
  title: string;
  applianceId: string;
  targetPartId: string;
  severity: 'beginner' | 'intermediate' | 'advanced';
  category: 'electrical' | 'refrigerant' | 'airflow' | 'combustion' | 'mechanical' | 'compliance';
  parameterMutations: Record<string, number | boolean | string>;
  visualCueId: string;
  symptoms: string[];
  rootCauseExplanation: string;
  recommendedRepairAction: string;
  requiredBaselineTools: ToolCategory[];
  linkedConceptIds: string[];
  compatibleSecondaryFaultIds: string[];
}

export interface OnboardingStepDef {
  id: string;
  instruction: string;
  checkKey: string;
  hint?: string;
  why?: string;
  actionHint?: string;
}

export interface JobTicket {
  ticketId: string;
  title: string;
  careerTier: 1 | 2 | 3 | 4;
  customerName: string;
  address?: string;
  siteType:
    | 'residential_pad'
    | 'commercial_rooftop'
    | 'restaurant_cookline'
    | 'walk_in_storage'
    | 'commercial_kitchen';
  ambientTempF: number;
  elevationFt: number;
  applianceId: string;
  refrigerantOverride?: RefrigerantId;
  activeFaultIds: string[];
  customerComplaint: string;
  basePayoutUsd: number;
  isOnboarding?: boolean;
  isMistakeLab?: boolean;
  linkedConceptIds?: string[];
  onboardingSteps?: OnboardingStepDef[];
  isDailyChallenge?: boolean;
  dailySeedDate?: string;
  epaLeakLogRequired: boolean;
  priorRefrigerantHistory?: {
    method: 'annualizing' | 'rolling_average';
    lastAddedDaysAgo: number;
    lbsAddedPast365Days: number;
  };
  isCallbackOfTicketId?: string;
  callbackReason?: string;
  examConstraints?: {
    timeLimitSec: number;
    disableHints: boolean;
    disableXray: boolean;
    disableCheatSheet: boolean;
  };
  initialSeededAlert?: string;
  environment?: ScenarioEnvironmentConfig;
  requiredSpecialtyToolId?: string;
  requiredSpecialtyToolName?: string;
  requiredRankTag?: CareerRank;
  diagnosticTripFeeUsd?: number;
  diagnosticTripXp?: number;
  remainingRepairPayoutUsd?: number;
  isFollowUpReturn?: boolean;
  followUpId?: string;
  estimatedXp?: number;
  cityId?: string;
  districtId?: UsDistrictId;
  humidityPct?: number;
  regionalPayMultiplier?: number;
  weatherSurgePct?: number;
  weatherSurgeLabel?: string;
}

export interface DailyDispatchCall {
  id: string;
  inGameDay: number;
  dateLabel: string;
  ticket: JobTicket;
  difficultyTag: CareerRank;
  estimatedXp: number;
  specialtyToolId?: string;
  specialtyToolName?: string;
  status: 'available' | 'completed' | 'follow_up_scheduled';
  cityId?: string;
  weather?: WeatherMood;
  weatherSurgePct?: number;
  weatherSurgeLabel?: string;
  regionalPayMultiplier?: number;
}

export interface FollowUpTicketRecord {
  id: string;
  sourceTicketId: string;
  customerName: string;
  title: string;
  applianceId: string;
  scheduledOnDay: number;
  scheduledDateLabel: string;
  diagnosisSummary: string;
  requiredSpecialtyToolId: string;
  requiredSpecialtyToolName: string;
  tripFeePaidUsd: number;
  remainingPayoutUsd: number;
  bonusXp: number;
  ticket: JobTicket;
}

export interface FsrsCardState {
  difficulty: number; // 1..10
  stabilityDays: number;
  lastReviewedIso: string;
  reps: number;
  lapses: number;
}

export type QuizTrack =
  | 'epa608_core'
  | 'epa608_type1'
  | 'epa608_type2'
  | 'epa608_type3'
  | 'a2l_r290'
  | 'electrical_ladder'
  | 'hot_side_mv';

export interface QuizItem {
  id: string;
  track: QuizTrack;
  conceptId: string;
  question: string;
  choices: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
  authoritativeCitation: string;
  fsrsState?: FsrsCardState;
}

// =========================================================================
// Runtime Simulation Protocol Types
// =========================================================================

export type MeterMode =
  | 'OFF'
  | 'VAC_AUTO'
  | 'VAC_600'
  | 'VAC_200'
  | 'VAC_LOZ'
  | 'VDC_2000MV'
  | 'VDC_20V'
  | 'OHMS_AUTO'
  | 'OHMS_200'
  | 'OHMS_20K'
  | 'CONT'
  | 'CAP_UF'
  | 'AMPS_CLAMP';

export interface MeterReading {
  mode: MeterMode;
  value: number | null;
  unit: 'V' | 'mV' | 'Ω' | 'kΩ' | 'MΩ' | 'µF' | 'A' | '';
  displayText: string;
  isOverLimit: boolean;
  isGhostVoltageWarning: boolean;
  continuityBeep: boolean;
  fuseBlown: boolean;
  redNode: string | null;
  blackNode: string | null;
  clampedWireId: string | null;
  phaseShiftDeg?: number;
  note?: string;
}

export interface BlackBoxEvent {
  id: string;
  kind:
    | 'meter_fuse_blown'
    | 'arc_flash_240v'
    | 'cap_screwdriver_short'
    | 'illegal_venting'
    | 'a2l_ignition_hazard'
    | 'uninsulated_short';
  title: string;
  timestampMs: number;
  chainSteps: string[];
  citation: string;
  penaltyUsd: number;
}

export const CARRIER_SWAP_PART_KEYS_LIST = [
  'fuse_3a',
  'cap_dual',
  'contactor',
  'fan_motor'
] as const;

export type CarrierSwapPartKey = (typeof CARRIER_SWAP_PART_KEYS_LIST)[number];

export const PITCO_SWAP_PART_KEYS = [
  'thermopile',
  'hi_limit',
  'operating_tstat',
  'gas_valve',
  'drain_switch'
] as const;

export type PitcoSwapPartKey = (typeof PITCO_SWAP_PART_KEYS)[number];

export const WALKIN_SWAP_PART_KEYS = [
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
] as const;

export type WalkinSwapPartKey = (typeof WALKIN_SWAP_PART_KEYS)[number];

export type SwappablePartKey = CarrierSwapPartKey | PitcoSwapPartKey | WalkinSwapPartKey;

export interface PhysicalPartState {
  mountedState: 'original' | 'removed' | 'new_installed';
  stagedNew: boolean;
  mountingScrewsRemoved: string[];
  requiredMountingScrews: string[];
}

export interface SafetyStrikeEvent {
  id: string;
  strikeNumber: 1 | 2 | 3;
  cause: 'live_240v_contact' | 'charged_capacitor_contact';
  title: string;
  detail: string;
  timestampMs: number;
}

export interface WorkmanshipManifest {
  ticketId: string;
  applianceId: string;
  fastenersInstalled: number;
  fastenersRequired: number;
  panelsReinstalled: boolean;
  lotoStillInstalled?: boolean;
  disconnectClosed?: boolean;
  disconnectDoorClosed?: boolean;
  toolsLeftInUnit: string[];
  jumpersLeftInUnit: string[];
  maxSpadeResistanceOhm: number;
  capacitorDischargedBeforeTest: boolean;
  liveDeadLiveCompleted: boolean;
  vacuumMicronsFinal: number;
  vacuumDecayPassed: boolean;
  epaLeakLogSubmitted: boolean;
  epaLeakLogRequired: boolean;
  condenserCleaned: boolean;
  leakRepaired: boolean;
  activeFaultIdsRemaining: string[];
  wastedParts: string[];
  safetyViolations: string[];
  elapsedSec: number;
  refrigerantAddedLbs: number;
  nitrogenPurgedOnRepair: boolean;
  usedLoanerRecovery: boolean;
  chargeMethodViolation: boolean;
  uninstalledParts?: string[];
  componentScrewsMissing?: number;
  miswiredCount?: number;
  detachedWireCount?: number;
  beforePhotoTaken?: boolean;
  nfpa54SoapChecked?: boolean;
  nfpa54SoapRequired?: boolean;
  lotoUsedProperly?: boolean;
}

export interface WastedPartLineItem {
  partSku: string;
  label: string;
  costUsd: number;
}

export interface SafetyCraftCheckItem {
  label: string;
  passed: boolean;
  deltaPoints: number;
}

export interface DelayedCallbackRecord {
  id: string;
  sourceTicketId: string;
  applianceId: string;
  dueInGameDay: number;
  reason: string;
  category: 'workmanship' | 'epa_audit' | 'refrigerant' | 'electrical';
  penaltyEstimateUsd: number;
  resolved: boolean;
}

export interface EpaLeakLogRecord {
  id: string;
  dateIso: string;
  ticketId: string;
  applianceId: string;
  refrigerant: RefrigerantId;
  fullChargeLbs: number;
  addedLbs: number;
  method: 'annualizing' | 'rolling_average';
  annualLeakRatePct: number;
  triggerThresholdPct: number;
  exceedsTrigger: boolean;
  requiresHawkReport: boolean;
  repairDeadlineDays: number | null;
  verifiedByPlayer: boolean;
}

export type CareerRank =
  | 'Apprentice'
  | 'Journeyman'
  | 'Lead Tech'
  | 'Master Tech';

export const CAREER_RANK_THRESHOLDS: ReadonlyArray<{ rank: CareerRank; minXp: number }> = [
  { rank: 'Apprentice', minXp: 0 },
  { rank: 'Journeyman', minXp: 600 },
  { rank: 'Lead Tech', minXp: 1800 },
  { rank: 'Master Tech', minXp: 3800 }
] as const;

export interface VanPartStock {
  partSku: string;
  name: string;
  costUsd: number;
  quantity: number;
}

export interface CareerProfile {
  techName: string;
  masterSeed?: string;
  level: number;
  xp: number;
  rank: CareerRank;
  cashUsd: number;
  trustScore: number; // 0..100
  inGameDay: number;
  calendar?: CareerCalendarState;
  selectedCityId?: string;
  startingCityId?: string;
  activeWeather?: DailyWeatherRoll;
  completedTicketIds: string[];
  onboardingComplete: boolean;
  ownedToolIds: string[];
  equippedToolIds: string[];
  equippedToolsByCategory: Partial<Record<ToolCategory, string>>;
  toolBatteryPct: Record<string, number>;
  toolJobsSinceCal: Record<string, number>;
  vanStock: VanPartStock[];
  pendingCallbacks: DelayedCallbackRecord[];
  activeDayCalls: DailyDispatchCall[];
  followUpTickets: FollowUpTicketRecord[];
  epaLeakLogs: EpaLeakLogRecord[];
  fsrsCards: Record<string, FsrsCardState>;
  dailyCompletedDates: string[];
}

export interface WireRuntimeState {
  id: string;
  status: 'seated' | 'partial' | 'detached';
  partialResistanceOhm: number;
  currentAmpsRms: number;
  energized: boolean;
  voltageToGndRms: number;
  fromNodeId?: string | null;
  toNodeId?: string | null;
  landedNodeId?: string | null;
  defaultNodeId?: string;
  domain?: 'high_voltage' | 'control_24v' | 'millivolt_dc';
}

export interface ThermalSurfaceTemps {
  contactorL1F: number;
  contactorT1F: number;
  capacitorCanF: number;
  compressorShellF: number;
  condenserTopF: number;
  drierInF: number;
  drierOutF: number;
  suctionValveF: number;
  liquidValveF: number;
  fanMotorF: number;
}

export interface ThermoSnapshot {
  refrigerant: RefrigerantId;
  ambientTempF: number;
  elevationFt: number;
  pAtmPsia: number;
  chargeOz: number;
  factoryChargeOz: number;
  suctionPsig: number;
  liquidPsig: number;
  suctionInHgVac: number;
  evapSatDewF: number;
  condSatBubbleF: number;
  suctionLineTempF: number;
  liquidLineTempF: number;
  drierInTempF: number;
  drierOutTempF: number;
  drierDeltaTF: number;
  superheatF: number;
  subcoolingF: number;
  compressionRatio: number;
  massFlowLbMin: number;
  compressorLoadFactor: number;
  frostThicknessMm: number;
  condenserBlockagePct: number;
  hpsTripped: boolean;
  lpsTripped: boolean;
  nonCondensablePsi: number;
  oilLeakCue: boolean;
  surfaceTemps: ThermalSurfaceTemps;
  manifoldConnected: {
    suction: boolean;
    liquid: boolean;
    purged: boolean;
    lhAdapterInstalled: boolean;
    recoveryRunning: boolean;
    vacuumRunning: boolean;
    vacuumMicrons: number;
    vacuumDecayActive: boolean;
    vacuumDecayStartMicrons: number;
    vacuumDecayElapsedSec: number;
    vacuumDecayPassed: boolean;
  };
  chargeWarning: string | null;
}

export interface ElectricalSnapshot {
  disconnectClosed: boolean;
  lotoInstalled: boolean;
  thermostatCallY: boolean;
  hpsClosed: boolean;
  lpsClosed: boolean;
  fuseIntact: boolean;
  contactorClosed: boolean;
  contactorChattering: boolean;
  contactorResistanceOhm: number;
  contactorDropVac: number;
  contactorArcFlash: boolean;
  coilVoltsVac: number;
  loadVoltsT1T2: number;
  capHermUf: number;
  capFanUf: number;
  capHermVolts: number;
  capStoredVolts: number;
  capDischargeLegs: {
    hermDischarged: boolean;
    fanDischarged: boolean;
  };
  verifiedPowerOff0v: boolean;
  capBulgeFactor: number;
  capSmokeActive: boolean;
  compPhaseShiftDeg: number;
  compCurrentAmps: number;
  compInrushAmps?: number;
  compRunning: boolean;
  compLockedRotor: boolean;
  compOverloadTripped: boolean;
  compGrounded: boolean;
  fanCurrentAmps: number;
  fanInrushAmps?: number;
  fanRunning: boolean;
  fanRpm: number;
  fanWobble: boolean;
  transformerSecVac: number;
  ghostNodeVac10M: number;
  ghostNodeVacLoZ: number;
  nodeVoltagesToGnd: Record<string, number>;
  wires: Record<string, WireRuntimeState>;
  meterReading: MeterReading;
  liveDeadLive: {
    testedKnownLiveBefore: boolean;
    testedTargetDead: boolean;
    testedKnownLiveAfter: boolean;
    verified: boolean;
  };
  activeJumpers: Array<{ nodeA: string; nodeB: string }>;
  meterFuseBlown: boolean;
}

export interface SignOffGateItem {
  id: string;
  label: string;
  passed: boolean;
}

export interface SignOffGate {
  canSignOff: boolean;
  items: SignOffGateItem[];
}

export interface WorkspaceSnapshot {
  bagPlaced: boolean;
  bagOpen: boolean;
  activeToolId: string | null;
  quickPocketToolIds: string[];
  elecPanelRemoved: boolean;
  topGrilleRemoved: boolean;
  fusiteCoverRemoved: boolean;
  disconnectDoorOpen: boolean;
  elecScrewsRemoved: string[];
  topScrewsRemoved: string[];
  trayScrewCount: number;
  leftInUnitToolIds: string[];
  soapAppliedOnPort: boolean;
  soapBubblesVisible: boolean;
  condenserCleaned: boolean;
  coreReplaced: boolean;
  drierReplaced: boolean;
  capReplaced: boolean;
  contactorReplaced: boolean;
  fuseReplaced: boolean;
  hpsReset: boolean;
  tightenedSpades: boolean;
  installedPartIds: string[];
  heldWireId: string | null;
  heldWireEnd: 'from' | 'to' | null;
  physicalParts: Record<SwappablePartKey, PhysicalPartState>;
  miswiredWireIds: string[];
  requireManualDoorOpen: boolean;
  diagnosisInspected?: boolean;
  thermalInspected?: boolean;
}

export interface FryerSurfaceTemps {
  vatOilF: number;
  flueStackF: number;
  heatTubesF: number;
  gasValveBodyF: number;
  pilotAssemblyF: number;
  hiLimitBulbF: number;
}

export interface FryerSnapshot {
  gasSupplyOpen: boolean;
  gasKnob: PitcoGasKnobState;
  pilotHeldSec: number;
  pilotLit: boolean;
  pilotFlameQuality: 'crisp_blue' | 'lazy_yellow' | 'off';
  mainBurnersFiring: boolean;
  manifoldPressureInWc: number;
  operatingDialTempF: number;
  oilTempF: number;
  vatOilSmokeLevel: number;
  oilBoilingActivity: number;
  hiLimitTripped: boolean;
  hiLimitClosed: boolean;
  tstatClosed: boolean;
  drainValveClosed: boolean;
  drainSwitchClosed: boolean;
  doorOpen: boolean;
  thermopileOpenCircuitMv: number;
  thermopileLoadedMv: number;
  gasValveCoilMv: number;
  hiLimitDropMv: number;
  tstatDropMv: number;
  drainSwitchDropMv: number;
  loopCurrentMa: number;
  gasLeakSoapBubbles: boolean;
  gasFittingsDisturbed: boolean;
  gasLeakSoapChecked: boolean;
  manometerChecked?: boolean;
  measuredManifoldWc?: number;
  surfaceTemps: FryerSurfaceTemps;
}

export type WalkinPanelId = 'evap_guard' | 'evap_elec' | 'cond_hood' | 'cond_elec' | 'timer_cover';

export interface WalkinSurfaceTemps {
  evapCoilF: number;
  condCoilF: number;
  compShellF: number;
  drierInF: number;
  drierOutF: number;
  suctionLineF: number;
  liquidLineF: number;
  solenoidCoilF: number;
  contactorF: number;
}

export interface WalkinSnapshot {
  boxTempF: number;
  coilTempF: number;
  evapTdF: number;
  evapFrostPct: number;
  condCoilDirtyPct: number;
  roomStatSetpointF: number;
  roomStatCalling: boolean;
  defrostActive: boolean;
  defrostClockMin: number;
  defrostMotorRunning: boolean;
  solenoidEnergized: boolean;
  solenoidOpen: boolean;
  pumpDownState: 'cooling' | 'pumping_down' | 'pumped_down' | 'defrost' | 'hpc_lockout' | 'off';
  lpcClosed: boolean;
  hpcClosed: boolean;
  lpcCutInPsig: number;
  lpcCutOutPsig: number;
  hpcCutOutPsig: number;
  sightGlassState: 'clear' | 'occasional_bubbles' | 'flashing';
  txvSuperheatOffsetF: number;
  evapFanRunning: boolean;
  condFanRunning: boolean;
  compressorRunning: boolean;
  compressorOverloadTripped: boolean;
  doorOpen: boolean;
  evapGuardRemoved: boolean;
  evapElecOpen: boolean;
  condHoodRemoved: boolean;
  condElecOpen: boolean;
  timerCoverOpen: boolean;
  brandName: string;
  unitIdTag: string;
  condenserPlacement: WalkinCondenserPlacement;
  ladderType: WalkinLadderType;
  ladderState: WalkinLadderState;
  roofReached: boolean;
  targetBrandName: string;
  targetUnitIdTag: string;
  tagWeathered: boolean;
  decoyWarningMsg?: string | null;
  surfaceTemps: WalkinSurfaceTemps;
}

export interface SimSnapshot {
  mode: 'career' | 'sandbox';
  ticket: JobTicket;
  applianceId: string;
  refrigerant: RefrigerantId;
  elapsedSimSec: number;
  timeLapse: 1 | 4;
  activeFaultIds: string[];
  electrical: ElectricalSnapshot;
  thermo: ThermoSnapshot;
  fryer?: FryerSnapshot;
  walkin?: WalkinSnapshot;
  workspace: WorkspaceSnapshot;
  pendingBlackBox: BlackBoxEvent | null;
  safetyStrikes: number;
  lastSafetyStrike: SafetyStrikeEvent | null;
  safetyGameOver: boolean;
  statusMessages: string[];
  completedOnboardingSteps: string[];
  toolCallCounts: Record<string, number>;
  wastedParts: string[];
  safetyViolations: string[];
  environment?: ScenarioEnvironmentConfig;
  signOffGate: SignOffGate;
}

export type SandboxEnvironmentPatch = Partial<
  Pick<
    ScenarioEnvironmentConfig,
    | 'seed'
    | 'season'
    | 'timeOfDay'
    | 'weather'
    | 'layoutPreset'
    | 'ambientTempF'
    | 'calendarDateLabel'
    | 'unitPlacementSlot'
    | 'cityId'
    | 'districtId'
    | 'cityName'
    | 'elevationFt'
    | 'humidityPct'
    | 'lotKind'
    | 'propertySeed'
    | 'accessCode'
    | 'condenserPlacement'
    | 'ladderType'
  >
> & {
  applySeedFault?: boolean;
};

export type SimCommand =
  | { type: 'LOAD_TICKET'; ticket: JobTicket; mode: 'career' | 'sandbox'; refrigerantOverride?: RefrigerantId; ownedToolIds?: string[]; equippedByCat?: Partial<Record<ToolCategory, string>>; calendar?: CareerCalendarState }
  | { type: 'SET_TIME_LAPSE'; scale: 1 | 4 }
  | { type: 'SET_AMBIENT'; ambientTempF: number }
  | { type: 'SET_ENVIRONMENT'; environment: ScenarioEnvironmentConfig }
  | { type: 'SET_SANDBOX_ENVIRONMENT'; patch: SandboxEnvironmentPatch }
  | { type: 'SET_ELEVATION'; elevationFt: number }
  | { type: 'SET_REFRIGERANT'; refrigerant: RefrigerantId }
  | { type: 'TOGGLE_FAULT'; faultId: string; enabled: boolean }
  | { type: 'PLACE_BAG' }
  | { type: 'TOGGLE_BAG_OPEN'; open?: boolean }
  | { type: 'EQUIP_TOOL'; toolId: string | null }
  | { type: 'STOW_TOOL' }
  | { type: 'QUICK_POCKET_SWAP' }
  | { type: 'REMOVE_SCREW'; screwId: string }
  | { type: 'INSTALL_SCREW'; screwId: string }
  | { type: 'TOGGLE_PANEL'; panel: 'elec' | 'top' | 'fusite' | 'disconnect_door'; removed: boolean }
  | { type: 'TOGGLE_DISCONNECT'; closed: boolean }
  | { type: 'TOGGLE_LOTO'; installed: boolean }
  | { type: 'TOGGLE_THERMOSTAT_Y'; callY: boolean }
  | { type: 'SET_WIRE_STATE'; wireId: string; status: 'seated' | 'partial' | 'detached' }
  | { type: 'STAGE_PART'; part: SwappablePartKey }
  | { type: 'DETACH_WIRE'; wireId: string; end?: 'from' | 'to'; hold?: boolean }
  | { type: 'SELECT_WIRE'; wireId: string | null; end?: 'from' | 'to' }
  | { type: 'LAND_WIRE'; wireId: string; targetNodeId: string; end?: 'from' | 'to' }
  | { type: 'TOGGLE_MOUNT_SCREW'; part: SwappablePartKey; screwId: string }
  | { type: 'REMOVE_MOUNTED_PART'; part: SwappablePartKey }
  | { type: 'INSTALL_STAGED_PART'; part: SwappablePartKey }
  | { type: 'SET_METER_MODE'; mode: MeterMode }
  | { type: 'SET_METER_PROBES'; redNode: string | null; blackNode: string | null }
  | { type: 'CLAMP_WIRE'; wireId: string | null }
  | { type: 'PROBE_TO_PROBE_CHECK' }
  | { type: 'REPLACE_METER_FUSE' }
  | { type: 'DISCHARGE_CAPACITOR'; useBleedResistor: boolean; leg?: 'herm' | 'fan' | 'all' }
  | { type: 'TEST_CAP_INSULATED_SHORT' }
  | { type: 'TOGGLE_JUMPER'; nodeA: string; nodeB: string }
  | { type: 'CLEAR_JUMPERS' }
  | { type: 'MANIFOLD_CONNECT'; side: 'suction' | 'liquid'; connected: boolean; withLhAdapter?: boolean }
  | { type: 'MANIFOLD_PURGE' }
  | { type: 'START_RECOVERY'; running: boolean }
  | { type: 'START_VACUUM'; running: boolean }
  | { type: 'START_VACUUM_DECAY' }
  | { type: 'ADD_REFRIGERANT'; oz: number; asLiquid: boolean }
  | { type: 'VENT_REFRIGERANT'; oz: number }
  | { type: 'APPLY_SOAP_BUBBLES'; target?: 'gas_valve_union' | string }
  | { type: 'CLEAN_CONDENSER' }
  | { type: 'REPLACE_PART'; part: 'cap_dual' | 'contactor' | 'fuse_3a' | 'schrader_core' | 'filter_drier' | 'hps_reset' | 'tighten_spades' | 'compressor_reset' }
  | { type: 'DISMISS_BLACK_BOX' }
  | { type: 'MARK_SCHEMATIC_OPENED' }
  | { type: 'MARK_PHOTO_TAKEN' }
  | { type: 'SYNC_TOOLS'; ownedToolIds: string[]; equippedByCat: Partial<Record<ToolCategory, string>> }
  | { type: 'TEST_GAS_MANIFOLD_WC' }
  | { type: 'MARK_THERMAL_INSPECTED' }
  | { type: 'SUBMIT_DIAGNOSIS'; epaLog?: EpaLeakLogRecord; difficulty?: 'apprentice' | 'journeyman' | 'master' }
  | { type: 'COMPLETE_TICKET'; epaLog?: EpaLeakLogRecord; difficulty?: 'apprentice' | 'journeyman' | 'master' }
  | { type: 'LOG_RETURN_VISIT'; notes?: string }
  | { type: 'STEP_SIM'; dtMs: number }
  | { type: 'TOGGLE_FRYER_DOOR'; open: boolean }
  | { type: 'TOGGLE_GAS_SUPPLY'; open: boolean }
  | { type: 'SET_GAS_KNOB'; position: PitcoGasKnobState }
  | { type: 'HOLD_PILOT_IGNITE'; holdSec?: number }
  | { type: 'SET_FRYER_TSTAT_TEMP'; tempF: number }
  | { type: 'RESET_HI_LIMIT' }
  | { type: 'TOGGLE_DRAIN_VALVE'; closed: boolean }
  | {
      type: 'REPLACE_FRYER_PART';
      part:
        | 'thermopile'
        | 'hi_limit'
        | 'operating_tstat'
        | 'gas_valve'
        | 'pilot_orifice'
        | 'drain_switch'
        | 'clean_spades';
    }
  | { type: 'TOGGLE_WALKIN_DOOR'; open: boolean }
  | { type: 'TOGGLE_WALKIN_PANEL'; panel: WalkinPanelId; open: boolean }
  | { type: 'SET_WALKIN_SETPOINT'; tempF: number }
  | { type: 'SET_WALKIN_DEFROST_MODE'; defrostActive: boolean }
  | { type: 'ADJUST_WALKIN_TXV'; superheatOffsetF: number }
  | { type: 'ADJUST_WALKIN_PRESSURE_CTRL'; lpcCutOutPsig: number; lpcCutInPsig: number }
  | { type: 'RESET_WALKIN_HPC' }
  | { type: 'DEICE_EVAP_COIL' }
  | { type: 'CLEAN_WALKIN_CONDENSER' }
  | { type: 'REPLACE_WALKIN_DRIER' }
  | { type: 'REPLACE_WALKIN_PART'; part: WalkinSwapPartKey }
  | { type: 'GRAB_EXTENSION_LADDER' }
  | { type: 'PLACE_EXTENSION_LADDER' }
  | { type: 'CLIMB_TO_ROOF'; onRoof: boolean }
  | { type: 'INSPECT_DECOY_UNIT'; unitId: string; action: 'probe' | 'swap' };

export interface InvoiceBreakdown {
  ticketId: string;
  basePayoutUsd: number;
  speedBonusUsd: number;
  precisionBonusUsd: number;
  safetyBonusUsd: number;
  wastedPartsDeductionUsd: number;
  loanerFeesUsd: number;
  epaFinesUsd: number;
  totalPayoutUsd: number;
  xpEarned: number;
  trustDelta: number;
  remainingFaults: string[];
  integrityWarnings: string[];
  integrityBlocked: boolean;
  integrityBlockReasons: string[];
  scheduledCallback: DelayedCallbackRecord | null;
  dailyScorecard?: string;
  grade?: JobGrade;
  gradeMultiplier?: number;
  firstTimeFix?: boolean;
  firstTimeFixBonusUsd?: number;
  firstTimeFixBonusXp?: number;
  safetyCraftScore?: number;
  safetyCraftItems?: SafetyCraftCheckItem[];
  wastedPartItems?: WastedPartLineItem[];
  isReturnVisitDiagnostic?: boolean;
  followUpRecord?: FollowUpTicketRecord | null;
  regionalPayMultiplier?: number;
  weatherSurgePct?: number;
  weatherSurgeBonusUsd?: number;
  weatherSurgeLabel?: string;
}
