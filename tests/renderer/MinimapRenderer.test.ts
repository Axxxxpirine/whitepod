import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Container, type Application } from 'pixi.js';
import { GameEngine } from '@/game/engine/GameEngine';
import { MinimapRenderer } from '@/game/renderer/MinimapRenderer';
import { minimapInset, scaledMinimapLayout } from '@/game/renderer/minimapProjection';
import { TileType } from '@/game/types';

const SCREEN_WIDTH = 1200;

// jsdom has no 2D canvas: the renderer only needs ImageData to write its pixels into.
beforeAll(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    () =>
      ({
        createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
        putImageData: () => {},
      }) as never,
  );
});

function setup(scale: { value: number }) {
  const engine = new GameEngine(SCREEN_WIDTH, 800);
  engine.grid.fill(TileType.Ground);
  engine.grid.revealAll();
  const app = { stage: new Container(), screen: { width: SCREEN_WIDTH, height: 800 } } as unknown as Application;
  const renderer = new MinimapRenderer(
    app,
    engine,
    () => ({ selectedTool: { kind: 'select' }, hoverTile: null }),
    () => scale.value,
  );
  return renderer;
}

/** Screen point at the map's local (mx, my), given the renderer's origin at this scale. */
function origin(scale: number) {
  const layout = scaledMinimapLayout(scale);
  const inset = minimapInset(scale);
  return { x: Math.round(SCREEN_WIDTH - layout.width - inset), y: Math.round(inset), layout };
}

describe('MinimapRenderer scale response', () => {
  it('hit-tests the map where the frame puts it, and follows a scale change', () => {
    const scale = { value: 1 };
    const renderer = setup(scale);

    const a = origin(1);
    expect(renderer.containsScreenPoint(a.x + 5, a.y + 5)).toBe(true);
    expect(renderer.containsScreenPoint(a.x - 2, a.y + 5)).toBe(false);
    expect(renderer.containsScreenPoint(a.x + a.layout.width - 1, a.y + a.layout.height - 1)).toBe(true);

    scale.value = 1.3;
    renderer.render();

    const b = origin(1.3);
    expect(b.layout.width).toBeGreaterThan(a.layout.width);
    // Bottom-right of the larger map is inside now (it was outside the old one).
    expect(renderer.containsScreenPoint(b.x + b.layout.width - 1, b.y + b.layout.height - 1)).toBe(true);
    // Just past the old left edge, inside the new origin's left neighbour: outside.
    expect(renderer.containsScreenPoint(b.x - 2, b.y + 5)).toBe(false);
    // A point beyond the new bottom edge is outside.
    expect(renderer.containsScreenPoint(b.x + 5, b.y + b.layout.height + 2)).toBe(false);
  });

  it.each([1, 1.25, 1.3])('starts aligned with the frame at scale %s', (value) => {
    const renderer = setup({ value });
    const { x, y, layout } = origin(value);

    expect(renderer.containsScreenPoint(x, y)).toBe(true);
    expect(renderer.containsScreenPoint(x - 1, y)).toBe(false);
    expect(renderer.containsScreenPoint(x, y - 1)).toBe(false);
    expect(renderer.containsScreenPoint(x + layout.width + 1, y)).toBe(false);
  });
});
