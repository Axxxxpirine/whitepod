import { Container, Graphics, Sprite, Texture, type Application } from 'pixi.js';
import { createWorldLayer } from './worldLayer';
import { TILE_SIZE } from '../constants';
import {
  CONVERTER_BUILDING_TYPE_ID,
  EXTRACTOR_BUILDING_TYPE_ID,
  HUB_BUILDING_TYPE_ID,
  MERGER_BASIC_BUILDING_TYPE_ID,
  SOLAR_PANEL_BUILDING_TYPE_ID,
  STORAGE_BUILDING_TYPE_ID,
  SYNTHESIZER_BUILDING_TYPE_ID,
  WATCHTOWER_BUILDING_TYPE_ID,
  EXTRACTOR_MK2_BUILDING_TYPE_ID,
  getBuildingType,
  isBeltTypeId,
} from '../data/buildingCatalog';
import type { GameEngine } from '../engine/GameEngine';
import type { Building } from '../types';
import { drawPortLights, getPortLights } from './buildingPortMarkers';
import { getBuildingTexture } from './TileSprite';
import { PIXI } from '@/design/tokens';
import { getLightAnchor } from '../ui/spritePaths';
import {
  MACHINE_LIGHT_COLOR,
  getMachineLightAlpha,
  readMachineStatus,
  type MachineLight,
} from '../ui/machineStatus';
import type { MachineLabel } from './world/WorldLabelRenderer';

const BUILDING_INSET = 2;
const POWER_INDICATOR_RADIUS = 4;
// Building family palette (Architect's Drawing Board).
// Each family owns a distinct token from the design system, scoped to
// functional roles rather than decorative hues.
const BUILDING_TINTS: Record<string, number> = {
  [EXTRACTOR_BUILDING_TYPE_ID]: PIXI.accentWarm,
  [STORAGE_BUILDING_TYPE_ID]: PIXI.accent,
  [HUB_BUILDING_TYPE_ID]: PIXI.accent,
  [SOLAR_PANEL_BUILDING_TYPE_ID]: PIXI.ok,
  [MERGER_BASIC_BUILDING_TYPE_ID]: PIXI.inkMuted,
  [WATCHTOWER_BUILDING_TYPE_ID]: PIXI.inkMuted,
  [CONVERTER_BUILDING_TYPE_ID]: PIXI.accentWarm,
  [SYNTHESIZER_BUILDING_TYPE_ID]: PIXI.accentWarm,
};
const DEFAULT_BUILDING_ALPHA = 0.95;

function isBuildingVisible(
  building: Building,
  visibleRange: { x0: number; y0: number; x1: number; y1: number },
): boolean {
  const type = getBuildingType(building.typeId);
  if (!type) return false;

  const x1 = building.origin.x + type.footprint.w - 1;
  const y1 = building.origin.y + type.footprint.h - 1;

  return !(
    x1 < visibleRange.x0 ||
    building.origin.x > visibleRange.x1 ||
    y1 < visibleRange.y0 ||
    building.origin.y > visibleRange.y1
  );
}

export class BuildingRenderer {
  private readonly buildingContainer: Container;
  private readonly indicatorContainer: Container;
  private readonly portMarkerContainer: Container;
  private readonly spritePool: Sprite[] = [];
  private readonly activeSprites: Map<number, Sprite> = new Map();
  private readonly activeIndicators: Map<number, Graphics> = new Map();
  private readonly activePortMarkers: Map<number, Graphics> = new Map();
  /** The connections/buildings revision each port light was drawn on. */
  private readonly portMarkerKeys: Map<number, string> = new Map();
  private readonly indicatorPool: Graphics[] = [];
  private readonly portMarkerPool: Graphics[] = [];
  private readonly indicatorLightCache: Map<number, MachineLight> = new Map();
  private readonly labels: MachineLabel[] = [];
  private readonly engine: GameEngine;

