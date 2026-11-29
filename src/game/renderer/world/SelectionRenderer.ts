import { Container, Graphics, type Application } from 'pixi.js';
import { createWorldLayer } from '../worldLayer';
import { TILE_SIZE } from '../../constants';
import { getBuildingType } from '../../data/buildingCatalog';
import type { GameEngine } from '../../engine/GameEngine';
import type { BuildingId } from '../../types';
import { PIXI } from '@/design/tokens';

/** Screen pixels at any zoom: the brackets keep one size while the map scales. */
export const BRACKET_ARM = 18;
export const BRACKET_WIDTH = 3;
export const BRACKET_OFFSET = 8;

interface SelectionState {
  readonly selectedBuildingId: BuildingId | null;
}

export interface BracketRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** The four L-shaped corners around `rect`, as polylines of three points each. */
export function getBracketCorners(rect: BracketRect, arm: number, offset: number): [number, number][][] {
  const x0 = rect.x - offset;
  const y0 = rect.y - offset;
  const x1 = rect.x + rect.w + offset;
  const y1 = rect.y + rect.h + offset;
  return [
    [[x0 + arm, y0], [x0, y0], [x0, y0 + arm]],
    [[x1 - arm, y0], [x1, y0], [x1, y0 + arm]],
    [[x0 + arm, y1], [x0, y1], [x0, y1 - arm]],
    [[x1 - arm, y1], [x1, y1], [x1, y1 - arm]],
  ];
}

/**
 * Phosphor corner brackets around the selected building. Redrawn only when the
 * selection, its footprint or the zoom changes, never per frame.
 */
export class SelectionRenderer {
  private readonly container: Container;
  private readonly graphics: Graphics;
  private readonly engine: GameEngine;
  private readonly getState: () => SelectionState;
  private drawnKey = '';

  constructor(app: Application, engine: GameEngine, getState: () => SelectionState) {
    this.engine = engine;
    this.getState = getState;
    this.container = createWorldLayer();
    this.graphics = new Graphics();
    this.graphics.visible = false;
    this.container.addChild(this.graphics);
    app.stage.addChild(this.container);
  }

  render(): void {
    const { viewport } = this.engine;
    this.container.x = -viewport.centerX * viewport.zoom + viewport.screenWidth / 2;
    this.container.y = -viewport.centerY * viewport.zoom + viewport.screenHeight / 2;
    this.container.scale.set(viewport.zoom);

    const { selectedBuildingId } = this.getState();
    const building = selectedBuildingId === null ? undefined : this.engine.getBuildings().get(selectedBuildingId);
    const type = building ? getBuildingType(building.typeId) : undefined;
    if (!building || !type) {
      if (this.drawnKey !== '') {
        this.graphics.clear();
        this.graphics.visible = false;
        this.drawnKey = '';
      }
      return;
    }

    const key = `${building.id}:${building.origin.x}:${building.origin.y}:${type.footprint.w}:${type.footprint.h}:${viewport.zoom}`;
    if (key === this.drawnKey) return;
    this.drawnKey = key;

    const scale = 1 / viewport.zoom;
    const corners = getBracketCorners(
      {
        x: building.origin.x * TILE_SIZE,
        y: building.origin.y * TILE_SIZE,
        w: type.footprint.w * TILE_SIZE,
        h: type.footprint.h * TILE_SIZE,
      },
      BRACKET_ARM * scale,
      BRACKET_OFFSET * scale,
    );
    this.graphics.clear();
    for (const [a, b, c] of corners) {
      this.graphics.moveTo(a![0], a![1]).lineTo(b![0], b![1]).lineTo(c![0], c![1]);
    }
    this.graphics.stroke({ color: PIXI.phosphor, width: BRACKET_WIDTH * scale, alpha: 1, join: 'miter', cap: 'butt' });
    this.graphics.visible = true;
  }

  destroy(): void {
    this.container.destroy({ children: true });
  }
}
