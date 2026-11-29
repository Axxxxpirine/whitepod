import { Container, Sprite, type Application, type Texture } from 'pixi.js';
import { createWorldLayer } from './worldLayer';
import { TILE_SIZE } from '../constants';
import { beltTierOf, getBuildingType, isBeltTypeId } from '../data/buildingCatalog';
import { worldSideOf } from '../data/ConnectionRegistry';
import type { GameEngine } from '../engine/GameEngine';
import { Direction, PortKind, type BeltTier, type Building, type BuildingId } from '../types';
import type { VisibleTileRange } from '../engine/Viewport';
import { rollerFrame } from './world/beltRollers';
import { applyWorldShadow } from './world/shadow';
import type { BeltPieceShape, WorldTextures } from './world/worldTextures';
import { PIXI } from '@/design/tokens';

/** A run at its capacity (DESIGN.md: amber means "not enough"). */
const SATURATED_TINT = PIXI.amber;
const NO_TINT = 0xffffff;
const TIERS: readonly BeltTier[] = ['basic', 'fast'];
const QUARTER_TURN = Math.PI / 2;

function culledRange(out: { x0: number; y0: number; x1: number; y1: number }, range: VisibleTileRange): void {
  out.x0 = range.x0;
  out.y0 = range.y0;
  out.x1 = range.x1;
  out.y1 = range.y1;
}

export interface BeltPieceLayout {
  readonly shape: BeltPieceShape;
  /** Clockwise quarter turns, applied after the mirror. */
  readonly quarterTurns: number;
  /** Flipped top to bottom (a counterclockwise turn drawn from the clockwise corner). */
  readonly mirrored: boolean;
}

/**
 * Which piece shows a belt whose flow enters on `inSide` and leaves on
 * `outSide`, and how to turn it. The canonical pieces enter on the West; the
 * straight one leaves on the East, the corner one on the South.
 */
export function beltPieceLayout(inSide: Direction, outSide: Direction): BeltPieceLayout {
  const quarterTurns = (inSide - Direction.West + 4) % 4;
  if (outSide === (inSide + 2) % 4) return { shape: 'straight', quarterTurns, mirrored: false };
  return { shape: 'corner', quarterTurns, mirrored: outSide !== (inSide + 3) % 4 };
}

/** Everything a belt looks like, worked out when the belts change, never per frame. */
interface BeltPiece {
  readonly id: BuildingId;
  readonly tileX: number;
  readonly tileY: number;
  readonly tier: BeltTier;
  readonly layout: BeltPieceLayout;
  readonly tint: number;
  /** Ends of the run: sides that meet a building or nothing rather than another belt. */
  readonly capSides: readonly Direction[];
}

interface VisibleBelt {
  readonly piece: BeltPiece;
  /** Roller frames of the belt's piece and tier. */
  readonly frames: readonly Texture[];
  readonly shadow: Sprite;
  readonly body: Sprite;
  readonly caps: readonly Sprite[];
}

export interface BeltRendererOptions {
  readonly textures: WorldTextures;
  /** Belts whose run carries items (`BeltFlowAnimator.getMovingBeltIds`): only their rollers turn. */
  readonly movingBeltIds: () => ReadonlySet<BuildingId>;
  /** Clock of the rollers, in ms. */
  readonly now?: () => number;
}

/**
 * Belts as pieces of the world: pooled sprites for the belts in view, each
 * showing the straight or corner piece of its tier, turned to its flow, over
 * its soft shadow, with end caps where a run meets a building.
 *
 * Per frame, the only work is swapping the roller frame of the moving belts in
 * view, and only when their tier's shared frame changes (every 90 to 150 ms).
 * Pieces are worked out again only when a belt is built, removed, upgraded,
 * reconnected or changes saturation; sprites are picked again only when the
 * visible tile range changes.
 */
export class BeltRenderer {
  private readonly beltContainer: Container;
  private readonly shadowLayer: Container;
  private readonly pieceLayer: Container;
  private readonly capLayer: Container;
  private readonly engine: GameEngine;
  private readonly textures: WorldTextures;
  private readonly getMovingBeltIds: () => ReadonlySet<BuildingId>;
  private readonly now: () => number;
  private readonly unsubscribeEngine: () => void;
  private pieces: BeltPiece[] = [];
  private readonly visibleBelts: Map<BuildingId, VisibleBelt> = new Map();
  /** Hidden sprites kept in their layer, per layer: no reparenting when the camera moves. */
  private readonly pools: Map<Container, Sprite[]> = new Map();
  /** Moving belts in view, per tier: the only ones touched when a frame changes. */
  private readonly movingByTier: Record<BeltTier, Set<VisibleBelt>> = { basic: new Set(), fast: new Set() };
  private readonly shownFrame: Record<BeltTier, number> = { basic: 0, fast: 0 };
  private shownMoving: ReadonlySet<BuildingId> = new Set();
  private worldDirty = true;
  private lastDrawnKey: string | null = null;
  private visibleDirty = true;
  /** The tile range the sprites were picked for. */
  private readonly culled = { x0: 0, y0: 0, x1: -1, y1: -1 };

