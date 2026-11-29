import type { ResourceType } from '../types';
import { Assets, Texture } from 'pixi.js';
import { BUILDING_SPRITE_PATHS, RESOURCE_SPRITE_PATHS } from '../ui/spritePaths';

const resourceTextures = new Map<ResourceType, Texture>();

export async function loadResourceTextures(): Promise<void> {
  for (const [type, path] of RESOURCE_SPRITE_PATHS) {
    const texture = await Assets.load<Texture>(path);
    resourceTextures.set(type, texture);
  }
}

export function getResourceTexture(type: ResourceType): Texture | null {
  return resourceTextures.get(type) ?? null;
}

const buildingTextures = new Map<string, Texture>();

export async function loadBuildingTextures(): Promise<void> {
  for (const [typeId, path] of BUILDING_SPRITE_PATHS) {
    const texture = await Assets.load<Texture>(path);
    buildingTextures.set(typeId, texture);
  }
}

export function getBuildingTexture(typeId: string): Texture | null {
  return buildingTextures.get(typeId) ?? null;
}
