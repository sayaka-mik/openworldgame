import * as THREE from 'three';
import { COMBAT_CONFIG, PLAYER_CONFIG, SKILL_ENERGY_CONFIG } from '../config/constants.js';
import { getSkillSpec } from './stats.js';

/**
 * 4-Skill Cycle & Energy Combat Engine:
 *  [1] 섬광 재단 (Flash Sever) — Targeted 12u dash-slash + 6s weapon enchant (+35% normal dmg) + Lv.4/7 Sword Constructs
 *  [2] 청수의 막간 (Interlude of Clear Water) — 25% instant + 5%/s x 6s HoT + Lv.4 15% DR + Lv.7 1.4x heal below 60% HP
 *  [3] 심홍의 갈채 (Crimson Ovation) — 12s(Lv.4:15s) + (40+Lv*5)% all dmg, 4% MaxHP self-cost on hit (min 50% HP), Lv.4 +30% energy, Lv.7 16s CD
 *  [Q] 단층의 심판 (Faultline Judgment) — 100 Energy grounded slam, 10u(Lv.4:13u) radial fissures + rock burst + 80ms hitstop + Lv.4 0.6s aftershock + Lv.7 1.5s stun
 */
export class SkillSystem {
  constructor(deps) {
    this.scene = deps.scene;
    this.terrain = deps.terrain;
    this.collision = deps.collision;
    this.stats = deps.stats;
    this.vfx = deps.vfx;
    this.cameraController = deps.cameraController;
    this.audio = deps.audio || null;
    this.onPlayerHeal = deps.onPlayerHeal || null;
    this.onEnemyFrozen = deps.onEnemyFrozen || null;

    this.energy = 0;
    this.cooldowns = {
      flash: 0,
      water: 0,
      crimson: 0,
      judgment: 0,
    };

    // Active buff timers & Step 13 Crimson Fanfare stacks
    this.enchantTimer = 0;
    this.waterTimer = 0;
    this.waterHealMult = 1;
    this.waterTickAccum = 0;
    this.crimsonTimer = 0;
    this.fanfareStacks = 0;
    this.maxFanfareStacks = 10;
    this.crimsonLv10InternalCd = 0;
    this.flashLv10InternalCd = 0;

    // Summoned Sword Constructs & projectiles
    this.constructs = [];
    this.projectiles = [];
    this.pendingAftershocks = [];

    // Zero-GC scratch vectors for hot update loop
    this._goalTmp = new THREE.Vector3();
    this._toGoalTmp = new THREE.Vector3();
    this._srcPosTmp = new THREE.Vector3();

    // Ground aura rings attached to scene (follow player)
    this._buildAuraVisuals();
  }

  _buildAuraVisuals() {
    const waterGeom = new THREE.RingGeometry(0.95, 1.32, 24);
    waterGeom.rotateX(-Math.PI / 2);
    this.waterAura = new THREE.Mesh(
      waterGeom,
      new THREE.MeshBasicMaterial({
        color: 0x6cd8f0,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      })
    );
    this.waterAura.visible = false;
    this.scene.add(this.waterAura);

    const crimsonGeom = new THREE.RingGeometry(1.15, 1.52, 28);
    crimsonGeom.rotateX(-Math.PI / 2);
    this.crimsonAura = new THREE.Mesh(
      crimsonGeom,
      new THREE.MeshBasicMaterial({
        color: 0xff4b4b,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
      })
    );
    this.crimsonAura.visible = false;
    this.scene.add(this.crimsonAura);
  }

  getCooldownDuration(key) {
    const lv = this.stats.skills[key] || 1;
    const baseCd = getSkillSpec(key, lv).cooldown;
    const cdrPct = Math.min(80, this.stats.artifactTotals?.cdrPct || 0);
    return Math.max(1.0, Math.round(baseCd * (1 - cdrPct / 100) * 100) / 100);
  }

  isEnchanted() {
    return this.enchantTimer > 0;
  }

  isWaterActive() {
    return this.waterTimer > 0;
  }

