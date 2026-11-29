import { Container, Sprite, Texture, type Application } from 'pixi.js';
import { describe, expect, it, vi } from 'vitest';
import { PIXI } from '@/design/tokens';
import { TILE_SIZE } from '@/game/constants';
import { EXTRACTOR_BUILDING_TYPE_ID, STORAGE_BUILDING_TYPE_ID } from '@/game/data/buildingCatalog';
import { GameEngine } from '@/game/engine/GameEngine';
import { PlacementPreviewRenderer } from '@/game/renderer/PlacementPreviewRenderer';
import { Direction, ResourceType, TileType, type SelectedTool } from '@/game/types';

const textures = { [EXTRACTOR_BUILDING_TYPE_ID]: new Texture(), [STORAGE_BUILDING_TYPE_ID]: new Texture() } as Record<string, Texture>;
vi.mock('@/game/renderer/TileSprite', () => ({ getBuildingTexture: (id: string) => textures[id] ?? null }));

function setup() {
  const engine = new GameEngine(800, 600);
  engine.grid.fill(TileType.Ground);
  engine.grid.revealAll();
  engine.grid.setResource(4, 5, ResourceType.Regolith);
  const stage = new Container();
  const state = {
    selectedTool: { kind: 'select' } as SelectedTool,
    hoverTile: { x: 4, y: 5 } as { x: number; y: number } | null,
    beltPreview: null,
    currentBuildingRotation: Direction.North as Direction,
  };
  const renderer = new PlacementPreviewRenderer({ stage } as unknown as Application, engine, () => state);
  const ghost = (stage.children[0] as Container).children.find((c) => c instanceof Sprite) as Sprite;
  return { engine, state, renderer, ghost };
}

describe('PlacementPreviewRenderer ghost', () => {
  it('hides the ghost without a building tool', () => {
    const { renderer, ghost } = setup();
    renderer.render();
    expect(ghost.visible).toBe(false);
  });

  it('shows a translucent, rotated sprite of the building, phosphor when valid', () => {
    const { renderer, state, ghost } = setup();
    state.selectedTool = { kind: 'building', buildingType: EXTRACTOR_BUILDING_TYPE_ID };
    state.currentBuildingRotation = Direction.East;
    renderer.render();
    expect(ghost.visible).toBe(true);
    expect(ghost.texture).toBe(textures[EXTRACTOR_BUILDING_TYPE_ID]);
    expect(ghost.angle).toBeCloseTo(90);
    expect(ghost.alpha).toBeCloseTo(0.45);
    expect(ghost.tint).toBe(PIXI.phosphor);
    expect([ghost.x, ghost.y]).toEqual([4.5 * TILE_SIZE, 5.5 * TILE_SIZE]);
  });

  it('turns red when the placement is invalid and swaps the texture on the same sprite', () => {
    const { renderer, state, ghost } = setup();
    state.selectedTool = { kind: 'building', buildingType: EXTRACTOR_BUILDING_TYPE_ID };
    state.hoverTile = { x: 9, y: 9 };
    renderer.render();
    expect(ghost.tint).toBe(PIXI.red);

    state.selectedTool = { kind: 'building', buildingType: STORAGE_BUILDING_TYPE_ID };
    renderer.render();
    expect(ghost.texture).toBe(textures[STORAGE_BUILDING_TYPE_ID]);
    expect(ghost.width).toBe(3 * TILE_SIZE);

    state.selectedTool = { kind: 'select' };
    renderer.render();
    expect(ghost.visible).toBe(false);
  });
});
