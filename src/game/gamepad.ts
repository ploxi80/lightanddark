import { useEffect, useState } from 'react';
import { Coord, Faction, GameMode, GamePhase } from './types';

export interface CombatControlInput {
  moveX: number; // -1..1
  moveZ: number; // -1..1
  aimX?: number; // optional explicit aim vector (mouse or right stick)
  aimZ?: number;
  fire: boolean;
}

export interface BoardGamepadFrame {
  connected: boolean;
  cursorX: number; // -1..1 (Left Stick with curve, or D-Pad)
  cursorY: number; // -1..1
  usingDpad: boolean;
  camOrbitX: number; // -1..1 (Right Stick X)
  camOrbitY: number; // -1..1 (Right Stick Y)
  zoomIn: number; // 0..1 (L1 / LB)
  zoomOut: number; // 0..1 (L2 / LT)
  confirmPressed: boolean; // A / Cross (edge-triggered)
  cancelPressed: boolean; // B / Circle (edge-triggered)
  spellsPressed: boolean; // Y / Triangle (edge-triggered)
  anyActivity: boolean;
}

export interface VirtualCursorRuntime {
  active: boolean;
  x: number;
  y: number;
  overCanvas: boolean;
  hoveredBoardTile: Coord | null;
  cameraOrbitX: number;
  cameraOrbitY: number;
  cameraZoomDelta: number; // >0 = zoom out (L2), <0 = zoom in (L1)
}

export type ActiveInputDevice = 'mouse' | 'gamepad';

export interface InputDeviceRuntime {
  lastDevice: ActiveInputDevice;
  mouseClientX: number;
  mouseClientY: number;
  hasMousePos: boolean;
}

const MOUSE_WAKE_DELTA_PX = 4;

/**
 * Shared zero-allocation tracker for whether the player is actively using Mouse+Keyboard
 * or a Gamepad across Board, Menus, and Combat Arena (prevents mouse cursor from hijacking
 * Gamepad aiming while keeping continuous cursor-aim responsive for Mouse+Keyboard players).
 */
export const inputDeviceRuntime: InputDeviceRuntime = {
  lastDevice: 'mouse',
  mouseClientX: typeof window !== 'undefined' ? window.innerWidth * 0.5 : 640,
  mouseClientY: typeof window !== 'undefined' ? window.innerHeight * 0.5 : 360,
  hasMousePos: false,
};

export function markMouseInput(clientX: number, clientY: number): void {
  inputDeviceRuntime.lastDevice = 'mouse';
  inputDeviceRuntime.mouseClientX = clientX;
  inputDeviceRuntime.mouseClientY = clientY;
  inputDeviceRuntime.hasMousePos = true;
}

/**
 * Updates stored mouse coordinates and switches active input device back to 'mouse'
 * once intentional cursor movement (> 4px) is detected (ignoring micro-jitter while on gamepad).
 */
export function updateMousePosition(clientX: number, clientY: number): boolean {
  const prevX = inputDeviceRuntime.mouseClientX;
  const prevY = inputDeviceRuntime.mouseClientY;
  const hadPos = inputDeviceRuntime.hasMousePos;
  inputDeviceRuntime.mouseClientX = clientX;
  inputDeviceRuntime.mouseClientY = clientY;
  inputDeviceRuntime.hasMousePos = true;
  if (!hadPos) {
    return inputDeviceRuntime.lastDevice === 'mouse';
  }
  if (Math.hypot(clientX - prevX, clientY - prevY) > MOUSE_WAKE_DELTA_PX) {
    inputDeviceRuntime.lastDevice = 'mouse';
    return true;
  }
  return false;
}

export function markGamepadInput(): void {
  inputDeviceRuntime.lastDevice = 'gamepad';
}

export function hasGamepadCombatActivity(gp: CombatControlInput | null): boolean {
  if (!gp) return false;
  return (
    Math.hypot(gp.moveX, gp.moveZ) > 0.1 ||
    (gp.aimX !== undefined && gp.aimZ !== undefined) ||
    gp.fire
  );
}

/**
 * Pure rule determining whether continuous mouse-cursor aiming should drive fighter facing in Arena.
 * Active only for single-player human fighters when Mouse+Keyboard is the active input device.
 */
export function shouldUseMouseAim(
  gameMode: GameMode,
  isPlayer2: boolean,
  device: ActiveInputDevice,
  hasMousePos: boolean
): boolean {
  if (gameMode === '2p_local' || isPlayer2) return false;
  return device === 'mouse' && hasMousePos;
}

