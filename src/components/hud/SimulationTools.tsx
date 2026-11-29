import { Shuffle } from 'lucide-react';
import { useCallback, useMemo } from 'react';
import { CLOCK_HOURS_PER_CYCLE } from '@/game/constants';
import { applyScenarioGeneratorToLiveSession } from '@/game/scenarios/applyScenario';
import { listScenarioGenerators } from '@/game/scenarios/generatorCatalog';
import type { ScenarioGeneratorListEntry } from '@/game/scenarios/types';
import { confirmWorldReplacement } from '@/game/ui/sessionPresentation';
import { useGameStore } from '@/store/useGameStore';
import { Button, Icon, Kicker, Readout, Screen, Slider } from '../ui';
import { useGuardedAsync } from './useGuardedAsync';

type SimulationToolsProps = {
  consumers: { online: number; offline: number } | null;
};

const TIME_PRESETS = [
  { label: 'Nuit', value: 0 },
  { label: 'Aube', value: 0.25 },
  { label: 'Midi', value: 0.5 },
  { label: 'Crépuscule', value: 0.75 },
] as const;
const SPEEDS = [0, 0.25, 1, 4, 20] as const;

const hourLabel = (value: number) => `${Math.round(value * CLOCK_HOURS_PER_CYCLE)} h`;

/** "Simulation" section of the dev panel: phase and consumers, time, speed, scenario generator. */
export function SimulationTools({ consumers }: SimulationToolsProps) {
  const engine = useGameStore((s) => s.engine);
  const simulationTime = useGameStore((s) => s.simulationTime);
  const simulationSpeed = useGameStore((s) => s.simulationSpeed);
  const setSimulationTime = useGameStore((s) => s.setSimulationTime);
  const setSimulationSpeed = useGameStore((s) => s.setSimulationSpeed);
  const guard = useGuardedAsync();
  const scenarioGenerators = useMemo(() => listScenarioGenerators(), []);

  const simulationHour = Math.floor((((simulationTime % 1) + 1) % 1) * CLOCK_HOURS_PER_CYCLE);
  const simulationPhase =
    simulationHour < 6 ? 'Nuit' : simulationHour < 12 ? 'Matin' : simulationHour < 18 ? 'Jour' : 'Soir';

  const applySimulationTime = useCallback(
    (value: number) => {
      if (!engine) return;
      engine.setSimulationTime(value);
      setSimulationTime(engine.simulationTime);
    },
    [engine, setSimulationTime],
  );

  const applyScenarioGenerator = (scenario: ScenarioGeneratorListEntry) =>
    guard(async () => {
      if (!engine) return;
      if (!(await confirmWorldReplacement(engine, `ouvrir le scénario « ${scenario.label} » en bac à sable`))) return;
      applyScenarioGeneratorToLiveSession(engine, scenario.id);
    });

  return (
    <section aria-label="Simulation" className="flex flex-col gap-3">
      <Kicker>Simulation</Kicker>

      <Screen className="grid grid-cols-2 gap-3 px-3 py-2">
        <div className="flex flex-col">
          <Kicker className="before:content-none">Phase</Kicker>
          <Readout value={simulationPhase} size="small" />
        </div>
        <div className="flex flex-col">
          <Kicker className="before:content-none">Consommateurs</Kicker>
          <Readout
            value={`${consumers?.online ?? 0} en marche / ${consumers?.offline ?? 0} à l'arrêt`}
            size="small"
          />
        </div>
      </Screen>

      <div className="flex flex-col gap-2">
        <Slider
          label="Temps (0h-24h)"
          ariaLabel="Heure de la simulation"
          min={0}
          max={1}
          step={0.001}
          value={simulationTime}
          onChange={applySimulationTime}
          format={hourLabel}
        />
        <div className="flex flex-wrap gap-1">
          {TIME_PRESETS.map((preset) => (
            <Button key={preset.label} className="px-2 py-1" onClick={() => applySimulationTime(preset.value)}>
              {preset.label}
            </Button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <Kicker className="before:content-none">Vitesse simulation</Kicker>
        <div className="flex flex-wrap gap-1">
          {SPEEDS.map((speed) => (
            <Button
              key={speed}
              variant={simulationSpeed === speed ? 'primary' : 'secondary'}
              aria-pressed={simulationSpeed === speed}
              className="px-2 py-1 tabular-nums"
              onClick={() => setSimulationSpeed(speed)}
            >
              {speed === 0 ? 'Pause' : `${speed}x`}
            </Button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <Kicker className="before:content-none">Générateur de scénarios</Kicker>
        <div className="flex flex-wrap gap-1">
          {scenarioGenerators.map((scenario) => (
            <Button
              key={scenario.id}
              className="flex-1 px-2 py-1"
              onClick={() => void applyScenarioGenerator(scenario)}
            >
              <Icon icon={Shuffle} size={14} />
              <span>{scenario.label}</span>
            </Button>
          ))}
        </div>
      </div>
    </section>
  );
}
