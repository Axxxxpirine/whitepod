# UI/UX Overhaul ("Mission Console") Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild every screen and every map overlay of Whitepod in the dark "Mission Console" direction, on a three-level design system shared by React and Pixi, with 18 px body text, a UI size setting with automatic reduction down to 1366 px, and belts, ports, cables and status lights integrated into the world.

**Architecture:** Level 0 tokens in `src/design/tokens.ts` (mirrored in `src/index.css`, also exported for Pixi); Level 1 primitives in `src/components/ui/`; Level 2 composites in `src/components/hud/` and `src/components/screens/`; world elements in `src/game/renderer/` reading the same tokens, with procedural world textures. New tokens live beside the old ones until the final cleanup task so every commit builds.

**Tech Stack:** TypeScript, React 19, Zustand, PixiJS 8, Tailwind CSS 4, Vitest + Testing Library, lucide-react.

**Spec:** `docs/superpowers/specs/2026-11-29-ui-overhaul-design.md` (mockups in `docs/superpowers/specs/2026-11-29-ui-overhaul-mockups/`). Read it before any task; section numbers below refer to it.

## Global Constraints

- Branch `feat/ui-overhaul` only; rebase on `origin/main` at the start of each session; push with `--force-with-lease` only; never commit on `main`.
- Every commit leaves `npm run lint`, `npm run build` and `npm test -- --run` green. Commit messages in English, imperative.
- No gameplay, balance or simulation change. No change to screen zones (§2). Interface copy stays French, decimal comma, energy in clock hours.
- Colours, sizes, radii, shadows and durations come from tokens only. Composites never carry raw hex values, `text-[NNpx]` or arbitrary colour classes.
- Text never computes below 14 px, at any UI scale.
- Fonts: Share Tech Mono (titles, numbers, hotkeys) and IBM Plex Sans Condensed 400/500/600/700 (everything else), from Google Fonts in `index.html`.
- Bitmaps stay shadowless; Pixi draws one shared shadow (offset 3,5 px, blur 4, alpha 0.55 at zoom 1).
- Performance target: ≈ 2 000 buildings at 60 fps; no per-belt or per-cable work each frame beyond what exists today.
- Do not push or open the PR without Joey's go-ahead (Task 18).

## Review Focus

1. **Small window (1366 × 768) at 130 %**: the effective scale drops until no HUD zone overlaps; text still ≥ 14 px. Test in Task 5.
2. **Corrupt or old settings in `whitepod:settings:v1`** (v1, v2, garbage, `uiScale` out of range or NaN): volumes kept, `uiScale` falls back to 1 or is clamped to [0.8, 1.3]. Test in Task 5.
3. **Many machines waiting for input early in a campaign**: steady amber light, no tag, so the map is not covered in labels. Test in Task 13.
4. **Zoomed far out on a large factory**: status tags and cost labels hidden below zoom 0.75; lights still drawn. Test in Task 13.
5. **Dialog opened while another is pending** (e.g. applying a seed twice fast): only one dialog at a time, the second request waits or resolves `false`; Escape and clicking outside cancel. Test in Task 4.

---

## File Structure

| Path | Responsibility |
|---|---|
| `src/design/tokens.ts` | All tokens: colours (new + legacy until Task 18), type scale, spacing, radius, elevation, motion, world tokens; `PIXI` and `PIXI_WORLD` exports |
| `src/index.css` | `@theme` mirror, base styles, root font size from `--ui-scale` |
| `src/design/styleGuard.test.ts` | Fails on raw styles in composites |
| `src/components/ui/*` | Level 1 primitives (one file per primitive, re-exported from `index.ts`) |
| `src/components/ui/dialogStore.ts` | Single-dialog queue (`requestDialog`) |
| `src/components/catalog/Catalog.tsx` | Dev catalogue page (`?catalog`) |
| `src/game/ui/uiScale.ts` | `computeEffectiveUiScale`, scale constants |
| `src/components/hud/useUiScale.ts` | Applies the effective scale to `<html>`, measures the HUD |
| `src/components/hud/*` | Level 2 composites, one file each |
| `src/components/screens/StartScreen.tsx` | Start screen (moved from `src/components/`) |
| `src/game/ui/machineStatus.ts` | Pure mapping engine state → light + tag |
| `src/game/renderer/world/worldTextures.ts` | Procedural textures (belts, plugs) built once from world tokens |
| `src/game/renderer/world/beltRollers.ts` | Shared animated roller frame per tier |
| `src/game/renderer/world/WorldLabelRenderer.ts` | Constant-screen-size bitmap text on the map |
| `src/game/renderer/world/SelectionRenderer.ts` | Corner brackets on the selected building |
| `src/game/renderer/world/shadow.ts` | Shared drop-shadow helper |

---

### Task 1: Tokens, fonts and the new DESIGN.md

**Files:**
- Modify: `src/design/tokens.ts`, `src/design/index.ts`, `src/index.css`, `index.html`, `DESIGN.md`
- Test: `src/design/tokens.test.ts`

