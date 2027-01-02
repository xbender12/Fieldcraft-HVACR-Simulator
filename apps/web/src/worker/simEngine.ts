import {
  ApplianceKind,
  BlackBoxEvent,
  CareerCalendarState,
  CARRIER_SWAP_PART_KEYS_LIST,
  FryerSnapshot,
  getApplianceKind,
  InvoiceBreakdown,
  JobTicket,
  KitchenLayoutPreset,
  MeterMode,
  PhysicalPartState,
  PITCO_DIAGNOSTIC_THRESHOLDS,
  PITCO_SWAP_PART_KEYS,
  PitcoGasKnobState,
  PitcoSwapPartKey,
  RefrigerantId,
  SafetyStrikeEvent,
  ScenarioEnvironmentConfig,
  SignOffGate,
  SignOffGateItem,
  SimCommand,
  SimSnapshot,
  SwappablePartKey,
  ToolCategory,
  WALKIN_DIAGNOSTIC_THRESHOLDS,
  WALKIN_SWAP_PART_KEYS,
  WALKIN_TERMINAL_IDS,
  WalkinCondenserPlacement,
  WalkinLadderState,
  WalkinLadderType,
  WalkinSnapshot,
  WalkinSwapPartKey,
  WorkmanshipManifest,
  YardLayoutPreset
} from '@hvac/schema';
import {
  APPLIANCE_PLUGIN_REGISTRY,
  getAppliancePlugin,
  ONBOARDING_TICKETS,
  PITCO_SG14_FAULTS,
  SPLIT_AC_FAULTS,
  TOOL_CATALOG,
  WALKIN_COOLER_FAULTS
} from '@hvac/catalog';
import {
  calculateJobInvoice,
  createFollowUpTicketRecord,
  createSeededRng,
  defaultDateLabelForSeason,
  deriveAccessCode,
  generatePropertyLot,
  generateScenarioEnvironment,
  isDateLabelConsistentWithSeason,
  KITCHEN_LAYOUT_PRESETS,
  normalizeSeedCode,
  TUTORIAL_FIXED_ENVIRONMENTS,
  YARD_LAYOUT_PRESETS
} from '@hvac/sim-career';
import {
  CondenserElectricalParams,
  createDefaultCondenserElectricalParams,
  createDefaultPitcoWireStates,
  createDefaultWalkinElectricalParams,
  evaluateMeter,
  evaluatePitcoMeter,
  evaluateWalkinMeter,
  PITCO_PART_TERMINALS,
  PITCO_PART_WIRES,
  PITCO_WIRE_ENDPOINT_SPECS,
  PITCO_WIRE_IDS,
  PitcoMillivoltCircuitParams,
  PitcoMillivoltCircuitResult,
  PitcoWireId,
  PitcoWireState,
  solveCondenserElectrical,
  solvePitcoMillivoltCircuit,
  solveWalkinElectrical,
  WalkinElectricalParams,
  WalkinElectricalResult,
  WIRE_ENDPOINT_SPECS
} from '@hvac/sim-electrical';
import {
  asWalkinRefrigerant,
  canResetHiLimit,
  createDefaultWalkinFaults,
  createInitialOilVatState,
  createInitialVaporCycleState,
  createInitialWalkinCoolerState,
  HI_LIMIT_RESET_TEMP_F,
  OilVatState,
  OilVatStepResult,
  stepOilVat,
  stepVaporCycle,
  stepWalkinCooler,
  VaporCycleFaults,
  VaporCycleState,
  WalkinCoolerFaults,
  WalkinCoolerState
} from '@hvac/sim-thermo';

const FAULT_MAP = new Map(SPLIT_AC_FAULTS.map((f) => [f.id, f]));
const PITCO_FAULT_MAP = new Map(PITCO_SG14_FAULTS.map((f) => [f.id, f]));
const WALKIN_FAULT_MAP = new Map(WALKIN_COOLER_FAULTS.map((f) => [f.id, f]));
const TOOL_MAP = new Map(TOOL_CATALOG.map((t) => [t.id, t]));

const CARRIER_FAULT_ID_SET = new Set(SPLIT_AC_FAULTS.map((f) => f.id));
const PITCO_FAULT_ID_SET = new Set(PITCO_SG14_FAULTS.map((f) => f.id));
const WALKIN_FAULT_ID_SET = new Set(WALKIN_COOLER_FAULTS.map((f) => f.id));
const PITCO_WIRE_ID_SET = new Set<string>(PITCO_WIRE_IDS);
const CARRIER_SWAP_PART_SET = new Set<string>(CARRIER_SWAP_PART_KEYS_LIST);
const PITCO_SWAP_PART_SET = new Set<string>(PITCO_SWAP_PART_KEYS);
const WALKIN_SWAP_PART_SET = new Set<string>(WALKIN_SWAP_PART_KEYS);
const WALKIN_VALID_NODE_SET = new Set<string>(WALKIN_TERMINAL_IDS);
const WALKIN_WIRE_ID_SET = new Set<string>([
  'WIRE_COMP',
  'WIRE_CFAN',
  'WIRE_EFAN',
  'WIRE_SOL',
  'WIRE_L1',
  'WIRE_BUNDLE_L1_L2'
]);
const WALKIN_PART_DISPLAY_NAMES: Record<WalkinSwapPartKey, string> = {
  evap_fan_motor: 'Evaporator Fan Motor (208/230V)',
  txv_valve: 'Sporlan Medium-Temp TXV Valve',
  solenoid_valve: 'Liquid-Line Solenoid Valve (240V Coil)',
  room_thermostat: 'Ranco Medium-Temp Room Thermostat',
  defrost_timer: 'Paragon 8145 Defrost Time Clock',
  walkin_compressor: 'Scroll Condensing Compressor (208/230V)',
  condenser_fan_motor: 'Outdoor Condenser Fan Motor',
  walkin_contactor: '3-Pole 30A Definite-Purpose Contactor',
  walkin_start_kit: 'Compressor Hard-Start Kit (25 µF)',
  dual_pressure_control: 'Johnson P70 Dual Pressure Control (HPC/LPC)'
};
const WALKIN_BRAND_NAMES = ['Kolpak Polar-Pak', 'Heatcraft Bohn', 'True Walk-In', 'Master-Bilt'];
const PITCO_FUEL_SIDE_PARTS = new Set<PitcoSwapPartKey>(['thermopile', 'gas_valve']);
const PITCO_PART_DISPLAY_NAMES: Record<PitcoSwapPartKey, string> = {
  thermopile: 'Pitco 60125501 750 mV Thermopile',
  hi_limit: 'Pitco PP10084 450°F Manual-Reset Hi-Limit',
  operating_tstat: 'Pitco P5047588 Operating Thermostat (200–400°F)',
  gas_valve: 'Robertshaw 7000MVRLC Millivolt Gas Valve',
  drain_switch: 'Drain-Valve Safety Interlock Switch'
};
const YARD_LAYOUT_PRESET_SET = new Set<string>(YARD_LAYOUT_PRESETS);
const KITCHEN_LAYOUT_PRESET_SET = new Set<string>(KITCHEN_LAYOUT_PRESETS);

const YARD_PLACEMENT_SLOTS: Record<YardLayoutPreset, string> = {
  open_patio: 'pad_center',
  side_yard_alley: 'alley_center',
  left_corner_alcove: 'alcove_left',
  right_breezeway_shrubs: 'breezeway_right'
};

const KITCHEN_PLACEMENT_SLOTS: Record<KitchenLayoutPreset, string> = {
  wide_chain_cookline: 'cookline_center',
  tight_diner_corner: 'corner_left',
  cluttered_prep_alcove: 'prep_alcove'
};

const PITCO_VALID_NODE_SET = new Set([
  'TP',
  'TH_TP',
  'TH',
  'HL_1',
  'HL_2',
  'DRAIN_1',
  'DRAIN_2',
  'TSTAT_1',
  'TSTAT_2'
]);

const CARRIER_ONLY_COMMANDS = new Set<SimCommand['type']>([
  'SET_REFRIGERANT',
  'MANIFOLD_CONNECT',
  'MANIFOLD_PURGE',
  'START_RECOVERY',
  'START_VACUUM',
  'START_VACUUM_DECAY',
  'ADD_REFRIGERANT',
  'VENT_REFRIGERANT',
  'CLEAN_CONDENSER',
  'REPLACE_PART',
  'DISCHARGE_CAPACITOR',
  'TEST_CAP_INSULATED_SHORT',
  'TOGGLE_DISCONNECT',
  'TOGGLE_LOTO',
  'TOGGLE_THERMOSTAT_Y',
  'TOGGLE_JUMPER',
  'CLEAR_JUMPERS',
  'REMOVE_SCREW',
  'INSTALL_SCREW',
  'TOGGLE_PANEL'
]);

const PITCO_ONLY_COMMANDS = new Set<SimCommand['type']>([
  'TOGGLE_FRYER_DOOR',
  'TOGGLE_GAS_SUPPLY',
  'SET_GAS_KNOB',
  'HOLD_PILOT_IGNITE',
  'SET_FRYER_TSTAT_TEMP',
  'RESET_HI_LIMIT',
  'TOGGLE_DRAIN_VALVE',
  'REPLACE_FRYER_PART'
]);

  const WALKIN_ONLY_COMMANDS = new Set<SimCommand['type']>([
  'TOGGLE_WALKIN_DOOR',
  'TOGGLE_WALKIN_PANEL',
  'SET_WALKIN_SETPOINT',
  'SET_WALKIN_DEFROST_MODE',
  'ADJUST_WALKIN_TXV',
  'ADJUST_WALKIN_PRESSURE_CTRL',
  'RESET_WALKIN_HPC',
  'DEICE_EVAP_COIL',
  'CLEAN_WALKIN_CONDENSER',
  'REPLACE_WALKIN_PART',
  'GRAB_EXTENSION_LADDER',
  'PLACE_EXTENSION_LADDER',
  'CLIMB_TO_ROOF',
  'INSPECT_DECOY_UNIT'
]);

export interface WorkerCommandCheck {
  allowed: boolean;
  reason?: string;
}

export interface WorkerApplianceAdapter {
  readonly kind: ApplianceKind;
  readonly leadCheckNode: string;
  initState: (s: WorkerState) => void;
  recompute: (s: WorkerState, dtSec: number, immediateThermo: boolean) => void;
  resetForTicket: (s: WorkerState) => void;
  getFaultLabel: (faultId: string) => string;
  isToolAllowed: (toolId: string | null) => boolean;
  isCommandAllowed: (cmd: SimCommand) => WorkerCommandCheck;
}

function isToolAllowedForKind(kind: ApplianceKind, toolId: string | null): boolean {
  if (toolId === null) return true;
  const tool = TOOL_MAP.get(toolId);
  if (!tool) return false;
  const plugin = APPLIANCE_PLUGIN_REGISTRY[kind];
  return plugin.allowedToolCategories.includes(tool.category);
}

function resetCommonWorkspaceState(s: WorkerState): void {
  s.activeToolId = null;
  s.redNode = null;
  s.blackNode = null;
  s.clampedWireId = null;
  s.meterFuseBlown = false;
  s.bagPlaced = false;
  s.bagOpen = false;
  s.quickPocketToolIds = [];
  s.leftInUnitToolIds.clear();
  s.heldWireId = null;
  s.heldWireEnd = null;
  s.safetyStrikes = 0;
  s.lastSafetyStrike = null;
  s.safetyGameOver = false;
  s.pendingBlackBox = null;
  s.pendingInvoice = null;
  s.thermoState.manifoldConnected.suction = false;
  s.thermoState.manifoldConnected.liquid = false;
  s.thermoState.manifoldConnected.purged = false;
  s.thermoState.manifoldConnected.recoveryRunning = false;
  s.thermoState.manifoldConnected.vacuumRunning = false;
  s.thermoState.manifoldConnected.vacuumDecayActive = false;
}

const WORKER_APPLIANCE_ADAPTERS: Record<ApplianceKind, WorkerApplianceAdapter> = {
  carrier_24sca536: {
    kind: 'carrier_24sca536',
    leadCheckNode: 'L1',
    resetForTicket(s) {
      resetCommonWorkspaceState(s);
      s.meterMode = 'VAC_600';
      s.fryer = null;
      s.elec.activeJumpers = [];
      s.physicalParts = createDefaultPhysicalParts();
    },
    initState(s) {
      applyFaultMutations(s);
      recomputeCarrier(s, 0.1, true);
      // Pre-warm thermo cycle slightly if disconnect & tstat start closed
      for (let i = 0; i < 18; i++) {
        recomputeCarrier(s, 1.0, false);
      }
    },
    recompute(s, dtSec, immediateThermo) {
      recomputeCarrier(s, dtSec, immediateThermo);
    },
    getFaultLabel(faultId) {
      return FAULT_MAP.get(faultId)?.title ?? faultId;
    },
    isToolAllowed(toolId) {
      return isToolAllowedForKind('carrier_24sca536', toolId);
    },
    isCommandAllowed(cmd) {
      if (WALKIN_ONLY_COMMANDS.has(cmd.type)) {
        return {
          allowed: false,
          reason: `Command ${cmd.type} is only supported on the commercial walk-in cooler.`
        };
      }
      if (PITCO_ONLY_COMMANDS.has(cmd.type)) {
        return {
          allowed: false,
          reason: `Command ${cmd.type} is only supported on the Pitco SG14 gas fryer.`
        };
      }
      if (cmd.type === 'EQUIP_TOOL' && !isToolAllowedForKind('carrier_24sca536', cmd.toolId)) {
        return {
          allowed: false,
          reason: `Tool ${cmd.toolId} is not supported on ${getAppliancePlugin('carrier_24sca536').displayName}.`
        };
      }
      if (cmd.type === 'SET_METER_PROBES') {
        if (
          (cmd.redNode !== null && PITCO_VALID_NODE_SET.has(cmd.redNode)) ||
          (cmd.blackNode !== null && PITCO_VALID_NODE_SET.has(cmd.blackNode))
        ) {
          return {
            allowed: false,
            reason: `Fryer terminal node (${cmd.redNode ?? ''}/${cmd.blackNode ?? ''}) is not valid on Carrier 24SCA536.`
          };
        }
      }
      if (cmd.type === 'CLAMP_WIRE' && cmd.wireId !== null && PITCO_WIRE_ID_SET.has(cmd.wireId)) {
        return {
          allowed: false,
          reason: `Fryer wire ${cmd.wireId} cannot be clamped on Carrier 24SCA536.`
        };
      }
      if (
        (cmd.type === 'SET_WIRE_STATE' ||
          cmd.type === 'DETACH_WIRE' ||
          cmd.type === 'SELECT_WIRE' ||
          cmd.type === 'LAND_WIRE') &&
        cmd.wireId !== null &&
        PITCO_WIRE_ID_SET.has(cmd.wireId)
      ) {
        return {
          allowed: false,
          reason: `Fryer wire ${cmd.wireId} is not valid on Carrier 24SCA536.`
        };
      }
      if (cmd.type === 'LAND_WIRE' && PITCO_VALID_NODE_SET.has(cmd.targetNodeId)) {
        return {
          allowed: false,
          reason: `Fryer terminal node ${cmd.targetNodeId} is not valid on Carrier 24SCA536.`
        };
      }
      if (cmd.type === 'TOGGLE_FAULT' && cmd.enabled && PITCO_FAULT_ID_SET.has(cmd.faultId)) {
        return {
          allowed: false,
          reason: `Fault ${cmd.faultId} does not apply to Carrier 24SCA536.`
        };
      }
      if (
        (cmd.type === 'STAGE_PART' ||
          cmd.type === 'TOGGLE_MOUNT_SCREW' ||
          cmd.type === 'REMOVE_MOUNTED_PART' ||
          cmd.type === 'INSTALL_STAGED_PART') &&
        !CARRIER_SWAP_PART_SET.has(cmd.part)
      ) {
        return {
          allowed: false,
          reason: `Part ${cmd.part} is a Pitco SG14 component and is not valid on Carrier 24SCA536.`
        };
      }
      return { allowed: true };
    }
  },
  pitco_sg14: {
    kind: 'pitco_sg14',
    leadCheckNode: 'TP',
    resetForTicket(s) {
      resetCommonWorkspaceState(s);
      s.meterMode = 'VDC_2000MV';
      s.physicalParts = createDefaultPhysicalParts();
      s.fryer = createInitialFryerState(s.ticket, s.activeFaultIds, s.environment.ambientTempF);
    },
    initState(s) {
      // Seed inert Carrier snapshots so non-fryer fields are always valid & finite
      s.lastMnaRes = solveCondenserElectrical({ ...s.elec, disconnectClosed: false, thermostatCallY: false });
      s.lastThermoSnap = stepVaporCycle(s.thermoState, {
        dtSec: 0.1,
        compRunning: false,
        compCurrentAmps: 0,
        contactorClosed: false,
        contactorResistanceOhm: 0.02,
        fanRunning: false,
        capHermUf: 45,
        faults: s.faultsThermo,
        hasActiveLeak: false
      });
      recomputePitco(s, 0.1);
    },
    recompute(s, dtSec) {
      recomputePitco(s, dtSec);
    },
    getFaultLabel(faultId) {
      return PITCO_FAULT_MAP.get(faultId)?.title ?? faultId;
    },
    isToolAllowed(toolId) {
      return isToolAllowedForKind('pitco_sg14', toolId);
    },
    isCommandAllowed(cmd) {
      if (WALKIN_ONLY_COMMANDS.has(cmd.type)) {
        return {
          allowed: false,
          reason: `Command ${cmd.type} is only supported on the commercial walk-in cooler.`
        };
      }
      if (CARRIER_ONLY_COMMANDS.has(cmd.type)) {
        return {
          allowed: false,
          reason: `Command ${cmd.type} is not applicable on the Pitco SG14 standing-pilot gas fryer.`
        };
      }
      if (cmd.type === 'EQUIP_TOOL' && !isToolAllowedForKind('pitco_sg14', cmd.toolId)) {
        const toolName = cmd.toolId ? (TOOL_MAP.get(cmd.toolId)?.name ?? cmd.toolId) : '';
        return {
          allowed: false,
          reason: `${toolName} is not used on the Pitco SG14 gas fryer.`
        };
      }
      if (cmd.type === 'SET_METER_PROBES') {
        if (
          (cmd.redNode !== null && !PITCO_VALID_NODE_SET.has(cmd.redNode)) ||
          (cmd.blackNode !== null && !PITCO_VALID_NODE_SET.has(cmd.blackNode))
        ) {
          return {
            allowed: false,
            reason: `Terminal node (${cmd.redNode ?? ''}/${cmd.blackNode ?? ''}) does not exist on Pitco SG14.`
          };
        }
      }
      if (cmd.type === 'CLAMP_WIRE' && cmd.wireId !== null && !PITCO_WIRE_ID_SET.has(cmd.wireId)) {
        return {
          allowed: false,
          reason: `Wire ${cmd.wireId} does not exist on Pitco SG14.`
        };
      }
      if (
        (cmd.type === 'SET_WIRE_STATE' ||
          cmd.type === 'DETACH_WIRE' ||
          cmd.type === 'SELECT_WIRE' ||
          cmd.type === 'LAND_WIRE') &&
        cmd.wireId !== null &&
        !PITCO_WIRE_ID_SET.has(cmd.wireId)
      ) {
        return {
          allowed: false,
          reason: `Wire ${cmd.wireId} does not exist on Pitco SG14.`
        };
      }
      if (cmd.type === 'LAND_WIRE' && !PITCO_VALID_NODE_SET.has(cmd.targetNodeId)) {
        return {
          allowed: false,
          reason: `Terminal node ${cmd.targetNodeId} does not exist on Pitco SG14.`
        };
      }
      if (cmd.type === 'TOGGLE_FAULT' && cmd.enabled && CARRIER_FAULT_ID_SET.has(cmd.faultId)) {
        return {
          allowed: false,
          reason: `Fault ${cmd.faultId} does not apply to Pitco SG14.`
        };
      }
      if (
        (cmd.type === 'STAGE_PART' ||
          cmd.type === 'TOGGLE_MOUNT_SCREW' ||
          cmd.type === 'REMOVE_MOUNTED_PART' ||
          cmd.type === 'INSTALL_STAGED_PART') &&
        !PITCO_SWAP_PART_SET.has(cmd.part)
      ) {
        return {
          allowed: false,
          reason: `Part ${cmd.part} is a Carrier AC component and does not apply to Pitco SG14.`
        };
      }
      return { allowed: true };
    }
  },
  walkin_cooler: {
    kind: 'walkin_cooler',
    leadCheckNode: 'DISC_L1',
    resetForTicket(s) {
      resetCommonWorkspaceState(s);
      s.meterMode = 'VAC_600';
      s.fryer = null;
      s.elec.activeJumpers = [];
      s.elec.disconnectClosed = true;
      s.lotoInstalled = false;
      s.physicalParts = createDefaultPhysicalParts();
      s.walkin = createInitialWalkinRuntime(
        s.ticket,
        s.activeFaultIds,
        s.environment.ambientTempF,
        s.thermoState.elevationFt ?? 0,
        s.environment
      );
      s.thermoState.refrigerant = s.walkin.state.refrigerant;
      s.thermoState.factoryChargeOz = s.walkin.state.factoryChargeOz;
      s.thermoState.chargeOz = s.walkin.state.chargeOz;
    },
    initState(s) {
      s.lastMnaRes = solveCondenserElectrical({ ...s.elec, disconnectClosed: false, thermostatCallY: false });
      s.lastThermoSnap = stepVaporCycle(s.thermoState, {
        dtSec: 0.1,
        compRunning: false,
        compCurrentAmps: 0,
        contactorClosed: false,
        contactorResistanceOhm: 0.02,
        fanRunning: false,
        capHermUf: 45,
        faults: s.faultsThermo,
        hasActiveLeak: false
      });
      if (s.walkin) {
        applyWalkinFaultMutations(s, s.walkin);
        recomputeWalkin(s, 0.2, true);
      }
    },
    recompute(s, dtSec, immediateThermo) {
      recomputeWalkin(s, dtSec, immediateThermo);
    },
    getFaultLabel(faultId) {
      return WALKIN_FAULT_MAP.get(faultId)?.title ?? faultId;
    },
    isToolAllowed(toolId) {
      return isToolAllowedForKind('walkin_cooler', toolId);
    },
    isCommandAllowed(cmd) {
      if (PITCO_ONLY_COMMANDS.has(cmd.type)) {
        return {
          allowed: false,
          reason: `Command ${cmd.type} is only supported on the Pitco SG14 gas fryer.`
        };
      }
      if (cmd.type === 'EQUIP_TOOL' && !isToolAllowedForKind('walkin_cooler', cmd.toolId)) {
        return {
          allowed: false,
          reason: `Tool ${cmd.toolId} is not supported on ${getAppliancePlugin('walkin_cooler').displayName}.`
        };
      }
      if (cmd.type === 'SET_METER_PROBES') {
        if (
          (cmd.redNode !== null && !WALKIN_VALID_NODE_SET.has(cmd.redNode)) ||
          (cmd.blackNode !== null && !WALKIN_VALID_NODE_SET.has(cmd.blackNode))
        ) {
          return {
            allowed: false,
            reason: `Terminal node (${cmd.redNode ?? ''}/${cmd.blackNode ?? ''}) does not exist on the Walk-In Cooler.`
          };
        }
      }
      if (cmd.type === 'CLAMP_WIRE' && cmd.wireId !== null && !WALKIN_WIRE_ID_SET.has(cmd.wireId)) {
        return {
          allowed: false,
          reason: `Wire ${cmd.wireId} does not exist on the Walk-In Cooler.`
        };
      }
      if (cmd.type === 'TOGGLE_FAULT' && cmd.enabled && !WALKIN_FAULT_ID_SET.has(cmd.faultId)) {
        return {
          allowed: false,
          reason: `Fault ${cmd.faultId} does not apply to the Walk-In Cooler.`
        };
      }
      if (
        (cmd.type === 'STAGE_PART' ||
          cmd.type === 'TOGGLE_MOUNT_SCREW' ||
          cmd.type === 'REMOVE_MOUNTED_PART' ||
          cmd.type === 'INSTALL_STAGED_PART') &&
        !WALKIN_SWAP_PART_SET.has(cmd.part)
      ) {
        return {
          allowed: false,
          reason: `Part ${cmd.part} is not a Walk-In Cooler component.`
        };
      }
      return { allowed: true };
    }
  }
};

export function getWorkerApplianceAdapter(applianceIdOrKind: string): WorkerApplianceAdapter {
  const kind: ApplianceKind =
    applianceIdOrKind === 'carrier_24sca536' ||
    applianceIdOrKind === 'pitco_sg14' ||
    applianceIdOrKind === 'walkin_cooler'
      ? applianceIdOrKind
      : getApplianceKind(applianceIdOrKind);
  return WORKER_APPLIANCE_ADAPTERS[kind];
}

interface WalkinRuntimeState {
  faults: WalkinCoolerFaults;
  state: WalkinCoolerState;
  elecParams: WalkinElectricalParams;
  lastElec: WalkinElectricalResult;
  doorOpen: boolean;
  evapGuardRemoved: boolean;
  evapElecOpen: boolean;
  condHoodRemoved: boolean;
  condElecOpen: boolean;
  timerCoverOpen: boolean;
  coilDeiced: boolean;
  condenserCleaned: boolean;
  chargeAddedOz: number;
  brandName: string;
  unitIdTag: string;
  condenserPlacement: WalkinCondenserPlacement;
  ladderType: WalkinLadderType;
  ladderState: WalkinLadderState;
  roofReached: boolean;
  tagWeathered: boolean;
  decoyWarningMsg: string | null;
  lastVacuumMicrons: number;
}

function isWalkinState(s: WorkerState): boolean {
  return getApplianceKind(s.ticket.applianceId) === 'walkin_cooler' && s.walkin !== null;
}

function isWalkinSwapPartKey(part: string): part is WalkinSwapPartKey {
  return WALKIN_SWAP_PART_SET.has(part);
}

function resolveWalkinLotMetadata(
  ticket: JobTicket,
  env?: ScenarioEnvironmentConfig
): {
  brandName: string;
  unitIdTag: string;
  condenserPlacement: WalkinCondenserPlacement;
  ladderType: WalkinLadderType;
  ladderState: WalkinLadderState;
  roofReached: boolean;
  tagWeathered: boolean;
} {
  const isTutorial = Boolean(ticket.isOnboarding) || env?.seedSource === 'tutorial_fixed';
  if (isTutorial) {
    const rng = createSeededRng(`${ticket.ticketId}-${env?.seed ?? 'WIC'}`);
    return {
      brandName: WALKIN_BRAND_NAMES[Math.floor(rng() * WALKIN_BRAND_NAMES.length)] ?? 'Kolpak Polar-Pak',
      unitIdTag: `WIC-${String(100 + Math.floor(rng() * 899))}`,
      condenserPlacement: 'top_mount',
      ladderType: 'fixed_roof_ladder',
      ladderState: 'fixed',
      roofReached: true,
      tagWeathered: false
    };
  }
  const lot = generatePropertyLot({
    seed: env?.propertySeed ?? env?.seed ?? ticket.ticketId,
    lotKind: 'commercial',
    isWalkinCommercial: true,
    condenserPlacement: env?.condenserPlacement,
    ladderType: env?.ladderType,
    districtId: env?.districtId ?? ticket.districtId,
    season: env?.season
  });
  const wl = lot.walkinLayout!;
  return {
    brandName: wl.targetBrandName,
    unitIdTag: wl.targetUnitIdTag,
    condenserPlacement: wl.condenserPlacement,
    ladderType: wl.ladderType,
    ladderState: wl.ladderType === 'fixed_roof_ladder' ? 'fixed' : 'on_van',
    roofReached: false,
    tagWeathered: wl.tagWeathered
  };
}

function createInitialWalkinRuntime(
  ticket: JobTicket,
  activeFaultIds: Set<string>,
  ambientTempF: number,
  elevationFt: number,
  env?: ScenarioEnvironmentConfig
): WalkinRuntimeState {
  const ref = asWalkinRefrigerant(ticket.refrigerantOverride ?? 'R-404A');
  const meta = resolveWalkinLotMetadata(ticket, env);
  const state = createInitialWalkinCoolerState(ref, ambientTempF, elevationFt);
  const elecParams = createDefaultWalkinElectricalParams();
  const faults = createDefaultWalkinFaults();
  const lastElec = solveWalkinElectrical(elecParams);
  if (activeFaultIds.has('wic_evap_coil_iced')) {
    state.evapFrostPct = 88;
  }
  if (activeFaultIds.has('wic_dirty_condenser')) {
    state.condCoilDirtyPct = 82;
  }
  return {
    faults,
    state,
    elecParams,
    lastElec,
    doorOpen: false,
    evapGuardRemoved: false,
    evapElecOpen: false,
    condHoodRemoved: false,
    condElecOpen: false,
    timerCoverOpen: false,
    coilDeiced: false,
    condenserCleaned: false,
    chargeAddedOz: 0,
    brandName: meta.brandName,
    unitIdTag: meta.unitIdTag,
    condenserPlacement: meta.condenserPlacement,
    ladderType: meta.ladderType,
    ladderState: meta.ladderState,
    roofReached: meta.roofReached,
    tagWeathered: meta.tagWeathered,
    decoyWarningMsg: null,
    lastVacuumMicrons: 760000
  };
}

