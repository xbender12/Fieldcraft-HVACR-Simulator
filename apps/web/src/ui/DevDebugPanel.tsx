import { useEffect, useRef, useState } from 'preact/hooks';
import { SimSnapshot } from '@hvac/schema';
import type { JobsiteVariation } from '@hvac/sim-career';
import { AudioCue, AudioDiagnostics } from '../audio/synthEngine.js';
import { DebugStats } from '../render/sceneManager.js';

export interface DevLogEntry {
  ts: string;
  kind: 'cmd' | 'err' | 'event';
  text: string;
}

interface Props {
  snapshot: SimSnapshot | null;
  logs: DevLogEntry[];
  getRenderStats: () => DebugStats | null;
  getAudioDiagnostics: () => AudioDiagnostics | null;
  onStepSim: (dtMs: number) => void;
  onTestContextLoss: () => void;
  onTestCue: (cue: AudioCue) => void;
  onInstantOpenBay: () => void;
  onInstantButtonUp: () => void;
  onClearFaults: () => void;
  onGrantCash: () => void;
  onUnlockAllTools: () => void;
  onResetCareer: () => void;
  onJumpTicket: (ticketId: string) => void;
  onTriggerFuseBlow: () => void;
  onTriggerCapShort: () => void;
  onTriggerVent: () => void;
  getJobsiteVariation: () => JobsiteVariation | null;
  onRandomizeVisualSeed: () => void;
  onClearLogs: () => void;
  onCopyDebugJson: () => void;
  onCloseDevMode: () => void;
}

type DevTab = 'perf' | 'physics' | 'qa' | 'log';

/**
 * Collapsible floating Developer / Debug inspector for QA & profiling.
 * Activated via Settings -> Developer / Debug Mode, F9, Ctrl+Shift+D, or ?debug=1.
 */
