import { Moon, Sun } from 'lucide-react';
import type { ReactNode } from 'react';
import { formatClockTime } from '@/game/ui/numberPresentation';
import type { NightWarning } from '@/game/ui/nightPresentation';
import { cn } from '@/lib/utils';
import { Icon, Readout } from '../ui';

type ClockReadoutProps = {
  simulationTime: number;
  nightAlert: NightWarning | null;
  /** Trailing controls, pushed to the right edge. */
  children?: ReactNode;
};

/** Clock face in the console: phase icon, HH:MM, Jour/Nuit, and the dusk warning as a chip. */
export function ClockReadout({ simulationTime, nightAlert, children }: ClockReadoutProps) {
  const isDaylight = simulationTime >= 0.25 && simulationTime < 0.75;
  return (
    <div className="flex items-center gap-2">
      <Icon
        icon={isDaylight ? Sun : Moon}
        size={20}
        data-testid="clock-icon"
        data-phase={isDaylight ? 'day' : 'night'}
        className={isDaylight ? 'text-amber' : 'text-ink-muted'}
      />
      <Readout value={formatClockTime(simulationTime)} size="data" />
      <span className="font-sans text-small text-ink-muted">{isDaylight ? 'Jour' : 'Nuit'}</span>
      <div className="ml-auto flex items-center gap-2">
        {nightAlert && (
        <span
          role="status"
          data-tone={nightAlert.short ? 'amber' : 'muted'}
          className={cn(
            'rounded-sm px-2 py-0.5 font-sans text-small font-bold tabular-nums',
            nightAlert.short ? 'bg-amber/15 text-amber' : 'bg-screen text-ink-muted',
          )}
        >
          {nightAlert.text}
        </span>
        )}
        {children}
      </div>
    </div>
  );
}