  isCrimsonActive() {
    return this.crimsonTimer > 0;
  }

  addFanfare(amount) {
    if (this.crimsonTimer <= 0 || amount <= 0) return;
    this.fanfareStacks = Math.min(this.maxFanfareStacks, this.fanfareStacks + amount);
  }

  getCrimsonBonusPct() {
    const spec = getSkillSpec('crimson', this.stats.skills.crimson || 1);
    return Math.round((spec.baseBonus + this.fanfareStacks * 0.025) * 100);
  }

  getEnchantBonusPct() {
    const spec = getSkillSpec('flash', this.stats.skills.flash || 1);
    return Math.round(spec.enchantBonus * 100);
  }

  getDamageMultiplier(isNormalAttack = false) {
    let mult = 1.0;
    if (isNormalAttack && this.enchantTimer > 0) {
      const fSpec = getSkillSpec('flash', this.stats.skills.flash || 1);
      mult *= 1 + fSpec.enchantBonus;
    }
    if (this.crimsonTimer > 0) {
      const cSpec = getSkillSpec('crimson', this.stats.skills.crimson || 1);
      mult *= 1 + cSpec.baseBonus + this.fanfareStacks * 0.025;
    }
    const artDmgPct = Math.min(300, this.stats.artifactTotals?.dmgPct || 0);
    if (artDmgPct > 0) {
      mult *= 1 + artDmgPct / 100;
    }
    return mult;
  }

  getIncomingDamageMultiplier() {
    let totalDr = Math.min(0.75, (this.stats.artifactTotals?.drPct || 0) / 100);
    if (this.waterTimer > 0 && this.stats.skills.water >= 4) {
      totalDr += 0.15;
    }
    // Strict 75% combined DR hard cap
    return Math.max(0.25, 1 - Math.min(0.75, totalDr));
  }

  addEnergy(baseAmount) {
    if (baseAmount <= 0) return;
    let mult = 1.0;
    if (this.crimsonTimer > 0 && this.stats.skills.crimson >= 4) {
      mult *= 1.3;
    }
    const artErPct = Math.min(250, this.stats.artifactTotals?.erPct || 0);
    if (artErPct > 0) {
      mult *= 1 + artErPct / 100;
    }
    this.energy = Math.min(SKILL_ENERGY_CONFIG.MAX_ENERGY, this.energy + baseAmount * mult);
  }

  /**
   * Called whenever a player attack connects with an enemy.
   * Applies Crimson Ovation 4% MaxHP self-drain (+2 Fanfare stacks),
   * Flash Lv.10 golden chain flash bonus, and Crimson Lv.10 crimson cleave + self-heal!
   */
  applyCrimsonSelfDrain(player) {
    if (this.crimsonTimer <= 0 || player.dead) return;
    const lv = this.stats.skills.crimson || 1;
    const maxHp = this.stats.maxHp;
    const floorRatio = lv >= 7 ? 0.4 : 0.5;
    const floorHp = Math.ceil(maxHp * floorRatio);
    if (player.hp <= floorHp) return;
    const cost = Math.max(1, Math.round(maxHp * 0.04));
    player.hp = Math.max(floorHp, player.hp - cost);
    this.addFanfare(2);
    if (lv >= 4) this.addEnergy(1.5);
  }

