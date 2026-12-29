import * as THREE from 'three';
import { EnemyBase, wrapAngle } from '../enemyBase.js';

/**
 * Step 07 New Archetype 1: 초원 들개 (Feral Hound)
 * - Low-HP, high-speed pack hunter (drops: turbidCrystal)
 * - Low rectangular torso + pointed snout + ear/tail/leg pivots
 * - CHASE: circles player laterally (deterministic strafe sign) until charge cooldown ready
 * - WINDUP (0.5s): crouches low, glows crimson + locks straight rectangular dash telegraph
 * - ACTIVE (0.28s): high-speed linear lunge along telegraphed path
 * - RECOVERY (0.55s): brief panting recovery window
 */
export class FeralHoundEnemy extends EnemyBase {
  constructor(spawnCfg, deps) {
    super(
      {
        ...spawnCfg,
        name: '초원 들개',
        level: spawnCfg.level ?? 2,
        baseHp: 46,
        baseAtk: 13,
        baseXp: 42,
        drops: { turbidCrystal: 2 },
        moveSpeed: 6.4,
        aggroRadius: 18,
        attackRange: 6.4,
        bodyRadius: 0.62,
        hitHeight: 0.72,
        poise: 0.1,
      },
      deps
    );

    this.windupDuration = 0.5;
    this.activeDuration = 0.28;
    this.recoveryDuration = 0.55;
    this.dashWidth = 1.45;
    this.dashLength = 6.8;
    this.dashSpeed = 24.5;
    this.strafeSign = (Math.abs(Math.round(this.spawnX + this.spawnZ)) % 2 === 0) ? 1 : -1;
    this.strafeTimer = 0;
  }

