import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { BuildingStatsPanel } from '@/components/BuildingStatsPanel';
import { GameMode } from '@/game/data/gameMode';
import { resourceStockKey } from '@/game/data/resourceStock';
import { GameEngine } from '@/game/engine/GameEngine';
import { TileType } from '@/game/types';

function makeEngine() {
  const engine = new GameEngine(640, 480);
  engine.grid.fill(TileType.Ground);
  engine.grid.revealAll();
  return engine;
}

describe('BuildingStatsPanel', () => {
  it('renders converter recipes as a three-column grid with output sprites and input text', () => {
    const engine = makeEngine();
    const buildingId = engine.placeBuilding('converter_basic', { x: 6, y: 6 })!;
    const building = engine.getBuildings().get(buildingId)!;

    render(<BuildingStatsPanel building={building} engine={engine} worldTick={0} energyVersion={0} />);

    expect(screen.getByRole('group', { name: 'Recettes' })).toBeInTheDocument();
    expect(screen.getAllByRole('button')).toHaveLength(5);
    expect(screen.getByRole('button', { name: 'Recette Oxyde de fer' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Recette Carbone' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Oxyde de fer' })).toBeInTheDocument();
    expect(screen.getByText('1x Régolithe')).toBeInTheDocument();
    expect(screen.queryByText('Oxydation (fer)')).not.toBeInTheDocument();
    expect(screen.queryByText(/\(\d+s\)/)).not.toBeInTheDocument();
  });

  it('renders synthesizer recipes with compact multiline inputs', () => {
    const engine = makeEngine();
    const buildingId = engine.placeBuilding('synthesizer_basic', { x: 8, y: 8 })!;
    const building = engine.getBuildings().get(buildingId)!;

    render(<BuildingStatsPanel building={building} engine={engine} worldTick={0} energyVersion={0} />);

    expect(screen.getAllByRole('button')).toHaveLength(5);
    expect(screen.getByRole('button', { name: 'Recette Eau' })).toBeInTheDocument();
    expect(screen.getByText('2x Hydrogène + 1x Oxygène')).toBeInTheDocument();
    expect(screen.queryByText(/Synthèse d'eau/)).not.toBeInTheDocument();
  });

  it('marks the active recipe and toggles selection on click', () => {
    const engine = makeEngine();
    const buildingId = engine.placeBuilding('converter_basic', { x: 10, y: 10 })!;
    const building = engine.getBuildings().get(buildingId)!;

    const { rerender } = render(
      <BuildingStatsPanel building={building} engine={engine} worldTick={0} energyVersion={0} />,
    );

    let ironButton = screen.getByRole('button', { name: 'Recette Oxyde de fer' });
    expect(ironButton).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(ironButton);
    expect(engine.getProcessorState(buildingId)?.recipeId).toBe('iron_oxide');
    rerender(<BuildingStatsPanel building={building} engine={engine} worldTick={1} energyVersion={0} />);

    ironButton = screen.getByRole('button', { name: 'Recette Oxyde de fer' });
    expect(ironButton).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(ironButton);
    expect(engine.getProcessorState(buildingId)?.recipeId).toBeNull();
  });

  it('reflects an already active recipe with aria-pressed', () => {
    const engine = makeEngine();
    const buildingId = engine.placeBuilding('converter_basic', { x: 12, y: 12 })!;
    engine.setProcessorRecipe(buildingId, 'iron_oxide');
    const building = engine.getBuildings().get(buildingId)!;

    render(<BuildingStatsPanel building={building} engine={engine} worldTick={0} energyVersion={0} />);

    expect(screen.getByRole('button', { name: 'Recette Oxyde de fer' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('greys out locked campaign recipes with the milestone that unlocks them', () => {
    const engine = new GameEngine(800, 600, { gameMode: GameMode.Campaign });
    engine.generateMap(42);
    const hub = engine.storageInventories.get(engine.getHubId()!)!;
    while (!engine.getCompletedMilestoneIds().includes('landing_refinery')) {
      for (const { resourceType, amount } of engine.getActiveMilestone()!.requirements) {
        hub[resourceStockKey(resourceType)!] += amount;
      }
      engine.completeActiveMilestone();
    }
    hub.regolith = 1000;
    hub.oxygen = 1000;
    const origin = engine.getBuildings().get(engine.getHubId()!)!.origin;
    let buildingId: number | null = null;
    for (let dx = -14; dx <= 14 && buildingId === null; dx++) {
      buildingId = engine.placeBuilding('converter_basic', { x: origin.x + dx, y: origin.y - 6 });
    }
    const building = engine.getBuildings().get(buildingId!)!;

    render(<BuildingStatsPanel building={building} engine={engine} worldTick={0} energyVersion={0} />);

    expect(screen.getByRole('button', { name: 'Recette Oxyde de fer' })).not.toHaveAttribute('aria-disabled');
    const silica = screen.getByRole('button', { name: 'Recette Dioxyde de silicium, verrouillée' });
    expect(silica).toHaveAttribute('aria-disabled', 'true');
    expect(silica).toHaveTextContent('Débloqué par : Alliages légers');
    fireEvent.click(silica);
    expect(engine.getProcessorState(buildingId!)?.recipeId).toBeNull();
  });

  it('shows the inactive processor with its rows and an idle status', () => {
    const engine = makeEngine();
    const buildingId = engine.placeBuilding('converter_basic', { x: 14, y: 14 })!;
    const building = engine.getBuildings().get(buildingId)!;

    render(<BuildingStatsPanel building={building} engine={engine} worldTick={0} energyVersion={0} />);

    expect(screen.getByText('Entrée')).toBeInTheDocument();
    expect(screen.getByText('Sortie')).toBeInTheDocument();
    expect(screen.getByText('Énergie')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(screen.queryByRole('group', { name: /Recette active/ })).not.toBeInTheDocument();
  });

  it('shows the active recipe as inputs to output with its rate, and the cycle progress', () => {
    const engine = makeEngine();
    const buildingId = engine.placeBuilding('converter_basic', { x: 16, y: 16 })!;
    engine.setProcessorRecipe(buildingId, 'iron_oxide');
    engine.getProcessorState(buildingId)!.cycleProgress = 1;
    const building = engine.getBuildings().get(buildingId)!;

    render(<BuildingStatsPanel building={building} engine={engine} worldTick={0} energyVersion={0} />);

    const row = screen.getByRole('group', { name: /Recette active/ });
    expect(row).toHaveTextContent('/min');
    expect(row.querySelectorAll('img').length).toBeGreaterThanOrEqual(2);
    const bar = screen.getByRole('progressbar', { name: 'Cycle' });
    expect(Number(bar.getAttribute('aria-valuenow'))).toBeGreaterThan(0);
  });
});
