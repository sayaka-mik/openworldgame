import * as THREE from 'three';
import {
  COMBAT_CONFIG,
  PLAYER_CONFIG,
  SKILL_ENERGY_CONFIG,
  WORLD_CONFIG,
} from '../config/constants.js';

function flatMat(color, extra = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    flatShading: true,
    roughness: 0.78,
    metalness: 0.08,
    ...extra,
  });
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export class Player {
  constructor(scene, terrain, collision, stats, vfx, cameraController, audio = null) {
    this.scene = scene;
    this.terrain = terrain;
    this.collision = collision;
    this.stats = stats;
    this.vfx = vfx;
    this.cameraController = cameraController;
    this.audio = audio;
    this.skillSystem = null;

    this.hp = this.stats.maxHp;
    this.stamina = PLAYER_CONFIG.MAX_STAMINA;

    this.spawnPoint = new THREE.Vector3(0, 0, 5.2);
    this.position = new THREE.Vector3(0, 0, 5.2);
    this.yaw = Math.PI;
    this.vy = 0;
    this.isGrounded = true;
    this.knockbackVel = new THREE.Vector3();

    this.staminaDelayTimer = 0;
    this.hurtIFrameTimer = 0;
    this.hitFlashTimer = 0;
    this.lastDamageTaken = 0;
    this.dead = false;

    // Dodge roll state
    this.isDodging = false;
    this.dodgeTimer = 0;
    this.dodgeIFrameTimer = 0;
    this.dodgeCooldown = 0;
    this.dodgeDir = new THREE.Vector3(0, 0, -1);

    // Attack state
    this.isAttacking = false;
    this.attackTimer = 0;
    this.attackDuration = PLAYER_CONFIG.ATTACK_BASE_DURATION;
    this.comboIndex = 0;
    this.comboResetTimer = 0;
    this.attackHitTargets = new Set();
    this.attackArcSpawned = false;

    // Skill pose state
    this.skillPoseKind = null;
    this.skillPoseTimer = 0;
    this.skillPoseDuration = 0;

    this.runCycle = 0;
    this.materials = [];
    this.bladeEnchanted = false;

    // Reusable scratch vectors (zero-GC in 60 FPS update loop)
    this._moveDirTmp = new THREE.Vector3();
    this._fwdTmp = new THREE.Vector3();
    this._rightTmp = new THREE.Vector3();
    this._hitPosTmp = new THREE.Vector3();

    this._buildRig();
    this.respawnAt(0, 5.2);
  }

  setSkillSystem(skillSystem) {
    this.skillSystem = skillSystem;
  }

  _buildRig() {
    this.root = new THREE.Group();
    this.bodyGroup = new THREE.Group();
    this.root.add(this.bodyGroup);

    const tunicMat = flatMat(0x4f687a);
    const cloakMat = flatMat(0x3a4d5c);
    const leatherMat = flatMat(0x5c4738);
    const skinMat = flatMat(0xd9b89c);
    this.bladeMat = flatMat(0xcfd8df, { metalness: 0.35, roughness: 0.42 });
    const goldMat = flatMat(0xc7a35a, { metalness: 0.3, roughness: 0.45 });

    this.materials.push(tunicMat, cloakMat, leatherMat, skinMat, goldMat);

    // Legs
    this.leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.72, 0.24), leatherMat);
    this.leftLeg.position.set(-0.18, 0.36, 0);
    this.leftLeg.castShadow = true;
    this.bodyGroup.add(this.leftLeg);

    this.rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.72, 0.24), leatherMat);
    this.rightLeg.position.set(0.18, 0.36, 0);
    this.rightLeg.castShadow = true;
    this.bodyGroup.add(this.rightLeg);

    // Torso
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.78, 0.4), tunicMat);
    torso.position.y = 1.06;
    torso.castShadow = true;
    this.bodyGroup.add(torso);

    // Cloak
    this.cloak = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.72, 0.14), cloakMat);
    this.cloak.position.set(0, 1.0, -0.24);
    this.cloak.rotation.x = 0.14;
    this.cloak.castShadow = true;
    this.bodyGroup.add(this.cloak);

    // Head
    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.26, 0), skinMat);
    head.position.y = 1.66;
    head.castShadow = true;
    this.bodyGroup.add(head);

    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.36, 6), cloakMat);
    hood.position.set(0, 1.82, -0.04);
    hood.rotation.x = -0.18;
    hood.castShadow = true;
    this.bodyGroup.add(hood);

    // Left Shoulder + Buckler
    this.leftShoulderPivot = new THREE.Group();
    this.leftShoulderPivot.position.set(-0.46, 1.34, 0);
    this.bodyGroup.add(this.leftShoulderPivot);

    const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.56, 0.2), tunicMat);
    leftArm.position.y = -0.24;
    leftArm.castShadow = true;
    this.leftShoulderPivot.add(leftArm);

    const buckler = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.1, 7), leatherMat);
    buckler.rotation.z = Math.PI / 2;
    buckler.position.set(-0.14, -0.34, 0.12);
    buckler.castShadow = true;
    this.leftShoulderPivot.add(buckler);

    // Right Shoulder -> Arm -> Weapon Pivot -> Broadsword
    this.rightShoulderPivot = new THREE.Group();
    this.rightShoulderPivot.position.set(0.46, 1.34, 0);
    this.bodyGroup.add(this.rightShoulderPivot);

    const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.56, 0.2), tunicMat);
    rightArm.position.y = -0.24;
    rightArm.castShadow = true;
    this.rightShoulderPivot.add(rightArm);

    this.weaponPivot = new THREE.Group();
    this.weaponPivot.position.set(0, -0.48, 0.12);
    this.rightShoulderPivot.add(this.weaponPivot);

    this.swordGroup = new THREE.Group();
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.32, 6), leatherMat);
    handle.position.y = -0.06;
    this.swordGroup.add(handle);

    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.08, 0.1), goldMat);
    guard.position.y = 0.12;
    this.swordGroup.add(guard);

    this.bladeMesh = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.4, 0.05), this.bladeMat);
    this.bladeMesh.position.y = 0.84;
    this.bladeMesh.castShadow = true;
    this.swordGroup.add(this.bladeMesh);

    this.swordGroup.rotation.x = Math.PI * 0.42;
    this.weaponPivot.add(this.swordGroup);

    // Dodge i-frame visual ring (0.3s invulnerability)
    const ringGeom = new THREE.RingGeometry(0.58, 0.78, 20);
    ringGeom.rotateX(-Math.PI / 2);
    this.iframeRingMat = new THREE.MeshBasicMaterial({
      color: 0xa6f0ff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.iframeRing = new THREE.Mesh(ringGeom, this.iframeRingMat);
    this.iframeRing.position.y = 0.12;
    this.iframeRing.visible = false;
    this.root.add(this.iframeRing);

    this.scene.add(this.root);
  }

  setWeaponEnchantVisual(active) {
    if (this.hitFlashTimer > 0) return;
    this.bladeEnchanted = active;
    if (active) {
      this.bladeMat.emissive.setHex(0x6be8ff);
      this.bladeMat.emissiveIntensity = 0.95;
    } else {
      this.bladeMat.emissive.setHex(0x000000);
      this.bladeMat.emissiveIntensity = 0;
    }
  }

  triggerSkillPose(kind, duration) {
    this.isAttacking = false;
    this.isDodging = false;
    this.skillPoseKind = kind;
    this.skillPoseTimer = duration;
    this.skillPoseDuration = duration;
  }

  onLevelUp(hpDelta) {
    if (hpDelta > 0) {
      this.hp = Math.min(this.stats.maxHp, this.hp + hpDelta);
    }
    this.vfx.spawnHealBurst(this.position, 0xf2d179, 0xfff6cc, 18);
  }

  setSpawnPoint(x, z) {
    this.spawnPoint.set(x, this.terrain.getHeight(x, z), z);
  }

  respawnAt(x, z) {
    this.dead = false;
    this.hp = this.stats.maxHp;
    this.stamina = PLAYER_CONFIG.MAX_STAMINA;
    this.isDodging = false;
    this.isAttacking = false;
    this.skillPoseTimer = 0;
    this.dodgeIFrameTimer = 0;
    this.hurtIFrameTimer = 0.6;
    this.vy = 0;
    this.isGrounded = true;
    this.knockbackVel.set(0, 0, 0);
    this.position.set(x, this.terrain.getHeight(x, z), z);
    this.root.position.copy(this.position);
    this.bodyGroup.rotation.set(0, 0, 0);
  }

  restAtBonfire(bonfirePos) {
    this.hp = this.stats.maxHp;
    this.stamina = PLAYER_CONFIG.MAX_STAMINA;
    this.setSpawnPoint(bonfirePos.x, bonfirePos.z + 4.4);
    this.vfx.spawnHealBurst(this.position, 0xf0ad5b, 0xffe4a8, 14);
  }

  isInvulnerable() {
    return this.dodgeIFrameTimer > 0 || this.hurtIFrameTimer > 0 || this.dead;
  }

  tryAttack(enemies = []) {
    if (this.dead || this.isDodging || this.isAttacking || this.skillPoseTimer > 0) return false;
    if (this.stamina < PLAYER_CONFIG.ATTACK_STAMINA_COST * 0.5) return false;

    this.stamina = Math.max(0, this.stamina - PLAYER_CONFIG.ATTACK_STAMINA_COST);
    this.staminaDelayTimer = PLAYER_CONFIG.STAMINA_REGEN_DELAY;

    this.isAttacking = true;
    this.attackTimer = 0;
    this.attackDuration = PLAYER_CONFIG.ATTACK_BASE_DURATION / PLAYER_CONFIG.ATTACK_SPEED_MULT;
    this.attackHitTargets.clear();
    this.attackArcSpawned = false;
    this.comboIndex = this.comboResetTimer > 0 ? (this.comboIndex + 1) % 2 : 0;
    this.comboResetTimer = 0.85;

    // Target-priority auto-aim: prefer nearby enemy within 6.2u over raw camera forward
    const camForward = this.cameraController.getForwardXZ();
    const target = this._findMeleeTarget(enemies, camForward, 6.2);
    if (target) {
      const dx = target.position.x - this.position.x;
      const dz = target.position.z - this.position.z;
      this.yaw = Math.atan2(dx, dz);
      this.attackTarget = target;
    } else {
      this.yaw = Math.atan2(camForward.x, camForward.z);
      this.attackTarget = null;
    }

    if (this.audio) this.audio.playSwing(this.comboIndex);
    return true;
  }

  _findMeleeTarget(enemies, camForward, maxRange) {
    let best = null;
    let bestScore = Infinity;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.dead) continue;
      const dx = e.position.x - this.position.x;
      const dz = e.position.z - this.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > maxRange + e.bodyRadius) continue;
      const dot = dist > 1e-4 ? (dx * camForward.x + dz * camForward.z) / dist : 1;
      // Strongly prioritize close targets; light tie-breaker toward camera facing
      const score = dist + (1 - dot) * 1.15;
      if (score < bestScore) {
        bestScore = score;
        best = e;
      }
    }
    return best;
  }

  tryJump() {
    if (this.dead || !this.isGrounded || this.isDodging || this.skillPoseTimer > 0) return false;
    if (this.isAttacking) {
      const progress = this.attackTimer / this.attackDuration;
      if (progress < PLAYER_CONFIG.ATTACK_ACTIVE_END) return false;
      this.isAttacking = false;
    }
    this.vy = PLAYER_CONFIG.JUMP_VELOCITY;
    this.isGrounded = false;
    if (this.audio) this.audio.playJump();
    return true;
  }

  tryDodge(inputMoveDir) {
    if (this.dead || !this.isGrounded || this.isDodging || this.dodgeCooldown > 0) return false;
    if (this.stamina < PLAYER_CONFIG.DODGE_STAMINA_COST * 0.55) return false;

    if (this.isAttacking) {
      const progress = this.attackTimer / this.attackDuration;
      if (progress < PLAYER_CONFIG.ATTACK_ACTIVE_END) return false;
      this.isAttacking = false;
    }
    this.skillPoseTimer = 0;

    this.stamina = Math.max(0, this.stamina - PLAYER_CONFIG.DODGE_STAMINA_COST);
    this.staminaDelayTimer = PLAYER_CONFIG.STAMINA_REGEN_DELAY;

    if (inputMoveDir.lengthSq() > 0.01) {
      this.dodgeDir.copy(inputMoveDir).normalize();
    } else {
      this.dodgeDir.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)).normalize();
    }

    this.yaw = Math.atan2(this.dodgeDir.x, this.dodgeDir.z);
    this.isDodging = true;
    this.dodgeTimer = 0;
    this.dodgeIFrameTimer = PLAYER_CONFIG.DODGE_IFRAMES;
    this.dodgeCooldown = PLAYER_CONFIG.DODGE_DURATION + PLAYER_CONFIG.DODGE_COOLDOWN;
    if (this.audio) this.audio.playDodge();
    return true;
  }

  takeDamage(rawAmount, sourcePos, knockback = 6.5) {
    if (this.dead) return 'dead';
    if (this.dodgeIFrameTimer > 0) return 'dodged';
    if (this.hurtIFrameTimer > 0) return 'invuln';

    const drMult = this.skillSystem ? this.skillSystem.getIncomingDamageMultiplier() : 1.0;
    const finalDmg = Math.max(1, Math.round(rawAmount * drMult));
    this.lastDamageTaken = finalDmg;

    this.hp = Math.max(0, Math.round(this.hp - finalDmg));
    this.hurtIFrameTimer = PLAYER_CONFIG.HURT_IFRAMES;
    this.hitFlashTimer = COMBAT_CONFIG.HIT_FLASH_DURATION;

    if (sourcePos) {
      const dx = this.position.x - sourcePos.x;
      const dz = this.position.z - sourcePos.z;
      const len = Math.hypot(dx, dz) || 1;
      this.knockbackVel.set((dx / len) * knockback, 0, (dz / len) * knockback);
    }

    this.vfx.triggerHitstop(COMBAT_CONFIG.HITSTOP_DURATION);
    this.cameraController.addShake(COMBAT_CONFIG.PLAYER_HURT_SHAKE);
    this._hitPosTmp.set(this.position.x, this.position.y + 1.1, this.position.z);
    this.vfx.spawnHitBurst(this._hitPosTmp, 0xff756b, 10, 6.0);

    if (this.hp <= 0) {
      this.dead = true;
      this.isAttacking = false;
      this.isDodging = false;
      this.skillPoseTimer = 0;
      return 'killed';
    }
    return 'hit';
  }

  update(dt, input, enemies, onEnemyHit) {
    if (this.dodgeCooldown > 0) this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    if (this.dodgeIFrameTimer > 0) this.dodgeIFrameTimer = Math.max(0, this.dodgeIFrameTimer - dt);
    if (this.hurtIFrameTimer > 0) this.hurtIFrameTimer = Math.max(0, this.hurtIFrameTimer - dt);
    if (this.comboResetTimer > 0) this.comboResetTimer = Math.max(0, this.comboResetTimer - dt);

    // Hit flash material update
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
      const active = this.hitFlashTimer > 0;
      for (const m of this.materials) {
        m.emissive.setHex(active ? 0xffffff : 0x000000);
        m.emissiveIntensity = active ? 0.85 : 0;
      }
      if (!active) {
        this.setWeaponEnchantVisual(this.bladeEnchanted);
      } else {
        this.bladeMat.emissive.setHex(0xffffff);
        this.bladeMat.emissiveIntensity = 0.85;
      }
    }

    // Stamina regen (fixed 100 max, 30/s)
    if (this.staminaDelayTimer > 0) {
      this.staminaDelayTimer = Math.max(0, this.staminaDelayTimer - dt);
    } else if (!this.isDodging && !this.isAttacking && !this.dead) {
      this.stamina = Math.min(
        PLAYER_CONFIG.MAX_STAMINA,
        this.stamina + PLAYER_CONFIG.STAMINA_REGEN * dt
      );
    }

    if (this.dead) {
      this.bodyGroup.rotation.x = THREE.MathUtils.lerp(
        this.bodyGroup.rotation.x,
        -Math.PI * 0.48,
        dt * 8
      );
      this.iframeRing.visible = false;
      return;
    }

    const forward = this.cameraController.getForwardXZ(this._fwdTmp);
    const right = this.cameraController.getRightXZ(this._rightTmp);
    const moveDir = this._moveDirTmp.set(0, 0, 0);
    if (input.forward) moveDir.add(forward);
    if (input.backward) moveDir.sub(forward);
    if (input.right) moveDir.add(right);
    if (input.left) moveDir.sub(right);
    if (input.analogX || input.analogY) {
      moveDir.addScaledVector(right, input.analogX || 0);
      moveDir.addScaledVector(forward, input.analogY || 0);
    }
    const moveMag = Math.min(1, moveDir.length());
    if (moveMag > 0.001) moveDir.divideScalar(moveDir.length());

    let dx = this.knockbackVel.x * dt;
    let dz = this.knockbackVel.z * dt;
    this.knockbackVel.multiplyScalar(Math.exp(-10 * dt));

    if (this.skillPoseTimer > 0) {
      this.skillPoseTimer = Math.max(0, this.skillPoseTimer - dt);
      const p = 1 - this.skillPoseTimer / Math.max(0.01, this.skillPoseDuration);
      if (this.skillPoseKind === 'judgment') {
        // Grounded dramatic downward sword slam (zero jumping)
        this.bodyGroup.position.y = 0;
        this.bodyGroup.rotation.x = p < 0.45 ? 0.28 : THREE.MathUtils.lerp(0.28, 0, (p - 0.45) / 0.55);
        this.rightShoulderPivot.rotation.set(
          p < 0.2 ? -2.4 : THREE.MathUtils.lerp(0.55, -0.15, (p - 0.2) / 0.8),
          0,
          -0.15
        );
      } else {
        // Flash Sever arrival follow-through cleave
        this.bodyGroup.rotation.y = THREE.MathUtils.lerp(0.65, 0, p);
        this.rightShoulderPivot.rotation.set(-0.4, THREE.MathUtils.lerp(1.4, 0, p), -0.35);
      }
    } else if (this.isDodging) {
      this.dodgeTimer += dt;
      const t = this.dodgeTimer / PLAYER_CONFIG.DODGE_DURATION;
      const speedCurve = t < 0.72 ? 1.0 : Math.max(0.2, 1 - (t - 0.72) / 0.28);
      dx += this.dodgeDir.x * PLAYER_CONFIG.DODGE_SPEED * speedCurve * dt;
      dz += this.dodgeDir.z * PLAYER_CONFIG.DODGE_SPEED * speedCurve * dt;

      this.bodyGroup.rotation.x = t * Math.PI * 2;
      this.bodyGroup.position.y = Math.sin(t * Math.PI) * 0.32;

      if (this.dodgeTimer >= PLAYER_CONFIG.DODGE_DURATION) {
        this.isDodging = false;
        this.bodyGroup.rotation.x = 0;
        this.bodyGroup.position.y = 0;
      }
    } else if (this.isAttacking) {
      this.attackTimer += dt;
      const progress = Math.min(1, this.attackTimer / this.attackDuration);
      // Softly track melee target during windup and close short gap cleanly
      let lungeSpeed = progress < PLAYER_CONFIG.ATTACK_ACTIVE_END ? 3.4 : 0.4;
      if (this.attackTarget && !this.attackTarget.dead && progress < PLAYER_CONFIG.ATTACK_ACTIVE_END) {
        const tx = this.attackTarget.position.x - this.position.x;
        const tz = this.attackTarget.position.z - this.position.z;
        const tDist = Math.hypot(tx, tz);
        if (tDist > 0.1) this.yaw = Math.atan2(tx, tz);
        if (tDist > 2.0 && tDist < 5.8) lungeSpeed = 6.2;
        else if (tDist <= this.attackTarget.bodyRadius + 1.1) lungeSpeed = 0.6;
      }
      dx += Math.sin(this.yaw) * lungeSpeed * dt;
      dz += Math.cos(this.yaw) * lungeSpeed * dt;

      this._animateAttackSwing(progress);

      if (
        progress >= PLAYER_CONFIG.ATTACK_WINDUP_END &&
        progress <= PLAYER_CONFIG.ATTACK_ACTIVE_END
      ) {
        if (!this.attackArcSpawned) {
          this.attackArcSpawned = true;
          const arcColor = this.skillSystem?.isCrimsonActive()
            ? 0xff7070
            : this.skillSystem?.isEnchanted()
              ? 0x9cf0ff
              : 0xe8f6ff;
          this.vfx.spawnSlashArc(
            this.position,
            this.yaw,
            PLAYER_CONFIG.WEAPON_REACH,
            this.comboIndex,
            arcColor
          );
        }
        this._checkAttackHits(enemies, onEnemyHit);
      }

      if (this.attackTimer >= this.attackDuration) {
        this.isAttacking = false;
      }
    } else {
      if (moveMag > 0.001) {
        const speedFactor = 0.45 + 0.55 * moveMag;
        dx += moveDir.x * PLAYER_CONFIG.MOVE_SPEED * speedFactor * dt;
        dz += moveDir.z * PLAYER_CONFIG.MOVE_SPEED * speedFactor * dt;

        const targetYaw = Math.atan2(moveDir.x, moveDir.z);
        const diff = wrapAngle(targetYaw - this.yaw);
        this.yaw += diff * Math.min(1, dt * 14);

        this.runCycle += dt * (PLAYER_CONFIG.MOVE_SPEED * 1.45);
        const swing = Math.sin(this.runCycle);
        this.leftLeg.rotation.x = swing * 0.55;
        this.rightLeg.rotation.x = -swing * 0.55;
        this.leftShoulderPivot.rotation.x = -swing * 0.35;
        this.rightShoulderPivot.rotation.set(swing * 0.25 - 0.15, 0, -0.1);
        this.weaponPivot.rotation.set(0, 0, 0);
        this.bodyGroup.position.y = Math.abs(Math.cos(this.runCycle)) * 0.08;
        this.cloak.rotation.x = 0.28 + Math.abs(swing) * 0.12;
      } else {
        const idleLerp = Math.min(1, dt * 10);
        this.leftLeg.rotation.x *= 1 - idleLerp;
        this.rightLeg.rotation.x *= 1 - idleLerp;
        this.leftShoulderPivot.rotation.x *= 1 - idleLerp;
        this.rightShoulderPivot.rotation.x = THREE.MathUtils.lerp(
          this.rightShoulderPivot.rotation.x,
          -0.15,
          idleLerp
        );
        this.rightShoulderPivot.rotation.y *= 1 - idleLerp;
        this.rightShoulderPivot.rotation.z = THREE.MathUtils.lerp(
          this.rightShoulderPivot.rotation.z,
          -0.12,
          idleLerp
        );
        this.weaponPivot.rotation.set(0, 0, 0);
        this.bodyGroup.position.y = Math.sin(performance.now() * 0.003) * 0.03;
        this.cloak.rotation.x = 0.14;
      }
      this.bodyGroup.rotation.x = 0;
      this.bodyGroup.rotation.y = 0;
    }

    const resolved = this.collision.resolveHorizontalMove(
      this.position.x,
      this.position.z,
      dx,
      dz,
      PLAYER_CONFIG.RADIUS
    );

    let px = resolved.x;
    let pz = resolved.z;
    if (!this.isDodging) {
      for (const enemy of enemies) {
        if (enemy.dead) continue;
        const ox = px - enemy.position.x;
        const oz = pz - enemy.position.z;
        const minDist = PLAYER_CONFIG.RADIUS + enemy.bodyRadius;
        const dSq = ox * ox + oz * oz;
        if (dSq < minDist * minDist && dSq > 1e-6) {
          const d = Math.sqrt(dSq);
          const push = (minDist - d) * 0.6;
          px += (ox / d) * push;
          pz += (oz / d) * push;
        }
      }
    }

    const groundY = this.terrain.getHeight(px, pz);
    if (!this.isGrounded) {
      this.vy -= WORLD_CONFIG.GRAVITY * dt;
      let nextY = this.position.y + this.vy * dt;
      if (nextY <= groundY) {
        nextY = groundY;
        this.vy = 0;
        this.isGrounded = true;
      }
      this.position.set(px, nextY, pz);
      // Mid-air pose: tucked legs & raised cloak
      if (!this.isAttacking && this.skillPoseTimer <= 0) {
        this.leftLeg.rotation.x = 0.32;
        this.rightLeg.rotation.x = -0.25;
        this.cloak.rotation.x = 0.45;
      }
    } else if (groundY < this.position.y - 0.85) {
      // Stepped off a steep ledge -> fall smoothly
      this.isGrounded = false;
      this.vy = 0;
      this.position.set(px, this.position.y, pz);
    } else {
      this.position.set(px, groundY, pz);
    }

    this.root.position.copy(this.position);
    this.root.rotation.y = this.yaw;

    this.iframeRing.visible = this.dodgeIFrameTimer > 0;
    if (this.iframeRing.visible) {
      this.iframeRing.rotation.z += dt * 8;
      this.iframeRingMat.opacity = (this.dodgeIFrameTimer / PLAYER_CONFIG.DODGE_IFRAMES) * 0.85;
    }
  }

  _animateAttackSwing(progress) {
    const dir = this.comboIndex % 2 === 0 ? 1 : -1;
    if (progress < PLAYER_CONFIG.ATTACK_WINDUP_END) {
      const t = progress / PLAYER_CONFIG.ATTACK_WINDUP_END;
      this.rightShoulderPivot.rotation.set(-0.95 * t, -0.9 * dir * t, -0.45 * dir * t);
      this.bodyGroup.rotation.y = -0.25 * dir * t;
    } else if (progress < PLAYER_CONFIG.ATTACK_ACTIVE_END) {
      const t =
        (progress - PLAYER_CONFIG.ATTACK_WINDUP_END) /
        (PLAYER_CONFIG.ATTACK_ACTIVE_END - PLAYER_CONFIG.ATTACK_WINDUP_END);
      const swingYaw = THREE.MathUtils.lerp(-0.9 * dir, 1.35 * dir, t);
      this.rightShoulderPivot.rotation.set(-0.65 + t * 0.55, swingYaw, -0.35 * dir);
      this.weaponPivot.rotation.set(0.35 * t, 0, 0);
      this.bodyGroup.rotation.y = THREE.MathUtils.lerp(-0.25 * dir, 0.38 * dir, t);
    } else {
      const t = (progress - PLAYER_CONFIG.ATTACK_ACTIVE_END) / (1 - PLAYER_CONFIG.ATTACK_ACTIVE_END);
      this.rightShoulderPivot.rotation.y = THREE.MathUtils.lerp(1.35 * dir, 0, t);
      this.rightShoulderPivot.rotation.x = THREE.MathUtils.lerp(-0.1, -0.15, t);
      this.bodyGroup.rotation.y = THREE.MathUtils.lerp(0.38 * dir, 0, t);
    }
  }

  _checkAttackHits(enemies, onEnemyHit) {
    const reach = PLAYER_CONFIG.WEAPON_REACH;
    const halfArcRad = ((PLAYER_CONFIG.ATTACK_ARC_DEG * 0.5) * Math.PI) / 180;
    const fwdX = Math.sin(this.yaw);
    const fwdZ = Math.cos(this.yaw);

    const dmgMult = this.skillSystem ? this.skillSystem.getDamageMultiplier(true) : 1.0;
    const finalDamage = Math.round(this.stats.baseAtk * dmgMult);

    for (const enemy of enemies) {
      if (enemy.dead || this.attackHitTargets.has(enemy)) continue;
      const dx = enemy.position.x - this.position.x;
      const dz = enemy.position.z - this.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > reach + enemy.bodyRadius) continue;

      const dot = dist > 1e-4 ? (dx * fwdX + dz * fwdZ) / dist : 1;
      const angle = Math.acos(Math.max(-1, Math.min(1, dot)));
      if (angle > halfArcRad && dist > 1.1) continue;

      this.attackHitTargets.add(enemy);
      const killed = enemy.takeDamage(
        finalDamage,
        this.position,
        PLAYER_CONFIG.KNOCKBACK_POWER,
        { source: 'normal' }
      );
      const dmgInfo = enemy.lastDamageInfo || { damage: finalDamage, guarded: false, guardBroken: false };

      if (this.skillSystem) {
        this.skillSystem.addEnergy(SKILL_ENERGY_CONFIG.ON_NORMAL_HIT);
        this.skillSystem.applyCrimsonSelfDrain(this);
      }

      this.vfx.triggerHitstop(dmgInfo.guarded ? COMBAT_CONFIG.HITSTOP_DURATION * 0.6 : COMBAT_CONFIG.HITSTOP_DURATION);
      if (this.audio) this.audio.playHit(enemy.isBoss);
      this.cameraController.addShake(
        dmgInfo.guarded
          ? COMBAT_CONFIG.LIGHT_HIT_SHAKE * 0.55
          : enemy.isBoss
            ? COMBAT_CONFIG.LIGHT_HIT_SHAKE * 1.25
            : COMBAT_CONFIG.LIGHT_HIT_SHAKE
      );
      const sparkColor = dmgInfo.guarded
        ? 0xc4d0dc
        : this.skillSystem?.isCrimsonActive()
          ? 0xff7a7a
          : this.skillSystem?.isEnchanted()
            ? 0x9cf0ff
            : 0xfff2cc;
      this._hitPosTmp.set(enemy.position.x, enemy.position.y + enemy.hitHeight, enemy.position.z);
      this.vfx.spawnHitBurst(this._hitPosTmp, sparkColor, dmgInfo.guarded ? 7 : 11, dmgInfo.guarded ? 5.2 : 6.8);

      if (onEnemyHit) onEnemyHit(enemy, killed, 'normal', dmgInfo.damage, dmgInfo);
    }
  }
}
