# UI/UX overhaul — "Mission Console" design

**Status:** draft for approval · **Date:** 2026-11-29 · **Requested by:** Joey · **Branch:** `feat/ui-overhaul`

Mockups (open in a browser from this folder, at 100 % zoom, on a screen at least 1600 px wide):

- [`2026-11-29-ui-overhaul-mockups/console-full-screen.html`](2026-11-29-ui-overhaul-mockups/console-full-screen.html): the whole game screen in the chosen direction, real sizes, animated map.
- [`2026-11-29-ui-overhaul-mockups/world-connections.html`](2026-11-29-ui-overhaul-mockups/world-connections.html): close-up of belts, ports, energy cables and status lights, next to a capture of today's rendering. It shows a port "mouth" plate drawn over the building; §7 replaces it with a light on the painted opening.

The full-screen file also holds the two rejected directions (B and C). Only theme `A` applies; the others are kept as a record of what was turned down.

---

## 1. Intent

Joey wants the whole look and feel of Whitepod rebuilt, apart from the recent assets (overhead building, resource and terrain art). He gave three reasons:

1. **Text is far too small.** Labels are 12 px and captions 11 px, set in small caps, so the actual letters are about 8 px tall. The HUD also uses four type families.
2. **No system.** Only five shared UI components exist (`src/components/ui/`). Everything else is styled case by case with Tailwind classes; `GameHUD.tsx` alone holds 616 lines. A change to one button never reaches the others.
3. **The map elements don't belong to the world.** Belts are drawn as thin blueprint outlines and energy links as dashed lines crossing the map, on top of illustrated, shaded buildings. Nothing rolls, nothing plugs in, nothing casts a shadow. Two styles sit on top of each other.

What he asked for: **a fully dark, space-themed art direction that suits the assets and is not a Factorio copy, readable at a glance, built as a categorised design system** so that changing one element changes every element of its category, and **map elements (belts, ports, links, animations) that are integrated into the world** rather than drawn over it.

## 2. Decisions taken with Joey

| Topic | Decision |
|---|---|
| Art direction | **New direction**, replacing "Architect's Drawing Board". Fully dark. Chosen among three dark directions: **A · Mission Console**. Rejected: a light ivory panel direction ("pas terrible"), B · Orbital Signage (colour per building family), C · Habitat (rounded, warm). |
| Text size | **L: 18 px body, ~25 px titles.** Rejected: 16 px and 21 px. |
| Screen layout | **Kept as it is today.** Same zones: resources/energy/clock top-left, minimap and goal top-right, build bar bottom-centre, tool + help bottom-left, dev tools + settings bottom-right, selected-building panel anchored under the building. Joey closed the "players get lost" topic: no reorganisation. |
| Map elements | **Integrated into the world**, as in `world-connections.html`: metal belt chassis with moving rollers, rounded corners, port mouths on buildings with a status light, energy cables lying on the ground with plugs and a travelling pulse, status lights on machines, one shared light and shadow. |
| Delivery | **One block** (approach A below): one branch, one final PR. |
| Smallest screen | **1366 px wide, with automatic reduction.** Below the width the layout needs, the UI scales itself down just enough for every zone to fit, never below the 14 px text floor. Larger screens get the chosen size. |

## 3. Goals, non-goals, anti-goals

**Goals**

- Every screen of the game (start screen, HUD, inspector, menus, toasts, dev tools) and every map overlay rebuilt in the Mission Console direction.
- No text below 14 px anywhere; body text 18 px at 100 % UI scale.
- A design system in three levels (tokens → primitives → composites, plus world elements) where components never carry raw colours, sizes or one-off styles.
- A "UI size" setting (80–130 %) in the settings menu, persisted.
- Belts, ports, cables, status lights, selection and placement preview drawn as objects of the world, consistent with the building sprites.

**Non-goals**

