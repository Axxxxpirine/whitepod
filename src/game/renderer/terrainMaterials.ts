import { Assets, Rectangle, Texture } from 'pixi.js';

// Sample neighbouring patches of a seamless material so large fractures continue across cells.
const PATCHES = 6;
const PATCH_SIZE = 64;
const BLOCK_SIZE = PATCHES * PATCH_SIZE;
const rockFrames: Texture[] = [];
let dust: Texture;

export function regolithTexture(): Texture {
  return dust;
}

export function rockTexture(x: number, y: number, exposedSides: number): Texture {
  return rockFrames[exposedSides * PATCHES * PATCHES + (y % PATCHES) * PATCHES + x % PATCHES];
}

export async function loadTerrainMaterials(): Promise<void> {
  if (rockFrames.length) return;
  const [soil, basalt] = await Promise.all([
    Assets.load<Texture>('sprites/terrain/regolith.webp'),
    Assets.load<Texture>('sprites/terrain/basalt.webp'),
  ]);
  if (rockFrames.length) return;
  dust = soil;
  dust.source.addressMode = 'repeat';
  const atlas = document.createElement('canvas');
  atlas.width = atlas.height = 4 * BLOCK_SIZE;
  const ctx = atlas.getContext('2d')!;
  const stone = basalt.source.resource as CanvasImageSource;
  const sourceSize = basalt.width / PATCHES;
  for (let mask = 0; mask < 16; mask++) {
    const n = mask & 1, e = mask & 2, s = mask & 4, w = mask & 8;
    for (let row = 0; row < PATCHES; row++) {
      for (let col = 0; col < PATCHES; col++) {
        const x = (mask % 4) * BLOCK_SIZE + col * PATCH_SIZE;
        const y = Math.floor(mask / 4) * BLOCK_SIZE + row * PATCH_SIZE;
        const cut = 16 + (row * 7 + col * 3) % 12;
        const chip = 2 + (row + col * 3) % 5;
        const nw = n && w ? cut : 0, ne = n && e ? cut : 0;
        const se = s && e ? cut : 0, sw = s && w ? cut : 0;
        const size = PATCH_SIZE;
        ctx.save();
        ctx.translate(x, y);
        ctx.beginPath();
        ctx.moveTo(nw, 0);
        if (n) ctx.lineTo(size * .48, chip);
        ctx.lineTo(size - ne, 0);
        ctx.lineTo(size, ne);
        if (e) ctx.lineTo(size - chip, size * .55);
        ctx.lineTo(size, size - se);
        ctx.lineTo(size - se, size);
        if (s) ctx.lineTo(size * .45, size - chip);
        ctx.lineTo(sw, size);
        ctx.lineTo(0, size - sw);
        if (w) ctx.lineTo(chip, size * .48);
        ctx.lineTo(0, nw);
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(stone, col * sourceSize, row * sourceSize, sourceSize, sourceSize, 0, 0, size, size);
        // The lip and the shaded face are both inside the impassable cell.
        ctx.fillStyle = 'rgba(181,188,191,.27)';
        if (n) ctx.fillRect(0, 0, size, 2);
        if (w) ctx.fillRect(0, 0, 2, size);
        ctx.fillStyle = 'rgba(12,15,19,.58)';
        if (s) ctx.fillRect(0, size - 7, size, 7);
        if (e) ctx.fillRect(size - 4, 0, 4, size);
        ctx.restore();
      }
    }
  }
  const texture = Texture.from(atlas);
  for (let mask = 0; mask < 16; mask++) {
    for (let row = 0; row < PATCHES; row++) {
      for (let col = 0; col < PATCHES; col++) {
        const x = (mask % 4) * BLOCK_SIZE + col * PATCH_SIZE;
        const y = Math.floor(mask / 4) * BLOCK_SIZE + row * PATCH_SIZE;
        rockFrames.push(new Texture({ source: texture.source, frame: new Rectangle(x, y, PATCH_SIZE, PATCH_SIZE) }));
      }
    }
  }
}
