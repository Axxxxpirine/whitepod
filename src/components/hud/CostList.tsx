import { cn } from '@/lib/utils';
import { costText, type CostLine } from '@/game/ui/costPresentation';

interface CostListProps {
  readonly lines: readonly CostLine[];
  /** `compact` fits under a hotbar slot: smaller sprites and digits, colour inherited. */
  readonly size?: 'compact' | 'regular';
  /** Read before the amounts by assistive tech, e.g. "Coût" or "Coût du tracé". */
  readonly label?: string;
  /** Purely visual repeat of a cost read elsewhere: hidden from assistive tech. */
  readonly decorative?: boolean;
  readonly className?: string;
}

/**
 * Construction cost as resource sprites and mono amounts. A line the global
 * stock cannot cover turns amber ("not enough").
 */
export function CostList({ lines, size = 'regular', label = 'Coût', decorative = false, className }: CostListProps) {
  if (lines.length === 0) return null;
  const compact = size === 'compact';
  const short = lines.some((line) => line.missing > 0);

  return (
    <span
      {...(decorative
        ? { 'aria-hidden': true }
        : { role: 'group', 'aria-label': `${label} : ${costText(lines)}${short ? ', ressources insuffisantes' : ''}` })}
      className={cn('inline-flex items-center font-mono', compact ? 'gap-1' : 'gap-3', className)}
    >
      {lines.map((line) => (
        <span
          key={line.resourceType}
          data-short={line.missing > 0 || undefined}
          className={cn(
            'inline-flex items-center tabular-nums',
            compact ? 'gap-0.5 text-kicker leading-none' : 'gap-1 text-small',
            line.missing > 0 ? 'text-amber' : !compact && 'text-ink',
          )}
        >
          {line.sprite && (
            <img
              src={line.sprite}
              alt=""
              className={cn('object-contain', compact ? 'size-3.5' : 'size-4')}
              draggable={false}
            />
          )}
          {line.amount}
        </span>
      ))}
    </span>
  );
}
