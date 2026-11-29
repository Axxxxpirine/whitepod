import { Container, Graphics, Sprite, type Application } from 'pixi.js';
import { createWorldLayer } from './worldLayer';
import { TILE_SIZE } from '../constants';
import { getBuildingType } from '../data/buildingCatalog';
import type { GameEngine } from '../engine/GameEngine';
import type { SelectedTool, TileCoord } from '../types';
import {
  getPlacementCostLabel,
  getPlacementPreviewModel,
  getPreviewPalette,
  type BeltPlacementPreviewModel,
  type BuildingPlacementPreviewModel,
  type PlacementPreviewModel,
} from './placementPreviewModel';
import { drawBuildingPortMarkers } from './buildingPortMarkers';
import { getBuildingTexture } from './TileSprite';
import type { MachineLabel } from './world/WorldLabelRenderer';
import { PIXI } from '@/design/tokens';

const PREVIEW_INSET = 2;
// The red flash after a refused placement.
const INVALID_FILL = PIXI.red;
const INVALID_STROKE = PIXI.red;
/** Id of the cost label among the map labels: no building has a negative id. */
const COST_LABEL_ID = -1;
const GHOST_ALPHA = 0.45;

const FLASH_DURATION_MS = 320;
const FLASH_PEAK_ALPHA = 0.65;

interface InvalidFlash {
  readonly origin: TileCoord;
  readonly footprint: { readonly w: number; readonly h: number };
  readonly startedAt: number;
}

interface PreviewState {
  readonly selectedTool: SelectedTool;
  readonly hoverTile: TileCoord | null;
  readonly beltPreview: BeltPlacementPreviewModel | null;
  readonly currentBuildingRotation: import('../types').Direction;
}

export class PlacementPreviewRenderer {
  private readonly previewContainer: Container;
  private readonly previewGraphic: Graphics;
  private readonly flashGraphic: Graphics;
  /** The one ghost sprite: reused, its texture swapped when the tool changes. */
  private readonly ghostSprite: Sprite;
  private readonly engine: GameEngine;
  private readonly getPreviewState: () => PreviewState;
  private activeFlash: InvalidFlash | null = null;
  private readonly labels: MachineLabel[] = [];

  constructor(app: Application, engine: GameEngine, getPreviewState: () => PreviewState) {
    this.engine = engine;
    this.getPreviewState = getPreviewState;
    this.previewContainer = createWorldLayer();
    this.previewGraphic = new Graphics();
    this.previewGraphic.visible = false;
    this.flashGraphic = new Graphics();
    this.flashGraphic.visible = false;
    this.ghostSprite = new Sprite();
    this.ghostSprite.anchor.set(0.5);
    this.ghostSprite.alpha = GHOST_ALPHA;
    this.ghostSprite.visible = false;
    this.previewContainer.addChild(this.ghostSprite);
    this.previewContainer.addChild(this.previewGraphic);
    this.previewContainer.addChild(this.flashGraphic);
    app.stage.addChild(this.previewContainer);
  }

  flashInvalid(origin: TileCoord, footprint: { w: number; h: number }): void {
    this.activeFlash = {
      origin,
      footprint,
      startedAt: performance.now(),
    };
  }

  /** The cost label above the ghost, for the map labels. */
  getLabels(): readonly MachineLabel[] {
    return this.labels;
  }

