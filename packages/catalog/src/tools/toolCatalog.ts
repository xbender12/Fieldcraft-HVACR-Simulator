import { ToolDef } from '@hvac/schema';

/**
 * Real-world 2026 Tool Catalog anchored to Blueprint Section 8 street prices.
 * STRICT ZERO-LOCKOUT: Every job is 100% completable using only tier === 'baseline' tools.
 */
export const TOOL_CATALOG: ToolDef[] = [
  // TOOL BAGS
  {
    id: 'bag_canvas_tote',
    name: 'Open Canvas Starter Tote',
    brand: 'Generic Trade',
    tier: 'baseline',
    category: 'bag',
    priceUsd: 0,
    zeroLockoutBaselineId: 'bag_canvas_tote',
    speedMultiplier: 1.0,
    summary: '8 slots, 1 quick-pocket. Handles every call from Day 1.',
    capabilities: { bagSlots: 8, quickPockets: 1 }
  },
  {
    id: 'bag_veto_ot_mc',
    name: 'Veto Pro Pac Tech OT-MC',
    brand: 'Veto Pro Pac',
    tier: 'mid',
    category: 'bag',
    priceUsd: 230,
    zeroLockoutBaselineId: 'bag_canvas_tote',
    speedMultiplier: 1.3,
    summary: '14 vertical slots, unlocks 2-tool Quick-Pocket hip swap.',
    roiCalls: '~8 calls',
    capabilities: { bagSlots: 14, quickPockets: 2 }
  },
  {
    id: 'bag_veto_tech_pac',
    name: 'Veto Pro Pac TECH PAC Backpack',
    brand: 'Veto Pro Pac',
    tier: 'pro',
    category: 'bag',
    priceUsd: 315,
    zeroLockoutBaselineId: 'bag_canvas_tote',
    speedMultiplier: 1.5,
    summary: '20 slots, 2 quick-pockets, zero van trips on multi-fault rooftops.',
    roiCalls: '~12 calls',
    capabilities: { bagSlots: 20, quickPockets: 2 }
  },

  // ELECTRICAL METERS
  {
    id: 'meter_klein_mm325',
    name: 'Klein Tools MM325 Manual DMM',
    brand: 'Klein Tools',
    tier: 'baseline',
    category: 'meter',
    priceUsd: 0,
    zeroLockoutBaselineId: 'meter_klein_mm325',
    speedMultiplier: 1.0,
    summary: 'Manual-ranging 600V DMM + shop clip-on amp/cap adapter. No LoZ.',
    capabilities: { autoRanging: false, hasClampJaw: false, hasLoZ: false, calibrationIntervalJobs: 50 }
  },
  {
    id: 'meter_uei_dl599',
    name: 'UEi DL599 Wireless TRMS Clamp',
    brand: 'UEi Test Instruments',
    tier: 'mid',
    category: 'meter',
    priceUsd: 310,
    zeroLockoutBaselineId: 'meter_klein_mm325',
    speedMultiplier: 1.35,
    summary: 'Auto-ranging, 600A AC/DC jaw, 9999 µF, wireless HUD sync & 3-phase rotation.',
    roiCalls: '~10 calls',
    capabilities: { autoRanging: true, hasClampJaw: true, hasLoZ: false, hasWirelessHudSync: true, has3PhaseRotation: true, maxBatteryMins: 240, calibrationIntervalJobs: 50 }
  },
  {
    id: 'meter_fieldpiece_sc680',
    name: 'Fieldpiece SC680 Job Link Swivel Clamp',
    brand: 'Fieldpiece',
    tier: 'pro',
    category: 'meter',
    priceUsd: 444,
    zeroLockoutBaselineId: 'meter_klein_mm325',
    speedMultiplier: 1.6,
    summary: 'Auto-ranging TRMS, swivel clamp, 3-phase rotation, wireless HUD sync.',
    roiCalls: '~14 calls',
    capabilities: { autoRanging: true, hasClampJaw: true, hasLoZ: true, hasWirelessHudSync: true, has3PhaseRotation: true, maxBatteryMins: 300, calibrationIntervalJobs: 50 }
  },
  {
    id: 'meter_fluke_117',
    name: 'Fluke 117 Electrician DMM (LoZ)',
    brand: 'Fluke',
    tier: 'pro',
    category: 'meter',
    priceUsd: 249,
    zeroLockoutBaselineId: 'meter_klein_mm325',
    speedMultiplier: 1.45,
    summary: 'Low-Z (3 kΩ) mode instantly collapses capacitive ghost voltages.',
    roiCalls: '~9 calls',
    capabilities: { autoRanging: true, hasClampJaw: false, hasLoZ: true, calibrationIntervalJobs: 50 }
  },

  // MANIFOLDS
  {
    id: 'manifold_yj_42004',
    name: 'Yellow Jacket 42004 Analog Manifold',
    brand: 'Yellow Jacket',
    tier: 'baseline',
    category: 'manifold',
    priceUsd: 0,
    zeroLockoutBaselineId: 'manifold_yj_42004',
    speedMultiplier: 1.0,
    summary: '2-valve 3-1/8" analog dials (0–350 / 0–800 psi) + pocket PT chart.',
    capabilities: { hasAutoShSc: false, a2lRated: true }
  },
  {
    id: 'manifold_yj_49975',
    name: 'Yellow Jacket 49975 4-Valve Titan A2L',
    brand: 'Yellow Jacket',
    tier: 'mid',
    category: 'manifold',
    priceUsd: 396,
    zeroLockoutBaselineId: 'manifold_yj_42004',
    speedMultiplier: 1.35,
    summary: '4-valve ball-valve hoses minimize charge loss & speed evacuation.',
    roiCalls: '~18 calls',
    capabilities: { hasAutoShSc: false, a2lRated: true }
  },
  {
    id: 'manifold_fieldpiece_sm482v',
    name: 'Fieldpiece SM482V 4-Port Digital A2L',
    brand: 'Fieldpiece',
    tier: 'pro',
    category: 'manifold',
    priceUsd: 823,
    zeroLockoutBaselineId: 'manifold_yj_42004',
    speedMultiplier: 1.75,
    summary: 'Live automatic SH/SC (Dew/Bubble), built-in micron decay timer, A2L-rated.',
    roiCalls: '~22 calls',
    capabilities: { hasAutoShSc: true, hasWirelessHudSync: true, a2lRated: true, maxBatteryMins: 300 }
  },

  // DRIVERS & HAND TOOLS
  {
    id: 'driver_manual_5_16',
    name: 'Manual 5/16" & 1/4" Nut Driver Set',
    brand: 'Klein Tools',
    tier: 'baseline',
    category: 'driver',
    priceUsd: 0,
    zeroLockoutBaselineId: 'driver_manual_5_16',
    speedMultiplier: 1.0,
    summary: 'Manual hex screw removal (1.2 s/screw). Handles every cabinet panel.',
    capabilities: {}
  },
  {
    id: 'driver_milwaukee_m12',
    name: 'Milwaukee M12 FUEL 3453-20 Impact',
    brand: 'Milwaukee',
    tier: 'pro',
    category: 'driver',
    priceUsd: 149,
    zeroLockoutBaselineId: 'driver_manual_5_16',
    speedMultiplier: 3.4,
    summary: '3,600 RPM Tri-LED impact driver (0.35 s/screw — 70% faster panel teardown).',
    roiCalls: '~6 calls',
    capabilities: { maxBatteryMins: 120 }
  },
  {
    id: 'wrench_adjustable',
    name: 'Adjustable Service Wrench & Core Tool',
    brand: 'Trade Standard',
    tier: 'baseline',
    category: 'wrench',
    priceUsd: 0,
    zeroLockoutBaselineId: 'wrench_adjustable',
    speedMultiplier: 1.0,
    summary: 'Services 1/4" SAE flares, service valve stems, and Schrader cores.',
    capabilities: {}
  },
  {
    id: 'wrench_knipex_cobra',
    name: 'Knipex Cobra 87 01 180 7" Pliers',
    brand: 'Knipex',
    tier: 'mid',
    category: 'wrench',
    priceUsd: 37,
    zeroLockoutBaselineId: 'wrench_adjustable',
    speedMultiplier: 1.3,
    summary: 'Push-button bite prevents rounded brass flare nuts.',
    capabilities: {}
  },

  // LEAK DETECTION & THERMAL
  {
    id: 'leak_big_blu',
    name: 'Big Blu Soap Bubbles + Flashlight',
    brand: 'Refrigeration Technologies',
    tier: 'baseline',
    category: 'leak_detector',
    priceUsd: 0,
    zeroLockoutBaselineId: 'leak_big_blu',
    speedMultiplier: 1.0,
    summary: 'Pinpoints accessible flares, Schrader cores & gas unions.',
    capabilities: { a2lRated: true, a3Rated: true }
  },
  {
    id: 'leak_fieldpiece_dr58',
    name: 'Fieldpiece DR58 Heated Diode Detector',
    brand: 'Fieldpiece',
    tier: 'mid',
    category: 'leak_detector',
    priceUsd: 375,
    zeroLockoutBaselineId: 'leak_big_blu',
    speedMultiplier: 1.5,
    summary: '0.03 oz/yr sensitivity with steady audible alarm & A2L rating.',
    capabilities: { a2lRated: true, sensorLifeHours: 300, maxBatteryMins: 180 }
  },
  {
    id: 'thermal_flir_edge_pro',
    name: 'FLIR ONE Edge Pro Thermal Camera',
    brand: 'FLIR',
    tier: 'pro',
    category: 'thermal',
    priceUsd: 529,
    zeroLockoutBaselineId: 'leak_big_blu',
    speedMultiplier: 1.8,
    summary: '160×120 Ironbow IR overlay instantly exposes hot pitted contactors & drier ΔT.',
    roiCalls: '~15 calls',
    capabilities: { hasThermalOverlay: true, maxBatteryMins: 150 }
  },

  // RECOVERY, VACUUM & NITROGEN
  {
    id: 'recovery_loaner',
    name: 'Shop-Loaner A2L/A3 Recovery Machine',
    brand: 'Shop Loaner',
    tier: 'baseline',
    category: 'recovery',
    priceUsd: 0,
    loanerFeePerJobUsd: 15,
    zeroLockoutBaselineId: 'recovery_loaner',
    speedMultiplier: 1.0,
    summary: '0.25 lb/min A2L/A3-rated loaner ($15/job fee). Zero lockout!',
    capabilities: { a2lRated: true, a3Rated: true }
  },
  {
    id: 'recovery_fieldpiece_mr45',
    name: 'Fieldpiece MR45 1 HP A2L Recovery',
    brand: 'Fieldpiece',
    tier: 'pro',
    category: 'recovery',
    priceUsd: 1175,
    zeroLockoutBaselineId: 'recovery_loaner',
    speedMultiplier: 2.5,
    summary: 'Brushless DC A2L recovery eliminates $15 loaner fee & runs 2.5× faster.',
    capabilities: { a2lRated: true }
  },
  {
    id: 'vacuum_loaner',
    name: 'Shop-Loaner 3 CFM Vacuum Pump',
    brand: 'Shop Loaner',
    tier: 'baseline',
    category: 'vacuum',
    priceUsd: 0,
    loanerFeePerJobUsd: 0,
    zeroLockoutBaselineId: 'vacuum_loaner',
    speedMultiplier: 1.0,
    summary: 'Included with recovery loaner rig. Pulls down below 500 µm.',
    capabilities: { a2lRated: true }
  },
  {
    id: 'vacuum_milwaukee_m18',
    name: 'Milwaukee M18 2941-21 5 CFM Cordless',
    brand: 'Milwaukee',
    tier: 'pro',
    category: 'vacuum',
    priceUsd: 899,
    zeroLockoutBaselineId: 'vacuum_loaner',
    speedMultiplier: 2.4,
    summary: 'Cordless 25 µm ultimate vacuum pump — no extension cords on rooftops.',
    capabilities: { a2lRated: true, maxBatteryMins: 90 }
  },
  {
    id: 'nitrogen_basic',
    name: 'Basic Nitrogen Regulator + Bottle',
    brand: 'Trade Standard',
    tier: 'baseline',
    category: 'nitrogen',
    priceUsd: 0,
    zeroLockoutBaselineId: 'nitrogen_basic',
    speedMultiplier: 1.0,
    summary: 'Supports dry-nitrogen braze purges (3–6 SCFH) & pressure tests.',
    capabilities: {}
  },
  {
    id: 'nitrogen_western_vn500',
    name: 'Western VN-500 N2 Purge/Braze Flowmeter',
    brand: 'Western Enterprises',
    tier: 'mid',
    category: 'nitrogen',
    priceUsd: 196,
    zeroLockoutBaselineId: 'nitrogen_basic',
    speedMultiplier: 1.4,
    summary: 'Preset dial: Purge (25–35 SCFH), Braze (3–6 SCFH), 500 psi Test.',
    capabilities: {}
  },
  {
    id: 'safety_loto_bleed',
    name: 'LOTO Padlock + 20 kΩ / 5W Bleed Resistor',
    brand: 'Trade Safety',
    tier: 'baseline',
    category: 'safety',
    priceUsd: 0,
    zeroLockoutBaselineId: 'safety_loto_bleed',
    speedMultiplier: 1.0,
    summary: 'Personal lockout padlock + safe capacitor discharge resistor.',
    capabilities: {}
  }
];
