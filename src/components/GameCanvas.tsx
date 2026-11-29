import { useEffect, useRef, useState } from 'react';
import { Application } from 'pixi.js';
import { DEFAULT_MAP_SEED, TILE_SIZE } from '@/game/constants';
import { GameEngine } from '@/game/engine/GameEngine';
import { loadTerrainMaterials } from '@/game/renderer/terrainMaterials';
import { GridRenderer } from '@/game/renderer/GridRenderer';
import { ResourceRenderer } from '@/game/renderer/ResourceRenderer';
import { TerrainDecalRenderer } from '@/game/renderer/TerrainDecalRenderer';
import type { BuildingRenderer } from '@/game/renderer/BuildingRenderer';
import { WorldLabelRenderer, type MachineLabel } from '@/game/renderer/world/WorldLabelRenderer';
import { SelectionRenderer } from '@/game/renderer/world/SelectionRenderer';
import type { BeltRenderer } from '@/game/renderer/BeltRenderer';
import type { EnergyLinkRenderer } from '@/game/renderer/EnergyLinkRenderer';
import type { BeltFlowAnimator } from '@/game/renderer/BeltFlowAnimator';
import { createGroundRenderers } from '@/game/renderer/world/groundRenderers';
import { buildWorldTextures, type WorldTextures } from '@/game/renderer/world/worldTextures';
import { PlacementPreviewRenderer } from '@/game/renderer/PlacementPreviewRenderer';
import { BuildingHighlightRenderer } from '@/game/renderer/BuildingHighlightRenderer';
import { DayNightOverlayRenderer } from '@/game/renderer/DayNightOverlayRenderer';
import { FogOfWarRenderer } from '@/game/renderer/FogOfWarRenderer';
import { InputHandler } from '@/game/engine/InputHandler';
import { BeltToolController } from '@/game/engine/BeltToolController';
import { popCancelStack } from '@/game/input/CancelStack';
import { deleteSelectedBuilding } from '@/game/input/deleteSelection';
import { wheelSampleOf } from '@/game/input/wheelGesture';
import {
  acquireSessionWriter,
  createSessionId,
  hasSavedWorld,
  loadPersistedSession,
} from '@/game/persistence/sessionStorage';
import { ActionLogger, type ActionKind } from '@/game/persistence/actionLogger';
import { OfflineSession } from '@/game/idle/OfflineSession';
import { PIXI } from '@/design/tokens';
import { createDebouncedTask, type DebouncedTask } from '@/lib/debouncedTask';
import { useGameStore } from '@/store/useGameStore';
import { loadBuildingTextures, loadResourceTextures, loadedBitmaps } from '@/game/renderer/TileSprite';
import { ResourceType, type SelectedTool } from '@/game/types';
import { getBuildingType } from '@/game/data/buildingCatalog';
import { finalizePendingScenarioInstall } from '@/game/scenarios/applyScenario';
import { createDevScenarioApi, hasPendingScenarioInstall } from '@/game/scenarios/devScenarios';
import { worldToScreen, screenToWorld } from '@/game/engine/CoordinateTransform';
import { createBotSession } from '@/game/bot/botSession';
import {
  handleBuildingPlaced,
  handleEnergyLinkClick,
  selectedToolsEqual,
} from './energyLinkHandlers';
import { MinimapRenderer } from '@/game/renderer/MinimapRenderer';
import { KeyboardHandler } from '@/game/input/KeyboardHandler';

/** Pause after the player's last edit before the world is saved. */
const WORLD_SAVE_DELAY_MS = 150;
/** A stream of edits (a bot, fast-forward) still saves this often. */
const WORLD_SAVE_MAX_WAIT_MS = 2000;
/**
 * The simulation alone changes the world on every extraction beat: saving
 * 150 ms after each one cost a frame every second at 1x, and never ran at 20x
 * (the next beat always came first). Production is saved on this interval;
 * leaving the page checkpoints anyway.
 */
