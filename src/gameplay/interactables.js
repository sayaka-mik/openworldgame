import * as THREE from 'three';
import { PLAYER_CONFIG } from '../config/constants.js';
import { getPalette } from '../config/palettes.js';

function flatMat(color, extra = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    flatShading: true,
    roughness: 0.8,
    metalness: 0.08,
    ...extra,
  });
}

/**
 * Manages Bonfires (rest / heal / respawn / stat modal) and Reward Chests.
 */
export class InteractableManager {
  constructor(scene, terrain) {
    this.scene = scene;
    this.terrain = terrain;
    this.items = new Map(); // id -> interactable entry
    this.openedChests = new Set();
    this.defeatedBosses = new Set();
    this.discoveredBonfires = new Set();
  }

  loadState(saved, defaultBonfires = []) {
    if (saved?.openedChests) {
      this.openedChests = new Set(saved.openedChests);
    }
    if (saved?.defeatedBosses) {
      this.defeatedBosses = new Set(saved.defeatedBosses);
    }
    this.discoveredBonfires = new Set(saved?.discoveredBonfires || []);
    for (const id of defaultBonfires) {
      this.discoveredBonfires.add(id);
    }
  }

  serializeState() {
    return {
      openedChests: [...this.openedChests],
      defeatedBosses: [...this.defeatedBosses],
      discoveredBonfires: [...this.discoveredBonfires],
    };
  }

  discoverBonfire(id) {
    if (this.discoveredBonfires.has(id)) return false;
    this.discoveredBonfires.add(id);
    return true;
  }

  markBossDefeated(encounterId) {
    this.defeatedBosses.add(encounterId);
  }

  spawnForChunkPois(chunkKey, pois, paletteKey = 'dawnMeadow') {
    const palette = getPalette(paletteKey);
    for (const poi of pois || []) {
      if (poi.bonfire && !this.items.has(poi.bonfire.id)) {
        const b = poi.bonfire;
        const y = this.terrain.getGroundHeight(b.x, b.z);
        this.items.set(
          b.id,
          this._createBonfire({ ...b, type: 'bonfire' }, y, palette, chunkKey)
        );
      }
      for (const ch of poi.chests || []) {
        if (this.items.has(ch.id)) continue;
        const y = this.terrain.getGroundHeight(ch.x, ch.z);
        this.items.set(
          ch.id,
          this._createChest({ ...ch, type: 'chest' }, y, palette, chunkKey)
        );
      }
    }
  }

  spawnForRegion(region) {
    const palette = getPalette(region.palette);
    for (const def of region.interactables || []) {
      if (this.items.has(def.id)) continue;
      const y = this.terrain.getHeight(def.x, def.z);
      if (def.type === 'bonfire') {
        this.items.set(def.id, this._createBonfire(def, y, palette, region.key));
      } else if (def.type === 'chest') {
        this.items.set(def.id, this._createChest(def, y, palette, region.key));
      }
    }
  }

  removeForRegion(regionKey) {
    for (const [id, entry] of this.items.entries()) {
      if (entry.regionKey === regionKey) {
        this.scene.remove(entry.group);
        this.items.delete(id);
      }
    }
  }

