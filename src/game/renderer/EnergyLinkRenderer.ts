import { Container, Graphics, type Application, type Texture } from 'pixi.js';
import { createWorldLayer } from './worldLayer';
import { TILE_SIZE } from '../constants';
import { getBuildingType } from '../data/buildingCatalog';
import type { GameEngine } from '../engine/GameEngine';
import type { EnergyNetworkStats } from '../types';
import {
  CABLE_SHEATH_WIDTH,
  cableEndpoints,
  footprintCenter,
  footprintEdgeToward,
  offsetParallelCables,
  plugCentres,
  type WorldPoint,
  type EnergyLinkSegment,
} from './world/cableGeometry';
import { SHADOW_PAD, applyWorldShadow } from './world/shadow';
import { CABLE_SHADOW_HEIGHT, PLUG_SIZE, type WorldTextures } from './world/worldTextures';
import { PIXI, PIXI_WORLD } from '@/design/tokens';

/** Side of the plug's soft silhouette (`plugShadow`). */
const PLUG_SHADOW_SIZE = PLUG_SIZE + 2 * SHADOW_PAD;

export type { EnergyLinkSegment } from './world/cableGeometry';

export interface LinkPreviewState {
  readonly mode: EnergyLinkMode;
  readonly pendingSourceId: number | null;
  readonly mouseWorldPos: { x: number; y: number } | null;
}

export interface EnergyLinkRendererOptions {
  /** World textures baked once by the canvas (plug, cable and plug shadows). */
  readonly textures: WorldTextures;
}

export type EnergyLinkMode = 'normal' | 'energy_link';

/** The cable's 1 px highlight: quiet at rest, lit in the link tool. */
export interface EnergyLinkStyle {
  readonly color: number;
  readonly width: number;
  readonly alpha: number;
}

/** A link oriented the way its energy flows: from `fromId` to `toId`. */
type DirectedEnergyLinkSegment = EnergyLinkSegment;

interface EnergyFlowComponent {
  readonly id: number;
  readonly buildingIds: readonly number[];
  readonly segments: readonly EnergyLinkSegment[];
  readonly directedToConsumers: readonly DirectedEnergyLinkSegment[];
  readonly directedDischargingToConsumers: readonly DirectedEnergyLinkSegment[];
  readonly directedToBatteries: readonly DirectedEnergyLinkSegment[];
  readonly directedToBatteriesNonConsumerEdges: readonly DirectedEnergyLinkSegment[];
}

export type EnergyFlowPhase = 'inactive' | 'serving' | 'discharging' | 'surplus';

const LINK_TRANSITION_MS = 200;
const PREVIEW_DASH_LENGTH = 8;
const PREVIEW_DASH_GAP = 8;
const FLOW_DOT_SPACING = 18;
const FLOW_DOT_RADIUS = 1.65;
const FLOW_DOT_SPEED = 0.06; // px/ms
const NO_TINT = 0xffffff;

export function getEnergyLinkStyle(mode: EnergyLinkMode): EnergyLinkStyle {
  if (mode === 'energy_link') {
    // The link tool lights every cable up; the pulse runs over it in full phosphor.
    return {
      color: PIXI.phosphorDim,
      width: 2,
      alpha: 0.95,
    };
  }

  // At rest a cable is a dark sheath on the ground: its highlight only catches the light.
  return {
    color: PIXI_WORLD.cableHighlight,
    width: 1,
    alpha: 0.6,
  };
}

export function easeOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - (1 - clamped) ** 3;
}

export function interpolateEnergyLinkStyle(
  from: EnergyLinkStyle,
  to: EnergyLinkStyle,
  t: number,
): EnergyLinkStyle {
  const progress = Math.max(0, Math.min(1, t));
  return {
    color: interpolateColor(from.color, to.color, progress),
    width: lerp(from.width, to.width, progress),
    alpha: lerp(from.alpha, to.alpha, progress),
  };
}

export function classifyEnergyFlowPhase(
  stats: Pick<EnergyNetworkStats, 'isPowered' | 'production' | 'demandedConsumption'> | null,
): EnergyFlowPhase {
  if (!stats) return 'inactive';
  if (stats.demandedConsumption <= 0) return 'inactive';
  if (!stats.isPowered) return 'inactive';
  if (stats.production > stats.demandedConsumption) return 'surplus';
  if (stats.production < stats.demandedConsumption) return 'discharging';
  return 'serving';
}