**Interfaces:**
- Produces: `DESIGN_TOKENS.color` gains `console #1E1D1A`, `consoleRaised #2A2925`, `screen #0B0F0C`, `line #3B3934`, `inkFaint #6A665B`, `phosphor #8DFFB0`, `phosphorDim #4CBF73`, `amber #FFB547`, `red #FF5D4D`; `ink` becomes `#E9E4D4`, `inkMuted` becomes `#9C9786`; legacy keys stay. `DESIGN_TOKENS.type: Record<'kicker'|'caption'|'small'|'body'|'data'|'tipTitle'|'title'|'dataXl', { px: number; family: 'mono'|'sans' }>` with px 14, 15, 16, 18, 21, 23, 26, 28. `DESIGN_TOKENS.uiScale = { min: 0.8, max: 1.3, step: 0.1, default: 1 }`. `DESIGN_TOKENS.world = { shadow: { dx: 3, dy: 5, blur: 4, alpha: 0.55 }, beltBed: hex, beltRail: hex, beltRailHighlight: hex, beltFastTrim: hex, cableSheath: hex, plugBody: hex, labelZoomMin: 0.75 }` (hex values from the mockup `world-connections.html`: bed `#121210`, rail `#3B3933`, highlight `#6B675D`, fast trim `#8D877A`, sheath `#161614`, plug `#4A473F`). `PIXI_WORLD` mirrors world colours as numbers. CSS: `--color-*` for every colour, `--text-<name>: max(14px, <px/16>rem)` for every type token, `--font-mono`, `--font-sans`.

- [ ] **Step 1: Extend `tokens.test.ts`**: keep the sync tests; add `it('every type token is at least 14 px')` (each `px >= 14`), `it('every type token has a floored CSS variable')` (regex `--text-<kebab>\s*:\s*max\(14px,\s*([\d.]+)rem\)` and `Number(m[1]) * 16 === px`), `it('ui scale bounds')` (`min 0.8`, `max 1.3`, `default 1`).
- [ ] **Step 2:** `npx vitest run src/design/tokens.test.ts` → FAIL (missing tokens).
- [ ] **Step 3:** Add the tokens and CSS variables. In `index.css` set `html { font-size: calc(16px * var(--ui-scale, 1)); }`, body font `var(--font-sans)` at `var(--text-body)`, colour `var(--color-ink)`, background `var(--color-bg)` kept for now. Replace the Google Fonts link in `index.html` with Share Tech Mono + IBM Plex Sans Condensed 400;500;600;700 (keep the old families until Task 18).
- [ ] **Step 4:** Rewrite `DESIGN.md` from spec §6, §7 and §9 (direction, colour roles, typography, shape/depth/motion, UI size, the three levels + world layer, kept decisions); add a Decisions log row dated 2026-11-29 "Replace Architect's Drawing Board with Mission Console" with Joey's approval; keep the old rows marked superseded where visual.
- [ ] **Step 5:** Run `npx vitest run src/design/tokens.test.ts`, then lint/build/test → PASS.
- [ ] **Step 6: Commit** `Add Mission Console design tokens and rewrite DESIGN.md`

### Task 2: Primitives — surfaces, text, status

**Files:**
- Create: `src/components/ui/{Screen,Divider,Kicker,Title,Readout,Light,StatusTag,ProgressBar}.tsx`
- Modify: `src/components/ui/{Panel,Icon,index}.tsx|ts` (`PanelHeading` and `Chip` stay exported until Task 18)
- Test: `tests/components/ui/primitivesStatus.test.tsx`

**Interfaces:**
- Produces (all accept `className?` and spread native attributes):
  - `Panel({ variant?: 'default'|'floating'|'dev', arrow?: 'top'|'bottom'|null })` — `data-variant`; `dev` renders a `DEV` tag; `floating` draws the arrow.
  - `Screen({ children })` recessed well; `Divider()`.
  - `Kicker({ children, tone?: 'muted'|'phosphor' })`; `Title({ as?: 'h2'|'h3', size?: 'title'|'tipTitle' })`.
  - `Readout({ value: string, unit?: string, size?: 'small'|'data'|'dataXl', tone?: 'default'|'phosphor'|'amber'|'red' })` — `data-tone`, mono font.
  - `Light({ state: 'ok'|'warn'|'error'|'off', blink?: boolean, label: string })` — `role="img"`, `aria-label={label}`, `data-state`.
  - `StatusTag({ state: 'warn'|'error', children })` — a `Light` + text.
  - `ProgressBar({ value: number /*0..1*/, label: string, segmented?: boolean })` — `role="progressbar"`, `aria-valuenow` in percent, clamps to [0, 1].
  - `Icon` default `strokeWidth` 1.8.

