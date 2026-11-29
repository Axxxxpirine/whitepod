import { DESIGN_TOKENS } from '@/design/tokens';
import { getLocalStorage } from './browserStorage';

const SETTINGS_STORAGE_KEY = 'whitepod:settings:v1';
const SETTINGS_VERSION = 3;

export interface PersistedSettings {
  readonly musicVolume: number;
  readonly sfxVolume: number;
  /** Chosen UI size multiplier, within DESIGN_TOKENS.uiScale bounds. */
  readonly uiScale: number;
  /** Continuous scrolls (trackpad, smooth-scrolling mouse) pan the map instead of zooming. */
  readonly twoFingerPan: boolean;
}

interface PersistedSettingsV1Payload {
  readonly version: 1;
  readonly musicVolume: number;
}

interface PersistedSettingsV2Payload {
  readonly version: 2;
  readonly musicVolume: number;
  readonly sfxVolume: number;
}

interface PersistedSettingsV3Payload {
  readonly version: typeof SETTINGS_VERSION;
  readonly musicVolume: number;
  readonly sfxVolume: number;
  readonly uiScale?: unknown;
  /** Added after v3 shipped: optional, absent means false. */
  readonly twoFingerPan?: unknown;
}

const DEFAULT_SETTINGS: PersistedSettings = {
  musicVolume: 0.5,
  sfxVolume: 0.7,
  uiScale: DESIGN_TOKENS.uiScale.default,
  twoFingerPan: false,
};

function getStorage(): Storage | null {
  return getLocalStorage();
}

function clampMusicVolume(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function clampSfxVolume(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/** Non-finite or non-numeric values fall back to the default; the rest is clamped and rounded to the step. */
export function clampUiScale(value: unknown): number {
  const { min, max, step, default: fallback } = DESIGN_TOKENS.uiScale;
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  const clamped = Math.min(max, Math.max(min, value));
  return Math.round(Math.round(clamped / step) * step * 100) / 100;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isPersistedSettingsV1Payload(value: unknown): value is PersistedSettingsV1Payload {
  return (
    isRecord(value) &&
    value.version === 1 &&
    typeof value.musicVolume === 'number' &&
    Number.isFinite(value.musicVolume)
  );
}

function hasVolumes(
  value: unknown,
): value is Record<string, unknown> & { musicVolume: number; sfxVolume: number } {
  return (
    isRecord(value) &&
    typeof value.musicVolume === 'number' &&
    Number.isFinite(value.musicVolume) &&
    typeof value.sfxVolume === 'number' &&
    Number.isFinite(value.sfxVolume)
  );
}

function isPersistedSettingsV2Payload(value: unknown): value is PersistedSettingsV2Payload {
  return (
    isRecord(value) &&
    value.version === 2 &&
    typeof value.musicVolume === 'number' &&
    Number.isFinite(value.musicVolume) &&
    typeof value.sfxVolume === 'number' &&
    Number.isFinite(value.sfxVolume)
  );
}

function isPersistedSettingsV3Payload(value: unknown): value is PersistedSettingsV3Payload {
  return hasVolumes(value) && value.version === SETTINGS_VERSION;
}

export function loadPersistedSettings(): PersistedSettings {
  const storage = getStorage();
  if (!storage) return DEFAULT_SETTINGS;

  const raw = storage.getItem(SETTINGS_STORAGE_KEY);
  if (!raw) return DEFAULT_SETTINGS;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (isPersistedSettingsV3Payload(parsed)) {
      return {
        musicVolume: clampMusicVolume(parsed.musicVolume),
        sfxVolume: clampSfxVolume(parsed.sfxVolume),
        uiScale: clampUiScale(parsed.uiScale),
        twoFingerPan: parsed.twoFingerPan === true,
      };
    }

    if (isPersistedSettingsV2Payload(parsed)) {
      return {
        musicVolume: clampMusicVolume(parsed.musicVolume),
        sfxVolume: clampSfxVolume(parsed.sfxVolume),
        uiScale: DEFAULT_SETTINGS.uiScale,
        twoFingerPan: DEFAULT_SETTINGS.twoFingerPan,
      };
    }

    if (isPersistedSettingsV1Payload(parsed)) {
      const migrated = {
        musicVolume: clampMusicVolume(parsed.musicVolume),
        sfxVolume: DEFAULT_SETTINGS.sfxVolume,
        uiScale: DEFAULT_SETTINGS.uiScale,
        twoFingerPan: DEFAULT_SETTINGS.twoFingerPan,
      };
      savePersistedSettings(migrated);
      return migrated;
    }

    storage.removeItem(SETTINGS_STORAGE_KEY);
    return DEFAULT_SETTINGS;
  } catch {
    storage.removeItem(SETTINGS_STORAGE_KEY);
    return DEFAULT_SETTINGS;
  }
}

export function savePersistedSettings(settings: PersistedSettings): void {
  const storage = getStorage();
  if (!storage) return;

  const payload: PersistedSettingsV3Payload = {
    version: SETTINGS_VERSION,
    musicVolume: clampMusicVolume(settings.musicVolume),
    sfxVolume: clampSfxVolume(settings.sfxVolume),
    uiScale: clampUiScale(settings.uiScale),
    twoFingerPan: settings.twoFingerPan,
  };

  try {
    storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Full or restricted storage: the setting still applies for this session.
  }
}

export function getDefaultSettings(): PersistedSettings {
  return DEFAULT_SETTINGS;
}
