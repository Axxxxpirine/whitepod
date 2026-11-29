import { Graphics, RenderTexture, type Renderer, type Texture } from 'pixi.js';
import { TILE_SIZE } from '../../constants';
import type { BeltTier } from '../../types';
import { PIXI_WORLD } from '@/design/tokens';
import { ROLLER_FRAMES, ROLLER_PITCH } from './beltRollers';
import { CABLE_SHEATH_WIDTH } from './cableGeometry';
import { WORLD_SHADOW_COLOR, shadowRampLayers } from './shadow';

/**
 * Procedural world textures (belts, plugs), drawn once from the world tokens
 * when the renderer starts: no image files to keep in step with the tokens.
 *
 * Pieces are drawn in a TILE_SIZE box and baked at WORLD_TEXTURE_RESOLUTION
 * texels per world px (128 texels per tile), with mipmaps: crisp up to zoom 2
 * on a 2x screen, no shimmer of the rollers when zoomed out.
 *
 * Canonical orientations (BeltRenderer turns and mirrors them):
 * - straight: enters on the West edge, leaves on the East edge;
 * - corner: enters on the West edge, leaves on the South edge, rollers fanned
 *   around the South-West corner, outer rail rounded;
 * - end cap: closes the East edge.
 */
export const WORLD_TEXTURE_RESOLUTION = 4;

export type BeltPieceShape = 'straight' | 'corner';

export interface WorldTextures {
  /** `[tier][frame]`, ROLLER_FRAMES frames a quarter roller pitch apart. */
  readonly beltStraight: Readonly<Record<BeltTier, readonly Texture[]>>;
  readonly beltCorner: Readonly<Record<BeltTier, readonly Texture[]>>;
  readonly beltEnd: Readonly<Record<BeltTier, Texture>>;
  /** Soft black silhouettes of the pieces, for the shadow layer (see `applyWorldShadow`). */
  readonly beltShadow: Readonly<Record<BeltPieceShape, Texture>>;
  /** Energy cable plug, laid at both ends of a cable along its axis. */
  readonly plug: Texture;
  /**
   * Soft silhouette of a length of cable, for the shadow layer: the cable's
   * axis runs along x through the middle, the texture is uniform along it, so
   * it stretches to any cable length.
   */
  readonly cableShadow: Texture;
  destroy(): void;
}

/** Draws one piece into a `width` x `height` world px box and returns it as a texture. */
export type BakeTexture = (draw: (graphics: Graphics) => void, width: number, height: number) => Texture;

const TIERS: readonly BeltTier[] = ['basic', 'fast'];
const W = PIXI_WORLD;
/** World px per px of the 32 px reference tile the mockup values are scaled to. */
const U = TILE_SIZE / 32;

// Chassis across the flow: an 8 px margin per side at 64 px in the mockup.
const BAND_TOP = 4 * U;
const BAND_BOTTOM = TILE_SIZE - 4 * U;
const RAIL_WIDTH = 4.5 * U;
const ROLLER_BODY_WIDTH = 5 * U;
const ROLLER_LIP_WIDTH = 1 * U;
const RIVET_RADIUS = 0.8 * U;
const RIVET_DEPTH = 2.5 * U;
const CAP_WIDTH = 3.5 * U;
/** Corner radii around the pivot: the band's inner and outer edges. */
const CORNER_INNER = BAND_TOP;
const CORNER_OUTER = BAND_BOTTOM;
/** A whole number of rollers per corner, so the roller phase carries on into the next straight piece. */
const CORNER_ROLLERS = 3;
const QUARTER = Math.PI / 2;
export const PLUG_SIZE = 12 * U;
/** Height of the cable shadow strip: the sheath plus its soft edge on both sides. */
export const CABLE_SHADOW_HEIGHT = CABLE_SHEATH_WIDTH + 2 * PIXI_WORLD.shadow.blur;

/** Mixes two colours, `t` of `a` and the rest of `b`. */
function mix(a: number, b: number, t: number): number {
  const channel = (shift: number) =>
    Math.round(((a >> shift) & 0xff) * t + ((b >> shift) & 0xff) * (1 - t)) << shift;
  return channel(16) | channel(8) | channel(0);
}

// Derived shades of the mockup (rollers #2C2A25, rail inner shade #24231F), from the tokens.
const ROLLER_BODY = mix(W.beltRail, W.beltBed, 0.6);
const RAIL_SHADE = mix(W.beltRail, W.beltBed, 0.5);

interface RailStripe {
  readonly from: number;
  readonly to: number;
  readonly color: number;
}

/** A rail seen from its outer edge inward. Fast belts get the bright trim on both edges. */
function railProfile(tier: BeltTier): readonly RailStripe[] {
  const edge = tier === 'fast' ? W.beltFastTrim : W.beltRailHighlight;
  const lip = tier === 'fast' ? W.beltRailHighlight : RAIL_SHADE;
  return [
    { from: 0, to: 1.5 * U, color: edge },
    { from: 1.5 * U, to: 3.5 * U, color: W.beltRail },
    { from: 3.5 * U, to: RAIL_WIDTH, color: lip },
  ];
}