  constructor(app: Application, engine: GameEngine, options: BeltRendererOptions) {
    this.engine = engine;
    this.textures = options.textures;
    this.getMovingBeltIds = options.movingBeltIds;
    this.now = options.now ?? (() => performance.now());
    this.beltContainer = createWorldLayer();
    this.shadowLayer = new Container();
    applyWorldShadow(this.shadowLayer);
    this.pieceLayer = new Container();
    this.capLayer = new Container();
    this.beltContainer.addChild(this.shadowLayer, this.pieceLayer, this.capLayer);
    app.stage.addChild(this.beltContainer);
    this.unsubscribeEngine = engine.subscribe((kind) => {
      if (kind === 'world') this.worldDirty = true;
    });
  }

  render(): void {
    const { viewport } = this.engine;

    this.beltContainer.x = -viewport.centerX * viewport.zoom + viewport.screenWidth / 2;
    this.beltContainer.y = -viewport.centerY * viewport.zoom + viewport.screenHeight / 2;
    this.beltContainer.scale.set(viewport.zoom);

    if (this.worldDirty) {
      // The simulation notifies on every extraction beat: belts only look
      // different when one is built, removed, upgraded, reconnected or changes saturation.
      const saturatedSegments = this.engine.getSaturatedBeltSegments();
      const drawnKey = `${this.engine.buildings.revision}:${this.engine.connections.version}:${saturatedSegments.join(',')}`;
      this.worldDirty = false;
      if (drawnKey !== this.lastDrawnKey) {
        this.lastDrawnKey = drawnKey;
        this.rebuildPieces(new Set(saturatedSegments));
      }
    }

    const moving = this.getMovingBeltIds();
    const now = this.now();
    if (moving !== this.shownMoving) {
      this.shownMoving = moving;
      for (const tier of TIERS) this.shownFrame[tier] = rollerFrame(now, tier);
      this.sortMoving();
    } else {
      for (const tier of TIERS) {
        const frame = rollerFrame(now, tier);
        if (frame === this.shownFrame[tier]) continue;
        this.shownFrame[tier] = frame;
        for (const belt of this.movingByTier[tier]) belt.body.texture = belt.frames[frame]!;
      }
    }

    // Belts coming into view take the current frames (`show`).
    const range = this.engine.getVisibleTiles();
    const culled = this.culled;
    if (
      this.visibleDirty ||
      range.x0 !== culled.x0 ||
      range.y0 !== culled.y0 ||
      range.x1 !== culled.x1 ||
      range.y1 !== culled.y1
    ) {
      this.cull(range);
    }
  }

  destroy(): void {
    this.unsubscribeEngine();
    this.beltContainer.destroy({ children: true });
    this.visibleBelts.clear();
    this.pools.clear();
    this.movingByTier.basic.clear();
    this.movingByTier.fast.clear();
    this.pieces = [];
  }

  private rebuildPieces(saturated: ReadonlySet<BuildingId>): void {
    const buildings = this.engine.getBuildings();
    const pieces: BeltPiece[] = [];
    for (const building of buildings.values()) {
      const piece = this.pieceOf(building, saturated.has(building.id));
      if (piece) pieces.push(piece);
    }
    this.pieces = pieces;
    // Every sprite shows an old piece: they are all picked again.
    for (const [id, belt] of this.visibleBelts) this.release(id, belt);
    this.visibleDirty = true;
  }

