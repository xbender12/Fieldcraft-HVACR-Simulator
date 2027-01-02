import { useEffect, useRef, useState } from 'preact/hooks';
import {
  CareerProfile,
  EnvironmentLayoutPreset,
  getApplianceKind,
  JobTicket,
  KitchenLayoutPreset,
  PitcoGasKnobState,
  RefrigerantId,
  SandboxEnvironmentPatch,
  ScenarioEnvironmentConfig,
  Season,
  SimCommand,
  SimSnapshot,
  SwappablePartKey,
  TimeOfDay,
  WALKIN_SWAP_PART_KEYS,
  WeatherMood,
  YardLayoutPreset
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
  WALKIN_COOLER_FAULTS,
  WALKIN_ONBOARDING_TICKETS,
  WALKIN_SANDBOX_TICKET
} from '@hvac/catalog';
import {
  createFollowUpResumeTicket,
  DEFAULT_CAREER_CITY_ID,
  formatWeatherMoodLabel,
  generateDailyChallengeTicket,
  generateSeededPitcoTicket,
  generateSeededTicket,
  generateShareableSeed,
  getCitiesInDistrict,
  getRankProgress,
  getUsCityById,
  isFollowUpReady,
  normalizeSeedCode,
  US_CLIMATE_DISTRICTS,
  type GeneratedPropertyLot
} from '@hvac/sim-career';
import { ToolShopPanel } from './ToolShopPanel.js';
import { UsTerritoryMap } from './UsTerritoryMap.js';
import { PropertyMapPanel } from './PropertyMapPanel.js';
import {
  atmosphericPsia,
  REFRIGERANT_PT_SPECS,
  satPsigFromTempF
} from '@hvac/sim-thermo';
import {
  getTabletTutorialTarget,
  PITCO_SWAP_PART_META,
  TabletTargetAction,
  TabletTargetTab
} from './tutorialGuidance.js';
import { HotSidePocketCardContent } from './HotSidePocketCardModal.js';
import { CoolerPocketCardContent } from './CoolerPocketCardModal.js';

export type TabletTab =
  | 'workorder'
  | 'parts'
  | 'photos'
  | 'ptchart'
  | 'pocket'
  | 'dispatch'
  | 'map'
  | 'territory'
  | 'shop';

export interface SessionPhoto {
  id: string;
  dataUrl: string;
  timestamp: string;
  zoneLabel: string;
}

const PT_TEMPS = [-20, 0, 20, 32, 40, 50, 60, 75, 85, 95, 105, 115, 120];
const PT_REFS: Array<Exclude<RefrigerantId, 'NONE'>> = ['R-454B', 'R-410A', 'R-32', 'R-404A', 'R-448A', 'R-449A', 'R-134a', 'R-290'];
const SEASON_OPTIONS: Array<{ id: Season; label: string }> = [
  { id: 'spring', label: 'Spring' },
  { id: 'summer', label: 'Summer' },
  { id: 'fall', label: 'Fall' },
  { id: 'winter', label: 'Winter' }
];
const TIME_OF_DAY_OPTIONS: Array<{ id: TimeOfDay; label: string }> = [
  { id: 'morning', label: 'Morning' },
  { id: 'midday', label: 'Midday' },
  { id: 'golden_hour', label: 'Golden Hour' },
  { id: 'dusk_night', label: 'Dusk/Night' }
];
const WEATHER_OPTIONS: Array<{ id: WeatherMood; label: string }> = [
  { id: 'clear', label: 'Clear' },
  { id: 'overcast', label: 'Overcast' },
  { id: 'breezy', label: 'Breezy' },
  { id: 'heatwave', label: 'Heatwave' },
  { id: 'chilly', label: 'Chilly' },
  { id: 'rain', label: 'Rain' },
  { id: 'cold_snap', label: 'Cold Snap' },
  { id: 'snow', label: 'Snow' },
  { id: 'dust_haze', label: 'Dust Haze' }
];
const YARD_LAYOUT_OPTIONS: Array<{ id: YardLayoutPreset; label: string }> = [
  { id: 'open_patio', label: 'Open Patio' },
  { id: 'side_yard_alley', label: 'Side-Yard Alley' },
  { id: 'left_corner_alcove', label: 'Left Corner Alcove' },
  { id: 'right_breezeway_shrubs', label: 'Right Breezeway Shrubs' }
];
const KITCHEN_LAYOUT_OPTIONS: Array<{ id: KitchenLayoutPreset; label: string }> = [
  { id: 'wide_chain_cookline', label: 'Wide Chain Cookline' },
  { id: 'tight_diner_corner', label: 'Tight Diner Corner' },
  { id: 'cluttered_prep_alcove', label: 'Cluttered Prep Alcove' }
];

interface Props {
  snapshot: SimSnapshot;
  profile: CareerProfile;
  difficulty: 'apprentice' | 'journeyman' | 'master';
  initialTab?: TabletTab;
  hasGuidedCoach?: boolean;
  guidedHints?: boolean;
  sessionPhotos: SessionPhoto[];
  pinnedPhotoId: string | null;
  lot?: GeneratedPropertyLot | null;
  playerPose?: { x: number; z: number; yaw: number } | null;
  gateOpen?: boolean;
  doorUnlocked?: boolean;
  bins?: Array<{ id: string; x: number; z: number; propId: string }>;
  onSnapPhoto: () => void;
  onPinPhoto: (id: string | null) => void;
  onDeletePhoto: (id: string) => void;
  onStagePart: (part: SwappablePartKey) => void;
  onSend: (cmd: SimCommand) => void;
  onLoadTicket: (ticket: JobTicket, mode: 'career' | 'sandbox', ref?: RefrigerantId) => void;
  onPurchaseTool: (toolId: string) => void;
  onEquipTool: (toolId: string) => void;
  onRelocateCity: (cityId: string) => void;
  onShopAudioCue?: (cue: 'shop_buy' | 'shop_equip') => void;
  onAnswerQuiz: (quizId: string, correct: boolean) => void;
  onQuizAudioCue?: (cue: 'quiz_correct' | 'quiz_wrong') => void;
  onExportCareer: () => void;
  onClose: () => void;
}

/**
 * Rugged Field Service Tablet (`T`) replacing the docked side/bottom panel:
 * Houses Work Order, Van Parts/Repairs, Altitude-Aware PT Chart, Dispatch/Sandbox, and Tool Shop/Quiz.
 */