function applyWalkinFaultMutations(s: WorkerState, w: WalkinRuntimeState): void {
  const f = createDefaultWalkinFaults();
  for (const id of s.activeFaultIds) {
    const spec = WALKIN_FAULT_MAP.get(id);
    if (!spec) continue;
    const m = spec.parameterMutations;
    if (m.evapFanFailed) f.evapFanFailed = true;
    if (m.evapCoilIced) f.evapCoilIced = true;
    if (m.roomStatStuckOpen) f.roomStatStuckOpen = true;
    if (m.roomStatStuckClosed) f.roomStatStuckClosed = true;
    if (m.defrostClockDead) f.defrostClockDead = true;
    if (m.defrostStuckActive) f.defrostStuckActive = true;
    if (m.solenoidCoilOpen) f.solenoidCoilOpen = true;
    if (m.solenoidSeatLeaking) f.solenoidSeatLeaking = true;
    if (m.txvStarved) f.txvStarved = true;
    if (m.txvFlooding) f.txvFlooding = true;
    if (m.condenserDirty) f.condenserDirty = true;
    if (m.condFanFailed) f.condFanFailed = true;
    if (m.contactorPitted) f.contactorPitted = true;
    if (m.contactorWelded) f.contactorWelded = true;
    if (m.contactorOpen) f.contactorOpen = true;
    if (m.startKitFailed) f.startKitFailed = true;
    if (m.compressorLocked) f.compressorLocked = true;
    if (m.compressorOpenWinding) f.compressorOpenWinding = true;
    if (m.compressorGrounded) f.compressorGrounded = true;
    if (m.lpcStuckOpen) f.lpcStuckOpen = true;
    if (m.lpcMisadjusted) f.lpcMisadjusted = true;
    if (m.hpcTripped) f.hpcTripped = true;
    if (typeof m.lowChargeOz === 'number') f.lowChargeOz = m.lowChargeOz;
    if (m.drierRestricted) f.drierRestricted = true;
  }
  w.faults = f;
  if (f.hpcTripped) {
    w.state.hpcClosed = false;
  }
  if (!f.evapCoilIced && w.coilDeiced) {
    w.state.evapFrostPct = Math.min(w.state.evapFrostPct, 6);
  }
  if (!f.condenserDirty && w.condenserCleaned) {
    w.state.condCoilDirtyPct = 4;
  }
}

function recomputeWalkin(s: WorkerState, dtSec: number, immediate = false): void {
  const w = s.walkin!;
  const pp = s.physicalParts;
  const evapFanMounted = pp.evap_fan_motor.mountedState !== 'removed';
  const solenoidMounted = pp.solenoid_valve.mountedState !== 'removed';
  const roomStatMounted = pp.room_thermostat.mountedState !== 'removed';
  const timerMounted = pp.defrost_timer.mountedState !== 'removed';
  const compMounted = pp.walkin_compressor.mountedState !== 'removed';
  const condFanMounted = pp.condenser_fan_motor.mountedState !== 'removed';
  const contactorMounted = pp.walkin_contactor.mountedState !== 'removed';
  const startKitMounted = pp.walkin_start_kit.mountedState !== 'removed';
  const dualPressureMounted = pp.dual_pressure_control.mountedState !== 'removed';

  stepWalkinCooler(w.state, {
    dtSec,
    ambientTempF: s.environment.ambientTempF,
    elevationFt: s.thermoState.elevationFt ?? 0,
    disconnectClosed: s.elec.disconnectClosed,
    doorOpen: w.doorOpen,
    faults: w.faults,
    evapFanPowered: evapFanMounted,
    condFanPowered: condFanMounted,
    compressorPowered: compMounted && contactorMounted && dualPressureMounted,
    solenoidCoilIntact: solenoidMounted,
    timerAvailable: timerMounted,
    roomStatAvailable: roomStatMounted,
    immediate
  });

  w.elecParams = {
    disconnectClosed: s.elec.disconnectClosed,
    contactorCoilEnergized: w.state.hpcClosed && w.state.lpcClosed,
    contactorPitted: w.faults.contactorPitted,
    contactorWelded: w.faults.contactorWelded,
    contactorOpen: w.faults.contactorOpen,
    hpcClosed: w.state.hpcClosed,
    lpcClosed: w.state.lpcClosed,
    defrostActive: w.state.defrostActive,
    defrostClockDead: w.faults.defrostClockDead,
    roomStatCalling: w.state.roomStatCalling,
    solenoidCoilOpen: w.faults.solenoidCoilOpen,
    startKitFailed: w.faults.startKitFailed,
    compressorLocked: w.faults.compressorLocked,
    compressorOpenWinding: w.faults.compressorOpenWinding,
    compressorGrounded: w.faults.compressorGrounded,
    compressorLoadFactor: w.state.compressorLoadFactor,
    condFanFailed: w.faults.condFanFailed,
    evapFanFailed: w.faults.evapFanFailed,
    evapFanMounted,
    solenoidMounted,
    roomStatMounted,
    timerMounted,
    compressorMounted: compMounted,
    condFanMounted,
    contactorMounted,
    startKitMounted,
    dualPressureMounted
  };
  w.lastElec = solveWalkinElectrical(w.elecParams);

  // Mirror walk-in thermo values onto shared ThermoSnapshot so ManifoldActor/PT tools stay unified
  s.thermoState.refrigerant = w.state.refrigerant;
  s.thermoState.chargeOz = Math.max(0, w.state.chargeOz - w.faults.lowChargeOz);
  s.thermoState.factoryChargeOz = w.state.factoryChargeOz;
  const effVac = s.thermoState.manifoldConnected.vacuumRunning
    ? Math.max(250, s.thermoState.manifoldConnected.vacuumMicrons - dtSec * 45000)
    : w.state.vacuumMicrons;
  s.thermoState.manifoldConnected.vacuumMicrons = effVac;
  w.state.vacuumMicrons = effVac;

  const evalRes = evaluateWalkinMeter(
    w.lastElec,
    w.elecParams,
    s.meterMode,
    s.redNode,
    s.blackNode,
    s.clampedWireId,
    s.meterFuseBlown
  );
  s.lastMeterRes = evalRes;
  if (evalRes.fuseJustBlew) {
    s.meterFuseBlown = true;
    s.pendingBlackBox = evalRes.blackBoxEvent;
    s.safetyViolations.push('Live-Ω meter fuse rupture (Walk-In 240V)');
    pushMsg(s, 'POP! Ceramic meter fuse ruptured on live 240V walk-in circuit!');
  }

  checkOnboardingMilestones(s);
}

function buildWalkinSnapshot(s: WorkerState, w: WalkinRuntimeState): WalkinSnapshot {
  const solEnergized =
    s.elec.disconnectClosed &&
    !w.state.defrostActive &&
    w.state.roomStatCalling &&
    !w.faults.solenoidCoilOpen &&
    s.physicalParts.solenoid_valve.mountedState !== 'removed';
  return {
    boxTempF: Math.round(w.state.boxTempF * 10) / 10,
    coilTempF: Math.round(w.state.coilTempF * 10) / 10,
    evapTdF: Math.round((w.state.boxTempF - w.state.coilTempF) * 10) / 10,
    evapFrostPct: Math.round(w.state.evapFrostPct),
    condCoilDirtyPct: Math.round(w.faults.condenserDirty ? Math.max(w.state.condCoilDirtyPct, 78) : w.state.condCoilDirtyPct),
    roomStatSetpointF: w.state.roomStatSetpointF,
    roomStatCalling: w.state.roomStatCalling,
    defrostActive: w.state.defrostActive,
    defrostClockMin: Math.round(w.state.defrostClockMin),
    defrostMotorRunning: s.elec.disconnectClosed && !w.faults.defrostClockDead && s.physicalParts.defrost_timer.mountedState !== 'removed',
    solenoidEnergized: solEnergized,
    solenoidOpen: solEnergized || w.faults.solenoidSeatLeaking,
    pumpDownState: w.state.pumpDownState,
    lpcClosed: w.state.lpcClosed,
    hpcClosed: w.state.hpcClosed,
    lpcCutInPsig: w.state.lpcCutInPsig,
    lpcCutOutPsig: w.state.lpcCutOutPsig,
    hpcCutOutPsig: w.state.hpcCutOutPsig,
    sightGlassState: w.state.sightGlassState,
    txvSuperheatOffsetF: w.state.txvSuperheatOffsetF,
    evapFanRunning: w.lastElec.evapFanAmps > 0.05,
    condFanRunning: w.lastElec.condFanAmps > 0.05,
    compressorRunning: w.lastElec.compAmps > 0.5 && !w.state.compressorOverloadTripped,
    compressorOverloadTripped: w.state.compressorOverloadTripped,
    doorOpen: w.doorOpen,
    evapGuardRemoved: w.evapGuardRemoved,
    evapElecOpen: w.evapElecOpen,
    condHoodRemoved: w.condHoodRemoved,
    condElecOpen: w.condElecOpen,
    timerCoverOpen: w.timerCoverOpen,
    brandName: w.brandName,
    unitIdTag: w.unitIdTag,
    condenserPlacement: w.condenserPlacement,
    ladderType: w.ladderType,
    ladderState: w.ladderState,
    roofReached: w.roofReached,
    targetBrandName: w.brandName,
    targetUnitIdTag: w.unitIdTag,
    tagWeathered: w.tagWeathered,
    decoyWarningMsg: w.decoyWarningMsg,
    surfaceTemps: { ...w.state.surfaceTemps }
  };
}

interface FryerRuntimeState {
  gasSupplyOpen: boolean;
  gasKnob: PitcoGasKnobState;
  pilotHeldSec: number;
  pilotLit: boolean;
  drainValveClosed: boolean;
  doorOpen: boolean;
  gasLeakSoapBubbles: boolean;
  gasFittingsDisturbed: boolean;
  gasLeakSoapChecked: boolean;
  manometerChecked: boolean;
  measuredManifoldWc: number;
  wireStates: Record<string, PitcoWireState>;
  oilVat: OilVatState;
  lastCircuit: PitcoMillivoltCircuitResult;
  lastVatStep: OilVatStepResult;
}

function isPitcoState(s: WorkerState): boolean {
  return getApplianceKind(s.ticket.applianceId) === 'pitco_sg14' && s.fryer !== null;
}

function isPitcoSwapPartKey(part: string): part is PitcoSwapPartKey {
  return PITCO_SWAP_PART_SET.has(part);
}

function getSeatedPitcoWiresForPart(f: FryerRuntimeState, part: PitcoSwapPartKey): PitcoWireId[] {
  if (part === 'thermopile') {
    return PITCO_PART_WIRES.thermopile.filter((wid) => {
      const ws = f.wireStates[wid];
      return !ws || ws.status !== 'detached';
    });
  }
  const partNodes = new Set<string>(PITCO_PART_TERMINALS[part]);
  const remaining: PitcoWireId[] = [];
  for (const wid of PITCO_WIRE_IDS) {
    const spec = PITCO_WIRE_ENDPOINT_SPECS[wid];
    const ws = f.wireStates[wid];
    if (ws && ws.status === 'detached') continue;
    const from = ws?.fromNodeId !== undefined ? ws.fromNodeId : spec.fromDefault;
    const to = ws?.toNodeId !== undefined ? ws.toNodeId : spec.toDefault;
    if ((from && partNodes.has(from)) || (to && partNodes.has(to))) {
      remaining.push(wid);
    }
  }
  return remaining;
}

function buildPitcoCircuitParams(s: WorkerState, f: FryerRuntimeState): PitcoMillivoltCircuitParams {
  const thermopileRemoved = s.physicalParts.thermopile.mountedState === 'removed';
  const gasValveRemoved = s.physicalParts.gas_valve.mountedState === 'removed';
  const hiLimitRemoved = s.physicalParts.hi_limit.mountedState === 'removed';
  const operatingTstatRemoved = s.physicalParts.operating_tstat.mountedState === 'removed';
  const drainSwitchRemoved = s.physicalParts.drain_switch.mountedState === 'removed';
  return {
    gasKnob: f.gasKnob,
    pilotLit: f.pilotLit && f.gasSupplyOpen && !gasValveRemoved,
    weakThermopile: s.activeFaultIds.has('pitco_weak_thermopile'),
    cloggedPilot: s.activeFaultIds.has('pitco_clogged_pilot'),
    hiLimitClosed: !f.oilVat.hiLimitTripped && !hiLimitRemoved,
    drainSwitchClosed: f.drainValveClosed && !s.activeFaultIds.has('pitco_open_drain_switch') && !drainSwitchRemoved,
    tstatClosed: f.oilVat.tstatClosed && !operatingTstatRemoved,
    corrodedSpades: s.activeFaultIds.has('pitco_corroded_spades'),
    mainValveCoilOpen: s.activeFaultIds.has('pitco_failed_gas_valve') || gasValveRemoved,
    wireStates: f.wireStates,
    thermopileRemoved,
    gasValveRemoved,
    hiLimitRemoved,
    operatingTstatRemoved,
    drainSwitchRemoved
  };
}

function computePitcoMiswiredIds(f: FryerRuntimeState): string[] {
  const miswired: string[] = [];
  for (const wid of PITCO_WIRE_IDS) {
    const spec = PITCO_WIRE_ENDPOINT_SPECS[wid];
    const ws = f.wireStates[wid];
    if (!ws || ws.status === 'detached') continue;
    const from = ws.fromNodeId !== undefined ? ws.fromNodeId : spec.fromDefault;
    const to = ws.toNodeId !== undefined ? ws.toNodeId : spec.toDefault;
    if (!from || !to) continue;
    const ok =
      (from === spec.fromDefault && to === spec.toDefault) ||
      (from === spec.toDefault && to === spec.fromDefault);
    if (!ok) miswired.push(wid);
  }
  return miswired;
}

function createInitialFryerState(
  ticket: JobTicket,
  activeFaultIds: Set<string>,
  ambientTempF: number
): FryerRuntimeState {
  const hasTrippedHiLimit = activeFaultIds.has('pitco_tripped_hi_limit');
  const hasWeldedTstat = activeFaultIds.has('pitco_welded_tstat');
  const isFry01 = ticket.ticketId === 'FRY-01';
  const isFry03 = ticket.ticketId === 'FRY-03';
  const hasAnyColdFault =
    activeFaultIds.has('pitco_weak_thermopile') ||
    activeFaultIds.has('pitco_open_tstat') ||
    activeFaultIds.has('pitco_clogged_pilot') ||
    activeFaultIds.has('pitco_corroded_spades') ||
    activeFaultIds.has('pitco_open_drain_switch') ||
    activeFaultIds.has('pitco_failed_gas_valve');

  const initialOilF = hasWeldedTstat || isFry03
    ? 395
    : hasTrippedHiLimit
      ? 412
      : hasAnyColdFault
        ? 110
        : 345;

  const clampedAmbient = Math.max(74, Math.min(104, ambientTempF));
  const oilVat = createInitialOilVatState(initialOilF, clampedAmbient, 350);
  if (hasTrippedHiLimit) {
    oilVat.hiLimitTripped = true;
  }
  if (hasWeldedTstat) {
    oilVat.tstatClosed = true;
  } else if (activeFaultIds.has('pitco_open_tstat')) {
    oilVat.tstatClosed = false;
  }

  return {
    gasSupplyOpen: true,
    gasKnob: isFry01 ? 'PILOT' : 'ON',
    pilotHeldSec: 0,
    pilotLit: !hasTrippedHiLimit,
    drainValveClosed: true,
    doorOpen: false,
    gasLeakSoapBubbles: false,
    gasFittingsDisturbed: false,
    gasLeakSoapChecked: false,
    manometerChecked: false,
    measuredManifoldWc: 0,
    wireStates: createDefaultPitcoWireStates(),
    oilVat,
    lastCircuit: null as unknown as PitcoMillivoltCircuitResult,
    lastVatStep: null as unknown as OilVatStepResult
  };
}

function resolveScenarioEnvironment(
  ticket: JobTicket,
  mode: 'career' | 'sandbox',
  calendar?: CareerCalendarState
): ScenarioEnvironmentConfig {
  if (ticket.environment) {
    const copy = { ...ticket.environment };
    if (!isDateLabelConsistentWithSeason(copy.calendarDateLabel, copy.season)) {
      copy.calendarDateLabel = defaultDateLabelForSeason(copy.season);
    }
    return copy;
  }
  const isTutorialFixed =
    Boolean(ticket.isOnboarding) ||
    Boolean(ticket.isMistakeLab) ||
    ticket.ticketId in TUTORIAL_FIXED_ENVIRONMENTS;
  const seedSource = isTutorialFixed
    ? 'tutorial_fixed'
    : ticket.isDailyChallenge
      ? 'daily_date'
      : mode === 'sandbox'
        ? 'sandbox_rng'
        : 'career_calendar';
  const env = generateScenarioEnvironment({
    applianceId: ticket.applianceId,
    seedSource,
    ticketId: ticket.ticketId,
    seed: ticket.ticketId,
    calendar,
    dateIso: ticket.dailySeedDate,
    cityId: ticket.cityId
  });
  if (!isTutorialFixed && seedSource !== 'daily_date' && Number.isFinite(ticket.ambientTempF)) {
    const isPitco = getApplianceKind(ticket.applianceId) === 'pitco_sg14';
    env.ambientTempF = isPitco
      ? Math.max(74, Math.min(104, Math.round(ticket.ambientTempF)))
      : ticket.cityId
        ? Math.max(10, Math.min(118, Math.round(ticket.ambientTempF)))
        : Math.max(50, Math.min(112, Math.round(ticket.ambientTempF)));
  }
  return env;
}

function applyEnvironmentUpdate(
  s: WorkerState,
  incoming: ScenarioEnvironmentConfig
): void {
  const isPitco = isPitcoState(s);
  const rawTemp = Number.isFinite(incoming.ambientTempF)
    ? incoming.ambientTempF
    : s.environment.ambientTempF;
  const allowExtremeOutdoor =
    !isPitco &&
    Boolean(
      incoming.cityId ||
        incoming.weather === 'snow' ||
        incoming.weather === 'cold_snap' ||
        incoming.weather === 'heatwave'
    );
  const clampedAmbient = isPitco
    ? Math.max(74, Math.min(104, Math.round(rawTemp)))
    : allowExtremeOutdoor
      ? Math.max(10, Math.min(118, Math.round(rawTemp)))
      : Math.max(50, Math.min(115, Math.round(rawTemp)));

  let layoutPreset = incoming.layoutPreset;
  let unitPlacementSlot = incoming.unitPlacementSlot;

  if (isPitco) {
    if (!KITCHEN_LAYOUT_PRESET_SET.has(layoutPreset)) {
      layoutPreset = KITCHEN_LAYOUT_PRESET_SET.has(s.environment.layoutPreset)
        ? s.environment.layoutPreset
        : 'wide_chain_cookline';
      unitPlacementSlot =
        KITCHEN_PLACEMENT_SLOTS[layoutPreset as KitchenLayoutPreset] ?? 'cookline_center';
    } else if (!unitPlacementSlot) {
      unitPlacementSlot =
        KITCHEN_PLACEMENT_SLOTS[layoutPreset as KitchenLayoutPreset] ?? 'cookline_center';
    }
  } else {
    if (!YARD_LAYOUT_PRESET_SET.has(layoutPreset)) {
      layoutPreset = YARD_LAYOUT_PRESET_SET.has(s.environment.layoutPreset)
        ? s.environment.layoutPreset
        : 'open_patio';
      unitPlacementSlot =
        YARD_PLACEMENT_SLOTS[layoutPreset as YardLayoutPreset] ?? 'pad_center';
    } else if (!unitPlacementSlot) {
      unitPlacementSlot =
        YARD_PLACEMENT_SLOTS[layoutPreset as YardLayoutPreset] ?? 'pad_center';
    }
  }

  const season = incoming.season;
  const calendarDateLabel = isDateLabelConsistentWithSeason(incoming.calendarDateLabel, season)
    ? incoming.calendarDateLabel
    : defaultDateLabelForSeason(season);

  s.environment = {
    ...incoming,
    layoutPreset,
    unitPlacementSlot,
    season,
    ambientTempF: clampedAmbient,
    calendarDateLabel,
    ...(isPitco
      ? {
          cityId: undefined,
          districtId: undefined,
          cityName: undefined,
          elevationFt: undefined
        }
      : {})
  };
  s.thermoState.ambientTempF = clampedAmbient;
  if (!isPitco && typeof incoming.elevationFt === 'number' && Number.isFinite(incoming.elevationFt)) {
    const safeElev = Math.max(0, Math.min(6000, Math.round(incoming.elevationFt)));
    s.thermoState.elevationFt = safeElev;
    s.ticket = {
      ...s.ticket,
      elevationFt: safeElev,
      cityId: incoming.cityId ?? s.ticket.cityId,
      districtId: incoming.districtId ?? s.ticket.districtId
    };
  }
  if (isPitco) {
    s.fryer!.oilVat.ambientTempF = clampedAmbient;
  }
  recomputeSimulation(s, 0.2, true);
}

function recomputePitco(s: WorkerState, dtSec: number): void {
  const f = s.fryer!;
  const gasValveRemoved = s.physicalParts.gas_valve.mountedState === 'removed';
  if (!f.gasSupplyOpen || f.gasKnob === 'OFF' || gasValveRemoved) {
    f.pilotLit = false;
  }
  if (f.oilVat.hiLimitTripped && f.gasKnob === 'ON') {
    f.pilotLit = false;
  }

  // First evaluate circuit using previous tstatClosed state
  const circuitParams = buildPitcoCircuitParams(s, f);
  const circuit = solvePitcoMillivoltCircuit(circuitParams);
  f.lastCircuit = circuit;

  const mainBurnersFiring = f.gasSupplyOpen && !gasValveRemoved && circuit.mainValvePullsIn;
  const manifoldPressureInWc = mainBurnersFiring ? PITCO_DIAGNOSTIC_THRESHOLDS.ngManifoldInWc : 0.0;

  // Step oil vat thermal physics
  const vatStep = stepOilVat(f.oilVat, {
    dtSec,
    mainBurnersFiring,
    pilotLit: f.pilotLit && f.gasSupplyOpen && !gasValveRemoved,
    cloggedPilot: s.activeFaultIds.has('pitco_clogged_pilot'),
    weldedTstat: s.activeFaultIds.has('pitco_welded_tstat'),
    openTstat: s.activeFaultIds.has('pitco_open_tstat'),
    manifoldPressureInWc,
    ambientTempF: f.oilVat.ambientTempF
  });
  f.lastVatStep = vatStep;

  if (vatStep.justTrippedHiLimit) {
    f.pilotLit = false;
    pushMsg(
      s,
      `${PITCO_DIAGNOSTIC_THRESHOLDS.hiLimitTripF}°F Hi-Limit (PP10084) TRIPPED! Pilot & main gas killed. Cool oil below ${HI_LIMIT_RESET_TEMP_F}°F before reset.`
    );
  }

  // Re-solve circuit immediately if thermostat or hi-limit state flipped during thermal step
  const nextParams = buildPitcoCircuitParams(s, f);
  f.lastCircuit = solvePitcoMillivoltCircuit(nextParams);

  // Evaluate multimeter against live Pitco DC millivolt MNA network
  const reading = evaluatePitcoMeter(nextParams, {
    mode: s.meterMode,
    redNode: s.redNode,
    blackNode: s.blackNode,
    clampedWireId: s.clampedWireId,
    leadResistanceOhm: 0.2
  });
  s.lastMeterRes = {
    reading,
    fuseJustBlew: false,
    blackBoxEvent: null
  };

  checkOnboardingMilestones(s);
}

function buildFryerSnapshot(s: WorkerState, f: FryerRuntimeState): FryerSnapshot {
  const gasValveRemoved = s.physicalParts.gas_valve.mountedState === 'removed';
  const hiLimitRemoved = s.physicalParts.hi_limit.mountedState === 'removed';
  const operatingTstatRemoved = s.physicalParts.operating_tstat.mountedState === 'removed';
  const drainSwitchRemoved = s.physicalParts.drain_switch.mountedState === 'removed';
  const mainBurnersFiring = f.gasSupplyOpen && !gasValveRemoved && f.lastCircuit.mainValvePullsIn;
  const cloggedPilot = s.activeFaultIds.has('pitco_clogged_pilot');
  const pilotFlameQuality: FryerSnapshot['pilotFlameQuality'] =
    !f.pilotLit || !f.gasSupplyOpen || gasValveRemoved
      ? 'off'
      : cloggedPilot
        ? 'lazy_yellow'
        : 'crisp_blue';

  return {
    gasSupplyOpen: f.gasSupplyOpen,
    gasKnob: f.gasKnob,
    pilotHeldSec: f.pilotHeldSec,
    pilotLit: f.pilotLit && f.gasSupplyOpen && !gasValveRemoved,
    pilotFlameQuality,
    mainBurnersFiring,
    manifoldPressureInWc: mainBurnersFiring ? PITCO_DIAGNOSTIC_THRESHOLDS.ngManifoldInWc : 0.0,
    operatingDialTempF: f.oilVat.operatingDialTempF,
    oilTempF: f.lastVatStep.oilTempF,
    vatOilSmokeLevel: f.lastVatStep.vatOilSmokeLevel,
    oilBoilingActivity: f.lastVatStep.oilBoilingActivity,
    hiLimitTripped: f.oilVat.hiLimitTripped,
    hiLimitClosed: !f.oilVat.hiLimitTripped && !hiLimitRemoved,
    tstatClosed: f.oilVat.tstatClosed && !operatingTstatRemoved,
    drainValveClosed: f.drainValveClosed,
    drainSwitchClosed:
      f.drainValveClosed && !s.activeFaultIds.has('pitco_open_drain_switch') && !drainSwitchRemoved,
    doorOpen: f.doorOpen,
    thermopileOpenCircuitMv: f.lastCircuit.openCircuitMv,
    thermopileLoadedMv: f.lastCircuit.thermopileLoadedMv,
    gasValveCoilMv: f.lastCircuit.gasValveCoilMv,
    hiLimitDropMv: f.lastCircuit.hiLimitDropMv,
    tstatDropMv: f.lastCircuit.tstatDropMv,
    drainSwitchDropMv: f.lastCircuit.drainSwitchDropMv,
    loopCurrentMa: f.lastCircuit.loopCurrentMa,
    gasLeakSoapBubbles: f.gasLeakSoapBubbles,
    gasFittingsDisturbed: f.gasFittingsDisturbed,
    gasLeakSoapChecked: f.gasLeakSoapChecked,
    manometerChecked: f.manometerChecked,
    measuredManifoldWc: f.measuredManifoldWc,
    surfaceTemps: { ...f.lastVatStep.surfaceTemps }
  };
}

interface WorkerState {
  mode: 'career' | 'sandbox';
  ticket: JobTicket;
  calendar?: CareerCalendarState;
  environment: ScenarioEnvironmentConfig;
  activeFaultIds: Set<string>;
  elapsedSimSec: number;
  timeLapse: 1 | 4;
  elec: CondenserElectricalParams;
  thermoState: VaporCycleState;
  faultsThermo: VaporCycleFaults;
  meterMode: MeterMode;
  redNode: string | null;
  blackNode: string | null;
  clampedWireId: string | null;
  meterFuseBlown: boolean;
  capStoredVolts: number;
  capDischargedBeforeTest: boolean;
  capDischargeLegs: {
    hermDischarged: boolean;
    fanDischarged: boolean;
  };
  verifiedPowerOff0v: boolean;
  ownedToolIds: string[];
  equippedByCat: Partial<Record<ToolCategory, string>>;
  bagPlaced: boolean;
  bagOpen: boolean;
  activeToolId: string | null;
  quickPocketToolIds: string[];
  elecPanelRemoved: boolean;
  topGrilleRemoved: boolean;
  fusiteCoverRemoved: boolean;
  disconnectDoorOpen: boolean;
  elecScrewsRemoved: Set<string>;
  topScrewsRemoved: Set<string>;
  lotoInstalled: boolean;
  leftInUnitToolIds: Set<string>;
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
  beforePhotoTaken: boolean;
  diagnosisInspected: boolean;
  thermalInspected: boolean;
  lotoUsedProperly: boolean;
  installedPartIds: string[];
  heldWireId: string | null;
  heldWireEnd: 'from' | 'to' | null;
  physicalParts: Record<SwappablePartKey, PhysicalPartState>;
  safetyStrikes: number;
  lastSafetyStrike: SafetyStrikeEvent | null;
  safetyGameOver: boolean;
  pendingBlackBox: BlackBoxEvent | null;
  statusMessages: string[];
  completedSteps: Set<string>;
  toolCallCounts: Record<string, number>;
  wastedParts: string[];
  safetyViolations: string[];
  liveDeadLive: {
    testedKnownLiveBefore: boolean;
    testedTargetDead: boolean;
    testedKnownLiveAfter: boolean;
    verified: boolean;
  };
  refrigerantAddedLbs: number;
  usedLoanerRecovery: boolean;
  chargeMethodViolation: boolean;
  compLraTimerSec: number;
  capSmokeActive: boolean;
  capBulgeFactor: number;
  contactorArcFlashTimerSec: number;
  prevContactorClosed: boolean;
  fanRpm: number;
  thermoAccumSec: number;
  lastThermoSnap: ReturnType<typeof stepVaporCycle>;
  lastMnaRes: ReturnType<typeof solveCondenserElectrical>;
  lastMeterRes: ReturnType<typeof evaluateMeter>;
  fryer: FryerRuntimeState | null;
  walkin: WalkinRuntimeState | null;
  pendingInvoice: InvoiceBreakdown | null;
}

const ELEC_SCREW_IDS = ['SCREW_ELEC_1', 'SCREW_ELEC_2', 'SCREW_ELEC_3', 'SCREW_ELEC_4'];
const TOP_SCREW_IDS = ['SCREW_TOP_1', 'SCREW_TOP_2', 'SCREW_TOP_3', 'SCREW_TOP_4'];

function pushMsg(s: WorkerState, msg: string): void {
  s.statusMessages = [msg, ...s.statusMessages].slice(0, 6);
}

