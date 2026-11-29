import type { InputHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

/** Text field: a recessed screen with mono input text. */
export function TextInput({ className, type = 'text', ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      type={type}
      className={cn(
        'rounded-sm bg-screen px-3 py-2 font-mono text-small text-phosphor shadow-well placeholder:text-ink-faint',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor',
        className,
      )}
      {...rest}
    />
  );
}
