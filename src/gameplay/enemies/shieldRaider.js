import * as THREE from 'three';
import { EnemyBase } from '../enemyBase.js';

/**
 * Step 07 New Archetype 2: 방패 약탈자 (Shield Raider)
 * - Front-guard tactical vanguard (drops: raiderMark)
 * - Heavy wooden/iron rectangular tower shield on leftShoulderPivot + short spear on right
 * - GUARD: during IDLE/CHASE, blocks frontal 120-deg normal attacks (-70% damage, grey flash, sparks)
 * - COUNTERPLAY: attack during WINDUP/RECOVERY (shield swung aside), flank behind, or hit with
 *   Faultline Judgment (Q) to trigger instant GUARD BREAK (2.0s stun)!
 * - WINDUP (0.9s): swings shield aside, draws spear back + forward linear thrust telegraph
 * - ACTIVE (0.24s): lunging forward spear thrust
 * - RECOVERY (0.85s): exposed follow-through window
 */
export class ShieldRaiderEnemy extends EnemyBase {
  constructor(spawnCfg, deps) {
    super(
      {
        ...spawnCfg,
        name: '방패 약탈자',
        level: spawnCfg.level ?? 4,
        baseHp: 88,
        baseAtk: 15,
        baseXp: 95,
        drops: { raiderMark: 3 },
        moveSpeed: 3.6,
        aggroRadius: 17,
        attackRange: 3.7,
        bodyRadius: 0.78,
        hitHeight: 1.2,
        poise: 0.55,
      },
      deps
    );

    this.windupDuration = 0.9;
    this.activeDuration = 0.24;
    this.recoveryDuration = 0.85;
    this.thrustWidth = 1.55;
    this.thrustLength = 4.4;
  }

