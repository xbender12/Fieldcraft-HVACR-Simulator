import { MenuMusicTheme } from '../storage/careerDb.js';

interface Props {
  hasCareerProgress: boolean;
  activeCityLabel: string;
  version: string;
  musicActive: boolean;
  musicTheme: MenuMusicTheme;
  audioMuted: boolean;
  onStartCareer: () => void;
  onOpenTerritory: () => void;
  onStartSandbox: () => void;
  onStartPitco?: () => void;
  onStartDaily: () => void;
  onOpenSettings: () => void;
  onOpenPatchNotes: () => void;
  onToggleMusic: () => void;
}

/**
 * Streamlined, minimal-text Main Menu on its own full-screen view over the dedicated
 * nocturnal 3D HVAC service workshop environment.
 */
export function MainMenu({
  hasCareerProgress,
  activeCityLabel,
  version,
  musicActive,
  musicTheme,
  audioMuted,
  onStartCareer,
  onOpenTerritory,
  onStartSandbox,
  onStartPitco,
  onStartDaily,
  onOpenSettings,
  onOpenPatchNotes,
  onToggleMusic
}: Props) {
  return (
    <div class="menu-overlay">
      <div class="menu-card">
        <div class="menu-brand">FIELDCRAFT 3D</div>
        <div class="menu-sub">HVAC/R Simulator</div>

        <div class="menu-actions">
          <button class="menu-btn primary" onClick={onStartCareer}>
            {hasCareerProgress ? 'Continue Career' : 'Start Career'}
          </button>
          <button
            class="menu-btn territory-menu-btn"
            data-testid="menu-territory-btn"
            onClick={onOpenTerritory}
          >
            Territory: {activeCityLabel}
          </button>
          <button class="menu-btn" onClick={onStartSandbox}>
            Sandbox
          </button>
          {onStartPitco && (
            <button class="menu-btn" onClick={onStartPitco}>
              Pitco SG14 Fryer
            </button>
          )}
          <button class="menu-btn" onClick={onStartDaily}>
            Daily Call
          </button>
          <button class="menu-btn ghost" onClick={onOpenSettings}>
            Settings
          </button>
        </div>
      </div>

      <button class="menu-version-pill" onClick={onOpenPatchNotes} title="View Update & Patch Notes">
        <span class="ver-dot" /> v{version} • Patch Notes
      </button>

      <button class="menu-music-pill" onClick={onToggleMusic}>
        {audioMuted
          ? '♪ Audio Off'
          : musicActive
            ? musicTheme === 'adventure'
              ? '♪ Adventure • On'
              : musicTheme === 'horizon'
                ? '♪ Horizon • On'
                : '♪ Goth House • On'
            : '♪ Play Music'}
      </button>
    </div>
  );
}
