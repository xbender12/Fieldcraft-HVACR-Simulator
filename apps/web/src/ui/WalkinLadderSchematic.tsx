import { SimSnapshot } from '@hvac/schema';

interface Props {
  snapshot: SimSnapshot;
  colorblind: boolean;
  tapProbeTarget: 'red' | 'black';
  onProbeNode: (nodeId: string, which?: 'red' | 'black') => void;
  onProbePair: (redNode: string, blackNode: string) => void;
}

interface NodePin {
  id: string;
  label: string;
  x: number;
  y: number;
  anchor?: 'start' | 'middle' | 'end';
  dy?: number;
}

const ZONE1_NODES: NodePin[] = [
  { id: 'DISC_L1', label: 'DISC_L1', x: 64, y: 74, dy: -12 },
  { id: 'CON_L1', label: 'CON_L1', x: 185, y: 74, dy: -12 },
  { id: 'HPC_IN', label: 'HPC_IN', x: 268, y: 74, dy: -12 },
  { id: 'HPC_OUT', label: 'HPC_OUT', x: 344, y: 74, dy: -12 },
  { id: 'LPC_IN', label: 'LPC_IN', x: 422, y: 74, dy: -12 },
  { id: 'LPC_OUT', label: 'LPC_OUT', x: 498, y: 74, dy: -12 },
  { id: 'CON_COIL_A', label: 'COIL_A', x: 582, y: 74, dy: -12 },
  { id: 'CON_COIL_B', label: 'COIL_B', x: 682, y: 74, dy: -12 },
  { id: 'CON_L2', label: 'CON_L2', x: 774, y: 74, dy: -12 },
  { id: 'CON_T1', label: 'CON_T1', x: 240, y: 152, dy: -12 },
  { id: 'COMP_C', label: 'COMP_C', x: 365, y: 152, dy: -12 },
  { id: 'COMP_R', label: 'COMP_R', x: 485, y: 152, dy: -12 },
  { id: 'COMP_S', label: 'COMP_S', x: 425, y: 196, dy: 18 },
  { id: 'START_CAP_1', label: 'SCAP_1', x: 556, y: 196, dy: 18 },
  { id: 'START_CAP_2', label: 'SCAP_2', x: 642, y: 196, dy: 18 },
  { id: 'CON_T2', label: 'CON_T2', x: 720, y: 152, dy: -12 },
  { id: 'CFAN_1', label: 'CFAN_1', x: 365, y: 246, dy: 18 },
  { id: 'CFAN_2', label: 'CFAN_2', x: 555, y: 246, dy: 18 },
  { id: 'GND', label: 'GND', x: 64, y: 246, dy: 18 }
];

const ZONE2_NODES: NodePin[] = [
  { id: 'TIMER_1', label: 'T1 (L1)', x: 86, y: 344, dy: -12 },
  { id: 'TIMER_N', label: 'TN (L2)', x: 205, y: 344, dy: -12 },
  { id: 'TIMER_4', label: 'T4 (COOL)', x: 325, y: 344, dy: -12 },
  { id: 'TIMER_3', label: 'T3 (DEFR)', x: 325, y: 400, dy: 18 },
  { id: 'TSTAT_1', label: 'TSTAT_1', x: 446, y: 344, dy: -12 },
  { id: 'TSTAT_2', label: 'TSTAT_2', x: 536, y: 344, dy: -12 },
  { id: 'SOL_1', label: 'SOL_1', x: 626, y: 344, dy: -12 },
  { id: 'SOL_2', label: 'SOL_2', x: 720, y: 344, dy: -12 },
  { id: 'EFAN_1', label: 'EFAN_1', x: 446, y: 430, dy: 18 },
  { id: 'EFAN_2', label: 'EFAN_2', x: 626, y: 430, dy: 18 }
];

/**
 * Interactive 2-Zone Commercial Walk-In Cooler Ladder Schematic (208/240 VAC Pump-Down):
 * - Zone 1 (Rooftop/Top-Mount Condensing Unit): Disconnect -> HPC -> LPC -> Contactor Coil -> Comp/Start Kit/Cond Fan
 * - Zone 2 (Indoor Box Controls & Evap): Paragon 8145 Defrost Clock (1/N/3/4) -> Room Stat -> Solenoid + Evap Fans
 */
