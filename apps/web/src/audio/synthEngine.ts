import { AmbiencePreset, BootSettings, MenuMusicTheme } from '../storage/careerDb.js';
import type { Season, TimeOfDay, WeatherMood } from '@hvac/schema';
import { AudioOverrideLoader, FileMusicTrack } from './audioLoader.js';
import { FlightSimMusicEngine } from './flightSimMusic.js';
import { GothHouseMusicEngine } from './gothHouseMusic.js';
import { TerrariaMusicEngine } from './terrariaMusic.js';

interface MenuMusicTrack {
  start(): void;
  stop(): void;
  isRunning(): boolean;
  dispose(): void;
}

export type AudioEnvironmentMode = 'menu' | 'yard' | 'kitchen';

export type AudioCue =
  | 'dial_click'
  | 'switch_on'
  | 'switch_off'
  | 'lock_on'
  | 'lock_off'
  | 'panel_open'
  | 'panel_close'
  | 'probe_touch'
  | 'zipper'
  | 'bag_place'
  | 'ratchet'
  | 'ratchet_fast'
  | 'impact'
  | 'shop_buy'
  | 'shop_equip'
  | 'gate_latch'
  | 'keypad_beep'
  | 'keypad_unlock'
  | 'keypad_deny'
  | 'bin_clatter'
  | 'contactor_clunk'
  | 'arc_flash'
  | 'beep'
  | 'vapor_puff'
  | 'fuse_pop'
  | 'bubble'
  | 'overload_click'
  | 'contactor_chatter'
  | 'job_complete'
  | 'level_up'
  | 'quiz_correct'
  | 'quiz_wrong'
  | 'reward_tick'
  | 'xp_tick'
  | 'cash_register'
  | 'camera_shutter'
  | 'safety_shock'
  | 'safety_gameover'
  | 'pilot_hiss'
  | 'burner_whoosh'
  | 'oil_sizzle'
  | 'gas_valve_click'
  | 'hi_limit_snap';

interface SpriteDef {
  file: string;
  count: number; // down1..downN / up1..upN
}

const BUTTON_SOUND_SPRITES: Record<string, SpriteDef> = {
  knob: { file: 'hi75-knob.mp3', count: 8 },
  toggleOn: { file: 'guitar-toggle-on.mp3', count: 6 },
  toggleOff: { file: 'guitar-toggle-off.mp3', count: 6 },
  lockClosed: { file: 'lock-closed.mp3', count: 5 },
  lockOpen: { file: 'lock-open.mp3', count: 6 },
  metallic: { file: 'sd-metallic.mp3', count: 7 },
  thump: { file: 'low-thumps.mp3', count: 6 },
  latch: { file: 'camera-latch.mp3', count: 5 }
};

const ONE_SHOT_FILES: Record<string, string> = {
  cloth: 'clothBelt.ogg',
  metalClick: 'metalClick.ogg',
  metalLatch: 'metalLatch.ogg',
  metalPot: 'metalPot1.ogg',
  uiSwitch: 'switch12.wav',
  uiClick: 'click1.wav'
};

/**
 * Hybrid Sample + Physical Acoustics Audio Engine:
 * - Lazy-loads MIT (`button-sounds`) multi-sample MP3 sprites & CC0 Kenney clips after user gesture.
 * - Separate mixer buses: masterGain, musicGain, sfxGain, equipmentGain, ambienceGain.
 * - Multi-layer jobsite ambience (Suburban Yard / Commercial Rooftop / Quiet Workshop).
 * - Multi-harmonic scroll compressor hum + 3-blade BPF condenser fan airflow.
 * - Dual generative Main Menu soundtracks: default 90 BPM cinematic "Horizon" (MSFS-style)
 *   plus preserved 114 BPM "Goth House" alternate track for future menus / Settings toggle.
 * - Strictly gated behind `this.unlocked` so zero autoplay or vibrate errors occur on load.
 */
export interface AudioDiagnostics {
  unlocked: boolean;
  ctxState: string;
  loadedCount: number;
  totalCount: number;
  overridesLoaded: number;
  failedFiles: string[];
  musicRunning: boolean;
  musicTheme: MenuMusicTheme;
  machineAudioActive: boolean;
  preset: AmbiencePreset;
  equipmentVolume: number;
  equipmentMuted: boolean;
  liveFanGain: number;
  windVolume: number;
  windMuted: boolean;
  liveWindGain: number;
  audioEnvironmentMode: AudioEnvironmentMode;
  activeAmbientLoops: number;
}

