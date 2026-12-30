import * as THREE from 'three';
import { COMBAT_CONFIG } from '../../config/constants.js';
import { EnemyBase } from '../enemyBase.js';

/**
 * North Cliff Elite Boss — 절벽의 수호자 (Cliff Warden)
 * Imposing hierarchical sentinel knight with 3 distinct, readable, deterministic attack patterns:
 *  0) Wide Greatsword Cleave (130 deg front sector)
 *  1) Overhead Crushing Slam (long frontal rectangle + heavy shockwave)
 *  2) Warden Shockwave Nova (360 deg ring around boss)
 */
export class BossWardenEnemy extends EnemyBase {
  constructor(spawnCfg, deps) {
    super(
      {
        ...spawnCfg,
        name: '절벽의 수호자',
        isBoss: true,
        level: spawnCfg.level ?? 8,
        baseHp: 310,
        baseAtk: 16,
        baseXp: 320,
        drops: { giantCore: 2 },
        moveSpeed: 4.1,
        aggroRadius: 21,
        attackRange: 5.5,
        bodyRadius: 1.28,
        hitHeight: 2.35,
        poise: 0.82,
      },
      deps
    );
    this.patternIndex = 0;
    this.currentAttack = null;
  }

  buildModel() {
    const armorMat = new THREE.MeshStandardMaterial({
      color: 0x4c545e,
      flatShading: true,
      roughness: 0.58,
      metalness: 0.35,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0xa6936c,
      flatShading: true,
      roughness: 0.45,
      metalness: 0.4,
    });
    const cloakMat = new THREE.MeshStandardMaterial({
      color: 0x3b4856,
      flatShading: true,
      roughness: 0.9,
    });
    const bladeMat = new THREE.MeshStandardMaterial({
      color: 0xbcc8d2,
      flatShading: true,
      roughness: 0.32,
      metalness: 0.55,
    });
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x9ce7f5,
      emissive: 0x62bfd4,
      emissiveIntensity: 0.65,
      flatShading: true,
    });
    coreMat.userData.baseEmissive = 0x62bfd4;
    coreMat.userData.baseEmissiveIntensity = 0.65;

    this.glowMaterials.push(armorMat, trimMat, bladeMat, coreMat);

    // Armored legs
    this.leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.45, 0.55), armorMat);
    this.leftLeg.position.set(-0.46, 0.72, 0);
    this.leftLeg.castShadow = true;
    this.bodyPivot.add(this.leftLeg);

    this.rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.45, 0.55), armorMat);
    this.rightLeg.position.set(0.46, 0.72, 0);
    this.rightLeg.castShadow = true;
    this.bodyPivot.add(this.rightLeg);

    // Massive chestplate
    const torso = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.65, 1.05), armorMat);
    torso.position.y = 2.22;
    torso.castShadow = true;
    this.bodyPivot.add(torso);

    const chestCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), coreMat);
    chestCore.position.set(0, 2.35, 0.54);
    this.bodyPivot.add(chestCore);

    // Pauldrons
    const pauldronL = new THREE.Mesh(new THREE.DodecahedronGeometry(0.58, 0), trimMat);
    pauldronL.position.set(-1.12, 2.86, 0);
    pauldronL.castShadow = true;
    this.bodyPivot.add(pauldronL);

    const pauldronR = new THREE.Mesh(new THREE.DodecahedronGeometry(0.58, 0), trimMat);
    pauldronR.position.set(1.12, 2.86, 0);
    pauldronR.castShadow = true;
    this.bodyPivot.add(pauldronR);

    // Tattered royal cloak
    const cloak = new THREE.Mesh(new THREE.BoxGeometry(1.55, 2.15, 0.16), cloakMat);
    cloak.position.set(0, 1.85, -0.62);
    cloak.rotation.x = 0.14;
    cloak.castShadow = true;
    this.bodyPivot.add(cloak);

    // Horned sentinel helmet
    const helm = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.85, 0.78), armorMat);
    helm.position.y = 3.46;
    helm.castShadow = true;
    this.bodyPivot.add(helm);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.16, 0.14), coreMat);
    visor.position.set(0, 3.48, 0.36);
    this.bodyPivot.add(visor);

    const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.82, 5), trimMat);
    hornL.position.set(-0.46, 3.96, 0);
    hornL.rotation.z = 0.42;
    this.bodyPivot.add(hornL);

    const hornR = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.82, 5), trimMat);
    hornR.position.set(0.46, 3.96, 0);
    hornR.rotation.z = -0.42;
    this.bodyPivot.add(hornR);

    // Left armored arm
    const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.44, 1.38, 0.44), armorMat);
    leftArm.position.set(-1.16, 2.12, 0.15);
    leftArm.castShadow = true;
    this.bodyPivot.add(leftArm);

    // Right Shoulder Pivot -> Arm -> Weapon Pivot -> Giant Greatsword
    this.shoulderPivot.position.set(1.16, 2.75, 0);
    this.bodyPivot.add(this.shoulderPivot);

    const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.44, 1.35, 0.44), armorMat);
    rightArm.position.y = -0.58;
    rightArm.castShadow = true;
    this.shoulderPivot.add(rightArm);

    this.weaponPivot.position.set(0, -1.18, 0.24);
    this.shoulderPivot.add(this.weaponPivot);

    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.8, 6), trimMat);
    hilt.position.y = -0.15;
    this.weaponPivot.add(hilt);

    const crossguard = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.2, 0.24), trimMat);
    crossguard.position.y = 0.3;
    this.weaponPivot.add(crossguard);

    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.55, 0.12), bladeMat);
    blade.position.y = 2.15;
    blade.castShadow = true;
    this.weaponPivot.add(blade);

    this.weaponPivot.rotation.x = Math.PI * 0.4;
  }

  isEngaged() {
    return !this.dead && this.state !== 'IDLE' && this.state !== 'RETURN';
  }

  animateChase() {
    const s = Math.sin(this.animTime * 5.2);
    this.leftLeg.rotation.x = s * 0.42;
    this.rightLeg.rotation.x = -s * 0.42;
    this.shoulderPivot.rotation.set(-0.2 + s * 0.12, 0, -0.15);
  }

  updateChase(dt, player, distToPlayer) {
    this.animateChase();
    if (distToPlayer <= this.attackRange && this.attackCooldown <= 0) {
      this._startNextPattern(player, distToPlayer);
      return;
    }
    this.moveToward(player.position.x, player.position.z, this.moveSpeed, dt);
  }

  _startNextPattern(player, distToPlayer) {
    // Deterministic readable pattern cycle (with close-range nova if player hugs closely on cycle 2)
    const idx = this.patternIndex % 3;
    this.patternIndex += 1;

    this.state = 'WINDUP';
    this.stateTimer = 0;
    this.hasAppliedAttackHit = false;
    this.faceTarget(player.position.x, player.position.z, 1, 20);

    if (idx === 0) {
      this.currentAttack = {
        type: 'cleave',
        windup: 0.86,
        active: 0.28,
        recovery: 0.82,
        damage: this.getScaledAttackDamage(0.92),
        radius: 5.8,
        arcRad: (132 * Math.PI) / 180,
      };
      this.activeTelegraph = this.vfx.createTelegraph('sector', {
        radius: this.currentAttack.radius,
        arcRad: this.currentAttack.arcRad,
      });
      this.activeTelegraph.setTransform(this.position.x, this.position.z, this.yaw);
    } else if (idx === 1 || distToPlayer > 4.2) {
      this.currentAttack = {
        type: 'slam',
        windup: 0.96,
        active: 0.28,
        recovery: 0.98,
        damage: this.getScaledAttackDamage(1.12),
        width: 3.1,
        length: 7.4,
      };
      this.activeTelegraph = this.vfx.createTelegraph('rect', {
        width: this.currentAttack.width,
        length: this.currentAttack.length,
      });
      this.activeTelegraph.setTransform(this.position.x, this.position.z, this.yaw);
    } else {
      this.currentAttack = {
        type: 'nova',
        windup: 1.05,
        active: 0.3,
        recovery: 1.05,
        damage: this.getScaledAttackDamage(1.0),
        radius: 5.7,
      };
      this.activeTelegraph = this.vfx.createTelegraph('circle', {
        radius: this.currentAttack.radius,
      });
      this.activeTelegraph.setTransform(this.position.x, this.position.z, 0);
    }
  }

  updateWindup(dt, player) {
    const atk = this.currentAttack;
    this.stateTimer += dt;
    const p = Math.min(1, this.stateTimer / atk.windup);

    // Track gently only during initial 32% of windup, then lock direction fairly
    if (p < 0.32 && atk.type !== 'nova') {
      this.faceTarget(player.position.x, player.position.z, dt, 3.6);
    }

    if (atk.type === 'cleave') {
      this.shoulderPivot.rotation.set(-1.35 * p, -1.15 * p, -0.75 * p);
      this.bodyPivot.rotation.y = -0.58 * p;
    } else if (atk.type === 'slam') {
      this.shoulderPivot.rotation.set(-2.65 * p, 0, -0.2 * p);
      this.bodyPivot.rotation.x = -0.18 * p;
    } else {
      // Nova: crouch & charge energy
      this.shoulderPivot.rotation.set(-1.8 * p, 0, -1.1 * p);
      this.bodyPivot.position.y = -0.35 * p;
    }

    this.setRedTelegraphGlow(0.35 + p * 0.9);
    if (this.activeTelegraph) {
      this.activeTelegraph.setTransform(this.position.x, this.position.z, this.yaw);
      this.activeTelegraph.setProgress(p);
    }

    if (this.stateTimer >= atk.windup) {
      this.state = 'ACTIVE';
      this.stateTimer = 0;
    }
  }

  updateActive(dt, player, onPlayerHitResult) {
    const atk = this.currentAttack;
    this.stateTimer += dt;
    const p = Math.min(1, this.stateTimer / atk.active);

    if (atk.type === 'cleave') {
      this.shoulderPivot.rotation.set(
        THREE.MathUtils.lerp(-1.35, -0.45, p),
        THREE.MathUtils.lerp(-1.15, 1.5, p),
        -0.55
      );
      this.bodyPivot.rotation.y = THREE.MathUtils.lerp(-0.58, 0.65, p);
    } else if (atk.type === 'slam') {
      this.shoulderPivot.rotation.set(THREE.MathUtils.lerp(-2.65, 0.35, p), 0, -0.05);
      this.bodyPivot.rotation.x = THREE.MathUtils.lerp(-0.18, 0.24, p);
    } else {
      this.bodyPivot.position.y = THREE.MathUtils.lerp(-0.35, 0, p);
      this.bodyPivot.rotation.y = p * Math.PI * 2;
      this.shoulderPivot.rotation.set(-0.5, 0, -1.25);
    }

    if (p >= 0.42 && !this.hasAppliedAttackHit) {
      this.hasAppliedAttackHit = true;
      this.clearTelegraph();

      let hitPlayer = false;
      if (atk.type === 'cleave') {
        this.vfx.spawnSlashArc(this.position, this.yaw, atk.radius, 0, 0xff785a);
        this.cameraController.addShake(0.22);
        hitPlayer = this.isPlayerInSector(
          player,
          this.position.x,
          this.position.z,
          this.yaw,
          atk.radius,
          atk.arcRad
        );
      } else if (atk.type === 'slam') {
        const impactX = this.position.x + Math.sin(this.yaw) * (atk.length * 0.62);
        const impactZ = this.position.z + Math.cos(this.yaw) * (atk.length * 0.62);
        this.vfx.spawnShockwaveRing(impactX, impactZ, 3.6, 0xff6b4a, 0.38);
        this.cameraController.addShake(COMBAT_CONFIG.HEAVY_HIT_SHAKE);
        hitPlayer = this.isPlayerInRect(
          player,
          this.position.x,
          this.position.z,
          this.yaw,
          atk.width,
          atk.length
        );
      } else {
        this.vfx.spawnShockwaveRing(this.position.x, this.position.z, atk.radius, 0x9ce7f5, 0.42);
        this.cameraController.addShake(COMBAT_CONFIG.HEAVY_HIT_SHAKE);
        hitPlayer = this.isPlayerInCircle(player, this.position.x, this.position.z, atk.radius);
      }

      if (hitPlayer) {
        const res = player.takeDamage(atk.damage, this.position, 11.0);
        if (onPlayerHitResult) onPlayerHitResult(res, this);
      }
    }

    if (this.stateTimer >= atk.active) {
      this.state = 'RECOVERY';
      this.stateTimer = 0;
    }
  }

  updateRecovery(dt) {
    const atk = this.currentAttack;
    this.stateTimer += dt;
    const p = Math.min(1, this.stateTimer / atk.recovery);

    this.bodyPivot.rotation.x = THREE.MathUtils.lerp(this.bodyPivot.rotation.x, 0, p);
    this.bodyPivot.rotation.y = THREE.MathUtils.lerp(this.bodyPivot.rotation.y, 0, p);
    this.shoulderPivot.rotation.x = THREE.MathUtils.lerp(this.shoulderPivot.rotation.x, -0.2, p);
    this.shoulderPivot.rotation.y = THREE.MathUtils.lerp(this.shoulderPivot.rotation.y, 0, p);
    this.shoulderPivot.rotation.z = THREE.MathUtils.lerp(this.shoulderPivot.rotation.z, -0.15, p);

    if (this.stateTimer >= atk.recovery) {
      this.state = 'CHASE';
      this.attackCooldown = 1.05;
    }
  }
}
