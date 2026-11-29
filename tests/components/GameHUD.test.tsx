import { DAY_NIGHT_CYCLE_SECONDS } from '@/game/constants';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { GameHUD } from '@/components/GameHUD';
import { DialogHost } from '@/components/ui/Dialog';
import { useGameStore } from '@/store/useGameStore';
import {
  BATTERY_BASIC_BUILDING_TYPE_ID,
  CONVERTER_BUILDING_TYPE_ID,
  EXTRACTOR_BUILDING_TYPE_ID,
  SOLAR_PANEL_BUILDING_TYPE_ID,
} from '@/game/data/buildingCatalog';
import { RESOURCE_ENTRIES } from '@/game/ui/resourcePresentation';
import { describeSession, summarizeEngine } from '@/game/ui/sessionPresentation';
import { resetDevConsoleForTests } from '@/components/hud/devConsoleStore';
import { GameEngine } from '@/game/engine/GameEngine';
import { Direction, ResourceType, TileType } from '@/game/types';

function makeEngine() {
  const engine = new GameEngine(640, 480);
  engine.grid.fill(TileType.Ground);
  engine.grid.revealAll();
  return engine;
}

function zeroDelta() {
  return Object.fromEntries(RESOURCE_ENTRIES.map((r) => [r.key, 0])) as Record<string, number> as never;
}

const openDev = () => fireEvent.click(screen.getByRole('button', { name: 'Outils de développement' }));

const stat = (name: string) => within(screen.getByRole('group', { name }));

function countUncoveredResources(engine: GameEngine): number {
  let total = 0;
  const visible = engine.getVisibleTiles();
  for (let y = visible.y0; y <= visible.y1; y++) {
    for (let x = visible.x0; x <= visible.x1; x++) {
      if (engine.getResourceAt(x, y) === ResourceType.None) continue;
      if (engine.getBuildingAt(x, y) !== null) continue;
      total += 1;
    }
  }
  return total;
}

