import { describe, expect, it } from 'vitest';
import { Container, Graphics, Texture } from 'pixi.js';
import { SHADOW_PAD, WORLD_SHADOW_COLOR, applyWorldShadow, shadowRampLayers, shadowStamps } from '@/game/renderer/world/shadow';
import { BELT_ITEM_SIZE, PLUG_SIZE, assembleWorldTextures, type TextureBaker } from '@/game/renderer/world/worldTextures';
import {
  EXTRACTOR_BUILDING_TYPE_ID,
  EXTRACTOR_MK2_BUILDING_TYPE_ID,
  STORAGE_BUILDING_TYPE_ID,
  getBuildingType,
} from '@/game/data/buildingCatalog';
import { TILE_SIZE } from '@/game/constants';
import { ResourceType } from '@/game/types';
import { PIXI_WORLD } from '@/design/tokens';

describe('world shadow', () => {
  it('shifts and fades the shadow layer by the shadow tokens', () => {
    const layer = new Container();
    applyWorldShadow(layer);
    expect(layer.x).toBe(PIXI_WORLD.shadow.dx);
    expect(layer.y).toBe(PIXI_WORLD.shadow.dy);
    expect(layer.alpha).toBe(PIXI_WORLD.shadow.alpha);
  });

  it('bakes a linear soft edge from nested silhouettes, widest first', () => {
    const blur = PIXI_WORLD.shadow.blur;
    const layers = shadowRampLayers(blur, 8);
    expect(layers).toHaveLength(8);
    // Painted in order, the layers reach k/8 opacity after k of them: a linear ramp.
    let composite = 0;
    layers.forEach((layer, index) => {
      composite += layer.alpha * (1 - composite);
      expect(composite).toBeCloseTo((index + 1) / 8);
      if (index > 0) expect(layer.spread).toBeLessThan(layers[index - 1]!.spread);
    });
    expect(layers[0]!.spread).toBeLessThanOrEqual(blur);
    expect(layers[layers.length - 1]!.spread).toBeGreaterThanOrEqual(-blur);
  });

  it('softens a bitmap with shifted copies of its silhouette added up: the same linear edge', () => {
    const blur = PIXI_WORLD.shadow.blur;
    const stamps = shadowStamps(blur, 6);
    expect(stamps).toHaveLength(36);
    expect(stamps.reduce((sum, s) => sum + s.alpha, 0)).toBeCloseTo(1);
    for (const { dx, dy } of stamps) {
      expect(Math.abs(dx)).toBeLessThan(blur);
      expect(Math.abs(dy)).toBeLessThan(blur);
    }
    expect(SHADOW_PAD).toBeGreaterThanOrEqual(blur);
    // Across a straight edge, the coverage at distance d inside it is the share of copies that reach d:
    // a ramp from clear at -blur to opaque at +blur, linear like `shadowRampLayers`.
    const coverage = (d: number) => stamps.filter((s) => s.dx < d).reduce((sum, s) => sum + s.alpha, 0);
    expect(coverage(-blur)).toBe(0);
    expect(coverage(0)).toBeCloseTo(0.5);
    expect(coverage(blur)).toBeCloseTo(1);
  });
});

interface Bake {
  readonly width: number;
  readonly height: number;
  readonly blendMode: string;
  readonly images: { image: Texture; style: number; alpha: number; dw: number; dh: number }[];
}

function recordBakes(): { bake: TextureBaker; bakes: Bake[] } {
  const bakes: Bake[] = [];
  const sizes = new Map<Texture, { width: number; height: number }>();
  const bake: TextureBaker = {
    create(width, height) {
      const texture = new Texture();
      sizes.set(texture, { width, height });
      return texture;
    },
    draw(texture, draw) {
      const graphics = new Graphics();
      draw(graphics);
      const images = graphics.context.instructions
        .filter((i) => i.action === 'texture')
        .map((i) => i.data as unknown as Bake['images'][number]);
      bakes.push({ ...sizes.get(texture)!, blendMode: graphics.blendMode, images });
      graphics.destroy();
    },
  };
  return { bake, bakes };
}

describe('sprite silhouettes', () => {
  it('bakes one padded soft silhouette per building and item bitmap, once per bitmap and size', () => {
    const extractorArt = new Texture();
    const storageArt = new Texture();
    const regolithArt = new Texture();
    const { bake, bakes } = recordBakes();
    const textures = assembleWorldTextures(bake, {
      buildings: new Map([
        [EXTRACTOR_BUILDING_TYPE_ID, extractorArt],
        // The Mk2 reuses the extractor's art: one silhouette for both.
        [EXTRACTOR_MK2_BUILDING_TYPE_ID, extractorArt],
        [STORAGE_BUILDING_TYPE_ID, storageArt],
      ]),
      items: new Map([[ResourceType.Regolith, regolithArt]]),
    });

    const silhouetteOf = (art: Texture) => bakes.filter((b) => b.images.some((i) => i.image === art));
    expect(silhouetteOf(extractorArt)).toHaveLength(1);
    expect(textures.buildingShadow.get(EXTRACTOR_MK2_BUILDING_TYPE_ID)).toBe(
      textures.buildingShadow.get(EXTRACTOR_BUILDING_TYPE_ID),
    );

    const storage = silhouetteOf(storageArt)[0]!;
    const storageSide = getBuildingType(STORAGE_BUILDING_TYPE_ID)!.footprint.w * TILE_SIZE;
    expect(storage.width).toBe(storageSide + 2 * SHADOW_PAD);
    expect(storage.height).toBe(storageSide + 2 * SHADOW_PAD);
    expect(storage.blendMode).toBe('add');
    expect(storage.images).toHaveLength(shadowStamps().length);
    for (const image of storage.images) {
      expect(image.style).toBe(WORLD_SHADOW_COLOR);
      expect(image.dw).toBe(storageSide);
      expect(image.dh).toBe(storageSide);
    }
    expect(storage.images.reduce((sum, i) => sum + i.alpha, 0)).toBeCloseTo(1);

    const item = silhouetteOf(regolithArt)[0]!;
    expect(item.width).toBe(BELT_ITEM_SIZE + 2 * SHADOW_PAD);
    expect(textures.itemShadow.get(ResourceType.Regolith)).toBeDefined();
    textures.destroy();
  });

  it('bakes the plug a padded soft shadow', () => {
    const { bake, bakes } = recordBakes();
    const textures = assembleWorldTextures(bake, { buildings: new Map(), items: new Map() });
    expect(textures.plugShadow).toBeDefined();
    expect(bakes.some((b) => b.width === PLUG_SIZE + 2 * SHADOW_PAD && b.height === PLUG_SIZE + 2 * SHADOW_PAD)).toBe(true);
    textures.destroy();
  });
});
