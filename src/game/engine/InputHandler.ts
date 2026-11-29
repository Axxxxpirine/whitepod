import type { GameEngine } from './GameEngine';
import { ResourceType, type BuildingId, type Direction, type SelectedTool, type TileCoord } from '../types';
import { screenToGrid } from './CoordinateTransform';
import { isInBounds } from '../data/coords';
import { WheelGestureClassifier, type WheelOptions, type WheelSample } from '../input/wheelGesture';

/** A left-button press in selection mode becomes a map drag past this distance, in screen pixels. */
const DRAG_PAN_THRESHOLD_PX = 4;

export interface InputHandlerOptions {
  /** Read on every wheel event, so a settings change applies at once. */
  readonly wheelOptions?: () => WheelOptions;
}

export class InputHandler {
  private readonly engine: GameEngine;
  private readonly getSelectedTool: () => SelectedTool;
  private readonly getBuildingRotation: () => Direction;
  private isPanning = false;
  private readonly wheelGestures = new WheelGestureClassifier();
  private readonly wheelOptions: () => WheelOptions;
  /** Where a left-button press in selection mode started, until it turns into a drag or ends. */
  private dragStart: { x: number; y: number } | null = null;
  private readonly unsubscribeViewport: () => void;
  private pointer: { x: number; y: number } | null = null;
  private hoveredTile: TileCoord | null = null;
  private onPointerHover: ((screenX: number, screenY: number) => void) | null = null;
  private lastPanX = 0;
  private lastPanY = 0;
  private onHoverChange: ((tile: { x: number; y: number } | null) => void) | null = null;
  private onBuildingPlaced: ((buildingId: BuildingId) => void) | null = null;
  private onBuildingSelected: ((buildingId: BuildingId | null) => void) | null = null;
  private onResourceSelected: ((tile: TileCoord | null) => void) | null = null;
  private onEnergyLinkClick: ((buildingId: BuildingId) => void) | null = null;
  private onOutOfGridClick: (() => void) | null = null;
  private onInvalidPlacement:
    | ((origin: { x: number; y: number }, buildingType: string) => void)
    | null = null;

  constructor(
    engine: GameEngine,
    getSelectedTool: () => SelectedTool,
    getBuildingRotation: () => Direction,
    options: InputHandlerOptions = {},
  ) {
    this.engine = engine;
    this.wheelOptions = options.wheelOptions ?? (() => ({ twoFingerPan: false }));
    this.getSelectedTool = getSelectedTool;
    this.getBuildingRotation = getBuildingRotation;
    this.unsubscribeViewport = engine.subscribe((kind) => {
      if (kind === 'viewport' && !this.isPanning) this.updateHover();
    });
  }

  destroy(): void {
    this.unsubscribeViewport();
  }

  setHoverCallback(
    cb: (tile: TileCoord | null) => void,
    onPointerHover?: (screenX: number, screenY: number) => void,
  ): void {
    this.onHoverChange = cb;
    this.onPointerHover = onPointerHover ?? null;
  }

  setBuildingPlacedCallback(cb: ((buildingId: BuildingId) => void) | null): void {
    this.onBuildingPlaced = cb;
  }

  setBuildingSelectedCallback(cb: ((buildingId: BuildingId | null) => void) | null): void {
    this.onBuildingSelected = cb;
  }

  setResourceSelectedCallback(cb: ((tile: TileCoord | null) => void) | null): void {
    this.onResourceSelected = cb;
  }

  setEnergyLinkClickCallback(cb: ((buildingId: BuildingId) => void) | null): void {
    this.onEnergyLinkClick = cb;
  }

  setOutOfGridClickCallback(cb: (() => void) | null): void {
    this.onOutOfGridClick = cb;
  }

  setInvalidPlacementCallback(
    cb: ((origin: { x: number; y: number }, buildingType: string) => void) | null,
  ): void {
    this.onInvalidPlacement = cb;
  }

