import {
  CareerProfile,
  DailyWeatherRoll,
  FaultSpec,
  RelocationCheckResult,
  Season,
  UsCityProfile,
  UsDistrictDef,
  UsDistrictId,
  WeatherMood
} from '@hvac/schema';
import { dateStringToSeed, mulberry32 } from './faultGenerator.js';

export const DEFAULT_CAREER_CITY_ID = 'atlanta_ga';

/**
 * 6 Color-Coded U.S. Climate Districts aligned to IECC / ASHRAE 169 climate zones.
 * All SVG coordinates fit cleanly inside a 960x600 contiguous U.S. map viewBox.
 */
export const US_CLIMATE_DISTRICTS: readonly UsDistrictDef[] = [
  {
    id: 'desert_southwest',
    name: 'Desert Southwest',
    shortName: 'Southwest',
    colorHex: '#d97706',
    accentHex: '#fbbf24',
    ieccZones: '2B / 3B / 4B',
    summary: 'Extreme dry heat, soaring head pressures, dust haze, and high-altitude desert swings.',
    zoomViewBox: [110, 260, 330, 235],
    labelPos: [262, 424]
  },
  {
    id: 'humid_gulf_south',
    name: 'Humid Gulf & South',
    shortName: 'Gulf & South',
    colorHex: '#0d9488',
    accentHex: '#2dd4bf',
    ieccZones: '1A / 2A',
    summary: 'Tropical humidity, coastal salt corrosion, heavy rainstorms, and near-continuous cooling.',
    zoomViewBox: [370, 325, 465, 230],
    labelPos: [586, 468]
  },
  {
    id: 'southeast_piedmont',
    name: 'Southeast Piedmont',
    shortName: 'Piedmont',
    colorHex: '#059669',
    accentHex: '#34d399',
    ieccZones: '3A',
    summary: 'Balanced four-season cooling with warm humid summers, spring pollen, and classic startup calls.',
    zoomViewBox: [555, 250, 295, 185],
    labelPos: [706, 295]
  },
  {
    id: 'cold_northeast_midwest',
    name: 'Cold Northeast & Midwest',
    shortName: 'NE & Midwest',
    colorHex: '#2563eb',
    accentHex: '#60a5fa',
    ieccZones: '5A / 6A',
    summary: 'Harsh winter cold snaps, heavy snow, cottonwood-choked coils, and strong union wage rates.',
    zoomViewBox: [425, 70, 495, 230],
    labelPos: [684, 152]
  },
  {
    id: 'high_altitude_rockies',
    name: 'High-Altitude Rockies',
    shortName: 'Rockies',
    colorHex: '#7c3aed',
    accentHex: '#a78bfa',
    ieccZones: '5B / 6B',
    summary: 'Mile-high elevation shifts PT curves sharply alongside rapid mountain snow and dry air.',
    zoomViewBox: [155, 68, 295, 265],
    labelPos: [298, 194]
  },
  {
    id: 'pacific_marine',
    name: 'Pacific Marine',
    shortName: 'Pacific',
    colorHex: '#0284c7',
    accentHex: '#38bdf8',
    ieccZones: '3C / 4C / 5C',
    summary: 'Mild marine temperatures, persistent coastal rain/fog, damp electrical bays, and top pay.',
    zoomViewBox: [40, 62, 200, 315],
    labelPos: [122, 232]
  }
] as const;

/**
 * 18 Major U.S. Cities grounded in NOAA 1991–2020 seasonal normals, IECC/ASHRAE 169
 * climate zones, real elevations (ft), and BLS OEWS SOC 49-9021 wage multipliers.
 * Real-world difficulty reflects physical operating conditions ONLY — never stricter grading.
 */
