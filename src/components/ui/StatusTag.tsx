import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';
import { Light } from './Light';

type StatusTagProps = HTMLAttributes<HTMLSpanElement> & {
  state: 'warn' | 'error';
};

/** A warning or error light followed by its explanation. */
export function StatusTag({ state, className, children, ...rest }: StatusTagProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-2 font-sans text-small',
        state === 'error' ? 'text-red' : 'text-amber',
        className,
      )}
      {...rest}
    >
      <Light state={state} blink label={state === 'error' ? 'Erreur' : 'Avertissement'} />
      {children}
    </span>
  );
}