- [ ] **Step 1: Write tests**: `Readout` renders value and unit with `data-tone`; `Light` exposes `aria-label` and `data-state="warn"`; `ProgressBar value={1.4}` gives `aria-valuenow="100"`, `value={-1}` gives `0`; `Panel variant="dev"` contains text `DEV`; `StatusTag state="error"` contains a light with `data-state="error"`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement with Tailwind classes built only on the new tokens (`bg-console`, `text-ink-muted`, `text-body`, `font-mono`, …). Panel look per §6.3 (1 px black outline, lighter inner top edge, soft shadow, faint grain via a token utility in `index.css`); lights breathe 2.4 s / blink 0.9 s stepped via keyframes in `index.css`.
- [ ] **Step 4:** Run → PASS; lint/build/test.
- [ ] **Step 5: Commit** `Add surface, text and status primitives`

### Task 3: Primitives — controls, build slot, overlays; catalogue; style guard

**Files:**
- Create: `src/components/ui/{Button,Key,Toggle,Slider,Select,TextInput,Slot,Tooltip,Toast,Dialog}.tsx`, `src/components/ui/dialogStore.ts`, `src/components/catalog/Catalog.tsx`, `src/design/styleGuard.test.ts`
- Modify: `src/components/ui/index.ts`, `src/main.tsx`, `src/components/ui/HoverTooltip.tsx` (re-implemented on `Tooltip`)
- Test: `tests/components/ui/primitivesControls.test.tsx`, `tests/components/ui/dialogStore.test.ts`

**Interfaces:**
- Produces:
  - `Button({ variant?: 'primary'|'secondary'|'danger'|'icon', ... })` native button, `data-variant`.
  - `Key({ children })` key cap; `Toggle({ checked, onChange, label })` (`role="switch"`); `Slider({ value, min, max, step, onChange, label, format?: (v: number) => string })`; `Select`; `TextInput`.
  - `Slot({ hotkey: string, state: 'idle'|'active'|'locked'|'unaffordable', art?: ReactNode, cost?: ReactNode, label: string, onSelect: () => void })` — `aria-pressed` when active, `aria-disabled` when locked, `data-state`.
  - `Tooltip({ content, children, side?: 'top'|'bottom' })`; `Toast({ children, onDismiss? })`.
  - `dialogStore`: `requestDialog(req: { title: string; body: string; confirmLabel: string; cancelLabel?: string /* absent = alert */; tone?: 'default'|'danger' }): Promise<boolean>`; `useDialogStore` state `{ current: DialogRequest | null }`; `DialogHost()` component renders the current request with `role="alertdialog"`, Escape/backdrop resolve `false`.
  - `Catalog()` shows every primitive in every state.

- [ ] **Step 1: Write tests**: `Slot state="locked"` has `aria-disabled="true"` and clicking does not call `onSelect`; `Slot state="active"` has `aria-pressed="true"`; `Toggle` toggles via click; `Slider` calls `onChange` with a number; `requestDialog` resolves `true` on confirm, `false` on Escape; a second `requestDialog` while one is open resolves only after the first closes (queue), in order.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement. `main.tsx`: when `import.meta.env.DEV && new URLSearchParams(location.search).has('catalog')`, render `<Catalog />` instead of `<App />`. Mount `<DialogHost />` in `App.tsx`.
- [ ] **Step 4: Write `styleGuard.test.ts`**: scan `src/components/**/*.tsx` except `src/components/ui/**` and `src/components/catalog/**`; fail on `/#[0-9A-Fa-f]{3,8}\b/`, `/text-\[\d+px\]/`, `/(bg|text|border)-\[#/`, `/\b(?:bg|text|border)-(?:white|black|gray|slate|zinc|neutral)-?\d*/`. Start with an explicit `LEGACY_ALLOWLIST: string[]` of the files that still fail today; every later task removes its files from the list; Task 18 asserts the list is empty.
- [ ] **Step 5:** Run all → PASS; lint/build/test. Check `?catalog` in the preview (`preview_start whitepod`, sound muted per project note).
- [ ] **Step 6: Commit** `Add control, slot and dialog primitives with catalogue and style guard`

### Task 4: Replace native confirm and alert with the Console dialog

**Files:**
- Modify: `src/game/ui/sessionPresentation.ts`, `src/game/scenarios/applyScenario.ts`, `src/components/GameHUD.tsx`, `src/components/hud/bot/BotControlsPanel.tsx`, and their tests (`tests/components/GameHUD.test.tsx`, `tests/components/BotControlsPanel.test.tsx`, scenario tests that mock `window.alert`/`confirm`)

**Interfaces:**
- Consumes: `requestDialog` (Task 3).
- Produces: `confirmWorldReplacement(engine: GameEngine, replacement: string): Promise<boolean>` — title "Effacer la partie en cours ?", body `Effacer la partie en cours et ${replacement} ?` + `describeSession(...)`, confirm "Effacer et continuer", cancel "Annuler", tone `danger`. `applyScenario` failure calls `requestDialog({ title: 'Scénario non enregistré', body: 'Le navigateur n’a pas pu enregistrer le scénario. La partie en cours est conservée.', confirmLabel: 'Compris' })`.

