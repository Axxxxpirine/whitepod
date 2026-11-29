import { useMemo } from 'react';
import { getBuildingType } from '@/game/data/buildingCatalog';
import { useGameStore } from '@/store/useGameStore';
import { Kicker } from '../ui';

/** While the link tool is active: the building the next link starts from. */
export function EnergyLinkSource() {
  const engine = useGameStore((s) => s.engine);
  const active = useGameStore((s) => s.selectedTool.kind === 'energy_link');
  const pendingSource = useGameStore((s) => s.pendingEnergyLinkSource);

  const name = useMemo(() => {
    if (!engine || pendingSource === null) return null;
    const source = engine.getBuildings().get(pendingSource);
    return source ? (getBuildingType(source.typeId)?.name ?? null) : null;
  }, [engine, pendingSource]);

  if (!active) return null;
  return (
    <span className="inline-flex items-center gap-2 px-1">
      <Kicker>Source</Kicker>
      <span className="font-mono text-small tabular-nums text-ink">{name ?? '-'}</span>
    </span>
  );
}
