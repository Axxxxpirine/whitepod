import { useId, useLayoutEffect, useRef } from 'react';
import { DESIGN_TOKENS } from '@/design/tokens';
import { Button } from './Button';
import { Panel } from './Panel';
import { Title } from './Title';
import { resolveDialog, useDialogStore } from './dialogStore';
import { trapTabFocus, useSwallowGameKeys } from './useSwallowGameKeys';

/** Renders the dialog currently requested through `requestDialog`. Mount once. */
export function DialogHost() {
  const current = useDialogStore((s) => s.current);
  const open = current !== null;
  const titleId = useId();
  const bodyId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const initialRef = useRef<HTMLButtonElement>(null);

  // Modal: no game shortcut under it; Escape cancels, Tab stays inside.
  useSwallowGameKeys(open, {
    layer: DESIGN_TOKENS.layer.dialog,
    onKey: (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        resolveDialog(false);
      } else {
        trapTabFocus(e, panelRef.current);
      }
    },
  });

  // Focus goes back where it was once the last queued dialog has closed.
  useLayoutEffect(() => {
    if (!open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return () => {
      if (previous?.isConnected) previous.focus();
    };
  }, [open]);
  // Each dialog starts on its safe answer: Cancel when confirming destroys something.
  useLayoutEffect(() => {
    initialRef.current?.focus();
  }, [current]);

  if (!current) return null;
  const danger = current.tone === 'danger';
  const focusCancel = danger && current.cancelLabel !== undefined;
  return (
    <div
      data-testid="dialog-backdrop"
      className="fixed inset-0 z-dialog grid place-items-center bg-black/60 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) resolveDialog(false);
      }}
    >
      <Panel
        ref={panelRef}
        variant="floating"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        className="flex w-full max-w-md flex-col gap-4 p-6"
      >
        <Title id={titleId} className={danger ? 'text-red' : undefined}>
          {current.title}
        </Title>
        <p id={bodyId} className="whitespace-pre-line font-sans text-body text-ink-muted">
          {current.body}
        </p>
        <div className="flex justify-end gap-3">
          {current.cancelLabel && (
            <Button ref={focusCancel ? initialRef : undefined} variant="secondary" onClick={() => resolveDialog(false)}>
              {current.cancelLabel}
            </Button>
          )}
          <Button
            ref={focusCancel ? undefined : initialRef}
            variant={danger ? 'danger' : 'primary'}
            onClick={() => resolveDialog(true)}
          >
            {current.confirmLabel}
          </Button>
        </div>
      </Panel>
    </div>
  );
}
