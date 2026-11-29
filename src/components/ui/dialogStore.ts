import { create } from 'zustand';

export type DialogRequest = {
  title: string;
  body: string;
  confirmLabel: string;
  /** Absent = alert (a single confirm button). */
  cancelLabel?: string;
  tone?: 'default' | 'danger';
};

type Pending = { request: DialogRequest; resolve: (confirmed: boolean) => void };

type DialogState = {
  current: DialogRequest | null;
};

// Resolvers live outside the store state: they are not serialisable view state.
let active: Pending | null = null;
const queue: Pending[] = [];

export const useDialogStore = create<DialogState>(() => ({ current: null }));

function showNext() {
  active = queue.shift() ?? null;
  useDialogStore.setState({ current: active?.request ?? null });
}

/** Opens a dialog; requests made while one is open wait their turn, in order. */
export function requestDialog(request: DialogRequest): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    queue.push({ request, resolve });
    if (!active) showNext();
  });
}

/** Closes the current dialog with `confirmed`, then shows the next queued one. */
export function resolveDialog(confirmed: boolean): void {
  const done = active;
  if (!done) return;
  showNext();
  done.resolve(confirmed);
}
