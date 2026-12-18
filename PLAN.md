# Archon: The Light and the Dark — 3D Web Remake Plan

## Architektur & Modulstruktur
- `src/game/types.ts` — Typen, Enums, Konstanten
- `src/game/units.ts` — 16 Fraktions-Einheiten + 4 Elementare + Startaufstellung (18 vs 18)
- `src/game/board.ts` — 9x9 Matrix, 5 Power Points, 6-stufiger Luminanz-Zyklus, Ground/Fly/Teleport-Bewegung
- `src/game/spells.ts` — Alle 7 Zauber + Cease Conjuring, Power-Point-Schutz, Peak Reverse, Home-PP-Drain
- `src/game/combatSim.ts` — Deterministische Fixed-Timestep Echtzeit-Kampfsimulation, Phasing-Barrieren, Fallen, Double-KO
- `src/game/gamepad.ts` — Dual-Gamepad-Unterstützung für Spieler 1 & Spieler 2 (Brett & Echtzeit-Arena)
- `src/game/ai.ts` — Strategie-KI (Brett & Zauber) + reaktive Echtzeit-Kampf-KI (3 Stufen)
- `src/game/store.ts` — Zustand Store (menu | board | spell_target | transition | combat | gameover)
- `src/audio/sound.ts` — Prozeduraler Web Audio API Synthesizer (hoher/tiefer Glockenton, Kampf- & Zauber-SFX)
- `src/components/three/` — `textures.ts`, `PieceModels.tsx`, `BoardTile.tsx`, `BoardScene.tsx`, `CombatArenaScene.tsx`, `TrapsAndBarriers.tsx`, `ProjectilesAndVFX.tsx`, `CameraRig.tsx`
- `src/components/ui/` — `MainMenu.tsx`, `BoardHUD.tsx`, `SpellPanel.tsx`, `CombatHUD.tsx`, `VictoryOverlay.tsx`, `RulesModal.tsx`, `SettingsBar.tsx`

## Phasenplan
1. **Phase 1:** Projekt-Setup (Vite, React, TS, R3F, drei, Zustand, Tailwind, Vitest), Datenmodelle, Einheiten, 9x9-Brettlogik, Luminanz-Zyklus, Zauber-Engine & Basis-Store.
2. **Phase 2:** Prozedurale Texturen & 3D-Figuren für alle 16+4 Einheiten, 3D-Brettszene, OrbitControls, Kamera-Presets, flüssiges Ziehen, Brett-HUD & Zauber-Auswahl.
3. **Phase 3:** Echtzeit-Kampfsimulation (`combatSim.ts`), Dual-Gamepad-Steuerung (`gamepad.ts`), 3D-Kampfarena mit dynamischen Biomen, Phasing-Barrieren, animierten Fallen, Projektilen, AoE-Effekten, Partikeln, Kamera-Übergang & Kampf-HUD.
4. **Phase 4:** Strategie- & Kampf-KI (`ai.ts`), Web Audio Synthesizer (`sound.ts`), Hauptmenü, Regel-Modal, Victory-Overlay, Performance-Preset, Tests & Feinschliff.
