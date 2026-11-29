import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { DialogHost } from '@/components/ui/Dialog';
import { requestDialog, resolveDialog, useDialogStore } from '@/components/ui/dialogStore';
import { StartScreen } from '@/components/screens/StartScreen';
import { useGameStore } from '@/store/useGameStore';

const danger = { title: 'Effacer ?', body: 'corps', confirmLabel: 'Effacer', cancelLabel: 'Annuler', tone: 'danger' as const };
const plain = { title: 'Info', body: 'corps', confirmLabel: 'OK', cancelLabel: 'Annuler' };

function open(request: Parameters<typeof requestDialog>[0]) {
  let answer!: Promise<boolean>;
  act(() => {
    answer = requestDialog(request);
  });
  return answer;
}

afterEach(() => {
  act(() => {
    while (useDialogStore.getState().current) resolveDialog(false);
  });
  cleanup();
});

describe('DialogHost keyboard', () => {
  it('keeps game shortcuts from firing under the dialog (Delete does not delete)', () => {
    const gameShortcut = vi.fn();
    window.addEventListener('keydown', gameShortcut);
    document.addEventListener('keydown', gameShortcut);
    render(<DialogHost />);
    open(danger);

    for (const key of ['Delete', 'Backspace', '1', 'r', 'w']) fireEvent.keyDown(document.body, { key });
    expect(gameShortcut).not.toHaveBeenCalled();

    act(() => resolveDialog(false));
    fireEvent.keyDown(document.body, { key: 'Delete' });
    expect(gameShortcut).toHaveBeenCalledTimes(2);
    window.removeEventListener('keydown', gameShortcut);
    document.removeEventListener('keydown', gameShortcut);
  });

  it('starts on Cancel for a destructive dialog, on the confirm button otherwise', () => {
    render(<DialogHost />);
    open(danger);
    expect(screen.getByRole('button', { name: 'Annuler' })).toHaveFocus();
    act(() => resolveDialog(false));
    open(plain);
    expect(screen.getByRole('button', { name: 'OK' })).toHaveFocus();
  });

  it('keeps Tab and Shift+Tab inside the dialog', () => {
    render(
      <>
        <button type="button">Derrière</button>
        <DialogHost />
      </>,
    );
    open(danger);
    const cancel = screen.getByRole('button', { name: 'Annuler' });
    const confirm = screen.getByRole('button', { name: 'Effacer' });

    confirm.focus();
    expect(fireEvent.keyDown(confirm, { key: 'Tab' })).toBe(false);
    expect(cancel).toHaveFocus();
    expect(fireEvent.keyDown(cancel, { key: 'Tab', shiftKey: true })).toBe(false);
    expect(confirm).toHaveFocus();
    // Between the two, the browser moves the focus itself.
    cancel.focus();
    expect(fireEvent.keyDown(cancel, { key: 'Tab' })).toBe(true);
    // Focus that escaped (a click behind) comes back in.
    screen.getByRole('button', { name: 'Derrière' }).focus();
    fireEvent.keyDown(document.activeElement!, { key: 'Tab' });
    expect(cancel).toHaveFocus();
  });

  it('gives the focus back to what had it once the dialog closes', () => {
    render(
      <>
        <button type="button">Appliquer</button>
        <DialogHost />
      </>,
    );
    const trigger = screen.getByRole('button', { name: 'Appliquer' });
    trigger.focus();
    open(danger);
    expect(trigger).not.toHaveFocus();
    // A queued dialog follows: the focus moves on to it, not back.
    open(plain);
    act(() => resolveDialog(false));
    expect(screen.getByRole('button', { name: 'OK' })).toHaveFocus();
    act(() => resolveDialog(false));
    expect(trigger).toHaveFocus();
  });

  it('over the start screen, Escape closes only the dialog', async () => {
    useGameStore.setState({ startScreenOpen: true, sessionStarted: true, engine: null });
    render(
      <>
        <StartScreen />
        <DialogHost />
      </>,
    );
    const answer = open(danger);
    fireEvent.keyDown(document.body, { key: 'Escape' });
    await expect(answer).resolves.toBe(false);
    expect(useDialogStore.getState().current).toBeNull();
    expect(useGameStore.getState().startScreenOpen).toBe(true);

    // With the dialog gone, the start screen hears Escape again.
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(useGameStore.getState().startScreenOpen).toBe(false);
  });
});