describe('GameHUD', () => {
  afterEach(() => vi.restoreAllMocks());

  beforeEach(() => {
    resetDevConsoleForTests();
    useGameStore.setState({
      engine: null,
      simulationTime: 0,
      simulationSpeed: 1,
      musicVolume: 0.5,
      sfxVolume: 0.7,
      hoverTile: { x: 12, y: 7 },
      selectedTool: { kind: 'select' },
      selectedBuildingId: null,
      selectedBuildingAnchor: null,
      selectedResourceTile: null,
      selectedResourceAnchor: null,
      beltPreview: null,
      currentBuildingRotation: Direction.North,
      sessionEpoch: 0,
      pendingEnergyLinkSource: null,
      linkSolarOnPlacement: true,
      idleSummary: null,
      selectedBotProfileId: 'master',
      seedInput: '42',
      botControls: null,
      bot: {
        active: false,
        phase: 'idle',
        target: null,
      },
    });
    const local = window.localStorage as unknown;
    if (
      typeof local === 'object' &&
      local !== null &&
      typeof (local as Storage).clear === 'function'
    ) {
      (local as Storage).clear();
    }
  });

  it('renders the bottom navbar with the placement buttons', () => {
    render(<GameHUD />);

    expect(screen.getByRole('button', { name: 'Extracteur' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Convoyeur' })).toBeInTheDocument();
    expect(screen.getByText('x 12 · y 7')).toBeInTheDocument();
  });

  it('activates extractor placement on first click', () => {
    render(<GameHUD />);

    fireEvent.click(screen.getByRole('button', { name: 'Extracteur' }));

    expect(useGameStore.getState().selectedTool).toEqual({
      kind: 'building',
      buildingType: EXTRACTOR_BUILDING_TYPE_ID,
    });
    expect(screen.getByRole('button', { name: 'Extracteur' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('toggles back to select mode on second click', () => {
    useGameStore.setState({
      selectedTool: { kind: 'building', buildingType: EXTRACTOR_BUILDING_TYPE_ID },
    });

    render(<GameHUD />);

    fireEvent.click(screen.getByRole('button', { name: 'Extracteur' }));

    expect(useGameStore.getState().selectedTool).toEqual({ kind: 'select' });
    expect(screen.getByRole('button', { name: 'Extracteur' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('activates belt placement on first click', () => {
    render(<GameHUD />);

    fireEvent.click(screen.getByRole('button', { name: 'Convoyeur' }));

    expect(useGameStore.getState().selectedTool).toEqual({ kind: 'belt' });
    expect(screen.getByRole('button', { name: 'Convoyeur' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('toggles belt placement back to select mode on second click', () => {
    useGameStore.setState({
      selectedTool: { kind: 'belt' },
    });

    render(<GameHUD />);

    fireEvent.click(screen.getByRole('button', { name: 'Convoyeur' }));

    expect(useGameStore.getState().selectedTool).toEqual({ kind: 'select' });
    expect(screen.getByRole('button', { name: 'Convoyeur' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('rotation button was removed from the HUD (R key still works via GameCanvas)', () => {
    useGameStore.setState({
      selectedTool: { kind: 'building', buildingType: EXTRACTOR_BUILDING_TYPE_ID },
      currentBuildingRotation: Direction.North,
    });

    render(<GameHUD />);

    expect(screen.queryByRole('button', { name: /Rotation/ })).not.toBeInTheDocument();
  });

  it('renders the selected building panel when a building is selected', () => {
    const engine = makeEngine();
    engine.grid.setResource(8, 8, ResourceType.Hydrogen);
    const buildingId = engine.placeBuilding('extractor_basic', { x: 8, y: 8 })!;
    useGameStore.setState({
      engine,
      selectedBuildingId: buildingId,
      selectedBuildingAnchor: { x: 120, y: 160 },
    });

    render(<GameHUD />);

    expect(screen.getByRole('heading', { name: 'Extracteur' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Supprimer le bâtiment' })).toBeInTheDocument();
  });

  it('renders processor recipes as cards in the selected building inspector', () => {
    const engine = makeEngine();
    const buildingId = engine.placeBuilding(CONVERTER_BUILDING_TYPE_ID, { x: 8, y: 8 })!;
    useGameStore.setState({
      engine,
      selectedBuildingId: buildingId,
      selectedBuildingAnchor: { x: 120, y: 160 },
    });

    render(<GameHUD />);

    expect(screen.getByRole('button', { name: 'Recette Oxyde de fer' })).toBeInTheDocument();
    expect(screen.getByText('1x Régolithe')).toBeInTheDocument();
    expect(screen.queryByText('Oxydation (fer)')).not.toBeInTheDocument();
    expect(screen.queryByText(/\(\d+s\)/)).not.toBeInTheDocument();

    const heading = screen.getByRole('heading', { name: 'Convertisseur' });
    const panel = heading.closest('[data-variant="floating"]');
    expect(panel).not.toBeNull();
    expect(panel).toHaveClass('w-inspector');
  });

  it('renders the selected resource tooltip when a deposit is selected', () => {
    const engine = makeEngine();
    engine.placeResource(8, 8, ResourceType.Hydrogen);
    useGameStore.setState({
      engine,
      selectedTool: { kind: 'select' },
      selectedResourceTile: { x: 8, y: 8 },
      selectedResourceAnchor: { x: 120, y: 160 },
    });

    render(<GameHUD />);

    expect(screen.getByRole('tooltip', { name: 'Hydrogène' })).toBeInTheDocument();
  });

  it('hides the selected resource tooltip outside select mode', () => {
    const engine = makeEngine();
    engine.placeResource(8, 8, ResourceType.Hydrogen);
    useGameStore.setState({
      engine,
      selectedTool: { kind: 'building', buildingType: EXTRACTOR_BUILDING_TYPE_ID },
      selectedResourceTile: { x: 8, y: 8 },
      selectedResourceAnchor: { x: 120, y: 160 },
    });

    render(<GameHUD />);

    expect(screen.queryByText('Hydrogène')).not.toBeInTheDocument();
  });

  it('hides the selected resource tooltip when the deposit is removed', () => {
    const engine = makeEngine();
    engine.placeResource(8, 8, ResourceType.Hydrogen);
    useGameStore.setState({
      engine,
      selectedTool: { kind: 'select' },
      selectedResourceTile: { x: 8, y: 8 },
      selectedResourceAnchor: { x: 120, y: 160 },
    });

    const { rerender } = render(<GameHUD />);
    expect(screen.getByText('Hydrogène')).toBeInTheDocument();

    engine.removeResource(8, 8);
    useGameStore.setState({ selectedResourceAnchor: { x: 121, y: 160 } });
    rerender(<GameHUD />);

    expect(screen.queryByText('Hydrogène')).not.toBeInTheDocument();
  });

  it('hides the selected resource tooltip when a building covers the deposit', () => {
    const engine = makeEngine();
    engine.placeResource(8, 8, ResourceType.Hydrogen);
    useGameStore.setState({
      engine,
      selectedTool: { kind: 'select' },
      selectedResourceTile: { x: 8, y: 8 },
      selectedResourceAnchor: { x: 120, y: 160 },
    });

    const { rerender } = render(<GameHUD />);
    expect(screen.getByText('Hydrogène')).toBeInTheDocument();

    engine.placeBuilding('extractor_basic', { x: 8, y: 8 });
    useGameStore.setState({ selectedResourceAnchor: { x: 122, y: 160 } });
    rerender(<GameHUD />);

    expect(screen.queryByText('Hydrogène')).not.toBeInTheDocument();
  });

  it('deletes the selected building and closes the panel', () => {
    const engine = makeEngine();
    engine.grid.setResource(8, 8, ResourceType.Hydrogen);
    const buildingId = engine.placeBuilding('extractor_basic', { x: 8, y: 8 })!;
    const removeBuilding = vi.spyOn(engine, 'removeBuilding');
    useGameStore.setState({
      engine,
      selectedBuildingId: buildingId,
      selectedBuildingAnchor: { x: 120, y: 160 },
    });

    render(<GameHUD />);

    fireEvent.click(screen.getByRole('button', { name: 'Supprimer le bâtiment' }));

    expect(removeBuilding).toHaveBeenCalledWith(buildingId);
    expect(useGameStore.getState().selectedBuildingId).toBeNull();
    expect(useGameStore.getState().selectedBuildingAnchor).toBeNull();
    expect(screen.queryByRole('button', { name: 'Supprimer le bâtiment' })).not.toBeInTheDocument();
  });

  it('clears the selected building panel when switching tools', () => {
    const engine = makeEngine();
    engine.grid.setResource(8, 8, ResourceType.Hydrogen);
    const buildingId = engine.placeBuilding('extractor_basic', { x: 8, y: 8 })!;
    useGameStore.setState({
      engine,
      selectedBuildingId: buildingId,
      selectedBuildingAnchor: { x: 120, y: 160 },
    });

    render(<GameHUD />);

    fireEvent.click(screen.getAllByRole('button', { name: 'Extracteur' })[0]);

    expect(useGameStore.getState().selectedBuildingId).toBeNull();
    expect(useGameStore.getState().selectedBuildingAnchor).toBeNull();
    expect(screen.queryByRole('button', { name: 'Supprimer le bâtiment' })).not.toBeInTheDocument();
  });

  it('clears pending energy-link source when deleting the selected building', () => {
    const engine = makeEngine();
    engine.grid.setResource(8, 8, ResourceType.Hydrogen);
    const buildingId = engine.placeBuilding('extractor_basic', { x: 8, y: 8 })!;
    useGameStore.setState({
      engine,
      selectedBuildingId: buildingId,
      selectedBuildingAnchor: { x: 120, y: 160 },
      pendingEnergyLinkSource: buildingId,
    });

    render(<GameHUD />);

    fireEvent.click(screen.getByRole('button', { name: 'Supprimer le bâtiment' }));

    expect(useGameStore.getState().pendingEnergyLinkSource).toBeNull();
  });

  it('keeps the dev panel collapsed to a header until it is expanded', () => {
    render(<GameHUD />);

    const header = screen.getByRole('button', { name: 'Outils de développement' });
    expect(header).toHaveTextContent('DEV');
    expect(header).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('img', { name: 'Bot à l\'arrêt' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Démarrer' })).not.toBeInTheDocument();

    fireEvent.click(header);
    expect(header).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'Démarrer' })).toBeInTheDocument();

    fireEvent.click(header);
    expect(screen.queryByRole('button', { name: 'Démarrer' })).not.toBeInTheDocument();
  });

  it('opens the popovers out of flow, above the HUD, and only one at a time', () => {
    render(<GameHUD />);
    const row = document.querySelector('[data-hud="row"]') as HTMLElement;
    expect(row.className).not.toMatch(/\bz-hud\b/);

    openDev();
    const dev = screen.getByRole('region', { name: 'Outils de développement' });
    expect(dev.className).toMatch(/\babsolute\b/);
    expect(dev.className).toMatch(/\bz-hud\b/);

    fireEvent.click(screen.getByRole('button', { name: 'Paramètres' }));
    expect(screen.queryByRole('region', { name: 'Outils de développement' })).not.toBeInTheDocument();
    const settings = screen.getByText('Paramètres', { selector: 'span' }).closest('[data-variant]') as HTMLElement;
    expect(settings.className).toMatch(/\babsolute\b/);
    expect(settings.className).toMatch(/\bz-hud\b/);
  });

  it('keeps the dev tools open on a click outside the dock, closes them with their button or Escape', () => {
    const gameEscape = vi.fn();
    window.addEventListener('keydown', gameEscape);
    render(<GameHUD />);
    openDev();
    fireEvent.mouseDown(document.body);
    expect(screen.getByRole('button', { name: 'Démarrer' })).toBeInTheDocument();

    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(screen.queryByRole('button', { name: 'Démarrer' })).not.toBeInTheDocument();
    // That Escape was for the popover, not for the game's cancel stack.
    expect(gameEscape).not.toHaveBeenCalled();

    openDev();
    fireEvent.click(screen.getByRole('button', { name: 'Outils de développement' }));
    expect(screen.queryByRole('button', { name: 'Démarrer' })).not.toBeInTheDocument();
    window.removeEventListener('keydown', gameEscape);
  });

  it('closes the settings menu on a click outside the dock', () => {
    render(<GameHUD />);
    fireEvent.click(screen.getByRole('button', { name: 'Paramètres' }));
    expect(screen.getByText('Volume musique')).toBeInTheDocument();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByText('Volume musique')).not.toBeInTheDocument();
  });

  it('keeps the console history when the dev tools are closed and opened again', () => {
    useGameStore.setState({ engine: makeEngine() });
    render(<GameHUD />);
    openDev();
    fireEvent.click(screen.getByRole('button', { name: /Console/ }));
    const input = screen.getByPlaceholderText('engine.placeResource(10, 10, 1)');
    fireEvent.change(input, { target: { value: '40 + 2' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(screen.getByText('42')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Outils de développement' }));
    expect(screen.queryByText('42')).not.toBeInTheDocument();
    openDev();
    expect(screen.getByText('> 40 + 2')).toBeInTheDocument();
    expect(screen.getByText('42')).toBeInTheDocument();
  });

  it('lets dev rows wrap instead of overflowing the dev panel width', () => {
    render(<GameHUD />);
    openDev();
    const dev = screen.getByRole('region', { name: 'Outils de développement' });
    for (const label of ['Démarrer', 'Appliquer']) {
      const row = within(dev).getByRole('button', { name: new RegExp(label) }).parentElement as HTMLElement;
      expect(row.className).toMatch(/\bflex-wrap\b/);
    }
    const profile = within(dev).getByLabelText('Profil du bot');
    expect(profile.className).toMatch(/\bmin-w-0\b/);
    expect(dev.className).toMatch(/\bmax-w-\[calc\(100vw-2rem\)\]/);
  });

  it('shows the original slider captions while keeping the accessible names', () => {
    render(<GameHUD />);
    fireEvent.click(screen.getByRole('button', { name: 'Paramètres' }));
    expect(screen.getByText('Volume musique')).toBeInTheDocument();
    expect(screen.getByText('Volume effets')).toBeInTheDocument();
    expect(screen.getAllByText('100%').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByLabelText('Volume de la musique')).toBeInTheDocument();
    expect(screen.getByLabelText('Volume des effets')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Outils de simulation' }));
    expect(screen.getByText('Temps (0h-24h)')).toBeInTheDocument();
    expect(screen.getByLabelText('Heure de la simulation')).toBeInTheDocument();
  });

  it('keeps the console toggle working from the dev panel', () => {
    render(<GameHUD />);
    openDev();

    fireEvent.click(screen.getByRole('button', { name: /Console/ }));
    expect(screen.getByPlaceholderText('engine.placeResource(10, 10, 1)')).toBeInTheDocument();
  });

  it('runs a console command against the engine', () => {
    const engine = makeEngine();
    useGameStore.setState({ engine });
    render(<GameHUD />);
    openDev();

    fireEvent.click(screen.getByRole('button', { name: /Console/ }));
    const input = screen.getByPlaceholderText('engine.placeResource(10, 10, 1)');
    fireEvent.change(input, { target: { value: '40 + 2' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(screen.getByText('> 40 + 2')).toBeInTheDocument();
    expect(screen.getByText('42')).toBeInTheDocument();
  });

  it('frames the dev tools as a dev panel and exports actions from it', () => {
    render(<GameHUD />);
    openDev();

    const dev = document.querySelector('[data-variant="dev"]');
    expect(dev).not.toBeNull();
    expect(within(dev as HTMLElement).getByText('DEV')).toBeInTheDocument();
    expect(within(dev as HTMLElement).getByRole('button', { name: /Exporter les actions/ })).toBeInTheDocument();
    expect(within(dev as HTMLElement).getByRole('button', { name: 'Démarrer' })).toBeInTheDocument();
  });

  it('offers the UI size slider (80 to 130 %, step 10) in the settings menu', () => {
    useGameStore.setState({ uiScale: 1, effectiveUiScale: 1 });
    render(<GameHUD />);

    fireEvent.click(screen.getByRole('button', { name: 'Paramètres' }));
    const slider = screen.getByLabelText("Taille de l'interface");
    expect(slider).toHaveAttribute('min', '80');
    expect(slider).toHaveAttribute('max', '130');
    expect(slider).toHaveAttribute('step', '10');
    expect(slider).toHaveValue('100');

    fireEvent.change(slider, { target: { value: '120' } });

    expect(useGameStore.getState().uiScale).toBeCloseTo(1.2);
    useGameStore.setState({ uiScale: 1, effectiveUiScale: 1 });
  });

  it('toggles link-after-placement from the settings menu', () => {
    useGameStore.setState({ linkSolarOnPlacement: true });
    render(<GameHUD />);

    fireEvent.click(screen.getByRole('button', { name: 'Paramètres' }));
    fireEvent.click(screen.getByRole('switch', { name: 'Lier après pose' }));

    expect(useGameStore.getState().linkSolarOnPlacement).toBe(false);
  });

  it('keeps the dev tools reachable in campaign', () => {
    const engine = new GameEngine(640, 480, { gameMode: 'campaign' });
    engine.generateMap(42);
    useGameStore.setState({ engine });
    render(<GameHUD />);
    openDev();

    expect(screen.getByRole('button', { name: 'Démarrer' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Outils de simulation' }));
    expect(screen.getByText('Générateur de scénarios')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Console/ })).toBeInTheDocument();
  });

  it('summarises a long absence for seven seconds, with the unchanged copy', () => {
    vi.useFakeTimers();
    try {
      useGameStore.setState({
        idleSummary: {
          appliedSeconds: 5400,
          capped: true,
          resourceDelta: { ...(zeroDelta() as object), regolith: 12 } as never,
        },
      });
      render(<GameHUD />);

      const toast = screen.getByText('Progression hors ligne').closest('[role="status"]') as HTMLElement;
      expect(toast).toHaveTextContent('1 h 30 min');
      expect(toast).toHaveTextContent('+12 régolithe');
      expect(toast).toHaveTextContent('Limite de 8 h atteinte.');

      act(() => {
        vi.advanceTimersByTime(7000);
      });
      expect(useGameStore.getState().idleSummary).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('ignores an absence shorter than a minute', () => {
    useGameStore.setState({
      idleSummary: { appliedSeconds: 30, capped: false, resourceDelta: zeroDelta() },
    });
    render(<GameHUD />);
    expect(screen.queryByText('Progression hors ligne')).not.toBeInTheDocument();
  });

  it('opens the main menu from the settings popover', () => {
    useGameStore.setState({ startScreenOpen: false, sessionStarted: true });
    render(<GameHUD />);

    fireEvent.click(screen.getByRole('button', { name: 'Paramètres' }));
    fireEvent.click(screen.getByRole('button', { name: 'Menu principal' }));

    expect(useGameStore.getState().startScreenOpen).toBe(true);
    // Opening the menu loses nothing: the game keeps running behind it.
    expect(useGameStore.getState().sessionEpoch).toBe(0);
  });

  it('starts and stops the selected bot manually', () => {
    const start = vi.fn();
    const stop = vi.fn();
    useGameStore.setState({ botControls: { start, stop } });

    render(<GameHUD />);
    openDev();

    fireEvent.click(screen.getByRole('button', { name: 'Démarrer' }));
    expect(start).toHaveBeenCalled();

    act(() => {
      useGameStore.setState({ bot: { active: true, phase: 'mining', target: 'scan' } });
    });
    fireEvent.click(screen.getByRole('button', { name: 'Arrêter' }));
    expect(stop).toHaveBeenCalled();
  });

  it('replaces a continued campaign with a new seed only after confirmation and keeps its mode', async () => {
    const engine = new GameEngine(640, 480, { gameMode: 'campaign' });
    engine.generateMap(42);
    useGameStore.setState({ engine, newGameMode: 'sandbox', selectedBotProfileId: 'master', seedInput: '42' });

    render(<><GameHUD /><DialogHost /></>);
    openDev();

    fireEvent.change(screen.getByLabelText('Profil du bot'), { target: { value: 'connector' } });
    fireEvent.change(screen.getByLabelText('Graine de la carte'), { target: { value: '77' } });
    fireEvent.click(screen.getByRole('button', { name: /Appliquer/ }));

    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('Effacer la partie en cours ?');
    const body = screen.getByText(/^Pour recommencer avec la graine 77, la partie en cours sera effacée\./);
    // The summary of the game it replaces sits on its own line.
    expect(body.textContent).toBe('Pour recommencer avec la graine 77, la partie en cours sera effacée.\n' + describeSession(summarizeEngine(engine)));
    expect(body.className).toMatch(/\bwhitespace-pre-line\b/);
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(useGameStore.getState().engine).toBe(engine);
    expect(useGameStore.getState().sessionEpoch).toBe(0);

    fireEvent.keyDown(screen.getByLabelText('Graine de la carte'), { key: 'Enter' });
    fireEvent.click(await screen.findByRole('button', { name: 'Effacer et continuer' }));
    await waitFor(() => expect(useGameStore.getState().sessionEpoch).toBe(1));
    expect(useGameStore.getState().newGameMode).toBe('campaign');
    expect(useGameStore.getState().selectedBotProfileId).toBe('connector');
    expect(useGameStore.getState().seedInput).toBe('77');
  });

  it('opens a single dialog when Apply is double-clicked', async () => {
    const engine = new GameEngine(640, 480, { gameMode: 'campaign' });
    engine.generateMap(42);
    useGameStore.setState({ engine, seedInput: '42' });

    render(<><GameHUD /><DialogHost /></>);
    openDev();

    fireEvent.change(screen.getByLabelText('Graine de la carte'), { target: { value: '77' } });
    const apply = screen.getByRole('button', { name: /Appliquer/ });
    fireEvent.click(apply);
    fireEvent.click(apply);
    fireEvent.click(await screen.findByRole('button', { name: 'Annuler' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    // A queued second dialog would reappear once the first closes.
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole('alertdialog')).toBeNull();

    // The guard is released: a later click opens a dialog again.
    fireEvent.click(apply);
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
  });

  it('keeps the active world when Apply is used with the same seed', () => {
    const engine = makeEngine();
    useGameStore.setState({ engine, seedInput: String(engine.mapSeed) });
    render(<GameHUD />);
    openDev();
    fireEvent.click(screen.getByRole('button', { name: /Appliquer/ }));
    fireEvent.keyDown(screen.getByLabelText('Graine de la carte'), { key: 'Enter' });
    expect(useGameStore.getState().engine).toBe(engine);
    expect(useGameStore.getState().sessionEpoch).toBe(0);
  });

  it('updates SFX volume from the settings popover', () => {
    render(<GameHUD />);

    fireEvent.click(screen.getByRole('button', { name: 'Paramètres' }));
    fireEvent.change(screen.getByLabelText('Volume des effets'), { target: { value: '42' } });

    expect(useGameStore.getState().sfxVolume).toBeCloseTo(0.42);
  });

  it('updates music volume from the settings popover', () => {
    render(<GameHUD />);

    fireEvent.click(screen.getByRole('button', { name: 'Paramètres' }));
    fireEvent.change(screen.getByLabelText('Volume de la musique'), { target: { value: '30' } });

    expect(useGameStore.getState().musicVolume).toBeCloseTo(0.3);
  });

  it('does not re-render the toolbar when the pointer moves or the clock ticks', () => {
    const engine = makeEngine();
    useGameStore.setState({ engine, simulationTime: 0.5 });
    render(<GameHUD />);
    // The toolbar prices every entry each time it renders.
    const priced = vi.spyOn(engine, 'getBuildingCost');

    act(() => {
      useGameStore.getState().setHoverTile({ x: 3, y: 4 });
    });
    expect(screen.getByText('x 3 · y 4')).toBeInTheDocument();
    act(() => {
      useGameStore.getState().setHoverTile({ x: 5, y: 4 });
      useGameStore.getState().setSimulationTime(0.51);
    });
    expect(screen.getByText('x 5 · y 4')).toBeInTheDocument();
    expect(screen.getByText(/12:14/)).toBeInTheDocument();
    expect(priced).not.toHaveBeenCalled();

    // A world change (stock, unlocks) still refreshes it.
    act(() => {
      useGameStore.getState().bumpWorldVersion();
    });
    expect(priced).toHaveBeenCalled();
  });

  it('shows simulation time in the HUD panel', () => {
    const engine = makeEngine();
    useGameStore.setState({ engine, simulationTime: 0.5 });
    render(<GameHUD />);

    expect(screen.getByText(/12:00/)).toBeInTheDocument();
  });

  it('renders explicit global energy labels and storage totals', () => {
    const engine = makeEngine();
    engine.simulationTime = 0.5;
    const solarId = engine.placeBuilding(SOLAR_PANEL_BUILDING_TYPE_ID, { x: 8, y: 8 })!;
    engine.placeResource(9, 8, ResourceType.Hydrogen);
    const extractorId = engine.placeBuilding(EXTRACTOR_BUILDING_TYPE_ID, { x: 9, y: 8 })!;
    const batteryId = engine.placeBuilding(BATTERY_BASIC_BUILDING_TYPE_ID, { x: 11, y: 8 })!;
    engine.connectBuildings(solarId, extractorId);
    engine.connectBuildings(solarId, batteryId);
    engine.batteryCharges.set(batteryId, 1.7);

    useGameStore.setState({ engine, simulationTime: 0.5 });
    render(<GameHUD />);

    expect(screen.getByText('Surplus')).toBeInTheDocument();
    expect(screen.getByText('+6 kW')).toBeInTheDocument();
    expect(stat('Produite').getByText('10 kW')).toBeInTheDocument();
    expect(stat('Utilisée').getByText('4 kW')).toBeInTheDocument();
    expect(screen.queryByText('Non servie')).not.toBeInTheDocument();
    // 41 of 240 kWh, read as a share of the capacity (the absolute figures sit in the tooltip).
    expect(stat('Réserve').getByText('17 %')).toBeInTheDocument();
    expect(screen.getByText('41 / 240 kWh')).toBeInTheDocument();
  });

  it('updates solar production and battery charge when only the simulation clock changes', () => {
    const engine = makeEngine();
    engine.setSimulationTime(0.25);
    const solar = engine.placeBuilding(SOLAR_PANEL_BUILDING_TYPE_ID, { x: 8, y: 8 })!;
    const battery = engine.placeBuilding(BATTERY_BASIC_BUILDING_TYPE_ID, { x: 10, y: 8 })!;
    engine.connectBuildings(solar, battery);
    useGameStore.setState({ engine, simulationTime: 0.25, selectedBuildingId: battery, selectedBuildingAnchor: { x: 120, y: 160 } });
    render(<GameHUD />);
    expect(stat('Produite').getByText('0 kW')).toBeInTheDocument();
    act(() => {
      // Dawn to noon: a quarter of a cycle, frame by frame.
      for (let i = 0; i < (DAY_NIGHT_CYCLE_SECONDS / 4) * 60; i++) engine.update(1 / 60);
      useGameStore.getState().setSimulationTime(engine.simulationTime);
    });
    expect(stat('Produite').getByText('10 kW')).toBeInTheDocument();
    // Global HUD readout and selected battery panel use the same word for stored energy.
    expect(stat('Réserve').getByText('19 %')).toBeInTheDocument();
    expect(screen.getAllByText('46 / 240 kWh').length).toBeGreaterThanOrEqual(1);
  });

  it('shows deficit and unmet demand without ambiguous energy labels', () => {
    const engine = makeEngine();
    engine.simulationTime = 0.5;
    const solarId = engine.placeBuilding(SOLAR_PANEL_BUILDING_TYPE_ID, { x: 8, y: 8 })!;
    const batteryId = engine.placeBuilding(BATTERY_BASIC_BUILDING_TYPE_ID, { x: 10, y: 8 })!;
    engine.placeResource(13, 8, ResourceType.Regolith);
    engine.placeResource(15, 8, ResourceType.Hydrogen);
    engine.placeResource(17, 8, ResourceType.Oxygen);
    const extractorA = engine.placeBuilding(EXTRACTOR_BUILDING_TYPE_ID, { x: 13, y: 8 })!;
    const extractorB = engine.placeBuilding(EXTRACTOR_BUILDING_TYPE_ID, { x: 15, y: 8 })!;
    const extractorC = engine.placeBuilding(EXTRACTOR_BUILDING_TYPE_ID, { x: 17, y: 8 })!;
    engine.connectBuildings(solarId, batteryId);
    engine.connectBuildings(solarId, extractorA);
    engine.connectBuildings(solarId, extractorB);
    engine.connectBuildings(solarId, extractorC);
    engine.batteryCharges.set(batteryId, 10);

    useGameStore.setState({ engine, simulationTime: 0.5 });
    render(<GameHUD />);

    expect(screen.getByText('Déficit')).toBeInTheDocument();
    expect(screen.getByText('-2 kW')).toBeInTheDocument();
    expect(stat('Produite').getByText('10 kW')).toBeInTheDocument();
    expect(stat('Utilisée').getByText('12 kW')).toBeInTheDocument();
    expect(screen.queryByText('Non servie')).not.toBeInTheDocument();
    expect(screen.queryByText('↑')).not.toBeInTheDocument();
    expect(screen.queryByText('↓')).not.toBeInTheDocument();
  });

  it('reads as a deficit, not a surplus, when a network cannot carry its machines', () => {
    const engine = makeEngine();
    engine.simulationTime = 0.5;
    const solarId = engine.placeBuilding(SOLAR_PANEL_BUILDING_TYPE_ID, { x: 8, y: 8 })!;
    for (const [x, resource] of [[13, ResourceType.Regolith], [15, ResourceType.Hydrogen], [17, ResourceType.Oxygen]] as const) {
      engine.placeResource(x, 8, resource);
      engine.connectBuildings(solarId, engine.placeBuilding(EXTRACTOR_BUILDING_TYPE_ID, { x, y: 8 })!);
    }

    useGameStore.setState({ engine, simulationTime: 0.5 });
    render(<GameHUD />);

    // 10 kW for 12 kW of extractors and no battery: everything is stopped.
    expect(screen.getByText('Déficit')).toBeInTheDocument();
    expect(screen.getByText('-2 kW')).toBeInTheDocument();
    expect(stat('Utilisée').getByText('0 kW')).toBeInTheDocument();
    expect(within(screen.getByTestId('unserved-load')).getByText('12 kW')).toBeInTheDocument();
    expect(screen.getByText('Non servie')).toBeInTheDocument();
    expect(screen.queryByText('Surplus')).not.toBeInTheDocument();
  });

  it('uses explicit solar network wording in the selected building panel', () => {
    const engine = makeEngine();
    engine.simulationTime = 0.5;
    const solarId = engine.placeBuilding(SOLAR_PANEL_BUILDING_TYPE_ID, { x: 8, y: 8 })!;
    engine.placeResource(9, 8, ResourceType.Hydrogen);
    const extractorId = engine.placeBuilding(EXTRACTOR_BUILDING_TYPE_ID, { x: 9, y: 8 })!;
    engine.connectBuildings(solarId, extractorId);

    useGameStore.setState({
      engine,
      simulationTime: 0.5,
      selectedBuildingId: solarId,
      selectedBuildingAnchor: { x: 120, y: 160 },
    });
    render(<GameHUD />);

    expect(screen.getByText('Surplus réseau')).toBeInTheDocument();
    expect(screen.queryByText('Bilan réseau')).not.toBeInTheDocument();
  });

  it('opens debug panel and allows simulation presets', () => {
    const engine = makeEngine();
    useGameStore.setState({ engine, simulationTime: 0 });
    render(<GameHUD />);

    fireEvent.click(screen.getByRole('button', { name: 'Outils de simulation' }));
    fireEvent.click(screen.getByRole('button', { name: 'Midi' }));

    expect(useGameStore.getState().simulationTime).toBe(0.5);
    expect(engine.simulationTime).toBe(0.5);
  });

  it('updates simulation speed from debug panel', () => {
    const engine = makeEngine();
    useGameStore.setState({ engine, simulationSpeed: 1 });
    render(<GameHUD />);

    fireEvent.click(screen.getByRole('button', { name: 'Outils de simulation' }));
    fireEvent.click(screen.getByRole('button', { name: '4x' }));

    expect(useGameStore.getState().simulationSpeed).toBe(4);
  });

  it('shows scenario generator actions in the debug panel', () => {
    const engine = makeEngine();
    useGameStore.setState({ engine, simulationTime: 0 });
    render(<GameHUD />);

    fireEvent.click(screen.getByRole('button', { name: 'Outils de simulation' }));

    expect(screen.getByText('Générateur de scénarios')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Simple/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Moyen/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Complexe/i })).toBeInTheDocument();
  });

  it('only replaces the current campaign with a generated sandbox after confirmation', async () => {
    const engine = new GameEngine(640, 480, { gameMode: 'campaign' });
    engine.generateMap(42);
    useGameStore.setState({ engine, simulationTime: 0 });
    render(<><GameHUD /><DialogHost /></>);

    fireEvent.click(screen.getByRole('button', { name: 'Outils de simulation' }));
    fireEvent.click(screen.getByRole('button', { name: /Simple/i }));
    fireEvent.click(await screen.findByRole('button', { name: 'Annuler' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());

    expect(useGameStore.getState().engine).toBe(engine);
    expect(useGameStore.getState().sessionEpoch).toBe(0);
    fireEvent.click(screen.getByRole('button', { name: /Simple/i }));
    fireEvent.click(await screen.findByRole('button', { name: 'Effacer et continuer' }));
    await waitFor(() => expect(useGameStore.getState().sessionEpoch).toBe(1));

    const state = useGameStore.getState();
    expect(state.engine?.gameMode).toBe('sandbox');
    expect(state.engine?.getBuildings().size).toBeGreaterThanOrEqual(9);
    expect(state.selectedTool).toEqual({ kind: 'select' });
    expect(state.simulationTime).toBeGreaterThan(0);
    expect(state.sessionEpoch).toBe(1);
    expect(state.engine?.getResourceCounts().regolith ?? 0).toBeGreaterThan(0);
    expect(state.engine?.getResourceCounts().hydrogen ?? 0).toBeGreaterThan(0);
    expect(countUncoveredResources(state.engine!)).toBeGreaterThanOrEqual(3);
    expect(screen.queryByText('Active')).not.toBeInTheDocument();
  });
});