export const US_CITIES: readonly UsCityProfile[] = [
  // ── 1. Desert Southwest (Amber / Terracotta — IECC 2B / 3B / 4B) ──
  {
    id: 'phoenix_az',
    name: 'Phoenix',
    stateCode: 'AZ',
    districtId: 'desert_southwest',
    ieccZone: '2B',
    elevationFt: 1080,
    avgHumidityPct: 31,
    payMultiplier: 1.02,
    difficulty: 5,
    difficultyLabel: 'Extreme',
    difficultyReason: '110°F+ desert heatwaves spike head pressures near 540 psig and cook dual capacitors.',
    commonWeatherSummary: 'Scorching sun, monsoon dust haze & summer heatwaves',
    seasons: {
      spring: { avgF: 73, minF: 58, maxF: 88, humidityPct: 29 },
      summer: { avgF: 95, minF: 84, maxF: 112, humidityPct: 26 },
      fall: { avgF: 76, minF: 62, maxF: 92, humidityPct: 31 },
      winter: { avgF: 56, minF: 44, maxF: 70, humidityPct: 38 }
    },
    weatherBySeason: {
      spring: { clear: 0.62, breezy: 0.16, dust_haze: 0.14, heatwave: 0.08 },
      summer: { heatwave: 0.50, clear: 0.28, dust_haze: 0.14, rain: 0.08 },
      fall: { clear: 0.60, dust_haze: 0.14, breezy: 0.14, heatwave: 0.12 },
      winter: { clear: 0.72, overcast: 0.14, chilly: 0.08, rain: 0.06 }
    },
    faultWeights: {
      ac_open_cap_bulged: 2.3,
      ac_weak_cap_18: 2.1,
      ac_hps_open_ghost: 2.0,
      ac_pitted_contactor: 1.8,
      ac_dirty_condenser: 1.6,
      ac_comp_hot_overload: 1.7
    },
    dominantFaultLabels: ['Bulged / Weak Dual Caps', 'High-Pressure Switch Trips', 'Pitted Contactors'],
    mapPin: [248, 392]
  },
  {
    id: 'las_vegas_nv',
    name: 'Las Vegas',
    stateCode: 'NV',
    districtId: 'desert_southwest',
    ieccZone: '3B',
    elevationFt: 2030,
    avgHumidityPct: 26,
    payMultiplier: 1.04,
    difficulty: 4,
    difficultyLabel: 'Hard',
    difficultyReason: 'Sustained 105°F dry desert loads + dust haze heavily stress condensers and contactors.',
    commonWeatherSummary: 'Very dry clear heat, gusty desert wind & dust haze',
    seasons: {
      spring: { avgF: 66, minF: 52, maxF: 82, humidityPct: 24 },
      summer: { avgF: 89, minF: 78, maxF: 108, humidityPct: 19 },
      fall: { avgF: 70, minF: 55, maxF: 86, humidityPct: 25 },
      winter: { avgF: 49, minF: 38, maxF: 62, humidityPct: 36 }
    },
    weatherBySeason: {
      spring: { clear: 0.56, breezy: 0.22, dust_haze: 0.16, overcast: 0.06 },
      summer: { heatwave: 0.44, clear: 0.34, dust_haze: 0.16, breezy: 0.06 },
      fall: { clear: 0.62, breezy: 0.18, dust_haze: 0.14, overcast: 0.06 },
      winter: { clear: 0.64, chilly: 0.18, breezy: 0.12, overcast: 0.06 }
    },
    faultWeights: {
      ac_weak_cap_18: 2.0,
      ac_open_cap_bulged: 1.9,
      ac_dirty_condenser: 1.9,
      ac_pitted_contactor: 1.8,
      ac_hps_open_ghost: 1.7
    },
    dominantFaultLabels: ['Dust-Matted Coils', 'Weak Dual Capacitors', 'Pitted Contactors'],
    mapPin: [194, 326]
  },
  {
    id: 'albuquerque_nm',
    name: 'Albuquerque',
    stateCode: 'NM',
    districtId: 'desert_southwest',
    ieccZone: '4B',
    elevationFt: 5310,
    avgHumidityPct: 38,
    payMultiplier: 0.96,
    difficulty: 2,
    difficultyLabel: 'Moderate',
    difficultyReason: 'Mile-high 5,310 ft elevation shifts gauge pressure readings (+2.6 psig) in dry air.',
    commonWeatherSummary: 'High-desert sun, breezy dust & crisp winter nights',
    seasons: {
      spring: { avgF: 55, minF: 42, maxF: 72, humidityPct: 34 },
      summer: { avgF: 76, minF: 64, maxF: 94, humidityPct: 37 },
      fall: { avgF: 57, minF: 44, maxF: 72, humidityPct: 38 },
      winter: { avgF: 38, minF: 26, maxF: 52, humidityPct: 45 }
    },
    weatherBySeason: {
      spring: { clear: 0.50, breezy: 0.24, dust_haze: 0.16, overcast: 0.10 },
      summer: { clear: 0.54, heatwave: 0.18, rain: 0.14, dust_haze: 0.14 },
      fall: { clear: 0.62, breezy: 0.18, overcast: 0.12, chilly: 0.08 },
      winter: { clear: 0.50, chilly: 0.24, cold_snap: 0.14, snow: 0.12 }
    },
    faultWeights: {
      ac_leaking_schrader: 1.7,
      ac_dirty_condenser: 1.6,
      ac_weak_cap_18: 1.4,
      ac_restricted_drier: 1.4
    },
    dominantFaultLabels: ['Altitude-Shifted Charge', 'Dusty Condenser Fins', 'Leaking Valve Cores'],
    mapPin: [338, 372]
  },

  // ── 2. Humid Gulf & South (Deep Teal — IECC 1A / 2A) ──
  {
    id: 'houston_tx',
    name: 'Houston',
    stateCode: 'TX',
    districtId: 'humid_gulf_south',
    ieccZone: '2A',
    elevationFt: 50,
    avgHumidityPct: 75,
    payMultiplier: 0.98,
    difficulty: 3,
    difficultyLabel: 'Challenging',
    difficultyReason: 'Oppressive Gulf humidity + heavy rains accelerate spade corrosion and coil fouling.',
    commonWeatherSummary: 'Sticky subtropical heat, sudden downpours & muggy evenings',
    seasons: {
      spring: { avgF: 70, minF: 60, maxF: 82, humidityPct: 74 },
      summer: { avgF: 84, minF: 75, maxF: 97, humidityPct: 76 },
      fall: { avgF: 73, minF: 62, maxF: 86, humidityPct: 75 },
      winter: { avgF: 55, minF: 45, maxF: 68, humidityPct: 75 }
    },
    weatherBySeason: {
      spring: { overcast: 0.28, rain: 0.30, clear: 0.28, breezy: 0.14 },
      summer: { heatwave: 0.32, rain: 0.28, clear: 0.24, overcast: 0.16 },
      fall: { clear: 0.36, rain: 0.26, overcast: 0.24, breezy: 0.14 },
      winter: { overcast: 0.34, rain: 0.24, clear: 0.28, chilly: 0.14 }
    },
    faultWeights: {
      ac_loose_spade: 2.0,
      ac_pitted_contactor: 1.9,
      ac_dirty_condenser: 1.7,
      ac_weak_cap_18: 1.6,
      ac_blown_3a_fuse: 1.4
    },
    dominantFaultLabels: ['Oxidized / Loose Spades', 'Pitted Contactors', 'Humidity-Fouled Coils'],
    mapPin: [490, 444]
  },
  {
    id: 'miami_fl',
    name: 'Miami',
    stateCode: 'FL',
    districtId: 'humid_gulf_south',
    ieccZone: '1A',
    elevationFt: 10,
    avgHumidityPct: 76,
    payMultiplier: 0.97,
    difficulty: 4,
    difficultyLabel: 'Hard',
    difficultyReason: 'Year-round tropical heat, coastal salt-air corrosion, and constant compressor duty.',
    commonWeatherSummary: 'Tropical humidity, afternoon thunderstorms & heatwaves',
    seasons: {
      spring: { avgF: 77, minF: 69, maxF: 85, humidityPct: 72 },
      summer: { avgF: 84, minF: 77, maxF: 95, humidityPct: 79 },
      fall: { avgF: 80, minF: 72, maxF: 88, humidityPct: 78 },
      winter: { avgF: 70, minF: 61, maxF: 78, humidityPct: 73 }
    },
    weatherBySeason: {
      spring: { clear: 0.40, breezy: 0.26, rain: 0.22, overcast: 0.12 },
      summer: { rain: 0.38, heatwave: 0.28, overcast: 0.20, clear: 0.14 },
      fall: { rain: 0.34, overcast: 0.24, breezy: 0.22, clear: 0.20 },
      winter: { clear: 0.52, breezy: 0.26, overcast: 0.12, rain: 0.10 }
    },
    faultWeights: {
      ac_loose_spade: 2.3,
      ac_pitted_contactor: 2.2,
      ac_leaking_schrader: 1.8,
      ac_open_fan_cap: 1.7,
      ac_comp_hot_overload: 1.6
    },
    dominantFaultLabels: ['Salt-Air Spade Corrosion', 'Pitted Contactors', 'Leaking Schrader Cores'],
    mapPin: [772, 496]
  },
  {
    id: 'new_orleans_la',
    name: 'New Orleans',
    stateCode: 'LA',
    districtId: 'humid_gulf_south',
    ieccZone: '2A',
    elevationFt: 3,
    avgHumidityPct: 77,
    payMultiplier: 0.95,
    difficulty: 3,
    difficultyLabel: 'Challenging',
    difficultyReason: 'Saturated coastal air drives severe terminal oxidation, pitted lugs, and wet coils.',
    commonWeatherSummary: 'Heavy coastal humidity, frequent rain & sultry summers',
    seasons: {
      spring: { avgF: 69, minF: 60, maxF: 80, humidityPct: 75 },
      summer: { avgF: 83, minF: 75, maxF: 95, humidityPct: 80 },
      fall: { avgF: 72, minF: 63, maxF: 84, humidityPct: 76 },
      winter: { avgF: 54, minF: 46, maxF: 66, humidityPct: 77 }
    },
    weatherBySeason: {
      spring: { rain: 0.32, overcast: 0.28, clear: 0.26, breezy: 0.14 },
      summer: { rain: 0.36, heatwave: 0.28, overcast: 0.22, clear: 0.14 },
      fall: { clear: 0.36, rain: 0.26, overcast: 0.24, breezy: 0.14 },
      winter: { overcast: 0.36, rain: 0.26, clear: 0.24, chilly: 0.14 }
    },
    faultWeights: {
      ac_loose_spade: 2.2,
      ac_pitted_contactor: 1.9,
      ac_restricted_drier: 1.7,
      ac_open_contactor_coil: 1.5
    },
    dominantFaultLabels: ['Loose Oxidized Spades', 'Restricted Filter Driers', 'Pitted Contactors'],
    mapPin: [592, 438]
  },

  // ── 3. Southeast Piedmont (Emerald — IECC 3A) ──
  {
    id: 'atlanta_ga',
    name: 'Atlanta',
    stateCode: 'GA',
    districtId: 'southeast_piedmont',
    ieccZone: '3A',
    elevationFt: 1050,
    avgHumidityPct: 67,
    payMultiplier: 0.98,
    difficulty: 2,
    difficultyLabel: 'Moderate',
    difficultyReason: 'Balanced 4-season cooling loads with humid summers and frequent spring pollen fouling.',
    commonWeatherSummary: 'Warm humid summers, pollen-rich spring & mild winters',
    seasons: {
      spring: { avgF: 63, minF: 52, maxF: 75, humidityPct: 64 },
      summer: { avgF: 79, minF: 70, maxF: 92, humidityPct: 71 },
      fall: { avgF: 63, minF: 53, maxF: 76, humidityPct: 67 },
      winter: { avgF: 44, minF: 35, maxF: 56, humidityPct: 66 }
    },
    weatherBySeason: {
      spring: { clear: 0.42, overcast: 0.24, rain: 0.22, breezy: 0.12 },
      summer: { clear: 0.36, heatwave: 0.22, rain: 0.24, overcast: 0.18 },
      fall: { clear: 0.52, overcast: 0.20, breezy: 0.16, rain: 0.12 },
      winter: { overcast: 0.32, chilly: 0.28, clear: 0.24, rain: 0.16 }
    },
    faultWeights: {
      ac_dirty_condenser: 1.5,
      ac_weak_cap_18: 1.3,
      ac_pitted_contactor: 1.3,
      ac_blown_3a_fuse: 1.2
    },
    dominantFaultLabels: ['Pollen-Fouled Coils', 'Weak Dual Capacitors', 'Pitted Contactors'],
    mapPin: [684, 372]
  },
  {
    id: 'charlotte_nc',
    name: 'Charlotte',
    stateCode: 'NC',
    districtId: 'southeast_piedmont',
    ieccZone: '3A',
    elevationFt: 750,
    avgHumidityPct: 66,
    payMultiplier: 0.96,
    difficulty: 2,
    difficultyLabel: 'Moderate',
    difficultyReason: 'Steady residential cooling demand with moderate humidity and thunderstorm surges.',
    commonWeatherSummary: 'Mild Piedmont seasons with humid summer afternoons',
    seasons: {
      spring: { avgF: 60, minF: 49, maxF: 73, humidityPct: 62 },
      summer: { avgF: 77, minF: 68, maxF: 91, humidityPct: 70 },
      fall: { avgF: 61, minF: 50, maxF: 74, humidityPct: 67 },
      winter: { avgF: 42, minF: 32, maxF: 54, humidityPct: 65 }
    },
    weatherBySeason: {
      spring: { clear: 0.44, overcast: 0.22, rain: 0.20, breezy: 0.14 },
      summer: { clear: 0.38, overcast: 0.22, rain: 0.22, heatwave: 0.18 },
      fall: { clear: 0.50, overcast: 0.22, breezy: 0.16, rain: 0.12 },
      winter: { clear: 0.32, chilly: 0.30, overcast: 0.24, rain: 0.14 }
    },
    faultWeights: {
      ac_blown_3a_fuse: 1.5,
      ac_weak_cap_18: 1.3,
      ac_dirty_condenser: 1.3,
      ac_open_fan_cap: 1.2
    },
    dominantFaultLabels: ['Storm-Blown 3A Fuses', 'Weak Dual Capacitors', 'Pollen-Coated Fins'],
    mapPin: [750, 326]
  },
  {
    id: 'nashville_tn',
    name: 'Nashville',
    stateCode: 'TN',
    districtId: 'southeast_piedmont',
    ieccZone: '3A',
    elevationFt: 600,
    avgHumidityPct: 68,
    payMultiplier: 0.97,
    difficulty: 2,
    difficultyLabel: 'Moderate',
    difficultyReason: 'Warm humid summers and crisp winter swings create classic seasonal startup calls.',
    commonWeatherSummary: 'Four clear seasons, summer showers & cool winter snaps',
    seasons: {
      spring: { avgF: 58, minF: 47, maxF: 71, humidityPct: 65 },
      summer: { avgF: 77, minF: 68, maxF: 92, humidityPct: 72 },
      fall: { avgF: 59, minF: 48, maxF: 73, humidityPct: 68 },
      winter: { avgF: 39, minF: 30, maxF: 51, humidityPct: 68 }
    },
    weatherBySeason: {
      spring: { clear: 0.38, overcast: 0.26, rain: 0.24, breezy: 0.12 },
      summer: { clear: 0.36, heatwave: 0.20, rain: 0.24, overcast: 0.20 },
      fall: { clear: 0.48, overcast: 0.22, breezy: 0.16, rain: 0.14 },
      winter: { overcast: 0.34, chilly: 0.26, rain: 0.18, cold_snap: 0.12, snow: 0.10 }
    },
    faultWeights: {
      ac_pitted_contactor: 1.4,
      ac_dirty_condenser: 1.4,
      ac_open_contactor_coil: 1.3,
      ac_loose_spade: 1.2
    },
    dominantFaultLabels: ['Startup Contactor Faults', 'Coil Fouling', 'Loose Spades'],
    mapPin: [626, 318]
  },

  // ── 4. Cold Northeast & Midwest (Cobalt Blue — IECC 5A / 6A) ──
  {
    id: 'boston_ma',
    name: 'Boston',
    stateCode: 'MA',
    districtId: 'cold_northeast_midwest',
    ieccZone: '5A',
    elevationFt: 140,
    avgHumidityPct: 67,
    payMultiplier: 1.26,
    difficulty: 3,
    difficultyLabel: 'Challenging',
    difficultyReason: 'Coastal winter nor’easters, salt air, and low-ambient winter pressure swings.',
    commonWeatherSummary: 'Coastal winds, snowy winters & crisp mild summers',
    seasons: {
      spring: { avgF: 49, minF: 40, maxF: 61, humidityPct: 64 },
      summer: { avgF: 72, minF: 64, maxF: 86, humidityPct: 68 },
      fall: { avgF: 56, minF: 47, maxF: 66, humidityPct: 69 },
      winter: { avgF: 32, minF: 23, maxF: 41, humidityPct: 67 }
    },
    weatherBySeason: {
      spring: { overcast: 0.30, breezy: 0.26, rain: 0.22, clear: 0.22 },
      summer: { clear: 0.42, overcast: 0.22, rain: 0.20, heatwave: 0.16 },
      fall: { breezy: 0.28, overcast: 0.28, clear: 0.26, rain: 0.18 },
      winter: { snow: 0.32, cold_snap: 0.24, overcast: 0.24, breezy: 0.20 }
    },
    faultWeights: {
      ac_loose_spade: 1.9,
      ac_pitted_contactor: 1.8,
      ac_open_contactor_coil: 1.5,
      ac_leaking_schrader: 1.5
    },
    dominantFaultLabels: ['Coastal Salt Corrosion', 'Pitted Contactors', 'Low-Ambient Trips'],
    mapPin: [846, 162]
  },
  {
    id: 'chicago_il',
    name: 'Chicago',
    stateCode: 'IL',
    districtId: 'cold_northeast_midwest',
    ieccZone: '5A',
    elevationFt: 600,
    avgHumidityPct: 69,
    payMultiplier: 1.18,
    difficulty: 4,
    difficultyLabel: 'Hard',
    difficultyReason: 'Harsh lake-effect winters, cold snaps, and spring cottonwood-choked coils.',
    commonWeatherSummary: 'Gusty wind, lake-effect snow & cottonwood spring',
    seasons: {
      spring: { avgF: 50, minF: 40, maxF: 63, humidityPct: 66 },
      summer: { avgF: 74, minF: 65, maxF: 88, humidityPct: 69 },
      fall: { avgF: 54, minF: 44, maxF: 66, humidityPct: 69 },
      winter: { avgF: 27, minF: 18, maxF: 36, humidityPct: 73 }
    },
    weatherBySeason: {
      spring: { breezy: 0.30, overcast: 0.28, rain: 0.22, clear: 0.20 },
      summer: { clear: 0.38, heatwave: 0.20, rain: 0.22, overcast: 0.20 },
      fall: { breezy: 0.30, overcast: 0.28, clear: 0.24, chilly: 0.18 },
      winter: { snow: 0.34, cold_snap: 0.30, overcast: 0.22, breezy: 0.14 }
    },
    faultWeights: {
      ac_dirty_condenser: 2.3,
      ac_hps_open_ghost: 1.7,
      ac_pitted_contactor: 1.6,
      ac_restricted_drier: 1.4
    },
    dominantFaultLabels: ['Cottonwood-Matted Coils', 'HPS / Ghost Voltage', 'Cold-Start Contactors'],
    mapPin: [592, 212]
  },
  {
    id: 'minneapolis_mn',
    name: 'Minneapolis',
    stateCode: 'MN',
    districtId: 'cold_northeast_midwest',
    ieccZone: '6A',
    elevationFt: 830,
    avgHumidityPct: 68,
    payMultiplier: 1.16,
    difficulty: 5,
    difficultyLabel: 'Extreme',
    difficultyReason: 'Sub-zero winter cold snaps & deep snowstorms test low-ambient diagnostics hard.',
    commonWeatherSummary: 'Arctic winter cold snaps, heavy snow & humid summers',
    seasons: {
      spring: { avgF: 45, minF: 34, maxF: 60, humidityPct: 63 },
      summer: { avgF: 72, minF: 62, maxF: 86, humidityPct: 68 },
      fall: { avgF: 50, minF: 39, maxF: 62, humidityPct: 69 },
      winter: { avgF: 16, minF: 6, maxF: 28, humidityPct: 73 }
    },
    weatherBySeason: {
      spring: { overcast: 0.28, breezy: 0.26, chilly: 0.24, rain: 0.22 },
      summer: { clear: 0.42, rain: 0.22, heatwave: 0.20, overcast: 0.16 },
      fall: { overcast: 0.28, chilly: 0.28, breezy: 0.24, clear: 0.20 },
      winter: { cold_snap: 0.42, snow: 0.36, overcast: 0.14, breezy: 0.08 }
    },
    faultWeights: {
      ac_open_contactor_coil: 1.8,
      ac_restricted_drier: 1.7,
      ac_leaking_schrader: 1.7,
      ac_dirty_condenser: 1.6,
      ac_comp_hot_overload: 1.5
    },
    dominantFaultLabels: ['Moisture / Frozen Driers', 'Open Control Coils', 'Low-Temp Seal Leaks'],
    mapPin: [512, 162]
  },

  // ── 5. High-Altitude Rockies (Violet — IECC 5B / 6B) ──
  {
    id: 'denver_co',
    name: 'Denver',
    stateCode: 'CO',
    districtId: 'high_altitude_rockies',
    ieccZone: '5B',
    elevationFt: 5280,
    avgHumidityPct: 48,
    payMultiplier: 1.16,
    difficulty: 4,
    difficultyLabel: 'Hard',
    difficultyReason: '5,280 ft altitude (-2.6 psia atm) + rapid front-range snow/cold temperature swings.',
    commonWeatherSummary: 'Bright thin air, rapid cold fronts & mountain snow',
    seasons: {
      spring: { avgF: 48, minF: 35, maxF: 66, humidityPct: 48 },
      summer: { avgF: 72, minF: 58, maxF: 92, humidityPct: 44 },
      fall: { avgF: 52, minF: 37, maxF: 68, humidityPct: 47 },
      winter: { avgF: 32, minF: 18, maxF: 47, humidityPct: 53 }
    },
    weatherBySeason: {
      spring: { clear: 0.36, breezy: 0.26, snow: 0.20, rain: 0.18 },
      summer: { clear: 0.52, heatwave: 0.22, rain: 0.14, breezy: 0.12 },
      fall: { clear: 0.48, chilly: 0.20, breezy: 0.18, snow: 0.14 },
      winter: { snow: 0.34, cold_snap: 0.26, clear: 0.26, breezy: 0.14 }
    },
    faultWeights: {
      ac_leaking_schrader: 1.9,
      ac_hps_open_ghost: 1.7,
      ac_restricted_drier: 1.5,
      ac_weak_cap_18: 1.4
    },
    dominantFaultLabels: ['High-Altitude PT Drift', 'Leaking Valve Cores', 'HPS / Ghost Voltage'],
    mapPin: [348, 256]
  },
  {
    id: 'salt_lake_city_ut',
    name: 'Salt Lake City',
    stateCode: 'UT',
    districtId: 'high_altitude_rockies',
    ieccZone: '5B',
    elevationFt: 4220,
    avgHumidityPct: 51,
    payMultiplier: 1.06,
    difficulty: 3,
    difficultyLabel: 'Challenging',
    difficultyReason: '4,220 ft altitude shifts PT curves alongside hot dry summers and snowy inversions.',
    commonWeatherSummary: 'Dry hot summers, hazy valley inversions & winter snow',
    seasons: {
      spring: { avgF: 51, minF: 39, maxF: 66, humidityPct: 50 },
      summer: { avgF: 76, minF: 62, maxF: 96, humidityPct: 33 },
      fall: { avgF: 53, minF: 41, maxF: 68, humidityPct: 50 },
      winter: { avgF: 33, minF: 22, maxF: 44, humidityPct: 71 }
    },
    weatherBySeason: {
      spring: { clear: 0.40, breezy: 0.24, rain: 0.20, overcast: 0.16 },
      summer: { clear: 0.56, heatwave: 0.26, dust_haze: 0.12, breezy: 0.06 },
      fall: { clear: 0.50, chilly: 0.20, overcast: 0.18, breezy: 0.12 },
      winter: { snow: 0.34, overcast: 0.26, cold_snap: 0.24, chilly: 0.16 }
    },
    faultWeights: {
      ac_weak_cap_18: 1.7,
      ac_dirty_condenser: 1.7,
      ac_leaking_schrader: 1.5,
      ac_open_fan_cap: 1.4
    },
    dominantFaultLabels: ['Altitude-Shifted Charge', 'Dry Heat Cap Failures', 'Inversion Coil Grime'],
    mapPin: [240, 232]
  },
  {
    id: 'bozeman_mt',
    name: 'Bozeman',
    stateCode: 'MT',
    districtId: 'high_altitude_rockies',
    ieccZone: '6B',
    elevationFt: 4475,
    avgHumidityPct: 55,
    payMultiplier: 1.08,
    difficulty: 4,
    difficultyLabel: 'Hard',
    difficultyReason: '4,475 ft mountain elevation with bitter winter cold snaps and long snow season.',
    commonWeatherSummary: 'Crisp mountain air, long snowy winters & mild summers',
    seasons: {
      spring: { avgF: 41, minF: 29, maxF: 55, humidityPct: 57 },
      summer: { avgF: 64, minF: 49, maxF: 86, humidityPct: 45 },
      fall: { avgF: 44, minF: 31, maxF: 60, humidityPct: 54 },
      winter: { avgF: 22, minF: 10, maxF: 35, humidityPct: 66 }
    },
    weatherBySeason: {
      spring: { chilly: 0.28, snow: 0.26, overcast: 0.24, clear: 0.22 },
      summer: { clear: 0.56, breezy: 0.20, rain: 0.16, overcast: 0.08 },
      fall: { chilly: 0.30, overcast: 0.24, snow: 0.24, clear: 0.22 },
      winter: { cold_snap: 0.38, snow: 0.38, overcast: 0.14, breezy: 0.10 }
    },
    faultWeights: {
      ac_restricted_drier: 1.8,
      ac_leaking_schrader: 1.7,
      ac_open_contactor_coil: 1.5,
      ac_loose_spade: 1.4
    },
    dominantFaultLabels: ['Altitude-Shifted Charge', 'Moisture-Restricted Driers', 'Cold-Crack Seals'],
    mapPin: [275, 142]
  },

  // ── 6. Pacific Marine (Slate Cyan — IECC 3C / 4C / 5C) ──
  {
    id: 'seattle_wa',
    name: 'Seattle',
    stateCode: 'WA',
    districtId: 'pacific_marine',
    ieccZone: '4C',
    elevationFt: 150,
    avgHumidityPct: 74,
    payMultiplier: 1.28,
    difficulty: 2,
    difficultyLabel: 'Moderate',
    difficultyReason: 'Persistent marine rain and damp enclosures encourage oxidized spades and coil grime.',
    commonWeatherSummary: 'Marine drizzle, overcast skies & cool mild summers',
    seasons: {
      spring: { avgF: 51, minF: 42, maxF: 62, humidityPct: 72 },
      summer: { avgF: 67, minF: 56, maxF: 82, humidityPct: 64 },
      fall: { avgF: 55, minF: 46, maxF: 65, humidityPct: 77 },
      winter: { avgF: 42, minF: 36, maxF: 49, humidityPct: 83 }
    },
    weatherBySeason: {
      spring: { rain: 0.36, overcast: 0.36, clear: 0.18, breezy: 0.10 },
      summer: { clear: 0.50, overcast: 0.26, breezy: 0.14, rain: 0.10 },
      fall: { rain: 0.40, overcast: 0.36, breezy: 0.14, clear: 0.10 },
      winter: { rain: 0.44, overcast: 0.36, chilly: 0.14, snow: 0.06 }
    },
    faultWeights: {
      ac_loose_spade: 1.8,
      ac_open_contactor_coil: 1.6,
      ac_blown_3a_fuse: 1.5,
      ac_dirty_condenser: 1.4
    },
    dominantFaultLabels: ['Damp-Bay Oxidized Spades', 'Control Fuse Faults', 'Mossy Coil Grime'],
    mapPin: [134, 118]
  },
  {
    id: 'portland_or',
    name: 'Portland',
    stateCode: 'OR',
    districtId: 'pacific_marine',
    ieccZone: '4C',
    elevationFt: 50,
    avgHumidityPct: 72,
    payMultiplier: 1.15,
    difficulty: 1,
    difficultyLabel: 'Easy',
    difficultyReason: 'Mild marine temperatures with occasional rain — forgiving operating pressures.',
    commonWeatherSummary: 'Soft marine rain, pleasant dry summers & mild winters',
    seasons: {
      spring: { avgF: 53, minF: 42, maxF: 65, humidityPct: 70 },
      summer: { avgF: 70, minF: 57, maxF: 86, humidityPct: 60 },
      fall: { avgF: 57, minF: 46, maxF: 68, humidityPct: 75 },
      winter: { avgF: 42, minF: 35, maxF: 50, humidityPct: 83 }
    },
    weatherBySeason: {
      spring: { rain: 0.30, overcast: 0.34, clear: 0.24, breezy: 0.12 },
      summer: { clear: 0.56, overcast: 0.22, breezy: 0.12, heatwave: 0.10 },
      fall: { overcast: 0.36, rain: 0.30, clear: 0.22, breezy: 0.12 },
      winter: { rain: 0.40, overcast: 0.36, chilly: 0.18, snow: 0.06 }
    },
    faultWeights: {
      ac_blown_3a_fuse: 1.4,
      ac_loose_spade: 1.4,
      ac_weak_cap_18: 1.2,
      ac_dirty_condenser: 1.2
    },
    dominantFaultLabels: ['Damp Control Spades', '3A ATC Fuse Opens', 'Mild Capacitor Wear'],
    mapPin: [126, 168]
  },
  {
    id: 'san_francisco_ca',
    name: 'San Francisco',
    stateCode: 'CA',
    districtId: 'pacific_marine',
    ieccZone: '3C',
    elevationFt: 50,
    avgHumidityPct: 73,
    payMultiplier: 1.30,
    difficulty: 1,
    difficultyLabel: 'Easy',
    difficultyReason: 'Cool coastal fog year-round keeps head pressures mild with high Bay Area wages.',
    commonWeatherSummary: 'Marine fog, cool ocean breezes & gentle temperatures',
    seasons: {
      spring: { avgF: 56, minF: 48, maxF: 66, humidityPct: 71 },
      summer: { avgF: 60, minF: 53, maxF: 72, humidityPct: 75 },
      fall: { avgF: 63, minF: 54, maxF: 74, humidityPct: 70 },
      winter: { avgF: 52, minF: 45, maxF: 60, humidityPct: 76 }
    },
    weatherBySeason: {
      spring: { breezy: 0.32, overcast: 0.30, clear: 0.28, rain: 0.10 },
      summer: { overcast: 0.38, breezy: 0.34, clear: 0.28 },
      fall: { clear: 0.44, breezy: 0.28, overcast: 0.22, rain: 0.06 },
      winter: { rain: 0.28, overcast: 0.32, clear: 0.26, breezy: 0.14 }
    },
    faultWeights: {
      ac_loose_spade: 1.7,
      ac_pitted_contactor: 1.4,
      ac_blown_3a_fuse: 1.3,
      ac_open_fan_cap: 1.2
    },
    dominantFaultLabels: ['Fog-Air Spade Corrosion', 'Contact Wear', 'Mild Fan Cap Drift'],
    mapPin: [104, 286]
  }
] as const;

