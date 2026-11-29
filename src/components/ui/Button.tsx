import type { ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'icon';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
};

const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary: 'bg-phosphor text-screen shadow-[inset_0_-3px_0_var(--color-phosphor-dim)]',
  secondary: 'bg-console-raised text-ink shadow-raised hover:bg-line',
  danger: 'bg-console-raised text-red shadow-raised hover:bg-line',
  icon: 'bg-console-raised p-2 text-ink shadow-raised hover:bg-line',
};

/** Console push button: a 3 px darker bottom edge, 4 px max radius, uppercase label. */
export function Button({ variant = 'secondary', type = 'button', className, children, ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      data-variant={variant}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-sm font-sans text-small font-bold uppercase tracking-wider',
        'cursor-pointer transition-colors active:translate-y-px',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor',
        'disabled:cursor-not-allowed disabled:opacity-40',
        variant === 'icon' ? '' : 'px-4 py-2',
        VARIANT_CLASS[variant],
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}
