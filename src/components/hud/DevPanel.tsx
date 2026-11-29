import { useMemo } from 'react';
import { useGameStore } from '@/store/useGameStore';
import { Button, Divider, Panel } from '../ui';
import { BotControlsPanel } from './bot/BotControlsPanel';
import { DevConsole } from './DevConsole';
import { useDevConsoleStore } from './devConsoleStore';
import { SimulationTools } from './SimulationTools';

/** Simulation section: owns the energy stats it reports, so they are only computed while it is open. */
function SimulationSection() {
  const engine = useGameStore((s) => s.engine);
  const simulationTime = useGameStore((s) => s.simulationTime);
  const worldVersion = useGameStore((s) => s.worldVersion);
  const energyVersion = useGameStore((s) => s.engine?.energyNetwork.version ?? 0);

  const consumers = useMemo(() => {
    void simulationTime;
    void worldVersion;
    void energyVersion;
    const stats = engine?.getEnergyGlobalStats();
    return stats ? { online: stats.onlineConsumers, offline: stats.offlineConsumers } : null;
  }, [engine, simulationTime, worldVersion, energyVersion]);

  return <SimulationTools consumers={consumers} />;
}

function exportActions() {
  const { actionLogger, engine } = useGameStore.getState();
  if (!actionLogger) return;
  const url = URL.createObjectURL(new Blob([actionLogger.exportToJson()], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `whitepod-actions-${Date.now()}.json`;
  a.click();
  URL.revokeObjectURL(url);
  engine?.emitSfx({ type: 'ui_confirm', context: 'export_actions' });
}

/**
 * Expanded developer tools, a popover above the dock (never part of the HUD measure):
 * bot controls, the simulation section, the engine console and the action export.
 * Available in every mode.
 */
export function DevPanel({ simulationOpen }: { simulationOpen: boolean }) {
  const engine = useGameStore((s) => s.engine);
  // A counter read, not a copy of the log, and only while this popover is open.
  const actionCount = useGameStore((s) => s.actionLogger?.getCount() ?? 0);
  const consoleOpen = useDevConsoleStore((s) => s.open);
  const setConsoleOpen = useDevConsoleStore((s) => s.setOpen);

  const toggleConsole = () => {
    if (consoleOpen) engine?.emitSfx({ type: 'ui_back', context: 'console_close' });
    setConsoleOpen(!consoleOpen);
  };

  return (
    <Panel
      variant="dev"
      aria-label="Outils de développement"
      role="region"
      className="absolute bottom-full right-0 z-hud mb-3 flex max-h-[70vh] w-dev max-w-[calc(100vw-2rem)] flex-col gap-3 overflow-y-auto px-4 pb-4 pt-8"
    >
      <BotControlsPanel />

      {simulationOpen && (
        <>
          <Divider />
          <SimulationSection />
        </>
      )}

      <Divider />

      <div className="flex flex-wrap gap-1">
        <Button aria-pressed={consoleOpen} onClick={toggleConsole} className="px-2 py-1">
          <span>Console</span>
          <span className="font-mono">&gt;_</span>
        </Button>
        <Button onClick={exportActions} className="px-2 py-1">
          <span>Exporter les actions</span>
          <span className="font-mono tabular-nums text-ink-muted">{actionCount}</span>
        </Button>
      </div>

      {consoleOpen && <DevConsole engine={engine} />}
    </Panel>
  );
}
