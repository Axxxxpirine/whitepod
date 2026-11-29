import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Settings } from 'lucide-react';
import { getBuildingType, resourceTypeLabel } from '@/game/data/buildingCatalog';
import { formatDuration } from '@/game/ui/numberPresentation';
import { RESOURCE_ENTRIES } from '@/game/ui/resourcePresentation';
import { useGameStore } from '@/store/useGameStore';
import { BotControlsPanel } from './hud/bot/BotControlsPanel';
import { SelectedBuildingPanel } from './hud/SelectedBuildingPanel';
import { SelectedResourceTooltip } from './hud/SelectedResourceTooltip';
import { BuildingPicker } from './hud/BuildingPicker';
import { GoalCard } from './hud/GoalCard';
import { MinimapFrame } from './hud/MinimapFrame';
import { StatusPanel } from './hud/StatusPanel';
import { ToolModeIndicator } from './hud/ToolModeIndicator';
import { Chip, Icon, Panel, PanelHeading } from './ui';

/** A shorter absence is not worth a summary (switching tabs for a moment). */
const IDLE_SUMMARY_MIN_SECONDS = 60;

export function GameHUD() {
  const engine = useGameStore((s) => s.engine);
  const selectedTool = useGameStore((s) => s.selectedTool);
  const musicVolume = useGameStore((s) => s.musicVolume);
  const sfxVolume = useGameStore((s) => s.sfxVolume);
  const pendingEnergyLinkSource = useGameStore((s) => s.pendingEnergyLinkSource);
  const linkSolarOnPlacement = useGameStore((s) => s.linkSolarOnPlacement);
  const idleSummary = useGameStore((s) => s.idleSummary);
  const setMusicVolume = useGameStore((s) => s.setMusicVolume);
  const setSfxVolume = useGameStore((s) => s.setSfxVolume);
  const openStartScreen = useGameStore((s) => s.openStartScreen);
  const setLinkSolarOnPlacement = useGameStore((s) => s.setLinkSolarOnPlacement);
  const setIdleSummary = useGameStore((s) => s.setIdleSummary);

  const [consoleOpen, setConsoleOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsRef = useRef<HTMLDivElement>(null);
  const [input, setInput] = useState('');
  const [history, setHistory] = useState<{ text: string; type: 'input' | 'output' | 'error' }[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!idleSummary || idleSummary.appliedSeconds < IDLE_SUMMARY_MIN_SECONDS) return;
    const timeoutId = window.setTimeout(() => {
      setIdleSummary(null);
    }, 7000);
    return () => window.clearTimeout(timeoutId);
  }, [idleSummary, setIdleSummary]);

  const energyLinkSelected = selectedTool.kind === 'energy_link';

  const pendingEnergyLinkSourceName = useMemo(() => {
    if (!engine || pendingEnergyLinkSource === null) return null;
    const source = engine.getBuildings().get(pendingEnergyLinkSource);
    if (!source) return null;
    return getBuildingType(source.typeId)?.name ?? null;
  }, [engine, pendingEnergyLinkSource]);
  const idleSummaryText = useMemo(() => {
    if (!idleSummary || idleSummary.appliedSeconds < IDLE_SUMMARY_MIN_SECONDS) return null;
    const durationLabel = formatDuration(idleSummary.appliedSeconds);
    const delta = idleSummary.resourceDelta;
    const deltaEntries = RESOURCE_ENTRIES
      .filter((r) => delta[r.key] !== 0)
      .map((r) => `+${delta[r.key]} ${resourceTypeLabel(r.type).toLowerCase()}`);
    return {
      durationLabel,
      deltaLabel: deltaEntries.length > 0 ? deltaEntries.join(', ') : 'aucune production',
      capped: idleSummary.capped,
    };
  }, [idleSummary]);

  const executeCommand = useCallback(
    (cmd: string) => {
      if (!engine) {
        setHistory((h) => [...h, { text: cmd, type: 'input' }, { text: 'Moteur non initialisé', type: 'error' }]);
        return;
      }

      setHistory((h) => [...h, { text: `> ${cmd}`, type: 'input' }]);

      try {
        const fn = new Function('engine', `return ${cmd}`);
        const result = fn(engine);
        const output = result === undefined ? 'undefined' : JSON.stringify(result);
        setHistory((h) => [...h, { text: output, type: 'output' }]);
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        setHistory((h) => [...h, { text: msg, type: 'error' }]);
      }

      requestAnimationFrame(() => {
        scrollRef.current?.scrollTo(0, scrollRef.current.scrollHeight);
      });
    },
    [engine],
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && input.trim()) {
      executeCommand(input.trim());
      setInput('');
    }
  };

  useEffect(() => {
    if (!settingsOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (settingsRef.current && !settingsRef.current.contains(e.target as Node)) {
        setSettingsOpen(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    return () => document.removeEventListener('mousedown', onMouseDown);
  }, [settingsOpen]);



  return (
    <div className="pointer-events-none fixed inset-0 z-50 select-none">
      {idleSummaryText && (
        <div className="pointer-events-auto absolute top-3 left-1/2 -translate-x-1/2">
          <Panel role="status" className="px-3 py-2 text-xs text-ink">
            <div className="flex items-baseline gap-2">
              <PanelHeading>Progression hors ligne</PanelHeading>
              <span className="tabular-nums">{idleSummaryText.durationLabel}</span>
            </div>
            <div className="mt-1 tabular-nums text-ink-muted">{idleSummaryText.deltaLabel}</div>
            {idleSummaryText.capped && (
              <div className="mt-1 text-accent-warm">Limite de <span className="tabular-nums">8 h</span> atteinte.</div>
            )}
          </Panel>
        </div>
      )}

      <StatusPanel />

      <MinimapFrame />
      <GoalCard />
      <SelectedBuildingPanel />
      <SelectedResourceTooltip />

      {consoleOpen && (
        <Panel elevated className="pointer-events-auto absolute right-3 bottom-20 w-96 max-w-[calc(100vw-1.5rem)] overflow-hidden tabular-nums text-xs">
          <div ref={scrollRef} className="h-48 space-y-0.5 overflow-y-auto p-2">
            {history.length === 0 && (
              <div className="text-ink-muted">Exemples : engine.placeResource(x, y, type), engine.removeResource(x, y)…</div>
            )}
            {history.map((entry, i) => (
              <div
                key={i}
                className={
                  entry.type === 'input'
                    ? 'text-ink'
                    : entry.type === 'error'
                      ? 'text-error'
                      : 'text-ok'
                }
              >
                {entry.text}
              </div>
            ))}
          </div>
          <div className="flex border-t border-border">
            <span className="px-2 py-1 text-ink-muted">&gt;</span>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              className="flex-1 bg-transparent py-1 pr-2 text-ink outline-none"
              placeholder="engine.placeResource(10, 10, 1)"
              autoFocus
            />
          </div>
        </Panel>
      )}

      <div className="pointer-events-none absolute inset-x-0 bottom-0 p-3">
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-3">
          <div className="flex min-w-0 items-end justify-self-start">
            <div className="pointer-events-auto flex flex-col items-start gap-2">
              <ToolModeIndicator />
              <div className="inline-flex rounded-sm border border-border bg-surface/90 px-2 py-1 text-xs text-ink-muted backdrop-blur-md">
                Molette : zoom · Clic droit ou WASD : déplacer · Espace : recentrer
              </div>
              <HoverCoordinates />
            </div>
          </div>

          <div className="pointer-events-auto justify-self-center">
            <Panel className="flex flex-col items-center gap-2 px-3 py-2 text-ink">
              <PanelHeading className="text-xs text-ink-muted">Construction</PanelHeading>
              <BuildingPicker />
            </Panel>
          </div>

          <div className="flex min-w-0 flex-col items-end gap-2 justify-self-end">
            <BotControlsPanel />

            <Panel className="pointer-events-auto flex items-center gap-2 px-2 py-2 text-ink">
              {energyLinkSelected && (
                <div className="flex items-center gap-2 rounded-sm border border-border bg-surface-2 px-2 py-1 text-xs text-ink-muted">
                  <span className="label">Source</span>
                  <span className="tabular-nums text-ink">{pendingEnergyLinkSourceName ?? '-'}</span>
                </div>
              )}
              <div className="relative" ref={settingsRef}>
                <button
                  type="button"
                  onClick={() => setSettingsOpen((o) => !o)}
                  aria-expanded={settingsOpen}
                  aria-label="Paramètres"
                  title="Paramètres"
                  className={`cursor-pointer rounded-sm px-2 py-2 transition-colors ${settingsOpen ? 'bg-surface-2 text-ink' : 'bg-surface text-ink-muted hover:bg-surface-2 hover:text-ink'}`}
                >
                  <Icon icon={Settings} className="h-4 w-4" />
                </button>

                {settingsOpen && (
                  <Panel elevated className="absolute bottom-full right-0 mb-2 min-w-48 p-2">
                    <p className="label mb-1 px-2 text-ink-muted">Paramètres</p>

                    <button
                      type="button"
                      onClick={() => setLinkSolarOnPlacement(!linkSolarOnPlacement)}
                      aria-pressed={linkSolarOnPlacement}
                      title="Après pose d'un panneau solaire, passe en mode lien"
                      className="flex w-full cursor-pointer items-center justify-between rounded-sm px-2 py-1 text-xs text-ink transition-colors hover:bg-surface-2"
                    >
                      <span>Lier après pose</span>
                      <Chip tone={linkSolarOnPlacement ? 'accent' : 'muted'} className="ml-3">
                        {linkSolarOnPlacement ? 'ON' : 'OFF'}
                      </Chip>
                    </button>

                    <div className="space-y-1 px-2 py-1">
                      <div className="label text-ink-muted">Volume musique</div>
                      <input
                        aria-label="Volume de la musique"
                        type="range"
                        min={0}
                        max={1}
                        step={0.01}
                        value={musicVolume}
                        onChange={(e) => setMusicVolume(Number(e.target.value))}
                        className="w-full accent-accent"
                      />
                      <div className="flex items-center justify-between text-[11px] tabular-nums text-ink-muted">
                        <span>0%</span>
                        <span>{Math.round(musicVolume * 100)}%</span>
                        <span>100%</span>
                      </div>
                    </div>

                    <div className="space-y-1 px-2 py-1">
                      <div className="label text-ink-muted">Volume effets</div>
                      <input
                        aria-label="Volume des effets"
                        type="range"
                        min={0}
                        max={1}
                        step={0.01}
                        value={sfxVolume}
                        onChange={(e) => setSfxVolume(Number(e.target.value))}
                        className="w-full accent-accent"
                      />
                      <div className="flex items-center justify-between text-[11px] tabular-nums text-ink-muted">
                        <span>0%</span>
                        <span>{Math.round(sfxVolume * 100)}%</span>
                        <span>100%</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setConsoleOpen((open) => {
                          if (open) {
                            engine?.emitSfx({ type: 'ui_back', context: 'console_close' });
                          }
                          return !open;
                        })
                      }
                      aria-pressed={consoleOpen}
                      className="flex w-full cursor-pointer items-center justify-between rounded-sm px-2 py-1 text-xs text-ink transition-colors hover:bg-surface-2"
                    >
                      <span>Console</span>
                      <span className="ml-3 tabular-nums text-[11px] text-ink-muted">&gt;_</span>
                    </button>

                    <div className="my-1 border-t border-border" />

                    <button
                      type="button"
                      onClick={() => {
                        const logger = useGameStore.getState().actionLogger;
                        if (!logger) return;

                        const blob = new Blob([logger.exportToJson()], { type: 'application/json' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `whitepod-actions-${Date.now()}.json`;
                        a.click();
                        URL.revokeObjectURL(url);

                        engine?.emitSfx({ type: 'ui_confirm', context: 'export_actions' });
                      }}
                      className="flex w-full cursor-pointer items-center justify-between rounded-sm px-2 py-1 text-xs text-ink transition-colors hover:bg-surface-2"
                    >
                      <span>Exporter les actions</span>
                      <span className="tabular-nums text-[11px] text-ink-muted">
                        {useGameStore.getState().actionLogger?.getActions().length ?? 0}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSettingsOpen(false);
                        openStartScreen();
                      }}
                      className="flex w-full cursor-pointer items-center rounded-sm px-2 py-1 text-xs text-ink transition-colors hover:bg-surface-2"
                    >
                      Menu principal
                    </button>
                  </Panel>
                )}
              </div>
            </Panel>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Tile under the pointer. On its own so that moving the mouse does not re-render the whole HUD. */
function HoverCoordinates() {
  const hoverTile = useGameStore((s) => s.hoverTile);
  if (!hoverTile) return null;
  return (
    <div className="inline-flex rounded-sm border border-border bg-surface/90 px-2 py-1 tabular-nums text-xs text-ink-muted backdrop-blur-md">
      {hoverTile.x}, {hoverTile.y}
    </div>
  );
}
