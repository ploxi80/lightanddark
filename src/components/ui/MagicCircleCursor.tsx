import React, { useEffect, useRef, useState } from 'react';
import { useArchonStore } from '../../game/store';
import { canFactionCastAnySpell } from '../../game/spells';
import {
  BoardGamepadController,
  markGamepadInput,
  markMouseInput,
  resetVirtualCursorCamera,
  resolveActiveGamepadSlot,
  updateMousePosition,
  virtualCursorRuntime,
} from '../../game/gamepad';

interface MagicCircleCursorProps {
  connectedGamepads: number[];
}

type CursorTheme = 'light' | 'dark' | 'spell';

const THEME_PALETTE: Record<
  CursorTheme,
  {
    primary: string;
    secondary: string;
    core: string;
    glow: string;
  }
> = {
  light: {
    primary: '#fbbf24',
    secondary: '#fef08a',
    core: '#fffbeb',
    glow: 'drop-shadow(0 0 6px rgba(251, 191, 36, 0.85))',
  },
  dark: {
    primary: '#f43f5e',
    secondary: '#c084fc',
    core: '#ffe4e6',
    glow: 'drop-shadow(0 0 7px rgba(244, 63, 94, 0.85))',
  },
  spell: {
    primary: '#c084fc',
    secondary: '#f5d0fe',
    core: '#ffffff',
    glow: 'drop-shadow(0 0 8px rgba(192, 132, 252, 0.92))',
  },
};

const INTERACTIVE_SELECTOR =
  'button:not(:disabled), a[href], input:not(:disabled), [role="button"]';

function findTopmostVisibleScrollContainer(): HTMLElement | null {
  const nodes = document.querySelectorAll('.custom-scroll');
  for (let i = nodes.length - 1; i >= 0; i--) {
    const el = nodes[i] as HTMLElement;
    if (el.offsetParent !== null && el.scrollHeight > el.clientHeight) {
      return el;
    }
  }
  return null;
}

