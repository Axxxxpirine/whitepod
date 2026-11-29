import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

type ReadoutTone = 'default' | 'phosphor' | 'amber' | 'red';

type ReadoutProps = Omit<HTMLAttributes<HTMLSpanElement>, 'children'> & {
  value: string;
  unit?: string;
  size?: 'small' | 'data' | 'dataXl';
  tone?: ReadoutTone;
};

const SIZE_CLASS = { small: 'text-small', data: 'text-data', dataXl: 'text-data-xl' } as const;
const TONE_CLASS: Record<ReadoutTone, string> = {
  default: 'text-ink',
  phosphor: 'text-phosphor text-glow',
  amber: 'text-amber',
  red: 'text-red',
};

/** Monospaced numeric readout, tabular so digits do not jitter. */
export function Readout({ value, unit, size = 'data', tone = 'default', className, ...rest }: ReadoutProps) {
  return (
    <span
      data-tone={tone}
      className={cn('font-mono tabular-nums', SIZE_CLASS[size], TONE_CLASS[tone], className)}
      {...rest}
    >
      {value}
      {unit && <span className="ml-1 text-ink-muted">{unit}</span>}
    </span>
  );
}