  private pieceOf(building: Building, saturated: boolean): BeltPiece | null {
    const tier = beltTierOf(building.typeId);
    const type = tier ? getBuildingType(building.typeId) : undefined;
    if (!tier || !type) return null;
    const input = type.ports.find((port) => port.kind === PortKind.Input);
    const output = type.ports.find((port) => port.kind === PortKind.Output);
    if (!input || !output) return null;

    const inSide = worldSideOf(input, building.rotation);
    const outSide = worldSideOf(output, building.rotation);
    let upstreamBelt = false;
    let downstreamBelt = false;
    for (const connection of this.engine.getConnectionsOf(building.id)) {
      if (connection.to.building === building.id && connection.to.port === input.id) {
        upstreamBelt = this.isBelt(connection.from.building);
      } else if (connection.from.building === building.id && connection.from.port === output.id) {
        downstreamBelt = this.isBelt(connection.to.building);
      }
    }
    const capSides: Direction[] = [];
    if (!upstreamBelt) capSides.push(inSide);
    if (!downstreamBelt) capSides.push(outSide);

    return {
      id: building.id,
      tileX: building.origin.x,
      tileY: building.origin.y,
      tier,
      layout: beltPieceLayout(inSide, outSide),
      tint: saturated ? SATURATED_TINT : NO_TINT,
      capSides,
    };
  }

  private isBelt(id: BuildingId): boolean {
    const building = this.engine.getBuildings().get(id);
    return building !== undefined && isBeltTypeId(building.typeId);
  }

  /** Sprites for the belts in `range`, released for the others. */
  private cull(range: VisibleTileRange): void {
    const inRange = (piece: BeltPiece) =>
      piece.tileX >= range.x0 && piece.tileX <= range.x1 && piece.tileY >= range.y0 && piece.tileY <= range.y1;
    for (const [id, belt] of this.visibleBelts) {
      if (!inRange(belt.piece)) this.release(id, belt);
    }
    for (const piece of this.pieces) {
      if (inRange(piece) && !this.visibleBelts.has(piece.id)) this.show(piece);
    }
    culledRange(this.culled, range);
    this.visibleDirty = false;
  }

  private show(piece: BeltPiece): void {
    const { layout, tier } = piece;
    const frames = (layout.shape === 'straight' ? this.textures.beltStraight : this.textures.beltCorner)[tier];
    const shadow = this.place(this.shadowLayer, this.textures.beltShadow[layout.shape], piece, layout.quarterTurns, layout.mirrored, NO_TINT);
    const body = this.place(this.pieceLayer, frames[0]!, piece, layout.quarterTurns, layout.mirrored, piece.tint);
    // The canonical end cap closes the East edge.
    const caps = piece.capSides.map((side) =>
      this.place(this.capLayer, this.textures.beltEnd[tier], piece, (side - Direction.East + 4) % 4, false, piece.tint),
    );
    const belt: VisibleBelt = { piece, frames, shadow, body, caps };
    if (this.shownMoving.has(piece.id)) {
      this.movingByTier[tier].add(belt);
      body.texture = frames[this.shownFrame[tier]]!;
    }
    this.visibleBelts.set(piece.id, belt);
  }

  private place(
    layer: Container,
    texture: Texture,
    piece: BeltPiece,
    quarterTurns: number,
    mirrored: boolean,
    tint: number,
  ): Sprite {
    let sprite = this.pools.get(layer)?.pop();
    if (!sprite) {
      sprite = new Sprite();
      sprite.anchor.set(0.5);
      layer.addChild(sprite);
    }
    sprite.texture = texture;
    sprite.position.set((piece.tileX + 0.5) * TILE_SIZE, (piece.tileY + 0.5) * TILE_SIZE);
    sprite.rotation = quarterTurns * QUARTER_TURN;
    sprite.scale.set(1, mirrored ? -1 : 1);
    sprite.tint = tint;
    sprite.visible = true;
    return sprite;
  }

  private release(id: BuildingId, belt: VisibleBelt): void {
    this.hide(this.shadowLayer, belt.shadow);
    this.hide(this.pieceLayer, belt.body);
    for (const cap of belt.caps) this.hide(this.capLayer, cap);
    this.movingByTier[belt.piece.tier].delete(belt);
    this.visibleBelts.delete(id);
  }

  private hide(layer: Container, sprite: Sprite): void {
    sprite.visible = false;
    let pool = this.pools.get(layer);
    if (!pool) {
      pool = [];
      this.pools.set(layer, pool);
    }
    pool.push(sprite);
  }

  /** Splits the belts in view into moving ones (current frame of their tier) and still ones (frame 0). */
  private sortMoving(): void {
    this.movingByTier.basic.clear();
    this.movingByTier.fast.clear();
    for (const [id, belt] of this.visibleBelts) {
      const { tier } = belt.piece;
      if (this.shownMoving.has(id)) {
        this.movingByTier[tier].add(belt);
        belt.body.texture = belt.frames[this.shownFrame[tier]]!;
      } else {
        belt.body.texture = belt.frames[0]!;
      }
    }
  }
}
