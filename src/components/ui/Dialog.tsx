import { useEffect, useId } from 'react';
import { Button } from './Button';
import { Panel } from './Panel';
import { Title } from './Title';
import { resolveDialog, useDialogStore } from './dialogStore';

/** Renders the dialog currently requested through `requestDialog`. Mount once. */
export function DialogHost() {
  const current = useDialogStore((s) => s.current);
  const titleId = useId();
  const bodyId = useId();

  useEffect(() => {
    if (!current) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        resolveDialog(false);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [current]);

  if (!current) return null;
  const danger = current.tone === 'danger';
  return (
    <div
      data-testid="dialog-backdrop"
      className="fixed inset-0 z-dialog grid place-items-center bg-black/60 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) resolveDialog(false);
      }}
    >
      <Panel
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
        <p id={bodyId} className="font-sans text-body text-ink-muted">
          {current.body}
        </p>
        <div className="flex justify-end gap-3">
          {current.cancelLabel && (
            <Button variant="secondary" onClick={() => resolveDialog(false)}>
              {current.cancelLabel}
            </Button>
          )}
          <Button variant={danger ? 'danger' : 'primary'} autoFocus onClick={() => resolveDialog(true)}>
            {current.confirmLabel}
          </Button>
        </div>
      </Panel>
    </div>
  );
}
