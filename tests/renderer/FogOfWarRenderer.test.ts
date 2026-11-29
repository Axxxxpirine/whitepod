import { afterEach, describe, expect, it, vi } from 'vitest';
import { Container, Graphics, type Application } from 'pixi.js';
import { GameEngine } from '@/game/engine/GameEngine';
import { FogOfWarRenderer } from '@/game/renderer/FogOfWarRenderer';
import { WATCHTOWER_BUILDING_TYPE_ID } from '@/game/data/buildingCatalog';
import { TileType } from '@/game/types';
import { PIXI } from '@/design/tokens';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('FogOfWarRenderer palette', () => {
  it('previews the watchtower reveal in phosphor', () => {
    // jsdom has no 2D canvas: the fog texture only needs somewhere to paint.
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      () => ({ clearRect: () => {}, fillRect: () => {} }) as never,
    );
    const colours: number[] = [];
    const record = function (this: Graphics, style: unknown) {
      colours.push((style as { color: number }).color);
      return this;
    };
    vi.spyOn(Graphics.prototype, 'fill').mockImplementation(record);
    vi.spyOn(Graphics.prototype, 'stroke').mockImplementation(record);

    const engine = new GameEngine(800, 600);
    engine.grid.fill(TileType.Ground);
    const renderer = new FogOfWarRenderer({ stage: new Container() } as unknown as Application, engine, () => ({
      selectedTool: { kind: 'building', buildingType: WATCHTOWER_BUILDING_TYPE_ID },
      hoverTile: { x: 10, y: 10 },
    }));
    renderer.render();
    expect(colours).toEqual([PIXI.phosphor, PIXI.phosphor]);
    renderer.destroy();
  });
});
