import { memo, useCallback, useEffect } from 'react';
import { beltTypeId, getBuildingType } from '@/game/data/buildingCatalog';
import type { GameEngine } from '@/game/engine/GameEngine';
import {
  beltToolLabel,
  entryDescription,
  entryVariants,
  nextBeltTool,
  nextBuildingTool,
  toolbarEntries,
  type BuildingToolbarEntry,
  type ToolbarEntry,
} from '@/game/ui/buildingPresentation';
import { costLines, type CostLine } from '@/game/ui/costPresentation';
import { lockedHint } from '@/game/ui/unlockPresentation';
import { getToolbarIcon, getVariantMark } from '@/game/ui/toolbarIcons';
import type { BeltTier, SelectedTool } from '@/game/types';
import { digitOf } from '@/game/input/keyboardShortcuts';
import { useGameStore } from '@/store/useGameStore';
import { Icon, Slot, Tooltip, type SlotState } from '@/components/ui';
import { BuildTooltip } from './BuildTooltip';
import { CostList } from './CostList';

function isEntryActive(entry: ToolbarEntry, tool: SelectedTool): boolean {
  if (entry.kind === 'building') {
    return tool.kind === 'building' && entryVariants(entry).includes(tool.buildingType);
  }
  return tool.kind === entry.tool;
}

/** The building an entry stands for right now: the active variant, its own type otherwise. */
function entryTypeId(entry: BuildingToolbarEntry, tool: SelectedTool): string {
  return isEntryActive(entry, tool) && tool.kind === 'building' ? tool.buildingType : entry.typeId;
}

function toolForEntry(entry: ToolbarEntry, current: SelectedTool, engine: GameEngine | null): SelectedTool {
  if (entry.kind === 'tool' && entry.tool === 'belt') return nextBeltTool(current, engine);
  if (entry.kind === 'building') return nextBuildingTool(entry, current, engine);
  if (isEntryActive(entry, current)) return { kind: 'select' };
  return { kind: entry.tool };
}

/** Belt tier the entry stands for right now: the active tool's, basic otherwise. */
function beltTierFor(entry: ToolbarEntry, tool: SelectedTool): BeltTier | null {
  if (entry.kind !== 'tool' || entry.tool !== 'belt') return null;
  return tool.kind === 'belt' ? (tool.tier ?? 'basic') : 'basic';
}

function entryLabel(entry: ToolbarEntry, tool: SelectedTool): string {
  const tier = beltTierFor(entry, tool);
  if (tier !== null) return beltToolLabel(tier);
  if (entry.kind === 'tool') return entry.label;
  const typeId = entryTypeId(entry, tool);
  return (typeId === entry.typeId ? entry.label : undefined) ?? getBuildingType(typeId)?.name ?? typeId;
}

/** Key of the sentence describing what the entry stands for right now (see `entryDescription`). */
function entryDescriptionKey(entry: ToolbarEntry, tool: SelectedTool): string {
  const tier = beltTierFor(entry, tool);
  if (tier === 'fast') return beltTypeId('fast', 'straight');
  if (entry.kind === 'building') return entryTypeId(entry, tool);
  return entry.tool;
}

/** Lock hint of a building entry; tools (belt, energy link) are always available. */
function entryLockedHint(entry: ToolbarEntry, engine: GameEngine | null): string | null {
  return entry.kind === 'building' ? lockedHint(engine, 'buildings', entry.typeId) : null;
}

interface EntryCost {
  readonly lines: readonly CostLine[];
  /** The belt tool is priced per segment: the route total shows while dragging. */
  readonly perSegment: boolean;
}

/** What one use of an entry costs from the global stock (empty in sandbox). */
function entryCost(entry: ToolbarEntry, tool: SelectedTool, engine: GameEngine | null): EntryCost {
  if (!engine) return { lines: [], perSegment: false };
  const tier = beltTierFor(entry, tool);
  const typeId = entry.kind === 'building' ? entryTypeId(entry, tool) : tier !== null ? beltTypeId(tier, 'straight') : null;
  if (typeId === null) return { lines: [], perSegment: false };
  const cost = engine.getBuildingCost(typeId);
  return { lines: costLines(cost, engine.getMissingResources(cost)), perSegment: entry.kind === 'tool' };
}