  onPlayerAttackHit(player, primaryEnemy, enemies, onEnemyHit, src = 'normal') {
    this.applyCrimsonSelfDrain(player);

    // Flash Lv.10: Golden chain flash bonus strike on enchanted hits!
    if (
      this.enchantTimer > 0 &&
      (this.stats.skills.flash || 1) >= 10 &&
      this.flashLv10InternalCd <= 0 &&
      primaryEnemy &&
      !primaryEnemy.dead
    ) {
      this.flashLv10InternalCd = 0.45;
      const bonusDmg = Math.round(this.stats.baseAtk * 0.65 * this.getDamageMultiplier(false));
      const killed = primaryEnemy.takeDamage(bonusDmg, player.position, 2.5, { source: 'skill' });
      const info = primaryEnemy.lastDamageInfo || { damage: bonusDmg, guarded: false, guardBroken: false };
      this._goalTmp.set(primaryEnemy.position.x, primaryEnemy.position.y + primaryEnemy.hitHeight, primaryEnemy.position.z);
      this.vfx.spawnHitBurst(this._goalTmp, 0xffe04a, 9, 6.2);
      if (onEnemyHit) onEnemyHit(primaryEnemy, killed, 'skill', info.damage, info);
    }

    // Crimson Lv.10 (Furina C6 style): MaxHP-scaling crimson AoE cleave + 3% MaxHP self-heal!
    if (
      this.crimsonTimer > 0 &&
      (this.stats.skills.crimson || 1) >= 10 &&
      this.crimsonLv10InternalCd <= 0 &&
      src !== 'crimson_cleave'
    ) {
      this.crimsonLv10InternalCd = 0.65;
      const cleaveDmg = Math.round(this.stats.maxHp * 0.06 * this.getDamageMultiplier(false));
      const selfHeal = Math.max(1, Math.round(this.stats.maxHp * 0.03));
      player.hp = Math.min(this.stats.maxHp, player.hp + selfHeal);
      this.addFanfare(2);
      if (this.onPlayerHeal) this.onPlayerHeal(selfHeal, player.position);
      this.vfx.spawnShockwaveRing(player.position.x, player.position.z, 4.4, 0xff5252, 0.28);

      for (const e of enemies || []) {
        if (e.dead) continue;
        const d = Math.hypot(e.position.x - player.position.x, e.position.z - player.position.z);
        if (d <= 4.4 + e.bodyRadius) {
          const killed = e.takeDamage(cleaveDmg, player.position, 3.8, { source: 'skill' });
          const info = e.lastDamageInfo || { damage: cleaveDmg, guarded: false, guardBroken: false };
          if (onEnemyHit) onEnemyHit(e, killed, 'crimson', info.damage, info);
        }
      }
    }
  }

