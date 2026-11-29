import {
  getBuildingType,
  BATTERY_BASIC_BUILDING_TYPE_ID,
  CONVERTER_BUILDING_TYPE_ID,
  EXTRACTOR_BUILDING_TYPE_ID,
  EXTRACTOR_MK2_BUILDING_TYPE_ID,
  FUEL_CELL_BUILDING_TYPE_ID,
  HUB_BUILDING_TYPE_ID,
  MERGER_BASIC_BUILDING_TYPE_ID,
  SPLITTER_BASIC_BUILDING_TYPE_ID,
  SOLAR_PANEL_BUILDING_TYPE_ID,
  STORAGE_BUILDING_TYPE_ID,
  SYNTHESIZER_BUILDING_TYPE_ID,
  WATCHTOWER_BUILDING_TYPE_ID,
} from '../data/buildingCatalog';
import { ResourceType, type BuildingTypeId, type ResourceType as ResourceTypeValue } from '../types';

export type SpriteAssetKind = 'generated' | 'legacy' | 'procedural';
export type SpriteAnchor = 'center' | 'bottom-center';

export interface SpriteAssetSpec {
  readonly path: string;
  readonly footprint: { readonly w: number; readonly h: number };
  readonly displayHeightTiles: number;
  readonly anchor: SpriteAnchor;
  readonly kind: SpriteAssetKind;
  /** Where the status light sits, as fractions of the footprint. */
  readonly lightAnchor?: { readonly x: number; readonly y: number };
}

export const DEFAULT_LIGHT_ANCHOR = { x: 0.85, y: 0.15 } as const;

export function getLightAnchor(typeId: BuildingTypeId): { readonly x: number; readonly y: number } {
  return BUILDING_SPRITE_SPECS.get(typeId)?.lightAnchor ?? DEFAULT_LIGHT_ANCHOR;
}

function buildingSprite(typeId: BuildingTypeId, name = typeId): [BuildingTypeId, SpriteAssetSpec] {
  const type = getBuildingType(typeId);
  if (!type) throw new Error(`Unknown building sprite: ${typeId}`);
  return [typeId, {
    path: `sprites/rts/buildings/top-down/${name}.png`,
    footprint: type.footprint,
    displayHeightTiles: type.footprint.h,
    anchor: 'center',
    kind: 'generated',
  }];
}

export const BUILDING_SPRITE_SPECS: ReadonlyMap<BuildingTypeId, SpriteAssetSpec> = new Map([
  buildingSprite(EXTRACTOR_BUILDING_TYPE_ID, 'extractor'),
  buildingSprite(EXTRACTOR_MK2_BUILDING_TYPE_ID, 'extractor'),
  buildingSprite(CONVERTER_BUILDING_TYPE_ID, 'converter'),
  buildingSprite(STORAGE_BUILDING_TYPE_ID),
  buildingSprite(HUB_BUILDING_TYPE_ID),
  buildingSprite(SOLAR_PANEL_BUILDING_TYPE_ID),
  buildingSprite(BATTERY_BASIC_BUILDING_TYPE_ID),
  buildingSprite(FUEL_CELL_BUILDING_TYPE_ID),
  buildingSprite(MERGER_BASIC_BUILDING_TYPE_ID),
  buildingSprite(SPLITTER_BASIC_BUILDING_TYPE_ID),
  buildingSprite(WATCHTOWER_BUILDING_TYPE_ID),
  buildingSprite(SYNTHESIZER_BUILDING_TYPE_ID),
]);

export const BUILDING_SPRITE_PATHS: ReadonlyMap<BuildingTypeId, string> = new Map(
  Array.from(BUILDING_SPRITE_SPECS, ([typeId, spec]) => [typeId, spec.path]),
);

export const RESOURCE_SPRITE_SPECS: ReadonlyMap<ResourceTypeValue, SpriteAssetSpec> = new Map([
  [ResourceType.Regolith, resourceSpec('regolith')],
  [ResourceType.Hydrogen, resourceSpec('hydrogen')],
  [ResourceType.Oxygen, resourceSpec('oxygen')],
  [ResourceType.IronOxide, resourceSpec('iron_oxide')],
  [ResourceType.AluminumOxide, resourceSpec('aluminum_oxide')],
  [ResourceType.SiliconDioxide, resourceSpec('silicon_dioxide')],
  [ResourceType.NitrogenGas, resourceSpec('nitrogen_gas')],
  [ResourceType.Water, resourceSpec('water')],
  [ResourceType.Methane, resourceSpec('methane')],
  [ResourceType.CarbonDioxide, resourceSpec('carbon_dioxide')],
  [ResourceType.Ammonia, resourceSpec('ammonia')],
  [ResourceType.CeramicPlates, resourceSpec('ceramic_plates')],
  [ResourceType.Carbon, resourceSpec('carbon')],
]);

export const RESOURCE_SPRITE_PATHS: ReadonlyMap<ResourceTypeValue, string> = new Map(
  Array.from(RESOURCE_SPRITE_SPECS, ([type, spec]) => [type, spec.path]),
);

export function getBuildingSpriteSpec(typeId: BuildingTypeId): SpriteAssetSpec | null {
  return BUILDING_SPRITE_SPECS.get(typeId) ?? null;
}

export function hasBuildingSpriteStrategy(typeId: BuildingTypeId): boolean {
  return BUILDING_SPRITE_SPECS.has(typeId) || typeId.startsWith('placeholder_');
}

export function getResourceSpriteSpec(type: ResourceTypeValue): SpriteAssetSpec | null {
  return RESOURCE_SPRITE_SPECS.get(type) ?? null;
}

function resourceSpec(name: string): SpriteAssetSpec {
  return {
    path: `sprites/rts/resources/top-down/${name}.png`,
    footprint: { w: 1, h: 1 },
    displayHeightTiles: 1,
    anchor: 'center',
    kind: 'generated',
  };
}
