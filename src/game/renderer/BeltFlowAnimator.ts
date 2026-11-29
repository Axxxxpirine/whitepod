import { Container, Sprite, Texture, type Application } from 'pixi.js';
import { createWorldLayer } from './worldLayer';
import { TILE_SIZE } from '../constants';
import { getBuildingType, isBeltTypeId } from '../data/buildingCatalog';
import { worldSideOf } from '../data/ConnectionRegistry';
import type { GameEngine } from '../engine/GameEngine';
import { resolveBeltFlow } from '../flow/resolveBeltFlow';
import { Direction, PortKind, type Building, type BuildingId, type ResourceType as ResourceTypeT } from '../types';
import { getResourceTexture } from './TileSprite';
import { applyWorldShadow } from './world/shadow';
import { BELT_ITEM_SIZE, type WorldTextures } from './world/worldTextures';
/** Items enter and leave a belt this far inside its tile edges. */
const BELT_INSET = 0;
const SPEED_TILES_PER_MS = 1 / 1000;
const MAX_VISUAL_SPRITES_PER_COMPONENT = 24;
const KEY_SPACE_PER_COMPONENT = 64;

interface Point {
  x: number;
  y: number;
}

interface BeltGeometry {
  readonly inPoint: Point;
  readonly center: Point;
  readonly outPoint: Point;
}

/** Inclusive tile rectangle. */
interface TileBounds {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

interface FlowComponent {
  readonly componentId: BuildingId;
  /** The belt whose upstream flow the whole component shows. */
  readonly sinkId: BuildingId;
  readonly orderedBeltIds: readonly BuildingId[];
  /** Every belt of the component, merged branches included (`orderedBeltIds` is one path). */
  readonly beltIds: readonly BuildingId[];
  readonly orderedPathPoints: readonly Point[];
  readonly cumulativeLengths: readonly number[];
  readonly pathLength: number;
  /** Tiles the path crosses: a component out of view is skipped as a whole. */
  readonly bounds: TileBounds;
  totalRatePerMinute: number;
  resourceTypes: ReadonlyArray<ResourceTypeT>;
  visualCount: number;
  phase: number;
  textureIndex: number;
}

export interface BeltFlowAnimatorOptions {
  /** Supplies each item's soft silhouette (`itemShadow`). */
  readonly textures: WorldTextures;
}

/**
 * Items travelling along the belts: pooled sprites for the items in view,
 * each over its soft shadow (a silhouette baked once per resource, in a layer
 * under the items that the shared light shifts and fades). An item's shadow is
 * acquired, moved and released with it.
 */
export class BeltFlowAnimator {
  private readonly particleContainer: Container;
  private readonly shadowLayer: Container;
  private readonly itemLayer: Container;
  private readonly engine: GameEngine;
  private readonly textures: WorldTextures;
  private readonly spritePool: Sprite[] = [];
  private readonly shadowPool: Sprite[] = [];
  // key = componentId * KEY_SPACE_PER_COMPONENT + slot
  private readonly activeSprites: Map<number, Sprite> = new Map();
  /** The shadow of each item in `activeSprites`, by the same key. */
  private readonly activeShadows: Map<number, Sprite> = new Map();
  private readonly wantedSpriteKeys: Set<number> = new Set();
  private flowComponents: Map<BuildingId, FlowComponent> = new Map();
  /** Belts of the components that carry items; a new set only when that changes. */
  private movingBeltIds: ReadonlySet<BuildingId> = new Set();
  private readonly positionScratch: Point = { x: 0, y: 0 };
  private worldDirty = true;
  /** Revisions of the buildings and connections the paths were built from. */
  private pathsKey = '';
  private readonly unsubscribeEngine: () => void;