export function ServiceTabletModal({
  snapshot,
  profile,
  difficulty,
  initialTab = 'workorder',
  hasGuidedCoach = false,
  guidedHints = true,
  sessionPhotos,
  pinnedPhotoId,
  lot = null,
  playerPose = null,
  gateOpen = false,
  doorUnlocked = false,
  bins = [],
  onSnapPhoto,
  onPinPhoto,
  onDeletePhoto,
  onStagePart,
  onSend,
  onLoadTicket,
  onPurchaseTool,
  onEquipTool,
  onRelocateCity,
  onShopAudioCue,
  onAnswerQuiz,
  onQuizAudioCue,
  onExportCareer,
  onClose
}: Props) {
  const [tab, setTab] = useState<TabletTab>(initialTab);
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const [ptRef, setPtRef] = useState<Exclude<RefrigerantId, 'NONE'>>(
    snapshot.refrigerant === 'NONE' ? 'R-454B' : snapshot.refrigerant
  );
  useEffect(() => {
    if (snapshot.refrigerant && snapshot.refrigerant !== 'NONE') {
      setPtRef(snapshot.refrigerant);
    }
  }, [snapshot.refrigerant]);
  const [ptElev, setPtElev] = useState(snapshot.thermo.elevationFt);
  useEffect(() => {
    setPtElev(snapshot.thermo.elevationFt);
  }, [snapshot.thermo.elevationFt]);
  const [selectedQuizIdx, setSelectedQuizIdx] = useState(0);
  const [selectedQuizChoice, setSelectedQuizChoice] = useState<number | null>(null);
  const [quizFeedback, setQuizFeedback] = useState<string | null>(null);
  const [zoomPhotoId, setZoomPhotoId] = useState<string | null>(null);

  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  }, [tab]);

  const cheatSheetLocked = !!snapshot.ticket.examConstraints?.disableCheatSheet;

  useEffect(() => {
    if (cheatSheetLocked && tab === 'pocket') {
      setTab('workorder');
    }
  }, [cheatSheetLocked, tab]);

  const e = snapshot.electrical;
  const t = snapshot.thermo;
  const f = snapshot.fryer;
  const isPitco = getApplianceKind(snapshot.applianceId) === 'pitco_sg14';
  const isWalkin = getApplianceKind(snapshot.applianceId) === 'walkin_cooler';
  const wSnap = snapshot.walkin;
  const [trainingTrack, setTrainingTrack] = useState<'cold' | 'hot' | 'walkin'>(
    isWalkin ? 'walkin' : isPitco ? 'hot' : 'cold'
  );
  const [dispatchSubTab, setDispatchSubTab] = useState<'today' | 'followups'>('today');
  const [shopSubTab, setShopSubTab] = useState<'studio' | 'quiz'>('studio');
  useEffect(() => {
    setTrainingTrack(isWalkin ? 'walkin' : isPitco ? 'hot' : 'cold');
  }, [isPitco, isWalkin]);
  const rankProgress = getRankProgress(profile.xp);
  const manometerUnlocked =
    snapshot.mode === 'sandbox' || profile.ownedToolIds.includes('manometer_dual_port_digital');
  const reqSpecId = snapshot.ticket.requiredSpecialtyToolId;
  const missingSpecialtyTool = Boolean(reqSpecId && !profile.ownedToolIds.includes(reqSpecId));
  const ptSpec = REFRIGERANT_PT_SPECS[ptRef];
  const q = QUIZ_BANK[selectedQuizIdx];
  const tutTarget = guidedHints ? getTabletTutorialTarget(snapshot) : null;
  const isTabTarget = (candidate: TabletTargetTab) => Boolean(tutTarget && tutTarget.tab === candidate && tab !== candidate);
  const isActionTarget = (candidate: TabletTargetAction) => Boolean(tutTarget && tutTarget.action === candidate);
  const clickHereBadge = <span class="tut-click-badge">Click Here</span>;
  const coldDoneCount = ONBOARDING_TICKETS.filter((tk) => profile.completedTicketIds.includes(tk.ticketId)).length;
  const hotDoneCount = FRYER_ONBOARDING_TICKETS.filter((tk) => profile.completedTicketIds.includes(tk.ticketId)).length;
  const walkinDoneCount = WALKIN_ONBOARDING_TICKETS.filter((tk) => profile.completedTicketIds.includes(tk.ticketId)).length;
  const baseEnv: ScenarioEnvironmentConfig = snapshot.environment ?? {
    seed: snapshot.ticket.ticketId,
    seedSource: snapshot.mode === 'sandbox' ? 'sandbox_rng' : 'career_calendar',
    layoutPreset: isPitco ? 'wide_chain_cookline' : 'open_patio',
    unitPlacementSlot: isPitco ? 'kitchen_center_bay' : 'yard_center_pad',
    season: profile.calendar?.season ?? 'summer',
    timeOfDay: 'midday',
    weather: 'clear',
    ambientTempF: t.ambientTempF,
    calendarDateLabel: profile.calendar?.dateLabel ?? 'Jun 15'
  };
  const pendingEnvRef = useRef<{ env: ScenarioEnvironmentConfig; key: string; dirtyUntilMs: number } | null>(null);
  const envKeyOf = (ev: ScenarioEnvironmentConfig) =>
    `${ev.seed}|${ev.seedSource}|${ev.layoutPreset}|${ev.season}|${ev.timeOfDay}|${ev.weather}|${ev.cityId ?? ''}|${Math.round(ev.ambientTempF)}`;
  const [optimisticEnv, setOptimisticEnv] = useState<ScenarioEnvironmentConfig | null>(null);

  useEffect(() => {
    pendingEnvRef.current = null;
    setOptimisticEnv(null);
  }, [snapshot.ticket.ticketId, snapshot.applianceId]);

  const incomingEnvKey = snapshot.environment ? envKeyOf(snapshot.environment) : '';
  useEffect(() => {
    const pend = pendingEnvRef.current;
    if (pend && incomingEnvKey && pend.key === incomingEnvKey) {
      pendingEnvRef.current = null;
      setOptimisticEnv(null);
    }
  }, [incomingEnvKey]);

  const currentEnv: ScenarioEnvironmentConfig =
    pendingEnvRef.current && performance.now() < pendingEnvRef.current.dirtyUntilMs
      ? pendingEnvRef.current.env
      : optimisticEnv && pendingEnvRef.current
        ? optimisticEnv
        : baseEnv;

  const updateSandboxEnv = (patch: SandboxEnvironmentPatch) => {
    const prior =
      pendingEnvRef.current && performance.now() < pendingEnvRef.current.dirtyUntilMs
        ? pendingEnvRef.current.env
        : baseEnv;
    const effectiveCity = !isPitco && (patch.cityId ?? prior.cityId)
      ? getUsCityById(patch.cityId ?? prior.cityId)
      : null;
    const seasonPatch =
      effectiveCity && patch.season && patch.ambientTempF === undefined
        ? {
            ambientTempF: effectiveCity.seasons[patch.season].avgF,
            humidityPct: effectiveCity.seasons[patch.season].humidityPct
          }
        : {};
    const finalPatch: SandboxEnvironmentPatch = { ...patch, ...seasonPatch };
    const nextEnv: ScenarioEnvironmentConfig = {
      ...prior,
      seedSource: 'sandbox_rng',
      ...finalPatch
    };
    pendingEnvRef.current = {
      env: nextEnv,
      key: envKeyOf(nextEnv),
      dirtyUntilMs: performance.now() + 650
    };
    setOptimisticEnv(nextEnv);
    onSend({ type: 'SET_SANDBOX_ENVIRONMENT', patch: finalPatch });
  };

  const applySandboxCity = (cityId: string) => {
    const city = getUsCityById(cityId);
    const sc = city.seasons[currentEnv.season];
    updateSandboxEnv({
      cityId: city.id,
      districtId: city.districtId,
      cityName: `${city.name}, ${city.stateCode}`,
      elevationFt: city.elevationFt,
      ambientTempF: sc.avgF,
      humidityPct: sc.humidityPct
    });
  };

  const renderSandboxEnvBar = (compact = false) => {
    if (snapshot.mode !== 'sandbox') return null;
    if (compact) {
      return (
        <div class="sandbox-env-strip" role="region" aria-label="Sandbox Environment Quick Bar">
          <span class="sandbox-strip-tag">SANDBOX ENV</span>
          {!isPitco && (
            <select
              class="sandbox-strip-select"
              data-testid="sandbox-city-select"
              aria-label="District / City"
              value={currentEnv.cityId ?? DEFAULT_CAREER_CITY_ID}
              onChange={(ev) => applySandboxCity((ev.target as HTMLSelectElement).value)}
            >
              {US_CLIMATE_DISTRICTS.map((dist) => (
                <optgroup key={dist.id} label={dist.name}>
                  {getCitiesInDistrict(dist.id).map((city) => (
                    <option key={city.id} value={city.id}>
                      {city.name}, {city.stateCode} ({city.elevationFt.toLocaleString()} ft)
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          )}
          <select
            class="sandbox-strip-select"
            aria-label="Season"
            value={currentEnv.season}
            onChange={(ev) => updateSandboxEnv({ season: (ev.target as HTMLSelectElement).value as Season })}
          >
            {SEASON_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>{opt.label}</option>
            ))}
          </select>
          <select
            class="sandbox-strip-select"
            aria-label="Time of Day"
            value={currentEnv.timeOfDay}
            onChange={(ev) => updateSandboxEnv({ timeOfDay: (ev.target as HTMLSelectElement).value as TimeOfDay })}
          >
            {TIME_OF_DAY_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>{opt.label}</option>
            ))}
          </select>
          <select
            class="sandbox-strip-select"
            aria-label="Weather"
            value={currentEnv.weather}
            onChange={(ev) => updateSandboxEnv({ weather: (ev.target as HTMLSelectElement).value as WeatherMood })}
          >
            {WEATHER_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>{opt.label}</option>
            ))}
          </select>
          {!isWalkin && (
            <select
              class="sandbox-strip-select"
              aria-label="Layout Preset"
              value={currentEnv.layoutPreset}
              onChange={(ev) =>
                updateSandboxEnv({ layoutPreset: (ev.target as HTMLSelectElement).value as EnvironmentLayoutPreset })
              }
            >
              {isPitco ? (
                <>
                  <optgroup label="Kitchen Layouts">
                    {KITCHEN_LAYOUT_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>{opt.label}</option>
                    ))}
                  </optgroup>
                  <optgroup label="Yard Layouts (Outdoor AC only)" disabled>
                    {YARD_LAYOUT_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id} disabled>{opt.label} (Outdoor AC only)</option>
                    ))}
                  </optgroup>
                </>
              ) : (
                <>
                  <optgroup label="Yard Layouts">
                    {YARD_LAYOUT_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>{opt.label}</option>
                    ))}
                  </optgroup>
                  <optgroup label="Kitchen Layouts (Pitco SG14 only)" disabled>
                    {KITCHEN_LAYOUT_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id} disabled>{opt.label} (Pitco only)</option>
                    ))}
                  </optgroup>
                </>
              )}
            </select>
          )}
        </div>
      );
    }

    return (
      <div class="sandbox-env-controls" data-testid="sandbox-env-bar">
        <div class="sandbox-env-head">
          <span>Sandbox Environment &amp; Atmosphere</span>
          <span class="chip amber">
            {isWalkin
              ? 'Commercial Restaurant + Roof'
              : isPitco
                ? 'Commercial Kitchen'
                : currentEnv.lotKind === 'commercial'
                  ? 'Commercial Corral'
                  : 'Outdoor Residential Yard'}
          </span>
        </div>

        <div class="sandbox-env-row">
          <label class="sandbox-env-label" htmlFor="sandbox-seed-input">Property Seed</label>
          <input
            id="sandbox-seed-input"
            data-testid="sandbox-seed-input"
            type="text"
            class="sandbox-seed-input"
            value={currentEnv.propertySeed ?? currentEnv.seed}
            onInput={(ev) => updateSandboxEnv({ seed: (ev.target as HTMLInputElement).value, propertySeed: (ev.target as HTMLInputElement).value })}
          />
          <button
            type="button"
            data-testid="sandbox-apply-seed-btn"
            style={{ fontSize: '10.5px', padding: '4px 8px' }}
            onClick={() => {
              const code = normalizeSeedCode(currentEnv.propertySeed ?? currentEnv.seed, isPitco ? 'COM' : 'PHX');
              updateSandboxEnv({ seed: code, propertySeed: code, applySeedFault: true });
            }}
          >
            Apply Seed
          </button>
          <button
            type="button"
            class="primary"
            data-testid="sandbox-randomize-seed-btn"
            style={{ fontSize: '10.5px', padding: '4px 8px' }}
            onClick={() => {
              const prefix = isPitco ? 'COM' : getUsCityById(currentEnv.cityId ?? DEFAULT_CAREER_CITY_ID).stateCode;
              const rerolled = generateShareableSeed(prefix);
              updateSandboxEnv({ seed: rerolled, propertySeed: rerolled, applySeedFault: true });
            }}
          >
            Randomize Seed
          </button>
        </div>

        <div class="sandbox-env-row">
          <span class="sandbox-env-label">Lot Type</span>
          <div class="env-pill-group">
            {(['residential', 'commercial'] as const).map((kind) => (
              <button
                key={kind}
                type="button"
                data-testid={`sandbox-lot-${kind}`}
                class={`env-pill-btn ${(currentEnv.lotKind ?? (isPitco ? 'commercial' : 'residential')) === kind ? 'active' : ''}`}
                disabled={isPitco && kind === 'residential'}
                onClick={() => updateSandboxEnv({ lotKind: kind, applySeedFault: false })}
              >
                {kind === 'residential' ? 'Residential (Gate)' : 'Commercial (Keypad)'}
              </button>
            ))}
          </div>
        </div>

        {!isPitco && (
          <div class="sandbox-env-row">
            <label class="sandbox-env-label" htmlFor="sandbox-city-select-full">Region / City</label>
            <select
              id="sandbox-city-select-full"
              data-testid="sandbox-city-select"
              class="sandbox-layout-select"
              value={currentEnv.cityId ?? DEFAULT_CAREER_CITY_ID}
              onChange={(ev) => applySandboxCity((ev.target as HTMLSelectElement).value)}
            >
              {US_CLIMATE_DISTRICTS.map((dist) => (
                <optgroup key={dist.id} label={`${dist.name} (IECC ${dist.ieccZones})`}>
                  {getCitiesInDistrict(dist.id).map((city) => (
                    <option key={city.id} value={city.id}>
                      {city.name}, {city.stateCode} — {city.elevationFt.toLocaleString()} ft • IECC {city.ieccZone}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
        )}

        <div class="sandbox-env-row">
          <span class="sandbox-env-label">Season</span>
          <div class="env-pill-group">
            {SEASON_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                class={`env-pill-btn ${currentEnv.season === opt.id ? 'active' : ''}`}
                onClick={() => updateSandboxEnv({ season: opt.id })}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div class="sandbox-env-row">
          <span class="sandbox-env-label">Time of Day</span>
          <div class="env-pill-group">
            {TIME_OF_DAY_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                class={`env-pill-btn ${currentEnv.timeOfDay === opt.id ? 'active' : ''}`}
                onClick={() => updateSandboxEnv({ timeOfDay: opt.id })}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div class="sandbox-env-row">
          <span class="sandbox-env-label">Weather</span>
          <div class="env-pill-group">
            {WEATHER_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                class={`env-pill-btn ${currentEnv.weather === opt.id ? 'active' : ''}`}
                onClick={() => updateSandboxEnv({ weather: opt.id })}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div class="sandbox-env-row">
          <label class="sandbox-env-label" htmlFor="sandbox-layout-select">Layout Preset</label>
          <select
            id="sandbox-layout-select"
            class="sandbox-layout-select"
            value={currentEnv.layoutPreset}
            onChange={(ev) =>
              updateSandboxEnv({
                layoutPreset: (ev.target as HTMLSelectElement).value as EnvironmentLayoutPreset
              })
            }
          >
            {isPitco ? (
              <>
                <optgroup label="Kitchen Layouts">
                  {KITCHEN_LAYOUT_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Yard Layouts (Outdoor AC only — disabled)" disabled>
                  {YARD_LAYOUT_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id} disabled>
                      {opt.label} (Outdoor AC only)
                    </option>
                  ))}
                </optgroup>
              </>
            ) : (
              <>
                <optgroup label="Yard Layouts">
                  {YARD_LAYOUT_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Kitchen Layouts (Pitco SG14 only — disabled)" disabled>
                  {KITCHEN_LAYOUT_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id} disabled>
                      {opt.label} (Pitco SG14 only)
                    </option>
                  ))}
                </optgroup>
              </>
            )}
          </select>
          {isPitco && (
            <span class="sandbox-env-note">Yard layouts disabled indoors</span>
          )}
        </div>

        <div class="sandbox-env-row">
          <span class="sandbox-env-label">Ambient Temp</span>
          <input
            type="range"
            min={isPitco ? 74 : 50}
            max={isPitco ? 104 : 112}
            value={Math.round(currentEnv.ambientTempF)}
            onInput={(ev) => {
              const val = Number((ev.target as HTMLInputElement).value);
              updateSandboxEnv({ ambientTempF: val });
              if (!isPitco) onSend({ type: 'SET_AMBIENT', ambientTempF: val });
            }}
            style={{ flex: 1, minWidth: '110px' }}
          />
          <span class="sandbox-temp-readout">{Math.round(currentEnv.ambientTempF)}°F</span>
        </div>
      </div>
    );
  };

  const signOffGate = snapshot.signOffGate;
  const signOffPassedCount = signOffGate.items.filter((i) => i.passed).length;

  return (
    <div class={`modal-backdrop tablet-backdrop ${hasGuidedCoach ? 'with-coach' : ''}`.trim()} onClick={onClose}>
      <div class="tablet-shell" onClick={(ev) => ev.stopPropagation()}>
        {/* Rugged Tablet Top Status Bar */}
        <div class="tablet-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span class="tablet-os-pill">FIELDCRAFT OS</span>
            <span class={`badge ${snapshot.mode === 'sandbox' ? 'sandbox' : 'ok'}`}>
              {snapshot.mode === 'sandbox' ? 'SANDBOX' : `${profile.rank} Lv${profile.level}`} • ${profile.cashUsd}
            </span>
            <span class={`badge ${isPitco ? (f?.pilotLit ? 'ok' : 'warn') : (e.disconnectClosed ? 'danger' : e.lotoInstalled ? 'ok' : 'warn')}`}>
              {isPitco
                ? `${f?.gasSupplyOpen ? 'GAS ON' : 'GAS OFF'} • ${f?.pilotLit ? 'PILOT LIT' : 'PILOT OUT'} • ${Math.round(f?.oilTempF ?? 75)}°F`
                : e.disconnectClosed
                  ? '240V LIVE'
                  : e.lotoInstalled
                    ? '🔒 LOTO SAFE'
                    : 'DISC OFF'}
            </span>
          </div>
          <button onClick={onClose}>Stow Tablet [T / Esc]</button>
        </div>

        {/* Tablet App Tabs */}
        <div class="tabs tablet-tabs">
          <button
            class={`${tab === 'workorder' ? 'active' : ''} ${isTabTarget('workorder') ? 'tablet-tut-target' : ''}`.trim()}
            data-tut-target={isTabTarget('workorder') ? 'true' : undefined}
            onClick={() => setTab('workorder')}
          >
            Work Order{isTabTarget('workorder') && clickHereBadge}
          </button>
          <button
            class={`${tab === 'parts' ? 'active' : ''} ${isTabTarget('parts') ? 'tablet-tut-target' : ''}`.trim()}
            data-tut-target={isTabTarget('parts') ? 'true' : undefined}
            onClick={() => setTab('parts')}
          >
            Van Parts{isTabTarget('parts') && clickHereBadge}
          </button>
          <button
            class={tab === 'photos' ? 'active' : ''}
            onClick={() => {
              setZoomPhotoId(null);
              setTab('photos');
            }}
          >
            Photos{sessionPhotos.length > 0 ? ` (${sessionPhotos.length})` : ''}
          </button>
          <button
            class={`${tab === 'ptchart' ? 'active' : ''} ${isTabTarget('ptchart') ? 'tablet-tut-target' : ''}`.trim()}
            data-tut-target={isTabTarget('ptchart') ? 'true' : undefined}
            onClick={() => setTab('ptchart')}
          >
            PT Chart{isTabTarget('ptchart') && clickHereBadge}
          </button>
          <button
            class={`${tab === 'pocket' ? 'active' : ''} ${isTabTarget('pocket') ? 'tablet-tut-target' : ''}`.trim()}
            data-tut-target={isTabTarget('pocket') ? 'true' : undefined}
            disabled={cheatSheetLocked}
            title={cheatSheetLocked ? 'Pocket reference cards are locked during this practical exam.' : 'Quick laminated trade reference cards'}
            onClick={() => setTab('pocket')}
          >
            {cheatSheetLocked ? '🔒 Pocket Cards' : 'Pocket Cards'}
            {isTabTarget('pocket') && clickHereBadge}
          </button>
          <button
            class={`${tab === 'dispatch' ? 'active' : ''} ${isTabTarget('dispatch') ? 'tablet-tut-target' : ''}`.trim()}
            data-tut-target={isTabTarget('dispatch') ? 'true' : undefined}
            onClick={() => setTab('dispatch')}
          >
            Dispatch / Sandbox{isTabTarget('dispatch') && clickHereBadge}
          </button>
          <button
            class={tab === 'map' ? 'active' : ''}
            data-testid="tablet-tab-map"
            onClick={() => setTab('map')}
          >
            Property Map
          </button>
          <button
            class={tab === 'territory' ? 'active' : ''}
            data-testid="tablet-tab-territory"
            onClick={() => setTab('territory')}
          >
            Territory
          </button>
          <button
            class={`${tab === 'shop' ? 'active' : ''} ${isTabTarget('shop') ? 'tablet-tut-target' : ''}`.trim()}
            data-tut-target={isTabTarget('shop') ? 'true' : undefined}
            onClick={() => setTab('shop')}
          >
            Tool Shop{isTabTarget('shop') && clickHereBadge}
          </button>
        </div>

        {/* Always-Visible Compact Sandbox Environment Strip on non-dispatch tabs */}
        {snapshot.mode === 'sandbox' && tab !== 'dispatch' && renderSandboxEnvBar(true)}

        {/* Scrollable Screen Body */}
        <div class="modal-body tablet-body" ref={bodyRef}>
          {tab === 'workorder' && (
            <>
              <div class="card">
                <h4>
                  <span>{snapshot.ticket.title}</span>
                  <span class="chip amber">Day {profile.inGameDay}</span>
                </h4>
                <p style={{ fontSize: '12px', color: '#cbd5e1', lineHeight: 1.45 }}>
                  <b>Complaint:</b> {snapshot.ticket.customerComplaint}
                </p>
                <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '6px' }}>
                  Customer: {snapshot.ticket.customerName} • Ambient: {t.ambientTempF}°F • Elevation: {t.elevationFt} ft • Ref: {snapshot.refrigerant}
                </div>
                {(currentEnv.propertySeed || lot?.propertySeed || currentEnv.accessCode || lot?.entryObstacle.accessCode) && (
                  <div class="workorder-seed-bar">
                    <span class="chip cyan" data-testid="workorder-seed">
                      Seed: {lot?.propertySeed ?? currentEnv.propertySeed ?? currentEnv.seed}
                    </span>
                    <button
                      type="button"
                      style={{ fontSize: '10px', padding: '2px 7px' }}
                      onClick={() => {
                        void navigator.clipboard?.writeText(lot?.propertySeed ?? currentEnv.propertySeed ?? currentEnv.seed);
                      }}
                    >
                      Copy Seed
                    </button>
                    {(lot?.entryObstacle.accessCode || currentEnv.accessCode) && (
                      <span class="chip amber" data-testid="workorder-access-code">
                        Door PIN: {lot?.entryObstacle.accessCode ?? currentEnv.accessCode}#
                      </span>
                    )}
                    <button
                      type="button"
                      style={{ fontSize: '10px', padding: '2px 7px' }}
                      onClick={() => setTab('map')}
                    >
                      Open 2D Map
                    </button>
                  </div>
                )}
              </div>

              <div class="card">
                <h4>System & Safety Controls</h4>
                {isPitco && f ? (
                  <>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                      <button
                        class={`${f.doorOpen ? 'active' : ''} ${isActionTarget('toggle_fryer_door') ? 'tablet-tut-target' : ''}`.trim()}
                        data-tut-target={isActionTarget('toggle_fryer_door') ? 'true' : undefined}
                        onClick={() => onSend({ type: 'TOGGLE_FRYER_DOOR', open: !f.doorOpen })}
                      >
                        {f.doorOpen ? 'Front Door: OPEN' : 'Front Door: CLOSED'}
                        {isActionTarget('toggle_fryer_door') && clickHereBadge}
                      </button>
                      <button
                        class={`${f.gasSupplyOpen ? 'success' : 'danger'} ${isActionTarget('toggle_gas_supply') ? 'tablet-tut-target' : ''}`.trim()}
                        data-tut-target={isActionTarget('toggle_gas_supply') ? 'true' : undefined}
                        onClick={() => onSend({ type: 'TOGGLE_GAS_SUPPLY', open: !f.gasSupplyOpen })}
                      >
                        {f.gasSupplyOpen ? 'Gas Supply: ON' : 'Gas Supply: OFF'}
                        {isActionTarget('toggle_gas_supply') && clickHereBadge}
                      </button>
                      <button
                        class={f.gasKnob === 'ON' ? 'active' : ''}
                        onClick={() => {
                          const order: PitcoGasKnobState[] = ['OFF', 'PILOT', 'ON'];
                          const next = order[(order.indexOf(f.gasKnob) + 1) % order.length];
                          onSend({ type: 'SET_GAS_KNOB', position: next });
                        }}
                      >
                        Gas Knob: {f.gasKnob}
                      </button>
                      <button
                        class="primary"
                        onClick={() => onSend({ type: 'HOLD_PILOT_IGNITE', holdSec: 30 })}
                      >
                        Ignite / Hold Pilot
                      </button>
                      <button
                        class={f.hiLimitTripped ? 'danger' : ''}
                        onClick={() => onSend({ type: 'RESET_HI_LIMIT' })}
                      >
                        {f.hiLimitTripped ? 'Reset Hi-Limit (TRIPPED)' : 'Hi-Limit: OK'}
                      </button>
                      <button
                        class={f.drainValveClosed ? '' : 'danger'}
                        onClick={() => onSend({ type: 'TOGGLE_DRAIN_VALVE', closed: !f.drainValveClosed })}
                      >
                        {f.drainValveClosed ? 'Drain Valve: CLOSED' : 'Drain Valve: OPEN'}
                      </button>
                      <button onClick={() => onSend({ type: 'SET_FRYER_TSTAT_TEMP', tempF: f.operatingDialTempF >= 400 ? 250 : f.operatingDialTempF + 25 })}>
                        Tstat Dial: {Math.round(f.operatingDialTempF)}°F (+25)
                      </button>
                      {manometerUnlocked && (
                        <button
                          type="button"
                          class={f.manometerChecked ? 'success' : 'primary'}
                          data-testid="pitco-manometer-test-btn"
                          onClick={() => onSend({ type: 'TEST_GAS_MANIFOLD_WC' })}
                        >
                          {f.manometerChecked
                            ? `Manometer: ${(f.measuredManifoldWc ?? 4.0).toFixed(2)}" W.C. ✓`
                            : 'Test 4.0" W.C. (Manometer)'}
                        </button>
                      )}
                    </div>
                    <div style={{ marginTop: '8px', fontSize: '11px', fontFamily: 'monospace', color: '#cbd5e1', display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                      <span>Oil: <b>{Math.round(f.oilTempF)}°F</b></span>
                      <span>Manifold: <b>{f.manifoldPressureInWc.toFixed(1)}" W.C.</b></span>
                      <span>TP OC: <b>{Math.round(f.thermopileOpenCircuitMv)} mV</b></span>
                      <span>TP Load: <b>{Math.round(f.thermopileLoadedMv)} mV</b></span>
                      <span>Main Coil: <b>{Math.round(f.gasValveCoilMv)} mV</b></span>
                      <span>Drops: HL <b>{Math.round(f.hiLimitDropMv)}</b> / TS <b>{Math.round(f.tstatDropMv)}</b> / DR <b>{Math.round(f.drainSwitchDropMv)} mV</b></span>
                    </div>
                    {f.gasFittingsDisturbed && !f.gasLeakSoapChecked && (
                      <div class="soap-alert-strip" role="alert" data-testid="workorder-soap-reminder">
                        <span>⚠ <b>NFPA 54 Leak Check Due:</b> Gas fittings were disturbed. Equip <b>[4] Big Blu Soap</b> and soap-test the gas valve union before closeout.</span>
                        <button
                          type="button"
                          onClick={() => onSend({ type: 'APPLY_SOAP_BUBBLES', target: 'gas_valve_union' })}
                        >
                          Soap-Check Now
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                      <button
                        class={(isWalkin ? Boolean(wSnap?.roomStatCalling) : e.thermostatCallY) ? 'active' : ''}
                        onClick={() => onSend({ type: 'TOGGLE_THERMOSTAT_Y', callY: !(isWalkin ? Boolean(wSnap?.roomStatCalling) : e.thermostatCallY) })}
                      >
                        {(isWalkin ? Boolean(wSnap?.roomStatCalling) : e.thermostatCallY)
                          ? 'Indoor Tstat Y: CALLING'
                          : 'Indoor Tstat Y: OFF'}
                      </button>
                      <button
                        class={`${e.disconnectClosed ? 'danger' : 'success'} ${isActionTarget('toggle_disc') ? 'tablet-tut-target' : ''}`.trim()}
                        data-tut-target={isActionTarget('toggle_disc') ? 'true' : undefined}
                        onClick={() => onSend({ type: 'TOGGLE_DISCONNECT', closed: !e.disconnectClosed })}
                      >
                        {e.disconnectClosed ? 'Disconnect: ON (240V)' : 'Disconnect: OFF'}
                        {isActionTarget('toggle_disc') && clickHereBadge}
                      </button>
                      <button
                        class={`${e.lotoInstalled ? 'active' : ''} ${isActionTarget('toggle_loto') ? 'tablet-tut-target' : ''}`.trim()}
                        data-tut-target={isActionTarget('toggle_loto') ? 'true' : undefined}
                        onClick={() => onSend({ type: 'TOGGLE_LOTO', installed: !e.lotoInstalled })}
                      >
                        {e.lotoInstalled ? '🔒 LOTO Applied' : 'Apply LOTO'}
                        {isActionTarget('toggle_loto') && clickHereBadge}
                      </button>
                    </div>
                    <div style={{ marginTop: '6px', fontSize: '11px', color: '#94a3b8' }}>
                      NFPA 70E Live-Dead-Live:
                      {' '}<span class={e.liveDeadLive.testedKnownLiveBefore ? 'chip green' : 'chip'}>Live</span>
                      {' '}<span class={e.liveDeadLive.testedTargetDead ? 'chip green' : 'chip'}>Dead</span>
                      {' '}<span class={e.liveDeadLive.testedKnownLiveAfter ? 'chip green' : 'chip'}>Verify</span>
                    </div>
                  </>
                )}
              </div>

              {snapshot.ticket.onboardingSteps && (
                <div class="card">
                  <h4>
                    Guided Steps (
                    {snapshot.ticket.onboardingSteps.filter((st) =>
                      snapshot.completedOnboardingSteps.includes(st.checkKey)
                    ).length}
                    /{snapshot.ticket.onboardingSteps.length})
                  </h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    {snapshot.ticket.onboardingSteps.map((st, idx) => {
                      const done = snapshot.completedOnboardingSteps.includes(st.checkKey);
                      const isFirstTodo =
                        !done &&
                        snapshot.ticket.onboardingSteps!.slice(0, idx).every((prev) =>
                          snapshot.completedOnboardingSteps.includes(prev.checkKey)
                        );
                      return (
                        <div key={st.id} class={`step-item ${done ? 'done' : 'todo'}`} style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '2px' }}>
                          <div style={{ display: 'flex', gap: '6px' }}>
                            <span>{done ? '✓' : '○'}</span>
                            <span>{st.instruction}</span>
                          </div>
                          {isFirstTodo && st.why && (
                            <span style={{ fontSize: '10px', color: '#fcd34d', paddingLeft: '16px', lineHeight: 1.35 }}>
                              Why: {st.why}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {missingSpecialtyTool && (
                <div class="card specialty-return-card" data-testid="specialty-tool-card">
                  <div class="row-between" style={{ flexWrap: 'wrap', gap: '6px' }}>
                    <h4 style={{ margin: 0, color: '#fde68a' }}>Specialty Tool Required</h4>
                    <span class="chip amber">
                      {snapshot.ticket.requiredSpecialtyToolName ?? reqSpecId}
                    </span>
                  </div>
                  <p style={{ fontSize: '11.5px', color: '#e2e8f0', margin: '6px 0 8px' }}>
                    You don’t own this specialty tool yet. Inspect the unit and take at least one reading with your starter gear, then log your diagnosis to collect the{' '}
                    <b>${snapshot.ticket.diagnosticTripFeeUsd ?? 45} trip fee (+{snapshot.ticket.diagnosticTripXp ?? 50} XP)</b> and save this job to <b>Follow-Ups</b>.
                  </p>
                  <button
                    type="button"
                    class="primary"
                    data-testid="log-return-visit-btn"
                    disabled={!snapshot.workspace.diagnosisInspected}
                    style={{ width: '100%', padding: '9px 12px', fontSize: '12px' }}
                    onClick={() => {
                      onSend({ type: 'LOG_RETURN_VISIT' });
                      onClose();
                    }}
                  >
                    {snapshot.workspace.diagnosisInspected
                      ? `Log Diagnosis & Schedule Return Visit (+$${snapshot.ticket.diagnosticTripFeeUsd ?? 45} & +${snapshot.ticket.diagnosticTripXp ?? 50} XP)`
                      : 'Inspect unit & take 1 starter meter reading to unlock Return Visit'}
                  </button>
                </div>
              )}

              <div class="card signoff-gate-card">
                <div class="row-between" style={{ marginBottom: '6px' }}>
                  <h4 style={{ margin: 0 }}>Sign-Off Readiness Checklist</h4>
                  <span class={`chip ${signOffGate.canSignOff ? 'green' : 'amber'}`}>
                    {signOffGate.canSignOff
                      ? 'Ready to Sign Off'
                      : `${signOffPassedCount}/${signOffGate.items.length} Complete`}
                  </span>
                </div>
                {signOffGate.items.length > 0 && (
                  <div class="signoff-checklist" data-testid="signoff-checklist">
                    {signOffGate.items.map((item) => (
                      <div key={item.id} class={`signoff-check-item ${item.passed ? 'passed' : 'pending'}`}>
                        <span class="signoff-check-icon" aria-hidden="true">{item.passed ? '✓' : '○'}</span>
                        <span>{item.label}</span>
                      </div>
                    ))}
                  </div>
                )}
                <button
                  class={`success ${isActionTarget('sign_off') && signOffGate.canSignOff ? 'tablet-tut-target' : ''}`.trim()}
                  data-tut-target={isActionTarget('sign_off') && signOffGate.canSignOff ? 'true' : undefined}
                  data-testid="signoff-submit-btn"
                  disabled={!signOffGate.canSignOff}
                  title={
                    signOffGate.canSignOff
                      ? 'Complete and sign off this work order'
                      : 'Complete remaining checklist items before signing off'
                  }
                  style={{ width: '100%', padding: '10px', fontSize: '13px', marginTop: '8px' }}
                  onClick={() => {
                    if (!signOffGate.canSignOff) return;
                    onSend({ type: 'SUBMIT_DIAGNOSIS', difficulty });
                    onClose();
                  }}
                >
                  Complete & Sign Off Work Order
                  {isActionTarget('sign_off') && signOffGate.canSignOff && clickHereBadge}
                </button>
                <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '6px', textAlign: 'center' }}>
                  {isPitco
                    ? `Door: ${f?.doorOpen ? 'Open' : 'Closed'} • Gas: ${f?.gasSupplyOpen ? 'ON' : 'OFF'} • Active faults: ${snapshot.activeFaultIds.length}`
                    : `Screws installed: ${4 - snapshot.workspace.elecScrewsRemoved.length}/4 • Active faults: ${snapshot.activeFaultIds.length}`}
                </div>
              </div>
            </>
          )}

          {tab === 'parts' && (
            isWalkin ? (
              <>
                <div class="card">
                  <h4>Walk-In Cooler — Enclosures, Safety &amp; Service Controls</h4>
                  <div class="btn-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))' }}>
                    <button onClick={() => onSend({ type: 'TOGGLE_WALKIN_DOOR', open: !(wSnap?.doorOpen ?? false) })}>
                      {wSnap?.doorOpen ? 'Close Walk-In Door' : 'Open Walk-In Door'}
                    </button>
                    <button onClick={() => onSend({ type: 'TOGGLE_WALKIN_PANEL', panel: 'cond_hood', open: !(wSnap?.condHoodRemoved ?? false) })}>
                      {wSnap?.condHoodRemoved ? 'Fit Condenser Hood' : 'Remove Cond. Hood'}
                    </button>
                    <button onClick={() => onSend({ type: 'TOGGLE_WALKIN_PANEL', panel: 'cond_elec', open: !(wSnap?.condElecOpen ?? false) })}>
                      {wSnap?.condElecOpen ? 'Close Cond. Elec' : 'Open Cond. Elec'}
                    </button>
                    <button onClick={() => onSend({ type: 'TOGGLE_WALKIN_PANEL', panel: 'evap_guard', open: !(wSnap?.evapGuardRemoved ?? false) })}>
                      {wSnap?.evapGuardRemoved ? 'Fit Evap Guard' : 'Remove Evap Guard'}
                    </button>
                    <button onClick={() => onSend({ type: 'TOGGLE_WALKIN_PANEL', panel: 'timer_cover', open: !(wSnap?.timerCoverOpen ?? false) })}>
                      {wSnap?.timerCoverOpen ? 'Close Timer Cover' : 'Open Timer Cover'}
                    </button>
                    <button onClick={() => onSend({ type: 'TOGGLE_DISCONNECT', closed: !e.disconnectClosed })}>
                      {e.disconnectClosed ? 'Pull Disconnect OFF' : 'Close Disconnect ON'}
                    </button>
                    <button onClick={() => onSend({ type: 'TOGGLE_LOTO', installed: !e.lotoInstalled })}>
                      {e.lotoInstalled ? 'Remove LOTO Lock' : 'Install LOTO Lock'}
                    </button>
                    <button onClick={() => onSend({ type: 'DEICE_EVAP_COIL' })}>
                      De-Ice Evap Coil
                    </button>
                    <button onClick={() => onSend({ type: 'CLEAN_WALKIN_CONDENSER' })}>
                      Clean Condenser Coil
                    </button>
                    <button
                      data-testid="replace-walkin-drier-btn"
                      onClick={() => onSend({ type: 'REPLACE_WALKIN_DRIER' })}
                    >
                      Replace Liquid-Line Filter-Drier
                    </button>
                    <button
                      data-testid="hook-suction-hose-btn"
                      class={t.manifoldConnected.suction ? 'active' : ''}
                      onClick={() => onSend({ type: 'MANIFOLD_CONNECT', side: 'suction', connected: !t.manifoldConnected.suction, withLhAdapter: false })}
                    >
                      {t.manifoldConnected.suction ? 'Unhook Suction Hose (Blue)' : 'Hook Suction Hose (Blue)'}
                    </button>
                    <button
                      data-testid="hook-liquid-hose-btn"
                      class={t.manifoldConnected.liquid ? 'active' : ''}
                      onClick={() => onSend({ type: 'MANIFOLD_CONNECT', side: 'liquid', connected: !t.manifoldConnected.liquid, withLhAdapter: false })}
                    >
                      {t.manifoldConnected.liquid ? 'Unhook Liquid Hose (Red)' : 'Hook Liquid Hose (Red)'}
                    </button>
                    <button onClick={() => onSend({ type: 'RESET_WALKIN_HPC' })}>
                      Reset P70 HPC Switch
                    </button>
                    <button onClick={() => onSend({ type: 'SET_WALKIN_DEFROST_MODE', defrostActive: !(wSnap?.defrostActive ?? false) })}>
                      {wSnap?.defrostActive ? 'Exit Defrost' : 'Force Defrost'}
                    </button>
                    <button onClick={() => onSend({ type: 'ADD_REFRIGERANT', oz: 8, asLiquid: true })}>
                      +8 oz Liquid {snapshot.refrigerant}
                    </button>
                    <button onClick={() => onSend({ type: 'ADD_REFRIGERANT', oz: 16, asLiquid: true })}>
                      +16 oz Liquid {snapshot.refrigerant}
                    </button>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', marginTop: '10px', fontSize: '11px' }}>
                    <label>
                      Box Setpoint: <b>{wSnap?.roomStatSetpointF ?? 36}°F</b>
                      <input
                        type="range"
                        min={28}
                        max={48}
                        step={1}
                        value={wSnap?.roomStatSetpointF ?? 36}
                        onInput={(ev) => onSend({ type: 'SET_WALKIN_SETPOINT', tempF: Number((ev.target as HTMLInputElement).value) })}
                        style={{ marginLeft: '6px' }}
                      />
                    </label>
                    <label>
                      TXV SH Offset: <b>{(wSnap?.txvSuperheatOffsetF ?? 0).toFixed(1)}°F</b>
                      <input
                        type="range"
                        min={-4}
                        max={8}
                        step={0.5}
                        value={wSnap?.txvSuperheatOffsetF ?? 0}
                        onInput={(ev) => onSend({ type: 'ADJUST_WALKIN_TXV', superheatOffsetF: Number((ev.target as HTMLInputElement).value) })}
                        style={{ marginLeft: '6px' }}
                      />
                    </label>
                  </div>
                </div>
                <div class="card">
                  <h4>Walk-In Cooler Physical Part Swaps (Pull → Stage → Install)</h4>
                  <p style={{ fontSize: '11px', color: '#94a3b8', marginBottom: '8px' }}>
                    Pull disconnect OFF + install LOTO padlock before removing 240V electrical parts.
                  </p>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: '6px' }}>
                    {WALKIN_SWAP_PART_KEYS.map((key) => {
                      const pp = snapshot.workspace.physicalParts[key];
                      const label = key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
                      return (
                        <div key={key} style={{ padding: '7px', background: '#0f172a', border: '1px solid #334155', borderRadius: '6px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          <div style={{ fontSize: '11px', fontWeight: 700, color: '#e2e8f0' }}>{label}</div>
                          <div style={{ fontSize: '10px', color: '#94a3b8' }}>
                            State: {pp?.mountedState ?? 'original'}{pp?.stagedNew ? ' • New in Box' : ''}
                          </div>
                          <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                            <button class="btn-mini" onClick={() => onStagePart(key)}>Stage New</button>
                            <button class="btn-mini" disabled={pp?.mountedState === 'removed'} onClick={() => onSend({ type: 'REMOVE_MOUNTED_PART', part: key })}>Pull Old</button>
                            <button class="btn-mini success" disabled={!pp?.stagedNew || pp?.mountedState !== 'removed'} onClick={() => onSend({ type: 'INSTALL_STAGED_PART', part: key })}>Install</button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : isPitco ? (
              <>
                <div class="card">
                  <h4>Pitco SG14 Gas Fryer — Quick Control Bay Actions</h4>
                  <div class="btn-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))' }}>
                    <button onClick={() => onSend({ type: 'TOGGLE_FRYER_DOOR', open: !(f?.doorOpen ?? false) })}>
                      {f?.doorOpen ? 'Close Front Door' : 'Open Front Door'}
                    </button>
                    <button onClick={() => onSend({ type: 'TOGGLE_GAS_SUPPLY', open: !(f?.gasSupplyOpen ?? true) })}>
                      {f?.gasSupplyOpen ? 'Shut Off Gas Valve' : 'Open Gas Supply'}
                    </button>
                    <button
                      class={isActionTarget('reset_hi_limit') ? 'tablet-tut-target' : undefined}
                      data-tut-target={isActionTarget('reset_hi_limit') ? 'true' : undefined}
                      onClick={() => onSend({ type: 'RESET_HI_LIMIT' })}
                    >
                      Reset 450°F Hi-Limit{isActionTarget('reset_hi_limit') && clickHereBadge}
                    </button>
                    <button
                      class={f?.gasFittingsDisturbed && !f?.gasLeakSoapChecked ? 'soap-btn-due' : f?.gasLeakSoapChecked ? 'success' : undefined}
                      data-testid="pitco-soap-check-btn"
                      onClick={() => onSend({ type: 'APPLY_SOAP_BUBBLES', target: 'gas_valve_union' })}
                    >
                      Soap-Check Gas Union
                      {f?.gasFittingsDisturbed && !f?.gasLeakSoapChecked && (
                        <span class="soap-reminder-badge">DUE • NFPA 54</span>
                      )}
                      {f?.gasLeakSoapChecked && (
                        <span class="pitco-part-status installed">Leak-Tight ✓</span>
                      )}
                    </button>
                    {manometerUnlocked && (
                      <button
                        type="button"
                        class={f?.manometerChecked ? 'success' : 'primary'}
                        onClick={() => onSend({ type: 'TEST_GAS_MANIFOLD_WC' })}
                      >
                        {f?.manometerChecked
                          ? `Manifold: ${(f.measuredManifoldWc ?? 4.0).toFixed(2)}" W.C. ✓`
                          : 'Test 4.0" W.C. (Digital Manometer)'}
                      </button>
                    )}
                  </div>
                </div>
                <div class="card">
                  <h4>Pitco SG14 Van Stock — Staged Physical Swaps (Beside Tool Bag)</h4>
                  <p style={{ fontSize: '11px', color: '#94a3b8', marginBottom: '8px', lineHeight: 1.4 }}>
                    Shut off manual gas supply before servicing gas valves or thermopiles. Ordered parts spawn in the <b>New Part Box beside your Tool Bag</b> — snap a Before Wiring Photo <b>[P]</b>, unplug leads, pull the old part, then drag/click the new part into the glowing green Ghost Socket. Soap-test all disturbed unions (NFPA 54).
                  </p>
                  <div class="btn-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))' }}>
                    {(
                      [
                        { key: 'thermopile', action: 'replace_thermopile', label: 'Grab / Stage New Thermopile (60125501)' },
                        { key: 'hi_limit', action: 'reset_hi_limit', label: 'Grab / Stage New 450°F Hi-Limit (PP10084)' },
                        { key: 'operating_tstat', action: 'replace_operating_tstat', label: 'Grab / Stage New Operating Tstat (P5047588)' },
                        { key: 'gas_valve', action: 'replace_gas_valve', label: 'Grab / Stage New Gas Valve (7000MVRLC)' },
                        { key: 'drain_switch', action: 'replace_drain_switch', label: 'Grab / Stage New Drain Interlock Switch' }
                      ] as const
                    ).map((item) => {
                      const pp = snapshot.workspace.physicalParts?.[item.key];
                      const staged = Boolean(pp?.stagedNew);
                      const pulled = pp?.mountedState === 'removed';
                      const installed = pp?.mountedState === 'new_installed';
                      const isTut =
                        item.key === 'hi_limit'
                          ? isActionTarget('reset_hi_limit') && snapshot.activeFaultIds.includes('pitco_tripped_hi_limit')
                          : isActionTarget(item.action);
                      return (
                        <button
                          key={item.key}
                          data-part-btn={item.key}
                          class={`pitco-part-btn ${staged ? 'active' : installed ? 'success' : ''} ${isTut ? 'tablet-tut-target' : ''}`.trim()}
                          data-tut-target={isTut ? 'true' : undefined}
                          title={`Stage ${PITCO_SWAP_PART_META[item.key].displayName} beside Tool Bag`}
                          onClick={() => {
                            onStagePart(item.key);
                          }}
                        >
                          <span>{item.label}</span>
                          {staged && <span class="pitco-part-status staged">STAGED IN BOX</span>}
                          {!staged && pulled && <span class="pitco-part-status pulled">Pulled</span>}
                          {!staged && installed && <span class="pitco-part-status installed">Installed</span>}
                          {isTut && clickHereBadge}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div class="card">
                  <h4>Direct Cleaning &amp; Service Actions</h4>
                  <div class="btn-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(195px, 1fr))' }}>
                    <button
                      class={isActionTarget('replace_pilot_orifice') ? 'tablet-tut-target' : undefined}
                      data-tut-target={isActionTarget('replace_pilot_orifice') ? 'true' : undefined}
                      onClick={() => onSend({ type: 'REPLACE_FRYER_PART', part: 'pilot_orifice' })}
                    >
                      Clean Pilot Orifice / Air Shutter{isActionTarget('replace_pilot_orifice') && clickHereBadge}
                    </button>
                    <button
                      class={isActionTarget('clean_spades') ? 'tablet-tut-target' : undefined}
                      data-tut-target={isActionTarget('clean_spades') ? 'true' : undefined}
                      onClick={() => onSend({ type: 'REPLACE_FRYER_PART', part: 'clean_spades' })}
                    >
                      Clean Corroded Spade Terminals{isActionTarget('clean_spades') && clickHereBadge}
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <>
                <div class="card">
                  <h4>Quick Panel & Fastener Actions</h4>
                <div class="btn-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))' }}>
                  <button
                    onClick={() => {
                      for (const id of ['SCREW_ELEC_1', 'SCREW_ELEC_2', 'SCREW_ELEC_3', 'SCREW_ELEC_4']) {
                        if (!snapshot.workspace.elecScrewsRemoved.includes(id)) onSend({ type: 'REMOVE_SCREW', screwId: id });
                      }
                      onSend({ type: 'TOGGLE_PANEL', panel: 'elec', removed: true });
                    }}
                  >
                    Open Elec Bay
                  </button>
                  <button
                    onClick={() => {
                      onSend({ type: 'TOGGLE_PANEL', panel: 'elec', removed: false });
                      for (const id of ['SCREW_ELEC_1', 'SCREW_ELEC_2', 'SCREW_ELEC_3', 'SCREW_ELEC_4']) {
                        if (snapshot.workspace.elecScrewsRemoved.includes(id)) onSend({ type: 'INSTALL_SCREW', screwId: id });
                      }
                    }}
                  >
                    Button Up Bay
                  </button>
                  <button onClick={() => onSend({ type: 'TOGGLE_PANEL', panel: 'disconnect_door', removed: !snapshot.workspace.disconnectDoorOpen })}>
                    {snapshot.workspace.disconnectDoorOpen ? 'Close Disconnect' : 'Open Disconnect'}
                  </button>
                  <button onClick={() => onSend({ type: 'TOGGLE_PANEL', panel: 'fusite', removed: !snapshot.workspace.fusiteCoverRemoved })}>
                    {snapshot.workspace.fusiteCoverRemoved ? 'Fit Fusite Cover' : 'Open Fusite Cover'}
                  </button>
                </div>
              </div>

              <div class="card">
                <h4>Hands-On Electrical &amp; Motor Parts (New Part Box Beside Tool Bag)</h4>
                <p style={{ fontSize: '11px', color: '#94a3b8', marginBottom: '8px', lineHeight: 1.4 }}>
                  Ordered replacements (<b>3A Fuse</b>, <b>45/5 µF Cap</b>, <b>C25 Contactor</b>) spawn in the grounded <b>New Part Box beside your Tool Bag</b>. Snap a Before Wiring Photo <b>[P]</b> on multi-wire parts, unplug wires, pull the old part, then <b>drag or click</b> the new part into the glowing green Ghost Socket!
                </p>
                <div class="btn-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))' }}>
                  {(
                    [
                      { key: 'fuse_3a', action: 'swap_fuse_3a', label: 'Grab New 3A ATC Fuse', activeSuffix: ' • In Box ✓' },
                      { key: 'cap_dual', action: 'swap_cap_dual', label: 'Grab New 45/5 µF Cap', activeSuffix: ' • In Box ✓' },
                      { key: 'contactor', action: 'swap_contactor', label: 'Grab New C25 Contactor', activeSuffix: ' • In Box ✓' },
                      { key: 'fan_motor', action: null, label: 'Fetch PSC Fan Motor (Stage)', activeSuffix: ' • Staged ✓' }
                    ] as const
                  ).map((item) => {
                    const pp = snapshot.workspace.physicalParts?.[item.key];
                    const staged = Boolean(pp?.stagedNew);
                    const installed = pp?.mountedState === 'new_installed';
                    const isTut = item.action ? isActionTarget(item.action) : false;
                    return (
                      <button
                        key={item.key}
                        data-part-btn={item.key}
                        class={`${staged ? 'active' : installed ? 'success' : ''} ${isTut ? 'tablet-tut-target' : ''}`.trim()}
                        data-tut-target={isTut ? 'true' : undefined}
                        onClick={() => {
                          onStagePart(item.key);
                        }}
                      >
                        {item.label}
                        {staged ? ' • STAGED IN BOX ✓' : installed ? ' • Installed ✓' : ''}
                        {isTut && clickHereBadge}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div class="card">
                <h4>Sealed Refrigeration &amp; Field Adjustments</h4>
                <div class="btn-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))' }}>
                  <button
                    class={isActionTarget('clean_condenser') ? 'tablet-tut-target' : undefined}
                    data-tut-target={isActionTarget('clean_condenser') ? 'true' : undefined}
                    onClick={() => onSend({ type: 'CLEAN_CONDENSER' })}
                  >
                    Wash Condenser Coil{isActionTarget('clean_condenser') && clickHereBadge}
                  </button>
                  <button
                    class={isActionTarget('replace_schrader_core') ? 'tablet-tut-target' : undefined}
                    data-tut-target={isActionTarget('replace_schrader_core') ? 'true' : undefined}
                    onClick={() => onSend({ type: 'REPLACE_PART', part: 'schrader_core' })}
                  >
                    Replace Schrader Core{isActionTarget('replace_schrader_core') && clickHereBadge}
                  </button>
                  <button
                    class={isActionTarget('replace_filter_drier') ? 'tablet-tut-target' : undefined}
                    data-tut-target={isActionTarget('replace_filter_drier') ? 'true' : undefined}
                    onClick={() => onSend({ type: 'REPLACE_PART', part: 'filter_drier' })}
                  >
                    Replace Filter Drier{isActionTarget('replace_filter_drier') && clickHereBadge}
                  </button>
                  <button
                    class={isActionTarget('reset_hps') ? 'tablet-tut-target' : undefined}
                    data-tut-target={isActionTarget('reset_hps') ? 'true' : undefined}
                    onClick={() => onSend({ type: 'REPLACE_PART', part: 'hps_reset' })}
                  >
                    Reset HPS Switch{isActionTarget('reset_hps') && clickHereBadge}
                  </button>
                  <button
                    class={isActionTarget('tighten_spades') ? 'tablet-tut-target' : undefined}
                    data-tut-target={isActionTarget('tighten_spades') ? 'true' : undefined}
                    onClick={() => onSend({ type: 'REPLACE_PART', part: 'tighten_spades' })}
                  >
                    Reseat Loose Spades{isActionTarget('tighten_spades') && clickHereBadge}
                  </button>
                  <button
                    class={isActionTarget('cool_comp_ol') ? 'tablet-tut-target' : undefined}
                    data-tut-target={isActionTarget('cool_comp_ol') ? 'true' : undefined}
                    onClick={() => onSend({ type: 'REPLACE_PART', part: 'compressor_reset' })}
                  >
                    Cool Compressor OL{isActionTarget('cool_comp_ol') && clickHereBadge}
                  </button>
                  <button onClick={() => onSend({ type: 'CLEAR_JUMPERS' })}>Pull Test Jumpers</button>
                </div>
              </div>

              <div class="card">
                <h4>EPA / Refrigerant Recovery Notes</h4>
                <p style={{ fontSize: '11px', color: '#94a3b8', lineHeight: 1.45 }}>
                  Use the hanging <b>3D Manifold Gauges</b> and pad <b>Recovery / Vacuum / Scale Rig</b> beside the service valves to recover, pull vacuum (µm), run a 60s decay hold, and weigh in refrigerant directly in the 3D world.
                </p>
                {t.chargeWarning && (
                  <div style={{ fontSize: '11px', color: '#fca5a5', marginTop: '6px' }}>⚠ {t.chargeWarning}</div>
                )}
              </div>
              </>
            )
          )}

          {tab === 'photos' && (() => {
            const zoomPhoto = zoomPhotoId ? sessionPhotos.find((p) => p.id === zoomPhotoId) : null;
            if (zoomPhoto) {
              const isPinned = pinnedPhotoId === zoomPhoto.id;
              return (
                <div class="card photo-lightbox">
                  <div class="row-between" style={{ marginBottom: '8px', flexWrap: 'wrap', gap: '6px' }}>
                    <div>
                      <b style={{ fontSize: '12.5px' }}>{zoomPhoto.zoneLabel}</b>
                      <span style={{ fontSize: '11px', color: '#94a3b8', marginLeft: '8px' }}>{zoomPhoto.timestamp}</span>
                    </div>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        class={isPinned ? 'active' : 'primary'}
                        onClick={() => onPinPhoto(isPinned ? null : zoomPhoto.id)}
                      >
                        {isPinned ? 'Unpin Reference' : 'Pin Reference'}
                      </button>
                      <button onClick={() => setZoomPhotoId(null)}>← Back to Photos</button>
                    </div>
                  </div>
                  <img src={zoomPhoto.dataUrl} alt={`Wiring photo ${zoomPhoto.timestamp}`} class="photo-lightbox-img" />
                </div>
              );
            }
            return (
              <>
                <div class="card">
                  <div class="row-between" style={{ flexWrap: 'wrap', gap: '8px' }}>
                    <div>
                      <h4 style={{ margin: 0 }}>Session Wiring Camera</h4>
                      <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '2px' }}>
                        Stored in memory for this job only. Click any photo → <b>Pin Reference</b> to keep it floating while rewiring (drag title bar to move, drag edges/corners to resize).
                      </div>
                    </div>
                    <button class="primary" onClick={onSnapPhoto}>
                      📷 Snap Photo [P]
                    </button>
                  </div>
                </div>

                {sessionPhotos.length === 0 ? (
                  <div class="card" style={{ textAlign: 'center', padding: '26px 16px', color: '#94a3b8' }}>
                    <div style={{ fontSize: '13px', fontWeight: 700, color: '#e2e8f0', marginBottom: '4px' }}>
                      No wiring photos snapped yet
                    </div>
                    <div style={{ fontSize: '11.5px', lineHeight: 1.45 }}>
                      Aim at the electrical bay before pulling wires and tap <b>Snap Photo [P]</b> — just like taking a phone picture in the field!
                    </div>
                  </div>
                ) : (
                  <div class="photo-grid">
                    {sessionPhotos.map((ph) => {
                      const isPinned = pinnedPhotoId === ph.id;
                      return (
                        <div class={`photo-thumb-card ${isPinned ? 'pinned' : ''}`} key={ph.id}>
                          <img
                            src={ph.dataUrl}
                            alt={`Snapshot ${ph.timestamp}`}
                            class="photo-thumb-img"
                            onClick={() => setZoomPhotoId(ph.id)}
                            title="Click to zoom"
                          />
                          <div class="photo-thumb-meta">
                            <div>
                              <div class="photo-thumb-zone">{ph.zoneLabel}</div>
                              <div class="photo-thumb-time">{ph.timestamp}</div>
                            </div>
                            <button
                              class="photo-del-btn"
                              title="Delete photo"
                              onClick={() => {
                                if (pinnedPhotoId === ph.id) onPinPhoto(null);
                                onDeletePhoto(ph.id);
                              }}
                            >
                              ×
                            </button>
                          </div>
                          <div class="photo-thumb-actions">
                            <button
                              class={isPinned ? 'active' : 'primary'}
                              style={{ flex: 1, fontSize: '10.5px', padding: '4px 6px' }}
                              onClick={() => onPinPhoto(isPinned ? null : ph.id)}
                            >
                              {isPinned ? 'Pinned ✓' : 'Pin Reference'}
                            </button>
                            <button
                              style={{ fontSize: '10.5px', padding: '4px 8px' }}
                              onClick={() => setZoomPhotoId(ph.id)}
                            >
                              Zoom
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            );
          })()}

          {tab === 'ptchart' && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '8px' }}>
                <div class="card">
                  <h4>Ohm's & Watt's Law</h4>
                  <p style={{ fontSize: '11px', fontFamily: 'monospace', lineHeight: 1.6 }}>
                    V = I × R &nbsp;|&nbsp; S = V × I (VA)<br />
                    P = V · I · cos(φ) (W)<br />
                    3-Ph: P = √3 · V_L · I_L · cos(φ)<br />
                    C-S-R: R(S–R) ≈ R(C–S) + R(C–R)
                  </p>
                </div>
                <div class="card">
                  <h4>SH / SC & Compliance Rules</h4>
                  <p style={{ fontSize: '11px', lineHeight: 1.5 }}>
                    <b>Superheat</b> = T_suc − T_sat(<b>DEW</b>)<br />
                    <b>Subcooling</b> = T_sat(<b>BUBBLE</b>) − T_liq<br />
                    <b>Clean Closed Switch</b>: ~0 VAC drop<br />
                    <b>40 CFR 84.106 (2026)</b>: ≥15 lb HFC (10/20/30%)
                  </p>
                </div>
              </div>

              <div class="card">
                <div class="row-between" style={{ marginBottom: '6px', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                    {PT_REFS.map((r) => (
                      <button key={r} class={ptRef === r ? 'active' : ''} onClick={() => setPtRef(r)}>
                        {r}
                      </button>
                    ))}
                  </div>
                  <label style={{ fontSize: '11px' }}>
                    Elevation: <b>{ptElev} ft</b> (P_atm = {atmosphericPsia(ptElev).toFixed(2)} psia)
                    <input
                      type="range"
                      min={0}
                      max={6000}
                      step={500}
                      value={ptElev}
                      onInput={(ev) => setPtElev(Number((ev.target as HTMLInputElement).value))}
                      style={{ marginLeft: '6px' }}
                    />
                  </label>
                </div>
                <p style={{ fontSize: '11px', color: '#94a3b8', marginBottom: '6px' }}>
                  Class <b>{ptSpec.safetyClass}</b> | GWP: <b>{ptSpec.gwpAr4}</b> | Glide@40°F: <b>{ptSpec.glideAt40F}°F</b> — {ptSpec.notes}
                </p>
                <table class="small-table">
                  <thead>
                    <tr>
                      <th>Temp (°F)</th>
                      <th>Bubble (Liq psig)</th>
                      <th>Dew (Vap psig)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {PT_TEMPS.map((temp) => (
                      <tr key={temp}>
                        <td>{temp}°F</td>
                        <td style={{ color: '#fca5a5' }}>{satPsigFromTempF(ptRef, temp, 'bubble', ptElev).toFixed(1)}</td>
                        <td style={{ color: '#7dd3fc' }}>{satPsigFromTempF(ptRef, temp, 'dew', ptElev).toFixed(1)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {tab === 'pocket' && (
            cheatSheetLocked ? (
              <div class="card">
                <h4>🔒 Pocket Reference Cards Locked</h4>
                <p style={{ fontSize: '12px', color: '#94a3b8', lineHeight: 1.45 }}>
                  This practical exam disables quick-reference cheat sheets (`examConstraints.disableCheatSheet`). Complete your diagnosis using your meter, manifold, and trade fundamentals.
                </p>
              </div>
            ) : (
              <>
                <div class="row-between" style={{ marginBottom: '2px' }}>
                  <span style={{ fontSize: '11.5px', color: '#94a3b8' }}>
                    Laminated Field Pocket Cards • <b>Carrier 24SCA536 &amp; Core Trade Math</b>
                  </span>
                  <span class="chip green">FIELD REF</span>
                </div>

                <div class="pocket-card-grid">
                  {/* 1. Ohm's & Watt's Law */}
                  <div class="pocket-card">
                    <div class="pocket-card-head">
                      <span>1. Ohm&apos;s &amp; Watt&apos;s Law</span>
                      <span class="chip">ELEC</span>
                    </div>
                    <div class="pocket-formulas">
                      <div><b>V = I × R</b> <span>(Voltage = Amps × Ohms)</span></div>
                      <div><b>I = V / R</b> <span>(Amps = Voltage ÷ Ohms)</span></div>
                      <div><b>P = V × I</b> <span>(Watts = Voltage × Amps)</span></div>
                    </div>
                    <ul class="pocket-notes">
                      <li><b>Contact Drop (Hopscotch):</b> <code>V_drop = I × R</code> across a closed switch.</li>
                      <li><b>Healthy Contact:</b> <code>&lt; 0.5 VAC</code> • <b>Pitted:</b> <code>&gt; 1.5 VAC</code></li>
                      <li><b>24V Control:</b> 40 VA Class 2 xfmr → 3A purple ATC fuse (max ~1.67A continuous).</li>
                    </ul>
                  </div>

                  {/* 2. C-S-R Winding Math */}
                  <div class="pocket-card">
                    <div class="pocket-card-head">
                      <span>2. C-S-R Winding Math</span>
                      <span class="chip amber">COMP</span>
                    </div>
                    <div class="pocket-formulas">
                      <div><b>R(S–R) ≈ R(C–S) + R(C–R)</b></div>
                    </div>
                    <ul class="pocket-notes">
                      <li><b>Lowest Ω:</b> <code>C–R</code> (Run winding — thicker wire)</li>
                      <li><b>Middle Ω:</b> <code>C–S</code> (Start winding — thinner wire)</li>
                      <li><b>Highest Ω:</b> <code>S–R</code> (Both windings in series)</li>
                      <li><b>Hot Overload Trap:</b> <code>C–S</code> &amp; <code>C–R</code> read <code>OL</code> while <code>S–R</code> still reads normal (~3 Ω).</li>
                      <li><b>Pin → Ground:</b> <code>&lt; 1 MΩ</code> to bare copper = grounded winding.</li>
                    </ul>
                  </div>

                  {/* 3. 4-3-2 Dual-Run Cap Guide */}
                  <div class="pocket-card">
                    <div class="pocket-card-head">
                      <span>3. 4-3-2 Dual-Run Cap</span>
                      <span class="chip">PSC</span>
                    </div>
                    <div class="pocket-spades">
                      <div><b>C</b><br /><span>4 Spades</span></div>
                      <div><b>HERM</b><br /><span>3 Spades</span></div>
                      <div><b>FAN</b><br /><span>2 Spades</span></div>
                    </div>
                    <ul class="pocket-notes">
                      <li><b>1. Power OFF</b> (LOTO) &amp; verify <code>0 VAC</code>.</li>
                      <li><b>2. Bleed</b> terminals with a <b>20 kΩ / 5 W</b> resistor (never screwdrivers).</li>
                      <li><b>3. Isolate</b> at least 1 lead before measuring <code>µF</code>.</li>
                      <li><b>Rating ±5% (condemn &gt; ±6%):</b> 45 µF fails <code>&lt; 42.3 µF</code> • 5 µF fails <code>&lt; 4.7 µF</code>.</li>
                    </ul>
                  </div>

                  {/* 4. Superheat & Subcooling Matrix (Dew vs. Bubble) */}
                  <div class="pocket-card pocket-card-wide">
                    <div class="pocket-card-head">
                      <span>4. Superheat &amp; Subcooling Matrix</span>
                      <span class="chip green">DEW vs BUBBLE</span>
                    </div>
                    <div class="pocket-formulas" style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 14px' }}>
                      <div><b>SH = SLT − Evap Sat (Dew)</b> <span>Target: 10–14°F</span></div>
                      <div><b>SC = Cond Sat (Bubble) − LLT</b> <span>Target: 9–13°F</span></div>
                    </div>
                    <table class="pocket-matrix">
                      <thead>
                        <tr>
                          <th>SH (Suction)</th>
                          <th>SC (Liquid)</th>
                          <th>Primary Diagnosis</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td class="hi">HIGH</td>
                          <td class="lo">LOW</td>
                          <td><b>Undercharged / Leak</b> (starving evap &amp; liquid line)</td>
                        </tr>
                        <tr>
                          <td class="lo">LOW</td>
                          <td class="hi">HIGH</td>
                          <td><b>Overcharged</b> (flooding evap &amp; backing up condenser)</td>
                        </tr>
                        <tr>
                          <td class="hi">HIGH</td>
                          <td class="hi">HIGH</td>
                          <td><b>Liquid-Line Restriction</b> (check filter drier <code>ΔT &gt; 2°F</code>)</td>
                        </tr>
                        <tr>
                          <td class="lo">LOW</td>
                          <td class="lo">LOW</td>
                          <td><b>Low Evap Airflow</b> (dirty filter, iced coil, or blower fault)</td>
                        </tr>
                      </tbody>
                    </table>
                    <div style={{ fontSize: '10px', color: '#94a3b8', marginTop: '5px', lineHeight: 1.35 }}>
                      <b>R-454B A2L:</b> <code>CGA 164/166 LH</code> adapter, <b>liquid only</b>. <b>Drier:</b> cut out w/ tubing cutter (never unsweat).
                    </div>
                  </div>

                  {/* 5. NFPA 70E Live-Dead-Live Steps */}
                  <div class="pocket-card">
                    <div class="pocket-card-head">
                      <span>5. NFPA 70E Art. 120.6(7)</span>
                      <span class="chip red">SAFETY</span>
                    </div>
                    <ol class="pocket-step-list">
                      <li><b>LIVE:</b> Verify DMM on known live <code>240 VAC</code> (<code>DL1 ↔ DL2</code>).</li>
                      <li><b>ISOLATE:</b> Pull 60A disconnect block &amp; snap personal <b>LOTO padlock</b>.</li>
                      <li><b>DEAD:</b> Verify <code>0.0 VAC</code> phase-to-phase &amp; phase-to-ground at <b>each work point</b> (<code>≥50 V</code>).</li>
                      <li><b>LIVE:</b> Re-test meter on <code>DL1 ↔ DL2</code>; on closeout follow <b>OSHA 1910.147(e)</b>.</li>
                    </ol>
                  </div>

                  {/* 6. Pitco SG14 Millivolt Gas Fryer Reference (sourced from PITCO_DIAGNOSTIC_THRESHOLDS) */}
                  <div class="pocket-card pocket-card-wide">
                    <div class="pocket-card-head">
                      <span>6. Millivolt Gas Fryer (Pitco SG14)</span>
                      <span class="chip amber">HOT SIDE</span>
                    </div>
                    <HotSidePocketCardContent compact fryer={f} />
                  </div>

                  {/* 7. Med-Temp Commercial Walk-In Cooler Reference */}
                  <div class="pocket-card pocket-card-wide">
                    <div class="pocket-card-head">
                      <span>7. Commercial Walk-In Cooler (Pump-Down)</span>
                      <span class="chip green">MED-TEMP</span>
                    </div>
                    <CoolerPocketCardContent compact walkin={wSnap} refrigerant={snapshot.refrigerant} />
                  </div>
                </div>
              </>
            )
          )}

          {tab === 'dispatch' && (
            <>
              {snapshot.mode === 'sandbox' && (
                <div class="card" style={{ borderColor: 'rgba(251, 191, 36, 0.55)' }}>
                  {renderSandboxEnvBar(false)}
                </div>
              )}

              <div class="card daily-dispatch-board" data-testid="daily-dispatch-board">
                <div class="row-between" style={{ flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
                  <div>
                    <h4 style={{ margin: 0, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px' }}>
                      <span>Daily Dispatch Board</span>
                      {profile.calendar && (
                        <span class="chip" style={{ fontSize: '10px' }}>
                          Day {profile.calendar.inGameDay} • {profile.calendar.dateLabel} • {profile.calendar.season.toUpperCase()}
                        </span>
                      )}
                      {(() => {
                        const baseCity = getUsCityById(profile.selectedCityId ?? DEFAULT_CAREER_CITY_ID);
                        const w = profile.activeWeather;
                        return (
                          <button
                            type="button"
                            class="dispatch-city-pill"
                            data-testid="dispatch-city-pill"
                            onClick={() => setTab('territory')}
                            title="View U.S. Climate Districts & Relocate"
                          >
                            📍 {baseCity.name}, {baseCity.stateCode} ({baseCity.elevationFt.toLocaleString()} ft • {baseCity.payMultiplier.toFixed(2)}×)
                            {w ? ` • ${formatWeatherMoodLabel(w.weather)} ${w.ambientTempF}°F` : ''}
                            {w && w.surgePct > 0 ? ` • ⚡+${w.surgePct}%` : ''}
                          </button>
                        );
                      })()}
                    </h4>
                    <div style={{ fontSize: '11px', color: '#94a3b8' }}>
                      3 calls per day • Regional BLS wages + weather surges • Starter-safe zero-lockout guarantee.
                    </div>
                  </div>
                  <div class="track-toggle-row" role="tablist" aria-label="Dispatch Board Tabs">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={dispatchSubTab === 'today'}
                      class={`track-toggle-btn ${dispatchSubTab === 'today' ? 'active' : ''}`}
                      onClick={() => setDispatchSubTab('today')}
                    >
                      Today's Dispatch ({profile.activeDayCalls.length})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      data-testid="follow-ups-tab-btn"
                      aria-selected={dispatchSubTab === 'followups'}
                      class={`track-toggle-btn hot ${dispatchSubTab === 'followups' ? 'active' : ''}`}
                      onClick={() => setDispatchSubTab('followups')}
                    >
                      Follow-Ups ({profile.followUpTickets.length})
                    </button>
                  </div>
                </div>

                {dispatchSubTab === 'today' ? (
                  <div class="dispatch-call-list">
                    {profile.activeDayCalls.map((call) => {
                      const isCallPitco = getApplianceKind(call.ticket.applianceId) === 'pitco_sg14';
                      const isCallWalkin = getApplianceKind(call.ticket.applianceId) === 'walkin_cooler';
                      const needsSpec = Boolean(call.specialtyToolId);
                      const ownsSpec = needsSpec ? profile.ownedToolIds.includes(call.specialtyToolId!) : true;
                      return (
                        <div
                          key={call.id}
                          class={`dispatch-call-card ${needsSpec ? 'specialty' : isCallPitco ? 'hot' : 'cold'}`}
                          data-testid={`daily-call-${call.id}`}
                        >
                          <div style={{ flex: 1, minWidth: '185px' }}>
                            <div class="dispatch-call-head">
                              <span class={`ticket-id-badge ${isCallPitco ? 'hot' : 'cold'}`}>
                                {isCallWalkin ? '🧊 Walk-In' : isCallPitco ? 'PITCO' : 'AC'}
                              </span>
                              {isCallWalkin && call.ticket.refrigerantOverride && (
                                <span class="chip cyan" style={{ fontSize: '9.5px' }}>
                                  {call.ticket.refrigerantOverride}
                                </span>
                              )}
                              <span class="dispatch-call-title">{call.ticket.title}</span>
                              <span class="chip" style={{ fontSize: '9.5px' }}>{call.difficultyTag}</span>
                              {needsSpec && (
                                <span class={`chip ${ownsSpec ? 'green' : 'amber'}`} style={{ fontSize: '9.5px' }}>
                                  {ownsSpec ? `✓ ${call.specialtyToolName}` : `Specialty Tool Required: ${call.specialtyToolName}`}
                                </span>
                              )}
                            </div>
                            <div class="dispatch-call-meta">
                              <span>{call.ticket.customerName}</span>
                              <span>• {call.ticket.ambientTempF}°F</span>
                              {typeof call.ticket.elevationFt === 'number' && !isCallPitco && call.ticket.elevationFt > 0 && (
                                <span>• {call.ticket.elevationFt.toLocaleString()} ft</span>
                              )}
                              <span>• Est. +{call.estimatedXp} XP</span>
                              {!isCallPitco && (call.weatherSurgePct ?? 0) > 0 && (
                                <span class="dispatch-surge-badge" data-testid={`surge-badge-${call.id}`}>
                                  ⚡ {call.weatherSurgeLabel ?? `Weather Surge +${call.weatherSurgePct}%`}
                                </span>
                              )}
                              {call.status === 'completed' && <span class="dispatch-status done">Completed ✓</span>}
                              {call.status === 'follow_up_scheduled' && <span class="dispatch-status fu">Follow-Up Logged</span>}
                            </div>
                            <div class="track-ticket-desc">{call.ticket.customerComplaint}</div>
                          </div>
                          <button
                            type="button"
                            class={call.status === 'completed' ? '' : 'success'}
                            style={{ fontSize: '11px', padding: '6px 11px', whiteSpace: 'nowrap' }}
                            onClick={() => {
                              onLoadTicket(call.ticket, 'career');
                              onClose();
                            }}
                          >
                            {call.status === 'follow_up_scheduled'
                              ? `Revisit ($${call.ticket.diagnosticTripFeeUsd ?? 45} Paid)`
                              : `Accept Call ($${call.ticket.basePayoutUsd})`}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div class="dispatch-call-list" data-testid="follow-ups-list">
                    {profile.followUpTickets.length === 0 ? (
                      <div class="followup-empty">
                        No follow-up return visits scheduled yet. Accept a specialty call, diagnose it with starter gear, and click <b>Log Diagnosis &amp; Schedule Return Visit</b>.
                      </div>
                    ) : (
                      profile.followUpTickets.map((fu) => {
                        const ownsReq = isFollowUpReady(fu, profile.ownedToolIds);
                        return (
                          <div key={fu.id} class="dispatch-call-card specialty" data-testid={`followup-card-${fu.id}`}>
                            <div style={{ flex: 1, minWidth: '185px' }}>
                              <div class="dispatch-call-head">
                                <span class="ticket-id-badge hot">FOLLOW-UP</span>
                                <span class="dispatch-call-title">{fu.title}</span>
                                <span class={`chip ${ownsReq ? 'green' : 'amber'}`} style={{ fontSize: '9.5px' }}>
                                  {ownsReq ? `✓ Ready to Complete` : `Requires ${fu.requiredSpecialtyToolName}`}
                                </span>
                              </div>
                              <div class="dispatch-call-meta">
                                <span>{fu.customerName}</span>
                                <span>• Logged Day {fu.scheduledOnDay} ({fu.scheduledDateLabel})</span>
                                <span>• Trip Paid: ${fu.tripFeePaidUsd}</span>
                                <span>• Remaining: ${fu.remainingPayoutUsd} (+{fu.bonusXp} bonus XP)</span>
                              </div>
                              <div class="track-ticket-desc">{fu.diagnosisSummary}</div>
                            </div>
                            <button
                              type="button"
                              disabled={!ownsReq}
                              class={ownsReq ? 'success' : ''}
                              style={{ fontSize: '11px', padding: '6px 11px', whiteSpace: 'nowrap' }}
                              onClick={() => {
                                onLoadTicket(createFollowUpResumeTicket(fu), 'career');
                                onClose();
                              }}
                            >
                              {ownsReq
                                ? `Resume Follow-Up ($${fu.remainingPayoutUsd})`
                                : `Requires ${fu.requiredSpecialtyToolName}`}
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>

              <div class="card" style={{ borderColor: '#f59e0b' }}>
                <div class="row-between" style={{ flexWrap: 'wrap' }}>
                  <div>
                    <h4 style={{ margin: 0 }}>🔥 5-Minute Daily Diagnostic Challenge</h4>
                    <div style={{ fontSize: '11px', color: '#94a3b8' }}>Seeded worldwide daily ticket with shareable scorecard.</div>
                  </div>
                  <button
                    class="primary"
                    onClick={() => {
                      const today = new Date().toISOString().slice(0, 10);
                      onLoadTicket(generateDailyChallengeTicket(SPLIT_AC_FAULTS, today), 'career');
                      onClose();
                    }}
                  >
                    Launch Daily
                  </button>
                </div>
              </div>

              <div class="card track-selector-card">
                <div class="row-between" style={{ flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
                  <div>
                    <h4 style={{ margin: 0 }}>Training Track Selector</h4>
                    <div style={{ fontSize: '11px', color: '#94a3b8' }}>Pick a guided curriculum track — all tutorials use spacious, fixed training environments.</div>
                  </div>
                  <div class="track-toggle-row" role="tablist" aria-label="Training Tracks">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={trainingTrack === 'cold'}
                      class={`track-toggle-btn ${trainingTrack === 'cold' ? 'active' : ''}`}
                      onClick={() => setTrainingTrack('cold')}
                    >
                      ❄ Cold-Side: AC ({coldDoneCount}/{ONBOARDING_TICKETS.length})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={trainingTrack === 'hot'}
                      class={`track-toggle-btn hot ${trainingTrack === 'hot' ? 'active' : ''}`}
                      onClick={() => setTrainingTrack('hot')}
                    >
                      🔥 Hot-Side: Fryer ({hotDoneCount}/{FRYER_ONBOARDING_TICKETS.length})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={trainingTrack === 'walkin'}
                      class={`track-toggle-btn ${trainingTrack === 'walkin' ? 'active' : ''}`}
                      onClick={() => setTrainingTrack('walkin')}
                    >
                      🧊 Walk-In ({walkinDoneCount}/{WALKIN_ONBOARDING_TICKETS.length})
                    </button>
                  </div>
                </div>

                {trainingTrack === 'walkin' ? (
                  <>
                    <h4 style={{ fontSize: '11.5px', color: '#7dd3fc', marginBottom: '6px' }}>
                      Commercial Walk-In Cooler — Guided Onboarding (WIC-01–WIC-03)
                    </h4>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {WALKIN_ONBOARDING_TICKETS.map((tk) => {
                        const done = profile.completedTicketIds.includes(tk.ticketId);
                        return (
                          <div class="track-ticket-row" key={tk.ticketId}>
                            <div style={{ flex: 1, minWidth: '180px' }}>
                              <div class="track-ticket-title">
                                {done ? '✅ ' : '🧊 '}
                                <span class="ticket-id-badge cold">{tk.ticketId}</span>
                                {' '}{tk.title}
                              </div>
                              <div class="track-ticket-desc">{tk.customerComplaint}</div>
                            </div>
                            <button
                              class="primary"
                              onClick={() => {
                                onLoadTicket(tk, 'career');
                                onClose();
                              }}
                            >
                              {done ? 'Replay' : 'Start'} (${tk.basePayoutUsd})
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </>
                ) : trainingTrack === 'cold' ? (
                  <>
                    <h4 style={{ fontSize: '11.5px', color: '#93c5fd', marginBottom: '6px' }}>
                      Carrier 24SCA536 Split AC — Guided Onboarding (OB-01–OB-04)
                    </h4>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {ONBOARDING_TICKETS.map((tk) => {
                        const done = profile.completedTicketIds.includes(tk.ticketId);
                        return (
                          <div class="track-ticket-row" key={tk.ticketId}>
                            <div style={{ flex: 1, minWidth: '180px' }}>
                              <div class="track-ticket-title">
                                {done ? '✅ ' : '○ '}
                                <span class="ticket-id-badge cold">{tk.ticketId}</span>
                                {' '}{tk.title}
                              </div>
                              <div class="track-ticket-desc">{tk.customerComplaint}</div>
                            </div>
                            <button
                              class="primary"
                              onClick={() => {
                                onLoadTicket(tk, 'career');
                                onClose();
                              }}
                            >
                              {done ? 'Replay' : 'Start'} (${tk.basePayoutUsd})
                            </button>
                          </div>
                        );
                      })}
                    </div>

                    <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px solid #334155' }}>
                      <h4 style={{ fontSize: '11.5px', color: '#6ee7b7', marginBottom: '4px' }}>Safe Mistake Labs ($0 Penalty)</h4>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {MISTAKE_LAB_TICKETS.map((lab) => {
                          const done = profile.completedTicketIds.includes(lab.ticketId);
                          return (
                            <div key={lab.ticketId} class="track-ticket-row lab">
                              <div style={{ flex: 1, minWidth: '180px' }}>
                                <div class="track-ticket-title">
                                  {done ? '✅ ' : '🧪 '}
                                  <span class="ticket-id-badge lab">{lab.ticketId}</span>
                                  {' '}{lab.title}
                                </div>
                                <div class="track-ticket-desc">{lab.customerComplaint}</div>
                              </div>
                              <button
                                class="success"
                                style={{ fontSize: '10.5px', padding: '4px 9px' }}
                                onClick={() => {
                                  onLoadTicket(lab, 'career');
                                  onClose();
                                }}
                              >
                                Launch Lab ($0 Risk)
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <h4 style={{ fontSize: '11.5px', color: '#fdba74', marginBottom: '6px' }}>
                      Pitco SG14 Commercial Gas Fryer — Guided Onboarding (FRY-01–FRY-03)
                    </h4>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {FRYER_ONBOARDING_TICKETS.map((tk) => {
                        const done = profile.completedTicketIds.includes(tk.ticketId);
                        return (
                          <div class="track-ticket-row hot" key={tk.ticketId}>
                            <div style={{ flex: 1, minWidth: '180px' }}>
                              <div class="track-ticket-title">
                                {done ? '✅ ' : '🔥 '}
                                <span class="ticket-id-badge hot">{tk.ticketId}</span>
                                {' '}{tk.title}
                              </div>
                              <div class="track-ticket-desc">{tk.customerComplaint}</div>
                            </div>
                            <button
                              class="primary"
                              onClick={() => {
                                onLoadTicket(tk, 'career');
                                onClose();
                              }}
                            >
                              {done ? 'Replay' : 'Start'} (${tk.basePayoutUsd})
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>

              <div class="card">
                <div class="row-between" style={{ flexWrap: 'wrap' }}>
                  <div>
                    <h4 style={{ margin: 0 }}>Random Career Dispatch Ticket</h4>
                    <div style={{ fontSize: '11px', color: '#94a3b8' }}>Generates a realistic single- or multi-fault call.</div>
                  </div>
                  <button
                    class="success"
                    onClick={() => {
                      onLoadTicket(generateSeededTicket(SPLIT_AC_FAULTS, Date.now() & 0xfffffff, { maxFaults: 2 }), 'career');
                      onClose();
                    }}
                  >
                    Dispatch Call
                  </button>
                </div>
              </div>

              {profile.pendingCallbacks.length > 0 && (
                <div class="card" style={{ borderColor: '#ef4444' }}>
                  <h4>Pending Delayed Callbacks ({profile.pendingCallbacks.length})</h4>
                  {profile.pendingCallbacks.map((cb) => (
                    <div key={cb.id} style={{ fontSize: '11px', color: '#fca5a5', marginBottom: '4px' }}>
                      Day {cb.dueInGameDay}: {cb.reason} (~${cb.penaltyEstimateUsd})
                    </div>
                  ))}
                </div>
              )}

              <div class="card" style={{ borderColor: '#f97316' }}>
                <div class="row-between" style={{ flexWrap: 'wrap', marginBottom: '6px' }}>
                  <div>
                    <h4 style={{ margin: 0 }}>🔥 Commercial Kitchen — Pitco SG14 Gas Fryer</h4>
                    <div style={{ fontSize: '11px', color: '#94a3b8' }}>Standing-pilot 750 mV DC gas fryer inside our modular commercial kitchen!</div>
                  </div>
                  <button
                    class="primary"
                    onClick={() => {
                      onLoadTicket(generateSeededPitcoTicket(PITCO_SG14_FAULTS, Date.now() & 0xfffffff), 'career');
                      onClose();
                    }}
                  >
                    Random Pitco Call
                  </button>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {PITCO_DISPATCH_TICKETS.map((tk) => (
                    <div key={tk.ticketId} class="row-between" style={{ gap: '8px', flexWrap: 'wrap', padding: '6px 8px', background: 'rgba(15,23,42,0.75)', borderRadius: '6px', border: '1px solid #334155' }}>
                      <div style={{ flex: 1, minWidth: '180px' }}>
                        <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#fed7aa' }}>
                          <span class="ticket-id-badge hot">{tk.ticketId}</span>
                          {' '}{tk.title}
                        </div>
                        <div style={{ fontSize: '10.5px', color: '#94a3b8' }}>{tk.customerComplaint}</div>
                      </div>
                      <button
                        class="success"
                        style={{ fontSize: '10.5px', padding: '4px 9px' }}
                        onClick={() => {
                          onLoadTicket(tk, 'career');
                          onClose();
                        }}
                      >
                        Accept Call (${tk.basePayoutUsd})
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div class="card">
                <div class="row-between" style={{ flexWrap: 'wrap', gap: '6px' }}>
                  <div>
                    <h4 style={{ margin: 0 }}>Free-Play Sandbox Fault Injector</h4>
                    <div style={{ fontSize: '11px', color: '#94a3b8' }}>Switch between Carrier 24SCA536 Split AC &amp; Pitco SG14 Gas Fryer anytime.</div>
                  </div>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    <button
                      class={!isPitco && snapshot.mode === 'sandbox' ? 'active' : ''}
                      onClick={() => {
                        onLoadTicket(
                          {
                            ticketId: 'SANDBOX',
                            title: 'Free-Play Diagnostic Sandbox',
                            careerTier: 1,
                            customerName: 'Training Bench',
                            siteType: 'residential_pad',
                            ambientTempF: t.ambientTempF,
                            elevationFt: t.elevationFt,
                            applianceId: 'carrier_24sca536_3ton',
                            activeFaultIds: isPitco ? [] : snapshot.activeFaultIds,
                            customerComplaint: 'Toggle any realistic electrical or refrigerant fault below and test on the 3D unit.',
                            basePayoutUsd: 0,
                            epaLeakLogRequired: false
                          },
                          'sandbox',
                          snapshot.refrigerant === 'NONE' ? 'R-454B' : snapshot.refrigerant
                        );
                      }}
                    >
                      Carrier Split AC
                    </button>
                    <button
                      class={isPitco && snapshot.mode === 'sandbox' ? 'active' : ''}
                      onClick={() => {
                        onLoadTicket(PITCO_SANDBOX_TICKET, 'sandbox');
                      }}
                    >
                      Pitco SG14 Fryer
                    </button>
                    <button
                      class={isWalkin && snapshot.mode === 'sandbox' ? 'active' : ''}
                      onClick={() => {
                        onLoadTicket(WALKIN_SANDBOX_TICKET, 'sandbox');
                      }}
                    >
                      Walk-In Cooler
                    </button>
                  </div>
                </div>
                {!isPitco && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', marginTop: '8px', fontSize: '11px' }}>
                    {isWalkin && (
                      <>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
                          <span style={{ color: '#94a3b8' }}>Condenser:</span>
                          {(['seed_auto', 'rooftop', 'top_mount'] as const).map((pl) => (
                            <button
                              key={pl}
                              data-testid={`sandbox-placement-${pl}`}
                              class={(snapshot.environment?.condenserPlacement ?? 'seed_auto') === pl ? 'active' : ''}
                              onClick={() => onSend({ type: 'SET_SANDBOX_ENVIRONMENT', patch: { condenserPlacement: pl } })}
                            >
                              {pl === 'seed_auto' ? 'Seed Auto' : pl === 'rooftop' ? 'Rooftop' : 'Top-Mount'}
                            </button>
                          ))}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
                          <span style={{ color: '#94a3b8' }}>Ladder:</span>
                          {(['seed_auto', 'fixed_roof_ladder', 'van_extension_ladder'] as const).map((lt) => (
                            <button
                              key={lt}
                              data-testid={`sandbox-ladder-${lt}`}
                              class={(snapshot.environment?.ladderType ?? 'seed_auto') === lt ? 'active' : ''}
                              onClick={() => onSend({ type: 'SET_SANDBOX_ENVIRONMENT', patch: { ladderType: lt } })}
                            >
                              {lt === 'seed_auto' ? 'Seed Auto' : lt === 'fixed_roof_ladder' ? 'Fixed Ladder' : 'Van Ext Ladder'}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                    <label>
                      Elevation: <b>{t.elevationFt} ft</b>
                      <input
                        type="range"
                        min={0}
                        max={6000}
                        step={500}
                        value={t.elevationFt}
                        onInput={(ev) => onSend({ type: 'SET_ELEVATION', elevationFt: Number((ev.target as HTMLInputElement).value) })}
                        style={{ marginLeft: '6px' }}
                      />
                    </label>
                    <div>
                      {isWalkin ? (
                        <>
                          <button class={snapshot.refrigerant === 'R-404A' ? 'active' : ''} onClick={() => onSend({ type: 'SET_REFRIGERANT', refrigerant: 'R-404A' })}>R-404A</button>
                          {' '}
                          <button class={snapshot.refrigerant === 'R-448A' ? 'active' : ''} onClick={() => onSend({ type: 'SET_REFRIGERANT', refrigerant: 'R-448A' })}>R-448A</button>
                          {' '}
                          <button class={snapshot.refrigerant === 'R-449A' ? 'active' : ''} onClick={() => onSend({ type: 'SET_REFRIGERANT', refrigerant: 'R-449A' })}>R-449A</button>
                          {' '}
                          <button class={snapshot.refrigerant === 'R-134a' ? 'active' : ''} onClick={() => onSend({ type: 'SET_REFRIGERANT', refrigerant: 'R-134a' })}>R-134a</button>
                        </>
                      ) : (
                        <>
                          <button class={snapshot.refrigerant === 'R-454B' ? 'active' : ''} onClick={() => onSend({ type: 'SET_REFRIGERANT', refrigerant: 'R-454B' })}>R-454B (A2L)</button>
                          {' '}
                          <button class={snapshot.refrigerant === 'R-410A' ? 'active' : ''} onClick={() => onSend({ type: 'SET_REFRIGERANT', refrigerant: 'R-410A' })}>R-410A (A1)</button>
                        </>
                      )}
                    </div>
                  </div>
                )}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: '8px', marginTop: '10px' }}>
                  {(isWalkin ? WALKIN_COOLER_FAULTS : isPitco ? PITCO_SG14_FAULTS : SPLIT_AC_FAULTS).map((fItem) => {
                    const active = snapshot.activeFaultIds.includes(fItem.id);
                    return (
                      <div class="card" key={fItem.id} style={{ borderColor: active ? '#ef4444' : '#334155' }}>
                        <div class="row-between">
                          <span class={`chip ${fItem.category === 'electrical' || fItem.category === 'combustion' ? 'amber' : 'green'}`}>{fItem.category}</span>
                          <button
                            class={active ? 'danger' : 'primary'}
                            style={{ fontSize: '10px', padding: '3px 7px' }}
                            onClick={() => onSend({ type: 'TOGGLE_FAULT', faultId: fItem.id, enabled: !active })}
                          >
                            {active ? 'ON (Clear)' : 'Inject'}
                          </button>
                        </div>
                        <h4 style={{ marginTop: '5px' }}>{fItem.title}</h4>
                        <div style={{ fontSize: '10px', color: '#94a3b8' }}>{fItem.symptoms[0]}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {tab === 'map' && (
            <PropertyMapPanel
              lot={lot}
              playerPose={playerPose}
              gateOpen={gateOpen}
              doorUnlocked={doorUnlocked}
              bins={bins}
              embedded
            />
          )}

          {tab === 'territory' && (
            <UsTerritoryMap
              mode="relocate"
              profile={profile}
              embedded
              onSelectCity={(cityId) => {
                onRelocateCity(cityId);
              }}
            />
          )}

          {tab === 'shop' && (
            <>
              <div class="card shop-wallet-strip">
                <div class="row-between" style={{ flexWrap: 'wrap', gap: '8px' }}>
                  <div class="shop-wallet-stats">
                    <span>Cash: <b style={{ color: '#6ee7b7' }}>${profile.cashUsd.toLocaleString()}</b></span>
                    <span>Rank: <b style={{ color: '#fde68a' }}>{profile.rank}</b></span>
                    <span>Trust: <b>{profile.trustScore}/100</b></span>
                  </div>
                  <button onClick={onExportCareer}>Export Save JSON</button>
                </div>
                <div class="xp-bar-wrap" style={{ marginTop: '8px' }}>
                  <div class="xp-bar-meta">
                    <span>
                      {rankProgress.isMaxRank
                        ? `${rankProgress.currentRank} (Max Rank)`
                        : `${rankProgress.currentRank} → ${rankProgress.nextRank}`}
                    </span>
                    <span>
                      {rankProgress.isMaxRank
                        ? `${profile.xp.toLocaleString()} XP`
                        : `${profile.xp.toLocaleString()} / ${rankProgress.nextMinXp!.toLocaleString()} XP`}
                    </span>
                  </div>
                  <div class="xp-bar-track">
                    <div
                      class="xp-bar-fill"
                      style={{ width: `${Math.max(3, rankProgress.progressPct)}%` }}
                    />
                  </div>
                </div>
              </div>

              <div class="shop-subtabs" role="tablist" aria-label="Tool Shop and Quiz">
                <button
                  type="button"
                  role="tab"
                  aria-selected={shopSubTab === 'studio'}
                  data-testid="shop-subtab-studio"
                  class={`dispatch-subtab ${shopSubTab === 'studio' ? 'active' : ''}`}
                  onClick={() => setShopSubTab('studio')}
                >
                  3D Inspect Room Shop
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={shopSubTab === 'quiz'}
                  data-testid="shop-subtab-quiz"
                  class={`dispatch-subtab ${shopSubTab === 'quiz' ? 'active' : ''}`}
                  onClick={() => setShopSubTab('quiz')}
                >
                  EPA 608 / A2L Quiz ({QUIZ_BANK.length})
                </button>
              </div>

              {shopSubTab === 'studio' && (
                <ToolShopPanel
                  profile={profile}
                  onBuyTool={onPurchaseTool}
                  onEquipTool={onEquipTool}
                  onAudioCue={onShopAudioCue}
                />
              )}

              {shopSubTab === 'quiz' && q && (
                <div class="card quiz-hero-card">
                  <div class="row-between">
                    <span class="chip amber">{q.track.toUpperCase()}</span>
                    <span style={{ fontSize: '11px', color: '#94a3b8' }}>EPA 608 / A2L Drill ({selectedQuizIdx + 1}/{QUIZ_BANK.length})</span>
                  </div>
                  <p class="quiz-question-text" style={{ margin: '10px 0' }}>{q.question}</p>
                  <div class="quiz-choices">
                    {q.choices.map((ch, idx) => {
                      const answered = selectedQuizChoice !== null;
                      let cls = 'quiz-choice-btn';
                      if (answered) {
                        if (idx === q.correctIndex) cls += ' quiz-choice-correct';
                        else if (idx === selectedQuizChoice) cls += ' quiz-choice-wrong';
                        else cls += ' quiz-choice-dim';
                      }
                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={answered}
                          class={cls}
                          onClick={() => {
                            const ok = idx === q.correctIndex;
                            setSelectedQuizChoice(idx);
                            onAnswerQuiz(q.id, ok);
                            onQuizAudioCue?.(ok ? 'quiz_correct' : 'quiz_wrong');
                            setQuizFeedback(`${ok ? '✓ Correct! ' : '✗ Incorrect. '}${q.explanation}`);
                          }}
                        >
                          <span class="quiz-choice-letter">{String.fromCharCode(65 + idx)}</span>
                          <span class="quiz-choice-text">{ch}</span>
                          {answered && idx === q.correctIndex && <span class="quiz-choice-mark">✓</span>}
                          {answered && idx === selectedQuizChoice && idx !== q.correctIndex && <span class="quiz-choice-mark">✗</span>}
                        </button>
                      );
                    })}
                  </div>
                  {quizFeedback && (
                    <div class={`quiz-explain-card ${selectedQuizChoice === q.correctIndex ? 'ok' : 'err'}`}>
                      <div class="quiz-explain-head">
                        <b>{selectedQuizChoice === q.correctIndex ? '✓ Verified' : '✗ Review Required'}</b>
                        <span class="quiz-citation-badge">{q.authoritativeCitation}</span>
                      </div>
                      <p>{quizFeedback}</p>
                    </div>
                  )}
                  <div class="row-between" style={{ marginTop: '10px' }}>
                    <button
                      onClick={() => {
                        setSelectedQuizIdx((selectedQuizIdx - 1 + QUIZ_BANK.length) % QUIZ_BANK.length);
                        setSelectedQuizChoice(null);
                        setQuizFeedback(null);
                      }}
                    >
                      ← Prev
                    </button>
                    <button
                      class="primary"
                      onClick={() => {
                        setSelectedQuizIdx((selectedQuizIdx + 1) % QUIZ_BANK.length);
                        setSelectedQuizChoice(null);
                        setQuizFeedback(null);
                      }}
                    >
                      Next →
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
