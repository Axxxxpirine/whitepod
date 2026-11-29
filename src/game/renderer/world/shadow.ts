import type { Container } from 'pixi.js';
import { PIXI_WORLD } from '@/design/tokens';

/**
 * The world's one light: every object casts the same soft shadow, offset
 * down-right (DESIGN.md, world tokens). Bitmaps stay shadowless.
 *
 * Technique: each object gets a pre-rendered soft silhouette (black, blur baked
 * in once, see `shadowRampLayers`) laid out exactly like the object, in a
 * shadow layer drawn under the objects' layer. That layer is the `target` given
 * here: it is shifted by the shadow offset and faded to the shadow alpha as a
 * whole. Per frame this costs one batched quad per visible object and nothing
 * else; a filter on the layer would re-render and blur the whole screen every
 * frame, and one filter per sprite would break batching.
 *
 * Silhouettes never overlap (each stays inside its own tile or footprint), so
 * the layer alpha, applied per sprite by Pixi, never darkens twice.
 */
/** Silhouettes are painted black; the token sets how dark they fall (`shadow.alpha`). */
export const WORLD_SHADOW_COLOR = 0x000000;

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
