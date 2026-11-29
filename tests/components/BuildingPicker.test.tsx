import { beforeEach, describe, expect, it } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { BuildBar } from '@/components/hud/BuildBar';
import { BuildingPicker } from '@/components/hud/BuildingPicker';
import {
  BATTERY_BASIC_BUILDING_TYPE_ID,
  BELT_STRAIGHT_BUILDING_TYPE_ID,
  EXTRACTOR_MK2_BUILDING_TYPE_ID,
  MERGER_BASIC_BUILDING_TYPE_ID,
  SPLITTER_BASIC_BUILDING_TYPE_ID,
  STORAGE_BUILDING_TYPE_ID,
  getBuildingType,
} from '@/game/data/buildingCatalog';
import { GameMode } from '@/game/data/gameMode';
import { resourceStockKey } from '@/game/data/resourceStock';
import { GameEngine } from '@/game/engine/GameEngine';
import { ResourceType } from '@/game/types';
import { useGameStore } from '@/store/useGameStore';

const BATTERY = getBuildingType(BATTERY_BASIC_BUILDING_TYPE_ID)!.name;
const STORAGE = getBuildingType(STORAGE_BUILDING_TYPE_ID)!.name;
const STORAGE_REGOLITH = getBuildingType(STORAGE_BUILDING_TYPE_ID)!.cost!.find((l) => l.resourceType === ResourceType.Regolith)!.amount;
const BELT_SEGMENT_REGOLITH = getBuildingType(BELT_STRAIGHT_BUILDING_TYPE_ID)!.cost![0]!.amount;

function campaign(): GameEngine {
  const engine = new GameEngine(800, 600, { gameMode: GameMode.Campaign });
  engine.generateMap(42);
  return engine;
}

describe('BuildingPicker unlocks', () => {
  beforeEach(() => {
    useGameStore.setState({ engine: null, selectedTool: { kind: 'select' }, worldVersion: 0 });
  });

  it('shows a locked building greyed out with the milestone that unlocks it, and ignores clicks and shortcuts', () => {
    useGameStore.setState({ engine: campaign() });
    render(<BuildingPicker />);

    const battery = screen.getByRole('button', { name: `${BATTERY}, verrouillé` });
    expect(battery).toHaveAttribute('aria-disabled', 'true');
    const tooltip = document.getElementById(battery.getAttribute('aria-describedby')!);
    expect(tooltip).toHaveTextContent('Débloqué par : Premières extractions');

    fireEvent.click(battery);
    fireEvent.keyDown(window, { key: '5' });
    expect(useGameStore.getState().selectedTool).toEqual({ kind: 'select' });
  });

  it('answers the top-row keys on an AZERTY keyboard, which types punctuation there', () => {
    useGameStore.setState({ engine: campaign() });
    render(<BuildingPicker />);

    // AZERTY: the "2" key types "é" without Shift.
    fireEvent.keyDown(window, { key: 'é', code: 'Digit2' });
    expect(useGameStore.getState().selectedTool).toEqual({ kind: 'building', buildingType: STORAGE_BUILDING_TYPE_ID });

    // Swiss QWERTZ: Shift+1 types "+", which zooms; it is not the toolbar's "1".
    fireEvent.keyDown(window, { key: 'Escape' });
    useGameStore.setState({ selectedTool: { kind: 'select' } });
    fireEvent.keyDown(window, { key: '+', code: 'Digit1', shiftKey: true });
    expect(useGameStore.getState().selectedTool).toEqual({ kind: 'select' });
  });

  it('enables the building once its milestone is completed', () => {
    const engine = campaign();
    useGameStore.setState({ engine });
    render(<BuildingPicker />);

    const hub = engine.storageInventories.get(engine.getHubId()!)!;
    for (const { resourceType, amount } of engine.getActiveMilestone()!.requirements) {
      hub[resourceStockKey(resourceType)!] += amount;
    }
    act(() => {
      engine.completeActiveMilestone();
      useGameStore.getState().bumpWorldVersion();
    });

    fireEvent.click(screen.getByRole('button', { name: BATTERY }));
    expect(useGameStore.getState().selectedTool).toEqual({ kind: 'building', buildingType: BATTERY_BASIC_BUILDING_TYPE_ID });
  });

  it('locks nothing in sandbox', () => {
    const engine = new GameEngine(800, 600);
    engine.generateMap(42);
    useGameStore.setState({ engine });
    render(<BuildingPicker />);

    expect(screen.queryAllByRole('button', { name: /verrouillé/ })).toHaveLength(0);
  });
});

