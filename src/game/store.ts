import { create } from 'zustand';
import {
  AimMode,
  ArenaMode,
  BoardMoveRecord,
  BoardPiece,
  CameraPreset,
  CombatOutcome,
  CombatSetup,
  CombatTransitionState,
  Coord,
  Difficulty,
  ElementalTypeId,
  Faction,
  GameLogEntry,
  GameMode,
  GamePhase,
  GraphicsQuality,
  LUMINANCE_MAX,
  MatchStats,
  PieceMoveAnimation,
  ReachableTile,
  RenderMode,
  SpellId,
  SpellTargetState,
  TurnBannerSource,
  TwoDArtStyle,
  VictoryState,
} from './types';
import { createInitialPieces, getOppositeFaction, getUnitDef } from './units';
import {
  advanceLuminanceCycle,
  coordToLabel,
  evaluateVictory,
  getPieceAt,
  getPieceCombatHp,
  getReachableTiles,
  getTile,
  getTileLuminance,
  isSameCoord,
} from './board';
import {
  createInitialSpellsUsed,
  getValidSpellTargets,
  isSpellCastable,
  pickRandomElemental,
  SPELL_DEFINITIONS,
} from './spells';
import { DEFAULT_GAMEPAD_DEADZONE, DEFAULT_GAMEPAD_SENSITIVITY } from './gamepad';
import { createCombatTransitionState } from './combatTransition';
import { DEFAULT_MUSIC_VOLUME } from '../audio/music';
import { DEFAULT_SOUND_VOLUME } from '../audio/sound';

const GAMEPAD_SETTINGS_KEY = 'archon_gamepad_settings_v1';
const AUDIO_SETTINGS_KEY = 'archon_audio_settings_v1';
const RENDER_MODE_KEY = 'archon_render_mode_v1';
const TWO_D_ART_STYLE_KEY = 'archon_2d_art_style_v1';
const SUDDEN_DEATH_KEY = 'archon_sudden_death_v1';
const AIM_MODE_KEY = 'archon_aim_mode_v1';

function loadAimMode(): AimMode {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(AIM_MODE_KEY);
      if (raw === 'free' || raw === 'eight_way') return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'free';
}

function saveAimMode(mode: AimMode): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(AIM_MODE_KEY, mode);
    }
  } catch {
    // ignore storage errors
  }
}

function loadSuddenDeathEnabled(): boolean {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(SUDDEN_DEATH_KEY);
      if (raw === 'false') return false;
      if (raw === 'true') return true;
    }
  } catch {
    // ignore storage errors
  }
  return true;
}

function saveSuddenDeathEnabled(enabled: boolean): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(SUDDEN_DEATH_KEY, enabled ? 'true' : 'false');
    }
  } catch {
    // ignore storage errors
  }
}

function loadRenderMode(): RenderMode {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(RENDER_MODE_KEY);
      if (raw === '2d' || raw === '3d') return raw;
    }
  } catch {
    // ignore storage errors
  }
  return '3d';
}

function saveRenderMode(mode: RenderMode): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(RENDER_MODE_KEY, mode);
    }
  } catch {
    // ignore storage errors
  }
}

function loadTwoDArtStyle(): TwoDArtStyle {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(TWO_D_ART_STYLE_KEY);
      if (raw === 'figures' || raw === 'noble') return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'figures';
}

function saveTwoDArtStyle(style: TwoDArtStyle): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(TWO_D_ART_STYLE_KEY, style);
    }
  } catch {
    // ignore storage errors
  }
}

function clampVolume(value: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.round(Math.max(0, Math.min(1, value)) * 100) / 100;
}

function loadAudioSettings(): { musicVolume: number; soundVolume: number } {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { musicVolume: DEFAULT_MUSIC_VOLUME, soundVolume: DEFAULT_SOUND_VOLUME };
    }
    const raw = window.localStorage.getItem(AUDIO_SETTINGS_KEY);
    if (!raw) {
      return { musicVolume: DEFAULT_MUSIC_VOLUME, soundVolume: DEFAULT_SOUND_VOLUME };
    }
    const parsed = JSON.parse(raw) as { musicVolume?: number; soundVolume?: number };
    return {
      musicVolume:
        typeof parsed.musicVolume === 'number'
          ? clampVolume(parsed.musicVolume, DEFAULT_MUSIC_VOLUME)
          : DEFAULT_MUSIC_VOLUME,
      soundVolume:
        typeof parsed.soundVolume === 'number'
          ? clampVolume(parsed.soundVolume, DEFAULT_SOUND_VOLUME)
          : DEFAULT_SOUND_VOLUME,
    };
  } catch {
    return { musicVolume: DEFAULT_MUSIC_VOLUME, soundVolume: DEFAULT_SOUND_VOLUME };
  }
}

function saveAudioSettings(musicVolume: number, soundVolume: number): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(
        AUDIO_SETTINGS_KEY,
        JSON.stringify({ musicVolume, soundVolume })
      );
    }
  } catch {
    // ignore storage errors
  }
}

function clampDeadzone(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_GAMEPAD_DEADZONE;
  return Math.round(Math.max(0, Math.min(0.45, value)) * 100) / 100;
}

function clampSensitivity(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_GAMEPAD_SENSITIVITY;
  return Math.round(Math.max(0.3, Math.min(2.5, value)) * 100) / 100;
}

function loadGamepadSettings(): { deadzone: number; sensitivity: number } {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { deadzone: DEFAULT_GAMEPAD_DEADZONE, sensitivity: DEFAULT_GAMEPAD_SENSITIVITY };
    }
    const raw = window.localStorage.getItem(GAMEPAD_SETTINGS_KEY);
    if (!raw) {
      return { deadzone: DEFAULT_GAMEPAD_DEADZONE, sensitivity: DEFAULT_GAMEPAD_SENSITIVITY };
    }
    const parsed = JSON.parse(raw) as { deadzone?: number; sensitivity?: number };
    return {
      deadzone:
        typeof parsed.deadzone === 'number'
          ? clampDeadzone(parsed.deadzone)
          : DEFAULT_GAMEPAD_DEADZONE,
      sensitivity:
        typeof parsed.sensitivity === 'number'
          ? clampSensitivity(parsed.sensitivity)
          : DEFAULT_GAMEPAD_SENSITIVITY,
    };
  } catch {
    return { deadzone: DEFAULT_GAMEPAD_DEADZONE, sensitivity: DEFAULT_GAMEPAD_SENSITIVITY };
  }
}

function saveGamepadSettings(deadzone: number, sensitivity: number): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(
        GAMEPAD_SETTINGS_KEY,
        JSON.stringify({ deadzone, sensitivity })
      );
    }
  } catch {
    // ignore storage errors in private browsing / tests
  }
}

