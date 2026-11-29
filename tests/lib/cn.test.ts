import { describe, expect, it } from 'vitest';
import { cn } from '@/lib/utils';

describe('cn with design tokens', () => {
  it('keeps a custom font size next to a text colour', () => {
    expect(cn('text-kicker', 'text-ink-muted')).toBe('text-kicker text-ink-muted');
    expect(cn('text-ink', 'text-data-xl')).toBe('text-ink text-data-xl');
  });
  it('lets a later font size win over an earlier one', () => {
    expect(cn('text-body', 'text-title')).toBe('text-title');
    expect(cn('text-tip-title', 'text-lg')).toBe('text-lg');
  });
  it('lets a later colour win over an earlier one', () => {
    expect(cn('text-ink', 'text-phosphor')).toBe('text-phosphor');
  });
  it('keeps custom shadows next to shadow colours and replaces each other', () => {
    expect(cn('shadow-panel', 'shadow-phosphor')).toBe('shadow-panel shadow-phosphor');
    expect(cn('shadow-panel', 'shadow-raised')).toBe('shadow-raised');
  });
  it('treats layers, grain, glow and light animations as their own groups', () => {
    expect(cn('z-hud', 'z-dialog')).toBe('z-dialog');
    expect(cn('z-hud', 'z-10')).toBe('z-10');
    expect(cn('bg-grain', 'bg-screen')).toBe('bg-grain bg-screen');
    expect(cn('text-glow', 'text-ink')).toBe('text-glow text-ink');
    expect(cn('animate-light-blink', 'animate-spin')).toBe('animate-spin');
  });

  it('treats panel width tokens as widths', () => {
    expect(cn('w-status-panel', 'w-goal')).toBe('w-goal');
    expect(cn('w-status-panel', 'p-4')).toBe('w-status-panel p-4');
  });
});
