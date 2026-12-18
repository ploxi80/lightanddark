import * as THREE from 'three';
import { UnitTypeId } from '../../../game/types';
import type { PartSpec, UnitBlueprint } from '../pieceGeometryCache';
import { getLatheGeo, getSculptedRockGeo, getTaperedTubeGeo } from './geometryUtils';

const BASALT = { metalness: 0.04, roughness: 0.94, bumpKind: 'rock' as const, bumpScale: 0.038 };

export function buildElementalUnitSpec(unitId: UnitTypeId): UnitBlueprint {
  switch (unitId) {
    // ==================== 17. AIR ELEMENTAL ====================
    case 'elem_air': {
      const funnelGeo = getLatheGeo('air_funnel', [
        [0.02, 0],
        [0.09, 0.2],
        [0.16, 0.45],
        [0.24, 0.72],
        [0.28, 0.94],
        [0.18, 1.05],
      ]);
      const ribbonA = getTaperedTubeGeo(
        'air_ribbon_a',
        [
          [0.08, 0.1, 0],
          [0, 0.32, 0.2],
          [-0.24, 0.56, 0],
          [0, 0.8, -0.28],
          [0.3, 0.98, 0],
        ],
        0.032,
        0.01,
        28,
        8
      );

      return {
        floats: true,
        staticParts: [
          {
            geometry: funnelGeo,
            position: [0, 0.02, 0],
            color: '#e0f2fe',
            emissive: '#38bdf8',
            emissiveIntensity: 0.85,
            transparent: true,
            opacity: 0.55,
            roughness: 0.18,
            side: THREE.DoubleSide,
          },
        ],
        spin: {
          pivot: [0, 0, 0],
          parts: [
            {
              geometry: ribbonA,
              color: '#ffffff',
              emissive: '#7dd3fc',
              emissiveIntensity: 1.6,
              transparent: true,
              opacity: 0.85,
            },
            {
              geometry: ribbonA,
              rotation: [0, Math.PI, 0],
              color: '#bae6fd',
              emissive: '#7dd3fc',
              emissiveIntensity: 1.6,
              transparent: true,
              opacity: 0.85,
            },
          ],
        },
        outerSpin: {
          pivot: [0, 0.78, 0],
          parts: [
            {
              geometry: new THREE.OctahedronGeometry(0.12, 1),
              disposeSource: true,
              color: '#ffffff',
              emissive: '#38bdf8',
              emissiveIntensity: 2.4,
              toneMapped: false,
            },
          ],
        },
      };
    }

    // ==================== 18. WATER ELEMENTAL ====================
    case 'elem_water': {
      const waveTorso = getLatheGeo('water_wave_torso', [
        [0.32, 0],
        [0.24, 0.16],
        [0.16, 0.38],
        [0.21, 0.62],
        [0.16, 0.82],
        [0.06, 0.96],
      ]);
      const tendril = getTaperedTubeGeo(
        'water_tendril',
        [
          [0.16, 0.68, 0],
          [0.28, 0.76, 0.12],
          [0.34, 0.64, 0.24],
          [0.24, 0.52, 0.3],
        ],
        0.048,
        0.012,
        18,
        8
      );

      return {
        floats: false,
        staticParts: [
          {
            geometry: waveTorso,
            position: [0, 0.02, 0],
            color: '#0284c7',
            emissive: '#0ea5e9',
            emissiveIntensity: 0.95,
            roughness: 0.08,
            metalness: 0.35,
            transparent: true,
            opacity: 0.86,
            castShadow: true,
          },
          {
            geometry: tendril,
            color: '#7dd3fc',
            emissive: '#38bdf8',
            emissiveIntensity: 1.2,
            roughness: 0.1,
            transparent: true,
            opacity: 0.85,
          },
          {
            geometry: tendril,
            scale: [-1, 1, 1],
            color: '#7dd3fc',
            emissive: '#38bdf8',
            emissiveIntensity: 1.2,
            roughness: 0.1,
            transparent: true,
            opacity: 0.85,
          },
        ],
        spin: {
          pivot: [0, 0.62, 0],
          parts: [0, 1, 2, 3].map((i): PartSpec => {
            const a = (i * Math.PI) / 2;
            return {
              geometry: new THREE.OctahedronGeometry(0.065, 0),
              disposeSource: true,
              position: [Math.cos(a) * 0.34, Math.sin(i * 1.7) * 0.12, Math.sin(a) * 0.34],
              rotation: [0.4, a, 0.2],
              color: '#e0f2fe',
              emissive: '#38bdf8',
              emissiveIntensity: 1.6,
              roughness: 0.1,
            };
          }),
        },
      };
    }

    // ==================== 19. EARTH ELEMENTAL ====================
    case 'elem_earth': {
      const coreSlab = getSculptedRockGeo(71, 0.32, 2);
      const headSlab = getSculptedRockGeo(79, 0.16, 2);
      const shardSlab = getSculptedRockGeo(83, 0.12, 1);

      return {
        floats: false,
        staticParts: [
          {
            geometry: coreSlab,
            position: [0, 0.52, 0],
            scale: [1.15, 1.25, 0.95],
            color: '#6b4f35',
            ...BASALT,
            castShadow: true,
          },
          {
            geometry: headSlab,
            position: [0, 0.98, 0.04],
            color: '#57402b',
            ...BASALT,
            castShadow: true,
          },
          {
            geometry: new THREE.OctahedronGeometry(0.24, 1),
            disposeSource: true,
            position: [0, 0.58, 0],
            color: '#fef08a',
            emissive: '#f59e0b',
            emissiveIntensity: 2.1,
            toneMapped: false,
          },
        ],
        spin: {
          pivot: [0, 0.56, 0],
          parts: [0, 1, 2, 3, 4].map((i): PartSpec => {
            const a = (i * Math.PI * 2) / 5;
            return {
              geometry: shardSlab,
              position: [Math.cos(a) * 0.42, i % 2 === 0 ? 0.1 : -0.1, Math.sin(a) * 0.42],
              scale: 0.75,
              color: '#856343',
              ...BASALT,
              castShadow: true,
            };
          }),
        },
      };
    }

    // ==================== 20. FIRE ELEMENTAL ====================
    case 'elem_fire':
    default: {
      const flameHelix = getTaperedTubeGeo(
        'fire_helix_tongue',
        [
          [0.14, 0.08, 0],
          [0, 0.34, 0.18],
          [-0.16, 0.62, 0],
          [0, 0.92, -0.1],
          [0.04, 1.15, 0],
        ],
        0.095,
        0.012,
        24,
        10
      );

      return {
        floats: true,
        staticParts: [
          {
            geometry: new THREE.SphereGeometry(0.18, 14, 12),
            disposeSource: true,
            position: [0, 0.52, 0],
            scale: [0.9, 1.35, 0.9],
            color: '#fef9c3',
            emissive: '#facc15',
            emissiveIntensity: 2.5,
            toneMapped: false,
          },
        ],
        spin: {
          pivot: [0, 0, 0],
          parts: [
            {
              geometry: flameHelix,
              color: '#fb923c',
              emissive: '#ff4500',
              emissiveIntensity: 2.0,
              toneMapped: false,
            },
            {
              geometry: flameHelix,
              rotation: [0, Math.PI, 0],
              color: '#facc15',
              emissive: '#ff4500',
              emissiveIntensity: 2.0,
              toneMapped: false,
            },
          ],
        },
        outerSpin: {
          pivot: [0, 0.48, 0],
          parts: [0, 1, 2, 3].map((i): PartSpec => {
            const a = (i * Math.PI) / 2;
            return {
              geometry: new THREE.TetrahedronGeometry(0.065),
              disposeSource: true,
              position: [Math.cos(a) * 0.36, 0.15 * Math.sin(i * 2), Math.sin(a) * 0.36],
              rotation: [0.5, a, 0.4],
              color: '#27272a',
              emissive: '#ff5500',
              emissiveIntensity: 1.6,
            };
          }),
        },
      };
    }
  }
}
