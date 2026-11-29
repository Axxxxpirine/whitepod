import { describe, expect, it } from 'vitest';
import { GRID_SIZE, GRID_WIDTH, MAP_CENTER } from '@/game/constants';
import { getNeighbors4, toIndex } from '@/game/data/coords';
import { generateLunarValley } from '@/game/scenarios/generators/generateLunarValley';
import { GameEngine } from '@/game/engine/GameEngine';
import { ResourceType, TileType } from '@/game/types';

describe('generated lunar relief', () => {
  it.each([1, 42, 173])('keeps every deposit on reachable flat ground (seed %i)', (seed) => {
    const engine = new GameEngine(800, 600, { gameMode: 'campaign' });
    engine.generateMap(seed);
    const { grid } = engine;
    const rocks = grid.tileType.filter((type) => type === TileType.Rock).length;
    expect(rocks).toBeGreaterThan(GRID_SIZE * 0.02);
    expect(rocks).toBeLessThan(GRID_SIZE / 4);

    const reachable = new Uint8Array(GRID_SIZE);
    const queue = [toIndex(MAP_CENTER.x, MAP_CENTER.y)];
    reachable[queue[0]] = 1;
    for (let i = 0; i < queue.length; i++) {
      for (const n of getNeighbors4(queue[i] % GRID_WIDTH, Math.floor(queue[i] / GRID_WIDTH))) {
        if (reachable[n] || grid.tileType[n] !== TileType.Ground) continue;
        reachable[n] = 1;
        queue.push(n);
      }
    }
    for (let i = 0; i < GRID_SIZE; i++) {
      if (grid.resourceType[i] === ResourceType.None) continue;
      expect(reachable[i]).toBe(1);
      const neighbors = getNeighbors4(i % GRID_WIDTH, Math.floor(i / GRID_WIDTH));
      expect(neighbors.every((n) => grid.tileType[n] === TileType.Ground)).toBe(true);
    }
  });
});

it('routes the valley line around solid rock and rejects a partly obstructed warehouse', () => {
  const { engine } = generateLunarValley(800, 600);
  const buildings = [...engine.getBuildings().values()];
  const belts = buildings.filter((building) => building.typeId.startsWith('belt_'));
  expect(engine.placeTile(123, 106, TileType.Rock)).toBe(false);
  expect(engine.placeTile(134, 105, TileType.Rock)).toBe(false);
  expect(engine.placeResource(130, 105, ResourceType.Oxygen)).toBe(false);
  expect(belts.length).toBeGreaterThan(0);
  expect(belts.every(({ origin }) => engine.getTileAt(origin.x, origin.y) === TileType.Ground)).toBe(true);
  expect(belts.some(({ origin }) => origin.y < 105 || origin.y > 106)).toBe(true);
  expect(engine.canPlaceBuilding('storage_basic', { x: 132, y: 108 })).toEqual({ ok: false, reason: 'tile_type_invalid' });
});
