import { describe, expect, it } from 'vitest';
import { composeHudSize } from '@/components/hud/measureHud';
import { DESIGN_TOKENS } from '@/design/tokens';
import { computeEffectiveUiScale } from '@/game/ui/uiScale';

describe('composeHudSize', () => {
  const base = {
    rowWidth: 1500,
    topLeftBottom: 300,
    topRightBottom: 420,
    leftColumnHeight: 200,
    rightColumnHeight: 260,
    centerHeight: 120,
    rowBottomPadding: 16,
  };

  it('takes the natural row width as is (it already includes the gutters)', () => {
    expect(composeHudSize(base).width).toBe(1500);
  });

  it('stacks each side top zone over its bottom column and keeps the tallest side', () => {
    // left: 300 + 200 = 500, right: 420 + 260 = 680, + padding
    expect(composeHudSize(base).height).toBe(680 + 16);
  });

  it('ignores a side without a top zone', () => {
    expect(composeHudSize({ ...base, topLeftBottom: 0, topRightBottom: 0 }).height).toBe(260 + 16);
  });

  it('never needs less than the build bar', () => {
    expect(
      composeHudSize({ ...base, topLeftBottom: 0, topRightBottom: 0, leftColumnHeight: 10, rightColumnHeight: 10 })
        .height,
    ).toBe(120 + 16);
  });
});

describe('1366 x 768 at the default size', () => {
  const REM = 16; // scale 1
  const HELP = DESIGN_TOKENS.panelWidth.help * REM;
  const BUILD_BAR = 778;
  const GAP = 0.75 * REM; // gap-3
  const GUTTER = REM; // px-4

  // Measured in the browser: status 357x307, goal 342x282, minimap 233x233, bottom row 130 high.
  const measurements = {
    // Symmetric 1fr side tracks: both take the wider side column (the help card).
    rowWidth: 2 * HELP + BUILD_BAR + 2 * GAP + 2 * GUTTER,
    topLeftBottom: 16 + 307,
    topRightBottom: 16 + 233 + 12 + 282,
    leftColumnHeight: 130,
    rightColumnHeight: 60,
    centerHeight: 130,
    rowBottomPadding: 16,
  };

  it('has a help card of 248 px', () => {
    expect(HELP).toBe(248);
  });

  it('needs at most 1366 px of width', () => {
    expect(composeHudSize(measurements).width).toBe(1330);
  });

  it('keeps the scale at 1', () => {
    const { width, height } = composeHudSize(measurements);
    expect(
      computeEffectiveUiScale({
        chosen: 1,
        currentScale: 1,
        requiredWidth: width,
        requiredHeight: height,
        viewportWidth: 1366,
        viewportHeight: 768,
      }),
    ).toBe(1);
  });
});
