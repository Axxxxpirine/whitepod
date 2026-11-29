import { Container, Sprite, type Application } from 'pixi.js';
import { createWorldLayer } from './worldLayer';
import { GRID_HEIGHT, GRID_WIDTH, TILE_SIZE } from '../constants';
import type { GameEngine } from '../engine/GameEngine';
import { TileType } from '../types';
import { rockTexture } from './terrainMaterials';
import { forEachTileEntering } from './visibleTiles';

const EMPTY_RANGE = { x0: -1, y0: -1, x1: -1, y1: -1 };

export class TerrainDecalRenderer {
  private readonly container: Container;
  private readonly spritePool: Sprite[] = [];
  private readonly activeSprites: Map<number, Sprite> = new Map();
  private readonly engine: GameEngine;
  private lastRange = EMPTY_RANGE;
  private terrainVersion = -1;

  constructor(app: Application, engine: GameEngine) {
    this.engine = engine;
    this.container = createWorldLayer();
    app.stage.addChild(this.container);
  }

  render(): void {
    const { viewport, grid } = this.engine;
    const range = this.engine.getVisibleTiles();

    this.container.x = -viewport.centerX * viewport.zoom + viewport.screenWidth / 2;
    this.container.y = -viewport.centerY * viewport.zoom + viewport.screenHeight / 2;
    this.container.scale.set(viewport.zoom);

    const rangeChanged =
      range.x0 !== this.lastRange.x0 ||
      range.y0 !== this.lastRange.y0 ||
      range.x1 !== this.lastRange.x1 ||
      range.y1 !== this.lastRange.y1;

    const changed = this.terrainVersion !== grid.terrainVersion;
    if (!changed && !rangeChanged) return;

    for (const [index, sprite] of this.activeSprites) {
      const tx = index % GRID_WIDTH;
      const ty = Math.floor(index / GRID_WIDTH);
      if (grid.tileType[index] !== TileType.Rock || tx < range.x0 || tx > range.x1 || ty < range.y0 || ty > range.y1) {
        this.container.removeChild(sprite);
        sprite.visible = false;
        this.spritePool.push(sprite);
        this.activeSprites.delete(index);
      }
    }

    forEachTileEntering(changed ? EMPTY_RANGE : this.lastRange, range, (x, y) => {
      const index = y * GRID_WIDTH + x;
      if (grid.tileType[index] !== TileType.Rock) return;
      let mask = 0;
      if (y === 0 || grid.tileType[index - GRID_WIDTH] !== TileType.Rock) mask |= 1;
      if (x === GRID_WIDTH - 1 || grid.tileType[index + 1] !== TileType.Rock) mask |= 2;
      if (y === GRID_HEIGHT - 1 || grid.tileType[index + GRID_WIDTH] !== TileType.Rock) mask |= 4;
      if (x === 0 || grid.tileType[index - 1] !== TileType.Rock) mask |= 8;
      let sprite = this.activeSprites.get(index);
      if (!sprite) {
        sprite = this.acquireSprite();
        this.activeSprites.set(index, sprite);
        this.container.addChild(sprite);
      }
      sprite.texture = rockTexture(x, y, mask);
      sprite.width = sprite.height = TILE_SIZE;
      sprite.position.set(x * TILE_SIZE, y * TILE_SIZE);
    });
    this.terrainVersion = grid.terrainVersion;
    this.lastRange = { ...range };
  }

  private acquireSprite(): Sprite {
    const sprite = this.spritePool.pop() ?? new Sprite();
    sprite.visible = true;
    return sprite;
  }

  destroy(): void {
    this.container.destroy({ children: true });
    this.spritePool.length = 0;
    this.activeSprites.clear();
  }
}
