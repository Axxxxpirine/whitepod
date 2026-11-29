import { Kicker, Panel } from '@/components/ui';
import { BuildingPicker } from './BuildingPicker';

/** Build bar at the bottom of the screen: the "Construction" panel and its ten slots. */
export function BuildBar() {
  return (
    <Panel className="flex flex-col items-center gap-2 px-3 pb-3 pt-2.5">
      <Kicker className="block text-center">Construction</Kicker>
      <BuildingPicker />
    </Panel>
  );
}
