import { BitmapFont, BitmapText, Container, Graphics, Sprite, Texture, type Application } from 'pixi.js';
import type { GameEngine } from '../../engine/GameEngine';
import { MACHINE_LIGHT_COLOR } from '../../ui/machineStatus';
import { scaledTextPx } from '../../ui/uiScale';
import { createWorldLayer } from '../worldLayer';
import { DESIGN_TOKENS, PIXI, PIXI_WORLD } from '@/design/tokens';

/** A machine that has something to say, in world pixels (top centre of its footprint). */
export interface MachineLabel {
  id: number;
  x: number;
  y: number;
  tag: string;
  /** `info` is a plain note (no status light), like the placement cost. */
  light: 'warn' | 'error' | 'info';
}

const FONT_NAME = 'WhitepodMapTag';
const FONT_FAMILY = DESIGN_TOKENS.fontFamily.sans;
const FONT_WEIGHT = '500';
// Glyphs are baked big and scaled down: sharp at every interface scale.
const FONT_BAKE_PX = 40;
const FONT_CHARS = [['a', 'z'], ['A', 'Z'], ['0', '9'], ' .,:;!?\'’-–/()%+éèêëàâçùûôîïÉÈÀÇ'];

// Screen px at 100 % interface scale; they follow the scale like the HUD's rem spacing.
const PAD_X = 6;
const PAD_Y = 3;
const GAP = 5;
const LIGHT_RADIUS = 3;
const LIFT = 6;
const LABEL_TEXT_COLOR: Record<MachineLabel['light'], number> = {
  warn: PIXI.amber,
  error: PIXI.red,
  info: PIXI.ink,
};

let fontInstalled = false;
/** Bumped each time the font is baked again: views built on the old one are rebuilt. */
let fontGeneration = 0;

function bakeFont(): void {
  if (fontInstalled) BitmapFont.uninstall(FONT_NAME);
  BitmapFont.install({
    name: FONT_NAME,
    style: { fontFamily: FONT_FAMILY, fontSize: FONT_BAKE_PX, fill: 0xffffff, fontWeight: FONT_WEIGHT },
    chars: FONT_CHARS,
  });
  fontInstalled = true;
  fontGeneration++;
}

/**
 * Bakes the glyphs on first use. If the web font is not there yet the first
 * bake uses the fallback, so the exact weight is loaded and baked again once.
 */
function ensureFont(): void {
  if (fontInstalled) return;
  const fonts = typeof document === 'undefined' ? undefined : document.fonts;
  const spec = `${FONT_WEIGHT} ${FONT_BAKE_PX}px ${FONT_FAMILY}`;
  const alreadyLoaded = !!fonts && fonts.check(spec);
  bakeFont();
  if (!fonts || alreadyLoaded) return;
  void fonts.load(spec).then(bakeFont, () => {});
}

/** Test seam: forget the baked font. */
export function resetLabelFontForTests(): void {
  fontInstalled = false;
  fontGeneration = 0;
}

interface LabelView {
  root: Container;
  background: Sprite;
  light: Graphics;
  text: BitmapText;
  tag: string;
  fontSize: number;
  scale: number;
}

/**
 * Words above machines that need attention, drawn like the StatusTag of the
 * interface. They keep one size on screen whatever the zoom, and disappear when
 * zoomed too far out to read.
 */
export class WorldLabelRenderer {
  private readonly layer: Container;
  private readonly views = new Map<number, LabelView>();
  private readonly pool: LabelView[] = [];
  private readonly seen = new Set<number>();
  private builtOn = -1;

  private readonly engine: GameEngine;
  private readonly getLabels: () => readonly MachineLabel[];
  private readonly getUiScale: () => number;

  constructor(
    app: Application,
    engine: GameEngine,
    getLabels: () => readonly MachineLabel[],
    getUiScale: () => number,
  ) {
    this.engine = engine;
    this.getLabels = getLabels;
    this.getUiScale = getUiScale;
    this.layer = createWorldLayer();
    app.stage.addChild(this.layer);
  }

