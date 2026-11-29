import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getDefaultSettings,
  loadPersistedSettings,
  savePersistedSettings,
} from '@/game/persistence/settingsStorage';

const STORAGE_KEY = 'whitepod:settings:v1';

function createStorageMock(): Storage {
  const values = new Map<string, string>();

  return {
    get length() {
      return values.size;
    },
    clear() {
      values.clear();
    },
    getItem(key: string) {
      return values.has(key) ? values.get(key)! : null;
    },
    key(index: number) {
      return [...values.keys()][index] ?? null;
    },
    removeItem(key: string) {
      values.delete(key);
    },
    setItem(key: string, value: string) {
      values.set(key, value);
    },
  };
}

describe('settingsStorage', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createStorageMock());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns defaults when no settings are persisted', () => {
    expect(loadPersistedSettings()).toEqual(getDefaultSettings());
  });

  it('persists and reloads music volume', () => {
    savePersistedSettings({ musicVolume: 0.73, sfxVolume: 0.41, uiScale: 1.2, twoFingerPan: false });
    expect(loadPersistedSettings()).toEqual({ musicVolume: 0.73, sfxVolume: 0.41, uiScale: 1.2, twoFingerPan: false });
  });

  it('clamps out-of-range volume values', () => {
    savePersistedSettings({ musicVolume: 3, sfxVolume: -2, uiScale: 1, twoFingerPan: false });
    expect(loadPersistedSettings()).toEqual({ musicVolume: 1, sfxVolume: 0, uiScale: 1, twoFingerPan: false });

    savePersistedSettings({ musicVolume: -2, sfxVolume: 4, uiScale: 1, twoFingerPan: false });
    expect(loadPersistedSettings()).toEqual({ musicVolume: 0, sfxVolume: 1, uiScale: 1, twoFingerPan: false });
  });

  it('migrates legacy music-only settings payloads', () => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, musicVolume: 0.2 }));

    expect(loadPersistedSettings()).toEqual({
      musicVolume: 0.2,
      sfxVolume: getDefaultSettings().sfxVolume,
      uiScale: 1,
      twoFingerPan: false,
    });

    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}')).toEqual({
      version: 3,
      musicVolume: 0.2,
      sfxVolume: getDefaultSettings().sfxVolume,
      uiScale: 1,
      twoFingerPan: false,
    });
  });

  it('persists two-finger panning, absent meaning off for settings saved before it existed', () => {
    savePersistedSettings({ musicVolume: 0.5, sfxVolume: 0.5, uiScale: 1, twoFingerPan: true });
    expect(loadPersistedSettings().twoFingerPan).toBe(true);

    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 3, musicVolume: 0.3, sfxVolume: 0.4, uiScale: 1 }));
    expect(loadPersistedSettings().twoFingerPan).toBe(false);
  });

  it('clears invalid payloads and falls back to defaults', () => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 999, musicVolume: 0.8 }));

    expect(loadPersistedSettings()).toEqual(getDefaultSettings());
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('migrates v2 payloads keeping volumes and defaulting uiScale to 1', () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ version: 2, musicVolume: 0, sfxVolume: 0 }),
    );

    expect(loadPersistedSettings()).toEqual({ musicVolume: 0, sfxVolume: 0, uiScale: 1, twoFingerPan: false });
  });

  it('clamps an out-of-range uiScale and rounds it to 0.1', () => {
    const write = (uiScale: unknown) =>
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ version: 3, musicVolume: 0.3, sfxVolume: 0.4, uiScale }),
      );

    write(7);
    expect(loadPersistedSettings().uiScale).toBe(1.3);
    write(0.1);
    expect(loadPersistedSettings().uiScale).toBe(0.8);
    write(1.04);
    expect(loadPersistedSettings().uiScale).toBe(1);
  });

  it('falls back to uiScale 1 for non-numeric values and keeps volumes', () => {
    for (const uiScale of ['x', null, undefined, {}]) {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ version: 3, musicVolume: 0.3, sfxVolume: 0.4, uiScale }),
      );
      expect(loadPersistedSettings()).toEqual({ musicVolume: 0.3, sfxVolume: 0.4, uiScale: 1, twoFingerPan: false });
    }
  });

  it('returns defaults and clears the key for garbage JSON', () => {
    window.localStorage.setItem(STORAGE_KEY, '{not json');

    expect(loadPersistedSettings()).toEqual(getDefaultSettings());
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  });
});