const rivetColor = (tier: BeltTier) => (tier === 'fast' ? W.beltFastTrim : W.beltRailHighlight);

/** Polygon of the ring sector between radii r0 < r1 and angles a0 < a1 (screen angles, y down). */
export function annularSector(cx: number, cy: number, r0: number, r1: number, a0: number, a1: number): number[] {
  const steps = Math.max(2, Math.ceil(((a1 - a0) / QUARTER) * 24));
  const points: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    points.push(cx + r1 * Math.cos(a), cy + r1 * Math.sin(a));
  }
  for (let i = steps; i >= 0; i--) {
    const a = a0 + ((a1 - a0) * i) / steps;
    points.push(cx + r0 * Math.cos(a), cy + r0 * Math.sin(a));
  }
  return points;
}

/** A full-height span of the bed, clipped to the tile along the flow. */
function bedSpan(g: Graphics, x0: number, x1: number, y: number, height: number, color: number): void {
  const from = Math.max(0, x0);
  const to = Math.min(TILE_SIZE, x1);
  if (to > from) g.rect(from, y, to - from, height).fill(color);
}

function drawStraight(g: Graphics, tier: BeltTier, frame: number): void {
  g.rect(0, BAND_TOP, TILE_SIZE, BAND_BOTTOM - BAND_TOP).fill(W.beltBed);

  const bedTop = BAND_TOP + RAIL_WIDTH;
  const bedHeight = BAND_BOTTOM - BAND_TOP - 2 * RAIL_WIDTH;
  const shift = (frame * ROLLER_PITCH) / ROLLER_FRAMES;
  for (let x = shift - ROLLER_PITCH; x < TILE_SIZE; x += ROLLER_PITCH) {
    bedSpan(g, x, x + ROLLER_BODY_WIDTH, bedTop, bedHeight, ROLLER_BODY);
    bedSpan(g, x + ROLLER_PITCH - ROLLER_LIP_WIDTH, x + ROLLER_PITCH, bedTop, bedHeight, W.beltRail);
  }

  // Rails: outer edges on the band's edges, profile running inward.
  for (const stripe of railProfile(tier)) {
    g.rect(0, BAND_TOP + stripe.from, TILE_SIZE, stripe.to - stripe.from).fill(stripe.color);
    g.rect(0, BAND_BOTTOM - stripe.to, TILE_SIZE, stripe.to - stripe.from).fill(stripe.color);
  }
  for (let x = TILE_SIZE / 8; x < TILE_SIZE; x += TILE_SIZE / 2) {
    g.circle(x, BAND_TOP + RIVET_DEPTH, RIVET_RADIUS).fill(rivetColor(tier));
    g.circle(x, BAND_BOTTOM - RIVET_DEPTH, RIVET_RADIUS).fill(rivetColor(tier));
  }
}

function drawCorner(g: Graphics, tier: BeltTier, frame: number): void {
  // Pivot on the South-West corner: the West edge is at angle -90°, the South edge at 0°.
  const cx = 0;
  const cy = TILE_SIZE;
  const start = -QUARTER;
  const end = 0;
  g.poly(annularSector(cx, cy, CORNER_INNER, CORNER_OUTER, start, end)).fill(W.beltBed);

  const pitch = QUARTER / CORNER_ROLLERS;
  const bodyAngle = pitch * (ROLLER_BODY_WIDTH / ROLLER_PITCH);
  const lipAngle = pitch * (ROLLER_LIP_WIDTH / ROLLER_PITCH);
  const rollerInner = CORNER_INNER + RAIL_WIDTH;
  const rollerOuter = CORNER_OUTER - RAIL_WIDTH;
  const sector = (a0: number, a1: number, color: number) => {
    const from = Math.max(start, a0);
    const to = Math.min(end, a1);
    if (to > from) g.poly(annularSector(cx, cy, rollerInner, rollerOuter, from, to)).fill(color);
  };
  const shift = (frame * pitch) / ROLLER_FRAMES;
  for (let a = start + shift - pitch; a < end; a += pitch) {
    sector(a, a + bodyAngle, ROLLER_BODY);
    sector(a + pitch - lipAngle, a + pitch, W.beltRail);
  }

  // The outer rail's edge is the band's outer radius, the inner rail's its inner radius,
  // so both meet the straight piece's rails stripe for stripe.
  for (const stripe of railProfile(tier)) {
    g.poly(annularSector(cx, cy, CORNER_OUTER - stripe.to, CORNER_OUTER - stripe.from, start, end)).fill(stripe.color);
    g.poly(annularSector(cx, cy, CORNER_INNER + stripe.from, CORNER_INNER + stripe.to, start, end)).fill(stripe.color);
  }
  const rivet = (radius: number, fraction: number) => {
    const a = start + QUARTER * fraction;
    g.circle(cx + radius * Math.cos(a), cy + radius * Math.sin(a), RIVET_RADIUS).fill(rivetColor(tier));
  };
  for (const fraction of [1 / 6, 1 / 2, 5 / 6]) rivet(CORNER_OUTER - RIVET_DEPTH, fraction);
  rivet(CORNER_INNER + RIVET_DEPTH, 1 / 2);
}

