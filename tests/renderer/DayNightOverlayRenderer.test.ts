import { describe, expect, it, vi } from 'vitest';
import { Container, Graphics, type Application } from 'pixi.js';
import { GameEngine } from '@/game/engine/GameEngine';
import { PIXI } from '@/design/tokens';
import {
  DayNightOverlayRenderer,
  getDaylightBoostAlpha,
  getDaylightFactor,
  getNightOverlayAlpha,
} from '@/game/renderer/DayNightOverlayRenderer';

describe('DayNightOverlayRenderer helpers', () => {
  it('computes expected daylight factors over the cycle', () => {
    expect(getDaylightFactor(0)).toBe(0);
    expect(getDaylightFactor(0.25)).toBeCloseTo(0, 6);
    expect(getDaylightFactor(0.5)).toBeCloseTo(1, 6);
    expect(getDaylightFactor(0.75)).toBeCloseTo(0, 6);
  });

  it('makes night darker than day', () => {
    const night = getNightOverlayAlpha(0);
    const noon = getNightOverlayAlpha(0.5);
    expect(night).toBeGreaterThan(noon);
    expect(night).toBeLessThanOrEqual(1);
    expect(noon).toBeGreaterThanOrEqual(0);
  });

  it('applies a daylight boost at noon and none at night', () => {
    expect(getDaylightBoostAlpha(0)).toBeCloseTo(0, 6);
    expect(getDaylightBoostAlpha(0.5)).toBeGreaterThan(0.05);
  });
});

describe('DayNightOverlayRenderer palette', () => {
  it('tints the night with the screen colour', () => {
    const engine = new GameEngine(800, 600);
    engine.simulationTime = 0;
    const fills: number[] = [];
    vi.spyOn(Graphics.prototype, 'fill').mockImplementation(function (this: Graphics, style) {
      fills.push((style as unknown as { color: number }).color);
      return this;
    });
    const app = { stage: new Container(), screen: { width: 800, height: 600 } } as unknown as Application;
    const renderer = new DayNightOverlayRenderer(app, engine);
    renderer.render();
    expect(fills).toEqual([PIXI.screen]);
    renderer.destroy();
    vi.restoreAllMocks();
  });
});
