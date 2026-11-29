import {
  MINIMAP_FRAME_PADDING,
  MINIMAP_MARGIN,
  scaledMinimapLayout,
} from '@/game/renderer/minimapProjection';
import { useGameStore } from '@/store/useGameStore';
import { Panel } from '../ui';

/**
 * Console frame around the Pixi minimap. It sits above the canvas, so it is a
 * ring (a border the width of the padding) around a transparent `screen` well:
 * the map shows through and keeps its pointer events. Size and position come
 * from the same constants and the same UI scale as `MinimapRenderer`.
 */
export function MinimapFrame() {
  const scale = useGameStore((s) => s.effectiveUiScale);
  const { width, height } = scaledMinimapLayout(scale);
  const padding = MINIMAP_FRAME_PADDING * scale;

  return (
    <Panel
      aria-hidden="true"
      data-testid="minimap-frame"
      data-hud-zone="top-right"
      className="pointer-events-none absolute border-solid border-console bg-transparent bg-none"
      style={{
        top: MINIMAP_MARGIN * scale,
        right: MINIMAP_MARGIN * scale,
        width: width + padding * 2,
        height: height + padding * 2,
        borderWidth: padding,
      }}
    >
      <div className="size-full rounded-sm shadow-well" />
    </Panel>
  );
}