export interface ArchonStore {
  // Settings & Mode
  phase: GamePhase;
  gameMode: GameMode;
  arenaMode: ArenaMode;
  aimMode: AimMode;
  suddenDeathEnabled: boolean;
  difficulty: Difficulty;
  graphicsQuality: GraphicsQuality;
  renderMode: RenderMode;
  twoDArtStyle: TwoDArtStyle;
  muted: boolean;
  musicVolume: number;
  soundVolume: number;
  cameraPreset: CameraPreset;
  cameraPresetTrigger: number;
  rulesOpen: boolean;
  gameOptionsOpen: boolean;
  settingsOpen: boolean;
  privacyOpen: boolean;
  spellPanelOpen: boolean;
  gameSessionId: number;
  canResumeGame: boolean;
  resumePhase: 'board' | 'combat' | null;
  gamepadDeadzone: number;
  gamepadCursorSensitivity: number;

  // Board & Cycle State
  pieces: BoardPiece[];
  currentTurn: Faction;
  cycleTurn: number;
  luminancePhase: number; // 0..5
  luminanceDirection: 1 | -1;
  pendingPeakReverse: boolean;
  noCombatCycles: number;
  combatOccurredThisCycle: boolean;
  spellsUsed: Record<Faction, Record<SpellId, boolean>>;
  homePpDrain: Record<Faction, number>;
  lastElemental: ElementalTypeId | null;
  lastSpellCast: { seq: number; spellId: SpellId } | null;

  // Selection, Hover & Animations
  selectedPieceId: string | null;
  reachableTiles: ReachableTile[];
  hoveredTile: Coord | null;
  spellTarget: SpellTargetState | null;
  validSpellCoords: Coord[];
  moveAnimation: PieceMoveAnimation | null;
  recentMoves: BoardMoveRecord[];
  aiThinking: boolean;
  turnBannerSeq: number;
  turnBannerSource: TurnBannerSource | null;
  turnBannerPeak: Faction | null;

  // Combat & Victory
  combatSetup: CombatSetup | null;
  combatTransition: CombatTransitionState | null;
  arenaRevealStartedAt: number | null;
  boardReturnCloseStartedAt: number | null;
  boardRevealStartedAt: number | null;
  lastCombatOutcome: CombatOutcome | null;
  victory: VictoryState | null;
  logs: GameLogEntry[];
  nextLogId: number;
  stats: MatchStats;

  // Actions — Setup & Settings
  startNewGame: (opts?: {
    gameMode?: GameMode;
    arenaMode?: ArenaMode;
    aimMode?: AimMode;
    difficulty?: Difficulty;
    suddenDeathEnabled?: boolean;
  }) => void;
  resumeGame: () => void;
  returnToMenu: () => void;
  setGameMode: (mode: GameMode) => void;
  setArenaMode: (mode: ArenaMode) => void;
  setAimMode: (mode: AimMode) => void;
  setSuddenDeathEnabled: (enabled: boolean) => void;
  setDifficulty: (difficulty: Difficulty) => void;
  setGraphicsQuality: (quality: GraphicsQuality) => void;
  setRenderMode: (mode: RenderMode) => void;
  setTwoDArtStyle: (style: TwoDArtStyle) => void;
  toggleMute: () => void;
  setMusicVolume: (volume: number) => void;
  setSoundVolume: (volume: number) => void;
  resetAudioSettings: () => void;
  setCameraPreset: (preset: CameraPreset) => void;
  setRulesOpen: (open: boolean) => void;
  setGameOptionsOpen: (open: boolean) => void;
  setSettingsOpen: (open: boolean) => void;
  setPrivacyOpen: (open: boolean) => void;
  setSpellPanelOpen: (open: boolean) => void;
  setGamepadDeadzone: (deadzone: number) => void;
  setGamepadCursorSensitivity: (sensitivity: number) => void;
  resetGamepadSettings: () => void;
  setHoveredTile: (coord: Coord | null) => void;
  setAiThinking: (thinking: boolean) => void;

  // Actions — Board Gameplay
  selectTile: (col: number, row: number) => void;
  deselect: () => void;
  executeMove: (pieceId: string, toCol: number, toRow: number, path?: Coord[]) => void;

  // Actions — Spells
  beginSpell: (spellId: SpellId) => void;
  selectRevivePiece: (pieceId: string) => void;
  ceaseConjuring: () => void;
  executeAiSpell: (
    spellId: SpellId,
    params?: { firstPieceId?: string; secondPieceId?: string; targetCoord?: Coord; revivePieceId?: string }
  ) => void;

  // Actions — Combat Flow
  enterCombatFromTransition: () => void;
  clearArenaReveal: () => void;
  startBoardReturnClose: () => void;
  clearBoardReveal: () => void;
  resolveCombat: (outcome: CombatOutcome) => void;

  // Helpers
  isHumanTurn: () => boolean;
  isFactionAi: (faction: Faction) => boolean;
  addLog: (text: string, tone?: GameLogEntry['tone']) => void;
}

function createInitialStats(): MatchStats {
  return {
    cycleTurns: 1,
    totalMoves: 0,
    battlesFought: 0,
    lightBattlesWon: 0,
    darkBattlesWon: 0,
    lightSpellsCast: 0,
    darkSpellsCast: 0,
  };
}

function checkIsVsAi(mode: GameMode): boolean {
  return mode === '1p_light' || mode === '1p_dark' || mode === 'ai_vs_ai';
}

function checkIsFactionAi(mode: GameMode, faction: Faction): boolean {
  if (mode === '2p_local') return false;
  if (mode === 'ai_vs_ai') return true;
  if (mode === '1p_light') return faction === 'dark';
  return faction === 'light';
}

function buildCombatSetup(
  attackerPiece: BoardPiece | null,
  elementalId: ElementalTypeId | null,
  attackerFaction: Faction,
  defenderPiece: BoardPiece,
  col: number,
  row: number,
  luminancePhase: number,
  homePpDrain: Record<Faction, number>,
  initiatedBySpell?: SpellId
): CombatSetup {
  const tile = getTile(col, row);
  const tileLum = getTileLuminance(tile, luminancePhase);

  const defHp = getPieceCombatHp(defenderPiece, tile, luminancePhase, homePpDrain);
  const defenderIsShapeshifter = getUnitDef(defenderPiece.unitId).isShapeshifter;

  let attackerUnitId = elementalId ?? attackerPiece!.unitId;
  const attackerIsShapeshifter = getUnitDef(attackerUnitId).isShapeshifter;

  let attackerStartHp: number;
  let attackerMaxHp: number;
  let attackerBonus: number;

  if (elementalId) {
    const edef = getUnitDef(elementalId);
    attackerStartHp = edef.baseHp;
    attackerMaxHp = edef.baseHp;
    attackerBonus = 0;
  } else {
    const attHp = getPieceCombatHp(attackerPiece!, tile, luminancePhase, homePpDrain);
    attackerStartHp = attHp.startHp;
    attackerMaxHp = attHp.maxHp;
    attackerBonus = attHp.bonus;
  }

  return {
    tile: { col, row },
    tileLabel: coordToLabel(col, row),
    tileLuminance: tileLum,
    initiatedBySpell,
    attacker: {
      pieceId: elementalId ? 'elemental_temp' : attackerPiece!.id,
      unitId: attackerUnitId,
      side: elementalId ? 'elemental' : attackerFaction,
      originalFaction: attackerFaction,
      copiedUnitId: attackerIsShapeshifter ? defenderPiece.unitId : undefined,
      startHp: attackerStartHp,
      maxHp: attackerMaxHp,
      colorBonus: attackerBonus,
      isElemental: Boolean(elementalId),
    },
    defender: {
      pieceId: defenderPiece.id,
      unitId: defenderPiece.unitId,
      side: defenderPiece.faction,
      originalFaction: defenderPiece.faction,
      copiedUnitId: defenderIsShapeshifter ? attackerUnitId : undefined,
      startHp: defHp.startHp,
      maxHp: defHp.maxHp,
      colorBonus: defHp.bonus,
      isElemental: false,
    },
  };
}

