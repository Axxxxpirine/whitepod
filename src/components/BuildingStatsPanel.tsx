import { memo } from 'react';
import { ArrowRight, Lock } from 'lucide-react';
import { RESOURCE_ENTRIES, getResourceSprite } from '@/game/ui/resourcePresentation';
import { lockedHint } from '@/game/ui/unlockPresentation';
import {
  BATTERY_BASIC_BUILDING_TYPE_ID,
  CONVERTER_BUILDING_TYPE_ID,
  extractorRatePerMinute,
  isExtractorTypeId,
  isFuelCellTypeId,
  MERGER_BASIC_BUILDING_TYPE_ID,
  SPLITTER_BASIC_BUILDING_TYPE_ID,
  SOLAR_PANEL_BUILDING_TYPE_ID,
  getBuildingType,
  isBeltTypeId,
  isProcessorTypeId,
  isStorageTypeId,
  resourceTypeLabel,
} from '@/game/data/buildingCatalog';
import { getRecipesForBuilding, type Recipe } from '@/game/data/recipeCatalog';
import type { GameEngine } from '@/game/engine/GameEngine';
import { PortKind, type Building } from '@/game/types';
import { cn } from '@/lib/utils';
import { useGameStore } from '@/store/useGameStore';
import { resolveBeltFlow } from '@/game/flow/resolveBeltFlow';
import { formatAmount } from '@/game/ui/depositPresentation';
import { energyInClockHours, formatEnergy, formatRate } from '@/game/ui/numberPresentation';
import { BeltFlowStats } from './BeltFlowStats';
import { InspectorRow, StatusChip, type InspectorTone } from './hud/InspectorPanel';
import { Icon, Kicker, ProgressBar, Readout, Screen } from './ui';

interface BuildingStatsPanelProps {
  building: Building;
  engine: GameEngine;
  /** Cache-buster: incremented on world changes so the panel recalculates. */
  worldTick: number;
  /** Cache-buster: incremented on energy topology changes. */
  energyVersion: number;
}

