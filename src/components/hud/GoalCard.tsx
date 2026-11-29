import { memo, useEffect, useMemo, useState } from 'react';
import { HUB_BUILDING_TYPE_ID, getBuildingType, resourceTypeLabel } from '@/game/data/buildingCatalog';
import { GameMode } from '@/game/data/gameMode';
import type { Milestone } from '@/game/data/milestoneCatalog';
import { MINIMAP_MARGIN, minimapScreenBottom } from '@/game/renderer/minimapProjection';
import { chapterLabel, unlockArt, unlockLabels } from '@/game/ui/milestonePresentation';
import { getResourceSprite } from '@/game/ui/resourcePresentation';
import { useGameStore } from '@/store/useGameStore';
import { cn } from '@/lib/utils';
import { Button, Divider, Kicker, Panel, ProgressBar, Readout, Title } from '../ui';

/** How long the "milestone reached" line stays up (full celebration comes in 0.4). */
const COMPLETION_NOTICE_MS = 5000;
/** Gap between the minimap frame and the card, in unscaled px. */
const GAP_BELOW_MINIMAP = 12;

const HUB_NAME = getBuildingType(HUB_BUILDING_TYPE_ID)?.name ?? 'hub';

/**
 * Campaign goal card: the milestone the hub requests, one progress readout per
 * resource (counted in the hub only), what it unlocks, and the action that
 * completes it once everything is delivered. Hidden in sandbox.
 */
function GoalCardView() {
  const engine = useGameStore((s) => s.engine);
  const scale = useGameStore((s) => s.effectiveUiScale);
  // Hub deliveries and completions both arrive as world changes.
  const worldVersion = useGameStore((s) => s.worldVersion);
  const [reached, setReached] = useState<Milestone | null>(null);

  const campaign = engine?.gameMode === GameMode.Campaign;
  const progress = useMemo(() => {
    void worldVersion;
    return campaign ? (engine?.getMilestoneProgress() ?? null) : null;
  }, [engine, campaign, worldVersion]);

  useEffect(() => {
    if (!engine) return;
    return engine.onMilestoneCompleted((milestone) => setReached(milestone));
  }, [engine]);

  useEffect(() => {
    if (!reached) return;
    const timeoutId = window.setTimeout(() => setReached(null), COMPLETION_NOTICE_MS);
    return () => window.clearTimeout(timeoutId);
  }, [reached]);

  if (!engine || !campaign) return null;

  const complete = () => {
    if (!engine.completeActiveMilestone()) return;
    engine.emitSfx({ type: 'ui_confirm', context: 'milestone_complete' });
  };

  const unlocks = progress ? unlockLabels(progress.milestone.unlocks) : [];
  const art = progress ? unlockArt(progress.milestone.unlocks) : null;

  return (
    <section
      aria-label="Prochain objectif"
      data-hud-zone="top-right"
      className="pointer-events-auto absolute w-goal"
      style={{ top: minimapScreenBottom(scale) + GAP_BELOW_MINIMAP * scale, right: MINIMAP_MARGIN * scale }}
    >
      <Panel className="flex flex-col gap-3 px-4 py-3.5">
        {reached && (
          <div role="status" className="flex flex-col gap-1 border-b border-line pb-3 text-small">
            <div className="text-phosphor">Palier atteint · {reached.title}</div>
            {unlockLabels(reached.unlocks).length > 0 && (
              <div className="text-ink-muted">Débloqué : {unlockLabels(reached.unlocks).join(', ')}</div>
            )}
          </div>
        )}

        {progress ? (
          <>
            <div className="flex flex-col gap-1">
              <Kicker tone="phosphor">{chapterLabel(progress.milestone.chapter)}</Kicker>
              <Title>{progress.milestone.title}</Title>
              <p className="text-small text-ink-muted">Livrer au {HUB_NAME}</p>
            </div>

            <ul className="flex flex-col gap-3">
              {progress.requirements.map((requirement) => {
                const label = resourceTypeLabel(requirement.resourceType);
                const done = requirement.available >= requirement.required;
                const sprite = getResourceSprite(requirement.resourceType);
                return (
                  <li key={requirement.resourceType} className="flex flex-col gap-1.5">
                    <div className="flex items-center gap-2.5">
                      {sprite && <img src={sprite} alt="" className="size-8 object-contain" draggable={false} />}
                      <span className="min-w-0 flex-1 truncate text-small font-semibold">{label}</span>
                      <Readout
                        value={`${requirement.available} / ${requirement.required}`}
                        tone={done ? 'phosphor' : 'default'}
                      />
                    </div>
                    <ProgressBar
                      segmented
                      label={label}
                      value={requirement.available / requirement.required}
                      aria-valuemax={requirement.required}
                      aria-valuenow={requirement.available}
                    />
                  </li>
                );
              })}
            </ul>

            {unlocks.length > 0 && (
              <>
                <Divider />
                <div className="flex items-center gap-3">
                  {art && <img src={art} alt="" className="size-8 object-contain" draggable={false} />}
                  <div className="flex min-w-0 flex-col">
                    <Kicker>Débloque</Kicker>
                    <span className="text-small font-bold">{unlocks.join(', ')}</span>
                  </div>
                </div>
              </>
            )}

            <Button
              variant={progress.ready ? 'primary' : 'secondary'}
              onClick={complete}
              disabled={!progress.ready}
              className={cn(!progress.ready && 'text-ink-muted')}
            >
              {progress.ready ? 'Valider le palier' : 'Livraisons en cours'}
            </Button>
          </>
        ) : (
          <div className="text-small text-ink-muted">Tous les paliers de cette version sont atteints.</div>
        )}
      </Panel>
    </section>
  );
}

/** Renders from its own subscriptions: the HUD around it re-renders several times a second. */
export const GoalCard = memo(GoalCardView);
