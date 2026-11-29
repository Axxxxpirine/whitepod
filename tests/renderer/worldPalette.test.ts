/// <reference types="node" />
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..', '..');
const SCANNED = [join(ROOT, 'src', 'game', 'renderer'), join(ROOT, 'src', 'game', 'ui')];

/**
 * Legacy colour keys of the Architect's Drawing Board (DESIGN.md). `gridTile`
 * stays: it is the terrain base the grid paints (ledger ruling R3).
 */
const LEGACY_PIXI_KEY = /\bPIXI\.(accent|accentWarm|ok|error|border|surface|surface2|bg|gridLine)\b/g;
/** A raw 0xRRGGBB colour; white (no tint) and black (silhouettes) are neutral, not palette colours. */
const RAW_COLOUR = /\b0x(?!ffffff\b|000000\b)[0-9A-Fa-f]{6}\b/gi;

function listSources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return listSources(full);
    return /\.tsx?$/.test(full) && !/\.test\.tsx?$/.test(full) ? [full] : [];
  });
}

const files = SCANNED.flatMap(listSources).map((f) => relative(ROOT, f).split(sep).join('/'));

function matches(re: RegExp): string[] {
  return files.flatMap((file) =>
    [...readFileSync(join(ROOT, file), 'utf8').matchAll(re)].map((m) => `${file}: ${m[0]}`),
  );
}

describe('world palette', () => {
  it('scans the renderers and the game UI', () => {
    expect(files.length).toBeGreaterThan(20);
  });

  it('uses no legacy colour key in the world layer or the game UI', () => {
    expect(matches(LEGACY_PIXI_KEY)).toEqual([]);
  });

  it('takes every world colour from a token', () => {
    expect(matches(RAW_COLOUR)).toEqual([]);
  });
});