/**
 * One segment per link of the map, from plug to plug: each end on its
 * building's footprint edge, along the line between the centres.
 */
export function collectEnergyLinkSegments(engine: GameEngine): EnergyLinkSegment[] {
  const segments: EnergyLinkSegment[] = [];
  const drawnEdges = new Set<string>();
  const buildings = engine.getBuildings();

  for (const [buildingId, from] of buildings) {
    if (!getBuildingType(from.typeId)) continue;

    for (const neighborId of engine.getEnergyLinkedBuildings(buildingId)) {
      const edgeKey = buildingId < neighborId ? `${buildingId}:${neighborId}` : `${neighborId}:${buildingId}`;
      if (drawnEdges.has(edgeKey)) continue;
      drawnEdges.add(edgeKey);

      const to = buildings.get(neighborId);
      if (!to || !getBuildingType(to.typeId)) continue;

      const { a, b } = cableEndpoints(from, to);
      segments.push({ fromId: buildingId, toId: neighborId, fromPoint: a, toPoint: b });
    }
  }

  return segments;
}

function isConsumer(engine: GameEngine, buildingId: number): boolean {
  const building = engine.getBuildings().get(buildingId);
  if (!building) return false;
  const type = getBuildingType(building.typeId);
  return (type?.energy?.consumption ?? 0) > 0;
}

function isBattery(engine: GameEngine, buildingId: number): boolean {
  const building = engine.getBuildings().get(buildingId);
  if (!building) return false;
  const type = getBuildingType(building.typeId);
  return !!type?.energy?.battery;
}

function orientEnergyLinkSegmentsTowardsTargets(
  segments: readonly EnergyLinkSegment[],
  targets: ReadonlySet<number>,
): DirectedEnergyLinkSegment[] {
  const adjacency = new Map<number, Set<number>>();

  for (const segment of segments) {
    let fromNeighbors = adjacency.get(segment.fromId);
    if (!fromNeighbors) {
      fromNeighbors = new Set<number>();
      adjacency.set(segment.fromId, fromNeighbors);
    }
    fromNeighbors.add(segment.toId);

    let toNeighbors = adjacency.get(segment.toId);
    if (!toNeighbors) {
      toNeighbors = new Set<number>();
      adjacency.set(segment.toId, toNeighbors);
    }
    toNeighbors.add(segment.fromId);
  }

  const distanceToTarget = new Map<number, number>();
  const queue: number[] = [];

  for (const targetId of targets) {
    if (!adjacency.has(targetId)) continue;
    distanceToTarget.set(targetId, 0);
    queue.push(targetId);
  }

  let cursor = 0;
  while (cursor < queue.length) {
    const currentId = queue[cursor++];
    const currentDistance = distanceToTarget.get(currentId) ?? 0;
    const neighbors = adjacency.get(currentId);
    if (!neighbors) continue;
    for (const nextId of neighbors) {
      if (distanceToTarget.has(nextId)) continue;
      distanceToTarget.set(nextId, currentDistance + 1);
      queue.push(nextId);
    }
  }

  return segments.map((segment) => {
    const fromDist = distanceToTarget.get(segment.fromId);
    const toDist = distanceToTarget.get(segment.toId);

    if (fromDist !== undefined && toDist !== undefined && fromDist > toDist) {
      return {
        fromId: segment.fromId,
        toId: segment.toId,
        fromPoint: segment.fromPoint,
        toPoint: segment.toPoint,
      };
    }

    if (fromDist !== undefined && toDist !== undefined && toDist > fromDist) {
      return {
        fromId: segment.toId,
        toId: segment.fromId,
        fromPoint: segment.toPoint,
        toPoint: segment.fromPoint,
      };
    }

    if (segment.fromId <= segment.toId) {
      return {
        fromId: segment.fromId,
        toId: segment.toId,
        fromPoint: segment.fromPoint,
        toPoint: segment.toPoint,
      };
    }

    return {
      fromId: segment.toId,
      toId: segment.fromId,
      fromPoint: segment.toPoint,
      toPoint: segment.fromPoint,
    };
  });
}

