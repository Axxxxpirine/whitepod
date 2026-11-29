import { TILE_SIZE } from '../../constants';
import type { BeltTier } from '../../types';

/**
 * Belt rollers scroll by swapping pre-drawn frames: each frame shifts the
 * rollers by a quarter of their pitch, so four frames make one roller pitch and
 * loop seamlessly. One frame index per tier is shared by every moving belt.
 */
export const ROLLER_FRAMES = 4;

/** Distance between two rollers along a straight belt, in world px (four per tile, so runs tile seamlessly). */
export const ROLLER_PITCH = TILE_SIZE / 4;

/** How long each frame shows: fast belts roll faster. */
export const ROLLER_PERIOD_MS: Readonly<Record<BeltTier, number>> = { basic: 150, fast: 90 };

export function rollerFrame(nowMs: number, tier: BeltTier): number {
  return Math.floor(nowMs / ROLLER_PERIOD_MS[tier]) % ROLLER_FRAMES;
}