  buildModel() {
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x5c4d44,
      flatShading: true,
      roughness: 0.86,
    });
    const ironMat = new THREE.MeshStandardMaterial({
      color: 0x737d87,
      flatShading: true,
      roughness: 0.45,
      metalness: 0.42,
    });
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0x6b4d34,
      flatShading: true,
      roughness: 0.88,
    });
    const clothMat = new THREE.MeshStandardMaterial({
      color: 0x874338,
      flatShading: true,
      roughness: 0.85,
    });
    this.glowMaterials.push(bodyMat, ironMat, woodMat);

    // Legs
    this.leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.74, 0.3), bodyMat);
    this.leftLeg.position.set(-0.23, 0.37, 0);
    this.bodyPivot.add(this.leftLeg);

    this.rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.74, 0.3), bodyMat);
    this.rightLeg.position.set(0.23, 0.37, 0);
    this.bodyPivot.add(this.rightLeg);

    // Armored torso & crimson shoulder sash
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.92, 0.56), bodyMat);
    torso.position.y = 1.16;
    this.bodyPivot.add(torso);

    const breastplate = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.62, 0.6), ironMat);
    breastplate.position.y = 1.24;
    this.bodyPivot.add(breastplate);

    const sash = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.22, 0.62), clothMat);
    sash.position.y = 0.86;
    this.bodyPivot.add(sash);

    // Iron-crested raider helm
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.48, 0.46), ironMat);
    head.position.set(0, 1.84, 0.02);
    this.bodyPivot.add(head);

    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 0.52), clothMat);
    crest.position.set(0, 2.12, 0.0);
    this.bodyPivot.add(crest);

    // Left Shoulder Pivot -> Large Heavy Rectangular Wood/Iron Shield
    this.leftShoulderPivot = new THREE.Group();
    this.leftShoulderPivot.position.set(-0.56, 1.38, 0.14);
    this.bodyPivot.add(this.leftShoulderPivot);

    const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.6, 0.24), bodyMat);
    leftArm.position.set(0, -0.24, 0.08);
    this.leftShoulderPivot.add(leftArm);

    this.shieldGroup = new THREE.Group();
    this.shieldGroup.position.set(0.32, -0.24, 0.44);
    this.leftShoulderPivot.add(this.shieldGroup);

    const shieldWood = new THREE.Mesh(new THREE.BoxGeometry(1.04, 1.42, 0.13), woodMat);
    this.shieldGroup.add(shieldWood);

    const rimH = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.16, 0.17), ironMat);
    this.shieldGroup.add(rimH);

    const rimV = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.48, 0.17), ironMat);
    this.shieldGroup.add(rimV);

    const bossStud = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), ironMat);
    bossStud.position.z = 0.11;
    this.shieldGroup.add(bossStud);

    // Right Shoulder Pivot -> Arm -> Weapon Pivot -> Short Spear
    this.shoulderPivot.position.set(0.58, 1.42, 0);
    this.bodyPivot.add(this.shoulderPivot);

    const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.64, 0.24), bodyMat);
    rightArm.position.y = -0.26;
    this.shoulderPivot.add(rightArm);

    this.weaponPivot.position.set(0, -0.52, 0.12);
    this.shoulderPivot.add(this.weaponPivot);

    const spearShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.95, 6), woodMat);
    spearShaft.rotation.x = Math.PI / 2;
    spearShaft.position.z = 0.52;
    this.weaponPivot.add(spearShaft);

    const spearTip = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.56, 4), ironMat);
    spearTip.rotation.x = Math.PI / 2;
    spearTip.position.z = 1.66;
    this.weaponPivot.add(spearTip);
  }

  isGuarding() {
    return this.state === 'IDLE' || this.state === 'CHASE';
  }

  /**
   * Frontal 120-deg normal attack mitigation (-70%), bypassed by flanking,
   * windup/recovery openings, skills, or shattered via Faultline Judgment (Q) guard break!
   */
  resolveIncomingDamage(amount, sourcePos, meta) {
    const src = meta?.source || 'normal';

    // Ultimate (Faultline Judgment) shatters guard -> 2.0s stun!
    if (src === 'ultimate') {
      return {
        damage: amount,
        guarded: false,
        guardBroken: true,
      };
    }

    // Only blocks normal attacks while actively guarding from frontal 120-deg arc (half-angle 60 deg -> cos >= 0.5)
    if (this.isGuarding() && src === 'normal' && sourcePos) {
      const dx = sourcePos.x - this.position.x;
      const dz = sourcePos.z - this.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 1e-4) {
        const fwdX = Math.sin(this.yaw);
        const fwdZ = Math.cos(this.yaw);
        const dot = (dx * fwdX + dz * fwdZ) / dist;
        if (dot >= 0.5) {
          return {
            damage: Math.max(1, Math.round(amount * 0.3)),
            guarded: true,
            guardBroken: false,
          };
        }
      }
    }

    return { damage: amount, guarded: false, guardBroken: false };
  }

  resetPose() {
    super.resetPose();
    if (this.leftShoulderPivot) this.leftShoulderPivot.rotation.set(0, 0, 0);
  }

  animateIdle() {
    this.bodyPivot.position.y = Math.sin(this.animTime * 2.2 + this.spawnX) * 0.03;
    // Hold tower shield squared firmly in front of chest
    this.leftShoulderPivot.rotation.set(0, 0.08, 0);
    this.shoulderPivot.rotation.set(-0.2, 0, -0.08);
  }

  animateChase() {
    const s = Math.sin(this.animTime * 6.5);
    this.leftLeg.rotation.x = s * 0.42;
    this.rightLeg.rotation.x = -s * 0.42;
    // Braced defensive advance behind shield
    this.leftShoulderPivot.rotation.set(0, 0.14, 0.04 * s);
    this.shoulderPivot.rotation.set(-0.25 + s * 0.1, 0, -0.1);
  }

  updateChase(dt, player, distToPlayer) {
    this.animateChase();
    if (distToPlayer <= this.attackRange && this.attackCooldown <= 0) {
      this._startWindup(player);
      return;
    }
    this.moveToward(player.position.x, player.position.z, this.moveSpeed, dt);
  }

  _startWindup(player) {
    this.state = 'WINDUP';
    this.stateTimer = 0;
    this.hasAppliedAttackHit = false;
    this.faceTarget(player.position.x, player.position.z, 1, 18);

    this.activeTelegraph = this.vfx.createTelegraph('rect', {
      width: this.thrustWidth,
      length: this.thrustLength,
    });
    this.activeTelegraph.setTransform(this.position.x, this.position.z, this.yaw);
  }

  updateWindup(dt, player) {
    this.stateTimer += dt;
    const p = Math.min(1, this.stateTimer / this.windupDuration);

    if (p < 0.35) {
      this.faceTarget(player.position.x, player.position.z, dt, 4.2);
    }

    // Swing heavy shield wide to the left (exposing chest!) & draw spear back
    this.leftShoulderPivot.rotation.set(0, -1.15 * p, 0.25 * p);
    this.shoulderPivot.rotation.set(-0.45 * p, -0.65 * p, -0.22 * p);
    this.weaponPivot.position.z = 0.12 - 0.55 * p;
    this.bodyPivot.rotation.y = -0.35 * p;
    this.setRedTelegraphGlow(0.35 + p * 0.85);

    if (this.activeTelegraph) {
      this.activeTelegraph.setTransform(this.position.x, this.position.z, this.yaw);
      this.activeTelegraph.setProgress(p);
    }

    if (this.stateTimer >= this.windupDuration) {
      this.state = 'ACTIVE';
      this.stateTimer = 0;
    }
  }

  updateActive(dt, player, onPlayerHitResult) {
    this.stateTimer += dt;
    const p = Math.min(1, this.stateTimer / this.activeDuration);

    // Explosive forward spear thrust
    this.leftShoulderPivot.rotation.set(0, -1.15, 0.2);
    this.shoulderPivot.rotation.set(
      THREE.MathUtils.lerp(-0.45, -0.1, p),
      THREE.MathUtils.lerp(-0.65, 0.45, p),
      -0.12
    );
    this.weaponPivot.position.z = THREE.MathUtils.lerp(-0.43, 0.78, p);
    this.bodyPivot.rotation.y = THREE.MathUtils.lerp(-0.35, 0.36, p);

    const step = 3.6 * dt;
    const resolved = this.collision.resolveHorizontalMove(
      this.position.x,
      this.position.z,
      Math.sin(this.yaw) * step,
      Math.cos(this.yaw) * step,
      this.bodyRadius
    );
    this.position.x = resolved.x;
    this.position.z = resolved.z;

    if (p >= 0.42 && !this.hasAppliedAttackHit) {
      this.hasAppliedAttackHit = true;
      this.clearTelegraph();
      this.vfx.spawnSlashArc(this.position, this.yaw, 3.2, 0, 0xff8a65);

      if (
        this.isPlayerInRect(
          player,
          this.position.x,
          this.position.z,
          this.yaw,
          this.thrustWidth,
          this.thrustLength
        )
      ) {
        const res = player.takeDamage(this.attackDamage, this.position, 8.6);
        if (onPlayerHitResult) onPlayerHitResult(res, this);
      }
    }

    if (this.stateTimer >= this.activeDuration) {
      this.state = 'RECOVERY';
      this.stateTimer = 0;
    }
  }

  updateRecovery(dt) {
    this.stateTimer += dt;
    const p = Math.min(1, this.stateTimer / this.recoveryDuration);

    // Slowly bring shield back to center (vulnerable counterattack window!)
    this.leftShoulderPivot.rotation.y = THREE.MathUtils.lerp(-1.15, 0.08, p);
    this.leftShoulderPivot.rotation.z = THREE.MathUtils.lerp(0.2, 0, p);
    this.shoulderPivot.rotation.y = THREE.MathUtils.lerp(0.45, 0, p);
    this.weaponPivot.position.z = THREE.MathUtils.lerp(0.78, 0.12, p);
    this.bodyPivot.rotation.y = THREE.MathUtils.lerp(0.36, 0, p);

    if (this.stateTimer >= this.recoveryDuration) {
      this.state = 'CHASE';
      this.attackCooldown = 1.0;
    }
  }
}