  onPointerDown(screenX: number, screenY: number, button: number): void {
    if (button === 1 || button === 2) {
      this.isPanning = true;
      this.lastPanX = screenX;
      this.lastPanY = screenY;
      return;
    }

    if (button !== 0) return;

    const selectedTool = this.getSelectedTool();
    // In selection mode, the left button also drags the map: the only way to pan with a trackpad
    // click when two fingers zoom. The click still selects, the drag starts past a threshold.
    if (selectedTool.kind === 'select') this.dragStart = { x: screenX, y: screenY };

    const coord = screenToGrid(this.engine.viewport, screenX, screenY);
    if (!isInBounds(coord.x, coord.y)) {
      this.onOutOfGridClick?.();
      return;
    }

    if (selectedTool.kind === 'select') {
      if (!this.engine.grid.isRevealed(coord.x, coord.y)) {
        this.onBuildingSelected?.(null);
        this.onResourceSelected?.(null);
        return;
      }
      const building = this.engine.getBuildingAt(coord.x, coord.y);
      if (building) {
        this.onBuildingSelected?.(building.id);
        this.onResourceSelected?.(null);
        return;
      }

      const resource = this.engine.getResourceAt(coord.x, coord.y);
      if (resource !== ResourceType.None) {
        this.onBuildingSelected?.(null);
        this.onResourceSelected?.(coord);
        return;
      }

      this.onBuildingSelected?.(null);
      this.onResourceSelected?.(null);
      return;
    }

    if (selectedTool.kind === 'building') {
      // Clicking a building the tool upgrades (e.g. an extractor with the mk2) upgrades it in place.
      const upgradable = this.engine.upgradableBuildingAt(coord, selectedTool.buildingType);
      if (upgradable !== null) {
        if (this.engine.upgradeBuilding(upgradable, selectedTool.buildingType)) this.onBuildingPlaced?.(upgradable);
        else this.onInvalidPlacement?.(coord, selectedTool.buildingType);
        return;
      }
      const buildingId = this.engine.placeBuilding(
        selectedTool.buildingType,
        coord,
        this.getBuildingRotation(),
      );
      if (buildingId !== null) {
        this.onBuildingPlaced?.(buildingId);
      } else {
        this.onInvalidPlacement?.(coord, selectedTool.buildingType);
      }
      return;
    }

    // Belt tool handled by BeltToolController with drag-to-route semantics.
    if (selectedTool.kind === 'belt') {
      return;
    }

    if (selectedTool.kind === 'energy_link') {
      const building = this.engine.getBuildingAt(coord.x, coord.y);
      if (!building) {
        this.onBuildingSelected?.(null);
        return;
      }
      this.onEnergyLinkClick?.(building.id);
    }
  }

  onPointerMove(screenX: number, screenY: number): void {
    if (
      this.dragStart &&
      !this.isPanning &&
      Math.hypot(screenX - this.dragStart.x, screenY - this.dragStart.y) > DRAG_PAN_THRESHOLD_PX
    ) {
      // Pan from the press point, so the ground grabbed stays under the cursor.
      this.isPanning = true;
      this.lastPanX = this.dragStart.x;
      this.lastPanY = this.dragStart.y;
    }
    if (this.isPanning) {
      const dx = screenX - this.lastPanX;
      const dy = screenY - this.lastPanY;
      this.engine.viewport.pan(-dx, -dy);
      this.lastPanX = screenX;
      this.lastPanY = screenY;
    }

    this.pointer = { x: screenX, y: screenY };
    this.updateHover();
  }

  private updateHover(): void {
    if (!this.pointer) return;
    const { x, y } = this.pointer;
    const coord = screenToGrid(this.engine.viewport, x, y);
    const hovered = isInBounds(coord.x, coord.y) ? coord : null;
    // The pointer moves many times within a tile: only a change of tile is news for the HUD.
    if (hovered?.x !== this.hoveredTile?.x || hovered?.y !== this.hoveredTile?.y) {
      this.hoveredTile = hovered;
      this.onHoverChange?.(hovered);
    }
    this.onPointerHover?.(x, y);
  }

  onPointerUp(): void {
    this.isPanning = false;
    this.dragStart = null;
  }

  onPointerLeave(): void {
    this.pointer = null;
    this.isPanning = false;
    this.dragStart = null;
    this.hoveredTile = null;
    this.onHoverChange?.(null);
  }

  /** The wheel zooms smoothly toward the cursor, a pinch zooms exactly, two fingers pan if the player chose it. */
  onWheel(screenX: number, screenY: number, sample: WheelSample): void {
    const intent = this.wheelGestures.classify(sample, this.wheelOptions());
    if (!intent) return;
    const { viewport } = this.engine;
    switch (intent.kind) {
      case 'zoom':
        viewport.zoomSmoothlyAt(screenX, screenY, intent.factor);
        break;
      case 'pinch':
        viewport.zoomAt(screenX, screenY, intent.factor);
        break;
      case 'pan':
        viewport.pan(intent.dx, intent.dy);
        break;
    }
  }

}
