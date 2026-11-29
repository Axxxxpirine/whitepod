import { describe, expect, it } from 'vitest';
import { composeHudSize } from '@/components/hud/measureHud';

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