  constructor(app: Application, engine: GameEngine) {
    this.engine = engine;
    this.buildingContainer = createWorldLayer();
    this.buildingContainer.sortableChildren = true;
    this.indicatorContainer = createWorldLayer();
    this.portMarkerContainer = createWorldLayer();
    app.stage.addChild(this.buildingContainer);
    app.stage.addChild(this.portMarkerContainer);
    app.stage.addChild(this.indicatorContainer);
  }

  render(): void {
    const { viewport } = this.engine;
    const visibleRange = this.engine.getVisibleTiles();

    this.buildingContainer.x = -viewport.centerX * viewport.zoom + viewport.screenWidth / 2;
    this.buildingContainer.y = -viewport.centerY * viewport.zoom + viewport.screenHeight / 2;
    this.buildingContainer.scale.set(viewport.zoom);
    this.indicatorContainer.x = this.buildingContainer.x;
    this.indicatorContainer.y = this.buildingContainer.y;
    this.indicatorContainer.scale.set(viewport.zoom);
    this.portMarkerContainer.x = this.buildingContainer.x;
    this.portMarkerContainer.y = this.buildingContainer.y;
    this.portMarkerContainer.scale.set(viewport.zoom);

    // One alpha per light state for the whole frame: no timer per light.
    const now = performance.now();
    const lightAlpha: Record<MachineLight, number> = {
      ok: getMachineLightAlpha('ok', now),
      waiting: getMachineLightAlpha('waiting', now),
      warn: getMachineLightAlpha('warn', now),
      error: getMachineLightAlpha('error', now),
      off: 0,
    };
    this.labels.length = 0;
    // Port lights depend on the connections only: redrawn when they change, never per frame.
    const portKey = `${this.engine.connections.version}:${this.engine.buildings.revision}`;

    const visibleIds = new Set<number>();
    for (const building of this.engine.getBuildings().values()) {
      if (isBeltTypeId(building.typeId)) continue;
      if (!isBuildingVisible(building, visibleRange)) continue;
      visibleIds.add(building.id);

      const type = getBuildingType(building.typeId);
      if (!type) continue;
      const centerX = (building.origin.x + type.footprint.w / 2) * TILE_SIZE;
      const zIndex = building.origin.y + type.footprint.h;

      let sprite = this.activeSprites.get(building.id);
      if (!sprite) {
        sprite = this.acquireSprite();
        this.buildingContainer.addChild(sprite);
        this.activeSprites.set(building.id, sprite);
      }

      const buildingTexture = getBuildingTexture(building.typeId);
      sprite.texture = buildingTexture ?? Texture.WHITE;
      sprite.angle = buildingTexture ? building.rotation * 90 : 0;
      if (buildingTexture) {
        sprite.anchor.set(0.5);
        sprite.position.set(centerX, (building.origin.y + type.footprint.h / 2) * TILE_SIZE);
        sprite.width = type.footprint.w * TILE_SIZE;
        sprite.height = type.footprint.h * TILE_SIZE;
      } else {
        sprite.anchor.set(0, 0);
        sprite.x = building.origin.x * TILE_SIZE + BUILDING_INSET;
        sprite.y = building.origin.y * TILE_SIZE + BUILDING_INSET;
        sprite.width = type.footprint.w * TILE_SIZE - BUILDING_INSET * 2;
        sprite.height = type.footprint.h * TILE_SIZE - BUILDING_INSET * 2;
      }
      sprite.zIndex = zIndex;
      const textureTint = building.typeId === EXTRACTOR_MK2_BUILDING_TYPE_ID ? PIXI.accent : 0xffffff;
      sprite.tint = buildingTexture ? textureTint : (BUILDING_TINTS[building.typeId] ?? PIXI.ink);
      sprite.alpha = DEFAULT_BUILDING_ALPHA;
      sprite.visible = true;

      if (type.ports.length === 0) {
        this.releasePortMarker(building.id);
      } else {
        let portMarker = this.activePortMarkers.get(building.id);
        if (!portMarker) {
          portMarker = this.acquirePortMarker();
          this.portMarkerContainer.addChild(portMarker);
          this.activePortMarkers.set(building.id, portMarker);
        }
        if (this.portMarkerKeys.get(building.id) !== portKey) {
          portMarker.clear();
          drawPortLights(
            portMarker,
            getPortLights(building, type, (portId) => this.engine.connections.isPortConnected(building.id, portId)),
          );
          this.portMarkerKeys.set(building.id, portKey);
        }
        portMarker.visible = true;
      }

      const status = readMachineStatus(this.engine, building.id);
      const anchor = getLightAnchor(building.typeId);
      const lightX = (building.origin.x + type.footprint.w * anchor.x) * TILE_SIZE;
      const lightY = (building.origin.y + type.footprint.h * anchor.y) * TILE_SIZE;

      if (status.light === 'off') {
        this.releaseIndicator(building.id);
      } else {
        let indicator = this.activeIndicators.get(building.id);
        if (!indicator) {
          indicator = this.acquireIndicator();
          this.indicatorContainer.addChild(indicator);
          this.activeIndicators.set(building.id, indicator);
        }
        indicator.x = lightX;
        indicator.y = lightY;
        if (this.indicatorLightCache.get(building.id) !== status.light) {
          indicator.clear();
          indicator.circle(0, 0, POWER_INDICATOR_RADIUS).fill({ color: MACHINE_LIGHT_COLOR[status.light], alpha: 1 });
          indicator.stroke({ color: PIXI.console, width: 1, alpha: 0.9 });
          this.indicatorLightCache.set(building.id, status.light);
        }
        indicator.alpha = lightAlpha[status.light];
        indicator.visible = true;
      }

      if (status.tag !== null && (status.light === 'warn' || status.light === 'error')) {
        this.labels.push({
          id: building.id,
          x: (building.origin.x + type.footprint.w / 2) * TILE_SIZE,
          y: building.origin.y * TILE_SIZE,
          tag: status.tag,
          light: status.light,
        });
      }
    }

    for (const [id, sprite] of this.activeSprites) {
      if (visibleIds.has(id)) continue;
      this.buildingContainer.removeChild(sprite);
      sprite.visible = false;
      this.spritePool.push(sprite);
      this.activeSprites.delete(id);
      this.releasePortMarker(id);
      this.releaseIndicator(id);
    }
  }

