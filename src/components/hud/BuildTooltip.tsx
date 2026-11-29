import { Kicker, Title } from '@/components/ui';
import { CostList } from './CostList';
import type { CostLine } from '@/game/ui/costPresentation';

interface BuildTooltipProps {
  readonly hotkey: string;
  readonly title: string;
  readonly description: string;
  /** Null while the slot is locked or in sandbox: nothing to pay. */
  readonly cost: { readonly lines: readonly CostLine[]; readonly perSegment: boolean } | null;
  /** Why the slot is locked, when it is. */
  readonly lockedHint: string | null;
}

/** Content of the tooltip above a build-bar slot. */
export function BuildTooltip({ hotkey, title, description, cost, lockedHint }: BuildTooltipProps) {
  const short = cost?.lines.some((line) => line.missing > 0) ?? false;
  return (
    <div className="flex w-tooltip flex-col gap-1.5 whitespace-normal text-left">
      <Kicker tone="phosphor">Touche {hotkey}</Kicker>
      <Title as="p" size="tipTitle">
        {title}
      </Title>
      {description && <p data-part="description" className="text-body text-ink-muted">{description}</p>}
      {lockedHint !== null && <p className="text-body text-amber">{lockedHint}</p>}
      {cost && cost.lines.length > 0 && (
        <div className="flex items-baseline gap-2">
          <CostList
            lines={cost.lines}
            label={cost.perSegment ? `Coût par segment de ${title}` : `Coût de ${title}`}
          />
          {cost.perSegment && <span className="font-mono text-small text-ink-muted">par segment</span>}
        </div>
      )}
      {short && <p className="text-small text-amber">Ressources insuffisantes</p>}
    </div>
  );
}
