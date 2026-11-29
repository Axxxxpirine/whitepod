import type { GameEngine } from './GameEngine';
import { ResourceType, type BuildingId, type Direction, type SelectedTool, type TileCoord } from '../types';
import { screenToGrid } from './CoordinateTransform';
import { isInBounds } from '../data/coords';
import { ZOOM_STEP_FACTOR } from './Viewport';
import { WheelGestureClassifier, type WheelSample } from '../input/wheelGesture';

export class InputHandler {
  private readonly engine: GameEngine;
  private readonly getSelectedTool: () => SelectedTool;
  private readonly getBuildingRotation: () => Direction;
  private isPanning = false;
  private readonly wheelGestures = new WheelGestureClassifier();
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
  ) {
    this.engine = engine;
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

    const coord = screenToGrid(this.engine.viewport, screenX, screenY);
    if (!isInBounds(coord.x, coord.y)) {
      this.onOutOfGridClick?.();
      return;
    }

    const selectedTool = this.getSelectedTool();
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
  }

  onPointerLeave(): void {
    this.pointer = null;
    this.isPanning = false;
    this.hoveredTile = null;
    this.onHoverChange?.(null);
  }

  /** Wheel notches zoom smoothly toward the cursor, a pinch zooms exactly, a trackpad scroll pans. */
  onWheel(screenX: number, screenY: number, sample: WheelSample): void {
    const intent = this.wheelGestures.classify(sample);
    if (!intent) return;
    const { viewport } = this.engine;
    switch (intent.kind) {
      case 'zoom':
        viewport.zoomSmoothlyAt(screenX, screenY, Math.pow(ZOOM_STEP_FACTOR, intent.notches));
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