function buildFlowComponents(engine: GameEngine, segments: readonly EnergyLinkSegment[]): EnergyFlowComponent[] {
  const byBuilding = new Map<number, EnergyLinkSegment[]>();
  const adjacency = new Map<number, Set<number>>();

  for (const segment of segments) {
    let fromEdges = byBuilding.get(segment.fromId);
    if (!fromEdges) {
      fromEdges = [];
      byBuilding.set(segment.fromId, fromEdges);
    }
    fromEdges.push(segment);

    let toEdges = byBuilding.get(segment.toId);
    if (!toEdges) {
      toEdges = [];
      byBuilding.set(segment.toId, toEdges);
    }
    toEdges.push(segment);

    let fromNeighbors = adjacency.get(segment.fromId);
    if (!fromNeighbors) {
      fromNeighbors = new Set<number>();
      adjacency.set(segment.fromId, fromNeighbors);
    }
    fromNeighbors.add(segment.toId);

    let toNeighbors = adjacency.get(segment.toId);
    if (!toNeighbors) {
      toNeighbors = new Set<number>();
      adjacency.set(segment.toId, toNeighbors);
    }
    toNeighbors.add(segment.fromId);
  }

  const components: EnergyFlowComponent[] = [];
  const visited = new Set<number>();

  for (const nodeId of adjacency.keys()) {
    if (visited.has(nodeId)) continue;

    const componentNodeIds: number[] = [];
    const queue: number[] = [nodeId];
    visited.add(nodeId);
    let cursor = 0;

    while (cursor < queue.length) {
      const currentId = queue[cursor++];
      componentNodeIds.push(currentId);
      const neighbors = adjacency.get(currentId);
      if (!neighbors) continue;
      for (const nextId of neighbors) {
        if (visited.has(nextId)) continue;
        visited.add(nextId);
        queue.push(nextId);
      }
    }

    componentNodeIds.sort((a, b) => a - b);
    const componentNodeSet = new Set(componentNodeIds);

    const componentSegments = segments.filter(
      (segment) => componentNodeSet.has(segment.fromId) && componentNodeSet.has(segment.toId),
    );

    const consumerTargets = new Set(componentNodeIds.filter((id) => isConsumer(engine, id)));
    const batteryTargets = new Set(componentNodeIds.filter((id) => isBattery(engine, id)));

    const directedToConsumers = orientEnergyLinkSegmentsTowardsTargets(componentSegments, consumerTargets);
    // During discharge: keep segments toward consumers AND battery→battery relay hops,
    // but exclude producer→battery segments (solar panels don't produce at night).
    const directedDischargingToConsumers = directedToConsumers.filter(
      (segment) => !batteryTargets.has(segment.toId) || batteryTargets.has(segment.fromId),
    );

    components.push({
      id: componentNodeIds[0]!,
      buildingIds: componentNodeIds,
      segments: componentSegments,
      directedToConsumers,
      directedDischargingToConsumers,
      directedToBatteries: orientEnergyLinkSegmentsTowardsTargets(componentSegments, batteryTargets),
      directedToBatteriesNonConsumerEdges: orientEnergyLinkSegmentsTowardsTargets(
        componentSegments.filter((segment) => !consumerTargets.has(segment.fromId) && !consumerTargets.has(segment.toId)),
        batteryTargets,
      ),
    });
  }

  return components;
}

/**
 * Energy links as cables lying on the ground, under buildings and belts: a
 * dark sheath with a 1 px highlight and its soft shadow, a plug at each end
 * on the footprint edge, and in the link tool a phosphor pulse travelling the
 * way the energy flows.
 *
 * - Sheaths, shadows and plugs (`sheath`, `shadow`, `plugs`) are laid once for
 *   the whole map and again only when links or buildings change; the shadow
 *   layer holds the cables' strips and the plugs' silhouettes.
 * - Highlights and pulse dots (`graphics`) are still at rest too (redrawn on
 *   the same change), and drawn every frame in the link tool, in one Graphics.
 * - `overlayLayer`, which the canvas mounts over the buildings, holds what
 *   the sprites would hide: the joint of a link between touching footprints
 *   (its plug over its own shadow, laid with the cables, and in the link tool
 *   its pulse, from centre to centre) and the pending link following the pointer.
 */
