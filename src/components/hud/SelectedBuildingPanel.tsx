import { memo, useEffect, useState } from 'react';
import {
  BATTERY_BASIC_BUILDING_TYPE_ID,
  MERGER_BASIC_BUILDING_TYPE_ID,
  SOLAR_PANEL_BUILDING_TYPE_ID,
  SPLITTER_BASIC_BUILDING_TYPE_ID,
  beltTierOf,
  getBuildingType,
  isExtractorTypeId,
  isFuelCellTypeId,
  isProcessorTypeId,
  isStorageTypeId,
} from '@/game/data/buildingCatalog';
import { deleteSelectedBuilding } from '@/game/input/deleteSelection';
import { beltToolLabel } from '@/game/ui/buildingPresentation';
import { getBuildingIcon } from '@/game/ui/toolbarIcons';
import type { BuildingTypeId } from '@/game/types';
import { TILE_SIZE } from '@/game/constants';
import { useGameStore } from '@/store/useGameStore';
import { BuildingStatsPanel } from '../BuildingStatsPanel';
import { Icon } from '../ui';
import { InspectorPanel } from './InspectorPanel';

function SelectedBuildingPanelView() {
  const engine = useGameStore((s) => s.engine);
  const selectedBuildingId = useGameStore((s) => s.selectedBuildingId);
  const selectedBuildingAnchor = useGameStore((s) => s.selectedBuildingAnchor);
  const selectedTool = useGameStore((s) => s.selectedTool);
  const energyVersion = useGameStore((s) => s.engine?.energyNetwork.version ?? 0);

  const [worldTick, setWorldTick] = useState(0);
  useEffect(() => {
    if (!engine) return;
    return engine.subscribe((kind) => {
      if (kind === 'world') setWorldTick((t) => t + 1);
    });
  }, [engine]);
  if (!engine || selectedBuildingId === null || !selectedBuildingAnchor || selectedTool.kind === 'energy_link') return null;
  const building = engine.getBuildings().get(selectedBuildingId);
  if (!building) return null;
  const type = getBuildingType(building.typeId);
  if (!type) return null;
  // A belt is one thing to the player, whatever the shape of the piece clicked.
  const beltTier = beltTierOf(building.typeId);
  const title = beltTier ? beltToolLabel(beltTier) : type.name;
  const { x: anchorX, y: anchorY } = selectedBuildingAnchor;
  const onScreen =
    anchorX >= 0 &&
    anchorX <= engine.viewport.screenWidth &&
    anchorY >= 0 &&
    anchorY <= engine.viewport.screenHeight;
  if (!onScreen) return null;

  const icon = getBuildingIcon(building.typeId);

  return (
    <InspectorPanel
      anchor={selectedBuildingAnchor}
      buildingTopY={selectedBuildingAnchor.y - type.footprint.h * TILE_SIZE * engine.viewport.zoom}
      viewportHeight={engine.viewport.screenHeight}
      art={
        icon.kind === 'sprite' ? (
          <img src={icon.src} alt="" className="size-10 object-contain" draggable={false} />
        ) : (
          <Icon icon={icon.Icon} size={28} strokeWidth={1.5} className="text-ink" />
        )
      }
      kicker={buildingKicker(building.typeId)}
      title={title}
      onDelete={type.permanent ? undefined : () => deleteSelectedBuilding(useGameStore)}
      deleteLabel={beltTier ? 'Supprimer le convoyeur' : 'Supprimer le bâtiment'}
      deleteHint={beltTier ? 'Supprimer tout le convoyeur (Suppr)' : 'Supprimer le bâtiment (Suppr)'}
    >
      <BuildingStatsPanel building={building} engine={engine} worldTick={worldTick} energyVersion={energyVersion} />
    </InspectorPanel>
  );
}

/** The family of a building, above its name. */
function buildingKicker(typeId: BuildingTypeId): string {
  if (beltTierOf(typeId)) return 'Transport';
  if (isProcessorTypeId(typeId)) return 'Transformation';
  if (isStorageTypeId(typeId)) return 'Stockage';
  if (isExtractorTypeId(typeId)) return 'Extraction';
  if (typeId === MERGER_BASIC_BUILDING_TYPE_ID || typeId === SPLITTER_BASIC_BUILDING_TYPE_ID) return 'Jonction';
  if (
    typeId === SOLAR_PANEL_BUILDING_TYPE_ID ||
    typeId === BATTERY_BASIC_BUILDING_TYPE_ID ||
    isFuelCellTypeId(typeId)
  ) {
    return 'Alimentation';
  }
  return 'Bâtiment';
}

/** Renders from its own subscriptions: the HUD around it re-renders several times a second. */
export const SelectedBuildingPanel = memo(SelectedBuildingPanelView);
