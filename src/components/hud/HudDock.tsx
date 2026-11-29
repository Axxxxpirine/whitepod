import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Settings, SlidersHorizontal } from 'lucide-react';
import { useGameStore } from '@/store/useGameStore';
import { cn } from '@/lib/utils';
import { BotStatusIndicator } from './bot/BotStatusIndicator';
import { Button, Icon, Panel } from '../ui';
import { DevPanel } from './DevPanel';
import { EnergyLinkSource } from './EnergyLinkSource';
import { SettingsMenu } from './SettingsMenu';

type Popover = 'dev' | 'settings' | null;

/**
 * Bottom-right dock: the only always-visible part of the dev tools (a compact DEV header with
 * the bot light), the simulation shortcut and the settings button. The dev panel and the
 * settings menu open as popovers above it, so they never take room in the HUD layout.
 */
export function HudDock() {
  const openStartScreen = useGameStore((s) => s.openStartScreen);
  const botActive = useGameStore((s) => s.bot.active);
  const [popover, setPopover] = useState<Popover>(null);
  const [simulationOpen, setSimulationOpen] = useState(false);
  const dockRef = useRef<HTMLDivElement>(null);

  const close = () => {
    if (popover === 'dev') useGameStore.getState().engine?.emitSfx({ type: 'ui_back', context: 'debug_close' });
    setPopover(null);
  };

  // The settings menu closes on a click elsewhere. The dev tools stay open while the player
  // builds on the map (they are used alongside it): only their button or Escape closes them.
  useEffect(() => {
    if (popover !== 'settings') return;
    const onMouseDown = (e: MouseEvent) => {
      if (dockRef.current && !dockRef.current.contains(e.target as Node)) setPopover(null);
    };
    document.addEventListener('mousedown', onMouseDown);
    return () => document.removeEventListener('mousedown', onMouseDown);
  }, [popover]);

  // Escape closes the open popover first. On document, so it runs before the game's Escape
  // (window) and keeps it from also cancelling the tool; a modal layer stops it before both.
  useEffect(() => {
    if (popover === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      close();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  });

  const devOpen = popover === 'dev';
  const toggleDev = () => (devOpen ? close() : setPopover('dev'));
  const toggleSimulation = () => {
    if (devOpen && simulationOpen) {
      setSimulationOpen(false);
    } else {
      setSimulationOpen(true);
      setPopover('dev');
    }
  };

  return (
    <div ref={dockRef} className="pointer-events-auto relative">
      <Panel className="flex items-center gap-2 p-2">
        <EnergyLinkSource />
        <button
          type="button"
          onClick={toggleDev}
          aria-expanded={devOpen}
          aria-label="Outils de développement"
          title="Outils de développement"
          className={cn(
            'inline-flex cursor-pointer items-center gap-2 rounded-sm border border-dashed border-ink-faint px-2 py-1 font-mono text-kicker text-ink-muted hover:text-ink',
            'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor',
          )}
        >
          <span>DEV</span>
          <BotStatusIndicator active={botActive} />
          <Icon icon={devOpen ? ChevronDown : ChevronUp} size={14} />
        </button>
        <Button
          variant="icon"
          onClick={toggleSimulation}
          aria-pressed={devOpen && simulationOpen}
          aria-label="Outils de simulation"
          title="Outils de simulation"
          className={cn(devOpen && simulationOpen && 'text-phosphor')}
        >
          <Icon icon={SlidersHorizontal} size={20} />
        </Button>
        <Button
          variant="icon"
          onClick={() => (popover === 'settings' ? setPopover(null) : setPopover('settings'))}
          aria-expanded={popover === 'settings'}
          aria-label="Paramètres"
          title="Paramètres"
          className={cn(popover === 'settings' && 'text-phosphor')}
        >
          <Icon icon={Settings} size={20} />
        </Button>
      </Panel>
      {devOpen && <DevPanel simulationOpen={simulationOpen} />}
      {popover === 'settings' && (
        <SettingsMenu
          onMainMenu={() => {
            setPopover(null);
            openStartScreen();
          }}
        />
      )}
    </div>
  );
}
