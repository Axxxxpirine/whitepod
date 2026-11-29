import { useCallback, useEffect, useId, useState, type ReactNode } from 'react';
import { parseSeedInput } from '@/game/bot/seedInput';
import { GameMode } from '@/game/data/gameMode';
import { readSavedSessionSummary } from '@/game/persistence/sessionStorage';
import { isWorldStorageEvent } from '@/game/persistence/sessionSlots';
import { describeSession, gameModeLabel, summarizeEngine } from '@/game/ui/sessionPresentation';
import { useGameStore } from '@/store/useGameStore';
import { cn } from '@/lib/utils';
import { Button, Divider, Kicker, Panel, TextInput, Title } from '@/components/ui';

interface MenuItemProps {
  readonly title: string;
  readonly detail: ReactNode;
  readonly onClick: () => void;
  readonly variant?: 'primary' | 'secondary';
  readonly autoFocus?: boolean;
  /** Shown but inert (e.g. a new game while the seed is not a number). */
  readonly disabled?: boolean;
}

function MenuItem({ title, detail, onClick, variant = 'secondary', autoFocus, disabled = false }: MenuItemProps) {
  return (
    <Button
      variant={variant}
      onClick={disabled ? undefined : onClick}
      autoFocus={autoFocus}
      aria-disabled={disabled || undefined}
      className={cn('w-full flex-col items-start gap-0.5 px-4 py-3 text-left', disabled && 'cursor-not-allowed opacity-40')}
    >
      <span>{title}</span>
      <span className="text-caption font-normal normal-case tracking-normal opacity-80">{detail}</span>
    </Button>
  );
}

/**
 * Entry point of the game: Continue (when a game exists), New campaign,
 * Sandbox. Shown at boot before any world loads, and over the running game
 * from the settings menu. Starting a new game over an existing one asks first.
 */
