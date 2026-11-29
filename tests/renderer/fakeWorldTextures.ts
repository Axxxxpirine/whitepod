import { Graphics, Texture } from 'pixi.js';
import { assembleWorldTextures, type WorldTextures } from '@/game/renderer/world/worldTextures';
import { BUILDING_SPRITE_SPECS, RESOURCE_SPRITE_SPECS } from '@/game/ui/spritePaths';

/**
 * The real world textures need a GPU renderer. Here every piece is still drawn
 * (so the drawing code runs), then stands for a distinct empty texture; every
 * building and item has a bitmap of its own, so each gets its own silhouette.
 */
export function fakeWorldTextures(): WorldTextures {
  return assembleWorldTextures(
    {
      create: () => new Texture(),
      draw: (_texture, draw) => {
        const graphics = new Graphics();
        draw(graphics);
        graphics.destroy();
      },
    },
    {
      buildings: new Map(Array.from(BUILDING_SPRITE_SPECS.keys(), (typeId) => [typeId, new Texture()])),
      items: new Map(Array.from(RESOURCE_SPRITE_SPECS.keys(), (resource) => [resource, new Texture()])),
    },
  );
}
