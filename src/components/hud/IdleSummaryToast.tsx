import { useEffect, useMemo } from 'react';
import { resourceTypeLabel } from '@/game/data/buildingCatalog';
import { formatDuration } from '@/game/ui/numberPresentation';
import { RESOURCE_ENTRIES } from '@/game/ui/resourcePresentation';
import { useGameStore } from '@/store/useGameStore';
import { Kicker, Toast } from '../ui';

/** A shorter absence is not worth a summary (switching tabs for a moment). */
const IDLE_SUMMARY_MIN_SECONDS = 60;
const IDLE_SUMMARY_VISIBLE_MS = 7000;

/** Top-centre summary of what the factory produced while the game was closed, shown for 7 s. */
export function IdleSummaryToast() {
  const idleSummary = useGameStore((s) => s.idleSummary);
  const setIdleSummary = useGameStore((s) => s.setIdleSummary);

  useEffect(() => {
    if (!idleSummary || idleSummary.appliedSeconds < IDLE_SUMMARY_MIN_SECONDS) return;
    const timeoutId = window.setTimeout(() => setIdleSummary(null), IDLE_SUMMARY_VISIBLE_MS);
    return () => window.clearTimeout(timeoutId);
  }, [idleSummary, setIdleSummary]);

  const summary = useMemo(() => {
    if (!idleSummary || idleSummary.appliedSeconds < IDLE_SUMMARY_MIN_SECONDS) return null;
    const delta = idleSummary.resourceDelta;
    const entries = RESOURCE_ENTRIES.filter((r) => delta[r.key] !== 0).map(
      (r) => `+${delta[r.key]} ${resourceTypeLabel(r.type).toLowerCase()}`,
    );
    return {
      durationLabel: formatDuration(idleSummary.appliedSeconds),
      deltaLabel: entries.length > 0 ? entries.join(', ') : 'aucune production',
      capped: idleSummary.capped,
    };
  }, [idleSummary]);

  if (!summary) return null;

  return (
    <div className="pointer-events-auto absolute left-1/2 top-4 -translate-x-1/2">
      <Toast onDismiss={() => setIdleSummary(null)} className="whitespace-nowrap">
        <div className="flex items-baseline gap-3">
          <Kicker tone="phosphor">Progression hors ligne</Kicker>
          <span className="font-mono tabular-nums">{summary.durationLabel}</span>
        </div>
        <div className="mt-1 font-mono tabular-nums text-ink-muted">{summary.deltaLabel}</div>
        {summary.capped && (
          <div className="mt-1 text-amber">
            Limite de <span className="font-mono tabular-nums">8 h</span> atteinte.
          </div>
        )}
      </Toast>
    </div>
  );
}