export function DevDebugPanel(props: Props) {
  const [expanded, setExpanded] = useState(false);
  const [tab, setTab] = useState<DevTab>('perf');
  const [stats, setStats] = useState<DebugStats | null>(null);
  const [audioDiag, setAudioDiag] = useState<AudioDiagnostics | null>(null);
  const [copiedMsg, setCopiedMsg] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const confirmTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const refresh = () => {
      setStats(props.getRenderStats());
      setAudioDiag(props.getAudioDiagnostics());
    };
    refresh();
    const id = window.setInterval(refresh, 500);
    return () => {
      window.clearInterval(id);
      if (confirmTimerRef.current !== null) window.clearTimeout(confirmTimerRef.current);
    };
  }, []);

  const clearConfirmReset = () => {
    setConfirmReset(false);
    if (confirmTimerRef.current !== null) {
      window.clearTimeout(confirmTimerRef.current);
      confirmTimerRef.current = null;
    }
  };

  const dc = stats?.drawCalls ?? 0;
  const dcClass = dc <= 45 ? 'ok' : dc <= 60 ? 'warn' : 'bad';
  const snap = props.snapshot;
  const e = snap?.electrical;
  const t = snap?.thermo;

  const nanNodes = e
    ? Object.entries(e.nodeVoltagesToGnd).filter(([, v]) => !Number.isFinite(v))
    : [];

  return (
    <div class="dev-overlay">
      {/* Compact Collapsed Telemetry Pill */}
      <div class="dev-pill">
        <span class="dev-tag">DEV</span>
        <span class="dev-stat">{stats?.fps ?? '--'} FPS</span>
        <span class={`dev-stat ${dcClass}`}>DC:{dc}</span>
        <span class="dev-stat">
          SFX:{audioDiag?.loadedCount ?? 0}/{audioDiag?.totalCount ?? 14}
        </span>
        <span class="dev-stat">F:{snap?.activeFaultIds.length ?? 0}</span>
        {nanNodes.length > 0 && <span class="dev-stat bad">NaN:{nanNodes.length}</span>}
        <button class="dev-mini-btn" onClick={() => setExpanded(!expanded)}>
          {expanded ? 'Hide' : 'Inspect'}
        </button>
        <button
          class="dev-mini-btn"
          title="Close Dev Mode (F9)"
          onClick={props.onCloseDevMode}
        >
          ×
        </button>
      </div>

      {/* Expanded Inspector Drawer */}
      {expanded && (
        <div class="dev-drawer">
          <div class="dev-tabs">
            {(['perf', 'physics', 'qa', 'log'] as DevTab[]).map((id) => (
              <button
                key={id}
                class={tab === id ? 'active' : ''}
                onClick={() => setTab(id)}
              >
                {id === 'perf' ? 'Perf' : id === 'physics' ? 'Physics' : id === 'qa' ? 'QA' : `Log (${props.logs.length})`}
              </button>
            ))}
          </div>

          <div class="dev-body">
            {tab === 'perf' && (
              <>
                <div class="dev-grid">
                  <div>Scene</div><div><b>{stats?.sceneMode ?? '--'}</b></div>
                  <div>Control</div>
                  <div>
                    <b>
                      {stats?.controlMode === 'walk'
                        ? `walk (${stats.crouched ? 'crouch' : 'stand'}${stats.pointerLocked ? ', lock' : ''})`
                        : stats?.controlMode ?? '--'}
                    </b>
                  </div>
                  <div>Pos (m)</div>
                  <div>
                    {stats?.playerPos
                      ? `${stats.playerPos[0].toFixed(2)}, ${stats.playerPos[1].toFixed(2)}, ${stats.playerPos[2].toFixed(2)}`
                      : '--'}
                  </div>
                  <div>FPS</div><div><b>{stats?.fps ?? '--'}</b></div>
                  <div>Draw Calls</div>
                  <div><b class={dcClass}>{dc}</b> (target ≤45, max 60)</div>
                  <div>Triangles</div><div>{stats?.triangles?.toLocaleString() ?? '--'}</div>
                  <div>Geometries</div><div>{stats?.geometries ?? '--'}</div>
                  <div>Textures</div><div>{stats?.textures ?? '--'}</div>
                  <div>GLB Fallbacks</div>
                  <div>
                    <b class={(stats?.glbFallbackCount ?? 0) > 0 ? 'warn' : 'ok'}>
                      {stats?.glbFallbackCount ?? 0}
                    </b>
                  </div>
                  <div>Ambient Loops</div>
                  <div>{stats?.activeAmbientLoops ?? audioDiag?.activeAmbientLoops ?? 0}</div>
                  <div>Context Lost</div><div>{stats?.contextLost ? 'YES' : 'no'}</div>
                  <div>Viewport</div><div>{window.innerWidth}×{window.innerHeight} @{window.devicePixelRatio.toFixed(1)}x</div>
                  <div>Hardware</div><div>{stats ? `${stats.hardwareTier.toUpperCase()} • ${stats.gpuLabel}` : '--'}</div>
                  <div>Graphics Preset</div><div>{stats ? `${stats.graphicsQuality} → ${stats.resolvedPreset}` : '--'}</div>
                  <div>LOD Scale</div><div>{stats ? `${stats.lodMode} @ ${stats.effectiveLodScale.toFixed(2)}×` : '--'}</div>
                  <div>Audio Unlocked</div><div>{audioDiag?.unlocked ? `YES (${audioDiag.ctxState})` : 'no'}</div>
                  <div>Loaded Samples</div><div>{audioDiag?.loadedCount ?? 0} / {audioDiag?.totalCount ?? 14}</div>
                  <div>Menu Music</div><div>{audioDiag?.musicRunning ? `PLAYING (${audioDiag.musicTheme})` : `stopped (${audioDiag?.musicTheme ?? '--'})`}</div>
                  <div>Machine Audio</div><div>{audioDiag?.machineAudioActive ? 'ACTIVE' : 'SILENT'}</div>
                  <div>Equip Bus</div>
                  <div>
                    {`${Math.round((audioDiag?.equipmentVolume ?? 0.35) * 100)}%${audioDiag?.equipmentMuted ? ' (MUTED)' : ''}`}
                  </div>
                  <div>Live Fan Gain</div>
                  <div>{(audioDiag?.liveFanGain ?? 0).toFixed(3)}</div>
                  <div>Wind Bus</div>
                  <div>
                    {`${Math.round((audioDiag?.windVolume ?? 0.15) * 100)}%${audioDiag?.windMuted ? ' (MUTED)' : ''} • ${(audioDiag?.liveWindGain ?? 0).toFixed(4)}`}
                  </div>
                  <div>Ambience</div><div>{audioDiag?.preset ?? '--'}</div>
                </div>
                {audioDiag && audioDiag.failedFiles.length > 0 && (
                  <div class="dev-warn">
                    Fallback files: {audioDiag.failedFiles.join(', ')}
                  </div>
                )}
                <div class="dev-btn-row">
                  <button onClick={() => props.onStepSim(5000)}>Step +5s Sim</button>
                  <button onClick={props.onTestContextLoss}>Test Context Loss</button>
                  <button onClick={() => props.onTestCue('contactor_clunk')}>SFX Clunk</button>
                  <button onClick={() => props.onTestCue('arc_flash')}>SFX Arc</button>
                  <button onClick={() => props.onTestCue('vapor_puff')}>SFX Vapor</button>
                </div>
              </>
            )}

            {tab === 'physics' && snap && e && t && (
              <>
                <div class="dev-grid">
                  <div>T1–T2 Load V</div><div>{e.loadVoltsT1T2.toFixed(2)} V</div>
                  <div>HERM–C Cap V</div><div>{e.capHermVolts.toFixed(2)} V</div>
                  <div>L1–T1 Drop</div><div>{e.contactorDropVac.toFixed(2)} V</div>
                  <div>Coil V</div><div>{e.coilVoltsVac.toFixed(2)} V</div>
                  <div>Comp Amps</div><div>{e.compCurrentAmps.toFixed(2)} A</div>
                  <div>Phase Shift</div><div>{e.compPhaseShiftDeg.toFixed(1)}°</div>
                  <div>Fan RPM</div><div>{Math.round(e.fanRpm)} RPM</div>
                  <div>Ghost 10M / LoZ</div><div>{e.ghostNodeVac10M.toFixed(2)} / {e.ghostNodeVacLoZ.toFixed(2)} V</div>
                  <div>Cap Stored</div><div>{e.capStoredVolts.toFixed(0)} V</div>
                  <div>Fuse / LDL</div><div>{e.fuseIntact ? 'OK' : 'BLOWN'} / {e.liveDeadLive.verified ? 'VERIFIED' : 'todo'}</div>
                  <div>Suc / Liq psig</div><div>{t.suctionPsig.toFixed(1)} / {t.liquidPsig.toFixed(1)}</div>
                  <div>SH(Dew)/SC(Bub)</div><div>{t.superheatF.toFixed(1)}° / {t.subcoolingF.toFixed(1)}°</div>
                  <div>Drier ΔT / Frost</div><div>{t.drierDeltaTF.toFixed(1)}°F / {t.frostThicknessMm.toFixed(2)} mm</div>
                  <div>Charge / Load</div><div>{t.chargeOz.toFixed(1)} oz / {t.compressorLoadFactor.toFixed(2)}×</div>
                  <div>Vacuum / HPS / LPS</div><div>{Math.round(t.manifoldConnected.vacuumMicrons)}µm / {t.hpsTripped ? 'TRIP' : 'OK'} / {t.lpsTripped ? 'TRIP' : 'OK'}</div>
                </div>
                <div class="dev-subhead">Node Voltages to GND ({nanNodes.length > 0 ? 'NaN DETECTED!' : 'all finite'})</div>
                <div class="dev-nodes">
                  {Object.entries(e.nodeVoltagesToGnd).map(([node, v]) => (
                    <div key={node} class={!Number.isFinite(v) ? 'bad' : ''}>
                      {node}: {Number.isFinite(v) ? `${v.toFixed(2)}V` : 'NaN'}
                    </div>
                  ))}
                </div>
              </>
            )}

            {tab === 'qa' && (
              <>
                <div class="dev-subhead">Visual Seed Variation</div>
                {(() => {
                  const v = props.getJobsiteVariation();
                  return (
                    <div class="dev-grid" style={{ marginBottom: '6px' }}>
                      <div>Seed</div><div><b>{v?.seedKey ?? '--'}</b></div>
                      <div>Finish / Age</div><div>{v ? `${v.cabinetFinish.label} (${v.unitAge})` : '--'}</div>
                      <div>Mood / House</div><div>{v ? `${v.lightingMood.label} • ${v.housePalette.label}` : '--'}</div>
                    </div>
                  );
                })()}
                <div class="dev-btn-row">
                  <button onClick={props.onRandomizeVisualSeed}>Randomize Visual Seed</button>
                </div>
                <div class="dev-subhead">Workspace & Faults</div>
                <div class="dev-btn-row">
                  <button onClick={props.onInstantOpenBay}>Instant Open Bay</button>
                  <button onClick={props.onInstantButtonUp}>Instant Button Up</button>
                  <button onClick={props.onClearFaults}>Clear All Faults</button>
                </div>
                <div class="dev-subhead">Career & Tickets</div>
                <div class="dev-btn-row">
                  <button onClick={props.onGrantCash}>+$1,000 Cash</button>
                  <button onClick={props.onUnlockAllTools}>Unlock All Tools</button>
                  {confirmReset ? (
                    <>
                      <button
                        class="danger"
                        onClick={() => {
                          clearConfirmReset();
                          props.onResetCareer();
                        }}
                      >
                        Click again to confirm
                      </button>
                      <button onClick={clearConfirmReset}>Cancel</button>
                    </>
                  ) : (
                    <button
                      class="danger"
                      onClick={() => {
                        clearConfirmReset();
                        setConfirmReset(true);
                        confirmTimerRef.current = window.setTimeout(() => {
                          setConfirmReset(false);
                          confirmTimerRef.current = null;
                        }, 5000);
                      }}
                    >
                      Reset All Progress (Start Over)
                    </button>
                  )}
                </div>
                <div class="dev-btn-row">
                  {(['OB-01', 'OB-02', 'OB-03', 'OB-04'] as const).map((id) => (
                    <button key={id} onClick={() => props.onJumpTicket(id)}>{id}</button>
                  ))}
                </div>
                <div class="dev-subhead">Black Box Edge Cases</div>
                <div class="dev-btn-row">
                  <button class="danger" onClick={props.onTriggerFuseBlow}>Blow Meter Fuse</button>
                  <button class="danger" onClick={props.onTriggerCapShort}>Short Charged Cap</button>
                  <button class="danger" onClick={props.onTriggerVent}>Illegal Vent</button>
                </div>
              </>
            )}

            {tab === 'log' && (
              <>
                <div class="dev-btn-row">
                  <button onClick={props.onClearLogs}>Clear Log</button>
                  <button
                    onClick={() => {
                      props.onCopyDebugJson();
                      setCopiedMsg(true);
                      window.setTimeout(() => setCopiedMsg(false), 1200);
                    }}
                  >
                    {copiedMsg ? 'Copied!' : 'Copy Debug JSON'}
                  </button>
                </div>
                <div class="dev-log-list">
                  {props.logs.length === 0 && <div style={{ color: '#64748b' }}>No entries yet.</div>}
                  {props.logs.map((entry, idx) => (
                    <div key={idx} class={`dev-log-item ${entry.kind}`}>
                      <span>[{entry.ts}]</span> {entry.text}
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
