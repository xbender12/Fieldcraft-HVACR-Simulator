import { useEffect, useRef, useState } from 'preact/hooks';
import { CameraPresetKey, getApplianceKind, SimSnapshot } from '@hvac/schema';
import { getTermsForStep, TRADE_GLOSSARY } from './glossary.js';
import { getActiveObjective, getGeneralWrongRangeWarning, hasAnyToolDeployed, translateLiveReading } from './tutorialGuidance.js';
import type { HighlightTargetSpec } from '../render/sceneManager.js';
import type { CarrierSwapPartKey } from '../render/appliances/carrierPartSwapController.js';

interface Props {
  snapshot: SimSnapshot;
  resetSeq?: number;
  guidedHints: boolean;
  fadingScaffolds: boolean;
  schematicOpen?: boolean;
  tapProbeTarget: 'red' | 'black';
  selectedSwapPart?: CarrierSwapPartKey | null;
  onMinimizedChange?: (minimized: boolean) => void;
  onToggleGuidedHints: () => void;
  onHighlightChange: (spec: HighlightTargetSpec) => void;
  onOpenTablet: () => void;
  onFocusCam: (preset: CameraPresetKey) => void;
}

interface HypothesisCheck {
  id: string;
  triggerAfterStep: string;
  question: string;
  choices: Array<{ label: string; correct: boolean; feedback: string }>;
}

const HYPOTHESIS_CHECKS: Record<string, HypothesisCheck> = {
  'OB-02': {
    id: 'hyp_ob02',
    triggerAfterStep: 'probed_coil',
    question: 'You have 240V at L1/L2 and 0V at the CC1 coil — which half of the system has the fault?',
    choices: [
      {
        label: '24V Class 2 Control Circuit',
        correct: true,
        feedback: 'Exactly right! Split-the-system worked: 240V supply is healthy, so the fault is upstream in the 24V string (3A fuse, Y, HPS, or LPS).'
      },
      {
        label: '240V Compressor / Line Power Side',
        correct: false,
        feedback: 'Line power is already reading 240V at L1/L2, so that half is fine. Focus on why 24V isn’t reaching the contactor coil.'
      },
      {
        label: 'Low Refrigerant Charge',
        correct: false,
        feedback: 'Only a tripped LPS would open the 24V loop, and here you haven’t checked pressure yet — check the 3A control fuse first!'
      }
    ]
  },
  'OB-03': {
    id: 'hyp_ob03',
    triggerAfterStep: 'probed_l1_t1',
    question: 'You read ~23–25 VAC across CLOSED contactor contacts L1 ↔ T1 — what does that prove?',
    choices: [
      {
        label: 'Badly pitted / high-resistance contacts',
        correct: true,
        feedback: 'Spot on! A healthy closed contact drops < 0.5 VAC. Reading 20+ VAC proves carbon pitting is starving the compressor.'
      },
      {
        label: 'Normal 24V control voltage',
        correct: false,
        feedback: 'L1 ↔ T1 is the 240V line-to-load switch path, NOT the 24V coil. Closed contacts should read near 0 VAC!'
      },
      {
        label: '60A disconnect is pulled out',
        correct: false,
        feedback: 'If the disconnect were off, L1 ↔ T1 would read 0 VAC with zero compressor current.'
      }
    ]
  },
  'OB-04': {
    id: 'hyp_ob04',
    triggerAfterStep: 'manifold_connected',
    question: 'Gauges show low suction pressure + high superheat (> 20°F) — what is your first suspicion?',
    choices: [
      {
        label: 'Undercharged system / refrigerant leak',
        correct: true,
        feedback: 'Nailed it! High superheat with low suction means the evaporator coil is starved of refrigerant — soap-test the valves to find the leak.'
      },
      {
        label: 'Overcharged system',
        correct: false,
        feedback: 'Overcharging causes HIGH head pressure and HIGH subcooling (usually low superheat), not low suction + high superheat.'
      },
      {
        label: 'Blown 3A control fuse',
        correct: false,
        feedback: 'With a blown 3A fuse the compressor wouldn’t run at all, so pressures would stay equalized near static ambient pressure.'
      }
    ]
  },
  'FRY-02': {
    id: 'hyp_fry02',
    triggerAfterStep: 'fry_probed_series_drop',
    question: 'The pilot is crisp blue and healthy, yet you measured > 100 mV drop across a CLOSED safety switch — what is starving the main gas valve?',
    choices: [
      {
        label: 'Corroded / high-resistance spade terminals',
        correct: true,
        feedback: 'Exactly right! Clean closed contacts drop < 25 mV. Losing 100+ mV across a closed switch steals voltage from the 2.0 Ω main coil and starves ignition.'
      },
      {
        label: 'Dead thermopile (needs replacement)',
        correct: false,
        feedback: 'A dead thermopile lowers total generated voltage — it cannot create a large mV drop across a single closed switch!'
      },
      {
        label: 'Too much natural gas manifold pressure',
        correct: false,
        feedback: 'Manifold pressure (4.0" W.C. NG) only matters after the main gas valve solenoid actually pulls open.'
      }
    ]
  },
  'FRY-03': {
    id: 'hyp_fry03',
    triggerAfterStep: 'fry_probed_loaded_mv',
    question: 'The oil overheated past 450°F (tripping Hi-Limit) AND loaded millivolts collapsed below 200 mV — what must you do before relighting?',
    choices: [
      {
        label: 'Shut gas off, replace failed tstat + weak thermopile, cool < 405°F, then reset',
        correct: true,
        feedback: 'Spot on! Never blindly reset a tripped hi-limit. Fixing the welded thermostat prevents a grease fire, and replacing the weak thermopile stops load collapse callbacks.'
      },
      {
        label: 'Pry the red hi-limit button in right away to save lunch rush',
        correct: false,
        feedback: 'Bypassing or blindly resetting a safety limit leaves a welded thermostat firing continuously — a severe commercial kitchen fire hazard!'
      },
      {
        label: 'Only adjust the pilot flame higher with a screwdriver',
        correct: false,
        feedback: 'Turning up the pilot cannot repair a welded thermostat or a degraded thermopile junction.'
      }
    ]
  }
};

