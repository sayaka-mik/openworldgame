import * as THREE from 'three';
import {
  COMBAT_CONFIG,
  ENEMY_SCALING_CONFIG,
  getWorldLevelConfig,
} from '../config/constants.js';

export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function createNameplateTexture(text, isBoss = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 48;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = `700 ${isBoss ? 24 : 22}px "Pretendard", "Noto Sans KR", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(12, 16, 22, 0.9)';
    ctx.strokeText(text, canvas.width / 2, canvas.height / 2);
    ctx.fillStyle = isBoss ? '#f6dfb0' : '#eef5f8';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Base Enemy Class with:
 * - Hierarchical Object3D rig (root -> bodyPivot -> shoulderPivot -> weaponPivot)
 * - Strict 4-stage Attack FSM: IDLE / CHASE -> WINDUP -> ACTIVE -> RECOVERY (+ STAGGER / STUN)
 * - Level & World Level scaling (HP +35%/Lv, ATK +22%/Lv, XP +50%/WL)
 * - Overhead Level + HP bar nameplate
 */
export class EnemyBase {
  constructor(config, deps) {
    this.uid = config.uid;
    this.archetype = config.archetype;
    this.name = config.name;
    this.isBoss = Boolean(config.isBoss);
    this.encounterId = config.encounterId;
    this.drops = config.drops || {};

    this.scene = deps.scene;
    this.terrain = deps.terrain;
    this.collision = deps.collision;
    this.vfx = deps.vfx;
    this.camera = deps.camera;
    this.cameraController = deps.cameraController;

    this.spawnX = config.x;
    this.spawnZ = config.z;
    this.spawnYaw = config.yaw ?? 0;
    this.leashRadius = config.leashRadius ?? 24;

    // Base stats before player-level & world-level scaling (Step 15)
    this.baseLevel = config.level ?? 1;
    this.zoneLevelOffset = config.zoneLevelOffset ?? (this.isBoss ? 3 : 0);
    this.baseHp = config.baseHp;
    this.baseAtk = config.baseAtk;
    this.baseXp = config.baseXp;

    this.level = this.baseLevel;
    this.maxHp = this.baseHp;
    this.hp = this.baseHp;
    this.attackDamage = this.baseAtk;
    this.xpReward = this.baseXp;

    this.moveSpeed = config.moveSpeed;
    this.aggroRadius = config.aggroRadius;
    this.attackRange = config.attackRange;
    this.bodyRadius = config.bodyRadius;
    this.hitHeight = config.hitHeight ?? 1.2;
    this.poise = config.poise ?? 0.35;

    this.position = new THREE.Vector3(
      this.spawnX,
      this.terrain.getHeight(this.spawnX, this.spawnZ),
      this.spawnZ
    );
    this.yaw = this.spawnYaw;
    this.knockbackVel = new THREE.Vector3();

    this.state = 'IDLE'; // IDLE | CHASE | RETURN | WINDUP | ACTIVE | RECOVERY | STAGGER | STUN | DEAD
    this.stateTimer = 0;
    this.attackCooldown = 0.4;
    this.trialCdMult = 1.0;
    this.trialWindupMult = 1.0;
    this.handlesOwnTrialTempo = false;
    this.hitFlashTimer = 0;
    this.dead = false;
    this.animTime = 0;
    this.hasAppliedAttackHit = false;

    this.activeTelegraph = null;
    this.glowMaterials = [];
    this.freezeCrystal = null;

    // 3-tier distance AI LOD: 'active' (<=45u), 'low' (45~110u, 0.15s), 'sleep' (>110u, 0.5s check)
    this.aiTier = 'sleep';
    this.tierTimer = 0;
    this.lowDtAccum = 0;
    this._burstPosTmp = new THREE.Vector3();

    // Hierarchical rig anchors
    this.root = new THREE.Group();
    this.bodyPivot = new THREE.Group();
    this.shoulderPivot = new THREE.Group();
    this.weaponPivot = new THREE.Group();
    this.root.add(this.bodyPivot);

    this.buildModel();
    this._buildHealthBar();
    this._buildStunHalo();
    this.applyScaling(deps.worldLevel ?? 0, deps.playerLevel ?? 1, true);

    this.root.position.copy(this.position);
    this.root.rotation.y = this.yaw;
    this.root.visible = false;
    this.scene.add(this.root);
  }

  buildModel() {}

  /**
   * Step 20: Same-Level Enemy Scaling + WL 0~8 Difficulty Dial:
   *   finalLv = min(99, max(baseLevel, playerLevel + zoneLevelOffset + wlCfg.lvBonus))
   *   maxHp   = baseHp  * (1 + (finalLv^1.32 - 1) * 0.42) * wlCfg.hpMult
   *   atk     = baseAtk * (1 + (finalLv - 1) * 0.34)      * wlCfg.atkMult
   * Supports optional `overrides` ({ forcedLevel, hpMult, atkMult }) for Step 21 Endless Trial!
   */
  applyScaling(worldLevel = 0, playerLevel = 1, refillHp = true, overrides = null) {
    const wlCfg = getWorldLevelConfig(worldLevel);
    const pLv = Math.max(1, Math.floor(playerLevel || 1));
    const prevMaxHp = Math.max(1, this.maxHp);
    const hpRatio = this.hp / prevMaxHp;

    const computedLv = overrides?.forcedLevel
      ? Math.max(1, Math.floor(overrides.forcedLevel))
      : Math.min(
          ENEMY_SCALING_CONFIG.MAX_ENEMY_LEVEL,
          Math.max(this.baseLevel, pLv + this.zoneLevelOffset + wlCfg.lvBonus)
        );
    this.level = computedLv;

    const lvOffset = Math.max(0, this.level - 1);
    const levelHpScale =
      1 + (Math.pow(this.level, ENEMY_SCALING_CONFIG.HP_POWER_EXP) - 1) * ENEMY_SCALING_CONFIG.HP_POWER_COEFF;
    const levelAtkScale = 1 + lvOffset * ENEMY_SCALING_CONFIG.ATK_PER_LEVEL;

    const hpMult = overrides?.hpMult ?? wlCfg.hpMult;
    const atkMult = overrides?.atkMult ?? wlCfg.atkMult;
    const rewardMult = overrides?.rewardMult ?? wlCfg.rewardMult;

    this.maxHp = Math.max(1, Math.round(this.baseHp * levelHpScale * hpMult));
    this.attackDamage = Math.max(1, Math.round(this.baseAtk * levelAtkScale * atkMult));
    this.xpReward = Math.max(
      1,
      Math.round(this.baseXp * (1 + lvOffset * ENEMY_SCALING_CONFIG.XP_PER_LEVEL) * rewardMult)
    );

    if (refillHp || this.state === 'IDLE') {
      this.hp = this.maxHp;
    } else if (!this.dead) {
      this.hp = Math.max(1, Math.min(this.maxHp, Math.round(hpRatio * this.maxHp)));
    }
    this._refreshNameplate();
  }

  applyWorldLevel(worldLevel, refillHp = true, playerLevel = 1) {
    this.applyScaling(worldLevel, playerLevel, refillHp);
  }

  /**
   * Step 21: Speeds up attack cooldowns & windup tempo inside Endless Trial.
   */
  applyTrialTempo(cdMult = 0.72, windupMult = 0.88) {
    this.trialCdMult = Math.max(0.45, Math.min(1.0, cdMult));
    this.trialWindupMult = Math.max(0.65, Math.min(1.0, windupMult));
  }

  getScaledAttackDamage(multiplier = 1.0) {
    return Math.round(this.attackDamage * multiplier);
  }

  _buildHealthBar() {
    this.hpBarGroup = new THREE.Group();
    const yHeight = this.isBoss ? this.hitHeight * 1.9 + 0.8 : this.hitHeight * 2.0 + 0.55;
    this.hpBarGroup.position.y = yHeight;

    // Level + Name plate above bar
    this.nameMat = new THREE.MeshBasicMaterial({
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.nameMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(this.isBoss ? 3.2 : 2.15, this.isBoss ? 0.56 : 0.42),
      this.nameMat
    );
    this.nameMesh.position.y = 0.28;
    this.hpBarGroup.add(this.nameMesh);

    if (!this.isBoss) {
      const bg = new THREE.Mesh(
        new THREE.PlaneGeometry(1.55, 0.16),
        new THREE.MeshBasicMaterial({ color: 0x161b20, side: THREE.DoubleSide })
      );
      this.hpBarGroup.add(bg);

      this.hpFillMat = new THREE.MeshBasicMaterial({ color: 0xd45b5b, side: THREE.DoubleSide });
      this.hpFillMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.47, 0.1), this.hpFillMat);
      this.hpFillMesh.position.z = 0.01;
      this.hpBarGroup.add(this.hpFillMesh);
    }

    this.root.add(this.hpBarGroup);
  }

  _refreshNameplate() {
    if (!this.nameMat) return;
    if (this.nameMat.map) this.nameMat.map.dispose();
    const label = `Lv.${this.level} ${this.name}`;
    this.nameMat.map = createNameplateTexture(label, this.isBoss);
    this.nameMat.needsUpdate = true;
  }

  _buildStunHalo() {
    const geom = new THREE.TorusGeometry(this.bodyRadius * 0.72, 0.06, 5, 14);
    geom.rotateX(Math.PI / 2);
    this.stunHalo = new THREE.Mesh(
      geom,
      new THREE.MeshBasicMaterial({ color: 0xffe066 })
    );
    this.stunHalo.position.y = this.hitHeight * 1.9 + 0.2;
    this.stunHalo.visible = false;
    this.root.add(this.stunHalo);
  }

  _updateHealthBar(playerPos) {
    if (!this.hpBarGroup) return;
    if (this.dead) {
      this.hpBarGroup.visible = false;
      return;
    }

    const dist = playerPos
      ? Math.hypot(playerPos.x - this.position.x, playerPos.z - this.position.z)
      : 999;
    const showRange = this.isBoss ? 34 : 26;
    this.hpBarGroup.visible = dist <= showRange || this.hp < this.maxHp;
    if (!this.hpBarGroup.visible) return;

    if (this.hpFillMesh) {
      const ratio = Math.max(0.001, this.hp / this.maxHp);
      this.hpFillMesh.scale.x = ratio;
      this.hpFillMesh.position.x = -(1 - ratio) * 0.735;
    }
    this.hpBarGroup.lookAt(this.camera.position);
  }

  setRedTelegraphGlow(intensity) {
    if (this.hitFlashTimer > 0) return;
    for (const m of this.glowMaterials) {
      if (intensity > 0.01) {
        m.emissive.setHex(0xff251a);
        m.emissiveIntensity = intensity;
      } else {
        m.emissive.setHex(m.userData.baseEmissive ?? 0x000000);
        m.emissiveIntensity = m.userData.baseEmissiveIntensity ?? 0;
      }
    }
  }

  clearTelegraph() {
    if (this.activeTelegraph) {
      this.activeTelegraph.dispose();
      this.activeTelegraph = null;
    }
    this.setRedTelegraphGlow(0);
  }

  applyStun(duration = 1.5) {
    if (this.dead || this.isBoss) return;
    this.clearTelegraph();
    this.state = 'STUN';
    this.stateTimer = Math.max(this.stateTimer, duration);
  }

  applyFreeze(duration = 1.5) {
    if (this.dead) return false;
    // Bosses freeze briefly (0.9s) so Lv.10 Clear Water feels impactful even on elites!
    const effDuration = this.isBoss ? Math.min(duration, 0.9) : duration;
    this.clearTelegraph();
    this.state = 'FREEZE';
    this.stateTimer = Math.max(this.stateTimer, effDuration);
    if (!this.freezeCrystal) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0x8ef2ff,
        emissive: 0x3ec8e8,
        emissiveIntensity: 0.55,
        flatShading: true,
        transparent: true,
        opacity: 0.46,
        roughness: 0.18,
      });
      const r = Math.max(0.85, this.bodyRadius * 1.38);
      this.freezeCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(r, 0), mat);
      this.freezeCrystal.scale.set(1.0, Math.max(1.2, (this.hitHeight * 1.25) / r), 1.0);
      this.freezeCrystal.position.y = this.hitHeight;
      this.root.add(this.freezeCrystal);
    }
    this.freezeCrystal.visible = true;
    for (const m of this.glowMaterials) {
      m.emissive.setHex(0x4bcfff);
      m.emissiveIntensity = 0.65;
    }
    return true;
  }

  /**
   * Subclass hook for custom damage mitigation / guard / guard-break mechanics.
   * @returns {{ damage: number, guarded: boolean, guardBroken: boolean }}
   */
  resolveIncomingDamage(amount) {
    return { damage: amount, guarded: false, guardBroken: false };
  }

  takeDamage(amount, sourcePos, knockbackPower, meta = null) {
    if (this.dead) return false;

    this.aiTier = 'active';
    this.root.visible = true;

    const resolved = this.resolveIncomingDamage(amount, sourcePos, meta);
    const finalDamage = Math.max(1, Math.round(resolved.damage));
    this.lastDamageInfo = {
      damage: finalDamage,
      guarded: Boolean(resolved.guarded),
      guardBroken: Boolean(resolved.guardBroken),
    };

    this.hp = Math.max(0, Math.round(this.hp - finalDamage));
    this.hitFlashTimer = COMBAT_CONFIG.HIT_FLASH_DURATION;

    const flashHex = resolved.guarded ? 0x8f9ba8 : 0xffffff;
    const flashInt = resolved.guarded ? 0.65 : 0.95;
    for (const m of this.glowMaterials) {
      m.emissive.setHex(flashHex);
      m.emissiveIntensity = flashInt;
    }

    const dx = this.position.x - sourcePos.x;
    const dz = this.position.z - sourcePos.z;
    const len = Math.hypot(dx, dz) || 1;
    const guardKbMult = resolved.guarded ? 0.25 : 1.0;
    const freezeKbMult = this.state === 'FREEZE' ? 0.12 : 1.0;
    const effectiveKb = knockbackPower * (1 - this.poise * 0.72) * guardKbMult * freezeKbMult;
    this.knockbackVel.set((dx / len) * effectiveKb, 0, (dz / len) * effectiveKb);

    if (this.state === 'IDLE') {
      this.state = 'CHASE';
    }

    if (resolved.guardBroken) {
      if (this.freezeCrystal) this.freezeCrystal.visible = false;
      this.applyStun(2.0);
    } else if (
      !resolved.guarded &&
      !this.isBoss &&
      this.state !== 'ACTIVE' &&
      this.state !== 'STUN' &&
      this.state !== 'FREEZE' &&
      this.poise < 0.6
    ) {
      if (this.state !== 'WINDUP' || this.stateTimer < 0.25) {
        this.clearTelegraph();
        this.state = 'STAGGER';
        this.stateTimer = 0.22;
      }
    }

    if (this.hp <= 0) {
      this.die();
      return true;
    }
    return false;
  }

  die() {
    this.dead = true;
    this.state = 'DEAD';
    this.aiTier = 'sleep';
    this.clearTelegraph();
    this.stunHalo.visible = false;
    if (this.freezeCrystal) this.freezeCrystal.visible = false;
    this.root.visible = false;
    this._burstPosTmp.set(this.position.x, this.position.y + this.hitHeight, this.position.z);
    this.vfx.spawnHitBurst(
      this._burstPosTmp,
      this.isBoss ? 0x9ce7f5 : 0xffe4b5,
      this.isBoss ? 24 : 14,
      this.isBoss ? 9.5 : 7.0
    );
  }

  resetForBonfire(worldLevel = null, playerLevel = null) {
    this.clearTelegraph();
    if (worldLevel !== null) {
      this.applyScaling(worldLevel, playerLevel ?? 1, true);
    } else {
      this.hp = this.maxHp;
    }
    this.dead = false;
    this.state = 'IDLE';
    this.aiTier = 'sleep';
    this.tierTimer = 0;
    this.lowDtAccum = 0;
    this.stateTimer = 0;
    this.attackCooldown = 0.5;
    this.hitFlashTimer = 0;
    this.stunHalo.visible = false;
    if (this.freezeCrystal) this.freezeCrystal.visible = false;
    this.knockbackVel.set(0, 0, 0);
    this.position.set(this.spawnX, this.terrain.getHeight(this.spawnX, this.spawnZ), this.spawnZ);
    this.yaw = this.spawnYaw;
    this.root.position.copy(this.position);
    this.root.rotation.y = this.yaw;
    this.root.visible = false;
    this.resetPose();
  }

  resetPose() {
    this.bodyPivot.position.set(0, 0, 0);
    this.bodyPivot.rotation.set(0, 0, 0);
    this.bodyPivot.scale.set(1, 1, 1);
    this.shoulderPivot.rotation.set(0, 0, 0);
    this.weaponPivot.rotation.set(0, 0, 0);
  }

  moveToward(tx, tz, speed, dt) {
    const dx = tx - this.position.x;
    const dz = tz - this.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.05) return 0;

    const targetYaw = Math.atan2(dx, dz);
    this.yaw += wrapAngle(targetYaw - this.yaw) * Math.min(1, dt * 8.5);

    const step = Math.min(dist, speed * dt);
    const resolved = this.collision.resolveHorizontalMove(
      this.position.x,
      this.position.z,
      (dx / dist) * step,
      (dz / dist) * step,
      this.bodyRadius,
      43
    );
    this.position.set(resolved.x, this.terrain.getHeight(resolved.x, resolved.z), resolved.z);
    return dist;
  }

  faceTarget(tx, tz, dt, turnRate = 9) {
    const dx = tx - this.position.x;
    const dz = tz - this.position.z;
    if (dx * dx + dz * dz < 1e-4) return;
    const targetYaw = Math.atan2(dx, dz);
    this.yaw += wrapAngle(targetYaw - this.yaw) * Math.min(1, dt * turnRate);
  }

  isPlayerInCircle(player, cx, cz, radius) {
    const d = Math.hypot(player.position.x - cx, player.position.z - cz);
    return d <= radius + 0.45;
  }

  isPlayerInSector(player, originX, originZ, yaw, radius, arcRad) {
    const dx = player.position.x - originX;
    const dz = player.position.z - originZ;
    const dist = Math.hypot(dx, dz);
    if (dist > radius + 0.45) return false;
    if (dist < 0.8) return true;
    const fwdX = Math.sin(yaw);
    const fwdZ = Math.cos(yaw);
    const dot = (dx * fwdX + dz * fwdZ) / dist;
    const angle = Math.acos(Math.max(-1, Math.min(1, dot)));
    return angle <= arcRad * 0.5 + 0.08;
  }

  isPlayerInRect(player, originX, originZ, yaw, width, length) {
    const dx = player.position.x - originX;
    const dz = player.position.z - originZ;
    const fwd = dx * Math.sin(yaw) + dz * Math.cos(yaw);
    const side = dx * Math.cos(yaw) - dz * Math.sin(yaw);
    return fwd >= -0.4 && fwd <= length + 0.45 && Math.abs(side) <= width * 0.5 + 0.42;
  }

  update(dt, player, onPlayerHitResult) {
    if (this.dead) return;

    const sleepDist = this.isBoss ? 150 : 110;
    const activeDist = this.isBoss ? 70 : 45;
    const sleepDistSq = sleepDist * sleepDist;
    const activeDistSq = activeDist * activeDist;

    // Tier 3 (>110u, Boss >150u): Full AI/render sleep; re-check distance every 0.5s
    if (this.aiTier === 'sleep') {
      this.tierTimer -= dt;
      if (this.tierTimer > 0) return;
      this.tierTimer = 0.5;
      const dx = player.position.x - this.position.x;
      const dz = player.position.z - this.position.z;
      const dSq = dx * dx + dz * dz;
      if (dSq > sleepDistSq) {
        if (this.root.visible) this.root.visible = false;
        if (this.hpBarGroup && this.hpBarGroup.visible) this.hpBarGroup.visible = false;
        return;
      }
      this.root.visible = true;
      this.aiTier = dSq <= activeDistSq ? 'active' : 'low';
      this.lowDtAccum = 0;
    }

    const dxP = player.position.x - this.position.x;
    const dzP = player.position.z - this.position.z;
    const dSqP = dxP * dxP + dzP * dzP;

    if (dSqP > sleepDistSq && this.state !== 'RETURN') {
      this.clearTelegraph();
      this.state = 'IDLE';
      this.aiTier = 'sleep';
      this.tierTimer = 0.5;
      this.root.visible = false;
      if (this.hpBarGroup) this.hpBarGroup.visible = false;
      return;
    }

    // Tier 2 (45~110u): Low-frequency update (0.15s) + hide overhead HP/nameplate
    let stepDt = dt;
    if (dSqP > activeDistSq) {
      this.aiTier = 'low';
      if (!this.root.visible) this.root.visible = true;
      if (this.hpBarGroup && this.hpBarGroup.visible) this.hpBarGroup.visible = false;
      this.lowDtAccum += dt;
      if (this.lowDtAccum < 0.15) return;
      stepDt = this.lowDtAccum;
      this.lowDtAccum = 0;
    } else {
      // Tier 1 (<=45u): Full 60 FPS combat, animation & overhead HP bar
      this.aiTier = 'active';
      if (!this.root.visible) this.root.visible = true;
      this.lowDtAccum = 0;
    }

    this.animTime += stepDt;

    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - stepDt);
      if (this.hitFlashTimer === 0) {
        if (this.state === 'FREEZE') {
          for (const m of this.glowMaterials) {
            m.emissive.setHex(0x4bcfff);
            m.emissiveIntensity = 0.65;
          }
        } else {
          this.setRedTelegraphGlow(this.state === 'WINDUP' ? 0.7 : 0);
        }
      }
    }

    if (this.knockbackVel.lengthSq() > 0.01) {
      const resolved = this.collision.resolveHorizontalMove(
        this.position.x,
        this.position.z,
        this.knockbackVel.x * stepDt,
        this.knockbackVel.z * stepDt,
        this.bodyRadius,
        44
      );
      this.position.set(resolved.x, this.terrain.getHeight(resolved.x, resolved.z), resolved.z);
      this.knockbackVel.multiplyScalar(Math.exp(-9 * stepDt));
    }

    if (this.attackCooldown > 0) {
      const cdDt = !this.handlesOwnTrialTempo ? stepDt / (this.trialCdMult || 1.0) : stepDt;
      this.attackCooldown = Math.max(0, this.attackCooldown - cdDt);
    }

    if (this.state === 'FREEZE') {
      this.stunHalo.visible = false;
      this.stateTimer -= stepDt;
      if (this.freezeCrystal) {
        this.freezeCrystal.visible = true;
        this.freezeCrystal.rotation.y += stepDt * 0.7;
      }
      if (this.stateTimer <= 0) {
        if (this.freezeCrystal) this.freezeCrystal.visible = false;
        this.setRedTelegraphGlow(0);
        this._burstPosTmp.set(this.position.x, this.position.y + this.hitHeight, this.position.z);
        this.vfx.spawnHitBurst(this._burstPosTmp, 0x9ef4ff, 8, 5.2);
        this.state = 'CHASE';
      }
    } else if (this.state === 'STUN') {
      this.stateTimer -= stepDt;
      this.stunHalo.visible = true;
      this.stunHalo.rotation.z += stepDt * 7;
      this.bodyPivot.rotation.z = Math.sin(this.animTime * 18) * 0.12;
      if (this.stateTimer <= 0) {
        this.stunHalo.visible = false;
        this.bodyPivot.rotation.z = 0;
        this.state = 'CHASE';
      }
    } else if (this.state === 'STAGGER') {
      this.stunHalo.visible = false;
      this.stateTimer -= stepDt;
      this.bodyPivot.rotation.x = -0.25 * Math.max(0, this.stateTimer / 0.22);
      if (this.stateTimer <= 0) {
        this.bodyPivot.rotation.x = 0;
        this.state = 'CHASE';
      }
    } else {
      this.stunHalo.visible = false;
      const behaviorDt =
        !this.handlesOwnTrialTempo && this.state === 'WINDUP'
          ? stepDt / (this.trialWindupMult || 1.0)
          : stepDt;
      this.updateBehavior(behaviorDt, player, onPlayerHitResult);
    }

    this.position.y = this.terrain.getHeight(this.position.x, this.position.z);
    this.root.position.copy(this.position);
    this.root.rotation.y = this.yaw;
    if (this.aiTier === 'active') {
      this._updateHealthBar(player.position);
    }
  }

  updateBehavior(dt, player, onPlayerHitResult) {
    const distToPlayer = Math.hypot(
      player.position.x - this.position.x,
      player.position.z - this.position.z
    );
    const distFromSpawn = Math.hypot(
      this.position.x - this.spawnX,
      this.position.z - this.spawnZ
    );

    if (this.state === 'IDLE') {
      this.animateIdle(dt);
      if (!player.dead && distToPlayer <= this.aggroRadius) {
        this.state = 'CHASE';
      }
      return;
    }

    if (this.state === 'RETURN') {
      this.animateChase(dt);
      const dSpawn = this.moveToward(this.spawnX, this.spawnZ, this.moveSpeed * 1.15, dt);
      if (dSpawn < 1.0) {
        this.state = 'IDLE';
        this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.25);
      }
      return;
    }

    if (this.state === 'CHASE') {
      if (player.dead || distFromSpawn > this.leashRadius) {
        this.clearTelegraph();
        this.state = 'RETURN';
        return;
      }
      this.updateChase(dt, player, distToPlayer);
      return;
    }

    if (this.state === 'WINDUP') {
      this.updateWindup(dt, player);
      return;
    }

    if (this.state === 'ACTIVE') {
      this.updateActive(dt, player, onPlayerHitResult);
      return;
    }

    if (this.state === 'RECOVERY') {
      this.updateRecovery(dt);
    }
  }

  animateIdle() {
    this.bodyPivot.position.y = Math.sin(this.animTime * 2.4 + this.spawnX) * 0.04;
  }

  animateChase() {}
  updateChase() {}
  updateWindup() {}
  updateActive() {}
  updateRecovery() {}

  dispose() {
    this.clearTelegraph();
    if (this.nameMat?.map) this.nameMat.map.dispose();
    this.scene.remove(this.root);
  }
}
