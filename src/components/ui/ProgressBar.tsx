import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

type ProgressBarProps = Omit<HTMLAttributes<HTMLDivElement>, 'children'> & {
  /** 0..1, clamped. */
  value: number;
  label: string;
  /** Phosphor segments instead of a solid fill. */
  segmented?: boolean;
};

/** Phosphor progress bar on a recessed `screen` well. */
export function ProgressBar({ value, label, segmented = false, className, ...rest }: ProgressBarProps) {
  const ratio = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
  const percent = Math.round(ratio * 100);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className={cn('h-3 overflow-hidden rounded-sm bg-screen shadow-well', className)}
      {...rest}
    >
      <div
        className={cn(
          'h-full shadow-glow',
          segmented
            ? 'bg-[repeating-linear-gradient(90deg,var(--color-phosphor)_0_8px,transparent_8px_10px)]'
            : 'bg-phosphor',
        )}
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}
