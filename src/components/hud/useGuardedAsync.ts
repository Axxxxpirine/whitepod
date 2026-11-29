import { useCallback, useRef } from 'react';

/**
 * Re-entry guard for async actions behind a confirmation dialog: while one run is
 * pending (dialog open), further calls are ignored, so a double click cannot queue a
 * second dialog. The guard is released when the run settles, even if it throws.
 * Resolves to the task's result, or undefined when the call was ignored.
 */
export function useGuardedAsync(): <T>(task: () => Promise<T>) => Promise<T | undefined> {
  const runningRef = useRef(false);
  return useCallback(async <T,>(task: () => Promise<T>) => {
    if (runningRef.current) return undefined;
    runningRef.current = true;
    try {
      return await task();
    } finally {
      runningRef.current = false;
    }
  }, []);
}
