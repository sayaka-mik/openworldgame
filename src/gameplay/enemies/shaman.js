import * as THREE from 'three';
import { EnemyBase } from '../enemyBase.js';

/**
 * East Hill Camp Shaman (Ranged/Support Caster):
 * Hierarchical shoulderPivot -> staff -> glowing crystal head.
 * WINDUP: raises staff skyward + red glow + target circle telegraph painted at player's locked ground spot.
 * ACTIVE: fires glowing orb onto the target circle, triggering a clear burst AoE!
 */
export class ShamanEnemy extends EnemyBase {
  constructor(spawnCfg, deps) {
    super(
      {
        ...spawnCfg,
        name: '바람언덕 샤먼',
        level: spawnCfg.level ?? 4,
        baseHp: 48,
        baseAtk: 15,
        baseXp: 95,
        drops: { raiderMark: 3 },
        moveSpeed: 3.4,
        aggroRadius: 21,
        attackRange: 15.5,
        bodyRadius: 0.62,
        hitHeight: 1.18,
        poise: 0.12,
      },
      deps
    );
    this.preferredMinDist = 7.5;
    this.windupDuration = 1.05;
    this.activeDuration = 0.34;
    this.recoveryDuration = 0.95;
    this.blastRadius = 2.65;
    this.targetSpot = new THREE.Vector3();
    this.projectileMesh = null;
    this.projectileStart = new THREE.Vector3();
  }