const DISTRICT_MAP = new Map<UsDistrictId, UsDistrictDef>(
  US_CLIMATE_DISTRICTS.map((d) => [d.id, d])
);
const CITY_MAP = new Map<string, UsCityProfile>(US_CITIES.map((c) => [c.id, c]));

export function getUsDistrictById(id: UsDistrictId): UsDistrictDef {
  return DISTRICT_MAP.get(id) ?? US_CLIMATE_DISTRICTS[2];
}

export function getUsCityById(id?: string): UsCityProfile {
  if (id && CITY_MAP.has(id)) return CITY_MAP.get(id)!;
  return CITY_MAP.get(DEFAULT_CAREER_CITY_ID)!;
}

export function getCitiesInDistrict(districtId: UsDistrictId): UsCityProfile[] {
  return US_CITIES.filter((c) => c.districtId === districtId);
}

export function getWeatherSurgeInfo(weather: WeatherMood): { surgePct: number; surgeLabel?: string } {
  switch (weather) {
    case 'heatwave':
      return { surgePct: 25, surgeLabel: 'Heatwave Surge +25%' };
    case 'snow':
      return { surgePct: 25, surgeLabel: 'Snowstorm Surge +25%' };
    case 'cold_snap':
      return { surgePct: 20, surgeLabel: 'Cold Snap Surge +20%' };
    case 'rain':
      return { surgePct: 15, surgeLabel: 'Rain Surge +15%' };
    case 'dust_haze':
      return { surgePct: 15, surgeLabel: 'Dust Storm Surge +15%' };
    default:
      return { surgePct: 0 };
  }
}

