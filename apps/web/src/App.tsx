import { useEffect, useRef, useState } from 'preact/hooks';
import {
  CameraPresetKey,
  CareerProfile,
  getApplianceKind,
  InvoiceBreakdown,
  JobTicket,
  PITCO_SWAP_PART_KEYS,
  PitcoGasKnobState,
  PitcoSwapPartKey,
  RefrigerantId,
  SafetyStrikeEvent,
  SimCommand,
  SimSnapshot,
  SwappablePartKey
} from '@hvac/schema';
import {
  FRYER_ONBOARDING_TICKETS,
  MISTAKE_LAB_TICKETS,
  ONBOARDING_TICKETS,
  PITCO_DISPATCH_TICKETS,
  PITCO_SANDBOX_TICKET,
  PITCO_SG14_FAULTS,
  QUIZ_BANK,
  SPLIT_AC_FAULTS,
  TOOL_CATALOG,
  WALKIN_COOLER_FAULTS
} from '@hvac/catalog';
import {
  applyInvoiceToProfile,
  buyTool,
  createInitialCareerProfile,
  createNewFsrsCard,
  DEFAULT_CAREER_CITY_ID,
  ensureActiveDayCalls,
  equipTool,
  formatWeatherMoodLabel,
  generateDailyChallengeTicket,
  generateSeededTicket,
  getUsCityById,
  rankFromXp,
  relocateCareerCity,
  resolveActiveToolPerks,
  reviewFsrsCard,
  selectStartingCareerCity,
  selectPostJobQuizItems,
  type GeneratedPropertyLot
} from '@hvac/sim-career';
import { disposeToolShopStage, getShopStudioStats } from './render/toolShopStage.js';
import { SimClient } from './worker/simClient.js';
import {
  ControlStateInfo,
  HighlightProjectionState,
  HighlightTargetSpec,
  HoverTargetInfo,
  SceneManager
} from './render/sceneManager.js';
import {
  CARRIER_SWAP_SPECS,
  type CarrierSwapPartKey
} from './render/appliances/carrierPartSwapController.js';
import {
  PITCO_PART_TERMINALS,
  PITCO_PART_WIRES,
  PITCO_WIRE_ENDPOINT_SPECS,
  WIRE_ENDPOINT_SPECS
} from '@hvac/sim-electrical';
import { METER_MODE_ORDER } from './render/meterActor.js';
import {
  formatGuidedHoverTooltip,
  getActiveObjective,
  getGeneralWrongRangeWarning,
  getTabletTutorialTarget,
  getWireEndpointSpec,
  getWireTargetCue,
  isPitcoSwapPartKey,
  PITCO_SWAP_PART_META,
  shortNodeLabel
} from './ui/tutorialGuidance.js';
import { ProceduralAudioEngine } from './audio/synthEngine.js';
import {
  BootSettings,
  clearAllBootSettings,
  exportCareerJson,
  loadBootSettings,
  loadCareerProfile,
  resetCareerDatabase,
  saveBootSettings,
  saveCareerProfile
} from './storage/careerDb.js';
import { ServiceTabletModal, SessionPhoto, TabletTab } from './ui/ServiceTabletModal.js';
import { HotSidePocketCardModal } from './ui/HotSidePocketCardModal.js';
import { CoolerPocketCardModal } from './ui/CoolerPocketCardModal.js';
import { SchematicModal } from './ui/SchematicModal.js';
import { TutorialCoach } from './ui/TutorialCoach.js';
import { LoadingScreen } from './ui/LoadingScreen.js';
import { MainMenu } from './ui/MainMenu.js';
import { PatchNotesModal } from './ui/PatchNotesModal.js';
import { SettingsModal } from './ui/SettingsModal.js';
import { JobCompleteModal } from './ui/JobCompleteModal.js';
import { UsTerritoryMap } from './ui/UsTerritoryMap.js';
import { KeypadModal } from './ui/KeypadModal.js';
import { PropertyMapPanel } from './ui/PropertyMapPanel.js';
import { APP_VERSION } from './data/patchNotes.js';
import { DevDebugPanel, DevLogEntry } from './ui/DevDebugPanel.js';

const CLAMP_WIRES = ['W_T1_COMPC', 'W_DISC_L1', 'BUNDLE_L1_L2'] as const;

