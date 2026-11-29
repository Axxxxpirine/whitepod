import type { Container } from 'pixi.js';
import { PIXI_WORLD } from '@/design/tokens';

/**
 * The world's one light: every object casts the same soft shadow, offset
 * down-right (DESIGN.md, world tokens). Bitmaps stay shadowless.
 *
 * Technique: each object gets a pre-rendered soft silhouette (black, blur baked
 * in once: `shadowRampLayers` for the procedural pieces, `shadowStamps` for the
 * bitmaps) laid out exactly like the object, in a shadow layer drawn under the
 * objects' layer. That layer is the `target` given here: it is shifted by the
 * shadow offset and faded to the shadow alpha as a whole. Per frame this costs
 * one batched quad per visible object and nothing else; a filter on the layer
 * would re-render the whole screen offscreen every frame (and measure the
 * bounds of every child), and one filter per sprite would break batching.
 *
 * Pixi applies the layer alpha per child, not once to the flattened layer, so
 * where two silhouettes overlap the ground darkens twice. Objects never overlap
 * each other, so their silhouettes only meet in their soft edges: a building's
 * edge against a neighbour's or a belt end's, cables side by side (6 px apart,
 * soft edges 4 px wide) or crossing, a plug on its cable's strip. Flattening
 * the layer once (an AlphaFilter, or a render texture redrawn on every camera
 * move) would remove these faint seams at the price of a full-screen pass per
 * frame: not worth it at 2 000 buildings.
 */
/** Silhouettes are painted black; the token sets how dark they fall (`shadow.alpha`). */
export const WORLD_SHADOW_COLOR = 0x000000;

/** Room left around a baked silhouette for its soft edge, in world px on each side. */
export const SHADOW_PAD = Math.ceil(PIXI_WORLD.shadow.blur);

export function applyWorldShadow(target: Container): void {
  const { dx, dy, alpha } = PIXI_WORLD.shadow;
  target.position.set(dx, dy);
  target.alpha = alpha;
  target.eventMode = 'none';
  target.interactiveChildren = false;
}

export interface ShadowRampLayer {
  /** How far this layer reaches past the object's edge (negative: inside it), in world px. */
  readonly spread: number;
  /** Opacity of this layer, painted over the wider ones. */
  readonly alpha: number;
}

/**
 * A soft edge drawn once as nested silhouettes, widest first: painted in order
 * with these opacities, they add up to a linear ramp from opaque `blur` px
 * inside the edge to clear `blur` px outside it.
 */
export function shadowRampLayers(blur: number = PIXI_WORLD.shadow.blur, steps = 8): readonly ShadowRampLayer[] {
  const layers: ShadowRampLayer[] = [];
  const band = (2 * blur) / steps;
  for (let k = 1; k <= steps; k++) {
    // After k layers the composite opacity is k / steps.
    layers.push({ spread: blur - (k - 0.5) * band, alpha: 1 / (steps - k + 1) });
  }
  return layers;
}

export interface ShadowStamp {
  /** Shift of this copy of the silhouette, in world px. */
  readonly dx: number;
  readonly dy: number;
  /** Its share of the coverage: the copies add up (blend `add`) to the full silhouette. */
  readonly alpha: number;
}

/**
 * The same soft edge for a bitmap, whose shape cannot be grown or shrunk like
 * a drawn piece: `steps` x `steps` copies of its silhouette, spread evenly over
 * a square of side 2 x `blur` and added together, give the bitmap blurred by
 * that box. Across a straight edge the coverage rises linearly from clear
 * `blur` px outside to opaque `blur` px inside, the ramp of `shadowRampLayers`.
 */
export function shadowStamps(blur: number = PIXI_WORLD.shadow.blur, steps = 6): readonly ShadowStamp[] {
  const stamps: ShadowStamp[] = [];
  const pitch = (2 * blur) / steps;
  const alpha = 1 / (steps * steps);
  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < steps; j++) {
      stamps.push({ dx: -blur + (i + 0.5) * pitch, dy: -blur + (j + 0.5) * pitch, alpha });
    }
  }
  return stamps;
}
