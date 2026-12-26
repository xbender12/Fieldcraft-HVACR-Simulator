import { useEffect, useRef, useState } from 'preact/hooks';
import { APP_VERSION, PATCH_NOTES, PatchHighlightTag } from '../data/patchNotes.js';
import { ROADMAP_CATEGORIES, ROADMAP_STAGES, RoadmapStatus } from '../data/roadmapData.js';

type ModalTab = 'notes' | 'roadmap';

interface Props {
  onClose: () => void;
}

const TAG_CLASS: Record<PatchHighlightTag, string> = {
  NEW: 'pn-tag new',
  FIX: 'pn-tag fix',
  PERF: 'pn-tag perf',
  AUDIO: 'pn-tag audio',
  '3D': 'pn-tag model',
  EDU: 'pn-tag edu'
};

const STATUS_LABEL: Record<RoadmapStatus, string> = {
  live: 'Live',
  in_progress: 'In Progress',
  planned: 'Planned'
};

/**
 * Steam-inspired Update & Patch Notes modal with a visual Roadmap & Features tab
 * opened from the Main Menu version badge.
 */
export function PatchNotesModal({ onClose }: Props) {
  const [activeTab, setActiveTab] = useState<ModalTab>('notes');
  const [showOlder, setShowOlder] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  }, [activeTab]);

  const latest = PATCH_NOTES[0];
  const recent = PATCH_NOTES.slice(1, 3);
  const older = PATCH_NOTES.slice(3);

  const counts = ROADMAP_CATEGORIES.reduce(
    (acc, cat) => {
      for (const item of cat.items) acc[item.status] += 1;
      return acc;
    },
    { live: 0, in_progress: 0, planned: 0 }
  );

  const renderReleaseCard = (rel: (typeof PATCH_NOTES)[number]) => (
    <article key={rel.version} class="pn-card">
      <div class="pn-card-head">
        <div class="pn-card-title-row">
          <span class="pn-ver-chip">v{rel.version}</span>
          <span class="pn-badge">{rel.badge}</span>
          <span class="pn-date">{rel.date}</span>
        </div>
        <h4 class="pn-card-title">{rel.title}</h4>
      </div>
      <p class="pn-summary">{rel.summary}</p>
      <ul class="pn-list">
        {rel.highlights.map((h, i) => (
          <li key={i} class="pn-item">
            <span class={TAG_CLASS[h.tag]}>{h.tag}</span>
            <span>{h.text}</span>
          </li>
        ))}
      </ul>
    </article>
  );

  return (
    <div class="modal-backdrop" onClick={onClose}>
      <div class="modal-box pn-modal" onClick={(ev) => ev.stopPropagation()}>
        <div class="modal-head pn-modal-head">
          <div>
            <div class="pn-kicker">FIELDCRAFT 3D • UPDATE LOG</div>
            <h3 style={{ margin: 0, fontSize: '16px' }}>
              {activeTab === 'notes' ? `Patch Notes — Build v${APP_VERSION}` : `Roadmap & Features — Build v${APP_VERSION}`}
            </h3>
          </div>
          <button onClick={onClose}>Close [Esc]</button>
        </div>

        <div class="pn-tabs" role="tablist" aria-label="Patch Notes sections">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'notes'}
            class={`pn-tab-btn ${activeTab === 'notes' ? 'active' : ''}`.trim()}
            onClick={() => setActiveTab('notes')}
          >
            Patch Notes
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'roadmap'}
            class={`pn-tab-btn ${activeTab === 'roadmap' ? 'active' : ''}`.trim()}
            onClick={() => setActiveTab('roadmap')}
          >
            Roadmap &amp; Features
          </button>
        </div>

        <div class="modal-body pn-body" ref={bodyRef}>
          {activeTab === 'notes' ? (
            <>
              {/* Steam-Style Featured Latest Update Hero Card */}
              <section class="pn-hero">
                <div class="pn-hero-meta">
                  <span class="pn-latest-pill">LATEST UPDATE</span>
                  <span class="pn-ver-chip active">BUILD v{latest.version}</span>
                  <span class="pn-date">{latest.date}</span>
                </div>
                <h2 class="pn-hero-title">{latest.title}</h2>
                <p class="pn-hero-summary">{latest.summary}</p>
                <ul class="pn-list">
                  {latest.highlights.map((h, i) => (
                    <li key={i} class="pn-item">
                      <span class={TAG_CLASS[h.tag]}>{h.tag}</span>
                      <span>{h.text}</span>
                    </li>
                  ))}
                </ul>
              </section>

              <div class="pn-section-label">RECENT UPDATES</div>
              {recent.map(renderReleaseCard)}

              {older.length > 0 && (
                <>
                  <button
                    class="pn-toggle-older"
                    onClick={() => setShowOlder((v) => !v)}
                  >
                    {showOlder ? 'Hide Older Patch Notes ▲' : `Show Older Patch Notes (${older.length} releases) ▼`}
                  </button>
                  {showOlder && older.map(renderReleaseCard)}
                </>
              )}
            </>
          ) : (
            <div class="rm-root" data-stage-current="production">
              <section class="rm-stage-card" aria-label="Development stage progress">
                <div class="pn-section-label" style={{ marginTop: 0, marginBottom: '10px' }}>
                  DEVELOPMENT STAGE
                </div>
                <div class="rm-stage-bar">
                  {ROADMAP_STAGES.map((stage, idx) => (
                    <div key={stage.id} class={`rm-stage-step ${stage.state}`}>
                      {idx > 0 && <div class={`rm-stage-connector ${stage.state === 'done' || stage.state === 'current' ? 'filled' : ''}`} />}
                      <div class={`rm-stage-dot ${stage.state}`} aria-hidden="true">
                        {stage.state === 'done' ? '✓' : idx + 1}
                      </div>
                      <div class="rm-stage-label">{stage.label}</div>
                      <div class="rm-stage-sub">{stage.subtitle}</div>
                      {stage.state === 'current' && <span class="rm-current-tag">CURRENT</span>}
                    </div>
                  ))}
                </div>
              </section>

              <div class="rm-summary-row">
                <span class="rm-badge live">{counts.live} Live</span>
                <span class="rm-badge in_progress">{counts.in_progress} In Progress</span>
                <span class="rm-badge planned">{counts.planned} Planned</span>
              </div>

              <div class="rm-cat-list">
                {ROADMAP_CATEGORIES.map((cat) => (
                  <section key={cat.id} class="rm-cat-card">
                    <div class="rm-cat-head">
                      <h4>{cat.title}</h4>
                      <span class="rm-cat-count">{cat.items.length} items</span>
                    </div>
                    <p class="rm-cat-summary">{cat.summary}</p>
                    <ul class="rm-feat-list">
                      {cat.items.map((item) => (
                        <li key={item.name} class="rm-feat-row">
                          <div class="rm-feat-copy">
                            <span class="rm-feat-name">{item.name}</span>
                            <span class="rm-feat-detail">{item.detail}</span>
                          </div>
                          <span class={`rm-badge ${item.status}`}>{STATUS_LABEL[item.status]}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