/**
 * Shared zero-allocation runtime bridging the DOM MagicCircleCursor loop
 * with the Three.js BoardGamepadRaycaster and CameraRig without React re-renders.
 */
export const virtualCursorRuntime: VirtualCursorRuntime = {
  active: false,
  x: typeof window !== 'undefined' ? window.innerWidth * 0.5 : 640,
  y: typeof window !== 'undefined' ? window.innerHeight * 0.5 : 360,
  overCanvas: false,
  hoveredBoardTile: null,
  cameraOrbitX: 0,
  cameraOrbitY: 0,
  cameraZoomDelta: 0,
};

export function resetVirtualCursorCamera(): void {
  virtualCursorRuntime.cameraOrbitX = 0;
  virtualCursorRuntime.cameraOrbitY = 0;
  virtualCursorRuntime.cameraZoomDelta = 0;
}

export const DEFAULT_GAMEPAD_DEADZONE = 0.18;
export const DEFAULT_GAMEPAD_SENSITIVITY = 1.0;

const COMBAT_STICK_DEADZONE = 0.22;
const BOARD_CAM_DEADZONE = 0.18;
const WAKE_STICK_THRESHOLD = 0.14;
const TRIGGER_DEADZONE = 0.08;

/**
 * Applies a smooth radial deadzone and optional response curve exponent to a 2D analog stick.
 */
export function applyRadialDeadzone(
  rawX: number,
  rawY: number,
  deadzone: number,
  exponent = 1
): { x: number; y: number } {
  const dz = Math.max(0, Math.min(0.95, deadzone));
  const mag = Math.hypot(rawX, rawY);
  if (mag <= dz || mag === 0) return { x: 0, y: 0 };
  const clampedMag = Math.min(1, mag);
  const norm = (clampedMag - dz) / (1 - dz);
  const curved = exponent === 1 ? norm : Math.pow(norm, exponent);
  return {
    x: (rawX / mag) * curved,
    y: (rawY / mag) * curved,
  };
}

export function getActiveGamepads(): Gamepad[] {
  if (typeof navigator === 'undefined' || !navigator.getGamepads) return [];
  const raw = navigator.getGamepads();
  const list: Gamepad[] = [];
  for (let i = 0; i < raw.length; i++) {
    const gp = raw[i];
    if (gp && gp.connected) {
      list.push(gp);
    }
  }
  return list;
}

/**
 * Looks up a connected gamepad strictly by its physical slot index (0 = GP1, 1 = GP2)
 * so disconnecting GP1 NEVER causes GP2 to hijack Player 1.
 */
export function getGamepadBySlot(slot: 0 | 1): Gamepad | null {
  if (typeof navigator === 'undefined' || !navigator.getGamepads) return null;
  const raw = navigator.getGamepads();
  const direct = raw[slot];
  if (direct && direct.connected) return direct;
  for (let i = 0; i < raw.length; i++) {
    const gp = raw[i];
    if (gp && gp.connected && gp.index === slot) return gp;
  }
  return null;
}

/**
 * Determines which gamepad slot (0 = GP1, 1 = GP2, or null) controls the virtual magic-circle
 * cursor for the current phase, game mode, and active turn.
 *
 * Strictly enforces GP1 = Light and GP2 = Dark in 2p_local so that when only one gamepad is
 * connected, Player 2 seamlessly plays with Keyboard & Mouse without interference.
 */
export function resolveActiveGamepadSlot(
  phase: GamePhase,
  gameMode: GameMode,
  currentTurn: Faction,
  rulesOpen: boolean
): 0 | 1 | null {
  if (phase === 'combat' || phase === 'transition') return null;
  if (phase === 'menu' || phase === 'gameover') return 0;

  if (rulesOpen) {
    if (gameMode === '2p_local' && currentTurn === 'dark' && getGamepadBySlot(1)) {
      return 1;
    }
    return 0;
  }
  if (gameMode === '2p_local') {
    return currentTurn === 'dark' ? 1 : 0;
  }
  if (gameMode === 'ai_vs_ai') return 0;
  if (gameMode === '1p_light') {
    return currentTurn === 'light' ? 0 : null;
  }
  // 1p_dark
  return currentTurn === 'dark' ? 0 : null;
}

/**
 * Pure helper extracting twin-stick combat input from a Gamepad snapshot using smooth
 * radial deadzones (no cardinal axis snapping and no double right-stick deadzone).
 */
