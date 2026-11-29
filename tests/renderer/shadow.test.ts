import { describe, expect, it } from 'vitest';
import { Container } from 'pixi.js';
import { applyWorldShadow, shadowRampLayers } from '@/game/renderer/world/shadow';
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
});
