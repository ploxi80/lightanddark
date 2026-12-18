import * as THREE from 'three';
import { UnitTypeId } from '../../../game/types';
import type { PartSpec, UnitBlueprint } from '../pieceGeometryCache';
import {
  getCapeGeo,
  getDragonWingGeo,
  getLatheGeo,
  getLightningBoltGeo,
  getSculptedRockGeo,
  getTaperedTubeGeo,
  getTubeGeo,
} from './geometryUtils';

const MATTE = { metalness: 0.05, roughness: 0.72 };
const DARK_METAL = { metalness: 0.82, roughness: 0.26, bumpKind: 'armor' as const, bumpScale: 0.012 };
const SCALES = { metalness: 0.28, roughness: 0.44, bumpKind: 'scale' as const, bumpScale: 0.028 };
const CRAG = { metalness: 0.04, roughness: 0.9, bumpKind: 'rock' as const, bumpScale: 0.032 };
const OBSIDIAN = { metalness: 0.35, roughness: 0.42 };

export function buildDarkUnitSpec(unitId: UnitTypeId, mimicShimmer: boolean): UnitBlueprint {
  const crimsonAccent = mimicShimmer ? '#e879f9' : '#e11d48';

  switch (unitId) {
    // ==================== 9. GOBLIN ====================
    case 'goblin': {
      const earLeft = getTaperedTubeGeo(
        'goblin_ear_l',
        [
          [0, 0, 0],
          [-0.08, 0.02, -0.02],
          [-0.17, 0.05, -0.05],
        ],
        0.028,
        0.005,
        10,
        6
      );
      const earRight = getTaperedTubeGeo(
        'goblin_ear_r',
        [
          [0, 0, 0],
          [0.08, 0.02, -0.02],
          [0.17, 0.05, -0.05],
        ],
        0.028,
        0.005,
        10,
        6
      );

      const buildGoblinLegParts = (): PartSpec[] => [
        {
          geometry: new THREE.CapsuleGeometry(0.032, 0.14, 6, 8),
          disposeSource: true,
          position: [0, -0.24, 0.02],
          rotation: [-0.25, 0, 0],
          color: '#6d9652',
          ...MATTE,
          castShadow: true,
        },
        {
          geometry: new THREE.CapsuleGeometry(0.04, 0.14, 6, 8),
          disposeSource: true,
          position: [0, -0.09, -0.01],
          rotation: [0.35, 0, 0],
          color: '#78a35b',
          ...MATTE,
          castShadow: true,
        },
      ];

      const staticParts: PartSpec[] = [
        // Loincloth, torso, head, nose, ears, left arm -> 1 MATTE bucket!
        {
          geometry: new THREE.ConeGeometry(0.145, 0.2, 9),
          disposeSource: true,
          position: [0, 0.34, 0],
          color: '#8f2d2d',
          ...MATTE,
          castShadow: true,
        },
        {
          geometry: new THREE.SphereGeometry(0.135, 12, 10),
          disposeSource: true,
          position: [0, 0.49, 0.04],
          rotation: [0.3, 0, 0],
          scale: [1.05, 1.1, 0.92],
          color: '#7ca85f',
          ...MATTE,
          castShadow: true,
        },
        {
          geometry: new THREE.SphereGeometry(0.11, 14, 12),
          disposeSource: true,
          position: [0, 0.72, 0.1],
          scale: [1.0, 0.92, 1.08],
          color: '#85b366',
          ...MATTE,
          castShadow: true,
        },
        {
          geometry: new THREE.ConeGeometry(0.028, 0.09, 6),
          disposeSource: true,
          position: [0, 0.71, 0.22],
          rotation: [1.35, 0, 0],
          color: '#749e57',
          ...MATTE,
        },
        { geometry: earLeft, position: [-0.08, 0.74, 0.09], color: '#7ca85f', ...MATTE, castShadow: true },
        { geometry: earRight, position: [0.08, 0.74, 0.09], color: '#7ca85f', ...MATTE, castShadow: true },
        {
          geometry: new THREE.CapsuleGeometry(0.032, 0.2, 6, 8),
          disposeSource: true,
          position: [-0.17, 0.44, 0.12],
          rotation: [0.7, 0, 0.25],
          color: '#7ca85f',
          ...MATTE,
          castShadow: true,
        },
        // Iron shoulder guard + spike
        {
          geometry: new THREE.SphereGeometry(0.072, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.6),
          disposeSource: true,
          position: [-0.14, 0.57, 0.03],
          rotation: [0, 0, 0.5],
          color: '#475569',
          ...DARK_METAL,
          castShadow: true,
        },
        {
          geometry: new THREE.ConeGeometry(0.018, 0.08, 5),
          disposeSource: true,
          position: [-0.19, 0.62, 0.03],
          rotation: [0, 0, 0.8],
          color: '#94a3b8',
          ...DARK_METAL,
        },
        // Glowing yellow eyes
        {
          geometry: new THREE.SphereGeometry(0.018, 8, 8),
          disposeSource: true,
          position: [-0.042, 0.745, 0.195],
          color: '#fef08a',
          emissive: '#eab308',
          emissiveIntensity: 2.4,
        },
        {
          geometry: new THREE.SphereGeometry(0.018, 8, 8),
          disposeSource: true,
          position: [0.042, 0.745, 0.195],
          color: '#fef08a',
          emissive: '#eab308',
          emissiveIntensity: 2.4,
        },
      ];

      return {
        floats: false,
        staticParts,
        leftLeg: {
          pivot: [-0.085, 0.34, 0],
          parts: buildGoblinLegParts(),
        },
        rightLeg: {
          pivot: [0.085, 0.34, 0],
          parts: buildGoblinLegParts(),
        },
        weapon: {
          pivot: [0.2, 0.5, 0.12],
          rotation: [0.55, 0, -0.22],
          parts: [
            {
              geometry: new THREE.CapsuleGeometry(0.034, 0.18, 6, 8),
              disposeSource: true,
              position: [-0.03, -0.06, -0.02],
              rotation: [0.4, 0, 0],
              color: '#7ca85f',
              ...MATTE,
              castShadow: true,
            },
            {
              geometry: new THREE.CylinderGeometry(0.072, 0.026, 0.48, 10),
              disposeSource: true,
              position: [0, 0.19, 0.04],
              color: '#57351e',
              ...CRAG,
              castShadow: true,
            },
            {
              geometry: new THREE.TorusGeometry(0.064, 0.014, 6, 14),
              disposeSource: true,
              position: [0, 0.34, 0.04],
              rotation: [Math.PI / 2, 0, 0],
              color: '#64748b',
              ...DARK_METAL,
            },
            ...[0, Math.PI / 2, Math.PI, -Math.PI / 2].map(
              (ang): PartSpec => ({
                geometry: new THREE.ConeGeometry(0.018, 0.075, 5),
                disposeSource: true,
                position: [Math.cos(ang) * 0.078, 0.35, 0.04 + Math.sin(ang) * 0.078],
                rotation: [0, -ang, -Math.PI / 2],
                color: '#cbd5e1',
                ...DARK_METAL,
              })
            ),
          ],
        },
      };
    }

    // ==================== 10. MANTICORE ====================
    case 'manticore': {
      const wingGeo = getDragonWingGeo();
      const tailGeo = getTaperedTubeGeo(
        'manticore_scorpion_tail',
        [
          [0, 0.42, -0.22],
          [0, 0.56, -0.36],
          [0, 0.84, -0.34],
          [0, 1.0, -0.14],
          [0, 0.96, 0.05],
        ],
        0.055,
        0.026,
        24,
        10
      );

      const buildManticoreLegParts = (): PartSpec[] => [
        {
          geometry: new THREE.CapsuleGeometry(0.042, 0.24, 6, 8),
          disposeSource: true,
          position: [0, -0.14, 0],
          color: '#a33d1c',
          ...MATTE,
          castShadow: true,
        },
        {
          geometry: new THREE.SphereGeometry(0.046, 8, 8),
          disposeSource: true,
          position: [0, -0.27, 0.03],
          color: '#752912',
          ...MATTE,
        },
      ];

      const staticParts: PartSpec[] = [
        // Muscular feline body + mane + face + horns -> 1 MATTE bucket!
        {
          geometry: new THREE.SphereGeometry(0.16, 14, 12),
          disposeSource: true,
          position: [0, 0.42, 0.14],
          scale: [1.05, 1.0, 1.1],
          color: '#c45127',
          ...MATTE,
          castShadow: true,
        },
        {
          geometry: new THREE.CapsuleGeometry(0.135, 0.28, 8, 12),
          disposeSource: true,
          position: [0, 0.4, -0.04],
          rotation: [Math.PI / 2, 0, 0],
          color: '#b54620',
          ...MATTE,
          castShadow: true,
        },
        {
          geometry: new THREE.SphereGeometry(0.145, 14, 12),
          disposeSource: true,
          position: [0, 0.41, -0.19],
          scale: [0.92, 0.96, 1.05],
          color: '#a33d1c',
          ...MATTE,
          castShadow: true,
        },
        {
          geometry: new THREE.DodecahedronGeometry(0.175, 1),
          disposeSource: true,
          position: [0, 0.56, 0.25],
          scale: [1.15, 1.15, 0.9],
          color: '#7a2414',
          ...MATTE,
          castShadow: true,
        },
        {
          geometry: new THREE.SphereGeometry(0.1, 12, 10),
          disposeSource: true,
          position: [0, 0.57, 0.35],
          color: '#d4582a',
          ...MATTE,
          castShadow: true,
        },
        {
          geometry: new THREE.ConeGeometry(0.025, 0.14, 6),
          disposeSource: true,
          position: [-0.08, 0.69, 0.28],
          rotation: [-0.5, 0, 0.35],
          color: '#d6d3d1',
          ...MATTE,
        },
        {
          geometry: new THREE.ConeGeometry(0.025, 0.14, 6),
          disposeSource: true,
          position: [0.08, 0.69, 0.28],
          rotation: [-0.5, 0, -0.35],
          color: '#d6d3d1',
          ...MATTE,
        },
        // Glowing Amber Eyes
        {
          geometry: new THREE.SphereGeometry(0.018, 8, 8),
          disposeSource: true,
          position: [-0.042, 0.595, 0.43],
          color: '#fef08a',
          emissive: '#f97316',
          emissiveIntensity: 2.4,
        },
        {
          geometry: new THREE.SphereGeometry(0.018, 8, 8),
          disposeSource: true,
          position: [0.042, 0.595, 0.43],
          color: '#fef08a',
          emissive: '#f97316',
          emissiveIntensity: 2.4,
        },
      ];

      return {
        floats: false,
        staticParts,
        leftLeg: {
          pivot: [-0.1, 0.3, 0.18],
          parts: buildManticoreLegParts(),
        },
        rightLeg: {
          pivot: [0.1, 0.3, 0.18],
          parts: buildManticoreLegParts(),
        },
        backLeftLeg: {
          pivot: [-0.1, 0.3, -0.18],
          parts: buildManticoreLegParts(),
        },
        backRightLeg: {
          pivot: [0.1, 0.3, -0.18],
          parts: buildManticoreLegParts(),
        },
        leftWing: {
          pivot: [-0.1, 0.52, 0.02],
          parts: [
            {
              geometry: wingGeo,
              rotation: [0.12, Math.PI, 0.25],
              scale: 0.62,
              color: '#94243d',
              roughness: 0.6,
              side: THREE.DoubleSide,
              castShadow: true,
            },
          ],
        },
        rightWing: {
          pivot: [0.1, 0.52, 0.02],
          parts: [
            {
              geometry: wingGeo,
              rotation: [0.12, 0, 0.25],
              scale: 0.62,
              color: '#94243d',
              roughness: 0.6,
              side: THREE.DoubleSide,
              castShadow: true,
            },
          ],
        },
        weapon: {
          pivot: [0, 0, 0],
          parts: [
            { geometry: tailGeo, color: '#963518', ...SCALES, castShadow: true },
            ...[-0.4, -0.2, 0, 0.2, 0.4].map(
              (ang): PartSpec => ({
                geometry: new THREE.ConeGeometry(0.018, 0.2, 6),
                disposeSource: true,
                position: [ang * 0.12, 0.98, 0.14],
                rotation: [1.25, 0, -ang],
                color: '#fb923c',
                emissive: '#ea580c',
                emissiveIntensity: 1.5,
                toneMapped: false,
              })
            ),
          ],
        },
      };
    }

    // ==================== 11. BANSHEE ====================
    case 'banshee': {
      const shroudGeo = getLatheGeo('banshee_shroud', [
        [0.24, 0],
        [0.18, 0.16],
        [0.22, 0.34],
        [0.14, 0.54],
        [0.15, 0.72],
        [0.09, 0.82],
      ]);
      const ribbonGeo = getTaperedTubeGeo(
        'banshee_ribbon',
        [
          [0.12, 0.78, -0.05],
          [0.22, 0.56, -0.14],
          [0.16, 0.28, -0.22],
          [0.25, 0.05, -0.32],
        ],
        0.032,
        0.008,
        18,
        6
      );

      const staticParts: PartSpec[] = [
        {
          geometry: shroudGeo,
          position: [0, 0.02, 0],
          color: '#9f1239',
          emissive: '#e11d48',
          emissiveIntensity: 0.95,
          transparent: true,
          opacity: 0.82,
          roughness: 0.35,
          castShadow: true,
        },
        {
          geometry: new THREE.ConeGeometry(0.125, 0.34, 10),
          disposeSource: true,
          position: [0, 0.95, -0.01],
          rotation: [-0.5, 0, 0],
          color: '#be1847',
          emissive: '#e11d48',
          emissiveIntensity: 0.95,
          transparent: true,
          opacity: 0.82,
          roughness: 0.35,
        },
        {
          geometry: ribbonGeo,
          color: '#fda4af',
          emissive: '#e11d48',
          emissiveIntensity: 1.1,
          transparent: true,
          opacity: 0.68,
        },
        {
          geometry: ribbonGeo,
          scale: [-1, 1, 1],
          color: '#fda4af',
          emissive: '#e11d48',
          emissiveIntensity: 1.1,
          transparent: true,
          opacity: 0.68,
        },
        // Pale Wail Mask + Spectral Claws
        {
          geometry: new THREE.SphereGeometry(0.105, 14, 12),
          disposeSource: true,
          position: [0, 0.91, 0.04],
          scale: [0.9, 1.15, 0.95],
          color: '#fff1f2',
          emissive: '#fb7185',
          emissiveIntensity: 0.95,
          roughness: 0.3,
          castShadow: true,
        },
        ...[-1, 1].flatMap((s): PartSpec[] => [
          {
            geometry: new THREE.CapsuleGeometry(0.03, 0.24, 6, 8),
            disposeSource: true,
            position: [s * 0.17, 0.72, 0.12],
            rotation: [1.05, 0, s * -0.38],
            color: '#ffe4e6',
            emissive: '#fb7185',
            emissiveIntensity: 0.95,
            roughness: 0.3,
          },
          ...[-0.02, 0, 0.02].map(
            (cx): PartSpec => ({
              geometry: new THREE.ConeGeometry(0.009, 0.09, 5),
              disposeSource: true,
              position: [s * 0.23 + cx, 0.8, 0.26],
              rotation: [1.05, 0, s * -0.38],
              color: '#ffffff',
              emissive: '#f43f5e',
              emissiveIntensity: 1.8,
            })
          ),
        ]),
        // Glowing crimson eyes & hollow mouth
        {
          geometry: new THREE.SphereGeometry(0.02, 8, 8),
          disposeSource: true,
          position: [-0.036, 0.93, 0.132],
          color: '#ff0044',
          emissive: '#ff1155',
          emissiveIntensity: 3.0,
          toneMapped: false,
        },
        {
          geometry: new THREE.SphereGeometry(0.02, 8, 8),
          disposeSource: true,
          position: [0.036, 0.93, 0.132],
          color: '#ff0044',
          emissive: '#ff1155',
          emissiveIntensity: 3.0,
          toneMapped: false,
        },
        {
          geometry: new THREE.SphereGeometry(0.026, 8, 8),
          disposeSource: true,
          position: [0, 0.87, 0.132],
          scale: [0.7, 1.35, 0.6],
          color: '#1f020a',
          emissive: '#f43f5e',
          emissiveIntensity: 0.5,
        },
      ];

      return {
        floats: true,
        staticParts,
        rune: {
          pivot: [0, 0.58, 0],
          parts: [
            {
              geometry: new THREE.TorusGeometry(0.35, 0.018, 8, 28),
              disposeSource: true,
              rotation: [Math.PI / 2, 0, 0],
              color: '#fda4af',
              emissive: '#f43f5e',
              emissiveIntensity: 1.9,
              toneMapped: false,
            },
          ],
        },
        rune2: {
          pivot: [0, 0.58, 0],
          parts: [
            {
              geometry: new THREE.TorusGeometry(0.26, 0.012, 8, 24),
              disposeSource: true,
              rotation: [Math.PI / 2.6, 0.3, 0],
              color: '#ffe4e6',
              emissive: '#fb7185',
              emissiveIntensity: 1.5,
            },
          ],
        },
      };
    }

    // ==================== 12. TROLL ====================
    case 'troll': {
      const torsoRock = getSculptedRockGeo(41, 0.31, 2);
      const limbRock = getSculptedRockGeo(47, 0.13, 1);
      const darkBoulder = getSculptedRockGeo(53, 0.22, 2);
      const tuskL = getTaperedTubeGeo(
        'troll_tusk_l',
        [
          [-0.05, -0.04, 0.09],
          [-0.07, 0.01, 0.14],
          [-0.06, 0.07, 0.14],
        ],
        0.022,
        0.005,
        10,
        6
      );
      const tuskR = getTaperedTubeGeo(
        'troll_tusk_r',
        [
          [0.05, -0.04, 0.09],
          [0.07, 0.01, 0.14],
          [0.06, 0.07, 0.14],
        ],
        0.022,
        0.005,
        10,
        6
      );

      const buildTrollLegParts = (): PartSpec[] => [
        {
          geometry: limbRock,
          position: [0, -0.18, 0],
          scale: [1.0, 1.55, 1.0],
          color: '#5f7a58',
          ...CRAG,
          castShadow: true,
        },
      ];

      const staticParts: PartSpec[] = [
        // Hunched torso, head, left arm -> 1 CRAG bucket!
        {
          geometry: torsoRock,
          position: [0, 0.64, 0.04],
          scale: [1.2, 1.05, 0.98],
          color: '#729166',
          ...CRAG,
          castShadow: true,
        },
        {
          geometry: new THREE.DodecahedronGeometry(0.14, 1),
          disposeSource: true,
          position: [0, 0.92, 0.17],
          scale: [1.05, 0.92, 1.05],
          color: '#65825a',
          ...CRAG,
          castShadow: true,
        },
        {
          geometry: limbRock,
          position: [-0.36, 0.56, 0.08],
          rotation: [0.45, 0, 0.22],
          scale: [0.88, 1.65, 0.88],
          color: '#65825a',
          ...CRAG,
          castShadow: true,
        },
        // Belt, skull clasp & ivory tusks -> 1 MATTE bucket!
        {
          geometry: new THREE.TorusGeometry(0.24, 0.036, 8, 18),
          disposeSource: true,
          position: [0, 0.39, 0],
          rotation: [Math.PI / 2, 0, 0],
          color: '#451a03',
          ...MATTE,
        },
        {
          geometry: new THREE.SphereGeometry(0.055, 10, 8),
          disposeSource: true,
          position: [0, 0.39, 0.26],
          color: '#e7e5e4',
          ...MATTE,
        },
        { geometry: tuskL, position: [0, 0.92, 0.17], color: '#f5f5f4', ...MATTE },
        { geometry: tuskR, position: [0, 0.92, 0.17], color: '#f5f5f4', ...MATTE },
        // Crimson glowing eyes
        {
          geometry: new THREE.SphereGeometry(0.022, 8, 8),
          disposeSource: true,
          position: [-0.048, 0.95, 0.29],
          color: '#ff2222',
          emissive: '#ef4444',
          emissiveIntensity: 2.8,
          toneMapped: false,
        },
        {
          geometry: new THREE.SphereGeometry(0.022, 8, 8),
          disposeSource: true,
          position: [0.048, 0.95, 0.29],
          color: '#ff2222',
          emissive: '#ef4444',
          emissiveIntensity: 2.8,
          toneMapped: false,
        },
      ];

      return {
        floats: false,
        staticParts,
        leftLeg: {
          pivot: [-0.15, 0.38, 0],
          parts: buildTrollLegParts(),
        },
        rightLeg: {
          pivot: [0.15, 0.38, 0],
          parts: buildTrollLegParts(),
        },
        weapon: {
          pivot: [0.33, 0.84, 0.08],
          parts: [
            {
              geometry: limbRock,
              position: [0.03, 0.04, 0],
              rotation: [-0.5, 0, -0.25],
              scale: [0.88, 1.5, 0.88],
              color: '#65825a',
              ...CRAG,
              castShadow: true,
            },
            {
              geometry: darkBoulder,
              position: [-0.08, 0.34, 0.12],
              color: '#3b3634',
              ...CRAG,
              castShadow: true,
            },
          ],
        },
      };
    }

    // ==================== 13. BASILISK ====================
    case 'basilisk': {
      const bodyGeo = getTaperedTubeGeo(
        'basilisk_serpent_body',
        [
          [0, 0.44, 0.28],
          [0.05, 0.34, 0.08],
          [-0.06, 0.25, -0.14],
          [0.08, 0.2, -0.34],
          [-0.06, 0.16, -0.52],
        ],
        0.145,
        0.028,
        28,
        12
      );

      const buildBasiliskLegParts = (sideSign: -1 | 1): PartSpec[] => [
        {
          geometry: new THREE.CapsuleGeometry(0.042, 0.2, 6, 8),
          disposeSource: true,
          position: [sideSign * 0.04, -0.07, 0],
          rotation: [0.25, 0, sideSign * -0.45],
          color: '#38a862',
          ...SCALES,
          castShadow: true,
        },
      ];

      const staticParts: PartSpec[] = [
        // Serpentine scaled body & tapered snout -> 1 SCALES bucket!
        { geometry: bodyGeo, color: '#2e9454', ...SCALES, castShadow: true },
        {
          geometry: new THREE.CylinderGeometry(0.068, 0.105, 0.24, 10),
          disposeSource: true,
          position: [0, 0.51, 0.4],
          rotation: [Math.PI / 2, 0, 0],
          color: '#2e9454',
          ...SCALES,
          castShadow: true,
        },
        // Dorsal spines + neck frill
        ...[
          [0.02, 0.52, 0.14, 0.18],
          [-0.02, 0.44, -0.02, 0.17],
          [-0.03, 0.36, -0.18, 0.15],
          [0.04, 0.3, -0.32, 0.12],
        ].map(
          ([sx, sy, sz, h]): PartSpec => ({
            geometry: new THREE.ConeGeometry(0.035, h, 5),
            disposeSource: true,
            position: [sx, sy, sz],
            rotation: [-0.35, 0, 0],
            color: '#4ade80',
            emissive: '#16a34a',
            emissiveIntensity: 0.65,
          })
        ),
        {
          geometry: new THREE.ConeGeometry(0.16, 0.08, 7),
          disposeSource: true,
          position: [0, 0.51, 0.26],
          rotation: [0.25, 0, 0],
          color: '#22c55e',
          emissive: '#16a34a',
          emissiveIntensity: 0.65,
        },
        // Head horns
        {
          geometry: new THREE.ConeGeometry(0.024, 0.16, 6),
          disposeSource: true,
          position: [-0.065, 0.6, 0.3],
          rotation: [-0.75, 0, 0.3],
          color: '#d6d3d1',
          ...MATTE,
        },
        {
          geometry: new THREE.ConeGeometry(0.024, 0.16, 6),
          disposeSource: true,
          position: [0.065, 0.6, 0.3],
          rotation: [-0.75, 0, -0.3],
          color: '#d6d3d1',
          ...MATTE,
        },
        // Blazing emerald petrifying eyes
        {
          geometry: new THREE.SphereGeometry(0.032, 10, 10),
          disposeSource: true,
          position: [-0.062, 0.545, 0.46],
          color: '#dcfce7',
          emissive: '#22c55e',
          emissiveIntensity: 3.2,
          toneMapped: false,
        },
        {
          geometry: new THREE.SphereGeometry(0.032, 10, 10),
          disposeSource: true,
          position: [0.062, 0.545, 0.46],
          color: '#dcfce7',
          emissive: '#22c55e',
          emissiveIntensity: 3.2,
          toneMapped: false,
        },
      ];

      return {
        floats: false,
        staticParts,
        leftLeg: {
          pivot: [-0.13, 0.25, 0.14],
          parts: buildBasiliskLegParts(-1),
        },
        rightLeg: {
          pivot: [0.13, 0.25, 0.14],
          parts: buildBasiliskLegParts(1),
        },
        backLeftLeg: {
          pivot: [-0.13, 0.22, -0.16],
          parts: buildBasiliskLegParts(-1),
        },
        backRightLeg: {
          pivot: [0.13, 0.22, -0.16],
          parts: buildBasiliskLegParts(1),
        },
      };
    }

    // ==================== 14. SHAPESHIFTER ====================
    case 'shapeshifter': {
      const astralTorso = getLatheGeo('shifter_astral_body', [
        [0.02, 0],
        [0.11, 0.22],
        [0.09, 0.44],
        [0.16, 0.66],
        [0.11, 0.8],
        [0.04, 0.86],
      ]);

      const staticParts: PartSpec[] = [
        {
          geometry: astralTorso,
          position: [0, 0.06, 0],
          color: '#701a75',
          emissive: '#c026d3',
          emissiveIntensity: 1.15,
          roughness: 0.18,
          metalness: 0.78,
          castShadow: true,
        },
        {
          geometry: new THREE.OctahedronGeometry(0.115, 2),
          disposeSource: true,
          position: [0, 0.98, 0.02],
          scale: [0.88, 1.18, 0.95],
          color: '#f5d0fe',
          metalness: 0.95,
          roughness: 0.08,
          castShadow: true,
        },
        {
          geometry: new THREE.SphereGeometry(0.018, 8, 8),
          disposeSource: true,
          position: [-0.036, 0.995, 0.115],
          color: '#ffffff',
          emissive: '#e879f9',
          emissiveIntensity: 3.0,
          toneMapped: false,
        },
        {
          geometry: new THREE.SphereGeometry(0.018, 8, 8),
          disposeSource: true,
          position: [0.036, 0.995, 0.115],
          color: '#ffffff',
          emissive: '#e879f9',
          emissiveIntensity: 3.0,
          toneMapped: false,
        },
      ];

      return {
        floats: true,
        staticParts,
        rune: {
          pivot: [0, 0.66, 0],
          parts: [
            ...[0, 1, 2, 3].map((i): PartSpec => {
              const a = (i * Math.PI) / 2;
              return {
                geometry: new THREE.OctahedronGeometry(0.075, 0),
                disposeSource: true,
                position: [Math.cos(a) * 0.28, Math.sin(i) * 0.08, Math.sin(a) * 0.28],
                rotation: [0.4, a, 0.3],
                color: '#f0abfc',
                emissive: '#d946ef',
                emissiveIntensity: 1.6,
                metalness: 0.85,
                roughness: 0.15,
              };
            }),
            {
              geometry: new THREE.TorusGeometry(0.37, 0.018, 8, 28),
              disposeSource: true,
              color: '#f5d0fe',
              emissive: '#e879f9',
              emissiveIntensity: 2.0,
              toneMapped: false,
            },
          ],
        },
        rune2: {
          pivot: [0, 0.66, 0],
          parts: [
            {
              geometry: new THREE.TorusGeometry(0.29, 0.014, 8, 24),
              disposeSource: true,
              rotation: [Math.PI / 2, 0.5, 0],
              color: '#c084fc',
              emissive: '#9333ea',
              emissiveIntensity: 1.4,
            },
          ],
        },
      };
    }

    // ==================== 15. DRAGON ====================
    case 'dragon': {
      const neckGeo = getTaperedTubeGeo(
        'dragon_neck',
        [
          [0, 0.52, 0.14],
          [0, 0.72, 0.28],
          [0, 0.92, 0.26],
          [0, 1.02, 0.36],
        ],
        0.135,
        0.082,
        20,
        12
      );
      const tailGeo = getTaperedTubeGeo(
        'dragon_tail',
        [
          [0, 0.36, -0.22],
          [0.06, 0.24, -0.44],
          [-0.08, 0.2, -0.64],
          [0.04, 0.3, -0.78],
        ],
        0.11,
        0.018,
        24,
        10
      );
      const hornL = getTaperedTubeGeo(
        'dragon_horn_l',
        [
          [-0.06, 0.08, -0.02],
          [-0.12, 0.17, -0.14],
          [-0.16, 0.22, -0.26],
        ],
        0.032,
        0.006,
        12,
        8
      );
      const hornR = getTaperedTubeGeo(
        'dragon_horn_r',
        [
          [0.06, 0.08, -0.02],
          [0.12, 0.17, -0.14],
          [0.16, 0.22, -0.26],
        ],
        0.032,
        0.006,
        12,
        8
      );
      const wingGeo = getDragonWingGeo();

      const staticParts: PartSpec[] = [
        // Scaled chest, limbs, neck, tail, skull, snout -> 1 SCALES bucket!
        {
          geometry: new THREE.SphereGeometry(0.22, 16, 14),
          disposeSource: true,
          position: [0, 0.48, 0.02],
          rotation: [0.42, 0, 0],
          scale: [1.05, 1.25, 0.95],
          color: '#a82442',
          ...SCALES,
          castShadow: true,
        },
        ...[-0.17, 0.17].map(
          (x, i): PartSpec => ({
            geometry: new THREE.CapsuleGeometry(0.058, 0.24, 6, 8),
            disposeSource: true,
            position: [x, 0.24, -0.04],
            rotation: [0.25, 0, i === 0 ? 0.2 : -0.2],
            color: '#8f1d38',
            ...SCALES,
            castShadow: true,
          })
        ),
        { geometry: neckGeo, color: '#b82948', ...SCALES, castShadow: true },
        { geometry: tailGeo, color: '#8f1d38', ...SCALES, castShadow: true },
        {
          geometry: new THREE.SphereGeometry(0.11, 14, 12),
          disposeSource: true,
          position: [0, 1.02, 0.4],
          scale: [0.92, 0.86, 1.2],
          color: '#8f1d38',
          ...SCALES,
          castShadow: true,
        },
        {
          geometry: new THREE.CylinderGeometry(0.055, 0.088, 0.22, 10),
          disposeSource: true,
          position: [0, 1.03, 0.54],
          rotation: [Math.PI / 2, 0, 0],
          color: '#a82442',
          ...SCALES,
          castShadow: true,
        },
        // Armored belly plates + dark obsidian horns
        {
          geometry: new THREE.SphereGeometry(0.17, 12, 10),
          disposeSource: true,
          position: [0, 0.44, 0.15],
          rotation: [0.42, 0, 0],
          scale: [0.72, 1.0, 0.55],
          color: '#a16207',
          ...OBSIDIAN,
        },
        { geometry: hornL, position: [0, 1.02, 0.4], color: '#27272a', ...OBSIDIAN, castShadow: true },
        { geometry: hornR, position: [0, 1.02, 0.4], color: '#27272a', ...OBSIDIAN, castShadow: true },
        // Blazing molten fiery maw & fierce glowing eyes
        {
          geometry: new THREE.SphereGeometry(0.06, 10, 10),
          disposeSource: true,
          position: [0, 0.99, 0.57],
          color: '#fef08a',
          emissive: '#ff4500',
          emissiveIntensity: 2.8,
          toneMapped: false,
        },
        {
          geometry: new THREE.SphereGeometry(0.02, 8, 8),
          disposeSource: true,
          position: [-0.068, 1.065, 0.48],
          color: '#fef08a',
          emissive: '#ff4500',
          emissiveIntensity: 2.8,
          toneMapped: false,
        },
        {
          geometry: new THREE.SphereGeometry(0.02, 8, 8),
          disposeSource: true,
          position: [0.068, 1.065, 0.48],
          color: '#fef08a',
          emissive: '#ff4500',
          emissiveIntensity: 2.8,
          toneMapped: false,
        },
      ];

      return {
        floats: true,
        staticParts,
        leftWing: {
          pivot: [-0.14, 0.64, 0],
          parts: [
            {
              geometry: wingGeo,
              rotation: [0.1, Math.PI, 0.22],
              scale: [1.15, 1.15, 1],
              color: '#c42b4c',
              emissive: '#b91c1c',
              emissiveIntensity: 0.38,
              roughness: 0.45,
              side: THREE.DoubleSide,
              castShadow: true,
            },
          ],
        },
        rightWing: {
          pivot: [0.14, 0.64, 0],
          parts: [
            {
              geometry: wingGeo,
              rotation: [0.1, 0, 0.22],
              scale: [1.15, 1.15, 1],
              color: '#c42b4c',
              emissive: '#b91c1c',
              emissiveIntensity: 0.38,
              roughness: 0.45,
              side: THREE.DoubleSide,
              castShadow: true,
            },
          ],
        },
      };
    }

    // ==================== 16. SORCERESS ====================
    case 'sorceress':
    default: {
      const gownGeo = getLatheGeo('sorceress_gown', [
        [0.3, 0],
        [0.24, 0.16],
        [0.14, 0.42],
        [0.105, 0.56],
        [0.155, 0.72],
        [0.105, 0.82],
      ]);
      const staffGeo = getTubeGeo(
        'sorceress_staff',
        [
          [0, -0.52, 0],
          [-0.025, -0.08, 0.02],
          [0.025, 0.3, -0.01],
          [0, 0.56, 0.01],
        ],
        0.02,
        18,
        8
      );
      const crownHornL = getTaperedTubeGeo(
        'sorceress_crown_l',
        [
          [-0.06, 0.06, 0.04],
          [-0.13, 0.16, 0.02],
          [-0.11, 0.28, -0.02],
        ],
        0.026,
        0.005,
        12,
        8
      );
      const crownHornR = getTaperedTubeGeo(
        'sorceress_crown_r',
        [
          [0.06, 0.06, 0.04],
          [0.13, 0.16, 0.02],
          [0.11, 0.28, -0.02],
        ],
        0.026,
        0.005,
        12,
        8
      );
      const sparkBolt = getLightningBoltGeo('staff_arc', 0.24);

      const staticParts: PartSpec[] = [
        // Obsidian gown, corset, gothic collar, casting arms -> 1 OBSIDIAN bucket!
        { geometry: gownGeo, position: [0, 0.02, 0], color: '#181224', ...OBSIDIAN, castShadow: true },
        {
          geometry: new THREE.TorusGeometry(0.115, 0.022, 8, 18),
          disposeSource: true,
          position: [0, 0.58, 0],
          rotation: [Math.PI / 2, 0, 0],
          color: '#d92652',
          ...OBSIDIAN,
        },
        {
          geometry: new THREE.ConeGeometry(0.19, 0.28, 5),
          disposeSource: true,
          position: [0, 0.88, -0.1],
          rotation: [-0.3, 0, 0],
          color: '#9e2a5b',
          ...OBSIDIAN,
          castShadow: true,
        },
        {
          geometry: new THREE.CapsuleGeometry(0.032, 0.22, 6, 8),
          disposeSource: true,
          position: [-0.18, 0.67, 0.1],
          rotation: [0.85, 0, 0.32],
          color: '#231934',
          ...OBSIDIAN,
          castShadow: true,
        },
        {
          geometry: new THREE.CapsuleGeometry(0.032, 0.22, 6, 8),
          disposeSource: true,
          position: [0.19, 0.67, 0.08],
          rotation: [0.55, 0, -0.32],
          color: '#231934',
          ...OBSIDIAN,
          castShadow: true,
        },
        // Pale face
        {
          geometry: new THREE.SphereGeometry(0.098, 14, 12),
          disposeSource: true,
          position: [0, 0.92, 0.01],
          color: '#e2cfdc',
          metalness: 0.0,
          roughness: 0.48,
          castShadow: true,
        },
        // Horned Obsidian Crown
        { geometry: crownHornL, position: [0, 0.92, 0.01], color: '#181224', ...DARK_METAL, castShadow: true },
        { geometry: crownHornR, position: [0, 0.92, 0.01], color: '#181224', ...DARK_METAL, castShadow: true },
        // Glowing Violet Eyes & Crimson Tiara Jewel
        {
          geometry: new THREE.SphereGeometry(0.014, 8, 8),
          disposeSource: true,
          position: [-0.035, 0.935, 0.098],
          color: '#f5d0fe',
          emissive: '#c084fc',
          emissiveIntensity: 2.5,
        },
        {
          geometry: new THREE.SphereGeometry(0.014, 8, 8),
          disposeSource: true,
          position: [0.035, 0.935, 0.098],
          color: '#f5d0fe',
          emissive: '#c084fc',
          emissiveIntensity: 2.5,
        },
        {
          geometry: new THREE.OctahedronGeometry(0.028, 0),
          disposeSource: true,
          position: [0, 1.005, 0.102],
          color: '#fda4af',
          emissive: crimsonAccent,
          emissiveIntensity: 2.2,
        },
      ];

      return {
        floats: false,
        staticParts,
        cape: {
          pivot: [0, 0.48, -0.15],
          parts: [
            {
              geometry: getCapeGeo(0.7, 0.32),
              color: '#8a1c4b',
              roughness: 0.55,
              side: THREE.DoubleSide,
            },
          ],
        },
        weapon: {
          pivot: [0.25, 0.56, 0.1],
          parts: [
            { geometry: staffGeo, color: '#1e162e', ...DARK_METAL, castShadow: true },
            {
              geometry: new THREE.OctahedronGeometry(0.085, 1),
              disposeSource: true,
              position: [0, 0.64, 0.01],
              color: '#f5d0fe',
              emissive: '#a855f7',
              emissiveIntensity: 2.6,
              toneMapped: false,
            },
            {
              geometry: sparkBolt,
              position: [0, 0.65, 0.02],
              rotation: [Math.PI / 2, 0.4, 0],
              color: '#ffffff',
              emissive: '#a855f7',
              emissiveIntensity: 2.6,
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
              color: '#c084fc',
              emissive: crimsonAccent,
              emissiveIntensity: 1.55,
              metalness: 0.82,
              roughness: 0.2,
            },
          ],
        },
      };
    }
  }
}