export class EnergyLinkRenderer {
  private readonly container: Container;
  /** Over the buildings: joints of touching footprints and the link being drawn. */
  readonly overlayLayer: Container;
  private readonly shadow: Graphics;
  private readonly sheath: Graphics;
  private readonly graphics: Graphics;
  private readonly plugs: Graphics;
  /** Plugs of the links between touching footprints, laid with the cables. */
  private readonly joints: Graphics;
  /** The joints' shadows, over the sprites too, under the joints. */
  private readonly jointShadow: Graphics;
  /** Pulse across the joints and the pending link: drawn when `graphics` is. */
  private readonly overlay: Graphics;
  /** Centre to centre line of each joint, by link (`min:max` building ids). */
  private jointLines = new Map<string, { readonly low: WorldPoint; readonly high: WorldPoint }>();
  private readonly textures: WorldTextures;
  private readonly engine: GameEngine;
  private readonly getState: () => LinkPreviewState;
  private readonly unsubscribeEngine: () => void;
  private linkSegments: EnergyLinkSegment[] = [];
  private flowComponents: EnergyFlowComponent[] = [];
  private worldDirty = true;
  /** Links and buildings the laid cables were worked out from. */
  private cableKey: string | null = null;
  private currentMode: EnergyLinkMode;
  private fromStyle: EnergyLinkStyle;
  private toStyle: EnergyLinkStyle;
  private transitionStartedAt: number | null = null;
  /** What the highlights drawn at rest depend on; null while the layer is animated. */
  private lastRestKey: string | null = null;
  // Test-observable metric: how many animated dots were rendered in last frame.
  private flowDotCountLastFrame = 0;
  private flowDotCountToConsumersLastFrame = 0;
  private flowDotCountToBatteriesLastFrame = 0;
  private jointDotCountLastFrame = 0;
  private jointCount = 0;

  constructor(app: Application, engine: GameEngine, getState: () => LinkPreviewState, options: EnergyLinkRendererOptions) {
    this.engine = engine;
    this.getState = getState;
    this.textures = options.textures;
    this.container = createWorldLayer();
    const shadowLayer = new Container();
    applyWorldShadow(shadowLayer);
    this.shadow = new Graphics();
    shadowLayer.addChild(this.shadow);
    this.sheath = new Graphics();
    this.graphics = new Graphics();
    this.plugs = new Graphics();
    this.container.addChild(shadowLayer, this.sheath, this.graphics, this.plugs);
    app.stage.addChild(this.container);
    this.overlayLayer = createWorldLayer();
    const jointShadowLayer = new Container();
    applyWorldShadow(jointShadowLayer);
    this.jointShadow = new Graphics();
    jointShadowLayer.addChild(this.jointShadow);
    this.joints = new Graphics();
    this.overlay = new Graphics();
    this.overlayLayer.addChild(jointShadowLayer, this.joints, this.overlay);
    this.currentMode = getState().mode;
    this.fromStyle = getEnergyLinkStyle(this.currentMode);
    this.toStyle = this.fromStyle;
    this.unsubscribeEngine = engine.subscribe((kind) => {
      if (kind === 'world') this.worldDirty = true;
    });
  }

  render(): void {
    const { viewport } = this.engine;
    for (const layer of [this.container, this.overlayLayer]) {
      layer.x = -viewport.centerX * viewport.zoom + viewport.screenWidth / 2;
      layer.y = -viewport.centerY * viewport.zoom + viewport.screenHeight / 2;
      layer.scale.set(viewport.zoom);
    }

    const now = performance.now();
    const previewState = this.getState();
    this.syncMode(previewState.mode, now);
    const style = this.getCurrentStyle(now);
    const visibleRange = this.engine.getVisibleTiles();

    // Outside the link tool the cables are still: every cable of the map is
    // drawn once, on screen or not, and redrawn only when a link or a building
    // changes, not on every frame, simulation beat or camera move.
    const atRest =
      this.currentMode === 'normal' && this.transitionStartedAt === null && previewState.pendingSourceId === null;
    const restKey = atRest ? this.currentCableKey() : null;
    if (restKey !== null && restKey === this.lastRestKey) return;
    this.lastRestKey = restKey;

    this.graphics.clear();
    this.overlay.clear();
    this.jointDotCountLastFrame = 0;
    this.flowDotCountLastFrame = 0;
    this.flowDotCountToConsumersLastFrame = 0;
    this.flowDotCountToBatteriesLastFrame = 0;

    if (this.worldDirty) {
      // The simulation notifies the world on every beat: lay the cables again
      // only when the links or the buildings did change.
      const cableKey = this.currentCableKey();
      if (cableKey !== this.cableKey) {
        this.linkSegments = offsetParallelCables(collectEnergyLinkSegments(this.engine));
        this.flowComponents = buildFlowComponents(this.engine, this.linkSegments);
        this.layCables();
        this.cableKey = cableKey;
      }
      this.worldDirty = false;
    }

    const wx0 = visibleRange.x0 * TILE_SIZE;
    const wy0 = visibleRange.y0 * TILE_SIZE;
    const wx1 = (visibleRange.x1 + 1) * TILE_SIZE;
    const wy1 = (visibleRange.y1 + 1) * TILE_SIZE;

    // The highlight of every cable in one stroke, on the lit side of the sheath.
    let traced = false;
    for (const segment of this.linkSegments) {
      if (!atRest && !segmentMeetsBox(segment, wx0, wy0, wx1, wy1)) continue;
      traced = this.traceHighlight(segment, style.width) || traced;
    }
    if (traced) this.graphics.stroke({ color: style.color, width: style.width, alpha: style.alpha, cap: 'round' });

    if (this.currentMode === 'energy_link') {
      this.drawFlowByComponent(style, now, wx0, wy0, wx1, wy1);
    }

    if (previewState.pendingSourceId !== null && previewState.mouseWorldPos !== null) {
      const src = this.engine.getBuildings().get(previewState.pendingSourceId);
      if (src) {
        const start = footprintEdgeToward(src, previewState.mouseWorldPos);
        this.traceDashedLine(start.x, start.y, previewState.mouseWorldPos.x, previewState.mouseWorldPos.y);
        this.overlay.stroke({ color: PIXI.phosphor, width: 2, alpha: 0.55 });
      }
    }
  }

