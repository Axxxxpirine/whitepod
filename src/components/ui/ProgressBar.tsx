import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

type ProgressBarProps = Omit<HTMLAttributes<HTMLDivElement>, 'children'> & {
  /** 0..1, clamped. */
  value: number;
  label: string;
  /** Phosphor segments instead of a solid fill. */
  segmented?: boolean;
  /** Fill colour: phosphor by default, amber for "running low", red for "failing". */
  tone?: ProgressTone;
};

export type ProgressTone = 'phosphor' | 'amber' | 'red';

const SOLID_CLASS: Record<ProgressTone, string> = { phosphor: 'bg-phosphor', amber: 'bg-amber', red: 'bg-red' };
const SEGMENT_CLASS: Record<ProgressTone, string> = {
  phosphor: 'bg-[repeating-linear-gradient(90deg,var(--color-phosphor)_0_8px,transparent_8px_10px)]',
  amber: 'bg-[repeating-linear-gradient(90deg,var(--color-amber)_0_8px,transparent_8px_10px)]',
  red: 'bg-[repeating-linear-gradient(90deg,var(--color-red)_0_8px,transparent_8px_10px)]',
};

/** Phosphor progress bar on a recessed `screen` well. */
export function ProgressBar({ value, label, segmented = false, tone = 'phosphor', className, ...rest }: ProgressBarProps) {
  const ratio = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
  const percent = Math.round(ratio * 100);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      data-tone={tone}
      className={cn('h-3 overflow-hidden rounded-sm bg-screen shadow-well', className)}
      {...rest}
    >
      <div
        className={cn(
          'h-full shadow-glow',
          segmented ? SEGMENT_CLASS[tone] : SOLID_CLASS[tone],
        )}
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}