  /**
   * [1] 섬광 재단 (Flash Sever)
   */
  castFlashSever(player, enemies, onEnemyHit) {
    if (player.dead || this.cooldowns.flash > 0) return { ok: false };

    const lv = this.stats.skills.flash;
    this.cooldowns.flash = this.getCooldownDuration('flash');
    this.addEnergy(SKILL_ENERGY_CONFIG.ON_SKILL_USE);

    const startPos = player.position.clone();
    const camFwd = this.cameraController.getForwardXZ();
    const target = this._findBestTarget(player.position, camFwd, enemies, 12.0);

    let destX = startPos.x + camFwd.x * 6.5;
    let destZ = startPos.z + camFwd.z * 6.5;
    let strikeYaw = Math.atan2(camFwd.x, camFwd.z);

    if (target) {
      const dx = target.position.x - startPos.x;
      const dz = target.position.z - startPos.z;
      const dist = Math.hypot(dx, dz) || 1;
      strikeYaw = Math.atan2(dx, dz);
      const stopGap = target.bodyRadius + 1.15;
      const dashDist = Math.max(0, dist - stopGap);
      destX = startPos.x + (dx / dist) * dashDist;
      destZ = startPos.z + (dz / dist) * dashDist;
    }

    // Step along dash in small increments respecting cliffs/obstacles & current airborne height!
    let curX = startPos.x;
    let curZ = startPos.z;
    let dashY = Math.max(startPos.y, this.terrain.getHeight(curX, curZ)) + 0.45;
    const steps = 6;
    const stepDX = (destX - startPos.x) / steps;
    const stepDZ = (destZ - startPos.z) / steps;
    for (let i = 0; i < steps; i++) {
      const res = this.collision.resolveHorizontalMove(
        curX,
        curZ,
        stepDX,
        stepDZ,
        PLAYER_CONFIG.RADIUS,
        48,
        dashY
      );
      curX = res.x;
      curZ = res.z;
      dashY = Math.max(dashY, this.terrain.getHeight(curX, curZ) + 0.35);
    }

    player.position.set(curX, this.terrain.getHeight(curX, curZ), curZ);
    player.vy = 0;
    player.isGrounded = true;
    player.yaw = strikeYaw;
    player.triggerSkillPose('flash', 0.28);

    // Activate 6s golden weapon aura enchantment
    this.enchantTimer = 6.0;

    // VFX & SFX (Golden Flash Sever trail & slash!)
    if (this.audio) this.audio.playSkillFlash();
    this.vfx.spawnDashTrail(startPos, player.position, 0xffe054);
    this.vfx.spawnSlashArc(player.position, strikeYaw, 4.2, 0, 0xffe054);
    this.cameraController.addShake(0.24);

    // Damage enemies in wide impact cone around arrival (table-driven Lv.1~10 dmgMult)
    const fSpec = getSkillSpec('flash', lv);
    const dmg = Math.round(
      this.stats.baseAtk * fSpec.dmgMult * this.getDamageMultiplier(false)
    );
    let hitAny = false;
    const strikeCenterX = player.position.x + Math.sin(strikeYaw) * 1.4;
    const strikeCenterZ = player.position.z + Math.cos(strikeYaw) * 1.4;

    for (const enemy of enemies) {
      if (enemy.dead) continue;
      const d = Math.hypot(enemy.position.x - strikeCenterX, enemy.position.z - strikeCenterZ);
      if (d <= 3.6 + enemy.bodyRadius) {
        hitAny = true;
        const killed = enemy.takeDamage(dmg, startPos, 7.2, { source: 'skill' });
        const dmgInfo = enemy.lastDamageInfo || { damage: dmg, guarded: false, guardBroken: false };
        this.vfx.spawnHitBurst(
          new THREE.Vector3(enemy.position.x, enemy.position.y + enemy.hitHeight, enemy.position.z),
          0x9cf0ff,
          12,
          7.4
        );
        if (onEnemyHit) onEnemyHit(enemy, killed, 'skill', dmgInfo.damage, dmgInfo);
      }
    }

    if (hitAny) {
      this.applyCrimsonSelfDrain(player);
      this.vfx.triggerHitstop(COMBAT_CONFIG.HITSTOP_DURATION);
      if (this.audio) this.audio.playHit(true);
    }

    // Lv.4+ / Lv.7+: Summon floating low-poly Sword Construct(s)
    if (lv >= 4) {
      const count = lv >= 7 ? 2 : 1;
      const duration = lv >= 7 ? 16 : 12;
      const summonBaseX = target ? target.position.x : strikeCenterX;
      const summonBaseZ = target ? target.position.z : strikeCenterZ;
      this._spawnSwordConstructs(summonBaseX, summonBaseZ, strikeYaw, count, duration, lv);
    }

    return { ok: true, hitAny, lv };
  }

  /**
   * [2] 청수의 막간 (Interlude of Clear Water) — Lv.10 freezes enemies in 6.5u for 1.5s!
   */
  castClearWater(player, enemies = []) {
    if (player.dead || this.cooldowns.water > 0) return { ok: false };

    const lv = this.stats.skills.water;
    const wSpec = getSkillSpec('water', lv);
    this.cooldowns.water = this.getCooldownDuration('water');
    this.addEnergy(SKILL_ENERGY_CONFIG.ON_SKILL_USE);

    const maxHp = this.stats.maxHp;
    const lowHpBonus = lv >= 7 && player.hp <= maxHp * 0.6 ? 1.4 : 1.0;

    const instantPct = wSpec.instantPct * lowHpBonus;
    const instantHeal = Math.round(maxHp * instantPct);
    const prevHp = player.hp;
    player.hp = Math.min(maxHp, player.hp + instantHeal);
    if (player.hp > prevHp) this.addFanfare(3);

    this.waterTimer = 6.0;
    this.waterHealMult = lowHpBonus;
    this.waterTickAccum = 0;

    if (this.audio) this.audio.playSkillWater();
    this.vfx.spawnShockwaveRing(player.position.x, player.position.z, lv >= 10 ? 6.5 : 4.5, 0x6cd8f0, 0.45);
    this.vfx.spawnHealBurst(player.position, 0x5ccae6, 0xd4f7ff, 18);

    // Step 13 Lv.10: Freeze all enemies within 6.5u for 1.5 seconds!
    let frozenCount = 0;
    if (lv >= 10) {
      for (const e of enemies || []) {
        if (e.dead) continue;
        const d = Math.hypot(e.position.x - player.position.x, e.position.z - player.position.z);
        if (d <= 6.5 + e.bodyRadius) {
          if (e.applyFreeze(1.5)) {
            frozenCount += 1;
            if (this.onEnemyFrozen) this.onEnemyFrozen(e);
          }
        }
      }
    }

    return { ok: true, instantHeal, empowered: lowHpBonus > 1, frozenCount };
  }

