import { cn } from '@/lib/utils';

type ToggleProps = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  className?: string;
};

/** Switch with a visible label (`role="switch"`). */
export function Toggle({ checked, onChange, label, className }: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={cn(
        'inline-flex cursor-pointer items-center gap-3 font-sans text-small text-ink',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="relative h-6 w-11 rounded-sm bg-screen shadow-well"
      >
        <span
          className={cn(
            'absolute top-1 size-4 rounded-sm shadow-raised transition-[left,background-color]',
            checked ? 'left-6 bg-phosphor' : 'left-1 bg-ink-faint',
          )}
        />
      </span>
      {label}
    </button>
  );
}
