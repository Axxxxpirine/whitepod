import { Container, Graphics, Sprite, Texture, type Application } from 'pixi.js';
import { createWorldLayer } from './worldLayer';
import { TILE_SIZE } from '../constants';
import { EXTRACTOR_MK2_BUILDING_TYPE_ID, getBuildingType, isBeltTypeId } from '../data/buildingCatalog';
import type { GameEngine } from '../engine/GameEngine';
import type { Building } from '../types';
import { drawPortLights, getPortLights } from './buildingPortMarkers';
import { getBuildingTexture } from './TileSprite';
import { PIXI, PIXI_WORLD } from '@/design/tokens';
import { getLightAnchor } from '../ui/spritePaths';
import {
  MACHINE_LIGHT_COLOR,
  getMachineLightAlpha,
  readMachineStatus,
  type MachineLight,
} from '../ui/machineStatus';
import type { MachineLabel } from './world/WorldLabelRenderer';
import { applyWorldShadow } from './world/shadow';
import type { WorldTextures } from './world/worldTextures';

const BUILDING_INSET = 2;
const POWER_INDICATOR_RADIUS = 4;
/** A building whose bitmap did not load shows a plain block in this colour. */
const MISSING_ART_TINT = PIXI.inkFaint;
const NO_TINT = 0xffffff;
const DEFAULT_BUILDING_ALPHA = 0.95;

export interface BuildingRendererOptions {
  /** Supplies each building type's soft silhouette (`buildingShadow`). */
  readonly textures: WorldTextures;
}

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

/**
 * Buildings in view as pooled sprites, each over its soft shadow (a silhouette
 * baked once per type, see `WorldTextures.buildingShadow`, in a layer under
 * every building that the shared light shifts and fades), with port lights
 * and a status light on top.
 *
 * A building's shadow is acquired and released with its sprite: buildings out
 * of view cost nothing, and no shadow is ever drawn or filtered per frame.
 */
export class BuildingRenderer {
  /** Camera layer of the shadows, under the buildings. */
  private readonly shadowCamera: Container;
  /** The shadows themselves, shifted and faded by `applyWorldShadow`. */
  private readonly shadowLayer: Container;
  private readonly buildingContainer: Container;
  private readonly indicatorContainer: Container;
  private readonly portMarkerContainer: Container;
  private readonly spritePool: Sprite[] = [];
  private readonly shadowPool: Sprite[] = [];
  private readonly activeSprites: Map<number, Sprite> = new Map();
  private readonly activeShadows: Map<number, Sprite> = new Map();
  private readonly activeIndicators: Map<number, Graphics> = new Map();
  private readonly activePortMarkers: Map<number, Graphics> = new Map();
  /** The connections/buildings revision each port light was drawn on. */
  private readonly portMarkerKeys: Map<number, string> = new Map();
  private readonly indicatorPool: Graphics[] = [];
  private readonly portMarkerPool: Graphics[] = [];
  private readonly indicatorLightCache: Map<number, MachineLight> = new Map();
  private readonly labels: MachineLabel[] = [];
  private readonly engine: GameEngine;
  private readonly textures: WorldTextures;

  constructor(app: Application, engine: GameEngine, options: BuildingRendererOptions) {
    this.engine = engine;
    this.textures = options.textures;
    this.shadowCamera = createWorldLayer();
    this.shadowLayer = new Container();
    applyWorldShadow(this.shadowLayer);
    this.shadowCamera.addChild(this.shadowLayer);
    this.buildingContainer = createWorldLayer();
    this.buildingContainer.sortableChildren = true;
    this.indicatorContainer = createWorldLayer();
    this.portMarkerContainer = createWorldLayer();
    app.stage.addChild(this.shadowCamera);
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
    this.shadowCamera.position.copyFrom(this.buildingContainer.position);
    this.shadowCamera.scale.set(viewport.zoom);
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
      let shadow = this.activeShadows.get(building.id);
      if (!shadow) {
        shadow = this.acquireShadow();
        this.shadowLayer.addChild(shadow);
        this.activeShadows.set(building.id, shadow);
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
      const textureTint = building.typeId === EXTRACTOR_MK2_BUILDING_TYPE_ID ? PIXI_WORLD.materialLight : NO_TINT;
      sprite.tint = buildingTexture ? textureTint : MISSING_ART_TINT;
      sprite.alpha = DEFAULT_BUILDING_ALPHA;
      sprite.visible = true;

      // The silhouette is the sprite's own size plus its soft edge, centred on it and turned with it.
      const silhouette = buildingTexture ? this.textures.buildingShadow.get(building.typeId) : undefined;
      if (silhouette) {
        shadow.texture = silhouette;
        shadow.position.copyFrom(sprite.position);
        shadow.angle = sprite.angle;
        shadow.visible = true;
      } else {
        shadow.visible = false;
      }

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
      this.releaseShadow(id);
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

  private acquireShadow(): Sprite {
    const shadow = this.shadowPool.pop() ?? new Sprite(Texture.EMPTY);
    shadow.anchor.set(0.5);
    shadow.visible = true;
    return shadow;
  }

  private releaseShadow(id: number): void {
    const shadow = this.activeShadows.get(id);
    if (!shadow) return;
    this.shadowLayer.removeChild(shadow);
    shadow.visible = false;
    this.shadowPool.push(shadow);
    this.activeShadows.delete(id);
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
    this.shadowCamera.destroy({ children: true });
    this.buildingContainer.destroy({ children: true });
    this.portMarkerContainer.destroy({ children: true });
    this.indicatorContainer.destroy({ children: true });
    this.spritePool.length = 0;
    this.shadowPool.length = 0;
    this.portMarkerPool.length = 0;
    this.indicatorPool.length = 0;
    this.activeSprites.clear();
    this.activeShadows.clear();
    this.activePortMarkers.clear();
    this.portMarkerKeys.clear();
    this.activeIndicators.clear();
    this.indicatorLightCache.clear();
    this.labels.length = 0;
  }
}
