import * as THREE from 'three';

const geometryCache = new Map<string, THREE.BufferGeometry>();

function cached(key: string, builder: () => THREE.BufferGeometry): THREE.BufferGeometry {
  const existing = geometryCache.get(key);
  if (existing) return existing;
  const geo = builder();
  geometryCache.set(key, geo);
  return geo;
}

/**
 * Smooth contoured LatheGeometry from [radius, y] pairs.
 */
export function getLatheGeo(
  key: string,
  profile: Array<[number, number]>,
  segments = 20
): THREE.BufferGeometry {
  return cached(`lathe_${key}`, () => {
    const pts = profile.map(([r, y]) => new THREE.Vector2(Math.max(0.001, r), y));
    const geo = new THREE.LatheGeometry(pts, segments);
    geo.computeVertexNormals();
    return geo;
  });
}

/**
 * Smooth curved TubeGeometry along a 3D CatmullRomCurve3.
 */
export function getTubeGeo(
  key: string,
  points: Array<[number, number, number]>,
  radius: number,
  tubularSegments = 20,
  radialSegments = 10
): THREE.BufferGeometry {
  return cached(`tube_${key}`, () => {
    const curve = new THREE.CatmullRomCurve3(
      points.map(([x, y, z]) => new THREE.Vector3(x, y, z))
    );
    const geo = new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false);
    geo.computeVertexNormals();
    return geo;
  });
}

/**
 * Tapered organic curved tube (great for dragon necks, serpentine bodies, curved horns, tails, flames).
 */
export function getTaperedTubeGeo(
  key: string,
  points: Array<[number, number, number]>,
  radiusStart: number,
  radiusEnd: number,
  tubularSegments = 24,
  radialSegments = 10
): THREE.BufferGeometry {
  return cached(`taper_${key}`, () => {
    const curve = new THREE.CatmullRomCurve3(
      points.map(([x, y, z]) => new THREE.Vector3(x, y, z))
    );
    const frames = curve.computeFrenetFrames(tubularSegments, false);
    const positions: number[] = [];
    const indices: number[] = [];
    const uvs: number[] = [];
    const v = new THREE.Vector3();

    for (let i = 0; i <= tubularSegments; i++) {
      const t = i / tubularSegments;
      const p = curve.getPointAt(t);
      const N = frames.normals[i];
      const B = frames.binormals[i];
      const r = THREE.MathUtils.lerp(radiusStart, radiusEnd, t);

      for (let j = 0; j <= radialSegments; j++) {
        const theta = (j / radialSegments) * Math.PI * 2;
        const cos = Math.cos(theta);
        const sin = Math.sin(theta);
        v.copy(p)
          .addScaledVector(N, r * cos)
          .addScaledVector(B, r * sin);
        positions.push(v.x, v.y, v.z);
        uvs.push(j / radialSegments, t);
      }
    }

    const rowLen = radialSegments + 1;
    for (let i = 0; i < tubularSegments; i++) {
      for (let j = 0; j < radialSegments; j++) {
        const a = i * rowLen + j;
        const b = (i + 1) * rowLen + j;
        const c = (i + 1) * rowLen + (j + 1);
        const d = i * rowLen + (j + 1);
        // Right-handed Frenet basis (T x N = B): (a, d, b) & (b, d, c) yield outward normals (+N/+B)
        indices.push(a, d, b);
        indices.push(b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  });
}

/**
 * Multi-feather sculpted curved angel/valkyrie/phoenix wing (replaces blocky box wings!).
 */
export function getFeatheredWingGeo(variant: 'angel' | 'phoenix' = 'angel'): THREE.BufferGeometry {
  return cached(`wing_feather_${variant}`, () => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    // Graceful upper wing arch
    shape.bezierCurveTo(0.18, 0.24, 0.44, 0.34, 0.64, 0.24);
    // Individual scalloped primary flight feathers down the trailing edge
    const feathers = variant === 'phoenix' ? 6 : 5;
    for (let i = 0; i < feathers; i++) {
      const t1 = i / feathers;
      const t2 = (i + 1) / feathers;
      const tipX = THREE.MathUtils.lerp(0.66, 0.14, t1);
      const tipY = THREE.MathUtils.lerp(0.18, -0.22, t1);
      const notchX = THREE.MathUtils.lerp(0.54, 0.08, t2);
      const notchY = THREE.MathUtils.lerp(0.06, -0.14, t2);
      shape.quadraticCurveTo(tipX + 0.04, tipY - 0.03, notchX, notchY);
    }
    shape.quadraticCurveTo(0.02, -0.1, 0, 0);

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.022,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.012,
      bevelSegments: 2,
      curveSegments: 14,
    });
    geo.translate(0, 0, -0.011);

    // Subtle organic wing camber bend along Z
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setZ(i, z - x * x * 0.22);
    }
    geo.computeVertexNormals();
    return geo;
  });
}

/**
 * Sculpted ribbed Dragon / Bat membrane wing with arched leading edge & scalloped membranes.
 */
