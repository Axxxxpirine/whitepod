import { resourceTypeLabel } from '@/game/data/buildingCatalog';
import { formatRate } from '@/game/ui/numberPresentation';
import type { ResourceMeta } from '@/game/ui/resourcePresentation';
import { HoverTooltip, Readout } from '../ui';

type ResourceReadoutProps = {
  resource: ResourceMeta;
  count: number;
  /** Net rate per minute. */
  rate: number;
};

/** One stock: sprite, count, and its net rate (amber when the stock is draining). */
export function ResourceReadout({ resource, count, rate }: ResourceReadoutProps) {
  const label = resourceTypeLabel(resource.type);
  return (
    <HoverTooltip content={label}>
      <div className="flex items-center gap-2">
        <img src={resource.sprite} className="size-8 object-contain" alt={label} />
        <Readout value={String(count)} size="data" />
        <Readout
          value={`${rate > 0 ? '+' : ''}${formatRate(rate)}`}
          size="small"
          tone={rate < 0 ? 'amber' : rate > 0 ? 'phosphor' : 'default'}
          className={rate === 0 ? 'text-ink-muted' : undefined}
        />
      </div>
    </HoverTooltip>
  );
}
