import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InputHandler } from '@/game/engine/InputHandler';
import { GameEngine } from '@/game/engine/GameEngine';
import { TILE_SIZE } from '@/game/constants';
import { Direction, ResourceType, TileType, type SelectedTool } from '@/game/types';
import { SOLAR_PANEL_BUILDING_TYPE_ID } from '@/game/data/buildingCatalog';
import type { WheelSample } from '@/game/input/wheelGesture';

function wheel(partial: Partial<WheelSample>): WheelSample {
  return { deltaX: 0, deltaY: 0, deltaMode: 0, ctrlKey: false, shiftKey: false, timeStamp: 0, ...partial };
}

function makeEngine() {
  const engine = new GameEngine(640, 480);
  engine.viewport.centerX = TILE_SIZE / 2;
  engine.viewport.centerY = TILE_SIZE / 2;
  return engine;
}

describe('InputHandler', () => {
  let engine: GameEngine;

  beforeEach(() => {
    engine = makeEngine();
  });

  it('selects a building when the selected tool is select', () => {
    engine.grid.fill(TileType.Ground);
    engine.grid.revealAll();
    engine.placeBuilding('placeholder_1x1', { x: 0, y: 0 });
    const getSelectedTool = (): SelectedTool => ({ kind: 'select' });
    const onBuildingSelected = vi.fn();
    const onResourceSelected = vi.fn();
    const handler = new InputHandler(engine, getSelectedTool, () => Direction.North);
    handler.setBuildingSelectedCallback(onBuildingSelected);
    handler.setResourceSelectedCallback(onResourceSelected);

    handler.onPointerDown(320, 240, 0);

    expect(onBuildingSelected).toHaveBeenCalledWith(1);
    expect(onResourceSelected).toHaveBeenCalledWith(null);
  });

  it('places the selected building when the selected tool is a building', () => {
    const getSelectedTool = (): SelectedTool => ({
      kind: 'building',
      buildingType: 'extractor_basic',
    });
    const placeBuilding = vi.spyOn(engine, 'placeBuilding');
    const handler = new InputHandler(engine, getSelectedTool, () => Direction.South);

    handler.onPointerDown(320, 240, 0);

    expect(placeBuilding).toHaveBeenCalledWith('extractor_basic', { x: 0, y: 0 }, Direction.South);
  });

  it('returns null when selecting an empty tile', () => {
    const getSelectedTool = (): SelectedTool => ({ kind: 'select' });
    const onBuildingSelected = vi.fn();
    const onResourceSelected = vi.fn();
    const handler = new InputHandler(engine, getSelectedTool, () => Direction.North);
    handler.setBuildingSelectedCallback(onBuildingSelected);
    handler.setResourceSelectedCallback(onResourceSelected);

    handler.onPointerDown(320, 240, 0);

    expect(onBuildingSelected).toHaveBeenCalledWith(null);
    expect(onResourceSelected).toHaveBeenCalledWith(null);
  });

  it('selects a resource deposit when the selected tool is select', () => {
    engine.grid.fill(TileType.Ground);
    engine.grid.revealAll();
    engine.placeResource(0, 0, ResourceType.Hydrogen);
    const getSelectedTool = (): SelectedTool => ({ kind: 'select' });
    const onBuildingSelected = vi.fn();
    const onResourceSelected = vi.fn();
    const handler = new InputHandler(engine, getSelectedTool, () => Direction.North);
    handler.setBuildingSelectedCallback(onBuildingSelected);
    handler.setResourceSelectedCallback(onResourceSelected);

    handler.onPointerDown(320, 240, 0);

    expect(onBuildingSelected).toHaveBeenCalledWith(null);
    expect(onResourceSelected).toHaveBeenCalledWith({ x: 0, y: 0 });
  });

  it('keeps deposits under the fog hidden when selecting a tile', () => {
    engine.grid.fill(TileType.Ground);
    engine.placeResource(0, 0, ResourceType.Hydrogen);
    const selected = vi.fn();
    const handler = new InputHandler(engine, () => ({ kind: 'select' }), () => Direction.North);
    handler.setResourceSelectedCallback(selected);
    handler.onPointerDown(320, 240, 0);
    expect(selected).toHaveBeenCalledWith(null);
  });

  it('keeps a stationary pointer aligned with the camera and clears tracking on exit', () => {
    const hover = vi.fn();
    const handler = new InputHandler(engine, () => ({ kind: 'select' }), () => Direction.North);
    handler.setHoverCallback(hover);
    handler.onPointerMove(320, 240);
    engine.viewport.pan(TILE_SIZE, 0);
    expect(hover).toHaveBeenLastCalledWith({ x: 1, y: 0 });
    engine.viewport.pan(0, TILE_SIZE);
    expect(hover).toHaveBeenLastCalledWith({ x: 1, y: 1 });
    engine.viewport.resize(704, 480);
    expect(hover).toHaveBeenLastCalledWith({ x: 0, y: 1 });
    handler.onPointerLeave();
    engine.viewport.pan(0, TILE_SIZE);
    expect(hover).toHaveBeenLastCalledWith(null);
  });

  it('places the selected building when the selected tool is building', () => {
    const getSelectedTool = (): SelectedTool => ({ kind: 'building', buildingType: 'extractor_basic' });
    const placeBuilding = vi.spyOn(engine, 'placeBuilding');
    const handler = new InputHandler(engine, getSelectedTool, () => Direction.North);

    handler.onPointerDown(320, 240, 0);

    expect(placeBuilding).toHaveBeenCalledWith('extractor_basic', { x: 0, y: 0 }, Direction.North);
  });

  it('emits building id on successful placement', () => {
    const getSelectedTool = (): SelectedTool => ({ kind: 'building', buildingType: 'extractor_basic' });
    const onBuildingPlaced = vi.fn();
    const placeBuilding = vi.spyOn(engine, 'placeBuilding').mockReturnValueOnce(1);
    const handler = new InputHandler(engine, getSelectedTool, () => Direction.North);
    handler.setBuildingPlacedCallback(onBuildingPlaced);

    handler.onPointerDown(320, 240, 0);

    expect(placeBuilding).toHaveBeenCalledWith('extractor_basic', { x: 0, y: 0 }, Direction.North);
    expect(onBuildingPlaced).toHaveBeenCalledWith(1);
  });

  it('does not emit placement callback when placement fails', () => {
    const getSelectedTool = (): SelectedTool => ({ kind: 'building', buildingType: 'extractor_basic' });
    const onBuildingPlaced = vi.fn();
    const placeBuilding = vi.spyOn(engine, 'placeBuilding').mockReturnValueOnce(null);
    const handler = new InputHandler(engine, getSelectedTool, () => Direction.North);
    handler.setBuildingPlacedCallback(onBuildingPlaced);

    handler.onPointerDown(320, 240, 0);

    expect(placeBuilding).toHaveBeenCalledWith('extractor_basic', { x: 0, y: 0 }, Direction.North);
    expect(onBuildingPlaced).not.toHaveBeenCalled();
  });

  it('emits clicked building id in energy link mode', () => {
    engine.grid.fill(TileType.Ground);
    engine.grid.revealAll();
    const source = engine.placeBuilding(SOLAR_PANEL_BUILDING_TYPE_ID, { x: 0, y: 0 })!;
    const getSelectedTool = (): SelectedTool => ({ kind: 'energy_link' });
    const onEnergyLinkClick = vi.fn();
    const handler = new InputHandler(engine, getSelectedTool, () => Direction.North);
    handler.setEnergyLinkClickCallback(onEnergyLinkClick);

    handler.onPointerDown(320, 240, 0);

    expect(onEnergyLinkClick).toHaveBeenCalledWith(source);
  });

  it('starts panning on right click without selecting anything', () => {
    const getSelectedTool = (): SelectedTool => ({ kind: 'select' });
    const onBuildingSelected = vi.fn();
    const handler = new InputHandler(engine, getSelectedTool, () => Direction.North);
    handler.setBuildingSelectedCallback(onBuildingSelected);

    handler.onPointerDown(320, 240, 2);
    handler.onPointerMove(340, 255);

    expect(onBuildingSelected).not.toHaveBeenCalled();
    expect(engine.viewport.centerX).not.toBe(TILE_SIZE / 2);
    expect(engine.viewport.centerY).not.toBe(TILE_SIZE / 2);
  });

  it('zooms on wheel input with ctrlKey', () => {
    const getSelectedTool = (): SelectedTool => ({ kind: 'select' });
    const handler = new InputHandler(engine, getSelectedTool, () => Direction.North);
    const initialZoom = engine.viewport.zoom;

    handler.onWheel(320, 240, wheel({ deltaY: -10, ctrlKey: true }));

    expect(engine.viewport.zoom).toBeGreaterThan(initialZoom);
  });

  it('zooms with the wheel of a smooth-scrolling mouse, which looks like a trackpad, without panning', () => {
    const handler = new InputHandler(engine, () => ({ kind: 'select' }), () => Direction.North);
    const { centerX, centerY } = engine.viewport;

    [-13, -13, -20, -70, -111, -111].forEach((deltaY, i) => {
      handler.onWheel(320, 240, wheel({ deltaY, wheelDeltaY: -3 * deltaY, timeStamp: i * 30 }));
    });
    engine.viewport.advance(1);

    expect(engine.viewport.zoom).toBeGreaterThan(1.15);
    expect(engine.viewport.centerX).toBeCloseTo(centerX, 6);
    expect(engine.viewport.centerY).toBeCloseTo(centerY, 6);
  });

  it('pans with a trackpad two-finger scroll only when the player turned it on', () => {
    let twoFingerPan = false;
    const handler = new InputHandler(engine, () => ({ kind: 'select' }), () => Direction.North, {
      wheelOptions: () => ({ twoFingerPan }),
    });
    const { centerY } = engine.viewport;

    handler.onWheel(320, 240, wheel({ deltaX: 0.5, deltaY: 12, wheelDeltaY: -36 }));
    engine.viewport.advance(1);
    expect(engine.viewport.zoom).toBeLessThan(1);

    engine.viewport.restore({ centerX: engine.viewport.centerX, centerY, zoom: 1 });
    twoFingerPan = true;
    handler.onWheel(320, 240, wheel({ deltaX: 0.5, deltaY: 12, wheelDeltaY: -36, timeStamp: 1000 }));
    expect(engine.viewport.zoom).toBe(1);
    expect(engine.viewport.centerY).toBe(centerY + 12);
  });

  it('pans when the player drags the map with the left button in selection mode', () => {
    const handler = new InputHandler(engine, () => ({ kind: 'select' }), () => Direction.North);
    engine.viewport.restore({ centerX: 1000, centerY: 1000, zoom: 1 });
    const { centerX, centerY } = engine.viewport;

    handler.onPointerDown(300, 200, 0);
    handler.onPointerMove(302, 201);
    expect(engine.viewport.centerX).toBe(centerX);

    handler.onPointerMove(340, 230);
    expect(engine.viewport.centerX).toBe(centerX - 40);
    expect(engine.viewport.centerY).toBe(centerY - 30);

    handler.onPointerUp();
    handler.onPointerMove(400, 300);
    expect(engine.viewport.centerX).toBe(centerX - 40);
  });

  it('does not pan when dragging with a building tool', () => {
    vi.spyOn(engine, 'placeBuilding').mockReturnValue(null);
    const handler = new InputHandler(
      engine,
      () => ({ kind: 'building', buildingType: 'extractor_basic' }),
      () => Direction.North,
    );
    const { centerX } = engine.viewport;

    handler.onPointerDown(300, 200, 0);
    handler.onPointerMove(360, 240);

    expect(engine.viewport.centerX).toBe(centerX);
  });

  it('leaves building mode after a successful building placement', () => {
    const getSelectedTool = (): SelectedTool => ({
      kind: 'building',
      buildingType: 'extractor_basic',
    });
    const onBuildingPlaced = vi.fn();
    const placeBuilding = vi.spyOn(engine, 'placeBuilding').mockReturnValueOnce(1);
    const handler = new InputHandler(engine, getSelectedTool, () => Direction.West);
    handler.setBuildingPlacedCallback(onBuildingPlaced);

    handler.onPointerDown(320, 240, 0);

    expect(placeBuilding).toHaveBeenCalledWith('extractor_basic', { x: 0, y: 0 }, Direction.West);
    expect(onBuildingPlaced).toHaveBeenCalledTimes(1);
  });

  it('keeps building mode active after a failed placement', () => {
    const getSelectedTool = (): SelectedTool => ({
      kind: 'building',
      buildingType: 'extractor_basic',
    });
    const onBuildingPlaced = vi.fn();
    const placeBuilding = vi.spyOn(engine, 'placeBuilding').mockReturnValueOnce(null);
    const handler = new InputHandler(engine, getSelectedTool, () => Direction.East);
    handler.setBuildingPlacedCallback(onBuildingPlaced);

    handler.onPointerDown(320, 240, 0);

    expect(placeBuilding).toHaveBeenCalledWith('extractor_basic', { x: 0, y: 0 }, Direction.East);
    expect(onBuildingPlaced).not.toHaveBeenCalled();
  });

  it('does not select a building while building placement mode is active', () => {
    engine.grid.fill(TileType.Ground);
    engine.grid.revealAll();
    engine.placeBuilding('placeholder_1x1', { x: 0, y: 0 });
    const getSelectedTool = (): SelectedTool => ({
      kind: 'building',
      buildingType: 'extractor_basic',
    });
    const onBuildingSelected = vi.fn();
    const placeBuilding = vi.spyOn(engine, 'placeBuilding').mockReturnValueOnce(null);
    const handler = new InputHandler(engine, getSelectedTool, () => Direction.North);
    handler.setBuildingSelectedCallback(onBuildingSelected);

    handler.onPointerDown(320, 240, 0);

    expect(placeBuilding).toHaveBeenCalledWith('extractor_basic', { x: 0, y: 0 }, Direction.North);
    expect(onBuildingSelected).not.toHaveBeenCalled();
  });

  it('ignores the belt tool in the input handler', () => {
    const getSelectedTool = (): SelectedTool => ({ kind: 'belt' });
    const placeBuilding = vi.spyOn(engine, 'placeBuilding');
    const handler = new InputHandler(engine, getSelectedTool, () => Direction.North);

    handler.onPointerDown(320, 240, 0);

    expect(placeBuilding).not.toHaveBeenCalled();
  });

  it('clears hover when the pointer leaves the canvas', () => {
    const getSelectedTool = (): SelectedTool => ({ kind: 'select' });
    const onHoverChange = vi.fn();
    const handler = new InputHandler(engine, getSelectedTool, () => Direction.North);
    handler.setHoverCallback(onHoverChange);

    handler.onPointerMove(320, 240);
    handler.onPointerLeave();

    expect(onHoverChange).toHaveBeenLastCalledWith(null);
  });

  it('stops panning when the pointer leaves the canvas', () => {
    const getSelectedTool = (): SelectedTool => ({ kind: 'select' });
    const handler = new InputHandler(engine, getSelectedTool, () => Direction.North);

    handler.onPointerDown(320, 240, 2);
    handler.onPointerLeave();

    const centerX = engine.viewport.centerX;
    const centerY = engine.viewport.centerY;

    handler.onPointerMove(360, 280);

    expect(engine.viewport.centerX).toBe(centerX);
    expect(engine.viewport.centerY).toBe(centerY);
  });
});
