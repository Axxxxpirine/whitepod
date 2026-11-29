import { Sprite, Texture, TilingSprite, type Application, type Container } from 'pixi.js';
import { createWorldLayer } from './worldLayer';
import type { GameEngine } from '../engine/GameEngine';
import { GRID_HEIGHT, GRID_WIDTH, TILE_SIZE } from '../constants';
import { PIXI, PIXI_WORLD } from '@/design/tokens';
import { TileType } from '../types';
import { regolithTexture } from './terrainMaterials';

/** 0xRRGGBB to the little-endian RGBA word an ImageData buffer stores. */
function toPixel(color: number): number {
  const r = (color >> 16) & 0xff;
  const g = (color >> 8) & 0xff;
  const b = color & 0xff;
  return (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
}

/** Placement grid: the console's line colour, faint at rest (see `render`). */
const GRID_LINE_COLOR = PIXI.line;

function createGridLines(): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = TILE_SIZE;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#' + GRID_LINE_COLOR.toString(16).padStart(6, '0');
  ctx.fillRect(0, TILE_SIZE - 1, TILE_SIZE, 1);
  ctx.fillRect(TILE_SIZE - 1, 0, 1, TILE_SIZE);
  const texture = Texture.from(canvas);
  // Zoomed out, a tile is a few pixels wide: mipmaps average the seam instead of letting it flicker.
  texture.source.autoGenerateMipmaps = true;
  texture.source.addressMode = 'repeat';
  texture.source.update();
  return texture;
}

/** Three batched layers: tile colours, continuous lunar dust and the placement grid. */
export class GridRenderer {
  private readonly tileContainer: Container;
  private readonly engine: GameEngine;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly image: ImageData;
  private readonly pixels: Uint32Array;
  private readonly colors: Texture;
  private readonly overlay: Texture;
  private readonly lines: TilingSprite;

  constructor(app: Application, engine: GameEngine) {
    this.engine = engine;
    this.tileContainer = createWorldLayer();

    this.canvas = document.createElement('canvas');
    this.canvas.width = GRID_WIDTH;
    this.canvas.height = GRID_HEIGHT;
    this.ctx = this.canvas.getContext('2d')!;
    this.image = this.ctx.createImageData(GRID_WIDTH, GRID_HEIGHT);
    this.pixels = new Uint32Array(this.image.data.buffer);
    this.paint(0, 0, GRID_WIDTH - 1, GRID_HEIGHT - 1);

    this.colors = Texture.from(this.canvas);
    this.colors.source.scaleMode = 'nearest';
    const ground = new Sprite(this.colors);
    ground.scale.set(TILE_SIZE);
    this.tileContainer.addChild(ground);

    const extent = { width: GRID_WIDTH * TILE_SIZE, height: GRID_HEIGHT * TILE_SIZE };
    const soil = new TilingSprite({ texture: regolithTexture(), ...extent });
    soil.alpha = 0.56;
    soil.tileScale.set(0.75);
    this.tileContainer.addChild(soil);
    this.overlay = createGridLines();
    this.lines = new TilingSprite({ texture: this.overlay, ...extent });
    this.tileContainer.addChild(this.lines);

    app.stage.addChild(this.tileContainer);
  }

  render(placing: boolean): void {
    this.lines.alpha = placing ? 0.45 : 0.17;
    const { viewport, grid } = this.engine;

    // Update container transform to apply camera
    this.tileContainer.x = -viewport.centerX * viewport.zoom + viewport.screenWidth / 2;
    this.tileContainer.y = -viewport.centerY * viewport.zoom + viewport.screenHeight / 2;
    this.tileContainer.scale.set(viewport.zoom);

    // Repaint the tiles that changed (terrain edits, a reveal)
    const dirty = grid.getDirtyRegion();
    if (dirty) {
      this.paint(
        Math.max(0, dirty.x0),
        Math.max(0, dirty.y0),
        Math.min(GRID_WIDTH - 1, dirty.x1),
        Math.min(GRID_HEIGHT - 1, dirty.y1),
      );
      this.colors.source.update();
    }
  }

  /** Writes the colour of every tile of the rectangle (inclusive) into the ground texture. */
  private paint(x0: number, y0: number, x1: number, y1: number): void {
    if (x1 < x0 || y1 < y0) return;
    const { grid } = this.engine;
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const index = ty * GRID_WIDTH + tx;
        const tint = grid.tileType[index] === TileType.Water ? PIXI_WORLD.water : PIXI.gridTile;
        this.pixels[index] = toPixel(tint);
      }
    }
    this.ctx.putImageData(this.image, 0, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
  }

  destroy(): void {
    this.tileContainer.destroy({ children: true });
    this.colors.destroy(true);
    this.overlay.destroy(true);
  }
}
