import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Panel } from './Panel';

type TooltipBubbleProps = {
  content: ReactNode;
  className?: string;
  id?: string;
  /** Side of the anchor the bubble sits on: its arrow points back at it. */
  side?: 'top' | 'bottom';
};

type TooltipProps = {
  content: ReactNode;
  children: ReactNode;
  id?: string;
  side?: 'top' | 'bottom';
};

/** Floating panel with an arrow; positioning is up to `className`. */
export function TooltipBubble({ content, className, id, side = 'top' }: TooltipBubbleProps) {
  return (
    <Panel
      id={id}
      role="tooltip"
      variant="floating"
      arrow={side === 'top' ? 'bottom' : 'top'}
      className={cn(
        'pointer-events-none whitespace-nowrap px-3 py-2 font-sans text-small text-ink',
        'transition-opacity duration-[var(--duration-hover)]',
        className,
      )}
    >
      {content}
    </Panel>
  );
}

/** Shows `content` above (or below) its children on hover and keyboard focus. */
export function Tooltip({ content, children, id, side = 'top' }: TooltipProps) {
  return (
    <div className="group relative">
      {children}
      <TooltipBubble
        id={id}
        side={side}
        content={content}
        className={cn(
          'absolute left-1/2 z-hud -translate-x-1/2 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100',
          side === 'top' ? 'bottom-full mb-2' : 'top-full mt-2',
        )}
      />
    </div>
  );
}
