import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

/** Hairline `line` rule between sections of a panel. */
export function Divider({ className, ...rest }: HTMLAttributes<HTMLHRElement>) {
  return <hr className={cn('h-px border-0 bg-line', className)} {...rest} />;
}
