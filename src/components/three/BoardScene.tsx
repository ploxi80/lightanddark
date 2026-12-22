import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useArchonStore } from '../../game/store';
import { getPieceCombatHp, getTile } from '../../game/board';
import { virtualCursorRuntime } from '../../game/gamepad';
import { BOARD_SIZE, BoardPiece, BoardTileData, COL_LABELS, Coord, PieceMoveAnimation } from '../../game/types';
import { computeTransitionFighterPose3D } from '../../game/combatTransition';
import { BoardTilesInstanced, boardToWorld, TILE_STEP } from './BoardTile';
import { PieceFigure } from './PieceModels';
import { CombatTransitionVFX } from './CombatTransitionVFX';
import { getBoardFrameMeshes } from './arenaGeometryCache';
import { getCoordinateStripTexture } from './textures';
import { prewarmCombatants3D } from './warmup3D';

const BOARD_RAYCAST_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const PIECE_HIT_HALF_XZ = 0.42;
const PIECE_HIT_HEIGHT = 1.45;
const BOARD_HALF_EXTENT = (BOARD_SIZE * TILE_STEP) / 2;

// Shared 12-triangle invisible hitbox for all 36 board pieces (0 GPU draw calls via material.visible=false,
// cuts mouse & gamepad 3D raycasting from ~154,000 piece triangles down to 432 triangles!)
const SHARED_PIECE_HITBOX_GEO = new THREE.BoxGeometry(0.84, 1.38, 0.84);
const SHARED_PIECE_HITBOX_MAT = new THREE.MeshBasicMaterial({ visible: false });

const HOVER_YELLOW = new THREE.Color('#fde047');
const HOVER_ORANGE = new THREE.Color('#ff7a00');
const HOVER_RED = new THREE.Color('#ff2424');

/**
 * Pure raycast helper mapping a 3D ray to a board coordinate { col, row }.
 * Tests living 3D piece bounding boxes first (so tall figures can be hovered/clicked
 * accurately from any rotated camera angle), then falls back to the y=0 board plane.
 */
export function pickBoardTileFromRay(
  ray: THREE.Ray,
  pieces: readonly BoardPiece[],
  outHit: THREE.Vector3,
  tempBox: THREE.Box3
): Coord | null {
  let closestDistSq = Infinity;
  let hitPieceCoord: Coord | null = null;

  for (let i = 0; i < pieces.length; i++) {
    const p = pieces[i];
    if (!p.alive) continue;
    const [wx, , wz] = boardToWorld(p.col, p.row);
    tempBox.min.set(wx - PIECE_HIT_HALF_XZ, 0, wz - PIECE_HIT_HALF_XZ);
    tempBox.max.set(wx + PIECE_HIT_HALF_XZ, PIECE_HIT_HEIGHT, wz + PIECE_HIT_HALF_XZ);
    const hit = ray.intersectBox(tempBox, outHit);
    if (hit) {
      const distSq = ray.origin.distanceToSquared(hit);
      if (distSq < closestDistSq) {
        closestDistSq = distSq;
        hitPieceCoord = { col: p.col, row: p.row };
      }
    }
  }

  if (hitPieceCoord) return hitPieceCoord;

  const planeHit = ray.intersectPlane(BOARD_RAYCAST_PLANE, outHit);
  if (!planeHit) return null;

  if (Math.abs(planeHit.x) > BOARD_HALF_EXTENT || Math.abs(planeHit.z) > BOARD_HALF_EXTENT) {
    return null;
  }

  const col = Math.round(planeHit.x / TILE_STEP + 4);
  const row = Math.round(planeHit.z / TILE_STEP + 4);
  if (col < 0 || col >= BOARD_SIZE || row < 0 || row >= BOARD_SIZE) {
    return null;
  }
  return { col, row };
}

/**
 * Resolves the exact board coordinate { col, row } from Three.js mesh raycast intersections
 * sorted by camera distance (1:1 parity with physical mouse hover/picking in 3D).
 * Skips hidden meshes and decorative helpers tagged with `ignoreBoardRaycast`.
 */
