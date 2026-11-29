import { memo } from 'react';
import { Play, Square } from 'lucide-react';
import { parseSeedInput } from '@/game/bot/seedInput';
import { GameMode } from '@/game/data/gameMode';
import { confirmWorldReplacement } from '@/game/ui/sessionPresentation';
import { useGameStore } from '@/store/useGameStore';
import { Button, Icon, Kicker, Toggle } from '@/components/ui';
import { useGuardedAsync } from '../useGuardedAsync';
import { BotProfileSelect } from './BotProfileSelect';
import { BotSeedControls } from './BotSeedControls';
import { BotStatusIndicator } from './BotStatusIndicator';

function BotControlsPanelView() {
  const bot = useGameStore((s) => s.bot);
  const botControls = useGameStore((s) => s.botControls);
  const selectedBotProfileId = useGameStore((s) => s.selectedBotProfileId);
  const seedInput = useGameStore((s) => s.seedInput);
  const setSelectedBotProfileId = useGameStore((s) => s.setSelectedBotProfileId);
  const setSeedInput = useGameStore((s) => s.setSeedInput);
  const engine = useGameStore((s) => s.engine);
  const startNewGame = useGameStore((s) => s.startNewGame);
  const botsInCampaign = useGameStore((s) => s.botsInCampaign);
  const setBotsInCampaign = useGameStore((s) => s.setBotsInCampaign);
  const seed = parseSeedInput(seedInput);
  const canApplySeed = engine !== null && seed !== null && seed !== engine.mapSeed;
  const guard = useGuardedAsync();
  const applySeed = () => {
    if (!canApplySeed) return;
    void guard(async () => {
      if (!(await confirmWorldReplacement(engine, `recommencer avec la graine ${seed}`))) return;
      startNewGame(engine.gameMode, String(seed));
    });
  };

  return (
    <section aria-label="Bot" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant={bot.active ? 'secondary' : 'primary'}
          onClick={() => {
            if (!botControls) return;
            if (bot.active) botControls.stop();
            else botControls.start();
          }}
          disabled={!botControls}
          className="px-2 py-1"
        >
          <Icon icon={bot.active ? Square : Play} size={14} />
          <span>{bot.active ? 'Arrêter' : 'Démarrer'}</span>
        </Button>

        <BotProfileSelect value={selectedBotProfileId} onChange={setSelectedBotProfileId} />
        <BotStatusIndicator active={bot.active} />
      </div>

      <div className="min-w-0">
        <Kicker>Bot</Kicker>
        <div className="truncate font-mono text-small text-ink">{bot.phase}</div>
        {bot.target && <div className="truncate font-mono text-small text-ink-muted">{bot.target}</div>}
      </div>

      <BotSeedControls
        value={seedInput}
        onChange={setSeedInput}
        canApply={canApplySeed}
        onApply={applySeed}
      />

      {engine?.gameMode === GameMode.Campaign && (
        // Dev setting: bots build by campaign rules (costs, unlocks), to measure the balance.
        <Toggle
          checked={botsInCampaign}
          onChange={setBotsInCampaign}
          label="Bot en campagne (dev, profil Master)"
        />
      )}
    </section>
  );
}

/** Renders from its own subscriptions: the HUD around it re-renders several times a second. */
export const BotControlsPanel = memo(BotControlsPanelView);
