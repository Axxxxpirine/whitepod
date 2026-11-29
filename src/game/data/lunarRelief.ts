import { GRID_HEIGHT, GRID_SIZE, GRID_WIDTH, MAP_CENTER } from '../constants';
import { TileType, type TileCoord } from '../types';
import { isInBounds, toIndex } from './coords';
import { mulberry32 } from './SeededRNG';
import type { TileGrid } from './TileGrid';

const REGION = 24;
const STARTING_PLAIN_RADIUS = 12;
const DEPOSIT_APRON = 2;
const LANDING_VALLEY_LENGTH = 52;
const LANDING_VALLEY_HALF_WIDTH = 15;

/** Each ridge has open ends. A protected deposit cuts a pass right through
 * the ridge, so its apron cannot become a pocket surrounded by rock. */
export function generateLunarRelief(
  grid: TileGrid,
  seed: number,
  occupied: (index: number) => boolean,
  hubCenter?: TileCoord,
): void {
  const protectedTiles = new Uint8Array(GRID_SIZE);
  for (let y = 0; y < GRID_HEIGHT; y++) {
    for (let x = 0; x < GRID_WIDTH; x++) {
      const index = toIndex(x, y);
      if (Math.max(Math.abs(x - MAP_CENTER.x), Math.abs(y - MAP_CENTER.y)) <= STARTING_PLAIN_RADIUS) {
        protectedTiles[index] = 1;
      }
      if (hubCenter) {
        // Four broad arms of the landing valley give growing production lines room to branch.
        const dx = Math.abs(x - hubCenter.x);
        const dy = Math.abs(y - hubCenter.y);
        if (Math.max(dx, dy) <= LANDING_VALLEY_LENGTH && Math.min(dx, dy) <= LANDING_VALLEY_HALF_WIDTH) protectedTiles[index] = 1;
      }
      if (!grid.resourceAmount[index] && !occupied(index)) continue;
      const radius = grid.resourceAmount[index] ? DEPOSIT_APRON : 1;
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          if (isInBounds(x + dx, y + dy)) protectedTiles[toIndex(x + dx, y + dy)] = 1;
        }
      }
    }
  }

  const random = mulberry32(seed ^ 0x7b41fa);
  for (let oy = 0; oy < GRID_HEIGHT; oy += REGION) {
    for (let ox = 0; ox < GRID_WIDTH; ox += REGION) {
      const vertical = random() < 0.5;
      const length = 10 + Math.floor(random() * 11);
      const start = 2 + Math.floor(random() * (REGION - length - 3));
      const mid = 8 + random() * 8;
      const slope = random() * 0.6 - 0.3;
      const arc = random() * 8 - 4;
      const thickness = 1 + random() * 2;
      for (let step = 0; step < length; step++) {
        const profile = Math.sin(Math.PI * step / (length - 1));
        const center = Math.round(mid + slope * (step - length / 2) + arc * profile);
        const halfWidth = Math.round(thickness * profile);
        const from = Math.max(2, center - halfWidth);
        const to = Math.min(REGION - 3, center + halfWidth);
        const slice: number[] = [];
        for (let cross = from; cross <= to; cross++) {
          const x = ox + (vertical ? cross : start + step);
          const y = oy + (vertical ? start + step : cross);
          if (!isInBounds(x, y)) continue;
          slice.push(toIndex(x, y));
        }
        if (slice.some((index) => protectedTiles[index])) continue;
        for (const index of slice) grid.tileType[index] = TileType.Rock;
      }
    }
  }
  grid.noteTerrainRegenerated();
}
