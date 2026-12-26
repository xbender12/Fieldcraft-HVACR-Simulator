import { CareerProfile } from '@hvac/schema';
import { TOOL_CATALOG } from '@hvac/catalog';
import {
  advanceCareerCalendar,
  createInitialCareerCalendar,
  createInitialCareerProfile
} from '@hvac/sim-career';

function hydrateCareerProfile(raw: CareerProfile): CareerProfile {
  const baseCal = raw.calendar;
  if (
    !baseCal ||
    typeof baseCal.year !== 'number' ||
    typeof baseCal.dayOfYear !== 'number' ||
    !baseCal.season ||
    !baseCal.dateLabel
  ) {
    const initial = createInitialCareerCalendar();
    const daysAhead = Math.max(0, (Math.floor(raw.inGameDay) || 1) - 1);
    const migratedCal = daysAhead > 0 ? advanceCareerCalendar(initial, daysAhead) : initial;
    return {
      ...raw,
      inGameDay: migratedCal.inGameDay,
      calendar: migratedCal
    };
  }
  return raw;
}

const DB_NAME = 'fieldcraft_hvacr_db';
const DB_VERSION = 1;
const STORE_NAME = 'profile';
const PROFILE_KEY = 'active_career_v1';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadCareerProfile(): Promise<CareerProfile> {
  try {
    const db = await openDb();
    return await new Promise<CareerProfile>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(PROFILE_KEY);
      req.onsuccess = () => {
        if (req.result) {
          resolve(hydrateCareerProfile(req.result as CareerProfile));
        } else {
          resolve(createInitialCareerProfile(TOOL_CATALOG));
        }
      };
      req.onerror = () => resolve(createInitialCareerProfile(TOOL_CATALOG));
    });
  } catch {
    return createInitialCareerProfile(TOOL_CATALOG);
  }
}

export async function saveCareerProfile(profile: CareerProfile): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(profile, PROFILE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // non-fatal on restricted storage
  }
}

export async function resetCareerDatabase(): Promise<CareerProfile> {
  const fresh = createInitialCareerProfile(TOOL_CATALOG);
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.clear();
      store.put(fresh, PROFILE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // non-fatal on restricted storage
  }
  return fresh;
}

export function exportCareerJson(profile: CareerProfile): string {
  return JSON.stringify(profile, null, 2);
}

export function importCareerJson(raw: string): CareerProfile | null {
  try {
    const parsed = JSON.parse(raw) as Partial<CareerProfile>;
    if (typeof parsed.cashUsd !== 'number' || !Array.isArray(parsed.ownedToolIds)) {
      return null;
    }
    return hydrateCareerProfile(parsed as CareerProfile);
  } catch {
    return null;
  }
}

export type AmbiencePreset = 'suburban' | 'rooftop' | 'workshop';
export type MenuMusicTheme = 'adventure' | 'horizon' | 'goth_house';
export type GraphicsQuality = 'auto' | 'potato' | 'performance' | 'balanced' | 'max';
export type LodMode = 'auto' | 'low' | 'medium' | 'high' | 'ultra' | 'custom';

export interface BootSettings {
  colorblindMode: boolean;
  audioMuted: boolean;
  masterVolume: number; // 0..1
  musicVolume: number; // 0..1
  sfxVolume: number; // 0..1
  equipmentVolume: number; // 0..1
  equipmentMuted: boolean;
  windVolume: number; // 0..1
  windMuted: boolean;
  ambienceVolume: number; // 0..1
  ambiencePreset: AmbiencePreset;
  menuMusicTheme: MenuMusicTheme;
  graphicsQuality: GraphicsQuality;
  lodMode: LodMode;
  lodDistanceScale: number; // 0.5..2.0
  mouseSensitivity: number; // 0.3..2.5
  highlightColor: string; // #RRGGBB
  highlightBrightness: number; // 0.25..2.0
  guidedHints: boolean;
  fadingScaffolds: boolean;
  difficulty: 'apprentice' | 'journeyman' | 'master';
  devMode: boolean;
}

