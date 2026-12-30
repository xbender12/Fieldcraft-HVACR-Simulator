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
 * Interactive Bidirectional 3D ↔ 2D ANSI/NEMA Ladder Schematic (Carrier 24SCA536).
 * Matches the physical OEM wiring diagram sticker glued inside the removed electrical cover 1-to-1:
 * - Ganged 2-pole 60A Pull-Out Disconnect (L1 BK / L2 RD)
 * - Eaton C25 1P+Shunt Contactor CC1 (NO L1-T1, solid LIVE SHUNT L2-T2)
 * - Rung 101: Copeland Scroll COMP (C/R/S + internal OL) + HERM 45 µF leg of Dual-Run Cap
 * - Rung 102: Condenser Fan OFM (C/R/S) + FAN 5 µF leg of Dual-Run Cap
 * - Transformer T1 (240V/24V 40VA Class 2)
 * - Rung 103: FU1 3A S-wave fuse → TSTAT Y → HPS (610 PSI) → LPS (48 PSI) → CC1 Coil → C (GND)
 */
export function LadderSchematic({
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
  const e = snapshot.electrical;
  const rNode = e.meterReading.redNode;
  const bNode = e.meterReading.blackNode;

  const isProbed = (node: string) => (rNode === node ? 'red' : bNode === node ? 'black' : null);
  const hotColor = colorblind ? '#E69F00' : '#ef4444';
  const shuntColor = '#f59e0b';
  const ctrlColor = colorblind ? '#56B4E9' : '#38bdf8';
  const offColor = '#475569';
  const capColor = colorblind ? '#56B4E9' : '#7dd3fc';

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
        <circle cx={x} cy={y} r={isNextTarget ? 5 : 4} fill={fill} stroke={isNextTarget ? '#f8fafc' : '#0f172a'} stroke-width={isNextTarget ? '1.6' : '1'} />
        <text x={x} y={y + lblDy} text-anchor="middle" font-size="7" fill={isNextTarget ? '#fef08a' : '#cbd5e1'} font-family="monospace" font-weight={isNextTarget ? 'bold' : 'normal'}>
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

  const wireTag = (x: number, y: number, code: string, color = '#94a3b8') => (
    <text x={x} y={y} text-anchor="middle" font-size="6.5" fill={color} font-family="monospace" font-weight="bold">
      {code}
    </text>
  );

  const lineHot = e.disconnectClosed;
  const loadHot = e.disconnectClosed && e.contactorClosed;
  const t2ShuntHot = e.disconnectClosed;
  const fuseLive = e.fuseIntact;
  const yLive = fuseLive && e.thermostatCallY;
  const hpsLive = yLive && e.hpsClosed;
  const ctrlLive = hpsLive && e.lpsClosed && e.coilVoltsVac >= 18;
  const flowAnim = (active: boolean) => (active ? '5 3' : undefined);

  return (
    <div class="card">
      <div class="row-between" style={{ marginBottom: '6px' }}>
        <h4 style={{ margin: 0 }}>Carrier 24SCA536 — ANSI/NEMA Ladder</h4>
        <button
          class={traceOn ? 'active' : ''}
          style={{ fontSize: '10px', padding: '2px 6px' }}
          onClick={() => setTraceOn(!traceOn)}
        >
          {traceOn ? 'Live Trace ON' : 'Trace OFF'}
        </button>
      </div>
      <p style={{ fontSize: '10px', color: '#94a3b8', marginBottom: '6px' }}>
        Matches cover decal 1-to-1 • Click symbol to frame 3D part • Click dot to place probe (Shift+Click = BLK).
      </p>

      <svg
        viewBox="0 0 460 350"
        width="100%"
        style={{ background: '#0b1220', borderRadius: '6px', border: '1px solid #334155', display: 'block' }}
      >
        {/* Header Band */}
        <text x="230" y="13" text-anchor="middle" font-size="7.5" fill="#94a3b8" font-family="monospace" font-weight="bold">
          208 / 230 VAC  •  1-PHASE  •  60 Hz  LINE VOLTAGE
        </text>

        {/* Top 240V Supply Rails (L1 left, L2 right) */}
        <line x1="36" y1="22" x2="36" y2="188" stroke={hotColor} stroke-width="2.5" />
        <line x1="424" y1="22" x2="424" y2="188" stroke={hotColor} stroke-width="2.5" />
        <text x="36" y="16" text-anchor="middle" font-size="9" fill={hotColor} font-weight="bold">L1</text>
        <text x="424" y="16" text-anchor="middle" font-size="9" fill={hotColor} font-weight="bold">L2</text>

        {/* RUNG 100: 2-POLE 60A DISCONNECT + 1P+SHUNT CC1 CONTACTOR */}
        <text x="14" y="42" font-size="7" fill="#64748b" font-family="monospace">100</text>
        {/* L1 Line leg to Disconnect */}
        <line x1="36" y1="38" x2="78" y2="38" stroke={hotColor} stroke-width="2.2" />
        {wireTag(57, 33, 'BK', '#cbd5e1')}
        {/* L2 Line leg to Disconnect */}
        <line x1="424" y1="38" x2="382" y2="38" stroke={hotColor} stroke-width="2.2" />
        {wireTag(403, 33, 'RD', '#fca5a5')}

        {/* Ganged 2-Pole 60A Pull-Out Disconnect */}
        <g style={{ cursor: 'pointer' }} onClick={() => onFocusComponent('disconnect')}>
          <line x1="78" y1="38" x2="104" y2={e.disconnectClosed ? '38' : '24'} stroke={e.disconnectClosed ? hotColor : '#e2e8f0'} stroke-width="2.5" />
          <circle cx="78" cy="38" r="2.2" fill="#e2e8f0" />
          <circle cx="104" cy="38" r="2.2" fill="#e2e8f0" />
          <line x1="356" y1="38" x2="382" y2={e.disconnectClosed ? '38' : '24'} stroke={e.disconnectClosed ? hotColor : '#e2e8f0'} stroke-width="2.5" />
          <circle cx="356" cy="38" r="2.2" fill="#e2e8f0" />
          <circle cx="382" cy="38" r="2.2" fill="#e2e8f0" />
          {/* Mechanical gang tie bar */}
          <line x1="91" y1={e.disconnectClosed ? '38' : '31'} x2="369" y2={e.disconnectClosed ? '38' : '31'} stroke="#64748b" stroke-width="1" stroke-dasharray="4 4" />
          <text x="230" y="29" text-anchor="middle" font-size="7.5" fill="#fde68a" font-family="monospace" font-weight="bold">
            DISC 60A ({e.disconnectClosed ? 'IN' : 'OUT'})
          </text>
        </g>

        {/* Post-disconnect L1 bus to CC1 NO contact */}
        <line x1="104" y1="38" x2="152" y2="38" stroke={traceOn && lineHot ? hotColor : offColor} stroke-width="2.2" />
        {/* CC1 NO Contact (L1-T1) */}
        <g style={{ cursor: 'pointer' }} onClick={() => onFocusComponent('electrical')}>
          <line x1="152" y1="28" x2="152" y2="48" stroke={e.contactorClosed ? '#22c55e' : '#e2e8f0'} stroke-width="2.2" />
          <line x1="172" y1="28" x2="172" y2="48" stroke={e.contactorClosed ? '#22c55e' : '#e2e8f0'} stroke-width="2.2" />
          {e.contactorClosed && <line x1="152" y1="38" x2="172" y2="38" stroke="#22c55e" stroke-width="2.5" />}
          <text x="162" y="23" text-anchor="middle" font-size="6.8" fill={e.contactorResistanceOhm > 0.4 ? '#fca5a5' : '#fde047'} font-weight="bold">
            CC1 {e.contactorResistanceOhm > 0.4 ? 'PIT!' : 'NO'}
          </text>
        </g>

        {/* Post-disconnect L2 bus with solid LIVE SHUNT jumper (L2-T2) */}
        <line x1="356" y1="38" x2="314" y2="38" stroke={traceOn && t2ShuntHot ? shuntColor : offColor} stroke-width="2.2" />
        <g style={{ cursor: 'pointer' }} onClick={() => onFocusComponent('electrical')}>
          <rect x="282" y="33" width="32" height="10" rx="2" fill="#451a03" stroke={shuntColor} stroke-width="1.3" />
          <text x="298" y="40.5" text-anchor="middle" font-size="6" fill="#fde68a" font-weight="bold">SHUNT</text>
        </g>

        {/* Vertical T1 Switched Bus & T2 Shunted Bus feeding Rungs 101 & 102 */}
        <line x1="172" y1="38" x2="172" y2="150" stroke={traceOn && loadHot ? hotColor : offColor} stroke-width="2" />
        <line x1="282" y1="38" x2="282" y2="150" stroke={traceOn && t2ShuntHot ? shuntColor : offColor} stroke-width="2" />

        {/* Vertical Cap Feed Bus note */}
        <text x="227" y="49" text-anchor="middle" font-size="5.8" fill="#fbbf24" font-family="monospace">
          T2 STAYS LIVE WHEN CC1 OPEN!
        </text>

        {/* RUNG 101: Copeland Scroll Compressor (C/R/S + OL) */}
        <text x="14" y="96" font-size="7" fill="#64748b" font-family="monospace">101</text>
        <line
          x1="172" y1="92" x2="200" y2="92"
          stroke={traceOn && loadHot ? hotColor : offColor}
          stroke-width="2"
          stroke-dasharray={flowAnim(traceOn && loadHot && e.compRunning)}
        >
          {traceOn && loadHot && e.compRunning && (
            <animate attributeName="stroke-dashoffset" values="16;0" dur="0.7s" repeatCount="indefinite" />
          )}
        </line>
        {wireTag(184, 87, 'BK', '#cbd5e1')}
        <g style={{ cursor: 'pointer' }} onClick={() => onFocusComponent('compressor')}>
          <circle cx="222" cy="92" r="22" fill={e.compRunning ? 'rgba(34,197,94,0.16)' : '#1e293b'} stroke={e.compRunning ? '#22c55e' : '#94a3b8'} stroke-width="2" />
          <text x="222" y="88" text-anchor="middle" font-size="7.5" fill="#f8fafc" font-weight="bold">COMP</text>
          <text x="222" y="96" text-anchor="middle" font-size="5.8" fill="#fbbf24">OL • {e.compCurrentAmps.toFixed(1)}A</text>
          <text x="204" y="95" text-anchor="middle" font-size="6" fill="#e2e8f0">C</text>
          <text x="239" y="85" text-anchor="middle" font-size="6" fill="#fca5a5">R</text>
          <text x="239" y="103" text-anchor="middle" font-size="6" fill="#fde047">S</text>
        </g>
        {/* COMP R -> T2 (RD) */}
        <line x1="244" y1="84" x2="282" y2="84" stroke={traceOn && loadHot ? hotColor : offColor} stroke-width="1.8" />
        {wireTag(263, 79, 'RD', '#fca5a5')}
        {/* COMP S -> CAP HERM (YL) */}
        <polyline points="244,102 318,102 318,92 332,92" fill="none" stroke={traceOn && loadHot ? '#eab308' : offColor} stroke-width="1.8" />
        {wireTag(299, 98, 'YL', '#fde047')}

        {/* RUNG 102: Outdoor Condenser Fan Motor (OFM C/R/S) */}
        <text x="14" y="152" font-size="7" fill="#64748b" font-family="monospace">102</text>
        <line
          x1="172" y1="148" x2="202" y2="148"
          stroke={traceOn && loadHot ? '#3b82f6' : offColor}
          stroke-width="1.9"
          stroke-dasharray={flowAnim(traceOn && loadHot && e.fanRunning)}
        >
          {traceOn && loadHot && e.fanRunning && (
            <animate attributeName="stroke-dashoffset" values="16;0" dur="0.7s" repeatCount="indefinite" />
          )}
        </line>
        {wireTag(184, 143, 'BL', '#93c5fd')}
        <g style={{ cursor: 'pointer' }} onClick={() => onFocusComponent('top_fan')}>
          <circle cx="222" cy="148" r="20" fill={e.fanRunning ? 'rgba(56,189,248,0.16)' : '#1e293b'} stroke={e.fanRunning ? '#38bdf8' : '#94a3b8'} stroke-width="1.9" />
          <text x="222" y="145" text-anchor="middle" font-size="7.5" fill="#f8fafc" font-weight="bold">OFM</text>
          <text x="222" y="153" text-anchor="middle" font-size="5.8" fill="#7dd3fc">{Math.round(e.fanRpm)} RPM</text>
          <text x="206" y="151" text-anchor="middle" font-size="6" fill="#e2e8f0">C</text>
          <text x="237" y="141" text-anchor="middle" font-size="6" fill="#cbd5e1">R</text>
          <text x="237" y="158" text-anchor="middle" font-size="6" fill="#d6b49d">S</text>
        </g>
        {/* OFM R -> T2 (BK) */}
        <line x1="242" y1="140" x2="282" y2="140" stroke={traceOn && loadHot ? hotColor : offColor} stroke-width="1.6" />
        {wireTag(263, 136, 'BK', '#cbd5e1')}
        {/* OFM S -> CAP FAN (BR) */}
        <polyline points="242,156 318,156 318,144 332,144" fill="none" stroke={traceOn && loadHot ? (colorblind ? '#CC79A7' : '#92400e') : offColor} stroke-width="2" />
        {wireTag(299, 152, 'BR', '#d6b49d')}

        {/* Dashed DUAL-RUN CAPACITOR ENCLOSURE (45/5 µF 440V) */}
        <g style={{ cursor: 'pointer' }} onClick={() => onFocusComponent('electrical')}>
          <rect x="326" y="64" width="84" height="104" rx="5" fill="rgba(15,23,42,0.55)" stroke={capColor} stroke-width="1.2" stroke-dasharray="4 2" />
          <text x="368" y="74" text-anchor="middle" font-size="6" fill={capColor} font-weight="bold">DUAL CAP 45/5µF</text>
          {/* HERM 45 µF cap symbol */}
          <line x1="332" y1="92" x2="352" y2="92" stroke={capColor} stroke-width="1.6" />
          <line x1="352" y1="83" x2="352" y2="101" stroke={capColor} stroke-width="2.2" />
          <line x1="360" y1="83" x2="360" y2="101" stroke={capColor} stroke-width="2.2" />
          <line x1="360" y1="92" x2="386" y2="92" stroke={capColor} stroke-width="1.6" />
          <text x="356" y="110" text-anchor="middle" font-size="5.8" fill="#bae6fd">HERM {e.capHermUf}µF</text>
          {/* FAN 5 µF cap symbol */}
          <line x1="332" y1="144" x2="352" y2="144" stroke={capColor} stroke-width="1.6" />
          <line x1="352" y1="135" x2="352" y2="153" stroke={capColor} stroke-width="2.2" />
          <line x1="360" y1="135" x2="360" y2="153" stroke={capColor} stroke-width="2.2" />
          <line x1="360" y1="144" x2="386" y2="144" stroke={capColor} stroke-width="1.6" />
          <text x="356" y="162" text-anchor="middle" font-size="5.8" fill="#bae6fd">FAN {e.capFanUf}µF</text>
          {/* Common CAP C bus connecting both caps back to T2 */}
          <line x1="386" y1="92" x2="386" y2="144" stroke={traceOn && t2ShuntHot ? shuntColor : capColor} stroke-width="1.8" />
          <polyline points="386,118 404,118 404,62 282,62" fill="none" stroke={traceOn && t2ShuntHot ? shuntColor : offColor} stroke-width="1.4" stroke-dasharray="3 2" />
        </g>

        {/* Line-Voltage Interactive Probe Dots */}
        {nodeDot(62, 38, 'DISC_LINE_L1', 'DL1')}
        {nodeDot(398, 38, 'DISC_LINE_L2', 'DL2')}
        {nodeDot(128, 38, 'L1', 'L1')}
        {nodeDot(334, 38, 'L2', 'L2')}
        {nodeDot(172, 62, 'T1', 'T1', -7)}
        {nodeDot(282, 62, 'T2', 'T2', -7)}
        {nodeDot(332, 92, 'CAP_HERM', 'H', -7)}
        {nodeDot(332, 144, 'CAP_FAN', 'F', -7)}
        {nodeDot(386, 118, 'CAP_C', 'C', 11)}
        {nodeDot(198, 92, 'COMP_C', 'CC', 11)}
        {nodeDot(252, 84, 'COMP_R', 'CR', -7)}
        {nodeDot(256, 102, 'COMP_S', 'CS', 11)}

        {/* Transformer T1 (240V / 24V 40VA Class 2) */}
        <line x1="16" y1="196" x2="444" y2="196" stroke="#334155" stroke-dasharray="4 3" />
        <g transform="translate(230, 196)">
          <rect x="-56" y="-13" width="112" height="26" rx="4" fill="#0f172a" stroke="#475569" stroke-width="1" />
          {/* Primary & secondary coil arcs */}
          <path d="M -38 -6 Q -32 -12 -26 -6 Q -20 -12 -14 -6 Q -8 -12 -2 -6" fill="none" stroke={hotColor} stroke-width="1.4" />
          <line x1="-38" y1="-2" x2="-2" y2="-2" stroke="#cbd5e1" stroke-width="1" />
          <line x1="-38" y1="1.5" x2="-2" y2="1.5" stroke="#cbd5e1" stroke-width="1" />
          <path d="M -38 6 Q -32 12 -26 6 Q -20 12 -14 6 Q -8 12 -2 6" fill="none" stroke={ctrlColor} stroke-width="1.4" />
          <text x="26" y="-2" text-anchor="middle" font-size="6.5" fill="#e2e8f0" font-weight="bold">T1 40VA</text>
          <text x="26" y="7" text-anchor="middle" font-size="5.8" fill={ctrlColor}>240 / 24 VAC</text>
        </g>

        {/* 24 VAC Class 2 Control Rails */}
        <text x="230" y="226" text-anchor="middle" font-size="7.5" fill={ctrlColor} font-family="monospace" font-weight="bold">
          24 VAC CLASS 2 CONTROL CIRCUIT (3A FUSED)
        </text>
        <line x1="36" y1="234" x2="36" y2="306" stroke={ctrlColor} stroke-width="2.2" />
        <line x1="424" y1="234" x2="424" y2="306" stroke={ctrlColor} stroke-width="2.2" />
        <text x="36" y="230" text-anchor="middle" font-size="8.5" fill={ctrlColor} font-weight="bold">R</text>
        <text x="424" y="230" text-anchor="middle" font-size="8.5" fill={ctrlColor} font-weight="bold">C</text>

        {/* RUNG 103: FU1 (3A S-Wave) -> TSTAT Y -> HPS -> LPS -> CC1 Coil -> C */}
        <text x="14" y="274" font-size="7" fill="#64748b" font-family="monospace">103</text>
        <line x1="36" y1="270" x2="72" y2="270" stroke={traceOn ? ctrlColor : offColor} stroke-width="2" />
        {wireTag(54, 265, 'RD', '#fca5a5')}
        {/* FU1 3A ANSI S-wave Fuse */}
        <g style={{ cursor: 'pointer' }} onClick={() => onFocusComponent('electrical')}>
          <rect x="72" y="261" width="38" height="18" rx="4" fill={e.fuseIntact ? '#4c1d95' : '#27272a'} stroke={e.fuseIntact ? '#d8b4fe' : '#ef4444'} stroke-width="1.5" />
          <path d="M 78 270 Q 84 263 91 270 Q 98 277 104 270" fill="none" stroke={e.fuseIntact ? '#f3e8ff' : '#ef4444'} stroke-width="1.8" stroke-dasharray={e.fuseIntact ? undefined : '2 2'} />
          <text x="91" y="256" text-anchor="middle" font-size="6.8" fill="#d8b4fe" font-weight="bold">FU1 3A</text>
        </g>

        <line x1="110" y1="270" x2="146" y2="270" stroke={traceOn && fuseLive ? ctrlColor : offColor} stroke-width="2" />
        {wireTag(128, 265, 'YL', '#fde047')}
        {/* TSTAT Y */}
        <g>
          <line x1="146" y1="270" x2="174" y2={e.thermostatCallY ? '270' : '256'} stroke={e.thermostatCallY ? '#22c55e' : '#f8fafc'} stroke-width="2.2" />
          <polyline points="154,270 160,262 166,270" fill="none" stroke="#fde047" stroke-width="1" opacity="0.6" />
          <circle cx="146" cy="270" r="2" fill="#e2e8f0" />
          <circle cx="174" cy="270" r="2" fill="#e2e8f0" />
          <text x="160" y="251" text-anchor="middle" font-size="6.8" fill="#fde047" font-weight="bold">TSTAT Y</text>
        </g>

        <line x1="174" y1="270" x2="210" y2="270" stroke={traceOn && yLive ? ctrlColor : offColor} stroke-width="2" />
        {wireTag(192, 265, 'OR', '#fdba74')}
        {/* HPS (610 PSI) */}
        <g style={{ cursor: 'pointer' }} onClick={() => onFocusComponent('valves')}>
          <line x1="210" y1="270" x2="238" y2={e.hpsClosed ? '270' : '256'} stroke={e.hpsClosed ? '#22c55e' : '#ef4444'} stroke-width="2.2" />
          <circle cx="210" cy="270" r="2" fill="#e2e8f0" />
          <circle cx="238" cy="270" r="2" fill="#e2e8f0" />
          <path d="M 224 270 L 224 281 M 219 281 L 229 281" stroke={e.hpsClosed ? '#86efac' : '#fca5a5'} stroke-width="1.2" />
          <text x="224" y="251" text-anchor="middle" font-size="6.5" fill={e.hpsClosed ? '#86efac' : '#fca5a5'} font-weight="bold">HPS 610</text>
        </g>

        <line x1="238" y1="270" x2="274" y2="270" stroke={traceOn && hpsLive ? ctrlColor : offColor} stroke-width="2" />
        {wireTag(256, 265, 'OR', '#fdba74')}
        {/* LPS (48 PSI) */}
        <g style={{ cursor: 'pointer' }} onClick={() => onFocusComponent('valves')}>
          <line x1="274" y1="270" x2="302" y2={e.lpsClosed ? '270' : '256'} stroke={e.lpsClosed ? '#22c55e' : '#ef4444'} stroke-width="2.2" />
          <circle cx="274" cy="270" r="2" fill="#e2e8f0" />
          <circle cx="302" cy="270" r="2" fill="#e2e8f0" />
          <path d="M 288 270 L 288 281 M 283 281 L 293 281" stroke={e.lpsClosed ? '#86efac' : '#fca5a5'} stroke-width="1.2" />
          <text x="288" y="251" text-anchor="middle" font-size="6.5" fill={e.lpsClosed ? '#86efac' : '#fca5a5'} font-weight="bold">LPS 48</text>
        </g>

        <line
          x1="302" y1="270" x2="344" y2="270"
          stroke={traceOn && ctrlLive ? '#22c55e' : offColor}
          stroke-width="2"
          stroke-dasharray={flowAnim(traceOn && ctrlLive)}
        >
          {traceOn && ctrlLive && (
            <animate attributeName="stroke-dashoffset" values="14;0" dur="0.8s" repeatCount="indefinite" />
          )}
        </line>
        {wireTag(323, 265, 'OR', '#fdba74')}

        {/* CC1 Coil */}
        <g style={{ cursor: 'pointer' }} onClick={() => onFocusComponent('electrical')}>
          <circle cx="362" cy="270" r="18" fill={e.contactorClosed ? 'rgba(34,197,94,0.2)' : '#1e293b'} stroke={e.contactorClosed ? '#22c55e' : '#eab308'} stroke-width="2" />
          <text x="362" y="268" text-anchor="middle" font-size="7.5" fill="#fff" font-weight="bold">CC1</text>
          <text x="362" y="276" text-anchor="middle" font-size="6" fill="#fde047">{e.coilVoltsVac.toFixed(0)}V</text>
          <text x="362" y="296" text-anchor="middle" font-size="5.5" fill="#94a3b8" font-family="monospace">REF 100</text>
        </g>

        <line x1="380" y1="270" x2="424" y2="270" stroke={traceOn && ctrlLive ? ctrlColor : offColor} stroke-width="2" />
        {wireTag(402, 265, 'BR', '#d6b49d')}

        {/* 24V Interactive Probe Dots */}
        {nodeDot(54, 270, 'SEC_R', 'R', 13)}
        {nodeDot(128, 270, 'SEC_FUSE_OUT', 'FO', 13)}
        {nodeDot(192, 270, 'TSTAT_Y', 'Y', 13)}
        {nodeDot(256, 270, 'HPS_OUT', 'HO', 13)}
        {nodeDot(326, 270, 'COIL_A', 'CA', 13)}
        {nodeDot(402, 270, 'SEC_C', 'C', 13)}

        {/* Color Code Legend Bar */}
        <line x1="16" y1="316" x2="444" y2="316" stroke="#1e293b" stroke-width="1" />
        <text x="230" y="331" text-anchor="middle" font-size="6.8" fill="#94a3b8" font-family="monospace">
          BK=BLACK   RD=RED   YL=YELLOW   BL=BLUE   PR=PURPLE   OR=ORANGE   BR=BROWN
        </text>
        <text x="230" y="343" text-anchor="middle" font-size="6.5" fill="#fbbf24" font-family="monospace">
          1P+SHUNT NOTE: L2 SHUNTS DIRECTLY TO T2 &amp; CAP C — ALWAYS VERIFY DEAD WITH METER
        </text>
      </svg>

      {snapshot.ticket.ticketId !== 'OB-01' &&
        (snapshot.ticket.ticketId === 'LAB-03' ||
          snapshot.mode === 'sandbox' ||
          !snapshot.ticket.isOnboarding) && (
        <div style={{ marginTop: '6px', fontSize: '10px', color: '#94a3b8', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '4px' }}>
          <span>Ghost Node: {e.ghostNodeVac10M.toFixed(1)}V (10MΩ) / {e.ghostNodeVacLoZ.toFixed(2)}V (LoZ)</span>
          <button
            style={{ fontSize: '10px', padding: '2px 6px' }}
            onClick={() => onProbePair('GHOST_FLOAT', 'GND')}
          >
            Probe Ghost Trap
          </button>
        </div>
      )}
    </div>
  );
}
