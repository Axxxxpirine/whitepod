import { useId } from 'react';
import { cn } from '@/lib/utils';

type SliderProps = {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  /** Visible label. */
  label: string;
  /** Accessible name when it must differ from the visible label. */
  ariaLabel?: string;
  /** Captions under the track, left and right (e.g. the range ends). */
  endMarkers?: readonly [string, string];
  format?: (value: number) => string;
  className?: string;
};

/** Labelled range input with a mono readout of the current value. */
export function Slider({ value, min, max, step = 1, onChange, label, ariaLabel, endMarkers, format, className }: SliderProps) {
  const id = useId();
  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <div className="flex items-baseline justify-between font-sans text-small text-ink">
        <label htmlFor={id}>{label}</label>
        <output htmlFor={id} className="font-mono text-data tabular-nums text-phosphor">
          {format ? format(value) : value}
        </output>
      </div>
      <input
        id={id}
        aria-label={ariaLabel}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-2 w-full cursor-pointer appearance-none rounded-sm bg-screen accent-phosphor shadow-well focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor"
      />
      {endMarkers && (
        <div className="flex justify-between font-mono text-small tabular-nums text-ink-muted">
          <span>{endMarkers[0]}</span>
          <span>{endMarkers[1]}</span>
        </div>
      )}
    </div>
  );
}