export function StartScreen() {
  const sessionStarted = useGameStore((s) => s.sessionStarted);
  const engine = useGameStore((s) => s.engine);
  const saveTakenOver = useGameStore((s) => s.saveTakenOver);
  const saveUnreadable = useGameStore((s) => s.saveUnreadable);
  const storedSeed = useGameStore((s) => s.seedInput);
  const resumeSession = useGameStore((s) => s.resumeSession);
  const startNewGame = useGameStore((s) => s.startNewGame);

  // At boot the save is the only game; in play, the live engine is fresher.
  const [savedAtBoot, setSavedAtBoot] = useState(() => (sessionStarted ? null : readSavedSessionSummary()));
  useEffect(() => {
    if (sessionStarted) return;
    const refreshSave = (event: StorageEvent) => {
      if (isWorldStorageEvent(event.key)) setSavedAtBoot(readSavedSessionSummary());
    };
    window.addEventListener('storage', refreshSave);
    return () => window.removeEventListener('storage', refreshSave);
  }, [sessionStarted]);
  const current = sessionStarted && engine ? summarizeEngine(engine) : savedAtBoot;
  const [seed, setSeed] = useState(storedSeed);
  const [pendingMode, setPendingMode] = useState<GameMode | null>(null);
  const seedValid = parseSeedInput(seed) !== null;
  const seedId = useId();
  const seedHintId = useId();

  // The old Reset flow sounded its confirmation and cancel; keep that in play.
  const confirmNewGame = (mode: GameMode) => {
    engine?.emitSfx({ type: 'ui_confirm', context: 'reset_session' });
    startNewGame(mode, seed);
  };
  const cancelNewGame = useCallback(() => {
    engine?.emitSfx({ type: 'ui_back', context: 'reset_session' });
    setPendingMode(null);
  }, [engine]);

  const choose = (mode: GameMode) => {
    if (!seedValid) return;
    if (current) setPendingMode(mode);
    else startNewGame(mode, seed);
  };

  // Modal: game shortcuts (tools, camera) must not fire under the menu.
  // Escape backs out of the confirmation, then out of the menu when in play.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.key !== 'Escape') return;
      e.preventDefault();
      if (pendingMode) cancelNewGame();
      else if (sessionStarted) resumeSession();
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => window.removeEventListener('keydown', onKey, { capture: true });
  }, [pendingMode, sessionStarted, resumeSession, cancelNewGame]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="start-screen-title"
      className={cn(
        'pointer-events-auto fixed inset-0 z-screen flex items-center overflow-y-auto select-none bg-regolith',
        sessionStarted && 'backdrop-blur-md',
      )}
    >
      <div className="pointer-events-none absolute inset-0 bg-fog" aria-hidden="true" />

      <Panel className="relative mx-4 w-full max-w-[26rem] p-6 sm:ml-[8vw]">
        <Kicker tone="phosphor">Avant-poste lunaire</Kicker>
        <Title as="h1" id="start-screen-title" className="mt-1 text-data-xl">
          Whitepod
        </Title>
        <p className="mt-1 text-caption text-ink-muted">Architecte d'un système automatisé</p>

        {saveTakenOver && (
          <p role="status" className="mt-3 text-small text-ink-muted">La partie a été ouverte dans un autre onglet.</p>
        )}

        {saveUnreadable && (
          <p role="alert" className="mt-3 text-small text-amber">
            La partie enregistrée n'a pas pu être relue. Elle est conservée ; une nouvelle partie la remplacera.
          </p>
        )}

        <Divider className="my-4" />

        {pendingMode ? (
          <div role="alertdialog" aria-labelledby="start-screen-confirm">
            <p id="start-screen-confirm" className="text-body text-ink">
              Commencer une partie en {gameModeLabel(pendingMode).toLowerCase()} efface la partie en cours.
            </p>
            {current && <p className="mt-1 font-mono tabular-nums text-small text-ink-muted">{describeSession(current)}</p>}
            <div className="mt-4 flex gap-2">
              <Button variant="danger" autoFocus onClick={() => confirmNewGame(pendingMode)}>
                Effacer et commencer
              </Button>
              <Button variant="secondary" onClick={cancelNewGame}>
                Annuler
              </Button>
            </div>
          </div>
        ) : (
          <>
            <nav aria-label="Menu principal" className="flex flex-col gap-2">
              {current && (
                <MenuItem
                  title={sessionStarted ? 'Reprendre la partie' : 'Continuer'}
                  detail={<span className="tabular-nums">{describeSession(current)}</span>}
                  onClick={resumeSession}
                  variant="primary"
                  autoFocus
                />
              )}
              <MenuItem
                title="Nouvelle campagne"
                detail="La base réclame des livraisons, chaque palier débloque la suite"
                onClick={() => choose(GameMode.Campaign)}
                variant={current ? 'secondary' : 'primary'}
                autoFocus={!current}
                disabled={!seedValid}
              />
              <MenuItem
                title="Bac à sable"
                detail="Tout est débloqué, construire est gratuit"
                onClick={() => choose(GameMode.Sandbox)}
                disabled={!seedValid}
              />
            </nav>

            <div className="mt-5 flex flex-col gap-1">
              <label htmlFor={seedId}>
                <Kicker>Graine de la carte</Kicker>
              </label>
              <TextInput
                id={seedId}
                inputMode="numeric"
                value={seed}
                onChange={(e) => setSeed(e.target.value)}
                aria-invalid={!seedValid}
                aria-describedby={seedHintId}
                className={cn('w-36 tabular-nums', !seedValid && 'text-amber')}
              />
              <span id={seedHintId} className={cn('text-caption', seedValid ? 'text-ink-muted' : 'text-amber')}>
                {seedValid ? 'Pour une nouvelle partie. Même graine, même carte.' : 'La graine doit être un nombre entier.'}
              </span>
            </div>
          </>
        )}
      </Panel>
    </div>
  );
}
