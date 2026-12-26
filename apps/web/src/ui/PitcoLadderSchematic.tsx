import { CameraPresetKey, SimSnapshot } from '@hvac/schema';
import { useState } from 'preact/hooks';
import { NODE_PLAIN_ROLES, shortNodeLabel } from './tutorialGuidance.js';

interface Props {
  snapshot: SimSnapshot;
  colorblind: boolean;
  guidedHints?: boolean;
  highlightColor?: string;
  nextNodeId?: string | null;
  nextNodeLead?: 'red' | 'black' | null;
  targetNodes?: [string, string] | null;
  onFocusComponent: (preset: CameraPresetKey) => void;
  onProbeNode: (nodeId: string, which?: 'red' | 'black') => void;
  onProbePair: (redNode: string, blackNode: string) => void;
}

/**
 * Interactive Bidirectional 3D ↔ 2D ANSI/NEMA Millivolt Ladder Schematic (Pitco SG14 Gas Fryer).
 * Self-powered DC millivolt loop — zero external 120/240 VAC!
 * Thermopile (~650 mV OC) → TP/TH-TP → Pilot Holding Coil (10.4 Ω)
 *   → Series Safety Loop: Hi-Limit (450°F, HL1↔HL2) → Drain Interlock (DRAIN1↔DRAIN2) → Operating Tstat (TSTAT1↔TSTAT2)
 *   → TH → Main Gas Valve Operator Coil (2.0 Ω) → TH-TP.
 */