describe('BuildingPicker costs', () => {
  beforeEach(() => {
    useGameStore.setState({ engine: null, selectedTool: { kind: 'select' }, worldVersion: 0 });
  });

  function hubStock(engine: GameEngine) {
    return engine.storageInventories.get(engine.getHubId()!)!;
  }

  it('shows the cost of each available building and the belt cost per segment', () => {
    const engine = campaign();
    hubStock(engine).regolith = 1000;
    useGameStore.setState({ engine });
    render(<BuildingPicker />);

    const storageCost = screen.getByRole('group', { name: new RegExp(`^Coût de ${STORAGE} : `) });
    expect(storageCost).toHaveTextContent(String(STORAGE_REGOLITH));
    expect(storageCost.querySelector('[data-short]')).toBeNull();
    expect(screen.getByRole('group', { name: /^Coût par segment de Convoyeur : / })).toHaveTextContent(
      String(BELT_SEGMENT_REGOLITH),
    );
    // Locked entries show their unlock hint instead of a cost.
    expect(screen.queryByRole('group', { name: new RegExp(`^Coût de ${BATTERY}`) })).toBeNull();
  });

  it('marks a building the stock cannot pay, and refreshes when the stock moves', () => {
    const engine = campaign();
    hubStock(engine).regolith = 0;
    useGameStore.setState({ engine });
    render(<BuildingPicker />);

    const storageCost = () => screen.getByRole('group', { name: new RegExp(`^Coût de ${STORAGE} : `) });
    expect(storageCost()).toHaveAccessibleName(expect.stringContaining('ressources insuffisantes'));
    expect(storageCost().querySelector('[data-short]')).toHaveClass('text-amber');
    const storage = screen.getByRole('button', { name: STORAGE });
    expect(document.getElementById(storage.getAttribute('aria-describedby')!)).toHaveTextContent('Ressources insuffisantes');

    act(() => {
      hubStock(engine).regolith = 1000;
      useGameStore.getState().bumpWorldVersion();
    });
    expect(storageCost().querySelector('[data-short]')).toBeNull();
  });

  it('shows no cost in sandbox', () => {
    const engine = new GameEngine(800, 600);
    engine.generateMap(42);
    useGameStore.setState({ engine });
    render(<BuildingPicker />);

    expect(screen.queryAllByRole('group', { name: /^Coût/ })).toHaveLength(0);
  });
});

