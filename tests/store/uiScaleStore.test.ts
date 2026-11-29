import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useGameStore } from '@/store/useGameStore';

const KEY = 'whitepod:settings:v1';
const persisted = () => JSON.parse(window.localStorage.getItem(KEY) ?? '{}');

describe('settings saves keep uiScale', () => {
  beforeEach(() => {
    window.localStorage.removeItem(KEY);
    useGameStore.setState({ musicVolume: 0.5, sfxVolume: 0.7, uiScale: 1.2, effectiveUiScale: 1.2 });
  });
  afterEach(() => {
    window.localStorage.removeItem(KEY);
    useGameStore.setState({ uiScale: 1, effectiveUiScale: 1 });
  });

  it('setMusicVolume keeps the persisted uiScale', () => {
    useGameStore.getState().setMusicVolume(0.1);
    expect(persisted()).toMatchObject({ version: 3, musicVolume: 0.1, sfxVolume: 0.7, uiScale: 1.2 });
  });

  it('setSfxVolume keeps the persisted uiScale', () => {
    useGameStore.getState().setSfxVolume(0.2);
    expect(persisted()).toMatchObject({ musicVolume: 0.5, sfxVolume: 0.2, uiScale: 1.2 });
  });

  it('setUiScale persists with the volumes and resets the effective scale', () => {
    useGameStore.setState({ effectiveUiScale: 0.9 });
    useGameStore.getState().setUiScale(1.3);
    expect(persisted()).toMatchObject({ musicVolume: 0.5, sfxVolume: 0.7, uiScale: 1.3 });
    expect(useGameStore.getState().effectiveUiScale).toBe(1.3);
  });
});