  destroy(): void {
    this.unsubscribeEngine();
    this.container.destroy({ children: true });
    this.overlayLayer.destroy({ children: true });
  }

  private currentCableKey(): string {
    return `${this.engine.energyNetwork.version}:${this.engine.buildings.revision}`;
  }

  /** Shadows, sheaths, plugs and joints of every link of the map: drawn once per change of the links. */
  private layCables(): void {
    this.shadow.clear();
    this.sheath.clear();
    this.plugs.clear();
    this.joints.clear();
    this.jointShadow.clear();
    this.jointLines = new Map();
    this.jointCount = 0;

    let sheathed = false;
    for (const segment of this.linkSegments) {
      const { fromPoint: a, toPoint: b } = segment;
      const length = Math.hypot(b.x - a.x, b.y - a.y);
      if (length <= 0.001) {
        this.layJoint(segment);
        continue;
      }
      const angle = Math.atan2(b.y - a.y, b.x - a.x);
      this.sheath.moveTo(a.x, a.y).lineTo(b.x, b.y);
      sheathed = true;
      // The shadow strip, stretched along the cable (soft across it, see `cableShadow`).
      this.shadow
        .setTransform(Math.cos(angle), Math.sin(angle), -Math.sin(angle), Math.cos(angle), a.x, a.y)
        .texture(this.textures.cableShadow, NO_TINT, 0, -CABLE_SHADOW_HEIGHT / 2, length, CABLE_SHADOW_HEIGHT);
      // A plug at each end, along the cable, resting just outside its footprint, over its shadow.
      const ends = plugCentres(segment, PLUG_SIZE / 2);
      for (const end of [ends.a, ends.b]) {
        layPlug(this.plugs, this.textures.plug, PLUG_SIZE, end, angle);
        layPlug(this.shadow, this.textures.plugShadow, PLUG_SHADOW_SIZE, end, angle);
      }
    }
    for (const g of [this.shadow, this.plugs, this.joints, this.jointShadow]) g.resetTransform();
    // Every sheath in one stroke.
    if (sheathed) this.sheath.stroke({ color: PIXI_WORLD.cableSheath, width: CABLE_SHEATH_WIDTH, cap: 'round' });
  }

  /**
   * A link between touching footprints has no cable to show: its plug sits
   * on the shared edge over the sprites, and its pulse runs centre to centre.
   */
  private layJoint(segment: EnergyLinkSegment): void {
    const buildings = this.engine.getBuildings();
    const from = buildings.get(segment.fromId);
    const to = buildings.get(segment.toId);
    if (!from || !to) return;
    const fromCentre = footprintCenter(from);
    const toCentre = footprintCenter(to);
    const angle = Math.atan2(toCentre.y - fromCentre.y, toCentre.x - fromCentre.x);
    layPlug(this.joints, this.textures.plug, PLUG_SIZE, segment.fromPoint, angle);
    layPlug(this.jointShadow, this.textures.plugShadow, PLUG_SHADOW_SIZE, segment.fromPoint, angle);
    const lowFirst = segment.fromId < segment.toId;
    this.jointLines.set(linkKey(segment), {
      low: lowFirst ? fromCentre : toCentre,
      high: lowFirst ? toCentre : fromCentre,
    });
    this.jointCount += 1;
  }