  constructor(app: Application, engine: GameEngine, options: BeltFlowAnimatorOptions) {
    this.engine = engine;
    this.textures = options.textures;
    this.particleContainer = createWorldLayer();
    this.shadowLayer = new Container();
    applyWorldShadow(this.shadowLayer);
    this.itemLayer = new Container();
    this.particleContainer.addChild(this.shadowLayer, this.itemLayer);
    app.stage.addChild(this.particleContainer);
    this.unsubscribeEngine = engine.subscribe((kind) => {
      if (kind === 'world') this.worldDirty = true;
    });
  }

  update(deltaMS: number): void {
    if (this.worldDirty) {
      this.refreshFlowComponents();
      this.worldDirty = false;
    }

    const step = deltaMS * SPEED_TILES_PER_MS * TILE_SIZE;
    for (const component of this.flowComponents.values()) {
      if (component.pathLength <= 0 || component.resourceTypes.length === 0 || component.visualCount <= 0) continue;

      component.phase += step;
      if (component.phase >= component.pathLength) {
        const wraps = Math.floor(component.phase / component.pathLength);
        component.phase %= component.pathLength;
        component.textureIndex += wraps;
      }
    }
  }

  render(): void {
    const { viewport } = this.engine;
    const visibleRange = this.engine.getVisibleTiles();

    this.particleContainer.x = -viewport.centerX * viewport.zoom + viewport.screenWidth / 2;
    this.particleContainer.y = -viewport.centerY * viewport.zoom + viewport.screenHeight / 2;
    this.particleContainer.scale.set(viewport.zoom);

    const wanted = this.wantedSpriteKeys;
    wanted.clear();

    for (const component of this.flowComponents.values()) {
      if (component.resourceTypes.length === 0 || component.pathLength <= 0 || component.visualCount <= 0) continue;
      const { bounds } = component;
      if (
        bounds.x1 < visibleRange.x0 ||
        bounds.x0 > visibleRange.x1 ||
        bounds.y1 < visibleRange.y0 ||
        bounds.y0 > visibleRange.y1
      ) {
        continue;
      }
      const spacing = component.pathLength / component.visualCount;

      for (let slot = 0; slot < component.visualCount; slot++) {
        const key = component.componentId * KEY_SPACE_PER_COMPONENT + slot;
        const distance = (component.phase + slot * spacing) % component.pathLength;
        this.samplePathPosition(component, distance, this.positionScratch);
        const tileX = Math.floor(this.positionScratch.x / TILE_SIZE);
        const tileY = Math.floor(this.positionScratch.y / TILE_SIZE);
        if (
          tileX < visibleRange.x0 ||
          tileX > visibleRange.x1 ||
          tileY < visibleRange.y0 ||
          tileY > visibleRange.y1
        ) {
          continue;
        }

        wanted.add(key);

        let sprite = this.activeSprites.get(key);
        if (!sprite) {
          sprite = this.acquireSprite();
          this.itemLayer.addChild(sprite);
          this.activeSprites.set(key, sprite);
        }
        let shadow = this.activeShadows.get(key);
        if (!shadow) {
          shadow = this.acquireShadow();
          this.shadowLayer.addChild(shadow);
          this.activeShadows.set(key, shadow);
        }

        const resourceType = component.resourceTypes[(component.textureIndex + slot) % component.resourceTypes.length];
        const texture = getResourceTexture(resourceType);
        if (texture && sprite.texture !== texture) {
          sprite.texture = texture;
        }
        const silhouette = this.textures.itemShadow.get(resourceType);
        if (silhouette && shadow.texture !== silhouette) {
          shadow.texture = silhouette;
        }

        sprite.x = this.positionScratch.x - BELT_ITEM_SIZE / 2;
        sprite.y = this.positionScratch.y - BELT_ITEM_SIZE / 2;
        sprite.visible = true;
        shadow.x = this.positionScratch.x;
        shadow.y = this.positionScratch.y;
        shadow.visible = silhouette !== undefined;
      }
    }

    for (const [key, sprite] of this.activeSprites) {
      if (wanted.has(key)) continue;
      this.releaseSprite(key, sprite);
    }
  }

