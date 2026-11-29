import { useEffect, type RefObject } from 'react';
import { settleEffectiveUiScale } from '@/game/ui/uiScale';
import { useGameStore } from '@/store/useGameStore';

export interface UiScaleOptions {
  /**
   * Element(s) whose size changes should trigger a re-measure (window resize always does).
   * A getter is re-evaluated after every update, so zones that mount later get observed;
   * the first element is also watched for children being added or removed.
   */
  readonly observe: RefObject<HTMLElement | null> | (() => readonly (Element | null)[]);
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
 *
 * Measured once on mount, then at most once per animation frame whatever fired
 * (window resize, a zone resizing, zones mounting): a mutation is often seen by
 * both observers, and each measure is a forced layout.
 */
export function useUiScale({ observe, measure }: UiScaleOptions): void {
  const chosen = useGameStore((s) => s.uiScale);

  useEffect(() => {
    const update = () => {
      const size = measure();
      const { effectiveUiScale, setEffectiveUiScale } = useGameStore.getState();
      const next = size
        ? settleEffectiveUiScale({
            chosen,
            previous: effectiveUiScale,
            currentScale: readAppliedScale(),
            requiredWidth: size.width,
            requiredHeight: size.height,
            viewportWidth: window.innerWidth,
            viewportHeight: window.innerHeight,
          })
        : chosen;
      if (next !== effectiveUiScale) setEffectiveUiScale(next);
    };

    const targets = (): Element[] =>
      (typeof observe === 'function' ? observe() : [observe.current]).filter(
        (el): el is Element => el !== null,
      );
    const observed = new Set<Element>();
    let frame: number | null = null;
    const schedule = () => {
      if (frame !== null) return;
      frame = requestAnimationFrame(() => {
        frame = null;
        run();
      });
    };
    const observer = new ResizeObserver(schedule);
    const sync = () => {
      const current = new Set(targets());
      observed.forEach((el) => {
        if (!current.has(el)) {
          observer.unobserve(el);
          observed.delete(el);
        }
      });
      current.forEach((el) => {
        if (!observed.has(el)) {
          observer.observe(el);
          observed.add(el);
        }
      });
    };

    const run = () => {
      update();
      sync();
    };
    run();
    // Zones appear and disappear (the status panel needs an engine): a ResizeObserver cannot see
    // an element that was not there when it was set up.
    const root = targets()[0];
    const mutations = root ? new MutationObserver(schedule) : null;
    if (root) mutations?.observe(root, { childList: true, subtree: true });
    window.addEventListener('resize', schedule);
    return () => {
      if (frame !== null) cancelAnimationFrame(frame);
      observer.disconnect();
      mutations?.disconnect();
      window.removeEventListener('resize', schedule);
    };
  }, [chosen, observe, measure]);
}
