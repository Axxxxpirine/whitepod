import { Button, Kicker, TextInput } from '@/components/ui';

interface BotSeedControlsProps {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly canApply: boolean;
  readonly onApply: () => void;
}

export function BotSeedControls({ value, onChange, canApply, onApply }: BotSeedControlsProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Kicker>Graine</Kicker>
      <TextInput
        aria-label="Graine de la carte"
        inputMode="numeric"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') onApply();
        }}
        className="w-24 min-w-0 px-2 py-1 tabular-nums"
      />
      <Button disabled={!canApply} onClick={onApply} className="px-2 py-1">
        Appliquer
      </Button>
    </div>
  );
}
