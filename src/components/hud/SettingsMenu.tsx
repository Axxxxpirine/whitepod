import { DESIGN_TOKENS } from '@/design/tokens';
import { useGameStore } from '@/store/useGameStore';
import { Button, Divider, Kicker, Panel, Slider, Toggle } from '../ui';

const percent = (value: number) => `${value}%`;
const UI_SCALE = DESIGN_TOKENS.uiScale;

/** Settings popover above the bottom-right buttons: placement, audio, UI size, main menu. */
export function SettingsMenu({ onMainMenu }: { onMainMenu: () => void }) {
  const musicVolume = useGameStore((s) => s.musicVolume);
  const sfxVolume = useGameStore((s) => s.sfxVolume);
  const uiScale = useGameStore((s) => s.uiScale);
  const linkSolarOnPlacement = useGameStore((s) => s.linkSolarOnPlacement);
  const twoFingerPan = useGameStore((s) => s.twoFingerPan);
  const setTwoFingerPan = useGameStore((s) => s.setTwoFingerPan);
  const setMusicVolume = useGameStore((s) => s.setMusicVolume);
  const setSfxVolume = useGameStore((s) => s.setSfxVolume);
  const setUiScale = useGameStore((s) => s.setUiScale);
  const setLinkSolarOnPlacement = useGameStore((s) => s.setLinkSolarOnPlacement);

  return (
    <Panel variant="floating" arrow="bottom" className="absolute bottom-full right-0 z-hud mb-3 flex w-dev max-w-[calc(100vw-2rem)] flex-col gap-3 p-4">
      <Kicker>Paramètres</Kicker>

      <div title="Après pose d'un panneau solaire, passe en mode lien">
        <Toggle checked={linkSolarOnPlacement} onChange={setLinkSolarOnPlacement} label="Lier après pose" />
      </div>

      <div title="Au trackpad, glisser à deux doigts déplace la carte au lieu de zoomer (pincer pour zoomer). Une molette de souris classique zoome toujours.">
        <Toggle checked={twoFingerPan} onChange={setTwoFingerPan} label="Deux doigts déplacent" />
      </div>

      <Slider
        label="Volume musique"
        ariaLabel="Volume de la musique"
        endMarkers={['0%', '100%']}
        min={0}
        max={100}
        value={Math.round(musicVolume * 100)}
        onChange={(v) => setMusicVolume(v / 100)}
        format={percent}
      />
      <Slider
        label="Volume effets"
        ariaLabel="Volume des effets"
        endMarkers={['0%', '100%']}
        min={0}
        max={100}
        value={Math.round(sfxVolume * 100)}
        onChange={(v) => setSfxVolume(v / 100)}
        format={percent}
      />
      <Slider
        label="Taille de l'interface"
        min={Math.round(UI_SCALE.min * 100)}
        max={Math.round(UI_SCALE.max * 100)}
        step={Math.round(UI_SCALE.step * 100)}
        value={Math.round(uiScale * 100)}
        onChange={(v) => setUiScale(v / 100)}
        format={percent}
      />

      <Divider />

      <Button onClick={onMainMenu}>Menu principal</Button>
    </Panel>
  );
}
