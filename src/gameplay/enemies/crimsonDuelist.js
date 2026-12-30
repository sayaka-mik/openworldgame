import * as THREE from 'three';
import { COMBAT_CONFIG } from '../../config/constants.js';
import { EnemyBase } from '../enemyBase.js';

/**
 * Step 21 New High-Difficulty Elite 1: 진홍의 검객 (Crimson Duelist)
 * Agile obsidian-and-crimson twin-blade elite built for Endless Trial & endgame duels.
 *
 * 3 Readable, High-Tempo Counterplay Patterns:
 *  0) 진홍 일섬 (dash_cross): Linear 10u x 2.4u red rect telegraph -> high-speed piercing lunge X-slash
 *  1) 쌍검 2연격 (double_arc): 170-deg frontal arc -> Slash 1 followed 0.38s later by reverse Slash 2!
 *  2) 검기 초승달 (crescent_wave): Mid-range (7~14u) fast glowing crimson energy wave projectile
 */
export class CrimsonDuelistEnemy extends EnemyBase {
  constructor(spawnCfg, deps) {
    super(
      {
        ...spawnCfg,
        name: '진홍의 검객',
        level: spawnCfg.level ?? 8,
        baseHp: 215,
        baseAtk: 17,
        baseXp: 240,
        drops: { raiderMark: 4, giantCore: 1 },
        moveSpeed: 6.1,
        aggroRadius: 28,
        attackRange: 5.4,
        bodyRadius: 0.72,
        hitHeight: 1.38,
        poise: 0.65,
      },
      deps
    );

    this.patternIndex = 0;
    this.currentPattern = 'dash_cross';
    this.secondHitPending = false;
    this.dashDir = new THREE.Vector3();
    this.dashSpeed = 26;
    this.waves = [];
    this.trialCdMult = 1.0;
    this.trialWindupMult = 1.0;
    this.handlesOwnTrialTempo = true;
  }

