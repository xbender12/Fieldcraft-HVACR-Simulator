import {
  ApplianceDef,
  ApplianceKind,
  AppliancePluginMeta,
  FaultSpec,
  getApplianceKind
} from '@hvac/schema';
import { CARRIER_24SCA436_DEF, CARRIER_24SCA536_DEF } from './appliances/carrierSplitAc.js';
import { PITCO_SG14_DEF } from './appliances/pitcoSg14.js';
import { WALKIN_COOLER_DEF } from './appliances/walkinCooler.js';
import { SPLIT_AC_FAULTS } from './faults/splitAcFaults.js';
import { PITCO_SG14_FAULTS } from './faults/pitcoSg14Faults.js';
import { WALKIN_COOLER_FAULTS } from './faults/walkinCoolerFaults.js';

export interface AppliancePluginEntry extends AppliancePluginMeta {
  applianceDef: ApplianceDef;
  faults: readonly FaultSpec[];
}

export const APPLIANCE_PLUGIN_REGISTRY: Record<ApplianceKind, AppliancePluginEntry> = {
  carrier_24sca536: {
    kind: 'carrier_24sca536',
    applianceIds: [CARRIER_24SCA536_DEF.id, CARRIER_24SCA436_DEF.id],
    displayName: CARRIER_24SCA536_DEF.displayName,
    schematicType: 'ac_240v_24v',
    allowedToolCategories: [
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
    ],
    supportsManifold: true,
    supportsRefrigerant: true,
    supportsOutdoorEnvironment: true,
    defaultWorkPreset: 'electrical',
    cameraPresets: CARRIER_24SCA536_DEF.cameraPresets,
    applianceDef: CARRIER_24SCA536_DEF,
    faults: SPLIT_AC_FAULTS
  },
  pitco_sg14: {
    kind: 'pitco_sg14',
    applianceIds: [PITCO_SG14_DEF.id],
    displayName: PITCO_SG14_DEF.displayName,
    schematicType: 'dc_millivolt',
    allowedToolCategories: ['bag', 'meter', 'manometer', 'driver', 'wrench', 'leak_detector', 'thermal'],
    supportsManifold: false,
    supportsRefrigerant: false,
    supportsOutdoorEnvironment: false,
    defaultWorkPreset: 'control_bay',
    cameraPresets: PITCO_SG14_DEF.cameraPresets,
    applianceDef: PITCO_SG14_DEF,
    faults: PITCO_SG14_FAULTS
  },
  walkin_cooler: {
    kind: 'walkin_cooler',
    applianceIds: [WALKIN_COOLER_DEF.id],
    displayName: WALKIN_COOLER_DEF.displayName,
    schematicType: 'ac_208v_pumpdown',
    allowedToolCategories: [
      'bag',
      'meter',
      'manifold',
      'driver',
      'wrench',
      'leak_detector',
      'recovery',
      'vacuum',
      'nitrogen',
      'thermal',
      'safety'
    ],
    supportsManifold: true,
    supportsRefrigerant: true,
    supportsOutdoorEnvironment: true,
    defaultWorkPreset: 'exterior',
    cameraPresets: WALKIN_COOLER_DEF.cameraPresets,
    applianceDef: WALKIN_COOLER_DEF,
    faults: WALKIN_COOLER_FAULTS
  }
};

export function getAppliancePlugin(applianceIdOrKind: string): AppliancePluginEntry {
  if (applianceIdOrKind in APPLIANCE_PLUGIN_REGISTRY) {
    return APPLIANCE_PLUGIN_REGISTRY[applianceIdOrKind as ApplianceKind];
  }
  for (const entry of Object.values(APPLIANCE_PLUGIN_REGISTRY)) {
    if (entry.applianceIds.includes(applianceIdOrKind)) {
      return entry;
    }
  }
  return APPLIANCE_PLUGIN_REGISTRY[getApplianceKind(applianceIdOrKind)];
}