function drawEndCap(g: Graphics, tier: BeltTier): void {
  const x = TILE_SIZE - CAP_WIDTH;
  g.rect(x, BAND_TOP, CAP_WIDTH, BAND_BOTTOM - BAND_TOP).fill(W.beltRail);
  g.rect(x, BAND_TOP, ROLLER_LIP_WIDTH, BAND_BOTTOM - BAND_TOP).fill(railProfile(tier)[0]!.color);
  g.rect(TILE_SIZE - ROLLER_LIP_WIDTH, BAND_TOP, ROLLER_LIP_WIDTH, BAND_BOTTOM - BAND_TOP).fill(RAIL_SHADE);
  g.circle(x + CAP_WIDTH / 2, BAND_TOP + RIVET_DEPTH, RIVET_RADIUS).fill(rivetColor(tier));
  g.circle(x + CAP_WIDTH / 2, BAND_BOTTOM - RIVET_DEPTH, RIVET_RADIUS).fill(rivetColor(tier));
}

function drawStraightShadow(g: Graphics): void {
  // Hard along the flow (the silhouette runs edge to edge), soft across it:
  // the shadows of a run join without seams.
  for (const { spread, alpha } of shadowRampLayers()) {
    g.rect(0, BAND_TOP - spread, TILE_SIZE, BAND_BOTTOM - BAND_TOP + 2 * spread).fill({ color: WORLD_SHADOW_COLOR, alpha });
  }
}

function drawCornerShadow(g: Graphics): void {
  for (const { spread, alpha } of shadowRampLayers()) {
    const inner = Math.max(0, CORNER_INNER - spread);
    g.poly(annularSector(0, TILE_SIZE, inner, CORNER_OUTER + spread, -QUARTER, 0)).fill({
      color: WORLD_SHADOW_COLOR,
      alpha,
    });
  }
}

function drawCableShadow(g: Graphics): void {
  const middle = CABLE_SHADOW_HEIGHT / 2;
  for (const { spread, alpha } of shadowRampLayers()) {
    const half = CABLE_SHEATH_WIDTH / 2 + spread;
    g.rect(0, middle - half, TILE_SIZE, 2 * half).fill({ color: WORLD_SHADOW_COLOR, alpha });
  }
}

function drawPlug(g: Graphics): void {
  const inset = 1 * U;
  g.roundRect(inset, 2 * U, PLUG_SIZE - 2 * inset, 8 * U, 2 * U).fill(W.plugBody);
  g.rect(2 * inset, 2.5 * U, PLUG_SIZE - 4 * inset, 1 * U).fill(W.beltRailHighlight);
  g.rect(3.5 * U, 6 * U, 1.5 * U, 3 * U).fill(W.beltBed);
  g.rect(7 * U, 6 * U, 1.5 * U, 3 * U).fill(W.beltBed);
}

/** Builds every world texture with `bake` (the GPU one in the game, a stand-in in tests). */
export function assembleWorldTextures(bake: BakeTexture): WorldTextures {
  const all: Texture[] = [];
  const make = (draw: (graphics: Graphics) => void, width = TILE_SIZE, height = TILE_SIZE) => {
    const texture = bake(draw, width, height);
    all.push(texture);
    return texture;
  };
  const frames = (draw: (g: Graphics, tier: BeltTier, frame: number) => void) =>
    Object.fromEntries(
      TIERS.map((tier) => [
        tier,
        Array.from({ length: ROLLER_FRAMES }, (_, frame) => make((g) => draw(g, tier, frame))),
      ]),
    ) as Record<BeltTier, Texture[]>;

  return {
    beltStraight: frames(drawStraight),
    beltCorner: frames(drawCorner),
    beltEnd: Object.fromEntries(TIERS.map((tier) => [tier, make((g) => drawEndCap(g, tier))])) as Record<
      BeltTier,
      Texture
    >,
    beltShadow: { straight: make(drawStraightShadow), corner: make(drawCornerShadow) },
    plug: make(drawPlug, PLUG_SIZE, PLUG_SIZE),
    cableShadow: make(drawCableShadow, TILE_SIZE, CABLE_SHADOW_HEIGHT),
    destroy() {
      for (const texture of all) texture.destroy(true);
      all.length = 0;
    },
  };
}

/** Draws the world textures on the GPU. Call once after `app.init`. */
export function buildWorldTextures(renderer: Renderer): WorldTextures {
  return assembleWorldTextures((draw, width, height) => {
    const graphics = new Graphics();
    draw(graphics);
    const texture = RenderTexture.create({
      width,
      height,
      resolution: WORLD_TEXTURE_RESOLUTION,
      antialias: true,
      autoGenerateMipmaps: true,
    });
    renderer.render({ container: graphics, target: texture, clear: true, clearColor: [0, 0, 0, 0] });
    texture.source.updateMipmaps();
    graphics.destroy();
    return texture;
  });
}