  _createBonfire(def, y, palette, regionKey) {
    const g = new THREE.Group();
    g.position.set(def.x, y, def.z);

    // Stone circle ring
    const stoneMat = flatMat(palette.stoneMid);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 0), stoneMat);
      rock.scale.set(1.1, 0.65, 1.0);
      rock.position.set(Math.cos(a) * 1.15, 0.16, Math.sin(a) * 1.15);
      rock.rotation.y = a;
      rock.castShadow = true;
      g.add(rock);
    }

    // Charred logs
    const logMat = flatMat(0x3a2c24);
    for (let i = 0; i < 3; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 1.35, 6), logMat);
      log.position.y = 0.24;
      log.rotation.z = Math.PI / 2 - 0.25;
      log.rotation.y = (i * Math.PI) / 3;
      g.add(log);
    }

    // Iconic upright coiled sword in the bonfire
    const swordMat = flatMat(0x8e99a2, { metalness: 0.45, roughness: 0.45 });
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.85, 0.05), swordMat);
    blade.position.y = 1.05;
    blade.rotation.z = 0.1;
    blade.castShadow = true;
    g.add(blade);

    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.09, 0.12), swordMat);
    guard.position.set(-0.07, 1.72, 0);
    guard.rotation.z = 0.1;
    g.add(guard);

    // Warm layered low-poly flame
    const flameOuter = new THREE.Mesh(
      new THREE.ConeGeometry(0.48, 1.25, 6),
      flatMat(palette.bonfireEmber, {
        emissive: palette.bonfireEmber,
        emissiveIntensity: 1.25,
        transparent: true,
        opacity: 0.9,
      })
    );
    flameOuter.position.y = 0.72;
    g.add(flameOuter);

    const flameCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.32, 0),
      flatMat(palette.bonfireCore, {
        emissive: palette.bonfireCore,
        emissiveIntensity: 1.4,
      })
    );
    flameCore.position.y = 0.56;
    g.add(flameCore);

    const light = new THREE.PointLight(palette.bonfireEmber, 2.8, 22, 1.5);
    light.position.y = 1.7;
    g.add(light);

    this.scene.add(g);

    return {
      ...def,
      regionKey,
      position: new THREE.Vector3(def.x, y, def.z),
      group: g,
      animate: (time) => {
        const flicker = 1 + Math.sin(time * 9.5) * 0.12 + Math.cos(time * 15.2) * 0.07;
        flameOuter.scale.set(0.95 + (flicker - 1) * 0.5, flicker, 0.95 + (flicker - 1) * 0.5);
        flameOuter.rotation.y = time * 1.8;
        flameCore.rotation.y = -time * 3.1;
        flameCore.position.y = 0.55 + Math.sin(time * 7.2) * 0.06;
        light.intensity = 2.6 + Math.sin(time * 10.5) * 0.35;
      },
    };
  }

  _createChest(def, y, palette, regionKey) {
    const isOpened = this.openedChests.has(def.id);
    const g = new THREE.Group();
    g.position.set(def.x, y, def.z);
    g.rotation.y = def.yaw || 0;

    const woodMat = flatMat(palette.chestWood);
    const trimMat = flatMat(palette.chestTrim, { metalness: 0.45, roughness: 0.4 });

    const base = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.68, 0.9), woodMat);
    base.position.y = 0.34;
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);

    const band = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.12, 0.96), trimMat);
    band.position.y = 0.62;
    g.add(band);

    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, 0.68, -0.45);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.28, 0.92), woodMat);
    lid.position.set(0, 0.14, 0.45);
    lid.castShadow = true;
    lidPivot.add(lid);

    const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.12), trimMat);
    clasp.position.set(0, 0.04, 0.92);
    lidPivot.add(clasp);

    lidPivot.rotation.x = isOpened ? -1.15 : 0;
    g.add(lidPivot);

    // Subtle floating gold glint when unopened
    const beacon = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.18, 0),
      new THREE.MeshBasicMaterial({ color: 0xf6db8b })
    );
    beacon.position.y = 1.48;
    beacon.visible = !isOpened;
    g.add(beacon);

    this.scene.add(g);

    return {
      ...def,
      regionKey,
      position: new THREE.Vector3(def.x, y, def.z),
      group: g,
      lidPivot,
      beacon,
      opened: isOpened,
      openAnim: isOpened ? 1 : 0,
      animate: (time, dt) => {
        if (!beacon.visible && isOpened) {
          // noop
        }
        if (beacon.visible) {
          beacon.rotation.y = time * 2.2;
          beacon.position.y = 1.45 + Math.sin(time * 3.5) * 0.14;
        }
      },
      setOpenedVisual: () => {
        beacon.visible = false;
      },
      updateOpenAnim: (dt) => {
        if (lidPivot.rotation.x > -1.15) {
          lidPivot.rotation.x = Math.max(-1.15, lidPivot.rotation.x - dt * 3.8);
        }
      },
    };
  }

  getNearestInteractable(playerPos) {
    let best = null;
    let bestDist = PLAYER_CONFIG.INTERACT_RANGE;
    for (const item of this.items.values()) {
      if (item.type === 'chest' && this.openedChests.has(item.id)) continue;
      const d = Math.hypot(playerPos.x - item.position.x, playerPos.z - item.position.z);
      if (d <= bestDist) {
        bestDist = d;
        best = item;
      }
    }
    return best;
  }

  getPromptText(item) {
    if (!item) return null;
    if (item.type === 'bonfire') {
      return `${item.name} — 스킬 성장 / 돌파 / 월드 등급`;
    }
    if (item.type === 'chest') {
      if (item.requiresBossDefeat && !this.defeatedBosses.has(item.requiresBossDefeat)) {
        return `${item.name} (절벽의 수호자 처치 필요)`;
      }
      return `${item.name} 열기`;
    }
    return null;
  }

  openChest(item) {
    if (!item || item.type !== 'chest' || this.openedChests.has(item.id)) {
      return { ok: false };
    }
    if (item.requiresBossDefeat && !this.defeatedBosses.has(item.requiresBossDefeat)) {
      return { ok: false, locked: true };
    }
    this.openedChests.add(item.id);
    item.opened = true;
    item.setOpenedVisual();
    return {
      ok: true,
      xpReward: item.xpReward || 100,
      drops: item.drops || null,
      name: item.name,
    };
  }

  update(time, dt) {
    for (const item of this.items.values()) {
      if (item.animate) item.animate(time, dt);
      if (item.type === 'chest' && item.opened && item.updateOpenAnim) {
        item.updateOpenAnim(dt);
      }
    }
  }
}