const SIMULATION_SAVE_INTERVAL_MS = 5000;
const VIEW_SAVE_DELAY_MS = 100;
/** Least time between two updates of the HUD clock. */
const CLOCK_UPDATE_INTERVAL_MS = 100;

/** What the player builds or decides, as opposed to what the simulation produces. */
function playerEditKey(engine: GameEngine): string {
  return `${engine.getBuildings().size}:${engine.connections.version}:${engine.energyNetwork.version}:${engine.getCompletedMilestoneIds().length}`;
}

const CURSOR_CLASS: Record<SelectedTool['kind'], string> = {
  select: 'cursor-default',
  building: 'cursor-crosshair',
  belt: 'cursor-crosshair',
  energy_link: 'cursor-cell',
};

type DevEngine = GameEngine & {
  scenarios?: ReturnType<typeof createDevScenarioApi>;
};

export function GameCanvas() {
  const [saveFailed, setSaveFailed] = useState(false);
  const replayDialog = useRef<HTMLDialogElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const sessionEpoch = useGameStore((s) => s.sessionEpoch);
  const setEngine = useGameStore((s) => s.setEngine);
  const setSelectedTool = useGameStore((s) => s.setSelectedTool);
  const selectedToolKind = useGameStore((s) => s.selectedTool.kind);
  const setSimulationTime = useGameStore((s) => s.setSimulationTime);
  const setSeedInput = useGameStore((s) => s.setSeedInput);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let destroyed = false;
    let initCompleted = false;
    let app: Application | null = null;
    let gridRenderer: GridRenderer | null = null;
    let terrainDecalRenderer: TerrainDecalRenderer | null = null;
    let resourceRenderer: ResourceRenderer | null = null;
    let buildingRenderer: BuildingRenderer | null = null;
    let worldLabelRenderer: WorldLabelRenderer | null = null;
    let selectionRenderer: SelectionRenderer | null = null;
    const mapLabels: MachineLabel[] = [];
    let beltRenderer: BeltRenderer | null = null;
    let worldTextures: WorldTextures | null = null;
    let beltFlowAnimator: BeltFlowAnimator | null = null;
    let placementPreviewRenderer: PlacementPreviewRenderer | null = null;
    let buildingHighlightRenderer: BuildingHighlightRenderer | null = null;
    let energyLinkRenderer: EnergyLinkRenderer | null = null;
    let fogOfWarRenderer: FogOfWarRenderer | null = null;
    let dayNightOverlayRenderer: DayNightOverlayRenderer | null = null;
    let minimapRenderer: MinimapRenderer | null = null;
    let keyboardHandler: KeyboardHandler | null = null;
    let inputHandler: InputHandler | null = null;
    let handlePointerDown: ((e: PointerEvent) => void) | null = null;
    let handlePointerMove: ((e: PointerEvent) => void) | null = null;
    let handlePointerUp: ((e: PointerEvent) => void) | null = null;
    let handlePointerLeave: (() => void) | null = null;
    let handleContextMenu: ((e: MouseEvent) => void) | null = null;
    let handleWheel: ((e: WheelEvent) => void) | null = null;
    let handleKeyDown: ((e: KeyboardEvent) => void) | null = null;
    let handleVisibilityChange: (() => void) | null = null;
    let handleBeforeUnload: (() => void) | null = null;
    let handlePageHide: (() => void) | null = null;
    let offline: OfflineSession | null = null;
    let restartBot = false;
    let resizeObserver: ResizeObserver | null = null;
    let unsubscribeEngine: (() => void) | null = null;
    let unsubscribeTool: (() => void) | null = null;
    let unsubscribeTakeover: (() => void) | null = null;
    let unbindLogAutoSave: (() => void) | null = null;
    let unsubscribeActions: (() => void) | null = null;
    let worldSaver: DebouncedTask | null = null;
    let viewSaver: DebouncedTask | null = null;
    let currentEngine: GameEngine | null = null;
    let botSession: ReturnType<typeof createBotSession> | null = null;

    const init = async () => {
      const writer = await acquireSessionWriter(() => destroyed);
      if (destroyed) return;
      if (!writer) {
        useGameStore.getState().leaveSupersededSession();
        return;
      }
      const { saveViewSession, writeIdleSidecar, clearIdleSidecar } = writer;
      const saveWorldSession = (engine: GameEngine, sessionId: string) => {
        const saved = writer.saveWorldSession(engine, sessionId);
        if (!destroyed && !writer.isSuperseded()) setSaveFailed(!saved);
        return saved;
      };
      unsubscribeTakeover = writer.onTakeover(() => useGameStore.getState().leaveSupersededSession());

      app = new Application();
      await app.init({
        resizeTo: container,
        backgroundColor: PIXI.bg,
        antialias: false,
        resolution: window.devicePixelRatio || 1,
        autoDensity: true,
      });

      initCompleted = true;

      if (destroyed) {
        app.destroy(true);
        return;
      }

      container.appendChild(app.canvas);

      await loadResourceTextures();
      await loadTerrainMaterials();
      await loadBuildingTextures();

      // Cleanup owns the initialized Pixi app while texture loading is in flight.
      if (destroyed || writer.isSuperseded()) return;
      const loadedSession = loadPersistedSession(app.screen.width, app.screen.height, writer.storage);
      if (!loadedSession && hasSavedWorld(writer.storage)) {
        // The save is there but cannot be rebuilt: creating a world here would
        // overwrite it. Back to the start screen, which says so; only a new
        // game the player confirms replaces it.
        useGameStore.getState().leaveUnreadableSave();
        return;
      }
      const engine =
        loadedSession?.engine ??
        new GameEngine(app.screen.width, app.screen.height, { gameMode: useGameStore.getState().newGameMode });
      currentEngine = engine;
      const sessionId = loadedSession?.sessionId ?? createSessionId();
      const selectedTool = loadedSession?.selectedTool ?? { kind: 'select' as const };
      const sidecar = loadedSession?.idleSidecar ?? null;
      const currentState = useGameStore.getState();
      const initialBotProfileId = loadedSession?.selectedBotProfileId ?? currentState.selectedBotProfileId;
      const initialSeedInput = loadedSession?.seedInput ?? currentState.seedInput;
      const mapSeed = Number.parseInt(initialSeedInput.trim(), 10);

      if (!loadedSession) {
        engine.generateMap(Number.isFinite(mapSeed) ? mapSeed : engine.mapSeed ?? DEFAULT_MAP_SEED);
      }

      const state = useGameStore.getState();
      state.setSelectedBuilding(null);
      state.setSelectedBuildingAnchor(null);
      state.setBeltPreview(null);
      state.setPendingEnergyLinkSource(null);
      state.setIdleSummary(null);
      setSimulationTime(engine.simulationTime);
      setSelectedTool(selectedTool);
      setSeedInput(String(Number.isFinite(mapSeed) ? mapSeed : engine.mapSeed ?? DEFAULT_MAP_SEED));
      setEngine(engine);
      finalizePendingScenarioInstall();

      worldSaver = createDebouncedTask(() => {
        saveWorldSession(engine, sessionId);
      }, WORLD_SAVE_DELAY_MS, WORLD_SAVE_MAX_WAIT_MS);
      viewSaver = createDebouncedTask(() => {
        const viewState = useGameStore.getState();
        saveViewSession({
          engine,
          selectedTool: viewState.selectedTool,
          selectedBotProfileId: viewState.selectedBotProfileId,
          seedInput: viewState.seedInput,
          sessionId,
        });
      }, VIEW_SAVE_DELAY_MS);

      if (!loadedSession) {
        worldSaver.flush();
        viewSaver.flush();
      }

      // Initialize action logger for LLM training data collection
      const actionLogger = new ActionLogger(sessionId, writer.isCurrent, writer.storage);
      unbindLogAutoSave = actionLogger.bindAutoSave();
      useGameStore.getState().setActionLogger(actionLogger);
      
      // Register action logger with engine to capture all actions
      unsubscribeActions = engine.setActionListener((action) => {
        actionLogger.log(action.kind as ActionKind, action.payload);
        // Decisions that leave the layout as it is (recipe, upgrade) are edits too.
        if (!offline || offline.active) worldSaver?.schedule();
      });

      let savedEditKey = playerEditKey(engine);
      unsubscribeEngine = engine.subscribe((kind) => {
        if (kind === 'world') {
          if (offline && !offline.active) return;
          const editKey = playerEditKey(engine);
          if (editKey !== savedEditKey) {
            savedEditKey = editKey;
            worldSaver?.schedule();
          } else {
            worldSaver?.scheduleWithin(SIMULATION_SAVE_INTERVAL_MS);
          }
          useGameStore.getState().bumpWorldVersion();
          return;
        }
        viewSaver?.schedule();
      });

      if (import.meta.env.DEV) {
        const devEngine = engine as DevEngine;
        devEngine.scenarios = createDevScenarioApi(engine);
        (window as unknown as { engine: DevEngine }).engine = devEngine;
        // Lets a bench drive frames by hand (`pixiApp.ticker.update(t)`), e.g. in a hidden tab where rAF is paused.
        (window as unknown as { pixiApp: Application }).pixiApp = app;
      }

      botSession = createBotSession({ engine, initialProfileId: initialBotProfileId });

      const restartBotIfReady = () => {
        if (!destroyed && restartBot && offline?.active && !document.hidden) {
          restartBot = false;
          useGameStore.getState().botControls?.start();
        }
      };
      offline = new OfflineSession(engine, {
        checkpoint(since) {
          worldSaver?.cancel();
          if (!saveWorldSession(engine, sessionId)) return;
          viewSaver?.flush();
          if (since === null) clearIdleSidecar();
          else writeIdleSidecar(sessionId, since);
        },
        busy(replaying) {
          const dialog = replayDialog.current;
          if (replaying) {
            keyboardHandler?.destroy();
            if (dialog && !dialog.open) dialog.showModal();
          } else {
            dialog?.close();
            if (!destroyed) keyboardHandler?.initialize();
            restartBotIfReady();
          }
        },
        completed(summary) {
          const state = useGameStore.getState();
          state.setIdleSummary(summary);
          state.setSimulationTime(engine.simulationTime);
          state.bumpWorldVersion();
        },
      });

      worldTextures = buildWorldTextures(app.renderer, loadedBitmaps());
      gridRenderer = new GridRenderer(app, engine);
      terrainDecalRenderer = new TerrainDecalRenderer(app, engine);
      resourceRenderer = new ResourceRenderer(app, engine);
      const mouseScreenPos = { x: 0, y: 0, valid: false };
      const ground = createGroundRenderers(app, engine, {
        textures: worldTextures,
        linkPreview: () => {
          const { selectedTool, pendingEnergyLinkSource } = useGameStore.getState();
          const isEnergyLink = selectedTool.kind === 'energy_link';
          let mouseWorldPos: { x: number; y: number } | null = null;
          if (isEnergyLink && pendingEnergyLinkSource !== null && mouseScreenPos.valid) {
            const { wx, wy } = screenToWorld(engine.viewport, mouseScreenPos.x, mouseScreenPos.y);
            mouseWorldPos = { x: wx, y: wy };
          }
          return {
            mode: isEnergyLink ? 'energy_link' : 'normal',
            pendingSourceId: isEnergyLink ? pendingEnergyLinkSource : null,
            mouseWorldPos,
          };
        },
      });
      energyLinkRenderer = ground.energyLinks;
      beltRenderer = ground.belts;
      beltFlowAnimator = ground.beltFlow;
      buildingRenderer = ground.buildings;
      buildingHighlightRenderer = new BuildingHighlightRenderer(app, engine, () => {
        const { selectedTool } = useGameStore.getState();
        return { selectedTool };
      });
      selectionRenderer = new SelectionRenderer(app, engine, () => {
        const { selectedBuildingId } = useGameStore.getState();
        return { selectedBuildingId };
      });
      placementPreviewRenderer = new PlacementPreviewRenderer(app, engine, () => {
        const { selectedTool, hoverTile, beltPreview, currentBuildingRotation } = useGameStore.getState();
        return { selectedTool, hoverTile, beltPreview, currentBuildingRotation };
      });
      // Over the buildings, under the fog: joints of touching footprints and the link being drawn.
      app.stage.addChild(energyLinkRenderer.overlayLayer);
      fogOfWarRenderer = new FogOfWarRenderer(app, engine, () => {
        const { selectedTool, hoverTile } = useGameStore.getState();
        return { selectedTool, hoverTile };
      });
      dayNightOverlayRenderer = new DayNightOverlayRenderer(app, engine);
      worldLabelRenderer = new WorldLabelRenderer(
        app,
        engine,
        () => {
          mapLabels.length = 0;
          for (const label of buildingRenderer!.getLabels()) mapLabels.push(label);
          for (const label of placementPreviewRenderer!.getLabels()) mapLabels.push(label);
          return mapLabels;
        },
        () => useGameStore.getState().effectiveUiScale,
      );
      minimapRenderer = new MinimapRenderer(
        app,
        engine,
        () => {
          const { selectedTool, hoverTile } = useGameStore.getState();
          return { selectedTool, hoverTile };
        },
        () => useGameStore.getState().effectiveUiScale,
      );

      const currentInputHandler = new InputHandler(
        engine,
        () => useGameStore.getState().selectedTool,
        () => useGameStore.getState().currentBuildingRotation,
        { wheelOptions: () => ({ twoFingerPan: useGameStore.getState().twoFingerPan }) },
      );
      
      keyboardHandler = new KeyboardHandler(engine);
      keyboardHandler.initialize();

      const currentBeltToolController = new BeltToolController(
        engine,
        () => useGameStore.getState().selectedTool,
        useGameStore.getState().setBeltPreview,
      );
      unsubscribeTool = useGameStore.subscribe((nextState, previousState) => {
        const selectedToolChanged = !selectedToolsEqual(nextState.selectedTool, previousState.selectedTool);
        const profileChanged = nextState.selectedBotProfileId !== previousState.selectedBotProfileId;
        const seedChanged = nextState.seedInput !== previousState.seedInput;

        if (profileChanged || seedChanged) {
          viewSaver?.schedule();
        }

        if (selectedToolChanged) {
          viewSaver?.schedule();
          if (previousState.selectedTool.kind === 'belt' && nextState.selectedTool.kind !== 'belt') {
            currentBeltToolController.clearPendingPlacement();
          }
        }
      });

      inputHandler = currentInputHandler;
      currentInputHandler.setHoverCallback(
        useGameStore.getState().setHoverTile,
        (x, y) => currentBeltToolController.onPointerMove(x, y),
      );
      currentInputHandler.setBuildingSelectedCallback((buildingId) => {
        const state = useGameStore.getState();
        state.setSelectedBuilding(buildingId);
        if (buildingId === null) {
          state.setSelectedBuildingAnchor(null);
          state.setPendingEnergyLinkSource(null);
          return;
        }
        state.setSelectedResourceTile(null);
        state.setSelectedResourceAnchor(null);
      });
      currentInputHandler.setResourceSelectedCallback((tile) => {
        const state = useGameStore.getState();
        state.setSelectedResourceTile(tile);
        if (tile === null) {
          state.setSelectedResourceAnchor(null);
          return;
        }
        state.setSelectedBuilding(null);
        state.setSelectedBuildingAnchor(null);
        state.setPendingEnergyLinkSource(null);
      });
      currentInputHandler.setBuildingPlacedCallback((buildingId) => {
        const state = useGameStore.getState();
        handleBuildingPlaced(state, buildingId);
      });
      currentInputHandler.setEnergyLinkClickCallback((clickedBuildingId) => {
        const state = useGameStore.getState();
        handleEnergyLinkClick(engine, state, clickedBuildingId);
      });
      currentInputHandler.setOutOfGridClickCallback(() => {
        if (popCancelStack(useGameStore, currentBeltToolController)) {
          engine.emitSfx({ type: 'cancel_pop' });
        }
      });
      currentInputHandler.setInvalidPlacementCallback((origin, buildingType) => {
        const type = getBuildingType(buildingType);
        if (!type) return;
        placementPreviewRenderer?.flashInvalid(origin, type.footprint);
      });
      currentBeltToolController.setInvalidClickCallback((building) => {
        const type = getBuildingType(building.typeId);
        if (!type) return;
        placementPreviewRenderer?.flashInvalid(building.origin, type.footprint);
      });

      const canvas = app.canvas;
      handlePointerDown = (e) => {
        // The minimap handles its own clicks; don't build or select underneath it.
        if (minimapRenderer?.containsScreenPoint(e.offsetX, e.offsetY)) return;
        currentInputHandler.onPointerDown(e.offsetX, e.offsetY, e.button);
        currentBeltToolController.onPointerDown(e.offsetX, e.offsetY, e.button);
      };
      handlePointerMove = (e) => {
        mouseScreenPos.x = e.offsetX;
        mouseScreenPos.y = e.offsetY;
        mouseScreenPos.valid = true;
        currentInputHandler.onPointerMove(e.offsetX, e.offsetY);
      };
      handlePointerUp = (e) => {
        currentInputHandler.onPointerUp();
        currentBeltToolController.onPointerUp(e.offsetX, e.offsetY, e.button);
      };
      handlePointerLeave = () => {
        mouseScreenPos.valid = false;
        currentInputHandler.onPointerLeave();
        currentBeltToolController.onPointerLeave();
      };
      handleContextMenu = (e) => {
        e.preventDefault();
      };
      handleWheel = (e) => {
        e.preventDefault();
        currentInputHandler.onWheel(e.offsetX, e.offsetY, wheelSampleOf(e));
      };
      handleKeyDown = (e) => {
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
        if ((e.key === 'r' || e.key === 'R') && useGameStore.getState().selectedTool.kind === 'building') {
          useGameStore.getState().rotateBuildingRotation();
          engine.emitSfx({ type: 'rotate_click' });
          return;
        }
        if (e.key === 'Escape') {
          if (popCancelStack(useGameStore, currentBeltToolController)) {
            engine.emitSfx({ type: 'cancel_pop' });
          }
          return;
        }
        // Same action as the trash button of the selected building's panel.
        // Only while its panel is showing: link mode also selects a building, as the link's source.
        if ((e.key === 'Delete' || e.key === 'Backspace') && useGameStore.getState().selectedTool.kind === 'select') {
          if (deleteSelectedBuilding(useGameStore)) e.preventDefault();
        }
      };
      handleVisibilityChange = () => {
        const state = useGameStore.getState();
        if (document.hidden) {
          if (state.bot.active) {
            restartBot = true;
            state.botControls?.stop();
          }
          offline?.suspend(state.simulationSpeed > 0);
        } else {
          offline?.resume();
          restartBotIfReady();
        }
      };
      handleBeforeUnload = () => {
        if (!hasPendingScenarioInstall()) offline?.checkpointForExit(useGameStore.getState().simulationSpeed > 0);
      };
      handlePageHide = handleBeforeUnload;

      canvas.addEventListener('pointerdown', handlePointerDown);
      canvas.addEventListener('pointermove', handlePointerMove);
      canvas.addEventListener('pointerup', handlePointerUp);
      canvas.addEventListener('pointerleave', handlePointerLeave);
      canvas.addEventListener('contextmenu', handleContextMenu);
      canvas.addEventListener('wheel', handleWheel, { passive: false });
      window.addEventListener('keydown', handleKeyDown);
      document.addEventListener('visibilitychange', handleVisibilityChange);
      window.addEventListener('beforeunload', handleBeforeUnload);
      window.addEventListener('pagehide', handlePageHide);

      if (sidecar) offline.restore(sidecar.pausedAtWallClockMs);
      handleVisibilityChange();

      resizeObserver = new ResizeObserver(() => {
        if (app) engine.viewport.resize(app.screen.width, app.screen.height);
      });
      resizeObserver.observe(container);

      let lastClockUpdateAt = Number.NEGATIVE_INFINITY;
      app.ticker.add((ticker) => {
        // The camera eases even while the simulation is paused or catching up offline.
        engine.viewport.advance(ticker.deltaMS / 1000);
        const state = useGameStore.getState();
        if (!offline?.active || document.hidden) {
          return;
        }
        const dtSeconds = ticker.deltaMS / 1000;
        if (state.simulationSpeed > 0) {
          engine.update(dtSeconds * state.simulationSpeed);
        }
        beltFlowAnimator!.update(ticker.deltaMS);
        // Quantize to in-game minutes so the store only updates when the displayed clock changes
        const SIM_MINUTE = 1 / (24 * 60);
        const quantized = Math.floor(engine.simulationTime / SIM_MINUTE) * SIM_MINUTE;
        // An in-game minute lasts under a frame at 20x: the HUD clock follows at ten updates a second at most.
        if (state.simulationTime !== quantized && ticker.lastTime - lastClockUpdateAt >= CLOCK_UPDATE_INTERVAL_MS) {
          lastClockUpdateAt = ticker.lastTime;
          state.setSimulationTime(quantized);
        }
        const {
          selectedBuildingAnchor,
          selectedBuildingId,
          selectedResourceAnchor,
          selectedResourceTile,
        } = state;

        if (selectedBuildingId === null) {
          if (selectedBuildingAnchor !== null) state.setSelectedBuildingAnchor(null);
        } else {
          const building = engine.getBuildings().get(selectedBuildingId);
          if (!building) {
            state.setSelectedBuilding(null);
            if (selectedBuildingAnchor !== null) state.setSelectedBuildingAnchor(null);
          } else {
            const type = getBuildingType(building.typeId);
            if (!type) {
              state.setSelectedBuilding(null);
              if (selectedBuildingAnchor !== null) state.setSelectedBuildingAnchor(null);
            } else {
              const worldX = building.origin.x * TILE_SIZE + (type.footprint.w * TILE_SIZE) / 2;
              const worldY = building.origin.y * TILE_SIZE + type.footprint.h * TILE_SIZE;
              const anchor = worldToScreen(engine.viewport, worldX, worldY);
              const ax = Math.round(anchor.sx);
              const ay = Math.round(anchor.sy);
              if (
                selectedBuildingAnchor === null ||
                selectedBuildingAnchor.x !== ax ||
                selectedBuildingAnchor.y !== ay
              ) {
                state.setSelectedBuildingAnchor({ x: ax, y: ay });
              }
            }
          }
        }

        if (selectedResourceTile === null) {
          if (selectedResourceAnchor !== null) state.setSelectedResourceAnchor(null);
        } else {
          const resource = engine.getResourceAt(selectedResourceTile.x, selectedResourceTile.y);
          const building = engine.getBuildingAt(selectedResourceTile.x, selectedResourceTile.y);
          if (resource === ResourceType.None || building !== null) {
            state.setSelectedResourceTile(null);
            if (selectedResourceAnchor !== null) state.setSelectedResourceAnchor(null);
          } else {
            const worldX = selectedResourceTile.x * TILE_SIZE + TILE_SIZE / 2;
            const worldY = selectedResourceTile.y * TILE_SIZE;
            const anchor = worldToScreen(engine.viewport, worldX, worldY);
            const ax = Math.round(anchor.sx);
            const ay = Math.round(anchor.sy);
            if (
              selectedResourceAnchor === null ||
              selectedResourceAnchor.x !== ax ||
              selectedResourceAnchor.y !== ay
            ) {
              state.setSelectedResourceAnchor({ x: ax, y: ay });
            }
          }
        }

        const tool = useGameStore.getState().selectedTool.kind;
        gridRenderer!.render(tool === 'building' || tool === 'belt');
        terrainDecalRenderer!.render();
        resourceRenderer!.render();
        buildingRenderer!.render();
        beltRenderer!.render();
        beltFlowAnimator!.render();
        buildingHighlightRenderer!.render();
        selectionRenderer!.render();
        placementPreviewRenderer!.render();
        energyLinkRenderer!.render();
        fogOfWarRenderer!.render();
        dayNightOverlayRenderer!.render();
        worldLabelRenderer!.render();
        minimapRenderer!.render();
        engine.grid.clearDirty();
      });
    };

    void init();

    return () => {
      destroyed = true;
      unsubscribeTakeover?.();
      if (initCompleted) {
        const shouldPersistOnCleanup = useGameStore.getState().engine === currentEngine;
        if (shouldPersistOnCleanup && !hasPendingScenarioInstall()) {
          offline?.checkpointForExit(useGameStore.getState().simulationSpeed > 0);
        }
        offline?.destroy();
        botSession?.destroy();
        worldSaver?.cancel();
        viewSaver?.cancel();
        unsubscribeTool?.();
        unsubscribeEngine?.();
        unsubscribeActions?.();
        unbindLogAutoSave?.();

        resizeObserver?.disconnect();
        if (app?.canvas && handlePointerDown) app.canvas.removeEventListener('pointerdown', handlePointerDown);
        if (app?.canvas && handlePointerMove) app.canvas.removeEventListener('pointermove', handlePointerMove);
        if (app?.canvas && handlePointerUp) app.canvas.removeEventListener('pointerup', handlePointerUp);
        if (app?.canvas && handlePointerLeave) app.canvas.removeEventListener('pointerleave', handlePointerLeave);
        if (app?.canvas && handleContextMenu) app.canvas.removeEventListener('contextmenu', handleContextMenu);
        if (app?.canvas && handleWheel) app.canvas.removeEventListener('wheel', handleWheel);
        if (handleKeyDown) window.removeEventListener('keydown', handleKeyDown);
        if (handleVisibilityChange) document.removeEventListener('visibilitychange', handleVisibilityChange);
        if (handleBeforeUnload) window.removeEventListener('beforeunload', handleBeforeUnload);
        if (handlePageHide) window.removeEventListener('pagehide', handlePageHide);
        useGameStore.getState().setBeltPreview(null);
        selectionRenderer?.destroy();
        placementPreviewRenderer?.destroy();
        buildingHighlightRenderer?.destroy();
        beltFlowAnimator?.destroy();
        beltRenderer?.destroy();
        energyLinkRenderer?.destroy();
        fogOfWarRenderer?.destroy();
        worldLabelRenderer?.destroy();
        dayNightOverlayRenderer?.destroy();
        minimapRenderer?.destroy();
        keyboardHandler?.destroy();
        inputHandler?.destroy();
        buildingRenderer?.destroy();
        resourceRenderer?.destroy();
        terrainDecalRenderer?.destroy();
        gridRenderer?.destroy();
        // After every sprite that shows them is gone.
        worldTextures?.destroy();
        app?.destroy(true);
      }
    };
  }, [
    sessionEpoch,
    setEngine,
    setSelectedTool,
    setSimulationTime,
    setSeedInput,
  ]);

  return (
    <>
      <div ref={containerRef} className={`w-full h-full ${CURSOR_CLASS[selectedToolKind]}`} />
      {saveFailed && (
        <p role="alert" className="absolute inset-x-0 top-0 z-hud mx-auto w-fit border border-amber bg-console px-3 py-2 text-small text-ink">
          Sauvegarde indisponible. Gardez cet onglet ouvert pour conserver votre progression.
        </p>
      )}
      <dialog
        ref={replayDialog}
        aria-label="Progression hors ligne"
        onCancel={(event) => event.preventDefault()}
        onKeyDown={(event) => event.stopPropagation()}
        className="m-auto rounded-sm border border-line bg-console px-4 py-3 text-small text-ink backdrop:bg-screen/75"
      >
        Calcul de la progression hors ligne…
      </dialog>
    </>
  );
}