- No change of screen layout or navigation (see §2).
- No gameplay, balance or simulation change. Status lights and tags only display states the engine already exposes.
- No new building, resource or terrain art; existing sprites are kept as they are.
- No light theme.

**Anti-goals** (the overhaul fails if any of these happens, even if it "works")

- It reads as Factorio: rust orange, grime, brown palette, heavy industrial clutter.
- Map elements still look like a schematic on top of the art (thin vector outlines, floating dashed lines).
- A second set of ad hoc styles grows next to the system (raw hex values or arbitrary `text-[11px]` in components).
- The retro effect hurts readability: scanlines or noise over the map, glowing text that blurs, low-contrast grey on grey.
- Late-game performance drops below the roadmap target (≈ 2 000 buildings at 60 fps).

## 4. Constraints

- Stack unchanged: React 19, Zustand, PixiJS 8, Tailwind 4, Vite, Vitest. `lucide-react` stays the icon source.
- `DESIGN.md` is the source of truth for visual decisions. It is **rewritten** for Mission Console; the decision is logged in its "Decisions log".
- Tokens stay single-sourced: `src/design/tokens.ts`, mirrored by the `@theme` block of `src/index.css`, kept in sync by `src/design/tokens.test.ts`. Pixi renderers read the same tokens (`PIXI` export).
- Interface language is French; numbers keep the decimal comma and the energy-in-clock-hours display (see §9).
- Shared repository: never force-push a shared branch, rebase on `main`, commits in English, `npm run lint`, `npm run build` and `npm test -- --run` green before the PR.
- The repository rule says "keep PRs small". Joey chose a single PR for this overhaul (§5); the PR description must say so and why.
- Assets: generated bitmaps follow the existing pipeline (`DESIGN.md` "Asset generation", `scripts/sprites/`, sprite manifest in `src/game/ui/spritePaths.ts`). No shadows baked into bitmaps; Pixi draws shadows.

## 5. Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **A** | **One block**: one long branch where everything is rebuilt, merged once. | The game switches at once, never a mix of old and new. Large PR, hard to review; the branch drifts from `main` while the team keeps working. |
| B | Step by step, foundations first: tokens → primitives → HUD zone by zone → map → menus, each a small PR. | Reviewable, follows the repo rule; for a few days some zones are new and others old. |
| C | New UI built next to the old one behind a toggle, old one deleted at the end. | Live comparison; two UIs to maintain, every teammate change done twice. |

**Picked: A**, by Joey, so the game changes in one go. To keep A workable (my call):

- The branch is rebased on `main` often (at least at every working session), so conflicts stay small. `feat/ui-overhaul` is a personal branch: nobody else commits on it, and it is pushed with `--force-with-lease` after a rebase, which does not touch anyone else's work.
- History is built as atomic commits in the order of §8, so the PR can be reviewed commit by commit.
- The PR carries before/after screenshots of every screen and a link to this document.

## 6. Visual direction — Mission Console

A 1970s-style mission control desk: warm dark-grey metal panels, small black "screens" where important numbers glow phosphor green, physical-looking buttons and key caps, indicator lights. Solid, technical, reassuring. The map stays the star: the console frames it, it never covers it with effects.

### 6.1 Colour tokens (starting values, from the mockup)

| Token | Hex | Role |
|---|---|---|
| `console` | `#1E1D1A` | Panel body |
| `console-raised` | `#2A2925` | Buttons, slots, key caps, raised controls |
| `screen` | `#0B0F0C` | Recessed readouts (numbers, bars, minimap well) |
| `line` | `#3B3934` | Dividers, inner panel edge |
| `ink` | `#E9E4D4` | Primary text (warm off-white) |
| `ink-muted` | `#9C9786` | Secondary text, labels |
| `ink-faint` | `#6A665B` | Hotkey numbers, disabled |
| `phosphor` | `#8DFFB0` | The single accent: active, running, selected, progress, input ports, energy |
| `phosphor-dim` | `#4CBF73` | Pressed state, bar segments edge |
| `amber` | `#FFB547` | Warnings: no power, input missing, belt saturated, night coming |
| `red` | `#FF5D4D` | Blocked, errors, delete |