  /**
   * Belts that carry items, so their rollers turn. Recomputed when the flows
   * are (on world changes, never per frame); the same set is returned until
   * its content changes, so callers can compare it by identity.
   */
  getMovingBeltIds(): ReadonlySet<BuildingId> {
    if (this.worldDirty) {
      this.refreshFlowComponents();
      this.worldDirty = false;
    }
    return this.movingBeltIds;
  }

  destroy(): void {
    this.unsubscribeEngine();
    this.particleContainer.destroy({ children: true });
    this.spritePool.length = 0;
    this.shadowPool.length = 0;
    this.activeSprites.clear();
    this.activeShadows.clear();
    this.flowComponents.clear();
    this.movingBeltIds = new Set();
  }

  /**
   * The world changed. Paths depend only on which belts stand where: they are
   * rebuilt when a building or a connection changed. Production starting or
   * stopping, far more frequent, only changes what flows along them.
   */
  private refreshFlowComponents(): void {
    const pathsKey = `${this.engine.buildings.revision}:${this.engine.connections.version}`;
    if (pathsKey !== this.pathsKey) {
      this.rebuildFlowComponents();
      this.pathsKey = pathsKey;
    }
    for (const component of this.flowComponents.values()) {
      const entries = resolveBeltFlow(this.engine, component.sinkId);
      component.resourceTypes = entries.map((entry) => entry.resourceType);
      component.totalRatePerMinute = entries.reduce((sum, entry) => sum + entry.ratePerMinute, 0);
      component.visualCount = this.computeVisualCount(component.pathLength, component.totalRatePerMinute);
    }
    this.refreshMovingBeltIds();
  }

  private refreshMovingBeltIds(): void {
    const moving = new Set<BuildingId>();
    for (const component of this.flowComponents.values()) {
      if (component.resourceTypes.length === 0 || component.visualCount <= 0) continue;
      for (const id of component.beltIds) moving.add(id);
    }
    const previous = this.movingBeltIds;
    if (moving.size === previous.size) {
      let same = true;
      for (const id of moving) {
        if (previous.has(id)) continue;
        same = false;
        break;
      }
      if (same) return;
    }
    this.movingBeltIds = moving;
  }