function BuildingPickerView() {
  const selectedTool = useGameStore((s) => s.selectedTool);
  const setSelectedTool = useGameStore((s) => s.setSelectedTool);
  const setSelectedBuilding = useGameStore((s) => s.setSelectedBuilding);
  const setSelectedBuildingAnchor = useGameStore((s) => s.setSelectedBuildingAnchor);
  const setPendingEnergyLinkSource = useGameStore((s) => s.setPendingEnergyLinkSource);
  const engine = useGameStore((s) => s.engine);
  // Re-render on world changes: milestones unlock entries, deliveries and
  // spending change what is affordable.
  useGameStore((s) => s.worldVersion);

  const selectEntry = useCallback(
    (entry: ToolbarEntry) => {
      if (entryLockedHint(entry, useGameStore.getState().engine) !== null) return;
      setSelectedBuilding(null);
      setSelectedBuildingAnchor(null);
      setPendingEnergyLinkSource(null);
      const state = useGameStore.getState();
      const nextTool = toolForEntry(entry, state.selectedTool, state.engine);
      setSelectedTool(nextTool);
      useGameStore.getState().engine?.emitSfx({ type: 'tool_select', tool: nextTool.kind });
    },
    [setSelectedTool, setSelectedBuilding, setSelectedBuildingAnchor, setPendingEnergyLinkSource],
  );

  // Keyboard shortcuts — bound at window level. Guarded against inputs so that
  // future text fields (naming, search, chat) don't steal keys.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const target = e.target;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        (target instanceof HTMLElement && target.isContentEditable)
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const shortcut = digitOf(e) ?? e.key.toLowerCase();
      const entry = toolbarEntries.find((t) => t.shortcut === shortcut);
      if (!entry) return;
      e.preventDefault();
      selectEntry(entry);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectEntry]);

  return (
    <div role="toolbar" aria-label="Sélection de bâtiment" className="flex items-start gap-1.5">
      {toolbarEntries.map((entry) => {
        const active = isEntryActive(entry, selectedTool);
        const key = entry.kind === 'building' ? `building:${entry.typeId}` : `tool:${entry.tool}`;
        const label = entryLabel(entry, selectedTool);
        const lockHint = entryLockedHint(entry, engine);
        const locked = lockHint !== null;
        const cost = locked ? null : entryCost(entry, selectedTool, engine);
        const short = cost?.lines.some((line) => line.missing > 0) ?? false;
        const state: SlotState = locked ? 'locked' : active ? 'active' : short ? 'unaffordable' : 'idle';
        const hotkey = entry.shortcut.toUpperCase();
        const tooltipId = `${key.replace(/[^a-z0-9_-]/gi, '-')}-tooltip`;
        const icon = getToolbarIcon(entry);
        const IconComponent = icon.kind === 'lucide' ? icon.Icon : null;
        const variantMark = active ? getVariantMark(selectedTool) : null;

        return (
          <Tooltip
            key={key}
            id={tooltipId}
            content={
              <BuildTooltip
                hotkey={hotkey}
                title={label}
                description={entryDescription(entryDescriptionKey(entry, selectedTool))}
                cost={cost}
                lockedHint={lockHint}
              />
            }
          >
            <Slot
              hotkey={hotkey}
              state={state}
              label={locked ? `${label}, verrouillé` : label}
              describedBy={tooltipId}
              onSelect={() => selectEntry(entry)}
              art={
                <>
                  {icon.kind === 'sprite' ? (
                    <img src={icon.src} alt="" className="size-12 object-contain" draggable={false} />
                  ) : (
                    IconComponent && <Icon icon={IconComponent} size={36} strokeWidth={1.5} className="text-ink" />
                  )}
                  {variantMark && (
                    <Icon
                      icon={variantMark}
                      size={14}
                      className="absolute bottom-1.5 left-1.5 text-phosphor"
                      data-testid="variant-mark"
                      aria-hidden="true"
                    />
                  )}
                </>
              }
              cost={
                cost && cost.lines.length > 0 ? (
                  <>
                    <CostList lines={cost.lines} size="compact" decorative />
                    {cost.perSegment && <span aria-hidden="true">/seg</span>}
                  </>
                ) : undefined
              }
            />
          </Tooltip>
        );
      })}
    </div>
  );
}

/** Renders from its own subscriptions: the HUD around it re-renders several times a second. */
export const BuildingPicker = memo(BuildingPickerView);
