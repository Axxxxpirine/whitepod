import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..', '..');
const COMPONENTS = join(ROOT, 'src', 'components');

/** Primitives and the catalogue are where raw design values legitimately live. */
const EXCLUDED = ['src/components/ui/', 'src/components/catalog/'];

const LEGACY_COLOR_NAME = '(?:surface-2|surface|accent-warm|accent|ok|error|grid-line|border|bg)';
const LEGACY_CLASS_TOKEN = new RegExp(
  `^(?:(?:bg|border|text|ring|fill|stroke|from|to|via|shadow|outline|divide|decoration|caret|accent)-${LEGACY_COLOR_NAME}(?:/\\d+)?|label|panel-title|data-xl)$`,
);
/** Tailwind's built-in sizes are not floored at 14 px: use the `text-<name>` type tokens. */
const BUILTIN_TEXT_SIZE_TOKEN = /^text-(?:xs|sm|base|lg|xl|\d+xl)$/;
/** Stacking goes through the layer utilities (`z-hud`, `z-screen`, `z-dialog`), never a raw number. */
const RAW_Z_INDEX_TOKEN = /^z-(?:\d+|\[[^\]]*\])$/;
/** Raw colours inside Tailwind arbitrary values (`shadow-[...rgba(...)...]`): move them to a token. */
const RAW_COLOR_IN_ARBITRARY = /\[[^\]]*(?:rgba?\(|hsla?\(|#[0-9A-Fa-f]{3,8}\b)[^\]]*\]/;

/** Index of the bracket closing the one opened at `open`, ignoring nothing but nesting (good enough for class expressions). */
function closing(text: string, open: number): number {
  const pairs: Record<string, string> = { '(': ')', '{': '}' };
  const o = text[open];
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === o) depth++;
    else if (text[i] === pairs[o] && --depth === 0) return i;
  }
  return text.length;
}

/** Every quoted string inside a `className=...`, `cn(...)` or `clsx(...)` expression. */
export function classStrings(text: string): string[] {
  const out: string[] = [];
  const starts = /(?:className=|(?<![\w.])(?:cn|clsx)\()/g;
  for (let m = starts.exec(text); m; m = starts.exec(text)) {
    const at = m.index + m[0].length;
    const end = m[0].endsWith('(')
      ? closing(text, at - 1)
      : text[at] === '{'
        ? closing(text, at)
        : text.indexOf(text[at], at + 1) + 1;
    for (const lit of text.slice(at, end).matchAll(/"([^"]*)"|'([^']*)'|`([^`]*)`/g)) {
      out.push(lit[1] ?? lit[2] ?? lit[3] ?? '');
    }
  }
  return out;
}

const variantless = (token: string) => token.slice(token.lastIndexOf(':') + 1).replace(/^[!-]/, '');
const tokensOf = (strings: string[]) => strings.flatMap((str) => str.split(/\s+/)).filter(Boolean).map(variantless);

export const hasLegacyClass = (text: string) => tokensOf(classStrings(text)).some((t) => LEGACY_CLASS_TOKEN.test(t));
export const hasBuiltinTextSize = (text: string) => tokensOf(classStrings(text)).some((t) => BUILTIN_TEXT_SIZE_TOKEN.test(t));
export const hasRawZIndex = (text: string) => tokensOf(classStrings(text)).some((t) => RAW_Z_INDEX_TOKEN.test(t));
export const hasRawColorInArbitrary = (text: string) => classStrings(text).some((str) => RAW_COLOR_IN_ARBITRARY.test(str));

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

/** Legacy classes, built-in text sizes and raw arbitrary colours are banned in every component file, primitives and catalogue included. */
function allComponentFiles(): string[] {
  return listTsx(COMPONENTS)
    .map((f) => relative(ROOT, f).split(sep).join('/'))
    .sort();
}

const source = (file: string) => readFileSync(join(ROOT, file), 'utf8');

/** A `<Title>` whose classes keep it on one line: a long building name then runs out of its panel. */
export function hasUnwrappableTitle(text: string): boolean {
  return /<Title\b[^>]*className="[^"]*\b(?:whitespace-nowrap|text-nowrap|truncate)\b/.test(text);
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
    expect(allComponentFiles().filter((f) => hasLegacyClass(source(f)))).toEqual([]);
  });

  it("no component uses Tailwind's built-in text sizes (not floored at 14 px)", () => {
    expect(allComponentFiles().filter((f) => hasBuiltinTextSize(source(f)))).toEqual([]);
  });

  it('no component or primitive puts a raw colour inside an arbitrary-value class', () => {
    expect(allComponentFiles().filter((f) => hasRawColorInArbitrary(source(f)))).toEqual([]);
  });

  it('no component or primitive sets a raw z-index (layer utilities only)', () => {
    expect(allComponentFiles().filter((f) => hasRawZIndex(source(f)))).toEqual([]);
  });

  it('no panel title is forced onto one line (long names must wrap inside the panel)', () => {
    expect(allComponentFiles().filter((f) => hasUnwrappableTitle(source(f)))).toEqual([]);
  });

  it('the legacy allowlist is empty (every file is migrated)', () => {
    expect(LEGACY_ALLOWLIST).toEqual([]);
  });

  it('every allowlisted file exists and still fails (remove it once fixed)', () => {
    const stale = LEGACY_ALLOWLIST.filter((f) => !files.includes(f) || offending(f).length === 0);
    expect(stale).toEqual([]);
  });
});

