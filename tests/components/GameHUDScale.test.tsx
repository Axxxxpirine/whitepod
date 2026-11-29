import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GameHUD } from '@/components/GameHUD';
import { measureHud } from '@/components/hud/measureHud';
import { useGameStore } from '@/store/useGameStore';

/** Natural row width 1400 (shrink-wrapped) vs 900 (anything else): proves what is read. */
const NATURAL_WIDTH = 1400;
const COLUMN_HEIGHT = 200;

function stubLayout() {
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) {
    return this.style.width === 'max-content' ? NATURAL_WIDTH : 900;
  });
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
    return this.dataset.hud ? COLUMN_HEIGHT : 0;
  });
}

describe('GameHUD scale measurement', () => {
  beforeEach(() => {
    useGameStore.setState({ engine: null, uiScale: 1, effectiveUiScale: 1 });
    stubLayout();
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    useGameStore.setState({ uiScale: 1, effectiveUiScale: 1 });
  });

  it('measures the natural row width, whatever the viewport, and restores the row', () => {
    const { container } = render(<GameHUD />);
    const root = container.firstElementChild as HTMLElement;
    const row = root.querySelector<HTMLElement>('[data-hud="row"]')!;

    vi.stubGlobal('innerWidth', 800);
    const small = measureHud(root);
    vi.stubGlobal('innerWidth', 3000);
    const large = measureHud(root);

    expect(small?.width).toBe(NATURAL_WIDTH);
    expect(large).toEqual(small);
    expect(row.style.width).toBe('');
  });

  it('is null until the HUD is mounted', () => {
    expect(measureHud(null)).toBeNull();
  });

  it('lowers the effective scale on a window narrower than the natural HUD', () => {
    vi.stubGlobal('innerWidth', 1200);
    vi.stubGlobal('innerHeight', 900);
    render(<GameHUD />);
    // 1200 / 1400 at applied scale 1, floored to a hundredth.
    expect(useGameStore.getState().effectiveUiScale).toBe(0.85);
  });

  it('does not change the scale when the dev or settings popovers open and close', () => {
    vi.stubGlobal('innerWidth', 1200);
    vi.stubGlobal('innerHeight', 900);
    const { container } = render(<GameHUD />);
    const root = container.firstElementChild as HTMLElement;
    const before = { scale: useGameStore.getState().effectiveUiScale, size: measureHud(root) };

    fireEvent.click(screen.getByRole('button', { name: 'Outils de développement' }));
    fireEvent.click(screen.getByRole('button', { name: 'Outils de simulation' }));
    fireEvent.click(screen.getByRole('button', { name: 'Paramètres' }));
    expect(measureHud(root)).toEqual(before.size);
    expect(useGameStore.getState().effectiveUiScale).toBe(before.scale);
    fireEvent.click(screen.getByRole('button', { name: 'Paramètres' }));
    expect(measureHud(root)).toEqual(before.size);
    expect(useGameStore.getState().effectiveUiScale).toBe(before.scale);
  });

  it('keeps the chosen scale when the HUD fits', () => {
    vi.stubGlobal('innerWidth', 1920);
    vi.stubGlobal('innerHeight', 1080);
    render(<GameHUD />);
    expect(useGameStore.getState().effectiveUiScale).toBe(1);
  });

  it('keeps the scale when the coordinates chip and the tool readout come and go', async () => {
    // The bottom-left column's height follows its content (300 px per panel) and is the
    // tallest part: a chip mounted in it would raise the required height.
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
      if (this.dataset.hud === 'left') return 100 + 300 * this.querySelectorAll('[data-variant]').length;
      return this.dataset.hud ? COLUMN_HEIGHT : 0;
    });
    let frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb));
    vi.stubGlobal('cancelAnimationFrame', () => {});
    const settle = async () => {
      // MutationObserver callbacks are microtasks; the measure then waits for a frame.
      await act(async () => {});
      act(() => {
        const due = frames;
        frames = [];
        due.forEach((cb) => cb(0));
      });
    };
    vi.stubGlobal('innerWidth', 1920);
    vi.stubGlobal('innerHeight', 5000);
    useGameStore.setState({ hoverTile: null, selectedTool: { kind: 'select' } });
    const { container } = render(<GameHUD />);
    const root = container.firstElementChild as HTMLElement;
    const before = measureHud(root)!;
    // The window is exactly as tall as the HUD needs at the chosen scale: any growth would overflow.
    vi.stubGlobal('innerHeight', before.height);
    act(() => window.dispatchEvent(new Event('resize')));
    await settle();
    expect(useGameStore.getState().effectiveUiScale).toBe(1);

    act(() => useGameStore.setState({ hoverTile: { x: 3, y: 4 }, selectedTool: { kind: 'belt', tier: 'basic' } }));
    await settle();
    expect(screen.getByText(/x 3 · y 4/)).toBeInTheDocument();
    expect(screen.getByText('Outil')).toBeInTheDocument();
    expect(measureHud(root)).toEqual(before);
    expect(useGameStore.getState().effectiveUiScale).toBe(1);

    act(() => useGameStore.setState({ hoverTile: null, selectedTool: { kind: 'select' } }));
    await settle();
    expect(useGameStore.getState().effectiveUiScale).toBe(1);
  });
});
