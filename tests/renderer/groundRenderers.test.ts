import { Container, type Application } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { GameEngine } from '@/game/engine/GameEngine';
import { createGroundRenderers } from '@/game/renderer/world/groundRenderers';
import { fakeWorldTextures } from './fakeWorldTextures';

type Layers = Record<string, Container>;

describe('ground renderers stacking', () => {
  it('lays cables, then belts and their items, then building shadows, buildings and port lights', () => {
    const stage = new Container();
    const engine = new GameEngine(800, 600);
    const ground = createGroundRenderers({ stage } as unknown as Application, engine, {
      textures: fakeWorldTextures(),
      linkPreview: () => ({ mode: 'normal', pendingSourceId: null, mouseWorldPos: null }),
    });
    const at = (layer: Container) => stage.children.indexOf(layer);
    const energy = ground.energyLinks as unknown as Layers;
    const belts = ground.belts as unknown as Layers;
    const flow = ground.beltFlow as unknown as Layers;
    const buildings = ground.buildings as unknown as Layers;

    const order = [
      energy.container,
      belts.beltContainer,
      flow.particleContainer,
      buildings.shadowCamera,
      buildings.buildingContainer,
      buildings.portMarkerContainer,
      buildings.indicatorContainer,
    ].map(at);
    expect(order.every((index) => index >= 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });
});
