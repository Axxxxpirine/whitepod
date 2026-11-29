/** Smallest text anywhere in the game, in CSS px, at every interface scale. */
export const MIN_TEXT_PX = 14;

/** 14 px minimum text over the 18 px largest token base, rounded up. */
export const MIN_EFFECTIVE_SCALE = 0.78;

/**
 * A type token's `px` at `scale`, floored at MIN_TEXT_PX: the canvas mirror of
 * the CSS `--text-<name>: max(14px, <px/16>rem)`.
 */
export function scaledTextPx(px: number, scale: number): number {
  return Math.max(MIN_TEXT_PX, px * scale);
}

/**
 * Room the HUD must have before the scale goes back up: without it, a HUD
 * right at the limit flips a hundredth up and down as it is measured again.
 */
export const RAISE_MARGIN = 0.01;

export interface EffectiveUiScaleInput {
  /** Scale chosen by the player. */
  readonly chosen: number;
  /** Scale currently applied to the document (the one the requirements were measured at). */
  readonly currentScale: number;
  /** Measured HUD size in CSS pixels at `currentScale`. */
  readonly requiredWidth: number;
  readonly requiredHeight: number;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
}

function floorToHundredth(value: number): number {
  return Math.floor(value * 100 + 1e-6) / 100;
}

/**
 * Largest scale at most `chosen` at which the HUD still fits the viewport.
 * Requirements scale linearly with the applied scale, so dividing by `currentScale`
 * makes the result independent of it and prevents feedback loops.
 */
export function computeEffectiveUiScale(input: EffectiveUiScaleInput): number {
  const { chosen, currentScale, requiredWidth, requiredHeight, viewportWidth, viewportHeight } =
    input;
  const sizes = [currentScale, requiredWidth, requiredHeight, viewportWidth, viewportHeight];
  if (sizes.some((size) => !Number.isFinite(size) || size <= 0)) return chosen;

  const fitting = Math.min(
    chosen,
    (currentScale * viewportWidth) / requiredWidth,
    (currentScale * viewportHeight) / requiredHeight,
  );
  return Math.min(chosen, Math.max(MIN_EFFECTIVE_SCALE, floorToHundredth(fitting)));
}

export interface SettleUiScaleInput extends EffectiveUiScaleInput {
  /** Effective scale in force now. */
  readonly previous: number;
}

/**
 * `computeEffectiveUiScale` with hysteresis around `previous`: it only goes
 * down when the HUD overflows the viewport at `previous`, and only goes up as
 * far as the HUD fits with RAISE_MARGIN to spare. A lower chosen scale is
 * followed at once.
 */
export function settleEffectiveUiScale(input: SettleUiScaleInput): number {
  const { previous, chosen, currentScale, requiredWidth, requiredHeight, viewportWidth, viewportHeight } = input;
  const fit = computeEffectiveUiScale(input);
  if (previous > chosen || !Number.isFinite(previous) || previous <= 0) return fit;
  if (fit < previous) {
    const atPrevious = previous / currentScale;
    const overflows = requiredWidth * atPrevious > viewportWidth || requiredHeight * atPrevious > viewportHeight;
    return overflows ? fit : previous;
  }
  if (fit > previous) {
    const roomy = computeEffectiveUiScale({
      ...input,
      viewportWidth: viewportWidth * (1 - RAISE_MARGIN),
      viewportHeight: viewportHeight * (1 - RAISE_MARGIN),
    });
    return Math.max(previous, roomy);
  }
  return previous;
}
