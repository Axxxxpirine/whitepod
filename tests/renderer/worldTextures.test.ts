import { Graphics, SystemRunner, Texture, type Renderer } from 'pixi.js';
import { describe, expect, it, vi } from 'vitest';
import { assembleWorldTextures, buildWorldTextures, type TextureBaker } from '@/game/renderer/world/worldTextures';
import { BUILDING_SPRITE_SPECS, RESOURCE_SPRITE_SPECS } from '@/game/ui/spritePaths';

const bitmaps = () => ({
  buildings: new Map(Array.from(BUILDING_SPRITE_SPECS.keys(), (typeId) => [typeId, new Texture()])),
  items: new Map(Array.from(RESOURCE_SPRITE_SPECS.keys(), (resource) => [resource, new Texture()])),
});

/** Every texture the set hands to sprites. */
function shown(textures: ReturnType<typeof assembleWorldTextures>): Texture[] {
  return [
    ...Object.values(textures.beltStraight).flat(),
    ...Object.values(textures.beltCorner).flat(),
    ...Object.values(textures.beltEnd),
    ...Object.values(textures.beltShadow),
    textures.plug,
    textures.cableShadow,
    textures.plugShadow,
    ...textures.buildingShadow.values(),
    ...textures.itemShadow.values(),
  ];
}

describe('world textures after a lost GPU context', () => {
  it('rebake draws every texture again, into the textures it made', () => {
    const created: Texture[] = [];
    const drawn: Texture[] = [];
    const baker: TextureBaker = {
      create: () => {
        const texture = new Texture();
        created.push(texture);
        return texture;
      },
      draw: (texture, draw) => {
        const graphics = new Graphics();
        draw(graphics);
        graphics.destroy();
        drawn.push(texture);
      },
    };
    const textures = assembleWorldTextures(baker, bitmaps());
    const before = shown(textures);
    expect(drawn).toEqual(created);

    drawn.length = 0;
    textures.rebake();

    expect(drawn).toEqual(created);
    expect(new Set(before).size).toBeGreaterThan(0);
    for (const texture of before) expect(created).toContain(texture);
    // Same objects in the set: the sprites showing them keep their textures.
    expect(shown(textures)).toEqual(before);
    textures.destroy();
  });

  it('the GPU set renders itself again on the renderer contextChange, until destroyed', () => {
    const render = vi.fn();
    const contextChange = new SystemRunner('contextChange');
    const renderer = { render, runners: { contextChange } } as unknown as Renderer;
    const textures = buildWorldTextures(renderer, bitmaps());
    const targets = render.mock.calls.map(([options]) => options.target as Texture);
    expect(targets.length).toBeGreaterThan(0);

    render.mockClear();
    contextChange.emit({});
    expect(render.mock.calls.map(([options]) => options.target)).toEqual(targets);

    textures.destroy();
    render.mockClear();
    contextChange.emit({});
    expect(render).not.toHaveBeenCalled();
  });
});
