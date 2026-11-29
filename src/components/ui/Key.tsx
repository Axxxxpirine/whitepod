import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

/** Keyboard key cap, for hotkey hints. */
export function Key({ className, children, ...rest }: HTMLAttributes<HTMLElement>) {
  return (
    <kbd
      className={cn(
        'inline-flex min-w-6 shrink-0 items-center whitespace-nowrap justify-center rounded-sm bg-console-raised px-1.5 font-mono text-kicker text-ink shadow-raised',
        className,
      )}
      {...rest}
    >
      {children}
    </kbd>
  );
}