- [ ] **Step 1:** Update tests: applying a seed opens an `alertdialog`; clicking "Annuler" leaves the world untouched; clicking "Effacer et continuer" applies it; double-click on "Appliquer" opens one dialog only (Review Focus 5).
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Make the callers `async` and await the dialog.
- [ ] **Step 4:** Run → PASS; `grep -rn "window\.\(alert\|confirm\)" src` returns nothing; lint/build/test.
- [ ] **Step 5: Commit** `Replace native dialogs with the console dialog`

### Task 5: UI size setting and automatic reduction

**Files:**
- Create: `src/game/ui/uiScale.ts`, `src/components/hud/useUiScale.ts`
- Modify: `src/game/persistence/settingsStorage.ts`, `src/store/useGameStore.ts`, `src/App.tsx`
- Test: `tests/ui/uiScale.test.ts`, `tests/persistence/settingsStorage.test.ts` (create if absent)

**Interfaces:**
- Produces:
  - `PersistedSettings` gains `uiScale: number`; `SETTINGS_VERSION = 3`; v1 and v2 payloads migrate (volumes kept, `uiScale: 1`); `clampUiScale(v)` → NaN/non-number → 1, else clamp to [0.8, 1.3] and round to 0.1.
  - Store: `uiScale: number` (chosen, persisted), `setUiScale(value: number): void` (persists with volumes), `effectiveUiScale: number` (not persisted, starts equal to `uiScale`), `setEffectiveUiScale(value: number): void`.
  - `computeEffectiveUiScale(input: { chosen: number; currentScale: number; requiredWidth: number; requiredHeight: number; viewportWidth: number; viewportHeight: number }): number` = `min(chosen, currentScale * viewportWidth / requiredWidth, currentScale * viewportHeight / requiredHeight)`, rounded down to 0.01, then floored at `MIN_EFFECTIVE_SCALE = 0.78` (14 px / 18 px, rounded up) and capped at `chosen`; guards zero/negative sizes by returning `chosen`.
  - `useUiScale(hudRootRef)`: writes `setEffectiveUiScale` and sets `--ui-scale` on `document.documentElement`; measures the HUD's required width (bottom row `scrollWidth` + side gutters) and height with a `ResizeObserver` and window `resize`; recomputes; avoids oscillation by measuring requirements in units of the current scale (divide by `currentScale`).

- [ ] **Step 1: Write tests**: migration from v2 `{version:2,musicVolume:0,sfxVolume:0}` → `{musicVolume:0,sfxVolume:0,uiScale:1}`; `uiScale: 7` → 1.3; `uiScale: 'x'` → 1; garbage JSON → defaults. `computeEffectiveUiScale({chosen:1.3,currentScale:1.3,requiredWidth:2000,requiredHeight:900,viewportWidth:1366,viewportHeight:768})` → `0.88` (width-bound: 1.3·1366/2000 = 0.888 → 0.88); with a 1920×1080 viewport and requiredWidth 1500 at scale 1 → `1` (capped at chosen); tiny viewport (800×600, requiredWidth 2000) → `0.78` floor.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement storage, store and `uiScale.ts`; mount `useUiScale` in the HUD root (Task 11 wires the ref; until then `App.tsx` applies the chosen scale only).
- [ ] **Step 4:** Run → PASS; lint/build/test.
- [ ] **Step 5: Commit** `Add UI size setting with automatic reduction`

### Task 6: Top-left readouts

**Files:**
- Create: `src/components/hud/StatusPanel.tsx`, `src/components/hud/ResourceReadout.tsx`, `src/components/hud/EnergyReadout.tsx`, `src/components/hud/ClockReadout.tsx`
- Modify: `src/components/GameHUD.tsx` (top-left block moves out; the simulation tools block moves to the dev panel in Task 11, keep it rendered inside `StatusPanel` until then)
- Test: `tests/components/hudReadouts.test.tsx`, `tests/components/GameHUD.test.tsx`

**Interfaces:**
- Consumes: `Panel`, `Kicker`, `Readout`, `Screen`, `Divider`, `Icon`; existing `getResourceCounts`, `getResourceRates`, `getEnergyGlobalStats`, `getEnergyStorageTotals`, `nightWarning`, `formatPower`, `formatRate`, `energyInClockHours`.
- Produces: `StatusPanel()` (reads the store/engine like the current block). Energy shows headline (surplus or deficit, same rule as today), then three stats "Produite", "Utilisée", "Réserve" (reserve as % of capacity when capacity > 0, else hidden), "Non servie" line in amber when > 0. Clock: icon sun/moon, `HH:MM`, "Jour"/"Nuit", night warning as amber chip.

- [ ] **Step 1:** Update tests to the new structure (same values asserted: counts, rates, headline sign, reserve, night warning text).
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement; width 380 px → `w-[23.75rem]` is forbidden by the guard: add `--size-status-panel: 23.75rem` (and the other panel widths: goal 22.75rem, inspector 21.5rem, help 18.75rem, dev 18.75rem, tooltip 21rem) to tokens/CSS in this task and use `w-status-panel` utilities.
- [ ] **Step 4:** Run → PASS; remove the touched files from `LEGACY_ALLOWLIST`; lint/build/test.
- [ ] **Step 5: Commit** `Rebuild resource, energy and clock readouts`