  private rebuildFlowComponents(): void {
    const buildings = this.engine.getBuildings();
    const beltIds = new Set<BuildingId>();
    const beltGeometry = new Map<BuildingId, BeltGeometry>();
    const upstream = new Map<BuildingId, Set<BuildingId>>();
    const downstream = new Map<BuildingId, Set<BuildingId>>();
    const neighbors = new Map<BuildingId, Set<BuildingId>>();

    for (const building of buildings.values()) {
      if (!isBeltTypeId(building.typeId)) continue;
      const geometry = this.buildBeltGeometry(building);
      if (!geometry) continue;
      beltIds.add(building.id);
      beltGeometry.set(building.id, geometry);
      neighbors.set(building.id, new Set<BuildingId>());
    }

    for (const connection of this.engine.getConnections().values()) {
      const fromId = connection.from.building;
      const toId = connection.to.building;
      if (!beltIds.has(fromId) || !beltIds.has(toId)) continue;

      let down = downstream.get(fromId);
      if (!down) {
        down = new Set<BuildingId>();
        downstream.set(fromId, down);
      }
      down.add(toId);

      let up = upstream.get(toId);
      if (!up) {
        up = new Set<BuildingId>();
        upstream.set(toId, up);
      }
      up.add(fromId);

      neighbors.get(fromId)!.add(toId);
      neighbors.get(toId)!.add(fromId);
    }

    const previous = this.flowComponents;
    const next = new Map<BuildingId, FlowComponent>();
    const visited = new Set<BuildingId>();

    for (const startId of beltIds) {
      if (visited.has(startId)) continue;

      const componentBelts: BuildingId[] = [];
      const queue: BuildingId[] = [startId];
      visited.add(startId);

      let cursor = 0;
      while (cursor < queue.length) {
        const currentId = queue[cursor++];
        componentBelts.push(currentId);
        const linked = neighbors.get(currentId);
        if (!linked) continue;
        for (const neighborId of linked) {
          if (visited.has(neighborId)) continue;
          visited.add(neighborId);
          queue.push(neighborId);
        }
      }

      componentBelts.sort((a, b) => a - b);
      const componentSet = new Set(componentBelts);
      const componentId = componentBelts[0]!;

      const sinkCandidates = componentBelts.filter(
        (id) => (downstream.get(id)?.size ?? 0) === 0,
      );
      const sinkId = (sinkCandidates.length > 0 ? sinkCandidates : componentBelts)[0]!;

      const reversePath: BuildingId[] = [];
      const pathSeen = new Set<BuildingId>();
      let currentId: BuildingId | null = sinkId;
      while (currentId !== null && !pathSeen.has(currentId)) {
        pathSeen.add(currentId);
        reversePath.push(currentId);

        const candidates: BuildingId[] = [];
        const upstreamIds = upstream.get(currentId);
        if (upstreamIds) {
          for (const id of upstreamIds) {
            if (componentSet.has(id)) {
              candidates.push(id);
            }
          }
        }
        if (candidates.length === 0) {
          currentId = null;
        } else {
          candidates.sort((a, b) => a - b);
          currentId = candidates[0]!;
        }
      }

      const orderedBeltIds = reversePath.reverse();
      const orderedPathPoints: Point[] = [];
      let x0 = Infinity;
      let y0 = Infinity;
      let x1 = -Infinity;
      let y1 = -Infinity;
      for (const beltId of orderedBeltIds) {
        const geometry = beltGeometry.get(beltId);
        if (!geometry) continue;
        const { origin } = buildings.get(beltId)!;
        x0 = Math.min(x0, origin.x);
        y0 = Math.min(y0, origin.y);
        x1 = Math.max(x1, origin.x);
        y1 = Math.max(y1, origin.y);
        orderedPathPoints.push(
          { x: geometry.inPoint.x, y: geometry.inPoint.y },
          { x: geometry.center.x, y: geometry.center.y },
          { x: geometry.outPoint.x, y: geometry.outPoint.y },
        );
      }

      const cumulativeLengths: number[] = [0];
      for (let i = 1; i < orderedPathPoints.length; i++) {
        const prevPoint = orderedPathPoints[i - 1]!;
        const currentPoint = orderedPathPoints[i]!;
        const segment = Math.hypot(currentPoint.x - prevPoint.x, currentPoint.y - prevPoint.y);
        cumulativeLengths.push(cumulativeLengths[i - 1]! + segment);
      }

      const pathLength = cumulativeLengths[cumulativeLengths.length - 1] ?? 0;

      const prev = previous.get(componentId);
      const phase = prev && pathLength > 0 ? prev.phase % pathLength : 0;
      const textureIndex = prev?.textureIndex ?? 0;

      // What flows along the path is filled in by refreshFlowComponents.
      next.set(componentId, {
        componentId,
        sinkId,
        orderedBeltIds,
        beltIds: componentBelts,
        orderedPathPoints,
        cumulativeLengths,
        pathLength,
        bounds: { x0, y0, x1, y1 },
        totalRatePerMinute: 0,
        resourceTypes: [],
        visualCount: 0,
        phase,
        textureIndex,
      });
    }

    this.flowComponents = next;
  }

  private computeVisualCount(pathLength: number, totalRatePerMinute: number): number {
    if (pathLength <= 0 || totalRatePerMinute <= 0) return 0;

    const travelSeconds = pathLength / TILE_SIZE;
    const expectedInTransit = (totalRatePerMinute / 60) * travelSeconds;
    return Math.max(1, Math.min(MAX_VISUAL_SPRITES_PER_COMPONENT, Math.ceil(expectedInTransit)));
  }

