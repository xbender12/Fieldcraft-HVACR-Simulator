import { useEffect, useRef, useState } from 'preact/hooks';
import { CameraPresetKey, getApplianceKind, MeterMode, SimSnapshot } from '@hvac/schema';
import { LadderSchematic } from './LadderSchematic.js';
import { PitcoLadderSchematic } from './PitcoLadderSchematic.js';
import { WalkinLadderSchematic } from './WalkinLadderSchematic.js';
import {
  getActiveObjective,
  getGeneralWrongRangeWarning,
  METER_MODE_LABELS,
  SCHEMATIC_METER_MODES,
  shortNodeLabel,
  translateLiveReading
} from './tutorialGuidance.js';

interface Props {
  snapshot: SimSnapshot;
  colorblind: boolean;
  guidedHints: boolean;
  highlightColor: string;
  hasLoZ: boolean;
  hasGuidedCoach?: boolean;
  meterDeployed: boolean;
  onEquipMeter: () => void;
  tapProbeTarget: 'red' | 'black';
  onSetTapProbeTarget: (lead: 'red' | 'black') => void;
  onSetMeterMode: (mode: MeterMode) => void;
  onClearProbes: () => void;
  onMeterAction: (action: 'lead_check' | 'bleed_cap' | 'isolate_herm' | 'replace_fuse') => void;
  onFocusComponent: (preset: CameraPresetKey) => void;
  onProbeNode: (nodeId: string, which?: 'red' | 'black') => void;
  onProbePair: (redNode: string, blackNode: string) => void;
  onClose: () => void;
}

/**
 * Floating pop-up live 2D Ladder Schematic modal with docked interactive Mini-Meter
 * and pinned Active Objective Strip (all strictly scoped inside the modal so the 3D viewport stays clean).
 */
