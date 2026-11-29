# Changelog

All notable changes to Whitepod will be documented in this file.

## [Unreleased]

### Changed

- UI overhaul, "Mission Console" direction: a fully dark interface (console panels, recessed phosphor readouts, physical buttons and key caps), a phosphor text selection colour, two font families (Share Tech Mono and IBM Plex Sans Condensed, 14 px floor), a three-level design system (tokens, `ui/` primitives, composites) and a UI size setting from 80 % to 130 %.
- Map elements drawn as objects of the world: belts with rolling frames, ground cables with plugs, status lights on ports, unified world shadows.
- New HUD layout: status panel, goal card, build bar with slots, tool indicator, help card, inspector anchored under the building (flips above, clamped), collapsed DEV dock with popovers, themed dialogs and toasts.

### Fixed

- Mouse wheel zoom: the wheel panned the map instead of zooming with smooth-scrolling mice (Logitech Logi Options+ sends each notch as a burst of small deltas, like a trackpad) and with the first notches of a macOS mouse. Every wheel and two-finger scroll now zooms, like most games and maps, easing the camera toward the cursor; a pinch zooms exactly. The left button drags the map in selection mode, and a "Deux doigts déplacent" setting lets trackpad players pan with two fingers (a classic wheel still zooms).
- Belt tool: a click in the middle of a building with several free ports (storage, hub, converter) did nothing, and the second click also dropped the first one. Any click on the building now picks its best free port, and a click on a building with no free port of the needed kind flashes it red.

### Removed

- Legacy light-theme colour tokens (`surface`, `surface2`, `border`, `accent`, `accentWarm`, `ok`, `error`, `gridLine`), the Newsreader, Space Grotesk, Geist and Geist Mono fonts, the `PanelHeading` and `Chip` components and the `.label`, `.panel-title` and `data-xl` styles. The style guard test now rejects them.

---

## [0.0.0.2] - 2026-04-16

### Added

- Lunar ISRU resource lore: base resources renamed Regolith (1), Hydrogen (2), Oxygen (3)
- 9 new resources across 2 tiers: IronOxide, AluminumOxide, SiliconDioxide, NitrogenGas (tier-1 converter outputs); Water, Methane, CarbonDioxide, Ammonia (tier-1 synthesizer outputs); CeramicPlates (tier-2)
- `converter_basic` building (3x3) with 4 recipes transforming base resources into tier-1 refined outputs
- `synthesizer_basic` building (4x4) with 5 recipes combining 2 inputs into tier-1/2 synthesized outputs
- 4 procedural scenario generators: `tier-simple`, `tier-medium`, `tier-complex`, `tier-build-all`
- HUD and storage panel display all 12 resources with sprite, name and count
- Storage panel shows resources as a card grid with sprite and live count
- Resource tile selection: clicking a deposit in select mode shows an anchored tooltip; Escape dismisses it

---

## [0.0.0.1] - 2026-04-16

### Added

- Numerical scenario test suite (43 tests) verifying engine economics: extraction rates, energy balance, battery charge/discharge, day/night solar production, integrated economy scenarios, edge case invariants, and full-cycle numerical verification

### Changed

- Reworked converter and synthesizer logistics to consume only from connected upstream chains instead of `playerStock`
- Added storage inventories, producer output buffers, processor reservations, and bad-input/error UI state for connected processors
- Rebuilt starter and build-all scenarios around literal storage sinks and dedicated production chains; bumped world snapshot compatibility to version 3