export function PitcoLadderSchematic({
  snapshot,
  colorblind,
  guidedHints = true,
  highlightColor = '#00E5FF',
  nextNodeId = null,
  nextNodeLead = null,
  targetNodes = null,
  onFocusComponent,
  onProbeNode,
  onProbePair
}: Props) {
  const [traceOn, setTraceOn] = useState(true);
  const f = snapshot.fryer;
  const m = snapshot.electrical.meterReading;
  const rNode = m.redNode;
  const bNode = m.blackNode;

  const isProbed = (node: string) => (rNode === node ? 'red' : bNode === node ? 'black' : null);
  const posCol = colorblind ? '#E69F00' : '#ef4444';
  const negCol = colorblind ? '#0072B2' : '#94a3b8';
  const liveCol = '#22c55e';
  const warnCol = '#f59e0b';
  const offCol = '#475569';

  const pilotLit = Boolean(f?.pilotLit);
  const hlClosed = Boolean(f?.hiLimitClosed);
  const drainClosed = Boolean(f?.drainSwitchClosed);
  const tstatClosed = Boolean(f?.tstatClosed);
  const firing = Boolean(f?.mainBurnersFiring);
  const hlDrop = f?.hiLimitDropMv ?? 0;
  const tstatDrop = f?.tstatDropMv ?? 0;
  const drainDrop = f?.drainSwitchDropMv ?? 0;
  const tpOc = f?.thermopileOpenCircuitMv ?? 0;
  const tpLoad = f?.thermopileLoadedMv ?? 0;
  const coilMv = f?.gasValveCoilMv ?? 0;

  const nodeDot = (x: number, y: number, node: string, lbl: string, lblDy = 13) => {
    const p = isProbed(node);
    const fill = p === 'red' ? '#ef4444' : p === 'black' ? '#38bdf8' : '#e2e8f0';
    const isNextTarget = guidedHints && nextNodeId === node;
    const isSecondaryTarget =
      guidedHints && !isNextTarget && !!targetNodes && (targetNodes[0] === node || targetNodes[1] === node);
    const targetStroke = nextNodeLead === 'red' ? '#ef4444' : highlightColor;
    const tagText = `NEXT: ${shortNodeLabel(node)} (${nextNodeLead === 'red' ? 'RED' : 'BLK'})`;
    const tagW = Math.max(66, tagText.length * 4.5 + 8);
    const tagX = Math.max(tagW / 2 + 4, Math.min(456 - tagW / 2, x));
    const tagY = y < 56 ? y + 22 : y - 22;
    const roleDesc = NODE_PLAIN_ROLES[node] ?? node;
    return (
      <g
        style={{ cursor: 'pointer' }}
        onClick={(ev) => onProbeNode(node, ev.shiftKey ? 'black' : undefined)}
      >
        <title>{`${roleDesc}${isNextTarget ? ` — ${tagText}` : ''}`}</title>
        {isNextTarget && (
          <>
            {nextNodeLead === 'black' && (
              <circle cx={x} cy={y} r={11} fill="none" stroke="#ffffff" stroke-width="1.6" opacity="0.92" />
            )}
            <circle cx={x} cy={y} r={10} fill="none" stroke={targetStroke} stroke-width="2.2" opacity="0.95">
              <animate attributeName="r" values="7;15;7" dur="0.95s" repeatCount="indefinite" />
              <animate attributeName="opacity" values="1;0.45;1" dur="0.95s" repeatCount="indefinite" />
            </circle>
          </>
        )}
        {isSecondaryTarget && (
          <circle cx={x} cy={y} r={7.5} fill="none" stroke="#fde047" stroke-width="1.2" stroke-dasharray="2 2" opacity="0.8" />
        )}
        {p && (
          <circle cx={x} cy={y} r={9} fill="none" stroke={fill} stroke-width="2" opacity="0.92">
            <animate attributeName="r" values="6;13;6" dur="1.1s" repeatCount="indefinite" />
          </circle>
        )}
        <circle cx={x} cy={y} r={isNextTarget ? 5 : 4.2} fill={fill} stroke={isNextTarget ? '#f8fafc' : '#0f172a'} stroke-width={isNextTarget ? '1.6' : '1'} />
        <text
          x={x}
          y={y + lblDy}
          text-anchor="middle"
          font-size="6.8"
          fill={isNextTarget ? '#fef08a' : '#cbd5e1'}
          font-family="monospace"
          font-weight="bold"
        >
          {lbl}
        </text>
        {isNextTarget && (
          <g pointer-events="none">
            <rect
              x={tagX - tagW / 2}
              y={tagY - 7}
              width={tagW}
              height={12}
              rx={3}
              fill={nextNodeLead === 'red' ? '#7f1d1d' : '#0c4a6e'}
              stroke={nextNodeLead === 'red' ? '#f87171' : '#f8fafc'}
              stroke-width="1"
            />
            <text
              x={tagX}
              y={tagY + 1.5}
              text-anchor="middle"
              font-size="6.1"
              font-family="monospace"
              font-weight="bold"
              fill="#f8fafc"
            >
              {tagText}
            </text>
          </g>
        )}
      </g>
    );
  };

  const loop1Hot = pilotLit;
  const loop2Hot = loop1Hot && hlClosed;
  const loop3Hot = loop2Hot && drainClosed;
  const loop4Hot = loop3Hot && tstatClosed;

  return (
    <div class="card">
      <div class="row-between" style={{ marginBottom: '6px' }}>
        <h4 style={{ margin: 0 }}>Pitco SG14 — Standing-Pilot Millivolt Ladder (DC mV)</h4>
        <button
          class={traceOn ? 'active' : ''}
          style={{ fontSize: '10px', padding: '2px 6px' }}
          onClick={() => setTraceOn(!traceOn)}
        >
          {traceOn ? 'Live Trace ON' : 'Trace OFF'}
        </button>
      </div>
      <p style={{ fontSize: '10px', color: '#94a3b8', marginBottom: '6px' }}>
        Self-powered DC millivolt loop (no 120V!) • Click symbol to frame 3D part • Click dot to probe (Shift+Click = BLK).
      </p>

      <svg
        viewBox="0 0 460 350"
        width="100%"
        style={{ background: '#0b1220', borderRadius: '6px', border: '1px solid #334155', display: 'block' }}
      >
        {/* Header Band */}
        <text x="230" y="14" text-anchor="middle" font-size="7.5" fill="#fbbf24" font-family="monospace" font-weight="bold">
          SELF-POWERED 750 mV DC THERMOPILE LOOP • 4.0" W.C. NG / 10.0" W.C. LP
        </text>

        {/* Left (+) TP Rail and Right (−) TH-TP Common Rail */}
        <line x1="44" y1="30" x2="44" y2="296" stroke={traceOn && pilotLit ? posCol : offCol} stroke-width="2.5" />
        <line x1="416" y1="30" x2="416" y2="296" stroke={negCol} stroke-width="2.5" />
        <text x="44" y="25" text-anchor="middle" font-size="8.5" fill={posCol} font-weight="bold">TP (+)</text>
        <text x="416" y="25" text-anchor="middle" font-size="8.5" fill="#cbd5e1" font-weight="bold">TH-TP (−)</text>

        {/* RUNG 1: Thermopile Generator (60125501) */}
        <text x="16" y="72" font-size="7" fill="#64748b" font-family="monospace">01</text>
        <line x1="44" y1="68" x2="180" y2="68" stroke={traceOn && pilotLit ? posCol : offCol} stroke-width="2.2" />
        <line x1="280" y1="68" x2="416" y2="68" stroke={negCol} stroke-width="2.2" />
        <g style={{ cursor: 'pointer' }} onClick={() => onFocusComponent('burners')}>
          <rect
            x="180"
            y="48"
            width="100"
            height="40"
            rx="6"
            fill={pilotLit ? 'rgba(245,158,11,0.16)' : '#1e293b'}
            stroke={pilotLit ? '#fbbf24' : '#64748b'}
            stroke-width="2"
          />
          <text x="230" y="64" text-anchor="middle" font-size="8" fill="#fde68a" font-weight="bold">THERMOPILE</text>
          <text x="230" y="75" text-anchor="middle" font-size="6.4" fill="#e2e8f0" font-family="monospace">
            OC: {Math.round(tpOc)} mV • LD: {Math.round(tpLoad)} mV
          </text>
          <text x="230" y="84" text-anchor="middle" font-size="5.8" fill={f?.pilotFlameQuality === 'crisp_blue' ? '#7dd3fc' : f?.pilotFlameQuality === 'lazy_yellow' ? '#facc15' : '#94a3b8'}>
            PILOT: {(f?.pilotFlameQuality ?? 'off').replace('_', ' ').toUpperCase()}
          </text>
        </g>

        {/* RUNG 2: Pilot Safety Holding Coil (10.4 Ω) inside Robertshaw 7000MVRLC */}
        <text x="16" y="138" font-size="7" fill="#64748b" font-family="monospace">02</text>
        <line
          x1="44" y1="134" x2="196" y2="134"
          stroke={traceOn && pilotLit ? posCol : offCol}
          stroke-width="2"
          stroke-dasharray={traceOn && pilotLit ? '5 3' : undefined}
        >
          {traceOn && pilotLit && <animate attributeName="stroke-dashoffset" values="16;0" dur="0.9s" repeatCount="indefinite" />}
        </line>
        <line x1="264" y1="134" x2="416" y2="134" stroke={negCol} stroke-width="2" />
        <g style={{ cursor: 'pointer' }} onClick={() => onFocusComponent('gas_valve')}>
          <ellipse
            cx="230"
            cy="134"
            rx="34"
            ry="18"
            fill={pilotLit ? 'rgba(56,189,248,0.16)' : '#1e293b'}
            stroke={pilotLit ? '#38bdf8' : '#64748b'}
            stroke-width="2"
          />
          <text x="230" y="132" text-anchor="middle" font-size="7.2" fill="#f8fafc" font-weight="bold">PILOT COIL</text>
          <text x="230" y="142" text-anchor="middle" font-size="6" fill="#7dd3fc" font-family="monospace">10.4 Ω HOLD</text>
        </g>

        {/* RUNG 3: Series Safety Loop -> Main Gas Valve Operator Coil (2.0 Ω) */}
        <text x="16" y="214" font-size="7" fill="#64748b" font-family="monospace">03</text>
        {/* TP -> HL_1 */}
        <line x1="44" y1="210" x2="86" y2="210" stroke={traceOn && loop1Hot ? posCol : offCol} stroke-width="2.2" />

        {/* HI_LIMIT (PP10084, 450°F Manual Reset NC) */}
        <g style={{ cursor: 'pointer' }} onClick={() => onFocusComponent('control_bay')}>
          <line
            x1="86" y1="210" x2="122" y2={hlClosed ? '210' : '193'}
            stroke={hlClosed ? (hlDrop > 50 ? warnCol : liveCol) : '#ef4444'}
            stroke-width="2.4"
          />
          <text x="104" y="185" text-anchor="middle" font-size="6.6" fill={hlClosed ? '#86efac' : '#fca5a5'} font-weight="bold">
            HI-LIMIT 450°F
          </text>
          <text x="104" y="232" text-anchor="middle" font-size="5.6" fill={hlDrop > 50 ? '#fbbf24' : '#94a3b8'} font-family="monospace">
            Δ {Math.round(hlDrop)} mV
          </text>
        </g>

        {/* HL_2 -> DRAIN_1 */}
        <line x1="122" y1="210" x2="164" y2="210" stroke={traceOn && loop2Hot ? '#eab308' : offCol} stroke-width="2.2" />

        {/* DRAIN INTERLOCK SWITCH (NO, closed when handle closed) */}
        <g style={{ cursor: 'pointer' }} onClick={() => onFocusComponent('control_bay')}>
          <line
            x1="164" y1="210" x2="198" y2={drainClosed ? '210' : '193'}
            stroke={drainClosed ? (drainDrop > 50 ? warnCol : liveCol) : '#ef4444'}
            stroke-width="2.4"
          />
          <text x="181" y="185" text-anchor="middle" font-size="6.6" fill={drainClosed ? '#86efac' : '#fca5a5'} font-weight="bold">
            DRAIN SW
          </text>
          <text x="181" y="232" text-anchor="middle" font-size="5.6" fill={drainDrop > 50 ? '#fbbf24' : '#94a3b8'} font-family="monospace">
            Δ {Math.round(drainDrop)} mV
          </text>
        </g>

        {/* DRAIN_2 -> TSTAT_1 */}
        <line x1="198" y1="210" x2="240" y2="210" stroke={traceOn && loop3Hot ? '#38bdf8' : offCol} stroke-width="2.2" />

        {/* OPERATING THERMOSTAT (200–400°F) */}
        <g style={{ cursor: 'pointer' }} onClick={() => onFocusComponent('control_bay')}>
          <line
            x1="240" y1="210" x2="274" y2={tstatClosed ? '210' : '193'}
            stroke={tstatClosed ? (tstatDrop > 50 ? warnCol : liveCol) : '#f8fafc'}
            stroke-width="2.4"
          />
          <polyline points="248,210 255,202 262,210" fill="none" stroke="#fde047" stroke-width="1" opacity="0.7" />
          <text x="257" y="185" text-anchor="middle" font-size="6.6" fill="#fde68a" font-weight="bold">
            TSTAT {Math.round(f?.operatingDialTempF ?? 350)}°F
          </text>
          <text x="257" y="232" text-anchor="middle" font-size="5.6" fill={tstatDrop > 50 ? '#fbbf24' : '#94a3b8'} font-family="monospace">
            Δ {Math.round(tstatDrop)} mV
          </text>
        </g>

        {/* TSTAT_2 -> TH */}
        <line
          x1="274" y1="210" x2="328" y2="210"
          stroke={traceOn && loop4Hot ? liveCol : offCol}
          stroke-width="2.2"
          stroke-dasharray={traceOn && firing ? '5 3' : undefined}
        >
          {traceOn && firing && <animate attributeName="stroke-dashoffset" values="16;0" dur="0.7s" repeatCount="indefinite" />}
        </line>

        {/* Main Gas Valve Operator Coil (2.0 Ω) */}
        <g style={{ cursor: 'pointer' }} onClick={() => onFocusComponent('gas_valve')}>
          <circle
            cx="354"
            cy="210"
            r="26"
            fill={firing ? 'rgba(249,115,22,0.22)' : '#1e293b'}
            stroke={firing ? '#f97316' : coilMv >= 200 ? '#facc15' : '#64748b'}
            stroke-width="2.2"
          />
          <text x="354" y="205" text-anchor="middle" font-size="7.2" fill="#fff" font-weight="bold">MAIN MV</text>
          <text x="354" y="215" text-anchor="middle" font-size="6.2" fill="#fdba74" font-family="monospace">2.0 Ω • {Math.round(coilMv)}mV</text>
          <text x="354" y="224" text-anchor="middle" font-size="5.2" fill="#cbd5e1">{firing ? 'FIRING' : 'CLOSED'}</text>
        </g>
        <line x1="380" y1="210" x2="416" y2="210" stroke={negCol} stroke-width="2.2" />

        {/* Live Telemetry Summary Box */}
        <rect x="44" y="256" width="372" height="36" rx="5" fill="#0f172a" stroke="#334155" stroke-width="1" />
        <text x="230" y="271" text-anchor="middle" font-size="7" fill="#e2e8f0" font-family="monospace" font-weight="bold">
          OIL: {Math.round(f?.oilTempF ?? 75)}°F  •  MANIFOLD: {(f?.manifoldPressureInWc ?? 0).toFixed(1)}" W.C.  •  LOOP: {(f?.loopCurrentMa ?? 0).toFixed(0)} mA  •  KNOB: {f?.gasKnob ?? 'OFF'}
        </text>
        <text x="230" y="284" text-anchor="middle" font-size="6.4" fill="#94a3b8" font-family="monospace">
          HEALTHY: OC ~600–650 mV  •  UNDER LOAD ≥ 325 mV  •  COLLAPSE &lt; 200 mV  •  DROP &gt; 50–100 mV = CORRODED SPADE
        </text>

        {/* All 9 Clickable Pitco Probe Nodes */}
        {nodeDot(62, 68, 'TP', 'TP', 13)}
        {nodeDot(398, 68, 'TH_TP', 'TH-TP', 13)}
        {nodeDot(86, 210, 'HL_1', 'HL1', 12)}
        {nodeDot(122, 210, 'HL_2', 'HL2', 12)}
        {nodeDot(164, 210, 'DRAIN_1', 'DR1', 12)}
        {nodeDot(198, 210, 'DRAIN_2', 'DR2', 12)}
        {nodeDot(240, 210, 'TSTAT_1', 'TS1', 12)}
        {nodeDot(274, 210, 'TSTAT_2', 'TS2', 12)}
        {nodeDot(312, 210, 'TH', 'TH', 12)}

        {/* Footer Legend */}
        <text x="230" y="316" text-anchor="middle" font-size="6.6" fill="#94a3b8" font-family="monospace">
          ROBERTSHAW 7000MVRLC  •  PP10084 450°F HI-LIMIT (COOL &lt;405°F BEFORE RESET)
        </text>
        <text x="230" y="330" text-anchor="middle" font-size="6.2" fill="#fbbf24" font-family="monospace">
          NEVER BYPASS SAFETY SWITCHES — CHECK GAS UNIONS WITH NON-CORROSIVE SOAP (NFPA 54)
        </text>
      </svg>

      {/* Quick Diagnostic Probe Pairs */}
      <div style={{ marginTop: '6px', display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
        <button style={{ fontSize: '10px', padding: '2px 6px' }} onClick={() => onProbePair('TP', 'TH_TP')}>
          TP ↔ TH-TP (Source mV)
        </button>
        <button style={{ fontSize: '10px', padding: '2px 6px' }} onClick={() => onProbePair('TH', 'TH_TP')}>
          TH ↔ TH-TP (Main Coil)
        </button>
        <button style={{ fontSize: '10px', padding: '2px 6px' }} onClick={() => onProbePair('HL_1', 'HL_2')}>
          HL1 ↔ HL2 (Drop)
        </button>
        <button style={{ fontSize: '10px', padding: '2px 6px' }} onClick={() => onProbePair('TSTAT_1', 'TSTAT_2')}>
          TS1 ↔ TS2 (Drop)
        </button>
        <button style={{ fontSize: '10px', padding: '2px 6px' }} onClick={() => onProbePair('DRAIN_1', 'DRAIN_2')}>
          DR1 ↔ DR2 (Drop)
        </button>
      </div>
    </div>
  );
}
