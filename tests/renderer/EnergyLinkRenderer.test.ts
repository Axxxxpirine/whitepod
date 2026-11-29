import { describe, expect, it, vi, afterEach } from 'vitest';
import { Container, type Application, type Graphics } from 'pixi.js';
import { GameEngine } from '@/game/engine/GameEngine';
import {
  EnergyLinkRenderer,
  classifyEnergyFlowPhase,
  collectEnergyLinkSegments,
  getEnergyLinkStyle,
  interpolateEnergyLinkStyle,
  type EnergyLinkMode,
  type EnergyLinkSegment,
  type EnergyLinkStyle,
} from '@/game/renderer/EnergyLinkRenderer';
import {
  CABLE_PARALLEL_SPACING,
  cableEndpoints,
  offsetParallelCables,
  plugCentres,
} from '@/game/renderer/world/cableGeometry';
import { Direction, ResourceType, TileType, type Building } from '@/game/types';
import { PIXI, PIXI_WORLD } from '@/design/tokens';
import { TILE_SIZE } from '@/game/constants';
import { fakeWorldTextures } from './fakeWorldTextures';

type RendererTestApi = {
  linkSegments: EnergyLinkSegment[];
  flowComponents: Array<{
    directedDischargingToConsumers: Array<{ fromId: number; toId: number }>;
  }>;
  flowDotCountLastFrame: number;
  flowDotCountToConsumersLastFrame: number;
  flowDotCountToBatteriesLastFrame: number;
  worldDirty: boolean;
  currentMode: EnergyLinkMode;
  fromStyle: EnergyLinkStyle;
  toStyle: EnergyLinkStyle;
  transitionStartedAt: number | null;
  getCurrentStyle(now: number): EnergyLinkStyle;
};

function makeEngine() {
  const engine = new GameEngine(800, 600);
  engine.grid.fill(TileType.Ground);
  engine.grid.revealAll();
  return engine;
}

function createRenderer(engine: GameEngine, getMode: () => EnergyLinkMode) {
  return new EnergyLinkRenderer(
    { stage: new Container() } as unknown as Application,
    engine,
    () => ({
      mode: getMode(),
      pendingSourceId: null,
      mouseWorldPos: null,
    }),
    { textures: fakeWorldTextures() },
  );
}

function focusViewportOnEnergyLinks(engine: GameEngine): void {
  engine.viewport.centerX = 4 * TILE_SIZE;
  engine.viewport.centerY = 3 * TILE_SIZE;
}

