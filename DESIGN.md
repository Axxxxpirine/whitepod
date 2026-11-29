# Design System — Whitepod

**Direction name:** Mission Console
**World asset extension:** overhead lunar industry
**Approved:** 2026-11-29 (Joey; replaces Architect's Drawing Board, approved 2026-04-16)
**Spec:** `docs/superpowers/specs/2026-11-29-ui-overhaul-design.md`
**Mockups:** `docs/superpowers/specs/2026-11-29-ui-overhaul-mockups/console-full-screen.html` (theme A) and `world-connections.html`

## Product context

- **What this is:** grid-based industrial automation game. The player is an architect of a living automated system: belts, buildings, energy networks, fog-of-war exploration.
- **Who it's for:** systems-thinkers who sit with the game for long focused sessions (Factorio / Satisfactory / Shapez 2 audience).
- **Category:** 2D RTS-hybrid factory automation sim.
- **Differentiation:** every competitor looks like a grimy industrial world (muddy browns, rivets, orange rust). Whitepod is a mission control desk on the Moon: dark, technical, reassuring, one phosphor accent. A screenshot should read immediately as "not Factorio".

## Aesthetic direction

- **Direction:** Mission Console. A 1970s-style mission control desk: warm dark-grey metal panels, small black "screens" where important numbers glow phosphor green, physical-looking buttons and key caps, indicator lights.
- **The map stays the star.** The console frames it and never covers it with effects: no scanlines or noise over the map, no glowing text that blurs.
- **Mood:** solid, calm, legible at a glance. The world animates; the console stays calm.
- **Fully dark.** No light mode.
- **Anti-goals:** rust orange, grime, brown palette, heavy industrial clutter; map elements that look like a schematic over the art; raw hex values or arbitrary text sizes in components; low-contrast grey on grey.

## Color

Source of truth: `src/design/tokens.ts`, mirrored by the `@theme` block of `src/index.css` and kept in sync by `src/design/tokens.test.ts`. Pixi reads the same tokens (`PIXI`, `PIXI_WORLD`).

| Token | Hex | Role |
|---|---|---|
| `console` | `#1E1D1A` | Panel body |
| `console-raised` | `#2A2925` | Buttons, slots, key caps, raised controls |
| `screen` | `#0B0F0C` | Recessed readouts (numbers, bars, minimap well) |
| `line` | `#3B3934` | Dividers, inner panel edge |
| `ink` | `#E9E4D4` | Primary text (warm off-white, never pure white) |
| `ink-muted` | `#9C9786` | Secondary text, labels |
| `ink-faint` | `#6A665B` | Hotkey numbers, disabled |
| `phosphor` | `#8DFFB0` | The single accent: active, running, selected, progress, input ports, energy |
| `phosphor-dim` | `#4CBF73` | Pressed state, bar segment edge |
| `amber` | `#FFB547` | Warnings: no power, input missing, belt saturated, night coming |
| `red` | `#FF5D4D` | Blocked, errors, delete |
| `bg` | `#0B0D10` | Page and canvas background, stops of the start screen fog (`--fog-vignette`) |
| `gridTile` | `#181A1F` | Dry ground tile of the world |

The old light-theme tokens (`surface`, `surface2`, `border`, `accent`, `accentWarm`, `ok`, `error`, `gridLine`) are gone; `src/design/styleGuard.test.ts` fails on any of their class names.

**World tokens** (`DESIGN_TOKENS.world`, read by Pixi through `PIXI_WORLD`): `beltBed`, `beltRail`, `beltRailHighlight`, `beltFastTrim`, `cableSheath`, `cableHighlight` (the sheath's lit edge, a notch above `beltRailHighlight`), `plugBody`, `water` (open water tiles), `materialLight` (the cyan of the sprites' data strips, as a tint), plus the shared `shadow` (offset 3/5, blur 4, alpha 0.55) and `labelZoomMin` 0.75.

**Rules.** Phosphor is the only accent and means "on / good / here". Amber and red are reserved for problems. Never two accents competing in one element. Output ports use `ink`, input ports `phosphor`.

**Cyan in the kept sprites.** The building sprites carry cyan light strips and painted port openings (cyan frame = input, ivory = output). They stay and count as the world's material light. Phosphor is reserved for signals drawn over the world (lights, selection, pulses, preview) and for the interface.

## Typography

Two families only (Share Tech Mono and IBM Plex Sans Condensed), loaded from Google Fonts in `index.html`. No serif, no small caps.

| Role | Font | Size at 100 % |
|---|---|---|
| Titles (panel, building, goal) | **Share Tech Mono**, uppercase, tracked +0.06em | `title` 26 px (`tip-title` 23 px for tooltips) |
| Numbers, readouts, hotkeys, coordinates | **Share Tech Mono** (monospaced, digits never jump) | `data` 21 px, `data-xl` 28 px |
| Body, buttons, list rows | **IBM Plex Sans Condensed** 400-700 | `body` 18 px |
| Kickers / section labels | IBM Plex Sans Condensed 600, uppercase, tracked +0.14em, small phosphor square before | `kicker` 14 px |
| Captions, secondary lines | IBM Plex Sans Condensed | `caption` 15 px, `small` 16 px |

**Floor.** No text below 14 px anywhere, whatever the UI scale. Every type token is written `--text-<name>: max(14px, <px/16>rem)`, so it never computes below 14 px; the test checks the tokens, not raw rem values. All other sizes are in `rem` so the UI size setting scales them. Digits are always monospaced.

## Spacing

- **Base unit:** 4 px, written in `rem`.
- **Scale:** `4 8 12 16 24 32 48`. No values between.
- **Panel widths** (`--spacing-*`, so `w-<name>` utilities, in rem): `status-panel` 23.75 (380 px), `goal` 22.75, `inspector` 21.5, `help` 15.5, `dev` 18.75, `tooltip` 21, and `slot` 4.375 (side of a build-bar slot, a square: `size-slot`).

## Shape, depth, texture, motion

- **Radius:** 2 px on panels and controls; circles only for lights.
- **Panels:** 1 px black outline, 1 px lighter inner top edge, soft drop shadow, a very faint horizontal grain on the panel surface only (never over the map).
- **Elevation tokens** (`--shadow-*`, mirrored by `DESIGN_TOKENS.elevation`): `panel`, `raised` (buttons, slots), `well` (recessed readouts), `glow` (phosphor text), `slotActive` (active build-bar slot), `toolMode` (tool indicator ring), `--grain-panel` (the grain). No raw shadow value in a component.
- **Backdrop tokens** (start screen): `--texture-regolith` (the terrain texture over `screen`) and `--fog-vignette` (a radial fog built from `bg`), exposed as `bg-regolith` and `bg-fog`.
- **Layers** (`--z-*`, `z-hud` / `z-screen` / `z-dialog`): `hud` 10 < `screen` 60 < `dialog` 70; a dialog sits above every screen.
- **Controls look physical:** buttons and slots have a 3 px darker bottom edge; key caps are drawn as keys (`Échap`, `Espace`, `WASD`, mouse buttons).
- **Readouts** sit in recessed `screen` wells; phosphor text gets a subtle glow, kept small enough not to blur.
- **Progress bars** are segmented phosphor on a `screen` well.
- **Motion:** hover 80 ms, popovers 120 ms, panels 160 ms, ease-out; no springs or bounces. Running lights breathe (2.4 s); warning lights blink (0.9 s, stepped).
- **Icons:** `lucide-react`, stroke 1.8, colour of surrounding text, phosphor only when active.

## UI size

Setting "Taille de l'interface": 80 % to 130 % in 10 % steps, default 100 %, stored with the other settings. Applied by scaling the root font size (`html { font-size: calc(16px * var(--ui-scale, 1)); }`); every UI dimension is in `rem`. Map rendering is not affected.

On small screens (minimum supported width 1366 px) the effective scale is `min(chosen scale, fit scale)`, where the fit scale is the largest scale at which every zone fits without overlapping. Text never drops below 14 px.

## Architecture: three levels plus the world

A level only uses the levels below it.

- **Level 0, tokens:** `src/design/tokens.ts` and the `@theme` block of `src/index.css`: colours, type scale, spacing, radius, elevation, motion, world tokens (belt, cable, plug and shadow values read by Pixi).
- **Level 1, primitives** (`src/components/ui/`): surfaces (`Panel`, `Screen`, `Divider`), text (`Kicker`, `Title`, `Readout`), controls (`Button`, `Key`, `Toggle`, `Slider`, `Select`, `TextInput`), status (`Light`, `StatusTag`, `ProgressBar`), build (`Slot`), overlays (`Tooltip`, `Toast`, `Dialog`), `Icon`. Components carry no raw colours, sizes or one-off styles.
  - `Panel`: variants `default`, `floating`, `dev`, plus an `elevated` flag (`console-raised` fill for a panel nested in another) and an optional `arrow`. `Readout`: sizes `small` / `data` / `dataXl`, tones `default` / `phosphor` / `amber` / `red`. `Light`: states `ok` (phosphor, breathes), `warn` (amber, blinks), `error` (red), `off`. `Slot`: idle, active, locked, unaffordable. `ProgressBar`: tones phosphor / amber / red. `Dialog`: one modal host (`requestDialog`), above every screen.
- **Level 2, composites** (`src/components/hud/` and screens), built only from primitives: readouts, minimap frame, goal card, build bar, tool chip, help card, inspector, dev panel, settings menu, toasts, start screen.
- **World layer** (`src/game/renderer/`): belts, ports, cables, status lights, selection, placement preview, shadows, all from the same tokens and one shared light.

## Layout

- **Approach:** the layout is unchanged by the overhaul. HUD pinned to screen edges, never floating over the centre of the play field.
- **Zones:** resources, energy and clock top-left; minimap and goal top-right; build bar bottom-centre; tool and help bottom-left; dev tools and settings bottom-right; the selected-building panel anchored under the building.

## World layer

- **Belts:** metal chassis with side rails and rivets, rollers that scroll only while the run carries items (one speed per tier), rounded corners, end caps; fast belts get a distinct rail trim; saturated runs are tinted amber.
- **Ports:** the sprites already carry painted openings, so no plate is drawn over them. A small light sits on each connected opening: `phosphor` for an input, `ink` for an output.
- **Energy links:** a cable lying on the ground (`cableSheath`, lit edge `cableHighlight`) with a plug at each end, just outside each footprint, and a phosphor pulse travelling along it in the link tool. Cables sit under buildings and belts; a link between touching footprints shows its plug over the sprites on the shared edge, and its pulse crosses it from centre to centre.
- **Machine status:** breathing phosphor = running; steady amber = waiting for input; blinking amber with a tag = unpowered or exhausted deposit; red with a tag = bad input or blocked output; off = idle.
- **Map text:** status tags and cost labels are drawn at a constant screen size (at least 14 px, times the UI scale) and hidden below a zoom of 0.75.
- **Selection:** phosphor corner brackets. **Placement preview:** phosphor outline and tinted ghost, obstructing tiles in red.
- **Shadows:** one direction and softness for buildings, belts, cables, plugs and items, drawn by Pixi (offset 3/5 px, blur 4, alpha 0.55); bitmaps stay shadowless. Each object gets a soft black silhouette baked once (drawn pieces: nested outlines; bitmaps: shifted copies added up), in a shadow layer under its objects that the shared light shifts and fades. No filter runs per frame.
- **Terrain and overlays:** ground `gridTile`, water `water` (world token); grid lines in `line`, night in `screen`, the watchtower reveal preview in `phosphor`. The Mk2 extractor reuses the extractor art tinted `materialLight`, the cyan of the sprites' data strips.

## Enforcement

- `src/design/tokens.test.ts` keeps the TypeScript tokens and the CSS variables in sync and checks the 14 px type floor.
- `src/design/styleGuard.test.ts` fails if a file under `src/components/` other than the primitives and the catalogue holds a raw hex colour, an arbitrary pixel text size or an arbitrary colour class, and, in every component file including the primitives, if it uses a legacy token class (`bg-surface`, `border-border`, `text-accent`, `text-ok`, `bg-bg`, `label`, `panel-title`...) or puts a raw `rgba(`/`rgb(`/hex colour inside an arbitrary-value class. The legacy allowlist is empty and asserted so.
- A dev catalogue page shows every primitive in every state.

## World asset direction — overhead lunar industry

**Camera language:** Straight overhead. The catalog determines the machine footprint and the position and orientation of each belt socket. Building sprites turn with their ports in quarter turns. Resource silhouettes read at belt, deposit and inventory sizes. Dust extends across the plain. Basalt uses a continuous fracture pattern, with a lip only on the exposed edges of impassable rock cells.

**Asset generation:** building, resource, and terrain decal bitmaps may be generated through Codex image generation / ChatGPT Image 2. Use flat chroma-key backgrounds for source images, remove the key to RGBA PNG locally, and keep source sheets under `public/sprites/rts/sources/` when they document the pipeline.

**Material language:** matte graphite metal, ceramic technical panels, smoked glass, ivory markings, cold cyan data strips, and rare amber extraction or warning details. Never bake cast shadows into generated assets; shadows belong in Pixi so every sprite shares the same deterministic world lighting.

**Sprite contract:** generated building sprites live under `public/sprites/rts/buildings/`, resource sprites under `public/sprites/rts/resources/`, and the two lunar surface textures under `public/sprites/terrain/`. The TypeScript sprite manifest is the source of truth for path, footprint, anchor, display height, and generated/procedural status.

**Implementation constraint:** the building catalog remains the source of truth for gameplay footprint and ports. The sprite fills its catalog footprint. Inputs have cyan guides and outputs have ivory guides.

## Decisions log

| Date | Decision | Rationale |
|---|---|---|
| 2026-04-16 | Initial design system created | Synthesis of automation-sim category research + first-principles take that the name "Whitepod" argues against the genre's grimy palette. Approved variant A (Stitch). *(Superseded 2026-11-29 by Mission Console.)* |
| 2026-04-16 | Drop `--color-accent-violet` token | Violet is listed as a category anti-pattern ("AI-slop"). Merger & watchtower re-mapped to `--color-ink-muted`; icon + hotkey badge still carry identity. *(Superseded 2026-11-29 by Mission Console.)* |
| 2026-04-16 | Re-add Google Fonts link in `index.html` | Without it, every font variable silently degrades to system fallbacks (Georgia for headings, system-ui for body, SFMono for data), breaking the "headings MUST be Newsreader" anti-pattern rule. Kept Google Fonts over `@fontsource` to avoid adding a dependency. *(Superseded 2026-11-29 by Mission Console.)* |
| 2026-04-16 | Align grid tokens to DESIGN.md values | `--color-grid-tile` and `--color-grid-line` had drifted in tokens.ts/index.css to brighter values. Reverted to `#181A1F` / `#2A3038`. Dropped unused `--color-grid-tile-rock`. *(Superseded 2026-11-29 by Mission Console.)* |
| 2026-05-08 | Add RTS Field Model world asset extension | The game keeps rectangular 2D gameplay but upgrades world assets to generated 3/4 RTS-hybrid sprites. This preserves engine predictability while making the play field more dimensional and screenshot-legible. *(Camera since changed to straight overhead, see the entries of 2026-11-28.)* |
| 2026-11-23 | Page root back to 16px; HUD utilities follow the scale | The root was 14px, so every rem utility rendered at 87.5% of the type and spacing scale (labels at 10.5px, the 4px unit at 3.5px). Root is 16px with a 14px body; 6px and 10px paddings and gaps became 4px and 8px, 10px captions 11px, and `transition-*` utilities default to the 80ms hover duration. The top-left readout is capped at the 380px panel width. *(Superseded 2026-11-29 by Mission Console.)* |
| 2026-11-23 | Port markers: input cyan, output ivory | Outputs were amber next to cyan inputs, against "never both at once"; amber stays the colour of warnings (saturated belt, exhausted deposit, low charge). *(Superseded 2026-11-29 by Mission Console.)* |
| 2026-11-23 | Power links at rest: cyan 1px dashes at 35% | They were `--border` at 40%, invisible on the ground. Energy lines are cyan by this document; link mode keeps the 2px line at 95%. *(Superseded 2026-11-29 by Mission Console.)* |
| 2026-11-23 | Numbers: decimal comma, stored energy in clock hours | The interface is in French ("6,7/min"). The engine counts one energy hour per day-night cycle while the clock counts 24: reserves are printed × 24 (a basic battery reads 240 kWh), so they agree with the clock. Approved by Joey; display only, balance unchanged. |
| 2026-11-23 | Building tool stays in hand after a placement; Delete removes the selection | Buildings are placed in series like belts and links, until Escape. Approved by Joey. Delete and Backspace do what the trash button of the selected building's panel does. |
| 2026-11-23 | Variant mark in the toolbar | A variant that shares the art of its slot (extractor mk2, fuel cell, splitter, fast belt) shows an 11px line icon (cyan at the time, phosphor since Mission Console) in the slot's lower-left corner while it is in hand, until each has art of its own. |
| 2026-11-23 | Dev tools stay visible in every mode | Time slider, ×20 speed, scenario generator, console and bots remain available to all players, campaign included. Decided by Joey when asked (the alternatives were a settings toggle, hiding them in campaign, or dev builds only). |
| 2026-11-28 | Use overhead art for extractors and converters | Joey approved the ivory drill collar and the ceramic vessel with a side radiator. Belt openings meet the middle of each connected face and turn with the machine. |
| 2026-11-28 | Extend overhead art across the playfield | Joey requested the full visual set in the approved machine style. Distinct silhouettes identify buildings and materials, with belt ports aligned to the gameplay grid. |
| 2026-11-29 | Tie basalt ridges to impassable rock cells | Joey approved a clear starting plain, flat collection sites and occasional detours. Rock faces end inside the blocked footprint. The build preview marks obstructing tiles. |
| 2026-11-29 | Replace Architect's Drawing Board with Mission Console | Joey approved the fully dark Mission Console direction (spec `docs/superpowers/specs/2026-11-29-ui-overhaul-design.md`, section 2): text at 18 px body with a 14 px floor, two font families, a three-level design system and map elements drawn as objects of the world. Rejected: a light ivory panel direction, Orbital Signage, Habitat. |
| 2026-11-29 | Inspector placement: flips above, clamped to the viewport | Approved by Joey on 2026-11-29 (taken during execution under the approved spec). The selected-building panel is anchored to the building; when it would run off the bottom it flips above it, and it is always clamped inside the viewport, so it never covers the HUD zones nor leaves the screen. |
| 2026-11-29 | DEV tools: collapsed dock with popovers | Approved by Joey on 2026-11-29 (taken during execution under the approved spec). The dev tools (time, speed, scenarios, console, bots) fold into a collapsed dock at the bottom-right that opens popovers, instead of a permanent panel. They stay available in every mode (see 2026-11-23). |
| 2026-11-29 | Legacy tokens and old fonts removed | Cleanup of the overhaul: `surface`, `surface2`, `border`, `accent`, `accentWarm`, `ok`, `error`, `gridLine`, Newsreader, Space Grotesk, Geist and Geist Mono are gone. `bg` (page, canvas, fog) and `gridTile` (terrain) stay. Elevation tokens `slotActive` and `toolMode` replace raw shadows in components. Approved by Joey on 2026-11-29. |

---

**AI agents: always read this file before making any visual/UI change. Flag any code that doesn't match these tokens. Do not deviate without explicit user approval logged in the decisions table above.**
