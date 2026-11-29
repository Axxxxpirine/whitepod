import type { SelectHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

/** Native select styled as a console control. */
export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        'cursor-pointer rounded-sm bg-console-raised px-3 py-2 font-sans text-small text-ink shadow-raised',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor',
        className,
      )}
      {...rest}
    >
      {children}
    </select>
  );
}
