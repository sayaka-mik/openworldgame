import * as THREE from 'three';
import { WORLD_CONFIG } from '../config/constants.js';
import { getPalette } from '../config/palettes.js';
import { hash2D, valueNoise2D } from '../engine/terrain.js';
import { getProceduralTextures } from '../engine/proceduralTextures.js';

/**
 * Layer 3 — Clumping Forest & 3~8u Boulder Outcrop PCG (InstancedMesh).
 * - High-threshold low-frequency forest density mask (density > 0.62) divides the world sharply
 *   into wide-open meadows and dense sightline-blocking pine clusters (scale 0.7x ~ 1.8x).
 * - Clusters dramatic 3~8u tall low-poly boulder outcrops along slope bases and meadow borders.
 * - Exposes shadowCasters so RegionManager restricts real-time castShadow to the inner 3x3 chunks.
 */
export class BiomePCG {
  constructor() {
    this.trunkGeom = new THREE.CylinderGeometry(0.24, 0.4, 2.5, 6);
    this.trunkGeom.translate(0, 1.2, 0);

    this.foliageLowerGeom = new THREE.ConeGeometry(2.15, 3.3, 7);
    this.foliageLowerGeom.translate(0, 3.3, 0);

    this.foliageUpperGeom = new THREE.ConeGeometry(1.48, 2.9, 6);
    this.foliageUpperGeom.translate(0, 5.2, 0);

    // Unit-radius faceted rock geometry scaled to 3~8u tall outcrops
    this.boulderGeom = new THREE.DodecahedronGeometry(1.0, 0);
  }

