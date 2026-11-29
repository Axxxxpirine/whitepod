import { useGameStore } from '@/store/useGameStore';
import { Panel } from '../ui';

/** Tile under the pointer. On its own so that moving the mouse does not re-render the whole HUD. */
export function CoordinatesChip() {
  const hoverTile = useGameStore((s) => s.hoverTile);
  if (!hoverTile) return null;
  return (
    <Panel className="inline-flex px-3 py-1.5 font-mono text-small tabular-nums text-ink-muted">
      x {hoverTile.x} · y {hoverTile.y}
    </Panel>
  );
}