  /** Adds a cable's highlight to the current path; false when the cable has no length. */
  private traceHighlight(segment: EnergyLinkSegment, width: number): boolean {
    const { fromPoint: a, toPoint: b } = segment;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (length <= 0.001) return false;
    const { x: nx, y: ny } = litNormal((b.x - a.x) / length, (b.y - a.y) / length);
    const inset = CABLE_SHEATH_WIDTH / 2 - width / 2;
    this.graphics.moveTo(a.x + nx * inset, a.y + ny * inset).lineTo(b.x + nx * inset, b.y + ny * inset);
    return true;
  }

  private drawFlowByComponent(
    style: EnergyLinkStyle,
    now: number,
    wx0: number,
    wy0: number,
    wx1: number,
    wy1: number,
  ): void {
    for (const component of this.flowComponents) {
      const stats = this.engine.getEnergyStatsForBuilding(component.id);
      const phase = classifyEnergyFlowPhase(stats);
      if (phase === 'inactive') continue;

      if (phase === 'surplus') {
        const consumerDots = this.drawFlowDotsOnDirectedSegments(
          component.directedToConsumers,
          style,
          now,
          wx0,
          wy0,
          wx1,
          wy1,
          0,
          0.95,
        );
        this.flowDotCountToConsumersLastFrame += consumerDots;
        this.flowDotCountLastFrame += consumerDots;

        const batteryDots = this.drawFlowDotsOnDirectedSegments(
          component.directedToBatteriesNonConsumerEdges,
          style,
          now,
          wx0,
          wy0,
          wx1,
          wy1,
          FLOW_DOT_SPACING * 0.5,
          0.62,
        );
        this.flowDotCountToBatteriesLastFrame += batteryDots;
        this.flowDotCountLastFrame += batteryDots;

        // If there are no non-consumer battery edges (e.g. simple producer-battery
        // network), fallback to direct battery-oriented pass.
        if (component.directedToBatteriesNonConsumerEdges.length === 0 && component.directedToConsumers.length === 0) {
          const fallbackBatteryDots = this.drawFlowDotsOnDirectedSegments(
            component.directedToBatteries,
            style,
            now,
            wx0,
            wy0,
            wx1,
            wy1,
            FLOW_DOT_SPACING * 0.5,
            0.62,
          );
          this.flowDotCountToBatteriesLastFrame += fallbackBatteryDots;
          this.flowDotCountLastFrame += fallbackBatteryDots;
        }
        continue;
      }

      const consumerFlowSegments =
        phase === 'discharging' ? component.directedDischargingToConsumers : component.directedToConsumers;
      const consumerDots = this.drawFlowDotsOnDirectedSegments(
        consumerFlowSegments,
        style,
        now,
        wx0,
        wy0,
        wx1,
        wy1,
        0,
        0.95,
      );
      this.flowDotCountToConsumersLastFrame += consumerDots;
      this.flowDotCountLastFrame += consumerDots;
    }
  }

  /** Pulse dots along the cables, from plug to plug the way the energy flows, in the shared Graphics. */
  private drawFlowDotsOnDirectedSegments(
    segments: readonly DirectedEnergyLinkSegment[],
    style: EnergyLinkStyle,
    now: number,
    wx0: number,
    wy0: number,
    wx1: number,
    wy1: number,
    phaseOffsetPx: number,
    alphaScale: number,
  ): number {
    let count = 0;
    const offset = ((now * FLOW_DOT_SPEED) + phaseOffsetPx) % FLOW_DOT_SPACING;
    const alpha = Math.min(1, style.alpha * alphaScale);

    for (const segment of segments) {
      let start = segment.fromPoint;
      let end = segment.toPoint;
      let target = this.graphics;
      if (Math.hypot(end.x - start.x, end.y - start.y) <= 0.001) {
        // A joint: the pulse crosses it from centre to centre, over the sprites.
        const line = this.jointLines.get(linkKey(segment));
        if (!line) continue;
        const lowFirst = segment.fromId < segment.toId;
        start = lowFirst ? line.low : line.high;
        end = lowFirst ? line.high : line.low;
        target = this.overlay;
      }
      const dx = end.x - start.x;
      const dy = end.y - start.y;
      const length = Math.hypot(dx, dy);
      if (length <= 0.001) continue;

      const ux = dx / length;
      const uy = dy / length;
      for (let d = offset; d < length; d += FLOW_DOT_SPACING) {
        const x = start.x + ux * d;
        const y = start.y + uy * d;

        if (x < wx0 || x > wx1 || y < wy0 || y > wy1) continue;

        target.circle(x, y, FLOW_DOT_RADIUS).fill({ color: PIXI.phosphor, alpha });
        count += 1;
        if (target === this.overlay) this.jointDotCountLastFrame += 1;
      }
    }

    return count;
  }

