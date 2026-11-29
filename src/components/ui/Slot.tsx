import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Icon } from './Icon';
import { Lock } from 'lucide-react';

export type SlotState = 'idle' | 'active' | 'locked' | 'unaffordable';

type SlotProps = {
  hotkey: string;
  state: SlotState;
  art?: ReactNode;
  cost?: ReactNode;
  label: string;
  /** Id of the tooltip describing the slot. */
  describedBy?: string;
  onSelect: () => void;
  className?: string;
};

const STATE_CLASS: Record<SlotState, string> = {
  idle: 'bg-console-raised shadow-raised hover:bg-line',
  active: 'bg-screen shadow-[inset_0_0_0_2px_var(--color-phosphor),0_0_12px_rgba(141,255,176,0.3)]',
  locked: 'cursor-not-allowed bg-console-raised shadow-raised',
  unaffordable: 'bg-console-raised shadow-raised',
};

/** One build-bar slot: hotkey, building art, cost; locked slots are inert. */
export function Slot({ hotkey, state, art, cost, label, describedBy, onSelect, className }: SlotProps) {
  const locked = state === 'locked';
  return (
    <button
      type="button"
      data-state={state}
      aria-label={label}
      aria-describedby={describedBy}
      aria-pressed={state === 'active'}
      aria-disabled={locked || undefined}
      onClick={() => {
        if (!locked) onSelect();
      }}
      className={cn(
        'relative grid size-slot shrink-0 cursor-pointer place-items-center rounded-sm transition-colors',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor',
        STATE_CLASS[state],
        className,
      )}
    >
      <span
        className={cn(
          'absolute left-1.5 top-1 font-mono text-kicker',
          state === 'active' ? 'text-phosphor' : 'text-ink-muted',
        )}
      >
        {hotkey}
      </span>
      <span className={cn('-mt-2 grid place-items-center', locked && 'opacity-40 grayscale')}>{art}</span>
      {locked ? (
        <Icon icon={Lock} size={20} className="absolute bottom-1.5 text-ink-muted" aria-hidden="true" />
      ) : (
        cost !== undefined && (
          <span
            className={cn(
              'absolute inset-x-0 bottom-0.5 flex items-center justify-center gap-1 font-mono text-kicker tabular-nums',
              state === 'unaffordable' ? 'text-amber' : state === 'active' ? 'text-ink' : 'text-ink-muted',
            )}
          >
            {cost}
          </span>
        )
      )}
    </button>
  );
}
