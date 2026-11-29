import { describe, expect, it } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { DialogHost } from '@/components/ui/Dialog';
import { requestDialog, resolveDialog, useDialogStore } from '@/components/ui/dialogStore';

const req = (title: string) => ({ title, body: 'corps', confirmLabel: 'OK', cancelLabel: 'Annuler' });

describe('dialogStore', () => {
  it('resolves true on confirm and false on Escape', async () => {
    render(createElement(DialogHost));
    let a!: Promise<unknown>;
    act(() => { a = requestDialog(req('A')); });
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    await expect(a).resolves.toBe(true);

    let b!: Promise<unknown>;
    act(() => { b = requestDialog(req('B')); });
    await screen.findByRole('alertdialog');
    fireEvent.keyDown(window, { key: 'Escape' });
    await expect(b).resolves.toBe(false);
    expect(useDialogStore.getState().current).toBeNull();
  });

  it('resolves false on backdrop click', async () => {
    render(createElement(DialogHost));
    let a!: Promise<unknown>;
    act(() => { a = requestDialog(req('A')); });
    fireEvent.click(await screen.findByTestId('dialog-backdrop'));
    await expect(a).resolves.toBe(false);
  });

  it('queues a second request until the first closes, in order', async () => {
    const order: string[] = [];
    let a!: Promise<unknown>;
    act(() => { a = requestDialog(req('A')).then((v) => order.push(`A:${v}`)); });
    let b!: Promise<unknown>;
    act(() => { b = requestDialog(req('B')).then((v) => order.push(`B:${v}`)); });
    expect(useDialogStore.getState().current?.title).toBe('A');
    await act(async () => resolveDialog(true));
    await a;
    expect(useDialogStore.getState().current?.title).toBe('B');
    expect(order).toEqual(['A:true']);
    await act(async () => resolveDialog(false));
    await b;
    expect(order).toEqual(['A:true', 'B:false']);
    expect(useDialogStore.getState().current).toBeNull();
  });

  it('renders an alert (no cancel button) when cancelLabel is absent', async () => {
    render(createElement(DialogHost));
    let a!: Promise<unknown>;
    act(() => { a = requestDialog({ title: 'Info', body: 'x', confirmLabel: 'Compris' }); });
    await screen.findByRole('alertdialog');
    expect(screen.queryByRole('button', { name: 'Annuler' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Compris' }));
    await a;
  });
});
