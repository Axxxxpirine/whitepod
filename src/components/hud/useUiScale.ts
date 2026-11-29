import { useEffect, type RefObject } from 'react';
import { computeEffectiveUiScale } from '@/game/ui/uiScale';
import { useGameStore } from '@/store/useGameStore';

export interface UiScaleOptions {
  /** Element whose size changes should trigger a re-measure (window resize always does). */
  readonly observe: RefObject<HTMLElement | null>;
  /**
   * The HUD's natural content size in CSS pixels at the scale currently applied,
   * or null when it is not mounted. It MUST NOT depend on the viewport size
   * (measure shrink-wrapped content, e.g. `width: max-content` rows and stacked
   * column heights, never a viewport-filling root): otherwise the result would
   * be biased and the scale could not recover when the window grows.
   */
  readonly measure: () => { width: number; height: number } | null;
}

/** Scale applied to the document right now (the one `measure` was taken at). */
function readAppliedScale(): number {
  const raw = getComputedStyle(document.documentElement).getPropertyValue('--ui-scale');
  const value = Number.parseFloat(raw);
  return Number.isFinite(value) && value > 0 ? value : 1;
}

/**
 * Lowers the effective UI scale below the chosen one when the HUD no longer fits
 * the window. Only writes the store; `App` is the single writer of `--ui-scale`.
 */
export function useUiScale({ observe, measure }: UiScaleOptions): void {
  const chosen = useGameStore((s) => s.uiScale);

  useEffect(() => {
    const update = () => {
      const size = measure();
      const next = size
        ? computeEffectiveUiScale({
            chosen,
            currentScale: readAppliedScale(),
            requiredWidth: size.width,
            requiredHeight: size.height,
            viewportWidth: window.innerWidth,
            viewportHeight: window.innerHeight,
          })
        : chosen;
      const { effectiveUiScale, setEffectiveUiScale } = useGameStore.getState();
      if (next !== effectiveUiScale) setEffectiveUiScale(next);
    };

    update();
    const observer = new ResizeObserver(update);
    if (observe.current) observer.observe(observe.current);
    window.addEventListener('resize', update);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [chosen, observe, measure]);
}
