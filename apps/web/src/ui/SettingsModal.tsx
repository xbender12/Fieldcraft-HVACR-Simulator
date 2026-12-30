import { useEffect, useRef, useState } from 'preact/hooks';
import {
  AmbiencePreset,
  BootSettings,
  DEFAULT_HIGHLIGHT_BRIGHTNESS,
  DEFAULT_HIGHLIGHT_COLOR,
  GraphicsQuality,
  LodMode,
  MenuMusicTheme
} from '../storage/careerDb.js';
import { HardwareProfile } from '../render/hardwareProfile.js';

type SettingsTab = 'audio' | 'graphics' | 'controls' | 'tutorial' | 'save';

const TABS: Array<{ id: SettingsTab; label: string; sub: string }> = [
  { id: 'audio', label: 'Audio', sub: 'Mixer & ambience' },
  { id: 'graphics', label: 'Graphics & LOD', sub: 'Presets & detail' },
  { id: 'controls', label: 'Controls & Camera', sub: 'Look & keybinds' },
  { id: 'tutorial', label: 'Tutorial & Display', sub: 'Glow, hints & CVD' },
  { id: 'save', label: 'Save & Data', sub: 'Profile & export' }
];

const GLOW_PRESETS: Array<{ label: string; hex: string }> = [
  { label: 'Cyan', hex: '#00E5FF' },
  { label: 'Neon Lime', hex: '#39FF14' },
  { label: 'Amber', hex: '#FFB300' },
  { label: 'Magenta', hex: '#FF2E93' },
  { label: 'White', hex: '#FFFFFF' }
];

const AMBIENCE_OPTIONS: Array<{ id: AmbiencePreset; label: string }> = [
  { id: 'suburban', label: 'Suburban Yard' },
  { id: 'rooftop', label: 'Rooftop' },
  { id: 'workshop', label: 'Workshop' }
];

const MUSIC_THEME_OPTIONS: Array<{ id: MenuMusicTheme; label: string }> = [
  { id: 'adventure', label: 'Adventure (Upbeat)' },
  { id: 'horizon', label: 'Horizon (Ambient)' },
  { id: 'goth_house', label: 'Goth House (Lo-Fi)' }
];

const GRAPHICS_OPTIONS: Array<{ id: GraphicsQuality; label: string; desc: string }> = [
  { id: 'auto', label: 'Auto', desc: 'Automatically matches your detected GPU, CPU, and display tier.' },
  { id: 'potato', label: 'Potato', desc: 'Flat matte lighting, minimal shadows & lowest DPR for max FPS on older hardware.' },
  { id: 'performance', label: 'Performance', desc: 'Crisp shadows with lightweight hemisphere lighting & balanced resolution.' },
  { id: 'balanced', label: 'Balanced', desc: 'Procedural studio reflections, soft shadows & subtle surface micro-grain.' },
  { id: 'max', label: 'Max', desc: 'Full PMREM skylight reflections, high-res shadows, micro-detail maps & crispest DPR.' }
];

const LOD_OPTIONS: Array<{ id: LodMode; label: string; scale?: number }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'low', label: 'Low', scale: 0.55 },
  { id: 'medium', label: 'Medium', scale: 1.0 },
  { id: 'high', label: 'High', scale: 1.5 },
  { id: 'ultra', label: 'Ultra', scale: 2.0 }
];

const DIFFICULTIES: Array<{ id: BootSettings['difficulty']; label: string; desc: string }> = [
  { id: 'apprentice', label: 'Apprentice', desc: 'Guided hints, reminders & closeout safety checks.' },
  { id: 'journeyman', label: 'Journeyman', desc: 'Reduced hand-holding; unreturned tools incur deductions.' },
  { id: 'master', label: 'Master', desc: 'Zero beacons; authentic solo service call stakes.' }
];

interface Props {
  settings: BootSettings;
  inGame: boolean;
  hardwareProfile?: HardwareProfile | null;
  onUpdate: (patch: Partial<BootSettings>) => void;
  onUnlockAudio: () => void;
  onClose: () => void;
  onReturnToMenu: () => void;
  onExportSave: () => void;
  onResetAllProgress: () => void | Promise<void>;
  onFullFactoryReset: () => void | Promise<void>;
}