  render(): void {
    const { viewport } = this.engine;
    const show = viewport.zoom >= PIXI_WORLD.labelZoomMin;
    this.layer.visible = show;
    if (!show) return;

    ensureFont();
    if (fontGeneration !== this.builtOn) this.dropViews();
    this.layer.x = -viewport.centerX * viewport.zoom + viewport.screenWidth / 2;
    this.layer.y = -viewport.centerY * viewport.zoom + viewport.screenHeight / 2;
    this.layer.scale.set(viewport.zoom);

    const scale = this.getUiScale();
    // Floored at 14 px like every text of the interface.
    const fontSize = scaledTextPx(DESIGN_TOKENS.type.caption.px, scale);
    this.seen.clear();
    for (const label of this.getLabels()) {
      this.seen.add(label.id);
      let view = this.views.get(label.id);
      if (!view) {
        view = this.acquire();
        this.layer.addChild(view.root);
        this.views.set(label.id, view);
      }
      this.layout(view, label, fontSize, scale);
      view.root.scale.set(1 / viewport.zoom);
      view.root.position.set(label.x, label.y - (LIFT * scale) / viewport.zoom);
      view.root.visible = true;
    }

    for (const [id, view] of this.views) {
      if (this.seen.has(id)) continue;
      this.layer.removeChild(view.root);
      view.root.visible = false;
      this.pool.push(view);
      this.views.delete(id);
    }
  }

  /** The font was baked again: build the texts anew so they pick up the new glyphs. */
  private dropViews(): void {
    for (const view of this.views.values()) view.root.destroy({ children: true });
    for (const view of this.pool) view.root.destroy({ children: true });
    this.views.clear();
    this.pool.length = 0;
    this.builtOn = fontGeneration;
  }

  private layout(view: LabelView, label: MachineLabel, fontSize: number, scale: number): void {
    const color = LABEL_TEXT_COLOR[label.light];
    if (view.tag === label.tag && view.fontSize === fontSize && view.scale === scale && view.text.tint === color) return;
    view.tag = label.tag;
    view.fontSize = fontSize;
    view.scale = scale;
    view.text.text = label.tag;
    view.text.style.fontSize = fontSize;
    view.text.tint = color;
    const hasLight = label.light !== 'info';
    view.light.visible = hasLight;
    if (label.light !== 'info') view.light.tint = MACHINE_LIGHT_COLOR[label.light];

    const padX = PAD_X * scale;
    const padY = PAD_Y * scale;
    const radius = LIGHT_RADIUS * scale;
    const lightWidth = hasLight ? radius * 2 : 0;
    const gap = hasLight ? GAP * scale : 0;
    const textWidth = view.text.width;
    const textHeight = view.text.height;
    const width = padX * 2 + lightWidth + gap + textWidth;
    const height = padY * 2 + textHeight;
    view.background.width = width;
    view.background.height = height;
    view.light.scale.set(scale);
    view.light.position.set(padX + radius, height / 2);
    view.text.position.set(padX + lightWidth + gap, padY);
    // Bottom centre of the tag sits on the point above the machine.
    view.root.pivot.set(width / 2, height);
  }

  private acquire(): LabelView {
    const pooled = this.pool.pop();
    if (pooled) return pooled;
    ensureFont();
    const root = new Container();
    const background = new Sprite(Texture.WHITE);
    background.tint = PIXI.console;
    const light = new Graphics().circle(0, 0, LIGHT_RADIUS).fill({ color: 0xffffff });
    const text = new BitmapText({ text: '', style: { fontFamily: FONT_NAME, fontSize: DESIGN_TOKENS.type.caption.px } });
    root.addChild(background, light, text);
    return { root, background, light, text, tag: '', fontSize: 0, scale: 0 };
  }

  destroy(): void {
    this.layer.destroy({ children: true });
    for (const view of this.pool) view.root.destroy({ children: true });
    this.pool.length = 0;
    this.views.clear();
  }
}