function createDefaultPhysicalParts(): Record<SwappablePartKey, PhysicalPartState> {
  return {
    fuse_3a: {
      mountedState: 'original',
      stagedNew: false,
      mountingScrewsRemoved: [],
      requiredMountingScrews: []
    },
    cap_dual: {
      mountedState: 'original',
      stagedNew: false,
      mountingScrewsRemoved: [],
      requiredMountingScrews: ['CAP_STRAP_1']
    },
    contactor: {
      mountedState: 'original',
      stagedNew: false,
      mountingScrewsRemoved: [],
      requiredMountingScrews: ['CON_MOUNT_1', 'CON_MOUNT_2']
    },
    fan_motor: {
      mountedState: 'original',
      stagedNew: false,
      mountingScrewsRemoved: [],
      requiredMountingScrews: ['FAN_MOUNT_1', 'FAN_MOUNT_2', 'FAN_MOUNT_3', 'FAN_MOUNT_4']
    },
    thermopile: {
      mountedState: 'original',
      stagedNew: false,
      mountingScrewsRemoved: [],
      requiredMountingScrews: []
    },
    hi_limit: {
      mountedState: 'original',
      stagedNew: false,
      mountingScrewsRemoved: [],
      requiredMountingScrews: []
    },
    operating_tstat: {
      mountedState: 'original',
      stagedNew: false,
      mountingScrewsRemoved: [],
      requiredMountingScrews: []
    },
    gas_valve: {
      mountedState: 'original',
      stagedNew: false,
      mountingScrewsRemoved: [],
      requiredMountingScrews: []
    },
    drain_switch: {
      mountedState: 'original',
      stagedNew: false,
      mountingScrewsRemoved: [],
      requiredMountingScrews: []
    },
    evap_fan_motor: {
      mountedState: 'original',
      stagedNew: false,
      mountingScrewsRemoved: [],
      requiredMountingScrews: []
    },
    txv_valve: {
      mountedState: 'original',
      stagedNew: false,
      mountingScrewsRemoved: [],
      requiredMountingScrews: []
    },
    solenoid_valve: {
      mountedState: 'original',
      stagedNew: false,
      mountingScrewsRemoved: [],
      requiredMountingScrews: []
    },
    room_thermostat: {
      mountedState: 'original',
      stagedNew: false,
      mountingScrewsRemoved: [],
      requiredMountingScrews: []
    },
    defrost_timer: {
      mountedState: 'original',
      stagedNew: false,
      mountingScrewsRemoved: [],
      requiredMountingScrews: []
    },
    walkin_compressor: {
      mountedState: 'original',
      stagedNew: false,
      mountingScrewsRemoved: [],
      requiredMountingScrews: []
    },
    condenser_fan_motor: {
      mountedState: 'original',
      stagedNew: false,
      mountingScrewsRemoved: [],
      requiredMountingScrews: []
    },
    walkin_contactor: {
      mountedState: 'original',
      stagedNew: false,
      mountingScrewsRemoved: [],
      requiredMountingScrews: []
    },
    walkin_start_kit: {
      mountedState: 'original',
      stagedNew: false,
      mountingScrewsRemoved: [],
      requiredMountingScrews: []
    },
    dual_pressure_control: {
      mountedState: 'original',
      stagedNew: false,
      mountingScrewsRemoved: [],
      requiredMountingScrews: []
    }
  };
}

function clonePhysicalParts(
  parts: Record<SwappablePartKey, PhysicalPartState>
): Record<SwappablePartKey, PhysicalPartState> {
  const cloneOne = (p: PhysicalPartState): PhysicalPartState => ({
    mountedState: p.mountedState,
    stagedNew: p.stagedNew,
    mountingScrewsRemoved: [...p.mountingScrewsRemoved],
    requiredMountingScrews: [...p.requiredMountingScrews]
  });
  return {
    fuse_3a: cloneOne(parts.fuse_3a),
    cap_dual: cloneOne(parts.cap_dual),
    contactor: cloneOne(parts.contactor),
    fan_motor: cloneOne(parts.fan_motor),
    thermopile: cloneOne(parts.thermopile),
    hi_limit: cloneOne(parts.hi_limit),
    operating_tstat: cloneOne(parts.operating_tstat),
    gas_valve: cloneOne(parts.gas_valve),
    drain_switch: cloneOne(parts.drain_switch),
    evap_fan_motor: cloneOne(parts.evap_fan_motor),
    txv_valve: cloneOne(parts.txv_valve),
    solenoid_valve: cloneOne(parts.solenoid_valve),
    room_thermostat: cloneOne(parts.room_thermostat),
    defrost_timer: cloneOne(parts.defrost_timer),
    walkin_compressor: cloneOne(parts.walkin_compressor),
    condenser_fan_motor: cloneOne(parts.condenser_fan_motor),
    walkin_contactor: cloneOne(parts.walkin_contactor),
    walkin_start_kit: cloneOne(parts.walkin_start_kit),
    dual_pressure_control: cloneOne(parts.dual_pressure_control)
  };
}

function stageSwappablePart(s: WorkerState, part: SwappablePartKey): void {
  const pp = s.physicalParts[part];
  pp.stagedNew = true;
  if (part !== 'fan_motor' && !s.bagPlaced) {
    s.bagPlaced = true;
  }
  const names: Record<SwappablePartKey, string> = {
    fuse_3a: '3A ATC Control Fuse',
    cap_dual: '45/5 µF Dual-Run Capacitor',
    contactor: 'Eaton C25CNB130T Contactor',
    fan_motor: '1/5 HP PSC Condenser Fan Motor',
    thermopile: PITCO_PART_DISPLAY_NAMES.thermopile,
    hi_limit: PITCO_PART_DISPLAY_NAMES.hi_limit,
    operating_tstat: PITCO_PART_DISPLAY_NAMES.operating_tstat,
    gas_valve: PITCO_PART_DISPLAY_NAMES.gas_valve,
    drain_switch: PITCO_PART_DISPLAY_NAMES.drain_switch,
    evap_fan_motor: WALKIN_PART_DISPLAY_NAMES.evap_fan_motor,
    txv_valve: WALKIN_PART_DISPLAY_NAMES.txv_valve,
    solenoid_valve: WALKIN_PART_DISPLAY_NAMES.solenoid_valve,
    room_thermostat: WALKIN_PART_DISPLAY_NAMES.room_thermostat,
    defrost_timer: WALKIN_PART_DISPLAY_NAMES.defrost_timer,
    walkin_compressor: WALKIN_PART_DISPLAY_NAMES.walkin_compressor,
    condenser_fan_motor: WALKIN_PART_DISPLAY_NAMES.condenser_fan_motor,
    walkin_contactor: WALKIN_PART_DISPLAY_NAMES.walkin_contactor,
    walkin_start_kit: WALKIN_PART_DISPLAY_NAMES.walkin_start_kit,
    dual_pressure_control: WALKIN_PART_DISPLAY_NAMES.dual_pressure_control
  };
  if (part === 'fan_motor') {
    pushMsg(s, `Fetched fresh ${names[part]} into 3D Staging Holder beside top shroud.`);
  } else {
    pushMsg(
      s,
      pp.mountedState === 'removed'
        ? `Ordered new ${names[part]} into the New Part Box beside your Tool Bag — drag or click it into the glowing green socket.`
        : `Ordered new ${names[part]} into the New Part Box beside your Tool Bag — unplug wires & pull old part first.`
    );
  }
}

const CAP_NODES = new Set(['CAP_C', 'CAP_HERM', 'CAP_FAN']);
const CONTACTOR_NODES = new Set(['L1', 'L2', 'T1', 'T2', 'COIL_A', 'COIL_B']);
const FAN_NODES = new Set(['FAN_C', 'FAN_S', 'FAN_R']);

