import { ChevronDown, ChevronUp } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { nightWarning } from '@/game/ui/nightPresentation';
import { RESOURCE_ENTRIES } from '@/game/ui/resourcePresentation';
import { useGameStore } from '@/store/useGameStore';
import { Button, Divider, Icon, Kicker, Panel } from '../ui';
import { ClockReadout } from './ClockReadout';
import { EnergyReadout } from './EnergyReadout';
import { ResourceReadout } from './ResourceReadout';
import { SimulationTools } from './SimulationTools';

/** Top-left console: resource stocks and rates, energy balance, clock. */
export function StatusPanel() {
  const engine = useGameStore((s) => s.engine);
  const simulationTime = useGameStore((s) => s.simulationTime);
  const energyVersion = useGameStore((s) => s.engine?.energyNetwork.version ?? 0);

  const [worldTick, setWorldTick] = useState(0);
  useEffect(() => {
    if (!engine) return;
    return engine.subscribe((kind) => {
      if (kind === 'world') setWorldTick((t) => t + 1);
    });
  }, [engine]);

  const [toolsOpen, setToolsOpen] = useState(false);

  const globalEnergy = useMemo(() => {
    void energyVersion;
    void worldTick;
    void simulationTime;
    return engine ? engine.getEnergyGlobalStats() : null;
  }, [engine, energyVersion, worldTick, simulationTime]);
  const energyStorage = useMemo(() => {
    void energyVersion;
    void worldTick;
    void simulationTime;
    return engine ? engine.getEnergyStorageTotals() : null;
  }, [engine, energyVersion, worldTick, simulationTime]);
  const nightAlert = useMemo(() => {
    void simulationTime;
    void worldTick;
    return engine ? nightWarning(engine.getNightOutlook()) : null;
  }, [engine, simulationTime, worldTick]);
  const resourceCounts = useMemo(() => {
    void worldTick;
    return engine?.getResourceCounts() ?? null;
  }, [engine, worldTick]);
  const resourceRates = useMemo(() => {
    void worldTick;
    void energyVersion;
    return engine?.getResourceRates() ?? null;
  }, [engine, worldTick, energyVersion]);

  if (!engine) return null;

  // A network that cannot carry its demand serves nothing: production minus
  // what is served would then read as a green surplus while every machine is
  // stopped. Short of power overall, the headline is what is missing.
  const energyHeadline = !globalEnergy
    ? 0
    : globalEnergy.unservedLoad > 0 && globalEnergy.demandBalance < 0
      ? globalEnergy.demandBalance
      : globalEnergy.surplusPower;

  const toggleTools = () => {
    if (toolsOpen) engine.emitSfx({ type: 'ui_back', context: 'debug_close' });
    setToolsOpen(!toolsOpen);
  };

  return (
    <div className="pointer-events-auto absolute left-4 top-4">
      <Panel className="w-status-panel max-w-[calc(100vw-2rem)] p-4">
        {resourceCounts && (
          <div>
            <Kicker>Ressources</Kicker>
            <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2">
              {RESOURCE_ENTRIES.filter(
                (r) => resourceCounts[r.key] > 0 || (resourceRates?.[r.key] ?? 0) !== 0,
              ).map((r) => (
                <ResourceReadout key={r.key} resource={r} count={resourceCounts[r.key]} rate={resourceRates?.[r.key] ?? 0} />
              ))}
            </div>
          </div>
        )}

        {resourceCounts && globalEnergy && <Divider className="my-3" />}

        {globalEnergy && (
          <EnergyReadout stats={globalEnergy} headline={energyHeadline} storage={energyStorage} />
        )}

        <Divider className="my-3" />

        <ClockReadout simulationTime={simulationTime} nightAlert={nightAlert}>
          <Button
            variant="icon"
            onClick={toggleTools}
            aria-expanded={toolsOpen}
            aria-label="Outils de simulation"
            title="Outils de simulation"
            className="p-1"
          >
            <Icon icon={toolsOpen ? ChevronUp : ChevronDown} size={16} />
          </Button>
        </ClockReadout>

        {toolsOpen && (
          <SimulationTools
            consumers={
              globalEnergy
                ? { online: globalEnergy.onlineConsumers, offline: globalEnergy.offlineConsumers }
                : null
            }
          />
        )}
      </Panel>
    </div>
  );
}