export function createDefaultBootSettings(queryDebug = false): BootSettings {
  return {
    colorblindMode: false,
    audioMuted: false,
    masterVolume: 0.85,
    musicVolume: 0.55,
    sfxVolume: 0.85,
    equipmentVolume: 0.35,
    equipmentMuted: false,
    windVolume: 0.15,
    windMuted: false,
    ambienceVolume: 0.6,
    ambiencePreset: 'suburban',
    menuMusicTheme: 'adventure',
    graphicsQuality: 'auto',
    lodMode: 'auto',
    lodDistanceScale: 1.0,
    mouseSensitivity: 1.0,
    highlightColor: DEFAULT_HIGHLIGHT_COLOR,
    highlightBrightness: DEFAULT_HIGHLIGHT_BRIGHTNESS,
    guidedHints: true,
    fadingScaffolds: false,
    difficulty: 'apprentice',
    devMode: queryDebug
  };
}

function clampRange(val: string | null, min: number, max: number, fallback: number): number {
  if (val === null) return fallback;
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function clamp01(val: string | null, fallback: number): number {
  return clampRange(val, 0, 1, fallback);
}

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export const DEFAULT_HIGHLIGHT_COLOR = '#00E5FF';
export const DEFAULT_CVD_HIGHLIGHT_COLOR = '#FFB300';
export const DEFAULT_HIGHLIGHT_BRIGHTNESS = 1.0;

function normalizeHexColor(val: string | null, fallback: string): string {
  if (!val) return fallback;
  const trimmed = val.trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed.toUpperCase() : fallback;
}

function migrateGraphicsQuality(raw: string | null): GraphicsQuality {
  if (raw === 'low') return 'potato';
  if (raw === 'medium') return 'performance';
  if (raw === 'high') return 'max';
  if (
    raw === 'auto' ||
    raw === 'potato' ||
    raw === 'performance' ||
    raw === 'balanced' ||
    raw === 'max'
  ) {
    return raw;
  }
  return 'auto';
}

export function loadBootSettings(): BootSettings {
  try {
    const amb = localStorage.getItem('hvac_amb_preset');
    const validAmb: AmbiencePreset =
      amb === 'rooftop' || amb === 'workshop' || amb === 'suburban' ? amb : 'suburban';
    const diff = localStorage.getItem('hvac_diff');
    const validDiff: BootSettings['difficulty'] =
      diff === 'journeyman' || diff === 'master' || diff === 'apprentice' ? diff : 'apprentice';
    const queryDebug =
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('debug') === '1';
    const musicThemeRaw = localStorage.getItem('hvac_menu_music');
    const validMusicTheme: MenuMusicTheme =
      musicThemeRaw === 'goth_house'
        ? 'goth_house'
        : musicThemeRaw === 'horizon'
          ? 'horizon'
          : 'adventure';
    const gfxRaw = localStorage.getItem('hvac_gfx_qual');
    const validGfx = migrateGraphicsQuality(gfxRaw);
    if (gfxRaw !== null && gfxRaw !== validGfx) {
      localStorage.setItem('hvac_gfx_qual', validGfx);
    }
    const lodRaw = localStorage.getItem('hvac_lod_mode');
    const validLod: LodMode =
      lodRaw === 'low' ||
      lodRaw === 'medium' ||
      lodRaw === 'high' ||
      lodRaw === 'ultra' ||
      lodRaw === 'custom' ||
      lodRaw === 'auto'
        ? lodRaw
        : 'auto';
    const lodScaleRaw = Number(localStorage.getItem('hvac_lod_scale'));
    const validLodScale = Number.isFinite(lodScaleRaw)
      ? Math.max(0.5, Math.min(2.0, lodScaleRaw))
      : 1.0;
    const guidedRaw = localStorage.getItem('hvac_guided');
    const fadeRaw = localStorage.getItem('hvac_fade_scaffolds');
    const devRaw = localStorage.getItem('hvac_dev');
    const colorblindMode = localStorage.getItem('hvac_cb') === '1';
    const defaultGlowColor = colorblindMode ? DEFAULT_CVD_HIGHLIGHT_COLOR : DEFAULT_HIGHLIGHT_COLOR;
    return {
      colorblindMode,
      audioMuted: localStorage.getItem('hvac_muted') === '1',
      masterVolume: clamp01(localStorage.getItem('hvac_vol_master'), 0.85),
      musicVolume: clamp01(localStorage.getItem('hvac_vol_music'), 0.55),
      sfxVolume: clamp01(localStorage.getItem('hvac_vol_sfx'), 0.85),
      equipmentVolume: clamp01(localStorage.getItem('hvac_vol_equip'), 0.35),
      equipmentMuted: localStorage.getItem('hvac_equip_muted') === '1',
      windVolume: clamp01(localStorage.getItem('hvac_vol_wind'), 0.15),
      windMuted: localStorage.getItem('hvac_wind_muted') === '1',
      ambienceVolume: clamp01(localStorage.getItem('hvac_vol_amb'), 0.6),
      ambiencePreset: validAmb,
      menuMusicTheme: validMusicTheme,
      graphicsQuality: validGfx,
      lodMode: validLod,
      lodDistanceScale: validLodScale,
      mouseSensitivity: clampRange(localStorage.getItem('hvac_mouse_sens'), 0.3, 2.5, 1.0),
      highlightColor: normalizeHexColor(localStorage.getItem('hvac_glow_color'), defaultGlowColor),
      highlightBrightness: clampRange(
        localStorage.getItem('hvac_glow_bright'),
        0.25,
        2.0,
        DEFAULT_HIGHLIGHT_BRIGHTNESS
      ),
      guidedHints: guidedRaw === null ? true : guidedRaw === '1',
      fadingScaffolds: fadeRaw === '1',
      difficulty: validDiff,
      devMode: devRaw !== null ? devRaw === '1' : queryDebug
    };
  } catch {
    return createDefaultBootSettings(false);
  }
}

export function clearAllBootSettings(): BootSettings {
  try {
    const explicitKeys = [
      'hvac_cb',
      'hvac_muted',
      'hvac_vol_master',
      'hvac_vol_music',
      'hvac_vol_sfx',
      'hvac_vol_equip',
      'hvac_equip_muted',
      'hvac_vol_wind',
      'hvac_wind_muted',
      'hvac_vol_amb',
      'hvac_amb_preset',
      'hvac_menu_music',
      'hvac_gfx_qual',
      'hvac_lod_mode',
      'hvac_lod_scale',
      'hvac_mouse_sens',
      'hvac_glow_color',
      'hvac_glow_bright',
      'hvac_guided',
      'hvac_fade_scaffolds',
      'hvac_diff',
      'hvac_dev'
    ];
    for (const k of explicitKeys) localStorage.removeItem(k);
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (key && key.startsWith('hvac_')) localStorage.removeItem(key);
    }
  } catch {
    // ignore
  }
  return createDefaultBootSettings(false);
}

