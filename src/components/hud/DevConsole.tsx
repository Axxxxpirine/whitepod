import { useCallback, useRef, useState } from 'react';
import type { GameEngine } from '@/game/engine/GameEngine';
import { cn } from '@/lib/utils';
import { Screen, TextInput } from '../ui';
import { useDevConsoleStore, type DevConsoleEntry as Entry } from './devConsoleStore';

const ENTRY_TONE: Record<Entry['type'], string> = {
  input: 'text-ink',
  output: 'text-phosphor',
  error: 'text-red',
};

/** Evaluates one console expression against the engine and returns the lines to append. */
function evaluate(engine: GameEngine | null, cmd: string): Entry[] {
  if (!engine) return [{ text: cmd, type: 'input' }, { text: 'Moteur non initialisé', type: 'error' }];
  try {
    const result = new Function('engine', `return ${cmd}`)(engine);
    return [
      { text: `> ${cmd}`, type: 'input' },
      { text: result === undefined ? 'undefined' : JSON.stringify(result), type: 'output' },
    ];
  } catch (e) {
    return [{ text: `> ${cmd}`, type: 'input' }, { text: e instanceof Error ? e.message : String(e), type: 'error' }];
  }
}

/** Engine console of the dev panel: one expression per line, evaluated with `engine` in scope. */
export function DevConsole({ engine }: { engine: GameEngine | null }) {
  const [input, setInput] = useState('');
  // Kept in a store: the history outlives the dev popover being closed.
  const history = useDevConsoleStore((s) => s.entries);
  const append = useDevConsoleStore((s) => s.append);
  const scrollRef = useRef<HTMLDivElement>(null);

  const run = useCallback(
    (cmd: string) => {
      append(evaluate(engine, cmd));
      requestAnimationFrame(() => {
        scrollRef.current?.scrollTo(0, scrollRef.current.scrollHeight);
      });
    },
    [engine, append],
  );

  return (
    <div className="flex flex-col gap-2">
      <Screen>
        <div ref={scrollRef} className="h-48 space-y-0.5 overflow-y-auto p-2 font-mono text-small tabular-nums">
          {history.length === 0 && (
            <div className="text-ink-muted">Exemples : engine.placeResource(x, y, type), engine.removeResource(x, y)…</div>
          )}
          {history.map((entry, i) => (
            <div key={i} className={cn('break-words', ENTRY_TONE[entry.type])}>
              {entry.text}
            </div>
          ))}
        </div>
      </Screen>
      <TextInput
        aria-label="Console du moteur"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && input.trim()) {
            run(input.trim());
            setInput('');
          }
        }}
        placeholder="engine.placeResource(10, 10, 1)"
        autoFocus
        className="w-full"
      />
    </div>
  );
}
