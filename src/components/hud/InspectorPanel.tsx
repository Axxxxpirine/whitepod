import { useCallback, useState, type ReactNode } from 'react';
import { inspectorBottomReserved, placeInspector } from '@/game/ui/inspectorPlacement';
import { Trash2 } from 'lucide-react';
import { useGameStore } from '@/store/useGameStore';
import { cn } from '@/lib/utils';
import { Button, Divider, Icon, Kicker, Light, Panel, Readout, Screen, Title } from '../ui';

type InspectorPanelProps = {
  /** Screen position of the building; the panel hangs under it, arrow pointing up. */
  anchor: { x: number; y: number };
  /** Screen y of the building's top edge, where the panel hangs when flipped above. */
  buildingTopY: number;
  viewportHeight: number;
  /** Building art, shown in a recessed well next to the title. */
  art: ReactNode;
  kicker: string;
  title: string;
  /** Present when the building can be removed. */
  onDelete?: () => void;
  deleteLabel?: string;
  deleteHint?: string;
  children?: ReactNode;
};

/** The selected-building panel: art, kicker and title, delete button, then the building's content. */
export function InspectorPanel({
  anchor,
  buildingTopY,
  viewportHeight,
  art,
  kicker,
  title,
  onDelete,
  deleteLabel = 'Supprimer le bâtiment',
  deleteHint,
  children,
}: InspectorPanelProps) {
  const uiScale = useGameStore((s) => s.effectiveUiScale);
  const [panelHeight, setPanelHeight] = useState(0);
  // Measured on mount (before paint) and whenever the content resizes, to decide which side fits.
  const measure = useCallback((el: HTMLDivElement | null) => {
    if (!el) return undefined;
    setPanelHeight(el.offsetHeight);
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => setPanelHeight(el.offsetHeight));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const { top, side } = placeInspector({
    anchorY: anchor.y,
    buildingTopY,
    panelHeight,
    viewportHeight,
    bottomReserved: inspectorBottomReserved(uiScale),
  });

  return (
    // Above the other HUD panels (the build bar row is later in the DOM and would otherwise cover it).
    <div
      ref={measure}
      className="pointer-events-auto absolute z-hud"
      style={{ left: anchor.x, top, transform: 'translateX(-50%)' }}
    >
      <Panel
        variant="floating"
        arrow={side === 'below' ? 'top' : side === 'above' ? 'bottom' : null}
        className="flex w-inspector flex-col gap-3 px-4 py-3"
      >
        <div className="flex items-center gap-3">
          <Screen className="flex size-12 shrink-0 items-center justify-center">{art}</Screen>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <Kicker>{kicker}</Kicker>
            <Title className="text-balance hyphens-auto">{title}</Title>
          </div>
          {onDelete && (
            <Button
              variant="icon"
              onClick={onDelete}
              aria-label={deleteLabel}
              title={deleteHint}
              className="ml-auto text-red"
            >
              <Icon icon={Trash2} size={16} />
            </Button>
          )}
        </div>
        {children && (
          <>
            <Divider />
            {children}
          </>
        )}
      </Panel>
    </div>
  );
}

export type InspectorTone = 'default' | 'phosphor' | 'amber' | 'red';

/** One label / value line of the inspector; the value is a mono readout. */
export function InspectorRow({
  label,
  value,
  unit,
  tone = 'default',
  muted = false,
  icon,
}: {
  label: string;
  value: string;
  unit?: string;
  tone?: InspectorTone;
  /** Dim value, for a machine that is not running. */
  muted?: boolean;
  /** Small leading art (a resource sprite). */
  icon?: ReactNode;
}) {
  return (
    <div className="flex items-center gap-2">
      {icon}
      <span className="font-sans text-small text-ink-muted">{label}</span>
      <Readout
        value={value}
        unit={unit}
        size="small"
        tone={tone}
        className={cn('ml-auto text-right', muted && tone === 'default' && 'text-ink-muted')}
      />
    </div>
  );
}

const CHIP_TONE_CLASS = { ok: 'text-phosphor', warn: 'text-amber', error: 'text-red', off: 'text-ink-muted' } as const;
const CHIP_LIGHT_LABEL = { ok: 'En service', warn: 'Avertissement', error: 'Erreur', off: 'À l’arrêt' } as const;

/** Status of the machine: a light and its words, in the tone of the state. */
export function StatusChip({ tone, children }: { tone: 'ok' | 'warn' | 'error' | 'off'; children: ReactNode }) {
  return (
    <span
      role="status"
      data-tone={tone}
      className={cn(
        'inline-flex items-center gap-2 self-start rounded-sm bg-screen px-2 py-1 font-sans text-small font-semibold shadow-well',
        CHIP_TONE_CLASS[tone],
      )}
    >
      <Light state={tone} label={CHIP_LIGHT_LABEL[tone]} />
      {children}
    </span>
  );
}