  buildModel() {
    const robeMat = new THREE.MeshStandardMaterial({
      color: 0x455a64,
      flatShading: true,
      roughness: 0.88,
    });
    const mantleMat = new THREE.MeshStandardMaterial({
      color: 0x795264,
      flatShading: true,
      roughness: 0.8,
    });
    const maskMat = new THREE.MeshStandardMaterial({
      color: 0xd9d2c3,
      flatShading: true,
      roughness: 0.7,
    });
    const staffMat = new THREE.MeshStandardMaterial({
      color: 0x5c4738,
      flatShading: true,
    });
    const orbMat = new THREE.MeshStandardMaterial({
      color: 0xd9755f,
      emissive: 0xd95638,
      emissiveIntensity: 0.45,
      flatShading: true,
    });
    orbMat.userData.baseEmissive = 0xd95638;
    orbMat.userData.baseEmissiveIntensity = 0.45;

    this.glowMaterials.push(robeMat, mantleMat, maskMat, orbMat);

    // Robe cone body
    const robe = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.48, 7), robeMat);
    robe.position.y = 0.74;
    robe.castShadow = true;
    this.bodyPivot.add(robe);

    const mantle = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.56, 7), mantleMat);
    mantle.position.y = 1.24;
    mantle.castShadow = true;
    this.bodyPivot.add(mantle);

    // Tall shaman mask
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.52, 0.36), maskMat);
    head.position.y = 1.72;
    head.castShadow = true;
    this.bodyPivot.add(head);

    const crest = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.48, 5), mantleMat);
    crest.position.y = 2.15;
    this.bodyPivot.add(crest);

    // Right Shoulder -> Staff Pivot -> Tall Arcane Staff
    this.shoulderPivot.position.set(0.45, 1.32, 0);
    this.bodyPivot.add(this.shoulderPivot);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.54, 0.18), robeMat);
    arm.position.y = -0.22;
    this.shoulderPivot.add(arm);

    this.weaponPivot.position.set(0.05, -0.42, 0.16);
    this.shoulderPivot.add(this.weaponPivot);

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.25, 6), staffMat);
    shaft.position.y = 0.55;
    shaft.castShadow = true;
    this.weaponPivot.add(shaft);

    this.staffOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), orbMat);
    this.staffOrb.position.y = 1.78;
    this.weaponPivot.add(this.staffOrb);
  }

  _clearProjectile() {
    if (this.projectileMesh) {
      this.scene.remove(this.projectileMesh);
      this.projectileMesh.geometry.dispose();
      this.projectileMesh.material.dispose();
      this.projectileMesh = null;
    }
  }

  clearTelegraph() {
    super.clearTelegraph();
    this._clearProjectile();
  }

  updateChase(dt, player, distToPlayer) {
    this.faceTarget(player.position.x, player.position.z, dt, 7.5);
    this.staffOrb.rotation.y += dt * 2.5;

    if (distToPlayer < this.preferredMinDist) {
      // Backpedal away slightly to maintain tactical caster distance
      const dx = this.position.x - player.position.x;
      const dz = this.position.z - player.position.z;
      const d = Math.hypot(dx, dz) || 1;
      const resolved = this.collision.resolveHorizontalMove(
        this.position.x,
        this.position.z,
        (dx / d) * this.moveSpeed * 0.72 * dt,
        (dz / d) * this.moveSpeed * 0.72 * dt,
        this.bodyRadius
      );
      this.position.x = resolved.x;
      this.position.z = resolved.z;
    } else if (distToPlayer > this.attackRange * 0.85) {
      this.moveToward(player.position.x, player.position.z, this.moveSpeed, dt);
    }

    if (distToPlayer <= this.attackRange && this.attackCooldown <= 0) {
      this._startWindup(player);
    }
  }

  _startWindup(player) {
    this.state = 'WINDUP';
    this.stateTimer = 0;
    this.hasAppliedAttackHit = false;
    this.targetSpot.set(
      player.position.x,
      this.terrain.getHeight(player.position.x, player.position.z),
      player.position.z
    );

    this.activeTelegraph = this.vfx.createTelegraph('circle', { radius: this.blastRadius });
    this.activeTelegraph.setTransform(this.targetSpot.x, this.targetSpot.z, 0);
  }

  updateWindup(dt, player) {
    this.stateTimer += dt;
    const p = Math.min(1, this.stateTimer / this.windupDuration);
    this.faceTarget(player.position.x, player.position.z, dt, 6);

    // Track player lightly in early 35% of cast, then lock circle firmly so player can walk/roll out
    if (p < 0.35) {
      this.targetSpot.x = THREE.MathUtils.lerp(this.targetSpot.x, player.position.x, dt * 4.5);
      this.targetSpot.z = THREE.MathUtils.lerp(this.targetSpot.z, player.position.z, dt * 4.5);
      this.targetSpot.y = this.terrain.getHeight(this.targetSpot.x, this.targetSpot.z);
      if (this.activeTelegraph) {
        this.activeTelegraph.setTransform(this.targetSpot.x, this.targetSpot.z, 0);
      }
    }

    // Raise staff skyward
    this.shoulderPivot.rotation.set(-2.35 * p, 0, -0.3 * p);
    this.staffOrb.rotation.y += dt * 10;
    this.setRedTelegraphGlow(0.35 + p * 0.9);
    if (this.activeTelegraph) this.activeTelegraph.setProgress(p);

    if (this.stateTimer >= this.windupDuration) {
      this.state = 'ACTIVE';
      this.stateTimer = 0;
      this.staffOrb.getWorldPosition(this.projectileStart);
      if (this.scene.worldToLocal) {
        this.scene.worldToLocal(this.projectileStart);
      }
      this.projectileMesh = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.34, 0),
        new THREE.MeshBasicMaterial({ color: 0xff6b4a })
      );
      this.projectileMesh.position.copy(this.projectileStart);
      this.scene.add(this.projectileMesh);
    }
  }

  updateActive(dt, player, onPlayerHitResult) {
    this.stateTimer += dt;
    const p = Math.min(1, this.stateTimer / this.activeDuration);

    // Thrust staff downward
    this.shoulderPivot.rotation.set(THREE.MathUtils.lerp(-2.35, -0.65, p), 0, 0);

    if (this.projectileMesh) {
      this.projectileMesh.position.lerpVectors(this.projectileStart, this.targetSpot, p);
      this.projectileMesh.position.y += Math.sin(p * Math.PI) * 2.6;
      this.projectileMesh.rotation.x += dt * 12;
      this.projectileMesh.rotation.y += dt * 10;
    }

    if (p >= 0.92 && !this.hasAppliedAttackHit) {
      this.hasAppliedAttackHit = true;
      this.clearTelegraph();
      this.vfx.spawnShockwaveRing(this.targetSpot.x, this.targetSpot.z, this.blastRadius, 0xff6e4a, 0.34);
      this.vfx.spawnHitBurst(
        new THREE.Vector3(this.targetSpot.x, this.targetSpot.y + 0.5, this.targetSpot.z),
        0xff8d5c,
        14,
        7.0
      );

      if (this.isPlayerInCircle(player, this.targetSpot.x, this.targetSpot.z, this.blastRadius)) {
        const res = player.takeDamage(this.attackDamage, this.targetSpot, 7.5);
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
    this.shoulderPivot.rotation.x = THREE.MathUtils.lerp(-0.65, 0, p);
    if (this.stateTimer >= this.recoveryDuration) {
      this.state = 'CHASE';
      this.attackCooldown = 1.35;
    }
  }
}
