import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { useArchonStore } from './game/store';
import { useConnectedGamepads } from './game/gamepad';
import { chooseBoardAiAction, computeCombatAiInput } from './game/ai';
import { CombatEvent } from './game/combatSim';
import { soundManager } from './audio/sound';
import { musicManager } from './audio/music';
import { disposeCachedTextures } from './components/three/textures';
import { disposeModelGeometries } from './components/three/models/geometryUtils';
import { disposePieceCache } from './components/three/pieceGeometryCache';
import { disposeArenaCache } from './components/three/arenaGeometryCache';
import { BoardScene } from './components/three/BoardScene';
import { CameraRig } from './components/three/CameraRig';
import { CombatArenaScene, CombatHudSnapshot } from './components/three/CombatArenaScene';
import { PerfOverlay, PerfSampler } from './components/three/PerfMonitor';
import { Board2DView } from './components/twoD/Board2DView';
import { CombatArena2DView } from './components/twoD/CombatArena2DView';
import { MainMenu } from './components/ui/MainMenu';
import { BoardHUD } from './components/ui/BoardHUD';
import { SpellPanel } from './components/ui/SpellPanel';
import { CombatHUD } from './components/ui/CombatHUD';
import { VictoryOverlay } from './components/ui/VictoryOverlay';
import { RulesModal } from './components/ui/RulesModal';
import { GameOptionsModal } from './components/ui/GameOptionsModal';
import { GamepadSettingsModal } from './components/ui/GamepadSettingsModal';
import { PrivacyModal } from './components/ui/PrivacyModal';
import { SplashScreen } from './components/ui/SplashScreen';
import { MagicCircleCursor } from './components/ui/MagicCircleCursor';

const CombatHudBridge: React.FC<{
  hudSetterRef: React.MutableRefObject<((snap: CombatHudSnapshot | null) => void) | null>;
  paused: boolean;
  onTogglePause: () => void;
  connectedGamepads: number[];
}> = ({ hudSetterRef, paused, onTogglePause, connectedGamepads }) => {
  const [snapshot, setSnapshot] = useState<CombatHudSnapshot | null>(null);

  useEffect(() => {
    hudSetterRef.current = setSnapshot;
    return () => {
      hudSetterRef.current = null;
    };
  }, [hudSetterRef]);

  return (
    <CombatHUD
      snapshot={snapshot}
      paused={paused}
      onTogglePause={onTogglePause}
      connectedGamepads={connectedGamepads}
    />
  );
};