function triggerSafetyStrike(
  s: WorkerState,
  cause: 'live_240v_contact' | 'charged_capacitor_contact',
  contextText: string
): boolean {
  const next = Math.min(3, s.safetyStrikes + 1) as 1 | 2 | 3;
  s.safetyStrikes = next;
  s.safetyGameOver = next >= 3;
  s.contactorArcFlashTimerSec = 0.35;
  if (cause === 'charged_capacitor_contact') {
    s.capStoredVolts = 0;
    s.capDischargeLegs = { hermDischarged: true, fanDischarged: true };
  }
  const detail =
    cause === 'live_240v_contact'
      ? `240V Live Contact — Pull 60A disconnect and verify 0V first (${contextText})`
      : `Stored Capacitor Charge — Discharge C-HERM-FAN before handling (${contextText})`;
  const title =
    next >= 3
      ? `SAFETY STRIKE 3/3 — JOB TERMINATED`
      : `SAFETY STRIKE ${next}/3 — ${cause === 'live_240v_contact' ? '240V SHOCK' : 'CAPACITOR ARC'}`;
  s.lastSafetyStrike = {
    id: `strike-${next}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    strikeNumber: next,
    cause,
    title,
    detail,
    timestampMs: Date.now()
  };
  s.safetyViolations.push(`${title}: ${detail}`);
  pushMsg(s, `${title}: ${detail}`);
  return true;
}

function checkBareHandSafety(
  s: WorkerState,
  opts: { highVoltage: boolean; touchesCap: boolean; contextText: string }
): boolean {
  if (opts.highVoltage && s.elec.disconnectClosed) {
    triggerSafetyStrike(s, 'live_240v_contact', opts.contextText);
    return false;
  }
  if (opts.touchesCap && s.capStoredVolts > 20) {
    triggerSafetyStrike(s, 'charged_capacitor_contact', opts.contextText);
    return false;
  }
  return true;
}

function computeMiswiredWireIds(s: WorkerState): string[] {
  const miswired: string[] = [];
  for (const [wid, spec] of Object.entries(WIRE_ENDPOINT_SPECS)) {
    const ws = s.elec.wireStates[wid];
    if (!ws || ws.status === 'detached') continue;
    const f = ws.fromNodeId !== undefined ? ws.fromNodeId : spec.fromDefault;
    const t = ws.toNodeId !== undefined ? ws.toNodeId : spec.toDefault;
    if (!f || !t) continue;
    if (f.startsWith('STAGE_') || t.startsWith('STAGE_')) continue;
    const ok =
      (f === spec.fromDefault && t === spec.toDefault) ||
      (f === spec.toDefault && t === spec.fromDefault);
    if (!ok) miswired.push(wid);
  }
  return miswired;
}

function countStagedWires(s: WorkerState): number {
  let n = 0;
  for (const [wid, spec] of Object.entries(WIRE_ENDPOINT_SPECS)) {
    const ws = s.elec.wireStates[wid];
    if (!ws || ws.status === 'detached') continue;
    const f = ws.fromNodeId !== undefined ? ws.fromNodeId : spec.fromDefault;
    const t = ws.toNodeId !== undefined ? ws.toNodeId : spec.toDefault;
    if ((f && f.startsWith('STAGE_')) || (t && t.startsWith('STAGE_'))) n += 1;
  }
  return n;
}

function countWiresOnNodes(s: WorkerState, nodes: Set<string>): number {
  let n = 0;
  for (const [wid, spec] of Object.entries(WIRE_ENDPOINT_SPECS)) {
    const ws = s.elec.wireStates[wid];
    if (!ws || ws.status === 'detached') continue;
    const f = ws.fromNodeId !== undefined ? ws.fromNodeId : spec.fromDefault;
    const t = ws.toNodeId !== undefined ? ws.toNodeId : spec.toDefault;
    if ((f && nodes.has(f)) || (t && nodes.has(t))) n += 1;
  }
  return n;
}

function remapStagedWireNodes(s: WorkerState, prefix: string): number {
  const mapByPrefix: Record<string, Record<string, string>> = {
    STAGE_CAP_: {
      STAGE_CAP_C: 'CAP_C',
      STAGE_CAP_HERM: 'CAP_HERM',
      STAGE_CAP_FAN: 'CAP_FAN'
    },
    STAGE_CON_: {
      STAGE_CON_L1: 'L1',
      STAGE_CON_L2: 'L2',
      STAGE_CON_T1: 'T1',
      STAGE_CON_T2: 'T2',
      STAGE_CON_COIL_A: 'COIL_A',
      STAGE_CON_COIL_B: 'COIL_B'
    },
    STAGE_FAN_: {
      STAGE_FAN_C: 'FAN_C',
      STAGE_FAN_S: 'FAN_S',
      STAGE_FAN_R: 'FAN_R'
    }
  };
  const mapping = mapByPrefix[prefix];
  if (!mapping) return 0;
  let moved = 0;
  for (const [wid, spec] of Object.entries(WIRE_ENDPOINT_SPECS)) {
    const ws = s.elec.wireStates[wid];
    if (!ws) continue;
    let changed = false;
    if (ws.fromNodeId && mapping[ws.fromNodeId]) {
      ws.fromNodeId = mapping[ws.fromNodeId];
      changed = true;
    }
    if (ws.toNodeId && mapping[ws.toNodeId]) {
      ws.toNodeId = mapping[ws.toNodeId];
      changed = true;
    }
    if (changed) {
      ws.fromNodeId = ws.fromNodeId ?? spec.fromDefault;
      ws.toNodeId = ws.toNodeId ?? spec.toDefault;
      moved += 1;
    }
  }
  return moved;
}

function applyFaultMutations(s: WorkerState): void {
  // Reset electrical & thermo fault parameters to healthy defaults first
  s.elec.capHermUf = s.capReplaced ? 45 : 45;
  s.elec.capFanUf = s.capReplaced ? 5 : 5;
  s.elec.contactorResistanceOhm = 0.02;
  s.elec.contactorCoilOpen = false;
  s.elec.contactorCoilShorted = false;
  s.elec.contactorJammedClosed = false;
  s.elec.fuseIntact = true;
  s.elec.compOverloadTripped = false;
  s.elec.compGrounded = false;
  s.elec.compLockedRotor = false;
  s.capBulgeFactor = 0;
  s.capSmokeActive = false;

  s.faultsThermo = {
    condenserBlockagePct: 0,
    chargeLossOz: 0,
    drierRestrictionLevel: 0,
    nonCondensablePsi: 0,
    oilLeakCue: false,
    hpsFaultOpen: false,
    lpsFaultOpen: false,
    leakingSchraderCore: false
  };

  if (s.elec.wireStates.W_T1_CAPC && s.elec.wireStates.W_T1_CAPC.status === 'partial') {
    s.elec.wireStates.W_T1_CAPC.status = 'seated';
    s.elec.wireStates.W_T1_CAPC.partialResistanceOhm = 0;
  }

  for (const fid of s.activeFaultIds) {
    const f = FAULT_MAP.get(fid);
    if (!f) continue;
    const m = f.parameterMutations;
    if (typeof m.capHermUf === 'number') s.elec.capHermUf = m.capHermUf;
    if (typeof m.capFanUf === 'number') s.elec.capFanUf = m.capFanUf;
    if (m.capBulged) {
      s.capBulgeFactor = 1.0;
      s.capSmokeActive = true;
    }
    if (typeof m.contactorResistanceOhm === 'number') s.elec.contactorResistanceOhm = m.contactorResistanceOhm;
    if (m.contactorCoilOpen) s.elec.contactorCoilOpen = true;
    if (m.fuseIntact === false) s.elec.fuseIntact = false;
    if (m.compOverloadTripped) s.elec.compOverloadTripped = true;
    if (typeof m.condenserBlockagePct === 'number') s.faultsThermo.condenserBlockagePct = m.condenserBlockagePct;
    if (typeof m.chargeLossOz === 'number') s.faultsThermo.chargeLossOz = m.chargeLossOz;
    if (typeof m.drierRestrictionLevel === 'number') s.faultsThermo.drierRestrictionLevel = m.drierRestrictionLevel;
    if (m.oilLeakCue) s.faultsThermo.oilLeakCue = true;
    if (m.hpsFaultOpen) s.faultsThermo.hpsFaultOpen = true;
    if (m.leakingSchraderCore) s.faultsThermo.leakingSchraderCore = true;
    if (typeof m.looseSpadeWireId === 'string') {
      const existing = s.elec.wireStates[m.looseSpadeWireId];
      const spec = WIRE_ENDPOINT_SPECS[m.looseSpadeWireId];
      s.elec.wireStates[m.looseSpadeWireId] = {
        status: 'partial',
        partialResistanceOhm: 2.5,
        fromNodeId: existing?.fromNodeId ?? spec?.fromDefault,
        toNodeId: existing?.toNodeId ?? spec?.toDefault
      };
    }
  }

  // Update charge to reflect active leak loss when not yet recharged
  const baseCharge = s.thermoState.factoryChargeOz;
  if (s.faultsThermo.chargeLossOz > 0 && !s.coreReplaced) {
    s.thermoState.chargeOz = Math.max(20, baseCharge - s.faultsThermo.chargeLossOz);
  }
}

function createWorkerState(
  ticket: JobTicket,
  mode: 'career' | 'sandbox',
  refrigerantOverride?: RefrigerantId,
  ownedToolIds?: string[],
  equippedByCat?: Partial<Record<ToolCategory, string>>,
  calendar?: CareerCalendarState
): WorkerState {
  const isPitco = getApplianceKind(ticket.applianceId) === 'pitco_sg14';
  const environment = resolveScenarioEnvironment(ticket, mode, calendar);
  const effectiveAmbientF = isPitco
    ? Math.max(74, Math.min(104, environment.ambientTempF))
    : ticket.cityId || environment.cityId
      ? Math.max(10, Math.min(118, environment.ambientTempF))
      : Math.max(50, Math.min(115, environment.ambientTempF));
  environment.ambientTempF = effectiveAmbientF;
  const effectiveElevationFt =
    !isPitco && typeof environment.elevationFt === 'number' && Number.isFinite(environment.elevationFt)
      ? environment.elevationFt
      : ticket.elevationFt;
  const ref: Exclude<RefrigerantId, 'NONE'> =
    refrigerantOverride && refrigerantOverride !== 'NONE'
      ? refrigerantOverride
      : 'R-454B';

  const elec = createDefaultCondenserElectricalParams();
  const thermoState = createInitialVaporCycleState(
    ref,
    effectiveAmbientF,
    effectiveElevationFt,
    ref === 'R-410A' ? 109 : 104
  );

  const defaultOwned =
    ownedToolIds ?? TOOL_CATALOG.filter((t) => t.tier === 'baseline').map((t) => t.id);

  const defaultEquipped: Partial<Record<ToolCategory, string>> = equippedByCat ? { ...equippedByCat } : {};
  for (const t of TOOL_CATALOG) {
    if (t.tier === 'baseline' && !defaultEquipped[t.category]) {
      defaultEquipped[t.category] = t.id;
    }
  }

  const activeFaultIds = new Set(ticket.activeFaultIds);
  const fryer = isPitco ? createInitialFryerState(ticket, activeFaultIds, effectiveAmbientF) : null;
  const walkin =
    getApplianceKind(ticket.applianceId) === 'walkin_cooler'
      ? createInitialWalkinRuntime(ticket, activeFaultIds, effectiveAmbientF, effectiveElevationFt ?? 0)
      : null;

  const s: WorkerState = {
    mode,
    ticket,
    calendar,
    environment,
    activeFaultIds,
    elapsedSimSec: 0,
    timeLapse: 1,
    elec,
    thermoState,
    faultsThermo: {
      condenserBlockagePct: 0,
      chargeLossOz: 0,
      drierRestrictionLevel: 0,
      nonCondensablePsi: 0,
      oilLeakCue: false,
      hpsFaultOpen: false,
      lpsFaultOpen: false,
      leakingSchraderCore: false
    },
    meterMode: isPitco ? 'VDC_2000MV' : 'VAC_600',
    redNode: null,
    blackNode: null,
    clampedWireId: null,
    meterFuseBlown: false,
    capStoredVolts: 0,
    capDischargedBeforeTest: false,
    capDischargeLegs: { hermDischarged: false, fanDischarged: false },
    verifiedPowerOff0v: false,
    ownedToolIds: defaultOwned,
    equippedByCat: defaultEquipped,
    bagPlaced: false,
    bagOpen: false,
    activeToolId: null,
    quickPocketToolIds: [],
    elecPanelRemoved: false,
    topGrilleRemoved: false,
    fusiteCoverRemoved: false,
    disconnectDoorOpen: false,
    elecScrewsRemoved: new Set(),
    topScrewsRemoved: new Set(),
    lotoInstalled: false,
    leftInUnitToolIds: new Set(),
    soapAppliedOnPort: false,
    soapBubblesVisible: false,
    condenserCleaned: false,
    coreReplaced: false,
    drierReplaced: false,
    capReplaced: false,
    contactorReplaced: false,
    fuseReplaced: false,
    hpsReset: false,
    tightenedSpades: false,
    beforePhotoTaken: false,
    diagnosisInspected: false,
    thermalInspected: false,
    lotoUsedProperly: false,
    installedPartIds: [],
    heldWireId: null,
    heldWireEnd: null,
    physicalParts: createDefaultPhysicalParts(),
    safetyStrikes: 0,
    lastSafetyStrike: null,
    safetyGameOver: false,
    pendingBlackBox: null,
    statusMessages: [`Arrived: ${ticket.customerName} — ${effectiveAmbientF}°F ambient`],
    completedSteps: new Set(),
    toolCallCounts: {},
    wastedParts: [],
    safetyViolations: [],
    liveDeadLive: {
      testedKnownLiveBefore: false,
      testedTargetDead: false,
      testedKnownLiveAfter: false,
      verified: false
    },
    refrigerantAddedLbs: 0,
    usedLoanerRecovery: false,
    chargeMethodViolation: false,
    compLraTimerSec: 0,
    capSmokeActive: false,
    capBulgeFactor: 0,
    contactorArcFlashTimerSec: 0,
    prevContactorClosed: false,
    fanRpm: 0,
    thermoAccumSec: 0,
    lastThermoSnap: null as unknown as ReturnType<typeof stepVaporCycle>,
    lastMnaRes: null as unknown as ReturnType<typeof solveCondenserElectrical>,
    lastMeterRes: null as unknown as ReturnType<typeof evaluateMeter>,
    fryer,
    walkin,
    pendingInvoice: null
  };

  const adapter = getWorkerApplianceAdapter(ticket.applianceId);
  adapter.resetForTicket(s);
  adapter.initState(s);
  return s;
}

function getActiveMeterTool(s: WorkerState) {
  const id = s.equippedByCat.meter ?? 'meter_klein_mm325';
  return TOOL_MAP.get(id) ?? TOOL_CATALOG[3];
}

function checkOnboardingMilestones(s: WorkerState): void {
  if (s.bagPlaced) s.completedSteps.add('bag_placed');
  if (s.activeToolId && TOOL_MAP.get(s.activeToolId)?.category === 'driver') {
    s.completedSteps.add('driver_equipped');
  }
  if (s.elecPanelRemoved) s.completedSteps.add('elec_panel_removed');
  if (!s.elec.disconnectClosed && s.lotoInstalled) s.completedSteps.add('disc_off_loto');
  if (s.liveDeadLive.verified) s.completedSteps.add('live_dead_live');
  if (s.completedSteps.has('elec_panel_removed') && !s.elecPanelRemoved && s.elecScrewsRemoved.size === 0) {
    s.completedSteps.add('panel_reinstalled');
  }
  if (
    s.completedSteps.has('panel_reinstalled') &&
    !s.lotoInstalled &&
    s.elec.disconnectClosed &&
    !s.disconnectDoorOpen &&
    !s.elecPanelRemoved &&
    s.elecScrewsRemoved.size === 0
  ) {
    s.completedSteps.add('returned_to_service');
  }
  if (s.fuseReplaced) s.completedSteps.add('fuse_replaced');
  if (s.verifiedPowerOff0v && !s.elec.disconnectClosed && s.lotoInstalled) {
    s.completedSteps.add('verify_dead_0v');
  }
  if (s.capDischargedBeforeTest && s.capStoredVolts <= 1) {
    s.completedSteps.add('cap_discharged');
  }
  if (!isPitcoState(s)) {
    const capWireIds = ['W_T1_CAPC', 'W_CAPC_FANR', 'W_HERM_COMPS', 'W_FAN_FANS'];
    const contactorWireIds = [
      'W_DISC_L1',
      'W_DISC_L2',
      'W_T1_COMPC',
      'W_T1_FANC',
      'W_T2_COMPR',
      'W_T1_CAPC',
      'W_LPS_COIL',
      'W_COIL_C'
    ];
    const miswiredSet = new Set(computeMiswiredWireIds(s));
    const countDetached = (ids: readonly string[]) =>
      ids.filter((id) => s.elec.wireStates[id]?.status === 'detached').length;
    const anyMiswired = (ids: readonly string[]) => ids.some((id) => miswiredSet.has(id));
    if (
      s.capReplaced &&
      s.physicalParts.cap_dual.mountedState === 'new_installed' &&
      s.physicalParts.cap_dual.mountingScrewsRemoved.length === 0 &&
      countDetached(capWireIds) === 0 &&
      !anyMiswired(capWireIds)
    ) {
      s.completedSteps.add('cap_swapped');
    }
    if (
      s.contactorReplaced &&
      s.physicalParts.contactor.mountedState === 'new_installed' &&
      s.physicalParts.contactor.mountingScrewsRemoved.length === 0 &&
      countDetached(contactorWireIds) === 0 &&
      !anyMiswired(contactorWireIds)
    ) {
      s.completedSteps.add('contactor_swapped');
    }
  }
  if (s.thermoState.manifoldConnected.suction && s.thermoState.manifoldConnected.liquid) {
    s.completedSteps.add('manifold_connected');
  }
  if (s.soapAppliedOnPort) s.completedSteps.add('soap_applied');
  if (s.thermoState.chargeOz <= 0.5) s.completedSteps.add('recovered_zero');
  if (s.coreReplaced) s.completedSteps.add('core_replaced');
  if (s.activeFaultIds.size === 0) s.completedSteps.add('faults_cleared');

  // Walk-In Cooler onboarding milestones (WIC-01 .. WIC-03)
  if (isWalkinState(s)) {
    const w = s.walkin!;
    if (w.doorOpen) s.completedSteps.add('wic_door_opened');
    if (w.coilDeiced) s.completedSteps.add('wic_coil_deiced');
    if (w.condenserCleaned) s.completedSteps.add('wic_condenser_cleaned');
    if (s.thermoState.manifoldConnected.suction && s.thermoState.manifoldConnected.liquid) {
      s.completedSteps.add('wic_gauges_connected');
    }
    const wicPair = [s.redNode, s.blackNode].sort().join('|');
    if (s.meterMode.startsWith('VAC') && wicPair === 'SOL_1|SOL_2') {
      s.completedSteps.add('wic_probed_solenoid');
    }
    if (!s.activeFaultIds.has('wic_solenoid_coil_open') && s.physicalParts.solenoid_valve.mountedState !== 'removed') {
      s.completedSteps.add('wic_solenoid_repaired');
    }
    if (!s.activeFaultIds.has('wic_evap_fan_failed') && s.physicalParts.evap_fan_motor.mountedState !== 'removed') {
      s.completedSteps.add('wic_evap_fan_repaired');
    }
    if (!s.activeFaultIds.has('wic_low_charge') && w.faults.lowChargeOz <= 4) {
      s.completedSteps.add('wic_charge_restored');
    }
    const allWicPartsMounted = WALKIN_SWAP_PART_KEYS.every(
      (k) => s.physicalParts[k].mountedState !== 'removed'
    );
    const wicPanelsClosed =
      !w.doorOpen &&
      !w.evapGuardRemoved &&
      !w.evapElecOpen &&
      !w.condHoodRemoved &&
      !w.condElecOpen &&
      !w.timerCoverOpen;
    if (
      s.activeFaultIds.size === 0 &&
      allWicPartsMounted &&
      wicPanelsClosed &&
      !s.lotoInstalled &&
      s.elec.disconnectClosed &&
      !s.activeToolId &&
      !s.redNode &&
      !s.blackNode &&
      !s.thermoState.manifoldConnected.suction &&
      !s.thermoState.manifoldConnected.liquid
    ) {
      s.completedSteps.add('wic_returned_to_service');
    }
  }

  // Pitco SG14 tutorial milestones (FRY-01 .. FRY-03)
  if (isPitcoState(s)) {
    const f = s.fryer!;
    if (f.doorOpen) s.completedSteps.add('fry_door_opened');
    const pitcoPair = [s.redNode, s.blackNode].sort().join('|');
    if (
      s.meterMode === 'VDC_2000MV' &&
      pitcoPair === 'TH_TP|TP' &&
      (f.gasKnob === 'PILOT' || !f.oilVat.tstatClosed || !f.lastCircuit.mainValvePullsIn)
    ) {
      s.completedSteps.add('fry_probed_oc_mv');
    }
    if (
      s.meterMode === 'VDC_2000MV' &&
      (pitcoPair === 'TH_TP|TP' || pitcoPair === 'TH|TH_TP') &&
      f.gasKnob === 'ON' &&
      f.oilVat.tstatClosed
    ) {
      s.completedSteps.add('fry_probed_loaded_mv');
    }
    if (
      s.meterMode === 'VDC_2000MV' &&
      (pitcoPair === 'HL_1|HL_2' || pitcoPair === 'DRAIN_1|DRAIN_2' || pitcoPair === 'TSTAT_1|TSTAT_2')
    ) {
      s.completedSteps.add('fry_probed_series_drop');
    }
    if (!f.gasSupplyOpen || f.gasKnob === 'OFF') {
      s.completedSteps.add('fry_gas_off');
    }
    const pitcoPartsMounted = PITCO_SWAP_PART_KEYS.every(
      (k) => s.physicalParts[k].mountedState !== 'removed'
    );
    const pitcoWiresClean =
      PITCO_WIRE_IDS.every((wid) => f.wireStates[wid]?.status !== 'detached') &&
      computePitcoMiswiredIds(f).length === 0;
    const pitcoSoapOk = !f.gasFittingsDisturbed || f.gasLeakSoapChecked;
    if (s.activeFaultIds.size === 0 && !f.oilVat.hiLimitTripped && pitcoPartsMounted && pitcoWiresClean) {
      s.completedSteps.add('fry_fault_repaired');
    }
    if (
      s.activeFaultIds.size === 0 &&
      !f.oilVat.hiLimitTripped &&
      pitcoPartsMounted &&
      pitcoWiresClean &&
      pitcoSoapOk &&
      f.gasSupplyOpen &&
      f.gasKnob === 'ON' &&
      f.pilotLit &&
      !f.doorOpen &&
      f.drainValveClosed &&
      !s.activeToolId &&
      !s.redNode &&
      !s.blackNode &&
      !s.bagOpen
    ) {
      s.completedSteps.add('fry_returned_to_service');
    }
  }
}

function recomputeSimulation(s: WorkerState, dtSec: number, immediateThermo = false): void {
  const adapter = getWorkerApplianceAdapter(s.ticket.applianceId);
  adapter.recompute(s, dtSec, immediateThermo);
}

function recomputeCarrier(s: WorkerState, dtSec: number, immediateThermo = false): void {
  // Couple physical part removal state directly into MNA electrical topology
  s.elec.contactorRemoved = s.physicalParts.contactor.mountedState === 'removed';
  s.elec.capRemoved = s.physicalParts.cap_dual.mountedState === 'removed';
  s.elec.fanMotorRemoved = s.physicalParts.fan_motor.mountedState === 'removed';

  // Couple mechanical HPS / LPS trips into MNA electrical safety string
  s.elec.hpsClosed = !s.faultsThermo.hpsFaultOpen && !s.thermoState.hpsTripped;
  s.elec.lpsClosed = !s.faultsThermo.lpsFaultOpen && !s.thermoState.lpsTripped;

  // Solve Complex MNA circuit
  const mna = solveCondenserElectrical(s.elec);
  s.lastMnaRes = mna;

  // Pitted contactor arc flash pulse on closure
  if (mna.contactorClosed && !s.prevContactorClosed && s.elec.contactorResistanceOhm > 0.4) {
    s.contactorArcFlashTimerSec = 0.25;
  }
  s.prevContactorClosed = mna.contactorClosed;
  if (s.contactorArcFlashTimerSec > 0) {
    s.contactorArcFlashTimerSec = Math.max(0, s.contactorArcFlashTimerSec - dtSec);
  }

  // Secondary short blows 3A fuse
  if (mna.fuseBlownByShort && s.elec.fuseIntact) {
    s.elec.fuseIntact = false;
    pushMsg(s, '3A ATC control fuse popped due to secondary short!');
  }

  // Capacitor stored residual charge dynamics
  if (mna.contactorClosed && s.elec.disconnectClosed && !s.elec.capRemoved && s.elec.capHermUf > 0.1) {
    s.capStoredVolts = 310;
    s.capDischargedBeforeTest = false;
    s.capDischargeLegs = { hermDischarged: false, fanDischarged: false };
    s.verifiedPowerOff0v = false;
  } else if (s.capStoredVolts > 0 && !s.elec.capRemoved && s.elec.capHermUf > 0.1) {
    // Very slow natural bleed-off
    s.capStoredVolts = Math.max(0, s.capStoredVolts - 1.5 * dtSec);
  }

  // LRA thermal overload timer (trips internal overload after 4.5 s stalled)
  if (!mna.compRunning && mna.contactorClosed && s.elec.disconnectClosed && mna.compCurrentAmps > 35 && !s.elec.compOverloadTripped) {
    s.compLraTimerSec += dtSec;
    if (s.compLraTimerSec >= 4.5) {
      s.elec.compOverloadTripped = true;
      pushMsg(s, 'Scroll compressor tripped internal thermal overload (LRA shudder)!');
    }
  } else if (!mna.contactorClosed || !s.elec.disconnectClosed) {
    s.compLraTimerSec = 0;
  }

  // Condenser fan angular RPM dynamics (smooth spin-up, bearing-friction coast to dead stop in ~2.3 s)
  if (mna.fanRunning) {
    s.fanRpm += (825 - s.fanRpm) * (1 - Math.exp(-dtSec / 1.1));
    if (s.fanRpm > 824) s.fanRpm = 825;
  } else if (s.fanRpm > 0) {
    const decel = (s.fanRpm / 1.8 + 185) * dtSec;
    s.fanRpm = Math.max(0, s.fanRpm - decel);
    if (s.fanRpm < 8) s.fanRpm = 0;
  }

  // Thermo / frost integration at 2 Hz (or forced immediate)
  s.thermoAccumSec += dtSec;
  if (immediateThermo || s.thermoAccumSec >= 0.5 || !s.lastThermoSnap) {
    const tDt = immediateThermo ? dtSec : Math.max(0.5, s.thermoAccumSec);
    s.thermoAccumSec = 0;
    s.lastThermoSnap = stepVaporCycle(s.thermoState, {
      dtSec: tDt,
      compRunning: mna.compRunning,
      compCurrentAmps: mna.compCurrentAmps,
      contactorClosed: mna.contactorClosed,
      contactorResistanceOhm: s.elec.contactorResistanceOhm,
      fanRunning: mna.fanRunning,
      capHermUf: s.elec.capHermUf,
      compOverloadTripped: s.elec.compOverloadTripped,
      faults: s.faultsThermo,
      hasActiveLeak: s.faultsThermo.leakingSchraderCore && !s.coreReplaced
    });
    // Feed shaft load back into MNA compressor running impedance
    s.elec.compLoadFactor = s.lastThermoSnap.compressorLoadFactor;
  }

  // Evaluate virtual multimeter directly via MNA (Safe Mistake Labs unlock clamp + LoZ freely!)
  const meterTool = getActiveMeterTool(s);
  const fullBenchMeter = !!s.ticket.isMistakeLab || s.mode === 'sandbox';
  const meterRes = evaluateMeter(s.elec, {
    mode: s.meterMode,
    redNode: s.redNode,
    blackNode: s.blackNode,
    clampedWireId: s.clampedWireId,
    fuseBlown: s.meterFuseBlown,
    leadResistanceOhm: 0.2,
    capStoredVolts: s.capStoredVolts,
    isManualRanging: fullBenchMeter ? false : !meterTool.capabilities.autoRanging,
    hasClampJaw: fullBenchMeter || !!meterTool.capabilities.hasClampJaw,
    hasLoZ: fullBenchMeter || !!meterTool.capabilities.hasLoZ
  });
  s.lastMeterRes = meterRes;

  if (meterRes.fuseJustBlew) {
    s.meterFuseBlown = true;
    if (s.ticket.isMistakeLab && meterRes.blackBoxEvent) {
      s.pendingBlackBox = {
        ...meterRes.blackBoxEvent,
        title: `SAFE MISTAKE LAB ($0 Penalty) — ${meterRes.blackBoxEvent.title}`,
        penaltyUsd: 0
      };
      s.completedSteps.add('lab_fuse_popped');
      pushMsg(s, 'SAFE MISTAKE LAB: Ceramic fuse popped safely ($0 penalty)! Click [CLM/FUSE] to replace.');
    } else {
      s.pendingBlackBox = meterRes.blackBoxEvent;
      s.safetyViolations.push('Live-Ω meter fuse rupture');
      pushMsg(s, 'POP! Meter ceramic fuse ruptured on live voltage!');
    }
  }

  // Track Mistake Lab practice milestones directly from real MNA meter/circuit state
  if (!s.elec.disconnectClosed) s.completedSteps.add('lab_disc_off');
  if (s.meterMode === 'AMPS_CLAMP' && s.clampedWireId === 'BUNDLE_L1_L2') {
    s.completedSteps.add('lab_clamp_bundle');
  }
  if (s.meterMode === 'AMPS_CLAMP' && s.clampedWireId === 'W_T1_COMPC') {
    s.completedSteps.add('lab_clamp_single');
  }
  const activePair = [s.redNode, s.blackNode].sort().join('|');
  if (s.meterMode.startsWith('VAC') && s.meterMode !== 'VAC_LOZ' && activePair === 'GHOST_FLOAT|GND') {
    s.completedSteps.add('lab_ghost_10m');
  }
  if (s.meterMode === 'VAC_LOZ' && activePair === 'GHOST_FLOAT|GND') {
    s.completedSteps.add('lab_ghost_loz');
  }
  if (s.meterMode === 'CAP_UF' && activePair === 'CAP_C|CAP_HERM') {
    if (s.elec.wireStates.W_HERM_COMPS?.status === 'seated') {
      s.completedSteps.add('lab_cap_skewed');
    } else if (s.elec.wireStates.W_HERM_COMPS?.status === 'detached' && s.capDischargedBeforeTest) {
      s.completedSteps.add('lab_cap_isolated');
    }
  }

  // Track Live-Dead-Live verification steps automatically
  if (s.meterMode.startsWith('VAC')) {
    const pair = [s.redNode, s.blackNode].sort().join('|');
    const v = meterRes.reading.value ?? 0;
    if (pair === 'DISC_LINE_L1|DISC_LINE_L2' && v > 180) {
      if (!s.liveDeadLive.testedTargetDead) {
        s.liveDeadLive.testedKnownLiveBefore = true;
      } else if (s.liveDeadLive.testedKnownLiveBefore) {
        s.liveDeadLive.testedKnownLiveAfter = true;
        s.liveDeadLive.verified = true;
        s.verifiedPowerOff0v = true;
        pushMsg(s, 'NFPA 70E Live-Dead-Live VERIFIED ✓');
      }
    }
    if ((pair === 'L1|L2' || pair === 'T1|T2') && v < 1.5 && !s.elec.disconnectClosed && s.lotoInstalled) {
      s.verifiedPowerOff0v = true;
    }
    if ((pair === 'L1|L2' || pair === 'T1|T2') && v < 1.5 && s.liveDeadLive.testedKnownLiveBefore) {
      s.liveDeadLive.testedTargetDead = true;
    }
    if (pair === 'COIL_A|SEC_C' || pair === 'COIL_A|COIL_B') s.completedSteps.add('probed_coil');
    if (pair === 'L1|T1' && mna.contactorClosed) s.completedSteps.add('probed_l1_t1');
  }
  if (s.meterMode === 'CAP_UF') {
    const pair = [s.redNode, s.blackNode].sort().join('|');
    if (pair === 'CAP_C|CAP_HERM' || pair === 'CAP_C|CAP_FAN') {
      s.completedSteps.add('tested_cap');
    }
  }

  checkOnboardingMilestones(s);
}

function isSignOffMetaStep(checkKey: string): boolean {
  return /^(sign_off|work_order_signed_off|submit_diagnosis|complete_ticket)$/i.test(checkKey);
}

function computeRequireManualDoorOpen(s: WorkerState): boolean {
  if (!isPitcoState(s)) return false;
  if (!s.ticket.isOnboarding || !s.ticket.onboardingSteps?.length) return false;
  return s.ticket.onboardingSteps.some(
    (st) => st.checkKey === 'fry_door_opened' && !s.completedSteps.has('fry_door_opened')
  );
}

function collectActiveUnstowedTools(s: WorkerState): string[] {
  const leftSet = new Set<string>(s.leftInUnitToolIds);
  if (s.activeToolId) leftSet.add(s.activeToolId);
  if (s.redNode || s.blackNode || s.clampedWireId) {
    leftSet.add(s.equippedByCat.meter ?? 'meter_klein_mm325');
  }
  if (
    !isPitcoState(s) &&
    (s.thermoState.manifoldConnected.suction || s.thermoState.manifoldConnected.liquid)
  ) {
    leftSet.add(s.equippedByCat.manifold ?? 'manifold_yj_42004');
  }
  return Array.from(leftSet);
}

/**
 * Deterministic, appliance- and ticket-aware work-order sign-off gate.
 * Prevents premature Step-1 cash-out exploits while keeping Mistake Labs and Sandbox lockout-free
 * and strictly separating Carrier 24SCA536 AC rules from Pitco SG14 gas fryer rules.
 */
function evaluateSignOffGate(s: WorkerState): SignOffGate {
  const items: SignOffGateItem[] = [];
  const isPitco = isPitcoState(s);
  const isWalkin = isWalkinState(s);
  const adapter = getWorkerApplianceAdapter(s.ticket.applianceId);

  // Safe Mistake Labs (LAB-01..LAB-04): gate strictly on the lab's learning steps (no closeout lockout)
  if (s.ticket.isMistakeLab) {
    const labSteps = (s.ticket.onboardingSteps ?? []).filter((st) => !isSignOffMetaStep(st.checkKey));
    for (const st of labSteps) {
      items.push({
        id: `lab_step_${st.id}`,
        label: st.instruction,
        passed: s.completedSteps.has(st.checkKey)
      });
    }
    const canSignOff = s.mode === 'sandbox' ? true : items.every((item) => item.passed);
    return { canSignOff, items };
  }

  // Guided Tutorials (OB-01..04, FRY-01..03): require all ticket onboarding steps (except any final sign-off meta-step)
  if (s.ticket.isOnboarding && s.ticket.onboardingSteps && s.ticket.onboardingSteps.length > 0) {
    const reqSteps = s.ticket.onboardingSteps.filter((st) => !isSignOffMetaStep(st.checkKey));
    const doneCount = reqSteps.filter((st) => s.completedSteps.has(st.checkKey)).length;
    const nextMissing = reqSteps.find((st) => !s.completedSteps.has(st.checkKey));
    const allStepsDone = doneCount === reqSteps.length;
    items.push({
      id: 'tutorial_steps',
      label: allStepsDone
        ? `Guided tutorial steps completed (${doneCount}/${reqSteps.length})`
        : `Complete guided steps (${doneCount}/${reqSteps.length}) — next: ${nextMissing?.instruction ?? 'finish remaining steps'}`,
      passed: allStepsDone
    });
  }

  // Active ticket faults resolved
  if (s.ticket.activeFaultIds.length > 0 || s.activeFaultIds.size > 0) {
    const remaining = Array.from(s.activeFaultIds);
    items.push({
      id: 'faults_resolved',
      label:
        remaining.length === 0
          ? 'All active faults resolved'
          : `Resolve active fault(s): ${remaining.map((id) => adapter.getFaultLabel(id)).join(', ')}`,
      passed: remaining.length === 0
    });
  }

  // Specialty tool gate (does NOT affect standard calls or guided tutorials)
  if (s.ticket.requiredSpecialtyToolId) {
    const reqId = s.ticket.requiredSpecialtyToolId;
    if (!s.ownedToolIds.includes(reqId)) {
      items.push({
        id: 'specialty_tool_required',
        label: `Specialty Tool Required: ${s.ticket.requiredSpecialtyToolName ?? reqId} (or Log Diagnosis & Schedule Return Visit)`,
        passed: false
      });
    } else if (reqId === 'manometer_dual_port_digital' && isPitco) {
      items.push({
        id: 'specialty_manometer_wc',
        label: 'Verify 4.0" W.C. Gas Manifold Pressure (Digital Manometer)',
        passed: Boolean(s.fryer?.manometerChecked)
      });
    } else if (reqId === 'thermal_flir_edge_pro') {
      items.push({
        id: 'specialty_thermal_scan',
        label: 'Verify Load/Lug Thermal Signature (FLIR Camera)',
        passed: s.thermalInspected
      });
    }
  }

  // Appliance-specific closeout checks
  if (isPitco) {
    const f = s.fryer!;
    const uninstalledPitcoParts = PITCO_SWAP_PART_KEYS.filter(
      (k) => s.physicalParts[k].mountedState === 'removed'
    );
    if (uninstalledPitcoParts.length > 0) {
      items.push({
        id: 'pitco_parts_mounted',
        label: `Install removed fryer component(s): ${uninstalledPitcoParts.join(', ')}`,
        passed: false
      });
    }

    if (f.gasFittingsDisturbed) {
      items.push({
        id: 'pitco_soap_leak_check',
        label: f.gasLeakSoapChecked
          ? 'NFPA 54 soap-bubble leak check passed on gas valve union'
          : 'Run NFPA 54 soap-bubble leak check on disturbed gas valve union',
        passed: f.gasLeakSoapChecked
      });
    }

    items.push({
      id: 'pitco_door_closed',
      label: f.doorOpen ? 'Close fryer front access door' : 'Front access door closed',
      passed: !f.doorOpen
    });

    const gasIssues: string[] = [];
    if (!f.drainValveClosed) gasIssues.push('close oil drain valve');
    if (!f.gasSupplyOpen) gasIssues.push('open manual gas shutoff valve');
    if (f.oilVat.hiLimitTripped) gasIssues.push(`reset ${PITCO_DIAGNOSTIC_THRESHOLDS.hiLimitTripF}°F Hi-Limit (cool oil < ${PITCO_DIAGNOSTIC_THRESHOLDS.hiLimitResetBelowF}°F)`);
    if (!f.pilotLit) gasIssues.push('relight standing pilot flame');
    if (f.gasKnob !== 'ON') gasIssues.push('turn gas valve knob to ON');
    items.push({
      id: 'pitco_gas_pilot_ready',
      label:
        gasIssues.length === 0
          ? 'Manual gas valve open, pilot lit & fryer ready for service'
          : `Restore fryer operating state: ${gasIssues.join(', ')}`,
      passed: gasIssues.length === 0
    });

    const detachedCount = PITCO_WIRE_IDS.filter(
      (wid) => f.wireStates[wid]?.status === 'detached'
    ).length;
    const miswiredCount = computePitcoMiswiredIds(f).length;
    if (detachedCount > 0 || miswiredCount > 0) {
      const wireIssues: string[] = [];
      if (detachedCount > 0) wireIssues.push(`${detachedCount} detached millivolt wire(s)`);
      if (miswiredCount > 0) wireIssues.push(`${miswiredCount} miswired terminal(s)`);
      items.push({
        id: 'pitco_wiring_intact',
        label: `Restore millivolt wiring: ${wireIssues.join(', ')}`,
        passed: false
      });
    }

    const leftTools = collectActiveUnstowedTools(s);
    items.push({
      id: 'tools_stowed',
      label:
        leftTools.length === 0
          ? 'Tools stowed cleanly'
          : `Stow active tools cleanly (${leftTools.length} remaining)`,
      passed: leftTools.length === 0
    });
  } else if (isWalkin) {
    const w = s.walkin!;
    const uninstalledWalkinParts = WALKIN_SWAP_PART_KEYS.filter(
      (k) => s.physicalParts[k].mountedState === 'removed'
    );
    if (uninstalledWalkinParts.length > 0) {
      items.push({
        id: 'walkin_parts_mounted',
        label: `Install removed cooler component(s): ${uninstalledWalkinParts.join(', ')}`,
        passed: false
      });
    }
    const openEnclosures: string[] = [];
    if (w.doorOpen) openEnclosures.push('walk-in door');
    if (w.evapGuardRemoved) openEnclosures.push('evap fan guard');
    if (w.evapElecOpen) openEnclosures.push('evap control cover');
    if (w.condHoodRemoved) openEnclosures.push('condenser weather hood');
    if (w.condElecOpen) openEnclosures.push('condenser electrical cover');
    if (w.timerCoverOpen) openEnclosures.push('defrost timer cover');
    items.push({
      id: 'walkin_enclosures_closed',
      label:
        openEnclosures.length === 0
          ? 'Walk-in door, guards & covers closed'
          : `Close open enclosures: ${openEnclosures.join(', ')}`,
      passed: openEnclosures.length === 0
    });
    const pwrIssues: string[] = [];
    if (s.lotoInstalled) pwrIssues.push('remove red LOTO padlock');
    if (!s.elec.disconnectClosed) pwrIssues.push('close 208/240V disconnect (ON)');
    if (!w.state.hpcClosed) pwrIssues.push('reset tripped HPC safety switch');
    items.push({
      id: 'walkin_power_ready',
      label:
        pwrIssues.length === 0
          ? 'LOTO removed, disconnect ON & safeties closed'
          : `Restore cooler operation: ${pwrIssues.join(', ')}`,
      passed: pwrIssues.length === 0
    });
    const leftTools = collectActiveUnstowedTools(s);
    items.push({
      id: 'tools_stowed',
      label:
        leftTools.length === 0
          ? 'Tools & gauges stowed cleanly'
          : `Stow active tools/gauges (${leftTools.length} remaining)`,
      passed: leftTools.length === 0
    });
  } else {
    const elecScrewsInstalled = 4 - s.elecScrewsRemoved.size;
    const topScrewsInstalled = 4 - s.topScrewsRemoved.size;
    const coverAndScrewsOk =
      !s.elecPanelRemoved &&
      s.elecScrewsRemoved.size === 0 &&
      !s.topGrilleRemoved &&
      s.topScrewsRemoved.size === 0;
    let coverLabel = 'Electrical cover & 4/4 screws reinstalled';
    if (!coverAndScrewsOk) {
      const coverParts: string[] = [];
      if (s.elecPanelRemoved) coverParts.push('reinstall electrical cover');
      if (s.elecScrewsRemoved.size > 0) {
        coverParts.push(`install electrical cover screws (${elecScrewsInstalled}/4)`);
      }
      if (s.topGrilleRemoved) coverParts.push('reinstall top fan grille');
      if (s.topScrewsRemoved.size > 0) {
        coverParts.push(`install top grille screws (${topScrewsInstalled}/4)`);
      }
      coverLabel = coverParts.join(', ');
      coverLabel = coverLabel.charAt(0).toUpperCase() + coverLabel.slice(1);
    }
    items.push({
      id: 'carrier_cover_screws',
      label: coverLabel,
      passed: coverAndScrewsOk
    });

    const uninstalledParts = CARRIER_SWAP_PART_KEYS_LIST.filter(
      (k) => s.physicalParts[k].mountedState === 'removed'
    );
    const missingMountScrews = CARRIER_SWAP_PART_KEYS_LIST.reduce(
      (sum, k) => sum + s.physicalParts[k].mountingScrewsRemoved.length,
      0
    );
    const detachedWireCount =
      Object.values(s.elec.wireStates).filter((w) => w.status === 'detached').length +
      countStagedWires(s);
    const miswiredCount = computeMiswiredWireIds(s).length;
    if (
      uninstalledParts.length > 0 ||
      missingMountScrews > 0 ||
      detachedWireCount > 0 ||
      miswiredCount > 0
    ) {
      const hwIssues: string[] = [];
      if (uninstalledParts.length > 0) hwIssues.push(`install removed part(s): ${uninstalledParts.join(', ')}`);
      if (missingMountScrews > 0) hwIssues.push(`${missingMountScrews} mounting screw(s) missing`);
      if (detachedWireCount > 0) hwIssues.push(`${detachedWireCount} detached wire(s)`);
      if (miswiredCount > 0) hwIssues.push(`${miswiredCount} wire(s) on wrong terminal`);
      items.push({
        id: 'carrier_parts_wiring',
        label: `Secure components & wiring: ${hwIssues.join(', ')}`,
        passed: false
      });
    }

    const powerIssues: string[] = [];
    if (s.lotoInstalled) powerIssues.push('remove red LOTO padlock');
    if (!s.elec.disconnectClosed) powerIssues.push('close 60A disconnect (ON)');
    if (s.disconnectDoorOpen) powerIssues.push('close 60A disconnect box door');
    items.push({
      id: 'carrier_power_restored',
      label:
        powerIssues.length === 0
          ? 'LOTO removed & 60A disconnect closed (ON)'
          : `Restore power: ${powerIssues.join(', ')}`,
      passed: powerIssues.length === 0
    });

    const leftTools = collectActiveUnstowedTools(s);
    const jumpersCount = s.elec.activeJumpers.length;
    const toolsOk = leftTools.length === 0 && jumpersCount === 0;
    const toolIssues: string[] = [];
    if (leftTools.length > 0) toolIssues.push(`stow active tools (${leftTools.length})`);
    if (jumpersCount > 0) toolIssues.push(`remove test jumpers (${jumpersCount})`);
    items.push({
      id: 'tools_stowed',
      label: toolsOk ? 'Tools stowed cleanly' : `Clean up workspace: ${toolIssues.join(', ')}`,
      passed: toolsOk
    });
  }

  // Sandbox free-play reports status transparently without soft-locking exploration
  const canSignOff = s.mode === 'sandbox' ? true : items.every((item) => item.passed);
  return { canSignOff, items };
}

function buildSnapshot(s: WorkerState): SimSnapshot {
  const signOffGate = evaluateSignOffGate(s);
  const requireManualDoorOpen = computeRequireManualDoorOpen(s);
  if (isWalkinState(s)) {
    const w = s.walkin!;
    const walkinSnap = buildWalkinSnapshot(s, w);
    const elec = w.lastElec;
    const wires: SimSnapshot['electrical']['wires'] = {};
    for (const [id, amps] of Object.entries(elec.branchCurrents)) {
      wires[id] = {
        id,
        status: 'seated',
        partialResistanceOhm: 0,
        currentAmpsRms: amps,
        energized: amps > 0.05,
        voltageToGndRms: 120,
        domain: 'high_voltage'
      };
    }
    const sucPsig = Math.round(w.state.suctionPsig * 10) / 10;
    const liqPsig = Math.round(w.state.liquidPsig * 10) / 10;
    const satDewF = w.state.coilTempF;
    const satBubF = w.state.liquidLineTempF + w.state.subcoolingF;
    const thermoSnap: SimSnapshot['thermo'] = {
      ...s.lastThermoSnap,
      refrigerant: w.state.refrigerant,
      ambientTempF: s.environment.ambientTempF,
      elevationFt: s.thermoState.elevationFt ?? 0,
      suctionPsig: sucPsig,
      liquidPsig: liqPsig,
      suctionLineTempF: Math.round(w.state.suctionLineTempF * 10) / 10,
      liquidLineTempF: Math.round(w.state.liquidLineTempF * 10) / 10,
      evapSatDewF: Math.round(satDewF * 10) / 10,
      condSatBubbleF: Math.round(satBubF * 10) / 10,
      superheatF: Math.round(w.state.superheatF * 10) / 10,
      subcoolingF: Math.round(w.state.subcoolingF * 10) / 10,
      chargeOz: Math.max(0, Math.round((w.state.chargeOz - w.faults.lowChargeOz) * 10) / 10),
      factoryChargeOz: w.state.factoryChargeOz,
      condenserBlockagePct: walkinSnap.condCoilDirtyPct,
      drierDeltaTF: Math.round(w.state.drierDeltaTF * 10) / 10,
      hpsTripped: !w.state.hpcClosed,
      lpsTripped: !w.state.lpcClosed,
      frostThicknessMm: Math.round((w.state.evapFrostPct / 100) * 18 * 10) / 10,
      manifoldConnected: {
        ...s.thermoState.manifoldConnected,
        vacuumMicrons: Math.round(w.state.vacuumMicrons)
      },
      surfaceTemps: {
        ...s.lastThermoSnap.surfaceTemps,
        condenserTopF: Math.round(w.state.surfaceTemps.condCoilF * 10) / 10,
        compressorShellF: Math.round(w.state.surfaceTemps.compShellF * 10) / 10,
        suctionValveF: Math.round(w.state.surfaceTemps.suctionLineF * 10) / 10,
        liquidValveF: Math.round(w.state.surfaceTemps.liquidLineF * 10) / 10,
        contactorL1F: Math.round(w.state.surfaceTemps.contactorF * 10) / 10,
        contactorT1F: Math.round(w.state.surfaceTemps.contactorF * 10) / 10,
        drierInF: Math.round(w.state.surfaceTemps.drierInF * 10) / 10,
        drierOutF: Math.round(w.state.surfaceTemps.drierOutF * 10) / 10
      }
    };
    return {
      mode: s.mode,
      ticket: s.ticket,
      environment: { ...s.environment },
      applianceId: s.ticket.applianceId,
      refrigerant: w.state.refrigerant,
      elapsedSimSec: s.elapsedSimSec,
      timeLapse: s.timeLapse,
      activeFaultIds: Array.from(s.activeFaultIds),
      electrical: {
        disconnectClosed: s.elec.disconnectClosed,
        lotoInstalled: s.lotoInstalled,
        thermostatCallY: w.state.roomStatCalling,
        hpsClosed: w.state.hpcClosed,
        lpsClosed: w.state.lpcClosed,
        fuseIntact: true,
        contactorClosed: elec.contactorPulledIn,
        contactorChattering: false,
        contactorResistanceOhm: w.faults.contactorPitted ? 1.8 : 0.02,
        contactorDropVac: elec.contactorPoleDropV,
        contactorArcFlash: false,
        coilVoltsVac: elec.coilVoltageV,
        loadVoltsT1T2: elec.contactorPulledIn ? 240 : 0,
        capHermUf: 0,
        capFanUf: 0,
        capHermVolts: 0,
        capStoredVolts: 0,
        capDischargeLegs: { hermDischarged: true, fanDischarged: true },
        verifiedPowerOff0v: s.verifiedPowerOff0v,
        capBulgeFactor: 0,
        capSmokeActive: false,
        compPhaseShiftDeg: 0,
        compCurrentAmps: elec.compAmps,
        compRunning: walkinSnap.compressorRunning,
        compLockedRotor: (w.faults.compressorLocked || w.faults.startKitFailed) && elec.contactorPulledIn,
        compOverloadTripped: w.state.compressorOverloadTripped,
        compGrounded: w.faults.compressorGrounded,
        fanCurrentAmps: elec.condFanAmps,
        fanRunning: walkinSnap.condFanRunning,
        fanRpm: walkinSnap.condFanRunning ? 850 : 0,
        fanWobble: false,
        transformerSecVac: 0,
        ghostNodeVac10M: 0,
        ghostNodeVacLoZ: 0,
        nodeVoltagesToGnd: { ...elec.nodeVoltagesMag },
        wires,
        meterReading: s.lastMeterRes.reading,
        liveDeadLive: { ...s.liveDeadLive },
        activeJumpers: [],
        meterFuseBlown: s.meterFuseBlown
      },
      thermo: thermoSnap,
      walkin: walkinSnap,
      workspace: {
        bagPlaced: s.bagPlaced,
        bagOpen: s.bagOpen,
        activeToolId: s.activeToolId,
        quickPocketToolIds: [...s.quickPocketToolIds],
        elecPanelRemoved: w.condElecOpen || w.evapElecOpen,
        topGrilleRemoved: w.condHoodRemoved,
        fusiteCoverRemoved: false,
        disconnectDoorOpen: w.condElecOpen,
        elecScrewsRemoved: [],
        topScrewsRemoved: [],
        trayScrewCount: 0,
        leftInUnitToolIds: Array.from(s.leftInUnitToolIds),
        soapAppliedOnPort: s.soapAppliedOnPort,
        soapBubblesVisible: s.soapBubblesVisible,
        condenserCleaned: w.condenserCleaned,
        coreReplaced: false,
        drierReplaced: s.drierReplaced,
        capReplaced: false,
        contactorReplaced: s.contactorReplaced,
        fuseReplaced: false,
        hpsReset: w.state.hpcClosed,
        tightenedSpades: s.tightenedSpades,
        installedPartIds: [...s.installedPartIds],
        heldWireId: s.heldWireId,
        heldWireEnd: s.heldWireEnd,
        physicalParts: clonePhysicalParts(s.physicalParts),
        miswiredWireIds: [],
        requireManualDoorOpen: false,
        diagnosisInspected: s.diagnosisInspected,
        thermalInspected: s.thermalInspected
      },
      pendingBlackBox: s.pendingBlackBox,
      safetyStrikes: s.safetyStrikes,
      lastSafetyStrike: s.lastSafetyStrike ? { ...s.lastSafetyStrike } : null,
      safetyGameOver: s.safetyGameOver,
      statusMessages: [...s.statusMessages],
      completedOnboardingSteps: Array.from(s.completedSteps),
      toolCallCounts: { ...s.toolCallCounts },
      wastedParts: [...s.wastedParts],
      safetyViolations: [...s.safetyViolations],
      signOffGate
    };
  }
  if (isPitcoState(s)) {
    const f = s.fryer!;
    const nodeVoltagesToGnd: Record<string, number> = {};
    for (const [node, mv] of Object.entries(f.lastCircuit.nodeVoltagesMv)) {
      nodeVoltagesToGnd[node] = mv / 1000;
    }

    const wires: SimSnapshot['electrical']['wires'] = {};
    for (const wid of PITCO_WIRE_IDS) {
      const spec = PITCO_WIRE_ENDPOINT_SPECS[wid];
      const ws = f.wireStates[wid];
      const ma = f.lastCircuit.branchCurrentsMa[wid] ?? 0;
      const fromNodeId = ws?.fromNodeId !== undefined ? ws.fromNodeId : spec.fromDefault;
      const toNodeId = ws?.toNodeId !== undefined ? ws.toNodeId : spec.toDefault;
      const movableEnd = spec.movableEnd === 'from' ? 'from' : 'to';
      wires[wid] = {
        id: wid,
        status: ws?.status ?? 'seated',
        partialResistanceOhm: ws?.partialResistanceOhm ?? 0,
        currentAmpsRms: ma / 1000,
        energized: ma > 1,
        voltageToGndRms: nodeVoltagesToGnd[toNodeId ?? 'TH_TP'] ?? 0,
        fromNodeId,
        toNodeId,
        landedNodeId: movableEnd === 'from' ? fromNodeId : toNodeId,
        defaultNodeId: movableEnd === 'from' ? spec.fromDefault : spec.toDefault,
        domain: 'millivolt_dc'
      };
    }

    return {
      mode: s.mode,
      ticket: s.ticket,
      environment: { ...s.environment },
      applianceId: s.ticket.applianceId,
      refrigerant: 'NONE',
      elapsedSimSec: s.elapsedSimSec,
      timeLapse: s.timeLapse,
      activeFaultIds: Array.from(s.activeFaultIds),
      electrical: {
        disconnectClosed: f.gasSupplyOpen,
        lotoInstalled: s.lotoInstalled,
        thermostatCallY: f.oilVat.tstatClosed,
        hpsClosed: !f.oilVat.hiLimitTripped,
        lpsClosed: f.drainValveClosed && !s.activeFaultIds.has('pitco_open_drain_switch'),
        fuseIntact: true,
        contactorClosed: f.lastCircuit.mainValvePullsIn,
        contactorChattering: false,
        contactorResistanceOhm: 0.08,
        contactorDropVac: f.lastCircuit.hiLimitDropMv / 1000,
        contactorArcFlash: false,
        coilVoltsVac: f.lastCircuit.gasValveCoilMv / 1000,
        loadVoltsT1T2: f.lastCircuit.thermopileLoadedMv / 1000,
        capHermUf: 0,
        capFanUf: 0,
        capHermVolts: 0,
        capStoredVolts: 0,
        capDischargeLegs: { hermDischarged: true, fanDischarged: true },
        verifiedPowerOff0v: false,
        capBulgeFactor: 0,
        capSmokeActive: false,
        compPhaseShiftDeg: 0,
        compCurrentAmps: f.lastCircuit.loopCurrentMa / 1000,
        compRunning: f.gasSupplyOpen && f.lastCircuit.mainValvePullsIn,
        compLockedRotor: false,
        compOverloadTripped: f.oilVat.hiLimitTripped,
        compGrounded: false,
        fanCurrentAmps: 0,
        fanRunning: false,
        fanRpm: 0,
        fanWobble: false,
        transformerSecVac: 0,
        ghostNodeVac10M: 0,
        ghostNodeVacLoZ: 0,
        nodeVoltagesToGnd,
        wires,
        meterReading: s.lastMeterRes.reading,
        liveDeadLive: { ...s.liveDeadLive },
        activeJumpers: [],
        meterFuseBlown: false
      },
      thermo: s.lastThermoSnap,
      fryer: buildFryerSnapshot(s, f),
      workspace: {
        bagPlaced: s.bagPlaced,
        bagOpen: s.bagOpen,
        activeToolId: s.activeToolId,
        quickPocketToolIds: [...s.quickPocketToolIds],
        elecPanelRemoved: f.doorOpen,
        topGrilleRemoved: false,
        fusiteCoverRemoved: false,
        disconnectDoorOpen: f.doorOpen,
        elecScrewsRemoved: [],
        topScrewsRemoved: [],
        trayScrewCount: 0,
        leftInUnitToolIds: Array.from(s.leftInUnitToolIds),
        soapAppliedOnPort: s.soapAppliedOnPort,
        soapBubblesVisible: f.gasLeakSoapBubbles,
        condenserCleaned: false,
        coreReplaced: false,
        drierReplaced: false,
        capReplaced: false,
        contactorReplaced: false,
        fuseReplaced: false,
        hpsReset: !f.oilVat.hiLimitTripped,
        tightenedSpades: s.tightenedSpades,
        installedPartIds: [...s.installedPartIds],
        heldWireId: s.heldWireId,
        heldWireEnd: s.heldWireEnd,
        physicalParts: clonePhysicalParts(s.physicalParts),
        miswiredWireIds: computePitcoMiswiredIds(f),
        requireManualDoorOpen,
        diagnosisInspected: s.diagnosisInspected,
        thermalInspected: s.thermalInspected
      },
      pendingBlackBox: s.pendingBlackBox,
      safetyStrikes: s.safetyStrikes,
      lastSafetyStrike: s.lastSafetyStrike ? { ...s.lastSafetyStrike } : null,
      safetyGameOver: s.safetyGameOver,
      statusMessages: [...s.statusMessages],
      completedOnboardingSteps: Array.from(s.completedSteps),
      toolCallCounts: { ...s.toolCallCounts },
      wastedParts: [...s.wastedParts],
      safetyViolations: [...s.safetyViolations],
      signOffGate
    };
  }

  const mna = s.lastMnaRes;
  const nodeVoltagesToGnd: Record<string, number> = {};
  for (const [node, c] of mna.acSolution.nodeVoltages.entries()) {
    nodeVoltagesToGnd[node] = Math.hypot(c.re, c.im);
  }

  // Ghost voltage quick telemetry (10MΩ vs LoZ)
  const ghost10M = evaluateMeter(s.elec, {
    mode: 'VAC_AUTO',
    redNode: 'GHOST_FLOAT',
    blackNode: 'GND',
    clampedWireId: null,
    fuseBlown: false,
    leadResistanceOhm: 0.2,
    capStoredVolts: 0,
    isManualRanging: false,
    hasClampJaw: false,
    hasLoZ: true
  }).reading.value ?? 0;

  const ghostLoZ = evaluateMeter(s.elec, {
    mode: 'VAC_LOZ',
    redNode: 'GHOST_FLOAT',
    blackNode: 'GND',
    clampedWireId: null,
    fuseBlown: false,
    leadResistanceOhm: 0.2,
    capStoredVolts: 0,
    isManualRanging: false,
    hasClampJaw: false,
    hasLoZ: true
  }).reading.value ?? 0;

  const wires: SimSnapshot['electrical']['wires'] = {};
  for (const [id, ws] of Object.entries(s.elec.wireStates)) {
    const spec = WIRE_ENDPOINT_SPECS[id];
    const bi = mna.branchCurrents[id] ?? { re: 0, im: 0 };
    const amps = Math.hypot(bi.re, bi.im);
    const fromNodeId = ws.fromNodeId !== undefined ? ws.fromNodeId : spec?.fromDefault ?? null;
    const toNodeId = ws.toNodeId !== undefined ? ws.toNodeId : spec?.toDefault ?? null;
    const movableEnd = spec?.movableEnd === 'from' ? 'from' : 'to';
    const landedNodeId = movableEnd === 'from' ? fromNodeId : toNodeId;
    const defaultNodeId = spec ? (movableEnd === 'from' ? spec.fromDefault : spec.toDefault) : undefined;
    wires[id] = {
      id,
      status: ws.status,
      partialResistanceOhm: ws.partialResistanceOhm,
      currentAmpsRms: amps,
      energized: amps > 0.02,
      voltageToGndRms: nodeVoltagesToGnd[id === 'W_DISC_L1' ? 'L1' : id === 'W_DISC_L2' ? 'L2' : 'T1'] ?? 0,
      fromNodeId,
      toNodeId,
      landedNodeId,
      defaultNodeId,
      domain: spec?.domain
    };
  }

  return {
    mode: s.mode,
    ticket: s.ticket,
    environment: { ...s.environment },
    applianceId: s.ticket.applianceId,
    refrigerant: s.thermoState.refrigerant,
    elapsedSimSec: s.elapsedSimSec,
    timeLapse: s.timeLapse,
    activeFaultIds: Array.from(s.activeFaultIds),
    electrical: {
      disconnectClosed: s.elec.disconnectClosed,
      lotoInstalled: s.lotoInstalled,
      thermostatCallY: s.elec.thermostatCallY,
      hpsClosed: s.elec.hpsClosed,
      lpsClosed: s.elec.lpsClosed,
      fuseIntact: s.elec.fuseIntact,
      contactorClosed: mna.contactorClosed,
      contactorChattering: mna.contactorChattering,
      contactorResistanceOhm: s.elec.contactorResistanceOhm,
      contactorDropVac: mna.contactorDropVac,
      contactorArcFlash: s.contactorArcFlashTimerSec > 0,
      coilVoltsVac: mna.coilVoltsVac,
      loadVoltsT1T2: mna.loadVoltsT1T2,
      capHermUf: s.elec.capHermUf,
      capFanUf: s.elec.capFanUf,
      capHermVolts: mna.capHermVolts,
      capStoredVolts: s.capStoredVolts,
      capDischargeLegs: { ...s.capDischargeLegs },
      verifiedPowerOff0v: s.verifiedPowerOff0v,
      capBulgeFactor: s.capBulgeFactor,
      capSmokeActive: s.capSmokeActive,
      compPhaseShiftDeg: mna.compPhaseShiftDeg,
      compCurrentAmps: mna.compCurrentAmps,
      compInrushAmps:
        mna.contactorClosed && s.elec.disconnectClosed
          ? (!mna.compRunning && mna.compCurrentAmps > 35
              ? Math.round(mna.compCurrentAmps * 10) / 10
              : Math.round(mna.compCurrentAmps * 4.6 * 10) / 10)
          : 0,
      compRunning: mna.compRunning,
      compLockedRotor: !mna.compRunning && mna.contactorClosed && s.elec.disconnectClosed && mna.compCurrentAmps > 35,
      compOverloadTripped: s.elec.compOverloadTripped,
      compGrounded: s.elec.compGrounded,
      fanCurrentAmps: mna.fanCurrentAmps,
      fanInrushAmps:
        mna.fanRunning && mna.contactorClosed && s.elec.disconnectClosed
          ? Math.round(mna.fanCurrentAmps * 3.1 * 10) / 10
          : 0,
      fanRunning: mna.fanRunning,
      fanRpm: s.fanRpm,
      fanWobble: mna.contactorClosed && s.elec.disconnectClosed && !mna.fanRunning && s.elec.capFanUf < 1.5,
      transformerSecVac: mna.transformerSecVac,
      ghostNodeVac10M: ghost10M,
      ghostNodeVacLoZ: ghostLoZ,
      nodeVoltagesToGnd,
      wires,
      meterReading: s.lastMeterRes.reading,
      liveDeadLive: { ...s.liveDeadLive },
      activeJumpers: [...s.elec.activeJumpers],
      meterFuseBlown: s.meterFuseBlown
    },
    thermo: s.lastThermoSnap,
    workspace: {
      bagPlaced: s.bagPlaced,
      bagOpen: s.bagOpen,
      activeToolId: s.activeToolId,
      quickPocketToolIds: [...s.quickPocketToolIds],
      elecPanelRemoved: s.elecPanelRemoved,
      topGrilleRemoved: s.topGrilleRemoved,
      fusiteCoverRemoved: s.fusiteCoverRemoved,
      disconnectDoorOpen: s.disconnectDoorOpen,
      elecScrewsRemoved: Array.from(s.elecScrewsRemoved),
      topScrewsRemoved: Array.from(s.topScrewsRemoved),
      trayScrewCount: s.elecScrewsRemoved.size + s.topScrewsRemoved.size,
      leftInUnitToolIds: Array.from(s.leftInUnitToolIds),
      soapAppliedOnPort: s.soapAppliedOnPort,
      soapBubblesVisible: s.soapBubblesVisible,
      condenserCleaned: s.condenserCleaned,
      coreReplaced: s.coreReplaced,
      drierReplaced: s.drierReplaced,
      capReplaced: s.capReplaced,
      contactorReplaced: s.contactorReplaced,
      fuseReplaced: s.fuseReplaced,
      hpsReset: s.hpsReset,
      tightenedSpades: s.tightenedSpades,
      installedPartIds: [...s.installedPartIds],
      heldWireId: s.heldWireId,
      heldWireEnd: s.heldWireEnd,
      physicalParts: clonePhysicalParts(s.physicalParts),
      miswiredWireIds: computeMiswiredWireIds(s),
      requireManualDoorOpen,
      diagnosisInspected: s.diagnosisInspected,
      thermalInspected: s.thermalInspected
    },
    pendingBlackBox: s.pendingBlackBox,
    safetyStrikes: s.safetyStrikes,
    lastSafetyStrike: s.lastSafetyStrike ? { ...s.lastSafetyStrike } : null,
    safetyGameOver: s.safetyGameOver,
    statusMessages: [...s.statusMessages],
    completedOnboardingSteps: Array.from(s.completedSteps),
    toolCallCounts: { ...s.toolCallCounts },
    wastedParts: [...s.wastedParts],
    safetyViolations: [...s.safetyViolations],
    signOffGate
  };
}

function createSimEngineImpl(
  emitCb?: (snapshot: SimSnapshot, invoice?: InvoiceBreakdown) => void
) {
  let state: WorkerState = createWorkerState(ONBOARDING_TICKETS[0], 'career');

  function emitSnapshot(invoice?: InvoiceBreakdown): { snapshot: SimSnapshot; invoice?: InvoiceBreakdown } {
    const snapshot = buildSnapshot(state);
    emitCb?.(snapshot, invoice);
    return { snapshot, invoice };
  }

  function handleCommand(cmd: SimCommand): { snapshot: SimSnapshot; invoice?: InvoiceBreakdown } {
    // Freeze job mutations once Strike 3 terminates the call (except reset/navigation/tick helpers)
    if (
      state.safetyGameOver &&
      cmd.type !== 'LOAD_TICKET' &&
      cmd.type !== 'STEP_SIM' &&
      cmd.type !== 'DISMISS_BLACK_BOX' &&
      cmd.type !== 'SET_TIME_LAPSE' &&
      cmd.type !== 'STOW_TOOL'
    ) {
      pushMsg(state, 'Job terminated due to 3 safety strikes — click Retry Job or load a new ticket.');
      return emitSnapshot();
    }

    if (cmd.type !== 'LOAD_TICKET') {
      const activeAdapter = getWorkerApplianceAdapter(state.ticket.applianceId);
      const check = activeAdapter.isCommandAllowed(cmd);
      if (!check.allowed) {
        if (check.reason) pushMsg(state, check.reason);
        return emitSnapshot();
      }
    }

    switch (cmd.type) {
    case 'LOAD_TICKET':
      state = createWorkerState(
        cmd.ticket,
        cmd.mode,
        cmd.refrigerantOverride,
        cmd.ownedToolIds,
        cmd.equippedByCat,
        cmd.calendar
      );
      return emitSnapshot();

    case 'SET_TIME_LAPSE':
      state.timeLapse = cmd.scale;
      pushMsg(state, `Time-Lapse set to ${cmd.scale}×`);
      break;

    case 'SET_AMBIENT': {
      if (!Number.isFinite(cmd.ambientTempF)) return emitSnapshot();
      const isPitco = isPitcoState(state);
      const clamped = isPitco
        ? Math.max(74, Math.min(104, cmd.ambientTempF))
        : Math.max(50, Math.min(115, cmd.ambientTempF));
      state.thermoState.ambientTempF = clamped;
      state.environment = { ...state.environment, ambientTempF: Math.round(clamped) };
      if (isPitco) {
        state.fryer!.oilVat.ambientTempF = clamped;
      }
      recomputeSimulation(state, 1.0, true);
      return emitSnapshot();
    }

    case 'SET_ENVIRONMENT': {
      if (!Number.isFinite(cmd.environment.ambientTempF)) return emitSnapshot();
      applyEnvironmentUpdate(state, cmd.environment);
      return emitSnapshot();
    }

    case 'SET_SANDBOX_ENVIRONMENT': {
      const p = cmd.patch;
      if (p.ambientTempF !== undefined && !Number.isFinite(p.ambientTempF)) {
        return emitSnapshot();
      }
      const isPitco = isPitcoState(state);
      const nextSeason = p.season ?? state.environment.season;
      const nextDateLabel =
        p.calendarDateLabel !== undefined
          ? p.calendarDateLabel
          : p.season && p.season !== state.environment.season
            ? defaultDateLabelForSeason(nextSeason)
            : state.environment.calendarDateLabel;
      const nextSeed = p.seed !== undefined
        ? normalizeSeedCode(p.seed, isPitco ? 'COM' : 'PHX')
        : state.environment.seed;
      const nextPropertySeed = p.propertySeed !== undefined
        ? normalizeSeedCode(p.propertySeed, isPitco ? 'COM' : 'PHX')
        : p.seed !== undefined
          ? nextSeed
          : (state.environment.propertySeed ?? nextSeed);
      const nextLotKind =
        p.lotKind ?? state.environment.lotKind ?? (isPitco ? 'commercial' : 'residential');
      const nextAccessCode =
        nextLotKind === 'commercial'
          ? (p.accessCode ?? deriveAccessCode(nextPropertySeed))
          : undefined;
      const merged: ScenarioEnvironmentConfig = {
        ...state.environment,
        ...p,
        seed: nextSeed,
        propertySeed: nextPropertySeed,
        lotKind: nextLotKind,
        accessCode: nextAccessCode,
        seedSource: 'sandbox_rng',
        season: nextSeason,
        calendarDateLabel: nextDateLabel
      };
      const lotChanged =
        nextLotKind !== state.environment.lotKind ||
        nextPropertySeed !== (state.environment.propertySeed ?? state.environment.seed) ||
        p.condenserPlacement !== undefined ||
        p.ladderType !== undefined;
      if (lotChanged) {
        state.bagPlaced = false;
        state.bagOpen = false;
      }
      applyEnvironmentUpdate(state, merged);
      if (isWalkinState(state) && lotChanged) {
        const meta = resolveWalkinLotMetadata(state.ticket, state.environment);
        state.walkin!.brandName = meta.brandName;
        state.walkin!.unitIdTag = meta.unitIdTag;
        state.walkin!.condenserPlacement = meta.condenserPlacement;
        state.walkin!.ladderType = meta.ladderType;
        state.walkin!.ladderState = meta.ladderState;
        state.walkin!.roofReached = meta.roofReached;
        state.walkin!.tagWeathered = meta.tagWeathered;
        state.walkin!.decoyWarningMsg = null;
      }
      if (p.applySeedFault) {
        const pool = isWalkinState(state)
          ? WALKIN_COOLER_FAULTS
          : isPitco
            ? PITCO_SG14_FAULTS
            : SPLIT_AC_FAULTS;
        if (pool.length > 0) {
          const rng = createSeededRng(`${nextPropertySeed}::FAULT`);
          const primary = pool[Math.floor(rng() * pool.length)];
          state.activeFaultIds = new Set([primary.id]);
          state.ticket = {
            ...state.ticket,
            activeFaultIds: [primary.id],
            customerComplaint: primary.symptoms[0] ?? state.ticket.customerComplaint
          };
          if (isWalkinState(state)) {
            applyWalkinFaultMutations(state, state.walkin!);
          } else if (isPitco) {
            state.fryer = createInitialFryerState(state.ticket, state.activeFaultIds, state.environment.ambientTempF);
          } else {
            applyFaultMutations(state);
          }
          recomputeSimulation(state, 0.25, true);
          pushMsg(state, `Applied seed ${nextPropertySeed} (${nextLotKind}) — fault synced.`);
        }
      }
      return emitSnapshot();
    }

    case 'SET_ELEVATION':
      if (!Number.isFinite(cmd.elevationFt)) return emitSnapshot();
      state.thermoState.elevationFt = Math.max(0, Math.min(6000, cmd.elevationFt));
      recomputeSimulation(state, 1.0, true);
      return emitSnapshot();

    case 'SET_REFRIGERANT':
      if (isWalkinState(state)) {
        const w = state.walkin!;
        const ref = asWalkinRefrigerant(cmd.refrigerant);
        const limits = WALKIN_DIAGNOSTIC_THRESHOLDS.lpcHpcPsig[ref];
        w.state.refrigerant = ref;
        w.state.lpcCutInPsig = limits.cutIn;
        w.state.lpcCutOutPsig = limits.cutOut;
        w.state.hpcCutOutPsig = limits.hpcCutOut;
        w.state.hpcResetPsig = limits.hpcReset;
        state.thermoState.refrigerant = ref;
        pushMsg(
          state,
          `Switched walk-in refrigerant to ${ref} (LPC ${limits.cutOut}/${limits.cutIn} psig, HPC ${limits.hpcCutOut} psig)`
        );
        recomputeSimulation(state, 0.2, true);
        return emitSnapshot();
      }
      if (cmd.refrigerant !== 'NONE') {
        state.thermoState.refrigerant = cmd.refrigerant;
        state.thermoState.factoryChargeOz = cmd.refrigerant === 'R-410A' ? 109 : 104;
        state.thermoState.chargeOz = state.thermoState.factoryChargeOz - state.faultsThermo.chargeLossOz;
        pushMsg(state, `Switched unit refrigerant to ${cmd.refrigerant}`);
      }
      recomputeSimulation(state, 1.0, true);
      return emitSnapshot();

    case 'TOGGLE_FAULT': {
      const activeAdapter = getWorkerApplianceAdapter(state.ticket.applianceId);
      if (isWalkinState(state)) {
        const w = state.walkin!;
        if (cmd.enabled) {
          state.activeFaultIds.add(cmd.faultId);
          pushMsg(state, `Injected fault: ${activeAdapter.getFaultLabel(cmd.faultId)}`);
        } else {
          state.activeFaultIds.delete(cmd.faultId);
          pushMsg(state, `Cleared fault: ${activeAdapter.getFaultLabel(cmd.faultId)}`);
        }
        applyWalkinFaultMutations(state, w);
        recomputeSimulation(state, 0.2, true);
        return emitSnapshot();
      }
      if (isPitcoState(state)) {
        const f = state.fryer!;
        if (cmd.enabled) {
          state.activeFaultIds.add(cmd.faultId);
          if (cmd.faultId === 'pitco_tripped_hi_limit') {
            f.oilVat.hiLimitTripped = true;
            f.pilotLit = false;
          } else if (cmd.faultId === 'pitco_welded_tstat') {
            f.oilVat.tstatClosed = true;
          } else if (cmd.faultId === 'pitco_open_tstat') {
            f.oilVat.tstatClosed = false;
          }
          pushMsg(state, `Injected fault: ${activeAdapter.getFaultLabel(cmd.faultId)}`);
        } else {
          state.activeFaultIds.delete(cmd.faultId);
          if (cmd.faultId === 'pitco_tripped_hi_limit') {
            f.oilVat.hiLimitTripped = false;
          }
          pushMsg(state, `Cleared fault: ${activeAdapter.getFaultLabel(cmd.faultId)}`);
        }
        recomputeSimulation(state, 0.2, true);
        return emitSnapshot();
      }
      if (cmd.enabled) {
        state.activeFaultIds.add(cmd.faultId);
        pushMsg(state, `Injected fault: ${activeAdapter.getFaultLabel(cmd.faultId)}`);
      } else {
        state.activeFaultIds.delete(cmd.faultId);
        if (cmd.faultId === 'ac_leaking_schrader' && !state.coreReplaced) {
          state.thermoState.chargeOz = state.thermoState.factoryChargeOz;
        }
        pushMsg(state, `Cleared fault: ${activeAdapter.getFaultLabel(cmd.faultId)}`);
      }
      applyFaultMutations(state);
      recomputeSimulation(state, 1.5, true);
      return emitSnapshot();
    }

    case 'PLACE_BAG':
      state.bagPlaced = true;
      pushMsg(state, 'Tool bag set down on concrete pad. Magnetic tray deployed.');
      break;

    case 'TOGGLE_BAG_OPEN':
      state.bagPlaced = true;
      state.bagOpen = cmd.open ?? !state.bagOpen;
      break;

    case 'EQUIP_TOOL':
      state.bagPlaced = true;
      state.activeToolId = cmd.toolId;
      if (cmd.toolId) {
        state.toolCallCounts[cmd.toolId] = (state.toolCallCounts[cmd.toolId] ?? 0) + 1;
        // Track into Quick-Pocket (max 1 starter, 2 Veto Pro Pac)
        const bagDef = TOOL_MAP.get(state.equippedByCat.bag ?? 'bag_canvas_tote');
        const maxQp = bagDef?.capabilities.quickPockets ?? 1;
        const filtered = state.quickPocketToolIds.filter((x) => x !== cmd.toolId);
        state.quickPocketToolIds = [cmd.toolId, ...filtered].slice(0, Math.max(2, maxQp));
      }
      break;

    case 'STOW_TOOL':
      state.activeToolId = null;
      state.redNode = null;
      state.blackNode = null;
      state.clampedWireId = null;
      state.leftInUnitToolIds.clear();
      state.thermoState.manifoldConnected.suction = false;
      state.thermoState.manifoldConnected.liquid = false;
      state.thermoState.manifoldConnected.recoveryRunning = false;
      state.thermoState.manifoldConnected.vacuumRunning = false;
      pushMsg(state, 'All tools stowed cleanly back into your tool bag.');
      break;

    case 'QUICK_POCKET_SWAP':
      if (state.quickPocketToolIds.length >= 2) {
        const next = state.quickPocketToolIds.find((id) => id !== state.activeToolId) ?? state.quickPocketToolIds[0];
        state.activeToolId = next;
        pushMsg(state, `Quick-Pocket swapped to ${TOOL_MAP.get(next)?.name ?? next}`);
      }
      break;

    case 'REMOVE_SCREW':
      if (cmd.screwId.startsWith('SCREW_ELEC')) state.elecScrewsRemoved.add(cmd.screwId);
      else state.topScrewsRemoved.add(cmd.screwId);
      pushMsg(state, `Removed ${cmd.screwId} → Magnetic Tray (${state.elecScrewsRemoved.size + state.topScrewsRemoved.size} in tray)`);
      break;

    case 'INSTALL_SCREW': {
      const isElec = cmd.screwId.startsWith('SCREW_ELEC');
      if (isElec && state.elecPanelRemoved) {
        pushMsg(state, 'Seat the electrical access cover back on the unit before reinstalling screws.');
        break;
      }
      if (!isElec && state.topGrilleRemoved) {
        pushMsg(state, 'Seat the top fan grille back on the unit before reinstalling screws.');
        break;
      }
      if (isElec) state.elecScrewsRemoved.delete(cmd.screwId);
      else state.topScrewsRemoved.delete(cmd.screwId);
      const remaining = isElec ? state.elecScrewsRemoved.size : state.topScrewsRemoved.size;
      pushMsg(
        state,
        remaining === 0
          ? `Fastened ${cmd.screwId} — all ${isElec ? 'electrical cover' : 'top grille'} screws seated!`
          : `Fastened ${cmd.screwId} (15 in-lb) — ${remaining} remaining.`
      );
      break;
    }

    case 'TOGGLE_PANEL':
      if (cmd.panel === 'elec') {
        if (cmd.removed && state.elecScrewsRemoved.size < 4) {
          pushMsg(state, `Cannot lift panel: ${4 - state.elecScrewsRemoved.size} × 5/16" hex screws still fastened!`);
        } else {
          state.elecPanelRemoved = cmd.removed;
          pushMsg(state, cmd.removed ? 'Electrical cover lifted and leaning on work mat.' : 'Electrical cover seated on cabinet tabs.');
        }
      } else if (cmd.panel === 'top') {
        if (cmd.removed && state.topScrewsRemoved.size < 4) {
          pushMsg(state, `Cannot lift fan grille: ${4 - state.topScrewsRemoved.size} × 1/4" screws still fastened!`);
        } else {
          state.topGrilleRemoved = cmd.removed;
        }
      } else if (cmd.panel === 'fusite') {
        state.fusiteCoverRemoved = cmd.removed;
      } else if (cmd.panel === 'disconnect_door') {
        state.disconnectDoorOpen = cmd.removed;
      }
      break;

    case 'TOGGLE_DISCONNECT':
      if (isWalkinState(state)) {
        if (cmd.closed && state.lotoInstalled) {
          pushMsg(state, 'Blocked by personal LOTO padlock! Remove padlock first.');
        } else {
          state.elec.disconnectClosed = cmd.closed;
          pushMsg(
            state,
            cmd.closed
              ? 'Walk-In 208/240V disconnect CLOSED (ON — energized!).'
              : 'Walk-In 208/240V disconnect pulled OFF.'
          );
        }
        break;
      }
      if (!state.disconnectDoorOpen) {
        pushMsg(state, 'Open the 60A disconnect door before operating the pull-out block.');
      } else if (cmd.closed && state.lotoInstalled) {
        pushMsg(state, 'Blocked by personal LOTO padlock! Remove padlock first.');
      } else {
        state.elec.disconnectClosed = cmd.closed;
        pushMsg(state, cmd.closed ? '60A disconnect block pushed IN (ON — 240V live!).' : '60A disconnect block pulled OUT (OFF).');
      }
      break;

    case 'TOGGLE_LOTO':
      if (isWalkinState(state)) {
        if (cmd.installed && state.elec.disconnectClosed) {
          pushMsg(state, 'Pull 208/240V disconnect OFF before installing LOTO padlock!');
        } else {
          state.lotoInstalled = cmd.installed;
          if (cmd.installed) state.lotoUsedProperly = true;
          pushMsg(state, cmd.installed ? 'Personal red LOTO padlock installed on walk-in disconnect.' : 'LOTO padlock removed.');
        }
        break;
      }
      if (cmd.installed && !state.disconnectDoorOpen) {
        pushMsg(state, 'Open the 60A disconnect door and pull the block OUT before applying LOTO.');
      } else if (cmd.installed && state.elec.disconnectClosed) {
        pushMsg(state, 'Pull 60A disconnect OUT before applying LOTO padlock!');
      } else {
        state.lotoInstalled = cmd.installed;
        if (cmd.installed) state.lotoUsedProperly = true;
        pushMsg(state, cmd.installed ? 'Personal red LOTO padlock installed on disconnect hasp.' : 'LOTO padlock removed.');
      }
      break;

    case 'TOGGLE_THERMOSTAT_Y':
      state.elec.thermostatCallY = cmd.callY;
      pushMsg(state, cmd.callY ? 'Thermostat calling for cooling (Y = 24V).' : 'Thermostat cooling call OFF.');
      break;

    case 'SET_WIRE_STATE': {
      if (isPitcoState(state)) {
        const f = state.fryer!;
        if (!f.doorOpen) {
          pushMsg(state, 'Open the fryer front cabinet door before servicing millivolt wires.');
          break;
        }
        const spec = PITCO_WIRE_ENDPOINT_SPECS[cmd.wireId as PitcoWireId];
        if (!spec) break;
        const existing = f.wireStates[cmd.wireId];
        f.wireStates[cmd.wireId] = {
          status: cmd.status,
          partialResistanceOhm: cmd.status === 'partial' ? 2.5 : 0,
          fromNodeId: existing?.fromNodeId ?? spec.fromDefault,
          toNodeId: existing?.toNodeId ?? spec.toDefault
        };
        pushMsg(state, `Wire ${spec.label} → ${cmd.status.toUpperCase()}`);
        break;
      }
      if (!state.elecPanelRemoved) {
        pushMsg(state, 'Remove the electrical access cover before disconnecting wires.');
        break;
      }
      const existing = state.elec.wireStates[cmd.wireId];
      const spec = WIRE_ENDPOINT_SPECS[cmd.wireId];
      if (!spec) {
        pushMsg(state, `Wire ${cmd.wireId} is fixed inside the chassis loom.`);
        break;
      }
      if (
        cmd.status === 'detached' &&
        cmd.wireId === 'W_HERM_COMPS' &&
        !state.ticket.isMistakeLab &&
        state.capStoredVolts > 20
      ) {
        pushMsg(
          state,
          'Discharge the capacitor first (bridge C ↔ HERM and C ↔ FAN with Driver [1], or press [BLD] on Meter) before isolating wires!'
        );
        break;
      }
      state.elec.wireStates[cmd.wireId] = {
        status: cmd.status,
        partialResistanceOhm: cmd.status === 'partial' ? 2.5 : 0,
        fromNodeId: cmd.status === 'seated' ? (existing?.fromNodeId ?? spec.fromDefault) : (existing?.fromNodeId ?? spec.fromDefault),
        toNodeId: cmd.status === 'seated' ? (existing?.toNodeId ?? spec.toDefault) : (existing?.toNodeId ?? spec.toDefault)
      };
      if (cmd.status === 'seated' && cmd.wireId === 'W_T1_CAPC' && state.activeFaultIds.has('ac_loose_spade')) {
        state.activeFaultIds.delete('ac_loose_spade');
        state.tightenedSpades = true;
        pushMsg(state, 'Reseated loose spade flush on 0.250" blade (fault cleared)!');
      } else {
        pushMsg(state, `Wire ${cmd.wireId} → ${cmd.status.toUpperCase()}`);
      }
      break;
    }

    case 'STAGE_PART': {
      stageSwappablePart(state, cmd.part);
      break;
    }

    case 'DETACH_WIRE': {
      if (isPitcoState(state)) {
        const f = state.fryer!;
        if (!f.doorOpen) {
          pushMsg(state, 'Open the fryer front cabinet door before pulling millivolt wires.');
          break;
        }
        const spec = PITCO_WIRE_ENDPOINT_SPECS[cmd.wireId as PitcoWireId];
        if (!spec) {
          pushMsg(state, `Unknown Pitco wire: ${cmd.wireId}`);
          break;
        }
        const existing = f.wireStates[cmd.wireId] ?? {
          status: 'seated' as const,
          partialResistanceOhm: 0,
          fromNodeId: spec.fromDefault,
          toNodeId: spec.toDefault
        };
        const end: 'from' | 'to' =
          spec.movableEnd === 'to'
            ? 'to'
            : spec.movableEnd === 'from'
              ? 'from'
              : (cmd.end ?? 'to');
        f.wireStates[cmd.wireId] = {
          status: 'detached',
          partialResistanceOhm: 0,
          fromNodeId: end === 'from' ? null : (existing.fromNodeId ?? spec.fromDefault),
          toNodeId: end === 'to' ? null : (existing.toNodeId ?? spec.toDefault)
        };
        if (cmd.hold === false) {
          state.heldWireId = null;
          state.heldWireEnd = null;
          pushMsg(state, `Unplugged ${spec.label} (dangling free).`);
        } else {
          state.heldWireId = cmd.wireId;
          state.heldWireEnd = end;
          pushMsg(state, `Pulled ${spec.label} free — click any Pitco terminal to land it.`);
        }
        break;
      }
      if (!state.elecPanelRemoved) {
        pushMsg(state, 'Remove the electrical access cover before pulling wires.');
        break;
      }
      const spec = WIRE_ENDPOINT_SPECS[cmd.wireId];
      if (!spec) {
        pushMsg(state, `Wire ${cmd.wireId} is fixed inside the chassis loom.`);
        break;
      }
      const existing = state.elec.wireStates[cmd.wireId] ?? {
        status: 'seated' as const,
        partialResistanceOhm: 0,
        fromNodeId: spec.fromDefault,
        toNodeId: spec.toDefault
      };
      const end: 'from' | 'to' = cmd.end ?? (spec.movableEnd === 'from' ? 'from' : 'to');
      const curNode = end === 'from' ? (existing.fromNodeId ?? spec.fromDefault) : (existing.toNodeId ?? spec.toDefault);
      const touchesCap = Boolean(curNode && CAP_NODES.has(curNode));
      if (!checkBareHandSafety(state, {
        highVoltage: spec.domain === 'high_voltage',
        touchesCap,
        contextText: `pulled ${cmd.wireId}`
      })) {
        break;
      }
      state.elec.wireStates[cmd.wireId] = {
        status: 'detached',
        partialResistanceOhm: 0,
        fromNodeId: end === 'from' ? null : (existing.fromNodeId ?? spec.fromDefault),
        toNodeId: end === 'to' ? null : (existing.toNodeId ?? spec.toDefault)
      };
      const capWiresLeft = countWiresOnNodes(state, CAP_NODES);
      const conWiresLeft = countWiresOnNodes(state, CONTACTOR_NODES);
      if (cmd.hold === false) {
        state.heldWireId = null;
        state.heldWireEnd = null;
        if (touchesCap && capWiresLeft === 0) {
          pushMsg(state, 'All capacitor wires unplugged — remove strap screw (5/16" Driver) to pull the capacitor.');
        } else if (!touchesCap && curNode && CONTACTOR_NODES.has(curNode) && conWiresLeft === 0) {
          pushMsg(state, 'All contactor wires unplugged — remove the 2 mounting screws (5/16" Driver) to pull the contactor.');
        } else {
          pushMsg(state, `Unplugged ${spec.label} (dangling free).`);
        }
      } else {
        state.heldWireId = cmd.wireId;
        state.heldWireEnd = end;
        pushMsg(state, `Pulled ${spec.label} free — click any compatible terminal (or staged part) to land it.`);
      }
      break;
    }

    case 'SELECT_WIRE': {
      if (!cmd.wireId) {
        state.heldWireId = null;
        state.heldWireEnd = null;
        pushMsg(state, 'Released wire.');
        break;
      }
      if (isPitcoState(state)) {
        const f = state.fryer!;
        const spec = PITCO_WIRE_ENDPOINT_SPECS[cmd.wireId as PitcoWireId];
        const existing = f.wireStates[cmd.wireId];
        if (!spec || !existing || existing.status !== 'detached') break;
        const end: 'from' | 'to' = cmd.end ?? (existing.fromNodeId === null ? 'from' : 'to');
        state.heldWireId = cmd.wireId;
        state.heldWireEnd = end;
        pushMsg(state, `Holding ${spec.label} — click Pitco terminal to land.`);
        break;
      }
      const spec = WIRE_ENDPOINT_SPECS[cmd.wireId];
      const existing = state.elec.wireStates[cmd.wireId];
      if (!spec || !existing || existing.status !== 'detached') break;
      const end: 'from' | 'to' = cmd.end ?? (existing.fromNodeId === null ? 'from' : 'to');
      state.heldWireId = cmd.wireId;
      state.heldWireEnd = end;
      pushMsg(state, `Holding ${spec.label} — click compatible terminal to land.`);
      break;
    }

    case 'LAND_WIRE': {
      if (isPitcoState(state)) {
        const f = state.fryer!;
        if (!f.doorOpen) {
          pushMsg(state, 'Open the fryer front cabinet door before landing millivolt wires.');
          break;
        }
        const spec = PITCO_WIRE_ENDPOINT_SPECS[cmd.wireId as PitcoWireId];
        if (!spec) break;
        if (!PITCO_VALID_NODE_SET.has(cmd.targetNodeId)) {
          pushMsg(state, `Incompatible terminal: ${cmd.targetNodeId} is not a Pitco millivolt terminal.`);
          break;
        }
        const existing = f.wireStates[cmd.wireId] ?? {
          status: 'detached' as const,
          partialResistanceOhm: 0,
          fromNodeId: spec.fromDefault,
          toNodeId: spec.toDefault
        };
        const end: 'from' | 'to' =
          spec.movableEnd === 'to'
            ? 'to'
            : spec.movableEnd === 'from'
              ? 'from'
              : (cmd.end ?? state.heldWireEnd ?? (existing.fromNodeId === null ? 'from' : 'to'));
        const nextFrom = end === 'from' ? cmd.targetNodeId : (existing.fromNodeId ?? spec.fromDefault);
        const nextTo = end === 'to' ? cmd.targetNodeId : (existing.toNodeId ?? spec.toDefault);
        if (nextFrom && nextTo && nextFrom === nextTo) {
          pushMsg(state, `Choose the opposite terminal — ${spec.label} is already anchored on ${cmd.targetNodeId}.`);
          break;
        }
        f.wireStates[cmd.wireId] = {
          status: nextFrom && nextTo ? 'seated' : 'detached',
          partialResistanceOhm: 0,
          fromNodeId: nextFrom,
          toNodeId: nextTo
        };
        state.heldWireId = null;
        state.heldWireEnd = null;
        const ok =
          (nextFrom === spec.fromDefault && nextTo === spec.toDefault) ||
          (nextFrom === spec.toDefault && nextTo === spec.fromDefault);
        if (ok) {
          pushMsg(state, `Landed ${spec.label} → ${cmd.targetNodeId}.`);
        } else {
          const expectedTarget = end === 'from' ? spec.fromDefault : spec.toDefault;
          pushMsg(
            state,
            `Wrong terminal: ${spec.label} is on ${cmd.targetNodeId} — expected ${expectedTarget} (check Pitco millivolt ladder!).`
          );
        }
        break;
      }
      if (!state.elecPanelRemoved) {
        pushMsg(state, 'Remove the electrical access cover before landing wires.');
        break;
      }
      const spec = WIRE_ENDPOINT_SPECS[cmd.wireId];
      if (!spec) break;
      const isControlNode =
        cmd.targetNodeId === 'COIL_A' ||
        cmd.targetNodeId === 'COIL_B' ||
        cmd.targetNodeId === 'LPS_OUT' ||
        cmd.targetNodeId === 'SEC_C' ||
        cmd.targetNodeId.startsWith('STAGE_CON_COIL_');
      const targetDomain: 'high_voltage' | 'control_24v' = isControlNode ? 'control_24v' : 'high_voltage';
      if (targetDomain !== spec.domain) {
        pushMsg(state, `Incompatible terminal: ${spec.label} is ${spec.domain === 'control_24v' ? '24V control' : '240V line/load'}.`);
        break;
      }
      const touchesCap = CAP_NODES.has(cmd.targetNodeId);
      if (!checkBareHandSafety(state, {
        highVoltage: targetDomain === 'high_voltage' && !cmd.targetNodeId.startsWith('STAGE_'),
        touchesCap,
        contextText: `landed ${cmd.wireId} onto ${cmd.targetNodeId}`
      })) {
        break;
      }
      const existing = state.elec.wireStates[cmd.wireId] ?? {
        status: 'detached' as const,
        partialResistanceOhm: 0,
        fromNodeId: spec.fromDefault,
        toNodeId: spec.toDefault
      };
      const end: 'from' | 'to' = cmd.end ?? state.heldWireEnd ?? (existing.fromNodeId === null ? 'from' : 'to');
      const otherEnd = end === 'from' ? (existing.toNodeId ?? spec.toDefault) : (existing.fromNodeId ?? spec.fromDefault);
      if (cmd.targetNodeId.startsWith('STAGE_FAN_') && otherEnd && otherEnd.startsWith('FAN_')) {
        pushMsg(state, 'Pull the fan-motor end (from) to transfer onto the staged fan motor, or land this bay end back in the electrical bay.');
        break;
      }
      const nextFrom = end === 'from' ? cmd.targetNodeId : (existing.fromNodeId ?? spec.fromDefault);
      const nextTo = end === 'to' ? cmd.targetNodeId : (existing.toNodeId ?? spec.toDefault);
      if (nextFrom && nextTo && nextFrom === nextTo) {
        pushMsg(state, `Choose the opposite terminal — ${spec.label} is already anchored on ${cmd.targetNodeId}.`);
        break;
      }
      state.elec.wireStates[cmd.wireId] = {
        status: nextFrom && nextTo ? 'seated' : 'detached',
        partialResistanceOhm: 0,
        fromNodeId: nextFrom,
        toNodeId: nextTo
      };
      state.heldWireId = null;
      state.heldWireEnd = null;
      if (cmd.wireId === 'W_T1_CAPC' && cmd.targetNodeId === 'CAP_C' && state.activeFaultIds.has('ac_loose_spade')) {
        state.activeFaultIds.delete('ac_loose_spade');
        state.tightenedSpades = true;
      }
      const isExpected =
        (nextFrom === spec.fromDefault && nextTo === spec.toDefault) ||
        (nextFrom === spec.toDefault && nextTo === spec.fromDefault) ||
        cmd.targetNodeId.startsWith('STAGE_');
      if (isExpected) {
        pushMsg(state, `Landed ${spec.label} → ${cmd.targetNodeId}.`);
      } else {
        const expectedTarget = end === 'from' ? spec.fromDefault : spec.toDefault;
        const shortShort = (id: string) =>
          id === 'CAP_C' ? 'C' : id === 'CAP_HERM' ? 'HERM' : id === 'CAP_FAN' ? 'FAN' : id === 'COIL_B' ? 'COIL B' : id === 'COIL_A' ? 'COIL A' : id;
        const wrongShort = shortShort(cmd.targetNodeId);
        const rightShort = shortShort(expectedTarget);
        pushMsg(
          state,
          `Wrong terminal: ${spec.label} is on ${wrongShort} — click ${wrongShort} (or the wire) to move it to ${rightShort}!`
        );
      }
      break;
    }

    case 'TOGGLE_MOUNT_SCREW': {
      const pp = state.physicalParts[cmd.part];
      if (!pp || !pp.requiredMountingScrews.includes(cmd.screwId)) break;
      const needsTop = cmd.part === 'fan_motor';
      if (needsTop && !state.topGrilleRemoved) {
        pushMsg(state, 'Unbolt and lift the top fan grille first.');
        break;
      }
      if (!needsTop && !state.elecPanelRemoved) {
        pushMsg(state, 'Remove the electrical access cover first.');
        break;
      }
      if (!checkBareHandSafety(state, {
        highVoltage: cmd.part === 'contactor' || cmd.part === 'fan_motor',
        touchesCap: false,
        contextText: `worked on ${cmd.part} mounting fastener`
      })) {
        break;
      }
      const idx = pp.mountingScrewsRemoved.indexOf(cmd.screwId);
      if (idx >= 0) {
        pp.mountingScrewsRemoved.splice(idx, 1);
        pushMsg(state, `Fastened ${cmd.screwId} on ${cmd.part}.`);
      } else {
        pp.mountingScrewsRemoved.push(cmd.screwId);
        pushMsg(state, `Removed ${cmd.screwId} (${pp.mountingScrewsRemoved.length}/${pp.requiredMountingScrews.length}).`);
      }
      break;
    }

    case 'REMOVE_MOUNTED_PART': {
      const pp = state.physicalParts[cmd.part];
      if (!pp || pp.mountedState === 'removed') break;
      if (isWalkinState(state) && isWalkinSwapPartKey(cmd.part)) {
        if (
          !checkBareHandSafety(state, {
            highVoltage: true,
            touchesCap: false,
            contextText: `removed ${WALKIN_PART_DISPLAY_NAMES[cmd.part]}`
          })
        ) {
          break;
        }
        pp.mountedState = 'removed';
        pushMsg(
          state,
          pp.stagedNew
            ? `Pulled old ${WALKIN_PART_DISPLAY_NAMES[cmd.part]} to salvage mat — click/drag new part into the glowing socket!`
            : `Pulled old ${WALKIN_PART_DISPLAY_NAMES[cmd.part]} — order replacement from Tablet [T] → Van Parts.`
        );
        break;
      }
      if (isPitcoState(state) && isPitcoSwapPartKey(cmd.part)) {
        const f = state.fryer!;
        if (!f.doorOpen) {
          pushMsg(state, 'Open the fryer front cabinet door before removing components.');
          break;
        }
        if (PITCO_FUEL_SIDE_PARTS.has(cmd.part) && !(f.gasKnob === 'OFF' || !f.gasSupplyOpen)) {
          state.safetyViolations.push(`Attempted to remove fuel-side ${cmd.part} while gas supply was live`);
          pushMsg(
            state,
            `SAFETY BLOCK (NFPA 54): Shut off manual gas supply or turn gas knob to OFF before removing ${PITCO_PART_DISPLAY_NAMES[cmd.part]}!`
          );
          break;
        }
        const remainingLeads = getSeatedPitcoWiresForPart(f, cmd.part);
        if (remainingLeads.length > 0) {
          pushMsg(
            state,
            `Unplug all electrical leads from ${PITCO_PART_DISPLAY_NAMES[cmd.part]} first (${remainingLeads.join(', ')}).`
          );
          break;
        }
        pp.mountedState = 'removed';
        if (cmd.part === 'gas_valve') {
          f.pilotLit = false;
          f.gasFittingsDisturbed = true;
          f.gasLeakSoapChecked = false;
        }
        pushMsg(
          state,
          pp.stagedNew
            ? `Pulled old ${PITCO_PART_DISPLAY_NAMES[cmd.part]} to salvage mat beside your bag — drag or click the new part into the glowing green socket!`
            : `Pulled old ${PITCO_PART_DISPLAY_NAMES[cmd.part]} to salvage mat beside your bag — order a replacement from Tablet [T] → Van Parts.`
        );
        break;
      }
      if (cmd.part === 'fan_motor') {
        if (!state.topGrilleRemoved) {
          pushMsg(state, 'Remove the 4× 1/4" top grille screws and lift the top shroud first.');
          break;
        }
        if (!checkBareHandSafety(state, { highVoltage: true, touchesCap: false, contextText: 'pulled fan motor' })) break;
        const fanWiresOnMotor = ['W_T1_FANC', 'W_CAPC_FANR', 'W_FAN_FANS'].filter((wid) => {
          const ws = state.elec.wireStates[wid];
          if (!ws || ws.status === 'detached') return false;
          const staged = Boolean(ws.fromNodeId?.startsWith('STAGE_FAN_') || ws.toNodeId?.startsWith('STAGE_FAN_'));
          return !staged;
        });
        if (fanWiresOnMotor.length > 0) {
          pushMsg(state, `Detach fan motor wires in electrical bay first (${fanWiresOnMotor.join(', ')}).`);
          break;
        }
        if (pp.mountingScrewsRemoved.length < pp.requiredMountingScrews.length) {
          pushMsg(state, `Remove all ${pp.requiredMountingScrews.length} fan motor mounting nuts first (${pp.mountingScrewsRemoved.length}/${pp.requiredMountingScrews.length}).`);
          break;
        }
      } else {
        if (!state.elecPanelRemoved) {
          pushMsg(state, 'Remove the electrical access cover first.');
          break;
        }
        if (cmd.part === 'cap_dual') {
          if (!checkBareHandSafety(state, { highVoltage: true, touchesCap: true, contextText: 'pulled capacitor' })) break;
          if (countWiresOnNodes(state, CAP_NODES) > 0) {
            pushMsg(state, 'Pull or transfer all wires off C, HERM & FAN before lifting the capacitor.');
            break;
          }
          if (pp.mountingScrewsRemoved.length < pp.requiredMountingScrews.length) {
            pushMsg(state, 'Remove the capacitor strap screw (CAP_STRAP_1) with the 5/16" driver first.');
            break;
          }
        } else if (cmd.part === 'contactor') {
          if (!checkBareHandSafety(state, { highVoltage: true, touchesCap: false, contextText: 'pulled contactor' })) break;
          if (countWiresOnNodes(state, CONTACTOR_NODES) > 0) {
            pushMsg(state, 'Detach or transfer all L1/L2/T1/T2 & Coil wires before pulling the contactor.');
            break;
          }
          if (pp.mountingScrewsRemoved.length < pp.requiredMountingScrews.length) {
            pushMsg(state, `Remove both contactor mounting screws first (${pp.mountingScrewsRemoved.length}/2).`);
            break;
          }
        }
      }
      pp.mountedState = 'removed';
      if (cmd.part === 'fuse_3a') {
        state.elec.fuseIntact = false;
        pushMsg(
          state,
          pp.stagedNew
            ? 'Pulled blown 3A fuse to salvage mat beside your bag — drag or click the new 3A fuse into the glowing green socket!'
            : 'Pulled blown 3A fuse to salvage mat beside your bag — empty socket ready! Order a new 3A fuse from Tablet [T] → Van Parts.'
        );
      } else if (cmd.part === 'cap_dual' || cmd.part === 'contactor') {
        const label = cmd.part === 'cap_dual' ? '45/5 µF dual cap' : 'Eaton C25 contactor';
        pushMsg(
          state,
          pp.stagedNew
            ? `Pulled old ${label} to salvage mat beside your bag — drag or click the new part into the glowing green socket!`
            : `Pulled old ${label} to salvage mat beside your bag — order a replacement from Tablet [T] → Van Parts.`
        );
      } else {
        pushMsg(state, `Removed old ${cmd.part} — click staged fresh replacement to install!`);
      }
      break;
    }

    case 'INSTALL_STAGED_PART': {
      const pp = state.physicalParts[cmd.part];
      if (!pp || !pp.stagedNew) {
        pushMsg(state, 'Fetch a replacement part from Tablet [T] → Van Parts first.');
        break;
      }
      if (pp.mountedState !== 'removed') {
        pushMsg(
          state,
          isPitcoState(state)
            ? `Remove the old ${cmd.part} first (shut off gas if fuel-side & unplug all leads).`
            : `Remove the old ${cmd.part} first (pull wires & mounting screws).`
        );
        break;
      }
      pp.mountedState = 'new_installed';
      pp.stagedNew = false;
      state.installedPartIds.push(cmd.part);

      if (isWalkinState(state) && isWalkinSwapPartKey(cmd.part)) {
        const w = state.walkin!;
        const clearFault = (fid: string, msg: string) => {
          if (state.activeFaultIds.has(fid)) {
            state.activeFaultIds.delete(fid);
            pushMsg(state, msg);
            return true;
          }
          return false;
        };
        let resolved = false;
        switch (cmd.part) {
          case 'evap_fan_motor':
            resolved = clearFault('wic_evap_fan_failed', 'Installed new Evaporator Fan Motor — airflow restored!');
            break;
          case 'txv_valve':
            resolved =
              clearFault('wic_txv_starved', 'Installed new Sporlan TXV — superheat control restored!') ||
              clearFault('wic_txv_flooding', 'Installed new Sporlan TXV — floodback resolved!');
            break;
          case 'solenoid_valve':
            resolved =
              clearFault('wic_solenoid_coil_open', 'Installed new Liquid-Line Solenoid Valve — pump-down active!') ||
              clearFault('wic_solenoid_leaking', 'Installed new Liquid-Line Solenoid Valve — seat leak fixed!');
            break;
          case 'room_thermostat':
            resolved =
              clearFault('wic_room_stat_open', 'Installed new Room Thermostat — cooling call restored!') ||
              clearFault('wic_room_stat_closed', 'Installed new Room Thermostat — setpoint cycle restored!');
            break;
          case 'defrost_timer':
            resolved =
              clearFault('wic_defrost_clock_dead', 'Installed new Paragon 8145 Defrost Timer — clock motor running!') ||
              clearFault('wic_defrost_stuck_on', 'Installed new Paragon 8145 Defrost Timer — cooling output restored!');
            break;
          case 'walkin_compressor':
            resolved =
              clearFault('wic_compressor_locked', 'Installed new Scroll Compressor — pump-down running!') ||
              clearFault('wic_compressor_open', 'Installed new Scroll Compressor — windings healthy!');
            w.state.compressorOverloadTripped = false;
            break;
          case 'condenser_fan_motor':
            resolved = clearFault('wic_cond_fan_failed', 'Installed new Condenser Fan Motor — head pressure dropping!');
            break;
          case 'walkin_contactor':
            resolved =
              clearFault('wic_contactor_pitted', 'Installed new 3-Pole Contactor — clean < 0.1 V pole drop!') ||
              clearFault('wic_contactor_open', 'Installed new 3-Pole Contactor — poles pulling in!');
            state.contactorReplaced = true;
            break;
          case 'walkin_start_kit':
            resolved = clearFault('wic_start_kit_failed', 'Installed new Hard-Start Kit (25 µF healthy)!');
            break;
          case 'dual_pressure_control':
            resolved =
              clearFault('wic_hpc_tripped', 'Installed new Johnson P70 Dual Pressure Control — safeties closed!') ||
              clearFault('wic_lpc_misadjusted', 'Installed new Dual Pressure Control — LPC calibrated!');
            w.state.hpcClosed = true;
            w.state.lpcClosed = true;
            break;
        }
        if (!resolved) {
          state.wastedParts.push(cmd.part);
          pushMsg(state, `Installed new ${WALKIN_PART_DISPLAY_NAMES[cmd.part]} (old part was still healthy).`);
        }
        applyWalkinFaultMutations(state, w);
        break;
      }

      if (isPitcoState(state) && isPitcoSwapPartKey(cmd.part)) {
        const f = state.fryer!;
        switch (cmd.part) {
          case 'thermopile':
            if (state.activeFaultIds.has('pitco_weak_thermopile')) {
              state.activeFaultIds.delete('pitco_weak_thermopile');
              pushMsg(state, 'Mounted new Pitco 60125501 750 mV thermopile — reconnect TP & TH_TP leads!');
            } else {
              state.wastedParts.push('pitco_thermopile');
              pushMsg(state, 'Mounted new thermopile (old thermopile was healthy) — reconnect TP & TH_TP leads.');
            }
            break;
          case 'hi_limit':
            f.oilVat.hiLimitTripped = false;
            if (state.activeFaultIds.has('pitco_tripped_hi_limit')) {
              state.activeFaultIds.delete('pitco_tripped_hi_limit');
              pushMsg(state, 'Mounted new Pitco PP10084 450°F manual-reset Hi-Limit — reconnect HL_1 & HL_2 leads!');
            } else {
              state.wastedParts.push('pitco_hi_limit');
              pushMsg(state, 'Mounted new Hi-Limit (old Hi-Limit was healthy) — reconnect HL_1 & HL_2 leads.');
            }
            break;
          case 'operating_tstat':
            if (state.activeFaultIds.has('pitco_welded_tstat') || state.activeFaultIds.has('pitco_open_tstat')) {
              state.activeFaultIds.delete('pitco_welded_tstat');
              state.activeFaultIds.delete('pitco_open_tstat');
              f.oilVat.tstatClosed = f.oilVat.oilTempF <= f.oilVat.operatingDialTempF - 5;
              pushMsg(state, 'Mounted new Pitco P5047588 operating thermostat — reconnect TSTAT_1 & TSTAT_2 leads!');
            } else {
              state.wastedParts.push('pitco_operating_tstat');
              pushMsg(state, 'Mounted new operating thermostat (old thermostat was healthy) — reconnect TSTAT_1 & TSTAT_2 leads.');
            }
            break;
          case 'gas_valve':
            f.gasFittingsDisturbed = true;
            f.gasLeakSoapChecked = false;
            if (state.activeFaultIds.has('pitco_failed_gas_valve')) {
              state.activeFaultIds.delete('pitco_failed_gas_valve');
              pushMsg(
                state,
                'Mounted new Robertshaw 7000MVRLC gas valve (2.0 Ω main coil) — reconnect TP/TH_TP/TH leads & run NFPA 54 soap-bubble leak check!'
              );
            } else {
              state.wastedParts.push('pitco_gas_valve');
              pushMsg(
                state,
                'Mounted new gas valve (old gas valve was healthy) — reconnect leads & run NFPA 54 soap-bubble leak check!'
              );
            }
            break;
          case 'drain_switch':
            if (state.activeFaultIds.has('pitco_open_drain_switch')) {
              state.activeFaultIds.delete('pitco_open_drain_switch');
              pushMsg(state, 'Mounted new drain-valve safety interlock switch — reconnect DRAIN_1 & DRAIN_2 leads!');
            } else {
              state.wastedParts.push('pitco_drain_switch');
              pushMsg(state, 'Mounted new drain switch (old switch was healthy) — reconnect DRAIN_1 & DRAIN_2 leads.');
            }
            break;
        }
        break;
      }

      if (cmd.part === 'fuse_3a') {
        state.fuseReplaced = true;
        state.elec.fuseIntact = true;
        if (state.activeFaultIds.has('ac_blown_3a_fuse')) {
          state.activeFaultIds.delete('ac_blown_3a_fuse');
          pushMsg(state, 'Snapped fresh 3A purple ATC fuse into holder (fault cleared)!');
        } else {
          state.wastedParts.push('fuse_atc_3a');
          pushMsg(state, 'Installed fresh 3A fuse (old fuse was still good).');
        }
      } else if (cmd.part === 'cap_dual') {
        const transferred = remapStagedWireNodes(state, 'STAGE_CAP_');
        state.capStoredVolts = 0;
        state.capDischargeLegs = { hermDischarged: true, fanDischarged: true };
        const hadOpenCap = state.activeFaultIds.has('ac_open_cap_bulged');
        if (state.activeFaultIds.has('ac_weak_cap_18') || hadOpenCap || state.activeFaultIds.has('ac_open_fan_cap')) {
          state.activeFaultIds.delete('ac_weak_cap_18');
          state.activeFaultIds.delete('ac_open_cap_bulged');
          state.activeFaultIds.delete('ac_open_fan_cap');
          state.capReplaced = true;
          state.elec.capHermUf = 45;
          state.elec.capFanUf = 5;
          state.capBulgeFactor = 0;
          state.capSmokeActive = false;
          if (hadOpenCap && !state.activeFaultIds.has('ac_comp_hot_overload')) {
            state.elec.compOverloadTripped = false;
            state.compLraTimerSec = 0;
          }
          pushMsg(state, `Mounted new 45/5 µF capacitor${transferred > 0 ? ` (${transferred} staged wires transferred!)` : ' — tighten strap screw & land C/HERM/FAN!'}`);
        } else {
          state.wastedParts.push('cap_dual_45_5');
          pushMsg(state, 'Mounted new capacitor (old capacitor was healthy).');
        }
      } else if (cmd.part === 'contactor') {
        const transferred = remapStagedWireNodes(state, 'STAGE_CON_');
        if (state.activeFaultIds.has('ac_pitted_contactor') || state.activeFaultIds.has('ac_open_contactor_coil')) {
          state.activeFaultIds.delete('ac_pitted_contactor');
          state.activeFaultIds.delete('ac_open_contactor_coil');
          state.contactorReplaced = true;
          state.elec.contactorResistanceOhm = 0.02;
          state.elec.contactorCoilOpen = false;
          pushMsg(state, `Mounted new Eaton C25 contactor${transferred > 0 ? ` (${transferred} staged wires transferred!)` : ' — tighten 2 screws & land wires!'}`);
        } else {
          state.wastedParts.push('contactor_1p_30a');
          pushMsg(state, 'Mounted new contactor (old contactor was healthy).');
        }
      } else if (cmd.part === 'fan_motor') {
        const transferred = remapStagedWireNodes(state, 'STAGE_FAN_');
        state.elec.fanBearingLocked = false;
        pushMsg(state, `Mounted new 1/5 HP PSC fan motor${transferred > 0 ? ` (${transferred} leads transferred!)` : ' — tighten 4 nuts, land leads & close top shroud!'}`);
      }
      break;
    }

    case 'SET_METER_MODE':
      state.meterMode = cmd.mode;
      break;

    case 'SET_METER_PROBES':
      state.redNode = cmd.redNode;
      state.blackNode = cmd.blackNode;
      if (
        cmd.redNode &&
        cmd.blackNode &&
        (isPitcoState(state)
          ? Boolean(state.fryer?.doorOpen)
          : isWalkinState(state)
            ? Boolean(state.walkin?.doorOpen || state.walkin?.condElecOpen || state.walkin?.evapElecOpen)
            : state.elecPanelRemoved || state.disconnectDoorOpen)
      ) {
        state.diagnosisInspected = true;
      }
      break;

    case 'CLAMP_WIRE':
      state.clampedWireId = cmd.wireId;
      state.meterMode = 'AMPS_CLAMP';
      if (cmd.wireId) state.diagnosisInspected = true;
      break;

    case 'PROBE_TO_PROBE_CHECK': {
      const checkNode = getWorkerApplianceAdapter(state.ticket.applianceId).leadCheckNode;
      state.meterMode = 'CONT';
      state.redNode = checkNode;
      state.blackNode = checkNode;
      pushMsg(state, 'Probe-to-probe lead resistance check: 0.2 Ω (≤ 0.3 Ω PASS)');
      break;
    }

    case 'REPLACE_METER_FUSE':
      state.meterFuseBlown = false;
      state.completedSteps.add('lab_fuse_replaced');
      pushMsg(state, 'Replaced blown ceramic fuse inside multimeter.');
      break;

    case 'DISCHARGE_CAPACITOR':
      if (cmd.useBleedResistor) {
        const leg = cmd.leg ?? 'all';
        if (leg === 'herm') {
          state.capDischargeLegs.hermDischarged = true;
          if (state.capDischargeLegs.fanDischarged) {
            state.capStoredVolts = 0;
            state.capDischargedBeforeTest = true;
            pushMsg(state, 'Bridged C ↔ HERM & C ↔ FAN — Dual capacitor safely discharged to 0 V!');
          } else {
            state.capStoredVolts = Math.min(state.capStoredVolts, 140);
            pushMsg(state, 'Bridged C ↔ HERM through insulated discharge tool (HERM drained). Now bridge C ↔ FAN!');
          }
        } else if (leg === 'fan') {
          state.capDischargeLegs.fanDischarged = true;
          if (state.capDischargeLegs.hermDischarged) {
            state.capStoredVolts = 0;
            state.capDischargedBeforeTest = true;
            pushMsg(state, 'Bridged C ↔ FAN & C ↔ HERM — Dual capacitor safely discharged to 0 V!');
          } else {
            state.capStoredVolts = Math.min(state.capStoredVolts, 190);
            pushMsg(state, 'Bridged C ↔ FAN through insulated discharge tool (FAN drained). Now bridge C ↔ HERM!');
          }
        } else {
          state.capDischargeLegs = { hermDischarged: true, fanDischarged: true };
          state.capStoredVolts = 0;
          state.capDischargedBeforeTest = true;
          pushMsg(state, 'Capacitor safely discharged through 20 kΩ / 5 W bleed resistor.');
        }
      }
      break;

    case 'TEST_CAP_INSULATED_SHORT':
      state.capStoredVolts = 0;
      state.safetyViolations.push('Shorted capacitor with screwdriver');
      state.pendingBlackBox = {
        id: `bb-capshort-${Date.now()}`,
        kind: 'cap_screwdriver_short',
        title: 'ARC FLASH — SCREWDRIVER ACROSS CAPACITOR',
        timestampMs: Date.now(),
        chainSteps: [
          'Placed bare steel screwdriver shaft across charged 440V dual-run capacitor terminals.',
          'Peak discharge current > 200 A vaporized terminal plating and flashed an electric arc.',
          'Always bleed stored charge through a 20 kΩ / 5 W resistor before servicing!'
        ],
        citation: 'UL 810 / NFPA 70E Arc-Flash Safety',
        penaltyUsd: 40
      };
      break;

    case 'TOGGLE_JUMPER': {
      const idx = state.elec.activeJumpers.findIndex(
        (j) => (j.nodeA === cmd.nodeA && j.nodeB === cmd.nodeB) || (j.nodeA === cmd.nodeB && j.nodeB === cmd.nodeA)
      );
      if (idx >= 0) {
        state.elec.activeJumpers.splice(idx, 1);
        pushMsg(state, `Removed test jumper ${cmd.nodeA}↔${cmd.nodeB}`);
      } else {
        state.elec.activeJumpers.push({ nodeA: cmd.nodeA, nodeB: cmd.nodeB });
        pushMsg(state, `Clipped test jumper ${cmd.nodeA}↔${cmd.nodeB} (remember to remove before closeout!)`);
      }
      break;
    }

    case 'CLEAR_JUMPERS':
      state.elec.activeJumpers = [];
      pushMsg(state, 'Removed all alligator test jumpers.');
      break;

    case 'MANIFOLD_CONNECT':
      if (cmd.side === 'suction') {
        state.thermoState.manifoldConnected.suction = cmd.connected;
      } else {
        state.thermoState.manifoldConnected.liquid = cmd.connected;
      }
      if (cmd.connected) state.diagnosisInspected = true;
      if (cmd.withLhAdapter !== undefined) {
        state.thermoState.manifoldConnected.lhAdapterInstalled = cmd.withLhAdapter;
      }
      pushMsg(
        state,
        `${cmd.side === 'suction' ? 'Blue suction' : 'Red liquid'} hose ${cmd.connected ? 'connected (1/4" SAE)' : 'disconnected'}`
      );
      break;

    case 'MANIFOLD_PURGE':
      state.thermoState.manifoldConnected.purged = true;
      pushMsg(state, 'Manifold hoses purged cleanly.');
      break;

    case 'START_RECOVERY':
      if (isWalkinState(state)) {
        const w = state.walkin!;
        if (cmd.running && w.lastElec.contactorPulledIn && state.elec.disconnectClosed) {
          pushMsg(state, 'Pull walk-in disconnect OFF before starting refrigerant recovery!');
        } else {
          state.thermoState.manifoldConnected.recoveryRunning = cmd.running;
          if (cmd.running) {
            state.usedLoanerRecovery = (state.equippedByCat.recovery ?? 'recovery_loaner') === 'recovery_loaner';
            w.state.chargeOz = 0;
            w.faults.lowChargeOz = 0;
            pushMsg(state, `Recovering ${w.state.refrigerant} to 0 psig with EPA-certified machine...`);
          }
        }
        break;
      }
      if (cmd.running && state.lastMnaRes.compRunning) {
        pushMsg(state, 'Shut off condenser disconnect before starting refrigerant recovery!');
      } else {
        state.thermoState.manifoldConnected.recoveryRunning = cmd.running;
        if (cmd.running) {
          state.usedLoanerRecovery = (state.equippedByCat.recovery ?? 'recovery_loaner') === 'recovery_loaner';
          pushMsg(state, 'A2L/A1 recovery machine running → pulling to 0 psig...');
        }
      }
      break;

    case 'START_VACUUM':
      if (isWalkinState(state)) {
        const w = state.walkin!;
        if (w.state.chargeOz > 0.5) {
          pushMsg(state, 'Recover refrigerant to 0 psig BEFORE starting vacuum pump!');
        } else {
          state.thermoState.manifoldConnected.vacuumRunning = cmd.running;
          state.thermoState.manifoldConnected.vacuumDecayActive = false;
          if (cmd.running) {
            w.state.vacuumMicrons = Math.min(w.state.vacuumMicrons, 420);
            state.thermoState.manifoldConnected.vacuumMicrons = w.state.vacuumMicrons;
            pushMsg(state, 'Walk-in vacuum pump pulling down below 500 µm...');
          }
        }
        break;
      }
      if (state.thermoState.chargeOz > 0.5) {
        pushMsg(state, 'Recover refrigerant to 0 psig BEFORE starting vacuum pump!');
      } else {
        state.thermoState.manifoldConnected.vacuumRunning = cmd.running;
        state.thermoState.manifoldConnected.vacuumDecayActive = false;
        if (cmd.running) pushMsg(state, 'Vacuum pump pulling down toward ≤ 500 µm...');
      }
      break;

    case 'START_VACUUM_DECAY':
      state.thermoState.manifoldConnected.vacuumRunning = false;
      state.thermoState.manifoldConnected.vacuumDecayActive = true;
      state.thermoState.manifoldConnected.vacuumDecayStartMicrons = state.thermoState.manifoldConnected.vacuumMicrons;
      state.thermoState.manifoldConnected.vacuumDecayElapsedSec = 0;
      if (isWalkinState(state)) {
        state.walkin!.lastVacuumMicrons = state.walkin!.state.vacuumMicrons;
      }
      pushMsg(state, 'Vacuum isolated — monitoring decay hold (use 4× Time-Lapse to accelerate!).');
      break;

    case 'ADD_REFRIGERANT':
      if (isWalkinState(state)) {
        const w = state.walkin!;
        const ref = w.state.refrigerant;
        if ((ref === 'R-448A' || ref === 'R-449A' || ref === 'R-404A') && !cmd.asLiquid) {
          state.chargeMethodViolation = true;
          state.safetyViolations.push(`Vapor-charged zeotropic ${ref} blend`);
          pushMsg(state, `WARNING: ${ref} MUST be charged as LIQUID to prevent glide fractionation!`);
        }
        const added = Math.max(0, Math.min(64, cmd.oz));
        w.chargeAddedOz += added;
        if (w.faults.lowChargeOz > 0) {
          w.faults.lowChargeOz = Math.max(0, w.faults.lowChargeOz - added);
          if (w.faults.lowChargeOz <= 4) {
            state.activeFaultIds.delete('wic_low_charge');
            w.faults.lowChargeOz = 0;
            pushMsg(state, `Added ${added} oz liquid ${ref} — sight glass clear & low-charge fault resolved!`);
          } else {
            pushMsg(state, `Added ${added} oz liquid ${ref} (${w.faults.lowChargeOz.toFixed(0)} oz short of clear glass).`);
          }
        } else {
          w.state.chargeOz = Math.min(w.state.factoryChargeOz + 32, w.state.chargeOz + added);
          pushMsg(state, `Added ${added} oz ${cmd.asLiquid ? 'LIQUID' : 'VAPOR'} ${ref}.`);
        }
        state.refrigerantAddedLbs += added / 16;
        break;
      }
      if (state.thermoState.refrigerant === 'R-454B' && !cmd.asLiquid) {
        state.chargeMethodViolation = true;
        state.thermoState.chargeWarning = 'R-454B MUST be charged strictly as LIQUID to prevent blend fractionation!';
        state.safetyViolations.push('Vapor-charged zeotropic R-454B blend');
        pushMsg(state, 'WARNING: R-454B vapor-charged! Always invert cylinder for LIQUID charge.');
      } else {
        state.thermoState.chargeWarning = null;
      }
      state.thermoState.chargeOz = Math.min(state.thermoState.factoryChargeOz + 32, state.thermoState.chargeOz + cmd.oz);
      state.refrigerantAddedLbs += cmd.oz / 16;
      if (
        state.coreReplaced &&
        state.activeFaultIds.has('ac_leaking_schrader') &&
        Math.abs(state.thermoState.chargeOz - state.thermoState.factoryChargeOz) <= 8
      ) {
        state.activeFaultIds.delete('ac_leaking_schrader');
        pushMsg(state, `Charged ${state.thermoState.refrigerant} to ${state.thermoState.chargeOz.toFixed(0)} oz — leak fault cleared!`);
      } else {
        pushMsg(state, `Added ${cmd.oz} oz ${cmd.asLiquid ? 'LIQUID' : 'VAPOR'} ${state.thermoState.refrigerant} (Total: ${state.thermoState.chargeOz.toFixed(0)} oz)`);
      }
      break;

    case 'VENT_REFRIGERANT':
      state.thermoState.chargeOz = Math.max(0, state.thermoState.chargeOz - cmd.oz);
      state.safetyViolations.push('Intentional venting of regulated refrigerant');
      state.pendingBlackBox = {
        id: `bb-vent-${Date.now()}`,
        kind: 'illegal_venting',
        title: 'ILLEGAL REFRIGERANT VENTING — CAA VIOLATION',
        timestampMs: Date.now(),
        chainSteps: [
          `Released ${cmd.oz} oz of ${state.thermoState.refrigerant} directly to the atmosphere.`,
          'Clean Air Act Section 608 prohibits intentional venting of regulated HFC and A2L refrigerants.',
          '2026 statutory penalties reach up to $59,114/day administrative or $124,426/day judicial!'
        ],
        citation: '40 CFR § 19.4 / Clean Air Act § 608(c)',
        penaltyUsd: 150
      };
      break;

    case 'APPLY_SOAP_BUBBLES':
      state.diagnosisInspected = true;
      if (isWalkinState(state)) {
        const w = state.walkin!;
        state.soapAppliedOnPort = true;
        state.soapBubblesVisible = w.faults.lowChargeOz > 0 || state.activeFaultIds.has('wic_low_charge');
        pushMsg(
          state,
          state.soapBubblesVisible
            ? 'Big Blu bubbles forming at flare/Schrader fitting!'
            : 'Zero bubbles — fittings leak-tight.'
        );
        break;
      }
      if (isPitcoState(state)) {
        const f = state.fryer!;
        if (state.physicalParts.gas_valve.mountedState === 'removed') {
          pushMsg(state, 'Install the Robertshaw 7000MVRLC gas valve before running the NFPA 54 soap-bubble leak check.');
          break;
        }
        state.soapAppliedOnPort = true;
        f.gasLeakSoapBubbles = false;
        f.gasLeakSoapChecked = true;
        const targetLabel =
          cmd.target === 'gas_valve_union' || !cmd.target ? 'gas valve union' : cmd.target;
        pushMsg(
          state,
          `NFPA 54 soap-bubble leak test on ${targetLabel}: zero bubbles — leak-tight PASS.`
        );
        break;
      }
      state.soapAppliedOnPort = true;
      state.soapBubblesVisible = state.faultsThermo.leakingSchraderCore && !state.coreReplaced;
      pushMsg(
        state,
        state.soapBubblesVisible
          ? 'Big Blu soap bubbles growing rapidly at suction 1/4" SAE Schrader core!'
          : 'No bubbles detected on service ports.'
      );
      break;

    case 'CLEAN_CONDENSER':
      if (isWalkinState(state)) {
        const w = state.walkin!;
        w.condenserCleaned = true;
        w.state.condCoilDirtyPct = 4;
        if (state.activeFaultIds.has('wic_dirty_condenser')) {
          state.activeFaultIds.delete('wic_dirty_condenser');
          applyWalkinFaultMutations(state, w);
          pushMsg(state, 'Walk-in rooftop condenser coil washed clean — head pressure dropping!');
        } else {
          pushMsg(state, 'Walk-in condenser coil was already clean.');
        }
        break;
      }
      state.condenserCleaned = true;
      if (state.activeFaultIds.has('ac_dirty_condenser')) {
        state.activeFaultIds.delete('ac_dirty_condenser');
        state.faultsThermo.condenserBlockagePct = 0;
        pushMsg(state, 'Condenser coil washed clean — cottonwood blockage removed (0%)!');
      } else {
        state.wastedParts.push('coil_cleaner');
        pushMsg(state, 'Condenser coil was already clean.');
      }
      break;

    case 'REPLACE_PART': {
      state.installedPartIds.push(cmd.part);
      switch (cmd.part) {
        case 'cap_dual': {
          state.physicalParts.cap_dual.mountedState = 'new_installed';
          state.physicalParts.cap_dual.stagedNew = false;
          state.physicalParts.cap_dual.mountingScrewsRemoved = [];
          state.capStoredVolts = 0;
          const hadOpenCap = state.activeFaultIds.has('ac_open_cap_bulged');
          if (state.activeFaultIds.has('ac_weak_cap_18') || hadOpenCap || state.activeFaultIds.has('ac_open_fan_cap')) {
            state.activeFaultIds.delete('ac_weak_cap_18');
            state.activeFaultIds.delete('ac_open_cap_bulged');
            state.activeFaultIds.delete('ac_open_fan_cap');
            state.capReplaced = true;
            state.elec.capHermUf = 45;
            state.elec.capFanUf = 5;
            state.capBulgeFactor = 0;
            state.capSmokeActive = false;
            if (hadOpenCap && !state.activeFaultIds.has('ac_comp_hot_overload')) {
              state.elec.compOverloadTripped = false;
              state.compLraTimerSec = 0;
            }
            pushMsg(state, 'Installed new 45/5 µF 440V dual-run capacitor!');
          } else {
            state.wastedParts.push('cap_dual_45_5');
            pushMsg(state, 'Replaced healthy capacitor (wasted part noted).');
          }
          break;
        }
        case 'contactor':
          state.physicalParts.contactor.mountedState = 'new_installed';
          state.physicalParts.contactor.stagedNew = false;
          state.physicalParts.contactor.mountingScrewsRemoved = [];
          if (state.activeFaultIds.has('ac_pitted_contactor') || state.activeFaultIds.has('ac_open_contactor_coil')) {
            state.activeFaultIds.delete('ac_pitted_contactor');
            state.activeFaultIds.delete('ac_open_contactor_coil');
            state.contactorReplaced = true;
            state.elec.contactorResistanceOhm = 0.02;
            state.elec.contactorCoilOpen = false;
            pushMsg(state, 'Installed new Eaton C25CNB130T 1P+Shunt 30A contactor!');
          } else {
            state.wastedParts.push('contactor_1p_30a');
            pushMsg(state, 'Replaced healthy contactor (wasted part noted).');
          }
          break;
        case 'fuse_3a':
          state.physicalParts.fuse_3a.mountedState = 'new_installed';
          state.physicalParts.fuse_3a.stagedNew = false;
          if (state.activeFaultIds.has('ac_blown_3a_fuse') || !state.elec.fuseIntact) {
            state.activeFaultIds.delete('ac_blown_3a_fuse');
            state.fuseReplaced = true;
            state.elec.fuseIntact = true;
            pushMsg(state, 'Installed fresh 3A purple ATC control fuse!');
          } else {
            state.wastedParts.push('fuse_atc_3a');
            pushMsg(state, 'Replaced good 3A fuse (wasted part noted).');
          }
          break;
        case 'schrader_core':
          if (state.thermoState.chargeOz > 1.0) {
            pushMsg(state, 'Recover refrigerant to 0 psig before pulling Schrader core!');
          } else if (state.activeFaultIds.has('ac_leaking_schrader')) {
            state.coreReplaced = true;
            state.soapBubblesVisible = false;
            state.faultsThermo.leakingSchraderCore = false;
            state.faultsThermo.oilLeakCue = false;
            pushMsg(state, 'Replaced leaking suction Schrader core! Now evacuate ≤500 µm & weigh in charge.');
          } else {
            state.wastedParts.push('schrader_core');
            pushMsg(state, 'Replaced good Schrader core.');
          }
          break;
        case 'filter_drier':
          if (state.thermoState.chargeOz > 1.0) {
            pushMsg(state, 'Recover refrigerant to 0 psig before replacing filter drier!');
          } else if (state.activeFaultIds.has('ac_restricted_drier')) {
            state.activeFaultIds.delete('ac_restricted_drier');
            state.drierReplaced = true;
            state.faultsThermo.drierRestrictionLevel = 0;
            pushMsg(state, 'Replaced restricted Sporlan C-083-S liquid-line filter drier!');
          } else {
            state.wastedParts.push('filter_drier_083');
            pushMsg(state, 'Replaced good filter drier.');
          }
          break;
        case 'hps_reset':
          if (state.activeFaultIds.has('ac_hps_open_ghost') || state.thermoState.hpsTripped) {
            state.activeFaultIds.delete('ac_hps_open_ghost');
            state.hpsReset = true;
            state.faultsThermo.hpsFaultOpen = false;
            state.thermoState.hpsTripped = false;
            pushMsg(state, 'Reset High-Pressure Safety Switch (HPS closed).');
          }
          break;
        case 'tighten_spades': {
          const prevW = state.elec.wireStates.W_T1_CAPC;
          const specW = WIRE_ENDPOINT_SPECS.W_T1_CAPC;
          state.elec.wireStates.W_T1_CAPC = {
            status: 'seated',
            partialResistanceOhm: 0,
            fromNodeId: prevW?.fromNodeId ?? specW.fromDefault,
            toNodeId: prevW?.toNodeId ?? specW.toDefault
          };
          if (state.activeFaultIds.has('ac_loose_spade')) {
            state.activeFaultIds.delete('ac_loose_spade');
            state.tightenedSpades = true;
            pushMsg(state, 'Seated loose spade flush onto 0.250" blade!');
          }
          break;
        }
        case 'compressor_reset':
          if (state.activeFaultIds.has('ac_comp_hot_overload') || state.elec.compOverloadTripped) {
            state.activeFaultIds.delete('ac_comp_hot_overload');
            state.elec.compOverloadTripped = false;
            state.compLraTimerSec = 0;
            pushMsg(state, 'Cooled & reset compressor internal thermal overload.');
          }
          break;
      }
      break;
    }

    case 'DISMISS_BLACK_BOX':
      state.pendingBlackBox = null;
      break;

    case 'MARK_SCHEMATIC_OPENED':
      state.completedSteps.add('schematic_opened');
      break;

    case 'MARK_PHOTO_TAKEN':
      state.beforePhotoTaken = true;
      state.completedSteps.add('wiring_photo_snapped');
      break;

    case 'SYNC_TOOLS': {
      state.ownedToolIds = [...cmd.ownedToolIds];
      state.equippedByCat = { ...cmd.equippedByCat };
      if (state.activeToolId) {
        const activeDef = TOOL_MAP.get(state.activeToolId);
        if (activeDef) {
          const nextInCat = state.equippedByCat[activeDef.category];
          if (nextInCat && nextInCat !== state.activeToolId) {
            state.activeToolId = nextInCat;
          }
        }
      }
      break;
    }

    case 'TEST_GAS_MANIFOLD_WC': {
      if (!isPitcoState(state)) {
        pushMsg(state, 'Digital gas manometer manifold check is for the Pitco SG14 gas fryer.');
        break;
      }
      if (!state.ownedToolIds.includes('manometer_dual_port_digital') && state.mode !== 'sandbox') {
        pushMsg(state, 'Unlock the Dual-Port Digital Manometer in Tablet → Tool Shop to measure W.C. pressure.');
        break;
      }
      const f = state.fryer!;
      if (!f.doorOpen) {
        pushMsg(state, 'Open the fryer front control door to hook the manometer hose onto the gas valve pressure tap.');
        break;
      }
      state.diagnosisInspected = true;
      const liveFiring =
        f.gasSupplyOpen && f.pilotLit && f.gasKnob === 'ON' && f.lastCircuit.mainValvePullsIn;
      if (liveFiring) {
        f.measuredManifoldWc = PITCO_DIAGNOSTIC_THRESHOLDS.ngManifoldInWc;
        f.manometerChecked = true;
        pushMsg(
          state,
          `Dual-Port Manometer: ${f.measuredManifoldWc.toFixed(2)}" W.C. NG manifold pressure verified (spec ${PITCO_DIAGNOSTIC_THRESHOLDS.ngManifoldInWc.toFixed(1)}" W.C. ✓)`
        );
      } else {
        f.measuredManifoldWc = 0.0;
        pushMsg(
          state,
          'Dual-Port Manometer: 0.00" W.C. — ignite standing pilot and turn Gas Valve ON (calling) to verify 4.0" W.C. firing pressure.'
        );
      }
      break;
    }

    case 'MARK_THERMAL_INSPECTED': {
      if (!state.ownedToolIds.includes('thermal_flir_edge_pro') && state.mode !== 'sandbox') {
        pushMsg(state, 'Unlock the Handheld Thermal Imaging Camera in Tablet → Tool Shop.');
        break;
      }
      state.thermalInspected = true;
      state.diagnosisInspected = true;
      break;
    }

    case 'TOGGLE_FRYER_DOOR':
      if (isPitcoState(state)) {
        state.fryer!.doorOpen = cmd.open;
        pushMsg(state, cmd.open ? 'Fryer front cabinet door opened.' : 'Fryer front cabinet door closed & latched.');
      }
      break;

    case 'TOGGLE_GAS_SUPPLY':
      if (isPitcoState(state)) {
        const f = state.fryer!;
        f.gasSupplyOpen = cmd.open;
        if (!cmd.open) {
          f.pilotLit = false;
          pushMsg(state, 'Manual gas shutoff valve CLOSED (pilot & main gas isolated).');
        } else {
          pushMsg(state, 'Manual gas shutoff valve OPEN (7–9" W.C. NG supply live).');
        }
      }
      break;

    case 'SET_GAS_KNOB':
      if (isPitcoState(state)) {
        const f = state.fryer!;
        f.gasKnob = cmd.position;
        if (cmd.position === 'OFF') {
          f.pilotLit = false;
          f.pilotHeldSec = 0;
          pushMsg(state, 'Gas valve dial turned to OFF — pilot & main gas shut off.');
        } else if (cmd.position === 'PILOT') {
          pushMsg(state, 'Gas valve dial set to PILOT — hold knob down to purge & ignite standing pilot.');
        } else {
          pushMsg(
            state,
            f.pilotLit
              ? 'Gas valve dial set to ON — main burners armed.'
              : 'Gas valve dial set to ON (pilot is OUT — turn to PILOT and ignite first!).'
          );
        }
      }
      break;

    case 'HOLD_PILOT_IGNITE':
      if (isPitcoState(state)) {
        const f = state.fryer!;
        const holdSec = Math.max(0.2, Math.min(10, cmd.holdSec ?? 1.5));
        if (state.physicalParts.gas_valve.mountedState === 'removed') {
          pushMsg(state, 'Reinstall the Robertshaw 7000MVRLC gas valve before lighting the standing pilot.');
        } else if (!f.gasSupplyOpen) {
          pushMsg(state, 'Open the manual gas shutoff valve before lighting the pilot.');
        } else if (f.gasKnob === 'OFF') {
          pushMsg(state, 'Rotate gas valve knob to PILOT before holding to ignite.');
        } else {
          f.pilotHeldSec = Math.min(30, f.pilotHeldSec + holdSec);
          if (f.pilotHeldSec >= 1.0) {
            f.pilotLit = true;
            if (f.oilVat.hiLimitTripped) {
              pushMsg(
                state,
                'Pilot lights while held, but PP10084 Hi-Limit is open — oil must cool below 405°F and reset!'
              );
            } else if (state.activeFaultIds.has('pitco_clogged_pilot')) {
              pushMsg(state, 'Pilot lit with lazy yellow flame (low mV output — inspect/clean pilot orifice!).');
            } else {
              pushMsg(state, 'Standing pilot lit — crisp blue flame enveloping top 1/2" of thermopile.');
            }
          } else {
            pushMsg(state, `Purging pilot line (${f.pilotHeldSec.toFixed(1)}s held)...`);
          }
        }
      }
      break;

    case 'SET_FRYER_TSTAT_TEMP':
      if (isPitcoState(state) && Number.isFinite(cmd.tempF)) {
        const clamped = Math.max(
          PITCO_DIAGNOSTIC_THRESHOLDS.operatingDialMinF,
          Math.min(PITCO_DIAGNOSTIC_THRESHOLDS.operatingDialMaxF, Math.round(cmd.tempF))
        );
        state.fryer!.oilVat.operatingDialTempF = clamped;
        pushMsg(state, `Operating thermostat dial set to ${clamped}°F.`);
      }
      break;

    case 'RESET_HI_LIMIT':
      if (isPitcoState(state)) {
        const f = state.fryer!;
        if (!f.oilVat.hiLimitTripped && !state.activeFaultIds.has('pitco_tripped_hi_limit')) {
          pushMsg(state, '450°F Hi-Limit (PP10084) is already closed/reset.');
        } else if (!canResetHiLimit(f.oilVat)) {
          pushMsg(
            state,
            `Too hot to reset (${f.oilVat.oilTempF.toFixed(0)}°F) — oil must cool below ${HI_LIMIT_RESET_TEMP_F}°F before button clicks!`
          );
        } else {
          f.oilVat.hiLimitTripped = false;
          state.activeFaultIds.delete('pitco_tripped_hi_limit');
          pushMsg(
            state,
            state.activeFaultIds.has('pitco_welded_tstat')
              ? 'PP10084 Hi-Limit clicked reset — WARNING: check operating thermostat before walking away!'
              : 'PP10084 Hi-Limit reset (click!) — relight standing pilot and verify 350°F cycle.'
          );
        }
      }
      break;

    case 'TOGGLE_DRAIN_VALVE':
      if (isPitcoState(state)) {
        state.fryer!.drainValveClosed = cmd.closed;
        pushMsg(
          state,
          cmd.closed
            ? 'Oil drain valve CLOSED — interlock switch ready.'
            : 'Oil drain valve OPEN — drain interlock switch breaks millivolt loop!'
        );
      }
      break;

    case 'REPLACE_FRYER_PART':
      if (isPitcoState(state)) {
        const f = state.fryer!;
        if (isPitcoSwapPartKey(cmd.part)) {
          stageSwappablePart(state, cmd.part);
          break;
        }
        if (cmd.part === 'pilot_orifice' && f.gasSupplyOpen) {
          state.safetyViolations.push(`Serviced ${cmd.part} with manual gas valve open`);
          pushMsg(state, `Safety note: Close the manual gas shutoff valve before servicing ${cmd.part}!`);
        }
        state.installedPartIds.push(cmd.part);
        switch (cmd.part) {
          case 'pilot_orifice':
            if (state.activeFaultIds.has('pitco_clogged_pilot')) {
              state.activeFaultIds.delete('pitco_clogged_pilot');
              pushMsg(state, 'Cleaned & serviced pilot orifice — crisp blue cone engulfing thermopile tip!');
            } else {
              state.wastedParts.push('pitco_pilot_orifice');
              pushMsg(state, 'Serviced already-clean pilot orifice.');
            }
            break;
          case 'clean_spades':
            if (state.activeFaultIds.has('pitco_corroded_spades')) {
              state.activeFaultIds.delete('pitco_corroded_spades');
              state.tightenedSpades = true;
              pushMsg(state, 'Cleaned & re-crimped hi-limit/thermostat spade terminals (< 0.1 Ω drop)!');
            } else {
              pushMsg(state, 'Spade terminals were already clean and tight.');
            }
            break;
        }
      }
      break;

    case 'TOGGLE_WALKIN_DOOR':
      if (isWalkinState(state)) {
        state.walkin!.doorOpen = cmd.open;
        if (cmd.open) state.diagnosisInspected = true;
        pushMsg(state, cmd.open ? 'Walk-in cooler door swung open.' : 'Walk-in cooler door latched closed.');
      }
      break;

    case 'TOGGLE_WALKIN_PANEL':
      if (isWalkinState(state)) {
        const w = state.walkin!;
        if (cmd.panel === 'evap_guard') w.evapGuardRemoved = cmd.open;
        else if (cmd.panel === 'evap_elec') w.evapElecOpen = cmd.open;
        else if (cmd.panel === 'cond_hood') w.condHoodRemoved = cmd.open;
        else if (cmd.panel === 'cond_elec') w.condElecOpen = cmd.open;
        else if (cmd.panel === 'timer_cover') w.timerCoverOpen = cmd.open;
        if (cmd.open) state.diagnosisInspected = true;
        pushMsg(state, `Walk-in panel ${cmd.panel.replace(/_/g, ' ')} ${cmd.open ? 'opened' : 'closed'}.`);
      }
      break;

    case 'SET_WALKIN_SETPOINT':
      if (isWalkinState(state) && Number.isFinite(cmd.tempF)) {
        const clamped = Math.max(28, Math.min(48, Math.round(cmd.tempF)));
        state.walkin!.state.roomStatSetpointF = clamped;
        pushMsg(state, `Walk-in room thermostat setpoint adjusted to ${clamped}°F.`);
      }
      break;

    case 'SET_WALKIN_DEFROST_MODE':
      if (isWalkinState(state)) {
        const w = state.walkin!;
        w.state.defrostActive = cmd.defrostActive;
        if (!cmd.defrostActive && state.activeFaultIds.has('wic_defrost_stuck_on')) {
          pushMsg(state, 'Timer cam is jammed in defrost — replace the Paragon 8145 defrost timer.');
        } else {
          pushMsg(
            state,
            cmd.defrostActive
              ? 'Forced Paragon 8145 into off-cycle defrost (solenoid de-energized, fans clearing coil).'
              : 'Returned Paragon 8145 defrost timer to cooling cycle.'
          );
        }
      }
      break;

    case 'ADJUST_WALKIN_TXV':
      if (isWalkinState(state) && Number.isFinite(cmd.superheatOffsetF)) {
        const w = state.walkin!;
        w.state.txvSuperheatOffsetF = Math.max(-6, Math.min(12, Math.round(cmd.superheatOffsetF * 10) / 10));
        pushMsg(state, `TXV superheat stem adjusted (offset ${w.state.txvSuperheatOffsetF > 0 ? '+' : ''}${w.state.txvSuperheatOffsetF.toFixed(1)}°F).`);
      }
      break;

    case 'ADJUST_WALKIN_PRESSURE_CTRL':
      if (isWalkinState(state)) {
        const w = state.walkin!;
        const out = Math.max(5, Math.min(45, Math.round(cmd.lpcCutOutPsig)));
        const inn = Math.max(out + 10, Math.min(80, Math.round(cmd.lpcCutInPsig)));
        w.state.lpcCutOutPsig = out;
        w.state.lpcCutInPsig = inn;
        if (state.activeFaultIds.has('wic_lpc_misadjusted')) {
          const spec = WALKIN_DIAGNOSTIC_THRESHOLDS.lpcHpcPsig[w.state.refrigerant];
          if (Math.abs(out - spec.cutOut) <= 6 && Math.abs(inn - spec.cutIn) <= 8) {
            state.activeFaultIds.delete('wic_lpc_misadjusted');
            applyWalkinFaultMutations(state, w);
            pushMsg(state, `LPC calibrated to ${out}/${inn} psig (${w.state.refrigerant} spec) — fault cleared!`);
            break;
          }
        }
        pushMsg(state, `LPC adjusted to cut-out ${out} psig / cut-in ${inn} psig.`);
      }
      break;

    case 'RESET_WALKIN_HPC':
      if (isWalkinState(state)) {
        const w = state.walkin!;
        if (w.state.liquidPsig >= w.state.hpcResetPsig && !w.faults.condenserDirty && !w.faults.condFanFailed) {
          w.state.liquidPsig = w.state.hpcResetPsig - 20;
        }
        if (w.state.liquidPsig > w.state.hpcResetPsig) {
          pushMsg(
            state,
            `Cannot reset HPC while head pressure is high (${w.state.liquidPsig.toFixed(0)} > ${w.state.hpcResetPsig} psig) — fix airflow first!`
          );
        } else {
          w.state.hpcClosed = true;
          state.activeFaultIds.delete('wic_hpc_tripped');
          applyWalkinFaultMutations(state, w);
          pushMsg(state, 'Johnson P70 High-Pressure Control manual reset clicked CLOSED!');
        }
      }
      break;

    case 'DEICE_EVAP_COIL':
      if (isWalkinState(state)) {
        const w = state.walkin!;
        w.coilDeiced = true;
        w.state.evapFrostPct = 4;
        if (state.activeFaultIds.has('wic_evap_coil_iced')) {
          state.activeFaultIds.delete('wic_evap_coil_iced');
          applyWalkinFaultMutations(state, w);
          pushMsg(state, 'Evaporator coil completely de-iced — fin airflow restored!');
        } else {
          pushMsg(state, 'Evaporator coil cleared of light frost.');
        }
      }
      break;

    case 'CLEAN_WALKIN_CONDENSER':
      if (isWalkinState(state)) {
        const w = state.walkin!;
        w.condenserCleaned = true;
        w.state.condCoilDirtyPct = 4;
        if (state.activeFaultIds.has('wic_dirty_condenser')) {
          state.activeFaultIds.delete('wic_dirty_condenser');
          applyWalkinFaultMutations(state, w);
          pushMsg(state, 'Rooftop condenser coil cleaned — head pressure normalized!');
        } else {
          pushMsg(state, 'Rooftop condenser coil was already clean.');
        }
      }
      break;

    case 'REPLACE_WALKIN_DRIER':
      if (isWalkinState(state)) {
        const w = state.walkin!;
        w.state.drierDeltaTF = 0.35;
        if (state.activeFaultIds.has('wic_drier_restricted')) {
          state.activeFaultIds.delete('wic_drier_restricted');
          applyWalkinFaultMutations(state, w);
          pushMsg(state, 'Brazed in new Sporlan liquid-line filter-drier — ΔT < 1°F, flashing sight glass cleared!');
        } else {
          pushMsg(state, 'Liquid-line filter-drier replaced (existing drier was clear).');
        }
      }
      break;

    case 'REPLACE_WALKIN_PART':
      if (isWalkinState(state) && isWalkinSwapPartKey(cmd.part)) {
        stageSwappablePart(state, cmd.part);
      }
      break;

    case 'GRAB_EXTENSION_LADDER':
      if (isWalkinState(state)) {
        const w = state.walkin!;
        if (w.ladderType !== 'van_extension_ladder') {
          pushMsg(state, 'This building has a permanent fixed roof ladder mounted on the exterior wall.');
        } else if (w.ladderState === 'on_van') {
          w.ladderState = 'carrying';
          pushMsg(state, 'Grabbed fiberglass extension ladder off van roof rack — carry it to the highlighted wall spot to deploy.');
        } else if (w.ladderState === 'deployed') {
          pushMsg(state, 'Extension ladder is already deployed against the roofline.');
        }
      }
      break;

    case 'PLACE_EXTENSION_LADDER':
      if (isWalkinState(state)) {
        const w = state.walkin!;
        if (w.ladderType === 'van_extension_ladder' && w.ladderState === 'carrying') {
          w.ladderState = 'deployed';
          pushMsg(state, 'Extension ladder snapped & secured against the roofline (OSHA 4:1 pitch). Click or press [E] to climb!');
        } else if (w.ladderState === 'on_van') {
          pushMsg(state, 'Grab the extension ladder from the Service Van roof rack first.');
        }
      }
      break;

    case 'CLIMB_TO_ROOF':
      if (isWalkinState(state)) {
        const w = state.walkin!;
        if (!cmd.onRoof) {
          pushMsg(state, 'Climbed back down to the ground-floor alley.');
        } else if (
          w.condenserPlacement === 'top_mount' ||
          w.ladderState === 'fixed' ||
          w.ladderState === 'deployed'
        ) {
          w.roofReached = true;
          w.decoyWarningMsg = null;
          pushMsg(
            state,
            w.condenserPlacement === 'rooftop'
              ? `Reached rooftop! Roof / Cond quick-jumps unlocked. Find the ${w.brandName} (${w.unitIdTag}) unit.`
              : `Reached box top! Roof / Cond quick-jumps unlocked.`
          );
        } else {
          pushMsg(
            state,
            w.ladderState === 'on_van'
              ? 'Grab the extension ladder off the Service Van roof rack first!'
              : 'Place the extension ladder against the roof-access wall zone before climbing!'
          );
        }
      }
      break;

    case 'INSPECT_DECOY_UNIT':
      if (isWalkinState(state)) {
        const w = state.walkin!;
        const msg =
          cmd.action === 'swap'
            ? `Wrong unit! ${cmd.unitId} is a healthy decoy unit — match the indoor evap brand (${w.brandName} / ${w.unitIdTag}) or toggle the cooler thermostat/breaker to verify which rooftop unit pumps down.`
            : `Probed ${cmd.unitId}: 240V / 9.8A steady, unrelated comfort AC / dining RTU — unaffected by walk-in cooler controls!`;
        w.decoyWarningMsg = msg;
        pushMsg(state, msg);
      }
      break;

    case 'LOG_RETURN_VISIT': {
      const reqId = state.ticket.requiredSpecialtyToolId;
      if (!reqId) {
        pushMsg(state, 'This ticket does not require a specialty tool return visit.');
        return emitSnapshot();
      }
      if (state.ownedToolIds.includes(reqId)) {
        pushMsg(state, `You already own ${state.ticket.requiredSpecialtyToolName ?? reqId} — finish the repair directly!`);
        return emitSnapshot();
      }
      if (!state.diagnosisInspected) {
        pushMsg(state, 'Open the unit and take at least one starter diagnostic reading before logging a return visit.');
        return emitSnapshot();
      }
      const adapter = getWorkerApplianceAdapter(state.ticket.applianceId);
      const faultSummary =
        Array.from(state.activeFaultIds)
          .map((id) => adapter.getFaultLabel(id))
          .join(', ') || state.ticket.customerComplaint;
      const summary = cmd.notes?.trim()
        ? cmd.notes.trim()
        : `Verified with starter gear (${faultSummary}). Return with ${state.ticket.requiredSpecialtyToolName ?? reqId} to complete calibration & sign-off.`;
      const followUpRecord = createFollowUpTicketRecord(state.ticket, state.calendar, summary);
      const tripFee = state.ticket.diagnosticTripFeeUsd ?? 45;
      const tripXp = state.ticket.diagnosticTripXp ?? 50;
      const invoice: InvoiceBreakdown = {
        ticketId: state.ticket.ticketId,
        basePayoutUsd: tripFee,
        speedBonusUsd: 0,
        precisionBonusUsd: 0,
        safetyBonusUsd: 0,
        wastedPartsDeductionUsd: 0,
        loanerFeesUsd: 0,
        epaFinesUsd: 0,
        totalPayoutUsd: tripFee,
        xpEarned: tripXp,
        trustDelta: 3,
        remainingFaults: [],
        integrityWarnings: [],
        integrityBlocked: false,
        integrityBlockReasons: [],
        scheduledCallback: null,
        grade: 'A',
        gradeMultiplier: 1.0,
        firstTimeFix: false,
        firstTimeFixBonusUsd: 0,
        firstTimeFixBonusXp: 0,
        safetyCraftScore: 90,
        safetyCraftItems: [
          { label: 'Initial Starter-Gear Diagnosis Completed', passed: true, deltaPoints: 0 },
          { label: `Return Visit Scheduled (${followUpRecord.requiredSpecialtyToolName})`, passed: true, deltaPoints: 0 }
        ],
        wastedPartItems: [],
        isReturnVisitDiagnostic: true,
        followUpRecord
      };
      pushMsg(state, `Diagnostic trip logged (+$${tripFee}, +${tripXp} XP) — scheduled in Follow-Ups!`);
      state.pendingInvoice = invoice;
      return emitSnapshot(invoice);
    }

    case 'COMPLETE_TICKET':
    case 'SUBMIT_DIAGNOSIS': {
      const gate = evaluateSignOffGate(state);
      if (!gate.canSignOff) {
        const missingReasons = gate.items.filter((item) => !item.passed).map((item) => item.label);
        pushMsg(state, `Cannot sign off yet — missing: ${missingReasons.join('; ')}`);
        const blockedInvoice: InvoiceBreakdown = {
          ticketId: state.ticket.ticketId,
          basePayoutUsd: 0,
          speedBonusUsd: 0,
          precisionBonusUsd: 0,
          safetyBonusUsd: 0,
          wastedPartsDeductionUsd: 0,
          loanerFeesUsd: 0,
          epaFinesUsd: 0,
          totalPayoutUsd: 0,
          xpEarned: 0,
          trustDelta: 0,
          remainingFaults: Array.from(state.activeFaultIds),
          integrityWarnings: [],
          integrityBlocked: true,
          integrityBlockReasons: missingReasons,
          scheduledCallback: null
        };
        state.pendingInvoice = blockedInvoice;
        return emitSnapshot(blockedInvoice);
      }
      if (isWalkinState(state)) {
        const w = state.walkin!;
        const leftSet = collectActiveUnstowedTools(state);
        const manifest: WorkmanshipManifest = {
          ticketId: state.ticket.ticketId,
          applianceId: state.ticket.applianceId,
          fastenersInstalled: 0,
          fastenersRequired: 0,
          panelsReinstalled: !w.doorOpen && !w.evapGuardRemoved && !w.evapElecOpen && !w.condHoodRemoved && !w.condElecOpen && !w.timerCoverOpen,
          lotoStillInstalled: state.lotoInstalled,
          disconnectClosed: state.elec.disconnectClosed,
          disconnectDoorClosed: !w.condElecOpen,
          toolsLeftInUnit: leftSet,
          jumpersLeftInUnit: [],
          maxSpadeResistanceOhm: 0.08,
          capacitorDischargedBeforeTest: true,
          liveDeadLiveCompleted: state.safetyViolations.length === 0,
          vacuumMicronsFinal: w.state.vacuumMicrons,
          vacuumDecayPassed: true,
          epaLeakLogSubmitted: Boolean(cmd.epaLog),
          epaLeakLogRequired: state.ticket.epaLeakLogRequired,
          condenserCleaned: w.condenserCleaned,
          leakRepaired: !state.activeFaultIds.has('wic_low_charge'),
          activeFaultIdsRemaining: Array.from(state.activeFaultIds),
          wastedParts: [...state.wastedParts],
          safetyViolations: [...state.safetyViolations],
          elapsedSec: state.elapsedSimSec,
          refrigerantAddedLbs: state.refrigerantAddedLbs,
          nitrogenPurgedOnRepair: true,
          usedLoanerRecovery: false,
          chargeMethodViolation: state.chargeMethodViolation,
          uninstalledParts: WALKIN_SWAP_PART_KEYS.filter(
            (k) => state.physicalParts[k].mountedState === 'removed'
          ),
          componentScrewsMissing: 0,
          miswiredCount: 0,
          detachedWireCount: 0,
          beforePhotoTaken: state.beforePhotoTaken,
          lotoUsedProperly: state.lotoUsedProperly
        };
        const invoice = calculateJobInvoice(state.ticket, manifest, cmd.difficulty ?? 'apprentice');
        state.pendingInvoice = invoice;
        return emitSnapshot(invoice);
      }
      if (isPitcoState(state)) {
        const f = state.fryer!;
        const leftSet = new Set<string>(state.leftInUnitToolIds);
        if (state.activeToolId) leftSet.add(state.activeToolId);
        if (state.redNode || state.blackNode || state.clampedWireId) {
          leftSet.add(state.equippedByCat.meter ?? 'meter_klein_mm325');
        }
        const detachedCount = PITCO_WIRE_IDS.filter(
          (wid) => f.wireStates[wid]?.status === 'detached'
        ).length;
        const miswiredCount = computePitcoMiswiredIds(f).length;
        const uninstalledPitcoParts = PITCO_SWAP_PART_KEYS.filter(
          (k) => state.physicalParts[k].mountedState === 'removed'
        );
        const pitcoBlockReasons: string[] = [];
        if (uninstalledPitcoParts.length > 0) {
          pitcoBlockReasons.push(`Reinstall removed fryer component(s): ${uninstalledPitcoParts.join(', ')}.`);
        }
        if (f.gasFittingsDisturbed && !f.gasLeakSoapChecked) {
          pitcoBlockReasons.push('Run NFPA 54 soap-bubble leak check on the disturbed gas valve union.');
        }
        if (f.doorOpen) pitcoBlockReasons.push('Close the fryer front cabinet door before leaving.');
        if (!f.drainValveClosed) pitcoBlockReasons.push('Close the oil drain valve before returning to service.');
        if (!f.gasSupplyOpen) pitcoBlockReasons.push('Open the manual gas shutoff valve.');
        if (f.gasKnob !== 'ON') pitcoBlockReasons.push('Turn the gas valve control knob to ON.');
        if (!f.pilotLit) pitcoBlockReasons.push('Relight the standing pilot flame.');
        if (f.oilVat.hiLimitTripped) pitcoBlockReasons.push('Reset the tripped 450°F Hi-Limit (cool oil below 405°F first).');
        if (detachedCount > 0) pitcoBlockReasons.push(`${detachedCount} detached millivolt wire(s) still dangling inside fryer.`);
        if (miswiredCount > 0) pitcoBlockReasons.push(`${miswiredCount} millivolt wire(s) landed on the wrong terminal.`);
        if (leftSet.size > 0 && (cmd.difficulty ?? 'apprentice') === 'apprentice') {
          pitcoBlockReasons.push(`Stow active tool(s) back into your tool bag: ${Array.from(leftSet).join(', ')}.`);
        }

        const manifest: WorkmanshipManifest = {
          ticketId: state.ticket.ticketId,
          applianceId: state.ticket.applianceId,
          fastenersInstalled: 0,
          fastenersRequired: 0,
          panelsReinstalled: !f.doorOpen,
          lotoStillInstalled: false,
          disconnectClosed: true,
          disconnectDoorClosed: true,
          toolsLeftInUnit: Array.from(leftSet),
          jumpersLeftInUnit: [],
          maxSpadeResistanceOhm: state.activeFaultIds.has('pitco_corroded_spades') ? 1.48 : 0.08,
          capacitorDischargedBeforeTest: true,
          liveDeadLiveCompleted: state.safetyViolations.length === 0,
          vacuumMicronsFinal: 0,
          vacuumDecayPassed: true,
          epaLeakLogSubmitted: false,
          epaLeakLogRequired: false,
          condenserCleaned: false,
          leakRepaired: false,
          activeFaultIdsRemaining: Array.from(state.activeFaultIds),
          wastedParts: [...state.wastedParts],
          safetyViolations: [...state.safetyViolations],
          elapsedSec: state.elapsedSimSec,
          refrigerantAddedLbs: 0,
          nitrogenPurgedOnRepair: true,
          usedLoanerRecovery: false,
          chargeMethodViolation: false,
          uninstalledParts: uninstalledPitcoParts,
          componentScrewsMissing: 0,
          miswiredCount,
          detachedWireCount: detachedCount,
          beforePhotoTaken: state.beforePhotoTaken,
          nfpa54SoapRequired: f.gasFittingsDisturbed,
          nfpa54SoapChecked: f.gasLeakSoapChecked
        };
        const baseInvoice = calculateJobInvoice(state.ticket, manifest, cmd.difficulty ?? 'apprentice');
        const diff = cmd.difficulty ?? 'apprentice';
        const filteredBlock = baseInvoice.integrityBlockReasons.filter(
          (r) =>
            !r.includes('service access panel') &&
            !r.includes('detached wire(s)') &&
            !r.includes('wrong terminal') &&
            !r.includes('Stow active tool')
        );
        const mergedBlocks = [...pitcoBlockReasons, ...filteredBlock];
        const invoice: InvoiceBreakdown = {
          ...baseInvoice,
          integrityBlocked: diff === 'apprentice' ? mergedBlocks.length > 0 : false,
          integrityBlockReasons: mergedBlocks,
          integrityWarnings:
            diff === 'apprentice'
              ? baseInvoice.integrityWarnings
              : [...baseInvoice.integrityWarnings, ...pitcoBlockReasons]
        };
        state.pendingInvoice = invoice;
        return emitSnapshot(invoice);
      }
      const maxSpadeR = Math.max(
        0,
        ...Object.values(state.elec.wireStates).map((w) => (w.status === 'partial' ? w.partialResistanceOhm : 0))
      );
      const leftSet = new Set<string>(state.leftInUnitToolIds);
      if (state.activeToolId) leftSet.add(state.activeToolId);
      if (state.redNode || state.blackNode || state.clampedWireId) {
        leftSet.add(state.equippedByCat.meter ?? 'meter_klein_mm325');
      }
      if (state.thermoState.manifoldConnected.suction || state.thermoState.manifoldConnected.liquid) {
        leftSet.add(state.equippedByCat.manifold ?? 'manifold_yj_42004');
      }
      const manifest: WorkmanshipManifest = {
        ticketId: state.ticket.ticketId,
        applianceId: state.ticket.applianceId,
        fastenersInstalled: 8 - state.elecScrewsRemoved.size - state.topScrewsRemoved.size,
        fastenersRequired: 8,
        panelsReinstalled: !state.elecPanelRemoved && !state.topGrilleRemoved,
        lotoStillInstalled: state.lotoInstalled,
        disconnectClosed: state.elec.disconnectClosed,
        disconnectDoorClosed: !state.disconnectDoorOpen,
        toolsLeftInUnit: Array.from(leftSet),
        jumpersLeftInUnit: state.elec.activeJumpers.map((j) => `${j.nodeA}-${j.nodeB}`),
        maxSpadeResistanceOhm: maxSpadeR,
        capacitorDischargedBeforeTest: state.capDischargedBeforeTest,
        liveDeadLiveCompleted: state.liveDeadLive.verified,
        vacuumMicronsFinal: state.thermoState.manifoldConnected.vacuumMicrons,
        vacuumDecayPassed: state.thermoState.manifoldConnected.vacuumDecayPassed,
        epaLeakLogSubmitted: !!cmd.epaLog,
        epaLeakLogRequired: state.ticket.epaLeakLogRequired,
        condenserCleaned: state.condenserCleaned,
        leakRepaired: state.coreReplaced,
        activeFaultIdsRemaining: Array.from(state.activeFaultIds),
        wastedParts: [...state.wastedParts],
        safetyViolations: [...state.safetyViolations],
        elapsedSec: state.elapsedSimSec,
        refrigerantAddedLbs: state.refrigerantAddedLbs,
        nitrogenPurgedOnRepair: true,
        usedLoanerRecovery: state.usedLoanerRecovery,
        chargeMethodViolation: state.chargeMethodViolation,
        uninstalledParts: CARRIER_SWAP_PART_KEYS_LIST.filter(
          (k) => state.physicalParts[k].mountedState === 'removed'
        ),
        componentScrewsMissing: CARRIER_SWAP_PART_KEYS_LIST.reduce(
          (sum, k) => sum + state.physicalParts[k].mountingScrewsRemoved.length,
          0
        ),
        miswiredCount: computeMiswiredWireIds(state).length,
        detachedWireCount:
          Object.values(state.elec.wireStates).filter((w) => w.status === 'detached').length +
          countStagedWires(state),
        beforePhotoTaken: state.beforePhotoTaken,
        lotoUsedProperly: state.liveDeadLive.verified || state.lotoUsedProperly
      };
      const invoice = calculateJobInvoice(state.ticket, manifest, cmd.difficulty ?? 'apprentice');
      state.pendingInvoice = invoice;
      return emitSnapshot(invoice);
    }

    case 'STEP_SIM': {
      const dt = Math.min(5, (cmd.dtMs / 1000) * state.timeLapse);
      state.elapsedSimSec += cmd.dtMs / 1000;
      recomputeSimulation(state, dt, true);
      return emitSnapshot();
    }
  }

  const immediateThermo =
    cmd.type === 'MANIFOLD_CONNECT' ||
    cmd.type === 'MANIFOLD_PURGE' ||
    cmd.type === 'START_RECOVERY' ||
    cmd.type === 'START_VACUUM' ||
    cmd.type === 'START_VACUUM_DECAY' ||
    cmd.type === 'ADD_REFRIGERANT' ||
    cmd.type === 'VENT_REFRIGERANT' ||
    cmd.type === 'CLEAN_CONDENSER' ||
    cmd.type === 'STOW_TOOL' ||
    cmd.type === 'REPLACE_PART';
  recomputeSimulation(state, 0.05, immediateThermo);
  return emitSnapshot();
  }

  function tick(baseDtSec = 0.1): SimSnapshot {
    const dtSec = baseDtSec * state.timeLapse;
    state.elapsedSimSec += baseDtSec;
    recomputeSimulation(state, dtSec, false);
    return emitSnapshot().snapshot;
  }

  return {
    getSnapshot: () => buildSnapshot(state),
    dispatch: handleCommand,
    tick
  };
}

export interface SimEngine {
  getSnapshot: () => SimSnapshot;
  dispatch: (cmd: SimCommand) => { snapshot: SimSnapshot; invoice?: InvoiceBreakdown };
  tick: (baseDtSec?: number) => SimSnapshot;
}

export function createSimEngine(
  onEmit?: (snapshot: SimSnapshot, invoice?: InvoiceBreakdown) => void
): SimEngine {
  return createSimEngineImpl(onEmit);
}
