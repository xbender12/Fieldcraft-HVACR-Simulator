import { FryerSnapshot, PITCO_DIAGNOSTIC_THRESHOLDS } from '@hvac/schema';

const T = PITCO_DIAGNOSTIC_THRESHOLDS;

interface ContentProps {
  fryer?: FryerSnapshot;
  compact?: boolean;
}

/**
 * Shared Hot-Side (Pitco SG14) reference content sourced 100% from
 * `PITCO_DIAGNOSTIC_THRESHOLDS` (`@hvac/schema`) so the quick-pop toolbar card
 * and Service Tablet Pocket Card #6 can never drift out of sync.
 */
export function HotSidePocketCardContent({ fryer, compact = false }: ContentProps) {
  const soapDue = Boolean(fryer?.gasFittingsDisturbed && !fryer?.gasLeakSoapChecked);

  return (
    <div class={`hot-card-content ${compact ? 'compact' : ''}`.trim()}>
      {/* 1. 750 mV Thermopile Math */}
      <div class="hot-card-section">
        <div class="hot-card-section-title">750 mV Thermopile &amp; Loop Math</div>
        <div class="pocket-formulas hot-card-formulas">
          <div>
            <b>OC (TP↔TH-TP):</b> <span>{T.thermopileOcMinMv}–{T.thermopileOcMaxMv} mV DC (nom {T.thermopileNominalMv} mV)</span>
          </div>
          <div>
            <b>Loaded (Main ON):</b> <span>≥ {T.thermopileLoadedHealthyMv} mV healthy</span>
          </div>
          <div>
            <b>Pilot Hold / Pull-In:</b> <span>≥ {T.pilotHoldMinMv} mV hold • ≥ {T.mainValvePullInMinMv} mV pull-in</span>
          </div>
          <div>
            <b>Coils (Isolated):</b> <span>{T.pilotCoilOhm.toFixed(1)} Ω pilot • {T.mainCoilOhm.toFixed(1)} Ω main (TH↔TH-TP)</span>
          </div>
        </div>
        <ul class="pocket-notes">
          <li>
            <b>Closed Switch Drop:</b> <code>&lt; {T.healthySwitchDropMaxMv} mV</code> clean
          </li>
          <li>
            <b>High Resistance:</b> <code>&gt; {T.corrodedSwitchDropWarnMv} mV</code> = corroded spades
          </li>
          <li>
            <b>Open Switch:</b> reads full OC (<code>&gt; {T.mainValvePullInMinMv} mV</code>+) across switch
          </li>
        </ul>
      </div>

      {/* 2. NFPA 54 Gas & Leak Reference */}
      <div class="hot-card-section">
        <div class="hot-card-section-title">NFPA 54 Gas &amp; Leak Check</div>
        <div class="hot-card-kv-grid">
          <div class="hot-card-kv">
            <span class="hot-card-kv-label">NG Manifold</span>
            <b>{T.ngManifoldInWc.toFixed(1)}&quot; W.C.</b>
          </div>
          <div class="hot-card-kv">
            <span class="hot-card-kv-label">LP Manifold</span>
            <b>{T.lpManifoldInWc.toFixed(1)}&quot; W.C.</b>
          </div>
          <div class="hot-card-kv">
            <span class="hot-card-kv-label">Burner Input</span>
            <b>{T.burnerBtuHr.toLocaleString()} BTU/hr</b>
          </div>
        </div>
        <ul class="pocket-notes">
          <li>
            <b>Mandatory Leak Test:</b> Apply non-corrosive soap solution (<b>Big Blu [4]</b>) on every disturbed gas-valve union or fitting.
          </li>
          <li>
            <b>Pilot Flame:</b> Crisp blue cone enveloping top 3/8&quot;–1/2&quot; of thermopile.
          </li>
        </ul>
      </div>

      {/* 3. Oil Thermal & Closeout Checklist */}
      <div class="hot-card-section">
        <div class="hot-card-section-title">Oil Thermal &amp; Closeout Checklist</div>
        <div class="hot-card-kv-grid">
          <div class="hot-card-kv">
            <span class="hot-card-kv-label">Dial Range</span>
            <b>{T.operatingDialMinF}–{T.operatingDialMaxF}°F</b>
          </div>
          <div class="hot-card-kv">
            <span class="hot-card-kv-label">Smoke Point</span>
            <b>{T.oilSmokeStartF}°F</b>
          </div>
          <div class="hot-card-kv">
            <span class="hot-card-kv-label">Hi-Limit Trip / Reset</span>
            <b>{T.hiLimitTripF}°F / &lt; {T.hiLimitResetBelowF}°F</b>
          </div>
        </div>
        {fryer ? (
          <div class="hot-card-checklist" data-testid="hot-card-checklist">
            <div class={`hot-card-check ${fryer.gasSupplyOpen && fryer.gasKnob === 'ON' ? 'ok' : 'warn'}`}>
              <span>{fryer.gasSupplyOpen && fryer.gasKnob === 'ON' ? '✓' : '○'}</span>
              <span>Gas Supply: {fryer.gasSupplyOpen ? 'ON' : 'OFF'} • Knob: {fryer.gasKnob}</span>
            </div>
            <div class={`hot-card-check ${fryer.pilotLit ? 'ok' : 'warn'}`}>
              <span>{fryer.pilotLit ? '✓' : '○'}</span>
              <span>Standing Pilot: {fryer.pilotLit ? 'LIT' : 'OUT'} ({fryer.oilTempF.toFixed(0)}°F oil)</span>
            </div>
            <div
              class={`hot-card-check ${
                soapDue ? 'alert' : fryer.gasLeakSoapChecked ? 'ok' : 'muted'
              }`}
            >
              <span>{soapDue ? '⚠' : fryer.gasLeakSoapChecked ? '✓' : '–'}</span>
              <span>
                {soapDue
                  ? 'Soap Leak Check REQUIRED (gas union disturbed)'
                  : fryer.gasLeakSoapChecked
                    ? 'Soap Leak Check PASSED (NFPA 54)'
                    : 'Soap Leak Check (no fitting disturbed)'}
              </span>
            </div>
            <div class={`hot-card-check ${fryer.drainValveClosed && !fryer.doorOpen ? 'ok' : 'warn'}`}>
              <span>{fryer.drainValveClosed && !fryer.doorOpen ? '✓' : '○'}</span>
              <span>
                Drain: {fryer.drainValveClosed ? 'CLOSED' : 'OPEN'} • Door: {fryer.doorOpen ? 'OPEN' : 'LATCHED'}
              </span>
            </div>
          </div>
        ) : (
          <ul class="pocket-notes">
            <li>Verify valve state (Gas ON / Knob ON), pilot lit, soap leak test (if disturbed), drain closed, and front door latched.</li>
          </ul>
        )}
      </div>
    </div>
  );
}