export function readGamepadCombatInput(
  gp: Gamepad | null | undefined,
  deadzone = COMBAT_STICK_DEADZONE
): CombatControlInput | null {
  if (!gp) return null;

  const left = applyRadialDeadzone(gp.axes[0] ?? 0, gp.axes[1] ?? 0, deadzone, 1);
  let moveX = left.x;
  let moveZ = left.y;

  // D-Pad additive cancellation (Left+Right -> 0, Up+Down -> 0)
  let dpadX = 0;
  let dpadZ = 0;
  if (gp.buttons[14]?.pressed) dpadX -= 1;
  if (gp.buttons[15]?.pressed) dpadX += 1;
  if (gp.buttons[12]?.pressed) dpadZ -= 1;
  if (gp.buttons[13]?.pressed) dpadZ += 1;
  if (dpadX !== 0 || dpadZ !== 0) {
    moveX = dpadX;
    moveZ = dpadZ;
  }

  const len = Math.hypot(moveX, moveZ);
  if (len > 1) {
    moveX /= len;
    moveZ /= len;
  }

  // Right Stick twin-stick aiming with smooth radial deadzone (no redundant second threshold!)
  const aim = applyRadialDeadzone(gp.axes[2] ?? 0, gp.axes[3] ?? 0, deadzone, 1);
  const hasAim = Math.hypot(aim.x, aim.y) > 0.01;

  const fire = Boolean(
    gp.buttons[0]?.pressed ||
      gp.buttons[2]?.pressed ||
      gp.buttons[5]?.pressed ||
      (gp.buttons[7]?.value ?? 0) > 0.35
  );

  return {
    moveX,
    moveZ,
    aimX: hasAim ? aim.x : undefined,
    aimZ: hasAim ? aim.y : undefined,
    fire,
  };
}

/**
 * Reads combat input for a given player slot (0 = Player 1 / Light, 1 = Player 2 / Dark).
 * Supports:
 * - Left Stick (axes 0/1) & D-Pad (buttons 12..15) for 360-degree movement
 * - Right Stick (axes 2/3) for optional twin-stick aiming
 * - A (0), X (2), RB (5), RT (7) for firing/attacking
 */
export function pollGamepadCombatInput(
  slot: 0 | 1,
  deadzone = COMBAT_STICK_DEADZONE
): CombatControlInput | null {
  return readGamepadCombatInput(getGamepadBySlot(slot), deadzone);
}

const EMPTY_BOARD_FRAME: BoardGamepadFrame = {
  connected: false,
  cursorX: 0,
  cursorY: 0,
  usingDpad: false,
  camOrbitX: 0,
  camOrbitY: 0,
  zoomIn: 0,
  zoomOut: 0,
  confirmPressed: false,
  cancelPressed: false,
  spellsPressed: false,
  anyActivity: false,
};

/**
 * Stateful poller for virtual magic-circle cursor movement, free board camera orbit,
 * L1/L2 zoom, and edge-detected clicks/cancel/spells on the strategy board and UI menus.
 */
export class BoardGamepadController {
  private lastSlot: 0 | 1 | null = null;
  private prevConfirm = false;
  private prevCancel = false;
  private prevSpells = false;

  reset(): void {
    this.lastSlot = null;
    this.prevConfirm = false;
    this.prevCancel = false;
    this.prevSpells = false;
  }

  poll(slot: 0 | 1 | null, cursorDeadzone = DEFAULT_GAMEPAD_DEADZONE): BoardGamepadFrame {
    if (slot === null) {
      this.reset();
      return EMPTY_BOARD_FRAME;
    }
    return this.pollFromGamepad(getGamepadBySlot(slot), slot, cursorDeadzone);
  }