  render(): void {
    this.labels.length = 0;
    const { viewport } = this.engine;

    this.previewContainer.x = -viewport.centerX * viewport.zoom + viewport.screenWidth / 2;
    this.previewContainer.y = -viewport.centerY * viewport.zoom + viewport.screenHeight / 2;
    this.previewContainer.scale.set(viewport.zoom);

    this.renderFlash();

    const { selectedTool, hoverTile, beltPreview, currentBuildingRotation } = this.getPreviewState();
    const preview = getPlacementPreviewModel(
      this.engine,
      selectedTool,
      hoverTile,
      beltPreview,
      currentBuildingRotation,
    );

    if (!preview) {
      this.ghostSprite.visible = false;
      this.previewGraphic.visible = false;
      this.previewGraphic.clear();
      return;
    }

    const palette = getPreviewPalette(preview.isValid);
    const fillColor = palette.fill;
    const fillAlpha = preview.isValid ? palette.fillAlpha : 0.2;
    const strokeColor = palette.stroke;
    this.pushCostLabel(preview);

    this.previewGraphic.clear();

    if (preview.kind === 'belt') {
      this.ghostSprite.visible = false;
      for (const tile of preview.tiles) {
        this.previewGraphic
          .rect(
            tile.coord.x * TILE_SIZE + PREVIEW_INSET,
            tile.coord.y * TILE_SIZE + PREVIEW_INSET,
            TILE_SIZE - PREVIEW_INSET * 2,
            TILE_SIZE - PREVIEW_INSET * 2,
          )
          .fill({ color: tile.tint, alpha: fillAlpha })
          .stroke({ color: strokeColor, width: 1, alpha: 0.95 });
      }
    } else {
      this.previewGraphic
        .rect(
          preview.origin.x * TILE_SIZE + PREVIEW_INSET,
          preview.origin.y * TILE_SIZE + PREVIEW_INSET,
          preview.footprint.w * TILE_SIZE - PREVIEW_INSET * 2,
          preview.footprint.h * TILE_SIZE - PREVIEW_INSET * 2,
        )
        .fill({ color: fillColor, alpha: fillAlpha })
        .stroke({ color: strokeColor, width: 1, alpha: 0.95 });

      this.showGhost(preview, palette.fill);
      const type = getBuildingType(preview.buildingTypeId);
      if (type) {
        if (!preview.isValid) {
          for (const tile of this.engine.buildings.footprintTiles(preview.origin, type.footprint)) {
            if (!tile.inBounds || !this.engine.grid.isRevealed(tile.x, tile.y)) continue;
            if (!type.allowedTiles.includes(this.engine.getTileAt(tile.x, tile.y))) {
              this.previewGraphic.rect(tile.x * TILE_SIZE + 1, tile.y * TILE_SIZE + 1, TILE_SIZE - 2, TILE_SIZE - 2)
                .fill({ color: palette.obstruction, alpha: 0.42 }).stroke({ color: palette.obstruction, width: 2 });
            }
          }
        }
        drawBuildingPortMarkers(this.previewGraphic, {
          id: 0,
          typeId: preview.buildingTypeId,
          origin: preview.origin,
          rotation: preview.rotation,
        }, type);
      }
    }
    this.previewGraphic.visible = true;
  }

  /** The building being placed, translucent, with the same texture, anchor and size rules as BuildingRenderer. */
  private showGhost(preview: BuildingPlacementPreviewModel, tint: number): void {
    const texture = getBuildingTexture(preview.buildingTypeId);
    const sprite = this.ghostSprite;
    if (!texture) {
      sprite.visible = false;
      return;
    }
    if (sprite.texture !== texture) sprite.texture = texture;
    sprite.angle = preview.rotation * 90;
    sprite.position.set(
      (preview.origin.x + preview.footprint.w / 2) * TILE_SIZE,
      (preview.origin.y + preview.footprint.h / 2) * TILE_SIZE,
    );
    sprite.width = preview.footprint.w * TILE_SIZE;
    sprite.height = preview.footprint.h * TILE_SIZE;
    sprite.tint = tint;
    sprite.visible = true;
  }

  private pushCostLabel(preview: PlacementPreviewModel): void {
    const label = getPlacementCostLabel(this.engine, preview);
    if (!label) return;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    if (preview.kind === 'belt') {
      for (const { coord } of preview.tiles) {
        minX = Math.min(minX, coord.x);
        maxX = Math.max(maxX, coord.x + 1);
        minY = Math.min(minY, coord.y);
      }
    } else {
      minX = preview.origin.x;
      maxX = preview.origin.x + preview.footprint.w;
      minY = preview.origin.y;
    }
    if (!Number.isFinite(minX)) return;
    this.labels.push({
      id: COST_LABEL_ID,
      x: ((minX + maxX) / 2) * TILE_SIZE,
      y: minY * TILE_SIZE,
      tag: label.tag,
      light: label.missing ? 'error' : 'info',
    });
  }

  private renderFlash(): void {
    if (!this.activeFlash) {
      if (this.flashGraphic.visible) {
        this.flashGraphic.visible = false;
        this.flashGraphic.clear();
      }
      return;
    }

    const elapsed = performance.now() - this.activeFlash.startedAt;
    if (elapsed >= FLASH_DURATION_MS) {
      this.activeFlash = null;
      this.flashGraphic.visible = false;
      this.flashGraphic.clear();
      return;
    }

    // Ease-out: fast peak, gentle fade.
    const t = elapsed / FLASH_DURATION_MS;
    const alpha = FLASH_PEAK_ALPHA * (1 - t) * (1 - t);

    const { origin, footprint } = this.activeFlash;
    this.flashGraphic.clear();
    this.flashGraphic
      .rect(
        origin.x * TILE_SIZE,
        origin.y * TILE_SIZE,
        footprint.w * TILE_SIZE,
        footprint.h * TILE_SIZE,
      )
      .fill({ color: INVALID_FILL, alpha })
      .stroke({ color: INVALID_STROKE, width: 2, alpha: Math.min(1, alpha * 1.5) });
    this.flashGraphic.visible = true;
  }

  destroy(): void {
    this.previewContainer.destroy({ children: true });
  }
}
