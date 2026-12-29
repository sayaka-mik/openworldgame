import * as THREE from 'three';
import { EnemyBase } from '../enemyBase.js';

/**
 * Lowland Spring Slime:
 * Hierarchical bodyPivot squash-and-stretch rig.
 * WINDUP: flattens & glows crimson + circular ground telegraph at landing spot.
 * ACTIVE: lunges & slams circle AoE.
 */
export class SlimeEnemy extends EnemyBase {
  constructor(spawnCfg, deps) {
    super(
      {
        ...spawnCfg,
        name: '샘물 슬라임',
        level: spawnCfg.level ?? 1,
        baseHp: 58,
        baseAtk: 14,
        baseXp: 35,
        drops: { turbidCrystal: 2 },
        moveSpeed: 3.8,
        aggroRadius: 15,
        attackRange: 3.4,
        bodyRadius: 0.78,
        hitHeight: 0.72,
        poise: 0.15,
      },
      deps
    );
    this.windupDuration = 0.68;
    this.activeDuration = 0.24;
    this.recoveryDuration = 0.62;
    this.lungeTarget = new THREE.Vector3();
    this.lungeStart = new THREE.Vector3();
  }

  buildModel() {
    const outerMat = new THREE.MeshStandardMaterial({
      color: 0x4f9996,
      flatShading: true,
      roughness: 0.35,
      metalness: 0.05,
      transparent: true,
      opacity: 0.9,
    });
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x2c6066,
      flatShading: true,
      roughness: 0.5,
    });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x162226 });
    this.glowMaterials.push(outerMat, coreMat);

    const dome = new THREE.Mesh(new THREE.DodecahedronGeometry(0.76, 0), outerMat);
    dome.scale.set(1.12, 0.85, 1.12);
    dome.position.y = 0.62;
    dome.castShadow = false;
    this.bodyPivot.add(dome);

    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), coreMat);
    core.position.y = 0.55;
    this.bodyPivot.add(core);

    const leftEye = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.08), eyeMat);
    leftEye.position.set(-0.22, 0.68, 0.68);
    this.bodyPivot.add(leftEye);

    const rightEye = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.08), eyeMat);
    rightEye.position.set(0.22, 0.68, 0.68);
    this.bodyPivot.add(rightEye);
  }

  animateIdle() {
    const s = Math.sin(this.animTime * 3.0 + this.spawnX) * 0.06;
    this.bodyPivot.scale.set(1 + s, 1 - s, 1 + s);
    this.bodyPivot.position.y = 0;
  }

  animateChase() {
    const hop = Math.abs(Math.sin(this.animTime * 6.5));
    this.bodyPivot.position.y = hop * 0.42;
    this.bodyPivot.scale.set(1 - hop * 0.12, 1 + hop * 0.18, 1 - hop * 0.12);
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
    this.lungeStart.copy(this.position);

    const dx = player.position.x - this.position.x;
    const dz = player.position.z - this.position.z;
    const dist = Math.hypot(dx, dz) || 1;
    const leapDist = Math.min(dist, 3.1);
    this.yaw = Math.atan2(dx, dz);
    this.lungeTarget.set(
      this.position.x + (dx / dist) * leapDist,
      0,
      this.position.z + (dz / dist) * leapDist
    );

    this.activeTelegraph = this.vfx.createTelegraph('circle', { radius: 2.15 });
    this.activeTelegraph.setTransform(this.lungeTarget.x, this.lungeTarget.z, 0);
  }

  updateWindup(dt) {
    this.stateTimer += dt;
    const p = Math.min(1, this.stateTimer / this.windupDuration);

    // Squash flat & pulse bright red before leaping
    this.bodyPivot.position.y = 0;
    this.bodyPivot.scale.set(1 + p * 0.34, 1 - p * 0.42, 1 + p * 0.34);
    this.setRedTelegraphGlow(0.35 + p * 0.8);
    if (this.activeTelegraph) this.activeTelegraph.setProgress(p);

    if (this.stateTimer >= this.windupDuration) {
      this.state = 'ACTIVE';
      this.stateTimer = 0;
    }
  }

  updateActive(dt, player, onPlayerHitResult) {
    this.stateTimer += dt;
    const p = Math.min(1, this.stateTimer / this.activeDuration);

    const nx = THREE.MathUtils.lerp(this.lungeStart.x, this.lungeTarget.x, p);
    const nz = THREE.MathUtils.lerp(this.lungeStart.z, this.lungeTarget.z, p);
    const resolved = this.collision.resolveHorizontalMove(
      this.position.x,
      this.position.z,
      nx - this.position.x,
      nz - this.position.z,
      this.bodyRadius,
      44
    );
    this.position.x = resolved.x;
    this.position.z = resolved.z;

    this.bodyPivot.position.y = Math.sin(p * Math.PI) * 1.15;
    this.bodyPivot.scale.set(0.85, 1.32, 0.85);

    if (p >= 0.72 && !this.hasAppliedAttackHit) {
      this.hasAppliedAttackHit = true;
      this.clearTelegraph();
      this.vfx.spawnShockwaveRing(this.position.x, this.position.z, 2.2, 0xff6257, 0.25);

      if (this.isPlayerInCircle(player, this.lungeTarget.x, this.lungeTarget.z, 2.15)) {
        const res = player.takeDamage(this.attackDamage, this.position, 6.0);
        if (onPlayerHitResult) onPlayerHitResult(res, this);
      }
    }

    if (this.stateTimer >= this.activeDuration) {
      this.state = 'RECOVERY';
      this.stateTimer = 0;
      this.bodyPivot.position.y = 0;
      this.bodyPivot.scale.set(1.22, 0.76, 1.22);
    }
  }

  updateRecovery(dt) {
    this.stateTimer += dt;
    const p = Math.min(1, this.stateTimer / this.recoveryDuration);
    this.bodyPivot.scale.set(
      THREE.MathUtils.lerp(1.22, 1, p),
      THREE.MathUtils.lerp(0.76, 1, p),
      THREE.MathUtils.lerp(1.22, 1, p)
    );
    if (this.stateTimer >= this.recoveryDuration) {
      this.state = 'CHASE';
      this.attackCooldown = 0.85;
    }
  }
}