Rules: phosphor is the only accent and means "on / good / here". Amber and red are reserved for problems. Never two accents competing in one element. Output ports use `ink`, input ports `phosphor`.

**Cyan in the kept sprites** *(Claude's call)*: the building sprites already carry cyan light strips and painted port openings (cyan frame = input, ivory = output). They stay as they are and count as the world's material light, as in the mockup Joey approved. Phosphor is reserved for signals drawn over the world (lights, selection, pulses, preview) and for the interface. The extractor mk2 cyan tint in `BuildingRenderer.ts` may stay as a material cue.

### 6.2 Typography

| Role | Font | Size at 100 % |
|---|---|---|
| Titles (panel, building, goal) | **Share Tech Mono**, uppercase, tracked +0.06em | 26 px (tooltip title 23 px) |
| Numbers, readouts, hotkeys, coordinates | **Share Tech Mono** (monospaced, so digits never jump) | data 21 px, data-xl 28 px, small 18 px |
| Body, buttons, list rows | **IBM Plex Sans Condensed** 400–700 | 18 px |
| Kickers / section labels | IBM Plex Sans Condensed 600, uppercase, tracked +0.14em, small phosphor square before | 14 px |
| Captions, secondary lines | IBM Plex Sans Condensed | 15–16 px |

Two families only. Minimum size anywhere: 14 px, **whatever the UI scale** *(Claude's call)*: type tokens are written so they never compute below 14 px (for example `max(14px, …rem)`), and the enforcement test checks the tokens rather than raw rem values. All other sizes in `rem` so the UI size setting scales them.

### 6.3 Shape, depth, texture, motion

- **Radius** 2 px on panels and controls; circles only for lights.
- **Panels**: 1 px black outline, 1 px lighter inner top edge, soft drop shadow, a very faint horizontal grain on the panel surface only (never over the map).
- **Controls look physical**: buttons and slots have a 3 px darker bottom edge; key caps are drawn as keys (`Échap`, `Espace`, `WASD`, mouse buttons).
- **Readouts** sit in recessed `screen` wells; phosphor text gets a subtle glow, kept small enough not to blur.
- **Progress bars** are segmented phosphor on a `screen` well.
- **Motion**: hover 80 ms, popovers 120 ms, panels 160 ms, ease-out; no springs or bounces. Running lights breathe (2.4 s); warning lights blink (0.9 s, stepped). The world animates; the console stays calm.
- **Icons**: lucide, stroke 1.8, colour of surrounding text, phosphor only when active.

### 6.4 UI size setting

"Taille de l'interface" in the settings menu, 80 % to 130 % in 10 % steps, default 100 %. Stored with the other settings (`whitepod:settings`, bump the version with a migration that keeps volumes). Applied by scaling the root font size; every UI dimension is in `rem`. Map rendering is not affected.

**Automatic reduction for small screens** (Joey's decision, minimum supported width 1366 px): the effective scale is `min(chosen scale, fit scale)`, where the fit scale is the largest scale at which the bottom row (tool/help, build bar, dev/settings) and the side columns fit the window without overlapping. It is recomputed on resize. Text never drops below 14 px; if even that does not fit (narrower than 1366 px), overlap is accepted and not supported. Height: the layout must also fit a 1366 × 768 window at 100 %.

## 7. Design system architecture

Three UI levels plus the world layer. A level only uses the levels below it.

**Level 0 — Tokens** (`src/design/tokens.ts` + `src/index.css` `@theme`): colours above, type scale, spacing (4 px base: 4 8 12 16 24 32 48), radius, elevation (panel shadow, raised edge, glow), motion durations and easings, **world tokens** (belt, cable, port, light and shadow colours, shadow offset and blur) consumed by Pixi.

**Level 1 — Primitives** (`src/components/ui/`), each with its states documented:

| Category | Primitives |
|---|---|
| Surfaces | `Panel` (default, floating-with-arrow for anchored panels and tooltips, dev variant with dashed frame and `DEV` tag), `Screen` (recessed well), `Divider` |
| Text | `Kicker`, `Title`, `Readout` (number + unit, sizes sm/md/xl, tones default/phosphor/amber/red) |
| Controls | `Button` (primary, secondary, danger, icon), `Key` (key cap), `Toggle`, `Slider`, `Select`, `TextInput` |
| Status | `Light` (ok, warn, error, off), `StatusTag` (light + short text), `ProgressBar` (segmented) |
| Build | `Slot` (idle, hover, active, locked, unaffordable; hotkey, art or glyph, cost) |
| Overlays | `Tooltip`, `Toast`, `Dialog` (replaces the native `window.confirm` of `sessionPresentation.ts` and `window.alert` of `applyScenario.ts`; the calling code becomes asynchronous) *(Claude's call)* |
| Icon | `Icon` (lucide wrapper, stroke 1.8) |

**Level 2 — Composites** (`src/components/hud/` and screens), built only from primitives:
`ResourceReadout`, `EnergyReadout`, `ClockReadout` (with night warning), `MinimapFrame`, `GoalCard`, `BuildBar` + `BuildTooltip`, `ToolChip`, `HelpCard`, `CoordinatesChip`, `InspectorPanel` (hosts the content of `BuildingStatsPanel`, `BeltFlowStats`, `CostList`, `SelectedResourceTooltip`), `DevPanel` (bot controls, simulation time and speed, scenario generator, console, action export), `SettingsMenu`, `IdleSummaryToast`, `StartScreen`.

**Enforcement**

- A test (next to `tokens.test.ts`) fails if a file under `src/components/` other than the primitives contains a raw hex colour, an arbitrary pixel text size (`text-[NNpx]`) or an arbitrary colour class. Composites style through primitives and tokens only.
- A **catalogue page**, reachable in dev (for example `?catalog`), shows every primitive in every state and every composite with sample data. It is the place to check uniformity after any change.

**World layer** (`src/game/renderer/`), same tokens, same light:

| Element | Target look | Notes |
|---|---|---|
| Belts | Metal chassis with side rails and rivets, rollers, rounded outer corners with fanned rollers, end caps | Tileable textures on batched sprites (e.g. tiling sprites); the scroll is a texture offset, not a redraw. *(Claude's call)* Rollers scroll **only while the run carries items**, at one speed per tier (fast belts faster); empty or blocked runs are still. One shared offset per tier, so the per-frame cost does not grow with the number of belts. Fast belts get a distinct rail trim. Saturated runs get an amber tint, as today. |
| Items on belts | Existing resource sprites travelling on the belt, with a small shadow | Keep `BeltFlowAnimator` logic; restyle only. |
| Ports | The sprites already have painted openings: no plate drawn over them. A small light sits on each **connected** port opening: `phosphor` for input, `ink` for output *(Claude's call)* | Positions come from the catalogue ports, as today (`buildingPortMarkers.ts`). |
| Energy links | A cable lying on the ground with a plug at each end and a phosphor pulse travelling along it | Logical links unchanged (still building to building). *(Claude's call)* The pulse **keeps today's meaning** from `EnergyLinkRenderer.ts` (direction and phase: inactive, serving, discharging, surplus), restyled; "at rest" keeps today's meaning (outside the link tool). Cables are drawn under buildings and belts, plugs at the edge of each footprint. Overlapping links must stay readable (offset or merge parallel cables). |
| Machine status | A light on the machine and, for problems the player must fix, a tag above it | Mapping *(Claude's call)*, from what the engine exposes (`getBuildingPowerState`, `getProcessorLogisticsStatus`, depleted deposit, `cycleProgress`): **breathing phosphor** = running (cycle progressing); **steady amber, no tag** = waiting for input (`missingInput`), common early on; **blinking amber + tag** = "Sans énergie" (unpowered), "Gisement épuisé"; **red + tag** = "Mauvaise entrée" (`badInput`), "Sortie bloquée" (`blockedOutput`); **off** = idle or neutral. Light anchor per sprite in the sprite manifest. |
| Text on the map | Status tags and the placement cost label | *(Claude's call)* Drawn by Pixi (bitmap text) at a **constant screen size** (≥ 14 px, multiplied by the UI scale), hidden when zoomed out below a threshold (around 0.75). Same tokens as the React `StatusTag`, so both look identical. |
| Selection | Phosphor corner brackets around the footprint | Replaces the current highlight. |
| Placement preview | Phosphor outline and tinted ghost; cost label above; obstructing tiles marked red | Same rules as today, new look. |
| Shadows | One direction and softness for buildings, belts, cables, items | Drawn by Pixi; bitmaps stay shadowless. |
| Minimap | Console frame, `screen` well, phosphor viewport rectangle | Palette from tokens. |
| Fog, day/night, terrain | Unchanged in behaviour; colours checked against the new palette | |

**Asset production for the world layer**: belts (straight, corner, end cap, fast variant), port mouth, cable and plug textures. Small, seamless, overhead, matching the buildings' material language (graphite metal, ivory accents, cold lights). Produced through the existing asset pipeline or authored as small textures; the builder chooses (see §10). They live under `public/sprites/rts/world/` with manifest entries.

## 8. Delivery plan (commit order on `feat/ui-overhaul`)

1. `DESIGN.md` rewritten for Mission Console + decisions log entry; tokens (CSS + TS + world tokens) and fonts in `index.html`.
2. Primitives, catalogue page, enforcement test.
3. HUD composites, zone by zone: top-left readouts, minimap + goal, build bar + tooltip, tool/help/coordinates, inspector panel and its content, dev panel and settings, toasts.
4. Start screen.
5. UI size setting (settings storage migration included) and automatic reduction for small screens; `Dialog` replacing the native confirm and alert.
6. World layer: tokens in Pixi, belts, ports, cables, status lights, selection, placement preview, minimap, shadows; world textures and manifest.
7. Cleanup: remove old tokens, fonts and dead styles; update `README.md` if it mentions the old look.
8. Verification: lint, build, tests; visual pass on every screen in the browser preview at 1366 × 768 and 1920 × 1080, at 80 %, 100 % and 130 %; late-game performance check (bot or scenario generator, ≈ 2 000 buildings, 60 fps); before/after screenshots for the PR.

Existing component tests (`tests/components/`) are updated where they depend on markup; what they assert about behaviour and text stays.

## 9. Kept from the previous design log

Behaviour and wording decisions stay valid and move to the new `DESIGN.md`:

- Decimal comma; stored energy shown in clock hours (× 24).
- Building tool stays in hand after a placement until Escape; Delete/Backspace removes the selection.
- Variant mark in the build bar for variants sharing art (extractor mk2, fuel cell, splitter, fast belt).
- Dev tools visible in every mode, campaign included (now grouped in the `DEV` panel).
- Overhead building art, ports aligned with the grid, basalt ridges on impassable cells.

Visual-only entries (colours, Newsreader/Geist fonts, cyan accent, hairline style) are superseded.

## 10. Left to the builder

- Fine-tuning of hex values and glow strength after seeing them in the real game (within the roles of §6.1).
- How world textures are produced (generated sheet, script, or hand-authored) and the Pixi technique for scrolling rollers and cable pulses, as long as performance holds.
- Exact icon choices and the glyphs for tools without art (belt, energy link).
- Animation timings within §6.3.
- How the catalogue page is routed in dev.