/**
 * Fading Scaffold Levels across onboarding:
 * 3 (Full):     OB-01 & LAB-01..04 -> Auto 3D beacon + micro-steps + translator + glossary + Show Me
 * 2 (Assisted): OB-02              -> Micro-steps + translator + glossary (beacon only for 8s on Show Me)
 * 1 (Light):    OB-03              -> Translator + glossary only (no auto-beacon, no micro-steps)
 * 0 (Solo Prep): OB-04             -> Step objective + Why + optional Show Me only
 */
type ScaffoldLevel = 0 | 1 | 2 | 3;

function getScaffoldLevel(snap: SimSnapshot): ScaffoldLevel {
  if (snap.ticket.isMistakeLab) return 3;
  switch (snap.ticket.ticketId) {
    case 'OB-01':
    case 'FRY-01':
      return 3;
    case 'OB-02':
    case 'FRY-02':
      return 2;
    case 'OB-03':
    case 'FRY-03':
      return 1;
    case 'OB-04':
      return 0;
    default:
      return 3;
  }
}

const SCAFFOLD_LABEL: Record<ScaffoldLevel, string> = {
  3: 'Full',
  2: 'Assisted',
  1: 'Light',
  0: 'Solo Prep'
};

function getCameraPresetForStep(checkKey: string, snap: SimSnapshot): CameraPresetKey {
  const isPitco = getApplianceKind(snap.applianceId) === 'pitco_sg14';
  switch (checkKey) {
    case 'bag_placed':
    case 'driver_equipped':
      return 'bag';
    case 'elec_panel_removed':
    case 'panel_reinstalled':
    case 'fuse_replaced':
    case 'cap_swapped':
    case 'contactor_swapped':
      return 'electrical';
    case 'schematic_opened':
    case 'wiring_photo_snapped':
      return isPitco ? 'control_bay' : 'electrical';
    case 'disc_off_loto':
    case 'lab_disc_off':
      return 'disconnect';
    case 'live_dead_live':
    case 'verify_dead_0v':
    case 'probed_coil':
    case 'probed_l1_t1':
    case 'cap_discharged':
    case 'tested_cap':
    case 'lab_fuse_popped':
    case 'lab_fuse_replaced':
    case 'lab_clamp_bundle':
    case 'lab_clamp_single':
    case 'lab_ghost_10m':
    case 'lab_ghost_loz':
    case 'lab_cap_skewed':
    case 'lab_cap_isolated':
      return 'meter';
    case 'manifold_connected':
    case 'recovered_zero':
    case 'core_replaced':
      return 'gauges';
    case 'faults_cleared':
      return snap.activeFaultIds.includes('ac_leaking_schrader') ? 'valves' : 'electrical';
    case 'soap_applied':
      return 'valves';
    case 'fry_door_opened':
    case 'fry_probed_series_drop':
    case 'fry_fault_repaired':
    case 'fry_returned_to_service':
      return 'control_bay';
    case 'fry_probed_oc_mv':
    case 'fry_probed_loaded_mv':
    case 'fry_gas_off':
      return 'gas_valve';
    default:
      return 'exterior';
  }
}

