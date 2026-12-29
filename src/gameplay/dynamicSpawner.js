/**
 * Step 19 — Proximity-Triggered Ecological Dynamic Spawner
 *
 * Holds 45~55 deterministic valid-ground Ecological Spawn Zones outside Central River Town
 * as lightweight coordinate blueprints. Only materializes 3D enemy instances when the player
 * approaches within SPAWN_RADIUS (95u), and cleanly disposes them beyond DESPAWN_RADIUS (135u).
 *
 * Paired with DayNightCycle's 3x/day respawn schedule (06:00 / 14:00 / 22:00) + instant
 * Inn Bed reset, with a 40u anti-pop-in safety guard so monsters never materialize on top of the player.
 */

const SPAWN_RADIUS = 95;
const DESPAWN_RADIUS = 135;
const ANTI_POPIN_RADIUS = 40;
const CHECK_INTERVAL = 0.35;

export class DynamicSpawnManager {
  constructor(zones, enemyList, createEnemyFn) {
    this.zones = zones || [];
    this.enemyList = enemyList; // Shared reference to GameApp.enemies
    this.createEnemyFn = createEnemyFn;

    this.activeZones = new Map(); // zoneId -> Array<Enemy>
    this.clearedZoneIds = new Set(); // Cleared during current respawn window
    this.deferredZoneIds = new Set(); // Too close (<40u) during mid-day respawn; spawns once player leaves 40u
    this.checkTimer = 0;
  }

  get totalZoneCount() {
    return this.zones.length;
  }

  get activeZoneCount() {
    return this.activeZones.size;
  }

  update(dt, playerPos, forceImmediate = false) {
    if (!playerPos) return;
    if (!forceImmediate) {
      this.checkTimer -= dt;
      if (this.checkTimer > 0) return;
    }
    this.checkTimer = CHECK_INTERVAL;

    const spawnSq = SPAWN_RADIUS * SPAWN_RADIUS;
    const despawnSq = DESPAWN_RADIUS * DESPAWN_RADIUS;
    const antiPopSq = ANTI_POPIN_RADIUS * ANTI_POPIN_RADIUS;

    for (let i = 0; i < this.zones.length; i++) {
      const zone = this.zones[i];
      const dx = playerPos.x - zone.centerX;
      const dz = playerPos.z - zone.centerZ;
      const dSq = dx * dx + dz * dz;

      // Clear anti-pop-in deferral once player steps beyond 40u
      if (this.deferredZoneIds.has(zone.id) && dSq > antiPopSq) {
        this.deferredZoneIds.delete(zone.id);
      }

      const isActive = this.activeZones.has(zone.id);
      if (isActive) {
        if (dSq > despawnSq) {
          this._despawnZone(zone.id);
        }
      } else if (
        dSq <= spawnSq &&
        !this.clearedZoneIds.has(zone.id) &&
        !this.deferredZoneIds.has(zone.id)
      ) {
        this._spawnZone(zone);
      }
    }
  }

  _spawnZone(zone) {
    const spawned = [];
    for (let idx = 0; idx < (zone.enemies || []).length; idx++) {
      const eDef = zone.enemies[idx];
      const enemy = this.createEnemyFn(eDef, {
        uid: `dyn:${zone.id}:${idx}`,
        encounterId: zone.id,
        leashRadius: zone.leashRadius ?? 34,
        zoneLevelOffset: eDef.zoneLevelOffset ?? 0,
      });
      if (!enemy) continue;
      enemy.dynamicZoneId = zone.id;
      spawned.push(enemy);
      this.enemyList.push(enemy);
    }
    if (spawned.length > 0) {
      this.activeZones.set(zone.id, spawned);
    }
  }

  _despawnZone(zoneId) {
    const list = this.activeZones.get(zoneId);
    if (!list) return;
    for (const enemy of list) {
      enemy.dispose();
      const idx = this.enemyList.indexOf(enemy);
      if (idx >= 0) this.enemyList.splice(idx, 1);
    }
    this.activeZones.delete(zoneId);
  }

  /**
   * Called when an enemy dies. Returns zoneId if the entire dynamic zone was just cleared.
   */
  onEnemyKilled(enemy) {
    const zoneId = enemy?.dynamicZoneId;
    if (!zoneId) return null;
    const list = this.activeZones.get(zoneId);
    if (!list) return null;
    const anyAlive = list.some((e) => !e.dead);
    if (!anyAlive) {
      this.clearedZoneIds.add(zoneId);
      return zoneId;
    }
    return null;
  }

  /**
   * Resets cleared field zones on 3x/day respawn schedule (06:00 / 14:00 / 22:00) or Inn Bed Sleep.
   * Mid-day respawns defer zones within 40u of the player to prevent jarring pop-in.
   */
  triggerRespawn(playerPos, isFullReset = false) {
    this.clearedZoneIds.clear();
    this.deferredZoneIds.clear();

    if (isFullReset) {
      for (const zoneId of [...this.activeZones.keys()]) {
        this._despawnZone(zoneId);
      }
      if (playerPos) this.update(0, playerPos, true);
      return;
    }

    const antiPopSq = ANTI_POPIN_RADIUS * ANTI_POPIN_RADIUS;
    for (let i = 0; i < this.zones.length; i++) {
      const zone = this.zones[i];
      const existing = this.activeZones.get(zone.id);
      const dx = playerPos ? playerPos.x - zone.centerX : 9999;
      const dz = playerPos ? playerPos.z - zone.centerZ : 9999;
      const dSq = dx * dx + dz * dz;

      if (existing) {
        const allDead = existing.every((e) => e.dead);
        if (allDead) {
          this._despawnZone(zone.id);
          if (dSq <= antiPopSq) {
            this.deferredZoneIds.add(zone.id);
          }
        }
      } else if (dSq <= antiPopSq) {
        this.deferredZoneIds.add(zone.id);
      }
    }
    if (playerPos) this.update(0, playerPos, true);
  }

  applyScaling(worldLevel, playerLevel, refillAll = false) {
    for (const list of this.activeZones.values()) {
      for (const enemy of list) {
        enemy.applyScaling(worldLevel, playerLevel, refillAll);
      }
    }
  }

  resetAll(playerPos = null) {
    this.triggerRespawn(playerPos, true);
  }
}
