import { describe, expect, it } from 'vitest';
import { clampUiScale } from '@/game/persistence/settingsStorage';
import {
  MIN_EFFECTIVE_SCALE,
  MIN_TEXT_PX,
  computeEffectiveUiScale,
  scaledTextPx,
} from '@/game/ui/uiScale';

const base = {
  chosen: 1,
  currentScale: 1,
  requiredWidth: 1000,
  requiredHeight: 600,
  viewportWidth: 1920,
  viewportHeight: 1080,
};

describe('clampUiScale', () => {
  it('maps non-numbers and NaN to 1', () => {
    expect(clampUiScale(Number.NaN)).toBe(1);
    expect(clampUiScale('x' as unknown as number)).toBe(1);
    expect(clampUiScale(Infinity)).toBe(1);
  });

  it('clamps to [0.8, 1.3] and rounds to 0.1', () => {
    expect(clampUiScale(7)).toBe(1.3);
    expect(clampUiScale(0)).toBe(0.8);
    expect(clampUiScale(1.04)).toBe(1);
    expect(clampUiScale(1.26)).toBe(1.3);
  });
});

describe('computeEffectiveUiScale', () => {
  it('reduces a 130 % choice on a 1366x768 window (width-bound)', () => {
    expect(
      computeEffectiveUiScale({
        ...base,
        chosen: 1.3,
        currentScale: 1.3,
        requiredWidth: 2000,
        requiredHeight: 900,
        viewportWidth: 1366,
        viewportHeight: 768,
      }),
    ).toBe(0.88);
  });

  it('is height-bound when height is the tighter axis', () => {
    expect(
      computeEffectiveUiScale({ ...base, requiredHeight: 900, viewportHeight: 768 }),
    ).toBe(0.85);
  });

  it('is capped at the chosen scale on a large window', () => {
    expect(
      computeEffectiveUiScale({ ...base, requiredWidth: 1500, viewportWidth: 1920 }),
    ).toBe(1);
  });

  it('floors at 0.78 on a tiny viewport so text stays >= 14 px', () => {
    expect(
      computeEffectiveUiScale({
        ...base,
        requiredWidth: 2000,
        viewportWidth: 800,
        viewportHeight: 600,
      }),
    ).toBe(MIN_EFFECTIVE_SCALE);
    expect(MIN_EFFECTIVE_SCALE).toBe(0.78);
  });

  it('never exceeds chosen even when chosen is below the floor', () => {
    expect(
      computeEffectiveUiScale({ ...base, chosen: 0.7, requiredWidth: 5000 }),
    ).toBe(0.7);
  });

  it('is stable: re-measuring at the reduced scale gives the same result', () => {
    const first = computeEffectiveUiScale({
      ...base,
      chosen: 1.3,
      currentScale: 1.3,
      requiredWidth: 2000,
      viewportWidth: 1366,
    });
    // Requirements in units of scale are constant: 2000/1.3 per unit.
    const requiredAtFirst = (2000 / 1.3) * first;
    expect(
      computeEffectiveUiScale({
        ...base,
        chosen: 1.3,
        currentScale: first,
        requiredWidth: requiredAtFirst,
        viewportWidth: 1366,
      }),
    ).toBe(first);
  });

  it('returns chosen for zero or negative sizes', () => {
    expect(computeEffectiveUiScale({ ...base, requiredWidth: 0 })).toBe(1);
    expect(computeEffectiveUiScale({ ...base, viewportHeight: -5 })).toBe(1);
    expect(computeEffectiveUiScale({ ...base, currentScale: 0 })).toBe(1);
  });
});

describe('scaledTextPx', () => {
  it('scales a type token and floors it at 14 px, like the CSS max(14px, …)', () => {
    expect(MIN_TEXT_PX).toBe(14);
    expect(scaledTextPx(15, 1.2)).toBeCloseTo(18);
    expect(scaledTextPx(15, 1)).toBe(15);
    expect(scaledTextPx(15, 0.8)).toBe(14);
    expect(scaledTextPx(18, 0.78)).toBeCloseTo(14.04);
  });
});