### Task 7: Minimap frame and goal card

**Files:**
- Create: `src/components/hud/MinimapFrame.tsx`, `src/components/hud/GoalCard.tsx`
- Modify: `src/game/renderer/minimapProjection.ts`, `src/game/renderer/MinimapRenderer.ts`, `src/components/hud/NextGoalPanel.tsx` (becomes `GoalCard`; keep the export name `NextGoalPanel` as an alias until Task 18 or update imports), `src/components/GameCanvas.tsx`
- Test: `tests/components/NextGoalPanel.test.tsx`, `tests/renderer/minimapProjection.test.ts`

**Interfaces:**
- Produces: `MINIMAP_WIDTH = 232`, `MINIMAP_MARGIN = 16`, `MINIMAP_FRAME_PADDING = 8`; `minimapScreenBottom(scale: number): number` replaces `MINIMAP_SCREEN_BOTTOM` (= `(MINIMAP_MARGIN + MINIMAP_FRAME_PADDING * 2) * scale + layout height * scale`). `MinimapRenderer` takes `getScale: () => number` and sizes/positions itself at `round(MINIMAP_WIDTH * scale)`, inside the DOM `MinimapFrame` (console panel + `screen` well, positioned with the same constants). Minimap colours from tokens: hidden `screen`, revealed `console`, rock `inkFaint`, resource `ink`, building `phosphor`, viewport outline `phosphor`.
- `GoalCard`: kicker (chapter, phosphor), title, "Livrer au module d'atterrissage", one row per requirement (sprite, name, `Readout` "9 / 20"), segmented `ProgressBar`, divider, unlock row (art + "Débloque" + name), existing buttons restyled.

- [ ] **Step 1:** Update tests: `minimapScreenBottom(1)` and `(1.3)` values; goal card shows requirement progress and unlock labels as before.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement; GameCanvas passes `() => useGameStore.getState().effectiveUiScale` (store field from Task 5).
- [ ] **Step 4:** Run → PASS; allowlist update; lint/build/test.
- [ ] **Step 5: Commit** `Rebuild minimap frame and goal card`

### Task 8: Build bar and build tooltip

**Files:**
- Create: `src/components/hud/BuildBar.tsx`, `src/components/hud/BuildTooltip.tsx`
- Modify: `src/components/hud/BuildingPicker.tsx` (logic kept, rendering via `Slot`), `src/components/hud/CostList.tsx`, `src/game/ui/toolbarIcons.ts` (glyphs for belt and energy link as lucide icons or inline SVG components)
- Test: `tests/components/BuildingPicker.test.tsx`

**Interfaces:**
- Consumes: `Slot`, `Tooltip`, `Kicker`, `Title`, `Key`.
- Produces: `BuildBar()` = panel "Construction" + 10 slots (70 px → `--size-slot: 4.375rem`). Slot state: `active` when the tool is held, `locked` when not unlocked (lock icon, greyed art), `unaffordable` when unlocked but cost not covered (cost in amber), else `idle`. Variant mark kept (§9). `BuildTooltip` above the hovered slot: kicker `Touche N`, title, one-sentence description (from existing presentation helpers), cost via `CostList`, locked hint when locked.

- [ ] **Step 1:** Update tests: slot states for locked/unaffordable/active; hotkey labels `1`…`0`; tooltip shows cost and locked hint.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run → PASS; allowlist update; lint/build/test.
- [ ] **Step 5: Commit** `Rebuild build bar on slot primitives`

### Task 9: Tool chip, help card, coordinates

**Files:**
- Create: `src/components/hud/HelpCard.tsx`, `src/components/hud/CoordinatesChip.tsx`
- Modify: `src/components/hud/ToolModeIndicator.tsx` (becomes the tool chip)
- Test: `tests/components/ToolModeIndicator.test.tsx`

**Interfaces:**
- Produces: tool chip = dark console chip with phosphor outline: kicker "Outil", tool name, `Key` "Échap" + "annuler" (same tool names and link-source text as today). `HelpCard`: three rows with `Key`s — "Molette" zoomer; "Clic droit" ou "WASD" se déplacer; "Espace" recentrer sur la base. `CoordinatesChip`: `x 131 · y 127` in mono, hidden when no hover tile.

- [ ] **Step 1:** Update tests (tool label text, Escape hint present, coordinates format).
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run → PASS; allowlist update; lint/build/test.
- [ ] **Step 5: Commit** `Rebuild tool chip, help card and coordinates`

### Task 10: Inspector panel

**Files:**
- Create: `src/components/hud/InspectorPanel.tsx`
- Modify: `src/components/hud/SelectedBuildingPanel.tsx`, `src/components/BuildingStatsPanel.tsx`, `src/components/BeltFlowStats.tsx`, `src/components/hud/SelectedResourceTooltip.tsx`
- Test: `tests/components/BuildingStatsPanel.test.tsx`, `tests/components/BeltFlowStats.test.tsx`

