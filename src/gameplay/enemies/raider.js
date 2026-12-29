import * as THREE from 'three';
import { EnemyBase } from '../enemyBase.js';

/**
 * East Hill Camp Melee Raider:
 * Hierarchical shoulderPivot -> arm -> weaponPivot -> heavy club rig.
 * WINDUP: raises club high overhead/back + red glow + wide front sector ground telegraph.
 * ACTIVE: sweeping horizontal cleave across the telegraphed sector.
 */
export class RaiderEnemy extends EnemyBase {
  constructor(spawnCfg, deps) {
    super(
      {
        ...spawnCfg,
        name: '언덕 약탈자',
        level: spawnCfg.level ?? 4,
        baseHp: 62,
        baseAtk: 14,
        baseXp: 75,
        drops: { raiderMark: 2 },
        moveSpeed: 4.5,
        aggroRadius: 18,
        attackRange: 3.1,
        bodyRadius: 0.7,
        hitHeight: 1.15,
        poise: 0.35,
      },
      deps
    );
    this.windupDuration = 0.72;
    this.activeDuration = 0.24;
    this.recoveryDuration = 0.72;
    this.attackRadius = 3.5;
    this.attackArcRad = (110 * Math.PI) / 180;
  }

  buildModel() {
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x6b564b,
      flatShading: true,
      roughness: 0.85,
    });
    const maskMat = new THREE.MeshStandardMaterial({
      color: 0xcbc2b0,
      flatShading: true,
      roughness: 0.7,
    });
    const clothMat = new THREE.MeshStandardMaterial({
      color: 0x8f4c3d,
      flatShading: true,
      roughness: 0.85,
    });
    const clubMat = new THREE.MeshStandardMaterial({
      color: 0x5c4330,
      flatShading: true,
      roughness: 0.85,
    });
    const spikeMat = new THREE.MeshStandardMaterial({
      color: 0x9aa3ab,
      flatShading: true,
      roughness: 0.5,
      metalness: 0.3,
    });
    this.glowMaterials.push(bodyMat, maskMat, clubMat, spikeMat);

    // Legs
    this.leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.72, 0.28), bodyMat);
    this.leftLeg.position.set(-0.22, 0.36, 0);
    this.leftLeg.castShadow = true;
    this.bodyPivot.add(this.leftLeg);

    this.rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.72, 0.28), bodyMat);
    this.rightLeg.position.set(0.22, 0.36, 0);
    this.rightLeg.castShadow = true;
    this.bodyPivot.add(this.rightLeg);

    // Broad torso & shoulder cloth
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.88, 0.52), bodyMat);
    torso.position.y = 1.12;
    torso.castShadow = true;
    this.bodyPivot.add(torso);

    const sash = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.26, 0.56), clothMat);
    sash.position.y = 1.36;
    this.bodyPivot.add(sash);

    // Horned tribal mask head
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.44), maskMat);
    head.position.set(0, 1.78, 0.04);
    head.castShadow = true;
    this.bodyPivot.add(head);

    const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.34, 5), maskMat);
    hornL.position.set(-0.24, 2.02, 0.04);
    hornL.rotation.z = 0.45;
    this.bodyPivot.add(hornL);

    const hornR = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.34, 5), maskMat);
    hornR.position.set(0.24, 2.02, 0.04);
    hornR.rotation.z = -0.45;
    this.bodyPivot.add(hornR);

    // Left off-arm
    const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.68, 0.24), bodyMat);
    leftArm.position.set(-0.56, 1.12, 0.08);
    leftArm.castShadow = true;
    this.bodyPivot.add(leftArm);

    // Right Shoulder Pivot -> Arm -> Weapon Pivot -> Heavy Spiked Club
    this.shoulderPivot.position.set(0.56, 1.44, 0);
    this.bodyPivot.add(this.shoulderPivot);

    const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.66, 0.24), bodyMat);
    rightArm.position.y = -0.28;
    rightArm.castShadow = true;
    this.shoulderPivot.add(rightArm);

    this.weaponPivot.position.set(0, -0.58, 0.1);
    this.shoulderPivot.add(this.weaponPivot);

    const clubShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.07, 1.45, 6), clubMat);
    clubShaft.position.y = 0.56;
    clubShaft.castShadow = true;
    this.weaponPivot.add(clubShaft);

    const clubHead = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), spikeMat);
    clubHead.position.y = 1.24;
    clubHead.castShadow = true;
    this.weaponPivot.add(clubHead);

    this.weaponPivot.rotation.x = Math.PI * 0.35;
  }

  animateChase() {
    const s = Math.sin(this.animTime * 8.0);
    this.leftLeg.rotation.x = s * 0.5;
    this.rightLeg.rotation.x = -s * 0.5;
    this.shoulderPivot.rotation.set(-0.2 + s * 0.2, 0, -0.1);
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
    this.faceTarget(player.position.x, player.position.z, 1, 20);

    this.activeTelegraph = this.vfx.createTelegraph('sector', {
      radius: this.attackRadius,
      arcRad: this.attackArcRad,
    });
    this.activeTelegraph.setTransform(this.position.x, this.position.z, this.yaw);
  }

  updateWindup(dt, player) {
    this.stateTimer += dt;
    const p = Math.min(1, this.stateTimer / this.windupDuration);

    // Slight tracking during first 40% of windup, then locks so player can dodge cleanly
    if (p < 0.4) {
      this.faceTarget(player.position.x, player.position.z, dt, 4.5);
    }

    // Dramatically raise weapon arm back & up
    this.shoulderPivot.rotation.set(-2.15 * p, -0.75 * p, -0.55 * p);
    this.bodyPivot.rotation.y = -0.45 * p;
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

    // Sweeping club cleave
    this.shoulderPivot.rotation.set(
      THREE.MathUtils.lerp(-2.15, -0.35, p),
      THREE.MathUtils.lerp(-0.75, 1.35, p),
      -0.3
    );
    this.bodyPivot.rotation.y = THREE.MathUtils.lerp(-0.45, 0.52, p);

    // Small forward step into the swing
    const step = 3.0 * dt;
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
      this.vfx.spawnSlashArc(this.position, this.yaw, this.attackRadius, 0, 0xff8266);

      if (
        this.isPlayerInSector(
          player,
          this.position.x,
          this.position.z,
          this.yaw,
          this.attackRadius,
          this.attackArcRad
        )
      ) {
        const res = player.takeDamage(this.attackDamage, this.position, 8.2);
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
    this.shoulderPivot.rotation.y = THREE.MathUtils.lerp(1.35, 0, p);
    this.shoulderPivot.rotation.x = THREE.MathUtils.lerp(-0.35, -0.15, p);
    this.bodyPivot.rotation.y = THREE.MathUtils.lerp(0.52, 0, p);

    if (this.stateTimer >= this.recoveryDuration) {
      this.state = 'CHASE';
      this.attackCooldown = 0.9;
    }
  }
}
