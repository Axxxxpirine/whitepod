import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { useLayoutEffect } from 'react';
import App from '@/App';
import { useGameStore } from '@/store/useGameStore';

vi.mock('@/components/GameCanvas', () => ({ GameCanvas: () => null }));
vi.mock('@/components/GameHUD', () => ({ GameHUD: () => null }));
vi.mock('@/components/GameMusicController', () => ({ GameMusicController: () => null }));
vi.mock('@/components/GameSfxController', () => ({ GameSfxController: () => null }));

afterEach(() => {
  cleanup();
  document.documentElement.style.removeProperty('--ui-scale');
  useGameStore.setState({ uiScale: 1, effectiveUiScale: 1 });
});

describe('App', () => {
  it('applies the saved interface scale before the first paint', () => {
    useGameStore.setState({ uiScale: 1.3, effectiveUiScale: 1.3, startScreenOpen: true, sessionStarted: false });
    let atLayout = '';
    // Layout effects run before the browser paints; this one runs right after App's.
    function Probe() {
      useLayoutEffect(() => {
        atLayout = document.documentElement.style.getPropertyValue('--ui-scale');
      }, []);
      return null;
    }
    render(
      <>
        <App />
        <Probe />
      </>,
    );
    expect(atLayout).toBe('1.3');
  });
});
