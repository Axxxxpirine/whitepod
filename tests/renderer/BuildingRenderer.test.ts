import { Container, Graphics, Sprite, Texture, type Application } from 'pixi.js';
import { describe, expect, it, vi } from 'vitest';
import { BuildingRenderer } from '@/game/renderer/BuildingRenderer';
import { GameEngine } from '@/game/engine/GameEngine';
import { TILE_SIZE } from '@/game/constants';
import { SOLAR_PANEL_BUILDING_TYPE_ID, STORAGE_BUILDING_TYPE_ID } from '@/game/data/buildingCatalog';
import { Direction, ResourceType, TileType } from '@/game/types';

vi.mock('@/game/renderer/TileSprite', () => ({
  getBuildingTexture: () => Texture.WHITE,
}));

type BuildingRendererTestApi = {
  activeSprites: Map<number, Sprite>;
  activeIndicators: Map<number, Graphics>;
  activePortMarkers: Map<number, Graphics>;
};

describe('BuildingRenderer status lights', () => {
  function setup() {
    const engine = new GameEngine(800, 600);
    engine.grid.fill(TileType.Ground);
    engine.grid.revealAll();
    engine.viewport.centerX = 8 * TILE_SIZE;
    engine.viewport.centerY = 5 * TILE_SIZE;
    engine.grid.setResource(4, 5, ResourceType.Regolith);
    const id = engine.placeBuilding('extractor_basic', { x: 4, y: 5 })!;
    const renderer = new BuildingRenderer({ stage: new Container() } as unknown as Application, engine);
    return { engine, id, renderer, api: renderer as unknown as BuildingRendererTestApi };
  }

  it('draws no light on a machine that is switched off', () => {
    const { engine, id, renderer, api } = setup();
    engine.getBuildingPowerState = () => 'neutral';
    renderer.render();
    expect(api.activeIndicators.has(id)).toBe(false);
    renderer.destroy();
  });

  it('puts the light on the footprint anchor and labels a machine with a tag', () => {
    const { engine, id, renderer, api } = setup();
    engine.getBuildingPowerState = () => 'unpowered';
    renderer.render();
    const light = api.activeIndicators.get(id)!;
    expect(light.x).toBeCloseTo((4 + 0.85) * TILE_SIZE);
    expect(light.y).toBeCloseTo((5 + 0.15) * TILE_SIZE);
    expect(renderer.getLabels()).toEqual([
      expect.objectContaining({ id, tag: 'Sans énergie', light: 'warn' }),
    ]);
    renderer.destroy();
  });

  it('shares one alpha per state: a powered producer breathes, an error stays solid', () => {
    const { engine, id, renderer, api } = setup();
    engine.getBuildingPowerState = () => 'powered';
    const now = vi.spyOn(performance, 'now').mockReturnValue(1200);
    renderer.render();
    expect(api.activeIndicators.get(id)!.alpha).toBeCloseTo(1);
    now.mockReturnValue(0);
    renderer.render();
    expect(api.activeIndicators.get(id)!.alpha).toBeCloseTo(0.45);
    expect(renderer.getLabels()).toEqual([]);
    now.mockRestore();
    renderer.destroy();
  });
});

