import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useUiScale } from '@/components/hud/useUiScale';
import { useGameStore } from '@/store/useGameStore';

let resizeCallbacks: Array<() => void> = [];
let frames: FrameRequestCallback[] = [];

/** Runs the animation frames the hook asked for (it measures in them). */
function flushFrames() {
  act(() => {
    const due = frames;
    frames = [];
    due.forEach((cb) => cb(0));
  });
}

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
    frames = [];
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb));
    vi.stubGlobal('cancelAnimationFrame', () => {});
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
    flushFrames();
    const reduced = useGameStore.getState().effectiveUiScale;
    expect(reduced).toBeLessThan(1.3);

    // Window grows: everything fits at the chosen scale again.
    setViewport(2560, 1440);
    applyScaleLikeApp();
    act(() => window.dispatchEvent(new Event('resize')));
    flushFrames();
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
      flushFrames();
      values.push(useGameStore.getState().effectiveUiScale);
    }
    expect(new Set(values.slice(1)).size).toBe(1);
  });

  it('re-measures when an observed zone resizes, and observes zones that mount later', () => {
    const observed: Element[] = [];
    const callbacks: Array<() => void> = [];
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(cb: () => void) {
          callbacks.push(cb);
        }
        observe(el: Element) {
          observed.push(el);
        }
        unobserve() {}
        disconnect() {}
      },
    );
    const root = document.createElement('div');
    const zoneA = document.createElement('div');
    const zoneB = document.createElement('div');
    root.append(zoneA);
    let zones: Element[] = [root, zoneA];
    let required = 1000;
    const measure = vi.fn(() => ({ width: required, height: 100 }));
    const observe = () => zones;

    setViewport(1000, 768);
    useGameStore.setState({ uiScale: 1, effectiveUiScale: 1 });
    document.documentElement.style.setProperty('--ui-scale', '1');
    renderHook(() => useUiScale({ observe, measure }));
    expect(useGameStore.getState().effectiveUiScale).toBe(1);
    expect(observed).toEqual([root, zoneA]);

    // A zone grows: the observer fires and the scale follows.
    required = 1250;
    act(() => callbacks[callbacks.length - 1]());
    flushFrames();
    expect(useGameStore.getState().effectiveUiScale).toBe(0.8);

    // A zone mounted later is picked up on the next update.
    zones = [root, zoneA, zoneB];
    act(() => callbacks[callbacks.length - 1]());
    flushFrames();
    expect(observed).toContain(zoneB);
  });

  it('measures once per frame, however many triggers fire before it', () => {
    let mutationCallback: (() => void) | null = null;
    vi.stubGlobal(
      'MutationObserver',
      class {
        constructor(cb: () => void) {
          mutationCallback = cb;
        }
        observe() {}
        disconnect() {}
      },
    );
    const root = document.createElement('div');
    const measure = vi.fn(() => ({ width: 500, height: 100 }));
    setViewport(1000, 768);
    renderHook(() => useUiScale({ observe: () => [root], measure }));
    expect(measure).toHaveBeenCalledTimes(1);

    // A zone mounting is seen by the MutationObserver and the ResizeObserver, in the same frame as a resize.
    act(() => {
      mutationCallback!();
      resizeCallbacks[resizeCallbacks.length - 1]();
      window.dispatchEvent(new Event('resize'));
    });
    expect(measure).toHaveBeenCalledTimes(1);
    expect(frames).toHaveLength(1);
    flushFrames();
    expect(measure).toHaveBeenCalledTimes(2);
  });

  it('does not flip a hundredth up and down when the HUD sits right at the limit', () => {
    // 1000 px tall per unit of scale at 0.9 in a 1000 px window, but pixel rounding makes it
    // 1001 px at 0.9 and 985 px at 0.89: without hysteresis 0.89 → 0.9 → 0.89 → …
    useGameStore.setState({ uiScale: 1.3, effectiveUiScale: 0.89 });
    document.documentElement.style.setProperty('--ui-scale', '0.89');
    const measure = () => {
      const s = Number.parseFloat(document.documentElement.style.getPropertyValue('--ui-scale'));
      return { width: 500, height: s >= 0.9 ? 1001 : 985 };
    };
    setViewport(1000, 1000);
    renderHook(() => useUiScale({ observe: { current: null }, measure }));
    const values: number[] = [];
    for (let i = 0; i < 4; i += 1) {
      applyScaleLikeApp();
      act(() => window.dispatchEvent(new Event('resize')));
      flushFrames();
      values.push(useGameStore.getState().effectiveUiScale);
    }
    expect(values).toEqual([0.89, 0.89, 0.89, 0.89]);
  });
});