export function formatWeatherMoodLabel(weather: WeatherMood): string {
  switch (weather) {
    case 'clear':
      return 'Clear';
    case 'overcast':
      return 'Overcast';
    case 'breezy':
      return 'Breezy';
    case 'heatwave':
      return 'Heatwave';
    case 'chilly':
      return 'Chilly';
    case 'rain':
      return 'Rain';
    case 'cold_snap':
      return 'Cold Snap';
    case 'snow':
      return 'Snow';
    case 'dust_haze':
      return 'Dust Haze';
  }
}

/**
 * Deterministic daily weather roll for a city/season/day.
 */
export function rollDailyCityWeather(
  city: UsCityProfile,
  season: Season,
  inGameDay: number,
  year = 2026
): DailyWeatherRoll {
  const rng = mulberry32(
    dateStringToSeed(`WEATHER-${city.id}-${year}-D${inGameDay}-${season}`)
  );
  const weights = city.weatherBySeason[season];
  const entries = (Object.entries(weights) as Array<[WeatherMood, number]>).filter(
    ([, w]) => typeof w === 'number' && w > 0
  );
  const totalWeight = entries.reduce((sum, [, w]) => sum + w, 0);

  let weather: WeatherMood = 'clear';
  if (totalWeight > 0) {
    let pick = rng() * totalWeight;
    for (const [mood, w] of entries) {
      pick -= w;
      if (pick <= 0) {
        weather = mood;
        break;
      }
    }
    if (pick > 0 && entries.length > 0) {
      weather = entries[entries.length - 1][0];
    }
  }

  const climate = city.seasons[season];
  let temp = climate.minF + rng() * Math.max(1, climate.maxF - climate.minF);
  let humidity = climate.humidityPct + (rng() - 0.5) * 14;

  if (weather === 'heatwave') {
    temp = climate.maxF + 1 + rng() * 6;
    humidity -= 8;
  } else if (weather === 'cold_snap') {
    temp = climate.minF - 5 + rng() * 6;
    humidity -= 4;
  } else if (weather === 'snow') {
    temp = Math.min(34, climate.minF + rng() * 10);
    humidity += 12;
  } else if (weather === 'rain') {
    temp -= 3 + rng() * 3;
    humidity += 14;
  } else if (weather === 'dust_haze') {
    temp += 2 + rng() * 4;
    humidity -= 14;
  } else if (weather === 'chilly') {
    temp = climate.minF + rng() * Math.max(2, (climate.avgF - climate.minF) * 0.7);
  }

  const ambientTempF = Math.max(10, Math.min(118, Math.round(temp)));
  const humidityPct = Math.max(12, Math.min(98, Math.round(humidity)));
  const { surgePct, surgeLabel } = getWeatherSurgeInfo(weather);

  return {
    inGameDay,
    cityId: city.id,
    season,
    weather,
    ambientTempF,
    humidityPct,
    surgePct,
    surgeLabel
  };
}

