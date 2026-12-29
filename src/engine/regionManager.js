import * as THREE from 'three';
import { WORLD_CONFIG } from '../config/constants.js';
import { chunkCoordKey, worldToChunkCoord } from './terrain.js';
import { BiomePCG } from '../world/biomePcg.js';

/**
 * Chunked Macro World Streaming Manager:
 * - Streams 5x5 chunks (160x160 each = 800x800u live window) around player
 * - Runs Layer 2 Terrain + Layer 3 InstancedMesh PCG + Sparse POIs & Bridges per chunk
 * - Keeps distant vistaProxy landmarks (Windmill, Sky Light Pillar, Watchtower, Ruins) always visible!
 */
export class RegionManager {
  constructor(worldRoot, terrain, collision, propFactory, callbacks) {
    this.worldRoot = worldRoot;
    this.terrain = terrain;
    this.collision = collision;
    this.propFactory = propFactory;
    this.biomePcg = new BiomePCG();
    this.callbacks = callbacks || {};

    this.macro = null;
    this.activeChunks = new Map(); // chunkKey -> { cx, cz, group, animatedObjects, debugGroup, pois }
    this.buildQueue = []; // Time-sliced chunk build queue (max 1 chunk per frame -> zero walking freeze!)
    this.queuedChunkKeys = new Set();
    this.vistaProxies = new Map(); // landmarkId -> { mesh, chunkKey }
    this.poisByChunk = new Map(); // chunkKey -> Array<poi>
    this.bridgesByChunk = new Map(); // chunkKey -> Array<bridge>
    this.fieldPacksByChunk = new Map(); // chunkKey -> Array<encounter>

    this.debugAnchorsVisible = false;
    this.lastPlayerChunkKey = null;
  }

  initMacroWorld(macro) {
    this.macro = macro;
    this.terrain.setWorldMacro(macro);
    this.collision.setWorldBounds(macro.bounds);

    this.poisByChunk.clear();
    this.bridgesByChunk.clear();

    // Index POIs by owning chunk & pre-build distant Vista Proxies
    for (const poi of macro.pois || []) {
      const [cx, cz] = worldToChunkCoord(poi.x, poi.z);
      const key = chunkCoordKey(cx, cz);
      if (!this.poisByChunk.has(key)) this.poisByChunk.set(key, []);
      this.poisByChunk.get(key).push(poi);

      for (const lm of poi.landmarks || []) {
        if (!lm.vistaProxy) continue;
        const proxy = this.propFactory.buildVistaProxyForLandmark(lm, this.terrain, macro.palette);
        if (proxy) {
          this.worldRoot.add(proxy);
          this.vistaProxies.set(lm.id, { mesh: proxy, chunkKey: key });
        }
      }
    }

    // Index bridges by owning chunk
    for (const bridge of macro.bridges || []) {
      const [cx, cz] = worldToChunkCoord(bridge.x, bridge.z);
      const key = chunkCoordKey(cx, cz);
      if (!this.bridgesByChunk.has(key)) this.bridgesByChunk.set(key, []);
      this.bridgesByChunk.get(key).push(bridge);
    }
  }

  _isChunkInsideMacro(cx, cz) {
    if (!this.macro) return false;
    const s = WORLD_CONFIG.CHUNK_SIZE;
    const centerX = cx * s;
    const centerZ = cz * s;
    const half = s * 0.5;
    const b = this.macro.bounds;
    return (
      centerX + half > b.minX &&
      centerX - half < b.maxX &&
      centerZ + half > b.minZ &&
      centerZ - half < b.maxZ
    );
  }

  setFieldMonsterPacks(packs) {
    this.fieldPacksByChunk.clear();
    for (const pack of packs || []) {
      const [cx, cz] = worldToChunkCoord(pack.centerX, pack.centerZ);
      const key = chunkCoordKey(cx, cz);
      if (!this.fieldPacksByChunk.has(key)) this.fieldPacksByChunk.set(key, []);
      this.fieldPacksByChunk.get(key).push(pack);
    }
  }

