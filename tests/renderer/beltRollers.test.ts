import { describe, expect, it } from 'vitest';
import { Container, type Application, type Sprite, type Texture } from 'pixi.js';
import { GameEngine } from '@/game/engine/GameEngine';
import { BeltFlowAnimator } from '@/game/renderer/BeltFlowAnimator';
import { BeltRenderer, beltPieceLayout } from '@/game/renderer/BeltRenderer';
import { ROLLER_FRAMES, rollerFrame } from '@/game/renderer/world/beltRollers';
import type { WorldTextures } from '@/game/renderer/world/worldTextures';
import { MAP_CENTER, TILE_SIZE } from '@/game/constants';
import { Direction, ResourceType, TileType, type BuildingId } from '@/game/types';
import { PIXI } from '@/design/tokens';
import { fakeWorldTextures } from './fakeWorldTextures';

describe('rollerFrame', () => {
  it('steps one frame per period of the tier and loops over the frames', () => {
    expect(ROLLER_FRAMES).toBe(4);
    expect(rollerFrame(0, 'basic')).toBe(0);
    expect(rollerFrame(149, 'basic')).toBe(0);
    expect(rollerFrame(150, 'basic')).toBe(1);
    expect(rollerFrame(600, 'basic')).toBe(0);
    expect(rollerFrame(90, 'fast')).toBe(1);
    expect(rollerFrame(89, 'fast')).toBe(0);
  });
});

describe('beltPieceLayout', () => {
  // Sides of the canonical pieces once mirrored then turned, as Pixi applies them.
  const transform = (side: Direction, quarterTurns: number, mirrored: boolean): Direction => {
    const flipped = mirrored ? (6 - side) % 4 : side;
    return ((flipped + quarterTurns) % 4) as Direction;
  };
  const sides = [Direction.North, Direction.East, Direction.South, Direction.West];

  it('uses the straight piece, turned, when the flow crosses the tile', () => {
    for (const inSide of sides) {
      const outSide = ((inSide + 2) % 4) as Direction;
      const layout = beltPieceLayout(inSide, outSide);
      expect(layout.shape).toBe('straight');
      // The canonical straight piece runs West to East.
      expect(transform(Direction.West, layout.quarterTurns, layout.mirrored)).toBe(inSide);
      expect(transform(Direction.East, layout.quarterTurns, layout.mirrored)).toBe(outSide);
    }
  });

  it('uses the corner piece, turned and mirrored, for all eight turns', () => {
    for (const inSide of sides) {
      for (const outSide of [((inSide + 1) % 4) as Direction, ((inSide + 3) % 4) as Direction]) {
        const layout = beltPieceLayout(inSide, outSide);
        expect(layout.shape).toBe('corner');
        // The canonical corner enters from the West and leaves to the South.
        expect(transform(Direction.West, layout.quarterTurns, layout.mirrored)).toBe(inSide);
        expect(transform(Direction.South, layout.quarterTurns, layout.mirrored)).toBe(outSide);
      }
    }
  });
});

const app = () => ({ stage: new Container() }) as unknown as Application;

interface VisibleBeltInternals {
  body: Sprite;
  caps: readonly Sprite[];
}

const visibleBelts = (renderer: BeltRenderer) =>
  (renderer as unknown as { visibleBelts: Map<BuildingId, VisibleBeltInternals> }).visibleBelts;

/** A fed line (powered extractor to storage) and an empty one (unpowered extractor), side by side. */
function twoLines() {
  const engine = new GameEngine(800, 600);
  engine.grid.fill(TileType.Ground);
  engine.grid.revealAll();
  engine.setSimulationTime(0.5);
  const { x, y } = MAP_CENTER;
  engine.viewport.centerX = (x + 3) * TILE_SIZE;
  engine.viewport.centerY = (y + 2) * TILE_SIZE;

  engine.placeResource(x, y, ResourceType.Regolith);
  const fedExtractor = engine.placeBuilding('extractor_basic', { x, y })!;
  const fedStorage = engine.placeBuilding('storage_basic', { x: x + 5, y: y - 1 })!;
  const solar = engine.placeBuilding('solar_panel', { x, y: y + 3 })!;
  engine.connectBuildings(solar, fedExtractor);
  const fed = engine.placeBelt({ building: fedExtractor, port: 'out_east' }, { building: fedStorage, port: 'in_west' });
  if (!fed.ok) throw new Error(fed.reason);

  engine.placeResource(x, y + 6, ResourceType.Regolith);
  const idleExtractor = engine.placeBuilding('extractor_basic', { x, y: y + 6 })!;
  const idleStorage = engine.placeBuilding('storage_basic', { x: x + 5, y: y + 5 })!;
  const idle = engine.placeBelt({ building: idleExtractor, port: 'out_east' }, { building: idleStorage, port: 'in_west' });
  if (!idle.ok) throw new Error(idle.reason);

  return { engine, fedBelts: fed.segmentIds, idleBelts: idle.segmentIds };
}

