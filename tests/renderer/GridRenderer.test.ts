import { afterEach, describe, expect, it, vi } from 'vitest';
import { Container, type Application } from 'pixi.js';
import { GameEngine } from '@/game/engine/GameEngine';
import { GridRenderer } from '@/game/renderer/GridRenderer';
import { GRID_WIDTH } from '@/game/constants';
import { TileType } from '@/game/types';
import { PIXI, PIXI_WORLD } from '@/design/tokens';

afterEach(() => {
  vi.restoreAllMocks();
});

/** The little-endian RGBA word ImageData stores for 0xRRGGBB. */
const pixel = (rgb: number) =>
  (0xff000000 | ((rgb & 0xff) << 16) | (((rgb >> 8) & 0xff) << 8) | ((rgb >> 16) & 0xff)) >>> 0;
const css = (rgb: number) => '#' + rgb.toString(16).padStart(6, '0');

describe('GridRenderer palette', () => {
  it('paints ground and water from the terrain tokens and draws the grid in the line colour', () => {
    const lineStyles: string[] = [];
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
      const ctx = {
        fillStyle: '',
        createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
        putImageData: () => {},
        fillRect: () => lineStyles.push(ctx.fillStyle),
      };
      return ctx as never;
    });
    const engine = new GameEngine(800, 600);
    engine.grid.fill(TileType.Ground);
    engine.grid.tileType[3 * GRID_WIDTH + 2] = TileType.Water;

    const renderer = new GridRenderer({ stage: new Container() } as unknown as Application, engine);
    const { pixels } = renderer as unknown as { pixels: Uint32Array };
    expect(pixels[3 * GRID_WIDTH + 2]).toBe(pixel(PIXI_WORLD.water));
    expect(pixels[3 * GRID_WIDTH + 3]).toBe(pixel(PIXI.gridTile));
    expect(lineStyles).toEqual([css(PIXI.line), css(PIXI.line)]);
    renderer.destroy();
  });
});
