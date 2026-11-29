import { Shuffle } from 'lucide-react';
import { useCallback, useMemo, useRef } from 'react';
import { CLOCK_HOURS_PER_CYCLE } from '@/game/constants';
import { applyScenarioGeneratorToLiveSession } from '@/game/scenarios/applyScenario';
import { listScenarioGenerators } from '@/game/scenarios/generatorCatalog';
import type { ScenarioGeneratorListEntry } from '@/game/scenarios/types';
import { confirmWorldReplacement } from '@/game/ui/sessionPresentation';
import { useGameStore } from '@/store/useGameStore';

type SimulationToolsProps = {
  consumers: { online: number; offline: number } | null;
};

/**
 * Simulation tools (time, speed, scenario generator). Lives under the status panel
 * until the dev panel takes it over; restyled there.
 */
export function SimulationTools({ consumers }: SimulationToolsProps) {
  const engine = useGameStore((s) => s.engine);
  const simulationTime = useGameStore((s) => s.simulationTime);
  const simulationSpeed = useGameStore((s) => s.simulationSpeed);
  const setSimulationTime = useGameStore((s) => s.setSimulationTime);
  const setSimulationSpeed = useGameStore((s) => s.setSimulationSpeed);
  const confirmingRef = useRef(false);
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

  const applyScenarioGenerator = useCallback(
    async (scenario: ScenarioGeneratorListEntry) => {
      if (!engine || confirmingRef.current) return;
      confirmingRef.current = true;
      try {
        if (!(await confirmWorldReplacement(engine, `ouvrir le scénario « ${scenario.label} » en bac à sable`))) return;
        applyScenarioGeneratorToLiveSession(engine, scenario.id);
      } finally {
        confirmingRef.current = false;
      }
    },
    [engine],
  );

  return (
    <div className="mt-2 space-y-2 border-t border-line pt-2">
      <div className="grid grid-cols-2 gap-2 text-caption">
        <div className="rounded-sm bg-surface-2 px-2 py-1">
          <div className="label text-ink-muted">Phase</div>
          <div className="font-medium text-ink">{simulationPhase}</div>
        </div>
        <div className="rounded-sm bg-surface-2 px-2 py-1">
          <div className="label text-ink-muted">Consommateurs</div>
          <div className="font-medium tabular-nums text-ink">
            {consumers?.online ?? 0} en marche / {consumers?.offline ?? 0} à l'arrêt
          </div>
        </div>
      </div>

      <div className="space-y-1">
        <div className="label text-ink-muted">Temps (0h-24h)</div>
        <input
          aria-label="Heure de la simulation"
          type="range"
          min={0}
          max={1}
          step={0.001}
          value={simulationTime}
          onChange={(e) => applySimulationTime(Number(e.target.value))}
          className="w-full accent-accent"
        />
        <div className="flex items-center justify-between gap-1">
          {[
            { label: 'Nuit', value: 0 },
            { label: 'Aube', value: 0.25 },
            { label: 'Midi', value: 0.5 },
            { label: 'Crépuscule', value: 0.75 },
          ].map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => applySimulationTime(preset.value)}
              className="cursor-pointer rounded-sm bg-surface-2 px-2 py-1 text-caption text-ink-muted transition-colors hover:bg-border hover:text-ink"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1">
        <div className="label text-ink-muted">Vitesse simulation</div>
        <div className="flex flex-wrap items-center gap-1">
          {[0, 0.25, 1, 4, 20].map((speed) => (
            <button
              key={speed}
              type="button"
              onClick={() => setSimulationSpeed(speed)}
              aria-pressed={simulationSpeed === speed}
              className={
                simulationSpeed === speed
                  ? 'cursor-pointer rounded-sm bg-accent px-2 py-1 text-caption font-semibold tabular-nums text-bg'
                  : 'cursor-pointer rounded-sm bg-surface-2 px-2 py-1 text-caption tabular-nums text-ink-muted transition-colors hover:bg-border hover:text-ink'
              }
            >
              {speed === 0 ? 'Pause' : `${speed}x`}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1">
        <div className="label text-ink-muted">Générateur de scénarios</div>
        <div className="flex flex-wrap items-center gap-1">
          {scenarioGenerators.map((scenario) => (
            <button
              key={scenario.id}
              type="button"
              onClick={() => applyScenarioGenerator(scenario)}
              className="flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-sm bg-surface-2 px-2 py-1 text-caption text-ink-muted transition-colors hover:bg-border hover:text-ink active:bg-accent active:text-bg"
            >
              <Shuffle size={14} strokeWidth={1.8} className="shrink-0" />
              <span>{scenario.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