export const useArchonStore = create<ArchonStore>((set, get) => {
  const finishTurn = (
    updatedPieces: BoardPiece[],
    hadCombat: boolean,
    extraLogs: Array<{ text: string; tone: GameLogEntry['tone'] }> = [],
    partialUpdates: Partial<ArchonStore> = {}
  ) => {
    const state = get();
    const isEndOfCycle = state.currentTurn === 'dark';
    let pieces = updatedPieces;
    let luminancePhase = partialUpdates.luminancePhase ?? state.luminancePhase;
    let luminanceDirection = partialUpdates.luminanceDirection ?? state.luminanceDirection;
    let pendingPeakReverse = partialUpdates.pendingPeakReverse ?? state.pendingPeakReverse;
    let cycleTurn = state.cycleTurn;
    const combatThisCycle = state.combatOccurredThisCycle || hadCombat;
    let noCombatCycles = hadCombat ? 0 : state.noCombatCycles;
    let peakTriggered: Faction | null = null;
    const logsToAdd = [...extraLogs];

    if (isEndOfCycle) {
      cycleTurn += 1;
      if (!combatThisCycle) {
        noCombatCycles += 1;
      } else {
        noCombatCycles = 0;
      }
      const adv = advanceLuminanceCycle(
        luminancePhase,
        luminanceDirection,
        pendingPeakReverse,
        pieces
      );
      luminancePhase = adv.luminancePhase;
      luminanceDirection = adv.luminanceDirection;
      pendingPeakReverse = adv.pendingPeakReverse;
      pieces = adv.pieces;
      peakTriggered = adv.peakTriggered;
      for (const ev of adv.events) {
        logsToAdd.push({
          text: ev,
          tone: adv.peakTriggered === 'light' ? 'light' : adv.peakTriggered === 'dark' ? 'dark' : 'neutral',
        });
      }
    }

    const victory = evaluateVictory(pieces, noCombatCycles, checkIsVsAi(state.gameMode));

    let nextLogId = state.nextLogId;
    const appendedLogs: GameLogEntry[] = logsToAdd.map((entry) => ({
      id: nextLogId++,
      cycleTurn,
      text: entry.text,
      tone: entry.tone,
    }));

    const nextLogs = [...appendedLogs.reverse(), ...state.logs].slice(0, 40);
    const turnBannerSource: TurnBannerSource = hadCombat
      ? 'combat'
      : partialUpdates.spellsUsed !== undefined
      ? 'spell'
      : 'move';

    set({
      ...partialUpdates,
      pieces,
      luminancePhase,
      luminanceDirection,
      pendingPeakReverse,
      cycleTurn,
      noCombatCycles,
      combatOccurredThisCycle: isEndOfCycle ? false : combatThisCycle,
      currentTurn: getOppositeFaction(state.currentTurn),
      selectedPieceId: null,
      reachableTiles: [],
      spellTarget: null,
      validSpellCoords: [],
      spellPanelOpen: false,
      moveAnimation: partialUpdates.moveAnimation ?? null,
      combatSetup: null,
      combatTransition: null,
      arenaRevealStartedAt: null,
      boardReturnCloseStartedAt: null,
      boardRevealStartedAt: hadCombat ? performance.now() : null,
      phase: victory ? 'gameover' : 'board',
      canResumeGame: false,
      resumePhase: null,
      victory,
      turnBannerSeq: victory ? state.turnBannerSeq : state.turnBannerSeq + 1,
      turnBannerSource: victory ? state.turnBannerSource : turnBannerSource,
      turnBannerPeak: victory ? null : peakTriggered,
      logs: nextLogs,
      nextLogId,
      stats: {
        ...state.stats,
        ...(partialUpdates.stats ?? {}),
        cycleTurns: cycleTurn,
      },
    });
  };

  const initialGpSettings = loadGamepadSettings();
  const initialAudioSettings = loadAudioSettings();

  return {
    phase: 'menu',
    gameMode: '1p_light',
    arenaMode: 'enhanced',
    aimMode: loadAimMode(),
    suddenDeathEnabled: loadSuddenDeathEnabled(),
    difficulty: 'medium',
    graphicsQuality: 'high',
    renderMode: loadRenderMode(),
    twoDArtStyle: loadTwoDArtStyle(),
    muted: false,
    musicVolume: initialAudioSettings.musicVolume,
    soundVolume: initialAudioSettings.soundVolume,
    cameraPreset: 'light',
    cameraPresetTrigger: 0,
    rulesOpen: false,
    gameOptionsOpen: false,
    settingsOpen: false,
    privacyOpen: false,
    spellPanelOpen: false,
    gameSessionId: 0,
    canResumeGame: false,
    resumePhase: null,
    gamepadDeadzone: initialGpSettings.deadzone,
    gamepadCursorSensitivity: initialGpSettings.sensitivity,

    pieces: createInitialPieces(),
    currentTurn: 'light',
    cycleTurn: 1,
    luminancePhase: 0, // Starts at Full Light
    luminanceDirection: 1,
    pendingPeakReverse: false,
    noCombatCycles: 0,
    combatOccurredThisCycle: false,
    spellsUsed: createInitialSpellsUsed(),
    homePpDrain: { light: 0, dark: 0 },
    lastElemental: null,
    lastSpellCast: null,

    selectedPieceId: null,
    reachableTiles: [],
    hoveredTile: null,
    spellTarget: null,
    validSpellCoords: [],
    moveAnimation: null,
    recentMoves: [],
    aiThinking: false,
    turnBannerSeq: 0,
    turnBannerSource: null,
    turnBannerPeak: null,

    combatSetup: null,
    combatTransition: null,
    arenaRevealStartedAt: null,
    boardReturnCloseStartedAt: null,
    boardRevealStartedAt: null,
    lastCombatOutcome: null,
    victory: null,
    logs: [],
    nextLogId: 1,
    stats: createInitialStats(),

    startNewGame: (opts) => {
      const state = get();
      const gameMode = opts?.gameMode ?? state.gameMode;
      const arenaMode = opts?.arenaMode ?? state.arenaMode;
      const aimMode = opts?.aimMode ?? state.aimMode;
      const difficulty = opts?.difficulty ?? state.difficulty;
      const suddenDeathEnabled = opts?.suddenDeathEnabled ?? state.suddenDeathEnabled;
      const cameraPreset: CameraPreset = gameMode === '1p_dark' ? 'dark' : 'light';

      set({
        phase: 'board',
        gameMode,
        arenaMode,
        aimMode,
        suddenDeathEnabled,
        difficulty,
        cameraPreset,
        cameraPresetTrigger: state.cameraPresetTrigger + 1,
        rulesOpen: false,
        gameOptionsOpen: false,
        settingsOpen: false,
        privacyOpen: false,
        spellPanelOpen: false,
        gameSessionId: state.gameSessionId + 1,
        canResumeGame: false,
        resumePhase: null,
        pieces: createInitialPieces(),
        currentTurn: 'light',
        cycleTurn: 1,
        luminancePhase: 0,
        luminanceDirection: 1,
        pendingPeakReverse: false,
        noCombatCycles: 0,
        combatOccurredThisCycle: false,
        spellsUsed: createInitialSpellsUsed(),
        homePpDrain: { light: 0, dark: 0 },
        lastElemental: null,
        lastSpellCast: null,
        selectedPieceId: null,
        reachableTiles: [],
        hoveredTile: null,
        spellTarget: null,
        validSpellCoords: [],
        moveAnimation: null,
        recentMoves: [],
        aiThinking: false,
        turnBannerSeq: state.turnBannerSeq + 1,
        turnBannerSource: 'new_game',
        turnBannerPeak: null,
        combatSetup: null,
        combatTransition: null,
        arenaRevealStartedAt: null,
        boardReturnCloseStartedAt: null,
        boardRevealStartedAt: null,
        lastCombatOutcome: null,
        victory: null,
        logs: [
          {
            id: 1,
            cycleTurn: 1,
            text: 'Die Schlacht zwischen Licht und Dunkelheit beginnt! Licht ist am Zug.',
            tone: 'light',
          },
        ],
        nextLogId: 2,
        stats: createInitialStats(),
      });
    },

    resumeGame: () =>
      set((state) => {
        if (!state.canResumeGame || !state.resumePhase) return state;
        const targetPhase =
          state.resumePhase === 'combat' && state.combatSetup ? 'combat' : 'board';
        return {
          phase: targetPhase,
          canResumeGame: false,
          resumePhase: null,
          arenaRevealStartedAt: null,
          boardReturnCloseStartedAt: null,
          boardRevealStartedAt: null,
          rulesOpen: false,
          gameOptionsOpen: false,
          settingsOpen: false,
          privacyOpen: false,
          spellPanelOpen: false,
        };
      }),

    returnToMenu: () =>
      set((state) => {
        if (state.phase === 'menu') return state;
        const isResumableBoard = state.phase === 'board' || state.phase === 'spell_target';
        const isResumableCombat =
          (state.phase === 'combat' || state.phase === 'transition') && state.combatSetup !== null;
        return {
          phase: 'menu',
          canResumeGame: isResumableBoard || isResumableCombat,
          resumePhase: isResumableCombat ? 'combat' : isResumableBoard ? 'board' : null,
          selectedPieceId: null,
          reachableTiles: [],
          spellTarget: null,
          validSpellCoords: [],
          spellPanelOpen: false,
          moveAnimation: null,
          combatSetup: isResumableCombat ? state.combatSetup : null,
          combatTransition: null,
          arenaRevealStartedAt: null,
          boardReturnCloseStartedAt: null,
          boardRevealStartedAt: null,
          aiThinking: false,
        };
      }),

    setGameMode: (gameMode) => set({ gameMode }),
    setArenaMode: (arenaMode) => set({ arenaMode }),
    setAimMode: (aimMode) =>
      set(() => {
        saveAimMode(aimMode);
        return { aimMode };
      }),
    setSuddenDeathEnabled: (suddenDeathEnabled) =>
      set(() => {
        saveSuddenDeathEnabled(suddenDeathEnabled);
        return { suddenDeathEnabled };
      }),
    setDifficulty: (difficulty) => set({ difficulty }),
    setGraphicsQuality: (graphicsQuality) => set({ graphicsQuality }),
    setRenderMode: (renderMode) =>
      set(() => {
        saveRenderMode(renderMode);
        return { renderMode };
      }),
    setTwoDArtStyle: (twoDArtStyle) =>
      set(() => {
        saveTwoDArtStyle(twoDArtStyle);
        return { twoDArtStyle };
      }),
    toggleMute: () => set((s) => ({ muted: !s.muted })),
    setMusicVolume: (val) =>
      set((s) => {
        const musicVolume = clampVolume(val, DEFAULT_MUSIC_VOLUME);
        saveAudioSettings(musicVolume, s.soundVolume);
        return { musicVolume };
      }),
    setSoundVolume: (val) =>
      set((s) => {
        const soundVolume = clampVolume(val, DEFAULT_SOUND_VOLUME);
        saveAudioSettings(s.musicVolume, soundVolume);
        return { soundVolume };
      }),
    resetAudioSettings: () =>
      set(() => {
        saveAudioSettings(DEFAULT_MUSIC_VOLUME, DEFAULT_SOUND_VOLUME);
        return {
          musicVolume: DEFAULT_MUSIC_VOLUME,
          soundVolume: DEFAULT_SOUND_VOLUME,
        };
      }),
    setCameraPreset: (cameraPreset) =>
      set((s) => ({ cameraPreset, cameraPresetTrigger: s.cameraPresetTrigger + 1 })),
    setRulesOpen: (rulesOpen) => set({ rulesOpen }),
    setGameOptionsOpen: (gameOptionsOpen) => set({ gameOptionsOpen }),
    setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
    setPrivacyOpen: (privacyOpen) => set({ privacyOpen }),
    setSpellPanelOpen: (spellPanelOpen) => set({ spellPanelOpen }),
    setGamepadDeadzone: (val) =>
      set((s) => {
        const gamepadDeadzone = clampDeadzone(val);
        saveGamepadSettings(gamepadDeadzone, s.gamepadCursorSensitivity);
        return { gamepadDeadzone };
      }),
    setGamepadCursorSensitivity: (val) =>
      set((s) => {
        const gamepadCursorSensitivity = clampSensitivity(val);
        saveGamepadSettings(s.gamepadDeadzone, gamepadCursorSensitivity);
        return { gamepadCursorSensitivity };
      }),
    resetGamepadSettings: () =>
      set(() => {
        saveGamepadSettings(DEFAULT_GAMEPAD_DEADZONE, DEFAULT_GAMEPAD_SENSITIVITY);
        return {
          gamepadDeadzone: DEFAULT_GAMEPAD_DEADZONE,
          gamepadCursorSensitivity: DEFAULT_GAMEPAD_SENSITIVITY,
        };
      }),
    setHoveredTile: (hoveredTile) => set({ hoveredTile }),
    setAiThinking: (aiThinking) => set({ aiThinking }),

    addLog: (text, tone = 'neutral') =>
      set((s) => ({
        logs: [{ id: s.nextLogId, cycleTurn: s.cycleTurn, text, tone }, ...s.logs].slice(0, 40),
        nextLogId: s.nextLogId + 1,
      })),

    isFactionAi: (faction) => checkIsFactionAi(get().gameMode, faction),
    isHumanTurn: () => !checkIsFactionAi(get().gameMode, get().currentTurn),

    deselect: () => {
      const state = get();
      if (state.phase === 'spell_target') {
        get().ceaseConjuring();
        return;
      }
      set({ selectedPieceId: null, reachableTiles: [] });
    },

    selectTile: (col, row) => {
      const state = get();
      if (state.aiThinking || !state.isHumanTurn()) return;

      // Handle spell targeting mode
      if (state.phase === 'spell_target' && state.spellTarget) {
        const isValid = state.validSpellCoords.some((c) => c.col === col && c.row === row);
        if (!isValid) return;

        const { spellId, casterFaction, step, firstPieceId, revivePieceId } = state.spellTarget;
        const targetPiece = getPieceAt(state.pieces, col, row);

        const consumeSpell = (faction: Faction, id: SpellId) => ({
          spellsUsed: {
            ...state.spellsUsed,
            [faction]: { ...state.spellsUsed[faction], [id]: true },
          },
          homePpDrain: {
            ...state.homePpDrain,
            [faction]: Math.min(7, state.homePpDrain[faction] + 1),
          },
          lastSpellCast: { seq: (state.lastSpellCast?.seq ?? 0) + 1, spellId: id },
          stats: {
            ...state.stats,
            lightSpellsCast:
              faction === 'light' ? state.stats.lightSpellsCast + 1 : state.stats.lightSpellsCast,
            darkSpellsCast:
              faction === 'dark' ? state.stats.darkSpellsCast + 1 : state.stats.darkSpellsCast,
          },
        });

        if (spellId === 'heal' && targetPiece) {
          const updated = state.pieces.map((p) =>
            p.id === targetPiece.id ? { ...p, wounds: 0 } : p
          );
          finishTurn(
            updated,
            false,
            [
              {
                text: `${casterFaction === 'light' ? 'Wizard' : 'Sorceress'} wirkt Heal auf ${getUnitDef(targetPiece.unitId).name} (${coordToLabel(col, row)}).`,
                tone: 'spell',
              },
            ],
            consumeSpell(casterFaction, 'heal')
          );
          return;
        }

        if (spellId === 'imprison' && targetPiece) {
          const updated = state.pieces.map((p) =>
            p.id === targetPiece.id ? { ...p, imprisoned: true } : p
          );
          finishTurn(
            updated,
            false,
            [
              {
                text: `${casterFaction === 'light' ? 'Wizard' : 'Sorceress'} wirkt Imprison auf ${getUnitDef(targetPiece.unitId).name} (${coordToLabel(col, row)})!`,
                tone: 'spell',
              },
            ],
            consumeSpell(casterFaction, 'imprison')
          );
          return;
        }

        if (spellId === 'summon_elemental' && targetPiece) {
          const elementalId = pickRandomElemental(state.lastElemental);
          const consumed = consumeSpell(casterFaction, 'summon_elemental');
          const setup = buildCombatSetup(
            null,
            elementalId,
            casterFaction,
            targetPiece,
            col,
            row,
            state.luminancePhase,
            consumed.homePpDrain,
            'summon_elemental'
          );
          const now = performance.now();
          set({
            ...consumed,
            lastElemental: elementalId,
            spellTarget: null,
            validSpellCoords: [],
            spellPanelOpen: false,
            moveAnimation: null,
            combatSetup: setup,
            combatTransition: createCombatTransitionState(now, null, 'summon_elemental', null),
            phase: 'transition',
          });
          get().addLog(
            `${casterFaction === 'light' ? 'Wizard' : 'Sorceress'} beschwört ${getUnitDef(elementalId).name} gegen ${getUnitDef(targetPiece.unitId).name} auf ${coordToLabel(col, row)}!`,
            'spell'
          );
          return;
        }

        if (spellId === 'teleport') {
          if (step === 1 && targetPiece) {
            const nextTargets = getValidSpellTargets(
              'teleport',
              2,
              casterFaction,
              state.pieces,
              state.luminancePhase,
              targetPiece.id
            );
            set({
              spellTarget: {
                spellId: 'teleport',
                casterFaction,
                step: 2,
                firstPieceId: targetPiece.id,
              },
              validSpellCoords: nextTargets,
            });
            return;
          }
          if (step === 2 && firstPieceId) {
            const mover = state.pieces.find((p) => p.id === firstPieceId);
            if (!mover) return;
            const consumed = consumeSpell(casterFaction, 'teleport');
            const defender = getPieceAt(state.pieces, col, row);

            if (defender && defender.faction !== casterFaction) {
              const setup = buildCombatSetup(
                mover,
                null,
                casterFaction,
                defender,
                col,
                row,
                state.luminancePhase,
                consumed.homePpDrain,
                'teleport'
              );
              const now = performance.now();
              const teleportMoveAnim: PieceMoveAnimation = {
                pieceId: mover.id,
                path: [
                  { col: mover.col, row: mover.row },
                  { col, row },
                ],
                isTeleport: true,
                startedAt: now,
                durationMs: 420,
              };
              set({
                ...consumed,
                spellTarget: null,
                validSpellCoords: [],
                spellPanelOpen: false,
                moveAnimation: teleportMoveAnim,
                combatSetup: setup,
                combatTransition: createCombatTransitionState(
                  now,
                  teleportMoveAnim,
                  'teleport',
                  { col: mover.col, row: mover.row }
                ),
                phase: 'transition',
              });
              get().addLog(
                `Teleport-Angriff! ${getUnitDef(mover.unitId).name} greift ${getUnitDef(defender.unitId).name} auf ${coordToLabel(col, row)} an!`,
                'combat'
              );
              return;
            }

            const updated = state.pieces.map((p) =>
              p.id === mover.id ? { ...p, col, row } : p
            );
            finishTurn(
              updated,
              false,
              [
                {
                  text: `Teleport: ${getUnitDef(mover.unitId).name} versetzt nach ${coordToLabel(col, row)}.`,
                  tone: 'spell',
                },
              ],
              {
                ...consumed,
                moveAnimation: {
                  pieceId: mover.id,
                  path: [
                    { col: mover.col, row: mover.row },
                    { col, row },
                  ],
                  isTeleport: true,
                  startedAt: performance.now(),
                  durationMs: 450,
                },
              }
            );
            return;
          }
        }

        if (spellId === 'exchange') {
          if (step === 1 && targetPiece) {
            const nextTargets = getValidSpellTargets(
              'exchange',
              2,
              casterFaction,
              state.pieces,
              state.luminancePhase,
              targetPiece.id
            );
            set({
              spellTarget: {
                spellId: 'exchange',
                casterFaction,
                step: 2,
                firstPieceId: targetPiece.id,
              },
              validSpellCoords: nextTargets,
            });
            return;
          }
          if (step === 2 && firstPieceId && targetPiece) {
            const first = state.pieces.find((p) => p.id === firstPieceId);
            if (!first) return;
            const updated = state.pieces.map((p) => {
              if (p.id === first.id) return { ...p, col: targetPiece.col, row: targetPiece.row };
              if (p.id === targetPiece.id) return { ...p, col: first.col, row: first.row };
              return p;
            });
            finishTurn(
              updated,
              false,
              [
                {
                  text: `Exchange: ${getUnitDef(first.unitId).name} und ${getUnitDef(targetPiece.unitId).name} tauschen die Plätze!`,
                  tone: 'spell',
                },
              ],
              consumeSpell(casterFaction, 'exchange')
            );
            return;
          }
        }

        if (spellId === 'revive' && step === 2 && revivePieceId) {
          const fallen = state.pieces.find((p) => p.id === revivePieceId);
          if (!fallen) return;
          const updated = state.pieces.map((p) =>
            p.id === revivePieceId
              ? { ...p, alive: true, wounds: 0, imprisoned: false, col, row }
              : p
          );
          finishTurn(
            updated,
            false,
            [
              {
                text: `Revive: ${getUnitDef(fallen.unitId).name} kehrt auf ${coordToLabel(col, row)} zurück!`,
                tone: 'spell',
              },
            ],
            consumeSpell(casterFaction, 'revive')
          );
          return;
        }
        return;
      }

      // Standard board phase
      if (state.phase !== 'board') return;

      // If a piece is already selected and user clicks a reachable tile, execute move
      if (state.selectedPieceId) {
        const reach = state.reachableTiles.find((r) => r.col === col && r.row === row);
        if (reach) {
          get().executeMove(state.selectedPieceId, col, row, reach.path);
          return;
        }
      }

      // Otherwise select own non-imprisoned piece
      const clickedPiece = getPieceAt(state.pieces, col, row);
      if (clickedPiece && clickedPiece.faction === state.currentTurn && !clickedPiece.imprisoned) {
        if (state.selectedPieceId === clickedPiece.id) {
          set({ selectedPieceId: null, reachableTiles: [] });
        } else {
          const reachable = getReachableTiles(clickedPiece, state.pieces);
          set({
            selectedPieceId: clickedPiece.id,
            reachableTiles: reachable,
            spellPanelOpen: false,
          });
        }
      } else {
        set({ selectedPieceId: null, reachableTiles: [] });
      }
    },

    executeMove: (pieceId, toCol, toRow, providedPath) => {
      const state = get();
      if (state.phase !== 'board') return;
      const piece = state.pieces.find((p) => p.id === pieceId && p.alive);
      if (!piece || piece.imprisoned || piece.faction !== state.currentTurn) return;

      const def = getUnitDef(piece.unitId);
      const reachable = getReachableTiles(piece, state.pieces);
      const targetReach = reachable.find((r) => r.col === toCol && r.row === toRow);
      if (!targetReach) return;

      const path = providedPath ?? targetReach.path;
      const defender = getPieceAt(state.pieces, toCol, toRow);

      const now = performance.now();
      const moveAnim: PieceMoveAnimation = {
        pieceId: piece.id,
        path,
        isTeleport: def.moveType === 'teleport',
        startedAt: now,
        durationMs: def.moveType === 'teleport' ? 420 : Math.max(300, Math.min(680, (path.length - 1) * 160)),
      };

      const moveRecord: BoardMoveRecord = {
        faction: piece.faction,
        pieceId: piece.id,
        from: { col: piece.col, row: piece.row },
        to: { col: toCol, row: toRow },
      };
      const nextRecentMoves = [moveRecord, ...state.recentMoves].slice(0, 12);

      if (defender && defender.faction !== piece.faction) {
        const setup = buildCombatSetup(
          piece,
          null,
          piece.faction,
          defender,
          toCol,
          toRow,
          state.luminancePhase,
          state.homePpDrain
        );
        set({
          selectedPieceId: null,
          reachableTiles: [],
          spellPanelOpen: false,
          moveAnimation: moveAnim,
          recentMoves: nextRecentMoves,
          combatSetup: setup,
          combatTransition: createCombatTransitionState(now, moveAnim, undefined, {
            col: piece.col,
            row: piece.row,
          }),
          phase: 'transition',
          stats: { ...state.stats, totalMoves: state.stats.totalMoves + 1 },
        });
        get().addLog(
          `Kampf auf ${coordToLabel(toCol, toRow)}: ${def.name} greift ${getUnitDef(defender.unitId).name} an!`,
          'combat'
        );
        return;
      }

      const updatedPieces = state.pieces.map((p) =>
        p.id === piece.id ? { ...p, col: toCol, row: toRow } : p
      );

      finishTurn(
        updatedPieces,
        false,
        [
          {
            text: `${def.name} zieht nach ${coordToLabel(toCol, toRow)}.`,
            tone: piece.faction,
          },
        ],
        {
          moveAnimation: moveAnim,
          recentMoves: nextRecentMoves,
          stats: { ...state.stats, totalMoves: state.stats.totalMoves + 1 },
        }
      );
    },

    beginSpell: (spellId) => {
      const state = get();
      if (state.phase !== 'board' && state.phase !== 'spell_target') return;

      const check = isSpellCastable(
        spellId,
        state.currentTurn,
        state.pieces,
        state.spellsUsed,
        state.luminancePhase
      );
      if (!check.ok) return;

      // Shift Time executes immediately
      if (spellId === 'shift_time') {
        const atPeak = state.luminancePhase === 0 || state.luminancePhase === LUMINANCE_MAX;
        const cancellingReverse = atPeak && state.pendingPeakReverse;
        const nextDir: 1 | -1 = state.luminanceDirection === 1 ? -1 : 1;
        const faction = state.currentTurn;
        finishTurn(
          state.pieces,
          false,
          [
            {
              text: cancellingReverse
                ? `Shift Time hebt den ausstehenden Peak Reverse wieder auf!`
                : atPeak
                ? `Shift Time (Peak Reverse)! Beim nächsten Zykluswechsel springt das Brett ins Extrem!`
                : `Shift Time! Der Luminanz-Zyklus kehrt seine Richtung um.`,
              tone: 'spell',
            },
          ],
          {
            luminanceDirection: atPeak ? state.luminanceDirection : nextDir,
            pendingPeakReverse: atPeak ? !state.pendingPeakReverse : state.pendingPeakReverse,
            spellsUsed: {
              ...state.spellsUsed,
              [faction]: { ...state.spellsUsed[faction], shift_time: true },
            },
            homePpDrain: {
              ...state.homePpDrain,
              [faction]: Math.min(7, state.homePpDrain[faction] + 1),
            },
            lastSpellCast: { seq: (state.lastSpellCast?.seq ?? 0) + 1, spellId: 'shift_time' },
            stats: {
              ...state.stats,
              lightSpellsCast:
                faction === 'light' ? state.stats.lightSpellsCast + 1 : state.stats.lightSpellsCast,
              darkSpellsCast:
                faction === 'dark' ? state.stats.darkSpellsCast + 1 : state.stats.darkSpellsCast,
            },
          }
        );
        return;
      }

      if (spellId === 'revive') {
        set({
          phase: 'spell_target',
          selectedPieceId: null,
          reachableTiles: [],
          spellTarget: {
            spellId: 'revive',
            casterFaction: state.currentTurn,
            step: 1,
          },
          validSpellCoords: [],
          spellPanelOpen: true,
        });
        return;
      }

      const validCoords = getValidSpellTargets(
        spellId,
        1,
        state.currentTurn,
        state.pieces,
        state.luminancePhase
      );
      set({
        phase: 'spell_target',
        selectedPieceId: null,
        reachableTiles: [],
        spellTarget: {
          spellId,
          casterFaction: state.currentTurn,
          step: 1,
        },
        validSpellCoords: validCoords,
        spellPanelOpen: false,
      });
    },

    selectRevivePiece: (pieceId) => {
      const state = get();
      if (state.phase !== 'spell_target' || state.spellTarget?.spellId !== 'revive') return;
      const fallen = state.pieces.find(
        (p) => p.id === pieceId && !p.alive && p.faction === state.spellTarget!.casterFaction
      );
      if (!fallen) return;
      const spawns = getValidSpellTargets(
        'revive',
        2,
        state.spellTarget.casterFaction,
        state.pieces,
        state.luminancePhase
      );
      set({
        spellTarget: {
          ...state.spellTarget,
          step: 2,
          revivePieceId: pieceId,
        },
        validSpellCoords: spawns,
        spellPanelOpen: false,
      });
    },

    ceaseConjuring: () => {
      const state = get();
      if (state.phase === 'spell_target') {
        set({
          phase: 'board',
          spellTarget: null,
          validSpellCoords: [],
          spellPanelOpen: false,
        });
        get().addLog('Cease Conjuring — Zauber abgebrochen.', 'neutral');
      }
    },

    executeAiSpell: (spellId, params) => {
      const state = get();
      if (state.phase !== 'board') return;
      const faction = state.currentTurn;
      const check = isSpellCastable(
        spellId,
        faction,
        state.pieces,
        state.spellsUsed,
        state.luminancePhase
      );
      if (!check.ok) return;

      if (spellId === 'shift_time') {
        get().beginSpell('shift_time');
        return;
      }

      const isCoordIn = (coords: readonly Coord[], col: number, row: number) =>
        coords.some((c) => c.col === col && c.row === row);

      const consumeSpell = () => ({
        spellsUsed: {
          ...state.spellsUsed,
          [faction]: { ...state.spellsUsed[faction], [spellId]: true },
        },
        homePpDrain: {
          ...state.homePpDrain,
          [faction]: Math.min(7, state.homePpDrain[faction] + 1),
        },
        lastSpellCast: { seq: (state.lastSpellCast?.seq ?? 0) + 1, spellId },
        stats: {
          ...state.stats,
          lightSpellsCast:
            faction === 'light' ? state.stats.lightSpellsCast + 1 : state.stats.lightSpellsCast,
          darkSpellsCast:
            faction === 'dark' ? state.stats.darkSpellsCast + 1 : state.stats.darkSpellsCast,
        },
      });

      if (spellId === 'heal' && params?.firstPieceId) {
        const target = state.pieces.find((p) => p.id === params.firstPieceId && p.alive);
        const valid = getValidSpellTargets('heal', 1, faction, state.pieces, state.luminancePhase);
        if (!target || !isCoordIn(valid, target.col, target.row)) return;
        const updated = state.pieces.map((p) => (p.id === target.id ? { ...p, wounds: 0 } : p));
        finishTurn(
          updated,
          false,
          [
            {
              text: `${faction === 'light' ? 'Wizard' : 'Sorceress'} wirkt Heal auf ${getUnitDef(target.unitId).name}!`,
              tone: 'spell',
            },
          ],
          consumeSpell()
        );
        return;
      }

      if (spellId === 'imprison' && params?.firstPieceId) {
        const target = state.pieces.find((p) => p.id === params.firstPieceId && p.alive);
        const valid = getValidSpellTargets('imprison', 1, faction, state.pieces, state.luminancePhase);
        if (!target || !isCoordIn(valid, target.col, target.row)) return;
        const updated = state.pieces.map((p) =>
          p.id === target.id ? { ...p, imprisoned: true } : p
        );
        finishTurn(
          updated,
          false,
          [
            {
              text: `${faction === 'light' ? 'Wizard' : 'Sorceress'} wirkt Imprison auf ${getUnitDef(target.unitId).name}!`,
              tone: 'spell',
            },
          ],
          consumeSpell()
        );
        return;
      }

      if (spellId === 'summon_elemental' && params?.firstPieceId) {
        const target = state.pieces.find((p) => p.id === params.firstPieceId && p.alive);
        const valid = getValidSpellTargets(
          'summon_elemental',
          1,
          faction,
          state.pieces,
          state.luminancePhase
        );
        if (!target || !isCoordIn(valid, target.col, target.row)) return;
        const elementalId = pickRandomElemental(state.lastElemental);
        const consumed = consumeSpell();
        const setup = buildCombatSetup(
          null,
          elementalId,
          faction,
          target,
          target.col,
          target.row,
          state.luminancePhase,
          consumed.homePpDrain,
          'summon_elemental'
        );
        const now = performance.now();
        set({
          ...consumed,
          lastElemental: elementalId,
          spellTarget: null,
          validSpellCoords: [],
          spellPanelOpen: false,
          moveAnimation: null,
          combatSetup: setup,
          combatTransition: createCombatTransitionState(now, null, 'summon_elemental', null),
          phase: 'transition',
        });
        get().addLog(
          `${faction === 'light' ? 'Wizard' : 'Sorceress'} beschwört ${getUnitDef(elementalId).name} gegen ${getUnitDef(target.unitId).name}!`,
          'spell'
        );
        return;
      }

      if (spellId === 'revive' && params?.revivePieceId && params?.targetCoord) {
        const fallen = state.pieces.find(
          (p) => p.id === params.revivePieceId && !p.alive && p.faction === faction
        );
        const { col, row } = params.targetCoord;
        const valid = getValidSpellTargets('revive', 2, faction, state.pieces, state.luminancePhase);
        if (!fallen || !isCoordIn(valid, col, row)) return;
        const updated = state.pieces.map((p) =>
          p.id === fallen.id
            ? { ...p, alive: true, wounds: 0, imprisoned: false, col, row }
            : p
        );
        finishTurn(
          updated,
          false,
          [
            {
              text: `Revive: ${getUnitDef(fallen.unitId).name} erwacht auf ${coordToLabel(col, row)}!`,
              tone: 'spell',
            },
          ],
          consumeSpell()
        );
        return;
      }

      if (spellId === 'exchange' && params?.firstPieceId && params?.secondPieceId) {
        const a = state.pieces.find((p) => p.id === params.firstPieceId && p.alive);
        const b = state.pieces.find((p) => p.id === params.secondPieceId && p.alive);
        if (!a || !b) return;
        const valid1 = getValidSpellTargets('exchange', 1, faction, state.pieces, state.luminancePhase);
        const valid2 = getValidSpellTargets(
          'exchange',
          2,
          faction,
          state.pieces,
          state.luminancePhase,
          a.id
        );
        if (!isCoordIn(valid1, a.col, a.row) || !isCoordIn(valid2, b.col, b.row)) return;
        const updated = state.pieces.map((p) => {
          if (p.id === a.id) return { ...p, col: b.col, row: b.row };
          if (p.id === b.id) return { ...p, col: a.col, row: a.row };
          return p;
        });
        finishTurn(
          updated,
          false,
          [
            {
              text: `Exchange: ${getUnitDef(a.unitId).name} tauscht Platz mit ${getUnitDef(b.unitId).name}!`,
              tone: 'spell',
            },
          ],
          consumeSpell()
        );
        return;
      }

      if (spellId === 'teleport' && params?.firstPieceId && params?.targetCoord) {
        const mover = state.pieces.find((p) => p.id === params.firstPieceId && p.alive);
        if (!mover) return;
        const { col, row } = params.targetCoord;
        const valid1 = getValidSpellTargets('teleport', 1, faction, state.pieces, state.luminancePhase);
        const valid2 = getValidSpellTargets(
          'teleport',
          2,
          faction,
          state.pieces,
          state.luminancePhase,
          mover.id
        );
        if (!isCoordIn(valid1, mover.col, mover.row) || !isCoordIn(valid2, col, row)) return;
        const consumed = consumeSpell();
        const defender = getPieceAt(state.pieces, col, row);
        if (defender && defender.faction !== faction) {
          const setup = buildCombatSetup(
            mover,
            null,
            faction,
            defender,
            col,
            row,
            state.luminancePhase,
            consumed.homePpDrain,
            'teleport'
          );
          const now = performance.now();
          const teleportMoveAnim: PieceMoveAnimation = {
            pieceId: mover.id,
            path: [
              { col: mover.col, row: mover.row },
              { col, row },
            ],
            isTeleport: true,
            startedAt: now,
            durationMs: 420,
          };
          set({
            ...consumed,
            spellTarget: null,
            validSpellCoords: [],
            spellPanelOpen: false,
            moveAnimation: teleportMoveAnim,
            combatSetup: setup,
            combatTransition: createCombatTransitionState(
              now,
              teleportMoveAnim,
              'teleport',
              { col: mover.col, row: mover.row }
            ),
            phase: 'transition',
          });
          get().addLog(
            `Teleport-Angriff! ${getUnitDef(mover.unitId).name} stürzt sich auf ${getUnitDef(defender.unitId).name}!`,
            'combat'
          );
          return;
        }
        const updated = state.pieces.map((p) => (p.id === mover.id ? { ...p, col, row } : p));
        finishTurn(
          updated,
          false,
          [
            {
              text: `Teleport: ${getUnitDef(mover.unitId).name} erscheint auf ${coordToLabel(col, row)}.`,
              tone: 'spell',
            },
          ],
          {
            ...consumed,
            moveAnimation: {
              pieceId: mover.id,
              path: [
                { col: mover.col, row: mover.row },
                { col, row },
              ],
              isTeleport: true,
              startedAt: performance.now(),
              durationMs: 450,
            },
          }
        );
      }
    },

    enterCombatFromTransition: () => {
      if (get().phase === 'transition' && get().combatSetup) {
        set({
          phase: 'combat',
          combatTransition: null,
          moveAnimation: null,
          arenaRevealStartedAt: performance.now(),
          boardReturnCloseStartedAt: null,
          boardRevealStartedAt: null,
        });
      }
    },

    clearArenaReveal: () => {
      if (get().arenaRevealStartedAt !== null) {
        set({ arenaRevealStartedAt: null });
      }
    },

    startBoardReturnClose: () => {
      const st = get();
      if (st.phase === 'combat' && st.boardReturnCloseStartedAt === null) {
        set({ boardReturnCloseStartedAt: performance.now() });
      }
    },

    clearBoardReveal: () => {
      if (get().boardRevealStartedAt !== null) {
        set({ boardRevealStartedAt: null });
      }
    },

    resolveCombat: (outcome) => {
      const state = get();
      const setup = state.combatSetup;
      if (state.phase !== 'combat' || !setup) return;

      const { attacker, defender, tile, tileLabel } = setup;
      const attDef = getUnitDef(attacker.unitId);
      const defDef = getUnitDef(defender.unitId);

      let lightWon = state.stats.lightBattlesWon;
      let darkWon = state.stats.darkBattlesWon;
      const logEntries: Array<{ text: string; tone: GameLogEntry['tone'] }> = [];

      const updatedPieces = state.pieces.map((p) => {
        if (!attacker.isElemental && p.id === attacker.pieceId) {
          if (outcome.winner === 'attacker') {
            const damageTaken = Math.max(0, attacker.startHp - outcome.attackerRemainingHp);
            const isShapeshifter = Boolean(attDef.isShapeshifter);
            const nextWounds = isShapeshifter
              ? 0
              : Math.min(attDef.maxHp - 0.5, Number((p.wounds + damageTaken).toFixed(1)));
            return { ...p, col: tile.col, row: tile.row, wounds: nextWounds, alive: true };
          }
          // Attacker died (defender won or double_ko)
          return { ...p, alive: false, imprisoned: false };
        }

        if (p.id === defender.pieceId) {
          if (outcome.winner === 'defender') {
            const damageTaken = Math.max(0, defender.startHp - outcome.defenderRemainingHp);
            const isShapeshifter = Boolean(defDef.isShapeshifter);
            const nextWounds = isShapeshifter
              ? 0
              : Math.min(defDef.maxHp - 0.5, Number((p.wounds + damageTaken).toFixed(1)));
            return { ...p, wounds: nextWounds, alive: true };
          }
          // Defender died (attacker won or double_ko)
          return { ...p, alive: false, imprisoned: false };
        }
        return p;
      });

      if (outcome.winner === 'double_ko') {
        logEntries.push({
          text: `Doppel-K.o. auf ${tileLabel}! Sowohl ${attDef.name} als auch ${defDef.name} fallen!`,
          tone: 'combat',
        });
      } else if (outcome.winner === 'attacker') {
        if (attacker.originalFaction === 'light') lightWon++;
        else darkWon++;
        logEntries.push({
          text: attacker.isElemental
            ? `${attDef.name} vernichtet ${defDef.name} auf ${tileLabel} und löst sich auf!`
            : `${attDef.name} besiegt ${defDef.name} und erobert ${tileLabel}!`,
          tone: attacker.originalFaction,
        });
      } else {
        if (defender.originalFaction === 'light') lightWon++;
        else darkWon++;
        logEntries.push({
          text: `${defDef.name} verteidigt ${tileLabel} erfolgreich gegen ${attDef.name}!`,
          tone: defender.originalFaction,
        });
      }

      finishTurn(updatedPieces, true, logEntries, {
        lastCombatOutcome: outcome,
        stats: {
          ...state.stats,
          battlesFought: state.stats.battlesFought + 1,
          lightBattlesWon: lightWon,
          darkBattlesWon: darkWon,
        },
      });
    },
  };
});

export { isSameCoord, SPELL_DEFINITIONS };
