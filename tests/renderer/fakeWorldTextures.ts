import { Graphics, Texture } from 'pixi.js';
import { assembleWorldTextures, type WorldTextures } from '@/game/renderer/world/worldTextures';

/**
 * The real world textures need a GPU renderer. Here every piece is still drawn
 * (so the drawing code runs), then stands for a distinct empty texture.
 */
export function fakeWorldTextures(): WorldTextures {
  return assembleWorldTextures((draw) => {
    const graphics = new Graphics();
    draw(graphics);
    graphics.destroy();
    return new Texture();
  });
}
