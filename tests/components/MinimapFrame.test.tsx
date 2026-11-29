import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MinimapFrame } from '@/components/hud/MinimapFrame';
import { minimapInset, scaledMinimapLayout } from '@/game/renderer/minimapProjection';
import { useGameStore } from '@/store/useGameStore';

describe('MinimapFrame geometry', () => {
  beforeEach(() => {
    useGameStore.setState({ effectiveUiScale: 1 });
  });

  it.each([1, 1.25, 1.3])('encloses the renderer map exactly at scale %s', (scale) => {
    useGameStore.setState({ effectiveUiScale: scale });
    render(<MinimapFrame />);
    const { style } = screen.getByTestId('minimap-frame');

    const border = parseFloat(style.borderWidth);
    const map = scaledMinimapLayout(scale);

    // Inner box (inside the border ring) starts at the renderer's inset from the top and right edges.
    expect(parseFloat(style.top) + border).toBeCloseTo(minimapInset(scale));
    expect(parseFloat(style.right) + border).toBeCloseTo(minimapInset(scale));
    // Inner box is exactly the renderer's map.
    expect(parseFloat(style.width) - 2 * border).toBeCloseTo(map.width);
    expect(parseFloat(style.height) - 2 * border).toBeCloseTo(map.height);
  });
});
