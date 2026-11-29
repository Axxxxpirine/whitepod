import { describe, expect, it } from 'vitest';
import { clampUiScale } from '@/game/persistence/settingsStorage';
import {
  MIN_EFFECTIVE_SCALE,
  MIN_TEXT_PX,
  computeEffectiveUiScale,
  scaledTextPx,
  settleEffectiveUiScale,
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

describe('settleEffectiveUiScale', () => {
  // The HUD is 1000 px tall per unit of scale, in a 1000 px tall window.
  const tight = (previous: number, required: number) =>
    settleEffectiveUiScale({
      ...base,
      chosen: 1.3,
      previous,
      currentScale: previous,
      requiredWidth: 500,
      requiredHeight: required,
      viewportHeight: 1000,
    });

  it('does not flip a hundredth up and down around the limit', () => {
    // 0.89 in force, 985 px tall: the plain fit says 0.9 (0.9035)…
    const input = { ...base, chosen: 1.3, currentScale: 0.89, requiredWidth: 500, requiredHeight: 985, viewportHeight: 1000 };
    expect(computeEffectiveUiScale(input)).toBe(0.9);
    // …where pixel rounding can make it 1001 px tall, back down to 0.89, and so on. Settled, it stays.
    expect(tight(0.89, 985)).toBe(0.89);
    expect(tight(0.9, 1001)).toBe(0.89);
    expect(tight(0.89, 985)).toBe(0.89);
  });

  it('goes up only when the HUD fits with the margin to spare', () => {
    // 0.89 in force, 970 px tall: at 0.9 it needs 981 px, 1.9 % under the window.
    expect(tight(0.89, 970)).toBe(0.9);
    // 980 px tall: 0.9 would fit (991 px), but with under 1 % to spare: no raise.
    expect(tight(0.89, 980)).toBe(0.89);
  });

  it('only lowers when the HUD overflows at the scale in force', () => {
    // fit floors to 0.89 (0.89999…), the HUD still fits at 0.9: keep 0.9.
    expect(tight(0.9, 1000.0001)).toBe(0.89);
    expect(tight(0.9, 1000)).toBe(0.9);
  });

  it('follows a lower chosen scale at once', () => {
    expect(
      settleEffectiveUiScale({ ...base, chosen: 0.9, previous: 1.3, currentScale: 1.3, requiredHeight: 100 }),
    ).toBe(0.9);
  });

  it('recovers the chosen scale when the window grows', () => {
    expect(tight(0.85, 400)).toBe(1.3);
  });
});
