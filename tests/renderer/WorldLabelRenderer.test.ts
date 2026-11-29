import { BitmapText, Container, type Application } from 'pixi.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GameEngine } from '@/game/engine/GameEngine';
import { TILE_SIZE } from '@/game/constants';
import { WorldLabelRenderer, resetLabelFontForTests, type MachineLabel } from '@/game/renderer/world/WorldLabelRenderer';
import { BitmapFont } from 'pixi.js';
import { DESIGN_TOKENS } from '@/design/tokens';

// jsdom has no 2D canvas to bake a bitmap font on, nor to measure it.
vi.mock('pixi.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('pixi.js')>();
  class FakeBitmapText extends actual.Container {
    text: string;
    style: { fontSize: number };
    constructor(opts: { text: string; style: { fontSize: number } }) {
      super();
      this.text = opts.text;
      this.style = opts.style;
    }
  }
  return { ...actual, BitmapText: FakeBitmapText, BitmapFont: { ...actual.BitmapFont, install: vi.fn(), uninstall: vi.fn() } };
});

afterEach(() => {
  resetLabelFontForTests();
  vi.mocked(BitmapFont.install).mockClear();
  vi.mocked(BitmapFont.uninstall).mockClear();
  Reflect.deleteProperty(document, 'fonts');
});

function stubFonts(loaded: boolean) {
  let finish!: () => void;
  const load = vi.fn(() => new Promise<unknown[]>((resolve) => { finish = () => resolve([]); }));
  Object.defineProperty(document, 'fonts', { configurable: true, value: { check: () => loaded, load } });
  return { load, finish: () => finish() };
}

const LABELS: MachineLabel[] = [{ id: 1, x: 6 * TILE_SIZE, y: 4 * TILE_SIZE, tag: 'Sans énergie', light: 'warn' }];

function setup(zoom: number, uiScale = { value: 1 }, labels = LABELS) {
  const engine = new GameEngine(800, 600);
  engine.viewport.zoom = zoom;
  const stage = new Container();
  const renderer = new WorldLabelRenderer({ stage } as unknown as Application, engine, () => labels, () => uiScale.value);
  const texts = () => {
    const found: BitmapText[] = [];
    const walk = (node: Container) => {
      for (const child of node.children) {
        if (child instanceof BitmapText) found.push(child);
        else if (child instanceof Container) walk(child);
      }
    };
    walk(stage);
    return found;
  };
  return { renderer, stage, texts, layer: stage.children[0] as Container };
}

describe('WorldLabelRenderer', () => {
  it('hides every label below the label zoom threshold', () => {
    const { renderer, layer } = setup(0.5);
    renderer.render();
    expect(layer.visible).toBe(false);
    renderer.destroy();
  });

  it('shows the tag of a machine at normal zoom', () => {
    const { renderer, layer, texts } = setup(1);
    renderer.render();
    expect(layer.visible).toBe(true);
    expect(texts().map((t) => t.text)).toEqual(['Sans énergie']);
    renderer.destroy();
  });

  it('keeps a constant screen size by undoing the zoom on each label', () => {
    const { renderer, layer } = setup(1.5);
    renderer.render();
    const label = layer.children[0] as Container;
    expect(label.scale.x).toBeCloseTo(1 / 1.5);
    renderer.destroy();
  });

  it('sizes the font from the caption token times the interface scale, never under 14 px', () => {
    const scale = { value: 1.2 };
    const { renderer, texts } = setup(1, scale);
    renderer.render();
    expect(texts()[0].style.fontSize).toBeCloseTo(DESIGN_TOKENS.type.caption.px * 1.2);
    scale.value = 0.8;
    renderer.render();
    // 15 px × 0.8 = 12 px: floored like the CSS max(14px, …).
    expect(texts()[0].style.fontSize).toBe(14);
    renderer.destroy();
  });

  it('scales the padding, light and lift with the interface scale', () => {
    const scale = { value: 1 };
    const { renderer, layer } = setup(2, scale);
    const geometry = () => {
      renderer.render();
      const root = layer.children[0] as Container;
      const [background, light, text] = root.children;
      return { width: background.width, textX: text.x, textY: text.y, light: light.scale.x, y: root.y };
    };
    const at1 = geometry();
    scale.value = 1.3;
    const at13 = geometry();
    // The fake text has no size: the box is padding, light and gap only.
    expect(at13.width).toBeCloseTo(at1.width * 1.3);
    expect(at13.textX).toBeCloseTo(at1.textX * 1.3);
    expect(at13.textY).toBeCloseTo(at1.textY * 1.3);
    expect(at13.light).toBeCloseTo(1.3);
    // Lift in screen px, undone by the zoom: 6 px × 1.3 / 2 above the point.
    expect(LABELS[0].y - at13.y).toBeCloseTo((6 * 1.3) / 2);
    expect(LABELS[0].y - at1.y).toBeCloseTo(6 / 2);
    renderer.destroy();
  });

  it('drops the labels of machines that no longer have a tag', () => {
    const labels = [...LABELS];
    const { renderer, layer } = setup(1, { value: 1 }, labels);
    renderer.render();
    expect(layer.children.filter((c) => c.visible)).toHaveLength(1);
    labels.length = 0;
    renderer.render();
    expect(layer.children.filter((c) => c.visible)).toHaveLength(0);
    renderer.destroy();
  });

  it('bakes the font from the sans token and weight, once', () => {
    const { renderer } = setup(1);
    renderer.render();
    renderer.render();
    expect(BitmapFont.install).toHaveBeenCalledTimes(1);
    const options = vi.mocked(BitmapFont.install).mock.calls[0][0] as { style: { fontFamily: string; fontWeight: string } };
    expect(options.style.fontFamily).toBe(DESIGN_TOKENS.fontFamily.sans);
    expect(options.style.fontWeight).toBe('500');
    renderer.destroy();
  });

  it('loads the exact weight and bakes again once the web font arrives', async () => {
    const fonts = stubFonts(false);
    const { renderer, texts } = setup(1);
    renderer.render();
    const before = texts()[0];
    expect(fonts.load).toHaveBeenCalledWith(`500 40px ${DESIGN_TOKENS.fontFamily.sans}`);
    fonts.finish();
    await Promise.resolve();
    await Promise.resolve();
    expect(BitmapFont.uninstall).toHaveBeenCalledTimes(1);
    expect(BitmapFont.install).toHaveBeenCalledTimes(2);
    renderer.render();
    expect(texts()).toHaveLength(1);
    expect(texts()[0]).not.toBe(before);
    renderer.destroy();
  });

  it('bakes once when the web font is already loaded', () => {
    const fonts = stubFonts(true);
    const { renderer } = setup(1);
    renderer.render();
    expect(fonts.load).not.toHaveBeenCalled();
    expect(BitmapFont.install).toHaveBeenCalledTimes(1);
    renderer.destroy();
  });
});