export function saveBootSettings(s: BootSettings): void {
  try {
    localStorage.setItem('hvac_cb', s.colorblindMode ? '1' : '0');
    localStorage.setItem('hvac_muted', s.audioMuted ? '1' : '0');
    localStorage.setItem('hvac_vol_master', String(s.masterVolume));
    localStorage.setItem('hvac_vol_music', String(s.musicVolume));
    localStorage.setItem('hvac_vol_sfx', String(s.sfxVolume));
    localStorage.setItem('hvac_vol_equip', String(s.equipmentVolume));
    localStorage.setItem('hvac_equip_muted', s.equipmentMuted ? '1' : '0');
    localStorage.setItem('hvac_vol_wind', String(s.windVolume));
    localStorage.setItem('hvac_wind_muted', s.windMuted ? '1' : '0');
    localStorage.setItem('hvac_vol_amb', String(s.ambienceVolume));
    localStorage.setItem('hvac_amb_preset', s.ambiencePreset);
    localStorage.setItem('hvac_menu_music', s.menuMusicTheme);
    localStorage.setItem('hvac_gfx_qual', s.graphicsQuality);
    localStorage.setItem('hvac_lod_mode', s.lodMode);
    localStorage.setItem('hvac_lod_scale', String(s.lodDistanceScale));
    localStorage.setItem('hvac_mouse_sens', String(s.mouseSensitivity));
    localStorage.setItem('hvac_glow_color', normalizeHexColor(s.highlightColor, DEFAULT_HIGHLIGHT_COLOR));
    localStorage.setItem('hvac_glow_bright', String(Math.max(0.25, Math.min(2.0, s.highlightBrightness))));
    localStorage.setItem('hvac_guided', s.guidedHints ? '1' : '0');
    localStorage.setItem('hvac_fade_scaffolds', s.fadingScaffolds ? '1' : '0');
    localStorage.setItem('hvac_diff', s.difficulty);
    localStorage.setItem('hvac_dev', s.devMode ? '1' : '0');
  } catch {
    // ignore
  }
}