export class ProceduralAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private equipmentGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private windBusGain: GainNode | null = null;

  private musicEngines: Partial<Record<MenuMusicTheme, MenuMusicTrack>> = {};
  private customMusicEngines: Partial<Record<MenuMusicTheme, FileMusicTrack>> = {};
  private overrideLoader = new AudioOverrideLoader();
  private buffers = new Map<string, AudioBuffer>();
  private failedSamples: string[] = [];
  private loadingSamples = false;
  private pinkNoiseBuf: AudioBuffer | null = null;
  private audioEnvMode: AudioEnvironmentMode = 'menu';
  private ambientLoopRegistry = new Set<AudioScheduledSourceNode>();

  // Continuous machine acoustics (lazily started in 'yard' only)
  private humOscs: OscillatorNode[] = [];
  private humSubGains: GainNode[] = [];
  private humLp: BiquadFilterNode | null = null;
  private humGain: GainNode | null = null;
  private fanSrc: AudioBufferSourceNode | null = null;
  private fanBp: BiquadFilterNode | null = null;
  private fanLp: BiquadFilterNode | null = null;
  private fanGain: GainNode | null = null;
  private fanModOsc: OscillatorNode | null = null;
  private fanModGain: GainNode | null = null;

  // Continuous commercial kitchen / Pitco SG14 gas fryer acoustics (started in 'kitchen' only)
  private hoodSrc: AudioBufferSourceNode | null = null;
  private hoodBp: BiquadFilterNode | null = null;
  private hoodGain: GainNode | null = null;
  private burnerSrc: AudioBufferSourceNode | null = null;
  private burnerLp: BiquadFilterNode | null = null;
  private burnerGain: GainNode | null = null;
  private sizzleSrc: AudioBufferSourceNode | null = null;
  private sizzleHp: BiquadFilterNode | null = null;
  private sizzleLp: BiquadFilterNode | null = null;
  private sizzleGain: GainNode | null = null;

  // Continuous outdoor yard ambience & isolated wind bus (started in 'yard' only)
  private windSrc: AudioBufferSourceNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windLp: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private gustOsc: OscillatorNode | null = null;
  private gustGain: GainNode | null = null;
  private droneOsc: OscillatorNode | null = null;
  private droneGain: GainNode | null = null;
  private birdTimerId: number | null = null;
  private cricketTimerId: number | null = null;

  private envSeason: Season = 'summer';
  private envTimeOfDay: TimeOfDay = 'midday';
  private envWeather: WeatherMood = 'clear';

  private unlocked = false;
  private disposed = false;
  private onMenuScreen = true;
  private shockTimers: number[] = [];
  private machineAudioActive = false;
  private lastFanNorm = 0;
  private liveFanGain = 0;
  private presetWindBase = 0.028;
  private liveWindGain = 0;
  private settings: {
    muted: boolean;
    masterVolume: number;
    musicVolume: number;
    sfxVolume: number;
    equipmentVolume: number;
    equipmentMuted: boolean;
    windVolume: number;
    windMuted: boolean;
    ambienceVolume: number;
    ambiencePreset: AmbiencePreset;
    menuMusicTheme: MenuMusicTheme;
  } = {
    muted: false,
    masterVolume: 0.85,
    musicVolume: 0.55,
    sfxVolume: 0.85,
    equipmentVolume: 0.35,
    equipmentMuted: false,
    windVolume: 0.15,
    windMuted: false,
    ambienceVolume: 0.6,
    ambiencePreset: 'suburban',
    menuMusicTheme: 'adventure'
  };

  private hapticCallback: ((ampPx: number, durationMs: number) => void) | null = null;

  public setHapticFallback(cb: (ampPx: number, durationMs: number) => void): void {
    this.hapticCallback = cb;
  }

  public isUnlocked(): boolean {
    return this.unlocked;
  }

  public getAudioEnvironmentMode(): AudioEnvironmentMode {
    return this.audioEnvMode;
  }

  public getActiveAmbientLoopCount(): number {
    if (this.disposed || !this.unlocked || this.settings.muted || this.onMenuScreen) {
      return 0;
    }
    return this.ambientLoopRegistry.size;
  }

  public getDiagnostics(): AudioDiagnostics {
    const totalCount =
      Object.keys(BUTTON_SOUND_SPRITES).length + Object.keys(ONE_SHOT_FILES).length;
    return {
      unlocked: this.unlocked,
      ctxState: this.ctx ? this.ctx.state : 'uninitialized',
      loadedCount: this.buffers.size,
      totalCount,
      overridesLoaded: this.overrideLoader.getLoadedCount(),
      failedFiles: [...this.failedSamples],
      musicRunning:
        this.customMusicEngines[this.settings.menuMusicTheme]?.isRunning() ??
        this.musicEngines[this.settings.menuMusicTheme]?.isRunning() ??
        false,
      musicTheme: this.settings.menuMusicTheme,
      machineAudioActive: this.machineAudioActive,
      preset: this.settings.ambiencePreset,
      equipmentVolume: this.settings.equipmentVolume,
      equipmentMuted: this.settings.equipmentMuted,
      liveFanGain: this.liveFanGain,
      windVolume: this.settings.windVolume,
      windMuted: this.settings.windMuted,
      liveWindGain: this.liveWindGain,
      audioEnvironmentMode: this.audioEnvMode,
      activeAmbientLoops: this.getActiveAmbientLoopCount()
    };
  }

  private getOrCreateMusicEngine(theme: MenuMusicTheme): MenuMusicTrack | null {
    if (!this.ctx || !this.musicGain) return null;
    const overrideBuf = this.overrideLoader.getMusicBuffer(theme);
    if (overrideBuf) {
      if (!this.customMusicEngines[theme]) {
        this.customMusicEngines[theme] = new FileMusicTrack(this.ctx, this.musicGain, overrideBuf);
      }
      return this.customMusicEngines[theme] ?? null;
    }
    const existing = this.musicEngines[theme];
    if (existing) return existing;
    const engine: MenuMusicTrack =
      theme === 'goth_house'
        ? new GothHouseMusicEngine(this.ctx, this.musicGain)
        : theme === 'horizon'
          ? new FlightSimMusicEngine(this.ctx, this.musicGain)
          : new TerrariaMusicEngine(this.ctx, this.musicGain);
    this.musicEngines[theme] = engine;
    return engine;
  }

  public applySettings(
    s: Pick<
      BootSettings,
      | 'audioMuted'
      | 'masterVolume'
      | 'musicVolume'
      | 'sfxVolume'
      | 'equipmentVolume'
      | 'equipmentMuted'
      | 'windVolume'
      | 'windMuted'
      | 'ambienceVolume'
      | 'ambiencePreset'
      | 'menuMusicTheme'
    >
  ): void {
    const themeChanged = s.menuMusicTheme !== this.settings.menuMusicTheme;
    const prevTheme = this.settings.menuMusicTheme;
    this.settings = {
      muted: s.audioMuted,
      masterVolume: s.masterVolume,
      musicVolume: s.musicVolume,
      sfxVolume: s.sfxVolume,
      equipmentVolume: s.equipmentVolume,
      equipmentMuted: s.equipmentMuted,
      windVolume: s.windVolume,
      windMuted: s.windMuted,
      ambienceVolume: s.ambienceVolume,
      ambiencePreset: s.ambiencePreset,
      menuMusicTheme: s.menuMusicTheme
    };
    this.recomputeLiveFanGain();
    this.recomputeLiveWindGain();
    if (themeChanged && this.unlocked) {
      this.musicEngines[prevTheme]?.stop();
      this.customMusicEngines[prevTheme]?.stop();
      this.syncMusicAndAmbienceState();
    } else {
      this.syncEnvironmentLoops();
      this.syncBusVolumes();
    }
  }

  private recomputeLiveFanGain(): void {
    if (
      this.audioEnvMode !== 'yard' ||
      this.settings.muted ||
      this.onMenuScreen ||
      this.settings.equipmentMuted ||
      this.lastFanNorm <= 0
    ) {
      this.liveFanGain = 0;
    } else {
      this.liveFanGain = this.lastFanNorm * 0.095 * this.settings.equipmentVolume;
    }
  }

  private getPresetWindBase(p: AmbiencePreset): number {
    const base = p === 'rooftop' ? 0.065 : p === 'workshop' ? 0.008 : 0.028;
    const weatherMult =
      this.envWeather === 'breezy'
        ? 1.45
        : this.envWeather === 'chilly'
          ? 1.16
          : this.envWeather === 'overcast'
            ? 1.06
            : this.envWeather === 'heatwave'
              ? 0.82
              : 1.0;
    return base * weatherMult;
  }

  public setEnvironmentAtmosphere(season: Season, timeOfDay: TimeOfDay, weather: WeatherMood): void {
    this.envSeason = season;
    this.envTimeOfDay = timeOfDay;
    this.envWeather = weather;
    this.syncYardTimers();
    this.applyAmbiencePresetNodes();
  }

  private recomputeLiveWindGain(): void {
    this.presetWindBase = this.getPresetWindBase(this.settings.ambiencePreset);
    if (
      this.audioEnvMode !== 'yard' ||
      this.onMenuScreen ||
      this.settings.muted ||
      this.settings.windMuted ||
      this.settings.windVolume <= 0
    ) {
      this.liveWindGain = 0;
    } else {
      this.liveWindGain = this.presetWindBase * this.settings.windVolume;
    }
  }

  public setMuted(m: boolean): void {
    this.settings.muted = m;
    this.syncEnvironmentLoops();
    this.recomputeLiveFanGain();
    this.recomputeLiveWindGain();
    this.syncBusVolumes();
  }

  public setAudioEnvironmentMode(mode: AudioEnvironmentMode): void {
    const changed = this.audioEnvMode !== mode;
    this.audioEnvMode = mode;
    this.onMenuScreen = mode === 'menu';
    if (mode === 'menu') {
      this.stopShockSequence();
      this.machineAudioActive = false;
      this.lastFanNorm = 0;
    } else if (mode === 'kitchen') {
      this.machineAudioActive = false;
      this.lastFanNorm = 0;
    }
    this.syncEnvironmentLoops();
    this.recomputeLiveFanGain();
    this.recomputeLiveWindGain();
    if (changed) {
      this.syncMusicAndAmbienceState();
    } else {
      this.syncBusVolumes();
    }
  }

  public setMenuMode(inMenu: boolean): void {
    if (inMenu) {
      this.setAudioEnvironmentMode('menu');
    } else {
      this.setAudioEnvironmentMode(this.audioEnvMode === 'menu' ? 'yard' : this.audioEnvMode);
    }
  }

  public stopShockSequence(): void {
    for (const id of this.shockTimers) {
      window.clearTimeout(id);
    }
    this.shockTimers = [];
  }

  private syncBusVolumes(): void {
    if (
      !this.ctx ||
      !this.masterGain ||
      !this.musicGain ||
      !this.sfxGain ||
      !this.equipmentGain ||
      !this.ambienceGain ||
      !this.windBusGain
    ) {
      return;
    }
    const t = this.ctx.currentTime;
    const m = this.settings.muted ? 0 : this.settings.masterVolume;
    this.masterGain.gain.setTargetAtTime(m, t, 0.05);
    this.musicGain.gain.setTargetAtTime(this.settings.musicVolume, t, 0.08);
    this.sfxGain.gain.setTargetAtTime(this.settings.sfxVolume, t, 0.05);
    const equipLevel = this.settings.equipmentMuted ? 0 : this.settings.equipmentVolume;
    this.equipmentGain.gain.setTargetAtTime(equipLevel, t, 0.05);
    // Completely mute jobsite ambience (drone/birds) while on the Main Menu so soundtrack is crystal clear
    const ambScale = this.onMenuScreen ? 0 : 1.0;
    this.ambienceGain.gain.setTargetAtTime(this.settings.ambienceVolume * ambScale, t, 0.2);

    // Dedicated outdoor wind bus decoupled from ambienceGain; exact 0 silence in menu/kitchen or when muted
    const windLevel =
      this.audioEnvMode === 'yard' &&
      !this.onMenuScreen &&
      !this.settings.muted &&
      !this.settings.windMuted &&
      this.settings.windVolume > 0
        ? this.settings.windVolume
        : 0;
    this.windBusGain.gain.cancelScheduledValues(t);
    if (windLevel === 0) {
      this.windBusGain.gain.setValueAtTime(0, t);
    } else {
      this.windBusGain.gain.setTargetAtTime(windLevel, t, 0.08);
    }

    this.applyAmbiencePresetNodes();
  }

  private syncMusicAndAmbienceState(): void {
    if (!this.unlocked) return;
    if (this.onMenuScreen) {
      const active = this.getOrCreateMusicEngine(this.settings.menuMusicTheme);
      for (const [k, eng] of Object.entries(this.musicEngines)) {
        if (k !== this.settings.menuMusicTheme || this.overrideLoader.getMusicBuffer(k)) {
          eng?.stop();
        }
      }
      for (const [k, eng] of Object.entries(this.customMusicEngines)) {
        if (k !== this.settings.menuMusicTheme) eng?.stop();
      }
      active?.start();
    } else {
      Object.values(this.musicEngines).forEach((eng) => eng?.stop());
      Object.values(this.customMusicEngines).forEach((eng) => eng?.stop());
    }
    this.syncBusVolumes();
  }

  private applyAmbiencePresetNodes(): void {
    this.recomputeLiveWindGain();
    const p = this.settings.ambiencePreset;
    if (this.audioEnvMode === 'yard' && this.unlocked && !this.disposed && !this.settings.muted) {
      if (p === 'suburban') {
        this.stopDroneLoop();
      } else {
        this.ensureDroneLoop();
      }
    }
    if (!this.ctx || !this.windFilter || !this.windLp || !this.windGain) return;
    const t = this.ctx.currentTime;
    const windBase = this.getPresetWindBase(p);
    if (p === 'suburban') {
      // Quiet residential backyard: soft low breeze + birdsong/crickets only (zero background buzz/hum when unit is off)
      this.windFilter.frequency.setTargetAtTime(this.envWeather === 'breezy' ? 310 : 260, t, 0.4);
      this.windLp.frequency.setTargetAtTime(this.envWeather === 'breezy' ? 620 : 520, t, 0.4);
      this.windGain.gain.setTargetAtTime(windBase, t, 0.25);
    } else if (p === 'rooftop') {
      this.windFilter.frequency.setTargetAtTime(340, t, 0.4);
      this.windLp.frequency.setTargetAtTime(520, t, 0.4);
      this.windGain.gain.setTargetAtTime(windBase, t, 0.25);
      this.droneOsc?.frequency.setTargetAtTime(64, t, 0.3);
      this.droneGain?.gain.setTargetAtTime(0.036, t, 0.4);
    } else {
      // Quiet workshop interior room tone
      this.windFilter.frequency.setTargetAtTime(190, t, 0.4);
      this.windLp.frequency.setTargetAtTime(520, t, 0.4);
      this.windGain.gain.setTargetAtTime(windBase, t, 0.25);
      this.droneOsc?.frequency.setTargetAtTime(60, t, 0.3);
      this.droneGain?.gain.setTargetAtTime(0.022, t, 0.4);
    }
  }

  public unlock(): void {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      void this.ctx.resume();

      // Tiny silent audio tag shim reliably unlocks iOS Safari hardware mute path
      const silentAudio = document.createElement('audio');
      silentAudio.src =
        'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
      silentAudio.play().catch(() => {});

      this.initBusesAndContinuousNodes();
      this.unlocked = true;
      this.syncEnvironmentLoops();
      this.syncMusicAndAmbienceState();
      void this.loadSampleLibrary();
    } catch {
      // ignore
    }
  }

  private safeDisconnect(node: AudioNode | null | undefined): void {
    if (!node) return;
    try {
      node.disconnect();
    } catch {
      // Node may already be disconnected
    }
  }

  private stopAndDisconnectSource(
    src: AudioScheduledSourceNode | null | undefined,
    fromRegistry = false
  ): void {
    if (!src) return;
    try {
      src.stop();
    } catch {
      // Source may already be stopped
    }
    this.safeDisconnect(src);
    if (fromRegistry) {
      this.ambientLoopRegistry.delete(src);
    }
  }

  private clearAmbientTimers(): void {
    if (this.birdTimerId !== null) {
      window.clearInterval(this.birdTimerId);
      this.birdTimerId = null;
    }
    if (this.cricketTimerId !== null) {
      window.clearInterval(this.cricketTimerId);
      this.cricketTimerId = null;
    }
  }

  private syncYardTimers(): void {
    this.clearAmbientTimers();
    if (
      this.disposed ||
      !this.unlocked ||
      this.audioEnvMode !== 'yard' ||
      this.settings.muted ||
      this.settings.ambienceVolume <= 0 ||
      this.settings.ambiencePreset !== 'suburban'
    ) {
      return;
    }

    if (this.envTimeOfDay !== 'dusk_night') {
      this.birdTimerId = window.setInterval(() => {
        if (
          this.disposed ||
          !this.ctx ||
          !this.ambienceGain ||
          this.audioEnvMode !== 'yard' ||
          this.settings.muted ||
          this.settings.ambienceVolume <= 0 ||
          this.settings.ambiencePreset !== 'suburban' ||
          this.envTimeOfDay === 'dusk_night'
        ) {
          return;
        }
        const baseChance =
          this.envSeason === 'spring' || this.envSeason === 'summer'
            ? this.envTimeOfDay === 'morning' || this.envTimeOfDay === 'midday'
              ? 0.42
              : 0.24
            : this.envSeason === 'fall'
              ? 0.18
              : 0.08;
        if (Math.random() > baseChance) return;
        this.playDistantBird();
      }, 5200);
    } else if (this.envSeason !== 'winter') {
      this.cricketTimerId = window.setInterval(() => {
        if (
          this.disposed ||
          !this.ctx ||
          !this.ambienceGain ||
          this.audioEnvMode !== 'yard' ||
          this.settings.muted ||
          this.settings.ambienceVolume <= 0 ||
          this.settings.ambiencePreset !== 'suburban' ||
          this.envTimeOfDay !== 'dusk_night' ||
          this.envSeason === 'winter'
        ) {
          return;
        }
        if (Math.random() > 0.58) return;
        this.playDistantCricket();
      }, 2900);
    }
  }

  private stopDroneLoop(): void {
    this.stopAndDisconnectSource(this.droneOsc, true);
    this.safeDisconnect(this.droneGain);
    this.droneOsc = null;
    this.droneGain = null;
  }

  private ensureDroneLoop(): void {
    if (this.droneOsc || !this.ctx || !this.ambienceGain) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    const isRooftop = this.settings.ambiencePreset === 'rooftop';
    osc.frequency.value = isRooftop ? 64 : 60;
    const gain = this.ctx.createGain();
    gain.gain.value = isRooftop ? 0.036 : 0.022;
    osc.connect(gain).connect(this.ambienceGain);
    osc.start();
    this.droneOsc = osc;
    this.droneGain = gain;
    this.ambientLoopRegistry.add(osc);
  }

  private startYardAmbientLoops(): void {
    if (!this.ctx || !this.windBusGain || !this.pinkNoiseBuf) return;
    if (!this.windSrc) {
      const ctx = this.ctx;
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = this.pinkNoiseBuf;
      windSrc.loop = true;

      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 260;
      windFilter.Q.value = 0.7;

      const windLp = ctx.createBiquadFilter();
      windLp.type = 'lowpass';
      windLp.frequency.value = 520;

      const windGain = ctx.createGain();
      windGain.gain.value = this.getPresetWindBase(this.settings.ambiencePreset);

      const gustOsc = ctx.createOscillator();
      gustOsc.frequency.value = 0.11;
      const gustGain = ctx.createGain();
      gustGain.gain.value = 75;
      gustOsc.connect(gustGain).connect(windFilter.frequency);
      gustOsc.start();

      windSrc.connect(windFilter).connect(windLp).connect(windGain).connect(this.windBusGain);
      windSrc.start();

      this.windSrc = windSrc;
      this.windFilter = windFilter;
      this.windLp = windLp;
      this.windGain = windGain;
      this.gustOsc = gustOsc;
      this.gustGain = gustGain;
      this.ambientLoopRegistry.add(windSrc);
      this.ambientLoopRegistry.add(gustOsc);
    }

    if (this.settings.ambiencePreset !== 'suburban') {
      this.ensureDroneLoop();
    } else {
      this.stopDroneLoop();
    }
    this.syncYardTimers();
  }

  private teardownYardAmbientLoops(): void {
    this.clearAmbientTimers();
    this.stopAndDisconnectSource(this.windSrc, true);
    this.stopAndDisconnectSource(this.gustOsc, true);
    this.safeDisconnect(this.gustGain);
    this.safeDisconnect(this.windFilter);
    this.safeDisconnect(this.windLp);
    this.safeDisconnect(this.windGain);
    this.windSrc = null;
    this.gustOsc = null;
    this.gustGain = null;
    this.windFilter = null;
    this.windLp = null;
    this.windGain = null;
    this.stopDroneLoop();
  }

  private startKitchenAmbientLoops(): void {
    if (!this.ctx || !this.ambienceGain || !this.pinkNoiseBuf || this.hoodSrc) return;
    const ctx = this.ctx;
    const hoodSrc = ctx.createBufferSource();
    hoodSrc.buffer = this.pinkNoiseBuf;
    hoodSrc.loop = true;
    const hoodBp = ctx.createBiquadFilter();
    hoodBp.type = 'bandpass';
    hoodBp.frequency.value = 185;
    hoodBp.Q.value = 0.65;
    const hoodGain = ctx.createGain();
    hoodGain.gain.value = 0.058;
    hoodSrc.connect(hoodBp).connect(hoodGain).connect(this.ambienceGain);
    hoodSrc.start();

    this.hoodSrc = hoodSrc;
    this.hoodBp = hoodBp;
    this.hoodGain = hoodGain;
    this.ambientLoopRegistry.add(hoodSrc);
  }

  private teardownKitchenAmbientLoops(): void {
    this.stopAndDisconnectSource(this.hoodSrc, true);
    this.safeDisconnect(this.hoodBp);
    this.safeDisconnect(this.hoodGain);
    this.hoodSrc = null;
    this.hoodBp = null;
    this.hoodGain = null;
  }

  private ensureCarrierHumLoops(): void {
    if (!this.ctx || !this.equipmentGain || this.humOscs.length > 0) return;
    const ctx = this.ctx;
    const humGain = ctx.createGain();
    humGain.gain.value = 0;
    const humLp = ctx.createBiquadFilter();
    humLp.type = 'lowpass';
    humLp.frequency.value = 280;
    humLp.connect(humGain).connect(this.equipmentGain);

    const harmonics: Array<{ freq: number; type: OscillatorType }> = [
      { freq: 60, type: 'sawtooth' },
      { freq: 120, type: 'triangle' },
      { freq: 180, type: 'sine' }
    ];
    const subGains: GainNode[] = [];
    this.humOscs = harmonics.map((h) => {
      const osc = ctx.createOscillator();
      osc.type = h.type;
      osc.frequency.value = h.freq;
      const g = ctx.createGain();
      g.gain.value = h.freq === 60 ? 0.5 : h.freq === 120 ? 0.35 : 0.15;
      osc.connect(g).connect(humLp);
      osc.start();
      subGains.push(g);
      return osc;
    });
    this.humSubGains = subGains;
    this.humLp = humLp;
    this.humGain = humGain;
  }

  private teardownCarrierHumLoops(): void {
    for (const o of this.humOscs) {
      this.stopAndDisconnectSource(o, false);
    }
    this.humOscs = [];
    for (const g of this.humSubGains) {
      this.safeDisconnect(g);
    }
    this.humSubGains = [];
    this.safeDisconnect(this.humLp);
    this.safeDisconnect(this.humGain);
    this.humLp = null;
    this.humGain = null;
  }

  private ensureCarrierFanLoops(): void {
    if (!this.ctx || !this.equipmentGain || !this.pinkNoiseBuf || this.fanSrc) return;
    const ctx = this.ctx;
    const fanSrc = ctx.createBufferSource();
    fanSrc.buffer = this.pinkNoiseBuf;
    fanSrc.loop = true;
    const fanBp = ctx.createBiquadFilter();
    fanBp.type = 'bandpass';
    fanBp.frequency.value = 290;
    fanBp.Q.value = 0.55;
    const fanLp = ctx.createBiquadFilter();
    fanLp.type = 'lowpass';
    fanLp.frequency.value = 950;
    const fanGain = ctx.createGain();
    fanGain.gain.value = 0;

    const fanModOsc = ctx.createOscillator();
    fanModOsc.frequency.value = 41.25;
    const fanModGain = ctx.createGain();
    fanModGain.gain.value = 0;
    fanModOsc.connect(fanModGain).connect(fanGain.gain);
    fanModOsc.start();

    fanSrc.connect(fanBp).connect(fanLp).connect(fanGain).connect(this.equipmentGain);
    fanSrc.start();

    this.fanSrc = fanSrc;
    this.fanBp = fanBp;
    this.fanLp = fanLp;
    this.fanGain = fanGain;
    this.fanModOsc = fanModOsc;
    this.fanModGain = fanModGain;
  }

  private teardownCarrierFanLoops(): void {
    this.stopAndDisconnectSource(this.fanSrc, false);
    this.stopAndDisconnectSource(this.fanModOsc, false);
    this.safeDisconnect(this.fanModGain);
    this.safeDisconnect(this.fanBp);
    this.safeDisconnect(this.fanLp);
    this.safeDisconnect(this.fanGain);
    this.fanSrc = null;
    this.fanModOsc = null;
    this.fanModGain = null;
    this.fanBp = null;
    this.fanLp = null;
    this.fanGain = null;
  }

  private teardownCarrierEquipmentLoops(): void {
    this.teardownCarrierHumLoops();
    this.teardownCarrierFanLoops();
    this.machineAudioActive = false;
  }

  private ensureFryerBurnerLoop(): void {
    if (!this.ctx || !this.equipmentGain || !this.pinkNoiseBuf || this.burnerSrc) return;
    const ctx = this.ctx;
    const burnerSrc = ctx.createBufferSource();
    burnerSrc.buffer = this.pinkNoiseBuf;
    burnerSrc.loop = true;
    const burnerLp = ctx.createBiquadFilter();
    burnerLp.type = 'lowpass';
    burnerLp.frequency.value = 420;
    const burnerGain = ctx.createGain();
    burnerGain.gain.value = 0;
    burnerSrc.connect(burnerLp).connect(burnerGain).connect(this.equipmentGain);
    burnerSrc.start();
    this.burnerSrc = burnerSrc;
    this.burnerLp = burnerLp;
    this.burnerGain = burnerGain;
  }

  private teardownFryerBurnerLoop(): void {
    this.stopAndDisconnectSource(this.burnerSrc, false);
    this.safeDisconnect(this.burnerLp);
    this.safeDisconnect(this.burnerGain);
    this.burnerSrc = null;
    this.burnerLp = null;
    this.burnerGain = null;
  }

  private ensureFryerSizzleLoop(): void {
    if (!this.ctx || !this.equipmentGain || !this.pinkNoiseBuf || this.sizzleSrc) return;
    const ctx = this.ctx;
    const sizzleSrc = ctx.createBufferSource();
    sizzleSrc.buffer = this.pinkNoiseBuf;
    sizzleSrc.loop = true;
    const sizzleHp = ctx.createBiquadFilter();
    sizzleHp.type = 'highpass';
    sizzleHp.frequency.value = 3200;
    const sizzleLp = ctx.createBiquadFilter();
    sizzleLp.type = 'lowpass';
    sizzleLp.frequency.value = 7800;
    const sizzleGain = ctx.createGain();
    sizzleGain.gain.value = 0;
    sizzleSrc.connect(sizzleHp).connect(sizzleLp).connect(sizzleGain).connect(this.equipmentGain);
    sizzleSrc.start();
    this.sizzleSrc = sizzleSrc;
    this.sizzleHp = sizzleHp;
    this.sizzleLp = sizzleLp;
    this.sizzleGain = sizzleGain;
  }

  private teardownFryerSizzleLoop(): void {
    this.stopAndDisconnectSource(this.sizzleSrc, false);
    this.safeDisconnect(this.sizzleHp);
    this.safeDisconnect(this.sizzleLp);
    this.safeDisconnect(this.sizzleGain);
    this.sizzleSrc = null;
    this.sizzleHp = null;
    this.sizzleLp = null;
    this.sizzleGain = null;
  }

  private teardownFryerEquipmentLoops(): void {
    this.teardownFryerBurnerLoop();
    this.teardownFryerSizzleLoop();
  }

  private syncEnvironmentLoops(): void {
    if (this.disposed || !this.unlocked || this.settings.muted || this.audioEnvMode === 'menu') {
      this.teardownYardAmbientLoops();
      this.teardownKitchenAmbientLoops();
      this.teardownCarrierEquipmentLoops();
      this.teardownFryerEquipmentLoops();
      return;
    }

    if (this.audioEnvMode === 'yard') {
      this.teardownKitchenAmbientLoops();
      this.teardownFryerEquipmentLoops();
      this.startYardAmbientLoops();
      return;
    }

    // Kitchen mode: strictly exhaust hood ambient loop only — zero wind/birds/crickets/AC hum!
    this.teardownYardAmbientLoops();
    this.teardownCarrierEquipmentLoops();
    this.startKitchenAmbientLoops();
  }

  private initBusesAndContinuousNodes(): void {
    if (!this.ctx) return;
    const ctx = this.ctx;

    this.masterGain = ctx.createGain();
    this.musicGain = ctx.createGain();
    this.sfxGain = ctx.createGain();
    this.equipmentGain = ctx.createGain();
    this.ambienceGain = ctx.createGain();
    this.windBusGain = ctx.createGain();
    this.windBusGain.gain.value = 0;

    this.musicGain.connect(this.masterGain);
    this.sfxGain.connect(this.masterGain);
    this.equipmentGain.connect(this.masterGain);
    this.ambienceGain.connect(this.masterGain);
    this.windBusGain.connect(this.masterGain);
    this.masterGain.connect(ctx.destination);

    this.getOrCreateMusicEngine(this.settings.menuMusicTheme);

    // Reusable stereo pink-ish noise buffer (shared lazily by fan / wind / hood / burner / sizzle)
    const bufLen = ctx.sampleRate * 3;
    const pinkBuf = ctx.createBuffer(2, bufLen, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = pinkBuf.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < bufLen; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.06) * 2.2));
      }
    }
    this.pinkNoiseBuf = pinkBuf;
    this.syncBusVolumes();
  }

  private playDistantBird(): void {
    if (!this.ctx || !this.ambienceGain) return;
    const t = this.ctx.currentTime;
    const base = 2400 + Math.random() * 1100;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(base, t);
    osc.frequency.exponentialRampToValueAtTime(base * 1.28, t + 0.07);
    osc.frequency.exponentialRampToValueAtTime(base * 0.92, t + 0.16);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.016, t + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    osc.connect(g).connect(this.ambienceGain);
    osc.start(t);
    osc.stop(t + 0.2);
  }

  private playDistantCricket(): void {
    if (!this.ctx || !this.ambienceGain) return;
    const t = this.ctx.currentTime;
    const freq = 4150 + Math.random() * 240;
    for (let i = 0; i < 3; i++) {
      const st = t + i * 0.068;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, st);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(0.007, st + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 0.048);
      osc.connect(g).connect(this.ambienceGain);
      osc.start(st);
      osc.stop(st + 0.055);
    }
  }

  private async loadSampleLibrary(): Promise<void> {
    if (!this.ctx || this.loadingSamples) return;
    this.loadingSamples = true;
    const allFiles = [
      ...Object.values(BUTTON_SOUND_SPRITES).map((s) => s.file),
      ...Object.values(ONE_SHOT_FILES)
    ];

    this.failedSamples = [];
    await Promise.allSettled([
      this.overrideLoader.loadManifest(this.ctx).then(() => {
        if (!this.disposed && this.onMenuScreen && this.overrideLoader.getMusicBuffer(this.settings.menuMusicTheme)) {
          this.syncMusicAndAmbienceState();
        }
      }),
      ...allFiles.map(async (file) => {
        try {
          const resp = await fetch(`/audio/sfx/${file}`);
          if (this.disposed || !resp.ok || !this.ctx || (resp.headers.get('content-type') ?? '').includes('text/html')) {
            if (!this.disposed) this.failedSamples.push(file);
            return;
          }
          const arr = await resp.arrayBuffer();
          if (this.disposed || !this.ctx) return;
          const buf = await this.ctx.decodeAudioData(arr);
          this.buffers.set(file, buf);
        } catch {
          if (!this.disposed) this.failedSamples.push(file);
          // Graceful fallback to synthesized acoustics if a format fails (e.g. .ogg on Safari)
        }
      })
    ]);
  }

  private playSprite(key: keyof typeof BUTTON_SOUND_SPRITES, phase: 'down' | 'up', gainVal = 0.65, playbackRate = 1.0): boolean {
    if (!this.ctx || !this.sfxGain) return false;
    const def = BUTTON_SOUND_SPRITES[key];
    const buf = this.buffers.get(def.file);
    if (!buf) return false;

    const idx = Math.floor(Math.random() * def.count) + 1;
    const startMs = phase === 'down' ? idx * 1000 : idx * 1000 + 200;
    const durMs = phase === 'down' ? 190 : 520;
    const offsetSec = startMs / 1000;
    if (offsetSec >= buf.duration) return false;

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = playbackRate * (0.96 + Math.random() * 0.08);
    const g = this.ctx.createGain();
    g.gain.value = gainVal;
    src.connect(g).connect(this.sfxGain);
    src.start(this.ctx.currentTime, offsetSec, Math.min(durMs / 1000, buf.duration - offsetSec));
    return true;
  }

  private playOneShot(key: keyof typeof ONE_SHOT_FILES, gainVal = 0.45, playbackRate = 1.0): boolean {
    if (!this.ctx || !this.sfxGain) return false;
    const file = ONE_SHOT_FILES[key];
    const buf = this.buffers.get(file);
    if (!buf) return false;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = playbackRate * (0.95 + Math.random() * 0.1);
    const g = this.ctx.createGain();
    g.gain.value = gainVal;
    src.connect(g).connect(this.sfxGain);
    src.start(this.ctx.currentTime);
    return true;
  }

  public updateAmbientMachine(
    compRunning: boolean,
    compLockedRotor: boolean,
    fanRpm: number,
    opts?: { fanStalled?: boolean; headPsi?: number }
  ): void {
    const fanActive = fanRpm >= 5;
    const fanStalled = !!opts?.fanStalled && !fanActive;
    const humActive = compLockedRotor || compRunning || fanStalled;

    if (this.settings.muted || this.onMenuScreen || this.audioEnvMode === 'kitchen') {
      this.lastFanNorm = 0;
      this.liveFanGain = 0;
      this.teardownCarrierEquipmentLoops();
      return;
    }

    const fanNorm = fanActive ? Math.max(0, Math.min(1, fanRpm / 825)) : 0;
    this.lastFanNorm = fanNorm;
    this.recomputeLiveFanGain();

    if (!this.ctx || !this.equipmentGain) {
      return;
    }
    const t = this.ctx.currentTime;
    const headPsi = opts?.headPsi ?? 310;
    const headRatio = Math.max(0, Math.min(1, (headPsi - 310) / 300));

    if (humActive) {
      this.ensureCarrierHumLoops();
      if (this.humGain && this.humOscs.length >= 3) {
        if (compLockedRotor) {
          this.humOscs[0].frequency.setTargetAtTime(58, t, 0.05);
          this.humOscs[1].frequency.setTargetAtTime(116, t, 0.05);
          this.humOscs[2].frequency.setTargetAtTime(174, t, 0.05);
          this.humGain.gain.setTargetAtTime(0.145, t, 0.04);
        } else if (compRunning) {
          const pitchShift = headRatio * 24;
          this.humOscs[0].frequency.setTargetAtTime(60 + pitchShift, t, 0.12);
          this.humOscs[1].frequency.setTargetAtTime(120 + pitchShift * 2, t, 0.12);
          this.humOscs[2].frequency.setTargetAtTime(180 + pitchShift * 2.5, t, 0.12);
          this.humGain.gain.setTargetAtTime(0.052 + headRatio * 0.048, t, 0.15);
        } else {
          // Stalled PSC condenser fan motor humming under power
          this.humOscs[0].frequency.setTargetAtTime(120, t, 0.08);
          this.humOscs[1].frequency.setTargetAtTime(240, t, 0.08);
          this.humOscs[2].frequency.setTargetAtTime(180, t, 0.08);
          this.humGain.gain.setTargetAtTime(0.032, t, 0.1);
        }
      }
    } else {
      this.teardownCarrierHumLoops();
    }

    if (fanActive) {
      this.ensureCarrierFanLoops();
      if (this.fanGain && this.fanModOsc && this.fanModGain) {
        const bpf = Math.max(6, (3 * fanRpm) / 60);
        this.fanModOsc.frequency.setTargetAtTime(bpf, t, 0.1);
        this.fanGain.gain.setTargetAtTime(fanNorm * 0.095, t, 0.18);
        this.fanModGain.gain.setTargetAtTime(fanNorm * 0.012, t, 0.18);
      }
    } else {
      this.liveFanGain = 0;
      this.teardownCarrierFanLoops();
    }

    this.machineAudioActive = humActive || fanActive;
  }

  public updateFryerAudio(opts: {
    active: boolean;
    pilotLit: boolean;
    burnersFiring: boolean;
    oilBoiling: number;
    doorOpen: boolean;
  }): void {
    if (!opts.active || this.settings.muted || this.onMenuScreen) {
      this.teardownFryerEquipmentLoops();
      if (!opts.active && !this.onMenuScreen && this.audioEnvMode === 'kitchen') {
        this.setAudioEnvironmentMode('yard');
      }
      return;
    }

    if (this.audioEnvMode !== 'kitchen') {
      this.setAudioEnvironmentMode('kitchen');
    }

    if (!this.ctx || !this.equipmentGain) return;
    const t = this.ctx.currentTime;
    const doorMult = opts.doorOpen ? 1.35 : 0.85;
    if (this.hoodGain) {
      this.hoodGain.gain.setTargetAtTime(0.058, t, 0.25);
    }

    if (opts.burnersFiring || opts.pilotLit) {
      this.ensureFryerBurnerLoop();
      this.burnerGain?.gain.setTargetAtTime(
        opts.burnersFiring ? 0.115 * doorMult : 0.014 * doorMult,
        t,
        0.16
      );
    } else {
      this.teardownFryerBurnerLoop();
    }

    const sizzleTarget = opts.oilBoiling > 0.05 ? Math.min(0.085, opts.oilBoiling * 0.075) : 0;
    if (sizzleTarget > 0) {
      this.ensureFryerSizzleLoop();
      this.sizzleGain?.gain.setTargetAtTime(sizzleTarget, t, 0.22);
    } else {
      this.teardownFryerSizzleLoop();
    }
  }

  public triggerHaptic(patternMs: number[] = [12]): void {
    if (!this.unlocked) return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(patternMs);
      } catch {
        // ignore
      }
    } else if (this.hapticCallback) {
      this.hapticCallback(1.5, 40);
    }
  }

  public playXpTick(progress01: number): void {
    if (this.settings.muted || !this.ctx || !this.sfxGain) return;
    const override = this.overrideLoader.getSfxBuffer('xp_tick');
    if (override) {
      const src = this.ctx.createBufferSource();
      src.buffer = override;
      src.playbackRate.value = 0.92 + Math.max(0, Math.min(1, progress01)) * 0.32;
      const g = this.ctx.createGain();
      g.gain.value = 0.55;
      src.connect(g).connect(this.sfxGain);
      src.start(this.ctx.currentTime);
      return;
    }
    const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98];
    const p = Math.max(0, Math.min(1, progress01));
    const idx = Math.min(scale.length - 1, Math.floor(p * scale.length));
    const freq = scale[idx];
    const t = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);

    const shimmer = this.ctx.createOscillator();
    shimmer.type = 'sine';
    shimmer.frequency.setValueAtTime(freq * 2, t);
    const sG = this.ctx.createGain();
    sG.gain.value = 0.28;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.068, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);

    osc.connect(g);
    shimmer.connect(sG).connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    shimmer.start(t);
    osc.stop(t + 0.3);
    shimmer.stop(t + 0.3);
  }

  public playCue(cue: AudioCue): void {
    this.triggerHaptic(cue === 'arc_flash' || cue === 'fuse_pop' ? [25, 20, 40] : [10]);
    if (this.settings.muted || !this.ctx || !this.sfxGain) return;
    const overrideBuf = this.overrideLoader.getSfxBuffer(cue);
    if (overrideBuf) {
      const src = this.ctx.createBufferSource();
      src.buffer = overrideBuf;
      const g = this.ctx.createGain();
      g.gain.value = 0.85;
      src.connect(g).connect(this.sfxGain);
      src.start(this.ctx.currentTime);
      return;
    }
    const t = this.ctx.currentTime;

    switch (cue) {
      case 'dial_click':
        if (!this.playSprite('knob', 'down', 0.65) && !this.playOneShot('uiClick', 0.45)) {
          this.playSynthClick(1100, 0.06, 0.03);
        }
        return;

      case 'switch_on':
        if (!this.playSprite('toggleOn', 'down', 0.7)) {
          this.playOneShot('uiSwitch', 0.5, 1.05);
        }
        return;

      case 'switch_off':
        if (!this.playSprite('toggleOff', 'down', 0.7)) {
          this.playOneShot('uiSwitch', 0.45, 0.86);
        }
        return;

      case 'lock_on':
        this.playSprite('lockClosed', 'down', 0.75);
        this.playOneShot('metalLatch', 0.35);
        return;

      case 'lock_off':
        this.playSprite('lockOpen', 'down', 0.7);
        return;

      case 'panel_open':
        this.playSprite('latch', 'down', 0.65);
        if (!this.playOneShot('metalPot', 0.32, 0.94)) {
          this.playSynthClick(240, 0.08, 0.09);
        }
        return;

      case 'panel_close':
        this.playSprite('latch', 'up', 0.55);
        this.playOneShot('metalPot', 0.28, 0.78);
        return;

      case 'probe_touch':
        if (!this.playSprite('metallic', 'down', 0.5, 1.25)) {
          this.playSynthClick(1600, 0.04, 0.025);
        }
        return;

      case 'bag_place':
        this.playSprite('thump', 'down', 0.78, 0.85);
        this.playOneShot('cloth', 0.42);
        return;

      case 'zipper':
        this.playOneShot('cloth', 0.35, 1.15);
        this.playNoiseSweep(1350, 3400, 0.32, 0.075);
        return;

      case 'ratchet':
        this.playSprite('metallic', 'down', 0.48, 1.05);
        this.playOneShot('metalClick', 0.38, 1.0);
        return;

      case 'ratchet_fast':
        // Crisp 3-tooth rapid ratcheting flip-bit click burst
        this.playSprite('metallic', 'down', 0.5, 1.28);
        this.playOneShot('metalClick', 0.34, 1.32);
        this.playSynthClick(620, 0.1, 0.018, t + 0.032);
        this.playSynthClick(780, 0.08, 0.016, t + 0.064);
        return;

      case 'shop_buy': {
        this.playOneShot('metalLatch', 0.36, 1.15);
        [
          { freq: 587.33, delay: 0.0, peak: 0.085, dur: 0.16, type: 'triangle' as OscillatorType },
          { freq: 880.0, delay: 0.065, peak: 0.095, dur: 0.2, type: 'triangle' as OscillatorType },
          { freq: 1174.66, delay: 0.13, peak: 0.09, dur: 0.28, type: 'sine' as OscillatorType },
          { freq: 1760.0, delay: 0.16, peak: 0.055, dur: 0.32, type: 'sine' as OscillatorType }
        ].forEach((n) => {
          const osc = this.ctx!.createOscillator();
          const g = this.ctx!.createGain();
          const st = t + n.delay;
          osc.type = n.type;
          osc.frequency.setValueAtTime(n.freq, st);
          g.gain.setValueAtTime(0.0001, st);
          g.gain.linearRampToValueAtTime(n.peak, st + 0.005);
          g.gain.exponentialRampToValueAtTime(0.0001, st + n.dur);
          osc.connect(g).connect(this.sfxGain!);
          osc.start(st);
          osc.stop(st + n.dur + 0.02);
        });
        return;
      }

      case 'shop_equip':
        this.playSprite('metallic', 'down', 0.52, 1.18);
        this.playOneShot('metalClick', 0.42, 1.12);
        this.playSynthClick(310, 0.11, 0.025, t + 0.03);
        return;

      case 'gate_latch':
        this.playOneShot('metalClick', 0.55, 0.88);
        this.playSynthClick(240, 0.14, 0.04, t + 0.02);
        this.playSynthClick(165, 0.10, 0.06, t + 0.08);
        return;

      case 'keypad_beep':
        this.playSynthClick(1180, 0.11, 0.055, t);
        return;

      case 'keypad_unlock':
        this.playSynthClick(880, 0.12, 0.08, t);
        this.playSynthClick(1320, 0.14, 0.11, t + 0.09);
        this.playOneShot('metalClick', 0.48, 0.78);
        return;

      case 'keypad_deny':
        this.playSynthClick(280, 0.14, 0.11, t);
        this.playSynthClick(220, 0.14, 0.16, t + 0.13);
        return;

      case 'bin_clatter': {
        // Light hollow polypropylene bounce / tumble thump
        const pitchJitter = 0.90 + Math.random() * 0.24;
        this.playSynthClick(145 * pitchJitter, 0.22, 0.065, t);
        this.playSynthClick(290 * pitchJitter, 0.09, 0.038, t + 0.035);
        return;
      }

      case 'impact': {
        // 4-pulse Milwaukee M12 impact hammer burst layered with metallic ring
        this.playSprite('metallic', 'down', 0.55, 1.15);
        for (let i = 0; i < 4; i++) {
          this.playSynthClick(145 - i * 8, 0.14, 0.032, t + i * 0.038);
        }
        return;
      }

      case 'contactor_clunk':
        this.playSprite('thump', 'down', 0.88, 1.15);
        this.playOneShot('metalLatch', 0.4, 0.85);
        return;

      case 'arc_flash':
        this.playNoiseSweep(4200, 1200, 0.19, 0.28);
        this.playSynthClick(95, 0.2, 0.06, t);
        this.playSynthClick(3100, 0.12, 0.04, t + 0.04);
        return;

      case 'fuse_pop':
        this.playNoiseSweep(5000, 1600, 0.16, 0.22);
        this.playSynthClick(220, 0.18, 0.035);
        return;

      case 'vapor_puff':
        this.playNoiseSweep(7200, 4800, 0.24, 0.13);
        return;

      case 'beep': {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'square';
        osc.frequency.value = 2048;
        g.gain.setValueAtTime(0.055, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
        osc.connect(g).connect(this.sfxGain);
        osc.start(t);
        osc.stop(t + 0.12);
        return;
      }

      case 'bubble': {
        for (let i = 0; i < 2; i++) {
          const st = t + i * 0.065;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.frequency.setValueAtTime(380 + i * 90, st);
          osc.frequency.exponentialRampToValueAtTime(980 + i * 160, st + 0.06);
          g.gain.setValueAtTime(0.06, st);
          g.gain.exponentialRampToValueAtTime(0.0001, st + 0.07);
          osc.connect(g).connect(this.sfxGain);
          osc.start(st);
          osc.stop(st + 0.08);
        }
        return;
      }

      case 'overload_click':
        this.playOneShot('metalClick', 0.55, 0.72);
        this.playSynthClick(620, 0.16, 0.045, t);
        this.playSynthClick(190, 0.14, 0.06, t + 0.012);
        return;

      case 'contactor_chatter': {
        for (let i = 0; i < 6; i++) {
          this.playSynthClick(120 + (i % 2) * 18, 0.085, 0.016, t + i * 0.0167);
        }
        return;
      }

      case 'job_complete': {
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((freq, idx) => {
          const st = t + idx * 0.075;
          const osc = this.ctx!.createOscillator();
          const g = this.ctx!.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, st);
          g.gain.setValueAtTime(0.0001, st);
          g.gain.linearRampToValueAtTime(0.085, st + 0.018);
          g.gain.exponentialRampToValueAtTime(0.0001, st + 0.42);
          osc.connect(g).connect(this.sfxGain!);
          osc.start(st);
          osc.stop(st + 0.45);
        });
        return;
      }

      case 'level_up': {
        // Warm triumphant major-9th harp/chime fanfare + sustained chord bloom
        const notes = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98];
        notes.forEach((freq, idx) => {
          const st = t + idx * 0.07;
          const osc = this.ctx!.createOscillator();
          const harm = this.ctx!.createOscillator();
          const hG = this.ctx!.createGain();
          const g = this.ctx!.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, st);
          harm.type = 'sine';
          harm.frequency.setValueAtTime(freq * 2, st);
          hG.gain.value = 0.24;
          g.gain.setValueAtTime(0.0001, st);
          g.gain.linearRampToValueAtTime(0.082, st + 0.015);
          g.gain.exponentialRampToValueAtTime(0.0001, st + 0.72);
          osc.connect(g);
          harm.connect(hG).connect(g);
          g.connect(this.sfxGain!);
          osc.start(st);
          harm.start(st);
          osc.stop(st + 0.75);
          harm.stop(st + 0.75);
        });
        [523.25, 783.99, 1174.66].forEach((freq) => {
          const st = t + 0.44;
          const osc = this.ctx!.createOscillator();
          const g = this.ctx!.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, st);
          g.gain.setValueAtTime(0.0001, st);
          g.gain.linearRampToValueAtTime(0.055, st + 0.08);
          g.gain.exponentialRampToValueAtTime(0.0001, st + 1.15);
          osc.connect(g).connect(this.sfxGain!);
          osc.start(st);
          osc.stop(st + 1.2);
        });
        return;
      }

      case 'quiz_correct': {
        [659.25, 987.77].forEach((freq, idx) => {
          const st = t + idx * 0.07;
          const osc = this.ctx!.createOscillator();
          const g = this.ctx!.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, st);
          g.gain.setValueAtTime(0.0001, st);
          g.gain.linearRampToValueAtTime(0.07, st + 0.01);
          g.gain.exponentialRampToValueAtTime(0.0001, st + 0.24);
          osc.connect(g).connect(this.sfxGain!);
          osc.start(st);
          osc.stop(st + 0.26);
        });
        return;
      }

      case 'reward_tick': {
        // Warm organic woody/metallic coin-clink tick
        if (!this.playOneShot('metalClick', 0.24, 1.25)) {
          this.playSynthClick(880, 0.04, 0.022, t);
        }
        [1046.5, 2093.0].forEach((freq, idx) => {
          const osc = this.ctx!.createOscillator();
          const g = this.ctx!.createGain();
          osc.type = idx === 0 ? 'triangle' : 'sine';
          osc.frequency.setValueAtTime(freq, t);
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(idx === 0 ? 0.055 : 0.026, t + 0.006);
          g.gain.exponentialRampToValueAtTime(0.0001, t + (idx === 0 ? 0.14 : 0.11));
          osc.connect(g).connect(this.sfxGain!);
          osc.start(t);
          osc.stop(t + 0.16);
        });
        return;
      }

      case 'xp_tick':
        this.playXpTick(0.5);
        return;

      case 'cash_register': {
        // 1. Mechanical drawer slide + latch
        if (!this.playOneShot('metalLatch', 0.38, 1.05)) {
          this.playSynthClick(190, 0.14, 0.045, t);
        }
        this.playNoiseSweep(1100, 2600, 0.11, 0.1);

        // 2. Classic brass cash-register bell strike (inharmonic partials)
        const bellBase = 2093.0; // C7 bright brass ring
        const bellTime = t + 0.085;
        [
          { ratio: 1.0, peak: 0.125, decay: 0.68 },
          { ratio: 2.756, peak: 0.052, decay: 0.42 },
          { ratio: 5.404, peak: 0.024, decay: 0.24 }
        ].forEach((p) => {
          const osc = this.ctx!.createOscillator();
          const g = this.ctx!.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(bellBase * p.ratio, bellTime);
          g.gain.setValueAtTime(0.0001, bellTime);
          g.gain.linearRampToValueAtTime(p.peak, bellTime + 0.002);
          g.gain.exponentialRampToValueAtTime(0.0001, bellTime + p.decay);
          osc.connect(g).connect(this.sfxGain!);
          osc.start(bellTime);
          osc.stop(bellTime + p.decay + 0.03);
        });

        // 3. Bright coin shimmer pings
        [3520, 4186, 4698, 5274].forEach((freq, idx) => {
          const st = t + 0.13 + idx * 0.048;
          const osc = this.ctx!.createOscillator();
          const g = this.ctx!.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, st);
          g.gain.setValueAtTime(0.0001, st);
          g.gain.linearRampToValueAtTime(0.036, st + 0.003);
          g.gain.exponentialRampToValueAtTime(0.0001, st + 0.16);
          osc.connect(g).connect(this.sfxGain!);
          osc.start(st);
          osc.stop(st + 0.18);
        });
        return;
      }

      case 'camera_shutter': {
        // Crisp phone/DSLR double-click mechanical shutter
        this.playSynthClick(2400, 0.09, 0.018, t);
        this.playNoiseSweep(3200, 1800, 0.045, 0.05);
        this.playSynthClick(1650, 0.065, 0.022, t + 0.055);
        return;
      }

      case 'safety_shock': {
        this.stopShockSequence();
        // 1. Electrical arc flash snap + 60/120/180 Hz jolt buzz
        this.playNoiseSweep(5400, 950, 0.24, 0.36);
        this.playSynthClick(2600, 0.18, 0.022, t);
        [60, 120, 180].forEach((f, idx) => {
          const buzz = this.ctx!.createOscillator();
          const buzzG = this.ctx!.createGain();
          buzz.type = idx === 0 ? 'sawtooth' : 'triangle';
          buzz.frequency.setValueAtTime(f * 1.15, t);
          buzz.frequency.exponentialRampToValueAtTime(f, t + 0.26);
          buzzG.gain.setValueAtTime(idx === 0 ? 0.16 : idx === 1 ? 0.11 : 0.06, t);
          buzzG.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
          buzz.connect(buzzG).connect(this.sfxGain!);
          buzz.start(t);
          buzz.stop(t + 0.34);
        });

        // 2. Expressive 3-formant vocal "OUCH!" exhalation + breath noise + "ch" tail
        const vOsc = this.ctx.createOscillator();
        const vF1 = this.ctx.createBiquadFilter();
        const vF2 = this.ctx.createBiquadFilter();
        const vF3 = this.ctx.createBiquadFilter();
        const vG = this.ctx.createGain();
        vOsc.type = 'sawtooth';
        vOsc.frequency.setValueAtTime(220, t + 0.07);
        vOsc.frequency.exponentialRampToValueAtTime(315, t + 0.13);
        vOsc.frequency.exponentialRampToValueAtTime(145, t + 0.42);
        vF1.type = 'bandpass';
        vF1.Q.value = 3.0;
        vF1.frequency.setValueAtTime(760, t + 0.07);
        vF1.frequency.linearRampToValueAtTime(460, t + 0.28);
        vF2.type = 'bandpass';
        vF2.Q.value = 4.2;
        vF2.frequency.setValueAtTime(1220, t + 0.07);
        vF2.frequency.linearRampToValueAtTime(1950, t + 0.28);
        vF3.type = 'bandpass';
        vF3.Q.value = 4.5;
        vF3.frequency.setValueAtTime(2600, t + 0.07);
        vF3.frequency.linearRampToValueAtTime(2800, t + 0.28);
        vG.gain.setValueAtTime(0.0001, t + 0.07);
        vG.gain.linearRampToValueAtTime(0.22, t + 0.12);
        vG.gain.exponentialRampToValueAtTime(0.0001, t + 0.44);
        vOsc.connect(vF1).connect(vG);
        vOsc.connect(vF2).connect(vG);
        vOsc.connect(vF3).connect(vG);
        vG.connect(this.sfxGain);
        vOsc.start(t + 0.07);
        vOsc.stop(t + 0.46);
        // Subtle breath exhalation & sharp "ch" fricative tail
        this.playNoiseSweep(950, 480, 0.36, 0.06);
        const chTid = window.setTimeout(() => {
          if (!this.ctx || !this.sfxGain || this.settings.muted || this.onMenuScreen) return;
          this.playNoiseSweep(3400, 2600, 0.09, 0.11);
        }, 310);
        this.shockTimers.push(chTid);

        // 3. Organic sub-bass double-beat "lub-dub" heartbeat decelerating smoothly over 10 s
        const beatOffsetsSec: number[] = [];
        let acc = 0.24;
        while (acc < 9.5) {
          beatOffsetsSec.push(acc);
          const progress = acc / 9.5;
          acc += 0.46 + progress * 0.34;
        }
        beatOffsetsSec.forEach((sec) => {
          const fade = Math.max(0.14, 1 - sec / 10.2);
          const tid = window.setTimeout(() => {
            if (!this.ctx || !this.sfxGain || this.settings.muted || this.onMenuScreen) return;
            const bt = this.ctx.currentTime;
            // Lub: deep sine thump + chest resonance
            this.playSynthClick(72, 0.3 * fade, 0.12, bt);
            this.playSynthClick(110, 0.14 * fade, 0.07, bt);
            // Dub: softer lower beat
            this.playSynthClick(56, 0.21 * fade, 0.11, bt + 0.145);
          }, Math.round(sec * 1000));
          this.shockTimers.push(tid);
        });

        // 4. Five paired filtered-noise inhale/exhale heavy-breathing swells tapering with 10 s fade
        [0.65, 2.25, 4.05, 5.95, 7.85].forEach((sec, idx) => {
          const fade = Math.max(0.15, 1 - idx * 0.19);
          const tid = window.setTimeout(() => {
            if (!this.ctx || !this.sfxGain || this.settings.muted || this.onMenuScreen) return;
            this.playNoiseSweep(340, 880, 0.62, 0.08 * fade);
            const exTid = window.setTimeout(() => {
              if (!this.ctx || !this.sfxGain || this.settings.muted || this.onMenuScreen) return;
              this.playNoiseSweep(820, 260, 0.82, 0.095 * fade);
            }, 540);
            this.shockTimers.push(exTid);
          }, Math.round(sec * 1000));
          this.shockTimers.push(tid);
        });
        return;
      }

      case 'safety_gameover': {
        this.stopShockSequence();
        this.playNoiseSweep(3800, 700, 0.36, 0.38);
        [185, 138.59, 92.5].forEach((freq, idx) => {
          const st = t + idx * 0.16;
          const osc = this.ctx!.createOscillator();
          const g = this.ctx!.createGain();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(freq, st);
          const lp = this.ctx!.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.value = 420;
          g.gain.setValueAtTime(0.0001, st);
          g.gain.linearRampToValueAtTime(0.16, st + 0.02);
          g.gain.exponentialRampToValueAtTime(0.0001, st + 0.55);
          osc.connect(lp).connect(g).connect(this.sfxGain!);
          osc.start(st);
          osc.stop(st + 0.58);
        });
        return;
      }

      case 'quiz_wrong': {
        [240, 185].forEach((freq, idx) => {
          const st = t + idx * 0.09;
          const osc = this.ctx!.createOscillator();
          const g = this.ctx!.createGain();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(freq, st);
          const lp = this.ctx!.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.value = 520;
          g.gain.setValueAtTime(0.0001, st);
          g.gain.linearRampToValueAtTime(0.055, st + 0.01);
          g.gain.exponentialRampToValueAtTime(0.0001, st + 0.18);
          osc.connect(lp).connect(g).connect(this.sfxGain!);
          osc.start(st);
          osc.stop(st + 0.2);
        });
        return;
      }

      case 'pilot_hiss':
        this.playNoiseSweep(4200, 3100, 0.28, 0.085);
        return;

      case 'burner_whoosh':
        this.playNoiseSweep(680, 180, 0.42, 0.22);
        this.playSynthClick(82, 0.18, 0.09, t);
        return;

      case 'oil_sizzle':
        this.playNoiseSweep(5800, 3900, 0.35, 0.065);
        return;

      case 'gas_valve_click':
        this.playOneShot('metalLatch', 0.48, 0.92);
        this.playSynthClick(310, 0.14, 0.045, t);
        return;

      case 'hi_limit_snap':
        this.playOneShot('metalClick', 0.65, 1.35);
        this.playSynthClick(1150, 0.20, 0.032, t);
        return;
    }
  }

  private playSynthClick(freq: number, gainPeak: number, dur: number, startTime?: number): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = startTime ?? this.ctx.currentTime;
    const safePeak = Math.max(0.0002, gainPeak);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(Math.max(40, freq), t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(36, freq * 0.35), t + dur);
    g.gain.setValueAtTime(safePeak, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + dur + 0.01);
  }

  private playNoiseSweep(fStart: number, fEnd: number, dur: number, gainPeak: number): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const safePeak = Math.max(0.0002, gainPeak);
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(Math.max(40, fStart), t);
    bp.frequency.linearRampToValueAtTime(Math.max(40, fEnd), t + dur);
    bp.Q.value = 1.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(safePeak, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp).connect(g).connect(this.sfxGain);
    src.start(t);
    src.stop(t + dur + 0.03);
  }

  public playFootstep(surface: 'grass' | 'concrete', crouched: boolean): void {
    if (!this.ctx || !this.sfxGain || !this.unlocked || this.settings.muted) return;
    const t = this.ctx.currentTime;
    const scale = crouched ? 0.55 : 1.0;
    const dur = surface === 'concrete' ? 0.065 : 0.085;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    if (surface === 'concrete') {
      filter.type = 'bandpass';
      filter.frequency.value = 420 + (Math.random() - 0.5) * 90;
      filter.Q.value = 1.4;
      this.playSynthClick(110 + (Math.random() - 0.5) * 18, 0.032 * scale, 0.045, t);
    } else {
      filter.type = 'lowpass';
      filter.frequency.value = 260 + (Math.random() - 0.5) * 60;
    }

    const g = this.ctx.createGain();
    g.gain.setValueAtTime((surface === 'concrete' ? 0.028 : 0.036) * scale, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(g).connect(this.sfxGain);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  public dispose(): void {
    this.disposed = true;
    this.stopShockSequence();
    this.teardownYardAmbientLoops();
    this.teardownKitchenAmbientLoops();
    this.teardownCarrierEquipmentLoops();
    this.teardownFryerEquipmentLoops();
    for (const node of Array.from(this.ambientLoopRegistry)) {
      this.stopAndDisconnectSource(node, true);
    }
    this.ambientLoopRegistry.clear();
    Object.values(this.musicEngines).forEach((eng) => eng?.dispose());
    Object.values(this.customMusicEngines).forEach((eng) => eng?.dispose());
    this.overrideLoader.dispose();
    this.safeDisconnect(this.musicGain);
    this.safeDisconnect(this.sfxGain);
    this.safeDisconnect(this.equipmentGain);
    this.safeDisconnect(this.ambienceGain);
    this.safeDisconnect(this.windBusGain);
    this.safeDisconnect(this.masterGain);
    this.musicGain = null;
    this.sfxGain = null;
    this.equipmentGain = null;
    this.ambienceGain = null;
    this.windBusGain = null;
    this.masterGain = null;
    this.pinkNoiseBuf = null;
    try {
      void this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
  }
}