export default function App() {
  const graphicsQuality = useArchonStore((s) => s.graphicsQuality);
  const renderMode = useArchonStore((s) => s.renderMode);
  const phase = useArchonStore((s) => s.phase);
  const enterCombatFromTransition = useArchonStore((s) => s.enterCombatFromTransition);
  const currentTurn = useArchonStore((s) => s.currentTurn);
  const gameMode = useArchonStore((s) => s.gameMode);
  const muted = useArchonStore((s) => s.muted);
  const musicVolume = useArchonStore((s) => s.musicVolume);
  const soundVolume = useArchonStore((s) => s.soundVolume);
  const settingsOpen = useArchonStore((s) => s.settingsOpen);
  const privacyOpen = useArchonStore((s) => s.privacyOpen);
  const gameSessionId = useArchonStore((s) => s.gameSessionId);
  const moveAnimation = useArchonStore((s) => s.moveAnimation);
  const selectedPieceId = useArchonStore((s) => s.selectedPieceId);
  const totalSpellsCast = useArchonStore(
    (s) => s.stats.lightSpellsCast + s.stats.darkSpellsCast
  );

  const shakeRef = useRef(0);
  const perfDomRef = useRef<HTMLDivElement>(null);
  const hudSetterRef = useRef<((snap: CombatHudSnapshot | null) => void) | null>(null);
  const [unlocked, setUnlocked] = useState(false);
  const [combatPaused, setCombatPaused] = useState(false);
  const connectedGamepads = useConnectedGamepads();

  const handleHudUpdate = useCallback((snap: CombatHudSnapshot) => {
    hudSetterRef.current?.(snap);
  }, []);

  // Sync audio mute & separate music/SFX volumes
  useEffect(() => {
    soundManager.setMuted(muted);
    musicManager.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    musicManager.setVolume(musicVolume);
  }, [musicVolume]);

  useEffect(() => {
    soundManager.setVolume(soundVolume);
  }, [soundVolume]);

  // Phase-driven music playback (haupt / spiel / arena pause+resume / sieg)
  useEffect(() => {
    musicManager.syncState(unlocked, phase, gameSessionId);
  }, [unlocked, phase, gameSessionId]);

  // Cleanly dispose cached procedural CanvasTextures & Geometries on full unmount
  useEffect(() => {
    return () => {
      disposeCachedTextures();
      disposeModelGeometries();
      disposeArenaCache();
      disposePieceCache();
    };
  }, []);

  // Audio feedback for board state transitions
  useEffect(() => {
    if (selectedPieceId) {
      soundManager.playSelect();
    }
  }, [selectedPieceId]);

  useEffect(() => {
    if (moveAnimation) {
      soundManager.playMove(moveAnimation.isTeleport);
    }
  }, [moveAnimation]);

  useEffect(() => {
    if (totalSpellsCast > 0) {
      soundManager.playSpellCast('generic');
    }
  }, [totalSpellsCast]);

  useEffect(() => {
    if (phase === 'transition') {
      setCombatPaused(false);
      hudSetterRef.current?.(null);
      soundManager.playCombatStart();
    }
  }, [phase]);

  // In 2D mode CameraRig is unmounted, so drive the 900ms Arena transition timer directly here
  useEffect(() => {
    if (renderMode !== '2d' || phase !== 'transition') return;
    const timer = window.setTimeout(() => {
      enterCombatFromTransition();
    }, 900);
    return () => window.clearTimeout(timer);
  }, [renderMode, phase, enterCombatFromTransition]);

  // Escape key closes open modals, cancels spell targeting, or toggles combat pause
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Escape') return;
      const st = useArchonStore.getState();
      if (st.privacyOpen) {
        st.setPrivacyOpen(false);
      } else if (st.settingsOpen) {
        st.setSettingsOpen(false);
      } else if (st.gameOptionsOpen) {
        st.setGameOptionsOpen(false);
      } else if (st.rulesOpen) {
        st.setRulesOpen(false);
      } else if (st.phase === 'combat') {
        setCombatPaused((p) => !p);
      } else if (st.phase === 'spell_target') {
        st.ceaseConjuring();
      } else if (st.spellPanelOpen) {
        st.setSpellPanelOpen(false);
      } else if (st.selectedPieceId) {
        st.deselect();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Board Strategy AI Turn Scheduler
  useEffect(() => {
    if (phase !== 'board') return;
    const st = useArchonStore.getState();
    if (!st.isFactionAi(currentTurn)) return;

    st.setAiThinking(true);
    const delayMs = gameMode === 'ai_vs_ai' ? 520 : 680;
    const timer = window.setTimeout(() => {
      const latest = useArchonStore.getState();
      if (latest.phase !== 'board' || latest.currentTurn !== currentTurn) {
        latest.setAiThinking(false);
        return;
      }

      const action = chooseBoardAiAction(
        latest.currentTurn,
        latest.pieces,
        latest.luminancePhase,
        latest.luminanceDirection,
        latest.spellsUsed,
        latest.homePpDrain,
        latest.difficulty,
        latest.recentMoves
      );

      latest.setAiThinking(false);
      if (!action) return;

      if (action.kind === 'move') {
        latest.executeMove(action.pieceId, action.toCol, action.toRow, action.path);
      } else {
        soundManager.playSpellCast(
          action.spellId === 'heal'
            ? 'heal'
            : action.spellId === 'imprison'
            ? 'imprison'
            : action.spellId === 'shift_time'
            ? 'shift'
            : 'generic'
        );
        latest.executeAiSpell(action.spellId, {
          firstPieceId: action.firstPieceId,
          secondPieceId: action.secondPieceId,
          targetCoord: action.targetCoord,
          revivePieceId: action.revivePieceId,
        });
      }
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
      useArchonStore.getState().setAiThinking(false);
    };
  }, [phase, currentTurn, gameMode]);

  // Combat Event Sound Bridge
  const handleCombatEvents = useCallback((events: CombatEvent[]) => {
    for (const ev of events) {
      switch (ev.type) {
        case 'attack_ready':
          soundManager.playAttackReady(ev.side);
          break;
        case 'fire':
          soundManager.playFire(ev.attackType, ev.side);
          break;
        case 'hit':
          soundManager.playHit(ev.damage);
          break;
        case 'trap_trigger':
          soundManager.playTrapTrigger(ev.kind);
          break;
        case 'sudden_death_start':
          soundManager.playTrapTrigger('lava');
          break;
        case 'crystal_crack':
          soundManager.playCrystalCrack();
          break;
        case 'crystal_shatter':
          soundManager.playCrystalShatter();
          break;
        case 'ko':
          soundManager.playHit(12);
          break;
      }
    }
  }, []);

  const isCombat = phase === 'combat';

  if (!unlocked) {
    return (
      <div className="relative w-full h-full overflow-hidden">
        <SplashScreen onUnlock={() => setUnlocked(true)} />
        <PrivacyModal />
        <MagicCircleCursor connectedGamepads={connectedGamepads} />
      </div>
    );
  }

  return (
    <div className="relative w-full h-full overflow-hidden">
      {renderMode === '3d' ? (
        <Canvas
          shadows={graphicsQuality === 'high'}
          dpr={graphicsQuality === 'high' ? [1, 1.5] : [1, 1]}
          camera={{ position: [-8.8, 9.8, 8.6], fov: 42, near: 0.1, far: 100 }}
        >
          {isCombat ? (
            <CombatArenaScene
              shakeRef={shakeRef}
              onHudUpdate={handleHudUpdate}
              onCombatEvents={handleCombatEvents}
              aiController={computeCombatAiInput}
              pausedExternal={combatPaused || settingsOpen || privacyOpen}
            />
          ) : (
            <BoardScene />
          )}
          <CameraRig shakeRef={shakeRef} />
          <PerfSampler domRef={perfDomRef} />
        </Canvas>
      ) : isCombat ? (
        <CombatArena2DView
          onHudUpdate={handleHudUpdate}
          onCombatEvents={handleCombatEvents}
          aiController={computeCombatAiInput}
          pausedExternal={combatPaused || settingsOpen || privacyOpen}
        />
      ) : (
        <Board2DView />
      )}

      {/* Kinematic Arena Transition Banner */}
      {phase === 'transition' && (
        <div className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center bg-black/25">
          <div className="panel-glass border-amber-400/60 rounded-2xl px-8 py-4 font-display text-2xl font-bold text-amber-200 tracking-widest animate-pulse">
            ⚔ BETRETE DIE ARENA ⚔
          </div>
        </div>
      )}

      {/* UI Overlays */}
      <MainMenu connectedGamepads={connectedGamepads} />
      <BoardHUD connectedGamepads={connectedGamepads} />
      <SpellPanel />
      <CombatHudBridge
        hudSetterRef={hudSetterRef}
        paused={combatPaused}
        onTogglePause={() => setCombatPaused((p) => !p)}
        connectedGamepads={connectedGamepads}
      />
      <VictoryOverlay />
      <RulesModal />
      <GameOptionsModal connectedGamepads={connectedGamepads} />
      <GamepadSettingsModal />
      <PrivacyModal />
      <PerfOverlay domRef={perfDomRef} />
      <MagicCircleCursor connectedGamepads={connectedGamepads} />
    </div>
  );
}
