import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useUiScale } from '@/components/hud/useUiScale';
import { useGameStore } from '@/store/useGameStore';

let resizeCallbacks: Array<() => void> = [];

function setViewport(width: number, height: number) {
  vi.stubGlobal('innerWidth', width);
  vi.stubGlobal('innerHeight', height);
}

/** Mimics App: the applied scale follows the store. */
function applyScaleLikeApp() {
  document.documentElement.style.setProperty(
    '--ui-scale',
    String(useGameStore.getState().effectiveUiScale),
  );
}

describe('useUiScale', () => {
  beforeEach(() => {
    resizeCallbacks = [];
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(cb: () => void) {
          resizeCallbacks.push(cb);
        }
        observe() {}
        disconnect() {}
      },
    );
    useGameStore.setState({ uiScale: 1.3, effectiveUiScale: 1.3 });
    document.documentElement.style.setProperty('--ui-scale', '1.3');
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    document.documentElement.style.removeProperty('--ui-scale');
    useGameStore.setState({ uiScale: 1, effectiveUiScale: 1 });
  });

  it('reduces on a small window, recovers when it grows, never touches --ui-scale', () => {
    // Natural content: 1560 x 700 CSS px at scale 1.3 -> 1200 x 538.46 per unit.
    const measure = () => {
      const s = Number.parseFloat(document.documentElement.style.getPropertyValue('--ui-scale'));
      return { width: (1200 / 1.3) * s * 1.3, height: 700 };
    };
    const observe = { current: null };
    setViewport(1366, 768);
    renderHook(() => useUiScale({ observe, measure }));
    expect(useGameStore.getState().effectiveUiScale).toBeLessThan(1.3);
    expect(document.documentElement.style.getPropertyValue('--ui-scale')).toBe('1.3');

    applyScaleLikeApp();
    act(() => window.dispatchEvent(new Event('resize')));
    const reduced = useGameStore.getState().effectiveUiScale;
    expect(reduced).toBeLessThan(1.3);

    // Window grows: everything fits at the chosen scale again.
    setViewport(2560, 1440);
    applyScaleLikeApp();
    act(() => window.dispatchEvent(new Event('resize')));
    expect(useGameStore.getState().effectiveUiScale).toBe(1.3);
    expect(resizeCallbacks.length).toBeGreaterThan(0);
  });

  it('is stable across repeated measures on the same window', () => {
    const measure = () => {
      const s = Number.parseFloat(document.documentElement.style.getPropertyValue('--ui-scale'));
      return { width: 1000 * s, height: 500 * s };
    };
    setViewport(1000, 768);
    renderHook(() => useUiScale({ observe: { current: null }, measure }));
    const values: number[] = [];
    for (let i = 0; i < 4; i += 1) {
      applyScaleLikeApp();
      act(() => window.dispatchEvent(new Event('resize')));
      values.push(useGameStore.getState().effectiveUiScale);
    }
    expect(new Set(values.slice(1)).size).toBe(1);
  });
});