export function resolveBoardTileFromIntersections(
  hits: readonly THREE.Intersection[]
): Coord | null {
  for (let i = 0; i < hits.length; i++) {
    const hit = hits[i];
    const obj = hit.object;
    if (!obj.visible || obj.userData?.ignoreBoardRaycast) continue;

    // 1. Direct hit on one of the 3 instanced board tile layers
    const boardTiles = obj.userData?.boardTiles as readonly BoardTileData[] | undefined;
    if (boardTiles && hit.instanceId !== undefined) {
      const tile = boardTiles[hit.instanceId];
      if (tile) return { col: tile.col, row: tile.row };
      continue;
    }

    // 2. Hit on a 3D piece mesh -> walk up to AnimatedBoardPiece's boardTile metadata
    let cur: THREE.Object3D | null = obj;
    let ignored = false;
    while (cur) {
      if (!cur.visible || cur.userData?.ignoreBoardRaycast) {
        ignored = true;
        break;
      }
      const pieceTile = cur.userData?.boardTile as Coord | undefined;
      if (pieceTile) {
        return { col: pieceTile.col, row: pieceTile.row };
      }
      cur = cur.parent;
    }
    if (ignored) continue;
  }
  return null;
}

/**
 * Zero-re-render raycaster projecting the virtual gamepad magic-circle cursor onto the real
 * 3D piece & tile meshes (1:1 triangle-accurate parity with physical mouse picking).
 */
const BoardGamepadRaycaster: React.FC<{
  piecesGroupRef: React.RefObject<THREE.Group>;
  tilesPickGroupRef: React.RefObject<THREE.Group>;
}> = ({ piecesGroupRef, tilesPickGroupRef }) => {
  const { camera, gl } = useThree();
  const raycasterRef = useRef(new THREE.Raycaster());
  const ndcRef = useRef(new THREE.Vector2());
  const hitVecRef = useRef(new THREE.Vector3());
  const tempBoxRef = useRef(new THREE.Box3());
  const hitsScratchRef = useRef<THREE.Intersection[]>([]);
  const pickablesScratchRef = useRef<THREE.Object3D[]>([]);

  // Dirty-tracking refs so idle cursor & camera perform 0 raycasts per frame
  const lastXRef = useRef(NaN);
  const lastYRef = useRef(NaN);
  const lastWasActiveOverCanvasRef = useRef(false);
  const lastPiecesRef = useRef<readonly BoardPiece[] | null>(null);
  const lastCamMatrixRef = useRef(new Float32Array(16));

  useFrame(() => {
    const isActiveOverCanvas = virtualCursorRuntime.active && virtualCursorRuntime.overCanvas;
    if (!isActiveOverCanvas) {
      lastWasActiveOverCanvasRef.current = false;
      return;
    }

    const st = useArchonStore.getState();
    if (st.phase !== 'board' && st.phase !== 'spell_target') {
      virtualCursorRuntime.hoveredBoardTile = null;
      lastWasActiveOverCanvasRef.current = false;
      return;
    }

    const cx = virtualCursorRuntime.x;
    const cy = virtualCursorRuntime.y;
    const camElems = camera.matrixWorldInverse.elements;
    const prevCam = lastCamMatrixRef.current;
    let camChanged = false;
    for (let i = 0; i < 16; i++) {
      if (prevCam[i] !== camElems[i]) {
        camChanged = true;
        break;
      }
    }

    const dirty =
      !lastWasActiveOverCanvasRef.current ||
      cx !== lastXRef.current ||
      cy !== lastYRef.current ||
      camChanged ||
      st.pieces !== lastPiecesRef.current ||
      st.moveAnimation !== null;

    if (!dirty) return;

    const rect = gl.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    lastWasActiveOverCanvasRef.current = true;
    lastXRef.current = cx;
    lastYRef.current = cy;
    lastPiecesRef.current = st.pieces;
    for (let i = 0; i < 16; i++) {
      prevCam[i] = camElems[i];
    }

    ndcRef.current.set(
      ((cx - rect.left) / rect.width) * 2 - 1,
      -((cy - rect.top) / rect.height) * 2 + 1
    );
    raycasterRef.current.setFromCamera(ndcRef.current, camera);

    const pickables = pickablesScratchRef.current;
    pickables.length = 0;
    if (piecesGroupRef.current) pickables.push(piecesGroupRef.current);
    if (tilesPickGroupRef.current) pickables.push(tilesPickGroupRef.current);

    let tile: Coord | null;
    if (pickables.length > 0) {
      const hits = hitsScratchRef.current;
      hits.length = 0;
      raycasterRef.current.intersectObjects(pickables, true, hits);
      tile = resolveBoardTileFromIntersections(hits);
    } else {
      tile = pickBoardTileFromRay(
        raycasterRef.current.ray,
        st.pieces,
        hitVecRef.current,
        tempBoxRef.current
      );
    }

    virtualCursorRuntime.hoveredBoardTile = tile;

    const prev = st.hoveredTile;
    const changed =
      (tile === null) !== (prev === null) ||
      (tile !== null && prev !== null && (tile.col !== prev.col || tile.row !== prev.row));

    if (changed) {
      st.setHoveredTile(tile);
    }
  });

  return null;
};