**Interfaces:**
- Consumes: `Panel variant="floating" arrow="top"`, `Kicker`, `Title`, `Readout`, `ProgressBar`, `StatusTag`, `Button variant="danger"`, `machineStatus` is not yet available — show the existing status texts; Task 13 swaps in `getMachineStatus`.
- Produces: `InspectorPanel({ anchor, art, kicker, title, onDelete?, children })` anchored under the building (same positioning rule as today, width token `inspector`). Processor content: recipe row (input sprites → output sprite, rate), cycle `ProgressBar`, rows Entrée / Sortie / Énergie, status chip. All texts asserted by current tests stay.

- [ ] **Step 1:** Update tests to the new markup, same assertions on values and labels.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run → PASS; allowlist update; lint/build/test.
- [ ] **Step 5: Commit** `Rebuild selected building inspector`

### Task 11: Dev panel, settings menu, toasts, thin GameHUD

**Files:**
- Create: `src/components/hud/DevPanel.tsx`, `src/components/hud/SettingsMenu.tsx`, `src/components/hud/IdleSummaryToast.tsx`, `src/components/hud/DevConsole.tsx`
- Modify: `src/components/GameHUD.tsx` (layout only), `src/components/hud/bot/*.tsx`
- Test: `tests/components/GameHUD.test.tsx`, `tests/components/BotControlsPanel.test.tsx`

**Interfaces:**
- Consumes: `useUiScale` (Task 5), `Slider`, `Toggle`, `Select`, `TextInput`, `Button`, `Toast`, `Panel variant="dev"`.
- Produces: `DevPanel` (dashed frame, `DEV` tag): bot controls, then a collapsible "Simulation" section with time slider + presets, speed buttons, scenario generator; console and action export move here. Bottom-right buttons: simulation (toggles the dev section) and settings. `SettingsMenu`: "Lier après pose" toggle, music and effects sliders, **"Taille de l'interface" slider 80–130 % step 10** (`setUiScale`), "Menu principal". `IdleSummaryToast` top-centre (same 7 s rule). `GameHUD` keeps only the zone layout and passes its root ref to `useUiScale`.

- [ ] **Step 1:** Update tests: settings menu contains the UI size slider and changing it calls `setUiScale`; dev tools still reachable in campaign (§9); idle summary text unchanged.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run → PASS; allowlist update; lint/build/test.
- [ ] **Step 5:** Preview check at 1366×768 and 1920×1080, scale 80/100/130 % (Review Focus 1): no overlap, text ≥ 14 px (computed style).
- [ ] **Step 6: Commit** `Rebuild dev panel, settings and HUD layout`

### Task 12: Start screen

**Files:**
- Create: `src/components/screens/StartScreen.tsx` (moved)
- Modify: `src/App.tsx`, `tests/components/StartScreen.test.tsx` (import path)

**Interfaces:**
- Produces: same behaviour and copy (continue, new campaign, sandbox, seed, confirmation of replacement — the inline confirmation stays inline, styled as a console panel). Console look: title "WHITEPOD" in mono, kicker "Avant-poste lunaire", buttons as `Button`, seed as `TextInput`, map regolith texture behind with fog vignette.

- [ ] **Step 1:** Update test import; keep assertions.
- [ ] **Step 2:** Run → FAIL (path).
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run → PASS; allowlist update; lint/build/test.
- [ ] **Step 5: Commit** `Rebuild start screen`

### Task 13: Machine status lights and map labels

**Files:**
- Create: `src/game/ui/machineStatus.ts`, `src/game/renderer/world/WorldLabelRenderer.ts`
- Modify: `src/game/renderer/BuildingRenderer.ts`, `src/game/ui/spritePaths.ts` (light anchor per building sprite), `src/components/GameCanvas.tsx`, `src/components/hud/InspectorPanel.tsx` consumers
- Test: `tests/ui/machineStatus.test.ts`, `tests/renderer/BuildingRenderer.test.ts`, `tests/renderer/WorldLabelRenderer.test.ts`

**Interfaces:**
- Produces:
  - `type MachineLight = 'ok' | 'waiting' | 'warn' | 'error' | 'off'`; `interface MachineStatus { light: MachineLight; tag: string | null }`.
  - `getMachineStatus(input: { powerState: PowerState; logistics: { badInput: boolean; missingInput: boolean; blockedOutput: boolean } | null; depositRemaining: number | null; isProducer: boolean }): MachineStatus` with this precedence: `badInput` → `error` "Mauvaise entrée"; `blockedOutput` → `error` "Sortie bloquée"; `unpowered` → `warn` "Sans énergie"; `depositRemaining === 0` → `warn` "Gisement épuisé"; `missingInput` → `waiting`, no tag; `powered` and `isProducer` → `ok`; otherwise `off`.
  - Rendering: `ok` breathing phosphor (2.4 s), `waiting` steady amber, `warn` blinking amber (0.9 s stepped), `error` steady red, `off` not drawn. Light anchor: `SpriteAssetSpec.lightAnchor: { x: number; y: number }` in footprint fractions (default `{ x: 0.85, y: 0.15 }`).
  - `WorldLabelRenderer` draws `BitmapText` tags above machines with a tag, at constant screen size (font size `DESIGN_TOKENS.type.caption.px × effectiveUiScale`, container counter-scaled by `1 / zoom`), hidden when `zoom < DESIGN_TOKENS.world.labelZoomMin`. Label look mirrors `StatusTag` (console fill, amber/red light).
  - Inspector status chip uses `getMachineStatus`.
