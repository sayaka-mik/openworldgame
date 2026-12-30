import * as THREE from 'three';
import { COMBAT_CONFIG } from '../../config/constants.js';
import { EnemyBase } from '../enemyBase.js';

/**
 * Step 21 New High-Difficulty Elite 2: 심연의 거신병 (Abyssal Colossus)
 * Towering obsidian & violet-rune juggernaut built for Endless Trial & endgame spatial mastery.
 *
 * 3 Distinct Spatial Patterns:
 *  0) 2단 대지 진동 (seismic_donut): Inner circle (5.2u) slam -> 0.55s later Outer Donut Ring (5.2u~10.6u) erupts!
 *  1) 심연 십자 광선 (cross_beam): 4-way orthogonal '+' or 'x' violet beams (13.5u x 2.2u) erupt simultaneously!
 *  2) 중력 응축 폭발 (gravity_nova): 0.95s channel pulls player gently inward -> 6.8u heavy blast!
 */
export class AbyssalColossusEnemy extends EnemyBase {
  constructor(spawnCfg, deps) {
    super(
      {
        ...spawnCfg,
        name: '심연의 거신병',
        level: spawnCfg.level ?? 9,
        baseHp: 265,
        baseAtk: 18,
        baseXp: 275,
        drops: { raiderMark: 5, giantCore: 1 },
        moveSpeed: 3.1,
        aggroRadius: 30,
        attackRange: 9.0,
        bodyRadius: 1.22,
        hitHeight: 2.25,
        poise: 0.88,
      },
      deps
    );

    this.patternIndex = 0;
    this.currentPattern = 'seismic_donut';
    this.donutStage = 0; // 0 = inner circle, 1 = outer ring
    this.crossAngle = 0;
    this.trialCdMult = 1.0;
    this.trialWindupMult = 1.0;
    this.handlesOwnTrialTempo = true;
  }

