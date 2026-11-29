import { useCallback, useRef } from 'react';
import { BuildBar } from './hud/BuildBar';
import { CoordinatesChip } from './hud/CoordinatesChip';
import { GoalCard } from './hud/GoalCard';
import { HelpCard } from './hud/HelpCard';
import { HudDock } from './hud/HudDock';
import { IdleSummaryToast } from './hud/IdleSummaryToast';
import { measureHud } from './hud/measureHud';
import { MinimapFrame } from './hud/MinimapFrame';
import { SelectedBuildingPanel } from './hud/SelectedBuildingPanel';
import { SelectedResourceTooltip } from './hud/SelectedResourceTooltip';
import { StatusPanel } from './hud/StatusPanel';
import { ToolModeIndicator } from './hud/ToolModeIndicator';
import { useUiScale } from './hud/useUiScale';

/** Zone layout only: each zone owns its content and its own subscriptions. */
export function GameHUD() {
  const rootRef = useRef<HTMLDivElement>(null);

  const measure = useCallback(() => measureHud(rootRef.current), []);
  // Always-visible zones only: the dev and settings popovers are not part of the measure.
  const observe = useCallback(
    () => [rootRef.current, ...(rootRef.current?.querySelectorAll('[data-hud-zone], [data-hud]') ?? [])],
    [],
  );
  useUiScale({ observe, measure });

  return (
    <div ref={rootRef} className="pointer-events-none fixed inset-0 z-hud select-none">
      <IdleSummaryToast />

      <StatusPanel />

      <MinimapFrame />
      <GoalCard />
      <SelectedBuildingPanel />
      <SelectedResourceTooltip />

      {/* No z-hud here: the inspector must stay the only z-hud element above this row. */}
      <div
        data-hud="row"
        className="pointer-events-none absolute inset-x-0 bottom-0 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-3 px-4 pb-4"
      >
        <div className="relative justify-self-start">
          {/* Shown only while a tool is held or the pointer is over the map: out of flow and out of
              the fit measure, or the whole interface would rescale when the pointer enters the map. */}
          <div
            data-hud-transient
            className="pointer-events-auto absolute bottom-full left-0 mb-2 flex w-max flex-col items-start gap-2"
          >
            <ToolModeIndicator />
            <CoordinatesChip />
          </div>
          <div data-hud="left" className="pointer-events-auto flex flex-col items-start gap-2">
            <HelpCard />
          </div>
        </div>

        <div data-hud="center" className="pointer-events-auto justify-self-center">
          <BuildBar />
        </div>

        <div data-hud="right" className="flex flex-col items-end gap-2 justify-self-end">
          <HudDock />
        </div>
      </div>
    </div>
  );
}