export function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const simRef = useRef<SimClient | null>(null);
  const sceneRef = useRef<SceneManager | null>(null);
  const audioRef = useRef<ProceduralAudioEngine | null>(null);

  const [screen, setScreen] = useState<'menu' | 'play'>('menu');
  const screenRef = useRef<'menu' | 'play'>('menu');
  screenRef.current = screen;

  const [snapshot, setSnapshot] = useState<SimSnapshot | null>(null);
  const [profile, setProfile] = useState<CareerProfile>(() => createInitialCareerProfile(TOOL_CATALOG));
  const profileRef = useRef(profile);
  profileRef.current = profile;

  const [xray, setXray] = useState(false);
  const [flir, setFlir] = useState(false);
  const [settings, setSettings] = useState<BootSettings>(() => loadBootSettings());
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showPatchNotes, setShowPatchNotes] = useState(false);
  const [showTerritory, setShowTerritory] = useState(false);
  const [showTablet, setShowTablet] = useState(false);
  const [tabletInitialTab, setTabletInitialTab] = useState<TabletTab>('workorder');
  const [sessionPhotos, setSessionPhotos] = useState<SessionPhoto[]>([]);
  const sessionPhotosRef = useRef<SessionPhoto[]>([]);
  sessionPhotosRef.current = sessionPhotos;
  const [pinnedPhotoId, setPinnedPhotoId] = useState<string | null>(null);
  const [pinnedCollapsed, setPinnedCollapsed] = useState(false);
  const [pinnedRect, setPinnedRect] = useState<{ x: number; y: number; width: number; height: number }>(() => {
    const w = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const width = w <= 720 ? 196 : 280;
    const height = w <= 720 ? 152 : 204;
    return { x: Math.max(8, w - width - 16), y: w <= 720 ? 124 : 98, width, height };
  });
  const pinnedInteractionRef = useRef<{
    mode: 'move' | 'n' | 's' | 'e' | 'w' | 'nw' | 'ne' | 'sw' | 'se';
    startX: number;
    startY: number;
    startRect: { x: number; y: number; width: number; height: number };
  } | null>(null);
  const [shutterFlash, setShutterFlash] = useState(false);
  const [activeShockOverlay, setActiveShockOverlay] = useState<{ key: string; strike: SafetyStrikeEvent } | null>(null);
  const shockTimerRef = useRef<number | null>(null);
  const lastHandledStrikeIdRef = useRef<string | null>(null);
  const [selectedSwapPart, setSelectedSwapPart] = useState<SwappablePartKey | null>(null);
  const selectedSwapPartRef = useRef<SwappablePartKey | null>(null);
  selectedSwapPartRef.current = selectedSwapPart;
  const [showSchematic, setShowSchematic] = useState(false);
  const [showHotCard, setShowHotCard] = useState(false);
  const [showCoolerCard, setShowCoolerCard] = useState(false);
  const [showPropertyMap, setShowPropertyMap] = useState(false);
  const [keypadCode, setKeypadCode] = useState<string | null>(null);
  const [activeLot, setActiveLot] = useState<GeneratedPropertyLot | null>(null);
  const [arrivalUnlocked, setArrivalUnlocked] = useState(true);
  const [mapRefreshTick, setMapRefreshTick] = useState(0);
  const modalStateRef = useRef({
    showPatchNotes: false,
    showTerritory: false,
    showPropertyMap: false,
    showKeypad: false,
    showSchematic: false,
    showHotCard: false,
    showCoolerCard: false,
    showTablet: false,
    showSettings: false,
    hasInvoice: false,
    hasPendingBlackBox: false
  });
  const modalCloseEscGuardUntilRef = useRef(0);
  const optimisticToolRef = useRef<{ toolId: string | null; dirtyUntilMs: number }>({
    toolId: null,
    dirtyUntilMs: 0
  });
  const [coachMinimized, setCoachMinimized] = useState(false);
  const [loadingInfo, setLoadingInfo] = useState<{ visible: boolean; title: string; subtitle?: string }>({
    visible: false,
    title: 'Loading Jobsite...'
  });
  const [localToast, setLocalToast] = useState<string | null>(null);
  const lastUiSnapMsRef = useRef(0);
  const forceUiFlushRef = useRef(false);
  const probeStateRef = useRef<{ red: string | null; black: string | null; dirtyUntilMs: number }>({
    red: null,
    black: null,
    dirtyUntilMs: 0
  });
  const stowGuardUntilRef = useRef(0);
  const lastHighlightSpecRef = useRef<HighlightTargetSpec>({
    kind: 'none',
    targetId: null,
    label: null,
    style: 'default',
    camPreset: null
  });
  const [highlightProj, setHighlightProj] = useState<HighlightProjectionState>({
    active: false,
    kind: 'none',
    targetId: null,
    label: null,
    onScreen: false,
    screenX: 0,
    screenY: 0,
    offScreenPreset: null
  });
  const prevAnyModalRef = useRef(false);
  const [controlState, setControlState] = useState<ControlStateInfo>({
    mode: 'work',
    crouched: false,
    pointerLocked: false,
    aimTarget: null
  });
  const [activeCamPreset, setActiveCamPreset] = useState<CameraPresetKey>('exterior');
  const controlStateRef = useRef<ControlStateInfo>(controlState);
  controlStateRef.current = controlState;
  const prevPointerLockedRef = useRef(false);
  const lastPointerLockExitMsRef = useRef(0);

  // In-world 3D tool deployment state (purely diegetic 3D objects!)
  const [meterDeployed, setMeterDeployed] = useState(false);
  const meterDeployedRef = useRef(false);
  meterDeployedRef.current = meterDeployed;

  const [manifoldDeployed, setManifoldDeployed] = useState(false);
  const manifoldDeployedRef = useRef(false);
  manifoldDeployedRef.current = manifoldDeployed;

  const [tapProbeTarget, setTapProbeTarget] = useState<'red' | 'black'>('red');
  const tapProbeTargetRef = useRef<'red' | 'black'>('red');
  tapProbeTargetRef.current = tapProbeTarget;

  const [hoverInfo, setHoverInfo] = useState<HoverTargetInfo | null>(null);
  const [invoice, setInvoice] = useState<InvoiceBreakdown | null>(null);
  const [prevInvoiceProfile, setPrevInvoiceProfile] = useState<CareerProfile | null>(null);
  const invoiceRef = useRef<InvoiceBreakdown | null>(null);
  invoiceRef.current = invoice;
  const handleLoadTicketRef = useRef<(ticket: JobTicket, mode: 'career' | 'sandbox', ref?: RefrigerantId) => void>(() => {});
  const startCareerRef = useRef<() => void>(() => {});
  const [debriefQuestions, setDebriefQuestions] = useState<typeof QUIZ_BANK>([]);
  const debriefQuestionsRef = useRef<typeof QUIZ_BANK>([]);
  debriefQuestionsRef.current = debriefQuestions;
  const [ticketLoadSeq, setTicketLoadSeq] = useState(0);
  const [devLogs, setDevLogs] = useState<DevLogEntry[]>([]);
  const prevCompRunning = useRef(false);
  const prevContactorClosed = useRef(false);
  const prevContactorChattering = useRef(false);
  const prevOverloadTripped = useRef(false);
  const prevBurnersFiring = useRef(false);
  const prevPilotLit = useRef(false);
  const colorblind = settings.colorblindMode;
  const muted = settings.audioMuted;

  const flashToast = (msg: string) => {
    setLocalToast(msg);
    window.setTimeout(() => {
      setLocalToast((cur) => (cur === msg ? null : cur));
    }, 2400);
  };

  const pushDevLog = (kind: DevLogEntry['kind'], text: string) => {
    const ts = new Date().toTimeString().slice(0, 8);
    setDevLogs((prev) => [{ ts, kind, text }, ...prev].slice(0, 40));
  };

  const handlePlaceProbe = (nodeId: string, explicitLead?: 'red' | 'black') => {
    const cur = simRef.current?.getSnapshot();
    if (!cur) return;
    if (!meterDeployedRef.current) {
      meterDeployedRef.current = true;
      setMeterDeployed(true);
    }
    stowGuardUntilRef.current = 0;
    const chosen: 'red' | 'black' = explicitLead ?? tapProbeTargetRef.current;
    const ps = probeStateRef.current;
    const prevR = performance.now() < ps.dirtyUntilMs ? ps.red : cur.electrical.meterReading.redNode;
    const prevB = performance.now() < ps.dirtyUntilMs ? ps.black : cur.electrical.meterReading.blackNode;
    const nextR = chosen === 'red' ? nodeId : prevR;
    const nextB = chosen === 'black' ? nodeId : prevB;
    send({
      type: 'SET_METER_PROBES',
      redNode: nextR,
      blackNode: nextB
    });

    // Auto-advance RED -> BLK (and cycle back to RED) synchronously so rapid clicks never overwrite the first lead
    if (chosen === 'red') {
      tapProbeTargetRef.current = 'black';
      setTapProbeTarget('black');
      const obj = getActiveObjective(
        {
          ...cur,
          electrical: {
            ...cur.electrical,
            meterReading: { ...cur.electrical.meterReading, redNode: nextR, blackNode: nextB }
          }
        },
        'black'
      );
      const nextHint =
        obj?.targetNodes && obj.targetNodes[0] === nodeId
          ? shortNodeLabel(obj.targetNodes[1])
          : obj?.targetNodes && obj.targetNodes[1] === nodeId
            ? shortNodeLabel(obj.targetNodes[0])
            : 'second terminal';
      flashToast(`RED landed on ${shortNodeLabel(nodeId)} — now click ${nextHint} for BLACK`);
    } else {
      tapProbeTargetRef.current = 'red';
      setTapProbeTarget('red');
    }
  };

  const unlockAudio = () => {
    const a = audioRef.current;
    if (!a) return;
    a.unlock();
    a.applySettings(settingsRef.current);
    a.setMenuMode(screenRef.current === 'menu');
    setAudioUnlocked(true);
  };

  const updateSettings = (patch: Partial<BootSettings>) => {
    const next = { ...settingsRef.current, ...patch };
    settingsRef.current = next;
    saveBootSettings(next);
    audioRef.current?.applySettings(next);
    if ('highlightColor' in patch || 'highlightBrightness' in patch) {
      sceneRef.current?.setHighlightAppearance(next.highlightColor, next.highlightBrightness);
    }
    setSettings(next);
  };

  const send = (cmd: SimCommand) => {
    unlockAudio();
    const audio = audioRef.current;
    if (cmd.type === 'PLACE_BAG') {
      audio?.playCue('bag_place');
      setArrivalUnlocked(true);
      sceneRef.current?.markArrivalReached();
    }
    if (cmd.type === 'TOGGLE_BAG_OPEN') audio?.playCue('zipper');
    if (cmd.type === 'REMOVE_SCREW' || cmd.type === 'INSTALL_SCREW') {
      const driverPerks = resolveActiveToolPerks(
        profileRef.current.ownedToolIds,
        profileRef.current.equippedToolsByCategory,
        simRef.current?.getSnapshot()?.mode ?? 'career'
      );
      audio?.playCue(driverPerks.driverAudioCue);
    }
    if (cmd.type === 'SET_METER_MODE') {
      audio?.playCue('dial_click');
      forceUiFlushRef.current = true;
    }
    if (cmd.type === 'SET_METER_PROBES') {
      audio?.playCue('probe_touch');
      stowGuardUntilRef.current = 0;
      probeStateRef.current = {
        red: cmd.redNode ?? null,
        black: cmd.blackNode ?? null,
        dirtyUntilMs: performance.now() + 280
      };
      forceUiFlushRef.current = true;
    }
    if (cmd.type === 'PROBE_TO_PROBE_CHECK') {
      stowGuardUntilRef.current = 0;
      forceUiFlushRef.current = true;
    }
    if (
      cmd.type === 'LAND_WIRE' ||
      cmd.type === 'DETACH_WIRE' ||
      cmd.type === 'SELECT_WIRE' ||
      cmd.type === 'TOGGLE_MOUNT_SCREW' ||
      cmd.type === 'INSTALL_STAGED_PART'
    ) {
      forceUiFlushRef.current = true;
    }
    if (cmd.type === 'EQUIP_TOOL') {
      stowGuardUntilRef.current = 0;
      optimisticToolRef.current = { toolId: cmd.toolId, dirtyUntilMs: performance.now() + 350 };
      forceUiFlushRef.current = true;
    }
    if (cmd.type === 'TOGGLE_DISCONNECT' || cmd.type === 'TOGGLE_THERMOSTAT_Y') {
      const on = cmd.type === 'TOGGLE_DISCONNECT' ? cmd.closed : cmd.callY;
      audio?.playCue(on ? 'switch_on' : 'switch_off');
    }
    if (cmd.type === 'TOGGLE_LOTO') audio?.playCue(cmd.installed ? 'lock_on' : 'lock_off');
    if (cmd.type === 'TOGGLE_PANEL') audio?.playCue(cmd.removed ? 'panel_open' : 'panel_close');
    if (cmd.type === 'TOGGLE_FRYER_DOOR') audio?.playCue(cmd.open ? 'panel_open' : 'panel_close');
    if (cmd.type === 'SET_GAS_KNOB' || cmd.type === 'TOGGLE_GAS_SUPPLY' || cmd.type === 'TOGGLE_DRAIN_VALVE') {
      audio?.playCue('gas_valve_click');
      forceUiFlushRef.current = true;
    }
    if (cmd.type === 'HOLD_PILOT_IGNITE') {
      audio?.playCue('pilot_hiss');
      forceUiFlushRef.current = true;
    }
    if (cmd.type === 'RESET_HI_LIMIT') {
      audio?.playCue('hi_limit_snap');
      forceUiFlushRef.current = true;
    }
    if (cmd.type === 'SET_FRYER_TSTAT_TEMP') {
      audio?.playCue('dial_click');
      forceUiFlushRef.current = true;
    }
    if (cmd.type === 'TEST_GAS_MANIFOLD_WC') {
      audio?.playCue('dial_click');
      forceUiFlushRef.current = true;
    }
    if (cmd.type === 'MARK_THERMAL_INSPECTED' || cmd.type === 'SYNC_TOOLS') {
      forceUiFlushRef.current = true;
    }
    if (cmd.type === 'REPLACE_FRYER_PART') {
      audio?.playCue('ratchet');
      forceUiFlushRef.current = true;
    }
    if (cmd.type === 'MANIFOLD_PURGE' || cmd.type === 'MANIFOLD_CONNECT') {
      audio?.playCue('vapor_puff');
      if (cmd.type === 'MANIFOLD_CONNECT' && cmd.connected) stowGuardUntilRef.current = 0;
      forceUiFlushRef.current = true;
    }
    if (cmd.type === 'APPLY_SOAP_BUBBLES') audio?.playCue('bubble');
    if (cmd.type === 'STOW_TOOL' || cmd.type === 'LOAD_TICKET') {
      stowGuardUntilRef.current = performance.now() + 450;
      optimisticToolRef.current = { toolId: null, dirtyUntilMs: performance.now() + 450 };
      probeStateRef.current = { red: null, black: null, dirtyUntilMs: performance.now() + 450 };
      forceUiFlushRef.current = true;
      lastUiSnapMsRef.current = 0;
    }
    if (cmd.type === 'STOW_TOOL') {
      meterDeployedRef.current = false;
      manifoldDeployedRef.current = false;
      tapProbeTargetRef.current = 'red';
      setMeterDeployed(false);
      setManifoldDeployed(false);
      setTapProbeTarget('red');
      sceneRef.current?.stowAllTools();
    }
    if (settingsRef.current.devMode && cmd.type !== 'STEP_SIM') {
      pushDevLog('cmd', `${cmd.type}${('faultId' in cmd && cmd.faultId) ? ` (${cmd.faultId})` : ''}`);
    }
    simRef.current?.send(cmd);
  };

  const handleStowAll = (closeBag = true) => {
    stowGuardUntilRef.current = performance.now() + 450;
    probeStateRef.current = { red: null, black: null, dirtyUntilMs: performance.now() + 450 };
    meterDeployedRef.current = false;
    manifoldDeployedRef.current = false;
    tapProbeTargetRef.current = 'red';
    setMeterDeployed(false);
    setManifoldDeployed(false);
    setSelectedSwapPart(null);
    setTapProbeTarget('red');
    sceneRef.current?.stowAllTools();
    send({ type: 'STOW_TOOL' });
    const cur = simRef.current?.getSnapshot();
    if (closeBag && cur?.workspace.bagOpen) {
      send({ type: 'TOGGLE_BAG_OPEN', open: false });
    }
    flashToast('All tools stowed cleanly back into your tool bag.');
  };

  const handleDisconnectLeads = () => {
    tapProbeTargetRef.current = 'red';
    probeStateRef.current = { red: null, black: null, dirtyUntilMs: 0 };
    send({ type: 'SET_METER_PROBES', redNode: null, blackNode: null });
    setTapProbeTarget('red');
    flashToast('Meter leads disconnected (meter stays ready).');
  };

  const handleSnapPhoto = () => {
    const dataUrl = sceneRef.current?.captureViewportSnapshot();
    if (!dataUrl) {
      flashToast('Camera unavailable right now — try again in Play mode.');
      return;
    }
    unlockAudio();
    audioRef.current?.playCue('camera_shutter');
    setShutterFlash(true);
    window.setTimeout(() => setShutterFlash(false), 150);
    const zone = sceneRef.current?.getActiveWorkZone() ?? 'exterior';
    const zoneNames: Record<string, string> = {
      exterior: 'Unit Overview',
      bag: 'Tool Bag',
      disconnect: '60A Disconnect',
      electrical: 'Electrical Bay',
      meter: 'Multimeter',
      valves: 'Service Valves',
      gauges: 'Manifold Gauges',
      compressor: 'Compressor',
      top_fan: 'Top Fan'
    };
    const photo: SessionPhoto = {
      id: `ph-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      dataUrl,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      zoneLabel: zoneNames[zone] ?? 'Jobsite View'
    };
    setSessionPhotos((prev) => [photo, ...prev].slice(0, 12));
    send({ type: 'MARK_PHOTO_TAKEN' });
    flashToast('Photo saved — open Photos button (or Tablet [T] → Photos) to view & pin!');
  };

  const clampPinnedRect = (r: { x: number; y: number; width: number; height: number }) => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    const maxW = Math.min(820, Math.max(180, vw - 16));
    const maxH = Math.min(640, Math.max(136, vh - 60));
    const width = Math.max(180, Math.min(maxW, r.width));
    const height = Math.max(136, Math.min(maxH, r.height));
    const x = Math.max(6, Math.min(Math.max(6, vw - width - 6), r.x));
    const y = Math.max(46, Math.min(Math.max(46, vh - 48), r.y));
    return { x, y, width, height };
  };

  useEffect(() => {
    const onResize = () => setPinnedRect((cur) => clampPinnedRect(cur));
    window.addEventListener('resize', onResize);
    const camBtnClass = (preset: CameraPresetKey) => {
    const isActive = controlState.mode === 'work' && activeCamPreset === preset;
    const isSuggested = highlightProj.offScreenPreset === preset;
    return `${isActive ? 'cam-btn-active' : ''} ${isSuggested ? 'cam-btn-pulse' : ''}`.trim();
  };

  return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (!pinnedPhotoId) {
      pinnedInteractionRef.current = null;
      sceneRef.current?.setUiOverlayInteracting(false);
    }
  }, [pinnedPhotoId]);

  // Clear stale local toast whenever a tutorial step finishes so old instructions don't linger
  const completedStepCount = snapshot?.completedOnboardingSteps.length ?? 0;
  useEffect(() => {
    setLocalToast(null);
  }, [completedStepCount]);

  const startPinnedInteraction = (
    mode: 'move' | 'n' | 's' | 'e' | 'w' | 'nw' | 'ne' | 'sw' | 'se',
    ev: PointerEvent
  ) => {
    if (mode === 'move' && (ev.target as HTMLElement).tagName === 'BUTTON') return;
    ev.stopPropagation();
    ev.preventDefault();
    pinnedInteractionRef.current = {
      mode,
      startX: ev.clientX,
      startY: ev.clientY,
      startRect: { ...pinnedRect }
    };
    sceneRef.current?.setUiOverlayInteracting(true);
    (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId);
  };

  const movePinnedInteraction = (ev: PointerEvent) => {
    const inter = pinnedInteractionRef.current;
    if (!inter) return;
    ev.stopPropagation();
    const dx = ev.clientX - inter.startX;
    const dy = ev.clientY - inter.startY;
    const sr = inter.startRect;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const minW = 180;
    const minH = 136;
    const maxW = Math.min(820, Math.max(minW, vw - 16));
    const maxH = Math.min(640, Math.max(minH, vh - 60));
    const aspect = 1.6;

    if (inter.mode === 'move') {
      setPinnedRect(clampPinnedRect({ x: sr.x + dx, y: sr.y + dy, width: sr.width, height: sr.height }));
      return;
    }

    let { x, y, width, height } = sr;
    const fromLeft = inter.mode.includes('w');
    const fromRight = inter.mode.includes('e');
    const fromTop = inter.mode.includes('n');
    const fromBottom = inter.mode.includes('s');

    if (fromRight) width = sr.width + dx;
    if (fromLeft) {
      width = sr.width - dx;
      x = sr.x + dx;
    }
    if (fromBottom) height = sr.height + dy;
    if (fromTop) {
      height = sr.height - dy;
      y = sr.y + dy;
    }

    const isCorner = (fromLeft || fromRight) && (fromTop || fromBottom);
    if (isCorner) {
      // Preserve crisp 16:10 photo aspect ratio on corner drags
      const driveByWidth = Math.abs(dx) >= Math.abs(dy);
      if (driveByWidth) {
        const cw = Math.max(minW, Math.min(maxW, width));
        const ch = Math.max(minH, Math.min(maxH, cw / aspect));
        width = ch * aspect;
        height = ch;
      } else {
        const ch = Math.max(minH, Math.min(maxH, height));
        const cw = Math.max(minW, Math.min(maxW, ch * aspect));
        width = cw;
        height = cw / aspect;
      }
      if (fromLeft) x = sr.x + (sr.width - width);
      if (fromTop) y = sr.y + (sr.height - height);
    } else {
      if (width < minW) {
        if (fromLeft) x = sr.x + (sr.width - minW);
        width = minW;
      } else if (width > maxW) {
        if (fromLeft) x = sr.x + (sr.width - maxW);
        width = maxW;
      }
      if (height < minH) {
        if (fromTop) y = sr.y + (sr.height - minH);
        height = minH;
      } else if (height > maxH) {
        if (fromTop) y = sr.y + (sr.height - maxH);
        height = maxH;
      }
    }

    setPinnedRect(clampPinnedRect({ x, y, width, height }));
  };

  const endPinnedInteraction = (ev: PointerEvent) => {
    if (!pinnedInteractionRef.current) return;
    ev.stopPropagation();
    pinnedInteractionRef.current = null;
    sceneRef.current?.setUiOverlayInteracting(false);
    try {
      (ev.currentTarget as HTMLElement).releasePointerCapture(ev.pointerId);
    } catch {
      // Ignore if capture already released
    }
  };

  const clearSessionPhotosAndSafety = () => {
    setSessionPhotos([]);
    setPinnedPhotoId(null);
    setPinnedCollapsed(false);
    setActiveShockOverlay(null);
    lastHandledStrikeIdRef.current = null;
    if (shockTimerRef.current) {
      window.clearTimeout(shockTimerRef.current);
      shockTimerRef.current = null;
    }
    audioRef.current?.stopShockSequence();
  };

  const closeBagIfOpen = () => {
    if (simRef.current?.getSnapshot()?.workspace.bagOpen) {
      send({ type: 'TOGGLE_BAG_OPEN', open: false });
    }
  };

  const focusCam = (preset: CameraPresetKey) => {
    setHoverInfo(null);
    closeBagIfOpen();
    const resolved = sceneRef.current?.setCameraPreset(preset) ?? preset;
    setActiveCamPreset(resolved);
  };

  const openSchematicModal = () => {
    setHoverInfo(null);
    send({ type: 'MARK_SCHEMATIC_OPENED' });
    setShowSchematic(true);
  };

  const getEffectiveActiveToolId = (snap: SimSnapshot | null): string | null => {
    const ot = optimisticToolRef.current;
    if (performance.now() < ot.dirtyUntilMs) return ot.toolId;
    return snap?.workspace.activeToolId ?? null;
  };

  const equipDriverTool = () => {
    const cur = simRef.current?.getSnapshot() ?? null;
    const { driverId } = getEquippedIds(cur, profileRef.current);
    if (!cur?.workspace.bagPlaced) send({ type: 'PLACE_BAG' });
    send({ type: 'EQUIP_TOOL', toolId: driverId });
    closeBagIfOpen();
  };

  const equipSoapTool = () => {
    const cur = simRef.current?.getSnapshot() ?? null;
    if (!cur?.workspace.bagPlaced) send({ type: 'PLACE_BAG' });
    send({ type: 'EQUIP_TOOL', toolId: 'leak_big_blu' });
    closeBagIfOpen();
    const isPitcoCur = cur && getApplianceKind(cur.applianceId) === 'pitco_sg14';
    flashToast(
      isPitcoCur
        ? 'Big Blu Soap equipped — click the gas valve union to leak-check.'
        : 'Big Blu Soap equipped — click a service port to leak-check.'
    );
  };

  const getEquippedIds = (snap: SimSnapshot | null, prof: CareerProfile) => ({
    meterId:
      snap?.mode === 'sandbox' || snap?.ticket.isMistakeLab
        ? 'meter_fieldpiece_sc680'
        : prof.equippedToolsByCategory.meter ?? 'meter_klein_mm325',
    manifoldId: snap?.mode === 'sandbox'
      ? 'manifold_fieldpiece_sm482v'
      : prof.equippedToolsByCategory.manifold ?? 'manifold_yj_42004',
    driverId: prof.equippedToolsByCategory.driver ?? 'driver_manual_5_16'
  });

  const equipAndFocusMeter = () => {
    const cur = simRef.current?.getSnapshot() ?? null;
    const { meterId } = getEquippedIds(cur, profileRef.current);
    if (!cur?.workspace.bagPlaced) send({ type: 'PLACE_BAG' });
    setMeterDeployed(true);
    send({ type: 'EQUIP_TOOL', toolId: meterId });
    send({ type: 'TOGGLE_BAG_OPEN', open: false });
    focusCam('meter');
  };

  const equipAndFocusManifold = () => {
    const cur = simRef.current?.getSnapshot() ?? null;
    if (cur && getApplianceKind(cur.applianceId) === 'pitco_sg14') {
      const manPerks = resolveActiveToolPerks(
        profileRef.current.ownedToolIds,
        profileRef.current.equippedToolsByCategory,
        cur.mode
      );
      if (manPerks.manometerUnlocked) {
        if (!cur.workspace.bagPlaced) send({ type: 'PLACE_BAG' });
        send({ type: 'TEST_GAS_MANIFOLD_WC' });
        return;
      }
      flashToast('Manifold gauges are not used on the Pitco SG14 — unlock Digital Manometer in Tool Shop for W.C. testing.');
      return;
    }
    const { manifoldId } = getEquippedIds(cur, profileRef.current);
    if (!cur?.workspace.bagPlaced) send({ type: 'PLACE_BAG' });
    setManifoldDeployed(true);
    send({ type: 'EQUIP_TOOL', toolId: manifoldId });
    send({ type: 'TOGGLE_BAG_OPEN', open: false });
    focusCam('gauges');
  };

  useEffect(() => {
    const audio = new ProceduralAudioEngine();
    audioRef.current = audio;

    const sim = new SimClient();
    simRef.current = sim;

    void loadCareerProfile().then((loaded) => {
      const hydrated = ensureActiveDayCalls(loaded, SPLIT_AC_FAULTS, PITCO_SG14_FAULTS, WALKIN_COOLER_FAULTS);
      profileRef.current = hydrated;
      setProfile(hydrated);
      if (hydrated !== loaded) {
        void saveCareerProfile(hydrated);
      }
      sim.send({
        type: 'LOAD_TICKET',
        ticket: ONBOARDING_TICKETS[0],
        mode: 'career',
        ownedToolIds: hydrated.ownedToolIds,
        equippedByCat: hydrated.equippedToolsByCategory,
        calendar: hydrated.calendar
      });
    });

    const unsub = sim.subscribe((snap, inv) => {
      const nowMs = performance.now();
      const snapIsStowed =
        !snap.workspace.activeToolId &&
        !snap.electrical.meterReading.redNode &&
        !snap.electrical.meterReading.blackNode &&
        !snap.electrical.meterReading.clampedWireId &&
        !snap.thermo.manifoldConnected.suction &&
        !snap.thermo.manifoldConnected.liquid;

      // Drop stale in-flight snapshots emitted right before worker processed STOW_TOOL / LOAD_TICKET
      if (nowMs < stowGuardUntilRef.current) {
        if (snapIsStowed) {
          stowGuardUntilRef.current = 0;
        } else {
          return;
        }
      }

      // Sync optimistic tool & probe refs once worker catches up or guard expires
      const ot = optimisticToolRef.current;
      if (nowMs >= ot.dirtyUntilMs || snap.workspace.activeToolId === ot.toolId) {
        optimisticToolRef.current = { toolId: snap.workspace.activeToolId, dirtyUntilMs: 0 };
      }
      const ps = probeStateRef.current;
      const snapR = snap.electrical.meterReading.redNode;
      const snapB = snap.electrical.meterReading.blackNode;
      if (nowMs >= ps.dirtyUntilMs || (snapR === ps.red && snapB === ps.black)) {
        probeStateRef.current = { red: snapR, black: snapB, dirtyUntilMs: 0 };
      }

      sceneRef.current?.setSnapshot(snap);
      // Skip passive React re-renders on Main Menu and gently throttle passive 10 Hz worker ticks to ~5 Hz
      if (inv || screenRef.current === 'play') {
        if (inv || forceUiFlushRef.current || nowMs - lastUiSnapMsRef.current >= 190 || snap.pendingBlackBox) {
          forceUiFlushRef.current = false;
          lastUiSnapMsRef.current = nowMs;
          setSnapshot(snap);
        }
      }

      // Update continuous ambient audio + transient cues (silence jobsite machines on Main Menu)
      if (screenRef.current === 'play') {
        const isPitcoSnap = getApplianceKind(snap.applianceId) === 'pitco_sg14';
        if (isPitcoSnap && snap.fryer) {
          audio.updateAmbientMachine(false, false, 0);
          audio.updateFryerAudio({
            active: true,
            pilotLit: snap.fryer.pilotLit,
            burnersFiring: snap.fryer.mainBurnersFiring,
            oilBoiling: snap.fryer.oilBoilingActivity,
            doorOpen: snap.fryer.doorOpen
          });
          if (snap.fryer.mainBurnersFiring && !prevBurnersFiring.current) {
            audio.playCue('burner_whoosh');
          }
          if (snap.fryer.pilotLit && !prevPilotLit.current) {
            audio.playCue('pilot_hiss');
          }
          prevBurnersFiring.current = snap.fryer.mainBurnersFiring;
          prevPilotLit.current = snap.fryer.pilotLit;
        } else {
          audio.updateFryerAudio({ active: false, pilotLit: false, burnersFiring: false, oilBoiling: 0, doorOpen: false });
          prevBurnersFiring.current = false;
          prevPilotLit.current = false;
          audio.updateAmbientMachine(
            snap.electrical.compRunning,
            snap.electrical.compLockedRotor,
            snap.electrical.fanRpm,
            { fanStalled: snap.electrical.fanWobble, headPsi: snap.thermo.liquidPsig }
          );
          if (snap.electrical.contactorClosed !== prevContactorClosed.current) {
            prevContactorClosed.current = snap.electrical.contactorClosed;
            audio.playCue(snap.electrical.contactorArcFlash ? 'arc_flash' : 'contactor_clunk');
          }
          if (snap.electrical.contactorChattering && !prevContactorChattering.current && snap.electrical.disconnectClosed) {
            audio.playCue('contactor_chatter');
          }
          prevContactorChattering.current = snap.electrical.contactorChattering && snap.electrical.disconnectClosed;
          const anyOverload =
            snap.electrical.compOverloadTripped || snap.thermo.hpsTripped || snap.thermo.lpsTripped;
          if (anyOverload && !prevOverloadTripped.current) {
            audio.playCue('overload_click');
          }
          prevOverloadTripped.current = anyOverload;
        }
        if (snap.electrical.meterReading.continuityBeep) {
          audio.playCue('beep');
        }
        if (snap.pendingBlackBox && !prevCompRunning.current) {
          audio.playCue('fuse_pop');
        }
        const strike = snap.lastSafetyStrike;
        if (strike && strike.id !== lastHandledStrikeIdRef.current) {
          lastHandledStrikeIdRef.current = strike.id;
          if (strike.strikeNumber >= 3) {
            audio.playCue('safety_gameover');
            setActiveShockOverlay({ key: strike.id, strike });
            if (shockTimerRef.current) {
              window.clearTimeout(shockTimerRef.current);
              shockTimerRef.current = null;
            }
            sceneRef.current?.triggerMicroImpulse(7, 360);
          } else {
            audio.playCue('safety_shock');
            setActiveShockOverlay({ key: strike.id, strike });
            if (shockTimerRef.current) window.clearTimeout(shockTimerRef.current);
            shockTimerRef.current = window.setTimeout(() => {
              setActiveShockOverlay(null);
              shockTimerRef.current = null;
            }, 10200);
            sceneRef.current?.triggerMicroImpulse(4.5, 220);
          }
        }
      } else {
        audio.updateAmbientMachine(false, false, 0);
        audio.updateFryerAudio({ active: false, pilotLit: false, burnersFiring: false, oilBoiling: 0, doorOpen: false });
        prevContactorClosed.current = snap.electrical.contactorClosed;
        prevContactorChattering.current = false;
        prevOverloadTripped.current =
          snap.electrical.compOverloadTripped || snap.thermo.hpsTripped || snap.thermo.lpsTripped;
      }
      prevCompRunning.current = snap.electrical.compRunning;

      if (inv) {
        setInvoice(inv);
        if (!inv.integrityBlocked) {
          const concepts = Array.from(
            new Set([
              ...(snap.ticket.linkedConceptIds ?? []),
              ...snap.ticket.activeFaultIds.flatMap(
                (id) =>
                  SPLIT_AC_FAULTS.find((f) => f.id === id)?.linkedConceptIds ??
                  PITCO_SG14_FAULTS.find((f) => f.id === id)?.linkedConceptIds ??
                  []
              )
            ])
          );
          setDebriefQuestions(selectPostJobQuizItems(QUIZ_BANK, concepts, 3));
          const prior = profileRef.current;
          setPrevInvoiceProfile(prior);
          const applied = applyInvoiceToProfile(prior, snap.ticket, inv);
          const next = ensureActiveDayCalls(applied, SPLIT_AC_FAULTS, PITCO_SG14_FAULTS, WALKIN_COOLER_FAULTS);
          profileRef.current = next;
          setProfile(next);
          void saveCareerProfile(next);
          audio.playCue(
            inv.isReturnVisitDiagnostic
              ? 'cash_register'
              : next.rank !== prior.rank || next.level > prior.level
                ? 'level_up'
                : 'job_complete'
          );
        }
      }
    });

    if (mountRef.current) {
      const manager = new SceneManager(mountRef.current, {
        onHoverObject: (info) => setHoverInfo(info),
        onHighlightProjection: (st) => setHighlightProj(st),
        onPartSwapInstall: (part: SwappablePartKey) => {
          send({ type: 'INSTALL_STAGED_PART', part });
          audioRef.current?.playCue('switch_on');
          setSelectedSwapPart(null);
        },
        onPartSwapSelectChange: (part: SwappablePartKey | null) => {
          setSelectedSwapPart(part);
        },
        onPartSwapCue: (cue: 'snap' | 'drop' | 'blocked', part: SwappablePartKey) => {
          if (cue === 'snap') {
            audioRef.current?.playCue('switch_on');
          } else if (cue === 'drop') {
            audioRef.current?.playCue('bag_place');
          } else if (cue === 'blocked') {
            const shortName = isPitcoSwapPartKey(part)
              ? PITCO_SWAP_PART_META[part].shortName
              : part in CARRIER_SWAP_SPECS
                ? CARRIER_SWAP_SPECS[part as CarrierSwapPartKey].shortName
                : part;
            flashToast(`Pull the old ${shortName} out first before installing the new one.`);
          }
        },
        onWireDropLand: (wireId, targetNodeId) => {
          const cur = simRef.current?.getSnapshot();
          const spec = getWireEndpointSpec(wireId);
          const ws = cur?.electrical.wires[wireId];
          if (!spec || !ws) return;
          const end: 'from' | 'to' =
            ws.fromNodeId === null
              ? 'from'
              : ws.toNodeId === null
                ? 'to'
                : spec.movableEnd === 'from'
                  ? 'from'
                  : 'to';
          send({ type: 'LAND_WIRE', wireId, targetNodeId, end });
          audioRef.current?.playCue('switch_on');
          setHoverInfo(null);
        },
        onControlModeChange: (st) => {
          if (prevPointerLockedRef.current && !st.pointerLocked) {
            lastPointerLockExitMsRef.current = performance.now();
          }
          prevPointerLockedRef.current = st.pointerLocked;
          setControlState(st);
        },
        onFootstep: (surface, crouched) => audioRef.current?.playFootstep(surface, crouched),
        onOpenVanParts: () => {
          setTabletInitialTab('parts');
          setShowTablet(true);
        },
        onClickObject: (data, shiftKey, button) => {
          audioRef.current?.unlock();
          const cur = simRef.current?.getSnapshot();
          if (!cur) return;
          const { meterId, manifoldId, driverId } = getEquippedIds(cur, profileRef.current);

          if (data.kind === 'bag_ring') {
            send({ type: 'PLACE_BAG' });
          } else if (data.kind === 'tool_bag') {
            const anyDeployedNow = Boolean(
              cur.workspace.activeToolId ||
              meterDeployedRef.current ||
              manifoldDeployedRef.current ||
              cur.electrical.meterReading.redNode ||
              cur.electrical.meterReading.blackNode ||
              cur.electrical.meterReading.clampedWireId ||
              cur.thermo.manifoldConnected.suction ||
              cur.thermo.manifoldConnected.liquid
            );
            if (cur.workspace.bagOpen && anyDeployedNow) {
              handleStowAll(true);
            } else {
              send({ type: 'TOGGLE_BAG_OPEN' });
            }
          } else if (data.kind === 'service_tablet') {
            setTabletInitialTab('workorder');
            setShowTablet(true);
          } else if (data.kind === 'service_van') {
            setTabletInitialTab('parts');
            setShowTablet(true);
          } else if (data.kind === 'wiring_schematic') {
            if (!cur.workspace.elecPanelRemoved) {
              flashToast('Unscrew the 4× 5/16" bolts to flip open the cover schematic.');
              return;
            }
            openSchematicModal();
          } else if (data.kind === 'bag_tool' && typeof data.toolId === 'string') {
            if (data.toolId.startsWith('meter_')) {
              setMeterDeployed(true);
              send({ type: 'EQUIP_TOOL', toolId: meterId });
              focusCam('meter');
            } else if (data.toolId.startsWith('manifold_')) {
              if (getApplianceKind(cur.applianceId) === 'pitco_sg14') {
                flashToast('Manifold gauges are not used on the Pitco SG14 gas fryer.');
              } else {
                setManifoldDeployed(true);
                send({ type: 'EQUIP_TOOL', toolId: manifoldId });
                focusCam('gauges');
              }
            } else {
              send({ type: 'EQUIP_TOOL', toolId: data.toolId });
            }
            send({ type: 'TOGGLE_BAG_OPEN', open: false });
          } else if (data.kind === 'screw_hole' || data.kind === 'tray_screw') {
            if (typeof data.screwId !== 'string') return;
            const screwId = data.screwId;
            const isTop = screwId.startsWith('SCREW_TOP');
            if ((isTop && cur.workspace.topGrilleRemoved) || (!isTop && cur.workspace.elecPanelRemoved)) {
              flashToast('Seat the access cover back on the unit before reinstalling screws.');
              return;
            }
            if (cur.workspace.activeToolId && !cur.workspace.activeToolId.startsWith('driver_')) {
              flashToast(`Equip ${isTop ? '1/4"' : '5/16"'} Nut Driver [1] to fasten screws.`);
              return;
            }
            if (!cur.workspace.bagPlaced) send({ type: 'PLACE_BAG' });
            if (!cur.workspace.activeToolId) {
              send({ type: 'EQUIP_TOOL', toolId: driverId });
            }
            send({ type: 'INSTALL_SCREW', screwId });
          } else if (data.kind === 'screw' && typeof data.screwId === 'string') {
            const screwId = data.screwId;
            const isTop = screwId.startsWith('SCREW_TOP');
            const alreadyRemoved = isTop
              ? cur.workspace.topScrewsRemoved.includes(screwId)
              : cur.workspace.elecScrewsRemoved.includes(screwId);
            if (alreadyRemoved) {
              if ((isTop && cur.workspace.topGrilleRemoved) || (!isTop && cur.workspace.elecPanelRemoved)) {
                flashToast('Seat the access cover back on the unit before reinstalling screws.');
                return;
              }
              if (cur.workspace.activeToolId && !cur.workspace.activeToolId.startsWith('driver_')) {
                flashToast(`Equip ${isTop ? '1/4"' : '5/16"'} Nut Driver [1] to fasten screws.`);
                return;
              }
              if (!cur.workspace.activeToolId) send({ type: 'EQUIP_TOOL', toolId: driverId });
              send({ type: 'INSTALL_SCREW', screwId });
            } else {
              if (!cur.workspace.bagPlaced) send({ type: 'PLACE_BAG' });
              if (!cur.workspace.activeToolId?.startsWith('driver_')) {
                send({ type: 'EQUIP_TOOL', toolId: driverId });
              }
              send({ type: 'REMOVE_SCREW', screwId });
            }
          } else if (data.kind === 'panel') {
            const panel = data.panel as 'elec' | 'top' | 'fusite' | 'disconnect_door';
            if (panel === 'disconnect_door') {
              send({ type: 'TOGGLE_PANEL', panel, removed: !cur.workspace.disconnectDoorOpen });
            } else if (panel === 'fusite') {
              send({ type: 'TOGGLE_PANEL', panel, removed: !cur.workspace.fusiteCoverRemoved });
            } else if (panel === 'elec') {
              if (!cur.workspace.elecPanelRemoved && cur.workspace.elecScrewsRemoved.length < 4) {
                sceneRef.current?.triggerPanelRattle('elec');
                sceneRef.current?.triggerMicroImpulse(1.2, 55);
              }
              send({ type: 'TOGGLE_PANEL', panel, removed: !cur.workspace.elecPanelRemoved });
            } else if (panel === 'top') {
              if (!cur.workspace.topGrilleRemoved && cur.workspace.topScrewsRemoved.length < 4) {
                sceneRef.current?.triggerPanelRattle('top');
                sceneRef.current?.triggerMicroImpulse(1.0, 50);
              }
              send({ type: 'TOGGLE_PANEL', panel, removed: !cur.workspace.topGrilleRemoved });
            }
          } else if (data.kind === 'disconnect_block') {
            send({ type: 'TOGGLE_DISCONNECT', closed: !cur.electrical.disconnectClosed });
          } else if (data.kind === 'loto_hasp') {
            send({ type: 'TOGGLE_LOTO', installed: !cur.electrical.lotoInstalled });
          } else if (data.kind === 'meter_body') {
            focusCam('meter');
          } else if (data.kind === 'meter_dial') {
            const meterDef = TOOL_CATALOG.find((t) => t.id === meterId);
            const hasLoZ = !!meterDef?.capabilities.hasLoZ || cur.mode === 'sandbox';
            const available = hasLoZ
              ? METER_MODE_ORDER
              : METER_MODE_ORDER.filter((m) => m !== 'VAC_LOZ');
            const idx = available.indexOf(cur.electrical.meterReading.mode);
            const step = shiftKey || button === 2 ? -1 : 1;
            const nextMode = available[(idx + step + available.length) % available.length];
            send({ type: 'SET_METER_MODE', mode: nextMode });
          } else if (data.kind === 'meter_btn') {
            const act = String(data.action);
            if (act === 'lead_check') {
              send({ type: 'PROBE_TO_PROBE_CHECK' });
            } else if (act === 'bleed_cap') {
              send({ type: 'DISCHARGE_CAPACITOR', useBleedResistor: true });
            } else if (act === 'isolate_herm') {
              const detached = cur.electrical.wires.W_HERM_COMPS?.status === 'detached';
              send({ type: 'SET_WIRE_STATE', wireId: 'W_HERM_COMPS', status: detached ? 'seated' : 'detached' });
            } else if (act === 'clamp_or_fuse') {
              if (cur.electrical.meterReading.fuseBlown) {
                send({ type: 'REPLACE_METER_FUSE' });
              } else {
                const curWire = cur.electrical.meterReading.clampedWireId;
                const wi = CLAMP_WIRES.indexOf(curWire as (typeof CLAMP_WIRES)[number]);
                const nextWire = CLAMP_WIRES[(wi + 1) % CLAMP_WIRES.length];
                send({ type: 'SET_METER_MODE', mode: 'AMPS_CLAMP' });
                send({ type: 'CLAMP_WIRE', wireId: nextWire });
              }
            }
          } else if (data.kind === 'manifold_body') {
            focusCam('gauges');
          } else if (data.kind === 'manifold_wheel') {
            const side = data.side === 'high' ? 'high' : 'low';
            sceneRef.current?.pulseManifoldWheel(side);
            if (!cur.thermo.manifoldConnected.purged) {
              send({ type: 'MANIFOLD_PURGE' });
            } else if (side === 'low') {
              send({ type: 'ADD_REFRIGERANT', oz: 8, asLiquid: true });
            } else {
              send({ type: 'MANIFOLD_PURGE' });
            }
          } else if (data.kind === 'service_rig_btn') {
            const act = String(data.action);
            if (act === 'recovery') {
              send({ type: 'START_RECOVERY', running: !cur.thermo.manifoldConnected.recoveryRunning });
            } else if (act === 'vacuum') {
              send({ type: 'START_VACUUM', running: !cur.thermo.manifoldConnected.vacuumRunning });
            } else if (act === 'decay') {
              send({ type: 'START_VACUUM_DECAY' });
            } else if (act === 'charge') {
              send({ type: 'ADD_REFRIGERANT', oz: 8, asLiquid: !(shiftKey || button === 2) });
            }
          } else if (data.kind === 'terminal' && typeof data.nodeId === 'string') {
            const nid = data.nodeId;
            if (cur.workspace.heldWireId) {
              const landTarget = nid === 'SEC_C' && cur.workspace.heldWireId === 'W_COIL_C' ? 'COIL_B' : nid;
              send({
                type: 'LAND_WIRE',
                wireId: cur.workspace.heldWireId,
                targetNodeId: landTarget,
                end: cur.workspace.heldWireEnd ?? undefined
              });
            } else {
              // Pitco SG14 millivolt wire pulling/reconnecting when meter [2] is NOT probing
              if (getApplianceKind(cur.applianceId) === 'pitco_sg14') {
                const meterEquipped = Boolean(cur.workspace.activeToolId?.startsWith('meter_'));
                if (!meterEquipped && cur.fryer?.doorOpen) {
                  const owningParts = PITCO_SWAP_PART_KEYS.filter((pk) => {
                    const terms = PITCO_PART_TERMINALS[pk] as readonly string[];
                    if (terms.includes(nid)) return true;
                    return pk === 'thermopile' && (nid === 'TP' || nid === 'TH_TP');
                  });
                  const candidateWireIds = Array.from(
                    new Set(owningParts.flatMap((pk) => [...PITCO_PART_WIRES[pk]]))
                  );
                  const hasNewInstalled = owningParts.some(
                    (pk) => cur.workspace.physicalParts?.[pk]?.mountedState === 'new_installed'
                  );
                  if (hasNewInstalled) {
                    const wrongWire = candidateWireIds.find((wid) => {
                      const spec = PITCO_WIRE_ENDPOINT_SPECS[wid];
                      const ws = cur.electrical.wires[wid];
                      if (!spec || !ws || ws.status === 'detached') return false;
                      const fNode = ws.fromNodeId ?? spec.fromDefault;
                      const tNode = ws.toNodeId ?? spec.toDefault;
                      if (fNode !== nid && tNode !== nid) return false;
                      const isExpected =
                        (fNode === spec.fromDefault && tNode === spec.toDefault) ||
                        (fNode === spec.toDefault && tNode === spec.fromDefault);
                      return !isExpected;
                    });
                    if (wrongWire) {
                      const spec = PITCO_WIRE_ENDPOINT_SPECS[wrongWire];
                      const ws = cur.electrical.wires[wrongWire];
                      const fNode = ws?.fromNodeId ?? spec.fromDefault;
                      const end: 'from' | 'to' = fNode === nid ? 'from' : 'to';
                      send({ type: 'DETACH_WIRE', wireId: wrongWire, end, hold: true });
                      audioRef.current?.playCue('switch_off');
                      setHoverInfo(null);
                      return;
                    }
                    const missingWire = candidateWireIds.find((wid) => {
                      const spec = PITCO_WIRE_ENDPOINT_SPECS[wid];
                      const ws = cur.electrical.wires[wid];
                      if (!spec || !ws || ws.status !== 'detached') return false;
                      return spec.fromDefault === nid || spec.toDefault === nid;
                    });
                    if (missingWire) {
                      const spec = PITCO_WIRE_ENDPOINT_SPECS[missingWire];
                      const end: 'from' | 'to' = spec.fromDefault === nid ? 'from' : 'to';
                      send({ type: 'LAND_WIRE', wireId: missingWire, targetNodeId: nid, end });
                      audioRef.current?.playCue('switch_on');
                      setHoverInfo(null);
                      return;
                    }
                  }
                  const attachedPitcoWire = candidateWireIds.find((wid) => {
                    const spec = PITCO_WIRE_ENDPOINT_SPECS[wid];
                    const ws = cur.electrical.wires[wid];
                    if (!spec || !ws || ws.status === 'detached') return false;
                    const fNode = ws.fromNodeId ?? spec.fromDefault;
                    const tNode = ws.toNodeId ?? spec.toDefault;
                    return fNode === nid || tNode === nid;
                  });
                  if (attachedPitcoWire) {
                    const spec = PITCO_WIRE_ENDPOINT_SPECS[attachedPitcoWire];
                    const ws = cur.electrical.wires[attachedPitcoWire];
                    const fNode = ws?.fromNodeId ?? spec.fromDefault;
                    const end: 'from' | 'to' =
                      spec.movableEnd === 'to' ? 'to' : fNode === nid ? 'from' : 'to';
                    send({ type: 'DETACH_WIRE', wireId: attachedPitcoWire, end, hold: false });
                    audioRef.current?.playCue('switch_off');
                    setHoverInfo(null);
                    return;
                  }
                }
                const explicitLead = shiftKey || button === 2 ? 'black' : undefined;
                handlePlaceProbe(nid, explicitLead);
                return;
              }

              // Carrier AC Wires-First teardown/reconnect helper on cap_dual & contactor terminals
              const isCarrier = getApplianceKind(cur.applianceId) === 'carrier_24sca536';
              const swapObj = settingsRef.current.guidedHints
                ? getActiveObjective(cur, tapProbeTargetRef.current, selectedSwapPartRef.current)
                : null;
              const isCapNode = nid === 'CAP_C' || nid === 'CAP_HERM' || nid === 'CAP_FAN';
              const isConNode =
                nid === 'L1' || nid === 'L2' || nid === 'T1' || nid === 'T2' ||
                nid === 'COIL_A' || nid === 'COIL_B' || nid === 'SEC_C';
              const ownerPart: CarrierSwapPartKey | null = isCapNode
                ? 'cap_dual'
                : isConNode
                  ? 'contactor'
                  : null;
              const ownerState = ownerPart ? cur.workspace.physicalParts?.[ownerPart] : null;
              const inProbeStep = Boolean(swapObj?.targetNodes);
              const meterHeld = Boolean(cur.workspace.activeToolId?.startsWith('meter_'));
              const allowDischargeClick =
                isCarrier &&
                cur.workspace.elecPanelRemoved &&
                isCapNode &&
                !cur.electrical.disconnectClosed &&
                (!cur.electrical.capDischargeLegs.hermDischarged ||
                  !cur.electrical.capDischargeLegs.fanDischarged ||
                  cur.electrical.capStoredVolts > 1) &&
                Boolean(cur.workspace.activeToolId?.startsWith('driver_'));

              if (allowDischargeClick) {
                if (nid === 'CAP_HERM' || (nid === 'CAP_C' && !cur.electrical.capDischargeLegs.hermDischarged)) {
                  send({ type: 'DISCHARGE_CAPACITOR', useBleedResistor: true, leg: 'herm' });
                  audioRef.current?.playCue('switch_on');
                  setHoverInfo(null);
                  return;
                }
                if (nid === 'CAP_FAN' || (nid === 'CAP_C' && !cur.electrical.capDischargeLegs.fanDischarged)) {
                  send({ type: 'DISCHARGE_CAPACITOR', useBleedResistor: true, leg: 'fan' });
                  audioRef.current?.playCue('switch_on');
                  setHoverInfo(null);
                  return;
                }
              }

              const allowWireClick =
                isCarrier &&
                cur.workspace.elecPanelRemoved &&
                ownerState !== null &&
                (!inProbeStep || !meterHeld) &&
                (!meterDeployedRef.current || !cur.electrical.disconnectClosed);

              if (allowWireClick && ownerState) {
                const wireIds =
                  ownerPart === 'cap_dual'
                    ? ['W_T1_CAPC', 'W_CAPC_FANR', 'W_HERM_COMPS', 'W_FAN_FANS']
                    : ['W_DISC_L1', 'W_DISC_L2', 'W_T1_COMPC', 'W_T1_FANC', 'W_T2_COMPR', 'W_T1_CAPC', 'W_LPS_COIL', 'W_COIL_C'];
                const targetMatch = nid === 'SEC_C' ? 'COIL_B' : nid;

                if (ownerState.mountedState === 'new_installed') {
                  // 1. If a MISWIRED wire is sitting on this terminal, lift it into hand immediately for one-click fix
                  const wrongWire = wireIds.find((wid) => {
                    const spec = WIRE_ENDPOINT_SPECS[wid];
                    const ws = cur.electrical.wires[wid];
                    if (!spec || !ws || ws.status === 'detached') return false;
                    const fNode = ws.fromNodeId ?? spec.fromDefault;
                    const tNode = ws.toNodeId ?? spec.toDefault;
                    const onTarget = fNode === targetMatch || tNode === targetMatch;
                    if (!onTarget) return false;
                    const isExpected =
                      (fNode === spec.fromDefault && tNode === spec.toDefault) ||
                      (fNode === spec.toDefault && tNode === spec.fromDefault);
                    return !isExpected;
                  });
                  if (wrongWire) {
                    const spec = WIRE_ENDPOINT_SPECS[wrongWire];
                    const ws = cur.electrical.wires[wrongWire];
                    const fNode = ws?.fromNodeId ?? spec.fromDefault;
                    const end = fNode === targetMatch ? 'from' : 'to';
                    send({ type: 'DETACH_WIRE', wireId: wrongWire, end, hold: true });
                    audioRef.current?.playCue('switch_off');
                    setHoverInfo(null);
                    return;
                  }
                  const missingWire = wireIds.find((wid) => {
                    const spec = WIRE_ENDPOINT_SPECS[wid];
                    const ws = cur.electrical.wires[wid];
                    if (!spec || !ws || ws.status !== 'detached') return false;
                    return spec.fromDefault === targetMatch || spec.toDefault === targetMatch;
                  });
                  if (missingWire) {
                    const spec = WIRE_ENDPOINT_SPECS[missingWire];
                    const end = spec.fromDefault === targetMatch ? 'from' : 'to';
                    send({ type: 'LAND_WIRE', wireId: missingWire, targetNodeId: targetMatch, end });
                    audioRef.current?.playCue('switch_on');
                    setHoverInfo(null);
                    return;
                  }
                } else if (ownerState.mountedState === 'original') {
                  const attachedWire = wireIds.find((wid) => {
                    const spec = WIRE_ENDPOINT_SPECS[wid];
                    const ws = cur.electrical.wires[wid];
                    if (!spec || !ws || ws.status === 'detached') return false;
                    const fNode = ws.fromNodeId ?? spec.fromDefault;
                    const tNode = ws.toNodeId ?? spec.toDefault;
                    return fNode === targetMatch || tNode === targetMatch;
                  });
                  if (attachedWire) {
                    const spec = WIRE_ENDPOINT_SPECS[attachedWire];
                    const ws = cur.electrical.wires[attachedWire];
                    const fNode = ws?.fromNodeId ?? spec.fromDefault;
                    const end = fNode === targetMatch ? 'from' : 'to';
                    send({ type: 'DETACH_WIRE', wireId: attachedWire, end, hold: false });
                    audioRef.current?.playCue('switch_off');
                    setHoverInfo(null);
                    return;
                  }
                }
              }

              const explicitLead = shiftKey || button === 2 ? 'black' : undefined;
              handlePlaceProbe(nid, explicitLead);
            }
          } else if (data.kind === 'staged_part' && typeof data.part === 'string') {
            send({ type: 'INSTALL_STAGED_PART', part: data.part as SwappablePartKey });
          } else if (data.kind === 'part_ghost_socket' || data.kind === 'fuse_ghost_socket') {
            const rawPart = typeof data.part === 'string' ? data.part : 'fuse_3a';
            const pk = rawPart as SwappablePartKey;
            const shortName = isPitcoSwapPartKey(pk)
              ? PITCO_SWAP_PART_META[pk].shortName
              : pk in CARRIER_SWAP_SPECS
                ? CARRIER_SWAP_SPECS[pk as CarrierSwapPartKey].shortName
                : pk;
            if (cur.workspace.physicalParts?.[pk]?.stagedNew) {
              const started = isPitcoSwapPartKey(pk)
                ? false
                : sceneRef.current?.triggerClickSnapPart(pk as CarrierSwapPartKey);
              if (!started) {
                send({ type: 'INSTALL_STAGED_PART', part: pk });
                audioRef.current?.playCue('switch_on');
                setSelectedSwapPart(null);
              }
            } else {
              flashToast(`Order a new ${shortName} from Tablet [T] → Van Parts first (spawns beside your Tool Bag).`);
            }
          } else if (data.kind === 'mount_screw' && typeof data.part === 'string' && typeof data.screwId === 'string') {
            if (!cur.workspace.bagPlaced) send({ type: 'PLACE_BAG' });
            if (cur.workspace.activeToolId && !cur.workspace.activeToolId.startsWith('driver_')) {
              flashToast('Equip 5/16" Nut Driver [1] to loosen/tighten mounting screws.');
              return;
            }
            if (!cur.workspace.activeToolId) {
              send({ type: 'EQUIP_TOOL', toolId: driverId });
            }
            send({ type: 'TOGGLE_MOUNT_SCREW', part: data.part as SwappablePartKey, screwId: data.screwId });
          } else if (data.kind === 'wire' && typeof data.wireId === 'string') {
            if (cur.electrical.meterReading.mode === 'AMPS_CLAMP' && !shiftKey) {
              send({ type: 'CLAMP_WIRE', wireId: data.wireId });
              return;
            }
            const ws = cur.electrical.wires[data.wireId];
            if (cur.workspace.heldWireId === data.wireId) {
              send({ type: 'SELECT_WIRE', wireId: null });
            } else if (ws?.status === 'detached') {
              send({ type: 'SELECT_WIRE', wireId: data.wireId });
            } else {
              const isCarrier = getApplianceKind(cur.applianceId) === 'carrier_24sca536';
              const isPitcoWire = data.wireId in PITCO_WIRE_ENDPOINT_SPECS;
              const spec = WIRE_ENDPOINT_SPECS[data.wireId];
              if (isPitcoWire) {
                const pSpec = PITCO_WIRE_ENDPOINT_SPECS[data.wireId as keyof typeof PITCO_WIRE_ENDPOINT_SPECS];
                const detachEnd: 'from' | 'to' = pSpec.movableEnd === 'from' ? 'from' : 'to';
                send({ type: 'DETACH_WIRE', wireId: data.wireId, end: detachEnd, hold: false });
                audioRef.current?.playCue('switch_off');
                setHoverInfo(null);
              } else if (isCarrier && spec && !cur.electrical.disconnectClosed) {
                const capOrig = cur.workspace.physicalParts?.cap_dual?.mountedState === 'original';
                const conOrig = cur.workspace.physicalParts?.contactor?.mountedState === 'original';
                const detachEnd: 'from' | 'to' =
                  data.wireId === 'W_T1_CAPC'
                    ? capOrig
                      ? 'to'
                      : conOrig
                        ? 'from'
                        : 'to'
                    : spec.movableEnd === 'from'
                      ? 'from'
                      : 'to';
                send({ type: 'DETACH_WIRE', wireId: data.wireId, end: detachEnd, hold: false });
                audioRef.current?.playCue('switch_off');
                setHoverInfo(null);
              } else {
                send({ type: 'DETACH_WIRE', wireId: data.wireId });
                setHoverInfo(null);
              }
            }
          } else if (data.kind === 'service_port') {
            if (getEffectiveActiveToolId(cur) === 'leak_big_blu') {
              send({ type: 'APPLY_SOAP_BUBBLES' });
              return;
            }
            if (!manifoldDeployedRef.current) setManifoldDeployed(true);
            const side = (data.side as 'suction' | 'liquid') ?? 'suction';
            const connected = side === 'suction'
              ? cur.thermo.manifoldConnected.suction
              : cur.thermo.manifoldConnected.liquid;
            send({ type: 'MANIFOLD_CONNECT', side, connected: !connected, withLhAdapter: true });
          } else if (data.kind === 'fryer_door') {
            send({ type: 'TOGGLE_FRYER_DOOR', open: !(cur.fryer?.doorOpen ?? false) });
          } else if (data.kind === 'walkin_door') {
            send({ type: 'TOGGLE_WALKIN_DOOR', open: !(cur.walkin?.doorOpen ?? false) });
          } else if (data.kind === 'walkin_panel' && typeof data.panelId === 'string') {
            const p = data.panelId as 'evap_guard' | 'evap_elec' | 'cond_hood' | 'cond_elec' | 'timer_cover';
            const currentlyOpen =
              p === 'evap_guard'
                ? Boolean(cur.walkin?.evapGuardRemoved)
                : p === 'evap_elec'
                  ? Boolean(cur.walkin?.evapElecOpen)
                  : p === 'cond_hood'
                    ? Boolean(cur.walkin?.condHoodRemoved)
                    : p === 'cond_elec'
                      ? Boolean(cur.walkin?.condElecOpen)
                      : Boolean(cur.walkin?.timerCoverOpen);
            send({ type: 'TOGGLE_WALKIN_PANEL', panel: p, open: !currentlyOpen });
          } else if (data.kind === 'walkin_part' && typeof data.partKey === 'string') {
            const partKey = data.partKey as import('@hvac/schema').WalkinSwapPartKey;
            const pp = cur.workspace.physicalParts[partKey];
            if (pp?.mountedState === 'removed') {
              if (pp.stagedNew) {
                send({ type: 'INSTALL_STAGED_PART', part: partKey });
              } else {
                flashToast('Order a replacement part from Tablet [T] → Van Parts first.');
              }
            } else {
              send({ type: 'REMOVE_MOUNTED_PART', part: partKey });
            }
          } else if (data.kind === 'walkin_staged_part' && typeof data.partKey === 'string') {
            const partKey = data.partKey as import('@hvac/schema').WalkinSwapPartKey;
            send({ type: 'INSTALL_STAGED_PART', part: partKey });
          } else if (data.kind === 'van_ladder_stowed') {
            send({ type: 'GRAB_EXTENSION_LADDER' });
          } else if (data.kind === 'ladder_drop_zone') {
            send({ type: 'PLACE_EXTENSION_LADDER' });
          } else if (data.kind === 'roof_ladder') {
            send({ type: 'CLIMB_TO_ROOF', onRoof: true });
            setArrivalUnlocked(true);
            setActiveCamPreset('compressor');
            sceneRef.current?.climbToRoof(true);
          } else if (data.kind === 'rooftop_decoy') {
            send({
              type: 'INSPECT_DECOY_UNIT',
              unitId: typeof data.unitId === 'string' ? data.unitId : 'Decoy Unit',
              action: 'probe'
            });
          } else if (data.kind === 'gas_valve_union') {
            if (getEffectiveActiveToolId(cur) === 'leak_big_blu') {
              send({ type: 'APPLY_SOAP_BUBBLES', target: 'gas_valve_union' });
            } else {
              flashToast('Equip [4] Big Blu Soap first, then click the gas valve union for the NFPA 54 leak check.');
            }
          } else if (data.kind === 'gas_supply_valve') {
            if (getEffectiveActiveToolId(cur) === 'leak_big_blu') {
              send({ type: 'APPLY_SOAP_BUBBLES', target: 'gas_valve_union' });
            } else {
              send({ type: 'TOGGLE_GAS_SUPPLY', open: !(cur.fryer?.gasSupplyOpen ?? true) });
            }
          } else if (data.kind === 'gas_knob') {
            if (shiftKey || button === 2) {
              send({ type: 'HOLD_PILOT_IGNITE', holdSec: 30 });
            } else {
              const order: PitcoGasKnobState[] = ['OFF', 'PILOT', 'ON'];
              const curPos = cur.fryer?.gasKnob ?? 'OFF';
              send({ type: 'SET_GAS_KNOB', position: order[(order.indexOf(curPos) + 1) % order.length] });
            }
          } else if (data.kind === 'pilot_ignite') {
            send({ type: 'HOLD_PILOT_IGNITE', holdSec: 30 });
          } else if (data.kind === 'hi_limit_reset') {
            send({ type: 'RESET_HI_LIMIT' });
          } else if (data.kind === 'tstat_dial') {
            const tstatPart = cur.workspace.physicalParts?.operating_tstat;
            const tstatSwapSelected = selectedSwapPartRef.current === 'operating_tstat';
            const tstatWireIds = PITCO_PART_WIRES.operating_tstat;
            const attachedTstatWires = tstatWireIds.filter((wid) => {
              const ws = cur.electrical.wires[wid];
              return ws && ws.status !== 'detached';
            });
            const anyTstatWireDetached = attachedTstatWires.length < tstatWireIds.length;
            if (tstatPart?.stagedNew || tstatSwapSelected || anyTstatWireDetached) {
              if (attachedTstatWires.length > 0) {
                flashToast(
                  `Unplug ${attachedTstatWires.length} wire${attachedTstatWires.length === 1 ? '' : 's'} first before removing Operating Thermostat (${attachedTstatWires.join(', ')}).`
                );
              } else if (tstatPart?.mountedState !== 'removed') {
                send({ type: 'REMOVE_MOUNTED_PART', part: 'operating_tstat' });
              } else {
                flashToast('Operating Thermostat already pulled — drop or click the new part into the green socket.');
              }
              return;
            }
            const curTemp = cur.fryer?.operatingDialTempF ?? 350;
            const delta = shiftKey || button === 2 ? -25 : 25;
            const nextTemp = Math.max(200, Math.min(400, curTemp + delta));
            send({ type: 'SET_FRYER_TSTAT_TEMP', tempF: nextTemp });
          } else if (data.kind === 'drain_handle') {
            send({ type: 'TOGGLE_DRAIN_VALVE', closed: !(cur.fryer?.drainValveClosed ?? true) });
          } else if (data.kind === 'fryer_vat') {
            focusCam('vat');
          } else if (data.kind === 'condenser_coil') {
            send({ type: 'CLEAN_CONDENSER' });
          } else if (data.kind === 'part' && typeof data.partId === 'string') {
            const lowerPart = data.partId.toLowerCase();
            if (data.partId === 'fuse_3a_atc') {
              send({ type: 'REMOVE_MOUNTED_PART', part: 'fuse_3a' });
            } else if (data.partId === 'cap_dual_45_5') {
              send({ type: 'REMOVE_MOUNTED_PART', part: 'cap_dual' });
            } else if (data.partId === 'contactor_c25') {
              send({ type: 'REMOVE_MOUNTED_PART', part: 'contactor' });
            } else if (isPitcoSwapPartKey(lowerPart)) {
              send({ type: 'REMOVE_MOUNTED_PART', part: lowerPart as PitcoSwapPartKey });
            } else {
              setShowTablet(true);
            }
          }
        },
        onOpenKeypad: (accessCode) => {
          setKeypadCode(accessCode);
        },
        onGateToggle: (open) => {
          audioRef.current?.playCue('gate_latch');
          flashToast(open ? 'Side-yard gate unlatched & opened.' : 'Side-yard gate closed.');
        },
        onBinClatter: () => {
          audioRef.current?.playCue('bin_clatter');
        },
        onArrivalReached: () => {
          setArrivalUnlocked(true);
          flashToast('Unit reached — camera quick-jumps unlocked!');
        },
        onLotChanged: (lot) => {
          setActiveLot(lot);
          setArrivalUnlocked(!lot || lot.isPitcoInterior);
        }
      });
      manager.setStepSimHook((dtMs) => sim.send({ type: 'STEP_SIM', dtMs }));
      manager.setAudioTelemetryGetter(() => audio.getActiveAmbientLoopCount());
      manager.setSceneMode('menu');
      audio.setHapticFallback((amp, dur) => manager.triggerMicroImpulse(amp, dur));
      sceneRef.current = manager;

      // Merge E2E QA helpers onto window.__SIM_DEBUG__ while preserving live property getters
      const win = window as unknown as Record<string, unknown>;
      const prevDebug = (win.__SIM_DEBUG__ as Record<string, unknown> | undefined) ?? {};
      const mergedDebug: Record<string, unknown> = {};
      Object.defineProperties(mergedDebug, Object.getOwnPropertyDescriptors(prevDebug));
      mergedDebug.sendCommand = (cmd: SimCommand) => sim.send(cmd);
      mergedDebug.startCareer = () => startCareerRef.current();
      mergedDebug.loadTicketById = (ticketId: string, mode: 'career' | 'sandbox' = 'career') => {
        const found = [
          ...ONBOARDING_TICKETS,
          ...FRYER_ONBOARDING_TICKETS,
          ...MISTAKE_LAB_TICKETS,
          ...PITCO_DISPATCH_TICKETS,
          PITCO_SANDBOX_TICKET
        ].find((t) => t.ticketId === ticketId);
        if (!found) return false;
        handleLoadTicketRef.current(found, mode);
        return true;
      };
      mergedDebug.getInvoice = () => invoiceRef.current;
      mergedDebug.getCareerProfile = () => profileRef.current;
      mergedDebug.getDebriefQuestions = () => debriefQuestionsRef.current;
      mergedDebug.getAppVersion = () => APP_VERSION;
      mergedDebug.getAudioDiagnostics = () => audioRef.current?.getDiagnostics() ?? null;
      mergedDebug.snapSessionPhoto = () => handleSnapPhoto();
      mergedDebug.getSessionPhotos = () => sessionPhotosRef.current;
      mergedDebug.getShopStudioStats = () => getShopStudioStats();
      mergedDebug.grantDebugCashAndXp = (cashUsd: number, xp: number) => {
        setProfile((prev) => {
          const nextXp = Math.max(0, prev.xp + xp);
          const next = {
            ...prev,
            cashUsd: Math.max(0, prev.cashUsd + cashUsd),
            xp: nextXp,
            level: Math.max(1, 1 + Math.floor(nextXp / 250)),
            rank: rankFromXp(nextXp)
          };
          profileRef.current = next;
          void saveCareerProfile(next);
          return next;
        });
      };
      win.__SIM_DEBUG__ = mergedDebug;
    }

    const camBtnClass = (preset: CameraPresetKey) => {
    const isActive = controlState.mode === 'work' && activeCamPreset === preset;
    const isSuggested = highlightProj.offScreenPreset === preset;
    return `${isActive ? 'cam-btn-active' : ''} ${isSuggested ? 'cam-btn-pulse' : ''}`.trim();
  };

  return () => {
      unsub();
      disposeToolShopStage();
      sceneRef.current?.dispose();
      sim.dispose();
      audio.dispose();
    };
  }, []);

  useEffect(() => {
    const t = snapshot?.ticket;
    if (!t) return;
    const seed = t.dailySeedDate ?? t.ticketId;
    sceneRef.current?.setVisualSeed(seed, {
      isOnboarding: Boolean(t.isOnboarding),
      careerTier: t.careerTier
    });
  }, [snapshot?.ticket?.ticketId, snapshot?.ticket?.dailySeedDate]);

  useEffect(() => {
    sceneRef.current?.setVisualOptions({ xray, flir, colorblind });
  }, [xray, flir, colorblind]);

  const { meterId: equippedMeterId, manifoldId: equippedManifoldId, driverId: equippedDriverId } =
    getEquippedIds(snapshot, profile);

  useEffect(() => {
    const stowActive = performance.now() < stowGuardUntilRef.current;
    sceneRef.current?.setToolDeployment({
      meter: meterDeployed || (!stowActive && (!!snapshot?.electrical.meterReading.redNode || !!snapshot?.electrical.meterReading.blackNode)),
      manifold: manifoldDeployed || (!stowActive && (!!snapshot?.thermo.manifoldConnected.suction || !!snapshot?.thermo.manifoldConnected.liquid)),
      meterId: equippedMeterId,
      manifoldId: equippedManifoldId
    });
  }, [
    meterDeployed,
    manifoldDeployed,
    equippedMeterId,
    equippedManifoldId,
    snapshot?.electrical.meterReading.redNode,
    snapshot?.electrical.meterReading.blackNode,
    snapshot?.thermo.manifoldConnected.suction,
    snapshot?.thermo.manifoldConnected.liquid
  ]);

  useEffect(() => {
    saveBootSettings(settingsRef.current);
    audioRef.current?.applySettings(settings);
    sceneRef.current?.setGraphicsQuality(settings.graphicsQuality);
    sceneRef.current?.setLodSettings(settings.lodMode, settings.lodDistanceScale);
    sceneRef.current?.setMouseSensitivity(settings.mouseSensitivity);
    sceneRef.current?.setHighlightAppearance(settings.highlightColor, settings.highlightBrightness);
    if (!settings.guidedHints) {
      sceneRef.current?.setHighlightTarget({
        kind: 'none',
        targetId: null,
        label: null,
        style: 'default',
        camPreset: null
      });
    } else if (lastHighlightSpecRef.current.targetId) {
      sceneRef.current?.setHighlightTarget(lastHighlightSpecRef.current);
    }
  }, [settings]);

  // Pulse amber alert on 3D meter dial whenever Guided mode detects a wrong meter range/mode
  useEffect(() => {
    if (!snapshot || !settings.guidedHints) {
      sceneRef.current?.setMeterDialAlert(false);
      return;
    }
    const obj = getActiveObjective(snapshot, tapProbeTarget, selectedSwapPart);
    const hasWarn = !!(obj?.wrongModeWarning ?? getGeneralWrongRangeWarning(snapshot));
    sceneRef.current?.setMeterDialAlert(hasWarn);
  }, [snapshot, settings.guidedHints, tapProbeTarget, selectedSwapPart]);

  useEffect(() => {
    audioRef.current?.setMenuMode(screen === 'menu');
    if (screen === 'menu') {
      audioRef.current?.updateAmbientMachine(false, false, 0);
      audioRef.current?.updateFryerAudio({
        active: false,
        pilotLit: false,
        burnersFiring: false,
        oilBoiling: 0,
        doorOpen: false
      });
      setHoverInfo(null);
      setShowTablet(false);
      setShowSchematic(false);
      setShowHotCard(false);
      setShowCoolerCard(false);
    }
    sceneRef.current?.setSceneMode(screen);
    requestAnimationFrame(() => sceneRef.current?.resize());
  }, [screen]);

  useEffect(() => {
    const anyModal = showSettings || showPatchNotes || showTerritory || showPropertyMap || !!keypadCode || showTablet || showSchematic || showHotCard || showCoolerCard || !!invoice || !!snapshot?.pendingBlackBox;
    if (anyModal) {
      setHoverInfo(null);
    }
    sceneRef.current?.setMovementInputEnabled(screen === 'play' && !anyModal);
    // Arm 180 ms world-click cooldown when ANY modal closes so click/Esc/backdrop never clicks through to 3D world
    if (prevAnyModalRef.current && !anyModal && screen === 'play') {
      sceneRef.current?.armWorldClickGuard(180);
    }
    prevAnyModalRef.current = anyModal;
  }, [screen, showSettings, showPatchNotes, showTerritory, showPropertyMap, keypadCode, showTablet, showSchematic, showHotCard, showCoolerCard, invoice, snapshot?.pendingBlackBox]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      const target = ev.target as HTMLElement | null;
      const isTextField =
        target &&
        (target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable ||
          (target.tagName === 'INPUT' &&
            (target as HTMLInputElement).type !== 'range' &&
            (target as HTMLInputElement).type !== 'color' &&
            (target as HTMLInputElement).type !== 'button' &&
            (target as HTMLInputElement).type !== 'checkbox'));

      if (ev.key === 'F9' || (ev.ctrlKey && ev.shiftKey && ev.key.toLowerCase() === 'd')) {
        ev.preventDefault();
        updateSettings({ devMode: !settingsRef.current.devMode });
        return;
      }
      if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopPropagation();
        if (ev.repeat) return;
        const ms = modalStateRef.current;
        const now = performance.now();
        // Priority chain: close active modal first -> drop held wire -> exit Pointer Lock without opening Settings -> toggle Settings
        if (ms.showPatchNotes) {
          modalCloseEscGuardUntilRef.current = now + 260;
          setShowPatchNotes(false);
        } else if (ms.showKeypad) {
          modalCloseEscGuardUntilRef.current = now + 260;
          setKeypadCode(null);
        } else if (ms.showPropertyMap) {
          modalCloseEscGuardUntilRef.current = now + 260;
          setShowPropertyMap(false);
        } else if (ms.showTerritory) {
          modalCloseEscGuardUntilRef.current = now + 260;
          setShowTerritory(false);
        } else if (ms.showHotCard) {
          modalCloseEscGuardUntilRef.current = now + 260;
          setShowHotCard(false);
        } else if (ms.showCoolerCard) {
          modalCloseEscGuardUntilRef.current = now + 260;
          setShowCoolerCard(false);
        } else if (ms.showSchematic) {
          modalCloseEscGuardUntilRef.current = now + 260;
          setShowSchematic(false);
        } else if (ms.showTablet) {
          modalCloseEscGuardUntilRef.current = now + 260;
          setShowTablet(false);
        } else if (ms.showSettings) {
          modalCloseEscGuardUntilRef.current = now + 260;
          setShowSettings(false);
        } else if (ms.hasInvoice) {
          modalCloseEscGuardUntilRef.current = now + 260;
          setInvoice(null);
        } else if (simRef.current?.getSnapshot()?.workspace.heldWireId) {
          send({ type: 'SELECT_WIRE', wireId: null });
        } else if (
          now < modalCloseEscGuardUntilRef.current ||
          controlStateRef.current.pointerLocked ||
          now - lastPointerLockExitMsRef.current < 260
        ) {
          return;
        } else {
          setShowSettings(true);
        }
        return;
      }

      if (isTextField || (target && target.tagName === 'INPUT')) {
        return;
      }

      const msNow = modalStateRef.current;
      const blockingModal = msNow.showSettings || msNow.showPatchNotes || msNow.showTerritory || msNow.showKeypad || msNow.hasPendingBlackBox;
      if (screenRef.current !== 'play' || blockingModal) return;
      const overlayModalOpen = msNow.showSchematic || msNow.showHotCard || msNow.showPropertyMap || msNow.showTablet || msNow.hasInvoice;
      const k = ev.key.toLowerCase();
      const plainKey = !ev.ctrlKey && !ev.metaKey && !ev.altKey;
      const toolSlot: '1' | '2' | '3' | '4' | null = !plainKey
        ? null
        : k === '1' || ev.code === 'Digit1' || ev.code === 'Numpad1'
          ? '1'
          : k === '2' || ev.code === 'Digit2' || ev.code === 'Numpad2'
            ? '2'
            : k === '3' || ev.code === 'Digit3' || ev.code === 'Numpad3'
              ? '3'
              : k === '4' || ev.code === 'Digit4' || ev.code === 'Numpad4'
                ? '4'
                : null;
      if (ev.key === 'Tab') {
        ev.preventDefault();
        if (!overlayModalOpen && controlStateRef.current.mode === 'work') {
          sceneRef.current?.enterWalkMode();
        }
        return;
      }
      if (k === 'q') {
        if (!overlayModalOpen && controlStateRef.current.mode === 'work') {
          ev.preventDefault();
          sceneRef.current?.enterWalkMode();
        }
        return;
      }
      if (k === 'e') {
        if (!overlayModalOpen && controlStateRef.current.mode === 'walk') {
          ev.preventDefault();
          const entered = sceneRef.current?.interactAimedOrEnterWork();
          if (entered === 'blocked_entry') {
            flashToast(
              activeLot?.entryObstacle.kind === 'commercial_door_keypad'
                ? 'Unlock the service door keypad first to enter.'
                : 'Unlatch the side-yard gate first to reach the unit.'
            );
          }
          if (entered === 'meter') setMeterDeployed(true);
          if (entered === 'gauges') setManifoldDeployed(true);
        }
        return;
      }
      if (k === 't') {
        ev.preventDefault();
        setShowPropertyMap(false);
        setTabletInitialTab('workorder');
        setShowTablet((prev) => !prev);
      } else if (k === 'm') {
        ev.preventDefault();
        setShowTablet(false);
        setShowSchematic(false);
        setShowPropertyMap((prev) => !prev);
      } else if (k === 'l') {
        ev.preventDefault();
        const cur = simRef.current?.getSnapshot();
        const kindNow = cur ? getApplianceKind(cur.applianceId) : 'carrier_24sca536';
        const canOpenSch =
          kindNow === 'walkin_cooler'
            ? true
            : kindNow === 'pitco_sg14'
              ? Boolean(cur?.fryer?.doorOpen)
              : Boolean(cur?.workspace.elecPanelRemoved);
        if (canOpenSch) {
          if (msNow.showSchematic) setShowSchematic(false);
          else openSchematicModal();
        } else {
          flashToast(
            kindNow === 'pitco_sg14'
              ? 'Open the fryer front control door to inspect its millivolt ladder.'
              : 'Remove the electrical cover (4× 5/16" bolts) to read its schematic.'
          );
        }
      } else if (k === 'b' && !overlayModalOpen) {
        ev.preventDefault();
        const cur = simRef.current?.getSnapshot();
        if (!cur?.workspace.bagPlaced) send({ type: 'PLACE_BAG' });
        else send({ type: 'TOGGLE_BAG_OPEN' });
      } else if (toolSlot === '1' && !overlayModalOpen) {
        ev.preventDefault();
        equipDriverTool();
      } else if (toolSlot === '2') {
        if (msNow.showSchematic) {
          ev.preventDefault();
          const cur = simRef.current?.getSnapshot() ?? null;
          if (!meterDeployedRef.current && !cur?.workspace.activeToolId?.startsWith('meter_')) {
            const { meterId } = getEquippedIds(cur, profileRef.current);
            if (!cur?.workspace.bagPlaced) send({ type: 'PLACE_BAG' });
            setMeterDeployed(true);
            send({ type: 'EQUIP_TOOL', toolId: meterId });
            closeBagIfOpen();
          }
        } else if (!overlayModalOpen) {
          ev.preventDefault();
          equipAndFocusMeter();
        }
      } else if (k === 'p' && !msNow.hasInvoice) {
        ev.preventDefault();
        handleSnapPhoto();
      } else if (toolSlot === '3' && !overlayModalOpen) {
        ev.preventDefault();
        equipAndFocusManifold();
      } else if (toolSlot === '4' && !overlayModalOpen) {
        ev.preventDefault();
        equipSoapTool();
      } else if (k === 'x' && !overlayModalOpen) {
        ev.preventDefault();
        handleStowAll(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    const camBtnClass = (preset: CameraPresetKey) => {
    const isActive = controlState.mode === 'work' && activeCamPreset === preset;
    const isSuggested = highlightProj.offScreenPreset === preset;
    return `${isActive ? 'cam-btn-active' : ''} ${isSuggested ? 'cam-btn-pulse' : ''}`.trim();
  };

  return () => window.removeEventListener('keydown', onKeyDown);
  }, [showPatchNotes, showTerritory, showSchematic, showTablet, showSettings, invoice, snapshot?.pendingBlackBox, equippedDriverId]);

  // Capture runtime errors into Dev Mode log ring buffer
  useEffect(() => {
    if (!settings.devMode) return;
    const onErr = (ev: ErrorEvent) => pushDevLog('err', ev.message || 'Window error');
    const onRej = (ev: PromiseRejectionEvent) => pushDevLog('err', String(ev.reason));
    window.addEventListener('error', onErr);
    window.addEventListener('unhandledrejection', onRej);
    const camBtnClass = (preset: CameraPresetKey) => {
    const isActive = controlState.mode === 'work' && activeCamPreset === preset;
    const isSuggested = highlightProj.offScreenPreset === preset;
    return `${isActive ? 'cam-btn-active' : ''} ${isSuggested ? 'cam-btn-pulse' : ''}`.trim();
  };

  return () => {
      window.removeEventListener('error', onErr);
      window.removeEventListener('unhandledrejection', onRej);
    };
  }, [settings.devMode]);

  const handleLoadTicket = (ticket: JobTicket, mode: 'career' | 'sandbox', ref?: RefrigerantId) => {
    clearSessionPhotosAndSafety();
    audioRef.current?.updateAmbientMachine(false, false, 0);
    audioRef.current?.updateFryerAudio({
      active: false,
      pilotLit: false,
      burnersFiring: false,
      oilBoiling: 0,
      doorOpen: false
    });
    setInvoice(null);
    setPrevInvoiceProfile(null);
    setShowSchematic(false);
    setShowHotCard(false);
    setShowPropertyMap(false);
    setKeypadCode(null);
    setShowTablet(false);
    setArrivalUnlocked(ticket.environment?.seedSource === 'tutorial_fixed' || Boolean(ticket.isOnboarding) || Boolean(ticket.isMistakeLab));
    setHoverInfo(null);
    setMeterDeployed(false);
    setManifoldDeployed(false);
    setSelectedSwapPart(null);
    setTapProbeTarget('red');
    setActiveCamPreset('exterior');
    setXray(false);
    setFlir(false);
    setTicketLoadSeq((n) => n + 1);
    lastHighlightSpecRef.current = {
      kind: 'none',
      targetId: null,
      label: null,
      style: 'default',
      camPreset: null
    };
    sceneRef.current?.setHighlightTarget(lastHighlightSpecRef.current);
    sceneRef.current?.resetWorkspaceForNewTicket(ticket);
    setLoadingInfo({
      visible: true,
      title: ticket.title,
      subtitle: `${ticket.customerName} • ${ticket.ambientTempF}°F • Preparing 3D Unit & Shaders`
    });
    send({
      type: 'LOAD_TICKET',
      ticket,
      mode,
      refrigerantOverride: ref,
      ownedToolIds: profile.ownedToolIds,
      equippedByCat: profile.equippedToolsByCategory
    });
    // Yield one frame so LoadingScreen paints immediately before lazy WebGL jobsite init & shader compile
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        sceneRef.current?.ensureJobsiteReady();
        sceneRef.current?.setSceneMode('play');
        setScreen('play');
        lastUiSnapMsRef.current = 0;
        const curSnap = simRef.current?.getSnapshot();
        if (curSnap) setSnapshot(curSnap);
        window.setTimeout(() => {
          setLoadingInfo((prev) => ({ ...prev, visible: false }));
        }, 220);
      });
    });
  };
  handleLoadTicketRef.current = handleLoadTicket;
  startCareerRef.current = () => {
    unlockAudio();
    const nextTicket =
      ONBOARDING_TICKETS.find((t) => !profileRef.current.completedTicketIds.includes(t.ticketId)) ??
      ONBOARDING_TICKETS[0];
    handleLoadTicketRef.current(nextTicket, 'career');
  };

  const handlePurchaseTool = (toolId: string) => {
    const tool = TOOL_CATALOG.find((t) => t.id === toolId);
    if (!tool) return;
    const res = buyTool(profileRef.current, tool);
    if (!res.ok) {
      if (res.reason === 'rank_locked') flashToast(`Requires ${tool.requiredRank ?? 'higher rank'} to buy ${tool.name}.`);
      else if (res.reason === 'insufficient_funds') flashToast(`Need $${tool.priceUsd - profileRef.current.cashUsd} more cash.`);
      return;
    }
    const updated = res.profile;
    profileRef.current = updated;
    setProfile(updated);
    void saveCareerProfile(updated);
    simRef.current?.send({
      type: 'SYNC_TOOLS',
      ownedToolIds: updated.ownedToolIds,
      equippedByCat: updated.equippedToolsByCategory
    });
    if (res.unlockedFollowUpIds.length > 0) {
      flashToast(`Purchased ${tool.name}! ${res.unlockedFollowUpIds.length} Follow-Up call(s) now Ready to Complete!`);
    } else {
      flashToast(`Purchased & equipped ${tool.name}!`);
    }
  };

  const handleEquipTool = (toolId: string) => {
    const tool = TOOL_CATALOG.find((t) => t.id === toolId);
    if (!tool) return;
    const res = equipTool(profileRef.current, tool);
    if (!res.ok) return;
    const updated = res.profile;
    profileRef.current = updated;
    setProfile(updated);
    void saveCareerProfile(updated);
    simRef.current?.send({
      type: 'SYNC_TOOLS',
      ownedToolIds: updated.ownedToolIds,
      equippedByCat: updated.equippedToolsByCategory
    });
    flashToast(`Equipped ${tool.name}.`);
  };

  const handleSelectStartingCity = (cityId: string, customMasterSeed?: string) => {
    const city = getUsCityById(cityId);
    const base = selectStartingCareerCity(profileRef.current, cityId);
    const withSeed = customMasterSeed ? { ...base, masterSeed: customMasterSeed } : base;
    const updated = ensureActiveDayCalls(
      withSeed,
      SPLIT_AC_FAULTS,
      PITCO_SG14_FAULTS,
      WALKIN_COOLER_FAULTS
    );
    profileRef.current = updated;
    setProfile(updated);
    void saveCareerProfile(updated);
    setShowTerritory(false);
    const firstAcCall = updated.activeDayCalls.find((c) => c.ticket.applianceId === 'carrier_24sca536_3ton');
    if (firstAcCall && updated.completedTicketIds.length === 0) {
      handleLoadTicket(firstAcCall.ticket, 'career');
    } else {
      const nextTicket =
        ONBOARDING_TICKETS.find((t) => !updated.completedTicketIds.includes(t.ticketId)) ??
        ONBOARDING_TICKETS[0];
      handleLoadTicket(nextTicket, 'career');
    }
    flashToast(`Base territory set to ${city.name}, ${city.stateCode} (${city.elevationFt.toLocaleString()} ft).`);
  };

  const handleRelocateCity = (cityId: string) => {
    const res = relocateCareerCity(profileRef.current, cityId);
    if (!res.ok) {
      flashToast(res.reason);
      return;
    }
    const updated = ensureActiveDayCalls(res.profile, SPLIT_AC_FAULTS, PITCO_SG14_FAULTS, WALKIN_COOLER_FAULTS);
    profileRef.current = updated;
    setProfile(updated);
    void saveCareerProfile(updated);
    flashToast(`${res.reason} Daily Dispatch refreshed for the new climate.`);
  };

  const handleAnswerQuiz = (quizId: string, correct: boolean) => {
    setProfile((prev) => {
      const existing = prev.fsrsCards[quizId] ?? createNewFsrsCard();
      const nextCard = reviewFsrsCard(existing, correct ? 3 : 1);
      const next = { ...prev, fsrsCards: { ...prev.fsrsCards, [quizId]: nextCard } };
      void saveCareerProfile(next);
      return next;
    });
  };

  const handleResetAllProgress = async () => {
    clearSessionPhotosAndSafety();
    const fresh = ensureActiveDayCalls(await resetCareerDatabase(), SPLIT_AC_FAULTS, PITCO_SG14_FAULTS, WALKIN_COOLER_FAULTS);
    profileRef.current = fresh;
    setProfile(fresh);
    setInvoice(null);
    setPrevInvoiceProfile(null);
    setDebriefQuestions([]);
    setShowSettings(false);
    setShowTablet(false);
    setShowSchematic(false);
    setShowHotCard(false);
    setShowPatchNotes(false);
    setShowTerritory(false);
    setHoverInfo(null);
    setMeterDeployed(false);
    setManifoldDeployed(false);
    setSelectedSwapPart(null);
    setTapProbeTarget('red');
    setActiveCamPreset('exterior');
    setXray(false);
    setFlir(false);
    setTicketLoadSeq((n) => n + 1);
    lastHighlightSpecRef.current = {
      kind: 'none',
      targetId: null,
      label: null,
      style: 'default',
      camPreset: null
    };
    sceneRef.current?.setHighlightTarget(lastHighlightSpecRef.current);
    sceneRef.current?.resetWorkspaceForNewTicket(ONBOARDING_TICKETS[0]);
    simRef.current?.send({
      type: 'LOAD_TICKET',
      ticket: ONBOARDING_TICKETS[0],
      mode: 'career',
      ownedToolIds: fresh.ownedToolIds,
      equippedByCat: fresh.equippedToolsByCategory
    });
    setScreen('menu');
    sceneRef.current?.setSceneMode('menu');
    audioRef.current?.setMenuMode(true);
    audioRef.current?.updateAmbientMachine(false, false, 0);
    audioRef.current?.updateFryerAudio({
      active: false,
      pilotLit: false,
      burnersFiring: false,
      oilBoiling: 0,
      doorOpen: false
    });
    pushDevLog('event', 'Full career database reset to fresh Day 1 / OB-01');
    flashToast('All career progress reset — ready for a fresh Day 1 start.');
  };

  const handleFullFactoryReset = async () => {
    const defaults = clearAllBootSettings();
    settingsRef.current = defaults;
    setSettings(defaults);
    audioRef.current?.applySettings(defaults);
    sceneRef.current?.setGraphicsQuality(defaults.graphicsQuality);
    sceneRef.current?.setLodSettings(defaults.lodMode, defaults.lodDistanceScale);
    sceneRef.current?.setMouseSensitivity(defaults.mouseSensitivity);
    sceneRef.current?.setHighlightAppearance(defaults.highlightColor, defaults.highlightBrightness);
    await handleResetAllProgress();
    flashToast('Factory reset complete — progress & settings restored to defaults.');
  };

  const handleExportCareer = () => {
    const blob = new Blob([exportCareerJson(profile)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fieldcraft_career_day${profile.inGameDay}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const isPitco = snapshot ? getApplianceKind(snapshot.applianceId) === 'pitco_sg14' : false;
  const isWalkin = snapshot ? getApplianceKind(snapshot.applianceId) === 'walkin_cooler' : false;
  const activePerks = resolveActiveToolPerks(
    profile.ownedToolIds,
    profile.equippedToolsByCategory,
    snapshot?.mode ?? 'career'
  );
  const hasFlir = activePerks.thermalCameraUnlocked;
  const latestMsg = localToast ?? snapshot?.statusMessages[0] ?? 'Initializing physics kernel...';
  const meterActive = meterDeployed || !!snapshot?.workspace.activeToolId?.startsWith('meter_');
  const manifoldActive = manifoldDeployed || !!snapshot?.workspace.activeToolId?.startsWith('manifold_');
  const anyToolOut = Boolean(
    snapshot?.workspace.activeToolId ||
    meterActive ||
    manifoldActive ||
    snapshot?.electrical.meterReading.redNode ||
    snapshot?.electrical.meterReading.blackNode ||
    snapshot?.electrical.meterReading.clampedWireId ||
    snapshot?.thermo.manifoldConnected.suction ||
    snapshot?.thermo.manifoldConnected.liquid
  );
  const allOnboardingStepsDone = Boolean(
    snapshot?.ticket.isOnboarding &&
    !snapshot.ticket.isMistakeLab &&
    snapshot.ticket.onboardingSteps &&
    snapshot.ticket.onboardingSteps.length > 0 &&
    snapshot.ticket.onboardingSteps.every((s) => snapshot.completedOnboardingSteps.includes(s.checkKey))
  );
  const requiredDockTool =
    snapshot && settings.guidedHints ? getActiveObjective(snapshot, tapProbeTarget, selectedSwapPart)?.requiredDockTool ?? null : null;
  // Lightweight 250ms live refresh strictly while 2D Property Map is visible
  useEffect(() => {
    if (!showPropertyMap && !showTablet) return;
    const id = window.setInterval(() => setMapRefreshTick((n) => n + 1), 250);
    return () => window.clearInterval(id);
  }, [showPropertyMap, showTablet]);

  const liveLotDebug = (() => {
    void mapRefreshTick;
    return (window as unknown as {
      __SIM_DEBUG__?: {
        getPropertyLotState?: () => {
          playerPose?: { x: number; z: number; yaw: number };
          gateOpen?: boolean;
          doorUnlocked?: boolean;
          bins?: Array<{ id: string; x: number; z: number; propId: string }>;
        };
      };
    }).__SIM_DEBUG__?.getPropertyLotState?.();
  })();

  const shouldPulseStow = requiredDockTool === 'stow' || (anyToolOut && allOnboardingStepsDone);
  const coachModalOpen = showSchematic || showTablet;
  modalStateRef.current = {
    showPatchNotes,
    showTerritory,
    showPropertyMap,
    showKeypad: !!keypadCode,
    showSchematic,
    showHotCard,
    showCoolerCard,
    showTablet,
    showSettings,
    hasInvoice: !!invoice,
    hasPendingBlackBox: !!snapshot?.pendingBlackBox
  };
  const hasExpandedCoach = Boolean(
    snapshot?.ticket.isOnboarding &&
    snapshot.ticket.onboardingSteps &&
    snapshot.ticket.onboardingSteps.length > 0 &&
    !coachMinimized &&
    !showSettings &&
    !invoice &&
    !snapshot.pendingBlackBox
  );

  const computeNextJobSpec = (): { label: string; run: () => void } => {
    const curTicket = snapshot?.ticket;
    if (curTicket?.isOnboarding && !curTicket.isMistakeLab) {
      const isFryerTut = curTicket.ticketId.startsWith('FRY-');
      const trackList = isFryerTut ? FRYER_ONBOARDING_TICKETS : ONBOARDING_TICKETS;
      const curIdx = trackList.findIndex((t) => t.ticketId === curTicket.ticketId);
      const nextSequential = curIdx >= 0 ? trackList[curIdx + 1] : undefined;
      const after = trackList.slice(curIdx + 1).find(
        (t) => !profile.completedTicketIds.includes(t.ticketId)
      );
      const fallback = trackList.find(
        (t) => t.ticketId !== curTicket.ticketId && !profile.completedTicketIds.includes(t.ticketId)
      );
      const nextTut = after ?? nextSequential ?? fallback;
      if (nextTut) {
        return {
          label: `Next Tutorial: ${nextTut.ticketId} →`,
          run: () => handleLoadTicket(nextTut, 'career')
        };
      }
    } else if (curTicket?.isMistakeLab) {
      const curIdx = MISTAKE_LAB_TICKETS.findIndex((t) => t.ticketId === curTicket.ticketId);
      const nextLab = MISTAKE_LAB_TICKETS[curIdx + 1];
      if (nextLab) {
        return {
          label: `Next Lab: ${nextLab.ticketId} →`,
          run: () => handleLoadTicket(nextLab, 'career')
        };
      }
    }
    return {
      label: 'Next Career Call →',
      run: () => {
        const seed = (Date.now() ^ ((profileRef.current.completedTicketIds.length + 1) * 7919)) >>> 0;
        const tier = Math.min(4, Math.max(1, Math.ceil(profileRef.current.level / 2))) as 1 | 2 | 3 | 4;
        const nextTicket = generateSeededTicket(SPLIT_AC_FAULTS, seed, {
          careerTier: tier,
          maxFaults: profileRef.current.level >= 2 ? 2 : 1
        });
        handleLoadTicket(nextTicket, 'career');
      }
    };
  };
  const nextJobSpec = computeNextJobSpec();
  const formatSeasonLabel = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  const formatTimeLabel = (t: string) =>
    t === 'golden_hour' ? 'Golden Hour' : t === 'dusk_night' ? 'Dusk/Night' : t.charAt(0).toUpperCase() + t.slice(1);
  const envDateLabel = snapshot?.environment?.calendarDateLabel ?? profile.calendar?.dateLabel ?? 'Jun 15';
  const envSeasonLabel = formatSeasonLabel(snapshot?.environment?.season ?? profile.calendar?.season ?? 'summer');
  const envTimeLabel = formatTimeLabel(snapshot?.environment?.timeOfDay ?? 'midday');
  const envTempF = Math.round(snapshot?.environment?.ambientTempF ?? snapshot?.thermo.ambientTempF ?? 84);
  const activeCity = getUsCityById(
    snapshot?.environment?.cityId ?? profile.selectedCityId ?? DEFAULT_CAREER_CITY_ID
  );
  const activeCityCode = `${activeCity.name.slice(0, 3).toUpperCase()}`;
  const activeCityWeatherLabel = snapshot?.environment?.weather
    ? formatWeatherMoodLabel(snapshot.environment.weather)
    : profile.activeWeather
      ? formatWeatherMoodLabel(profile.activeWeather.weather)
      : '';

  const camBtnClass = (preset: CameraPresetKey) => {
    const isActive = controlState.mode === 'work' && activeCamPreset === preset;
    const isSuggested = highlightProj.offScreenPreset === preset;
    return `${isActive ? 'cam-btn-active' : ''} ${isSuggested ? 'cam-btn-pulse' : ''}`.trim();
  };

  return (
    <div
      class={`app-shell ${screen === 'menu' ? 'menu-screen' : 'play-screen'}`}
      style={{
        '--glow-color': settings.highlightColor,
        '--glow-bright': String(settings.highlightBrightness)
      } as Record<string, string>}
    >
      {/* 100% FULL-SCREEN 3D WORLD */}
      <div class="workspace">
        <section class="viewport-pane">
          <div ref={mountRef} class="canvas-mount" onPointerLeave={() => setHoverInfo(null)} />

          {/* Floating Corner Overlays (Play Screen Only — NO Docked Side/Bottom Menu!) */}
          {screen === 'play' && (
            <>
              {/* Top Floating HUD Region (flows TutorialCoach cleanly below wrapped cam-rail/status controls) */}
              <div class={`hud-top-region ${coachModalOpen ? 'schematic-open coach-modal-open' : ''}`.trim()}>
                <div class="hud-top-stack">
                  <div class="cam-rail">
                    <button
                      class={`walk-toggle-btn ${controlState.mode === 'walk' ? 'active' : ''}`}
                      onClick={() => sceneRef.current?.enterWalkMode()}
                      title="First-Person Walk Mode (Q / Tab)"
                    >
                      {controlState.mode === 'walk' ? 'Walk' : 'Walk [Q]'}
                    </button>
                    {activeLot && !arrivalUnlocked && (
                      <span
                        class="arrival-lock-hint"
                        data-testid="arrival-lock-hint"
                        title="Walk past the gate/door to the unit (or drop your tool bag) to unlock quick-jumps"
                      >
                        🔒 Walk to unit
                      </span>
                    )}
                    {isWalkin ? (
                      <>
                        {arrivalUnlocked && activeLot && (
                          <button class={camBtnClass('van')} data-testid="cam-btn-van" onClick={() => focusCam('van')}>Van</button>
                        )}
                        <button class={camBtnClass('exterior')} disabled={!arrivalUnlocked} onClick={() => focusCam('exterior')}>Box / Evap</button>
                        <button class={camBtnClass('controls')} disabled={!arrivalUnlocked} onClick={() => focusCam('controls')}>Controls</button>
                        <button class={camBtnClass('bag')} disabled={!arrivalUnlocked} onClick={() => focusCam('bag')}>Bag</button>
                        <button
                          class={camBtnClass('compressor')}
                          data-testid="cam-btn-roof-cond"
                          disabled={!arrivalUnlocked || !snapshot?.walkin?.roofReached}
                          title={!snapshot?.walkin?.roofReached ? 'Climb ladder to unlock rooftop condenser quick-jumps' : 'Jump to Roof / Condenser'}
                          onClick={() => focusCam('compressor')}
                        >
                          {snapshot?.walkin?.roofReached ? 'Roof / Cond' : '🔒 Roof / Cond'}
                        </button>
                        <button
                          class={camBtnClass('electrical')}
                          disabled={!arrivalUnlocked || !snapshot?.walkin?.roofReached}
                          onClick={() => focusCam('electrical')}
                        >
                          Elec Bay
                        </button>
                        <button
                          class={camBtnClass('gauges')}
                          disabled={!arrivalUnlocked || !snapshot?.walkin?.roofReached}
                          onClick={() => { setManifoldDeployed(true); focusCam('gauges'); }}
                        >
                          Gauges
                        </button>
                        <button
                          class={camBtnClass('meter')}
                          disabled={!arrivalUnlocked || !snapshot?.walkin?.roofReached}
                          onClick={() => { setMeterDeployed(true); focusCam('meter'); }}
                        >
                          Meter
                        </button>
                      </>
                    ) : isPitco ? (
                      <>
                        {arrivalUnlocked && activeLot && (
                          <button class={camBtnClass('van')} onClick={() => focusCam('van')}>Van</button>
                        )}
                        <button class={camBtnClass('exterior')} disabled={!arrivalUnlocked} onClick={() => focusCam('exterior')}>Unit</button>
                        <button class={camBtnClass('bag')} disabled={!arrivalUnlocked} onClick={() => focusCam('bag')}>Bag</button>
                        <button class={camBtnClass('vat')} disabled={!arrivalUnlocked} onClick={() => focusCam('vat')}>Vat</button>
                        <button class={camBtnClass('control_bay')} disabled={!arrivalUnlocked} onClick={() => focusCam('control_bay')}>Control Bay</button>
                        <button class={camBtnClass('gas_valve')} disabled={!arrivalUnlocked} onClick={() => focusCam('gas_valve')}>Gas Valve</button>
                        <button class={camBtnClass('burners')} disabled={!arrivalUnlocked} onClick={() => focusCam('burners')}>Burners</button>
                        <button class={camBtnClass('meter')} disabled={!arrivalUnlocked} onClick={() => { setMeterDeployed(true); focusCam('meter'); }}>Meter</button>
                      </>
                    ) : (
                      <>
                        {arrivalUnlocked && activeLot && (
                          <button class={camBtnClass('van')} data-testid="cam-btn-van" onClick={() => focusCam('van')}>Van</button>
                        )}
                        <button class={camBtnClass('exterior')} disabled={!arrivalUnlocked} onClick={() => focusCam('exterior')}>Unit</button>
                        <button class={camBtnClass('bag')} disabled={!arrivalUnlocked} onClick={() => focusCam('bag')}>Bag</button>
                        <button class={camBtnClass('disconnect')} disabled={!arrivalUnlocked} onClick={() => focusCam('disconnect')}>Disc</button>
                        <button class={camBtnClass('electrical')} disabled={!arrivalUnlocked} onClick={() => focusCam('electrical')}>Elec Bay</button>
                        <button class={camBtnClass('meter')} disabled={!arrivalUnlocked} onClick={() => { setMeterDeployed(true); focusCam('meter'); }}>Meter</button>
                        <button class={camBtnClass('valves')} disabled={!arrivalUnlocked} onClick={() => focusCam('valves')}>Valves</button>
                        <button class={camBtnClass('gauges')} disabled={!arrivalUnlocked} onClick={() => { setManifoldDeployed(true); focusCam('gauges'); }}>Gauges</button>
                        <button class={camBtnClass('compressor')} disabled={!arrivalUnlocked} onClick={() => focusCam('compressor')}>Comp</button>
                        <button class={camBtnClass('top_fan')} disabled={!arrivalUnlocked} onClick={() => focusCam('top_fan')}>Top Fan</button>
                      </>
                    )}
                    <button
                      class={showPropertyMap ? 'active' : ''}
                      data-testid="open-property-map-btn"
                      onClick={() => {
                        setShowTablet(false);
                        setShowSchematic(false);
                        setShowPropertyMap((prev) => !prev);
                      }}
                      title="Open color-coded 2D Property Map (M)"
                    >
                      Map [M]
                    </button>
                  </div>

                  <div class="hud-top-right">
                    {snapshot && (
                      <span
                        class="calendar-hud-pill"
                        title={`${activeCity.name}, ${activeCity.stateCode} • ${envDateLabel} • ${envSeasonLabel} • ${envTimeLabel} • ${activeCityWeatherLabel} • ${envTempF}°F`}
                      >
                        <span class="cal-pill-full">
                          {isPitco ? '' : `${activeCityCode} • `}{envDateLabel} • {envSeasonLabel} • {envTimeLabel} • {envTempF}°F
                        </span>
                        <span class="cal-pill-compact">
                          {isPitco ? '' : `${activeCityCode} • `}{envDateLabel} • {envTempF}°F
                        </span>
                      </span>
                    )}
                    {snapshot && (
                      isPitco && snapshot.fryer ? (
                        <>
                          <span class={`badge ${snapshot.fryer.hiLimitTripped ? 'danger' : snapshot.fryer.pilotLit ? 'ok' : 'warn'}`}>
                            {snapshot.fryer.hiLimitTripped
                              ? 'HI-LIMIT TRIP'
                              : `${snapshot.fryer.gasSupplyOpen ? 'GAS ON' : 'GAS OFF'} • ${snapshot.fryer.pilotLit ? 'PILOT LIT' : 'PILOT OUT'} • ${Math.round(snapshot.fryer.oilTempF)}°F`}
                          </span>
                          {snapshot.fryer.gasFittingsDisturbed && !snapshot.fryer.gasLeakSoapChecked && (
                            <span
                              class="badge warn soap-hud-badge"
                              title="NFPA 54: Gas valve union disturbed — soap-bubble leak test required before closeout"
                            >
                              ⚠ SOAP DUE
                            </span>
                          )}
                        </>
                      ) : (
                        <span class={`badge ${snapshot.electrical.disconnectClosed ? 'danger' : snapshot.electrical.lotoInstalled ? 'ok' : 'warn'}`}>
                          {snapshot.electrical.disconnectClosed ? '240V LIVE' : snapshot.electrical.lotoInstalled ? '🔒 LOTO' : 'DISC OFF'}
                        </span>
                      )
                    )}
                    <button
                      class={snapshot?.timeLapse === 4 ? 'active' : ''}
                      onClick={() => send({ type: 'SET_TIME_LAPSE', scale: snapshot?.timeLapse === 4 ? 1 : 4 })}
                      title="Accelerate thermo pull-down & vacuum decay"
                    >
                      {snapshot?.timeLapse === 4 ? '4×' : '1×'}
                    </button>
                    <button class={xray ? 'active' : ''} onClick={() => setXray(!xray)}>X-Ray</button>
                    <button
                      class={flir ? 'active' : ''}
                      disabled={!hasFlir}
                      title={hasFlir ? 'FLIR Ironbow Thermal Camera' : 'Unlock in Tool Shop (Legendary) or Sandbox'}
                      onClick={() => {
                        const next = !flir;
                        setFlir(next);
                        if (next && hasFlir) {
                          send({ type: 'MARK_THERMAL_INSPECTED' });
                        }
                      }}
                    >
                      FLIR
                    </button>
                    <button
                      class={colorblind ? 'active' : ''}
                      onClick={() => updateSettings({ colorblindMode: !colorblind })}
                      title="Okabe-Ito Colorblind Assist"
                    >
                      CVD
                    </button>
                    <button onClick={() => setShowSettings(true)} title="Settings (Esc)">⚙</button>
                  </div>
                </div>

                {/* Floating Guided Tutorial Coach v3 (stays mounted beside SchematicModal & ServiceTabletModal on desktop) */}
                {snapshot && !showSettings && !invoice && !snapshot.pendingBlackBox && (
                  <TutorialCoach
                    snapshot={snapshot}
                    resetSeq={ticketLoadSeq}
                    guidedHints={settings.guidedHints}
                    fadingScaffolds={settings.fadingScaffolds}
                    schematicOpen={coachModalOpen}
                    tapProbeTarget={tapProbeTarget}
                    selectedSwapPart={selectedSwapPart}
                    onMinimizedChange={setCoachMinimized}
                    onToggleGuidedHints={() => updateSettings({ guidedHints: !settings.guidedHints })}
                    onHighlightChange={(spec) => {
                      lastHighlightSpecRef.current = spec;
                      sceneRef.current?.setHighlightTarget(
                        settingsRef.current.guidedHints
                          ? spec
                          : { kind: 'none', targetId: null, label: null, style: 'default', camPreset: null }
                      );
                    }}
                    onOpenTablet={() => {
                      setShowSchematic(false);
                      const cur = simRef.current?.getSnapshot() ?? null;
                      const tab = cur ? getTabletTutorialTarget(cur)?.tab ?? 'workorder' : 'workorder';
                      setTabletInitialTab(tab === 'photos' || tab === 'ptchart' || tab === 'pocket' || tab === 'dispatch' || tab === 'shop' || tab === 'parts' ? tab : 'workorder');
                      setShowTablet(true);
                    }}
                    onFocusCam={(preset) => {
                      if (showSchematic) setShowSchematic(false);
                      if (showTablet) setShowTablet(false);
                      focusCam(preset);
                    }}
                  />
                )}
              </div>

              {/* Subtle FPS Center Reticle & Diegetic Interaction Prompt (Walk Mode Only) */}
              {controlState.mode === 'walk' && !showTablet && !showSchematic && !showSettings && !invoice && (
                <>
                  <div class={`fps-reticle ${controlState.aimTarget ? 'aimed' : ''}`} />
                  {controlState.aimTarget && (
                    <div class="fps-prompt">
                      {controlState.aimTarget.zone === 'service_van'
                        ? `[E] Open Van Parts`
                        : `[E] Work: ${controlState.aimTarget.label}`}
                    </div>
                  )}
                </>
              )}

              {/* Bottom Floating HUD Stack (mode hint & status toast always sit cleanly above multi-row tool dock) */}
              <div class="hud-bottom-stack">
                {/* Open Bag Quick-Stow / Quick-Grab Drawer */}
                {snapshot?.workspace.bagOpen && (
                  <div class="bag-drawer">
                    <button
                      class={requiredDockTool === 'driver' ? 'dock-btn-pulse' : ''}
                      onClick={() => { equipDriverTool(); send({ type: 'TOGGLE_BAG_OPEN', open: false }); }}
                    >
                      5/16" Driver
                    </button>
                    <button
                      class={requiredDockTool === 'meter' ? 'dock-btn-pulse' : ''}
                      onClick={equipAndFocusMeter}
                    >
                      3D Multimeter
                    </button>
                    {!isPitco && (
                      <button
                        class={requiredDockTool === 'manifold' ? 'dock-btn-pulse' : ''}
                        onClick={equipAndFocusManifold}
                      >
                        3D Manifold
                      </button>
                    )}
                    <button
                      class={requiredDockTool === 'soap' ? 'dock-btn-pulse' : ''}
                      onClick={() => { equipSoapTool(); send({ type: 'TOGGLE_BAG_OPEN', open: false }); }}
                    >
                      Big Blu Soap
                    </button>
                    <button onClick={() => { setShowTablet(true); send({ type: 'TOGGLE_BAG_OPEN', open: false }); }}>
                      Service Tablet
                    </button>
                  </div>
                )}

                {controlState.mode === 'walk' && controlState.pointerLocked && !showTablet && !showSchematic && !showSettings && !invoice && (
                  <div class="mode-hint-pill pointer-lock-pill" data-testid="pointer-lock-hint-pill">
                    Press ESC for menu/camera buttons • Press E for Work Mode
                  </div>
                )}

                {controlState.mode === 'walk' && !controlState.pointerLocked && !showTablet && !showSchematic && !showSettings && !invoice && (
                  <div class="mode-hint-pill">
                    {isPitco
                      ? 'Click kitchen to look • ESC to unlock cursor'
                      : 'Click yard to look • ESC to unlock cursor'}
                  </div>
                )}

                {controlState.mode === 'work' && !showTablet && !showSchematic && !showSettings && !invoice && (
                  <div class="mode-hint-pill work-hint">
                    PRECISION WORK • Left-Drag Orbit • Right-Drag Pan • Scroll Zoom • WASD • [Q / Tab] Walk
                  </div>
                )}

                <div class="hud-bottom-row">
                  {snapshot && (
                    <div class="bag-controls">
                      <button
                        class="bag-pill"
                        onClick={() => {
                          if (!snapshot.workspace.bagPlaced) send({ type: 'PLACE_BAG' });
                          else if (anyToolOut) handleStowAll(true);
                          else send({ type: 'TOGGLE_BAG_OPEN' });
                        }}
                      >
                        {!snapshot.workspace.bagPlaced ? 'SET BAG [B]' : snapshot.workspace.bagOpen ? '[UNIT]' : '[BAG]'}
                      </button>
                      <button
                        class={`${snapshot.workspace.activeToolId?.startsWith('driver_') ? 'active' : ''} ${activePerks.driverId !== 'driver_manual_5_16' ? 'dock-btn-upgraded' : ''} ${requiredDockTool === 'driver' ? 'dock-btn-pulse' : ''}`.trim()}
                        onClick={equipDriverTool}
                        title={`Active driver: ${activePerks.driverId} (${activePerks.screwExtractDurationSec}s/screw)`}
                      >
                        {activePerks.driverDockLabel}
                      </button>
                      <button
                        class={`${snapshot.workspace.activeToolId?.startsWith('meter_') || (meterDeployed && !snapshot.workspace.activeToolId) ? 'active' : ''} ${activePerks.meterId !== 'meter_klein_mm325' ? 'dock-btn-upgraded' : ''} ${requiredDockTool === 'meter' ? 'dock-btn-pulse' : ''}`.trim()}
                        onClick={equipAndFocusMeter}
                      >
                        2: Meter
                      </button>
                      {!isPitco && (
                        <button
                          class={`${snapshot.workspace.activeToolId?.startsWith('manifold_') || (manifoldDeployed && !snapshot.workspace.activeToolId) ? 'active' : ''} ${activePerks.manifoldId !== 'manifold_yj_42004' ? 'dock-btn-upgraded' : ''} ${requiredDockTool === 'manifold' ? 'dock-btn-pulse' : ''}`.trim()}
                          onClick={equipAndFocusManifold}
                        >
                          3: Gauges
                        </button>
                      )}
                      {isPitco && activePerks.manometerUnlocked && (
                        <button
                          type="button"
                          data-testid="pitco-manometer-dock-btn"
                          class={`dock-btn-upgraded ${snapshot.fryer?.manometerChecked ? 'active' : ''}`.trim()}
                          onClick={equipAndFocusManifold}
                          title="Measure Pitco gas valve manifold pressure in inches of water column (W.C.)"
                        >
                          3: Manometer
                        </button>
                      )}
                      <button
                        class={`${snapshot.workspace.activeToolId === 'leak_big_blu' ? 'active' : ''} ${requiredDockTool === 'soap' ? 'dock-btn-pulse' : ''}`.trim()}
                        onClick={equipSoapTool}
                      >
                        4: Soap
                      </button>
                      {anyToolOut && (
                        <button
                          class={`stow-all-btn ${shouldPulseStow ? 'dock-btn-pulse' : ''}`.trim()}
                          onClick={() => handleStowAll(true)}
                          title="Stow every active tool, probe & hose back into your bag (X)"
                        >
                          Stow All [X]
                        </button>
                      )}
                      <button
                        class={showTablet ? 'active' : 'primary'}
                        onClick={() => setShowTablet(true)}
                      >
                        T: Tablet
                      </button>
                      <button
                        class={requiredDockTool === 'photo' ? 'dock-btn-pulse' : ''}
                        onClick={handleSnapPhoto}
                        title="Snap wiring reference photo (P) — saved for this job session"
                      >
                        Photo [P]
                      </button>
                      {sessionPhotos.length > 0 && (
                        <button
                          type="button"
                          data-testid="open-photos-btn"
                          onClick={() => {
                            setShowSchematic(false);
                            setTabletInitialTab('photos');
                            setShowTablet(true);
                          }}
                          title="Open saved wiring reference photos to view or pin"
                        >
                          Photos ({sessionPhotos.length})
                        </button>
                      )}
                      {meterActive && (
                        <button
                          class={tapProbeTarget === 'red' ? 'danger' : 'active'}
                          onClick={() => setTapProbeTarget((prev) => (prev === 'red' ? 'black' : 'red'))}
                          title="Which 3D probe moves when you tap a terminal"
                        >
                          Tap: {tapProbeTarget === 'red' ? 'RED' : 'BLK'}
                        </button>
                      )}
                      {meterActive && (snapshot.electrical.meterReading.redNode || snapshot.electrical.meterReading.blackNode) && (
                        <button
                          type="button"
                          class="disconnect-leads-btn"
                          data-testid="disconnect-leads-btn"
                          onClick={handleDisconnectLeads}
                          title="Detach both red and black test leads without stowing your meter"
                        >
                          Disconnect Leads
                        </button>
                      )}
                      {(isWalkin || (isPitco ? Boolean(snapshot.fryer?.doorOpen) : snapshot.workspace.elecPanelRemoved)) && (
                        <button
                          class={showSchematic ? 'active' : ''}
                          onClick={openSchematicModal}
                        >
                          L: Schematic
                        </button>
                      )}
                      {isWalkin && (
                        <button
                          type="button"
                          class={showCoolerCard ? 'active' : ''}
                          data-testid="cooler-card-toolbar-btn"
                          title="Open Walk-In Cooler Pocket Reference Card"
                          onClick={() => setShowCoolerCard((prev) => !prev)}
                        >
                          Cooler Card
                        </button>
                      )}
                      {isPitco && (
                        <button
                          type="button"
                          class={showHotCard ? 'active' : ''}
                          data-testid="hot-card-toolbar-btn"
                          title={
                            snapshot.ticket.examConstraints?.disableCheatSheet
                              ? 'Hot-Side Pocket Card is locked during this practical exam.'
                              : 'Open compact Hot-Side Pocket Reference Card (Pitco SG14)'
                          }
                          onClick={() => setShowHotCard((prev) => !prev)}
                        >
                          {snapshot.ticket.examConstraints?.disableCheatSheet ? '🔒 Hot Card' : 'Hot Card'}
                        </button>
                      )}
                    </div>
                  )}

                  <div class="status-toast">{latestMsg}</div>
                </div>
              </div>

              {/* Floating Live Tool Perk Readouts (Wireless Meter, Inrush Amps, Auto SH/SC, Manometer, FLIR Peak) */}
              {snapshot && !showTablet && !showSchematic && !showSettings && !invoice && (() => {
                const m = snapshot.electrical.meterReading;
                const probesAttached = Boolean(m.redNode || m.blackNode || m.clampedWireId);
                const showWireless = activePerks.meterWirelessHud && probesAttached;
                const showInrush =
                  !isPitco &&
                  activePerks.meterInrushEnabled &&
                  meterActive &&
                  (snapshot.electrical.compInrushAmps ?? 0) > 0;
                const showAutoShSc =
                  !isPitco &&
                  activePerks.manifoldAutoShSc &&
                  (snapshot.thermo.manifoldConnected.suction || snapshot.thermo.manifoldConnected.liquid);
                const showManometerChip =
                  isPitco && activePerks.manometerUnlocked && Boolean(snapshot.fryer?.manometerChecked);
                const showFlirPeak = flir && hasFlir;

                if (!showWireless && !showInrush && !showAutoShSc && !showManometerChip && !showFlirPeak) {
                  return null;
                }

                const sh = snapshot.thermo.superheatF;
                const sc = snapshot.thermo.subcoolingF;
                const shDelta = sh - 10;
                const scDelta = sc - 10;
                const peakTempF = isPitco && snapshot.fryer
                  ? Math.max(...Object.values(snapshot.fryer.surfaceTemps))
                  : Math.max(...Object.values(snapshot.thermo.surfaceTemps));

                return (
                  <div class="perk-hud-stack" data-testid="perk-hud-stack">
                    {showWireless && (
                      <div class="perk-hud-chip wireless" data-testid="wireless-meter-hud">
                        <span>WIRELESS</span>
                        <b>{m.mode === 'VDC_2000MV' ? 'mV DC' : m.mode}: {m.displayText}</b>
                      </div>
                    )}
                    {showInrush && (
                      <div class="perk-hud-chip inrush" data-testid="meter-inrush-hud">
                        <span>INRUSH</span>
                        <b>{(snapshot.electrical.compInrushAmps ?? 0).toFixed(1)} A</b>
                      </div>
                    )}
                    {showAutoShSc && (
                      <div class="perk-hud-chip auto-shsc" data-testid="manifold-auto-shsc-hud">
                        <span>AUTO</span>
                        <b>
                          SH {sh.toFixed(1)}°F ({shDelta >= 0 ? '+' : ''}{shDelta.toFixed(1)}) • SC {sc.toFixed(1)}°F ({scDelta >= 0 ? '+' : ''}{scDelta.toFixed(1)})
                        </b>
                      </div>
                    )}
                    {showManometerChip && snapshot.fryer && (
                      <div class="perk-hud-chip manometer" data-testid="manometer-wc-hud">
                        <span>MANOMETER</span>
                        <b>{(snapshot.fryer.measuredManifoldWc ?? 4.0).toFixed(2)}" W.C. ✓</b>
                      </div>
                    )}
                    {showFlirPeak && (
                      <div class="perk-hud-chip flir" data-testid="flir-hotspot-hud">
                        <span>FLIR IR</span>
                        <b>MAX {Math.round(peakTempF)}°F</b>
                      </div>
                    )}
                  </div>
                );
              })()}
            </>
          )}
        </section>
      </div>

      {/* NON-BLOCKING 3D TARGET MICRO-LABEL & HOVER TOOLTIP (de-collided so they never stack) */}
      {screen === 'play' && (() => {
        const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
        const vh = typeof window !== 'undefined' ? window.innerHeight : 800;

        const showMicro =
          settings.guidedHints &&
          highlightProj.active &&
          highlightProj.kind === 'micro' &&
          highlightProj.onScreen &&
          Boolean(highlightProj.label) &&
          !showTablet &&
          !showSchematic &&
          !showHotCard &&
          !showSettings &&
          !invoice &&
          !snapshot?.pendingBlackBox;

        let microRect: { left: number; top: number; right: number; bottom: number; isAbove: boolean } | null = null;
        if (showMicro && highlightProj.label) {
          const isAbove = highlightProj.anchorMode === 'above';
          const estW = Math.min(270, Math.max(84, highlightProj.label.length * 6.7 + 20));
          const estH = 24;
          let left = isAbove ? highlightProj.screenX - estW / 2 : highlightProj.screenX + 18;
          let top = isAbove ? highlightProj.screenY - 12 - estH : highlightProj.screenY - 22 - estH / 2;

          // Clamp away from the live .tutorial-coach bounding box so labels never collide with its border
          const coachEl = typeof document !== 'undefined' ? document.querySelector('.tutorial-coach') : null;
          if (coachEl) {
            const cr = coachEl.getBoundingClientRect();
            const pad = 8;
            const overlapsCoach =
              left < cr.right + pad &&
              left + estW > cr.left - pad &&
              top < cr.bottom + pad &&
              top + estH > cr.top - pad;
            if (overlapsCoach) {
              if (cr.right + pad + estW <= vw - 8) {
                left = cr.right + pad;
              } else {
                top = cr.bottom + pad;
              }
            }
          }

          left = Math.max(8, Math.min(Math.max(8, vw - estW - 8), left));
          top = Math.max(50, Math.min(Math.max(50, vh - estH - 82), top));
          microRect = { left, top, right: left + estW, bottom: top + estH, isAbove };
        }

        const hoverText = hoverInfo
          ? formatGuidedHoverTooltip(
              hoverInfo,
              tapProbeTarget,
              settings.guidedHints,
              snapshot?.workspace.heldWireId,
              hoverInfo.wireId ? snapshot?.electrical.wires[hoverInfo.wireId]?.status : undefined
            )
          : '';
        let hoverRect: { left: number; top: number; w: number; h: number } | null = null;
        let microDimmed = false;

        if (hoverInfo && hoverText) {
          const w = Math.min(vw - 16, Math.max(96, hoverText.length * 6.5 + 22));
          const h = 26;
          let left = Math.max(8, Math.min(Math.max(8, vw - w - 8), hoverInfo.x + 12));
          let top = Math.max(48, Math.min(Math.max(48, vh - h - 78), hoverInfo.y - 28));

          if (microRect) {
            const mCenterX = (microRect.left + microRect.right) / 2;
            const mCenterY = (microRect.top + microRect.bottom) / 2;
            const hCenterX = left + w / 2;
            const hCenterY = top + h / 2;
            const near =
              Math.abs(hCenterX - mCenterX) < 160 && Math.abs(hCenterY - mCenterY) < 56;
            const intersects =
              left < microRect.right + 10 &&
              left + w > microRect.left - 10 &&
              top < microRect.bottom + 8 &&
              top + h > microRect.top - 8;

            if (intersects || near) {
              const candidateAbove = microRect.top - h - 10;
              const candidateBelow = microRect.bottom + 10;
              if (candidateAbove >= 50) {
                top = candidateAbove;
              } else if (candidateBelow + h <= vh - 78) {
                top = candidateBelow;
              }
              const stillIntersects =
                left < microRect.right + 6 &&
                left + w > microRect.left - 6 &&
                top < microRect.bottom + 6 &&
                top + h > microRect.top - 6;
              if (stillIntersects) {
                microDimmed = true;
              }
            }
          }

          hoverRect = { left: Math.round(left), top: Math.round(top), w, h };
        }

        return (
          <>
            {showMicro && microRect && highlightProj.label && (
              <div
                class={`target-micro-label ${microRect.isAbove ? 'above' : ''} ${microDimmed ? 'dimmed' : ''}`.trim()}
                style={{ left: `${Math.round(microRect.left)}px`, top: `${Math.round(microRect.top)}px`, transform: 'none' }}
              >
                {highlightProj.label}
              </div>
            )}
            {hoverInfo && hoverRect && (
              <div
                class="hover-pill"
                style={{ left: `${hoverRect.left}px`, top: `${hoverRect.top}px` }}
              >
                {hoverText}
              </div>
            )}
          </>
        );
      })()}

      {/* PART IN HAND HUD CHIP (Carrier AC & Pitco SG14 swappable parts) */}
      {screen === 'play' &&
        !showTablet &&
        !showSchematic &&
        !showHotCard &&
        !showSettings &&
        !invoice && (() => {
          const fallbackStaged: SwappablePartKey | null = isPitco
            ? PITCO_SWAP_PART_KEYS.find((k) => snapshot?.workspace.physicalParts?.[k]?.stagedNew) ?? null
            : snapshot?.workspace.physicalParts?.fuse_3a?.stagedNew
              ? 'fuse_3a'
              : null;
          const activeKey: SwappablePartKey | null = selectedSwapPart ?? fallbackStaged;
          if (!activeKey) return null;
          const pp = snapshot?.workspace.physicalParts?.[activeKey];
          if (!pp?.stagedNew) return null;
          const displayName = isPitcoSwapPartKey(activeKey)
            ? PITCO_SWAP_PART_META[activeKey].displayName
            : activeKey in CARRIER_SWAP_SPECS
              ? CARRIER_SWAP_SPECS[activeKey as CarrierSwapPartKey].displayName
              : activeKey;
          const shortName = isPitcoSwapPartKey(activeKey)
            ? PITCO_SWAP_PART_META[activeKey].shortName
            : activeKey in CARRIER_SWAP_SPECS
              ? CARRIER_SWAP_SPECS[activeKey as CarrierSwapPartKey].shortName
              : activeKey;

          return (
            <div class="part-in-hand-pill" role="status" data-testid="part-in-hand-chip">
              <span class="part-in-hand-dot" aria-hidden="true" />
              <span>
                {pp.mountedState === 'removed'
                  ? `Holding: ${displayName} — Drag or click glowing green socket to install`
                  : `Staged beside bag: ${displayName} — Unplug leads & pull old ${shortName} first`}
              </span>
            </div>
          );
        })()}

      {/* HELD WIRE INDICATOR */}
      {screen === 'play' && snapshot?.workspace.heldWireId && !showTablet && !showSchematic && !showSettings && (() => {
        const cue = getWireTargetCue(snapshot.workspace.heldWireId);
        const camBtnClass = (preset: CameraPresetKey) => {
    const isActive = controlState.mode === 'work' && activeCamPreset === preset;
    const isSuggested = highlightProj.offScreenPreset === preset;
    return `${isActive ? 'cam-btn-active' : ''} ${isSuggested ? 'cam-btn-pulse' : ''}`.trim();
  };

  return (
          <div class="held-wire-pill" role="status">
            <span>
              {cue
                ? <>Holding <b>{cue.shortLabel}</b> [{snapshot.workspace.heldWireId}] — click <b>{cue.expectedLabel}</b> terminal to connect</>
                : <>Holding <b>{snapshot.workspace.heldWireId}</b> — Click compatible terminal to land</>}
            </span>
            <button onClick={() => send({ type: 'SELECT_WIRE', wireId: null })}>Drop [Esc]</button>
          </div>
        );
      })()}

      {/* CAMERA SHUTTER FLASH */}
      {shutterFlash && <div class="camera-shutter-flash" aria-hidden="true" />}

      {/* PINNED DRAGGABLE & 8-WAY RESIZABLE WIRING REFERENCE PHOTO */}
      {screen === 'play' && pinnedPhotoId && !showSettings && !snapshot?.safetyGameOver && (() => {
        const ph = sessionPhotos.find((p) => p.id === pinnedPhotoId);
        if (!ph) return null;
        const camBtnClass = (preset: CameraPresetKey) => {
    const isActive = controlState.mode === 'work' && activeCamPreset === preset;
    const isSuggested = highlightProj.offScreenPreset === preset;
    return `${isActive ? 'cam-btn-active' : ''} ${isSuggested ? 'cam-btn-pulse' : ''}`.trim();
  };

  return (
          <div
            class={`pinned-photo-card ${pinnedCollapsed ? 'collapsed' : ''}`}
            data-testid="pinned-photo-card"
            style={
              pinnedCollapsed
                ? { left: `${pinnedRect.x}px`, top: `${pinnedRect.y}px`, width: `${Math.max(180, Math.min(pinnedRect.width, 320))}px` }
                : {
                    left: `${pinnedRect.x}px`,
                    top: `${pinnedRect.y}px`,
                    width: `${Math.round(pinnedRect.width)}px`,
                    height: `${Math.round(pinnedRect.height)}px`
                  }
            }
          >
            <div class="pinned-photo-frame">
              <div
                class="pinned-photo-head"
                onPointerDown={(ev) => startPinnedInteraction('move', ev as unknown as PointerEvent)}
                onPointerMove={(ev) => movePinnedInteraction(ev as unknown as PointerEvent)}
                onPointerUp={(ev) => endPinnedInteraction(ev as unknown as PointerEvent)}
                onPointerCancel={(ev) => endPinnedInteraction(ev as unknown as PointerEvent)}
              >
                <span class="pinned-photo-title">📷 {ph.zoneLabel}</span>
                <div style={{ display: 'flex', gap: '3px' }}>
                  <button
                    type="button"
                    title={pinnedCollapsed ? 'Expand reference photo' : 'Collapse reference photo'}
                    onClick={() => setPinnedCollapsed((v) => !v)}
                  >
                    {pinnedCollapsed ? '+' : '−'}
                  </button>
                  <button type="button" title="Unpin photo" onClick={() => setPinnedPhotoId(null)}>×</button>
                </div>
              </div>
              {!pinnedCollapsed && (
                <div class="pinned-photo-body">
                  <img src={ph.dataUrl} alt={`Pinned ${ph.zoneLabel}`} class="pinned-photo-img" draggable={false} />
                </div>
              )}
            </div>
            {!pinnedCollapsed &&
              (['n', 's', 'e', 'w', 'nw', 'ne', 'sw', 'se'] as const).map((dir) => (
                <div
                  key={dir}
                  class={`pinned-resize-handle dir-${dir}`}
                  data-resize-dir={dir}
                  onPointerDown={(ev) => startPinnedInteraction(dir, ev as unknown as PointerEvent)}
                  onPointerMove={(ev) => movePinnedInteraction(ev as unknown as PointerEvent)}
                  onPointerUp={(ev) => endPinnedInteraction(ev as unknown as PointerEvent)}
                  onPointerCancel={(ev) => endPinnedInteraction(ev as unknown as PointerEvent)}
                />
              ))}
          </div>
        );
      })()}

      {/* 10-SECOND PULSING RED RADIAL VIGNETTE + SAFETY STRIKE BANNER (STRIKES 1 & 2) */}
      {screen === 'play' && activeShockOverlay && !snapshot?.safetyGameOver && activeShockOverlay.strike.strikeNumber < 3 && (
        <>
          <div key={activeShockOverlay.key} class="shock-vignette-overlay" aria-hidden="true" />
          <div class="safety-strike-banner" role="alert">
            <div class="safety-strike-title">⚡ {activeShockOverlay.strike.title}</div>
            <div class="safety-strike-detail">{activeShockOverlay.strike.detail}</div>
          </div>
        </>
      )}

      {/* STRIKE 3 SAFETY INCIDENT — JOB TERMINATED */}
      {screen === 'play' && snapshot?.safetyGameOver && (
        <div class="modal-backdrop safety-gameover-backdrop">
          <div class="modal-box safety-gameover-modal" role="alertdialog" aria-modal="true">
            <div class="safety-gameover-head">
              <h2>⚡ SAFETY INCIDENT — JOB TERMINATED</h2>
              <span class="chip red">STRIKE 3 / 3</span>
            </div>
            <div class="safety-gameover-body">
              <p class="safety-gameover-lead">
                {snapshot.lastSafetyStrike?.detail ??
                  'Three critical live-energy or stored-capacitor safety violations occurred on this service call.'}
              </p>
              <div class="card">
                <h4>Violations Logged This Job</h4>
                <ul class="safety-violation-list">
                  {snapshot.safetyViolations.slice(-5).map((v, i) => (
                    <li key={i}>{v}</li>
                  ))}
                </ul>
              </div>
              <div class="chip amber">NFPA 70E 2024 Art. 120.6 &amp; OSHA 1910.147 Lockout/Tagout</div>
            </div>
            <div class="safety-gameover-footer">
              <button
                class="primary"
                onClick={() => handleLoadTicket(snapshot.ticket, snapshot.mode, snapshot.refrigerant)}
              >
                Retry Job
              </button>
              <button
                onClick={() => {
                  clearSessionPhotosAndSafety();
                  setScreen('menu');
                  sceneRef.current?.setSceneMode('menu');
                  audioRef.current?.setMenuMode(true);
                  audioRef.current?.updateAmbientMachine(false, false, 0);
                  audioRef.current?.updateFryerAudio({
                    active: false,
                    pilotLit: false,
                    burnersFiring: false,
                    oilBoiling: 0,
                    doorOpen: false
                  });
                }}
              >
                Main Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BLACK BOX 3-SECOND FAILURE REPLAY MODAL */}
      {snapshot?.pendingBlackBox && (
        <div class="modal-backdrop">
          <div class="modal-box" style={{ maxWidth: '520px', borderColor: '#ef4444' }}>
            <div class="modal-head" style={{ background: '#450a0a' }}>
              <h3 style={{ color: '#fca5a5', fontSize: '14px' }}>⚠ BLACK BOX — {snapshot.pendingBlackBox.title}</h3>
            </div>
            <div class="modal-body">
              <ol style={{ paddingLeft: '18px', fontSize: '12px', lineHeight: 1.6 }}>
                {snapshot.pendingBlackBox.chainSteps.map((st, idx) => (
                  <li key={idx} style={{ marginBottom: '4px' }}>{st}</li>
                ))}
              </ol>
              <div class={`chip ${snapshot.pendingBlackBox.penaltyUsd === 0 ? 'green' : 'amber'}`}>
                {snapshot.pendingBlackBox.penaltyUsd === 0 ? '$0 Safe Mistake Lab • ' : ''}
                {snapshot.pendingBlackBox.citation}
              </div>
              <button class="danger" onClick={() => send({ type: 'DISMISS_BLACK_BOX' })}>
                Acknowledge & Continue
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TWO-STAGE CLOSEOUT: Stage 1 Rewards/XP -> Stage 2 Debrief Quiz -> Direct Next Job */}
      {invoice && (
        <JobCompleteModal
          invoice={invoice}
          prevProfile={prevInvoiceProfile}
          profile={profile}
          debriefQuestions={debriefQuestions}
          nextJobLabel={nextJobSpec.label}
          onNextJob={nextJobSpec.run}
          onReturnToMenu={() => {
            clearSessionPhotosAndSafety();
            setInvoice(null);
            setScreen('menu');
            sceneRef.current?.setSceneMode('menu');
            audioRef.current?.setMenuMode(true);
            audioRef.current?.updateAmbientMachine(false, false, 0);
            audioRef.current?.updateFryerAudio({
              active: false,
              pilotLit: false,
              burnersFiring: false,
              oilBoiling: 0,
              doorOpen: false
            });
          }}
          onAnswerQuiz={handleAnswerQuiz}
          onQuizAudioCue={(cue) => audioRef.current?.playCue(cue)}
          onXpTick={(p) => audioRef.current?.playXpTick(p)}
          onClose={() => setInvoice(null)}
        />
      )}

      {/* LIVE 2D LADDER SCHEMATIC POP-UP (clicked from real 3D cover sticker or L) */}
      {showSchematic && snapshot && (
        <SchematicModal
          snapshot={snapshot}
          colorblind={colorblind}
          guidedHints={settings.guidedHints}
          highlightColor={settings.highlightColor}
          hasLoZ={
            !!TOOL_CATALOG.find((t) => t.id === equippedMeterId)?.capabilities.hasLoZ ||
            snapshot.mode === 'sandbox' ||
            !!snapshot.ticket.isMistakeLab
          }
          hasGuidedCoach={hasExpandedCoach}
          meterDeployed={meterActive}
          onEquipMeter={() => {
            const cur = simRef.current?.getSnapshot() ?? null;
            const { meterId } = getEquippedIds(cur, profileRef.current);
            if (!cur?.workspace.bagPlaced) send({ type: 'PLACE_BAG' });
            setMeterDeployed(true);
            send({ type: 'EQUIP_TOOL', toolId: meterId });
            if (cur?.workspace.bagOpen) send({ type: 'TOGGLE_BAG_OPEN', open: false });
          }}
          tapProbeTarget={tapProbeTarget}
          onSetTapProbeTarget={(lead) => setTapProbeTarget(lead)}
          onSetMeterMode={(mode) => {
            setMeterDeployed(true);
            send({ type: 'SET_METER_MODE', mode });
          }}
          onClearProbes={handleDisconnectLeads}
          onMeterAction={(act) => {
            setMeterDeployed(true);
            if (act === 'lead_check') {
              send({ type: 'PROBE_TO_PROBE_CHECK' });
            } else if (act === 'bleed_cap') {
              send({ type: 'DISCHARGE_CAPACITOR', useBleedResistor: true });
            } else if (act === 'isolate_herm') {
              const detached = snapshot.electrical.wires.W_HERM_COMPS?.status === 'detached';
              send({ type: 'SET_WIRE_STATE', wireId: 'W_HERM_COMPS', status: detached ? 'seated' : 'detached' });
            } else if (act === 'replace_fuse') {
              send({ type: 'REPLACE_METER_FUSE' });
            }
          }}
          onFocusComponent={focusCam}
          onProbeNode={(nodeId, which) => handlePlaceProbe(nodeId, which)}
          onProbePair={(redNode, blackNode) => {
            meterDeployedRef.current = true;
            tapProbeTargetRef.current = 'red';
            setMeterDeployed(true);
            send({ type: 'SET_METER_PROBES', redNode, blackNode });
            setTapProbeTarget('red');
          }}
          onClose={() => setShowSchematic(false)}
        />
      )}

      {/* RUGGED FIELD SERVICE TABLET (T or click 3D tablet on mat / parked Service Van) */}
      {showTablet && snapshot && (
        <ServiceTabletModal
          snapshot={snapshot}
          profile={profile}
          difficulty={settings.difficulty}
          initialTab={tabletInitialTab}
          hasGuidedCoach={hasExpandedCoach}
          guidedHints={settings.guidedHints}
          sessionPhotos={sessionPhotos}
          pinnedPhotoId={pinnedPhotoId}
          lot={activeLot}
          playerPose={liveLotDebug?.playerPose ?? null}
          gateOpen={Boolean(liveLotDebug?.gateOpen)}
          doorUnlocked={Boolean(liveLotDebug?.doorUnlocked)}
          bins={liveLotDebug?.bins ?? []}
          onSnapPhoto={handleSnapPhoto}
          onPinPhoto={setPinnedPhotoId}
          onDeletePhoto={(id) => setSessionPhotos((prev) => prev.filter((p) => p.id !== id))}
          onStagePart={(part) => {
            send({ type: 'STAGE_PART', part });
            const partLabel = isPitcoSwapPartKey(part)
              ? PITCO_SWAP_PART_META[part].shortName
              : part in CARRIER_SWAP_SPECS
                ? CARRIER_SWAP_SPECS[part as CarrierSwapPartKey].shortName
                : part === 'fan_motor'
                  ? 'PSC Fan Motor'
                  : part;
            flashToast(`Staged ${partLabel} in box — press [Esc] or [T] when ready.`);
            if (isPitcoSwapPartKey(part)) {
              focusCam(PITCO_SWAP_PART_META[part].camPreset);
            } else if (part === 'fan_motor') {
              focusCam('top_fan');
            } else {
              sceneRef.current?.focusPartSwapView();
            }
          }}
          onSend={send}
          onLoadTicket={handleLoadTicket}
          onPurchaseTool={handlePurchaseTool}
          onEquipTool={handleEquipTool}
          onRelocateCity={handleRelocateCity}
          onShopAudioCue={(cue) => audioRef.current?.playCue(cue)}
          onAnswerQuiz={handleAnswerQuiz}
          onQuizAudioCue={(cue) => audioRef.current?.playCue(cue)}
          onExportCareer={handleExportCareer}
          onClose={() => setShowTablet(false)}
        />
      )}

      {/* COMPACT HOT-SIDE POCKET CARD (Pitco SG14 bottom toolbar quick access) */}
      {showHotCard && snapshot && isPitco && (
        <HotSidePocketCardModal
          fryer={snapshot.fryer}
          locked={Boolean(snapshot.ticket.examConstraints?.disableCheatSheet)}
          onEquipSoap={() => {
            equipSoapTool();
          }}
          onClose={() => setShowHotCard(false)}
        />
      )}

      {/* COMPACT WALK-IN COOLER POCKET CARD */}
      {showCoolerCard && snapshot && isWalkin && (
        <CoolerPocketCardModal
          walkin={snapshot.walkin}
          refrigerant={snapshot.refrigerant}
          onClose={() => setShowCoolerCard(false)}
        />
      )}

      {/* DEDICATED MAIN MENU SCREEN */}
      {screen === 'menu' && !showSettings && !showPatchNotes && !showTerritory && (
        <MainMenu
          hasCareerProgress={profile.completedTicketIds.length > 0}
          activeCityLabel={`${activeCity.name}, ${activeCity.stateCode}`}
          version={APP_VERSION}
          musicActive={audioUnlocked && !muted}
          musicTheme={settings.menuMusicTheme}
          audioMuted={muted}
          onStartCareer={() => {
            unlockAudio();
            const nextTicket =
              ONBOARDING_TICKETS.find((t) => !profile.completedTicketIds.includes(t.ticketId)) ??
              ONBOARDING_TICKETS[0];
            handleLoadTicket(nextTicket, 'career');
          }}
          onOpenTerritory={() => {
            unlockAudio();
            setShowTerritory(true);
          }}
          onStartSandbox={() => {
            unlockAudio();
            handleLoadTicket(
              {
                ticketId: 'SANDBOX',
                title: 'Free-Play Diagnostic Sandbox',
                careerTier: 1,
                customerName: 'Training Bench',
                siteType: 'residential_pad',
                ambientTempF: 95,
                elevationFt: 0,
                applianceId: 'carrier_24sca536_3ton',
                activeFaultIds: [],
                customerComplaint: 'Press T (Service Tablet) → Dispatch / Sandbox to toggle any fault.',
                basePayoutUsd: 0,
                epaLeakLogRequired: false
              },
              'sandbox',
              'R-454B'
            );
          }}
          onStartPitco={() => {
            unlockAudio();
            handleLoadTicket(PITCO_DISPATCH_TICKETS[0], 'career');
          }}
          onStartDaily={() => {
            unlockAudio();
            const today = new Date().toISOString().slice(0, 10);
            handleLoadTicket(generateDailyChallengeTicket(SPLIT_AC_FAULTS, today), 'career');
          }}
          onOpenSettings={() => {
            unlockAudio();
            setShowSettings(true);
          }}
          onOpenPatchNotes={() => {
            unlockAudio();
            setShowPatchNotes(true);
          }}
          onToggleMusic={() => {
            if (!audioUnlocked) {
              unlockAudio();
              if (muted) updateSettings({ audioMuted: false });
            } else {
              updateSettings({ audioMuted: !muted });
            }
          }}
        />
      )}

      {showPatchNotes && <PatchNotesModal onClose={() => setShowPatchNotes(false)} />}

      {keypadCode && (
        <KeypadModal
          expectedCode={keypadCode}
          propertySeed={activeLot?.propertySeed ?? snapshot?.environment?.propertySeed ?? 'COM'}
          onAudioCue={(cue) => audioRef.current?.playCue(cue)}
          onUnlock={() => {
            sceneRef.current?.unlockEntryObstacle();
            setKeypadCode(null);
            flashToast('Door unlocked — proceed to the equipment!');
          }}
          onClose={() => setKeypadCode(null)}
        />
      )}

      {showPropertyMap && (
        <PropertyMapPanel
          lot={activeLot}
          playerPose={liveLotDebug?.playerPose ?? null}
          gateOpen={Boolean(liveLotDebug?.gateOpen)}
          doorUnlocked={Boolean(liveLotDebug?.doorUnlocked)}
          bins={liveLotDebug?.bins ?? []}
          onClose={() => setShowPropertyMap(false)}
        />
      )}

      {showTerritory && (
        <UsTerritoryMap
          mode={profile.completedTicketIds.length === 0 ? 'new_career' : 'relocate'}
          profile={profile}
          onSelectCity={(cityId, customSeed) => {
            if (profile.completedTicketIds.length === 0) {
              handleSelectStartingCity(cityId, customSeed);
            } else {
              handleRelocateCity(cityId);
              setShowTerritory(false);
            }
          }}
          onClose={() => setShowTerritory(false)}
        />
      )}

      {showSettings && (
        <SettingsModal
          settings={settings}
          inGame={screen === 'play'}
          hardwareProfile={sceneRef.current?.getHardwareProfile() ?? null}
          onUpdate={updateSettings}
          onUnlockAudio={unlockAudio}
          onClose={() => setShowSettings(false)}
          onReturnToMenu={() => {
            clearSessionPhotosAndSafety();
            setShowSettings(false);
            audioRef.current?.updateAmbientMachine(false, false, 0);
            audioRef.current?.updateFryerAudio({
              active: false,
              pilotLit: false,
              burnersFiring: false,
              oilBoiling: 0,
              doorOpen: false
            });
            setScreen('menu');
          }}
          onExportSave={handleExportCareer}
          onResetAllProgress={handleResetAllProgress}
          onFullFactoryReset={handleFullFactoryReset}
        />
      )}

      <LoadingScreen
        visible={loadingInfo.visible}
        title={loadingInfo.title}
        subtitle={loadingInfo.subtitle}
      />

      {settings.devMode && (
        <DevDebugPanel
          snapshot={snapshot}
          logs={devLogs}
          getRenderStats={() => sceneRef.current?.getStats() ?? null}
          getAudioDiagnostics={() => audioRef.current?.getDiagnostics() ?? null}
          onStepSim={(dtMs) => {
            send({ type: 'STEP_SIM', dtMs });
            pushDevLog('event', `Stepped simulation +${dtMs}ms`);
          }}
          onTestContextLoss={() => {
            (window as unknown as { __SIM_DEBUG__?: { triggerContextLoss?: () => void } }).__SIM_DEBUG__?.triggerContextLoss?.();
            pushDevLog('event', 'Triggered simulated webglcontextlost');
          }}
          onTestCue={(cue) => {
            unlockAudio();
            audioRef.current?.playCue(cue);
            pushDevLog('event', `Played audio cue: ${cue}`);
          }}
          onInstantOpenBay={() => {
            if (screen === 'menu') setScreen('play');
            sceneRef.current?.setSceneMode('play');
            send({ type: 'PLACE_BAG' });
            for (const id of ['SCREW_ELEC_1', 'SCREW_ELEC_2', 'SCREW_ELEC_3', 'SCREW_ELEC_4']) {
              send({ type: 'REMOVE_SCREW', screwId: id });
            }
            send({ type: 'TOGGLE_PANEL', panel: 'elec', removed: true });
            setMeterDeployed(true);
            focusCam('electrical');
            pushDevLog('event', 'QA: Instant Open Elec Bay');
          }}
          onInstantButtonUp={() => {
            send({ type: 'TOGGLE_PANEL', panel: 'elec', removed: false });
            for (const id of ['SCREW_ELEC_1', 'SCREW_ELEC_2', 'SCREW_ELEC_3', 'SCREW_ELEC_4']) {
              send({ type: 'INSTALL_SCREW', screwId: id });
            }
            pushDevLog('event', 'QA: Instant Button Up Bay');
          }}
          onClearFaults={() => {
            for (const fid of snapshot?.activeFaultIds ?? []) {
              send({ type: 'TOGGLE_FAULT', faultId: fid, enabled: false });
            }
            pushDevLog('event', 'QA: Cleared all active faults');
          }}
          onGrantCash={() => {
            setProfile((prev) => {
              const next = { ...prev, cashUsd: prev.cashUsd + 1000 };
              void saveCareerProfile(next);
              return next;
            });
            pushDevLog('event', 'QA: Granted +$1,000 cash');
          }}
          onUnlockAllTools={() => {
            setProfile((prev) => {
              const ownedToolIds = TOOL_CATALOG.map((t) => t.id);
              const next = { ...prev, ownedToolIds };
              profileRef.current = next;
              void saveCareerProfile(next);
              simRef.current?.send({
                type: 'SYNC_TOOLS',
                ownedToolIds: next.ownedToolIds,
                equippedByCat: next.equippedToolsByCategory
              });
              return next;
            });
            pushDevLog('event', 'QA: Unlocked all catalog tools');
          }}
          onResetCareer={() => {
            void handleResetAllProgress();
          }}
          onJumpTicket={(ticketId) => {
            const t = ONBOARDING_TICKETS.find((x) => x.ticketId === ticketId);
            if (t) {
              handleLoadTicket(t, 'career');
              pushDevLog('event', `QA: Jumped to ${ticketId}`);
            }
          }}
          onTriggerFuseBlow={() => {
            setMeterDeployed(true);
            send({ type: 'TOGGLE_DISCONNECT', closed: true });
            send({ type: 'SET_METER_MODE', mode: 'OHMS_200' });
            send({ type: 'SET_METER_PROBES', redNode: 'DISC_LINE_L1', blackNode: 'DISC_LINE_L2' });
          }}
          onTriggerCapShort={() => send({ type: 'TEST_CAP_INSULATED_SHORT' })}
          onTriggerVent={() => send({ type: 'VENT_REFRIGERANT', oz: 4 })}
          getJobsiteVariation={() => sceneRef.current?.getJobsiteVariation() ?? null}
          onRandomizeVisualSeed={() => {
            const nextSeed = `QA-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
            const v = sceneRef.current?.setVisualSeed(nextSeed, { isOnboarding: false, careerTier: 2 });
            if (v) {
              pushDevLog('event', `Visual seed -> ${v.seedKey} (${v.cabinetFinish.label}, ${v.lightingMood.label}, ${v.housePalette.label})`);
            }
          }}
          onClearLogs={() => setDevLogs([])}
          onCopyDebugJson={() => {
            const payload = JSON.stringify(
              {
                stats: sceneRef.current?.getStats() ?? null,
                audio: audioRef.current?.getDiagnostics() ?? null,
                snapshot,
                logs: devLogs
              },
              null,
              2
            );
            void navigator.clipboard?.writeText(payload);
            pushDevLog('event', 'Copied debug JSON snapshot');
          }}
          onCloseDevMode={() => updateSettings({ devMode: false })}
        />
      )}
    </div>
  );
}
