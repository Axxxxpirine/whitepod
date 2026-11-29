import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

/** Recessed `screen` well that holds readouts and progress bars. */
export function Screen({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('rounded-sm bg-screen shadow-well', className)} {...rest}>
      {children}
    </div>
  );
}
