import { useEffect, type RefObject } from 'react';
import { computeEffectiveUiScale } from '@/game/ui/uiScale';
import { useGameStore } from '@/store/useGameStore';

/** Space the HUD keeps clear on each side of its bottom row, in CSS pixels at scale 1. */
const SIDE_GUTTER_PX = 16;

/** Applies `--ui-scale` and lowers it below the chosen value when the HUD no longer fits. */
export function useUiScale(hudRootRef: RefObject<HTMLElement | null>): void {
  const chosen = useGameStore((s) => s.uiScale);

  useEffect(() => {
    const root = document.documentElement;

    const apply = () => {
      const { effectiveUiScale: current, setEffectiveUiScale } = useGameStore.getState();
      const hud = hudRootRef.current;
      const next = hud
        ? computeEffectiveUiScale({
            chosen,
            currentScale: current,
            requiredWidth: hud.scrollWidth + 2 * SIDE_GUTTER_PX * current,
            requiredHeight: hud.scrollHeight,
            viewportWidth: window.innerWidth,
            viewportHeight: window.innerHeight,
          })
        : chosen;
      root.style.setProperty('--ui-scale', String(next));
      if (next !== current) setEffectiveUiScale(next);
    };

    apply();
    const observer = new ResizeObserver(apply);
    if (hudRootRef.current) observer.observe(hudRootRef.current);
    window.addEventListener('resize', apply);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', apply);
    };
  }, [chosen, hudRootRef]);
}