  pollFromGamepad(
    gp: Gamepad | null | undefined,
    slot: 0 | 1,
    cursorDeadzone = DEFAULT_GAMEPAD_DEADZONE
  ): BoardGamepadFrame {
    if (!gp) {
      if (this.lastSlot === slot) {
        this.prevConfirm = false;
        this.prevCancel = false;
        this.prevSpells = false;
      }
      this.lastSlot = null;
      return EMPTY_BOARD_FRAME;
    }

    const confirmNow = Boolean(gp.buttons[0]?.pressed);
    const cancelNow = Boolean(gp.buttons[1]?.pressed);
    const spellsNow = Boolean(gp.buttons[3]?.pressed);

    // Sync held buttons without firing phantom clicks when switching active player slot or returning from combat
    const slotChanged = this.lastSlot !== slot;
    const confirmPressed = !slotChanged && confirmNow && !this.prevConfirm;
    const cancelPressed = !slotChanged && cancelNow && !this.prevCancel;
    const spellsPressed = !slotChanged && spellsNow && !this.prevSpells;

    this.lastSlot = slot;
    this.prevConfirm = confirmNow;
    this.prevCancel = cancelNow;
    this.prevSpells = spellsNow;

    // D-Pad (8-way normalized)
    let dpadX = 0;
    let dpadY = 0;
    if (gp.buttons[14]?.pressed) dpadX -= 1;
    if (gp.buttons[15]?.pressed) dpadX += 1;
    if (gp.buttons[12]?.pressed) dpadY -= 1;
    if (gp.buttons[13]?.pressed) dpadY += 1;
    const usingDpad = dpadX !== 0 || dpadY !== 0;
    if (dpadX !== 0 && dpadY !== 0) {
      const inv = 1 / Math.SQRT2;
      dpadX *= inv;
      dpadY *= inv;
    }

    // Left Stick (configurable radial deadzone + gentle precision curve)
    const rawLeftX = gp.axes[0] ?? 0;
    const rawLeftY = gp.axes[1] ?? 0;
    const leftStick = applyRadialDeadzone(rawLeftX, rawLeftY, cursorDeadzone, 1.55);

    const cursorX = usingDpad ? dpadX : leftStick.x;
    const cursorY = usingDpad ? dpadY : leftStick.y;

    // Right Stick (free board camera orbit / modal scroll)
    const rawRightX = gp.axes[2] ?? 0;
    const rawRightY = gp.axes[3] ?? 0;
    const rightStick = applyRadialDeadzone(rawRightX, rawRightY, BOARD_CAM_DEADZONE, 1.35);

    // L1 (buttons[4]) = Zoom In, L2 (buttons[6]) = Zoom Out (analog-aware)
    const l1Btn = gp.buttons[4];
    const l2Btn = gp.buttons[6];
    const rawL1 = l1Btn?.value ?? (l1Btn?.pressed ? 1 : 0);
    const zoomIn = l1Btn?.pressed
      ? Math.max(rawL1, 1)
      : rawL1 > TRIGGER_DEADZONE
      ? Math.min(1, (rawL1 - TRIGGER_DEADZONE) / (1 - TRIGGER_DEADZONE))
      : 0;

    const rawL2 = l2Btn?.value ?? (l2Btn?.pressed ? 1 : 0);
    const zoomOut =
      rawL2 > TRIGGER_DEADZONE
        ? Math.min(1, (rawL2 - TRIGGER_DEADZONE) / (1 - TRIGGER_DEADZONE))
        : l2Btn?.pressed
        ? 1
        : 0;

    // Use a small wake threshold so setting deadzone=0% does not let idle stick noise steal focus from a physical mouse
    const leftMag = Math.hypot(rawLeftX, rawLeftY);
    const rightMag = Math.hypot(rawRightX, rawRightY);
    const anyActivity =
      usingDpad ||
      leftMag > Math.max(WAKE_STICK_THRESHOLD, cursorDeadzone) ||
      rightMag > Math.max(WAKE_STICK_THRESHOLD, BOARD_CAM_DEADZONE) ||
      zoomIn > 0 ||
      zoomOut > 0 ||
      confirmNow ||
      cancelNow ||
      spellsNow;

    return {
      connected: true,
      cursorX,
      cursorY,
      usingDpad,
      camOrbitX: rightStick.x,
      camOrbitY: rightStick.y,
      zoomIn,
      zoomOut,
      confirmPressed,
      cancelPressed,
      spellsPressed,
      anyActivity,
    };
  }
}

function readConnectedIndices(): number[] {
  return getActiveGamepads()
    .map((gp, i) => (typeof gp.index === 'number' ? gp.index : i))
    .sort((a, b) => a - b);
}

/**
 * React hook reporting physical slot indices of currently connected gamepads (e.g., [0] or [0, 1]),
 * avoiding unnecessary React re-renders when connected slots haven't changed.
 */
export function useConnectedGamepads(): number[] {
  const [indices, setIndices] = useState<number[]>(() => readConnectedIndices());

  useEffect(() => {
    const refresh = () => {
      const next = readConnectedIndices();
      setIndices((prev) => {
        if (prev.length === next.length && prev.every((v, idx) => v === next[idx])) {
          return prev;
        }
        return next;
      });
    };

    window.addEventListener('gamepadconnected', refresh);
    window.addEventListener('gamepaddisconnected', refresh);
    const timer = window.setInterval(refresh, 1200);

    return () => {
      window.removeEventListener('gamepadconnected', refresh);
      window.removeEventListener('gamepaddisconnected', refresh);
      window.clearInterval(timer);
    };
  }, []);

  return indices;
}