export function WalkinLadderSchematic({
  snapshot,
  colorblind,
  tapProbeTarget,
  onProbeNode,
  onProbePair
}: Props) {
  const e = snapshot.electrical;
  const w = snapshot.walkin;
  const m = e.meterReading;
  const hotStroke = colorblind ? '#e69f00' : '#ef4444';
  const neuStroke = colorblind ? '#56b4e9' : '#38bdf8';
  const deadStroke = '#475569';
  const wireLive = e.disconnectClosed;
  const coilLive = wireLive && Boolean(w?.hpcClosed) && Boolean(w?.lpcClosed);
  const compLive = wireLive && e.contactorClosed;
  const solLive = Boolean(w?.solenoidEnergized);

  const renderNode = (pin: NodePin) => {
    const isRed = m.redNode === pin.id;
    const isBlk = m.blackNode === pin.id;
    const fill = isRed ? '#ef4444' : isBlk ? '#0f172a' : '#1e293b';
    const stroke = isRed ? '#fecaca' : isBlk ? '#cbd5e1' : '#94a3b8';
    return (
      <g
        key={pin.id}
        role="button"
        tabIndex={0}
        aria-label={`Probe ${pin.id}`}
        style={{ cursor: 'pointer' }}
        onClick={() => onProbeNode(pin.id, tapProbeTarget)}
        onKeyDown={(ev) => {
          if (ev.key === 'Enter' || ev.key === ' ') {
            ev.preventDefault();
            onProbeNode(pin.id, tapProbeTarget);
          }
        }}
      >
        <circle cx={pin.x} cy={pin.y} r={isRed || isBlk ? 8 : 6.5} fill={fill} stroke={stroke} strokeWidth={2} />
        <text
          x={pin.x}
          y={pin.y + (pin.dy ?? -12)}
          textAnchor={pin.anchor ?? 'middle'}
          fill={isRed ? '#fca5a5' : isBlk ? '#e2e8f0' : '#cbd5e1'}
          fontSize="10"
          fontFamily="ui-monospace, SFMono-Regular, monospace"
          fontWeight={isRed || isBlk ? 700 : 500}
        >
          {pin.label}
        </text>
      </g>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '8px',
          fontSize: '12px',
          color: '#cbd5e1'
        }}
      >
        <span>
          Pump-Down State:{' '}
          <strong style={{ color: w?.pumpDownState === 'cooling' ? '#4ade80' : '#fbbf24' }}>
            {(w?.pumpDownState ?? 'off').replace('_', ' ').toUpperCase()}
          </strong>{' '}
          • {snapshot.refrigerant} • Box {w?.boxTempF ?? '--'}°F / Coil {w?.coilTempF ?? '--'}°F
        </span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          <button type="button" class="btn-mini" onClick={() => onProbePair('SOL_1', 'SOL_2')}>
            Probe SOL_1↔SOL_2
          </button>
          <button type="button" class="btn-mini" onClick={() => onProbePair('TSTAT_1', 'TSTAT_2')}>
            Probe TSTAT_1↔2
          </button>
          <button type="button" class="btn-mini" onClick={() => onProbePair('CON_L1', 'CON_T1')}>
            Probe Contactor Drop
          </button>
          <button type="button" class="btn-mini" onClick={() => onProbePair('HPC_IN', 'HPC_OUT')}>
            Probe HPC
          </button>
        </div>
      </div>

      <svg
        viewBox="0 0 840 475"
        style={{
          width: '100%',
          height: 'auto',
          background: '#0b1220',
          borderRadius: '10px',
          border: '1px solid #1e293b'
        }}
      >
        {/* Zone 1 Frame */}
        <rect x="20" y="16" width="800" height="260" rx="8" fill="#0f172a" stroke="#334155" strokeWidth="1.2" />
        <text x="34" y="36" fill="#38bdf8" fontSize="11" fontWeight="700" fontFamily="ui-sans-serif, sans-serif">
          ZONE 1 — ROOFTOP / TOP-MOUNT CONDENSING UNIT (208/240 VAC SINGLE-PHASE)
        </text>

        {/* Control Safety Loop */}
        <line x1="64" y1="74" x2="268" y2="74" stroke={wireLive ? hotStroke : deadStroke} strokeWidth="2.5" />
        <line x1="268" y1="74" x2="344" y2="74" stroke={w?.hpcClosed ? (wireLive ? hotStroke : '#64748b') : '#f43f5e'} strokeWidth="2.5" strokeDasharray={w?.hpcClosed ? undefined : '5 4'} />
        <line x1="344" y1="74" x2="422" y2="74" stroke={wireLive && w?.hpcClosed ? hotStroke : deadStroke} strokeWidth="2.5" />
        <line x1="422" y1="74" x2="498" y2="74" stroke={w?.lpcClosed ? (wireLive && w?.hpcClosed ? hotStroke : '#64748b') : '#fbbf24'} strokeWidth="2.5" strokeDasharray={w?.lpcClosed ? undefined : '5 4'} />
        <line x1="498" y1="74" x2="582" y2="74" stroke={coilLive ? hotStroke : deadStroke} strokeWidth="2.5" />
        <rect x="596" y="60" width="72" height="28" rx="6" fill={coilLive ? '#14532d' : '#1e293b'} stroke={coilLive ? '#4ade80' : '#64748b'} strokeWidth="2" />
        <text x="632" y="78" textAnchor="middle" fill="#e2e8f0" fontSize="10" fontWeight="700">CON COIL</text>
        <line x1="582" y1="74" x2="596" y2="74" stroke={coilLive ? hotStroke : deadStroke} strokeWidth="2.5" />
        <line x1="668" y1="74" x2="774" y2="74" stroke={wireLive ? neuStroke : deadStroke} strokeWidth="2.5" />

        {/* Compressor + Start Kit Branch */}
        <line x1="185" y1="74" x2="185" y2="152" stroke={wireLive ? hotStroke : deadStroke} strokeWidth="2" />
        <line x1="185" y1="152" x2="240" y2="152" stroke={wireLive ? hotStroke : deadStroke} strokeWidth="2" />
        <line x1="240" y1="152" x2="365" y2="152" stroke={compLive ? hotStroke : deadStroke} strokeWidth="2.5" />
        <rect x="380" y="136" width="90" height="32" rx="14" fill={compLive ? '#14532d' : '#1e293b'} stroke={compLive ? '#4ade80' : '#64748b'} strokeWidth="2" />
        <text x="425" y="156" textAnchor="middle" fill="#f8fafc" fontSize="10" fontWeight="700">
          COMP ({e.compCurrentAmps.toFixed(1)}A)
        </text>
        <line x1="485" y1="152" x2="720" y2="152" stroke={compLive ? neuStroke : deadStroke} strokeWidth="2.5" />
        <line x1="720" y1="152" x2="774" y2="152" stroke={wireLive ? neuStroke : deadStroke} strokeWidth="2" />
        <line x1="774" y1="74" x2="774" y2="152" stroke={wireLive ? neuStroke : deadStroke} strokeWidth="2" />

        {/* Start Kit */}
        <line x1="425" y1="168" x2="425" y2="196" stroke={compLive ? '#f59e0b' : deadStroke} strokeWidth="2" />
        <line x1="425" y1="196" x2="556" y2="196" stroke={compLive ? '#f59e0b' : deadStroke} strokeWidth="2" />
        <rect x="570" y="182" width="58" height="28" rx="4" fill="#1e293b" stroke="#f59e0b" strokeWidth="1.5" />
        <text x="599" y="200" textAnchor="middle" fill="#fcd34d" fontSize="9.5" fontWeight="700">25 µF</text>
        <line x1="642" y1="196" x2="684" y2="196" stroke={compLive ? neuStroke : deadStroke} strokeWidth="2" />
        <line x1="684" y1="152" x2="684" y2="196" stroke={compLive ? neuStroke : deadStroke} strokeWidth="2" />

        {/* Condenser Fan */}
        <line x1="240" y1="152" x2="240" y2="246" stroke={compLive ? hotStroke : deadStroke} strokeWidth="2" />
        <line x1="240" y1="246" x2="365" y2="246" stroke={compLive ? hotStroke : deadStroke} strokeWidth="2" />
        <rect x="380" y="230" width="160" height="32" rx="14" fill={w?.condFanRunning ? '#14532d' : '#1e293b'} stroke={w?.condFanRunning ? '#4ade80' : '#64748b'} strokeWidth="2" />
        <text x="460" y="250" textAnchor="middle" fill="#f8fafc" fontSize="10" fontWeight="700">
          COND FAN ({e.fanCurrentAmps.toFixed(1)}A)
        </text>
        <line x1="555" y1="246" x2="720" y2="246" stroke={compLive ? neuStroke : deadStroke} strokeWidth="2" />
        <line x1="720" y1="152" x2="720" y2="246" stroke={compLive ? neuStroke : deadStroke} strokeWidth="2" />

        {/* Zone 2 Frame */}
        <rect x="20" y="294" width="800" height="166" rx="8" fill="#0f172a" stroke="#334155" strokeWidth="1.2" />
        <text x="34" y="314" fill="#a78bfa" fontSize="11" fontWeight="700" fontFamily="ui-sans-serif, sans-serif">
          ZONE 2 — INDOOR BOX CONTROLS &amp; EVAPORATOR (PARAGON 8145 OFF-CYCLE DEFROST)
        </text>

        {/* Defrost Clock -> Room Stat -> Solenoid */}
        <line x1="86" y1="344" x2="205" y2="344" stroke={wireLive ? hotStroke : deadStroke} strokeWidth="2.5" />
        <rect x="114" y="352" width="102" height="22" rx="4" fill={w?.defrostMotorRunning ? '#312e81' : '#1e293b'} stroke={w?.defrostMotorRunning ? '#818cf8' : '#64748b'} strokeWidth="1.5" />
        <text x="165" y="367" textAnchor="middle" fill="#e0e7ff" fontSize="9.5" fontWeight="700">
          8145 CLOCK {w?.defrostActive ? '(DEFR)' : '(COOL)'}
        </text>
        <line x1="205" y1="344" x2="325" y2="344" stroke={wireLive && !w?.defrostActive ? hotStroke : deadStroke} strokeWidth="2.5" />
        <line x1="205" y1="344" x2="265" y2="400" stroke={wireLive && w?.defrostActive ? '#fbbf24' : deadStroke} strokeWidth="2" strokeDasharray="4 3" />
        <line x1="265" y1="400" x2="325" y2="400" stroke={wireLive && w?.defrostActive ? '#fbbf24' : deadStroke} strokeWidth="2" />
        <line x1="325" y1="344" x2="446" y2="344" stroke={wireLive && !w?.defrostActive ? hotStroke : deadStroke} strokeWidth="2.5" />
        <line x1="446" y1="344" x2="536" y2="344" stroke={solLive ? '#4ade80' : '#f43f5e'} strokeWidth="2.5" strokeDasharray={w?.roomStatCalling ? undefined : '5 4'} />
        <line x1="536" y1="344" x2="626" y2="344" stroke={solLive ? hotStroke : deadStroke} strokeWidth="2.5" />
        <rect x="640" y="330" width="66" height="28" rx="6" fill={solLive ? '#14532d' : '#1e293b'} stroke={solLive ? '#4ade80' : '#64748b'} strokeWidth="2" />
        <text x="673" y="348" textAnchor="middle" fill="#f8fafc" fontSize="10" fontWeight="700">SOL COIL</text>
        <line x1="706" y1="344" x2="720" y2="344" stroke={wireLive ? neuStroke : deadStroke} strokeWidth="2.5" />

        {/* Evap Fans */}
        <line x1="86" y1="344" x2="86" y2="430" stroke={wireLive ? hotStroke : deadStroke} strokeWidth="2" />
        <line x1="86" y1="430" x2="446" y2="430" stroke={wireLive ? hotStroke : deadStroke} strokeWidth="2" />
        <rect x="462" y="414" width="148" height="32" rx="14" fill={w?.evapFanRunning ? '#14532d' : '#1e293b'} stroke={w?.evapFanRunning ? '#4ade80' : '#64748b'} strokeWidth="2" />
        <text x="536" y="434" textAnchor="middle" fill="#f8fafc" fontSize="10" fontWeight="700">
          EVAP FANS ({w?.evapFanRunning ? 'ON' : 'OFF'})
        </text>
        <line x1="626" y1="430" x2="720" y2="430" stroke={wireLive ? neuStroke : deadStroke} strokeWidth="2" />
        <line x1="720" y1="344" x2="720" y2="430" stroke={wireLive ? neuStroke : deadStroke} strokeWidth="2" />

        {/* Labels for inline switches */}
        <text x="306" y="92" textAnchor="middle" fill="#94a3b8" fontSize="9">HPC ({w?.hpcClosed ? 'CL' : 'OPEN'})</text>
        <text x="460" y="92" textAnchor="middle" fill="#94a3b8" fontSize="9">LPC ({w?.lpcClosed ? 'CL' : 'OPEN'})</text>
        <text x="491" y="362" textAnchor="middle" fill="#94a3b8" fontSize="9">STAT ({w?.roomStatCalling ? 'CALL' : 'SAT'})</text>

        {/* Interactive Clickable Terminal Pins */}
        {ZONE1_NODES.map(renderNode)}
        {ZONE2_NODES.map(renderNode)}
      </svg>
    </div>
  );
}