/**
 * Rank-gated relocation check between days:
 * - Apprentice: Locked to starting city.
 * - Journeyman: Any city in same district OR Easy/Moderate (difficulty <= 2) nationwide.
 * - Lead Tech / Master Tech: All 18 cities nationwide.
 */
export function canRelocateToCity(
  profile: Pick<CareerProfile, 'rank' | 'selectedCityId' | 'startingCityId'>,
  targetCityId: string
): RelocationCheckResult {
  const current = getUsCityById(profile.selectedCityId ?? profile.startingCityId ?? DEFAULT_CAREER_CITY_ID);
  const target = getUsCityById(targetCityId);

  if (target.id === current.id) {
    return {
      allowed: false,
      isCurrentCity: true,
      reason: 'Current Base City'
    };
  }

  if (profile.rank === 'Apprentice') {
    return {
      allowed: false,
      isCurrentCity: false,
      requiredRank: 'Journeyman',
      reason: 'Reach Journeyman (600 XP) to unlock relocation.'
    };
  }

  if (profile.rank === 'Journeyman') {
    const sameDistrict = target.districtId === current.districtId;
    const isEasyOrMod = target.difficulty <= 2;
    if (sameDistrict || isEasyOrMod) {
      return {
        allowed: true,
        isCurrentCity: false,
        reason: sameDistrict
          ? `Same district (${getUsDistrictById(current.districtId).shortName}) — Journeyman unlocked.`
          : `${target.difficultyLabel} climate — Journeyman nationwide access.`
      };
    }
    return {
      allowed: false,
      isCurrentCity: false,
      requiredRank: 'Lead Tech',
      reason: `Reach Lead Tech (1,800 XP) to relocate to ${target.difficultyLabel} out-of-district climates.`
    };
  }

  return {
    allowed: true,
    isCurrentCity: false,
    reason: 'Full nationwide relocation unlocked.'
  };
}

