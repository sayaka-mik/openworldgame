import * as THREE from 'three';
import { hash2D } from '../engine/terrain.js';

/**
 * Outer Distant Mountain Skyline Ring (90~180u tall low-poly peaks encircling 1,600x1,600).
 * Eliminates flat horizon edges in all 360 degrees using ONE single merged BufferGeometry (1 draw call).
 * Directional biome palette matches docs/map.png:
 * - North (-Z): Snow-capped Alpine Peaks (135~180u)
 * - West  (-X): Rugged Brown/Ochre Canyon Ranges (115~165u)
 * - South/East (+Z/+X): Coastal Slate-Blue Mountain Ridges (90~130u)
 */
export function buildSkylineMountainRing(macro) {
  const seed = (macro.seed || 202604) + 9901;
  const positions = [];
  const colors = [];

  const cNorthBase = new THREE.Color(0x5b6773);
  const cNorthSnow = new THREE.Color(0xdce8f2);
  const cWestBase = new THREE.Color(0x7c6a5a);
  const cWestTop = new THREE.Color(0x9a8672);
  const cCoastBase = new THREE.Color(0x5c6e7c);
  const cCoastTop = new THREE.Color(0x7c909e);
  const cTmp = new THREE.Color();

  function addPeak(cx, cz, baseRadius, height, sides, rotOffset, angleRad) {
    // Directional biome weights: North = (-Z, cos=-1 -> sin/cos check)
    // angleRad: x = sin(a)*R, z = cos(a)*R -> North is z < 0 (cos < 0), West is x < 0 (sin < 0)
    const dirX = Math.sin(angleRad);
    const dirZ = Math.cos(angleRad);
    const northW = Math.max(0, -dirZ);
    const westW = Math.max(0, -dirX);

    const baseCol = new THREE.Color().copy(cCoastBase);
    const topCol = new THREE.Color().copy(cCoastTop);
    if (westW > 0.05) {
      baseCol.lerp(cWestBase, westW);
      topCol.lerp(cWestTop, westW);
    }
    if (northW > 0.05) {
      baseCol.lerp(cNorthBase, northW);
      topCol.lerp(cNorthSnow, northW);
    }

    const baseY = -14;
    const midY = baseY + height * 0.56;
    const peakY = baseY + height;

    // Slight asymmetric apex offset for organic alpine ridge silhouette
    const apexOffX = (hash2D(Math.round(cx), Math.round(cz), seed + 5) - 0.5) * baseRadius * 0.28;
    const apexOffZ = (hash2D(Math.round(cx), Math.round(cz), seed + 11) - 0.5) * baseRadius * 0.28;
    const apex = [cx + apexOffX, peakY, cz + apexOffZ];

    const ringBase = [];
    const ringMid = [];
    for (let i = 0; i < sides; i++) {
      const a = rotOffset + (i / sides) * Math.PI * 2;
      const radialJitter = 0.78 + hash2D(i * 17, Math.round(cx + cz), seed + 29) * 0.42;
      const r0 = baseRadius * radialJitter;
      const r1 = r0 * 0.5;
      ringBase.push([cx + Math.cos(a) * r0, baseY, cz + Math.sin(a) * r0]);
      ringMid.push([
        cx + apexOffX * 0.45 + Math.cos(a) * r1,
        midY + (hash2D(i * 31, Math.round(cz), seed + 41) - 0.5) * height * 0.14,
        cz + apexOffZ * 0.45 + Math.sin(a) * r1,
      ]);
    }

    const midCol = cTmp.copy(baseCol).lerp(topCol, northW > 0.35 ? 0.32 : 0.55).clone();

    const pushTri = (p1, c1, p2, c2, p3, c3) => {
      positions.push(p1[0], p1[1], p1[2], p2[0], p2[1], p2[2], p3[0], p3[1], p3[2]);
      colors.push(c1.r, c1.g, c1.b, c2.r, c2.g, c2.b, c3.r, c3.g, c3.b);
    };

    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      // Lower skirt quad (2 triangles, CCW outward facing)
      pushTri(ringBase[i], baseCol, ringMid[i], midCol, ringBase[j], baseCol);
      pushTri(ringBase[j], baseCol, ringMid[i], midCol, ringMid[j], midCol);
      // Upper peak pyramid triangle
      pushTri(ringMid[i], midCol, apex, topCol, ringMid[j], midCol);
    }
  }

  // Two overlapping 360-degree mountain rings outside [-800, +800]
  const rings = [
    { count: 44, rMin: 1020, rMax: 1180, hBase: 92, hVar: 54, radBase: 145 },
    { count: 36, rMin: 1230, rMax: 1420, hBase: 124, hVar: 56, radBase: 205 },
  ];

  for (let rIdx = 0; rIdx < rings.length; rIdx++) {
    const ring = rings[rIdx];
    for (let i = 0; i < ring.count; i++) {
      const jitterA = (hash2D(i, rIdx, seed + 3) - 0.5) * (Math.PI * 2 / ring.count) * 0.55;
      const angle = (i / ring.count) * Math.PI * 2 + rIdx * 0.14 + jitterA;
      const radius = ring.rMin + hash2D(i, rIdx, seed + 17) * (ring.rMax - ring.rMin);

      // Push mountains slightly taller in North (-Z) & West (-X) to echo map.png
      const northBoost = Math.max(0, -Math.cos(angle)) * 34;
      const westBoost = Math.max(0, -Math.sin(angle)) * 22;
      const height = Math.min(
        182,
        ring.hBase + hash2D(i, rIdx, seed + 31) * ring.hVar + northBoost + westBoost
      );
      const baseRadius = ring.radBase * (0.82 + hash2D(i, rIdx, seed + 59) * 0.42);
      const sides = 6 + (i % 2);

      const cx = Math.sin(angle) * radius;
      const cz = Math.cos(angle) * radius;
      addPeak(cx, cz, baseRadius, height, sides, angle, angle);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.96,
    metalness: 0.01,
  });

  const mesh = new THREE.Mesh(geom, mat);
  mesh.name = 'outer_skyline_mountain_ring';
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;
  return mesh;
}
