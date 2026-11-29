/**
 * Bottom row height at 100 % UI size, margin included, in px: the inspector never
 * overlaps it (build bar top measured at 635 px on 768, i.e. 133, rounded up).
 */
export const INSPECTOR_BOTTOM_RESERVED_BASE_PX = 140;

/** The bottom strip to keep free, which grows with the UI size like the bar itself. */
export function inspectorBottomReserved(uiScale: number): number {
  return INSPECTOR_BOTTOM_RESERVED_BASE_PX * (Number.isFinite(uiScale) && uiScale > 0 ? uiScale : 1);
}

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
