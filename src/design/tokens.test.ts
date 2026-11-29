/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { describe, it, expect } from 'vitest';
import { DESIGN_TOKENS, PIXI_WORLD } from './tokens';

const here = dirname(fileURLToPath(import.meta.url));
const cssSource = readFileSync(resolve(here, '../index.css'), 'utf8');

const cssVarFor = (key: string) =>
  key
    .replace(/([A-Z])/g, '-$1')
    .replace(/([a-z])(\d)/g, '$1-$2')
    .toLowerCase();

describe('design tokens sync', () => {
  it('every color token in tokens.ts matches its CSS variable in index.css', () => {
    for (const [key, token] of Object.entries(DESIGN_TOKENS.color)) {
      const varName = `--color-${cssVarFor(key)}`;
      const re = new RegExp(`${varName}\\s*:\\s*(#[0-9A-Fa-f]{6})\\b`);
      const match = cssSource.match(re);
      expect(match, `missing ${varName} in src/index.css`).not.toBeNull();
      expect(
        match![1].toUpperCase(),
        `${varName} in CSS (${match![1]}) does not match DESIGN_TOKENS.color.${key} (${token.css})`,
      ).toBe(token.css.toUpperCase());
    }
  });

  it('every color hex is a valid 6-digit hex', () => {
    for (const [key, token] of Object.entries(DESIGN_TOKENS.color)) {
      expect(token.css, `${key} must be #RRGGBB`).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(token.pixi).toBeGreaterThanOrEqual(0);
      expect(token.pixi).toBeLessThanOrEqual(0xffffff);
    }
  });
});

describe('type scale', () => {
  it('every type token is at least 14 px', () => {
    for (const [key, t] of Object.entries(DESIGN_TOKENS.type)) {
      expect(t.px, `${key} below the 14 px floor`).toBeGreaterThanOrEqual(14);
    }
  });

  it('every type token has a floored CSS variable', () => {
    for (const [key, t] of Object.entries(DESIGN_TOKENS.type)) {
      const varName = `--text-${cssVarFor(key)}`;
      const re = new RegExp(`${varName}\\s*:\\s*max\\(14px,\\s*([\\d.]+)rem\\)`);
      const match = cssSource.match(re);
      expect(match, `missing floored ${varName} in src/index.css`).not.toBeNull();
      expect(Number(match![1]) * 16, `${varName} does not match ${t.px}px`).toBe(t.px);
    }
  });
});

describe('panel widths', () => {
  it('every panel width in tokens.ts matches its --spacing-* variable', () => {
    for (const [key, rem] of Object.entries(DESIGN_TOKENS.panelWidth)) {
      const varName = `--spacing-${cssVarFor(key)}`;
      const match = cssSource.match(new RegExp(`${varName}\\s*:\\s*([\\d.]+)rem`));
      expect(match, `missing ${varName} in src/index.css`).not.toBeNull();
      expect(Number(match![1]), `${varName} does not match ${rem}rem`).toBe(rem);
    }
  });
});

describe('ui scale', () => {
  it('ui scale bounds', () => {
    expect(DESIGN_TOKENS.uiScale.min).toBe(0.8);
    expect(DESIGN_TOKENS.uiScale.max).toBe(1.3);
    expect(DESIGN_TOKENS.uiScale.default).toBe(1);
  });
});

describe('backdrop', () => {
  it('start screen backdrop tokens are declared verbatim in index.css and used by their utilities', () => {
    expect(cssSource).toContain(`--texture-regolith: ${DESIGN_TOKENS.backdrop.regolith};`);
    expect(cssSource).toContain(`--fog-vignette: ${DESIGN_TOKENS.backdrop.fog};`);
    expect(cssSource).toContain('background: var(--texture-regolith);');
    expect(cssSource).toContain('background: var(--fog-vignette);');
  });
});

describe('elevation', () => {
  it('every elevation token is declared verbatim in index.css', () => {
    const names: Record<string, string> = {
      panel: '--shadow-panel',
      raised: '--shadow-raised',
      well: '--shadow-well',
      glow: '--shadow-glow',
      slotActive: '--shadow-slot-active',
      toolMode: '--shadow-tool-mode',
      grain: '--grain-panel',
    };
    for (const [key, value] of Object.entries(DESIGN_TOKENS.elevation)) {
      expect(cssSource, `${names[key]} drifted from DESIGN_TOKENS.elevation.${key}`).toContain(
        `${names[key]}: ${value};`,
      );
    }
  });
});

describe('layers', () => {
  it('every layer is declared in index.css and the dialog is above the start screen', () => {
    for (const [key, value] of Object.entries(DESIGN_TOKENS.layer)) {
      expect(cssSource).toContain(`--z-${key}: ${value};`);
    }
    expect(DESIGN_TOKENS.layer.dialog).toBeGreaterThan(DESIGN_TOKENS.layer.screen);
    expect(DESIGN_TOKENS.layer.screen).toBeGreaterThan(DESIGN_TOKENS.layer.hud);
  });
  it('StartScreen uses the screen layer, below the dialog layer', () => {
    const src = readFileSync(resolve(here, '../components/screens/StartScreen.tsx'), 'utf8');
    expect(src).toMatch(/\bz-screen\b/);
    expect(DESIGN_TOKENS.layer.screen).toBeLessThan(DESIGN_TOKENS.layer.dialog);
  });
});

describe('world', () => {
  const luminance = (rgb: number) => 0.2126 * ((rgb >> 16) & 0xff) + 0.7152 * ((rgb >> 8) & 0xff) + 0.0722 * (rgb & 0xff);

  it('every world colour reaches Pixi', () => {
    for (const [key, value] of Object.entries(DESIGN_TOKENS.world)) {
      if (typeof value === 'object' && 'pixi' in value) {
        expect(PIXI_WORLD[key as keyof typeof PIXI_WORLD], key).toBe(value.pixi);
      }
    }
  });

  it('lights the cable edge a notch above the belt rails, over a dark sheath', () => {
    expect(luminance(PIXI_WORLD.cableHighlight)).toBeGreaterThan(luminance(PIXI_WORLD.beltRailHighlight));
    expect(luminance(PIXI_WORLD.cableSheath)).toBeLessThan(luminance(PIXI_WORLD.beltRail));
  });
});