function sortedPairs(segments: readonly EnergyLinkSegment[]): string[] {
  return segments
    .map((segment) => [segment.fromId, segment.toId].sort((a, b) => a - b).join(':'))
    .sort();
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('EnergyLinkRenderer helpers', () => {
  it('keeps a cable at rest quiet: a thin sheath highlight, fainter than in link mode', () => {
    const rest = getEnergyLinkStyle('normal');
    const linking = getEnergyLinkStyle('energy_link');

    // The sheath's 1 px highlight catches the world light; it only lights up in the link tool.
    expect(rest.color).toBe(PIXI_WORLD.cableHighlight);
    expect(rest.width).toBe(1);
    expect(rest.alpha).toBeGreaterThanOrEqual(0.3);
    expect(rest.alpha).toBeLessThan(linking.alpha);
  });

  it('lights the cables up in phosphor in energy-link mode', () => {
    expect(getEnergyLinkStyle('energy_link')).toEqual({
      color: PIXI.phosphorDim,
      width: 2,
      alpha: 0.95,
    });
  });

  it('interpolates energy-link styles monotonically', () => {
    const from = getEnergyLinkStyle('normal');
    const to = getEnergyLinkStyle('energy_link');

    expect(interpolateEnergyLinkStyle(from, to, 0)).toEqual(from);
    expect(interpolateEnergyLinkStyle(from, to, 1)).toEqual(to);

    const mid = interpolateEnergyLinkStyle(from, to, 0.5);
    expect(mid.width).toBeGreaterThan(from.width);
    expect(mid.width).toBeLessThan(to.width);
    expect(mid.alpha).toBeGreaterThan(from.alpha);
    expect(mid.alpha).toBeLessThan(to.alpha);

    expect(mid.color).not.toBe(from.color);
    expect(mid.color).not.toBe(to.color);
  });

  it('classifies network flow phases using energy stats', () => {
    expect(classifyEnergyFlowPhase(null)).toBe('inactive');
    expect(classifyEnergyFlowPhase({ isPowered: false, production: 10, demandedConsumption: 4 })).toBe('inactive');
    expect(classifyEnergyFlowPhase({ isPowered: true, production: 0, demandedConsumption: 0 })).toBe('inactive');
    expect(classifyEnergyFlowPhase({ isPowered: true, production: 4, demandedConsumption: 4 })).toBe('serving');
    expect(classifyEnergyFlowPhase({ isPowered: true, production: 2, demandedConsumption: 4 })).toBe('discharging');
    expect(classifyEnergyFlowPhase({ isPowered: true, production: 8, demandedConsumption: 4 })).toBe('surplus');
  });
});

describe('collectEnergyLinkSegments', () => {
  it('deduplicates bidirectional energy links and includes multiple networks', () => {
    const engine = makeEngine();
    const solarA = engine.placeBuilding('solar_panel', { x: 1, y: 1 })!;
    const batteryA = engine.placeBuilding('battery_basic', { x: 4, y: 1 })!;
    const solarB = engine.placeBuilding('solar_panel', { x: 10, y: 1 })!;
    const batteryB = engine.placeBuilding('battery_basic', { x: 13, y: 1 })!;

    expect(engine.connectBuildings(solarA, batteryA)).toBe(true);
    expect(engine.connectBuildings(solarB, batteryB)).toBe(true);

    const segments = collectEnergyLinkSegments(engine);

    expect(segments).toHaveLength(2);
    expect(sortedPairs(segments)).toEqual([`${solarA}:${batteryA}`, `${solarB}:${batteryB}`]);
  });
});

describe('EnergyLinkRenderer', () => {
  it('renders no animated dots in normal mode', () => {
    const engine = makeEngine();
    const solarId = engine.placeBuilding('solar_panel', { x: 1, y: 1 })!;
    const batteryId = engine.placeBuilding('battery_basic', { x: 4, y: 1 })!;
    expect(engine.connectBuildings(solarId, batteryId)).toBe(true);

    const renderer = createRenderer(engine, () => 'normal');
    const api = renderer as unknown as RendererTestApi;
    focusViewportOnEnergyLinks(engine);
    vi.spyOn(performance, 'now').mockReturnValue(100);

    renderer.render();
    expect(api.flowDotCountLastFrame).toBe(0);

    renderer.destroy();
  });

  it('renders no animated dots when network is inactive at night', () => {
    const engine = makeEngine();
    engine.setSimulationTime(0); // night
    engine.placeResource(2, 1, ResourceType.Regolith);
    const solarId = engine.placeBuilding('solar_panel', { x: 1, y: 1 })!;
    const extractorId = engine.placeBuilding('extractor_basic', { x: 2, y: 1 })!;
    expect(engine.connectBuildings(solarId, extractorId)).toBe(true);

    const renderer = createRenderer(engine, () => 'energy_link');
    const api = renderer as unknown as RendererTestApi;
    focusViewportOnEnergyLinks(engine);
    vi.spyOn(performance, 'now').mockReturnValue(100);

    renderer.render();
    expect(api.flowDotCountLastFrame).toBe(0);

    renderer.destroy();
  });

  it('renders animated dots toward consumers when network is serving', () => {
    const engine = makeEngine();
    engine.setSimulationTime(0.5); // day
    engine.placeResource(2, 1, ResourceType.Regolith);
    const solarId = engine.placeBuilding('solar_panel', { x: 1, y: 1 })!;
    const extractorId = engine.placeBuilding('extractor_basic', { x: 2, y: 1 })!;
    expect(engine.connectBuildings(solarId, extractorId)).toBe(true);

    const renderer = createRenderer(engine, () => 'energy_link');
    const api = renderer as unknown as RendererTestApi;
    focusViewportOnEnergyLinks(engine);
    vi.spyOn(performance, 'now').mockReturnValue(100);

    renderer.render();
    expect(api.flowDotCountLastFrame).toBeGreaterThan(0);

    renderer.destroy();
  });

  it('renders discharging flow dots at night when battery powers consumers', () => {
    const engine = makeEngine();
    engine.placeResource(2, 1, ResourceType.Regolith);
    const solarId = engine.placeBuilding('solar_panel', { x: 1, y: 1 })!;
    const batteryId = engine.placeBuilding('battery_basic', { x: 3, y: 1 })!;
    const extractorId = engine.placeBuilding('extractor_basic', { x: 2, y: 1 })!;
    expect(engine.connectBuildings(solarId, batteryId)).toBe(true);
    expect(engine.connectBuildings(batteryId, extractorId)).toBe(true);

    engine.setSimulationTime(0.5); // day charge window
    engine.update(20);
    engine.setSimulationTime(0); // night
    engine.update(0.5);

    const renderer = createRenderer(engine, () => 'energy_link');
    const api = renderer as unknown as RendererTestApi;
    focusViewportOnEnergyLinks(engine);
    vi.spyOn(performance, 'now').mockReturnValue(100);

    renderer.render();
    expect(api.flowDotCountLastFrame).toBeGreaterThan(0);

    renderer.destroy();
  });

  it('never orients discharging consumer flow into batteries', () => {
    const engine = makeEngine();
    engine.placeResource(3, 1, ResourceType.Regolith);
    engine.placeResource(5, 2, ResourceType.Regolith);
    const solarId = engine.placeBuilding('solar_panel', { x: 1, y: 1 })!;
    const batteryId = engine.placeBuilding('battery_basic', { x: 3, y: 2 })!;
    const extractorA = engine.placeBuilding('extractor_basic', { x: 3, y: 1 })!;
    const extractorB = engine.placeBuilding('extractor_basic', { x: 5, y: 2 })!;
    expect(engine.connectBuildings(solarId, batteryId)).toBe(true);
    expect(engine.connectBuildings(batteryId, extractorA)).toBe(true);
    expect(engine.connectBuildings(batteryId, extractorB)).toBe(true);

    engine.setSimulationTime(0.5);
    engine.update(20);
    engine.setSimulationTime(0);
    engine.update(0.5);

    const renderer = createRenderer(engine, () => 'energy_link');
    const api = renderer as unknown as RendererTestApi;
    focusViewportOnEnergyLinks(engine);
    vi.spyOn(performance, 'now').mockReturnValue(100);

    renderer.render();
    const batteryTargets = new Set([batteryId]);
    for (const component of api.flowComponents) {
      for (const segment of component.directedDischargingToConsumers) {
        expect(batteryTargets.has(segment.toId)).toBe(false);
      }
    }

    renderer.destroy();
  });

  it('renders surplus dots toward both consumers and batteries without reversing consumer branches', () => {
    const engine = makeEngine();
    engine.placeResource(2, 1, ResourceType.Regolith);
    const solarA = engine.placeBuilding('solar_panel', { x: 1, y: 1 })!;
    const solarB = engine.placeBuilding('solar_panel', { x: 1, y: 3 })!;
    const batteryId = engine.placeBuilding('battery_basic', { x: 4, y: 2 })!;
    const extractorId = engine.placeBuilding('extractor_basic', { x: 2, y: 1 })!;
    expect(engine.connectBuildings(solarA, batteryId)).toBe(true);
    expect(engine.connectBuildings(solarB, batteryId)).toBe(true);
    expect(engine.connectBuildings(batteryId, extractorId)).toBe(true);

    engine.setSimulationTime(0.5);
    const renderer = createRenderer(engine, () => 'energy_link');
    const api = renderer as unknown as RendererTestApi;
    focusViewportOnEnergyLinks(engine);
    const now = vi.spyOn(performance, 'now');
    now.mockReturnValue(100);

    renderer.render();
    const firstCount = api.flowDotCountLastFrame;
    expect(firstCount).toBeGreaterThan(0);
    expect(api.flowDotCountToBatteriesLastFrame).toBeGreaterThan(0);
    expect(api.flowDotCountToConsumersLastFrame).toBeGreaterThan(0);

    // Different time step should still render without orientation flicker or pass loss.
    now.mockReturnValue(200);
    renderer.render();
    expect(api.flowDotCountLastFrame).toBeGreaterThan(0);
    expect(api.flowDotCountToBatteriesLastFrame).toBeGreaterThan(0);
    expect(api.flowDotCountToConsumersLastFrame).toBeGreaterThan(0);

    renderer.destroy();
  });

  it('rebuilds its cached segments when links are added or removed', () => {
    const engine = makeEngine();
    const renderer = createRenderer(engine, () => 'normal');
    const api = renderer as unknown as RendererTestApi;
    const solarId = engine.placeBuilding('solar_panel', { x: 1, y: 1 })!;
    const batteryId = engine.placeBuilding('battery_basic', { x: 4, y: 1 })!;

    vi.spyOn(performance, 'now').mockReturnValue(0);

    renderer.render();
    expect(api.worldDirty).toBe(false);
    expect(api.linkSegments).toHaveLength(0);

    expect(engine.connectBuildings(solarId, batteryId)).toBe(true);
    expect(api.worldDirty).toBe(true);

    renderer.render();
    expect(api.worldDirty).toBe(false);
    expect(sortedPairs(api.linkSegments)).toEqual([`${solarId}:${batteryId}`]);

    expect(engine.disconnectBuildings(solarId, batteryId)).toBe(true);
    expect(api.worldDirty).toBe(true);

    renderer.render();
    expect(api.linkSegments).toHaveLength(0);

    renderer.destroy();
  });

  it('drops cached segments after a linked building is removed', () => {
    const engine = makeEngine();
    const renderer = createRenderer(engine, () => 'normal');
    const api = renderer as unknown as RendererTestApi;
    const solarId = engine.placeBuilding('solar_panel', { x: 1, y: 1 })!;
    const batteryId = engine.placeBuilding('battery_basic', { x: 4, y: 1 })!;

    expect(engine.connectBuildings(solarId, batteryId)).toBe(true);

    vi.spyOn(performance, 'now').mockReturnValue(0);

    renderer.render();
    expect(api.linkSegments).toHaveLength(1);

    expect(engine.removeBuilding(batteryId)).toBe(true);
    expect(api.worldDirty).toBe(true);

    renderer.render();
    expect(api.linkSegments).toHaveLength(0);

    renderer.destroy();
  });

  it('animates transitions in both directions when the view mode changes', () => {
    const engine = makeEngine();
    const solarId = engine.placeBuilding('solar_panel', { x: 1, y: 1 })!;
    const batteryId = engine.placeBuilding('battery_basic', { x: 4, y: 1 })!;
    expect(engine.connectBuildings(solarId, batteryId)).toBe(true);

    let mode: EnergyLinkMode = 'normal';
    const renderer = createRenderer(engine, () => mode);
    const api = renderer as unknown as RendererTestApi;
    const now = vi.spyOn(performance, 'now');

    now.mockReturnValue(100);
    renderer.render();
    expect(api.currentMode).toBe('normal');
    expect(api.transitionStartedAt).toBeNull();

    mode = 'energy_link';
    now.mockReturnValue(150);
    renderer.render();

    expect(api.currentMode).toBe('energy_link');
    expect(api.transitionStartedAt).toBe(150);
    expect(api.fromStyle).toEqual(getEnergyLinkStyle('normal'));
    expect(api.toStyle).toEqual(getEnergyLinkStyle('energy_link'));

    const midwayForward = api.getCurrentStyle(250);
    expect(midwayForward.width).toBeGreaterThan(1);
    expect(midwayForward.width).toBeLessThan(2);
    expect(midwayForward.alpha).toBeGreaterThan(0.4);
    expect(midwayForward.alpha).toBeLessThan(0.95);

    mode = 'normal';
    now.mockReturnValue(260);
    renderer.render();

    expect(api.currentMode).toBe('normal');
    expect(api.transitionStartedAt).toBe(260);
    expect(api.fromStyle.width).toBeGreaterThan(1);
    expect(api.fromStyle.width).toBeLessThan(2);
    expect(api.toStyle).toEqual(getEnergyLinkStyle('normal'));

    const completedReverse = api.getCurrentStyle(500);
    expect(completedReverse).toEqual(getEnergyLinkStyle('normal'));
    expect(api.transitionStartedAt).toBeNull();

    renderer.destroy();
  });
});

function building(id: number, x: number, y: number, typeId = 'placeholder_3x3'): Building {
  return { id, typeId, origin: { x, y }, rotation: Direction.North };
}

function segment(fromId: number, toId: number, from: [number, number], to: [number, number]): EnergyLinkSegment {
  return { fromId, toId, fromPoint: { x: from[0], y: from[1] }, toPoint: { x: to[0], y: to[1] } };
}

/** Distance from `point` to the line through `segment`, signed by side. */
function signedDistance(point: { x: number; y: number }, line: EnergyLinkSegment): number {
  const dx = line.toPoint.x - line.fromPoint.x;
  const dy = line.toPoint.y - line.fromPoint.y;
  return (dx * (point.y - line.fromPoint.y) - dy * (point.x - line.fromPoint.x)) / Math.hypot(dx, dy);
}

describe('cableEndpoints', () => {
  it('clips a cable between two 3x3 buildings side by side to their facing edges', () => {
    const left = building(1, 0, 0);
    const right = building(2, 5, 0);

    const { a, b } = cableEndpoints(left, right);

    // Left footprint spans x 0..3 tiles, right one 5..8: the cable runs between x 3 and x 5, at mid height.
    expect(a).toEqual({ x: 3 * TILE_SIZE, y: 1.5 * TILE_SIZE });
    expect(b).toEqual({ x: 5 * TILE_SIZE, y: 1.5 * TILE_SIZE });
  });

  it('leaves a diagonal footprint on its edge, along the line between centres', () => {
    const top = building(1, 0, 0);
    const below = building(2, 1, 6);

    const { a, b } = cableEndpoints(top, below);

    // The centre line (1.5, 1.5) -> (2.5, 7.5) leaves the top footprint through its bottom edge.
    expect(a.y).toBeCloseTo(3 * TILE_SIZE);
    expect(a.x).toBeCloseTo((1.5 + 1.5 / 6) * TILE_SIZE);
    expect(b.y).toBeCloseTo(6 * TILE_SIZE);
    expect(b.x).toBeCloseTo((2.5 - 1.5 / 6) * TILE_SIZE);
  });

  it('collapses the cable onto the shared edge of touching footprints', () => {
    const { a, b } = cableEndpoints(building(1, 0, 0), building(2, 3, 0));
    expect(a).toEqual(b);
    expect(a.x).toBe(3 * TILE_SIZE);
  });
});

describe('plugCentres', () => {
  it('sets each plug just outside its footprint, along the cable', () => {
    const { a, b } = plugCentres(segment(1, 2, [96, 48], [160, 48]), 6);
    expect(a).toEqual({ x: 102, y: 48 });
    expect(b).toEqual({ x: 154, y: 48 });
  });

  it('meets in the middle of a cable shorter than two plugs', () => {
    const { a, b } = plugCentres(segment(1, 2, [96, 48], [104, 48]), 6);
    expect(a).toEqual({ x: 100, y: 48 });
    expect(b).toEqual({ x: 100, y: 48 });
  });
});

describe('offsetParallelCables', () => {
  it('separates two links between the same pair of footprints', () => {
    const cables = offsetParallelCables([
      segment(1, 2, [96, 48], [160, 48]),
      segment(2, 1, [160, 48], [96, 48]),
    ]);

    expect(cables).toHaveLength(2);
    expect(cables[0]!.fromId).toBe(1);
    expect(cables[1]!.fromId).toBe(2);
    // Side by side, one sheath apart, still on the original line's span.
    expect(Math.abs(cables[0]!.fromPoint.y - cables[1]!.toPoint.y)).toBeCloseTo(CABLE_PARALLEL_SPACING);
    expect(cables[0]!.fromPoint.y + cables[1]!.toPoint.y).toBeCloseTo(2 * 48);
    expect(cables[0]!.fromPoint.x).toBe(96);
    expect(cables[0]!.toPoint.x).toBe(160);
  });

  it('separates collinear links that overlap within 2 px, in a stable order by building id', () => {
    // A-B and A-C leave A on the same line; the longer one runs over the shorter one.
    const ab = segment(1, 2, [96, 48], [160, 48]);
    const ac = segment(1, 3, [96, 49.5], [320, 49.5]);

    const forward = offsetParallelCables([ab, ac]);
    const backward = offsetParallelCables([ac, ab]);

    expect(Math.abs(signedDistance(forward[1]!.fromPoint, forward[0]!))).toBeCloseTo(CABLE_PARALLEL_SPACING, 0);
    // Whatever order the links come in, each one lands on the same side.
    expect(backward[1]).toEqual(forward[0]);
    expect(backward[0]).toEqual(forward[1]);
  });

  it('leaves alone links that do not overlap', () => {
    const chained = [segment(1, 2, [96, 48], [160, 48]), segment(2, 3, [256, 48], [320, 48])];
    const apart = [segment(1, 2, [96, 48], [160, 48]), segment(3, 4, [96, 60], [160, 60])];

    expect(offsetParallelCables(chained)).toEqual(chained);
    expect(offsetParallelCables(apart)).toEqual(apart);
  });
});

describe('EnergyLinkRenderer cables', () => {
  type CableLayers = { sheath: { clear: () => void }; plugs: { clear: () => void } };

  it('lays each link as a cable between the footprint edges', () => {
    const engine = makeEngine();
    const solarId = engine.placeBuilding('solar_panel', { x: 1, y: 1 })!;
    const batteryId = engine.placeBuilding('battery_basic', { x: 4, y: 1 })!;
    expect(engine.connectBuildings(solarId, batteryId)).toBe(true);

    const renderer = createRenderer(engine, () => 'normal');
    renderer.render();
    const [cable] = (renderer as unknown as RendererTestApi).linkSegments;
    const solarEnd = cable!.fromId === solarId ? cable!.fromPoint : cable!.toPoint;
    const batteryEnd = cable!.fromId === solarId ? cable!.toPoint : cable!.fromPoint;

    // Solar 1x1 at x 1..2, battery 2x2 at x 4..6: plugs on x 2 and x 4.
    expect(solarEnd.x).toBeCloseTo(2 * TILE_SIZE);
    expect(batteryEnd.x).toBeCloseTo(4 * TILE_SIZE);

    renderer.destroy();
  });

  it('keeps a link between touching footprints visible: a joint over the buildings, a pulse across it', () => {
    const engine = makeEngine();
    engine.setSimulationTime(0.5);
    engine.placeResource(2, 1, ResourceType.Regolith);
    const solarId = engine.placeBuilding('solar_panel', { x: 1, y: 1 })!;
    const extractorId = engine.placeBuilding('extractor_basic', { x: 2, y: 1 })!;
    expect(engine.connectBuildings(solarId, extractorId)).toBe(true);

    let mode: EnergyLinkMode = 'normal';
    const renderer = createRenderer(engine, () => mode);
    const api = renderer as unknown as RendererTestApi & {
      jointCount: number;
      jointDotCountLastFrame: number;
      joints: Container;
    };
    focusViewportOnEnergyLinks(engine);
    const now = vi.spyOn(performance, 'now');
    now.mockReturnValue(100);

    renderer.render();
    expect(api.jointCount).toBe(1);
    // Cables lie under the buildings; the joint is drawn over them, where both sprites meet.
    expect(api.joints.parent).toBe(renderer.overlayLayer);

    mode = 'energy_link';
    now.mockReturnValue(1000);
    renderer.render();
    expect(api.jointDotCountLastFrame).toBeGreaterThan(0);
    expect(api.flowDotCountLastFrame).toBe(api.jointDotCountLastFrame);

    renderer.destroy();
  });

  it('casts a soft shadow under every plug and joint, from the shared light', () => {
    const engine = makeEngine();
    engine.setSimulationTime(0.5);
    engine.placeResource(4, 1, ResourceType.Regolith);
    engine.placeResource(2, 5, ResourceType.Regolith);
    const solarId = engine.placeBuilding('solar_panel', { x: 1, y: 1 })!;
    const extractorId = engine.placeBuilding('extractor_basic', { x: 4, y: 1 })!;
    expect(engine.connectBuildings(solarId, extractorId)).toBe(true);
    // Touching footprints: a joint, no cable.
    const jointSolar = engine.placeBuilding('solar_panel', { x: 1, y: 5 })!;
    const jointExtractor = engine.placeBuilding('extractor_basic', { x: 2, y: 5 })!;
    expect(engine.connectBuildings(jointSolar, jointExtractor)).toBe(true);

    const textures = fakeWorldTextures();
    const renderer = new EnergyLinkRenderer(
      { stage: new Container() } as unknown as Application,
      engine,
      () => ({ mode: 'normal', pendingSourceId: null, mouseWorldPos: null }),
      { textures },
    );
    const api = renderer as unknown as { shadow: Graphics; jointShadow: Graphics; joints: Graphics };
    focusViewportOnEnergyLinks(engine);
    renderer.render();

    const images = (g: Graphics, texture: unknown) =>
      g.context.instructions.filter((i) => i.action === 'texture' && (i.data as { image: unknown }).image === texture);
    // Two plugs on the cable, each with its shadow, in the cables' shadow layer.
    expect(images(api.shadow, textures.plugShadow)).toHaveLength(2);
    expect(images(api.shadow, textures.cableShadow)).toHaveLength(1);
    // The joint, over the sprites, casts its shadow over them too, under the plug.
    expect(images(api.jointShadow, textures.plugShadow)).toHaveLength(1);
    const layer = api.jointShadow.parent!;
    expect(layer.parent).toBe(renderer.overlayLayer);
    expect([layer.x, layer.y, layer.alpha]).toEqual([PIXI_WORLD.shadow.dx, PIXI_WORLD.shadow.dy, PIXI_WORLD.shadow.alpha]);
    expect(renderer.overlayLayer.children.indexOf(layer)).toBeLessThan(renderer.overlayLayer.children.indexOf(api.joints));
    renderer.destroy();
  });

  it('keeps the sheaths and plugs still while the link tool animates the pulse', () => {
    const engine = makeEngine();
    engine.setSimulationTime(0.5);
    engine.placeResource(4, 1, ResourceType.Regolith);
    const solarId = engine.placeBuilding('solar_panel', { x: 1, y: 1 })!;
    const extractorId = engine.placeBuilding('extractor_basic', { x: 4, y: 1 })!;
    expect(engine.connectBuildings(solarId, extractorId)).toBe(true);

    const renderer = createRenderer(engine, () => 'energy_link');
    const layers = renderer as unknown as CableLayers;
    focusViewportOnEnergyLinks(engine);
    const now = vi.spyOn(performance, 'now');
    now.mockReturnValue(100);
    renderer.render();
    const clearSheath = vi.spyOn(layers.sheath, 'clear');
    const clearPlugs = vi.spyOn(layers.plugs, 'clear');

    for (const t of [200, 300, 400]) {
      now.mockReturnValue(t);
      renderer.render();
      expect((renderer as unknown as RendererTestApi).flowDotCountLastFrame).toBeGreaterThan(0);
    }
    expect(clearSheath).not.toHaveBeenCalled();
    expect(clearPlugs).not.toHaveBeenCalled();

    // A new link lays the cables again.
    const batteryId = engine.placeBuilding('battery_basic', { x: 1, y: 4 })!;
    expect(engine.connectBuildings(solarId, batteryId)).toBe(true);
    renderer.render();
    expect(clearSheath).toHaveBeenCalledTimes(1);
    expect(clearPlugs).toHaveBeenCalledTimes(1);

    renderer.destroy();
  });
});
