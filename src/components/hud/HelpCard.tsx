import { Key, Panel } from '../ui';

/** Camera controls, always visible in the bottom-left corner. */
export function HelpCard() {
  return (
    <Panel className="grid w-help gap-1.5 px-3 py-2.5 text-caption text-ink-muted">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Key>Molette</Key>
        <span>zoomer</span>
      </div>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Key>Glisser</Key>
        <span>ou</span>
        <Key>Clic droit</Key>
        <span>ou</span>
        <Key>WASD</Key>
        <span>se déplacer</span>
      </div>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Key>Espace</Key>
        <span>recentrer sur la base</span>
      </div>
    </Panel>
  );
}
