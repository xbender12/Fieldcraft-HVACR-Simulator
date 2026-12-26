import { useEffect, useRef, useState } from 'preact/hooks';
import { APP_VERSION, PATCH_NOTES, PatchHighlightTag } from '../data/patchNotes.js';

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

/**
 * Steam-inspired Update & Patch Notes modal opened from the Main Menu version badge.
 */
export function PatchNotesModal({ onClose }: Props) {
  const [showOlder, setShowOlder] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  }, []);

  const latest = PATCH_NOTES[0];
  const recent = PATCH_NOTES.slice(1, 3);
  const older = PATCH_NOTES.slice(3);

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
            <h3 style={{ margin: 0, fontSize: '16px' }}>Patch Notes — Build v{APP_VERSION}</h3>
          </div>
          <button onClick={onClose}>Close [Esc]</button>
        </div>

        <div class="modal-body pn-body" ref={bodyRef}>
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
        </div>
      </div>
    </div>
  );
}
