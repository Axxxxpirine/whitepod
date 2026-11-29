import { useLayoutEffect } from 'react';
import { GameCanvas } from '@/components/GameCanvas';
import { GameHUD } from '@/components/GameHUD';
import { GameMusicController } from '@/components/GameMusicController';
import { GameSfxController } from '@/components/GameSfxController';
import { StartScreen } from '@/components/screens/StartScreen';
import { DialogHost } from '@/components/ui';
import { useGameStore } from '@/store/useGameStore';

function App() {
  // No world loads before the player picks Continue, New campaign or Sandbox:
  // mounting the canvas first would create and save a sandbox world.
  const sessionStarted = useGameStore((s) => s.sessionStarted);
  const startScreenOpen = useGameStore((s) => s.startScreenOpen);
  const effectiveUiScale = useGameStore((s) => s.effectiveUiScale);

  // Single writer of --ui-scale. useUiScale (HUD) only lowers effectiveUiScale when the window is too small.
  // A layout effect: set before the first paint, so a saved 130 % never shows at 100 % first.
  useLayoutEffect(() => {
    document.documentElement.style.setProperty('--ui-scale', String(effectiveUiScale));
  }, [effectiveUiScale]);

  return (
    <div className="relative h-screen w-screen">
      <GameMusicController />
      <GameSfxController />
      {sessionStarted && (
        <>
          <GameCanvas />
          <GameHUD />
        </>
      )}
      <DialogHost />
      {startScreenOpen && <StartScreen key={sessionStarted ? 'live' : 'boot'} />}
    </div>
  );
}

export default App;