  /**
   * [3] 심홍의 갈채 (Crimson Ovation — Furina-style Fanfare stack mechanic!)
   */
  castCrimsonOvation(player) {
    if (player.dead || this.cooldowns.crimson > 0) return { ok: false };

    const lv = this.stats.skills.crimson;
    const cSpec = getSkillSpec('crimson', lv);
    this.cooldowns.crimson = this.getCooldownDuration('crimson');
    this.crimsonTimer = cSpec.duration;
    this.maxFanfareStacks = cSpec.maxFanfare;
    this.fanfareStacks = lv >= 7 ? Math.floor(cSpec.maxFanfare * 0.5) : 0;

    // Activate buff first so Lv.4+ energy bonus applies cleanly
    this.addEnergy(SKILL_ENERGY_CONFIG.ON_SKILL_USE);

    if (this.audio) this.audio.playSkillCrimson();
    this.vfx.spawnShockwaveRing(player.position.x, player.position.z, 5.2, 0xff4b4b, 0.42);
    this.vfx.spawnHitBurst(
      new THREE.Vector3(player.position.x, player.position.y + 1.1, player.position.z),
      0xff5c5c,
      14,
      6.2
    );
    this.cameraController.addShake(0.18);

    return {
      ok: true,
      duration: this.crimsonTimer,
      bonusPct: this.getCrimsonBonusPct(),
      initialFanfare: this.fanfareStacks,
    };
  }