/**
 * Ambient floating mystical motes around the diorama board.
 */
const AmbientParticles: React.FC<{ count: number; luminancePhase: number }> = React.memo(
  ({ count, luminancePhase }) => {
    const pointsRef = useRef<THREE.Points>(null);

    const geometry = useMemo(() => {
      const geo = new THREE.BufferGeometry();
      const positions = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        positions[i * 3] = (Math.random() - 0.5) * 16;
        positions[i * 3 + 1] = 0.4 + Math.random() * 6.5;
        positions[i * 3 + 2] = (Math.random() - 0.5) * 16;
      }
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      return geo;
    }, [count]);

    useEffect(() => {
      return () => {
        geometry.dispose();
      };
    }, [geometry]);

    useFrame((state) => {
      if (!pointsRef.current) return;
      pointsRef.current.rotation.y = state.clock.elapsedTime * 0.04;
      pointsRef.current.position.y = Math.sin(state.clock.elapsedTime * 0.5) * 0.18;
    });

    const color = luminancePhase <= 2 ? '#f5d98e' : '#c084fc';

    return (
      <points ref={pointsRef} geometry={geometry}>
        <pointsMaterial
          color={color}
          size={0.075}
          transparent
          opacity={0.55}
          depthWrite={false}
          sizeAttenuation
        />
      </points>
    );
  }
);

/**
 * Isolated highlight rings for hover, selection, reachable & spell target tiles.
 * Subscribes independently so moving the mouse or gamepad magic circle over the board
 * causes ZERO re-renders of the 81 board tiles or 36 pieces!
 */
