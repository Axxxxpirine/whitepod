import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..', '..');
const COMPONENTS = join(ROOT, 'src', 'components');

/** Primitives and the catalogue are where raw design values legitimately live. */
const EXCLUDED = ['src/components/ui/', 'src/components/catalog/'];

const FORBIDDEN: RegExp[] = [
  /#[0-9A-Fa-f]{3,8}\b/,
  /text-\[\d+px\]/,
  /(bg|text|border)-\[#/,
  /\b(?:bg|text|border)-(?:white|black|gray|slate|zinc|neutral)-?\d*/,
];

/**
 * Files that still use raw colours or pixel sizes. Each restyling task removes
 * its files from this list; the final task asserts it is empty.
 */
export const LEGACY_ALLOWLIST: string[] = [
  'src/components/BuildingStatsPanel.tsx',
  'src/components/GameHUD.tsx',
  'src/components/StartScreen.tsx',
  'src/components/hud/BuildingPicker.tsx',
  'src/components/hud/CostList.tsx',
  'src/components/hud/NextGoalPanel.tsx',
  'src/components/hud/ToolModeIndicator.tsx',
  'src/components/hud/bot/BotControlsPanel.tsx',
];

function listTsx(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return listTsx(full);
    return full.endsWith('.tsx') ? [full] : [];
  });
}

function scannedFiles(): string[] {
  return listTsx(COMPONENTS)
    .map((f) => relative(ROOT, f).split(sep).join('/'))
    .filter((f) => !EXCLUDED.some((prefix) => f.startsWith(prefix)))
    .sort();
}

function offending(file: string): string[] {
  const text = readFileSync(join(ROOT, file), 'utf8');
  return FORBIDDEN.filter((re) => re.test(text)).map(String);
}

describe('style guard', () => {
  const files = scannedFiles();

  it('scans the HUD components', () => {
    expect(files.length).toBeGreaterThan(5);
  });

  it('no file outside the allowlist uses raw colours or pixel font sizes', () => {
    const bad = files
      .filter((f) => !LEGACY_ALLOWLIST.includes(f))
      .map((f) => ({ f, rules: offending(f) }))
      .filter((x) => x.rules.length > 0);
    expect(bad).toEqual([]);
  });

  it('every allowlisted file exists and still fails (remove it once fixed)', () => {
    const stale = LEGACY_ALLOWLIST.filter((f) => !files.includes(f) || offending(f).length === 0);
    expect(stale).toEqual([]);
  });
});