  buildModel() {
    const armorMat = new THREE.MeshStandardMaterial({
      color: 0x262933,
      flatShading: true,
      roughness: 0.45,
      metalness: 0.38,
    });
    const crimsonMat = new THREE.MeshStandardMaterial({
      color: 0xa62634,
      flatShading: true,
      roughness: 0.65,
    });
    const bladeMat = new THREE.MeshStandardMaterial({
      color: 0xff5a66,
      emissive: 0xd62434,
      emissiveIntensity: 0.65,
      flatShading: true,
      roughness: 0.22,
      metalness: 0.5,
    });
    const visorMat = new THREE.MeshBasicMaterial({ color: 0xff7070 });
    this.glowMaterials.push(armorMat, crimsonMat, bladeMat);

    // Tall agile legs
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.92, 0.28), armorMat);
    legL.position.set(-0.2, 0.46, 0);
    const legR = legL.clone();
    legR.position.x = 0.2;
    this.bodyPivot.add(legL, legR);

    // Tapered obsidian breastplate
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.86, 1.05, 0.48), armorMat);
    torso.position.y = 1.42;
    torso.castShadow = true;
    this.bodyPivot.add(torso);

    // Flowing crimson asymmetric mantle
    const cape = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.25, 0.14), crimsonMat);
    cape.position.set(0, 1.22, -0.32);
    cape.rotation.x = 0.18;
    this.bodyPivot.add(cape);

    // Sharp horned mask helm + glowing visor
    const head = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), armorMat);
    head.position.y = 2.18;
    this.bodyPivot.add(head);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.12), visorMat);
    visor.position.set(0, 2.2, 0.26);
    this.bodyPivot.add(visor);

    const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.42, 4), crimsonMat);
    hornL.position.set(-0.24, 2.48, 0);
    hornL.rotation.z = 0.35;
    const hornR = hornL.clone();
    hornR.position.x = 0.24;
    hornR.rotation.z = -0.35;
    this.bodyPivot.add(hornL, hornR);

    // Right arm & glowing crimson saber (uses EnemyBase.shoulderPivot + weaponPivot)
    this.shoulderPivot.position.set(0.56, 1.78, 0);
    const rArm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.72, 0.24), armorMat);
    rArm.position.y = -0.34;
    this.shoulderPivot.add(rArm);
    this.weaponPivot.position.set(0, -0.68, 0.12);
    const rBlade = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.16, 1.85), bladeMat);
    rBlade.position.z = 0.92;
    this.weaponPivot.add(rBlade);
    this.shoulderPivot.add(this.weaponPivot);
    this.bodyPivot.add(this.shoulderPivot);

    // Left arm & twin saber
    this.leftShoulderPivot = new THREE.Group();
    this.leftShoulderPivot.position.set(-0.56, 1.78, 0);
    const lArm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.72, 0.24), armorMat);
    lArm.position.y = -0.34;
    this.leftShoulderPivot.add(lArm);
    const lBlade = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.16, 1.75), bladeMat);
    lBlade.position.set(0, -0.68, 0.95);
    this.leftShoulderPivot.add(lBlade);
    this.bodyPivot.add(this.leftShoulderPivot);
  }

  _beginPattern(player, dist) {
    this.clearTelegraph();
    const dx = player.position.x - this.position.x;
    const dz = player.position.z - this.position.z;
    this.yaw = Math.atan2(dx, dz);
    this.dashDir.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));

    if (dist > 6.8 && dist <= 14.5 && this.patternIndex % 2 === 1) {
      this.currentPattern = 'crescent_wave';
    } else if (this.patternIndex % 2 === 0) {
      this.currentPattern = 'dash_cross';
    } else {
      this.currentPattern = 'double_arc';
    }
    this.patternIndex += 1;
    this.hasAppliedAttackHit = false;
    this.secondHitPending = this.currentPattern === 'double_arc';

    const wMult = this.trialWindupMult || 1.0;
    this.state = 'WINDUP';

    if (this.currentPattern === 'dash_cross') {
      this.windupDuration = 0.58 * wMult;
      this.activeDuration = 0.26;
      this.recoveryDuration = 0.52;
      this.activeTelegraph = this.vfx.createTelegraph('rect', { width: 2.4, length: 10.2 });
      this.activeTelegraph.setTransform(this.position.x, this.position.z, this.yaw);
    } else if (this.currentPattern === 'double_arc') {
      this.windupDuration = 0.48 * wMult;
      this.activeDuration = 0.56; // Hit 1 at start, Hit 2 at 0.36s elapsed!
      this.recoveryDuration = 0.56;
      this.activeTelegraph = this.vfx.createTelegraph('sector', {
        radius: 4.4,
        arcRad: (170 * Math.PI) / 180,
      });
      this.activeTelegraph.setTransform(this.position.x, this.position.z, this.yaw);
    } else {
      this.windupDuration = 0.55 * wMult;
      this.activeDuration = 0.22;
      this.recoveryDuration = 0.48;
      this.activeTelegraph = this.vfx.createTelegraph('rect', { width: 2.1, length: 13.5 });
      this.activeTelegraph.setTransform(this.position.x, this.position.z, this.yaw);
    }
    this.stateTimer = this.windupDuration;
  }

  _spawnCrescentWave() {
    const geom = new THREE.RingGeometry(0.65, 1.35, 14, 1, -Math.PI * 0.42, Math.PI * 0.84);
    geom.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xff4c5b,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.set(this.position.x, this.position.y + 1.15, this.position.z);
    mesh.rotation.y = this.yaw - Math.PI / 2;
    this.scene.add(mesh);
    this.waves.push({
      mesh,
      vx: Math.sin(this.yaw) * 18.5,
      vz: Math.cos(this.yaw) * 18.5,
      life: 1.0,
      hit: false,
    });
  }

  _updateWaves(dt, player, onPlayerHitResult) {
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i];
      w.life -= dt;
      w.mesh.position.x += w.vx * dt;
      w.mesh.position.z += w.vz * dt;
      w.mesh.position.y = this.terrain.getHeight(w.mesh.position.x, w.mesh.position.z) + 1.08;

      if (!w.hit && !player.dead) {
        const d = Math.hypot(player.position.x - w.mesh.position.x, player.position.z - w.mesh.position.z);
        if (d <= 1.55) {
          w.hit = true;
          const res = player.takeDamage(this.getScaledAttackDamage(0.95), w.mesh.position, 6.2);
          if (onPlayerHitResult) onPlayerHitResult(res);
          w.life = 0;
        }
      }

      if (w.life <= 0) {
        this.scene.remove(w.mesh);
        w.mesh.geometry.dispose();
        w.mesh.material.dispose();
        this.waves.splice(i, 1);
      }
    }
  }

  updateBehavior(dt, player, onPlayerHitResult) {
    this._updateWaves(dt, player, onPlayerHitResult);

    const distToPlayer = Math.hypot(player.position.x - this.position.x, player.position.z - this.position.z);
    const distToSpawn = Math.hypot(this.position.x - this.spawnX, this.position.z - this.spawnZ);

    if (this.state === 'IDLE') {
      this.bodyPivot.position.y = Math.sin(this.animTime * 3.0) * 0.04;
      if (distToPlayer <= this.aggroRadius && !player.dead) {
        this.state = 'CHASE';
      }
      return;
    }

    if (this.state === 'RETURN') {
      const rem = this.moveToward(this.spawnX, this.spawnZ, this.moveSpeed * 1.1, dt);
      if (rem < 1.2) {
        this.state = 'IDLE';
        this.hp = this.maxHp;
      }
      return;
    }

    if (this.state === 'CHASE') {
      if (distToSpawn > this.leashRadius || player.dead) {
        this.state = 'RETURN';
        return;
      }
      this.faceTarget(player.position.x, player.position.z, dt, 11);
      if (this.attackCooldown <= 0 && (distToPlayer <= this.attackRange || (distToPlayer <= 13.5 && this.patternIndex % 2 === 1))) {
        this._beginPattern(player, distToPlayer);
        return;
      }
      this.moveToward(player.position.x, player.position.z, this.moveSpeed, dt);
      const bob = Math.sin(this.animTime * 11);
      this.bodyPivot.position.y = Math.abs(bob) * 0.09;
      this.shoulderPivot.rotation.x = bob * 0.35;
      this.leftShoulderPivot.rotation.x = -bob * 0.35;
      return;
    }

    if (this.state === 'WINDUP') {
      this.stateTimer -= dt;
      const p = 1 - Math.max(0, this.stateTimer / Math.max(0.01, this.windupDuration));
      this.setRedTelegraphGlow(0.45 + p * 0.65);

      if (this.currentPattern === 'dash_cross') {
        this.bodyPivot.position.y = -0.18 * p;
        this.shoulderPivot.rotation.set(-0.9 * p, 0.7 * p, 0.5 * p);
        this.leftShoulderPivot.rotation.set(-0.9 * p, -0.7 * p, -0.5 * p);
      } else {
        this.shoulderPivot.rotation.set(-1.7 * p, 0.5 * p, 0);
        this.leftShoulderPivot.rotation.set(-1.5 * p, -0.5 * p, 0);
      }

      if (this.activeTelegraph) {
        this.activeTelegraph.setTransform(this.position.x, this.position.z, this.yaw);
        this.activeTelegraph.setProgress(p);
      }

      if (this.stateTimer <= 0) {
        this.clearTelegraph();
        this.state = 'ACTIVE';
        this.stateTimer = this.activeDuration;
        this.hasAppliedAttackHit = false;
        if (this.currentPattern === 'crescent_wave') {
          this._spawnCrescentWave();
          this.hasAppliedAttackHit = true;
        }
      }
      return;
    }

    if (this.state === 'ACTIVE') {
      this.stateTimer -= dt;
      const elapsed = this.activeDuration - this.stateTimer;

      if (this.currentPattern === 'dash_cross') {
        const prevX = this.position.x;
        const prevZ = this.position.z;
        const resolved = this.collision.resolveHorizontalMove(
          prevX,
          prevZ,
          this.dashDir.x * this.dashSpeed * dt,
          this.dashDir.z * this.dashSpeed * dt,
          this.bodyRadius
        );
        this.position.set(resolved.x, this.terrain.getHeight(resolved.x, resolved.z), resolved.z);
        this.shoulderPivot.rotation.set(0.6, -1.2, 0.4);
        this.leftShoulderPivot.rotation.set(0.6, 1.2, -0.4);

        if (!this.hasAppliedAttackHit) {
          const d = Math.hypot(player.position.x - this.position.x, player.position.z - this.position.z);
          if (d <= 2.05) {
            this.hasAppliedAttackHit = true;
            this.vfx.spawnSlashArc(this.position, this.yaw, 3.6, 0, 0xff5a66);
            this.cameraController.addShake(COMBAT_CONFIG.LIGHT_HIT_SHAKE);
            const res = player.takeDamage(this.getScaledAttackDamage(1.15), this.position, 8.2);
            if (onPlayerHitResult) onPlayerHitResult(res);
          }
        }
      } else if (this.currentPattern === 'double_arc') {
        if (!this.hasAppliedAttackHit) {
          this.hasAppliedAttackHit = true;
          this.vfx.spawnSlashArc(this.position, this.yaw, 4.4, 0, 0xff5a66);
          this.shoulderPivot.rotation.set(0.9, -1.3, 0);
          if (this.isPlayerInSector(player, this.position.x, this.position.z, this.yaw, 4.4, (170 * Math.PI) / 180)) {
            const res = player.takeDamage(this.getScaledAttackDamage(0.9), this.position, 6.0);
            if (onPlayerHitResult) onPlayerHitResult(res);
          }
        } else if (this.secondHitPending && elapsed >= 0.36) {
          this.secondHitPending = false;
          this.faceTarget(player.position.x, player.position.z, 1.0, 20);
          this.vfx.spawnSlashArc(this.position, this.yaw, 4.6, 1, 0xff8c5a);
          this.leftShoulderPivot.rotation.set(0.9, 1.3, 0);
          if (this.isPlayerInSector(player, this.position.x, this.position.z, this.yaw, 4.6, (170 * Math.PI) / 180)) {
            const res = player.takeDamage(this.getScaledAttackDamage(1.05), this.position, 7.5);
            if (onPlayerHitResult) onPlayerHitResult(res);
          }
        }
      }

      if (this.stateTimer <= 0) {
        this.state = 'RECOVERY';
        this.stateTimer = this.recoveryDuration;
        this.attackCooldown = 1.05 * (this.trialCdMult || 1.0);
      }
      return;
    }

    if (this.state === 'RECOVERY') {
      this.stateTimer -= dt;
      this.bodyPivot.position.y *= Math.max(0, 1 - dt * 8);
      this.shoulderPivot.rotation.x *= Math.max(0, 1 - dt * 6);
      this.leftShoulderPivot.rotation.x *= Math.max(0, 1 - dt * 6);
      if (this.stateTimer <= 0) {
        this.resetPose();
        this.leftShoulderPivot.rotation.set(0, 0, 0);
        this.state = 'CHASE';
      }
    }
  }

  dispose() {
    for (const w of this.waves) {
      this.scene.remove(w.mesh);
      w.mesh.geometry.dispose();
      w.mesh.material.dispose();
    }
    this.waves = [];
    super.dispose();
  }
}
