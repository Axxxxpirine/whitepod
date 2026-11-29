import { describe, expect, it } from 'vitest';
import { inspectorBottomReserved, placeInspector } from '@/game/ui/inspectorPlacement';

const base = { panelHeight: 300, viewportHeight: 768, bottomReserved: 140, gap: 12 };

describe('placeInspector', () => {
  it('hangs under the building when it fits above the bottom strip', () => {
    expect(placeInspector({ ...base, anchorY: 200, buildingTopY: 150 })).toEqual({ top: 212, side: 'below' });
  });

  it('flips above the building when below would enter the bottom strip', () => {
    expect(placeInspector({ ...base, anchorY: 520, buildingTopY: 460 })).toEqual({ top: 148, side: 'above' });
  });

  it('clamps just above the bottom strip when neither side fits', () => {
    expect(placeInspector({ ...base, anchorY: 340, buildingTopY: 290 })).toEqual({ top: 328, side: 'clamped' });
  });

  it('keeps the panel off the top edge when clamping a tall panel', () => {
    expect(placeInspector({ ...base, panelHeight: 700, anchorY: 300, buildingTopY: 250 })).toEqual({ top: 0, side: 'clamped' });
  });

  it('scales the bottom reserve with the UI size', () => {
    expect(inspectorBottomReserved(1)).toBe(140);
    expect(inspectorBottomReserved(1.3)).toBeCloseTo(182);
    expect(inspectorBottomReserved(Number.NaN)).toBe(140);
  });

  it('flips above at 130 % where 100 % still fits below', () => {
    const input = { anchorY: 300, buildingTopY: 250, panelHeight: 300, viewportHeight: 768 };
    // 312 + 300 = 612: fits under 768 - 140 = 628, not under 768 - 182 = 586.
    expect(placeInspector({ ...input, bottomReserved: inspectorBottomReserved(1) }).side).toBe('below');
    expect(placeInspector({ ...input, bottomReserved: inspectorBottomReserved(1.3) }).side).toBe('clamped');
    expect(placeInspector({ ...input, anchorY: 520, buildingTopY: 460, bottomReserved: inspectorBottomReserved(1.3) })).toEqual({ top: 148, side: 'above' });
  });
});