describe('guard matchers', () => {
  const cls = (v: string) => `<p className="${v}" />`;

  it('flags legacy classes under any utility prefix and variant', () => {
    for (const v of ['bg-surface', 'bg-surface-2/50', 'shadow-accent', 'outline-ok', 'divide-border', 'decoration-error', 'caret-accent-warm', 'accent-ok', 'border-grid-line', 'hover:text-bg', 'backdrop:bg-bg/75', 'panel-title', 'data-xl', 'a label b']) {
      expect(hasLegacyClass(cls(v)), v).toBe(true);
    }
    expect(hasLegacyClass(`cn('x', 'label')`)).toBe(true);
    expect(hasLegacyClass("clsx(a && 'p-4', b ? 'text-ok' : '')")).toBe(true);
    expect(hasLegacyClass(`className={cond ? 'a' : "bg-surface"}`)).toBe(true);
  });

  it('accepts the current tokens and non-class uses of the word label', () => {
    for (const v of ['bg-console', 'text-data-xl', 'border-line', 'text-amber', 'text-small', 'shadow-raised', 'accent-phosphor']) {
      expect(hasLegacyClass(cls(v)), v).toBe(false);
    }
    expect(hasLegacyClass('const label = x; <span aria-label="label">{label}</span>')).toBe(false);
  });

  it('flags built-in text sizes but not the type tokens', () => {
    for (const v of ['text-sm', 'md:text-xs', 'text-2xl', 'text-base']) expect(hasBuiltinTextSize(cls(v)), v).toBe(true);
    for (const v of ['text-small', 'text-body', 'text-data-xl', 'text-ink', 'text-tip-title']) expect(hasBuiltinTextSize(cls(v)), v).toBe(false);
  });

  it('flags raw z-index classes but not the layer utilities', () => {
    for (const v of ['z-50', 'z-10', 'md:z-0', '-z-10', 'z-[60]', 'hover:z-[var(--x)]']) expect(hasRawZIndex(cls(v)), v).toBe(true);
    for (const v of ['z-hud', 'z-screen', 'z-dialog', 'size-10', 'gap-z']) expect(hasRawZIndex(cls(v)), v).toBe(false);
  });

  it('flags titles kept on one line but not wrapping ones', () => {
    expect(hasUnwrappableTitle('<Title className="whitespace-nowrap">{t}</Title>')).toBe(true);
    expect(hasUnwrappableTitle('<Title size="tipTitle" className="truncate">{t}</Title>')).toBe(true);
    expect(hasUnwrappableTitle('<Title className="text-balance hyphens-auto">{t}</Title>')).toBe(false);
  });

  it('flags raw colours only inside class strings', () => {
    expect(hasRawColorInArbitrary(cls('shadow-[0_0_6px_rgba(0,0,0,0.5)]'))).toBe(true);
    expect(hasRawColorInArbitrary(cls('bg-[#fff]'))).toBe(true);
    expect(hasRawColorInArbitrary(cls('shadow-[inset_0_0_0_2px_var(--color-phosphor)]'))).toBe(false);
    expect(hasRawColorInArbitrary("const a = [1, 'x']; // [see #abc] rgba(0,0,0,1)")).toBe(false);
  });
});
