import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

type KickerProps = HTMLAttributes<HTMLSpanElement> & {
  tone?: 'muted' | 'phosphor';
};

/** Small uppercase label above a title or a readout. */
export function Kicker({ tone = 'muted', className, children, ...rest }: KickerProps) {
  return (
    <span
      data-tone={tone}
      className={cn(
        'font-sans text-kicker uppercase tracking-wider',
        tone === 'phosphor' ? 'text-phosphor' : 'text-ink-muted',
        className,
      )}
      {...rest}
    >
      {children}
    </span>
  );
}
