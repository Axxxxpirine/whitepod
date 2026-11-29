import { create } from 'zustand';

export type DevConsoleEntry = { text: string; type: 'input' | 'output' | 'error' };

interface DevConsoleState {
  /** Lines shown by the console, oldest first. */
  readonly entries: readonly DevConsoleEntry[];
  /** Whether the console is unfolded in the dev panel. */
  readonly open: boolean;
  append(entries: readonly DevConsoleEntry[]): void;
  setOpen(open: boolean): void;
}

const initial = { entries: [], open: false };

/**
 * Dev console state, kept outside the dev popover: closing and reopening the
 * popover (which unmounts it) keeps the console as it was, history included.
 */
export const useDevConsoleStore = create<DevConsoleState>((set) => ({
  ...initial,
  append: (entries) => set((state) => ({ entries: [...state.entries, ...entries] })),
  setOpen: (open) => set({ open }),
}));

/** Test seam: an empty, folded console. */
export function resetDevConsoleForTests(): void {
  useDevConsoleStore.setState(initial);
}
