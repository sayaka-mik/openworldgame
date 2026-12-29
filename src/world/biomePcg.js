import * as THREE from 'three';
import { WORLD_CONFIG } from '../config/constants.js';
import { getPalette } from '../config/palettes.js';
import { hash2D, valueNoise2D } from '../engine/terrain.js';

/**
 * Layer 3 — Deterministic Low-Density Biome PCG (InstancedMesh).
 * Automatically dresses streamed 160x160 chunks with airy pine groves and sparse boulders
 * using high-level biome rules from Macro Blueprint.
 * Zero Math.random(), zero manual LLM prop coordinate sprawl, minimal draw calls.
 */
export class BiomePCG {
  constructor() {
    // Shared reusable geometries (disposed only on full app teardown)
    this.trunkGeom = new THREE.CylinderGeometry(0.22, 0.36, 2.2, 6);
    this.trunkGeom.translate(0, 1.05, 0);

    this.foliageLowerGeom = new THREE.ConeGeometry(1.9, 2.8, 7);
    this.foliageLowerGeom.translate(0, 2.9, 0);

    this.foliageUpperGeom = new THREE.ConeGeometry(1.32, 2.5, 6);
    this.foliageUpperGeom.translate(0, 4.55, 0);

    this.boulderGeom = new THREE.DodecahedronGeometry(1.15, 0);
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

    // 1. Sparse Pine Groves (open meadows + natural airy tree clusters)
    const tCell = pcg.treeCellSize || 22;
    const tx0 = Math.floor(minX / tCell);
    const tx1 = Math.floor(maxX / tCell);
    const tz0 = Math.floor(minZ / tCell);
    const tz1 = Math.floor(maxZ / tCell);

    for (let gx = tx0; gx <= tx1; gx++) {
      for (let gz = tz0; gz <= tz1; gz++) {
        const jx = (hash2D(gx, gz, seed + 11) - 0.5) * 0.72;
        const jz = (hash2D(gx, gz, seed + 23) - 0.5) * 0.72;
        const wx = (gx + 0.5 + jx) * tCell;
        const wz = (gz + 0.5 + jz) * tCell;
        if (wx < minX || wx >= maxX || wz < minZ || wz >= maxZ) continue;
        if (
          wx < macro.bounds.minX + 6 ||
          wx > macro.bounds.maxX - 6 ||
          wz < macro.bounds.minZ + 6 ||
          wz > macro.bounds.maxZ - 6
        ) {
          continue;
        }

        const groveMask = valueNoise2D(wx * pcg.groveNoiseScale, wz * pcg.groveNoiseScale, seed + 503);
        const prob = groveMask >= pcg.groveThreshold ? pcg.treeDensityInGrove : pcg.loneTreeDensity;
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
        if (y < -0.2) continue; // Never spawn trees underwater
        const slope = terrain.getSlopeDeg(wx, wz);
        if (slope > (pcg.maxTreeSlopeDeg || 26)) continue;

        const scale = 0.9 + hash2D(gx, gz, seed + 53) * 0.55;
        const yaw = hash2D(gx, gz, seed + 71) * Math.PI * 2;
        trees.push({ x: wx, y, z: wz, scale, yaw });
        colliders.push({ type: 'circle', x: wx, z: wz, radius: 0.45 * scale });
      }
    }

    // 2. Sparse Field & Foothill Boulders
    const bCell = pcg.boulderCellSize || 34;
    const bx0 = Math.floor(minX / bCell);
    const bx1 = Math.floor(maxX / bCell);
    const bz0 = Math.floor(minZ / bCell);
    const bz1 = Math.floor(maxZ / bCell);

    for (let gx = bx0; gx <= bx1; gx++) {
      for (let gz = bz0; gz <= bz1; gz++) {
        const jx = (hash2D(gx, gz, seed + 101) - 0.5) * 0.78;
        const jz = (hash2D(gx, gz, seed + 113) - 0.5) * 0.78;
        const wx = (gx + 0.5 + jx) * bCell;
        const wz = (gz + 0.5 + jz) * bCell;
        if (wx < minX || wx >= maxX || wz < minZ || wz >= maxZ) continue;
        if (
          wx < macro.bounds.minX + 6 ||
          wx > macro.bounds.maxX - 6 ||
          wz < macro.bounds.minZ + 6 ||
          wz > macro.bounds.maxZ - 6
        ) {
          continue;
        }

        const foothillBoost = wx < -260 ? pcg.foothillBoulderBoost || 0.2 : 0;
        const roll = hash2D(gx, gz, seed + 131);
        if (roll > pcg.boulderDensity + foothillBoost) continue;

        const excl = terrain.getExclusionInfo(wx, wz);
        if (
          excl.inPoiClear ||
          excl.distToRoad < pcg.roadClearance ||
          excl.distToRiver < 5.0 ||
          excl.distToPond < 3.0
        ) {
          continue;
        }

        const y = terrain.getGroundHeight(wx, wz);
        if (y < -0.5) continue;

        const scale = 0.85 + hash2D(gx, gz, seed + 149) * 1.35;
        const yaw = hash2D(gx, gz, seed + 163) * Math.PI * 2;
        boulders.push({ x: wx, y, z: wz, scale, yaw });
        colliders.push({ type: 'circle', x: wx, z: wz, radius: 0.98 * scale });
      }
    }

    const group = new THREE.Group();
    const dummy = new THREE.Object3D();

    if (trees.length > 0) {
      const trunkMat = new THREE.MeshStandardMaterial({
        color: palette.woodDark,
        flatShading: true,
        roughness: 0.9,
      });
      const leafDarkMat = new THREE.MeshStandardMaterial({
        color: palette.foliageDark,
        flatShading: true,
        roughness: 0.88,
      });
      const leafMidMat = new THREE.MeshStandardMaterial({
        color: palette.foliageMid,
        flatShading: true,
        roughness: 0.88,
      });

      const trunkInst = new THREE.InstancedMesh(this.trunkGeom, trunkMat, trees.length);
      const leaf1Inst = new THREE.InstancedMesh(this.foliageLowerGeom, leafDarkMat, trees.length);
      const leaf2Inst = new THREE.InstancedMesh(this.foliageUpperGeom, leafMidMat, trees.length);

      // Cast shadow only from main lower canopy (66% fewer shadow draw calls, identical ground silhouette)
      trunkInst.castShadow = false;
      leaf1Inst.castShadow = true;
      leaf2Inst.castShadow = false;
      leaf1Inst.receiveShadow = true;

      for (let i = 0; i < trees.length; i++) {
        const t = trees[i];
        dummy.position.set(t.x, t.y - 0.12, t.z);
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
      group.add(trunkInst, leaf1Inst, leaf2Inst);
    }

    if (boulders.length > 0) {
      const rockMat = new THREE.MeshStandardMaterial({
        color: palette.stoneMid,
        flatShading: true,
        roughness: 0.92,
      });
      const boulderInst = new THREE.InstancedMesh(this.boulderGeom, rockMat, boulders.length);
      boulderInst.castShadow = true;
      boulderInst.receiveShadow = true;

      for (let i = 0; i < boulders.length; i++) {
        const b = boulders[i];
        dummy.position.set(b.x, b.y + 0.35 * b.scale, b.z);
        dummy.rotation.set(0.2, b.yaw, 0.14);
        dummy.scale.set(1.25 * b.scale, 0.78 * b.scale, 1.05 * b.scale);
        dummy.updateMatrix();
        boulderInst.setMatrixAt(i, dummy.matrix);
      }
      boulderInst.instanceMatrix.needsUpdate = true;
      group.add(boulderInst);
    }

    return {
      group,
      colliders,
      counts: { trees: trees.length, boulders: boulders.length },
    };
  }
}