describe('BuildingRenderer RTS sprite placement', () => {
  it.each(Object.values(Direction))('turns the two overhead machines around their footprint centres at rotation %i', (rotation) => {
    const engine = new GameEngine(800, 600);
    engine.grid.fill(TileType.Ground);
    engine.grid.revealAll();
    engine.viewport.centerX = 8 * TILE_SIZE;
    engine.viewport.centerY = 5 * TILE_SIZE;
    engine.grid.setResource(4, 5, ResourceType.Regolith);
    const extractor = engine.placeBuilding('extractor_basic', { x: 4, y: 5 }, rotation)!;
    const converter = engine.placeBuilding('converter_basic', { x: 8, y: 4 }, rotation)!;
    const renderer = new BuildingRenderer({ stage: new Container() } as unknown as Application, engine);
    renderer.render();

    const { activeSprites } = renderer as unknown as BuildingRendererTestApi;
    for (const [id, centreX, side] of [[extractor, 4.5, 1], [converter, 9.5, 3]]) {
      const sprite = activeSprites.get(id)!;
      expect([sprite.anchor.x, sprite.anchor.y]).toEqual([0.5, 0.5]);
      expect([sprite.x, sprite.y]).toEqual([centreX * TILE_SIZE, 5.5 * TILE_SIZE]);
      expect([sprite.width, sprite.height]).toEqual([side * TILE_SIZE, side * TILE_SIZE]);
      expect(sprite.angle).toBeCloseTo(rotation * 90);
    }
    renderer.destroy();
  });

  it('keeps the solar array inside its single tile', () => {
    const engine = new GameEngine(800, 600);
    engine.grid.fill(TileType.Ground);
    engine.grid.revealAll();
    engine.viewport.centerX = 5 * TILE_SIZE;
    engine.viewport.centerY = 6 * TILE_SIZE;
    const id = engine.placeBuilding(SOLAR_PANEL_BUILDING_TYPE_ID, { x: 4, y: 5 })!;
    const renderer = new BuildingRenderer({ stage: new Container() } as unknown as Application, engine);

    renderer.render();

    const sprite = (renderer as unknown as BuildingRendererTestApi).activeSprites.get(id)!;
    expect(sprite.anchor.x).toBe(0.5);
    expect(sprite.anchor.y).toBe(0.5);
    expect(sprite.x).toBeCloseTo((4 + 0.5) * TILE_SIZE);
    expect(sprite.y).toBeCloseTo(5.5 * TILE_SIZE);
    expect(sprite.height).toBe(TILE_SIZE);

    renderer.destroy();
  });

  it('sorts machines by their footprint baseline', () => {
    const engine = new GameEngine(800, 600);
    engine.grid.fill(TileType.Ground);
    engine.grid.revealAll();
    engine.viewport.centerX = 10 * TILE_SIZE;
    engine.viewport.centerY = 10 * TILE_SIZE;
    const nearId = engine.placeBuilding(STORAGE_BUILDING_TYPE_ID, { x: 8, y: 9 })!;
    const farId = engine.placeBuilding(SOLAR_PANEL_BUILDING_TYPE_ID, { x: 8, y: 3 })!;
    const renderer = new BuildingRenderer({ stage: new Container() } as unknown as Application, engine);

    renderer.render();

    const sprites = (renderer as unknown as BuildingRendererTestApi).activeSprites;
    expect(sprites.get(nearId)!.zIndex).toBeGreaterThan(sprites.get(farId)!.zIndex);

    renderer.destroy();
  });
});

describe('BuildingRenderer port lights', () => {
  function setup() {
    const engine = new GameEngine(800, 600);
    engine.grid.fill(TileType.Ground);
    engine.grid.revealAll();
    engine.viewport.centerX = 8 * TILE_SIZE;
    engine.viewport.centerY = 5 * TILE_SIZE;
    engine.grid.setResource(4, 5, ResourceType.Regolith);
    const extractor = engine.placeBuilding('extractor_basic', { x: 4, y: 5 })!;
    const storage = engine.placeBuilding(STORAGE_BUILDING_TYPE_ID, { x: 5, y: 4 })!;
    const renderer = new BuildingRenderer({ stage: new Container() } as unknown as Application, engine);
    return { engine, extractor, storage, renderer, api: renderer as unknown as BuildingRendererTestApi };
  }

  it('draws nothing for unconnected ports, then a light once a port is connected', () => {
    const { engine, extractor, storage, renderer, api } = setup();
    renderer.render();
    const marker = api.activePortMarkers.get(extractor)!;
    expect(marker.context.instructions.length).toBe(0);

    expect(engine.connect({ building: extractor, port: 'out_east' }, { building: storage, port: 'in_west' })).not.toBeNull();
    renderer.render();
    expect(api.activePortMarkers.get(extractor)!.context.instructions.length).toBeGreaterThan(0);
    expect(api.activePortMarkers.get(storage)!.context.instructions.length).toBeGreaterThan(0);
    renderer.destroy();
  });

  it('redraws the lights only when the connections or buildings change, not per frame', () => {
    const { engine, extractor, storage, renderer, api } = setup();
    renderer.render();
    const marker = api.activePortMarkers.get(extractor)!;
    const clear = vi.spyOn(marker, 'clear');

    renderer.render();
    renderer.render();
    expect(clear).not.toHaveBeenCalled();

    engine.connect({ building: extractor, port: 'out_east' }, { building: storage, port: 'in_west' });
    renderer.render();
    expect(clear).toHaveBeenCalledTimes(1);
    renderer.render();
    expect(clear).toHaveBeenCalledTimes(1);
    renderer.destroy();
  });

  it('bumps the buildings revision on placement, the only moment a rotation is set', () => {
    const { engine } = setup();
    const before = engine.buildings.revision;
    engine.placeBuilding(SOLAR_PANEL_BUILDING_TYPE_ID, { x: 12, y: 8 }, Direction.East);
    expect(engine.buildings.revision).toBeGreaterThan(before);
  });
});