export const BuildingStatsPanel = memo(function BuildingStatsPanel({ building, engine }: BuildingStatsPanelProps) {
  const showsTimeDependentEnergy =
    building.typeId === BATTERY_BASIC_BUILDING_TYPE_ID || building.typeId === SOLAR_PANEL_BUILDING_TYPE_ID;
  useGameStore((s) => showsTimeDependentEnergy ? s.simulationTime : null);
  if (isBeltTypeId(building.typeId)) return <BeltFlowStats building={building} engine={engine} />;

  let rows: React.ReactNode = null;

  if (isExtractorTypeId(building.typeId)) {
    const resource = engine.getResourceAt(building.origin.x, building.origin.y);
    const { isPowered, label: powerLabel, tone: powerTone } = powerStatus(engine, building.id);
    const remaining = engine.getDepositRemaining(building.id) ?? 0;
    const exhausted = remaining === 0;
    const rate = isPowered && !exhausted ? extractorRatePerMinute(building.typeId) : 0;
    // Amber means "not enough".
    const depositValue = exhausted ? 'Épuisé' : engine.depletesDeposits ? formatAmount(remaining) : 'Illimité';

    rows = (
      <>
        <InspectorRow label="Ressource" value={resourceTypeLabel(resource)} />
        <InspectorRow label="Gisement" value={depositValue} tone={exhausted ? 'amber' : 'default'} />
        <InspectorRow label="Énergie" value={powerLabel} tone={powerTone} />
        <InspectorRow label="Débit" value={formatRate(rate)} muted={!isPowered} />
      </>
    );
  } else if (isStorageTypeId(building.typeId)) {
    const stock = engine.getStorageInventory(building.id) ?? engine.getResourceCounts();
    const visibleStock = RESOURCE_ENTRIES.filter((r) => stock[r.key] > 0);

    rows = visibleStock.length > 0 ? (
      <div role="group" aria-label="Stock" className="grid grid-cols-3 gap-2">
        {visibleStock.map((r) => (
          <ResourceStockCard key={r.key} sprite={r.sprite} alt={resourceTypeLabel(r.type)} count={stock[r.key]} />
        ))}
      </div>
    ) : (
      <div className="py-1 text-center font-sans text-small text-ink-muted">Stockage vide</div>
    );
  } else if (building.typeId === BATTERY_BASIC_BUILDING_TYPE_ID) {
    const batterySpec = getBuildingType(building.typeId)?.energy?.battery;
    if (batterySpec) {
      const charge = engine.batteryCharges.get(building.id) ?? 0;
      const percent = Math.round((charge / batterySpec.capacity) * 100);

      rows = (
        <>
          <InspectorRow label="Charge" value={`${percent}%`} tone={percent < 20 ? 'amber' : 'default'} />
          <InspectorRow
            label="Réserve"
            value={`${energyInClockHours(charge)} / ${formatEnergy(batterySpec.capacity)}`}
          />
          <ProgressBar value={charge / batterySpec.capacity} label="Charge de la batterie" segmented tone={percent < 20 ? 'amber' : 'phosphor'} />
        </>
      );
    }
  } else if (building.typeId === MERGER_BASIC_BUILDING_TYPE_ID || building.typeId === SPLITTER_BASIC_BUILDING_TYPE_ID) {
    // Junctions: a merger counts its inputs, a splitter its outputs.
    const isSplitter = building.typeId === SPLITTER_BASIC_BUILDING_TYPE_ID;
    const sideKind = isSplitter ? PortKind.Output : PortKind.Input;
    const buildingType = getBuildingType(building.typeId);
    const totalSide = buildingType?.ports.filter((p) => p.kind === sideKind).length ?? 3;
    const connections = engine.getConnectionsOf(building.id);
    const connectedSide = connections.filter((c) =>
      isSplitter ? c.from.building === building.id : c.to.building === building.id,
    ).length;

    // What flows through: the same upstream walk as the belt panel (machines count by their output).
    const resourceSet = new Set(resolveBeltFlow(engine, building.id).map((entry) => resourceTypeLabel(entry.resourceType)));

    const resourceList = resourceSet.size > 0 ? [...resourceSet].join(', ') : 'Aucune';

    rows = (
      <>
        <InspectorRow label={isSplitter ? 'Sorties' : 'Entrées'} value={`${connectedSide}/${totalSide}`} />
        <InspectorRow label="Ressources" value={resourceList} />
      </>
    );
  } else if (isFuelCellTypeId(building.typeId)) {
    const fuel = getBuildingType(building.typeId)!.fuel!;
    const burning = (engine.getFuelBurnRemaining(building.id) ?? 0) > 0;

    const fuelList = fuel.inputs.map((input) => resourceTypeLabel(input.resourceType)).join(', ');

    rows = (
      <>
        <InspectorRow label="Puissance" value={`${burning ? fuel.powerKw : 0} kW`} tone={burning ? 'phosphor' : 'default'} muted={!burning} />
        {/* Amber means "not enough". */}
        <InspectorRow label="Combustible" value={burning ? 'En marche' : 'À court'} tone={burning ? 'default' : 'amber'} />
        <InspectorRow label="Consomme" value={`${fuelList} · ${formatRate(60 / fuel.burnSeconds)}`} />
      </>
    );
  } else if (building.typeId === SOLAR_PANEL_BUILDING_TYPE_ID) {
    const production = getBuildingType(building.typeId)?.energy?.production ?? 0;
    const network = engine.getEnergyStatsForBuilding(building.id);
    const surplusValue = network !== null ? `${Math.round(network.surplusPower)} kW` : 'Réseau isolé';
    const surplusTone: InspectorTone = network === null ? 'default' : network.surplusPower >= 0 ? 'phosphor' : 'red';
    const demandValue = network !== null ? `${Math.round(network.demandedConsumption)} kW` : '0 kW';

    rows = (
      <>
        <InspectorRow label="Puissance nominale" value={`${production} kW`} />
        <InspectorRow
          label={network !== null && network.surplusPower < 0 ? 'Déficit réseau' : 'Surplus réseau'}
          value={surplusValue}
          tone={surplusTone}
          muted={network === null}
        />
        <InspectorRow label="Demande" value={demandValue} muted={!network} />
      </>
    );
  }

  if (isProcessorTypeId(building.typeId)) {
    const buildingKind = building.typeId === CONVERTER_BUILDING_TYPE_ID ? 'converter' : 'synthesizer';
    const recipes = getRecipesForBuilding(buildingKind as 'converter' | 'synthesizer');
    const state = engine.getProcessorState(building.id);
    const activeRecipeId = state?.recipeId ?? null;
    const activeRecipe = recipes.find((recipe) => recipe.id === activeRecipeId) ?? null;
    const logistics = engine.getProcessorLogisticsStatus(building.id);
    const power = powerStatus(engine, building.id);

    const input = !activeRecipe
      ? { value: '—', tone: 'default' as InspectorTone }
      : logistics?.badInput
        ? { value: 'Incompatible', tone: 'red' as InspectorTone }
        : logistics?.missingInput
          ? { value: 'Manquante', tone: 'amber' as InspectorTone }
          : { value: 'Fournie', tone: 'default' as InspectorTone };
    const output = !activeRecipe
      ? { value: '—', tone: 'default' as InspectorTone }
      : logistics?.blockedOutput
        ? { value: 'Bloquée', tone: 'amber' as InspectorTone }
        : { value: 'Libre', tone: 'default' as InspectorTone };

    rows = (
      <>
        {activeRecipe && (
          <>
            <ActiveRecipeRow recipe={activeRecipe} />
            <ProgressBar
              value={(state?.cycleProgress ?? 0) / activeRecipe.cycleSeconds}
              label="Cycle"
              segmented
            />
          </>
        )}
        <InspectorRow label="Entrée" value={input.value} tone={input.tone} />
        <InspectorRow label="Sortie" value={output.value} tone={output.tone} />
        <InspectorRow label="Énergie" value={power.label} tone={power.tone} />
        <ProcessorStatus
          hasRecipe={activeRecipe !== null}
          powered={power.isPowered}
          badInput={logistics?.badInput ?? false}
          missingInput={logistics?.missingInput ?? false}
          blockedOutput={logistics?.blockedOutput ?? false}
        />
        <div className="flex flex-col gap-2">
          <Kicker>Recette</Kicker>
          <div role="group" aria-label="Recettes" className="grid grid-cols-3 gap-2">
            {recipes.map((recipe) => (
              <RecipeCard
                key={recipe.id}
                recipe={recipe}
                active={recipe.id === activeRecipeId}
                lockHint={lockedHint(engine, 'recipes', recipe.id)}
                onClick={() => {
                  engine.setProcessorRecipe(
                    building.id,
                    recipe.id === activeRecipeId ? null : recipe.id,
                  );
                }}
              />
            ))}
          </div>
        </div>
      </>
    );
  }

  if (!rows) return null;

  return <div className="flex flex-col gap-2">{rows}</div>;
});