  /** Adds the dashes of a line to the overlay path; the caller strokes them. */
  private traceDashedLine(x0: number, y0: number, x1: number, y1: number): void {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const length = Math.hypot(dx, dy);
    if (length <= 0.001) return;

    const ux = dx / length;
    const uy = dy / length;
    let cursor = 0;

    while (cursor < length) {
      const dashEnd = Math.min(cursor + PREVIEW_DASH_LENGTH, length);
      const fromX = x0 + ux * cursor;
      const fromY = y0 + uy * cursor;
      const toX = x0 + ux * dashEnd;
      const toY = y0 + uy * dashEnd;
      this.overlay.moveTo(fromX, fromY).lineTo(toX, toY);
      cursor = dashEnd + PREVIEW_DASH_GAP;
    }
  }

  private syncMode(nextMode: EnergyLinkMode, now: number): void {
    if (nextMode === this.currentMode) return;

    const currentStyle = this.getCurrentStyle(now);
    this.currentMode = nextMode;
    this.fromStyle = currentStyle;
    this.toStyle = getEnergyLinkStyle(nextMode);
    this.transitionStartedAt = now;
  }

  private getCurrentStyle(now: number): EnergyLinkStyle {
    if (this.transitionStartedAt === null) {
      return this.toStyle;
    }

    const elapsed = now - this.transitionStartedAt;
    if (elapsed >= LINK_TRANSITION_MS) {
      this.transitionStartedAt = null;
      this.fromStyle = this.toStyle;
      return this.toStyle;
    }

    return interpolateEnergyLinkStyle(this.fromStyle, this.toStyle, easeOutCubic(elapsed / LINK_TRANSITION_MS));
  }
}

/** One key per link, whichever way it is oriented. */
function linkKey(segment: EnergyLinkSegment): string {
  return segment.fromId < segment.toId ? `${segment.fromId}:${segment.toId}` : `${segment.toId}:${segment.fromId}`;
}

/** Adds a plug (or its shadow, `size` px square) centred on `at`, turned to `angle`, to `target`. */
function layPlug(target: Graphics, texture: Texture, size: number, at: WorldPoint, angle: number): void {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  target.setTransform(cos, sin, -sin, cos, at.x, at.y).texture(texture, NO_TINT, -size / 2, -size / 2, size, size);
}

/** True when the segment's box meets the given box (world px). */
function segmentMeetsBox(segment: EnergyLinkSegment, x0: number, y0: number, x1: number, y1: number): boolean {
  const { fromPoint: a, toPoint: b } = segment;
  return Math.max(a.x, b.x) >= x0 && Math.min(a.x, b.x) <= x1 && Math.max(a.y, b.y) >= y0 && Math.min(a.y, b.y) <= y1;
}

/** The normal of a direction that faces the world light (against the shadow offset). */
function litNormal(ux: number, uy: number): { x: number; y: number } {
  const { dx, dy } = PIXI_WORLD.shadow;
  const nx = -uy;
  const ny = ux;
  return nx * dx + ny * dy > 0 ? { x: -nx, y: -ny } : { x: nx, y: ny };
}

function lerp(from: number, to: number, t: number): number {
  return from + (to - from) * t;
}

function interpolateColor(from: number, to: number, t: number): number {
  const fromR = (from >> 16) & 0xff;
  const fromG = (from >> 8) & 0xff;
  const fromB = from & 0xff;
  const toR = (to >> 16) & 0xff;
  const toG = (to >> 8) & 0xff;
  const toB = to & 0xff;

  return (
    (Math.round(lerp(fromR, toR, t)) << 16) |
    (Math.round(lerp(fromG, toG, t)) << 8) |
    Math.round(lerp(fromB, toB, t))
  );
}