export const MagicCircleCursor: React.FC<MagicCircleCursorProps> = ({ connectedGamepads }) => {
  const phase = useArchonStore((s) => s.phase);
  const currentTurn = useArchonStore((s) => s.currentTurn);

  const [visible, setVisible] = useState(false);
  const [hoverInteractive, setHoverInteractive] = useState(false);
  const [clickPulseId, setClickPulseId] = useState(0);

  const cursorElRef = useRef<HTMLDivElement>(null);
  const controllerRef = useRef(new BoardGamepadController());
  const preferGamepadRef = useRef(connectedGamepads.length > 0);
  const dpadHoldSecRef = useRef(0);
  const lastHoveredElRef = useRef<HTMLElement | null>(null);
  const visibleRef = useRef(false);
  const hoverInteractiveRef = useRef(false);
  const lastMousePosRef = useRef<{ x: number; y: number } | null>(null);

  // Auto-prefer gamepad when a controller connects
  useEffect(() => {
    if (connectedGamepads.length > 0) {
      preferGamepadRef.current = true;
    }
  }, [connectedGamepads.length]);

  // Hide virtual cursor seamlessly when the player uses a real physical mouse
  useEffect(() => {
    const clearHoverAttr = () => {
      if (lastHoveredElRef.current) {
        lastHoveredElRef.current.removeAttribute('data-gp-hover');
        lastHoveredElRef.current = null;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!e.isTrusted || e.pointerType !== 'mouse') return;
      const movedEnough = updateMousePosition(e.clientX, e.clientY);
      const prev = lastMousePosRef.current;
      lastMousePosRef.current = { x: e.clientX, y: e.clientY };
      if (!prev) return;
      if (movedEnough || Math.hypot(e.clientX - prev.x, e.clientY - prev.y) > 4) {
        preferGamepadRef.current = false;
        clearHoverAttr();
      }
    };

    const onMouseDown = (e: MouseEvent) => {
      if (!e.isTrusted) return;
      markMouseInput(e.clientX, e.clientY);
      preferGamepadRef.current = false;
      clearHoverAttr();
    };

    const onResize = () => {
      virtualCursorRuntime.x = Math.max(
        8,
        Math.min(window.innerWidth - 8, virtualCursorRuntime.x)
      );
      virtualCursorRuntime.y = Math.max(
        8,
        Math.min(window.innerHeight - 8, virtualCursorRuntime.y)
      );
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('mousedown', onMouseDown, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });

    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('resize', onResize);
      clearHoverAttr();
    };
  }, []);

  // Main 60fps virtual mouse & board-camera polling loop (disabled in combat / transition)
  useEffect(() => {
    const clearHoveredUi = () => {
      if (lastHoveredElRef.current) {
        lastHoveredElRef.current.removeAttribute('data-gp-hover');
        lastHoveredElRef.current = null;
      }
    };

    const setVisibleSmooth = (next: boolean) => {
      if (visibleRef.current !== next) {
        visibleRef.current = next;
        setVisible(next);
      }
    };

    const setHoverSmooth = (next: boolean) => {
      if (hoverInteractiveRef.current !== next) {
        hoverInteractiveRef.current = next;
        setHoverInteractive(next);
      }
    };

    if (phase === 'combat' || phase === 'transition' || connectedGamepads.length === 0) {
      virtualCursorRuntime.active = false;
      virtualCursorRuntime.overCanvas = false;
      virtualCursorRuntime.hoveredBoardTile = null;
      resetVirtualCursorCamera();
      controllerRef.current.reset();
      clearHoveredUi();
      setVisibleSmooth(false);
      setHoverSmooth(false);
      return;
    }

    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const st = useArchonStore.getState();
      const slot = resolveActiveGamepadSlot(
        st.phase,
        st.gameMode,
        st.currentTurn,
        st.rulesOpen || st.gameOptionsOpen || st.settingsOpen || st.privacyOpen
      );
      const frame = controllerRef.current.poll(slot, st.gamepadDeadzone);

      if (!frame.connected) {
        virtualCursorRuntime.active = false;
        virtualCursorRuntime.overCanvas = false;
        virtualCursorRuntime.hoveredBoardTile = null;
        resetVirtualCursorCamera();
        clearHoveredUi();
        setVisibleSmooth(false);
        setHoverSmooth(false);
        rafId = window.requestAnimationFrame(step);
        return;
      }

      if (frame.anyActivity) {
        preferGamepadRef.current = true;
        markGamepadInput();
      }

      const shouldShow = preferGamepadRef.current;
      virtualCursorRuntime.active = shouldShow;
      setVisibleSmooth(shouldShow);

      if (!shouldShow) {
        virtualCursorRuntime.overCanvas = false;
        resetVirtualCursorCamera();
        clearHoveredUi();
        setHoverSmooth(false);
        rafId = window.requestAnimationFrame(step);
        return;
      }

      // 1. Move virtual cursor (Left Stick or D-Pad) scaled by user sensitivity
      const sens = st.gamepadCursorSensitivity;
      if (frame.usingDpad) {
        dpadHoldSecRef.current = Math.min(0.24, dpadHoldSecRef.current + dt);
        const ramp = dpadHoldSecRef.current / 0.24;
        const speed = (280 + ramp * 320) * sens;
        virtualCursorRuntime.x += frame.cursorX * speed * dt;
        virtualCursorRuntime.y += frame.cursorY * speed * dt;
      } else {
        dpadHoldSecRef.current = 0;
        if (frame.cursorX !== 0 || frame.cursorY !== 0) {
          const maxSpeed = Math.max(620, window.innerWidth * 0.54) * sens;
          virtualCursorRuntime.x += frame.cursorX * maxSpeed * dt;
          virtualCursorRuntime.y += frame.cursorY * maxSpeed * dt;
        }
      }

      const maxW = Math.max(16, window.innerWidth - 8);
      const maxH = Math.max(16, window.innerHeight - 8);
      virtualCursorRuntime.x = Math.max(8, Math.min(maxW, virtualCursorRuntime.x));
      virtualCursorRuntime.y = Math.max(8, Math.min(maxH, virtualCursorRuntime.y));

      if (cursorElRef.current) {
        cursorElRef.current.style.transform = `translate3d(${virtualCursorRuntime.x}px, ${virtualCursorRuntime.y}px, 0)`;
      }

      // 2. Hit-test DOM vs 3D Canvas under virtual cursor hotspot
      const targetEl = document.elementFromPoint(
        virtualCursorRuntime.x,
        virtualCursorRuntime.y
      ) as HTMLElement | null;
      const isCanvas = targetEl?.tagName === 'CANVAS';
      virtualCursorRuntime.overCanvas = isCanvas;

      if (isCanvas) {
        clearHoveredUi();
        setHoverSmooth(virtualCursorRuntime.hoveredBoardTile !== null);
      } else {
        const interactive = (targetEl?.closest(INTERACTIVE_SELECTOR) as HTMLElement | null) ?? null;
        const boardColAttr = interactive?.getAttribute('data-board-col');
        const boardRowAttr = interactive?.getAttribute('data-board-row');
        const is2DBoardTile = boardColAttr !== null && boardRowAttr !== null;

        if (is2DBoardTile && interactive) {
          // 2D Board tile: sync hoveredTile directly so HUD inspector & pulsing hover diamond follow the magic circle!
          const col = Number(boardColAttr);
          const row = Number(boardRowAttr);
          virtualCursorRuntime.hoveredBoardTile = { col, row };
          const prev = st.hoveredTile;
          if (!prev || prev.col !== col || prev.row !== row) {
            st.setHoveredTile({ col, row });
          }
          // Track element for A-button click without adding the generic button outline (pulsing diamond highlights the tile!)
          if (lastHoveredElRef.current !== interactive) {
            clearHoveredUi();
            lastHoveredElRef.current = interactive;
          }
          setHoverSmooth(true);
        } else {
          // Leaving 3D/2D board onto a UI overlay clears stale board hover highlight
          if (virtualCursorRuntime.hoveredBoardTile !== null) {
            virtualCursorRuntime.hoveredBoardTile = null;
            if (st.hoveredTile !== null) {
              st.setHoveredTile(null);
            }
          }

          if (interactive !== lastHoveredElRef.current) {
            clearHoveredUi();
            if (interactive) {
              interactive.setAttribute('data-gp-hover', 'true');
              lastHoveredElRef.current = interactive;
            }
          }
          setHoverSmooth(interactive !== null);
        }
      }

      // 3. Right Stick & L1/L2 -> Board 3D Camera Orbit & Zoom OR Modal/Container Scroll
      const modalOpen =
        st.rulesOpen || st.gameOptionsOpen || st.spellPanelOpen || st.settingsOpen || st.privacyOpen;
      const canControlBoardCamera =
        (st.phase === 'board' || st.phase === 'spell_target') && !modalOpen;

      const hoveredScrollable = !isCanvas
        ? ((targetEl?.closest('.custom-scroll') as HTMLElement | null) ?? null)
        : null;

      if (canControlBoardCamera && !hoveredScrollable) {
        virtualCursorRuntime.cameraOrbitX = frame.camOrbitX;
        virtualCursorRuntime.cameraOrbitY = frame.camOrbitY;
        virtualCursorRuntime.cameraZoomDelta = frame.zoomOut - frame.zoomIn;
      } else {
        resetVirtualCursorCamera();
        if (frame.camOrbitY !== 0) {
          const scrollTarget =
            hoveredScrollable ?? (modalOpen ? findTopmostVisibleScrollContainer() : null);
          if (scrollTarget) {
            scrollTarget.scrollTop += frame.camOrbitY * 540 * dt;
          }
        }
      }

      // 4. Confirm (A / Cross) -> Focus/Click UI element OR select 3D board tile
      if (frame.confirmPressed) {
        setClickPulseId((id) => id + 1);
        if (!isCanvas && lastHoveredElRef.current) {
          const el = lastHoveredElRef.current;
          if (el.tagName === 'INPUT') {
            el.focus();
          }
          el.click();
        } else if (
          isCanvas &&
          virtualCursorRuntime.hoveredBoardTile &&
          (st.phase === 'board' || st.phase === 'spell_target') &&
          st.isHumanTurn() &&
          !modalOpen
        ) {
          st.selectTile(
            virtualCursorRuntime.hoveredBoardTile.col,
            virtualCursorRuntime.hoveredBoardTile.row
          );
        }
      }

      // 5. Cancel (B / Circle) -> Mirrors Escape behavior
      if (frame.cancelPressed) {
        if (st.privacyOpen) {
          st.setPrivacyOpen(false);
        } else if (st.settingsOpen) {
          st.setSettingsOpen(false);
        } else if (st.gameOptionsOpen) {
          st.setGameOptionsOpen(false);
        } else if (st.rulesOpen) {
          st.setRulesOpen(false);
        } else if (st.phase === 'spell_target') {
          st.ceaseConjuring();
        } else if (st.spellPanelOpen) {
          st.setSpellPanelOpen(false);
        } else if (st.selectedPieceId) {
          st.deselect();
        }
      }

      // 6. Spells Quick Shortcut (Y / Triangle)
      if (
        frame.spellsPressed &&
        st.phase === 'board' &&
        !st.rulesOpen &&
        !st.gameOptionsOpen &&
        !st.settingsOpen &&
        !st.privacyOpen &&
        st.isHumanTurn()
      ) {
        if (st.spellPanelOpen) {
          st.setSpellPanelOpen(false);
        } else if (canFactionCastAnySpell(st.pieces, st.currentTurn, st.spellsUsed)) {
          st.setSpellPanelOpen(true);
        }
      }

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      window.cancelAnimationFrame(rafId);
      resetVirtualCursorCamera();
      clearHoveredUi();
    };
  }, [phase, connectedGamepads.length]);

  if (!visible || phase === 'combat' || phase === 'transition') {
    return null;
  }

  const theme: CursorTheme =
    phase === 'spell_target'
      ? 'spell'
      : phase === 'board'
      ? currentTurn === 'dark'
        ? 'dark'
        : 'light'
      : 'light';

  const palette = THEME_PALETTE[theme];

  return (
    <div className="pointer-events-none fixed inset-0 z-[100] overflow-hidden">
      <div
        ref={cursorElRef}
        style={{
          transform: `translate3d(${virtualCursorRuntime.x}px, ${virtualCursorRuntime.y}px, 0)`,
          willChange: 'transform',
        }}
        className="fixed left-0 top-0 pointer-events-none"
      >
        <div
          className="relative transition-transform duration-100"
          style={{
            width: 40,
            height: 40,
            transform: `translate(-50%, -50%) scale(${hoverInteractive ? 1.14 : 1})`,
            filter: palette.glow,
          }}
        >
          {/* Click burst ripple */}
          {clickPulseId > 0 && (
            <span
              key={clickPulseId}
              className="magic-click-burst absolute inset-0 rounded-full border-2"
              style={{ borderColor: palette.secondary }}
            />
          )}

          {/* Small Arcane Magic Circle SVG */}
          <svg
            viewBox="-24 -24 48 48"
            width="40"
            height="40"
            className="block overflow-visible"
            aria-hidden="true"
          >
            {/* Outer rotating rune circle */}
            <g className="magic-spin-cw">
              <circle
                cx="0"
                cy="0"
                r="18"
                fill="none"
                stroke={palette.primary}
                strokeWidth="1.35"
                strokeOpacity="0.92"
              />
              <circle
                cx="0"
                cy="0"
                r="15.2"
                fill="none"
                stroke={palette.secondary}
                strokeWidth="0.75"
                strokeDasharray="2.4 2.8"
                strokeOpacity="0.85"
              />
              {/* 8 tiny arcane ticks around perimeter */}
              {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
                <line
                  key={deg}
                  x1="0"
                  y1="-18"
                  x2="0"
                  y2="-20.8"
                  stroke={palette.secondary}
                  strokeWidth={deg % 90 === 0 ? '1.35' : '0.9'}
                  strokeLinecap="round"
                  transform={`rotate(${deg})`}
                />
              ))}
            </g>

            {/* Inner counter-rotating arcane star geometry */}
            <g className="magic-spin-ccw" opacity="0.88">
              {theme === 'dark' ? (
                <>
                  {/* Dark Sorceress twin rotated squares (octagram) */}
                  <polygon
                    points="0,-11.5 11.5,0 0,11.5 -11.5,0"
                    fill="none"
                    stroke={palette.primary}
                    strokeWidth="0.95"
                  />
                  <polygon
                    points="0,-11.5 11.5,0 0,11.5 -11.5,0"
                    fill="none"
                    stroke={palette.secondary}
                    strokeWidth="0.85"
                    transform="rotate(45)"
                  />
                </>
              ) : (
                <>
                  {/* Light Wizard / Spell hexagram */}
                  <polygon
                    points="0,-12 10.4,6 -10.4,6"
                    fill="none"
                    stroke={palette.primary}
                    strokeWidth="0.95"
                  />
                  <polygon
                    points="0,12 10.4,-6 -10.4,-6"
                    fill="none"
                    stroke={palette.secondary}
                    strokeWidth="0.85"
                  />
                </>
              )}
            </g>

            {/* Exact precision hotspot reticle in the center */}
            <circle
              cx="0"
              cy="0"
              r="3.6"
              fill="none"
              stroke={palette.primary}
              strokeWidth="0.9"
              strokeOpacity="0.75"
            />
            <circle cx="0" cy="0" r="1.9" fill={palette.core} />
          </svg>
        </div>
      </div>
    </div>
  );
};
