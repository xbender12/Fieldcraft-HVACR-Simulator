import { WALKIN_DIAGNOSTIC_THRESHOLDS, WalkinSnapshot } from '@hvac/schema';

interface ModalProps {
  walkin?: WalkinSnapshot;
  refrigerant?: string;
  onClose: () => void;
}

export function CoolerPocketCardContent({
  compact = false,
  walkin,
  refrigerant = 'R-404A'
}: {
  compact?: boolean;
  walkin?: WalkinSnapshot;
  refrigerant?: string;
}) {
  const t = WALKIN_DIAGNOSTIC_THRESHOLDS;
  const rows: Array<{ ref: keyof typeof t.lpcHpcPsig; glide: string; note: string }> = [
    { ref: 'R-404A', glide: '~1°F (Low)', note: 'Liquid charge preferred' },
    { ref: 'R-448A', glide: '~10.1°F (High)', note: 'STRICT Liquid-Only • Dew SH / Bub SC' },
    { ref: 'R-449A', glide: '~9.1°F (High)', note: 'STRICT Liquid-Only • Dew SH / Bub SC' },
    { ref: 'R-134a', glide: '0°F (Pure)', note: 'Lower operating pressures' }
  ];

  return (
    <div
      style={{
        display: 'grid',
        gap: compact ? '8px' : '12px',
        fontSize: compact ? '12px' : '13px',
        color: '#e2e8f0',
        maxWidth: '100%',
        overflowX: 'hidden'
      }}
    >
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))',
          gap: '8px'
        }}
      >
        <div style={{ background: '#0f172a', border: '1px solid #334155', borderRadius: '8px', padding: '8px' }}>
          <div style={{ fontSize: '10px', color: '#94a3b8', textTransform: 'uppercase' }}>Box Target</div>
          <div style={{ fontWeight: 700, color: '#38bdf8' }}>
            {t.boxTempRangeF[0]}–{t.boxTempRangeF[1]}°F
          </div>
          {walkin && <div style={{ fontSize: '11px', color: '#cbd5e1' }}>Live: {walkin.boxTempF}°F</div>}
        </div>
        <div style={{ background: '#0f172a', border: '1px solid #334155', borderRadius: '8px', padding: '8px' }}>
          <div style={{ fontSize: '10px', color: '#94a3b8', textTransform: 'uppercase' }}>Coil TD / SST</div>
          <div style={{ fontWeight: 700, color: '#4ade80' }}>
            {t.evapTdTargetF}°F TD (~25–28°F)
          </div>
          {walkin && (
            <div style={{ fontSize: '11px', color: '#cbd5e1' }}>
              Live:{' '}
              {walkin.pumpDownState === 'pumped_down'
                ? 'Pumped Down'
                : walkin.pumpDownState === 'off'
                  ? 'Off'
                  : walkin.pumpDownState === 'defrost'
                    ? 'Defrost'
                    : `${walkin.evapTdF}°F TD`}
            </div>
          )}
        </div>
        <div style={{ background: '#0f172a', border: '1px solid #334155', borderRadius: '8px', padding: '8px' }}>
          <div style={{ fontSize: '10px', color: '#94a3b8', textTransform: 'uppercase' }}>TXV Superheat (Dew)</div>
          <div style={{ fontWeight: 700, color: '#fbbf24' }}>
            {t.superheatRangeF[0]}–{t.superheatRangeF[1]}°F
          </div>
        </div>
        <div style={{ background: '#0f172a', border: '1px solid #334155', borderRadius: '8px', padding: '8px' }}>
          <div style={{ fontSize: '10px', color: '#94a3b8', textTransform: 'uppercase' }}>Subcooling (Bubble)</div>
          <div style={{ fontWeight: 700, color: '#a78bfa' }}>
            {t.subcoolingRangeF[0]}–{t.subcoolingRangeF[1]}°F
          </div>
        </div>
      </div>

      <div style={{ background: '#0f172a', border: '1px solid #334155', borderRadius: '8px', padding: '10px' }}>
        <div style={{ fontWeight: 700, marginBottom: '6px', color: '#f8fafc' }}>
          LPC / HPC Pump-Down Controls ({refrigerant} active)
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11.5px' }}>
            <thead>
              <tr style={{ color: '#94a3b8', borderBottom: '1px solid #334155', textAlign: 'left' }}>
                <th style={{ padding: '4px 6px' }}>Refrig</th>
                <th style={{ padding: '4px 6px' }}>LPC Out/In</th>
                <th style={{ padding: '4px 6px' }}>HPC Cut/Rst</th>
                <th style={{ padding: '4px 6px' }}>Glide</th>
                <th style={{ padding: '4px 6px' }}>Charge Rule</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const s = t.lpcHpcPsig[r.ref];
                const active = r.ref === refrigerant;
                return (
                  <tr
                    key={r.ref}
                    style={{
                      background: active ? 'rgba(56, 189, 248, 0.14)' : 'transparent',
                      borderBottom: '1px solid #1e293b'
                    }}
                  >
                    <td style={{ padding: '5px 6px', fontWeight: 700, color: active ? '#38bdf8' : '#f8fafc' }}>
                      {r.ref}
                    </td>
                    <td style={{ padding: '5px 6px', fontFamily: 'ui-monospace, monospace' }}>
                      {s.cutOut} / {s.cutIn}
                    </td>
                    <td style={{ padding: '5px 6px', fontFamily: 'ui-monospace, monospace' }}>
                      {s.hpcCutOut} / {s.hpcReset}
                    </td>
                    <td style={{ padding: '5px 6px' }}>{r.glide}</td>
                    <td style={{ padding: '5px 6px', color: '#cbd5e1' }}>{r.note}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div style={{ background: '#0f172a', border: '1px solid #334155', borderRadius: '8px', padding: '10px', lineHeight: 1.45 }}>
        <div style={{ fontWeight: 700, marginBottom: '4px', color: '#f8fafc' }}>
          Pump-Down &amp; Field Checks
        </div>
        <ul style={{ margin: 0, paddingLeft: '18px', color: '#cbd5e1', display: 'grid', gap: '3px' }}>
          <li><strong>Pump-Down Sequence:</strong> Box hits setpoint → Room Stat opens → Solenoid closes → Compressor pulls suction down to LPC cut-out → Contactor drops out.</li>
          <li><strong>Off-Cycle Defrost:</strong> Every {t.defrostIntervalMin / 60} hrs for {t.defrostDurationMin} min — Paragon 8145 kills solenoid (T4) while evap fans keep circulating to melt frost.</li>
          <li><strong>Filter-Drier ΔT:</strong> Healthy &lt; 1°F; restricted &gt; {t.drierDeltaTWarnF}°F (cold downstream + flashing sight glass + high subcooling).</li>
          <li><strong>Sight Glass:</strong> Clear when properly charged; flashing bubbles = low charge OR liquid-line restriction.</li>
        </ul>
      </div>
    </div>
  );
}

export function CoolerPocketCardModal({ walkin, refrigerant, onClose }: ModalProps) {
  return (
    <div class="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Walk-In Cooler Pocket Reference Card">
      <div
        class="modal-card"
        style={{ maxWidth: '640px', width: 'calc(100vw - 24px)', maxHeight: '86vh', overflowY: 'auto' }}
        onClick={(ev) => ev.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', gap: '10px' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '16px', color: '#f8fafc' }}>🧊 Med-Temp Walk-In Cooler Pocket Card</h3>
            <div style={{ fontSize: '11.5px', color: '#94a3b8' }}>Pump-Down Controls • R-404A / R-448A / R-449A / R-134a</div>
          </div>
          <button type="button" class="btn-mini" onClick={onClose} aria-label="Close Cooler Pocket Card">
            Close
          </button>
        </div>
        <CoolerPocketCardContent walkin={walkin} refrigerant={refrigerant} />
      </div>
    </div>
  );
}
