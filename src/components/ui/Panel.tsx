import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export type PanelVariant = 'default' | 'floating' | 'dev';
export type PanelArrow = 'top' | 'bottom' | null;

type PanelProps = HTMLAttributes<HTMLDivElement> & {
  variant?: PanelVariant;
  /** Only drawn on `floating` panels (tooltips, popovers). */
  arrow?: PanelArrow;
  /** Legacy: slightly lighter surface. */
  elevated?: boolean;
};

/**
 * Console panel: 1 px black outline, lighter inner top edge, soft drop
 * shadow and a faint horizontal grain (tokens in src/index.css).
 * `dev` panels carry a DEV tag; `floating` panels can point at their anchor.
 */
export function Panel({
  className,
  variant = 'default',
  arrow = null,
  elevated = false,
  children,
  ...rest
}: PanelProps) {
  return (
    <div
      data-variant={variant}
      className={cn(
        'relative rounded-sm bg-grain text-ink shadow-panel',
        elevated ? 'bg-console-raised' : 'bg-console',
        className,
      )}
      {...rest}
    >
      {variant === 'dev' && (
        <>
          <span
            aria-hidden="true"
            data-frame="dashed"
            className="pointer-events-none absolute inset-1 rounded-sm border border-dashed border-ink-faint"
          />
          <span className="absolute right-2 top-1 font-mono text-kicker text-ink-muted">DEV</span>
        </>
      )}
      {children}
      {variant === 'floating' && arrow && (
        <span
          aria-hidden="true"
          data-arrow={arrow}
          className={cn(
            // Outline on the two outer edges only, no shadow: the inner half hides in the panel.
            'absolute left-1/2 size-2 -translate-x-1/2 rotate-45 bg-console',
            arrow === 'top' ? '-top-1 border-l border-t border-black' : '-bottom-1 border-b border-r border-black',
          )}
        />
      )}
    </div>
  );
}