  /**
   * [Q] 단층의 심판 (Faultline Judgment — Ultimate)
   */
  castFaultlineJudgment(player, enemies, onEnemyHit) {
    if (player.dead || this.cooldowns.judgment > 0) return { ok: false, reason: 'cd' };
    if (this.energy < SKILL_ENERGY_CONFIG.MAX_ENERGY) return { ok: false, reason: 'energy' };

    const lv = this.stats.skills.judgment;
    const jSpec = getSkillSpec('judgment', lv);
    this.energy = 0;
    this.cooldowns.judgment = this.getCooldownDuration('judgment');

    const radius = jSpec.radius;
    const cx = player.position.x;
    const cz = player.position.z;

    // Grounded heavy sword slam animation (no jumping!) + brief i-frame grace during slam
    player.position.y = this.terrain.getHeight(cx, cz);
    player.vy = 0;
    player.isGrounded = true;
    player.triggerSkillPose('judgment', 0.48);
    player.hurtIFrameTimer = Math.max(player.hurtIFrameTimer, 0.55);

    if (this.audio) this.audio.playUltimate(false);
    this.vfx.spawnFaultlineJudgment(cx, cz, radius, false);
    this.vfx.triggerHitstop(COMBAT_CONFIG.ULT_HITSTOP_DURATION); // 80ms hitstop!
    this.cameraController.addShake(COMBAT_CONFIG.ULT_SHAKE);

    const lv10PierceMult = lv >= 10 ? 1.25 : 1.0;
    const dmg = Math.round(
      this.stats.baseAtk * jSpec.dmgMult * lv10PierceMult * this.getDamageMultiplier(false)
    );
    const applyStun = lv >= 7;
    let hitCount = 0;

    for (const enemy of enemies) {
      if (enemy.dead) continue;
      const d = Math.hypot(enemy.position.x - cx, enemy.position.z - cz);
      if (d <= radius + enemy.bodyRadius) {
        hitCount += 1;
        const killed = enemy.takeDamage(dmg, player.position, 10.5, { source: 'ultimate' });
        const dmgInfo = enemy.lastDamageInfo || { damage: dmg, guarded: false, guardBroken: false };
        if (!killed && applyStun && !enemy.isBoss) {
          enemy.applyStun(1.5);
        }
        this.vfx.spawnHitBurst(
          new THREE.Vector3(enemy.position.x, enemy.position.y + enemy.hitHeight, enemy.position.z),
          0xffe08a,
          12,
          8.0
        );
        if (onEnemyHit) onEnemyHit(enemy, killed, 'ultimate', dmgInfo.damage, dmgInfo);
      }
    }

    if (hitCount > 0) {
      this.applyCrimsonSelfDrain(player);
    }

    // Lv.4+: schedule 2nd aftershock explosion 0.6s later
    if (lv >= 4) {
      this.pendingAftershocks.push({
        timer: 0.6,
        x: cx,
        z: cz,
        radius,
        damage: Math.round(dmg * 0.6),
        applyStun,
      });
    }

    return { ok: true, hitCount, radius };
  }

  _findBestTarget(origin, camFwd, enemies, maxRange) {
    let best = null;
    let bestScore = Infinity;
    for (const enemy of enemies) {
      if (enemy.dead) continue;
      const dx = enemy.position.x - origin.x;
      const dz = enemy.position.z - origin.z;
      const dist = Math.hypot(dx, dz);
      if (dist > maxRange) continue;
      const dot = dist > 1e-4 ? (dx * camFwd.x + dz * camFwd.z) / dist : 1;
      // Favor enemies in front of camera while still allowing close nearby targeting
      const anglePenalty = dot < 0 ? 5.5 : (1 - dot) * 2.5;
      const score = dist + anglePenalty;
      if (score < bestScore) {
        bestScore = score;
        best = enemy;
      }
    }
    return best;
  }

  _spawnSwordConstructs(cx, cz, yaw, count, duration, skillLv) {
    // Limit total active sword constructs cleanly (replace older ones)
    while (this.constructs.length >= 2) {
      const old = this.constructs.shift();
      this.scene.remove(old.group);
    }

    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);

