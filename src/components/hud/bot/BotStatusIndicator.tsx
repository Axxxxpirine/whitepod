import { Light } from '@/components/ui';

interface BotStatusIndicatorProps {
  readonly active: boolean;
}

export function BotStatusIndicator({ active }: BotStatusIndicatorProps) {
  return <Light state={active ? 'ok' : 'off'} label={active ? 'Bot actif' : 'Bot à l\'arrêt'} />;
}