  buildChunkNature(cx, cz, macro, terrain) {
    const size = WORLD_CONFIG.CHUNK_SIZE;
    const minX = cx * size - size * 0.5;
    const maxX = minX + size;
    const minZ = cz * size - size * 0.5;
    const maxZ = minZ + size;

    const pcg = macro.biomePcg;
    const seed = macro.seed || 202604;
    const palette = getPalette(macro.palette);

    const trees = [];
    const boulders = [];
    const colliders = [];

    // 1. Dense Forest Clumping (density > 0.62) vs Wide Open Plains
    const tCell = pcg.treeCellSize || 12;
    const tx0 = Math.floor(minX / tCell);
    const tx1 = Math.floor(maxX / tCell);
    const tz0 = Math.floor(minZ / tCell);
    const tz1 = Math.floor(maxZ / tCell);
    const scaleMin = pcg.treeScaleMin ?? 0.7;
    const scaleMax = pcg.treeScaleMax ?? 1.8;

    for (let gx = tx0; gx <= tx1; gx++) {
      for (let gz = tz0; gz <= tz1; gz++) {
        const jx = (hash2D(gx, gz, seed + 11) - 0.5) * 0.8;
        const jz = (hash2D(gx, gz, seed + 23) - 0.5) * 0.8;
        const wx = (gx + 0.5 + jx) * tCell;
        const wz = (gz + 0.5 + jz) * tCell;
        if (wx < minX || wx >= maxX || wz < minZ || wz >= maxZ) continue;
        if (
          wx < macro.bounds.minX + 8 ||
          wx > macro.bounds.maxX - 8 ||
          wz < macro.bounds.minZ + 8 ||
          wz > macro.bounds.maxZ - 8
        ) {
          continue;
        }

        const groveDensity = valueNoise2D(
          wx * pcg.groveNoiseScale,
          wz * pcg.groveNoiseScale,
          seed + 503
        );
        const inDenseGrove = groveDensity > pcg.groveThreshold;
        const prob = inDenseGrove ? pcg.treeDensityInGrove : pcg.loneTreeDensity;
        const roll = hash2D(gx, gz, seed + 37);
        if (roll > prob) continue;

        const excl = terrain.getExclusionInfo(wx, wz);
        if (
          excl.inPoiClear ||
          excl.distToRoad < pcg.roadClearance ||
          excl.distToRiver < pcg.riverClearance ||
          excl.distToPond < pcg.pondClearance
        ) {
          continue;
        }

        const y = terrain.getGroundHeight(wx, wz);
        if (y < 0.1 || y > 38) continue; // Keep high rocky spires bare crags
        const slope = terrain.getSlopeDeg(wx, wz);
        if (slope > (pcg.maxTreeSlopeDeg || 24)) continue;

        // Wide scale variance 0.7x ~ 1.8x (taller core pines break horizontal skyline!)
        const coreBoost = inDenseGrove
          ? Math.min(0.35, (groveDensity - pcg.groveThreshold) * 1.1)
          : 0;
        const rawT = Math.min(1, hash2D(gx, gz, seed + 53) * 0.85 + coreBoost);
        const scale = scaleMin + rawT * (scaleMax - scaleMin);
        const yaw = hash2D(gx, gz, seed + 71) * Math.PI * 2;
        trees.push({ x: wx, y, z: wz, scale, yaw });
        colliders.push({ type: 'circle', x: wx, z: wz, radius: 0.48 * scale });
      }
    }

    // 2. Dramatic 3~8u Low-Poly Boulder Outcrops at slope toes & meadow/grove boundaries
    const bCell = pcg.boulderCellSize || 28;
    const bx0 = Math.floor(minX / bCell);
    const bx1 = Math.floor(maxX / bCell);
    const bz0 = Math.floor(minZ / bCell);
    const bz1 = Math.floor(maxZ / bCell);

    for (let gx = bx0; gx <= bx1; gx++) {
      for (let gz = bz0; gz <= bz1; gz++) {
        const jx = (hash2D(gx, gz, seed + 101) - 0.5) * 0.75;
        const jz = (hash2D(gx, gz, seed + 113) - 0.5) * 0.75;
        const wx = (gx + 0.5 + jx) * bCell;
        const wz = (gz + 0.5 + jz) * bCell;
        if (wx < minX || wx >= maxX || wz < minZ || wz >= maxZ) continue;
        if (
          wx < macro.bounds.minX + 10 ||
          wx > macro.bounds.maxX - 10 ||
          wz < macro.bounds.minZ + 10 ||
          wz > macro.bounds.maxZ - 10
        ) {
          continue;
        }

        const excl = terrain.getExclusionInfo(wx, wz);
        if (
          excl.inPoiClear ||
          excl.distToRoad < pcg.roadClearance ||
          excl.distToRiver < 8.0 ||
          excl.distToPond < 7.0
        ) {
          continue;
        }

        const y = terrain.getGroundHeight(wx, wz);
        if (y < 0.0) continue;

        const slope = terrain.getSlopeDeg(wx, wz);
        const groveDensity = valueNoise2D(
          wx * pcg.groveNoiseScale,
          wz * pcg.groveNoiseScale,
          seed + 503
        );
        const atSlopeBase = slope >= 10 && slope <= 32;
        const atMeadowBorder = groveDensity >= 0.53 && groveDensity <= 0.67 && slope < 14;
        if (!atSlopeBase && !atMeadowBorder) continue;

        const chance = atSlopeBase ? pcg.boulderSlopeChance ?? 0.42 : pcg.boulderEdgeChance ?? 0.24;
        const roll = hash2D(gx, gz, seed + 131);
        if (roll > chance) continue;

        // Main monolith boulder: height 3.2 ~ 8.0 u (radius ~1.6 ~ 4.0 u vertically!)
        const hRoll = hash2D(gx, gz, seed + 149);
        const height = 3.2 + hRoll * 4.8; // 3.2u ~ 8.0u tall!
        const radX = height * (0.48 + hash2D(gx, gz, seed + 157) * 0.28);
        const radZ = height * (0.45 + hash2D(gx, gz, seed + 167) * 0.28);
        const yaw = hash2D(gx, gz, seed + 163) * Math.PI * 2;

        boulders.push({
          x: wx,
          y: y + height * 0.24, // Grounded firmly into slopes
          z: wz,
          sx: radX,
          sy: height * 0.56,
          sz: radZ,
          yaw,
        });
        colliders.push({ type: 'circle', x: wx, z: wz, radius: Math.max(radX, radZ) * 0.78 });

        // Spawn 1~2 companion rocks tightly clustered around the main boulder outcrop
        const subCount = hRoll > 0.45 ? 2 : 1;
        for (let sIdx = 0; sIdx < subCount; sIdx++) {
          const ang = yaw + 1.2 + sIdx * 2.15;
          const off = Math.max(radX, radZ) * 0.85;
          const sxPos = wx + Math.cos(ang) * off;
          const szPos = wz + Math.sin(ang) * off;
          const syGround = terrain.getGroundHeight(sxPos, szPos);
          const subH = 2.0 + hash2D(gx + sIdx, gz - sIdx, seed + 193) * 2.8;
          const subR = subH * 0.58;
          boulders.push({
            x: sxPos,
            y: syGround + subH * 0.22,
            z: szPos,
            sx: subR * 1.1,
            sy: subH * 0.52,
            sz: subR * 0.95,
            yaw: ang,
          });
          colliders.push({ type: 'circle', x: sxPos, z: szPos, radius: subR * 0.75 });
        }
      }
    }

    const group = new THREE.Group();
    const shadowCasters = [];
    const dummy = new THREE.Object3D();

    if (trees.length > 0) {
      if (!this._sharedTreeMats) {
        const tex = getProceduralTextures();
        const trunkMat = new THREE.MeshStandardMaterial({
          color: palette.woodDark,
          flatShading: true,
          map: tex.wood.map,
          bumpMap: tex.wood.bumpMap,
          bumpScale: 0.1,
          roughness: 0.9,
        });
        const leafDarkMat = new THREE.MeshStandardMaterial({
          color: palette.foliageDark,
          flatShading: true,
          map: tex.terrain.map,
          roughness: 0.86,
        });
        const leafMidMat = new THREE.MeshStandardMaterial({
          color: palette.foliageMid,
          flatShading: true,
          map: tex.terrain.map,
          roughness: 0.86,
        });
        trunkMat.userData = { shared: true };
        leafDarkMat.userData = { shared: true };
        leafMidMat.userData = { shared: true };
        this._sharedTreeMats = { trunkMat, leafDarkMat, leafMidMat };
      }
      const { trunkMat, leafDarkMat, leafMidMat } = this._sharedTreeMats;

      const trunkInst = new THREE.InstancedMesh(this.trunkGeom, trunkMat, trees.length);
      const leaf1Inst = new THREE.InstancedMesh(this.foliageLowerGeom, leafDarkMat, trees.length);
      const leaf2Inst = new THREE.InstancedMesh(this.foliageUpperGeom, leafMidMat, trees.length);

      trunkInst.castShadow = false;
      leaf1Inst.castShadow = false; // Dynamically enabled by RegionManager only for near 3x3 chunks!
      leaf2Inst.castShadow = false;
      leaf1Inst.receiveShadow = true;

      for (let i = 0; i < trees.length; i++) {
        const t = trees[i];
        dummy.position.set(t.x, t.y - 0.15, t.z);
        dummy.rotation.set(0, t.yaw, 0);
        dummy.scale.setScalar(t.scale);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(i, dummy.matrix);
        leaf1Inst.setMatrixAt(i, dummy.matrix);
        leaf2Inst.setMatrixAt(i, dummy.matrix);
      }

      trunkInst.instanceMatrix.needsUpdate = true;
      leaf1Inst.instanceMatrix.needsUpdate = true;
      leaf2Inst.instanceMatrix.needsUpdate = true;
      shadowCasters.push(leaf1Inst);
      group.add(trunkInst, leaf1Inst, leaf2Inst);
    }

    if (boulders.length > 0) {
      if (!this._sharedRockMat) {
        const tex = getProceduralTextures();
        this._sharedRockMat = new THREE.MeshStandardMaterial({
          color: palette.cliffBrown ?? palette.stoneMid,
          flatShading: true,
          map: tex.stone.map,
          bumpMap: tex.stone.bumpMap,
          bumpScale: 0.18,
          roughness: 0.92,
        });
        this._sharedRockMat.userData = { shared: true };
      }
      const rockMat = this._sharedRockMat;
      const boulderInst = new THREE.InstancedMesh(this.boulderGeom, rockMat, boulders.length);
      boulderInst.castShadow = false; // Dynamically enabled by RegionManager only for near 3x3 chunks!
      boulderInst.receiveShadow = true;

      for (let i = 0; i < boulders.length; i++) {
        const b = boulders[i];
        dummy.position.set(b.x, b.y, b.z);
        dummy.rotation.set(0.22, b.yaw, 0.15);
        dummy.scale.set(b.sx, b.sy, b.sz);
        dummy.updateMatrix();
        boulderInst.setMatrixAt(i, dummy.matrix);
      }
      boulderInst.instanceMatrix.needsUpdate = true;
      shadowCasters.push(boulderInst);
      group.add(boulderInst);
    }

    return {
      group,
      colliders,
      shadowCasters,
      counts: { trees: trees.length, boulders: boulders.length },
    };
  }
}