const BoardHighlights: React.FC = () => {
  const phase = useArchonStore((s) => s.phase);
  const graphicsQuality = useArchonStore((s) => s.graphicsQuality);
  const hoveredTile = useArchonStore((s) => s.hoveredTile);
  const reachableTiles = useArchonStore((s) => s.reachableTiles);
  const validSpellCoords = useArchonStore((s) => s.validSpellCoords);
  const selectedPieceId = useArchonStore((s) => s.selectedPieceId);
  const pieces = useArchonStore((s) => s.pieces);

  const pulseGroupRef = useRef<THREE.Group>(null);
  const hoverGroupRef = useRef<THREE.Group>(null);
  const hoverCoreRef = useRef<THREE.Mesh>(null);
  const hoverGlowRef = useRef<THREE.Mesh>(null);
  const hoverUpperRef = useRef<THREE.Mesh>(null);
  const hoverLightRef = useRef<THREE.PointLight>(null);
  const hoverColorScratch = useRef(new THREE.Color());

  const resources = useMemo(() => {
    const targetRingGeo = new THREE.RingGeometry(0.31, 0.45, 28);
    const hoverContrastGeo = new THREE.RingGeometry(0.36, 0.55, 4);
    const hoverCoreGeo = new THREE.RingGeometry(0.38, 0.525, 4);
    const hoverGlowGeo = new THREE.RingGeometry(0.25, 0.65, 4);
    const hoverUpperGeo = new THREE.RingGeometry(0.415, 0.495, 4);
    const reachMat = new THREE.MeshBasicMaterial({
      color: '#34d399',
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const attackMat = new THREE.MeshBasicMaterial({
      color: '#ef4444',
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const spellMat = new THREE.MeshBasicMaterial({
      color: '#c084fc',
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const selectMat = new THREE.MeshBasicMaterial({
      color: '#facc15',
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const hoverContrastMat = new THREE.MeshBasicMaterial({
      color: '#140805',
      transparent: true,
      opacity: 0.64,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const hoverCoreMat = new THREE.MeshBasicMaterial({
      color: '#fde047',
      transparent: true,
      opacity: 0.98,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });
    const hoverGlowMat = new THREE.MeshBasicMaterial({
      color: '#ff7a00',
      transparent: true,
      opacity: 0.58,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const hoverUpperMat = new THREE.MeshBasicMaterial({
      color: '#fef08a',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    return {
      targetRingGeo,
      hoverContrastGeo,
      hoverCoreGeo,
      hoverGlowGeo,
      hoverUpperGeo,
      reachMat,
      attackMat,
      spellMat,
      selectMat,
      hoverContrastMat,
      hoverCoreMat,
      hoverGlowMat,
      hoverUpperMat,
    };
  }, []);

  useEffect(() => {
    return () => {
      resources.targetRingGeo.dispose();
      resources.hoverContrastGeo.dispose();
      resources.hoverCoreGeo.dispose();
      resources.hoverGlowGeo.dispose();
      resources.hoverUpperGeo.dispose();
      resources.reachMat.dispose();
      resources.attackMat.dispose();
      resources.spellMat.dispose();
      resources.selectMat.dispose();
      resources.hoverContrastMat.dispose();
      resources.hoverCoreMat.dispose();
      resources.hoverGlowMat.dispose();
      resources.hoverUpperMat.dispose();
    };
  }, [resources]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (pulseGroupRef.current) {
      const pulse = 1 + Math.sin(t * 4.5) * 0.045;
      for (const child of pulseGroupRef.current.children) {
        child.scale.set(pulse, pulse, 1);
      }
    }

    const st = useArchonStore.getState();
    const isInteractive = st.phase === 'board' || st.phase === 'spell_target';
    const activeHover = isInteractive ? st.hoveredTile : null;

    if (!activeHover) {
      if (hoverGroupRef.current) hoverGroupRef.current.visible = false;
      if (hoverLightRef.current) hoverLightRef.current.intensity = 0;
      return;
    }

    const [hx, , hz] = boardToWorld(activeHover.col, activeHover.row);
    if (hoverGroupRef.current) {
      hoverGroupRef.current.visible = true;
      hoverGroupRef.current.position.set(hx, 0, hz);
    }

    // Pulsing high-visibility Yellow -> Orange -> Red glow for the hovered tile diamond
    const colorWave = (Math.sin(t * 2.5) + 1) * 0.5;
    const c = hoverColorScratch.current;
    if (colorWave <= 0.5) {
      c.lerpColors(HOVER_YELLOW, HOVER_ORANGE, colorWave * 2);
    } else {
      c.lerpColors(HOVER_ORANGE, HOVER_RED, (colorWave - 0.5) * 2);
    }

    const glowPulse = (Math.sin(t * 5.2) + 1) * 0.5;
    resources.hoverCoreMat.color.copy(c);
    resources.hoverGlowMat.color.copy(c);
    resources.hoverGlowMat.opacity = 0.38 + glowPulse * 0.42;
    resources.hoverUpperMat.color.copy(c).lerp(HOVER_YELLOW, 0.3);
    resources.hoverUpperMat.opacity = 0.65 + glowPulse * 0.35;

    if (hoverCoreRef.current) {
      const s = 1 + glowPulse * 0.055;
      hoverCoreRef.current.scale.set(s, s, 1);
    }
    if (hoverGlowRef.current) {
      const s = 1.02 + glowPulse * 0.13;
      hoverGlowRef.current.scale.set(s, s, 1);
    }
    if (hoverUpperRef.current) {
      const s = 1 + glowPulse * 0.07;
      hoverUpperRef.current.scale.set(s, s, 1);
      hoverUpperRef.current.position.y = 0.044 + glowPulse * 0.018;
    }
    if (hoverLightRef.current) {
      hoverLightRef.current.position.set(hx, 0.55, hz);
      hoverLightRef.current.color.copy(c);
      hoverLightRef.current.intensity = 1.6 + glowPulse * 1.5;
    }
  });

  const selectedPiece = useMemo(
    () => (selectedPieceId ? pieces.find((p) => p.id === selectedPieceId) : undefined),
    [pieces, selectedPieceId]
  );

  const showHighlights = phase === 'board' || phase === 'spell_target';

  return (
    <group>
      {showHighlights && (
        <group ref={pulseGroupRef}>
          {selectedPiece && (
            <mesh
              geometry={resources.targetRingGeo}
              material={resources.selectMat}
              position={[
                boardToWorld(selectedPiece.col, selectedPiece.row)[0],
                0.015,
                boardToWorld(selectedPiece.col, selectedPiece.row)[2],
              ]}
              rotation={[-Math.PI / 2, 0, 0]}
              dispose={null}
            />
          )}
          {reachableTiles.map((r) => {
            const [x, , z] = boardToWorld(r.col, r.row);
            return (
              <mesh
                key={`reach_${r.col}_${r.row}`}
                geometry={resources.targetRingGeo}
                material={r.isAttack ? resources.attackMat : resources.reachMat}
                position={[x, 0.015, z]}
                rotation={[-Math.PI / 2, 0, 0]}
                dispose={null}
              />
            );
          })}
          {validSpellCoords.map((c) => {
            const [x, , z] = boardToWorld(c.col, c.row);
            return (
              <mesh
                key={`spell_${c.col}_${c.row}`}
                geometry={resources.targetRingGeo}
                material={resources.spellMat}
                position={[x, 0.016, z]}
                rotation={[-Math.PI / 2, 0, 0]}
                dispose={null}
              />
            );
          })}
        </group>
      )}

      {/* Permanently mounted hover diamond & light (intensity=0 when idle -> 0 WebGL shader recompiles!) */}
      <group ref={hoverGroupRef} visible={showHighlights && hoveredTile !== null}>
        <mesh
          geometry={resources.hoverContrastGeo}
          material={resources.hoverContrastMat}
          position={[0, 0.017, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          dispose={null}
        />
        <mesh
          ref={hoverGlowRef}
          geometry={resources.hoverGlowGeo}
          material={resources.hoverGlowMat}
          position={[0, 0.022, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          dispose={null}
        />
        <mesh
          ref={hoverCoreRef}
          geometry={resources.hoverCoreGeo}
          material={resources.hoverCoreMat}
          position={[0, 0.026, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          dispose={null}
        />
        <mesh
          ref={hoverUpperRef}
          geometry={resources.hoverUpperGeo}
          material={resources.hoverUpperMat}
          position={[0, 0.045, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          dispose={null}
        />
      </group>
      {graphicsQuality === 'high' && (
        <pointLight
          ref={hoverLightRef}
          position={[0, 0.55, 0]}
          color="#ff7a00"
          intensity={0}
          distance={2.8}
          decay={2}
        />
      )}
    </group>
  );
};

function pieceIdleSeed(pieceId: string): number {
  let h = 2166136261;
  for (let i = 0; i < pieceId.length; i++) {
    h ^= pieceId.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 6283) / 1000;
}

/**
 * Single animated board piece wrapper handling smooth glide along BFS paths or teleport fade.
 */
const AnimatedBoardPiece: React.FC<{
  piece: BoardPiece;
  hpRatio: number;
  selected: boolean;
  moveAnimation: PieceMoveAnimation | null;
  onSelect: (col: number, row: number) => void;
  onHover: (col: number, row: number) => void;
}> = React.memo(({ piece, hpRatio, selected, moveAnimation, onSelect, onHover }) => {
  const groupRef = useRef<THREE.Group>(null);
  const initializedRef = useRef(false);
  const settledRef = useRef(true);
  const [targetX, , targetZ] = boardToWorld(piece.col, piece.row);
  const facingY = piece.faction === 'light' ? Math.PI / 2 : -Math.PI / 2;
  const animSeed = useMemo(() => pieceIdleSeed(piece.id), [piece.id]);
  const boardTileUserData = useMemo(
    () => ({ boardTile: { col: piece.col, row: piece.row } }),
    [piece.col, piece.row]
  );

  // Seed position once on mount so React re-renders NEVER clobber in-flight moveAnimation positions
  useLayoutEffect(() => {
    if (!initializedRef.current && groupRef.current) {
      groupRef.current.position.set(targetX, 0, targetZ);
      groupRef.current.rotation.y = facingY;
      initializedRef.current = true;
      settledRef.current = true;
    }
  }, [targetX, targetZ, facingY]);

  useEffect(() => {
    settledRef.current = false;
  }, [targetX, targetZ, moveAnimation]);

  useFrame((_, delta) => {
    const grp = groupRef.current;
    if (!grp) return;

    // During combat transition, attacker & defender follow the unified 3-stage choreography
    // (approach -> levitate upward -> VS clash) and NEVER snap back to the start tile.
    const st = useArchonStore.getState();
    if (st.phase === 'transition' && st.combatSetup && st.combatTransition) {
      const isAttacker =
        !st.combatSetup.attacker.isElemental && st.combatSetup.attacker.pieceId === piece.id;
      const isDefender = st.combatSetup.defender.pieceId === piece.id;
      if (isAttacker || isDefender) {
        settledRef.current = false;
        const pose = computeTransitionFighterPose3D(
          isAttacker ? 'attacker' : 'defender',
          st.combatSetup,
          st.combatTransition,
          st.moveAnimation,
          performance.now(),
          boardToWorld
        );
        grp.position.set(pose.x, pose.y, pose.z);
        grp.scale.set(pose.scaleX, pose.scaleY, pose.scaleZ);
        grp.rotation.y = pose.facingY;
        return;
      }
    }

    if (moveAnimation && moveAnimation.pieceId === piece.id && moveAnimation.path.length >= 2) {
      const elapsed = performance.now() - moveAnimation.startedAt;
      const t = Math.max(0, Math.min(1, elapsed / moveAnimation.durationMs));
      if (t < 1) {
        settledRef.current = false;
        if (moveAnimation.isTeleport) {
          const from = moveAnimation.path[0];
          const to = moveAnimation.path[moveAnimation.path.length - 1];
          const [fx, , fz] = boardToWorld(from.col, from.row);
          const [tx, , tz] = boardToWorld(to.col, to.row);
          if (t < 0.5) {
            const p = t * 2;
            grp.position.set(fx, p * 0.9, fz);
            const s = Math.max(0.05, 1 - p);
            grp.scale.set(s, 1 + p * 0.8, s);
          } else {
            const p = (t - 0.5) * 2;
            grp.position.set(tx, (1 - p) * 0.9, tz);
            const s = Math.max(0.05, p);
            grp.scale.set(s, 1 + (1 - p) * 0.8, s);
          }
          return;
        }

        const segs = moveAnimation.path.length - 1;
        const scaled = t * segs;
        const segIdx = Math.min(segs - 1, Math.floor(scaled));
        const localT = scaled - segIdx;
        const a = moveAnimation.path[segIdx];
        const b = moveAnimation.path[segIdx + 1];
        const [ax, , az] = boardToWorld(a.col, a.row);
        const [bx, , bz] = boardToWorld(b.col, b.row);
        const x = THREE.MathUtils.lerp(ax, bx, localT);
        const z = THREE.MathUtils.lerp(az, bz, localT);
        const arcY = Math.sin(localT * Math.PI) * 0.22;
        grp.position.set(x, arcY, z);
        grp.scale.set(1, 1, 1);
        return;
      }
    }

    // Fast idle exit: stationary pieces do 0 lerp math and 0 matrix writes per frame!
    if (settledRef.current) return;

    const dt = Math.min(delta, 0.05);
    const settleLerp = 1 - Math.exp(-16 * dt);
    grp.position.x = THREE.MathUtils.lerp(grp.position.x, targetX, settleLerp);
    grp.position.z = THREE.MathUtils.lerp(grp.position.z, targetZ, settleLerp);
    grp.position.y = THREE.MathUtils.lerp(grp.position.y, 0, settleLerp);
    grp.rotation.y = facingY;
    grp.scale.set(1, 1, 1);

    if (
      Math.abs(grp.position.x - targetX) < 0.0008 &&
      Math.abs(grp.position.z - targetZ) < 0.0008 &&
      Math.abs(grp.position.y) < 0.0008
    ) {
      grp.position.set(targetX, 0, targetZ);
      settledRef.current = true;
    }
  });

  return (
    <group ref={groupRef} rotation={[0, facingY, 0]} userData={boardTileUserData}>
      {/* Lightweight 12-triangle raycast hitbox proxy (0 GPU draw calls, ~350x faster board hover/click!) */}
      <mesh
        geometry={SHARED_PIECE_HITBOX_GEO}
        material={SHARED_PIECE_HITBOX_MAT}
        position={[0, 0.69, 0]}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(piece.col, piece.row);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          onHover(piece.col, piece.row);
        }}
        dispose={null}
      />
      <PieceFigure
        unitId={piece.unitId}
        side={piece.faction}
        hpRatio={hpRatio}
        selected={selected}
        imprisoned={piece.imprisoned}
        showPedestal
        disableRaycast
        scale={0.88}
        animSeed={animSeed}
      />
    </group>
  );
});

/**
 * Engraved board coordinate strips (4 draw calls & 2 textures instead of 36 draw calls & 18 textures!).
 */
const BoardCoordinates: React.FC = React.memo(() => {
  const resources = useMemo(() => {
    const stripLength = BOARD_SIZE * TILE_STEP;
    const stripGeo = new THREE.PlaneGeometry(stripLength, 0.5);
    const colsTex = getCoordinateStripTexture(COL_LABELS, 'cols');
    const rowsTex = getCoordinateStripTexture(
      Array.from({ length: BOARD_SIZE }, (_, i) => String(i + 1)),
      'rows'
    );
    const colsMat = new THREE.MeshBasicMaterial({
      map: colsTex,
      transparent: true,
      depthWrite: false,
    });
    const rowsMat = new THREE.MeshBasicMaterial({
      map: rowsTex,
      transparent: true,
      depthWrite: false,
    });
    return { stripGeo, colsMat, rowsMat };
  }, []);

  useEffect(() => {
    return () => {
      resources.stripGeo.dispose();
      resources.colsMat.dispose();
      resources.rowsMat.dispose();
    };
  }, [resources]);

  const edgeOffset = 5.26;

  return (
    <group position={[0, 0.03, 0]}>
      <mesh
        geometry={resources.stripGeo}
        material={resources.colsMat}
        position={[0, 0, edgeOffset]}
        rotation={[-Math.PI / 2, 0, 0]}
        dispose={null}
      />
      <mesh
        geometry={resources.stripGeo}
        material={resources.colsMat}
        position={[0, 0, -edgeOffset]}
        rotation={[-Math.PI / 2, 0, 0]}
        dispose={null}
      />
      <mesh
        geometry={resources.stripGeo}
        material={resources.rowsMat}
        position={[-edgeOffset, 0, 0]}
        rotation={[-Math.PI / 2, 0, -Math.PI / 2]}
        dispose={null}
      />
      <mesh
        geometry={resources.stripGeo}
        material={resources.rowsMat}
        position={[edgeOffset, 0, 0]}
        rotation={[-Math.PI / 2, 0, -Math.PI / 2]}
        dispose={null}
      />
    </group>
  );
});

/**
 * Centrally cached merged board pedestal frame & 4 corner pillars (reduces 11 draw calls -> 4 draw calls, 0 allocations on remount).
 */
const BoardFrame: React.FC = React.memo(() => {
  const frameMeshes = useMemo(() => getBoardFrameMeshes(), []);

  return (
    <group>
      {frameMeshes.map((m, idx) => (
        <mesh
          key={idx}
          geometry={m.geometry}
          material={m.material}
          castShadow={m.castShadow}
          receiveShadow={m.receiveShadow}
          dispose={null}
        />
      ))}
    </group>
  );
});

export const BoardScene: React.FC = () => {
  // Narrow Zustand selectors — NO hoveredTile/gamepadCursor subscription here!
  const pieces = useArchonStore((s) => s.pieces);
  const phase = useArchonStore((s) => s.phase);
  const combatSetup = useArchonStore((s) => s.combatSetup);
  const luminancePhase = useArchonStore((s) => s.luminancePhase);
  const homePpDrain = useArchonStore((s) => s.homePpDrain);
  const selectedPieceId = useArchonStore((s) => s.selectedPieceId);
  const moveAnimation = useArchonStore((s) => s.moveAnimation);
  const graphicsQuality = useArchonStore((s) => s.graphicsQuality);
  const selectTile = useArchonStore((s) => s.selectTile);
  const setHoveredTile = useArchonStore((s) => s.setHoveredTile);

  const piecesGroupRef = useRef<THREE.Group>(null);
  const tilesPickGroupRef = useRef<THREE.Group>(null);

  // Ensure both combatants' arena prototypes & projectiles are cached before Arena mounts
  // (0ms cache hit once idle ArenaGpuWarmup has finished; instant fallback for Shapeshifter dark-mimics)
  useEffect(() => {
    if (phase !== 'transition' || !combatSetup) return;
    prewarmCombatants3D(combatSetup);
  }, [phase, combatSetup]);

  // Stable callbacks preserve React.memo across all 36 AnimatedBoardPiece instances
  const handleHover = useCallback(
    (col: number, row: number) => {
      const st = useArchonStore.getState();
      if (st.phase !== 'board' && st.phase !== 'spell_target') return;
      const cur = st.hoveredTile;
      if (cur && cur.col === col && cur.row === row) return;
      setHoveredTile({ col, row });
    },
    [setHoveredTile]
  );

  const handleClearHover = useCallback(() => {
    if (useArchonStore.getState().hoveredTile !== null) {
      setHoveredTile(null);
    }
  }, [setHoveredTile]);

  const livingPieces = useMemo(() => pieces.filter((p) => p.alive), [pieces]);

  const lightIntensity = 1.05 - (luminancePhase / 5) * 0.25;
  const ambientColor = luminancePhase <= 2 ? '#e6dcc8' : '#9c89b8';

  return (
    <group>
      {/* Dramatic Diorama Lighting */}
      <color attach="background" args={['#09080f']} />
      <fog attach="fog" args={['#09080f', 16, 36]} />

      <ambientLight intensity={0.54} color={ambientColor} />
      <hemisphereLight args={['#f5ebd6', '#1c1228', 0.48]} />

      {/* Warm Light-side key light */}
      <directionalLight
        position={[-9, 14, 7]}
        intensity={lightIntensity * 1.48}
        color="#fff3d6"
        castShadow={graphicsQuality === 'high'}
        shadow-mapSize={graphicsQuality === 'high' ? [1024, 1024] : [512, 512]}
        shadow-camera-near={1}
        shadow-camera-far={34}
        shadow-camera-left={-8}
        shadow-camera-right={8}
        shadow-camera-top={8}
        shadow-camera-bottom={-8}
        shadow-bias={-0.0005}
        shadow-normalBias={0.02}
      />

      {/* Cool/Crimson Dark-side rim light (replaces 2 extra static PointLights -> -67% board PointLight shader cost!) */}
      <directionalLight position={[10, 9, -8]} intensity={0.92} color="#c084fc" />

      {/* Merged Board Pedestal Frame & Corner Pillars */}
      <BoardFrame />

      {/* 4 Engraved Coordinate Strips (A-I, 1-9) */}
      <BoardCoordinates />

      {/* All 81 Board Tiles (3 InstancedMeshes) + 5 PP Runes + 20 PP Prisms (1 InstancedMesh) */}
      <BoardTilesInstanced
        luminancePhase={luminancePhase}
        onSelect={selectTile}
        onHover={handleHover}
        pickGroupRef={tilesPickGroupRef}
      />

      {/* Isolated Board Highlights (Hover / Selection / Reachable / Spells) */}
      <BoardHighlights />

      {/* Cinematic 3D Combat Transition VFX (Ascension pillar, aura rings, sparks, summoned elemental) */}
      <CombatTransitionVFX />

      {/* Virtual Gamepad Magic Circle -> Exact 3D Mesh Board Raycaster */}
      <BoardGamepadRaycaster
        piecesGroupRef={piecesGroupRef}
        tilesPickGroupRef={tilesPickGroupRef}
      />

      {/* 3D Pieces (sharing cached merged prototypes! Only the moving piece receives moveAnimation) */}
      <group ref={piecesGroupRef} onPointerOut={handleClearHover}>
        {livingPieces.map((piece) => {
          const tile = getTile(piece.col, piece.row);
          const hp = getPieceCombatHp(piece, tile, luminancePhase, homePpDrain);
          const hpRatio = hp.startHp / Math.max(1, hp.maxHp);

          return (
            <AnimatedBoardPiece
              key={piece.id}
              piece={piece}
              hpRatio={hpRatio}
              selected={piece.id === selectedPieceId}
              moveAnimation={moveAnimation?.pieceId === piece.id ? moveAnimation : null}
              onSelect={selectTile}
              onHover={handleHover}
            />
          );
        })}
      </group>

      {/* Ambient Floating Particles */}
      <AmbientParticles
        count={graphicsQuality === 'high' ? 110 : 35}
        luminancePhase={luminancePhase}
      />
    </group>
  );
};
