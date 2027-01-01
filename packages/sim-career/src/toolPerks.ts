import { ToolCategory, ToolDef } from '@hvac/schema';

export type ToolEquipSlot = ToolCategory;

export type ShopCategoryFilter = 'all' | 'drivers' | 'meters' | 'manifolds' | 'specialty';

export const SHOP_CATEGORY_LABELS: Record<ShopCategoryFilter, string> = {
  all: 'All',
  drivers: 'Drivers',
  meters: 'Meters',
  manifolds: 'Manifolds & Gas',
  specialty: 'Specialty'
};

export function getShopCategoryForTool(tool: ToolDef): Exclude<ShopCategoryFilter, 'all'> {
  if (tool.category === 'driver' || tool.category === 'wrench') return 'drivers';
  if (tool.category === 'meter') return 'meters';
  if (tool.category === 'manifold' || tool.category === 'manometer') return 'manifolds';
  return 'specialty';
}

export const TOOL_PERK_SUMMARIES: Record<string, string> = {
  driver_manual_5_16: 'Baseline 1.2s manual screw speed. Zero-lockout starter driver.',
  driver_ratchet_flip_bit: '~1.6× faster screw removal/install (0.75s) + crisp fast ratchet click SFX.',
  driver_milwaukee_m12: '~3.4× faster cordless screw teardown (0.35s) + M12 brushless impact zip SFX.',
  meter_klein_mm325: 'Manual-ranging True-RMS multimeter (olive LCD). Handles every Day-1 diagnostic.',
  meter_compact_clamp: 'Bright high-contrast cyan-white backlit 3D LCD for dim fryer bays & dusk calls.',
  meter_pro_inrush_clamp: 'Backlit LCD + faster auto-range settle + live compressor/fan Inrush Amps HUD.',
  meter_uei_dl599: 'Auto-ranging wireless clamp with live floating HUD readout.',
  meter_fieldpiece_sc680: 'Backlit LCD, live Inrush Amps, LoZ + floating Wireless Readout Chip anywhere in bay.',
  manifold_yj_42004: 'Analog 2-valve dials — read Bubble/Dew pressures using the Pocket PT Chart.',
  manometer_dual_port_digital: 'Unlocks Pitco 4.0" W.C. gas manifold testing & completes manometer Follow-Up calls.',
  manifold_fieldpiece_sm482v: 'Auto-calculates & displays live SH, SC, and target delta directly on the manifold HUD.',
  leak_big_blu: 'Baseline micro-bubble leak detector for NFPA 54 gas unions & EPA 608 Schrader checks.',
  thermal_flir_edge_pro: 'Unlocks Thermal / FLIR IR camera mode in Career & completes thermal Follow-Up calls.'
};

export interface ResolvedToolPerks {
  driverId: string;
  screwExtractDurationSec: number;
  driverAudioCue: 'ratchet' | 'ratchet_fast' | 'impact';
  driverDockLabel: string;
  meterId: string;
  meterBacklitLcd: boolean;
  meterInrushEnabled: boolean;
  meterFastAutoRange: boolean;
  meterWirelessHud: boolean;
  manifoldId: string;
  manifoldAutoShSc: boolean;
  manometerUnlocked: boolean;
  thermalCameraUnlocked: boolean;
}

export function resolveActiveToolPerks(
  ownedToolIds: readonly string[],
  equippedByCat: Partial<Record<ToolCategory, string>>,
  mode: 'career' | 'sandbox' = 'career'
): ResolvedToolPerks {
  const isSandbox = mode === 'sandbox';

  const rawDriver = equippedByCat.driver ?? 'driver_manual_5_16';
  const driverId = isSandbox || ownedToolIds.includes(rawDriver) ? rawDriver : 'driver_manual_5_16';
  let screwExtractDurationSec = 1.2;
  let driverAudioCue: 'ratchet' | 'ratchet_fast' | 'impact' = 'ratchet';
  let driverDockLabel = '1: Driver';
  if (driverId === 'driver_milwaukee_m12') {
    screwExtractDurationSec = 0.35;
    driverAudioCue = 'impact';
    driverDockLabel = '1: M12 Hex';
  } else if (driverId === 'driver_ratchet_flip_bit') {
    screwExtractDurationSec = 0.75;
    driverAudioCue = 'ratchet_fast';
    driverDockLabel = '1: Ratchet';
  }

  const rawMeter = equippedByCat.meter ?? 'meter_klein_mm325';
  const meterId = isSandbox
    ? 'meter_fieldpiece_sc680'
    : ownedToolIds.includes(rawMeter)
      ? rawMeter
      : 'meter_klein_mm325';

  const meterBacklitLcd =
    meterId === 'meter_compact_clamp' ||
    meterId === 'meter_pro_inrush_clamp' ||
    meterId === 'meter_fieldpiece_sc680';
  const meterInrushEnabled =
    meterId === 'meter_pro_inrush_clamp' || meterId === 'meter_fieldpiece_sc680';
  const meterFastAutoRange =
    meterId === 'meter_compact_clamp' ||
    meterId === 'meter_pro_inrush_clamp' ||
    meterId === 'meter_fieldpiece_sc680' ||
    meterId === 'meter_uei_dl599' ||
    meterId === 'meter_fluke_117';
  const meterWirelessHud =
    isSandbox || meterId === 'meter_fieldpiece_sc680' || meterId === 'meter_uei_dl599';

  const rawManifold = equippedByCat.manifold ?? 'manifold_yj_42004';
  const manifoldId = isSandbox
    ? 'manifold_fieldpiece_sm482v'
    : ownedToolIds.includes(rawManifold)
      ? rawManifold
      : 'manifold_yj_42004';
  const manifoldAutoShSc = isSandbox || manifoldId === 'manifold_fieldpiece_sm482v';

  const manometerUnlocked = isSandbox || ownedToolIds.includes('manometer_dual_port_digital');
  const thermalCameraUnlocked =
    isSandbox ||
    (ownedToolIds.includes('thermal_flir_edge_pro') &&
      (!equippedByCat.thermal || equippedByCat.thermal === 'thermal_flir_edge_pro'));

  return {
    driverId,
    screwExtractDurationSec,
    driverAudioCue,
    driverDockLabel,
    meterId,
    meterBacklitLcd,
    meterInrushEnabled,
    meterFastAutoRange,
    meterWirelessHud,
    manifoldId,
    manifoldAutoShSc,
    manometerUnlocked,
    thermalCameraUnlocked
  };
}