export function getDragonWingGeo(): THREE.BufferGeometry {
  return cached('wing_dragon', () => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.quadraticCurveTo(0.18, 0.28, 0.42, 0.38); // wing thumb claw peak
    shape.quadraticCurveTo(0.62, 0.32, 0.78, 0.12); // outer wingtip
    // Three scalloped leathery bat membrane arcs
    shape.quadraticCurveTo(0.62, 0.06, 0.56, -0.12);
    shape.quadraticCurveTo(0.42, -0.04, 0.32, -0.2);
    shape.quadraticCurveTo(0.18, -0.08, 0.06, -0.18);
    shape.lineTo(0, 0);

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.018,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.01,
      bevelSegments: 2,
      curveSegments: 12,
    });
    geo.translate(0, 0, -0.009);

    // Dramatic sweeping backward curve
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setZ(i, z - Math.pow(x, 1.7) * 0.28);
    }
    geo.computeVertexNormals();
    return geo;
  });
}

/**
 * Heraldic beveled Kite Shield for Knight.
 */
export function getKiteShieldGeo(): THREE.BufferGeometry {
  return cached('shield_kite', () => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.22);
    shape.quadraticCurveTo(0.16, 0.21, 0.16, 0.11);
    shape.bezierCurveTo(0.16, -0.04, 0.09, -0.17, 0, -0.26);
    shape.bezierCurveTo(-0.09, -0.17, -0.16, -0.04, -0.16, 0.11);
    shape.quadraticCurveTo(-0.16, 0.21, 0, 0.22);

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.025,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.012,
      bevelSegments: 2,
    });
    // Slight cylindrical curvature across X
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setZ(i, z - x * x * 1.4);
    }
    geo.computeVertexNormals();
    return geo;
  });
}

/**
 * Tapered beveled Broadsword Blade.
 */
export function getSwordBladeGeo(): THREE.BufferGeometry {
  return cached('weapon_sword_blade', () => {
    const shape = new THREE.Shape();
    shape.moveTo(-0.032, 0);
    shape.lineTo(0.032, 0);
    shape.lineTo(0.024, 0.44);
    shape.lineTo(0, 0.54);
    shape.lineTo(-0.024, 0.44);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.01,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.005,
      bevelSegments: 1,
    });
    geo.translate(0, 0, -0.005);
    geo.computeVertexNormals();
    return geo;
  });
}

/**
 * Leaf-shaped Ornate Magic Spear Head.
 */
export function getSpearHeadGeo(): THREE.BufferGeometry {
  return cached('weapon_spear_head', () => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.quadraticCurveTo(0.065, 0.07, 0.04, 0.16);
    shape.lineTo(0, 0.28);
    shape.lineTo(-0.04, 0.16);
    shape.quadraticCurveTo(-0.065, 0.07, 0, 0);

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.012,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.006,
      bevelSegments: 2,
    });
    geo.translate(0, 0, -0.006);
    geo.computeVertexNormals();
    return geo;
  });
}

/**
 * Flowing contoured Cape/Cloak draped behind shoulders.
 */
export function getCapeGeo(length = 0.62, width = 0.28): THREE.BufferGeometry {
  return cached(`cape_${length}_${width}`, () => {
    const geo = new THREE.PlaneGeometry(width, length, 8, 12);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const t = (length / 2 - y) / length; // 0 at top -> 1 at bottom hem
      // Flare wider toward hem + gentle billowing folds
      const flaredX = x * (0.65 + t * 0.72);
      const foldZ =
        -t * 0.16 +
        Math.sin((x / width) * Math.PI * 3) * 0.025 * t -
        Math.abs(x) * 0.12;
      pos.setXYZ(i, flaredX, y, foldZ);
    }
    geo.computeVertexNormals();
    return geo;
  });
}

/**
 * Organic chiseled rock/boulder geometry with deterministic multi-frequency displacement.
 */
export function getSculptedRockGeo(seed: number, radius = 0.2, detail = 2): THREE.BufferGeometry {
  return cached(`rock_${seed}_${radius}_${detail}`, () => {
    const geo = new THREE.IcosahedronGeometry(radius, detail);
    const pos = geo.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const n =
        Math.sin(v.x * 13.7 + seed) * Math.cos(v.y * 11.3 + seed * 1.7) * 0.14 +
        Math.sin(v.z * 19.1 + seed * 2.3) * 0.09 +
        Math.cos((v.x + v.y + v.z) * 8.5 + seed) * 0.08;
      v.multiplyScalar(1 + n);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    return geo;
  });
}

/**
 * Jagged Lightning Bolt TubeGeometry for Sorceress staff & projectile.
 */
export function getLightningBoltGeo(key = 'bolt_main', length = 0.95): THREE.BufferGeometry {
  return cached(`lightning_${key}_${length}`, () => {
    const pts: Array<[number, number, number]> = [
      [0, 0, -length * 0.5],
      [0.09, 0.05, -length * 0.28],
      [-0.08, -0.04, -length * 0.06],
      [0.11, 0.03, length * 0.16],
      [-0.06, -0.02, length * 0.34],
      [0, 0, length * 0.52],
    ];
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    const geo = new THREE.TubeGeometry(curve, 18, 0.032, 6, false);
    geo.computeVertexNormals();
    return geo;
  });
}

export function disposeModelGeometries(): void {
  geometryCache.forEach((geo) => geo.dispose());
  geometryCache.clear();
}
