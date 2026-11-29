/**
 * Natural size of the HUD, for `useUiScale`. Everything here is measured on shrink-wrapped
 * content at the scale currently applied, never on the viewport-filling root, so the result
 * does not change when the window does (otherwise the scale could not recover on growth).
 */

export interface HudMeasurements {
  /** Bottom row laid out at `width: max-content`, gutters included (its scrollWidth). */
  readonly rowWidth: number;
  /** Lowest edge of the top-left zone (status panel); 0 when absent. */
  readonly topLeftBottom: number;
  /** Lowest edge of the top-right zone (minimap and goal card); 0 when absent. */
  readonly topRightBottom: number;
  readonly leftColumnHeight: number;
  readonly rightColumnHeight: number;
  readonly centerHeight: number;
  readonly rowBottomPadding: number;
}

/**
 * Required size: the row's natural width, and the height at which no side stacks its top
 * zone over its bottom column (the centre only has the build bar to fit).
 */
export function composeHudSize(m: HudMeasurements): { width: number; height: number } {
  const left = m.topLeftBottom + m.leftColumnHeight;
  const right = m.topRightBottom + m.rightColumnHeight;
  return {
    width: m.rowWidth,
    height: Math.max(left, right, m.centerHeight) + m.rowBottomPadding,
  };
}

function zoneBottom(root: HTMLElement, zone: string): number {
  let bottom = 0;
  root.querySelectorAll<HTMLElement>(`[data-hud-zone="${zone}"]`).forEach((el) => {
    bottom = Math.max(bottom, el.getBoundingClientRect().bottom);
  });
  return bottom;
}

function heightOf(root: HTMLElement, part: string): number {
  return root.querySelector<HTMLElement>(`[data-hud="${part}"]`)?.offsetHeight ?? 0;
}

/** Reads the HUD mounted under `root`; null when it has no bottom row yet. */
export function measureHud(root: HTMLElement | null): { width: number; height: number } | null {
  const row = root?.querySelector<HTMLElement>('[data-hud="row"]');
  if (!root || !row) return null;

  // The row is normally as wide as the viewport (symmetric side columns around the build bar).
  // Shrink-wrapped, its grid tracks take their content sizes: the natural width.
  const previousWidth = row.style.width;
  row.style.width = 'max-content';
  try {
    return composeHudSize({
      rowWidth: row.scrollWidth,
      topLeftBottom: zoneBottom(root, 'top-left'),
      topRightBottom: zoneBottom(root, 'top-right'),
      leftColumnHeight: heightOf(root, 'left'),
      rightColumnHeight: heightOf(root, 'right'),
      centerHeight: heightOf(root, 'center'),
      rowBottomPadding: Number.parseFloat(getComputedStyle(row).paddingBottom) || 0,
    });
  } finally {
    row.style.width = previousWidth;
  }
}
