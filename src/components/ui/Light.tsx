import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export type LightState = 'ok' | 'warn' | 'error' | 'off';

type LightProps = Omit<HTMLAttributes<HTMLSpanElement>, 'children'> & {
  state: LightState;
  /** Stepped blink (warnings); otherwise running lights breathe. */
  blink?: boolean;
  label: string;
};

const STATE_CLASS: Record<LightState, string> = {
  ok: 'bg-phosphor shadow-glow animate-light-breathe',
  warn: 'bg-amber',
  error: 'bg-red',
  off: 'bg-line',
};

/** Round status light. The only circle of the system. */
export function Light({ state, blink = false, label, className, ...rest }: LightProps) {
  return (
    <span
      role="img"
      aria-label={label}
      data-state={state}
      className={cn(
        'inline-block size-2 shrink-0 rounded-full',
        STATE_CLASS[state],
        blink && state !== 'off' && 'animate-light-blink',
        className,
      )}
      {...rest}
    />
  );
}