- Replaces `getBuildingIndicatorColor` / `getPowerIndicatorColor` (update their tests to the new function).

- [ ] **Step 1: Write tests**: one per precedence rule above (including both `badInput` and `unpowered` → `error`); `missingInput` → `{ light: 'waiting', tag: null }` (Review Focus 3); WorldLabelRenderer hides labels at zoom 0.5 and shows them at 1 (Review Focus 4), font size scales with `effectiveUiScale`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement; animation from `performance.now()` in one shared alpha per state (no per-light timers).
- [ ] **Step 4:** Run → PASS; lint/build/test.
- [ ] **Step 5: Commit** `Show machine status as world lights and labels`

### Task 14: Selection brackets, placement preview, port lights

**Files:**
- Create: `src/game/renderer/world/SelectionRenderer.ts`
- Modify: `src/game/renderer/PlacementPreviewRenderer.ts`, `src/game/renderer/placementPreviewModel.ts`, `src/game/renderer/buildingPortMarkers.ts`, `src/game/renderer/BuildingRenderer.ts`, `src/game/renderer/BuildingHighlightRenderer.ts`, `src/components/GameCanvas.tsx`
- Test: `tests/renderer/buildingPortMarkers.test.ts`, `tests/renderer/placementPreviewModel.test.ts`, `tests/renderer/SelectionRenderer.test.ts`

**Interfaces:**
- Produces:
  - `SelectionRenderer` draws phosphor corner brackets (arm 18 px, width 3 px at zoom 1, 8 px outside the footprint) around `selectedBuildingId`.
  - Placement preview: valid = phosphor outline + phosphor tint 12 %; invalid = red; obstructing tiles red; cost label via `WorldLabelRenderer` (Task 13) above the ghost: resource icon + amount (+ "· N cases" for belts).
  - `getPortLights(building, type, isConnected: (portId: string) => boolean): { x: number; y: number; kind: 'input'|'output' }[]` returns lights only for connected ports, at the painted opening (edge point, as today); colours `phosphor` (input) and `ink` (output); drawn for sprite buildings too (today markers are skipped when a texture exists). Unconnected ports draw nothing, except in the placement preview where every port shows as today.
  - Tool-family highlight (`BuildingHighlightRenderer`) uses phosphor at the same pulse.

- [ ] **Step 1: Write tests**: `getPortLights` returns only connected ports with correct kinds; preview model colours valid/invalid from tokens; SelectionRenderer draws nothing without selection.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run → PASS; lint/build/test.
- [ ] **Step 5: Commit** `Restyle selection, placement preview and port lights`

### Task 15: Integrated belts

**Files:**
- Create: `src/game/renderer/world/worldTextures.ts`, `src/game/renderer/world/beltRollers.ts`, `src/game/renderer/world/shadow.ts`
- Modify: `src/game/renderer/BeltRenderer.ts`, `src/game/renderer/BeltFlowAnimator.ts` (exposes which belts carry items), `src/components/GameCanvas.tsx` (build textures after `app.init`)
- Test: `tests/renderer/beltRollers.test.ts`, `tests/renderer/BeltFlowAnimator.test.ts`, `tests/renderer/redrawOnChange.test.ts`

