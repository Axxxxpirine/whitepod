import { Container, Graphics, type Application } from 'pixi.js';
import { describe, expect, it, vi } from 'vitest';
import { GameEngine } from '@/game/engine/GameEngine';
import { TILE_SIZE } from '@/game/constants';
import { TileType, ResourceType } from '@/game/types';
import {
  BRACKET_ARM,
  BRACKET_OFFSET,
  SelectionRenderer,
  getBracketCorners,
} from '@/game/renderer/world/SelectionRenderer';

function setup() {
  const engine = new GameEngine(800, 600);
  engine.grid.fill(TileType.Ground);
  engine.grid.revealAll();
  engine.grid.setResource(4, 5, ResourceType.Regolith);
  const id = engine.placeBuilding('extractor_basic', { x: 4, y: 5 })!;
  const stage = new Container();
  const state = { selectedBuildingId: null as number | null };
  const renderer = new SelectionRenderer({ stage } as unknown as Application, engine, () => state);
  const graphics = (stage.children[0] as Container).children[0] as Graphics;
  return { engine, id, state, renderer, graphics };
}

describe('getBracketCorners', () => {
  it('puts four corners 8 px outside the footprint, each arm 18 px long', () => {
    const corners = getBracketCorners({ x: 100, y: 200, w: 64, h: 32 }, BRACKET_ARM, BRACKET_OFFSET);
    expect(corners).toHaveLength(4);
    expect(corners[0]).toEqual([[110, 192], [92, 192], [92, 210]]);
    expect(corners[3]).toEqual([[154, 240], [172, 240], [172, 222]]);
  });
});

describe('SelectionRenderer', () => {
  it('draws nothing without a selection', () => {
    const { renderer, graphics } = setup();
    renderer.render();
    expect(graphics.visible).toBe(false);
  });

  it('draws brackets around the selected building and clears them on deselection', () => {
    const { renderer, graphics, state, id } = setup();
    state.selectedBuildingId = id;
    renderer.render();
    expect(graphics.visible).toBe(true);
    expect(graphics.width).toBeGreaterThan(TILE_SIZE);

    state.selectedBuildingId = null;
    renderer.render();
    expect(graphics.visible).toBe(false);
  });

  it('does not redraw while the selection and zoom stay the same', () => {
    const { engine, renderer, graphics, state, id } = setup();
    state.selectedBuildingId = id;
    renderer.render();
    const clear = vi.spyOn(graphics, 'clear');
    renderer.render();
    expect(clear).not.toHaveBeenCalled();
    engine.viewport.zoom = 2;
    renderer.render();
    expect(clear).toHaveBeenCalledTimes(1);
  });
});
