/**
 * Height kept free at the bottom of the screen for the build bar row, in px.
 * The inspector never overlaps it (measured 133 px at 1366x768, rounded up).
 */
export const INSPECTOR_BOTTOM_RESERVED_PX = 140;

/** Gap between the building edge and the panel's arrow, in px. */
export const INSPECTOR_GAP_PX = 12;

export interface InspectorPlacementInput {
  /** Screen y of the building's bottom edge. */
  anchorY: number;
  /** Screen y of the building's top edge. */
  buildingTopY: number;
  panelHeight: number;
  viewportHeight: number;
  /** Bottom strip the panel must not enter. */
  bottomReserved: number;
  gap?: number;
}

export interface InspectorPlacement {
  top: number;
  /** `below`/`above`: arrow points at the building; `clamped`: pinned above the bottom strip, no arrow. */
  side: 'below' | 'above' | 'clamped';
}

/** Under the building when it fits above the bottom strip, else above it, else pinned just above the strip. */
export function placeInspector({
  anchorY,
  buildingTopY,
  panelHeight,
  viewportHeight,
  bottomReserved,
  gap = INSPECTOR_GAP_PX,
}: InspectorPlacementInput): InspectorPlacement {
  const limit = viewportHeight - bottomReserved;
  const below = anchorY + gap;
  if (below + panelHeight <= limit) return { top: below, side: 'below' };
  const above = buildingTopY - gap - panelHeight;
  if (above >= 0) return { top: above, side: 'above' };
  return { top: Math.max(0, limit - panelHeight), side: 'clamped' };
}
