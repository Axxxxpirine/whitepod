import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useGuardedAsync } from '@/components/hud/useGuardedAsync';

describe('useGuardedAsync', () => {
  it('ignores a call while the previous one is pending, then releases the guard', async () => {
    const { result } = renderHook(() => useGuardedAsync());
    let release: () => void = () => {};
    let runs = 0;
    const slow = () =>
      new Promise<void>((resolve) => {
        runs += 1;
        release = resolve;
      });

    let first!: Promise<unknown>;
    await act(async () => {
      first = result.current(slow);
      await result.current(slow);
    });
    expect(runs).toBe(1);

    await act(async () => {
      release();
      await first;
    });
    await act(async () => {
      void result.current(slow);
    });
    expect(runs).toBe(2);
    await act(async () => release());
  });

  it('releases the guard when the task throws', async () => {
    const { result } = renderHook(() => useGuardedAsync());
    await act(async () => {
      await result.current(async () => {
        throw new Error('boom');
      }).catch(() => undefined);
    });
    let ran = false;
    await act(async () => {
      await result.current(async () => {
        ran = true;
      });
    });
    expect(ran).toBe(true);
  });

  it('returns the task result', async () => {
    const { result } = renderHook(() => useGuardedAsync());
    expect(await result.current(async () => 7)).toBe(7);
  });
});
