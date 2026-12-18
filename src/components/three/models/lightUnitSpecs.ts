import * as THREE from 'three';
import { UnitTypeId } from '../../../game/types';
import type { PartSpec, UnitBlueprint } from '../pieceGeometryCache';
import {
  getCapeGeo,
  getFeatheredWingGeo,
  getKiteShieldGeo,
  getLatheGeo,
  getSculptedRockGeo,
  getSpearHeadGeo,
  getSwordBladeGeo,
  getTaperedTubeGeo,
  getTubeGeo,
} from './geometryUtils';

// Consistent PBR presets so compatible parts merge into minimal draw-call buckets!
const STEEL = { metalness: 0.85, roughness: 0.22, bumpKind: 'armor' as const, bumpScale: 0.01 };
const GOLD = { metalness: 0.9, roughness: 0.18 };
const CLOTH = { metalness: 0.1, roughness: 0.65 };
const SKIN = { metalness: 0.0, roughness: 0.55 };
const STONE = { metalness: 0.05, roughness: 0.9, bumpKind: 'rock' as const, bumpScale: 0.032 };
const EQUINE = { metalness: 0.08, roughness: 0.32 };

export function buildLightUnitSpec(unitId: UnitTypeId, mimicShimmer: boolean): UnitBlueprint {
  const emissiveAccent = mimicShimmer ? '#e879f9' : '#38bdf8';
  const goldColor = mimicShimmer ? '#d8b4fe' : '#e6b84c';

  switch (unitId) {
    // ==================== 1. KNIGHT ====================
    case 'knight': {
      const cuirassGeo = getLatheGeo('knight_cuirass', [
        [0.11, 0],
        [0.13, 0.08],
        [0.155, 0.22],
        [0.175, 0.34],
        [0.14, 0.4],
        [0.09, 0.42],
      ]);
      const skirtGeo = getLatheGeo('knight_tassets', [
        [0.18, 0],
        [0.15, 0.1],
        [0.12, 0.2],
      ]);
      const plumeGeo = getTaperedTubeGeo(
        'knight_plume',
        [
          [0, 0.1, 0.02],
          [0, 0.19, -0.05],
          [0, 0.14, -0.17],
          [0, 0.02, -0.24],
        ],
        0.036,
        0.012,
        16,
        8
      );

      const buildKnightLegParts = (): PartSpec[] => [
        {
          geometry: new THREE.CapsuleGeometry(0.042, 0.07, 6, 8),
          disposeSource: true,
          position: [0, -0.38, 0.03],
          color: '#cbd5e1',
          ...STEEL,
          castShadow: true,
        },
        {
          geometry: new THREE.CylinderGeometry(0.046, 0.038, 0.22, 10),
          disposeSource: true,
          position: [0, -0.26, 0],
          color: '#e2e8f0',
          ...STEEL,
          castShadow: true,
        },
        {
          geometry: new THREE.SphereGeometry(0.044, 10, 8),
          disposeSource: true,
          position: [0, -0.15, 0.035],
          color: goldColor,
          ...STEEL,
        },
        {
          geometry: new THREE.CylinderGeometry(0.056, 0.046, 0.16, 10),
          disposeSource: true,
          position: [0, -0.07, 0],
          color: '#cbd5e1',
          ...STEEL,
          castShadow: true,
        },
      ];

      const staticParts: PartSpec[] = [
        // Royal blue tabard & belt
        { geometry: skirtGeo, position: [0, 0.28, 0], color: '#1d4ed8', ...CLOTH, castShadow: true },
        {
          geometry: new THREE.TorusGeometry(0.13, 0.022, 8, 18),
          disposeSource: true,
          position: [0, 0.46, 0],
          rotation: [Math.PI / 2, 0, 0],
          color: goldColor,
          ...GOLD,
        },
        // Contoured breastplate
        { geometry: cuirassGeo, position: [0, 0.44, 0], color: '#f1f5f9', ...STEEL, castShadow: true },
        // Layered rounded pauldrons
        ...[-0.2, 0.2].flatMap((x, i): PartSpec[] => [
          {
            geometry: new THREE.SphereGeometry(0.088, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.65),
            disposeSource: true,
            position: [x, 0.77, 0],
            rotation: [0, 0, i === 0 ? 0.35 : -0.35],
            color: '#f8fafc',
            ...STEEL,
            castShadow: true,
          },
          {
            geometry: new THREE.TorusGeometry(0.08, 0.012, 6, 14),
            disposeSource: true,
            position: [x, 0.75, 0],
            rotation: [Math.PI / 2, 0, i === 0 ? 0.35 : -0.35],
            color: goldColor,
            ...GOLD,
          },
        ]),
        // Armet Helmet + Visor Beak + Crown + Plume
        {
          geometry: new THREE.SphereGeometry(0.115, 14, 12),
          disposeSource: true,
          position: [0, 0.94, 0.01],
          color: '#f8fafc',
          ...STEEL,
          castShadow: true,
        },
        {
          geometry: new THREE.ConeGeometry(0.08, 0.14, 4),
          disposeSource: true,
          position: [0, 0.92, 0.105],
          rotation: [0.25, 0, 0],
          color: '#e2e8f0',
          ...STEEL,
        },
        {
          geometry: new THREE.TorusGeometry(0.105, 0.012, 6, 18),
          disposeSource: true,
          position: [0, 0.98, 0.01],
          rotation: [Math.PI / 2, 0, 0],
          color: goldColor,
          ...GOLD,
        },
        {
          geometry: new THREE.BoxGeometry(0.11, 0.018, 0.03),
          disposeSource: true,
          position: [0, 0.945, 0.125],
          color: '#bae6fd',
          emissive: emissiveAccent,
          emissiveIntensity: 1.5,
        },
        { geometry: plumeGeo, position: [0, 0.94, 0.01], color: '#2563eb', ...CLOTH, castShadow: true },
        // Heraldic Kite Shield + Gold Cross (rotated in world space on left arm)
        {
          geometry: getKiteShieldGeo(),
          position: [-0.23, 0.61, 0.11],
          rotation: [0.12, 0.58, 0],
          color: '#1e3a8a',
          ...CLOTH,
          castShadow: true,
        },
        {
          geometry: new THREE.BoxGeometry(0.032, 0.34, 0.015),
          disposeSource: true,
          position: [-0.21, 0.63, 0.145],
          rotation: [0.12, 0.58, 0],
          color: goldColor,
          ...GOLD,
        },
        {
          geometry: new THREE.BoxGeometry(0.22, 0.032, 0.015),
          disposeSource: true,
          position: [-0.21, 0.69, 0.145],
          rotation: [0.12, 0.58, 0],
          color: goldColor,
          ...GOLD,
        },
      ];

      return {
        floats: false,
        staticParts,
        leftLeg: {
          pivot: [-0.085, 0.42, 0],
          parts: buildKnightLegParts(),
        },
        rightLeg: {
          pivot: [0.085, 0.42, 0],
          parts: buildKnightLegParts(),
        },
        cape: {
          pivot: [0, 0.56, -0.14],
          parts: [
            {
              geometry: getCapeGeo(0.56, 0.26),
              color: '#1e40af',
              ...CLOTH,
              side: THREE.DoubleSide,
            },
          ],
        },
        weapon: {
          pivot: [0.24, 0.66, 0.08],
          rotation: [0.42, 0, -0.08],
          parts: [
            {
              geometry: new THREE.CapsuleGeometry(0.042, 0.16, 6, 8),
              disposeSource: true,
              position: [0, -0.06, -0.02],
              rotation: [0.4, 0, 0],
              color: '#cbd5e1',
              ...STEEL,
              castShadow: true,
            },
            {
              geometry: new THREE.SphereGeometry(0.028, 8, 8),
              disposeSource: true,
              position: [0, -0.08, 0.07],
              color: goldColor,
              ...GOLD,
            },
            {
              geometry: new THREE.CylinderGeometry(0.018, 0.018, 0.13, 8),
              disposeSource: true,
              position: [0, 0, 0.07],
              color: '#5c3820',
              ...CLOTH,
            },
            {
              geometry: new THREE.BoxGeometry(0.19, 0.026, 0.032),
              disposeSource: true,
              position: [0, 0.07, 0.07],
              color: goldColor,
              ...GOLD,
            },
            {
              geometry: getSwordBladeGeo(),
              position: [0, 0.08, 0.07],
              color: '#f8fafc',
              emissive: emissiveAccent,
              emissiveIntensity: 0.35,
              metalness: 0.95,
              roughness: 0.12,
              castShadow: true,
            },
          ],
        },
      };
    }

    // ==================== 2. ARCHER ====================
    case 'archer': {
      const tunicGeo = getLatheGeo('archer_tunic', [
        [0.16, 0],
        [0.13, 0.14],
        [0.115, 0.28],
        [0.145, 0.44],
        [0.1, 0.5],
      ]);
      const bowGeo = getTubeGeo(
        'archer_recurve_bow',
        [
          [0, -0.34, -0.04],
          [0, -0.22, 0.12],
          [0, 0, 0.18],
          [0, 0.22, 0.12],
          [0, 0.34, -0.04],
        ],
        0.018,
        20,
        8
      );

      const buildArcherLegParts = (): PartSpec[] => [
        {
          geometry: new THREE.CylinderGeometry(0.042, 0.035, 0.26, 10),
          disposeSource: true,
          position: [0, -0.26, 0],
          color: '#5c3a21',
          ...CLOTH,
          castShadow: true,
        },
        {
          geometry: new THREE.CylinderGeometry(0.05, 0.042, 0.16, 10),
          disposeSource: true,
          position: [0, -0.08, 0],
          color: '#5d9126',
          ...CLOTH,
          castShadow: true,
        },
      ];

      const staticParts: PartSpec[] = [
        // Tunic + Belt + Buckle
        { geometry: tunicGeo, position: [0, 0.32, 0], color: '#6da32c', ...CLOTH, castShadow: true },
        {
          geometry: new THREE.TorusGeometry(0.122, 0.02, 8, 16),
          disposeSource: true,
          position: [0, 0.46, 0],
          rotation: [Math.PI / 2, 0, 0],
          color: '#451a03',
          ...CLOTH,
        },
        {
          geometry: new THREE.BoxGeometry(0.045, 0.045, 0.015),
          disposeSource: true,
          position: [0, 0.46, 0.125],
          color: goldColor,
          ...GOLD,
        },
        // Leather Quiver + 4 Feathered Arrows
        {
          geometry: new THREE.CylinderGeometry(0.052, 0.038, 0.32, 10),
          disposeSource: true,
          position: [0.09, 0.65, -0.15],
          rotation: [0.18, 0, -0.35],
          color: '#6b3818',
          ...CLOTH,
          castShadow: true,
        },
        ...[
          [-0.016, 0.014],
          [0.016, 0.014],
          [-0.012, -0.016],
          [0.014, -0.014],
        ].flatMap(([ax, az]): PartSpec[] => [
          {
            geometry: new THREE.CylinderGeometry(0.006, 0.006, 0.12, 6),
            disposeSource: true,
            position: [0.155 + ax, 0.82, -0.13 + az],
            rotation: [0.18, 0, -0.35],
            color: '#c29563',
            ...CLOTH,
          },
          {
            geometry: new THREE.ConeGeometry(0.016, 0.045, 4),
            disposeSource: true,
            position: [0.172 + ax, 0.86, -0.125 + az],
            rotation: [0.18, 0, -0.35],
            color: '#ecfccb',
            ...CLOTH,
          },
        ]),
        // Head & Ranger Hood
        {
          geometry: new THREE.SphereGeometry(0.098, 14, 12),
          disposeSource: true,
          position: [0, 0.89, 0.02],
          color: '#f1cfa8',
          ...SKIN,
          castShadow: true,
        },
        {
          geometry: new THREE.SphereGeometry(0.118, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.72),
          disposeSource: true,
          position: [0, 0.9, 0],
          color: '#5d9126',
          ...CLOTH,
          castShadow: true,
        },
        {
          geometry: new THREE.ConeGeometry(0.08, 0.18, 10),
          disposeSource: true,
          position: [0, 0.96, -0.09],
          rotation: [-0.75, 0, 0],
          color: '#5d9126',
          ...CLOTH,
        },
      ];

      return {
        floats: false,
        staticParts,
        leftLeg: {
          pivot: [-0.08, 0.4, 0],
          parts: buildArcherLegParts(),
        },
        rightLeg: {
          pivot: [0.08, 0.4, 0],
          parts: buildArcherLegParts(),
        },
        cape: {
          pivot: [0, 0.56, -0.13],
          parts: [
            {
              geometry: getCapeGeo(0.58, 0.25),
              color: '#3f7318',
              ...CLOTH,
              side: THREE.DoubleSide,
            },
          ],
        },
        weapon: {
          pivot: [0, 0.67, 0.18],
          parts: [
            {
              geometry: new THREE.CapsuleGeometry(0.036, 0.2, 6, 8),
              disposeSource: true,
              position: [-0.1, 0, -0.04],
              rotation: [Math.PI / 2.2, 0.35, 0],
              color: '#6da32c',
              ...CLOTH,
              castShadow: true,
            },
            {
              geometry: new THREE.CapsuleGeometry(0.036, 0.18, 6, 8),
              disposeSource: true,
              position: [0.12, 0, -0.08],
              rotation: [Math.PI / 2.1, -0.4, 0],
              color: '#6da32c',
              ...CLOTH,
              castShadow: true,
            },
            {
              geometry: bowGeo,
              position: [0, 0, 0.08],
              color: '#a16207',
              metalness: 0.25,
              roughness: 0.45,
              castShadow: true,
            },
            {
              geometry: new THREE.CylinderGeometry(0.004, 0.004, 0.66, 6),
              disposeSource: true,
              position: [0, 0, 0.04],
              color: '#f8fafc',
              ...CLOTH,
            },
            {
              geometry: new THREE.CylinderGeometry(0.008, 0.008, 0.42, 6),
              disposeSource: true,
              position: [0, 0.01, 0.16],
              rotation: [Math.PI / 2, 0, 0],
              color: '#d4a373',
              ...CLOTH,
            },
            {
              geometry: new THREE.ConeGeometry(0.022, 0.075, 4),
              disposeSource: true,
              position: [0, 0.01, 0.38],
              rotation: [Math.PI / 2, 0, 0],
              color: '#f8fafc',
              emissive: '#fef08a',
              emissiveIntensity: 0.9,
              metalness: 0.9,
              roughness: 0.15,
            },
          ],
        },
      };
    }

    // ==================== 3. VALKYRIE ====================
    case 'valkyrie': {
      const skirtGeo = getLatheGeo('valkyrie_skirt', [
        [0.2, 0],
        [0.16, 0.14],
        [0.11, 0.3],
        [0.105, 0.38],
      ]);
      const bodiceGeo = getLatheGeo('valkyrie_bodice', [
        [0.1, 0],
        [0.135, 0.14],
        [0.14, 0.24],
        [0.095, 0.3],
      ]);
      const wingGeo = getFeatheredWingGeo('angel');

      const staticParts: PartSpec[] = [
        // Greaved legs
        ...[-0.06, 0.06].map(
          (x, i): PartSpec => ({
            geometry: new THREE.CapsuleGeometry(0.036, 0.2, 6, 8),
            disposeSource: true,
            position: [x, 0.14, i === 0 ? 0.04 : -0.04],
            rotation: [i === 0 ? 0.18 : 0.35, 0, 0],
            color: '#e2e8f0',
            ...STEEL,
            castShadow: true,
          })
        ),
        { geometry: skirtGeo, position: [0, 0.2, 0], color: '#f5f0e6', ...CLOTH, castShadow: true },
        {
          geometry: new THREE.TorusGeometry(0.108, 0.018, 8, 18),
          disposeSource: true,
          position: [0, 0.56, 0],
          rotation: [Math.PI / 2, 0, 0],
          color: goldColor,
          ...GOLD,
        },
        { geometry: bodiceGeo, position: [0, 0.56, 0], color: '#f8fafc', ...STEEL, castShadow: true },
        // Head + Nordic Winged Helm
        {
          geometry: new THREE.SphereGeometry(0.095, 14, 12),
          disposeSource: true,
          position: [0, 0.94, 0.01],
          color: '#f5d5b5',
          ...SKIN,
          castShadow: true,
        },
        {
          geometry: new THREE.SphereGeometry(0.106, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
          disposeSource: true,
          position: [0, 0.97, 0.01],
          color: goldColor,
          ...GOLD,
          castShadow: true,
        },
        {
          geometry: wingGeo,
          position: [-0.1, 0.98, 0.01],
          rotation: [0, Math.PI + 0.35, 0.45],
          scale: 0.26,
          color: '#ffffff',
          emissive: '#fef08a',
          emissiveIntensity: 0.45,
        },
        {
          geometry: wingGeo,
          position: [0.1, 0.98, 0.01],
          rotation: [0, -0.35, 0.45],
          scale: 0.26,
          color: '#ffffff',
          emissive: '#fef08a',
          emissiveIntensity: 0.45,
        },
        // Round Sunburst Buckler Shield
        {
          geometry: new THREE.CylinderGeometry(0.16, 0.16, 0.028, 20),
          disposeSource: true,
          position: [-0.22, 0.64, 0.1],
          rotation: [0, 0.55, Math.PI / 2],
          color: '#f8fafc',
          ...STEEL,
          castShadow: true,
        },
        {
          geometry: new THREE.TorusGeometry(0.16, 0.016, 8, 22),
          disposeSource: true,
          position: [-0.22, 0.64, 0.1],
          rotation: [0, 0.55 + Math.PI / 2, 0],
          color: goldColor,
          ...GOLD,
        },
        {
          geometry: new THREE.SphereGeometry(0.045, 10, 8),
          disposeSource: true,
          position: [-0.23, 0.64, 0.12],
          color: goldColor,
          ...GOLD,
        },
      ];

      return {
        floats: true,
        staticParts,
        cape: {
          pivot: [0, 0.62, -0.13],
          parts: [
            {
              geometry: getCapeGeo(0.56, 0.24),
              color: '#e0f2fe',
              ...CLOTH,
              side: THREE.DoubleSide,
            },
          ],
        },
        leftWing: {
          pivot: [-0.08, 0.76, -0.1],
          parts: [
            {
              geometry: wingGeo,
              rotation: [0.08, Math.PI, 0.15],
              scale: [0.88, 0.88, 1],
              color: '#ffffff',
              emissive: '#fef9c3',
              emissiveIntensity: 0.22,
              roughness: 0.35,
              castShadow: true,
            },
            {
              geometry: wingGeo,
              position: [-0.03, -0.05, -0.03],
              rotation: [0.12, Math.PI, -0.05],
              scale: [0.68, 0.68, 1],
              color: '#fef08a',
              emissive: '#fef9c3',
              emissiveIntensity: 0.22,
              roughness: 0.35,
            },
          ],
        },
        rightWing: {
          pivot: [0.08, 0.76, -0.1],
          parts: [
            {
              geometry: wingGeo,
              rotation: [0.08, 0, 0.15],
              scale: [0.88, 0.88, 1],
              color: '#ffffff',
              emissive: '#fef9c3',
              emissiveIntensity: 0.22,
              roughness: 0.35,
              castShadow: true,
            },
            {
              geometry: wingGeo,
              position: [0.03, -0.05, -0.03],
              rotation: [0.12, 0, -0.05],
              scale: [0.68, 0.68, 1],
              color: '#fef08a',
              emissive: '#fef9c3',
              emissiveIntensity: 0.22,
              roughness: 0.35,
            },
          ],
        },
        weapon: {
          pivot: [0.23, 0.72, 0.08],
          rotation: [0.38, 0, -0.08],
          parts: [
            {
              geometry: new THREE.CylinderGeometry(0.016, 0.018, 1.1, 10),
              disposeSource: true,
              color: goldColor,
              ...GOLD,
              castShadow: true,
            },
            {
              geometry: getSpearHeadGeo(),
              position: [0, 0.53, 0],
              color: '#fef08a',
              emissive: '#fbbf24',
              emissiveIntensity: 1.9,
              metalness: 0.75,
              roughness: 0.15,
              toneMapped: false,
            },
          ],
        },
      };
    }

    // ==================== 4. GOLEM ====================
    case 'golem': {
      const torsoRock = getSculptedRockGeo(11, 0.3, 2);
      const legRock = getSculptedRockGeo(17, 0.14, 1);
      const shoulderRock = getSculptedRockGeo(23, 0.15, 1);
      const boulderRock = getSculptedRockGeo(31, 0.21, 2);

      const buildGolemLegParts = (): PartSpec[] => [
        {
          geometry: legRock,
          position: [0, -0.27, 0.02],
          scale: [0.95, 1.15, 1.1],
          color: '#9e917d',
          ...STONE,
          castShadow: true,
        },
        {
          geometry: legRock,
          position: [0, -0.09, 0],
          scale: [1.05, 1.0, 0.95],
          color: '#b5a892',
          ...STONE,
          castShadow: true,
        },
      ];

      const staticParts: PartSpec[] = [
        // Craggy stone torso, shoulders, head, left arm — ALL merge into 1 STONE draw call!
        {
          geometry: torsoRock,
          position: [0, 0.66, 0],
          scale: [1.25, 1.05, 0.85],
          color: '#c9bea8',
          ...STONE,
          castShadow: true,
        },
        {
          geometry: shoulderRock,
          position: [-0.33, 0.84, 0],
          scale: [1.1, 0.9, 1.0],
          color: '#b0a28b',
          ...STONE,
          castShadow: true,
        },
        {
          geometry: shoulderRock,
          position: [0.33, 0.84, 0],
          scale: [1.1, 0.9, 1.0],
          color: '#b0a28b',
          ...STONE,
          castShadow: true,
        },
        {
          geometry: legRock,
          position: [0, 1.02, 0.05],
          scale: [0.92, 0.95, 0.95],
          color: '#bfb39d',
          ...STONE,
          castShadow: true,
        },
        {
          geometry: legRock,
          position: [-0.38, 0.62, 0.08],
          rotation: [0.45, 0, 0.18],
          scale: [0.8, 1.3, 0.8],
          color: '#a89b84',
          ...STONE,
          castShadow: true,
        },
        // Glowing golden chest core & eyes merged into 1 emissive bucket!
        {
          geometry: new THREE.OctahedronGeometry(0.095, 1),
          disposeSource: true,
          position: [0, 0.68, 0.22],
          color: '#fef08a',
          emissive: '#f59e0b',
          emissiveIntensity: 2.4,
          toneMapped: false,
        },
        {
          geometry: new THREE.SphereGeometry(0.022, 8, 8),
          disposeSource: true,
          position: [-0.048, 1.04, 0.165],
          color: '#fef08a',
          emissive: '#f59e0b',
          emissiveIntensity: 2.4,
          toneMapped: false,
        },
        {
          geometry: new THREE.SphereGeometry(0.022, 8, 8),
          disposeSource: true,
          position: [0.048, 1.04, 0.165],
          color: '#fef08a',
          emissive: '#f59e0b',
          emissiveIntensity: 2.4,
          toneMapped: false,
        },
        {
          geometry: new THREE.TorusGeometry(0.125, 0.016, 8, 16),
          disposeSource: true,
          position: [0, 0.68, 0.22],
          rotation: [0, 0, Math.PI / 4],
          color: goldColor,
          emissive: '#d97706',
          emissiveIntensity: 1.2,
          metalness: 0.85,
        },
      ];

      return {
        floats: false,
        staticParts,
        leftLeg: {
          pivot: [-0.15, 0.4, 0],
          parts: buildGolemLegParts(),
        },
        rightLeg: {
          pivot: [0.15, 0.4, 0],
          parts: buildGolemLegParts(),
        },
        weapon: {
          pivot: [0.34, 0.86, 0.08],
          parts: [
            {
              geometry: legRock,
              position: [0.04, 0.08, 0.02],
              rotation: [-0.5, 0, -0.25],
              scale: [0.8, 1.25, 0.8],
              color: '#a89b84',
              ...STONE,
              castShadow: true,
            },
            {
              geometry: boulderRock,
              position: [-0.08, 0.34, 0.12],
              color: '#8c7f6b',
              ...STONE,
              castShadow: true,
            },
          ],
        },
      };
    }

    // ==================== 5. UNICORN ====================
    case 'unicorn': {
      const neckGeo = getTaperedTubeGeo(
        'unicorn_neck',
        [
          [0, 0.56, 0.18],
          [0, 0.74, 0.25],
          [0, 0.89, 0.31],
        ],
        0.105,
        0.068,
        16,
        12
      );
      const tailGeo = getTaperedTubeGeo(
        'unicorn_tail',
        [
          [0, 0.54, -0.24],
          [0, 0.48, -0.37],
          [0, 0.32, -0.42],
          [0, 0.18, -0.38],
        ],
        0.055,
        0.015,
        18,
        10
      );
      const maneGeo = getTaperedTubeGeo(
        'unicorn_mane',
        [
          [0, 0.94, 0.27],
          [0, 0.82, 0.18],
          [0, 0.68, 0.11],
          [0, 0.58, 0.06],
        ],
        0.05,
        0.018,
        16,
        8
      );
      const hornGeo = getLatheGeo(
        'unicorn_spiral_horn',
        [
          [0.032, 0],
          [0.026, 0.08],
          [0.02, 0.16],
          [0.014, 0.24],
          [0.008, 0.32],
          [0.002, 0.39],
        ],
        12
      );

      const buildUnicornLegParts = (): PartSpec[] => [
        {
          geometry: new THREE.CapsuleGeometry(0.035, 0.17, 6, 8),
          disposeSource: true,
          position: [0, -0.11, 0],
          color: '#faf7f0',
          ...EQUINE,
          castShadow: true,
        },
        {
          geometry: new THREE.CapsuleGeometry(0.025, 0.16, 6, 8),
          disposeSource: true,
          position: [0, -0.28, 0],
          color: '#f5f0e6',
          ...EQUINE,
          castShadow: true,
        },
        {
          geometry: new THREE.CylinderGeometry(0.028, 0.034, 0.045, 10),
          disposeSource: true,
          position: [0, -0.4, 0],
          color: goldColor,
          ...EQUINE,
        },
      ];

      const staticParts: PartSpec[] = [
        // Contoured Equine Body + Neck + Head + Muzzle + Ears (ALL merge into 1 EQUINE bucket!)
        {
          geometry: new THREE.SphereGeometry(0.16, 16, 14),
          disposeSource: true,
          position: [0, 0.52, 0.14],
          scale: [0.92, 0.96, 1.05],
          color: '#fbf9f4',
          ...EQUINE,
          castShadow: true,
        },
        {
          geometry: new THREE.CapsuleGeometry(0.138, 0.26, 10, 14),
          disposeSource: true,
          position: [0, 0.51, -0.02],
          rotation: [Math.PI / 2, 0, 0],
          color: '#faf7f0',
          ...EQUINE,
          castShadow: true,
        },
        {
          geometry: new THREE.SphereGeometry(0.155, 16, 14),
          disposeSource: true,
          position: [0, 0.53, -0.17],
          scale: [0.95, 1.02, 1.08],
          color: '#f8f4ec',
          ...EQUINE,
          castShadow: true,
        },
        // Neck + Tapered Head + Muzzle + Ears
        { geometry: neckGeo, color: '#fbf9f4', ...EQUINE, castShadow: true },
        {
          geometry: new THREE.SphereGeometry(0.085, 14, 12),
          disposeSource: true,
          position: [0, 0.91, 0.34],
          rotation: [0.42, 0, 0],
          scale: [0.82, 0.86, 1.25],
          color: '#ffffff',
          ...EQUINE,
          castShadow: true,
        },
        {
          geometry: new THREE.CylinderGeometry(0.038, 0.058, 0.14, 12),
          disposeSource: true,
          position: [0, 0.85, 0.43],
          rotation: [Math.PI / 2 + 0.42, 0, 0],
          color: '#f8fafc',
          ...EQUINE,
          castShadow: true,
        },
        {
          geometry: new THREE.ConeGeometry(0.022, 0.085, 6),
          disposeSource: true,
          position: [-0.045, 0.99, 0.34],
          rotation: [0.17, 0, 0.22],
          color: '#ffffff',
          ...EQUINE,
        },
        {
          geometry: new THREE.ConeGeometry(0.022, 0.085, 6),
          disposeSource: true,
          position: [0.045, 0.99, 0.34],
          rotation: [0.17, 0, -0.22],
          color: '#ffffff',
          ...EQUINE,
        },
        // Flowing Silken Mane & Tail
        {
          geometry: maneGeo,
          color: '#e0f2fe',
          emissive: '#bae6fd',
          emissiveIntensity: 0.32,
          roughness: 0.38,
          castShadow: true,
        },
        {
          geometry: tailGeo,
          color: '#e0f2fe',
          emissive: '#bae6fd',
          emissiveIntensity: 0.32,
          roughness: 0.38,
          castShadow: true,
        },
        // Radiant Spiral Horn & Eyes
        {
          geometry: hornGeo,
          position: [0, 0.95, 0.41],
          rotation: [0.8, 0, 0],
          color: '#fef08a',
          emissive: emissiveAccent,
          emissiveIntensity: 1.9,
          metalness: 0.85,
          roughness: 0.14,
          toneMapped: false,
        },
        {
          geometry: new THREE.SphereGeometry(0.015, 8, 8),
          disposeSource: true,
          position: [-0.06, 0.91, 0.38],
          color: '#38bdf8',
          emissive: emissiveAccent,
          emissiveIntensity: 1.9,
          metalness: 0.85,
          roughness: 0.14,
          toneMapped: false,
        },
        {
          geometry: new THREE.SphereGeometry(0.015, 8, 8),
          disposeSource: true,
          position: [0.06, 0.91, 0.38],
          color: '#38bdf8',
          emissive: emissiveAccent,
          emissiveIntensity: 1.9,
          metalness: 0.85,
          roughness: 0.14,
          toneMapped: false,
        },
      ];

      return {
        floats: false,
        staticParts,
        leftLeg: {
          pivot: [-0.085, 0.44, 0.17],
          parts: buildUnicornLegParts(),
        },
        rightLeg: {
          pivot: [0.085, 0.44, 0.17],
          parts: buildUnicornLegParts(),
        },
        backLeftLeg: {
          pivot: [-0.09, 0.44, -0.18],
          parts: buildUnicornLegParts(),
        },
        backRightLeg: {
          pivot: [0.09, 0.44, -0.18],
          parts: buildUnicornLegParts(),
        },
      };
    }

    // ==================== 6. PHOENIX ====================
    case 'phoenix': {
      const neckGeo = getTaperedTubeGeo(
        'phoenix_neck',
        [
          [0, 0.62, 0.08],
          [0, 0.78, 0.16],
          [0, 0.9, 0.13],
        ],
        0.075,
        0.048,
        14,
        10
      );
      const wingGeo = getFeatheredWingGeo('phoenix');
      const plumeCenter = getTaperedTubeGeo(
        'phoenix_tail_c',
        [
          [0, 0.42, -0.14],
          [0, 0.24, -0.34],
          [0, 0.12, -0.5],
        ],
        0.055,
        0.012,
        16,
        8
      );

      const staticParts: PartSpec[] = [
        {
          geometry: new THREE.SphereGeometry(0.155, 16, 14),
          disposeSource: true,
          position: [0, 0.54, 0],
          rotation: [0.48, 0, 0],
          scale: [0.92, 1.28, 0.85],
          color: '#f97316',
          emissive: '#ea580c',
          emissiveIntensity: 1.25,
          roughness: 0.32,
          castShadow: true,
        },
        {
          geometry: neckGeo,
          color: '#fb923c',
          emissive: '#ea580c',
          emissiveIntensity: 1.25,
          roughness: 0.32,
          castShadow: true,
        },
        {
          geometry: new THREE.SphereGeometry(0.125, 12, 10),
          disposeSource: true,
          position: [0, 0.58, 0.08],
          scale: [0.78, 0.95, 0.7],
          color: '#facc15',
          emissive: '#ea580c',
          emissiveIntensity: 1.25,
          roughness: 0.32,
        },
        {
          geometry: new THREE.SphereGeometry(0.078, 12, 10),
          disposeSource: true,
          position: [0, 0.92, 0.15],
          color: '#facc15',
          emissive: '#ea580c',
          emissiveIntensity: 1.25,
          roughness: 0.32,
          castShadow: true,
        },
        {
          geometry: new THREE.ConeGeometry(0.032, 0.11, 8),
          disposeSource: true,
          position: [0, 0.905, 0.245],
          rotation: [Math.PI / 1.85, 0, 0],
          color: '#fef08a',
          ...GOLD,
        },
        // Triple crown flame plumes + 3-plume flaming tail merged into 1 glowing flame bucket!
        ...[-0.22, 0, 0.22].map(
          (ang): PartSpec => ({
            geometry: new THREE.ConeGeometry(0.028, 0.2, 6),
            disposeSource: true,
            position: [ang * 0.15, 1.01, 0.09],
            rotation: [-0.65, 0, -ang],
            color: '#fef08a',
            emissive: '#ff5500',
            emissiveIntensity: 1.75,
            toneMapped: false,
          })
        ),
        ...[-0.28, 0, 0.28].map(
          (rotY, i): PartSpec => ({
            geometry: plumeCenter,
            rotation: [0, rotY, 0],
            color: i === 1 ? '#fef08a' : '#fb923c',
            emissive: '#ff5500',
            emissiveIntensity: 1.75,
            toneMapped: false,
          })
        ),
      ];

      return {
        floats: true,
        staticParts,
        leftWing: {
          pivot: [-0.1, 0.66, 0],
          parts: [
            {
              geometry: wingGeo,
              rotation: [0.1, Math.PI, 0.2],
              scale: [1.05, 1.05, 1],
              color: '#ea580c',
              emissive: '#ff4500',
              emissiveIntensity: 1.45,
              roughness: 0.35,
              castShadow: true,
            },
            {
              geometry: wingGeo,
              position: [-0.02, 0.03, 0.02],
              rotation: [0.05, Math.PI, 0.05],
              scale: [0.76, 0.76, 1],
              color: '#fde047',
              emissive: '#f59e0b',
              emissiveIntensity: 1.85,
              toneMapped: false,
            },
          ],
        },
        rightWing: {
          pivot: [0.1, 0.66, 0],
          parts: [
            {
              geometry: wingGeo,
              rotation: [0.1, 0, 0.2],
              scale: [1.05, 1.05, 1],
              color: '#ea580c',
              emissive: '#ff4500',
              emissiveIntensity: 1.45,
              roughness: 0.35,
              castShadow: true,
            },
            {
              geometry: wingGeo,
              position: [0.02, 0.03, 0.02],
              rotation: [0.05, 0, 0.05],
              scale: [0.76, 0.76, 1],
              color: '#fde047',
              emissive: '#f59e0b',
              emissiveIntensity: 1.85,
              toneMapped: false,
            },
          ],
        },
        rune: {
          pivot: [0, 0.66, -0.08],
          parts: [
            {
              geometry: new THREE.TorusGeometry(0.36, 0.016, 8, 28),
              disposeSource: true,
              color: '#fef08a',
              emissive: '#ff7b00',
              emissiveIntensity: 1.9,
              toneMapped: false,
            },
          ],
        },
      };
    }

    // ==================== 7. DJINNI ====================
    case 'djinni': {
      const tailGeo = getLatheGeo('djinni_vapor_tail', [
        [0.01, 0],
        [0.055, 0.12],
        [0.12, 0.28],
        [0.145, 0.42],
        [0.12, 0.52],
      ]);
      const torsoGeo = getLatheGeo('djinni_torso', [
        [0.11, 0],
        [0.13, 0.12],
        [0.21, 0.3],
        [0.19, 0.38],
        [0.11, 0.42],
      ]);
      const turbanGeo = getLatheGeo('djinni_turban', [
        [0.1, 0],
        [0.155, 0.05],
        [0.15, 0.11],
        [0.09, 0.16],
        [0.02, 0.18],
      ]);
      const windRibbon = getTaperedTubeGeo(
        'djinni_wind_ribbon',
        [
          [0.24, 0.12, 0],
          [0, 0.22, 0.26],
          [-0.25, 0.34, 0],
          [0, 0.44, -0.22],
        ],
        0.026,
        0.008,
        24,
        8
      );

      const staticParts: PartSpec[] = [
        {
          geometry: tailGeo,
          position: [0, 0.02, 0],
          color: '#7dd3fc',
          emissive: '#0284c7',
          emissiveIntensity: 0.65,
          transparent: true,
          opacity: 0.86,
          roughness: 0.25,
          castShadow: true,
        },
        {
          geometry: torsoGeo,
          position: [0, 0.52, 0],
          color: '#38bdf8',
          roughness: 0.32,
          metalness: 0.28,
          castShadow: true,
        },
        ...[-1, 1].map(
          (sideSign): PartSpec => ({
            geometry: new THREE.CapsuleGeometry(0.052, 0.18, 8, 10),
            disposeSource: true,
            position: [sideSign * 0.22, 0.82, 0.04],
            rotation: [0.45, 0, sideSign * -0.45],
            color: '#38bdf8',
            roughness: 0.32,
            metalness: 0.28,
            castShadow: true,
          })
        ),
        {
          geometry: new THREE.SphereGeometry(0.105, 14, 12),
          disposeSource: true,
          position: [0, 1.0, 0.01],
          color: '#7dd3fc',
          roughness: 0.32,
          metalness: 0.28,
          castShadow: true,
        },
        {
          geometry: new THREE.ConeGeometry(0.035, 0.09, 6),
          disposeSource: true,
          position: [0, 0.91, 0.085],
          rotation: [0.2, 0, 0],
          color: '#0c4a6e',
          ...CLOTH,
        },
        { geometry: turbanGeo, position: [0, 1.04, 0.01], color: '#f8fafc', ...CLOTH, castShadow: true },
        // Gold cummerbund + bracers
        {
          geometry: new THREE.TorusGeometry(0.125, 0.036, 10, 20),
          disposeSource: true,
          position: [0, 0.5, 0],
          rotation: [Math.PI / 2, 0, 0],
          color: goldColor,
          ...GOLD,
        },
        ...[-1, 1].map(
          (sideSign): PartSpec => ({
            geometry: new THREE.TorusGeometry(0.052, 0.016, 8, 14),
            disposeSource: true,
            position: [sideSign * 0.26, 0.74, 0.08],
            rotation: [Math.PI / 2, 0, 0],
            color: goldColor,
            ...GOLD,
          })
        ),
        // Glowing eyes + jewel + feather plume
        {
          geometry: new THREE.SphereGeometry(0.015, 8, 8),
          disposeSource: true,
          position: [-0.038, 1.01, 0.105],
          color: '#fef08a',
          emissive: '#fbbf24',
          emissiveIntensity: 2.0,
        },
        {
          geometry: new THREE.SphereGeometry(0.015, 8, 8),
          disposeSource: true,
          position: [0.038, 1.01, 0.105],
          color: '#fef08a',
          emissive: '#fbbf24',
          emissiveIntensity: 2.0,
        },
        {
          geometry: new THREE.OctahedronGeometry(0.038, 0),
          disposeSource: true,
          position: [0, 1.11, 0.15],
          color: goldColor,
          emissive: '#fbbf24',
          emissiveIntensity: 2.0,
        },
        {
          geometry: new THREE.ConeGeometry(0.025, 0.15, 6),
          disposeSource: true,
          position: [0, 1.21, 0.13],
          rotation: [-0.35, 0, 0],
          color: '#e0f2fe',
          emissive: '#38bdf8',
          emissiveIntensity: 0.9,
        },
      ];

      return {
        floats: true,
        staticParts,
        rune: {
          pivot: [0, 0, 0],
          parts: [
            {
              geometry: windRibbon,
              color: '#e0f2fe',
              emissive: '#38bdf8',
              emissiveIntensity: 1.4,
              transparent: true,
              opacity: 0.78,
            },
          ],
        },
      };
    }

    // ==================== 8. WIZARD ====================
    case 'wizard':
    default: {
      const robeGeo = getLatheGeo('wizard_robe', [
        [0.29, 0],
        [0.25, 0.14],
        [0.19, 0.36],
        [0.15, 0.56],
        [0.18, 0.72],
        [0.12, 0.8],
      ]);
      const hatTipGeo = getTaperedTubeGeo(
        'wizard_hat_tip',
        [
          [0, 0, 0],
          [0, 0.18, -0.02],
          [0.03, 0.34, -0.08],
          [0.08, 0.42, -0.14],
        ],
        0.115,
        0.012,
        16,
        12
      );
      const staffGeo = getTubeGeo(
        'wizard_staff',
        [
          [0, -0.52, 0],
          [0.02, -0.1, 0.02],
          [-0.02, 0.28, -0.01],
          [0.01, 0.58, 0.02],
        ],
        0.022,
        18,
        8
      );

      const staticParts: PartSpec[] = [
        // Robe, mantle, sleeves, hat brim & tip, beard -> 1 CLOTH bucket!
        { geometry: robeGeo, position: [0, 0.02, 0], color: '#1e3a8a', ...CLOTH, castShadow: true },
        {
          geometry: new THREE.CylinderGeometry(0.13, 0.24, 0.16, 14),
          disposeSource: true,
          position: [0, 0.74, 0],
          color: '#f5f0e6',
          ...CLOTH,
          castShadow: true,
        },
        {
          geometry: new THREE.ConeGeometry(0.075, 0.28, 10),
          disposeSource: true,
          position: [-0.19, 0.66, 0.1],
          rotation: [0.85, 0, 0.35],
          color: '#1e3a8a',
          ...CLOTH,
          castShadow: true,
        },
        {
          geometry: new THREE.ConeGeometry(0.075, 0.28, 10),
          disposeSource: true,
          position: [0.19, 0.66, 0.08],
          rotation: [0.55, 0, -0.35],
          color: '#1e3a8a',
          ...CLOTH,
          castShadow: true,
        },
        {
          geometry: new THREE.ConeGeometry(0.075, 0.25, 10),
          disposeSource: true,
          position: [0, 0.8, 0.095],
          rotation: [0.18, 0, 0],
          color: '#f8fafc',
          ...CLOTH,
          castShadow: true,
        },
        {
          geometry: new THREE.CylinderGeometry(0.24, 0.25, 0.024, 20),
          disposeSource: true,
          position: [0, 0.985, 0.01],
          rotation: [-0.08, 0, 0],
          color: '#1e3a8a',
          ...CLOTH,
          castShadow: true,
        },
        {
          geometry: hatTipGeo,
          position: [0, 1.0, 0.01],
          color: '#1e3a8a',
          ...CLOTH,
          castShadow: true,
        },
        // Head
        {
          geometry: new THREE.SphereGeometry(0.105, 14, 12),
          disposeSource: true,
          position: [0, 0.91, 0.01],
          color: '#f2cfb0',
          ...SKIN,
          castShadow: true,
        },
        // Gold stole & hat band
        {
          geometry: new THREE.BoxGeometry(0.08, 0.68, 0.02),
          disposeSource: true,
          position: [0, 0.42, 0.165],
          rotation: [-0.14, 0, 0],
          color: goldColor,
          ...GOLD,
        },
        {
          geometry: new THREE.TorusGeometry(0.118, 0.016, 8, 18),
          disposeSource: true,
          position: [0, 1.01, 0.01],
          rotation: [Math.PI / 2 - 0.08, 0, 0],
          color: goldColor,
          ...GOLD,
        },
      ];

      return {
        floats: false,
        staticParts,
        cape: {
          pivot: [0, 0.48, -0.16],
          parts: [
            {
              geometry: getCapeGeo(0.68, 0.3),
              color: '#172554',
              ...CLOTH,
              side: THREE.DoubleSide,
            },
          ],
        },
        weapon: {
          pivot: [0.25, 0.56, 0.1],
          parts: [
            { geometry: staffGeo, color: '#6b4226', ...CLOTH, castShadow: true },
            {
              geometry: new THREE.TorusGeometry(0.09, 0.014, 8, 16, Math.PI * 1.4),
              disposeSource: true,
              position: [0.01, 0.61, 0.02],
              rotation: [0, 0, Math.PI / 4],
              color: goldColor,
              ...GOLD,
            },
            {
              geometry: new THREE.OctahedronGeometry(0.082, 1),
              disposeSource: true,
              position: [0.01, 0.65, 0.02],
              color: '#e0f2fe',
              emissive: emissiveAccent,
              emissiveIntensity: 2.5,
              toneMapped: false,
            },
          ],
        },
        rune: {
          pivot: [0, 0.68, 0],
          parts: [
            {
              geometry: new THREE.TorusGeometry(0.39, 0.016, 8, 30),
              disposeSource: true,
              rotation: [Math.PI / 2.25, 0, 0],
              color: goldColor,
              emissive: emissiveAccent,
              emissiveIntensity: 1.45,
              metalness: 0.85,
              roughness: 0.2,
            },
          ],
        },
      };
    }
  }
}