interface ModalProps {
  fryer?: FryerSnapshot;
  locked?: boolean;
  onEquipSoap?: () => void;
  onClose: () => void;
}

/**
 * Compact Hot-Side Pocket Reference Card modal opened directly from the bottom toolbar
 * (`Hot Card`) whenever a hot-side appliance like the Pitco SG14 is loaded.
 */
export function HotSidePocketCardModal({ fryer, locked = false, onEquipSoap, onClose }: ModalProps) {
  const soapDue = Boolean(fryer?.gasFittingsDisturbed && !fryer?.gasLeakSoapChecked);

  return (
    <div class="modal-backdrop hot-card-backdrop" onClick={onClose}>
      <div
        class="modal-box hot-card-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Hot-Side Pocket Reference Card"
        data-testid="hot-side-pocket-card-modal"
        onClick={(ev) => ev.stopPropagation()}
      >
        <div class="modal-head hot-card-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <h3 style={{ margin: 0, fontSize: '13.5px' }}>🔥 Hot-Side Pocket Card</h3>
            <span class="chip amber">PITCO SG14 • {T.burnerBtuHr.toLocaleString()} BTU/hr</span>
          </div>
          <button type="button" onClick={onClose}>Close [Esc]</button>
        </div>

        <div class="modal-body hot-card-body">
          {locked ? (
            <div class="card">
              <h4>🔒 Reference Card Locked</h4>
              <p style={{ fontSize: '12px', color: '#94a3b8', lineHeight: 1.45, margin: 0 }}>
                This practical exam disables quick-reference cheat sheets (<code>examConstraints.disableCheatSheet</code>).
              </p>
            </div>
          ) : (
            <>
              <HotSidePocketCardContent fryer={fryer} />
              {soapDue && onEquipSoap && (
                <button
                  type="button"
                  class="hot-card-soap-cta"
                  onClick={() => {
                    onEquipSoap();
                    onClose();
                  }}
                >
                  ⚠ Equip [4] Big Blu Soap for NFPA 54 Leak Check
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
