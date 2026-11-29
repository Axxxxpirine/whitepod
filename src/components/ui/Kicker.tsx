import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

type KickerProps = HTMLAttributes<HTMLSpanElement> & {
  tone?: 'muted' | 'phosphor';
};

/** Small uppercase label above a title or a readout, led by a small phosphor square. */
export function Kicker({ tone = 'muted', className, children, ...rest }: KickerProps) {
  return (
    <span
      data-tone={tone}
      className={cn(
        [
          'font-sans text-kicker font-semibold uppercase tracking-[0.14em]',
          "before:mr-[0.5em] before:inline-block before:size-[0.55em] before:bg-phosphor before:align-baseline before:content-['']",
        ],
        tone === 'phosphor' ? 'text-phosphor' : 'text-ink-muted',
        className,
      )}
      {...rest}
    >
      {children}
    </span>
  );
}
