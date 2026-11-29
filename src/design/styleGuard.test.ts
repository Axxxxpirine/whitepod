import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..', '..');
const COMPONENTS = join(ROOT, 'src', 'components');

/** Primitives and the catalogue are where raw design values legitimately live. */
const EXCLUDED = ['src/components/ui/', 'src/components/catalog/'];

/** Legacy token class names and utilities, removed in the overhaul cleanup. */
const LEGACY_CLASSES: RegExp[] = [
  /\b(?:bg|border|text|ring|fill|stroke|from|to|via)-(?:surface-2|surface|accent-warm|accent|ok|error)\b/,
  /(?<![\w-])(?:border-border|text-bg|bg-bg)\b/,
  /\bbg-bg\//,
  /\bpanel-title\b/,
  /(?<![\w-])data-xl\b/,
  /(?:class(?:Name)?=|cn\()\s*\{?\s*["'`][^"'`]*(?<![\w-])label(?![\w:-])/,
];

/** Raw colours inside Tailwind arbitrary values (`shadow-[...rgba(...)...]`): move them to a token. */
const RAW_COLOR_IN_ARBITRARY: RegExp[] = [/\[[^\]]*(?:rgba?\(|hsla?\(|#[0-9A-Fa-f]{3,8}\b)[^\]]*\]/];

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
export const LEGACY_ALLOWLIST: string[] = [];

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

/** Legacy tokens and raw colours in arbitrary values are banned everywhere in components, primitives and catalogue included. */
function allComponentFiles(): string[] {
  return listTsx(COMPONENTS)
    .map((f) => relative(ROOT, f).split(sep).join('/'))
    .sort();
}

function offendingEverywhere(file: string): string[] {
  const text = readFileSync(join(ROOT, file), 'utf8');
  return [...LEGACY_CLASSES, ...RAW_COLOR_IN_ARBITRARY].filter((re) => re.test(text)).map(String);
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

  it('no component, primitive or catalogue file uses a legacy token class', () => {
    const bad = allComponentFiles()
      .map((f) => ({ f, rules: LEGACY_CLASSES.filter((re) => re.test(readFileSync(join(ROOT, f), 'utf8'))).map(String) }))
      .filter((x) => x.rules.length > 0);
    expect(bad).toEqual([]);
  });

  it('no component or primitive puts a raw colour inside an arbitrary-value class', () => {
    const bad = allComponentFiles()
      .map((f) => ({ f, rules: offendingEverywhere(f).filter((r) => RAW_COLOR_IN_ARBITRARY.map(String).includes(r)) }))
      .filter((x) => x.rules.length > 0);
    expect(bad).toEqual([]);
  });

  it('the legacy allowlist is empty (every file is migrated)', () => {
    expect(LEGACY_ALLOWLIST).toEqual([]);
  });

  it('every allowlisted file exists and still fails (remove it once fixed)', () => {
    const stale = LEGACY_ALLOWLIST.filter((f) => !files.includes(f) || offending(f).length === 0);
    expect(stale).toEqual([]);
  });
});
