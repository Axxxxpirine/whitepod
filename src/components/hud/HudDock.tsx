import { useEffect, useRef, useState } from 'react';
import { Settings, SlidersHorizontal } from 'lucide-react';
import { useGameStore } from '@/store/useGameStore';
import { cn } from '@/lib/utils';
import { Button, Icon, Panel } from '../ui';
import { EnergyLinkSource } from './EnergyLinkSource';
import { SettingsMenu } from './SettingsMenu';

type HudDockProps = {
  simulationOpen: boolean;
  onToggleSimulation: () => void;
};

/** Bottom-right buttons: the simulation section of the dev panel, and the settings menu. */
export function HudDock({ simulationOpen, onToggleSimulation }: HudDockProps) {
  const openStartScreen = useGameStore((s) => s.openStartScreen);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!settingsOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (settingsRef.current && !settingsRef.current.contains(e.target as Node)) setSettingsOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    return () => document.removeEventListener('mousedown', onMouseDown);
  }, [settingsOpen]);

  return (
    <Panel className="pointer-events-auto flex items-center gap-2 p-2">
      <EnergyLinkSource />
      <Button
        variant="icon"
        onClick={onToggleSimulation}
        aria-pressed={simulationOpen}
        aria-label="Outils de simulation"
        title="Outils de simulation"
        className={cn(simulationOpen && 'text-phosphor')}
      >
        <Icon icon={SlidersHorizontal} size={20} />
      </Button>
      <div className="relative" ref={settingsRef}>
        <Button
          variant="icon"
          onClick={() => setSettingsOpen((open) => !open)}
          aria-expanded={settingsOpen}
          aria-label="Paramètres"
          title="Paramètres"
          className={cn(settingsOpen && 'text-phosphor')}
        >
          <Icon icon={Settings} size={20} />
        </Button>
        {settingsOpen && (
          <SettingsMenu
            onMainMenu={() => {
              setSettingsOpen(false);
              openStartScreen();
            }}
          />
        )}
      </div>
    </Panel>
  );
}