    for (let i = 0; i < count; i++) {
      const sideOffset = count === 1 ? 0 : (i === 0 ? -1.45 : 1.45);
      const sx = cx + rightX * sideOffset;
      const sz = cz + rightZ * sideOffset;
      const sy = this.terrain.getHeight(sx, sz) + 1.95;

      const group = new THREE.Group();
      group.position.set(sx, sy, sz);

      const bladeMat = new THREE.MeshStandardMaterial({
        color: 0x9cf0ff,
        emissive: 0x5bd4f0,
        emissiveIntensity: 0.85,
        flatShading: true,
        roughness: 0.25,
      });
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xd9fbff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.72,
      });

      const blade = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), bladeMat);
      blade.scale.set(0.38, 2.35, 0.25);
      group.add(blade);

      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.12, 0.18), bladeMat);
      guard.position.y = -0.32;
      group.add(guard);

      const halo = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.78, 16), ringMat);
      halo.rotation.x = Math.PI / 2;
      group.add(halo);

      this.scene.add(group);
      this.constructs.push({
        group,
        halo,
        baseY: sy,
        life: duration,
        fireTimer: 0.65 + i * 0.4,
        skillLv,
        enhanced: skillLv >= 7,
      });
    }
  }

  _fireConstructSlash(construct, target) {
    const start = construct.group.position.clone();
    const geom = new THREE.ConeGeometry(0.24, 1.15, 5);
    geom.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: construct.enhanced ? 0xfff09c : 0x9cf0ff,
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.copy(start);
    this.scene.add(mesh);

    const mult = construct.enhanced
      ? 0.95 + (construct.skillLv - 1) * 0.11
      : 0.68 + (construct.skillLv - 1) * 0.08;

    this.projectiles.push({
      mesh,
      target,
      speed: 22,
      life: 1.6,
      damageMult: mult,
    });
  }

  resetTransient() {
    for (const c of this.constructs) this.scene.remove(c.group);
    this.constructs = [];
    for (const p of this.projectiles) this.scene.remove(p.mesh);
    this.projectiles = [];
    this.pendingAftershocks = [];
    this.enchantTimer = 0;
    this.waterTimer = 0;
    this.crimsonTimer = 0;
    this.fanfareStacks = 0;
    this.crimsonLv10InternalCd = 0;
    this.flashLv10InternalCd = 0;
    this.cooldowns = { flash: 0, water: 0, crimson: 0, judgment: 0 };
  }

  update(dt, time, player, enemies, onEnemyHit) {
    // Cooldowns & internal procs
    for (const k of Object.keys(this.cooldowns)) {
      if (this.cooldowns[k] > 0) {
        this.cooldowns[k] = Math.max(0, this.cooldowns[k] - dt);
      }
    }
    if (this.crimsonLv10InternalCd > 0) this.crimsonLv10InternalCd = Math.max(0, this.crimsonLv10InternalCd - dt);
    if (this.flashLv10InternalCd > 0) this.flashLv10InternalCd = Math.max(0, this.flashLv10InternalCd - dt);

    // Enchant timer
    if (this.enchantTimer > 0) {
      this.enchantTimer = Math.max(0, this.enchantTimer - dt);
    }
    player.setWeaponEnchantVisual(this.enchantTimer > 0);

    // Clear Water HoT (table-driven Lv.1~10 per-sec heal, builds Crimson Fanfare!)
    if (this.waterTimer > 0) {
      this.waterTimer = Math.max(0, this.waterTimer - dt);
      this.waterTickAccum += dt;
      if (this.waterTickAccum >= 1.0 && !player.dead) {
        this.waterTickAccum -= 1.0;
        const wSpec = getSkillSpec('water', this.stats.skills.water || 1);
        const perSecPct = wSpec.hotPct * this.waterHealMult;
        const tickHeal = Math.max(1, Math.round(this.stats.maxHp * perSecPct));
        player.hp = Math.min(this.stats.maxHp, player.hp + tickHeal);
        this.addFanfare(2);
        if (this.onPlayerHeal) this.onPlayerHeal(tickHeal, player.position);
        this.vfx.spawnHealBurst(player.position, 0x6cd8f0, 0xd8f8ff, 5);
      }
    }

    // Crimson Ovation timer
    if (this.crimsonTimer > 0) {
      this.crimsonTimer = Math.max(0, this.crimsonTimer - dt);
      if (this.crimsonTimer <= 0) {
        this.fanfareStacks = 0;
      }
    }

    // Update ground aura visuals following player
    this.waterAura.visible = this.waterTimer > 0 && !player.dead;
    if (this.waterAura.visible) {
      this.waterAura.position.set(player.position.x, player.position.y + 0.15, player.position.z);
      this.waterAura.rotation.z = time * 1.4;
    }

    this.crimsonAura.visible = this.crimsonTimer > 0 && !player.dead;
    if (this.crimsonAura.visible) {
      this.crimsonAura.position.set(player.position.x, player.position.y + 0.17, player.position.z);
      this.crimsonAura.rotation.z = -time * 2.2;
      const pulse = 1 + Math.sin(time * 8) * 0.08;
      this.crimsonAura.scale.set(pulse, pulse, 1);
    }

    // Update floating Sword Constructs
    for (let i = this.constructs.length - 1; i >= 0; i--) {
      const c = this.constructs[i];
      c.life -= dt;
      if (c.life <= 0) {
        this.scene.remove(c.group);
        this.constructs.splice(i, 1);
        continue;
      }
      c.group.position.y = c.baseY + Math.sin(time * 3.6 + i * 2) * 0.24;
      c.group.rotation.y += dt * 2.4;
      c.halo.rotation.z -= dt * 3.0;

      c.fireTimer -= dt;
      if (c.fireTimer <= 0) {
        c.fireTimer = 2.0;
        // Find nearest alive enemy within 16u
        let nearest = null;
        let minD = 16;
        for (const e of enemies) {
          if (e.dead) continue;
          const d = Math.hypot(
            e.position.x - c.group.position.x,
            e.position.z - c.group.position.z
          );
          if (d < minD) {
            minD = d;
            nearest = e;
          }
        }
        if (nearest) {
          this._fireConstructSlash(c, nearest);
        }
      }
    }

    // Update Sword Construct homing slash projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      if (p.life <= 0 || !p.target || p.target.dead) {
        this.scene.remove(p.mesh);
        p.mesh.geometry.dispose();
        p.mesh.material.dispose();
        this.projectiles.splice(i, 1);
        continue;
      }

      const goal = this._goalTmp.set(
        p.target.position.x,
        p.target.position.y + p.target.hitHeight,
        p.target.position.z
      );
      const toGoal = this._toGoalTmp.copy(goal).sub(p.mesh.position);
      const dist = toGoal.length();
      if (dist <= p.target.bodyRadius + 0.65) {
        const dmg = Math.round(
          this.stats.baseAtk * p.damageMult * this.getDamageMultiplier(false)
        );
        const killed = p.target.takeDamage(dmg, p.mesh.position, 2.5, { source: 'construct' });
        const dmgInfo = p.target.lastDamageInfo || { damage: dmg, guarded: false, guardBroken: false };
        if (this.audio) this.audio.playHit(false);
        this.vfx.spawnHitBurst(goal, 0x9cf0ff, 8, 5.5);
        if (onEnemyHit) onEnemyHit(p.target, killed, 'construct', dmgInfo.damage, dmgInfo);
        this.scene.remove(p.mesh);
        p.mesh.geometry.dispose();
        p.mesh.material.dispose();
        this.projectiles.splice(i, 1);
        continue;
      }
      toGoal.normalize();
      p.mesh.position.addScaledVector(toGoal, p.speed * dt);
      p.mesh.lookAt(goal);
    }

    // Update Faultline Judgment delayed 2nd aftershock (Lv.4+)
    for (let i = this.pendingAftershocks.length - 1; i >= 0; i--) {
      const a = this.pendingAftershocks[i];
      a.timer -= dt;
      if (a.timer > 0) continue;
      this.pendingAftershocks.splice(i, 1);

      if (this.audio) this.audio.playUltimate(true);
      this.vfx.spawnFaultlineJudgment(a.x, a.z, a.radius, true);
      this.vfx.triggerHitstop(COMBAT_CONFIG.HITSTOP_DURATION);
      this.cameraController.addShake(COMBAT_CONFIG.HEAVY_HIT_SHAKE);

      this._srcPosTmp.set(a.x, 0, a.z);
      for (const enemy of enemies) {
        if (enemy.dead) continue;
        const d = Math.hypot(enemy.position.x - a.x, enemy.position.z - a.z);
        if (d <= a.radius + enemy.bodyRadius) {
          const killed = enemy.takeDamage(a.damage, this._srcPosTmp, 8.5, { source: 'ultimate' });
          const dmgInfo = enemy.lastDamageInfo || { damage: a.damage, guarded: false, guardBroken: false };
          if (!killed && a.applyStun && !enemy.isBoss) {
            enemy.applyStun(1.5);
          }
          if (onEnemyHit) onEnemyHit(enemy, killed, 'ultimate', dmgInfo.damage, dmgInfo);
        }
      }
    }
  }
}
