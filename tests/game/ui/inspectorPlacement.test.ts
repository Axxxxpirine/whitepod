import { describe, expect, it } from 'vitest';
import { placeInspector } from '@/game/ui/inspectorPlacement';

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
});