  /** Tagged machines on screen this frame, for the map labels. */
  getLabels(): readonly MachineLabel[] {
    return this.labels;
  }

  private acquireSprite(): Sprite {
    const sprite = this.spritePool.pop() ?? new Sprite(Texture.WHITE);
    sprite.visible = true;
    return sprite;
  }

  private acquireIndicator(): Graphics {
    const indicator = this.indicatorPool.pop() ?? new Graphics();
    indicator.visible = true;
    return indicator;
  }

  private acquirePortMarker(): Graphics {
    const marker = this.portMarkerPool.pop() ?? new Graphics();
    marker.visible = true;
    return marker;
  }

  private releaseIndicator(id: number): void {
    const indicator = this.activeIndicators.get(id);
    if (!indicator) return;
    this.indicatorContainer.removeChild(indicator);
    indicator.clear();
    indicator.visible = false;
    this.indicatorPool.push(indicator);
    this.activeIndicators.delete(id);
    this.indicatorLightCache.delete(id);
  }

  private releasePortMarker(id: number): void {
    const marker = this.activePortMarkers.get(id);
    if (!marker) return;
    this.portMarkerContainer.removeChild(marker);
    marker.clear();
    marker.visible = false;
    this.portMarkerPool.push(marker);
    this.activePortMarkers.delete(id);
    this.portMarkerKeys.delete(id);
  }

  destroy(): void {
    this.buildingContainer.destroy({ children: true });
    this.portMarkerContainer.destroy({ children: true });
    this.indicatorContainer.destroy({ children: true });
    this.spritePool.length = 0;
    this.portMarkerPool.length = 0;
    this.indicatorPool.length = 0;
    this.activeSprites.clear();
    this.activePortMarkers.clear();
    this.portMarkerKeys.clear();
    this.activeIndicators.clear();
    this.indicatorLightCache.clear();
    this.labels.length = 0;
  }
}