  updateStreaming(playerX, playerZ, forceImmediate = false) {
    const [pcx, pcz] = worldToChunkCoord(playerX, playerZ);
    const currentKey = chunkCoordKey(pcx, pcz);

    if (forceImmediate || currentKey !== this.lastPlayerChunkKey) {
      this.lastPlayerChunkKey = currentKey;

      const r = WORLD_CONFIG.ACTIVE_CHUNK_RADIUS;
      const needed = new Set();
      const missing = [];

      for (let dx = -r; dx <= r; dx++) {
        for (let dz = -r; dz <= r; dz++) {
          const cx = pcx + dx;
          const cz = pcz + dz;
          if (!this._isChunkInsideMacro(cx, cz)) continue;
          const key = chunkCoordKey(cx, cz);
          needed.add(key);
          if (!this.activeChunks.has(key) && !this.queuedChunkKeys.has(key)) {
            missing.push({ cx, cz, key, distSq: dx * dx + dz * dz });
          }
        }
      }

      // Unload chunks outside the 5x5 window and prune stale queue entries
      for (const key of [...this.activeChunks.keys()]) {
        if (!needed.has(key)) {
          this._unloadChunk(key);
        }
      }
      if (this.buildQueue.length > 0) {
        this.buildQueue = this.buildQueue.filter((item) => {
          const keep = needed.has(item.key);
          if (!keep) this.queuedChunkKeys.delete(item.key);
          return keep;
        });
      }

      // Sort closest chunks first so center/near chunks always materialize first
      missing.sort((a, b) => a.distSq - b.distSq);
      for (const item of missing) {
        if (forceImmediate) {
          this._loadChunk(item.cx, item.cz, item.key);
        } else {
          this.buildQueue.push(item);
          this.queuedChunkKeys.add(item.key);
        }
      }

      // Limit real-time InstancedMesh shadows strictly to inner 3x3 chunks around player
      this._updateNearChunkShadows(pcx, pcz);
    }

    // Time-sliced streaming: build at most 1 queued chunk per animation frame (zero hitch!)
    if (!forceImmediate && this.buildQueue.length > 0) {
      const next = this.buildQueue.shift();
      this.queuedChunkKeys.delete(next.key);
      if (!this.activeChunks.has(next.key)) {
        this._loadChunk(next.cx, next.cz, next.key);
        this._updateNearChunkShadows(pcx, pcz);
      }
    }
  }

  _updateNearChunkShadows() {
    // Keep real-time castShadow OFF on PCG trees/boulders per shadow diet spec
    // (Player, active Boss/Enemies & major Landmarks cast crisp shadows instead)
  }

  updateVistaProxies(playerX, playerZ) {
    // Keep distant iconic Sky Light Pillar beacon projected inside camera.far=650
    const maxDist = 530;
    for (const proxy of this.vistaProxies.values()) {
      const m = proxy.mesh;
      if (!m.visible || !m.userData.isSkyBeacon) continue;
      const dx = m.userData.worldX - playerX;
      const dz = m.userData.worldZ - playerZ;
      const dist = Math.hypot(dx, dz);
      if (dist > maxDist) {
        const s = maxDist / dist;
        m.position.set(playerX + dx * s, m.userData.worldY, playerZ + dz * s);
      } else {
        m.position.set(m.userData.worldX, m.userData.worldY, m.userData.worldZ);
      }
    }
  }

