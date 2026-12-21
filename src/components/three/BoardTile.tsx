import React, { useEffect, useMemo, useRef } from 'react';
import { ThreeEvent, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { BOARD_MATRIX } from '../../game/board';
import { BoardTileData, LUMINANCE_MAX } from '../../game/types';
import {
  getMarbleTexture,
  getObsidianTexture,
  getPowerPointRuneTexture,
  getShiftingTexture,
  getStoneBumpTexture,
} from './textures';

export const TILE_SIZE = 1.02;
export const TILE_STEP = 1.08;

export function boardToWorld(col: number, row: number): [number, number, number] {
  return [(col - 4) * TILE_STEP, 0, (row - 4) * TILE_STEP];
}

const LIGHT_TILE_COLOR = new THREE.Color('#ffffff');
const DARK_TILE_COLOR = new THREE.Color('#1f182d');
const SHIFT_COLORS = [
  new THREE.Color('#e4deec'), // 0: Full Light (soft silver-pearl, distinct from bright white L)
  new THREE.Color('#c8bdd8'), // 1
  new THREE.Color('#a592c0'), // 2
  new THREE.Color('#8268a8'), // 3
  new THREE.Color('#62428c'), // 4
  new THREE.Color('#462a6e'), // 5: Full Dark (deep dark purple, never black)
];

interface BoardTilesInstancedProps {
  luminancePhase: number;
  onSelect: (col: number, row: number) => void;
  onHover: (col: number, row: number) => void;
  pickGroupRef?: React.RefObject<THREE.Group>;
}

/**
 * Renders all 81 board tiles as 3 InstancedMeshes (Light / Dark / Shifting),
 * all 5 Power Point rune circles sharing 1 geometry, and all 20 Power Point corner prisms
 * as 1 InstancedMesh. Reduces 106 draw calls + 81 useFrame loops -> 9 draw calls + 1 useFrame!
 */
export const BoardTilesInstanced: React.FC<BoardTilesInstancedProps> = React.memo(
  ({ luminancePhase, onSelect, onHover, pickGroupRef }) => {
    const lightMeshRef = useRef<THREE.InstancedMesh>(null);
    const darkMeshRef = useRef<THREE.InstancedMesh>(null);
    const shiftMeshRef = useRef<THREE.InstancedMesh>(null);
    const prismMeshRef = useRef<THREE.InstancedMesh>(null);
    const runeRefs = useRef<Array<THREE.Mesh | null>>([]);
    const shiftingRuneMatRef = useRef<THREE.MeshBasicMaterial | null>(null);

    const { lightTiles, darkTiles, shiftTiles, powerPoints } = useMemo(() => {
      const light: BoardTileData[] = [];
      const dark: BoardTileData[] = [];
      const shift: BoardTileData[] = [];
      const pps: BoardTileData[] = [];
      for (const row of BOARD_MATRIX) {
        for (const tile of row) {
          if (tile.type === 'light') light.push(tile);
          else if (tile.type === 'dark') dark.push(tile);
          else shift.push(tile);
          if (tile.isPowerPoint) pps.push(tile);
        }
      }
      return { lightTiles: light, darkTiles: dark, shiftTiles: shift, powerPoints: pps };
    }, []);

    // Shared geometries & materials for the board (disposed cleanly on unmount)
    const resources = useMemo(() => {
      const tileGeo = new THREE.BoxGeometry(TILE_SIZE, 0.2, TILE_SIZE);
      const runeGeo = new THREE.PlaneGeometry(0.92, 0.92);
      const prismGeo = new THREE.OctahedronGeometry(0.045, 0);
      const bump = getStoneBumpTexture();

      const lightMat = new THREE.MeshStandardMaterial({
        map: getMarbleTexture(),
        bumpMap: bump,
        bumpScale: 0.012,
        color: LIGHT_TILE_COLOR,
        emissive: new THREE.Color('#fffdf5'),
        emissiveIntensity: 0.14,
        roughness: 0.24,
        metalness: 0.04,
      });
      const darkMat = new THREE.MeshStandardMaterial({
        map: getObsidianTexture(),
        bumpMap: bump,
        bumpScale: 0.012,
        color: DARK_TILE_COLOR,
        roughness: 0.22,
        metalness: 0.25,
      });
      const shiftMat = new THREE.MeshStandardMaterial({
        map: getShiftingTexture(),
        bumpMap: bump,
        bumpScale: 0.012,
        color: SHIFT_COLORS[0].clone(),
        emissive: new THREE.Color('#2a124a'),
        emissiveIntensity: 0,
        roughness: 0.34,
        metalness: 0.12,
      });

      const runeTex = getPowerPointRuneTexture();
      const lightRuneMat = new THREE.MeshBasicMaterial({
        map: runeTex,
        color: '#fbbf24',
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      });
      const darkRuneMat = new THREE.MeshBasicMaterial({
        map: runeTex,
        color: '#f43f5e',
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      });
      const shiftRuneMat = new THREE.MeshBasicMaterial({
        map: runeTex,
        color: '#fde047',
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      });
      shiftingRuneMatRef.current = shiftRuneMat;

      const prismMat = new THREE.MeshStandardMaterial({
        color: '#ffffff',
        emissive: '#ffffff',
        emissiveIntensity: 1.5,
        toneMapped: false,
      });

      return {
        tileGeo,
        runeGeo,
        prismGeo,
        lightMat,
        darkMat,
        shiftMat,
        lightRuneMat,
        darkRuneMat,
        shiftRuneMat,
        prismMat,
      };
    }, []);

    useEffect(() => {
      return () => {
        resources.tileGeo.dispose();
        resources.runeGeo.dispose();
        resources.prismGeo.dispose();
        resources.lightMat.dispose();
        resources.darkMat.dispose();
        resources.shiftMat.dispose();
        resources.lightRuneMat.dispose();
        resources.darkRuneMat.dispose();
        resources.shiftRuneMat.dispose();
        resources.prismMat.dispose();
      };
    }, [resources]);

    // Populate static instance matrices once
    useEffect(() => {
      const dummy = new THREE.Object3D();

      const fillTiles = (mesh: THREE.InstancedMesh | null, list: BoardTileData[]) => {
        if (!mesh) return;
        list.forEach((tile, i) => {
          const [x, , z] = boardToWorld(tile.col, tile.row);
          dummy.position.set(x, -0.1, z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
        });
        mesh.instanceMatrix.needsUpdate = true;
        mesh.computeBoundingSphere();
      };

      fillTiles(lightMeshRef.current, lightTiles);
      fillTiles(darkMeshRef.current, darkTiles);
      fillTiles(shiftMeshRef.current, shiftTiles);

      // Populate 20 corner Power Point prisms (4 per PP)
      if (prismMeshRef.current) {
        const offsets = [
          [-0.43, -0.43],
          [0.43, -0.43],
          [-0.43, 0.43],
          [0.43, 0.43],
        ];
        let idx = 0;
        for (const pp of powerPoints) {
          const [x, , z] = boardToWorld(pp.col, pp.row);
          for (const [ox, oz] of offsets) {
            dummy.position.set(x + ox, 0.048, z + oz);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            prismMeshRef.current.setMatrixAt(idx++, dummy.matrix);
          }
        }
        prismMeshRef.current.instanceMatrix.needsUpdate = true;
        prismMeshRef.current.computeBoundingSphere();
      }
    }, [lightTiles, darkTiles, shiftTiles, powerPoints]);

    // Update shifting Power Point prism & rune colors when luminancePhase changes
    useEffect(() => {
      const shiftColor = new THREE.Color(luminancePhase <= 2 ? '#fde047' : '#c084fc');
      const lightColor = new THREE.Color('#fbbf24');
      const darkColor = new THREE.Color('#f43f5e');

      if (shiftingRuneMatRef.current) {
        shiftingRuneMatRef.current.color.copy(shiftColor);
      }

      if (prismMeshRef.current) {
        let idx = 0;
        for (const pp of powerPoints) {
          const col =
            pp.homePowerPointOf === 'light'
              ? lightColor
              : pp.homePowerPointOf === 'dark'
              ? darkColor
              : shiftColor;
          for (let k = 0; k < 4; k++) {
            prismMeshRef.current.setColorAt(idx++, col);
          }
        }
        if (prismMeshRef.current.instanceColor) {
          prismMeshRef.current.instanceColor.needsUpdate = true;
        }
      }
    }, [luminancePhase, powerPoints]);

    // Single centralized useFrame for shifting tile luminance interpolation + PP rune rotation
    useFrame((state, delta) => {
      const dt = Math.min(delta, 0.05);
      const targetColor = SHIFT_COLORS[Math.max(0, Math.min(LUMINANCE_MAX, luminancePhase))];
      resources.shiftMat.color.lerp(targetColor, Math.min(1, dt * 4.5));
      const targetRoughness = 0.34 - (luminancePhase / LUMINANCE_MAX) * 0.1;
      resources.shiftMat.roughness = THREE.MathUtils.lerp(
        resources.shiftMat.roughness,
        targetRoughness,
        dt * 4
      );
      const targetShiftEmissive = (luminancePhase / LUMINANCE_MAX) * 0.22;
      resources.shiftMat.emissiveIntensity = THREE.MathUtils.lerp(
        resources.shiftMat.emissiveIntensity,
        targetShiftEmissive,
        dt * 4
      );

      const rotZ = state.clock.elapsedTime * 0.32;
      for (let i = 0; i < runeRefs.current.length; i++) {
        const r = runeRefs.current[i];
        if (r) r.rotation.z = rotZ;
      }
    });

    const handleClick = (list: BoardTileData[]) => (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      if (e.instanceId === undefined) return;
      const tile = list[e.instanceId];
      if (tile) onSelect(tile.col, tile.row);
    };

    const handlePointerMove = (list: BoardTileData[]) => (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      if (e.instanceId === undefined) return;
      const tile = list[e.instanceId];
      if (tile) onHover(tile.col, tile.row);
    };

    const lightUserData = useMemo(() => ({ boardTiles: lightTiles }), [lightTiles]);
    const darkUserData = useMemo(() => ({ boardTiles: darkTiles }), [darkTiles]);
    const shiftUserData = useMemo(() => ({ boardTiles: shiftTiles }), [shiftTiles]);

    return (
      <group>
        {/* Pickable 81-tile InstancedMeshes (used by both mouse and gamepad 3D raycasting) */}
        <group ref={pickGroupRef}>
          {/* 25 Permanent Light Tiles (1 Draw Call) */}
          <instancedMesh
            ref={lightMeshRef}
            args={[resources.tileGeo, resources.lightMat, lightTiles.length]}
            receiveShadow
            userData={lightUserData}
            onClick={handleClick(lightTiles)}
            onPointerMove={handlePointerMove(lightTiles)}
            dispose={null}
          />

          {/* 25 Permanent Dark Tiles (1 Draw Call) */}
          <instancedMesh
            ref={darkMeshRef}
            args={[resources.tileGeo, resources.darkMat, darkTiles.length]}
            receiveShadow
            userData={darkUserData}
            onClick={handleClick(darkTiles)}
            onPointerMove={handlePointerMove(darkTiles)}
            dispose={null}
          />

          {/* 31 Shifting Tiles (1 Draw Call, smooth color interpolation) */}
          <instancedMesh
            ref={shiftMeshRef}
            args={[resources.tileGeo, resources.shiftMat, shiftTiles.length]}
            receiveShadow
            userData={shiftUserData}
            onClick={handleClick(shiftTiles)}
            onPointerMove={handlePointerMove(shiftTiles)}
            dispose={null}
          />
        </group>

        {/* 5 Power Point Glowing Rune Circles */}
        {powerPoints.map((pp, idx) => {
          const [x, , z] = boardToWorld(pp.col, pp.row);
          const mat =
            pp.homePowerPointOf === 'light'
              ? resources.lightRuneMat
              : pp.homePowerPointOf === 'dark'
              ? resources.darkRuneMat
              : resources.shiftRuneMat;
          return (
            <mesh
              key={`pp_rune_${pp.label}`}
              ref={(el) => {
                runeRefs.current[idx] = el;
              }}
              geometry={resources.runeGeo}
              material={mat}
              position={[x, 0.008, z]}
              rotation={[-Math.PI / 2, 0, 0]}
              dispose={null}
            />
          );
        })}

        {/* All 20 Power Point Corner Rune Prisms (1 Draw Call!) */}
        <instancedMesh
          ref={prismMeshRef}
          args={[resources.prismGeo, resources.prismMat, powerPoints.length * 4]}
          dispose={null}
        />
      </group>
    );
  }
);