/**
 * Picks a Carrier AC fault weighted by regional climate/environmental conditions.
 */
export function pickWeightedCarrierFault(
  faults: readonly FaultSpec[],
  city: UsCityProfile,
  rng: () => number
): FaultSpec {
  const eligible = faults.filter((f) => f.applianceId === 'carrier_24sca536_3ton');
  const pool = eligible.length > 0 ? eligible : faults;
  const weighted = pool.map((f) => ({
    fault: f,
    weight: Math.max(0.1, city.faultWeights[f.id] ?? 1.0)
  }));
  const total = weighted.reduce((acc, w) => acc + w.weight, 0);
  let r = rng() * total;
  for (const item of weighted) {
    r -= item.weight;
    if (r <= 0) return item.fault;
  }
  return weighted[weighted.length - 1].fault;
}

/**
 * Picks a commercial medium-temp Walk-In Cooler fault weighted by regional climate zone.
 */
export function pickWeightedWalkinFault(
  faults: readonly FaultSpec[],
  city: UsCityProfile,
  rng: () => number
): FaultSpec {
  const pool = faults.filter((f) => f.applianceId === 'walkin_cooler_med_temp');
  const active = pool.length > 0 ? pool : faults;
  const dist = city.districtId;
  const weighted = active.map((f) => {
    let w = 1.0;
    if (dist === 'desert_southwest') {
      if (f.id === 'wic_dirty_condenser' || f.id === 'wic_hpc_tripped' || f.id === 'wic_cond_fan_failed') w = 3.2;
      else if (f.id === 'wic_contactor_pitted' || f.id === 'wic_start_kit_failed') w = 1.8;
    } else if (dist === 'humid_gulf_south' || dist === 'southeast_piedmont') {
      if (f.id === 'wic_evap_coil_iced' || f.id === 'wic_evap_fan_failed' || f.id === 'wic_solenoid_coil_open') w = 2.8;
      else if (f.id === 'wic_defrost_clock_dead') w = 1.7;
    } else if (dist === 'cold_northeast_midwest' || dist === 'high_altitude_rockies') {
      if (f.id === 'wic_defrost_clock_dead' || f.id === 'wic_txv_starved' || f.id === 'wic_low_charge') w = 2.6;
      else if (f.id === 'wic_lpc_misadjusted') w = 1.9;
    }
    return { fault: f, weight: w };
  });
  const total = weighted.reduce((acc, w) => acc + w.weight, 0);
  let r = rng() * total;
  for (const item of weighted) {
    r -= item.weight;
    if (r <= 0) return item.fault;
  }
  return weighted[weighted.length - 1].fault;
}
