import { Zap } from 'lucide-react';
import type { ReactNode } from 'react';
import { energyInClockHours, formatEnergy, formatPower } from '@/game/ui/numberPresentation';
import { HoverTooltip, Icon, Kicker, Readout, Screen } from '../ui';

type EnergyStats = {
  production: number;
  servedConsumption: number;
  unservedLoad: number;
};

type EnergyReadoutProps = {
  stats: EnergyStats;
  /** Signed headline: surplus, or what is missing when the network cannot carry its demand. */
  headline: number;
  storage: { stored: number; capacity: number } | null;
};

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Screen role="group" aria-label={label} className="px-2 py-1">
      <div aria-hidden="true" className="font-sans text-kicker font-semibold uppercase tracking-[0.14em] text-ink-muted">
        {label}
      </div>
      {children}
    </Screen>
  );
}

/** Energy headline, then produced / used / reserve, and the load left unserved. */
export function EnergyReadout({ stats, headline, storage }: EnergyReadoutProps) {
  const positive = headline >= 0;
  const reserve =
    storage && storage.capacity > 0 ? `${Math.round((storage.stored / storage.capacity) * 100)} %` : null;
  return (
    <div>
      <Kicker>Énergie</Kicker>
      <div className="mt-2 flex items-baseline gap-2">
        <Icon icon={Zap} size={20} className={positive ? 'text-phosphor' : 'text-red'} />
        <Readout
          value={`${positive ? '+' : ''}${formatPower(headline)}`}
          size="dataXl"
          tone={positive ? 'phosphor' : 'red'}
        />
        <span className="font-sans text-small text-ink-muted">{positive ? 'Surplus' : 'Déficit'}</span>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2">
        <Stat label="Produite">
          <Readout value={formatPower(stats.production)} size="data" tone="phosphor" />
        </Stat>
        <Stat label="Utilisée">
          <Readout value={formatPower(stats.servedConsumption)} size="data" tone="phosphor" />
        </Stat>
        {reserve && storage && (
          <HoverTooltip content={`${energyInClockHours(storage.stored)} / ${formatEnergy(storage.capacity)}`}>
            <Stat label="Réserve">
              <Readout value={reserve} size="data" tone="phosphor" />
            </Stat>
          </HoverTooltip>
        )}
      </div>
      {stats.unservedLoad > 0 && (
        <div data-testid="unserved-load" className="mt-2 flex items-baseline justify-between text-amber">
          <span className="font-sans text-small font-semibold">Non servie</span>
          <Readout value={formatPower(stats.unservedLoad)} size="small" tone="amber" />
        </div>
      )}
    </div>
  );
}
