import { BitmapText, Container, type Application } from 'pixi.js';
import { describe, expect, it, vi } from 'vitest';
import { GameEngine } from '@/game/engine/GameEngine';
import { TILE_SIZE } from '@/game/constants';
import { WorldLabelRenderer, type MachineLabel } from '@/game/renderer/world/WorldLabelRenderer';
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
  return { ...actual, BitmapText: FakeBitmapText, BitmapFont: { ...actual.BitmapFont, install: vi.fn() } };
});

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

  it('sizes the font from the caption token times the interface scale', () => {
    const scale = { value: 1.2 };
    const { renderer, texts } = setup(1, scale);
    renderer.render();
    expect(texts()[0].style.fontSize).toBeCloseTo(DESIGN_TOKENS.type.caption.px * 1.2);
    scale.value = 0.8;
    renderer.render();
    expect(texts()[0].style.fontSize).toBeCloseTo(DESIGN_TOKENS.type.caption.px * 0.8);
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
});
