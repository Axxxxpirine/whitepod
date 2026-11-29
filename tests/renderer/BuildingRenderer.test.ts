import { Container, Graphics, Sprite, Texture, type Application } from 'pixi.js';
import { describe, expect, it, vi } from 'vitest';
import { BuildingRenderer } from '@/game/renderer/BuildingRenderer';
import { GameEngine } from '@/game/engine/GameEngine';
import { TILE_SIZE } from '@/game/constants';
import { SOLAR_PANEL_BUILDING_TYPE_ID, STORAGE_BUILDING_TYPE_ID } from '@/game/data/buildingCatalog';
import { Direction, ResourceType, TileType } from '@/game/types';
import { PIXI_WORLD } from '@/design/tokens';
import { fakeWorldTextures } from './fakeWorldTextures';

vi.mock('@/game/renderer/TileSprite', () => ({
  getBuildingTexture: () => Texture.WHITE,
}));

type BuildingRendererTestApi = {
  activeSprites: Map<number, Sprite>;
  activeShadows: Map<number, Sprite>;
  activeIndicators: Map<number, Graphics>;
  activePortMarkers: Map<number, Graphics>;
};

function createRenderer(engine: GameEngine, stage = new Container(), textures = fakeWorldTextures()) {
  return new BuildingRenderer({ stage } as unknown as Application, engine, { textures });
}

describe('BuildingRenderer status lights', () => {
  function setup() {
    const engine = new GameEngine(800, 600);
    engine.grid.fill(TileType.Ground);
    engine.grid.revealAll();
    engine.viewport.centerX = 8 * TILE_SIZE;
    engine.viewport.centerY = 5 * TILE_SIZE;
    engine.grid.setResource(4, 5, ResourceType.Regolith);
    const id = engine.placeBuilding('extractor_basic', { x: 4, y: 5 })!;
    const renderer = createRenderer(engine);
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
    const renderer = createRenderer(engine);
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
    const renderer = createRenderer(engine);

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
    const renderer = createRenderer(engine);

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
    const renderer = createRenderer(engine);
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

describe('BuildingRenderer shadows', () => {
  function setup() {
    const engine = new GameEngine(800, 600);
    engine.grid.fill(TileType.Ground);
    engine.grid.revealAll();
    engine.viewport.centerX = 8 * TILE_SIZE;
    engine.viewport.centerY = 5 * TILE_SIZE;
    const storage = engine.placeBuilding(STORAGE_BUILDING_TYPE_ID, { x: 5, y: 4 }, Direction.East)!;
    const solar = engine.placeBuilding(SOLAR_PANEL_BUILDING_TYPE_ID, { x: 9, y: 4 })!;
    const stage = new Container();
    const textures = fakeWorldTextures();
    const renderer = createRenderer(engine, stage, textures);
    return { engine, storage, solar, stage, textures, renderer, api: renderer as unknown as BuildingRendererTestApi };
  }

  it("lays each building's soft silhouette under the sprites, shifted and faded by the shared light", () => {
    const { storage, solar, stage, textures, renderer, api } = setup();
    renderer.render();

    for (const [id, typeId] of [[storage, STORAGE_BUILDING_TYPE_ID], [solar, SOLAR_PANEL_BUILDING_TYPE_ID]] as const) {
      const sprite = api.activeSprites.get(id)!;
      const shadow = api.activeShadows.get(id)!;
      expect(shadow.texture).toBe(textures.buildingShadow.get(typeId));
      expect([shadow.anchor.x, shadow.anchor.y]).toEqual([0.5, 0.5]);
      expect([shadow.x, shadow.y]).toEqual([sprite.x, sprite.y]);
      expect(shadow.angle).toBe(sprite.angle);
      expect(shadow.visible).toBe(true);
    }

    const layer = api.activeShadows.get(storage)!.parent!;
    expect([layer.x, layer.y, layer.alpha]).toEqual([PIXI_WORLD.shadow.dx, PIXI_WORLD.shadow.dy, PIXI_WORLD.shadow.alpha]);
    // The shadows' camera layer comes before (under) the buildings' one.
    expect(stage.children.indexOf(layer.parent!)).toBeLessThan(stage.children.indexOf(api.activeSprites.get(storage)!.parent!));
    renderer.destroy();
  });

  it('keeps one shadow per building across frames and recycles it with the sprite when culled', () => {
    const { engine, storage, renderer, api } = setup();
    renderer.render();
    const shadow = api.activeShadows.get(storage)!;
    const layer = shadow.parent!;
    const created = layer.children.length;
    expect(created).toBe(2);

    renderer.render();
    renderer.render();
    expect(api.activeShadows.get(storage)).toBe(shadow);
    expect(layer.children.length).toBe(created);

    engine.viewport.centerX = 200 * TILE_SIZE;
    engine.viewport.centerY = 200 * TILE_SIZE;
    renderer.render();
    expect(api.activeSprites.size).toBe(0);
    expect(api.activeShadows.size).toBe(0);

    engine.viewport.centerX = 8 * TILE_SIZE;
    engine.viewport.centerY = 5 * TILE_SIZE;
    renderer.render();
    // Back from the pool, not created again.
    expect([...api.activeShadows.values()]).toContain(shadow);
    expect(layer.children.length).toBe(created);
    renderer.destroy();
  });

  it('costs one shadow sprite per building in view, left untouched on a still frame', () => {
    const engine = new GameEngine(800, 600);
    engine.grid.fill(TileType.Ground);
    engine.grid.revealAll();
    engine.viewport.centerX = 8 * TILE_SIZE;
    engine.viewport.centerY = 5 * TILE_SIZE;
    for (let y = 1; y < 9; y++) {
      for (let x = 1; x < 15; x += 2) engine.placeBuilding(SOLAR_PANEL_BUILDING_TYPE_ID, { x, y });
    }
    const renderer = createRenderer(engine);
    const api = renderer as unknown as BuildingRendererTestApi;
    renderer.render();

    const shadows = [...api.activeShadows.values()];
    expect(shadows).toHaveLength(api.activeSprites.size);
    expect(shadows.length).toBeGreaterThan(40);
    expect(shadows[0]!.parent!.children).toHaveLength(shadows.length);

    // A still frame changes no shadow: Pixi has nothing to update or re-upload for them.
    type Ticked = { _didContainerChangeTick: number };
    const ticks = shadows.map((shadow) => (shadow as unknown as Ticked)._didContainerChangeTick);
    renderer.render();
    renderer.render();
    expect(shadows.map((shadow) => (shadow as unknown as Ticked)._didContainerChangeTick)).toEqual(ticks);
    expect(shadows[0]!.parent!.children).toHaveLength(shadows.length);
    renderer.destroy();
  });
});

