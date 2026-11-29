// SINGLE SOURCE OF TRUTH mirrored by the @theme block in src/index.css.
// Change a color here AND there together. tokens.test.ts enforces the sync.

const hex = (s: `#${string}`) => ({
  css: s,
  pixi: Number.parseInt(s.slice(1), 16),
});

export const DESIGN_TOKENS = {
  color: {
    // Page background: canvas backdrop and the fog vignette stops.
    bg: hex('#0B0D10'),
    ink: hex('#E9E4D4'),
    inkMuted: hex('#9C9786'),
    // Mission Console roles (DESIGN.md).
    console: hex('#1E1D1A'),
    consoleRaised: hex('#2A2925'),
    screen: hex('#0B0F0C'),
    line: hex('#3B3934'),
    inkFaint: hex('#6A665B'),
    phosphor: hex('#8DFFB0'),
    phosphorDim: hex('#4CBF73'),
    amber: hex('#FFB547'),
    red: hex('#FF5D4D'),
    gridTile: hex('#181A1F'),
  },
  // Mirrored by --font-sans in src/index.css; the Pixi bitmap fonts bake from it.
  fontFamily: { sans: '"IBM Plex Sans Condensed", ui-sans-serif, system-ui, sans-serif' },
  // px at 100 % UI scale. CSS side: --text-<name>: max(14px, <px/16>rem), so the floor holds at any scale.
  type: {
    kicker: { px: 14, family: 'sans' },
    caption: { px: 15, family: 'sans' },
    small: { px: 16, family: 'sans' },
    body: { px: 18, family: 'sans' },
    data: { px: 21, family: 'mono' },
    tipTitle: { px: 23, family: 'mono' },
    title: { px: 26, family: 'mono' },
    dataXl: { px: 28, family: 'mono' },
  } satisfies Record<string, { px: number; family: 'mono' | 'sans' }>,
  uiScale: { min: 0.8, max: 1.3, step: 0.1, default: 1 },
  // Shared by the Pixi world layer (belts, cables, shadows).
  world: {
    shadow: { dx: 3, dy: 5, blur: 4, alpha: 0.55 },
    beltBed: hex('#121210'),
    beltRail: hex('#3B3933'),
    beltRailHighlight: hex('#6B675D'),
    beltFastTrim: hex('#8D877A'),
    cableSheath: hex('#161614'),
    // The sheath's lit edge: a notch above beltRailHighlight, so cables read on night regolith.
    cableHighlight: hex('#8D877A'),
    plugBody: hex('#4A473F'),
    // Terrain: open water tiles (dry ground is still `color.gridTile`, ledger ruling R3).
    water: hex('#123044'),
    // The cold cyan of the sprites' data strips, as a tint (the Mk2 extractor reuses the extractor art in it).
    materialLight: hex('#6EE7FF'),
    labelZoomMin: 0.75,
  },
  // Mirrored by --shadow-* / --grain-panel in src/index.css (tokens.test.ts enforces the sync).
  elevation: {
    panel: '0 0 0 1px #000, inset 0 1px 0 #3A3833, inset 0 0 0 1px #2F2D29, 0 8px 22px rgba(0, 0, 0, 0.5)',
    raised: 'inset 0 -3px 0 #151412, inset 0 0 0 1px #3D3B35',
    well: 'inset 0 0 0 1px #000, inset 0 0 18px rgba(141, 255, 176, 0.08)',
    glow: '0 0 6px rgba(141, 255, 176, 0.45)',
    // Active build-bar slot: phosphor ring + soft glow; tool-mode indicator: phosphor ring + drop.
    slotActive: 'inset 0 0 0 2px #8DFFB0, 0 0 12px rgba(141, 255, 176, 0.3)',
    toolMode: '0 0 0 2px #8DFFB0, 0 8px 20px rgba(0, 0, 0, 0.45)',
    grain: 'repeating-linear-gradient(0deg, rgba(0, 0, 0, 0.08) 0 1px, transparent 1px 3px)',
  },
  // Start screen backdrop, mirrored by --texture-regolith / --fog-vignette in src/index.css. Fog stops derive from --color-bg.
  backdrop: {
    regolith: "var(--color-screen) url('/sprites/terrain/regolith.webp') center / 480px",
    fog: 'radial-gradient(ellipse 62% 70% at 47% 50%, transparent 55%, color-mix(in srgb, var(--color-bg) 80%, transparent) 80%, color-mix(in srgb, var(--color-bg) 97%, transparent) 100%)',
  },
  // Stacking scale mirrored by --z-* in src/index.css. Legacy HUD/StartScreen values (z-10, z-[60]) adopt it in their tasks.
  layer: { hud: 10, screen: 60, dialog: 70 },
  // rem, mirrored by --spacing-<name> in src/index.css (Tailwind builds w-<name> from the spacing namespace).
  panelWidth: {
    statusPanel: 23.75,
    goal: 22.75,
    inspector: 21.5,
    help: 15.5,
    dev: 18.75,
    tooltip: 21,
    // Side of a build-bar slot (a square, so it is `size-slot`, not a panel width).
    slot: 4.375,
  },
  radius: { none: 0, sm: 2, md: 4, pill: 9999 },
  spacing: [4, 8, 12, 16, 24, 32, 48] as const,
  motion: {
    durations: { hover: 80, tab: 100, popover: 120, panel: 160 },
    easing: {
      out: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
      in: 'cubic-bezier(0.6, 0.0, 0.8, 0.2)',
      inout: 'cubic-bezier(0.4, 0.0, 0.2, 1)',
    },
  },
} as const;

type ColorKey = keyof typeof DESIGN_TOKENS.color;

export const PIXI = Object.fromEntries(
  (Object.entries(DESIGN_TOKENS.color) as [ColorKey, { css: string; pixi: number }][]).map(
    ([k, v]) => [k, v.pixi],
  ),
) as Record<ColorKey, number>;

type WorldColorKey =
  | 'beltBed'
  | 'beltRail'
  | 'beltRailHighlight'
  | 'beltFastTrim'
  | 'cableSheath'
  | 'cableHighlight'
  | 'plugBody'
  | 'water'
  | 'materialLight';

export const PIXI_WORLD = {
  ...(Object.fromEntries(
    (
      [
        'beltBed',
        'beltRail',
        'beltRailHighlight',
        'beltFastTrim',
        'cableSheath',
        'cableHighlight',
        'plugBody',
        'water',
        'materialLight',
      ] as const
    ).map((k) => [k, DESIGN_TOKENS.world[k].pixi]),
  ) as Record<WorldColorKey, number>),
  shadow: DESIGN_TOKENS.world.shadow,
  labelZoomMin: DESIGN_TOKENS.world.labelZoomMin,
};
