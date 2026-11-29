import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Icon } from './Icon';
import { Panel } from './Panel';

type ToastProps = {
  children: ReactNode;
  onDismiss?: () => void;
  className?: string;
};

/** Transient notice on a floating panel; dismissable when `onDismiss` is given. */
export function Toast({ children, onDismiss, className }: ToastProps) {
  return (
    <Panel
      variant="floating"
      role="status"
      className={cn('flex items-center gap-3 px-4 py-3 font-sans text-body text-ink', className)}
    >
      <span className="min-w-0 flex-1">{children}</span>
      {onDismiss && (
        <button
          type="button"
          aria-label="Fermer"
          onClick={onDismiss}
          className="cursor-pointer text-ink-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-phosphor"
        >
          <Icon icon={X} size={18} />
        </button>
      )}
    </Panel>
  );
}