  private buildBeltGeometry(building: Building): BeltGeometry | null {
    const type = getBuildingType(building.typeId);
    if (!type) return null;

    const input = type.ports.find((port) => port.kind === PortKind.Input);
    const output = type.ports.find((port) => port.kind === PortKind.Output);
    if (!input || !output) return null;

    const baseX = building.origin.x * TILE_SIZE;
    const baseY = building.origin.y * TILE_SIZE;
    const inPoint = this.edgePoint(baseX, baseY, worldSideOf(input, building.rotation));
    const outPoint = this.edgePoint(baseX, baseY, worldSideOf(output, building.rotation));
    const center = {
      x: baseX + TILE_SIZE / 2,
      y: baseY + TILE_SIZE / 2,
    };

    return { inPoint, center, outPoint };
  }

  private samplePathPosition(component: FlowComponent, distance: number, out: Point): void {
    const points = component.orderedPathPoints;
    const cumulative = component.cumulativeLengths;
    if (points.length === 0) {
      out.x = 0;
      out.y = 0;
      return;
    }
    if (points.length === 1 || component.pathLength <= 0) {
      out.x = points[0]!.x;
      out.y = points[0]!.y;
      return;
    }

    const d = Math.max(0, Math.min(distance, component.pathLength));

    let segmentIndex = 1;
    while (segmentIndex < cumulative.length && cumulative[segmentIndex]! < d) {
      segmentIndex++;
    }
    segmentIndex = Math.min(segmentIndex, cumulative.length - 1);

    const segStartDistance = cumulative[segmentIndex - 1]!;
    const segEndDistance = cumulative[segmentIndex]!;
    const segLength = segEndDistance - segStartDistance;

    const from = points[segmentIndex - 1]!;
    const to = points[segmentIndex]!;

    if (segLength <= 0) {
      out.x = to.x;
      out.y = to.y;
      return;
    }

    const t = (d - segStartDistance) / segLength;
    out.x = from.x + (to.x - from.x) * t;
    out.y = from.y + (to.y - from.y) * t;
  }

  private edgePoint(baseX: number, baseY: number, side: Direction): Point {
    const centerX = baseX + TILE_SIZE / 2;
    const centerY = baseY + TILE_SIZE / 2;
    const edgeOffset = TILE_SIZE / 2 - BELT_INSET;

    switch (side) {
      case Direction.North:
        return { x: centerX, y: centerY - edgeOffset };
      case Direction.East:
        return { x: centerX + edgeOffset, y: centerY };
      case Direction.South:
        return { x: centerX, y: centerY + edgeOffset };
      case Direction.West:
        return { x: centerX - edgeOffset, y: centerY };
    }
  }

  private acquireSprite(): Sprite {
    const sprite = this.spritePool.pop() ?? new Sprite();
    sprite.width = BELT_ITEM_SIZE;
    sprite.height = BELT_ITEM_SIZE;
    sprite.visible = true;
    return sprite;
  }

  private acquireShadow(): Sprite {
    const shadow = this.shadowPool.pop() ?? new Sprite(Texture.EMPTY);
    shadow.anchor.set(0.5);
    shadow.visible = true;
    return shadow;
  }

  /** Releases an item and its shadow together. */
  private releaseSprite(key: number, sprite: Sprite): void {
    this.itemLayer.removeChild(sprite);
    sprite.visible = false;
    this.spritePool.push(sprite);
    this.activeSprites.delete(key);
    const shadow = this.activeShadows.get(key);
    if (!shadow) return;
    this.shadowLayer.removeChild(shadow);
    shadow.visible = false;
    this.shadowPool.push(shadow);
    this.activeShadows.delete(key);
  }
}
