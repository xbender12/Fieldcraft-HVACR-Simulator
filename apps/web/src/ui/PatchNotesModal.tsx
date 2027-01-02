import { useEffect, useRef, useState } from 'preact/hooks';
import {
  APP_VERSION,
  PATCH_NOTES,
  filterPatchNotes,
  formatVersionQuickSummary,
  toggleExpandedVersion
} from '../data/patchNotes.js';
import { ROADMAP_CATEGORIES, ROADMAP_STAGES, RoadmapStatus } from '../data/roadmapData.js';

type ModalTab = 'notes' | 'roadmap';

interface Props {
  onClose: () => void;
}

const STATUS_LABEL: Record<RoadmapStatus, string> = {
  live: 'Live',
  in_progress: 'In Progress',
  planned: 'Planned'
};

/**
 * Software Inc.-inspired flat collapsible Patch Notes modal with a visual
 * Roadmap & Features tab opened from the Main Menu version badge.
 */
export function PatchNotesModal({ onClose }: Props) {
  const [activeTab, setActiveTab] = useState<ModalTab>('notes');
  const [majorOnly, setMajorOnly] = useState(false);
  const [openVersions, setOpenVersions] = useState<Set<string>>(
    () => new Set(PATCH_NOTES[0] ? [PATCH_NOTES[0].version] : [])
  );
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  }, [activeTab]);

  const visibleReleases = filterPatchNotes(PATCH_NOTES, majorOnly);
  const newestVersion = PATCH_NOTES[0]?.version ?? '';

  const roadmapCounts = ROADMAP_CATEGORIES.reduce(
    (acc, cat) => {
      for (const item of cat.items) acc[item.status] += 1;
      return acc;
    },
    { live: 0, in_progress: 0, planned: 0 }
  );

  return (
    <div class="modal-backdrop" onClick={onClose}>
      <div class="modal-box pn-modal" onClick={(ev) => ev.stopPropagation()}>
        <div class="modal-head pn-modal-head">
          <div>
            <div class="pn-kicker">FIELDCRAFT 3D • UPDATE LOG</div>
            <h3 style={{ margin: 0, fontSize: '16px' }}>
              {activeTab === 'notes'
                ? `Patch Notes — Build v${APP_VERSION}`
                : `Roadmap & Features — Build v${APP_VERSION}`}
            </h3>
          </div>
          <button type="button" onClick={onClose}>Close [Esc]</button>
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

        {activeTab === 'notes' && (
          <div class="pn-filter-bar">
            <span class="pn-filter-count" data-testid="patchnotes-count">
              Showing {visibleReleases.length} of {PATCH_NOTES.length} releases
            </span>
            <button
              type="button"
              class={`pn-major-toggle ${majorOnly ? 'active' : ''}`.trim()}
              aria-pressed={majorOnly}
              data-testid="patchnotes-major-only-toggle"
              onClick={() => setMajorOnly((v) => !v)}
            >
              Major Only
            </button>
          </div>
        )}

        <div class="modal-body pn-body" ref={bodyRef}>
          {activeTab === 'notes' ? (
            <div class="pn-acc-list" data-testid="patchnotes-list">
              {visibleReleases.map((rel) => {
                const isOpen = openVersions.has(rel.version);
                const isNewest = rel.version === newestVersion;
                const quickSummary = formatVersionQuickSummary(rel);
                const panelId = `pn-panel-${rel.version.replace(/\./g, '-')}`;
                return (
                  <article
                    key={rel.version}
                    class={`pn-acc-row ${rel.isMajor ? 'is-major' : 'is-micro'} ${isOpen ? 'is-open' : ''}`.trim()}
                    data-version={rel.version}
                    data-major={rel.isMajor ? 'true' : 'false'}
                    data-open={isOpen ? 'true' : 'false'}
                  >
                    <button
                      type="button"
                      class="pn-acc-header"
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      data-testid={`pn-row-toggle-${rel.version}`}
                      onClick={() =>
                        setOpenVersions((prev) => toggleExpandedVersion(prev, rel.version))
                      }
                    >
                      <span class="pn-acc-left">
                        <span class="pn-acc-chevron" aria-hidden="true">▸</span>
                        <span class={`pn-ver-chip ${rel.isMajor ? 'major' : 'micro'}`}>
                          v{rel.version}
                        </span>
                        {isNewest && <span class="pn-latest-pill">LATEST</span>}
                        <span class="pn-acc-title">{rel.title}</span>
                      </span>
                      <span class="pn-acc-meta">
                        <span
                          class="pn-quick-pill"
                          data-testid={`pn-quick-pill-${rel.version}`}
                        >
                          {quickSummary}
                        </span>
                        <span class="pn-date">{rel.date}</span>
                      </span>
                    </button>

                    <div
                      id={panelId}
                      class="pn-acc-collapse"
                      aria-hidden={!isOpen}
                      data-testid={`pn-row-body-${rel.version}`}
                    >
                      <div class="pn-acc-inner">
                        <div class="pn-acc-content">
                          {rel.categories.map((grp) => (
                            <section key={grp.category} class="pn-cat-group">
                              <h4
                                class={`pn-cat-heading ${grp.category === 'Adjustments & Fixes' ? 'fixes' : ''}`.trim()}
                              >
                                {grp.category}
                              </h4>
                              <ul class="pn-cat-list">
                                {grp.items.map((item, idx) => (
                                  <li key={idx} class="pn-cat-item">
                                    {item}
                                  </li>
                                ))}
                              </ul>
                            </section>
                          ))}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div class="rm-root" data-stage-current="production">
              <section class="rm-stage-card" aria-label="Development stage progress">
                <div class="pn-section-label" style={{ marginTop: 0, marginBottom: '10px' }}>
                  DEVELOPMENT STAGE
                </div>
                <div class="rm-stage-bar">
                  {ROADMAP_STAGES.map((stage, idx) => (
                    <div key={stage.id} class={`rm-stage-step ${stage.state}`}>
                      {idx > 0 && (
                        <div
                          class={`rm-stage-connector ${stage.state === 'done' || stage.state === 'current' ? 'filled' : ''}`}
                        />
                      )}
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
                <span class="rm-badge live">{roadmapCounts.live} Live</span>
                <span class="rm-badge in_progress">{roadmapCounts.in_progress} In Progress</span>
                <span class="rm-badge planned">{roadmapCounts.planned} Planned</span>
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