  _loadChunk(cx, cz, key) {
    const group = new THREE.Group();
    group.name = `chunk_${key}`;

    // 1. Layer 2: Synthesized terrain chunk + water surface
    const terrainGroup = this.terrain.buildChunkTerrainGroup(cx, cz);
    group.add(terrainGroup);

    const colliders = [];
    const animatedObjects = [];

    // 2. Layer 3: Deterministic low-density Biome PCG (InstancedMesh trees & boulders)
    const pcgResult = this.biomePcg.buildChunkNature(cx, cz, this.macro, this.terrain);
    group.add(pcgResult.group);
    colliders.push(...pcgResult.colliders);

    // 3. Bridges in this chunk
    for (const bridge of this.bridgesByChunk.get(key) || []) {
      const built = this.propFactory.buildBridge(bridge, this.macro.palette);
      group.add(built.mesh);
      colliders.push(...built.colliders);
    }

    // 4. Sparse Handcrafted POIs in this chunk
    const chunkPois = this.poisByChunk.get(key) || [];
    for (const poi of chunkPois) {
      for (const lm of poi.landmarks || []) {
        const y = this.terrain.getGroundHeight(lm.x, lm.z);
        const built = this.propFactory.buildLandmark(lm, y, this.macro.palette);
        if (built.mesh) group.add(built.mesh);
        if (built.colliders) colliders.push(...built.colliders);
        if (built.animate) animatedObjects.push(built.animate);

        // Hide vista proxy while full detail landmark is loaded
        const proxy = this.vistaProxies.get(lm.id);
        if (proxy) proxy.mesh.visible = false;
      }

      for (const prop of poi.props || []) {
        const y = this.terrain.getGroundHeight(prop.x, prop.z);
        const built = this.propFactory.buildProp(prop, y, this.macro.palette);
        if (built.mesh) group.add(built.mesh);
        if (built.colliders) colliders.push(...built.colliders);
        if (built.animate) animatedObjects.push(built.animate);
      }
    }

    // 4b. Field Monster Cluster visual anchors (campfires, ruins columns, wild rock/log dens)
    const fieldPacks = this.fieldPacksByChunk.get(key) || [];
    for (const pack of fieldPacks) {
      const anchor = this.propFactory.buildClusterAnchor(pack, this.terrain, this.macro.palette);
      if (anchor.mesh) group.add(anchor.mesh);
      if (anchor.colliders) colliders.push(...anchor.colliders);
    }

    // 5. Optional debug chunk border frame (toggled via F3)
    const debugGroup = this._buildChunkDebugFrame(cx, cz);
    debugGroup.visible = this.debugAnchorsVisible;
    group.add(debugGroup);

    this.collision.setRegionColliders(key, colliders);
    this.worldRoot.add(group);
    this.activeChunks.set(key, {
      cx,
      cz,
      group,
      animatedObjects,
      shadowCasters: pcgResult.shadowCasters || [],
      debugGroup,
      pois: chunkPois,
    });

    if (this.callbacks.onChunkLoaded) {
      this.callbacks.onChunkLoaded(key, chunkPois, this.macro.palette, fieldPacks);
    }
  }

  _unloadChunk(key) {
    const entry = this.activeChunks.get(key);
    if (!entry) return;

    // Restore distant vista proxies for any landmarks in this chunk
    for (const poi of entry.pois) {
      for (const lm of poi.landmarks || []) {
        const proxy = this.vistaProxies.get(lm.id);
        if (proxy) proxy.mesh.visible = true;
      }
    }

    this.worldRoot.remove(entry.group);
    entry.group.traverse((obj) => {
      if (obj.geometry && !obj.isInstancedMesh) obj.geometry.dispose();
      if (obj.material) {
        const disposeIfOwned = (m) => {
          if (m && !m.userData?.shared) m.dispose();
        };
        if (Array.isArray(obj.material)) obj.material.forEach(disposeIfOwned);
        else disposeIfOwned(obj.material);
      }
    });

    this.terrain.unloadChunk(key);
    this.collision.removeRegionColliders(key);
    this.activeChunks.delete(key);

    if (this.callbacks.onChunkUnloaded) {
      this.callbacks.onChunkUnloaded(key);
    }
  }

  _buildChunkDebugFrame(cx, cz) {
    const s = WORLD_CONFIG.CHUNK_SIZE;
    const x = cx * s;
    const z = cz * s;
    const y = this.terrain.getGroundHeight(x, z) + 8;
    const g = new THREE.Group();
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.45, 16, 6),
      new THREE.MeshBasicMaterial({ color: 0x6ce5ff, wireframe: true })
    );
    pole.position.set(x, y, z);
    g.add(pole);
    return g;
  }

  reloadAllAround(x, z) {
    this.buildQueue = [];
    this.queuedChunkKeys.clear();
    for (const key of [...this.activeChunks.keys()]) {
      this._unloadChunk(key);
    }
    this.lastPlayerChunkKey = null;
    this.updateStreaming(x, z, true);
  }

  setDebugAnchorsVisible(visible) {
    this.debugAnchorsVisible = visible;
    for (const entry of this.activeChunks.values()) {
      entry.debugGroup.visible = visible;
    }
  }

  updateAnimatedProps(time, dt) {
    for (const entry of this.activeChunks.values()) {
      for (const anim of entry.animatedObjects) {
        anim(time, dt);
      }
    }
  }

  getZoneAt(x, z) {
    if (!this.macro) return null;
    for (const poi of this.macro.pois || []) {
      const dist = Math.hypot(x - poi.x, z - poi.z);
      if (dist <= (poi.zoneRadius || 60)) {
        return {
          region: { id: this.macro.id, name: this.macro.name },
          zone: { id: poi.id, name: poi.name, bgm: poi.bgm || 'meadow' },
        };
      }
    }
    return {
      region: { id: this.macro.id, name: this.macro.name },
      zone: null,
    };
  }
}