/**
 * Power line of a consumer: a machine nothing is linked to reads "Non relié"
 * (link it), one on a network that cannot feed it "Non alimenté" (add power).
 */
function powerStatus(engine: GameEngine, buildingId: number): { isPowered: boolean; label: string; tone: InspectorTone } {
  const powerState = engine.getBuildingPowerState(buildingId);
  if (powerState === 'powered') return { isPowered: true, label: 'Alimenté', tone: 'phosphor' };
  if (powerState === 'neutral') return { isPowered: false, label: 'Non connecté', tone: 'default' };
  const linked = engine.getEnergyLinkedBuildings(buildingId).length > 0;
  return { isPowered: false, label: linked ? 'Non alimenté' : 'Non relié', tone: 'red' };
}

/** What the machine is doing, worst problem first. */
function ProcessorStatus({
  hasRecipe,
  powered,
  badInput,
  missingInput,
  blockedOutput,
}: {
  hasRecipe: boolean;
  powered: boolean;
  badInput: boolean;
  missingInput: boolean;
  blockedOutput: boolean;
}) {
  if (!hasRecipe) return <StatusChip tone="off">Inactif</StatusChip>;
  if (badInput) return <StatusChip tone="error">Entrée incompatible</StatusChip>;
  if (!powered) return <StatusChip tone="warn">À l’arrêt</StatusChip>;
  if (missingInput) return <StatusChip tone="warn">En attente d’entrée</StatusChip>;
  if (blockedOutput) return <StatusChip tone="warn">Sortie bloquée</StatusChip>;
  return <StatusChip tone="ok">En marche</StatusChip>;
}