  buildModel() {
    const furMat = new THREE.MeshStandardMaterial({
      color: 0x6f5c4d,
      flatShading: true,
      roughness: 0.88,
    });
    const darkFurMat = new THREE.MeshStandardMaterial({
      color: 0x45382e,
      flatShading: true,
      roughness: 0.9,
    });
    const bellyMat = new THREE.MeshStandardMaterial({
      color: 0x94806e,
      flatShading: true,
      roughness: 0.88,
    });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xf0b24a });
    this.glowMaterials.push(furMat, darkFurMat);

    // Low sleek rectangular torso
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.42, 1.12), furMat);
    torso.position.set(0, 0.58, 0);
    this.bodyPivot.add(torso);

    // Dark dorsal ridge / mane
    const mane = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 0.62), darkFurMat);
    mane.position.set(0, 0.82, 0.18);
    this.bodyPivot.add(mane);

    // Chest underside
    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.16, 0.72), bellyMat);
    chest.position.set(0, 0.38, 0.08);
    this.bodyPivot.add(chest);

    // Head Pivot + Pointed Snout + Ears
    this.headPivot = new THREE.Group();
    this.headPivot.position.set(0, 0.74, 0.58);
    this.bodyPivot.add(this.headPivot);

    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.32, 0.38), furMat);
    skull.position.set(0, 0.04, 0.1);
    this.headPivot.add(skull);

    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 4), darkFurMat);
    snout.rotation.x = Math.PI / 2;
    snout.rotation.y = Math.PI / 4;
    snout.position.set(0, -0.02, 0.44);
    this.headPivot.add(snout);

    const earL = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.24, 4), darkFurMat);
    earL.position.set(-0.14, 0.26, 0.06);
    earL.rotation.z = 0.22;
    this.headPivot.add(earL);

    const earR = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.24, 4), darkFurMat);
    earR.position.set(0.14, 0.26, 0.06);
    earR.rotation.z = -0.22;
    this.headPivot.add(earR);

    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.06, 0.05), eyeMat);
    eyeL.position.set(-0.12, 0.08, 0.29);
    this.headPivot.add(eyeL);

    const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.06, 0.05), eyeMat);
    eyeR.position.set(0.12, 0.08, 0.29);
    this.headPivot.add(eyeR);

    // Tail Pivot
    this.tailPivot = new THREE.Group();
    this.tailPivot.position.set(0, 0.68, -0.56);
    this.bodyPivot.add(this.tailPivot);

    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.56, 5), darkFurMat);
    tail.rotation.x = -Math.PI * 0.36;
    tail.position.set(0, 0.14, -0.2);
    this.tailPivot.add(tail);

    // 4 Agile Leg Pivots
    const legGeom = new THREE.BoxGeometry(0.14, 0.48, 0.16);
    const makeLeg = (x, z) => {
      const pivot = new THREE.Group();
      pivot.position.set(x, 0.46, z);
      const mesh = new THREE.Mesh(legGeom, darkFurMat);
      mesh.position.y = -0.22;
      pivot.add(mesh);
      this.bodyPivot.add(pivot);
      return pivot;
    };
    this.legFL = makeLeg(-0.2, 0.38);
    this.legFR = makeLeg(0.2, 0.38);
    this.legBL = makeLeg(-0.2, -0.38);
    this.legBR = makeLeg(0.2, -0.38);
  }

  resetPose() {
    super.resetPose();
    if (this.headPivot) this.headPivot.rotation.set(0, 0, 0);
    if (this.tailPivot) this.tailPivot.rotation.set(0, 0, 0);
    if (this.legFL) {
      this.legFL.rotation.x = 0;
      this.legFR.rotation.x = 0;
      this.legBL.rotation.x = 0;
      this.legBR.rotation.x = 0;
    }
  }

  animateIdle() {
    this.bodyPivot.position.y = Math.sin(this.animTime * 3.0 + this.spawnX) * 0.025;
    if (this.tailPivot) {
      this.tailPivot.rotation.y = Math.sin(this.animTime * 5.0 + this.spawnZ) * 0.28;
    }
  }

  animateChase() {
    const g = Math.sin(this.animTime * 15.0);
    this.legFL.rotation.x = g * 0.65;
    this.legFR.rotation.x = g * 0.65;
    this.legBL.rotation.x = -g * 0.65;
    this.legBR.rotation.x = -g * 0.65;
    this.bodyPivot.position.y = Math.abs(Math.cos(this.animTime * 15.0)) * 0.1;
    this.tailPivot.rotation.y = Math.sin(this.animTime * 10.0) * 0.35;
  }

  updateChase(dt, player, distToPlayer) {
    this.animateChase();

    if (distToPlayer <= this.attackRange && distToPlayer >= 2.2 && this.attackCooldown <= 0) {
      this._startWindup(player);
      return;
    }

    if (distToPlayer > 6.8) {
      // Sprint directly in
      this.moveToward(player.position.x, player.position.z, this.moveSpeed, dt);
      return;
    }

    // Agile lateral strafing / flanking around the player
    this.strafeTimer += dt;
    if (this.strafeTimer >= 2.2) {
      this.strafeTimer = 0;
      this.strafeSign *= -1;
    }

    const dx = player.position.x - this.position.x;
    const dz = player.position.z - this.position.z;
    const d = Math.hypot(dx, dz) || 1;
    const dirX = dx / d;
    const dirZ = dz / d;
    // Perpendicular flanking vector + gentle radial distance control (~4.6u)
    const radialBias = distToPlayer < 3.6 ? -0.45 : distToPlayer > 5.4 ? 0.35 : 0;
    const moveX = (-dirZ * this.strafeSign + dirX * radialBias);
    const moveZ = (dirX * this.strafeSign + dirZ * radialBias);
    const mLen = Math.hypot(moveX, moveZ) || 1;

    const step = this.moveSpeed * 0.88 * dt;
    const resolved = this.collision.resolveHorizontalMove(
      this.position.x,
      this.position.z,
      (moveX / mLen) * step,
      (moveZ / mLen) * step,
      this.bodyRadius,
      43
    );
    this.position.set(resolved.x, this.terrain.getHeight(resolved.x, resolved.z), resolved.z);

    const targetYaw = Math.atan2(dx, dz);
    this.yaw += wrapAngle(targetYaw - this.yaw) * Math.min(1, dt * 11);

    if (this.attackCooldown <= 0 && distToPlayer <= this.attackRange) {
      this._startWindup(player);
    }
  }

  _startWindup(player) {
    this.state = 'WINDUP';
    this.stateTimer = 0;
    this.hasAppliedAttackHit = false;
    this.faceTarget(player.position.x, player.position.z, 1, 24);

    this.activeTelegraph = this.vfx.createTelegraph('rect', {
      width: this.dashWidth,
      length: this.dashLength,
    });
    this.activeTelegraph.setTransform(this.position.x, this.position.z, this.yaw);
  }

  updateWindup(dt, player) {
    this.stateTimer += dt;
    const p = Math.min(1, this.stateTimer / this.windupDuration);

    // Track briefly only during first 25% then lock dash lane cleanly
    if (p < 0.25) {
      this.faceTarget(player.position.x, player.position.z, dt, 6.0);
    }

    // Crouch low to pounce & glow bright red
    this.bodyPivot.position.y = -0.15 * p;
    this.bodyPivot.rotation.x = 0.18 * p;
    this.headPivot.rotation.x = -0.22 * p;
    this.legFL.rotation.x = -0.55 * p;
    this.legFR.rotation.x = -0.55 * p;
    this.legBL.rotation.x = 0.55 * p;
    this.legBR.rotation.x = 0.55 * p;
    this.setRedTelegraphGlow(0.4 + p * 0.9);

    if (this.activeTelegraph) {
      this.activeTelegraph.setTransform(this.position.x, this.position.z, this.yaw);
      this.activeTelegraph.setProgress(p);
    }

    if (this.stateTimer >= this.windupDuration) {
      this.state = 'ACTIVE';
      this.stateTimer = 0;
      this.clearTelegraph();
    }
  }

  updateActive(dt, player, onPlayerHitResult) {
    this.stateTimer += dt;
    const p = Math.min(1, this.stateTimer / this.activeDuration);

    // High-speed straight lunge forward
    const step = this.dashSpeed * dt;
    const resolved = this.collision.resolveHorizontalMove(
      this.position.x,
      this.position.z,
      Math.sin(this.yaw) * step,
      Math.cos(this.yaw) * step,
      this.bodyRadius,
      44
    );
    this.position.x = resolved.x;
    this.position.z = resolved.z;

    this.bodyPivot.position.y = Math.sin(p * Math.PI) * 0.36;
    this.bodyPivot.rotation.x = -0.14;
    this.legFL.rotation.x = -0.9;
    this.legFR.rotation.x = -0.9;
    this.legBL.rotation.x = 0.9;
    this.legBR.rotation.x = 0.9;

    if (!this.hasAppliedAttackHit) {
      const hitDist = Math.hypot(
        player.position.x - this.position.x,
        player.position.z - this.position.z
      );
      if (hitDist <= this.bodyRadius + 0.85) {
        this.hasAppliedAttackHit = true;
        const res = player.takeDamage(this.attackDamage, this.position, 6.2);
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
    this.bodyPivot.position.y = 0;
    this.bodyPivot.rotation.x = THREE.MathUtils.lerp(-0.14, 0, p);
    this.headPivot.rotation.x = 0;
    this.legFL.rotation.x = THREE.MathUtils.lerp(-0.9, 0, p);
    this.legFR.rotation.x = THREE.MathUtils.lerp(-0.9, 0, p);
    this.legBL.rotation.x = THREE.MathUtils.lerp(0.9, 0, p);
    this.legBR.rotation.x = THREE.MathUtils.lerp(0.9, 0, p);

    if (this.stateTimer >= this.recoveryDuration) {
      this.state = 'CHASE';
      this.attackCooldown = 1.05;
    }
  }
}
