import { TILE_SIZE } from '../constants';
import { worldSideOf, worldTileOf } from '../data/ConnectionRegistry';
import { Direction, PortKind, type Building, type BuildingType, type TileCoord } from '../types';
import { PIXI } from '@/design/tokens';

// What comes in is phosphor (a signal), what goes out is ivory. Amber stays
// reserved for warnings.
const INPUT_COLOR = PIXI.phosphor;
const OUTPUT_COLOR = PIXI.ink;
const LIGHT_RADIUS = 3.5;

export interface PortLight {
  readonly x: number;
  readonly y: number;
  readonly kind: 'input' | 'output';
}

/**
 * One light per connected port, at the opening painted on the sprite. Ports
 * with nothing plugged in get none: the placement preview draws every port
 * with `drawBuildingPortMarkers` instead.
 */
export function getPortLights(
  building: Building,
  type: BuildingType,
  isConnected: (portId: string) => boolean,
): PortLight[] {
  const lights: PortLight[] = [];
  for (const port of type.ports) {
    if (!isConnected(port.id)) continue;
    const worldTile = worldTileOf(port, building.origin, building.rotation, type.footprint);
    const edge = edgePoint(worldTile, worldSideOf(port, building.rotation));
    lights.push({ x: edge.x, y: edge.y, kind: port.kind === PortKind.Input ? 'input' : 'output' });
  }
  return lights;
}

export function drawPortLights(
  draw: {
    circle: (x: number, y: number, radius: number) => void;
    fill: (style: { color: number; alpha?: number }) => void;
    stroke: (style: { color: number; width: number; alpha?: number }) => void;
  },
  lights: readonly PortLight[],
): void {
  for (const light of lights) {
    draw.circle(light.x, light.y, LIGHT_RADIUS);
    draw.fill({ color: light.kind === 'input' ? INPUT_COLOR : OUTPUT_COLOR, alpha: 1 });
    draw.stroke({ color: PIXI.console, width: 1, alpha: 0.9 });
  }
}

export function drawBuildingPortMarkers(
  draw: {
    moveTo: (x: number, y: number) => void;
    lineTo: (x: number, y: number) => void;
    stroke: (style: { color: number; width: number; alpha?: number }) => void;
    circle: (x: number, y: number, radius: number) => void;
    fill: (style: { color: number; alpha?: number }) => void;
  },
  building: Building,
  type: BuildingType,
): void {
  for (const port of type.ports) {
    const worldTile = worldTileOf(port, building.origin, building.rotation, type.footprint);
    const worldSide = worldSideOf(port, building.rotation);
    const center = tileCenter(worldTile);
    const edge = edgePoint(worldTile, worldSide);
    const color = port.kind === PortKind.Input ? INPUT_COLOR : OUTPUT_COLOR;

    draw.moveTo(center.x, center.y);
    draw.lineTo(edge.x, edge.y);
    draw.stroke({
      color,
      width: 3,
      alpha: 0.95,
    });
    draw.circle(edge.x, edge.y, 2.5);
    draw.fill({ color, alpha: 1 });
  }
}

function tileCenter(tile: TileCoord): TileCoord {
  return {
    x: tile.x * TILE_SIZE + TILE_SIZE / 2,
    y: tile.y * TILE_SIZE + TILE_SIZE / 2,
  };
}

function edgePoint(tile: TileCoord, side: Direction): TileCoord {
  const cx = tile.x * TILE_SIZE + TILE_SIZE / 2;
  const cy = tile.y * TILE_SIZE + TILE_SIZE / 2;
  const offset = TILE_SIZE / 2 - 6;

  switch (side) {
    case Direction.North:
      return { x: cx, y: cy - offset };
    case Direction.East:
      return { x: cx + offset, y: cy };
    case Direction.South:
      return { x: cx, y: cy + offset };
    case Direction.West:
      return { x: cx - offset, y: cy };
  }
}