**Interfaces:**
- Produces:
  - `buildWorldTextures(renderer: Renderer): WorldTextures` — procedural `RenderTexture`s drawn once from `PIXI_WORLD` (no PNG files; this is the §10 builder choice): `beltStraight[tier][frame]`, `beltCorner[tier][frame]` (fanned rollers, rounded outer rail), `beltEnd[tier]`, `plug`. `ROLLER_FRAMES = 4` frames per piece, one roller pitch apart, so swapping frames reads as scrolling.
  - `rollerFrame(nowMs: number, tier: 'basic'|'fast'): number` = `floor(nowMs / periodMs[tier]) % ROLLER_FRAMES`, `periodMs = { basic: 150, fast: 90 }`.
  - `BeltFlowAnimator.getMovingBeltIds(): ReadonlySet<BuildingId>` — belts that belong to a component with items (`resourceTypes.length > 0 && visualCount > 0`), recomputed only when components refresh.
  - `BeltRenderer` uses pooled `Sprite`s per visible belt with the piece for its shape and rotation (straight/corner from input and output sides, as `drawBelt` computes today); each frame it only reassigns textures of **moving** belts to `rollerFrame(now, tier)` (still belts keep frame 0); saturated runs tinted `amber`; fast tier uses the trim colour. This task creates `src/game/renderer/world/shadow.ts` (`applyWorldShadow`, defined in Task 17's Interfaces) and applies it to belts; Task 17 extends it to the other world objects.
- Keep the existing redraw-on-change contract (`redrawOnChange.test.ts`).

- [ ] **Step 1: Write tests**: `rollerFrame(0,'basic') === 0`, `rollerFrame(150,'basic') === 1`, `rollerFrame(600,'basic') === 0`, `rollerFrame(90,'fast') === 1`; `getMovingBeltIds` contains belts of a fed line and not an empty belt; a still belt keeps frame 0 after time advances.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run → PASS; lint/build/test; preview check against `world-connections.html`.
- [ ] **Step 5: Commit** `Draw belts as integrated world pieces with rolling frames`

### Task 16: Energy cables

**Files:**
- Modify: `src/game/renderer/EnergyLinkRenderer.ts`, `src/components/GameCanvas.tsx` (layer order: cables under buildings and belts)
- Test: `tests/renderer/EnergyLinkRenderer.test.ts`

**Interfaces:**
- Consumes: `classifyEnergyFlowPhase`, `orientEnergyLinkSegmentsTowardsTargets`, flow components — unchanged.
- Produces: `cableEndpoints(from: Building, to: Building): { a: Point; b: Point }` — segment clipped to each footprint's edge (plugs sit there); `offsetParallelCables(segments): EnergyLinkSegment[]` — segments sharing the same pair of footprints or overlapping within 2 px get a perpendicular offset of 6 px each (stable order by building id). Look: sheath stroke 6 px `cableSheath` + 1 px highlight, plug texture at both ends, phosphor pulse dots travelling in today's direction per phase (`inactive` none, `serving` towards consumers, `discharging` from batteries, `surplus` towards batteries). Outside the link tool the cables are static (today's rule); in the link tool the pulse animates.

- [ ] **Step 1: Write tests**: `cableEndpoints` for two 3×3 buildings side by side returns points on facing edges; `offsetParallelCables` separates two links between the same pair; existing phase/orientation tests unchanged.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run → PASS; lint/build/test.
- [ ] **Step 5: Commit** `Draw energy links as ground cables with plugs`

### Task 17: Shared shadow, terrain and overlay palette

**Files:**
- Modify: `src/game/renderer/world/shadow.ts` (created in Task 15), `src/game/renderer/BuildingRenderer.ts`, `src/game/renderer/BeltFlowAnimator.ts`, `src/game/renderer/FogOfWarRenderer.ts`, `src/game/renderer/DayNightOverlayRenderer.ts`, `src/game/renderer/GridRenderer.ts`
- Test: `tests/renderer/DayNightOverlayRenderer.test.ts` and other renderer tests touched

**Interfaces:**
- Produces: `applyWorldShadow(target: Container): void` — one `DropShadowFilter`-equivalent or a pooled offset dark sprite per object (pick the cheaper after measuring with 2 000 buildings) using `DESIGN_TOKENS.world.shadow`; applied to buildings, belts, items, plugs. Fog reveal preview, night tint and grid lines take token colours (`phosphor`, `screen`, `line`).

- [ ] **Step 1:** Update renderer tests that assert legacy colours.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run → PASS; performance check: sandbox + scenario generator "complexe" or bot until ≈ 2 000 buildings, FPS ≥ 60 in the preview (record the number in the PR).
- [ ] **Step 5: Commit** `Unify world shadows and overlay colours`

### Task 18: Cleanup, verification, PR preparation

**Files:**
- Modify: `src/design/tokens.ts`, `src/index.css`, `index.html`, `src/components/ui/index.ts` (remove `PanelHeading`, `Chip`, legacy tokens and fonts), `src/design/styleGuard.test.ts` (allowlist must be empty), `README.md` (if it describes the old look), `CHANGELOG.md`

- [ ] **Step 1:** Add `expect(LEGACY_ALLOWLIST).toEqual([])` to the guard; remove legacy colour keys (`bg` stays only if still used as the page background — else rename to `console`-family), old fonts link, `.label`/`.panel-title` utilities; fix compile errors.
- [ ] **Step 2:** `npm run lint`, `npm run build`, `npm test -- --run` → all green.
- [ ] **Step 3:** Visual pass in the preview (sound muted): start screen, campaign HUD, sandbox with bot, inspector on each building kind, settings, dev panel, dialog, at 1366×768 and 1920×1080, 80/100/130 %. Before/after screenshots.
- [ ] **Step 4:** Rebase on `origin/main`, re-run the three checks.
- [ ] **Step 5: Commit** `Remove legacy design tokens and fonts`
- [ ] **Step 6:** Ask Joey before pushing `feat/ui-overhaul` and opening the PR. PR description: context and link to the spec, why one PR (Joey's choice, against the "small PRs" rule), commit-by-commit reading guide, screenshots, FPS measurement, how to test.