/** Inputs → output of the recipe in progress, with its output rate. */
function ActiveRecipeRow({ recipe }: { recipe: Recipe }) {
  const outputLabel = resourceTypeLabel(recipe.output.resourceType);
  const perMinute = (60 / recipe.cycleSeconds) * recipe.output.amount;
  return (
    <div
      role="group"
      aria-label={`Recette active : ${formatRecipeInputs(recipe)} vers ${outputLabel}`}
      className="flex items-center gap-2 rounded-sm bg-console-raised px-2 py-2 shadow-raised"
    >
      {recipe.inputs.map((input) => (
        <ResourceArt key={input.resourceType} resourceType={input.resourceType} />
      ))}
      <Icon icon={ArrowRight} size={14} className="text-ink-faint" aria-hidden="true" />
      <ResourceArt resourceType={recipe.output.resourceType} />
      <span className="min-w-0 truncate font-sans text-small font-semibold text-ink">{outputLabel}</span>
      <Readout value={formatRate(perMinute)} size="small" className="ml-auto text-ink-muted" />
    </div>
  );
}

function ResourceArt({ resourceType }: { resourceType: Recipe['output']['resourceType'] }) {
  const sprite = getResourceSprite(resourceType);
  return sprite ? (
    <img src={sprite} alt="" className="size-6 shrink-0 object-contain" />
  ) : (
    <span aria-hidden="true" className="size-6 shrink-0" />
  );
}

function ResourceStockCard({ sprite, alt, count }: { sprite: string; alt: string; count: number }) {
  return (
    <Screen className="px-1 py-2">
      <div className="relative flex min-h-11 items-center justify-center">
        <Readout value={String(count)} size="small" className="absolute top-0 left-0 px-1" />
        <img src={sprite} className="size-8 object-contain" alt={alt} />
      </div>
      <div className="mt-1 text-center font-sans text-kicker leading-tight text-ink">{alt}</div>
    </Screen>
  );
}

function RecipeCard({
  recipe,
  active,
  lockHint,
  onClick,
}: {
  recipe: Recipe;
  active: boolean;
  /** Set when the recipe is locked (campaign): shown instead of the inputs. */
  lockHint: string | null;
  onClick: () => void;
}) {
  const outputLabel = resourceTypeLabel(recipe.output.resourceType);
  const inputLabel = formatRecipeInputs(recipe);
  const sprite = getResourceSprite(recipe.output.resourceType);
  const locked = lockHint !== null;

  return (
    <button
      type="button"
      onClick={locked ? undefined : onClick}
      aria-label={locked ? `Recette ${outputLabel}, verrouillée` : `Recette ${outputLabel}`}
      aria-pressed={active}
      aria-disabled={locked || undefined}
      title={lockHint ?? undefined}
      className={cn(
        'rounded-sm px-1 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor',
        locked
          ? 'cursor-not-allowed bg-console-raised text-ink-muted shadow-raised'
          : active
            ? 'cursor-pointer bg-screen text-ink shadow-[inset_0_0_0_2px_var(--color-phosphor)]'
            : 'cursor-pointer bg-console-raised text-ink-muted shadow-raised hover:bg-line',
      )}
    >
      <div className={cn('relative flex min-h-11 items-center justify-center', locked && 'opacity-30 grayscale')}>
        <Readout value={`${recipe.output.amount}x`} size="small" className="absolute top-0 left-0 px-1" />
        {sprite ? (
          <img src={sprite} className="size-8 object-contain" alt={outputLabel} />
        ) : (
          <div aria-hidden="true" className="size-8" />
        )}
      </div>
      <div className="mt-1 text-center font-sans text-kicker leading-tight text-ink">{outputLabel}</div>
      <div className="mt-1 font-sans text-kicker leading-snug text-ink-muted">
        {locked ? (
          <span className="flex items-start gap-1">
            <Icon icon={Lock} size={10} className="mt-px" aria-hidden="true" />
            {lockHint}
          </span>
        ) : (
          inputLabel
        )}
      </div>
    </button>
  );
}

function formatRecipeInputs(recipe: Recipe): string {
  return recipe.inputs.map((i) => `${i.amount}x ${resourceTypeLabel(i.resourceType)}`).join(' + ');
}
