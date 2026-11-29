import { GameEngine } from '../../engine/GameEngine';
import { ResourceType } from '../../types';
import { mulberry32 } from '../../data/SeededRNG';
import { makeViewport, mustPlaceBuilding, tryBelt } from '../generatorUtils';
import type { PreparedScenarioResult } from '../types';

/** A fixed seed puts the two machines on opposite sides of a natural basalt ridge. */
export function generateLunarValley(width: number, height: number): PreparedScenarioResult {
  const engine = new GameEngine(width, height);
  const seed = 42;
  const rng = mulberry32(seed);
  engine.generateMap(seed);
  const center = { x: 130, y: 106 };
  engine.grid.revealCircle(center.x, center.y, 22);
  engine.setSimulationTime(0.5);
  engine.placeResource(123, 106, ResourceType.Regolith);
  const drill = mustPlaceBuilding(engine, 'extractor_basic', { x: 123, y: 106 }, 0, rng);
  const converter = mustPlaceBuilding(engine, 'converter_basic', { x: 134, y: 104 }, 0, rng);
  engine.setProcessorRecipe(converter, 'iron_oxide');
  if (!tryBelt(engine, { building: drill, port: 'out_east' }, { building: converter, port: 'in' })) {
    throw new Error('The lunar valley requires a pass between the machines');
  }
  const solar = mustPlaceBuilding(engine, 'solar_panel', { x: 122, y: 103 }, 1, rng);
  const second = mustPlaceBuilding(engine, 'solar_panel', { x: 123, y: 103 }, 1, rng);
  engine.connectBuildings(solar, second);
  engine.connectBuildings(solar, drill);
  engine.connectBuildings(drill, converter);
  return { engine, selectedTool: { kind: 'select' }, viewport: makeViewport(engine, center, 1.4) };
}