describe('BeltRenderer rolling frames', () => {
  function setup() {
    const lines = twoLines();
    const animator = new BeltFlowAnimator(app(), lines.engine, { textures: fakeWorldTextures() });
    animator.update(16);
    let now = 0;
    const textures = fakeWorldTextures();
    const renderer = new BeltRenderer(app(), lines.engine, {
      textures,
      movingBeltIds: () => animator.getMovingBeltIds(),
      now: () => now,
    });
    const advanceTo = (ms: number) => {
      now = ms;
      renderer.render();
    };
    return { ...lines, animator, renderer, textures, advanceTo };
  }

  const frameOf = (textures: WorldTextures, sprite: Sprite): number => {
    for (const shape of [textures.beltStraight, textures.beltCorner]) {
      for (const frames of Object.values(shape) as Texture[][]) {
        const index = frames.indexOf(sprite.texture);
        if (index >= 0) return index;
      }
    }
    throw new Error('body sprite does not show a belt piece');
  };

  it('rolls the belts of a fed line and keeps the empty line on frame 0', () => {
    const { renderer, textures, fedBelts, idleBelts, advanceTo, animator } = setup();
    advanceTo(0);
    const belts = visibleBelts(renderer);
    for (const id of [...fedBelts, ...idleBelts]) {
      expect(belts.get(id), `belt ${id} is on screen`).toBeDefined();
      expect(frameOf(textures, belts.get(id)!.body)).toBe(0);
    }

    advanceTo(150);
    for (const id of fedBelts) expect(frameOf(textures, belts.get(id)!.body)).toBe(1);
    for (const id of idleBelts) expect(frameOf(textures, belts.get(id)!.body)).toBe(0);

    advanceTo(2 * 150 + 10);
    for (const id of fedBelts) expect(frameOf(textures, belts.get(id)!.body)).toBe(2);
    for (const id of idleBelts) expect(frameOf(textures, belts.get(id)!.body)).toBe(0);

    renderer.destroy();
    animator.destroy();
  });

  it('puts a belt back on frame 0 when its line stops carrying items', () => {
    const { engine, renderer, textures, fedBelts, advanceTo, animator } = setup();
    advanceTo(150);
    const belts = visibleBelts(renderer);
    expect(frameOf(textures, belts.get(fedBelts[0]!)!.body)).toBe(1);

    const solar = [...engine.getBuildings().values()].find((b) => b.typeId === 'solar_panel')!;
    engine.removeBuilding(solar.id);
    animator.update(16);
    advanceTo(300);
    for (const id of fedBelts) expect(frameOf(textures, belts.get(id)!.body)).toBe(0);

    renderer.destroy();
    animator.destroy();
  });

  it('caps the two ends of a run and tints a saturated run amber', () => {
    const { renderer, fedBelts, advanceTo, animator } = setup();
    advanceTo(0);
    const belts = visibleBelts(renderer);
    const capCounts = fedBelts.map((id) => belts.get(id)!.caps.length);
    expect(capCounts[0]).toBe(1);
    expect(capCounts[capCounts.length - 1]).toBe(1);
    expect(capCounts.slice(1, -1).every((count) => count === 0)).toBe(true);
    for (const id of fedBelts) expect(belts.get(id)!.body.tint).toBe(0xffffff);

    renderer.destroy();
    animator.destroy();
  });

  it('only keeps sprites for the belts in view', () => {
    const { engine, renderer, fedBelts, advanceTo, animator } = setup();
    advanceTo(0);
    expect(visibleBelts(renderer).size).toBeGreaterThan(0);

    engine.viewport.pan(-40 * TILE_SIZE, 0);
    advanceTo(16);
    expect(visibleBelts(renderer).size).toBe(0);

    engine.viewport.pan(40 * TILE_SIZE, 0);
    advanceTo(32);
    for (const id of fedBelts) expect(visibleBelts(renderer).has(id)).toBe(true);

    renderer.destroy();
    animator.destroy();
  });
});

describe('BeltRenderer saturation tint', () => {
  it('tints saturated segments amber', () => {
    const { engine, fedBelts } = twoLines();
    const saturated = new Set(fedBelts.slice(0, 2));
    engine.getSaturatedBeltSegments = () => [...saturated];
    const renderer = new BeltRenderer(app(), engine, {
      textures: fakeWorldTextures(),
      movingBeltIds: () => new Set(),
      now: () => 0,
    });
    renderer.render();
    for (const id of fedBelts) {
      expect(visibleBelts(renderer).get(id)!.body.tint).toBe(saturated.has(id) ? PIXI.amber : 0xffffff);
    }
    renderer.destroy();
  });
});