export function SchematicModal({
  snapshot,
  colorblind,
  guidedHints,
  highlightColor,
  hasLoZ,
  hasGuidedCoach = false,
  meterDeployed,
  onEquipMeter,
  tapProbeTarget,
  onSetTapProbeTarget,
  onSetMeterMode,
  onClearProbes,
  onMeterAction,
  onFocusComponent,
  onProbeNode,
  onProbePair,
  onClose
}: Props) {
  const [stripCollapsed, setStripCollapsed] = useState(false);
  const [pinnedExplain, setPinnedExplain] = useState<string | null>(null);
  const lastSeenMsgRef = useRef<string | null>(null);
  const e = snapshot.electrical;
  const m = e.meterReading;
  const obj = getActiveObjective(snapshot, tapProbeTarget);
  const wrongRange = obj?.wrongModeWarning ?? getGeneralWrongRangeWarning(snapshot);
  const recommendedMode = obj?.recommendedMeterMode ?? (wrongRange?.includes('600V~') ? 'VAC_600' : null);
  const isAlertLcd = m.fuseBlown || m.isGhostVoltageWarning;
  const isPitco = getApplianceKind(snapshot.applianceId) === 'pitco_sg14';
  const isWalkin = getApplianceKind(snapshot.applianceId) === 'walkin_cooler';
  const f = snapshot.fryer;
  const isLive = isPitco ? Boolean(f?.pilotLit) : e.disconnectClosed;
  const hermDetached = e.wires.W_HERM_COMPS?.status === 'detached';
  const liveExplain = guidedHints ? translateLiveReading(snapshot) : null;

  useEffect(() => {
    setPinnedExplain(null);
    lastSeenMsgRef.current = null;
  }, [snapshot.ticket.ticketId]);

  useEffect(() => {
    if (liveExplain && liveExplain !== lastSeenMsgRef.current) {
      lastSeenMsgRef.current = liveExplain;
      setPinnedExplain(liveExplain);
    }
  }, [liveExplain]);

  return (
    <div class={`modal-backdrop schematic-backdrop ${hasGuidedCoach ? 'with-coach' : ''}`.trim()} onClick={onClose}>
      <div class="modal-box schematic-modal-box" onClick={(ev) => ev.stopPropagation()}>
        <div class="modal-head">
          <div style={{ minWidth: 0 }}>
            <h3 style={{ fontSize: '14px' }}>
              {isPitco
                ? 'Pitco SG14 Millivolt Ladder — Live Flow Trace'
                : 'OEM Cover Wiring Schematic — Live Flow Trace'}
            </h3>
            <div style={{ fontSize: '11px', color: '#7dd3fc', fontFamily: 'monospace' }}>
              Meter: <b>{m.displayText}</b> ({m.mode}) • R:{shortNodeLabel(m.redNode)} ↔ B:{shortNodeLabel(m.blackNode)}
            </div>
          </div>
          <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexShrink: 0 }}>
            <button onClick={onClose}>Close [Esc]</button>
          </div>
        </div>

        {/* Pinned Active Objective Strip (only shown during guided/lab objectives, warnings, or pinned explanations) */}
        {(obj || wrongRange || pinnedExplain) && (
          <div class="schematic-objective-strip">
            {obj && (
              <div class="sch-obj-top">
                <span class={`sch-obj-badge ${snapshot.ticket.isMistakeLab ? 'lab' : ''}`}>
                  {snapshot.ticket.isMistakeLab ? 'LAB' : 'STEP'} {obj.stepIndex + 1}/{obj.totalSteps}
                </span>
                <span class="sch-obj-text" style={{ flex: 1, minWidth: 0 }}>
                  <b>{obj.substepCallout ?? obj.instruction}</b>
                </span>
                {obj.microSteps.length > 0 && (
                  <button
                    type="button"
                    class="sch-strip-toggle"
                    aria-expanded={!stripCollapsed}
                    title={stripCollapsed ? 'Expand micro-steps' : 'Collapse micro-steps'}
                    onClick={() => setStripCollapsed((v) => !v)}
                  >
                    {stripCollapsed ? '+' : '−'}
                  </button>
                )}
              </div>
            )}
            {obj && !stripCollapsed && obj.microSteps.length > 0 && (
              <div class="sch-micro-chips">
                {obj.microSteps.map((ms, i) => (
                  <span key={i} class={`sch-micro-chip ${ms.done ? 'done' : ''}`}>
                    {ms.done ? '✓' : '○'} {ms.label}
                  </span>
                ))}
              </div>
            )}
            {pinnedExplain && (
              <div class="sch-explain-banner" role="status">
                <div class="sch-explain-content">
                  <span class="tutorial-translator-label">LIVE READING EXPLANATION</span>
                  <span class="sch-explain-text">{pinnedExplain}</span>
                </div>
                <button
                  type="button"
                  class="explain-dismiss-btn"
                  onClick={() => setPinnedExplain(null)}
                >
                  Got It
                </button>
              </div>
            )}
            {wrongRange && (
              <div class="wrong-mode-banner" role="alert">
                ⚠ {wrongRange}
              </div>
            )}
          </div>
        )}

        <div class="modal-body schematic-modal-body">
          <div class="schematic-layout">
            <div class="schematic-ladder-pane">
              {isWalkin ? (
                <WalkinLadderSchematic
                  snapshot={snapshot}
                  colorblind={colorblind}
                  tapProbeTarget={tapProbeTarget}
                  onProbeNode={(nodeId, which) => {
                    onProbeNode(nodeId, which);
                  }}
                  onProbePair={onProbePair}
                />
              ) : isPitco ? (
                <PitcoLadderSchematic
                  snapshot={snapshot}
                  colorblind={colorblind}
                  guidedHints={guidedHints}
                  highlightColor={highlightColor}
                  nextNodeId={obj?.nextNodeId ?? null}
                  nextNodeLead={obj?.nextNodeLead ?? null}
                  targetNodes={obj?.targetNodes ?? null}
                  onFocusComponent={(preset) => {
                    onFocusComponent(preset);
                    onClose();
                  }}
                  onProbeNode={(nodeId, which) => {
                    onProbeNode(nodeId, which);
                  }}
                  onProbePair={onProbePair}
                />
              ) : (
                <LadderSchematic
                  snapshot={snapshot}
                  colorblind={colorblind}
                  guidedHints={guidedHints}
                  highlightColor={highlightColor}
                  nextNodeId={obj?.nextNodeId ?? null}
                  nextNodeLead={obj?.nextNodeLead ?? null}
                  targetNodes={obj?.targetNodes ?? null}
                  onFocusComponent={(preset) => {
                    onFocusComponent(preset);
                    onClose();
                  }}
                  onProbeNode={(nodeId, which) => {
                    onProbeNode(nodeId, which);
                  }}
                  onProbePair={onProbePair}
                />
              )}
            </div>

            {/* Docked Interactive Mini Multimeter (smart stowed prompt when meter is still in tool bag!) */}
            <aside class="mini-meter-dock" aria-label="In-Schematic Mini Multimeter">
              <div class="mini-meter-head">
                <span class="mini-meter-brand">MINI-DMM • TRUE-RMS</span>
                <span class={`mini-meter-pill ${isLive ? 'live' : 'safe'}`}>
                  {isPitco
                    ? (f?.pilotLit ? 'PILOT LIT' : 'PILOT OUT')
                    : isWalkin
                      ? (isLive ? '208/240V' : 'DISC OFF')
                      : (isLive ? '240V LIVE' : 'DISC OFF')}
                </span>
              </div>

              {!meterDeployed ? (
                <div class="mini-meter-stowed">
                  <div class="mini-meter-stowed-title">Multimeter Stowed in Bag</div>
                  <p class="mini-meter-stowed-desc">
                    Pull out your meter to read live voltages, ohms, continuity, or µF right alongside this ladder schematic.
                  </p>
                  <button
                    type="button"
                    class="primary mini-pull-meter-btn"
                    onClick={onEquipMeter}
                  >
                    Pull Out Meter [2]
                  </button>
                </div>
              ) : (
                <>
                  <div class={`mini-meter-lcd ${isAlertLcd ? 'alert' : ''}`}>
                <div class="mini-lcd-top">
                  <span>{METER_MODE_LABELS[m.mode]} ({m.mode})</span>
                  <span>
                    {m.fuseBlown
                      ? 'FUSE BLOWN'
                      : m.isGhostVoltageWarning
                        ? 'GHOST'
                        : m.mode === 'VAC_LOZ'
                          ? 'LoZ 3kΩ'
                          : isPitco
                            ? `${Math.round(f?.oilTempF ?? 75)}°F OIL`
                            : `${Math.round(e.capStoredVolts)}V CAP`}
                  </span>
                </div>
                <div class="mini-lcd-value">{m.displayText}</div>
                <div class="mini-lcd-flags">
                  <span class={`lcd-flag ${isLive ? 'on' : ''}`}>LIVE</span>
                  <span class={`lcd-flag ${m.isGhostVoltageWarning ? 'warn' : ''}`}>GHOST</span>
                  <span class={`lcd-flag ${m.mode === 'VAC_LOZ' ? 'loz' : ''}`}>LoZ</span>
                  <span class={`lcd-flag ${m.fuseBlown ? 'err' : ''}`}>FUSE BLOWN</span>
                </div>
              </div>

              <div class="mini-meter-section-label">Dial Mode / Range</div>
              <div class="mini-meter-modes">
                {SCHEMATIC_METER_MODES.map((mode) => {
                  const active = m.mode === mode;
                  const lozLocked = mode === 'VAC_LOZ' && !hasLoZ;
                  const isTarget = !!wrongRange && recommendedMode === mode && !active;
                  return (
                    <button
                      key={mode}
                      class={`mini-mode-btn ${active ? 'active' : ''} ${isTarget ? 'mode-target-pulse' : ''}`}
                      disabled={lozLocked}
                      title={lozLocked ? 'Unlock Fluke 117 / SC680 or launch Mistake Lab / Sandbox for LoZ' : `Switch meter to ${METER_MODE_LABELS[mode]}`}
                      onClick={() => onSetMeterMode(mode)}
                    >
                      {METER_MODE_LABELS[mode]}
                    </button>
                  );
                })}
              </div>

              <div class="mini-meter-section-label">Probe Leads</div>
              <div class="mini-probe-status">
                <div class="mini-probe-box red">
                  <span>RED</span>
                  <b>{shortNodeLabel(m.redNode)}</b>
                </div>
                <div class="mini-probe-box blk">
                  <span>BLK</span>
                  <b>{shortNodeLabel(m.blackNode)}</b>
                </div>
              </div>

              <div class="mini-lead-toggle-row">
                <button
                  class={`mini-lead-btn ${tapProbeTarget === 'red' ? 'active-red' : ''}`}
                  onClick={() => onSetTapProbeTarget('red')}
                >
                  Tap: RED
                </button>
                <button
                  class={`mini-lead-btn ${tapProbeTarget === 'black' ? 'active-blk' : ''}`}
                  onClick={() => onSetTapProbeTarget('black')}
                >
                  Tap: BLK
                </button>
                <button
                  type="button"
                  class="mini-action-btn disconnect-leads-btn"
                  data-testid="mini-disconnect-leads-btn"
                  disabled={!m.redNode && !m.blackNode}
                  onClick={onClearProbes}
                  title="Detach both red and black meter test leads without stowing meter"
                >
                  Disconnect Leads
                </button>
              </div>

              <div class="mini-meter-section-label">Quick Actions</div>
              <div class="mini-quick-actions">
                <button class="mini-action-btn" onClick={() => onMeterAction('lead_check')} title="Probe-to-probe lead resistance check (≤ 0.3Ω)">
                  CHK
                </button>
                <button class="mini-action-btn" onClick={() => onMeterAction('bleed_cap')} title="Bleed capacitor via 20 kΩ / 5 W resistor">
                  BLD
                </button>
                <button class="mini-action-btn" onClick={() => onMeterAction('isolate_herm')} title="Isolate or reseat HERM wire for accurate µF test">
                  {hermDetached ? 'ISO ✓' : 'ISO'}
                </button>
                    {m.fuseBlown && (
                      <button class="danger mini-action-btn" style={{ gridColumn: '1 / -1' }} onClick={() => onMeterAction('replace_fuse')}>
                        Replace Fuse
                      </button>
                    )}
                  </div>
                </>
              )}
            </aside>
          </div>
        </div>
      </div>
    </div>
  );
}