describe('BuildingPicker belt tiers', () => {
  beforeEach(() => {
    useGameStore.setState({ engine: null, selectedTool: { kind: 'select' }, worldVersion: 0 });
  });

  it('cycles basic belt, fast belt, then selection on the same shortcut in sandbox', () => {
    const engine = new GameEngine(800, 600);
    engine.generateMap(42);
    useGameStore.setState({ engine });
    render(<BuildingPicker />);

    fireEvent.keyDown(window, { key: '3' });
    expect(useGameStore.getState().selectedTool).toEqual({ kind: 'belt' });
    fireEvent.keyDown(window, { key: '3' });
    expect(useGameStore.getState().selectedTool).toEqual({ kind: 'belt', tier: 'fast' });
    expect(screen.getByRole('button', { name: 'Convoyeur rapide' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.keyDown(window, { key: '3' });
    expect(useGameStore.getState().selectedTool).toEqual({ kind: 'select' });
  });

  it('skips the fast belt while it is locked in campaign', () => {
    useGameStore.setState({ engine: campaign() });
    render(<BuildingPicker />);

    fireEvent.keyDown(window, { key: '3' });
    fireEvent.keyDown(window, { key: '3' });

    expect(useGameStore.getState().selectedTool).toEqual({ kind: 'select' });
  });
});

describe('BuildingPicker shared slots', () => {
  beforeEach(() => {
    useGameStore.setState({ engine: null, selectedTool: { kind: 'select' }, worldVersion: 0 });
  });

  it('cycles merger, splitter, then selection on key 6', () => {
    const engine = new GameEngine(800, 600);
    engine.generateMap(42);
    useGameStore.setState({ engine });
    render(<BuildingPicker />);

    fireEvent.keyDown(window, { key: '6' });
    expect(useGameStore.getState().selectedTool).toEqual({ kind: 'building', buildingType: MERGER_BASIC_BUILDING_TYPE_ID });
    fireEvent.keyDown(window, { key: '6' });
    expect(useGameStore.getState().selectedTool).toEqual({ kind: 'building', buildingType: SPLITTER_BASIC_BUILDING_TYPE_ID });
    expect(screen.getByRole('button', { name: 'Répartiteur' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.keyDown(window, { key: '6' });
    expect(useGameStore.getState().selectedTool).toEqual({ kind: 'select' });
  });

  it('cycles extractor, extractor mk2, then selection on key 1 in sandbox, and skips the locked mk2 in campaign', () => {
    const engine = new GameEngine(800, 600);
    engine.generateMap(42);
    useGameStore.setState({ engine });
    const { unmount } = render(<BuildingPicker />);

    fireEvent.keyDown(window, { key: '1' });
    fireEvent.keyDown(window, { key: '1' });
    expect(useGameStore.getState().selectedTool).toEqual({ kind: 'building', buildingType: EXTRACTOR_MK2_BUILDING_TYPE_ID });
    fireEvent.keyDown(window, { key: '1' });
    expect(useGameStore.getState().selectedTool).toEqual({ kind: 'select' });
    unmount();

    useGameStore.setState({ engine: campaign() });
    render(<BuildingPicker />);
    fireEvent.keyDown(window, { key: '1' });
    fireEvent.keyDown(window, { key: '1' });
    expect(useGameStore.getState().selectedTool).toEqual({ kind: 'select' });
  });

  it('marks the variant in hand when it shares the art of its slot', () => {
    const engine = new GameEngine(800, 600);
    engine.generateMap(42);
    useGameStore.setState({ engine });
    render(<BuildingPicker />);
    const marks = () => screen.queryAllByTestId('variant-mark').map((mark) => mark.closest('button')!.getAttribute('aria-label'));

    expect(marks()).toEqual([]);
    fireEvent.keyDown(window, { key: '1' });
    expect(marks()).toEqual([]);
    fireEvent.keyDown(window, { key: '1' });
    expect(marks()).toEqual([getBuildingType(EXTRACTOR_MK2_BUILDING_TYPE_ID)!.name]);
    fireEvent.keyDown(window, { key: '6' });
    fireEvent.keyDown(window, { key: '6' });
    expect(marks()).toEqual(['Répartiteur']);
    fireEvent.keyDown(window, { key: '3' });
    expect(marks()).toEqual([]);
    fireEvent.keyDown(window, { key: '3' });
    expect(marks()).toEqual(['Convoyeur rapide']);
  });
});

describe('BuildBar', () => {
  beforeEach(() => {
    useGameStore.setState({ engine: null, selectedTool: { kind: 'select' }, worldVersion: 0 });
  });

  function stockedCampaign(regolith: number): GameEngine {
    const engine = campaign();
    engine.storageInventories.get(engine.getHubId()!)!.regolith = regolith;
    return engine;
  }

  it('is a "Construction" panel of ten slots labelled 1 to 0', () => {
    useGameStore.setState({ engine: stockedCampaign(1000) });
    render(<BuildBar />);

    const heading = screen.getByText('Construction');
    expect(heading).toBeVisible();
    expect(heading.compareDocumentPosition(screen.getByRole('toolbar')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const slots = within(screen.getByRole('toolbar')).getAllByRole('button');
    expect(slots).toHaveLength(10);
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].forEach((key, i) => {
      expect(slots[i]).toHaveTextContent(new RegExp(`^${key}`));
    });
  });

  it('gives each slot its state: active in hand, locked, unaffordable, idle', () => {
    useGameStore.setState({ engine: stockedCampaign(0), selectedTool: { kind: 'belt' } });
    render(<BuildBar />);

    expect(screen.getByRole('button', { name: 'Convoyeur' })).toHaveAttribute('data-state', 'active');
    expect(screen.getByRole('button', { name: `${BATTERY}, verrouillé` })).toHaveAttribute('data-state', 'locked');
    expect(screen.getByRole('button', { name: STORAGE })).toHaveAttribute('data-state', 'unaffordable');

    act(() => {
      campaignStock(useGameStore.getState().engine!, 1000);
      useGameStore.getState().bumpWorldVersion();
    });
    expect(screen.getByRole('button', { name: STORAGE })).toHaveAttribute('data-state', 'idle');
  });

  it('shows the amount on the slot in amber when the stock cannot pay it', () => {
    useGameStore.setState({ engine: stockedCampaign(0) });
    render(<BuildBar />);

    const storage = screen.getByRole('button', { name: STORAGE });
    expect(storage).toHaveTextContent(String(STORAGE_REGOLITH));
    expect(storage.querySelector('.text-amber')).not.toBeNull();
  });

  it('describes the hovered slot: key, name, sentence, cost', () => {
    useGameStore.setState({ engine: stockedCampaign(1000) });
    render(<BuildBar />);

    const storage = screen.getByRole('button', { name: STORAGE });
    const tooltip = document.getElementById(storage.getAttribute('aria-describedby')!)!;
    expect(tooltip).toHaveAttribute('role', 'tooltip');
    expect(tooltip).toHaveTextContent('Touche 2');
    expect(within(tooltip).getByText(STORAGE)).toBeInTheDocument();
    expect(tooltip.querySelector('[data-part="description"]')!.textContent!.length).toBeGreaterThan(10);
    expect(within(tooltip).getByRole('group', { name: new RegExp(`^Coût de ${STORAGE} : `) })).toHaveTextContent(
      String(STORAGE_REGOLITH),
    );
  });

  it('tells a locked slot what unlocks it, with no cost', () => {
    useGameStore.setState({ engine: stockedCampaign(1000) });
    render(<BuildBar />);

    const battery = screen.getByRole('button', { name: `${BATTERY}, verrouillé` });
    const tooltip = document.getElementById(battery.getAttribute('aria-describedby')!)!;
    expect(tooltip).toHaveTextContent('Touche 5');
    expect(tooltip).toHaveTextContent('Débloqué par : Premières extractions');
    expect(within(tooltip).queryByRole('group')).toBeNull();
  });
});

function campaignStock(engine: GameEngine, regolith: number) {
  engine.storageInventories.get(engine.getHubId()!)!.regolith = regolith;
}
