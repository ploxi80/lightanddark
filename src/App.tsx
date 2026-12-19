import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { useArchonStore } from './game/store';
import { useConnectedGamepads } from './game/gamepad';
import { chooseBoardAiAction, computeCombatAiInput } from './game/ai';
import { computeAiTurnDelayMs } from './game/turnTiming';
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
import { CombatIntroOverlay } from './components/ui/CombatIntroOverlay';
import { TurnBannerOverlay } from './components/ui/TurnBannerOverlay';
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
  const combatTransition = useArchonStore((s) => s.combatTransition);
  const enterCombatFromTransition = useArchonStore((s) => s.enterCombatFromTransition);
  const currentTurn = useArchonStore((s) => s.currentTurn);
  const turnBannerSeq = useArchonStore((s) => s.turnBannerSeq);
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

  // Single authoritative combat transition scheduler (3D & 2D synchronized with audio & VS overlay)
  useEffect(() => {
    if (phase !== 'transition') return;
    setCombatPaused(false);
    hudSetterRef.current?.(null);

    if (!combatTransition) {
      soundManager.playSwordClash();
      const fallbackTimer = window.setTimeout(() => {
        enterCombatFromTransition();
      }, 950);
      return () => window.clearTimeout(fallbackTimer);
    }

    const now = performance.now();
    const ascendDelay = Math.max(
      0,
      combatTransition.startedAt + combatTransition.approachDurationMs - now
    );
    const clashDelay = Math.max(
      0,
      combatTransition.startedAt +
        combatTransition.approachDurationMs +
        combatTransition.ascendDurationMs -
        now
    );
    const doneDelay = Math.max(
      0,
      combatTransition.startedAt + combatTransition.totalDurationMs - now
    );

    const ascendTimer = window.setTimeout(() => {
      soundManager.playCombatAscend();
    }, ascendDelay);

    const clashTimer = window.setTimeout(() => {
      soundManager.playSwordClash();
    }, clashDelay);

    const doneTimer = window.setTimeout(() => {
      enterCombatFromTransition();
    }, doneDelay);

    return () => {
      window.clearTimeout(ascendTimer);
      window.clearTimeout(clashTimer);
      window.clearTimeout(doneTimer);
    };
  }, [phase, combatTransition, enterCombatFromTransition]);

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
    const delayMs = computeAiTurnDelayMs(gameMode, st.turnBannerSource, st.moveAnimation);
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
  }, [phase, currentTurn, gameMode, turnBannerSeq]);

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

      {/* Cinematic Turn Change Banner ("Light's Turn" / "Dark's Turn" for 3D & 2D modes) */}
      <TurnBannerOverlay />

      {/* Cinematic Combat Intro Overlay ("VS" Showdown for both 3D & 2D modes) */}
      <CombatIntroOverlay />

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
