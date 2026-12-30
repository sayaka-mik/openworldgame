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
    this.clearedEncounters = new Set();
    this.discoveredBonfires = new Set();
  }

  loadState(saved, defaultBonfires = []) {
    if (saved?.openedChests) {
      this.openedChests = new Set(saved.openedChests);
    }
    if (saved?.defeatedBosses) {
      this.defeatedBosses = new Set(saved.defeatedBosses);
    }
    if (saved?.clearedEncounters) {
      this.clearedEncounters = new Set(saved.clearedEncounters);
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
      clearedEncounters: [...this.clearedEncounters],
      discoveredBonfires: [...this.discoveredBonfires],
    };
  }

  discoverBonfire(id) {
    if (this.discoveredBonfires.has(id)) return false;
    this.discoveredBonfires.add(id);
    const entry = this.items.get(id);
    if (entry && entry.syncLitVisual) {
      entry.syncLitVisual();
    }
    return true;
  }

  isBonfireLit(id) {
    return this.discoveredBonfires.has(id);
  }

  markBossDefeated(encounterId) {
    this.defeatedBosses.add(encounterId);
    this.markEncounterCleared(encounterId);
  }

  /**
   * Step 19: Daily Treasure Chest Re-Farming Reset (on new Day / Inn Bed Sleep).
   * Resets all opened chests & cluster/boss chest locks while keeping discovered Bonfires permanent!
   */
  resetDailyChests() {
    this.openedChests.clear();
    this.clearedEncounters.clear();
    for (const item of this.items.values()) {
      if (item.type === 'chest' && item.resetVisualState) {
        item.resetVisualState();
      }
    }
  }

  markEncounterCleared(encounterId) {
    if (!encounterId) return null;
    const wasCleared = this.clearedEncounters.has(encounterId);
    this.clearedEncounters.add(encounterId);
    let unlockedChest = null;
    for (const item of this.items.values()) {
      if (item.type === 'chest' && item.requiresEncounterClear === encounterId) {
        if (item.syncLockVisual) item.syncLockVisual();
        if (!wasCleared && !item.opened) unlockedChest = item;
      }
    }
    return unlockedChest;
  }

  isChestLocked(item) {
    if (!item || item.type !== 'chest') return false;
    if (item.requiresBossDefeat && !this.defeatedBosses.has(item.requiresBossDefeat)) return true;
    if (item.requiresEncounterClear && !this.clearedEncounters.has(item.requiresEncounterClear)) return true;
    return false;
  }

  spawnForFieldPacks(chunkKey, fieldPacks, paletteKey = 'dawnMeadow') {
    const palette = getPalette(paletteKey);
    for (const pack of fieldPacks || []) {
      const ch = pack.rewardChest;
      if (!ch || this.items.has(ch.id)) continue;
      const y = this.terrain.getGroundHeight(ch.x, ch.z);
      this.items.set(
        ch.id,
        this._createChest({ ...ch, type: 'chest' }, y, palette, chunkKey)
      );
    }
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
      for (const bed of poi.beds || []) {
        if (this.items.has(bed.id)) continue;
        const y = this.terrain.getGroundHeight(bed.x, bed.z);
        this.items.set(
          bed.id,
          this._createBed({ ...bed, type: 'bed' }, y, palette, chunkKey)
        );
      }
      for (const altar of poi.trialAltars || []) {
        if (this.items.has(altar.id)) continue;
        const y = this.terrain.getGroundHeight(altar.x, altar.z);
        this.items.set(
          altar.id,
          this._createTrialAltar({ ...altar, type: 'trial_altar' }, y, palette, chunkKey)
        );
      }
      for (const obelisk of poi.endlessObelisks || []) {
        if (this.items.has(obelisk.id)) continue;
        const y = this.terrain.getGroundHeight(obelisk.x, obelisk.z);
        this.items.set(
          obelisk.id,
          this._createEndlessObelisk({ ...obelisk, type: 'endless_obelisk' }, y, palette, chunkKey)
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

    // Stone circle ring (single merged low-poly ring -> 1 draw call instead of 8!)
    const ringMesh = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.26, 5, 9), flatMat(palette.stoneMid));
    ringMesh.rotation.x = Math.PI / 2;
    ringMesh.position.y = 0.14;
    g.add(ringMesh);

    // Charred log base
    const logBase = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.62, 0.34, 6), flatMat(0x3a2c24));
    logBase.position.y = 0.16;
    g.add(logBase);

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

    const isLit = this.discoveredBonfires.has(def.id);
    flameOuter.visible = isLit;
    flameCore.visible = isLit;

    this.scene.add(g);

    const entry = {
      ...def,
      regionKey,
      position: new THREE.Vector3(def.x, y, def.z),
      group: g,
      syncLitVisual: () => {
        const lit = this.discoveredBonfires.has(def.id);
        flameOuter.visible = lit;
        flameCore.visible = lit;
      },
      animate: (time) => {
        if (!flameOuter.visible) return;
        const flicker = 1 + Math.sin(time * 9.5) * 0.12 + Math.cos(time * 15.2) * 0.07;
        flameOuter.scale.set(0.95 + (flicker - 1) * 0.5, flicker, 0.95 + (flicker - 1) * 0.5);
        flameOuter.rotation.y = time * 1.8;
        flameCore.rotation.y = -time * 3.1;
        flameCore.position.y = 0.55 + Math.sin(time * 7.2) * 0.06;
      },
    };
    return entry;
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

    // Subtle floating diamond glint (red while locked by cluster/boss, gold when unlocked!)
    const isInitiallyLocked =
      (def.requiresBossDefeat && !this.defeatedBosses.has(def.requiresBossDefeat)) ||
      (def.requiresEncounterClear && !this.clearedEncounters.has(def.requiresEncounterClear));
    const beaconMat = new THREE.MeshBasicMaterial({
      color: isInitiallyLocked ? 0xff6259 : 0xf6db8b,
    });
    const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), beaconMat);
    beacon.position.y = 1.48;
    beacon.visible = !isOpened;
    g.add(beacon);

    this.scene.add(g);

    const entry = {
      ...def,
      regionKey,
      position: new THREE.Vector3(def.x, y, def.z),
      group: g,
      lidPivot,
      beacon,
      opened: isOpened,
      openAnim: isOpened ? 1 : 0,
      animate: (time) => {
        if (beacon.visible) {
          beacon.rotation.y = time * 2.2;
          beacon.position.y = 1.45 + Math.sin(time * 3.5) * 0.14;
        }
      },
      syncLockVisual: () => {
        const locked = this.isChestLocked(entry);
        beaconMat.color.setHex(locked ? 0xff6259 : 0xf6db8b);
      },
      setOpenedVisual: () => {
        beacon.visible = false;
      },
      resetVisualState: () => {
        entry.opened = false;
        entry.openAnim = 0;
        lidPivot.rotation.x = 0;
        beacon.visible = true;
        entry.syncLockVisual();
      },
      updateOpenAnim: (dt) => {
        if (lidPivot.rotation.x > -1.15) {
          lidPivot.rotation.x = Math.max(-1.15, lidPivot.rotation.x - dt * 3.8);
        }
      },
    };
    return entry;
  }

  _createBed(def, y, palette, regionKey) {
    // Step 14: Cozy Wooden Inn Bed with quilt, pillow & floating sleep beacon
    const g = new THREE.Group();
    g.position.set(def.x, y, def.z);
    g.rotation.y = def.yaw || 0;

    const woodMat = flatMat(palette.woodDark);
    const mattressMat = flatMat(0xe8e0cf);
    const quiltMat = flatMat(0x9e4642);
    const pillowMat = flatMat(0xf5efe0);

    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.36, 2.35), woodMat);
    frame.position.y = 0.24;
    frame.receiveShadow = true;
    g.add(frame);

    const headboard = new THREE.Mesh(new THREE.BoxGeometry(1.62, 1.05, 0.16), woodMat);
    headboard.position.set(0, 0.65, -1.12);
    g.add(headboard);

    const mattress = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.26, 2.18), mattressMat);
    mattress.position.y = 0.52;
    g.add(mattress);

    const quilt = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.16, 1.48), quiltMat);
    quilt.position.set(0, 0.66, 0.32);
    g.add(quilt);

    const pillow = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.2, 0.48), pillowMat);
    pillow.position.set(0, 0.72, -0.74);
    g.add(pillow);

    // Subtle floating moonlight/sleep diamond above bed
    const sleepGlint = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.18, 0),
      new THREE.MeshBasicMaterial({ color: 0xaad8ff })
    );
    sleepGlint.position.y = 1.55;
    g.add(sleepGlint);

    this.scene.add(g);

    return {
      ...def,
      type: 'bed',
      regionKey,
      position: new THREE.Vector3(def.x, y, def.z),
      group: g,
      animate: (time) => {
        sleepGlint.rotation.y = time * 1.8;
        sleepGlint.position.y = 1.52 + Math.sin(time * 2.8) * 0.12;
      },
    };
  }

  _createTrialAltar(def, y, palette, regionKey) {
    // Step 16: Glowing Violet-Gold Artifact Trial Altar in Central River Town
    const g = new THREE.Group();
    g.position.set(def.x, y, def.z);
    g.rotation.y = def.yaw || 0;

    const stoneDark = flatMat(palette.stoneDark);
    const stoneLight = flatMat(palette.stoneLight);
    const crystalMat = flatMat(0xc78aff, {
      emissive: 0x9b5de5,
      emissiveIntensity: 0.95,
      roughness: 0.22,
    });

    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.85, 0.45, 8), stoneDark);
    base.position.y = 0.22;
    base.receiveShadow = true;
    g.add(base);

    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, 0.95, 6), stoneLight);
    plinth.position.y = 0.85;
    plinth.castShadow = true;
    g.add(plinth);

    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.56, 0), crystalMat);
    crystal.scale.set(0.85, 1.45, 0.85);
    crystal.position.y = 2.25;
    g.add(crystal);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.05, 0.06, 6, 18),
      new THREE.MeshBasicMaterial({
        color: 0xffd570,
        transparent: true,
        opacity: 0.78,
      })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 2.2;
    g.add(ring);

    this.scene.add(g);

    return {
      ...def,
      type: 'trial_altar',
      regionKey,
      position: new THREE.Vector3(def.x, y, def.z),
      group: g,
      animate: (time) => {
        crystal.rotation.y = time * 1.4;
        crystal.position.y = 2.25 + Math.sin(time * 2.6) * 0.16;
        ring.rotation.z = -time * 0.9;
        ring.position.y = 2.22 + Math.sin(time * 2.6) * 0.12;
      },
    };
  }

  _createEndlessObelisk(def, y, palette, regionKey) {
    // Step 21: Tall Crimson-Gold Obsidian Obelisk marking the Endless Gauntlet entrance
    const g = new THREE.Group();
    g.position.set(def.x, y, def.z);
    g.rotation.y = def.yaw || 0;

    const obsidianMat = flatMat(0x231d29, { roughness: 0.55, metalness: 0.35 });
    const goldMat = flatMat(0xe5b85c, { metalness: 0.6, roughness: 0.32 });
    const crimsonCoreMat = flatMat(0xff4252, {
      emissive: 0xff293e,
      emissiveIntensity: 1.15,
      roughness: 0.2,
    });

    const dais = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 2.15, 0.45, 8), flatMat(palette.stoneDark));
    dais.position.y = 0.22;
    dais.receiveShadow = true;
    g.add(dais);

    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.88, 3.6, 6), obsidianMat);
    spire.position.y = 2.15;
    spire.castShadow = true;
    g.add(spire);

    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.82, 0.24, 6), goldMat);
    band.position.y = 1.45;
    g.add(band);

    const crown = new THREE.Mesh(new THREE.OctahedronGeometry(0.54, 0), crimsonCoreMat);
    crown.scale.set(0.85, 1.55, 0.85);
    crown.position.y = 4.65;
    g.add(crown);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.18, 0.065, 6, 20),
      new THREE.MeshBasicMaterial({
        color: 0xff6b78,
        transparent: true,
        opacity: 0.82,
      })
    );
    ring.rotation.x = Math.PI / 2.2;
    ring.position.y = 4.6;
    g.add(ring);

    this.scene.add(g);

    return {
      ...def,
      type: 'endless_obelisk',
      regionKey,
      position: new THREE.Vector3(def.x, y, def.z),
      group: g,
      animate: (time) => {
        crown.rotation.y = time * 1.7;
        crown.position.y = 4.65 + Math.sin(time * 2.8) * 0.18;
        ring.rotation.z = -time * 1.15;
        ring.rotation.y = time * 0.55;
        ring.position.y = 4.6 + Math.sin(time * 2.8) * 0.12;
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

  getPromptText(item, extra = null) {
    if (!item) return null;
    if (item.type === 'bonfire') {
      if (!this.discoveredBonfires.has(item.id)) {
        return `${item.name} 점화하기 (빠른 이동 해금)`;
      }
      return `${item.name} — 회복 및 화톳불 워프`;
    }
    if (item.type === 'chest') {
      if (item.requiresBossDefeat && !this.defeatedBosses.has(item.requiresBossDefeat)) {
        return `${item.name} (절벽의 수호자 처치 필요)`;
      }
      if (item.requiresEncounterClear && !this.clearedEncounters.has(item.requiresEncounterClear)) {
        return `${item.name} (주변 군락 전멸 시 잠금 해제)`;
      }
      return `${item.name} 열기`;
    }
    if (item.type === 'bed') {
      return `${item.name} — 잠자고 다음 날 아침 맞이하기 (체력 회복)`;
    }
    if (item.type === 'trial_altar') {
      if (extra?.trialActive) return `${item.name} — 도전 진행 중!`;
      const rem = extra?.trialsRemaining ?? 3;
      if (rem <= 0) return `${item.name} — 오늘 도전 횟수 소진 (내일 아침 3/3 충전)`;
      return `${item.name} — 일일 성유물 도전 시작 (${rem}/3회 남음)`;
    }
    if (item.type === 'endless_obelisk') {
      if (extra?.endlessActive) return `${item.name} — 무한 시련 R${extra.endlessRound} 진행 중!`;
      const nextR = extra?.endlessNextRound ?? 1;
      const bestR = extra?.endlessBestRound ?? 0;
      const modeLbl = extra?.endlessNextModeLabel || '승리하기';
      return `${item.name} — Round ${nextR} 시작 (${modeLbl} · 최고 R${bestR})`;
    }
    return null;
  }

  openChest(item) {
    if (!item || item.type !== 'chest' || this.openedChests.has(item.id)) {
      return { ok: false };
    }
    if (item.requiresBossDefeat && !this.defeatedBosses.has(item.requiresBossDefeat)) {
      return { ok: false, locked: true, reason: '절벽의 수호자를 먼저 처치해야 열립니다!' };
    }
    if (item.requiresEncounterClear && !this.clearedEncounters.has(item.requiresEncounterClear)) {
      return { ok: false, locked: true, reason: '주변 몬스터 군락을 모두 처치해야 잠금이 풀립니다!' };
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
