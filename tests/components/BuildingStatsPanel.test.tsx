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
    // No network: the map blinks "Sans énergie", so the chip says the same.
    expect(screen.getByRole('status')).toHaveTextContent('Sans énergie');
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'warn');
    const row = (label: string) => screen.getByText(label).parentElement!;
    expect(row('Entrée')).toHaveTextContent('—');
    expect(row('Sortie')).toHaveTextContent('—');
  });

  it('says Inactif for a powered processor with no recipe', () => {
    const engine = makeEngine();
    const id = engine.placeBuilding('converter_basic', { x: 14, y: 14 })!;
    engine.getBuildingPowerState = () => 'powered';
    render(<BuildingStatsPanel building={engine.getBuildings().get(id)!} engine={engine} worldTick={0} energyVersion={0} />);
    expect(screen.getByRole('status')).toHaveTextContent('Inactif');
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'off');
  });

  describe('processor status', () => {
    type Flags = { badInput: boolean; missingInput: boolean; blockedOutput: boolean };
    const none: Flags = { badInput: false, missingInput: false, blockedOutput: false };

    function renderWith(flags: Partial<Flags>, powered: boolean) {
      const engine = makeEngine();
      const id = engine.placeBuilding('converter_basic', { x: 20, y: 20 })!;
      engine.setProcessorRecipe(id, 'iron_oxide');
      engine.getProcessorLogisticsStatus = () => ({ ...none, ...flags, assignments: [] });
      engine.getBuildingPowerState = () => (powered ? 'powered' : 'unpowered');
      render(<BuildingStatsPanel building={engine.getBuildings().get(id)!} engine={engine} worldTick={0} energyVersion={0} />);
      return (label: string) => screen.getByText(label).parentElement!;
    }

    it('runs: input supplied, output free, green chip', () => {
      const row = renderWith({}, true);
      expect(row('Entrée')).toHaveTextContent('Fournie');
      expect(row('Sortie')).toHaveTextContent('Libre');
      expect(screen.getByRole('status')).toHaveTextContent('En marche');
      expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'ok');
    });

    it('reads the input and output rows from the logistics flags', () => {
      const row = renderWith({ missingInput: true, blockedOutput: true }, true);
      expect(row('Entrée')).toHaveTextContent('Manquante');
      expect(row('Sortie')).toHaveTextContent('Pleine');
    });

    it('reports an incompatible input first, whatever else is wrong', () => {
      const row = renderWith({ badInput: true, missingInput: true, blockedOutput: true }, false);
      expect(row('Entrée')).toHaveTextContent('Incompatible');
      expect(screen.getByRole('status')).toHaveTextContent('Mauvaise entrée');
      expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'error');
    });

    it('reports a blocked output before an unpowered machine', () => {
      const row = renderWith({ missingInput: true, blockedOutput: true }, false);
      expect(screen.getByRole('status')).toHaveTextContent('Sortie bloquée');
      expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'error');
      expect(row('Sortie')).not.toHaveTextContent(/bloquée/i);
    });

    it('reports an unpowered machine before a missing input', () => {
      renderWith({ missingInput: true }, false);
      expect(screen.getByRole('status')).toHaveTextContent('Sans énergie');
      expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'warn');
    });

    it('waits on a missing input in amber, without a map tag', () => {
      renderWith({ missingInput: true }, true);
      expect(screen.getByRole('status')).toHaveTextContent('En attente d’entrée');
      expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'warn');
    });
  });

  it('turns the battery bar amber below 20 % charge', () => {
    const engine = makeEngine();
    const id = engine.placeBuilding('battery_basic', { x: 24, y: 24 })!;
    const building = engine.getBuildings().get(id)!;
    engine.batteryCharges.set(id, 0);
    const { rerender } = render(<BuildingStatsPanel building={building} engine={engine} worldTick={0} energyVersion={0} />);
    expect(screen.getByRole('progressbar', { name: 'Charge de la batterie' })).toHaveAttribute('data-tone', 'amber');

    engine.batteryCharges.set(id, 1e6);
    rerender(<BuildingStatsPanel building={building} engine={engine} worldTick={1} energyVersion={0} />);
    expect(screen.getByRole('progressbar', { name: 'Charge de la batterie' })).toHaveAttribute('data-tone', 'phosphor');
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