  buildModel() {
    const obsidianMat = new THREE.MeshStandardMaterial({
      color: 0x2a2736,
      flatShading: true,
      roughness: 0.55,
      metalness: 0.42,
    });
    const stoneTrim = new THREE.MeshStandardMaterial({
      color: 0x565066,
      flatShading: true,
      roughness: 0.72,
    });
    const violetCoreMat = new THREE.MeshStandardMaterial({
      color: 0xd08cff,
      emissive: 0x9b4dff,
      emissiveIntensity: 1.05,
      flatShading: true,
      roughness: 0.2,
    });
    this.glowMaterials.push(obsidianMat, stoneTrim, violetCoreMat);

    // Massive column legs
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.35, 0.68), obsidianMat);
    legL.position.set(-0.56, 0.68, 0);
    legL.castShadow = true;
    const legR = legL.clone();
    legR.position.x = 0.56;
    this.bodyPivot.add(legL, legR);

    // Heavy armored chest + glowing violet rune core
    const torso = new THREE.Mesh(new THREE.BoxGeometry(1.95, 1.55, 1.18), obsidianMat);
    torso.position.y = 2.15;
    torso.castShadow = true;
    this.bodyPivot.add(torso);

    this.coreMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.46, 0), violetCoreMat);
    this.coreMesh.position.set(0, 2.2, 0.64);
    this.bodyPivot.add(this.coreMesh);

    // Crowned monolith head
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.68, 0.72), stoneTrim);
    head.position.y = 3.22;
    this.bodyPivot.add(head);

    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.14, 0.12), violetCoreMat);
    eye.position.set(0, 3.22, 0.38);
    this.bodyPivot.add(eye);

    // Right massive hammer arm (EnemyBase.shoulderPivot)
    this.shoulderPivot.position.set(1.36, 2.65, 0);
    const rPauldron = new THREE.Mesh(new THREE.DodecahedronGeometry(0.56, 0), stoneTrim);
    this.shoulderPivot.add(rPauldron);
    const rArm = new THREE.Mesh(new THREE.BoxGeometry(0.58, 1.75, 0.62), obsidianMat);
    rArm.position.y = -1.02;
    rArm.castShadow = true;
    this.shoulderPivot.add(rArm);
    const rFistGlow = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.34, 0.68), violetCoreMat);
    rFistGlow.position.y = -1.85;
    this.shoulderPivot.add(rFistGlow);
    this.bodyPivot.add(this.shoulderPivot);

    // Left massive hammer arm
    this.leftShoulderPivot = new THREE.Group();
    this.leftShoulderPivot.position.set(-1.36, 2.65, 0);
    const lPauldron = rPauldron.clone();
    const lArm = rArm.clone();
    const lFistGlow = rFistGlow.clone();
    this.leftShoulderPivot.add(lPauldron, lArm, lFistGlow);
    this.bodyPivot.add(this.leftShoulderPivot);
  }

  _beginPattern(player) {
    this.clearTelegraph();
    const dx = player.position.x - this.position.x;
    const dz = player.position.z - this.position.z;
    this.yaw = Math.atan2(dx, dz);

    const seq = this.patternIndex % 3;
    this.patternIndex += 1;
    this.currentPattern = seq === 0 ? 'seismic_donut' : seq === 1 ? 'cross_beam' : 'gravity_nova';
    this.donutStage = 0;
    this.hasAppliedAttackHit = false;

    const wMult = this.trialWindupMult || 1.0;
    this.state = 'WINDUP';

    if (this.currentPattern === 'seismic_donut') {
      this.windupDuration = 0.72 * wMult;
      this.activeDuration = 0.24;
      this.recoveryDuration = 0.68;
      this.activeTelegraph = this.vfx.createTelegraph('circle', { radius: 5.2 });
      this.activeTelegraph.setTransform(this.position.x, this.position.z, 0);
    } else if (this.currentPattern === 'cross_beam') {
      this.windupDuration = 0.78 * wMult;
      this.activeDuration = 0.26;
      this.recoveryDuration = 0.72;
      this.crossAngle = this.patternIndex % 2 === 0 ? 0 : Math.PI / 4;
      this.activeTelegraph = this.vfx.createTelegraph('cross', { width: 2.2, length: 13.5 });
      this.activeTelegraph.setTransform(this.position.x, this.position.z, this.crossAngle);
    } else {
      this.windupDuration = 0.95 * wMult;
      this.activeDuration = 0.28;
      this.recoveryDuration = 0.8;
      this.activeTelegraph = this.vfx.createTelegraph('circle', { radius: 6.8 });
      this.activeTelegraph.setTransform(this.position.x, this.position.z, 0);
    }
    this.stateTimer = this.windupDuration;
  }

  _isPlayerInCross(player, width, length, angle) {
    const rx = player.position.x - this.position.x;
    const rz = player.position.z - this.position.z;
    const cos = Math.cos(-angle);
    const sin = Math.sin(-angle);
    const lx = rx * cos - rz * sin;
    const lz = rx * sin + rz * cos;
    const halfW = width * 0.5 + 0.45;
    const inArmA = Math.abs(lx) <= halfW && Math.abs(lz) <= length;
    const inArmB = Math.abs(lz) <= halfW && Math.abs(lx) <= length;
    return inArmA || inArmB;
  }

  updateBehavior(dt, player, onPlayerHitResult) {
    if (this.coreMesh) {
      this.coreMesh.rotation.y += dt * 2.4;
      this.coreMesh.rotation.x += dt * 1.1;
    }

    const distToPlayer = Math.hypot(player.position.x - this.position.x, player.position.z - this.position.z);
    const distToSpawn = Math.hypot(this.position.x - this.spawnX, this.position.z - this.spawnZ);

    if (this.state === 'IDLE') {
      this.bodyPivot.position.y = Math.sin(this.animTime * 2.0) * 0.05;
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
      this.faceTarget(player.position.x, player.position.z, dt, 6.5);
      if (this.attackCooldown <= 0 && distToPlayer <= this.attackRange) {
        this._beginPattern(player);
        return;
      }
      this.moveToward(player.position.x, player.position.z, this.moveSpeed, dt);
      const stomp = Math.sin(this.animTime * 5.2);
      this.bodyPivot.position.y = Math.abs(stomp) * 0.1;
      this.shoulderPivot.rotation.x = stomp * 0.25;
      this.leftShoulderPivot.rotation.x = -stomp * 0.25;
      return;
    }

    if (this.state === 'WINDUP') {
      this.stateTimer -= dt;
      const p = 1 - Math.max(0, this.stateTimer / Math.max(0.01, this.windupDuration));
      this.setRedTelegraphGlow(0.4 + p * 0.65);

      if (this.currentPattern === 'gravity_nova') {
        // Gentle inward gravitational pull (counterplay: roll i-frames or Flash Sever escape!)
        this.shoulderPivot.rotation.set(-0.6 * p, 0, -0.55 * p);
        this.leftShoulderPivot.rotation.set(-0.6 * p, 0, 0.55 * p);
        if (!player.dead && !player.isDodging && distToPlayer > 2.2 && distToPlayer < 12.5) {
          const pullDirX = (this.position.x - player.position.x) / distToPlayer;
          const pullDirZ = (this.position.z - player.position.z) / distToPlayer;
          const pullStep = 4.2 * dt;
          const res = this.collision.resolveHorizontalMove(
            player.position.x,
            player.position.z,
            pullDirX * pullStep,
            pullDirZ * pullStep,
            0.55
          );
          player.position.x = res.x;
          player.position.z = res.z;
        }
      } else {
        this.shoulderPivot.rotation.set(-2.3 * p, 0, 0.2 * p);
        this.leftShoulderPivot.rotation.set(-2.3 * p, 0, -0.2 * p);
      }

      if (this.activeTelegraph) {
        this.activeTelegraph.setTransform(
          this.position.x,
          this.position.z,
          this.currentPattern === 'cross_beam' ? this.crossAngle : 0
        );
        this.activeTelegraph.setProgress(p);
      }

      if (this.stateTimer <= 0) {
        this.clearTelegraph();
        this.state = 'ACTIVE';
        this.stateTimer = this.activeDuration;
        this.hasAppliedAttackHit = false;
      }
      return;
    }

    if (this.state === 'ACTIVE') {
      this.stateTimer -= dt;
      this.shoulderPivot.rotation.set(0.75, 0, 0);
      this.leftShoulderPivot.rotation.set(0.75, 0, 0);

      if (!this.hasAppliedAttackHit) {
        this.hasAppliedAttackHit = true;

        if (this.currentPattern === 'seismic_donut') {
          if (this.donutStage === 0) {
            // Stage 1: Inner Circle Slam (<= 5.2u)
            this.vfx.spawnShockwaveRing(this.position.x, this.position.z, 5.2, 0xc76bff, 0.36);
            this.cameraController.addShake(COMBAT_CONFIG.HEAVY_HIT_SHAKE);
            if (this.isPlayerInCircle(player, this.position.x, this.position.z, 5.2)) {
              const res = player.takeDamage(this.getScaledAttackDamage(1.15), this.position, 9.5);
              if (onPlayerHitResult) onPlayerHitResult(res);
            }
          } else {
            // Stage 2: Outer Donut Ring Blast (5.2u ~ 10.6u — safe inside!)
            this.vfx.spawnShockwaveRing(this.position.x, this.position.z, 10.6, 0xff5a66, 0.42);
            this.cameraController.addShake(COMBAT_CONFIG.HEAVY_HIT_SHAKE);
            const d = Math.hypot(player.position.x - this.position.x, player.position.z - this.position.z);
            if (d >= 4.8 && d <= 10.8) {
              const res = player.takeDamage(this.getScaledAttackDamage(1.25), this.position, 10.0);
              if (onPlayerHitResult) onPlayerHitResult(res);
            }
          }
        } else if (this.currentPattern === 'cross_beam') {
          for (let k = 0; k < 4; k++) {
            const a = this.crossAngle + (k * Math.PI) / 2;
            const endPos = new THREE.Vector3(
              this.position.x + Math.sin(a) * 13.5,
              this.position.y + 0.6,
              this.position.z + Math.cos(a) * 13.5
            );
            this.vfx.spawnDashTrail(this.position, endPos, 0xd478ff);
          }
          this.cameraController.addShake(COMBAT_CONFIG.HEAVY_HIT_SHAKE);
          if (this._isPlayerInCross(player, 2.2, 13.5, this.crossAngle)) {
            const res = player.takeDamage(this.getScaledAttackDamage(1.2), this.position, 9.0);
            if (onPlayerHitResult) onPlayerHitResult(res);
          }
        } else {
          // Gravity Nova Blast (6.8u)
          this.vfx.spawnShockwaveRing(this.position.x, this.position.z, 6.8, 0xc76bff, 0.44);
          this.cameraController.addShake(COMBAT_CONFIG.ULT_SHAKE * 0.85);
          if (this.isPlayerInCircle(player, this.position.x, this.position.z, 6.8)) {
            const res = player.takeDamage(this.getScaledAttackDamage(1.35), this.position, 11.0);
            if (onPlayerHitResult) onPlayerHitResult(res);
          }
        }
      }

      if (this.stateTimer <= 0) {
        // Transition seamlessly from Stage 1 Inner Slam -> Stage 2 Outer Donut Ring!
        if (this.currentPattern === 'seismic_donut' && this.donutStage === 0) {
          this.donutStage = 1;
          this.state = 'WINDUP';
          this.windupDuration = 0.56 * (this.trialWindupMult || 1.0);
          this.stateTimer = this.windupDuration;
          this.hasAppliedAttackHit = false;
          this.activeTelegraph = this.vfx.createTelegraph('ring', {
            innerRadius: 5.2,
            outerRadius: 10.6,
          });
          this.activeTelegraph.setTransform(this.position.x, this.position.z, 0);
          return;
        }
        this.state = 'RECOVERY';
        this.stateTimer = this.recoveryDuration;
        this.attackCooldown = 1.45 * (this.trialCdMult || 1.0);
      }
      return;
    }

    if (this.state === 'RECOVERY') {
      this.stateTimer -= dt;
      this.shoulderPivot.rotation.x *= Math.max(0, 1 - dt * 5);
      this.leftShoulderPivot.rotation.x *= Math.max(0, 1 - dt * 5);
      if (this.stateTimer <= 0) {
        this.resetPose();
        this.leftShoulderPivot.rotation.set(0, 0, 0);
        this.state = 'CHASE';
      }
    }
  }
}