export function SettingsModal({
  settings,
  inGame,
  hardwareProfile,
  onUpdate,
  onUnlockAudio,
  onClose,
  onReturnToMenu,
  onExportSave,
  onResetAllProgress,
  onFullFactoryReset
}: Props) {
  const [activeTab, setActiveTab] = useState<SettingsTab>('audio');
  const [confirmMode, setConfirmMode] = useState<'none' | 'progress' | 'factory'>('none');
  const confirmTimerRef = useRef<number | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  const clearConfirm = () => {
    setConfirmMode('none');
    if (confirmTimerRef.current !== null) {
      window.clearTimeout(confirmTimerRef.current);
      confirmTimerRef.current = null;
    }
  };

  const armConfirm = (mode: 'progress' | 'factory') => {
    clearConfirm();
    setConfirmMode(mode);
    confirmTimerRef.current = window.setTimeout(() => {
      setConfirmMode('none');
      confirmTimerRef.current = null;
    }, 5000);
  };

  useEffect(() => {
    if (contentRef.current) contentRef.current.scrollTop = 0;
    clearConfirm();
  }, [activeTab]);

  useEffect(() => {
    return () => {
      if (confirmTimerRef.current !== null) window.clearTimeout(confirmTimerRef.current);
    };
  }, []);

  const slider = (label: string, value: number, onChange: (v: number) => void) => (
    <div class="setting-row">
      <span>{label}</span>
      <div class="setting-slider-wrap">
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(value * 100)}
          onInput={(ev) => {
            onUnlockAudio();
            onChange(Number((ev.target as HTMLInputElement).value) / 100);
          }}
        />
        <span class="setting-pct">{Math.round(value * 100)}%</span>
      </div>
    </div>
  );

  return (
    <div class="modal-backdrop" onClick={onClose}>
      <div class="settings-shell" onClick={(ev) => ev.stopPropagation()}>
        <div class="settings-head">
          <div>
            <h3>Settings</h3>
            <span class="settings-subtitle">Changes save and apply live</span>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            {inGame && (
              <button onClick={onReturnToMenu}>Main Menu</button>
            )}
            <button class="primary" onClick={onClose}>{inGame ? 'Resume (Esc)' : 'Close (Esc)'}</button>
          </div>
        </div>

        <div class="settings-layout">
          <nav class="settings-sidebar" aria-label="Settings categories">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                class={`settings-nav-btn ${activeTab === t.id ? 'active' : ''}`}
                onClick={() => setActiveTab(t.id)}
              >
                <span class="settings-nav-label">{t.label}</span>
                <span class="settings-nav-sub">{t.sub}</span>
              </button>
            ))}
          </nav>

          <div class="settings-content" ref={contentRef}>
            {activeTab === 'audio' && (
              <div class="settings-grid-2">
                <div class="card settings-card">
                  <h4>
                    <span>Volume Mixer</span>
                    <button
                      class={settings.audioMuted ? 'danger' : 'active'}
                      style={{ fontSize: '11px', padding: '3px 10px' }}
                      onClick={() => {
                        onUnlockAudio();
                        onUpdate({ audioMuted: !settings.audioMuted });
                      }}
                    >
                      {settings.audioMuted ? 'Muted' : 'Sound On'}
                    </button>
                  </h4>
                  {slider('Master Volume', settings.masterVolume, (v) => onUpdate({ masterVolume: v }))}
                  {slider('Menu Music', settings.musicVolume, (v) => onUpdate({ musicVolume: v }))}
                  {slider('SFX & Tools', settings.sfxVolume, (v) => onUpdate({ sfxVolume: v }))}
                  {slider('Ambience', settings.ambienceVolume, (v) => onUpdate({ ambienceVolume: v }))}
                </div>

                <div class="card settings-card">
                  <h4>Dedicated Noise Channels</h4>
                  <div class="setting-row">
                    <span>Unit / Fan Noise</span>
                    <div class="setting-slider-wrap">
                      <button
                        class={settings.equipmentMuted ? 'danger' : 'active'}
                        style={{ fontSize: '10px', padding: '2px 7px', flexShrink: 0 }}
                        aria-pressed={settings.equipmentMuted}
                        title={settings.equipmentMuted ? 'Unmute Unit / Fan Noise' : 'Mute Unit / Fan Noise'}
                        onClick={() => {
                          onUnlockAudio();
                          onUpdate({ equipmentMuted: !settings.equipmentMuted });
                        }}
                      >
                        {settings.equipmentMuted ? 'Mute' : 'On'}
                      </button>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={Math.round(settings.equipmentVolume * 100)}
                        onInput={(ev) => {
                          onUnlockAudio();
                          onUpdate({
                            equipmentVolume: Number((ev.target as HTMLInputElement).value) / 100,
                            equipmentMuted: false
                          });
                        }}
                      />
                      <span class="setting-pct">
                        {settings.equipmentMuted ? '0%' : `${Math.round(settings.equipmentVolume * 100)}%`}
                      </span>
                    </div>
                  </div>
                  <div class="setting-row">
                    <span>Wind / Outdoor Breeze</span>
                    <div class="setting-slider-wrap">
                      <button
                        class={settings.windMuted ? 'danger' : 'active'}
                        style={{ fontSize: '10px', padding: '2px 7px', flexShrink: 0 }}
                        aria-pressed={settings.windMuted}
                        title={settings.windMuted ? 'Unmute Wind / Outdoor Breeze' : 'Mute Wind / Outdoor Breeze'}
                        onClick={() => {
                          onUnlockAudio();
                          onUpdate({ windMuted: !settings.windMuted });
                        }}
                      >
                        {settings.windMuted ? 'Mute' : 'On'}
                      </button>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={Math.round(settings.windVolume * 100)}
                        onInput={(ev) => {
                          onUnlockAudio();
                          onUpdate({
                            windVolume: Number((ev.target as HTMLInputElement).value) / 100,
                            windMuted: false
                          });
                        }}
                      />
                      <span class="setting-pct">
                        {settings.windMuted ? '0%' : `${Math.round(settings.windVolume * 100)}%`}
                      </span>
                    </div>
                  </div>
                  <p class="settings-help">
                    Equipment hum, stalled motor buzz, and airflow stay silent when the 60A disconnect is pulled. Outdoor breeze is fully isolated so you never confuse wind with a running condenser.
                  </p>
                </div>

                <div class="card settings-card">
                  <h4>Jobsite Ambience</h4>
                  <div class="settings-pill-row">
                    {AMBIENCE_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        class={settings.ambiencePreset === opt.id ? 'active' : ''}
                        onClick={() => {
                          onUnlockAudio();
                          onUpdate({ ambiencePreset: opt.id });
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <p class="settings-help">Select the background acoustic profile used on outdoor pads, rooftops, and indoor benches.</p>
                </div>

                <div class="card settings-card">
                  <h4>Menu Soundtrack</h4>
                  <div class="settings-pill-row">
                    {MUSIC_THEME_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        class={settings.menuMusicTheme === opt.id ? 'active' : ''}
                        onClick={() => {
                          onUnlockAudio();
                          onUpdate({ menuMusicTheme: opt.id });
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <p class="settings-help">Switch between the upbeat Terraria-inspired Adventure theme, ambient Horizon score, and chill Goth House track.</p>
                </div>
              </div>
            )}

            {activeTab === 'graphics' && (
              <div class="settings-grid-2">
                <div class="card settings-card">
                  <h4>Graphics Quality</h4>
                  <div class="settings-pill-row">
                    {GRAPHICS_OPTIONS.map((g) => (
                      <button
                        key={g.id}
                        class={settings.graphicsQuality === g.id ? 'active' : ''}
                        onClick={() => onUpdate({ graphicsQuality: g.id })}
                      >
                        {g.label}
                      </button>
                    ))}
                  </div>
                  <p class="settings-help">
                    {GRAPHICS_OPTIONS.find((g) => g.id === settings.graphicsQuality)?.desc}
                  </p>
                </div>

                <div class="card settings-card">
                  <h4>Detected Hardware</h4>
                  {hardwareProfile ? (
                    <div class="settings-hw-box">
                      <div><span>Tier</span><b>{hardwareProfile.tier.toUpperCase()}</b></div>
                      <div><span>GPU</span><b>{hardwareProfile.gpuLabel}</b></div>
                      <div><span>CPU Cores</span><b>{hardwareProfile.cores}</b></div>
                      {hardwareProfile.memoryGb && (
                        <div><span>Memory</span><b>{hardwareProfile.memoryGb} GB RAM</b></div>
                      )}
                      <div><span>Rec. LOD</span><b>{Math.round(hardwareProfile.recommendedLodScale * 100)}%</b></div>
                    </div>
                  ) : (
                    <p class="settings-help">Hardware detection initializes once the WebGL renderer mounts.</p>
                  )}
                </div>

                <div class="card settings-card settings-span-2">
                  <h4>
                    <span>Level of Detail (LOD) Distance</span>
                    {settings.lodMode === 'custom' && <span class="chip">CUSTOM</span>}
                  </h4>
                  <div class="settings-pill-row" style={{ marginBottom: '12px' }}>
                    {LOD_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        class={settings.lodMode === opt.id ? 'active' : ''}
                        onClick={() =>
                          onUpdate({
                            lodMode: opt.id,
                            lodDistanceScale: opt.scale ?? hardwareProfile?.recommendedLodScale ?? 1.0
                          })
                        }
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <div class="setting-row">
                    <span>LOD Detail Multiplier</span>
                    <div class="setting-slider-wrap">
                      {(() => {
                        const displayedLodScale =
                          settings.lodMode === 'auto' && hardwareProfile
                            ? hardwareProfile.recommendedLodScale
                            : settings.lodDistanceScale;
                        return (
                          <>
                            <input
                              type="range"
                              min={50}
                              max={200}
                              step={5}
                              value={Math.round(displayedLodScale * 100)}
                              onInput={(ev) =>
                                onUpdate({
                                  lodMode: 'custom',
                                  lodDistanceScale: Number((ev.target as HTMLInputElement).value) / 100
                                })
                              }
                            />
                            <span class="setting-pct" style={{ minWidth: '52px' }}>
                              {displayedLodScale >= 1.98 ? 'Full' : `${Math.round(displayedLodScale * 100)}%`}
                            </span>
                          </>
                        );
                      })()}
                    </div>
                  </div>
                  <p class="settings-help">
                    Higher values keep tiny terminals, labels, and coil fins visible farther out; lower values save GPU work on mobile/integrated graphics.
                  </p>
                </div>
              </div>
            )}

            {activeTab === 'controls' && (
              <div class="settings-grid-2">
                <div class="card settings-card">
                  <h4>Camera &amp; Mouse</h4>
                  <div class="setting-row">
                    <span>Mouse Sensitivity</span>
                    <div class="setting-slider-wrap">
                      <input
                        type="range"
                        min={0.3}
                        max={2.5}
                        step={0.05}
                        value={settings.mouseSensitivity}
                        onInput={(ev) =>
                          onUpdate({
                            mouseSensitivity: Math.max(
                              0.3,
                              Math.min(2.5, Number((ev.target as HTMLInputElement).value))
                            )
                          })
                        }
                      />
                      <span class="setting-pct" style={{ minWidth: '46px' }}>
                        {settings.mouseSensitivity.toFixed(2).replace(/\.?0+$/, '')}×
                      </span>
                    </div>
                  </div>
                  <p class="settings-help">
                    Applies live to both first-person Walk mouse-look and Precision Work Mode orbit/pan speed.
                  </p>
                </div>

                <div class="card settings-card">
                  <h4>Quick Keybind Reference</h4>
                  <div class="keybind-list">
                    <div><kbd>WASD</kbd><span>Walk movement / Work camera pan</span></div>
                    <div><kbd>Left-Drag / MMB</kbd><span>Look (Walk) / Orbit (Work)</span></div>
                    <div><kbd>Right-Drag</kbd><span>Pan camera (Work Mode)</span></div>
                    <div><kbd>Scroll</kbd><span>Unrestricted zoom (0.05 m – 30 m)</span></div>
                    <div><kbd>C / Shift</kbd><span>Crouch / Sprint in Walk Mode</span></div>
                    <div><kbd>Q / Tab / E</kbd><span>Walk Mode / Enter Work Mode</span></div>
                    <div><kbd>B / 1–4 / X / T / L</kbd><span>Bag / Tools / Stow / Tablet / Ladder</span></div>
                    <div><kbd>P</kbd><span>Before Wiring Photo (session reference)</span></div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'tutorial' && (
              <div class="settings-grid-2">
                <div class="card settings-card">
                  <h4>Difficulty &amp; Scaffolding</h4>
                  <div class="settings-pill-row">
                    {DIFFICULTIES.map((d) => (
                      <button
                        key={d.id}
                        class={settings.difficulty === d.id ? 'active' : ''}
                        onClick={() =>
                          onUpdate({
                            difficulty: d.id,
                            ...(d.id === 'master' ? { guidedHints: false } : d.id === 'apprentice' ? { guidedHints: true } : {})
                          })
                        }
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                  <p class="settings-help">
                    {DIFFICULTIES.find((d) => d.id === settings.difficulty)?.desc}
                  </p>
                  <div class="setting-row" style={{ marginTop: '10px' }}>
                    <span>Guided Tutorial Beacons &amp; Hints</span>
                    <button
                      class={settings.guidedHints ? 'active' : ''}
                      onClick={() => onUpdate({ guidedHints: !settings.guidedHints })}
                    >
                      {settings.guidedHints ? 'On' : 'Off'}
                    </button>
                  </div>
                  <div class="setting-row">
                    <span>Fading Scaffolds (OB-02–04)</span>
                    <button
                      class={settings.fadingScaffolds ? 'active' : ''}
                      aria-label="Toggle Fading Scaffolds"
                      title="Gradually reduce automatic 3D part glow across OB-02, OB-03, and OB-04"
                      onClick={() => onUpdate({ fadingScaffolds: !settings.fadingScaffolds })}
                    >
                      {settings.fadingScaffolds ? 'On' : 'Off'}
                    </button>
                  </div>
                  <div class="setting-row">
                    <span>Colorblind Assist (Okabe-Ito)</span>
                    <button
                      class={settings.colorblindMode ? 'active' : ''}
                      onClick={() => onUpdate({ colorblindMode: !settings.colorblindMode })}
                    >
                      {settings.colorblindMode ? 'On' : 'Off'}
                    </button>
                  </div>
                </div>

                <div class="card settings-card">
                  <h4>
                    <span>Tutorial Highlight Glow</span>
                    <button
                      type="button"
                      style={{ fontSize: '10px', padding: '2px 8px' }}
                      onClick={() =>
                        onUpdate({
                          highlightColor: DEFAULT_HIGHLIGHT_COLOR,
                          highlightBrightness: DEFAULT_HIGHLIGHT_BRIGHTNESS
                        })
                      }
                    >
                      Reset
                    </button>
                  </h4>
                  <div class="glow-controls" style={{ marginBottom: 0 }}>
                    <div class="glow-picker-row">
                      <input
                        type="color"
                        aria-label="Highlight glow color"
                        class="glow-color-input"
                        value={settings.highlightColor}
                        onInput={(ev) =>
                          onUpdate({
                            highlightColor: (ev.target as HTMLInputElement).value.toUpperCase()
                          })
                        }
                      />
                      <span class="glow-hex-readout">{settings.highlightColor}</span>
                      <span
                        class="glow-preview-pill"
                        style={{
                          borderColor: settings.highlightColor,
                          color: settings.highlightColor,
                          boxShadow: `0 0 ${Math.round(8 * settings.highlightBrightness)}px ${settings.highlightColor}, inset 0 0 ${Math.round(6 * settings.highlightBrightness)}px ${settings.highlightColor}55`
                        }}
                      >
                        L1 • RED
                      </span>
                    </div>
                    <div class="glow-presets">
                      {GLOW_PRESETS.map((p) => (
                        <button
                          key={p.hex}
                          type="button"
                          class={`glow-swatch ${settings.highlightColor.toUpperCase() === p.hex ? 'active' : ''}`}
                          title={`${p.label} (${p.hex})`}
                          onClick={() => onUpdate({ highlightColor: p.hex })}
                        >
                          <span class="glow-swatch-dot" style={{ background: p.hex }} />
                          <span>{p.label}</span>
                        </button>
                      ))}
                    </div>
                    <div class="setting-row" style={{ marginTop: '6px' }}>
                      <span>Glow Brightness</span>
                      <div class="setting-slider-wrap">
                        <input
                          type="range"
                          aria-label="Highlight glow brightness"
                          min={25}
                          max={200}
                          step={5}
                          value={Math.round(settings.highlightBrightness * 100)}
                          onInput={(ev) =>
                            onUpdate({
                              highlightBrightness: Math.max(
                                0.25,
                                Math.min(2.0, Number((ev.target as HTMLInputElement).value) / 100)
                              )
                            })
                          }
                        />
                        <span class="setting-pct" style={{ minWidth: '46px' }}>
                          {Math.round(settings.highlightBrightness * 100)}%
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'save' && (
              <div class="settings-grid-2">
                <div class="card settings-card">
                  <h4>Save &amp; Career Backup</h4>
                  <p class="settings-help" style={{ marginBottom: '12px' }}>
                    Your career cash, XP, unlocked tools, completed jobs, and FSRS quiz progress save automatically in IndexedDB on this device.
                  </p>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button class="primary" onClick={onExportSave}>Export Save JSON</button>
                    {inGame && (
                      <button onClick={onReturnToMenu}>Return to Main Menu</button>
                    )}
                  </div>
                </div>

                <div class="card settings-card">
                  <h4>Developer Tools</h4>
                  <div class="setting-row">
                    <span>Developer / Debug Mode (F9)</span>
                    <button
                      class={settings.devMode ? 'active' : ''}
                      aria-label="Toggle Developer Debug Mode"
                      onClick={() => onUpdate({ devMode: !settings.devMode })}
                    >
                      {settings.devMode ? 'On' : 'Off'}
                    </button>
                  </div>
                  <p class="settings-help">
                    Exposes live draw calls, WebGL memory counters, audio bus diagnostics, visual seed randomizer, and fault-injection helpers.
                  </p>
                </div>

                <div class="card settings-card settings-span-2">
                  <h4>Reset Progress &amp; Memory</h4>
                  <div class="settings-reset-grid">
                    <div class="settings-reset-col">
                      <div>
                        <div class="settings-reset-title">Reset All Progress (Start Over)</div>
                        <p class="settings-help">
                          Wipes IndexedDB career memory (cash, XP, rank, trust, unlocked tools, completed jobs, EPA logs &amp; quiz history) and returns to a fresh Day 1 OB-01 start on the Main Menu.
                        </p>
                      </div>
                      <div class="settings-reset-actions">
                        {confirmMode === 'progress' ? (
                          <>
                            <button
                              type="button"
                              class="danger"
                              onClick={() => {
                                clearConfirm();
                                void onResetAllProgress();
                              }}
                            >
                              Click again to confirm
                            </button>
                            <button type="button" onClick={clearConfirm}>Cancel</button>
                          </>
                        ) : (
                          <button
                            type="button"
                            class="danger"
                            onClick={() => armConfirm('progress')}
                          >
                            Reset All Progress (Start Over)
                          </button>
                        )}
                      </div>
                    </div>

                    <div class="settings-reset-col">
                      <div>
                        <div class="settings-reset-title">Full Factory Reset (Progress + Settings)</div>
                        <p class="settings-help">
                          Wipes IndexedDB career progress AND clears all saved audio, graphics, LOD, glow color, and control preferences in localStorage back to factory defaults.
                        </p>
                      </div>
                      <div class="settings-reset-actions">
                        {confirmMode === 'factory' ? (
                          <>
                            <button
                              type="button"
                              class="danger"
                              onClick={() => {
                                clearConfirm();
                                void onFullFactoryReset();
                              }}
                            >
                              Click again to confirm
                            </button>
                            <button type="button" onClick={clearConfirm}>Cancel</button>
                          </>
                        ) : (
                          <button
                            type="button"
                            class="danger"
                            onClick={() => armConfirm('factory')}
                          >
                            Full Factory Reset (Progress + Settings)
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
