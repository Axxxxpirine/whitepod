import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { CoordinatesChip } from '@/components/hud/CoordinatesChip';
import { HelpCard } from '@/components/hud/HelpCard';
import { ToolModeIndicator } from '@/components/hud/ToolModeIndicator';
import { EXTRACTOR_BUILDING_TYPE_ID, STORAGE_BUILDING_TYPE_ID, getBuildingType } from '@/game/data/buildingCatalog';
import { GameMode } from '@/game/data/gameMode';
import { GameEngine } from '@/game/engine/GameEngine';
import { Direction, ResourceType } from '@/game/types';
import { useGameStore } from '@/store/useGameStore';

const STORAGE_REGOLITH = getBuildingType(STORAGE_BUILDING_TYPE_ID)!.cost!.find(
  (line) => line.resourceType === ResourceType.Regolith,
)!.amount;

function campaign(regolith: number): GameEngine {
  const engine = new GameEngine(800, 600, { gameMode: GameMode.Campaign });
  engine.generateMap(42);
  engine.storageInventories.get(engine.getHubId()!)!.regolith = regolith;
  return engine;
}

/** A free, revealed tile a few steps west of the hub. */
function freeTile(engine: GameEngine) {
  const hub = engine.getBuildings().get(engine.getHubId()!)!.origin;
  return { x: hub.x - 6, y: hub.y };
}

describe('ToolModeIndicator placement readout', () => {
  beforeEach(() => {
    useGameStore.setState({
      engine: null,
      selectedTool: { kind: 'select' },
      hoverTile: null,
      beltPreview: null,
      currentBuildingRotation: Direction.North,
      worldVersion: 0,
    });
  });

  it('shows the cost of the selected building before anything is placed', () => {
    useGameStore.setState({
      engine: campaign(1000),
      selectedTool: { kind: 'building', buildingType: STORAGE_BUILDING_TYPE_ID },
    });
    render(<ToolModeIndicator />);

    expect(screen.getByRole('group', { name: /^Coût : / })).toHaveTextContent(String(STORAGE_REGOLITH));
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('explains why the hovered tile is refused, in amber when the stock is short', () => {
    const engine = campaign(0);
    useGameStore.setState({
      engine,
      selectedTool: { kind: 'building', buildingType: STORAGE_BUILDING_TYPE_ID },
      hoverTile: freeTile(engine),
    });
    render(<ToolModeIndicator />);

    const reason = screen.getByRole('status');
    expect(reason).toHaveTextContent('Ressources insuffisantes');
    expect(reason).toHaveClass('text-amber');
  });

  it('names other refusal reasons too', () => {
    const engine = campaign(1000);
    useGameStore.setState({
      engine,
      selectedTool: { kind: 'building', buildingType: EXTRACTOR_BUILDING_TYPE_ID },
      hoverTile: freeTile(engine),
    });
    render(<ToolModeIndicator />);

    expect(screen.getByRole('status')).toHaveTextContent('Doit être posé sur un gisement');
  });

  it('shows the total cost of the belt route being dragged', () => {
    useGameStore.setState({
      engine: campaign(1),
      selectedTool: { kind: 'belt' },
      beltPreview: {
        kind: 'belt',
        isValid: false,
        reason: 'insufficient_resources',
        tiles: [0, 1, 2].map((x) => ({ coord: { x, y: 0 }, tint: 0 })),
        cost: [{ resourceType: ResourceType.Regolith, amount: 3 }],
        missing: [{ resourceType: ResourceType.Regolith, amount: 2 }],
      },
    });
    render(<ToolModeIndicator />);

    expect(screen.getByText('3 seg.')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: /^Coût du tracé : 3 / })).toHaveTextContent('3');
    expect(screen.getByRole('status')).toHaveTextContent('Ressources insuffisantes');
  });

  it('shows no cost in sandbox', () => {
    const engine = new GameEngine(800, 600);
    engine.generateMap(42);
    useGameStore.setState({ engine, selectedTool: { kind: 'building', buildingType: STORAGE_BUILDING_TYPE_ID } });
    render(<ToolModeIndicator />);

    expect(screen.getByText('Outil')).toBeInTheDocument();
    expect(screen.getByText(getBuildingType(STORAGE_BUILDING_TYPE_ID)!.name)).toBeInTheDocument();
    expect(screen.queryByTestId('placement-readout')).toBeNull();
  });

  it('hints how to cancel, and how to rotate for a building', () => {
    useGameStore.setState({
      engine: campaign(1000),
      selectedTool: { kind: 'building', buildingType: STORAGE_BUILDING_TYPE_ID },
    });
    render(<ToolModeIndicator />);

    expect(screen.getByText('Échap').tagName).toBe('KBD');
    expect(screen.getByText('annuler')).toBeInTheDocument();
    expect(screen.getByText('R').tagName).toBe('KBD');
    expect(screen.getByText('pivoter')).toBeInTheDocument();
  });

  it('names the energy link tool and shows nothing when idle', () => {
    useGameStore.setState({ engine: campaign(1000), selectedTool: { kind: 'energy_link' } });
    const { unmount } = render(<ToolModeIndicator />);
    expect(screen.getByText('Lien énergie')).toBeInTheDocument();
    expect(screen.queryByText('pivoter')).toBeNull();
    unmount();

    useGameStore.setState({ selectedTool: { kind: 'select' } });
    const idle = render(<ToolModeIndicator />);
    expect(idle.container).toBeEmptyDOMElement();
  });
});

describe('HelpCard', () => {
  it('lists the camera controls with their keys', () => {
    render(<HelpCard />);
    for (const key of ['Molette', 'Glisser', 'Clic droit', 'WASD', 'Espace']) {
      expect(screen.getByText(key).tagName).toBe('KBD');
    }
    expect(screen.getByText('zoomer')).toBeInTheDocument();
    expect(screen.getByText('se déplacer')).toBeInTheDocument();
    expect(screen.getByText('recentrer sur la base')).toBeInTheDocument();
  });
});

describe('CoordinatesChip', () => {
  beforeEach(() => useGameStore.setState({ hoverTile: null }));

  it('is hidden without a hover tile', () => {
    const { container } = render(<CoordinatesChip />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows the hovered tile as x · y', () => {
    useGameStore.setState({ hoverTile: { x: 131, y: 127 } });
    render(<CoordinatesChip />);
    expect(screen.getByText('x 131 · y 127')).toBeInTheDocument();
  });
});