/**
 * Guided Tutorial Coach v3:
 * - Fading Scaffolds across onboarding (Full → Assisted → Light → Solo Prep)
 * - Split-the-System Diagnostic Hypothesis Checks (OB-02, OB-03, OB-04)
 * - Zero-Penalty Safe Mistake Lab support (LAB-01..LAB-04)
 * - Pulsing 3D target beacon, live micro-steps, one-click Show Me, persistent Reading/Step Explanations & Glossary
 */
export function TutorialCoach({
  snapshot,
  resetSeq = 0,
  guidedHints,
  fadingScaffolds,
  schematicOpen = false,
  tapProbeTarget,
  selectedSwapPart = null,
  onMinimizedChange,
  onToggleGuidedHints,
  onHighlightChange,
  onOpenTablet,
  onFocusCam
}: Props) {
  const steps = snapshot.ticket.onboardingSteps;
  const [minimized, setMinimized] = useState(false);
  const [openTerm, setOpenTerm] = useState<string | null>(null);
  const [tempBeaconOn, setTempBeaconOn] = useState(false);
  const [answeredHypIds, setAnsweredHypIds] = useState<string[]>([]);
  const [hypFeedback, setHypFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [pinnedExplain, setPinnedExplain] = useState<{ title: string; text: string } | null>(null);
  const [whyWorkedExpanded, setWhyWorkedExpanded] = useState(false);
  const lastLiveMsgRef = useRef<string | null>(null);
  const prevDoneKeysRef = useRef<Set<string>>(new Set());
  const prevCheckKeyRef = useRef<string | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const tempBeaconTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setMinimized(false);
    setOpenTerm(null);
    setTempBeaconOn(false);
    setAnsweredHypIds([]);
    setHypFeedback(null);
    setPinnedExplain(null);
    setWhyWorkedExpanded(false);
    lastLiveMsgRef.current = null;
    prevDoneKeysRef.current = new Set(snapshot.completedOnboardingSteps);
    prevCheckKeyRef.current = null;
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
    if (tempBeaconTimerRef.current) {
      window.clearTimeout(tempBeaconTimerRef.current);
      tempBeaconTimerRef.current = null;
    }
  }, [snapshot.ticket.ticketId, resetSeq]);

  useEffect(() => {
    return () => {
      if (tempBeaconTimerRef.current) window.clearTimeout(tempBeaconTimerRef.current);
    };
  }, []);

  useEffect(() => {
    onMinimizedChange?.(minimized);
  }, [minimized, onMinimizedChange]);

  const isOnboarding = !!(snapshot.ticket.isOnboarding && steps && steps.length > 0);
  const isLab = !!snapshot.ticket.isMistakeLab;
  // Default fadingScaffolds=false keeps direct 3D part glow, micro-labels & micro-steps ON across all OB-01..04 & LAB-01..04.
  const scaffoldLevel: ScaffoldLevel = fadingScaffolds ? getScaffoldLevel(snapshot) : 3;
  const doneSet = new Set(snapshot.completedOnboardingSteps);
  const activeIdx = isOnboarding ? steps!.findIndex((s) => !doneSet.has(s.checkKey)) : -1;
  const allDone = isOnboarding && activeIdx === -1;
  const current = isOnboarding && !allDone ? steps![activeIdx] : null;

  // Check if a Split-the-System Hypothesis Check is pending right now
  const hyp = HYPOTHESIS_CHECKS[snapshot.ticket.ticketId];
  const showHypothesis =
    guidedHints &&
    !!hyp &&
    doneSet.has(hyp.triggerAfterStep) &&
    !answeredHypIds.includes(hyp.id) &&
    !allDone;

  // Shared dynamic per-substep objective (LOTO door -> handle -> hasp, exact probe pins, wrong meter mode)
  const activeObj = getActiveObjective(snapshot, tapProbeTarget, selectedSwapPart);
  const wrongRangeWarning = guidedHints
    ? activeObj?.wrongModeWarning ?? getGeneralWrongRangeWarning(snapshot)
    : null;

  // Keep 3D macro beacon / direct micro-part glow synchronized with fading scaffold level & individual micro-step
  const highlightIdsKey = activeObj?.highlightTargetIds.join(',') ?? '';
  useEffect(() => {
    const allowHighlight = guidedHints && !minimized && !!activeObj && (scaffoldLevel === 3 || tempBeaconOn);
    if (!allowHighlight || !activeObj?.highlightTargetId || activeObj.highlightKind === 'none') {
      onHighlightChange({
        kind: 'none',
        targetId: null,
        targetIds: [],
        label: null,
        style: 'default',
        camPreset: null
      });
      return;
    }
    onHighlightChange({
      kind: activeObj.highlightKind,
      targetId: activeObj.highlightTargetId,
      targetIds: activeObj.highlightTargetIds,
      label: activeObj.microLabel,
      style: activeObj.beaconStyle,
      camPreset: activeObj.targetCamPreset
    });
  }, [
    guidedHints,
    minimized,
    scaffoldLevel,
    tempBeaconOn,
    activeObj?.checkKey,
    activeObj?.highlightKind,
    activeObj?.highlightTargetId,
    highlightIdsKey,
    activeObj?.microLabel,
    activeObj?.beaconStyle,
    activeObj?.targetCamPreset,
    resetSeq
  ]);

  const doneCount = isOnboarding && steps ? steps.filter((s) => doneSet.has(s.checkKey)).length : 0;
  const progressPct = isOnboarding && steps ? Math.round((doneCount / steps.length) * 100) : 0;
  const microSteps = isOnboarding && activeObj && guidedHints && scaffoldLevel >= 2 ? activeObj.microSteps : [];
  const translatorMsg = isOnboarding && guidedHints && scaffoldLevel >= 1 ? translateLiveReading(snapshot) : null;
  const isPitco = getApplianceKind(snapshot.applianceId) === 'pitco_sg14';
  const terms = isOnboarding && current && guidedHints && scaffoldLevel >= 1 ? getTermsForStep(current.checkKey, isPitco) : [];

  // Reset tutorial scroll, clear stale LIVE READING TRANSLATOR & auto-collapse WHY THAT WORKED when step advances
  useEffect(() => {
    const nextKey = current?.checkKey ?? (allDone ? '__ALL_DONE__' : null);
    if (prevCheckKeyRef.current !== null && prevCheckKeyRef.current !== nextKey) {
      if (bodyRef.current) bodyRef.current.scrollTop = 0;
      setPinnedExplain((cur) => (cur?.title === 'LIVE READING TRANSLATOR' ? null : cur));
      setWhyWorkedExpanded(false);
      lastLiveMsgRef.current = null;
    }
    prevCheckKeyRef.current = nextKey;
  }, [current?.checkKey, allDone]);

  // Clear stale HERM-connected warning as soon as HERM wire detaches
  const hermDetachedNow = snapshot.electrical.wires.W_HERM_COMPS?.status === 'detached';
  useEffect(() => {
    if (!hermDetachedNow) return;
    setPinnedExplain((cur) =>
      cur && cur.title === 'LIVE READING TRANSLATOR' && /HERM wire is still connected/i.test(cur.text)
        ? null
        : cur
    );
  }, [hermDetachedNow]);

  // Pin every new live reading explanation so it never vanishes when probes clear on the same step
  useEffect(() => {
    if (!isOnboarding || !guidedHints || scaffoldLevel < 1) return;
    if (translatorMsg && translatorMsg !== lastLiveMsgRef.current) {
      lastLiveMsgRef.current = translatorMsg;
      setPinnedExplain({ title: 'LIVE READING TRANSLATOR', text: translatorMsg });
    }
  }, [isOnboarding, translatorMsg, guidedHints, scaffoldLevel]);

  // Also pin the completed step's "why" reason when a step transitions from todo -> done
  useEffect(() => {
    const prev = prevDoneKeysRef.current;
    const next = new Set(snapshot.completedOnboardingSteps);
    if (isOnboarding && steps && guidedHints && scaffoldLevel >= 1) {
      let newlyDoneWhy: { title: string; text: string } | null = null;
      for (const st of steps) {
        if (next.has(st.checkKey) && !prev.has(st.checkKey) && st.why) {
          newlyDoneWhy = { title: 'WHY THAT WORKED', text: st.why };
        }
      }
      if (newlyDoneWhy) {
        setPinnedExplain(newlyDoneWhy);
        setWhyWorkedExpanded(false);
      }
    }
    prevDoneKeysRef.current = next;
  }, [isOnboarding, snapshot.completedOnboardingSteps, steps, guidedHints, scaffoldLevel]);

  if (!isOnboarding || !steps) return null;

  const handleShowMe = () => {
    if (!current) return;
    onFocusCam(activeObj?.targetCamPreset ?? getCameraPresetForStep(current.checkKey, snapshot));
    if (guidedHints && scaffoldLevel < 3) {
      setTempBeaconOn(true);
      if (tempBeaconTimerRef.current) window.clearTimeout(tempBeaconTimerRef.current);
      tempBeaconTimerRef.current = window.setTimeout(() => setTempBeaconOn(false), 8000);
    }
  };

  if (minimized) {
    return (
      <button
        class={`tutorial-pill ${allDone ? 'done' : isLab ? 'lab' : ''} ${schematicOpen ? 'schematic-docked' : ''}`.trim()}
        onClick={() => setMinimized(false)}
        title="Show Guided Tutorial Coach"
      >
        {allDone ? '✓ Guide Done' : `${isLab ? 'Lab' : 'Guide'} (${doneCount}/${steps.length})`}
      </button>
    );
  }

  return (
    <aside class={`tutorial-coach ${allDone ? 'done' : isLab ? 'lab' : ''} ${schematicOpen ? 'schematic-docked' : ''}`.trim()} aria-live="polite">
      <div class="tutorial-head">
        <div class="tutorial-head-left">
          <span class={`tutorial-tag ${isLab ? 'lab' : ''}`}>
            {allDone ? (isLab ? 'LAB COMPLETE' : 'TUTORIAL COMPLETE') : isLab ? 'SAFE LAB • $0 RISK' : 'GUIDED TUTORIAL'}
          </span>
          <span class="tutorial-count">
            {allDone ? `${steps.length}/${steps.length}` : `Step ${activeIdx + 1} / ${steps.length}`}
          </span>
          {guidedHints && fadingScaffolds && !isLab && !allDone && (
            <span class={`scaffold-chip lvl-${scaffoldLevel}`} title="Fading scaffold level across onboarding tickets">
              Scaffold: {SCAFFOLD_LABEL[scaffoldLevel]}
            </span>
          )}
        </div>
        <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
          <button
            class={`tutorial-mode-btn ${guidedHints ? 'active' : ''}`}
            onClick={onToggleGuidedHints}
            title="Toggle 3D Beacons, Micro-Steps & Live Reading Hints"
          >
            {guidedHints ? 'Guided ON' : 'Pro OFF'}
          </button>
          <button
            class="tutorial-min-btn"
            onClick={() => setMinimized(true)}
            title="Collapse Guide"
            aria-label="Collapse Guide"
          >
            −
          </button>
        </div>
      </div>

      <div class="tutorial-progress-track">
        <div class="tutorial-progress-fill" style={{ width: `${progressPct}%` }} />
      </div>

      {allDone ? (
        <div class="tutorial-body" ref={bodyRef}>
          <div class="tutorial-what">{isLab ? 'Safe Mistake Lab Complete!' : 'All guided steps complete!'}</div>
          {pinnedExplain && (
            <div class="tutorial-translator" role="status">
              <div class="tutorial-explain-head">
                <span class="tutorial-translator-label">{pinnedExplain.title}</span>
                <button
                  type="button"
                  class="explain-dismiss-btn"
                  onClick={() => setPinnedExplain(null)}
                >
                  Got It
                </button>
              </div>
              <p class="tutorial-why-text">{pinnedExplain.text}</p>
            </div>
          )}
          {!isLab && (hasAnyToolDeployed(snapshot) || snapshot.workspace.bagOpen) ? (
            <div class="tutorial-micro-list">
              <div class={`tutorial-micro-item ${!hasAnyToolDeployed(snapshot) ? 'done' : ''}`}>
                <span>{!hasAnyToolDeployed(snapshot) ? '✓' : '1.'}</span>
                <span>Stow all tools back into your bag — click <b>Stow All [X]</b> on the bottom bar (or click each tool back into the bag)</span>
              </div>
              <div class={`tutorial-micro-item ${!snapshot.workspace.bagOpen ? 'done' : ''}`}>
                <span>{!snapshot.workspace.bagOpen ? '✓' : '2.'}</span>
                <span>Zip up and lift your Tool Bag — click the open bag flap (or press <b>[B]</b>) to pack up</span>
              </div>
              <div class="tutorial-micro-item">
                <span>3.</span>
                <span>Close the work order in Service Tablet <b>[T]</b></span>
              </div>
            </div>
          ) : (
            <p class="tutorial-why-text">
              {isLab
                ? 'Zero fines, zero trust loss! Open your Service Tablet to launch another lab, sign off (+25 practice XP), or return to Career.'
                : 'Great work — every procedure checks out. Open your Service Tablet to sign off the work order and earn your payout + debrief quiz.'}
            </p>
          )}
          <div class="tutorial-actions">
            <button class="success" style={{ fontSize: '11px', padding: '5px 10px' }} onClick={onOpenTablet}>
              Open Tablet → {isLab ? 'Finish Lab [T]' : 'Sign Off [T]'}
            </button>
          </div>
        </div>
      ) : (
        current && (
          <div class="tutorial-body" ref={bodyRef}>
            {showHypothesis && hyp ? (
              <div class="hyp-box">
                <div class="hyp-label">DIAGNOSTIC CHECK — THINK LIKE A TECH</div>
                <div class="hyp-question">{hyp.question}</div>
                <div class="hyp-choices">
                  {hyp.choices.map((ch, idx) => (
                    <button
                      key={idx}
                      class={`hyp-btn ${hypFeedback?.ok && ch.correct ? 'correct' : ''}`.trim()}
                      disabled={Boolean(hypFeedback?.ok)}
                      onClick={() => {
                        setHypFeedback({ ok: ch.correct, text: ch.feedback });
                      }}
                    >
                      {ch.label}
                    </button>
                  ))}
                </div>
                {hypFeedback && (
                  <div class={`hyp-feedback ${hypFeedback.ok ? 'ok' : 'err'}`}>
                    <div>{hypFeedback.ok ? '✓ ' : '✗ '}{hypFeedback.text}</div>
                    {hypFeedback.ok && (
                      <div class="hyp-feedback-actions">
                        <button
                          type="button"
                          class="success hyp-next-btn"
                          onClick={() => {
                            setAnsweredHypIds((prev) => (prev.includes(hyp.id) ? prev : [...prev, hyp.id]));
                            setHypFeedback(null);
                          }}
                        >
                          Got It / Next →
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <>
                <div class="tutorial-label">WHAT TO DO</div>
                <div class="tutorial-what">{current.instruction}</div>

                {wrongRangeWarning && (
                  <div class="wrong-mode-banner" role="alert">
                    ⚠ {wrongRangeWarning}
                  </div>
                )}

                {(() => {
                  const norm = (s: string) => s.trim().toLowerCase().replace(/[.!]+$/, '');
                  const instrNorm = norm(current.instruction);
                  const callout = activeObj?.substepCallout?.trim();
                  const showCallout =
                    Boolean(callout) &&
                    guidedHints &&
                    scaffoldLevel >= 2 &&
                    norm(callout!) !== instrNorm &&
                    !instrNorm.includes(norm(callout!));
                  const hint = current.actionHint?.trim();
                  const showHint =
                    Boolean(hint) &&
                    (scaffoldLevel >= 2 || isLab) &&
                    norm(hint!) !== instrNorm &&
                    (!showCallout || norm(hint!) !== norm(callout!));
                  return (
                    <>
                      {showCallout && (
                        <div class="tutorial-substep-callout">
                          {callout}
                        </div>
                      )}

                      {microSteps.length > 0 && (
                        <div class="tutorial-micro-list">
                          {microSteps.map((ms, i) => (
                            <div key={i} class={`tutorial-micro-item ${ms.done ? 'done' : ''}`}>
                              <span>{ms.done ? '✓' : '○'}</span>
                              <span>{ms.label}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      {showHint && (
                        <div class="tutorial-hint">{hint}</div>
                      )}
                    </>
                  );
                })()}

                {current.checkKey === 'cap_discharged' && (
                  <div class="tutorial-translator" role="status">
                    <div class="tutorial-explain-head">
                      <span class="tutorial-translator-label">SAFETY FIRST — WHY DISCHARGE THE CAPACITOR</span>
                    </div>
                    <p class="tutorial-why-text">
                      Even after pulling the 60A disconnect and confirming 0 VAC across L1 ↔ L2, a dual-run capacitor still holds a lethal 300–440 VDC charge. Bridge <b>C ↔ HERM</b> and <b>C ↔ FAN</b> with the insulated discharge tool [1] (or press <b>[BLD]</b> on the Meter) before unplugging any wire or touching the can!
                    </p>
                  </div>
                )}

                {pinnedExplain && (
                  pinnedExplain.title === 'WHY THAT WORKED' && !whyWorkedExpanded ? (
                    <div class="tutorial-why-collapsed" role="status">
                      <button
                        type="button"
                        class="why-collapsed-toggle"
                        aria-expanded="false"
                        onClick={() => setWhyWorkedExpanded(true)}
                      >
                        ▸ Why that worked
                      </button>
                      <button
                        type="button"
                        class="explain-dismiss-btn"
                        aria-label="Dismiss why that worked"
                        onClick={() => setPinnedExplain(null)}
                      >
                        ×
                      </button>
                    </div>
                  ) : (
                    <div class="tutorial-translator" role="status">
                      <div class="tutorial-explain-head">
                        <span class="tutorial-translator-label">{pinnedExplain.title}</span>
                        <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
                          {pinnedExplain.title === 'WHY THAT WORKED' && (
                            <button
                              type="button"
                              class="explain-dismiss-btn"
                              onClick={() => setWhyWorkedExpanded(false)}
                            >
                              Hide
                            </button>
                          )}
                          <button
                            type="button"
                            class="explain-dismiss-btn"
                            onClick={() => setPinnedExplain(null)}
                          >
                            Got It
                          </button>
                        </div>
                      </div>
                      <p class="tutorial-why-text">{pinnedExplain.text}</p>
                    </div>
                  )
                )}

                {current.why && (
                  <div class="tutorial-why">
                    <div class="tutorial-why-label">WHY TECHS DO THIS</div>
                    <p class="tutorial-why-text">{current.why}</p>
                  </div>
                )}

                {terms.length > 0 && (
                  <div class="glossary-wrap">
                    <div class="glossary-chips">
                      {terms.map((term) => (
                        <button
                          key={term}
                          class={`glossary-chip ${openTerm === term ? 'active' : ''}`}
                          onClick={() => setOpenTerm((cur) => (cur === term ? null : term))}
                        >
                          ? {term}
                        </button>
                      ))}
                    </div>
                    {openTerm && TRADE_GLOSSARY[openTerm] && (
                      <div class="glossary-def">
                        <b>{openTerm}:</b> {TRADE_GLOSSARY[openTerm]}
                      </div>
                    )}
                  </div>
                )}

                <div class="tutorial-actions">
                  <button
                    class="primary"
                    style={{ fontSize: '10.5px', padding: '3px 9px' }}
                    onClick={handleShowMe}
                  >
                    Show Me
                  </button>
                  {!guidedHints && (
                    <span style={{ fontSize: '9.5px', color: '#94a3b8', alignSelf: 'center' }}>
                      Pro Mode: beacons hidden
                    </span>
                  )}
                </div>
              </>
            )}
          </div>
        )
      )}
    </aside>
  );
}
