import * as THREE from 'three';
import { COMBAT_CONFIG } from '../../config/constants.js';
import { EnemyBase } from '../enemyBase.js';

/**
 * Step 07 New Archetype 3: 유적 파수꾼 (Ruin Construct)
 * - Heavy ancient-ruins mini-boss sentinel (drops: raiderMark x3)
 * - Floating rotating octahedron core + 2 orbiting stone monolith shards + massive twin stone arms
 * - High HP, high poise resistance, slow menacing movement
 * - Alternates 2 clear telegraphed patterns:
 *   (A) Melee Slam: lifts both giant stone arms (1.1s + circular AoE telegraph) -> shockwave slam
 *   (B) Mid-Range Orb: bright charging core (1.2s + forward aim lane) -> slow high-impact energy orb
 */
export class RuinConstructEnemy extends EnemyBase {
  constructor(spawnCfg, deps) {
    super(
      {
        ...spawnCfg,
        name: '유적 파수꾼',
        level: spawnCfg.level ?? 6,
        baseHp: 165,
        baseAtk: 17,
        baseXp: 165,
        drops: { raiderMark: 3 },
        moveSpeed: 2.55,
        aggroRadius: 20,
        attackRange: 13.5,
        bodyRadius: 1.05,
        hitHeight: 1.75,
        poise: 0.78,
      },
      deps
    );

    this.patternIndex = 0;
    this.currentPattern = 'slam';
    this.slamRadius = 4.65;
    this.orbProjectiles = [];
    this._orbPosTmp = new THREE.Vector3();
  }

  buildModel() {
    const stoneDarkMat = new THREE.MeshStandardMaterial({
      color: 0x525a62,
      flatShading: true,
      roughness: 0.88,
      metalness: 0.12,
    });
    const stoneLightMat = new THREE.MeshStandardMaterial({
      color: 0x76808a,
      flatShading: true,
      roughness: 0.82,
      metalness: 0.1,
    });
    const goldRuneMat = new THREE.MeshStandardMaterial({
      color: 0xc9a95c,
      flatShading: true,
      roughness: 0.42,
      metalness: 0.45,
    });
    this.coreMat = new THREE.MeshStandardMaterial({
      color: 0x7de8f7,
      emissive: 0x3ec5de,
      emissiveIntensity: 0.75,
      flatShading: true,
      roughness: 0.25,
    });
    this.coreMat.userData.baseEmissive = 0x3ec5de;
    this.coreMat.userData.baseEmissiveIntensity = 0.75;

    this.glowMaterials.push(stoneDarkMat, stoneLightMat, this.coreMat);

    // Floating Rotating Octahedron Core
    this.coreMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.54, 0), this.coreMat);
    this.coreMesh.position.y = 1.65;
    this.bodyPivot.add(this.coreMesh);

    // Ancient Stone Crown & Lower Anchor Ring framing core
    const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.78, 0.42, 6), stoneLightMat);
    topCap.position.y = 2.42;
    this.bodyPivot.add(topCap);

    const runeRing = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.07, 5, 12), goldRuneMat);
    runeRing.rotation.x = Math.PI / 2;
    runeRing.position.y = 1.65;
    this.bodyPivot.add(runeRing);

    const baseAnchor = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.72, 6), stoneDarkMat);
    baseAnchor.rotation.x = Math.PI;
    baseAnchor.position.y = 0.78;
    this.bodyPivot.add(baseAnchor);

    // Orbiting Stone Pillar Shards (2 floating pillars circling the core)
    this.orbitPivot = new THREE.Group();
    this.orbitPivot.position.y = 1.65;
    this.bodyPivot.add(this.orbitPivot);

    const shardGeom = new THREE.BoxGeometry(0.28, 1.05, 0.28);
    const shardA = new THREE.Mesh(shardGeom, stoneLightMat);
    shardA.position.set(1.08, 0.1, 0);
    shardA.rotation.z = 0.16;
    this.orbitPivot.add(shardA);

    const shardB = new THREE.Mesh(shardGeom, stoneLightMat);
    shardB.position.set(-1.08, -0.08, 0);
    shardB.rotation.z = -0.16;
    this.orbitPivot.add(shardB);

    // Giant Stone Block Arms (Left + Right)
    const buildStoneArm = (side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 1.18, 2.02, 0.1);
      const upper = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.85, 0.56), stoneDarkMat);
      upper.position.y = -0.35;
      pivot.add(upper);

      const band = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 0.62), goldRuneMat);
      band.position.y = -0.78;
      pivot.add(band);

      const fist = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.92, 0.72), stoneLightMat);
      fist.position.y = -1.26;
      pivot.add(fist);

      this.bodyPivot.add(pivot);
      return pivot;
    };

    this.leftArmPivot = buildStoneArm(-1);
    this.rightArmPivot = buildStoneArm(1);
  }

  _clearOrbs() {
    for (const orb of this.orbProjectiles) {
      this.scene.remove(orb.mesh);
      orb.mesh.geometry.dispose();
      orb.mesh.material.dispose();
    }
    this.orbProjectiles = [];
  }

  die() {
    this._clearOrbs();
    super.die();
  }

  dispose() {
    this._clearOrbs();
    super.dispose();
  }

  resetPose() {
    super.resetPose();
    if (this.leftArmPivot) this.leftArmPivot.rotation.set(0, 0, 0);
    if (this.rightArmPivot) this.rightArmPivot.rotation.set(0, 0, 0);
  }

  update(dt, player, onPlayerHitResult) {
    super.update(dt, player, onPlayerHitResult);

    // Update active energy orbs independently so shots finish cleanly even during recovery
    if (this.orbProjectiles.length > 0 && !this.dead) {
      for (let i = this.orbProjectiles.length - 1; i >= 0; i--) {
        const orb = this.orbProjectiles[i];
        orb.life -= dt;
        orb.mesh.position.x += orb.vx * dt;
        orb.mesh.position.z += orb.vz * dt;
        const groundY = this.terrain.getHeight(orb.mesh.position.x, orb.mesh.position.z);
        orb.mesh.position.y = Math.max(groundY + 0.95, orb.y);
        orb.mesh.rotation.x += dt * 4.5;
        orb.mesh.rotation.y += dt * 6.0;

        const dToPlayer = Math.hypot(
          player.position.x - orb.mesh.position.x,
          player.position.z - orb.mesh.position.z
        );
        const hitPlayer = !player.dead && dToPlayer <= 1.25;
        if (hitPlayer || orb.life <= 0) {
          this.vfx.spawnShockwaveRing(
            orb.mesh.position.x,
            orb.mesh.position.z,
            2.4,
            0x7de8f7,
            0.34
          );
          this._orbPosTmp.copy(orb.mesh.position);
          this.vfx.spawnHitBurst(this._orbPosTmp, 0x9cf4ff, 12, 6.8);
          if (hitPlayer || this.isPlayerInCircle(player, orb.mesh.position.x, orb.mesh.position.z, 2.0)) {
            const res = player.takeDamage(this.getScaledAttackDamage(0.95), orb.mesh.position, 8.0);
            if (onPlayerHitResult) onPlayerHitResult(res, this);
          }
          this.scene.remove(orb.mesh);
          orb.mesh.geometry.dispose();
          orb.mesh.material.dispose();
          this.orbProjectiles.splice(i, 1);
        }
      }
    }
  }

  _animateHover(dt, spinMult = 1) {
    this.bodyPivot.position.y = Math.sin(this.animTime * 2.5 + this.spawnX) * 0.14;
    this.coreMesh.rotation.y += dt * 2.2 * spinMult;
    this.coreMesh.rotation.x += dt * 1.1 * spinMult;
    this.orbitPivot.rotation.y -= dt * 1.5 * spinMult;
  }

  animateIdle(dt) {
    this._animateHover(dt || 0.016, 1.0);
  }

  animateChase(dt) {
    this._animateHover(dt || 0.016, 1.4);
    const sway = Math.sin(this.animTime * 3.2) * 0.14;
    this.leftArmPivot.rotation.x = sway;
    this.rightArmPivot.rotation.x = -sway;
  }

  updateChase(dt, player, distToPlayer) {
    this.animateChase(dt);

    if (this.attackCooldown <= 0) {
      if (distToPlayer <= 5.3) {
        // Close range favors slam, alternating with orb every 2nd cycle if mid-range
        this._startPattern(this.patternIndex % 2 === 0 ? 'slam' : 'orb', player);
        return;
      }
      if (distToPlayer <= this.attackRange) {
        // Mid-range opens with orb or advances to slam
        if (this.patternIndex % 2 === 1 || distToPlayer > 7.5) {
          this._startPattern('orb', player);
          return;
        }
      }
    }

    this.moveToward(player.position.x, player.position.z, this.moveSpeed, dt);
  }

  _startPattern(kind, player) {
    this.currentPattern = kind;
    this.patternIndex += 1;
    this.state = 'WINDUP';
    this.stateTimer = 0;
    this.hasAppliedAttackHit = false;
    this.faceTarget(player.position.x, player.position.z, 1, 18);

    if (kind === 'slam') {
      this.windupDuration = 1.1;
      this.activeDuration = 0.3;
      this.recoveryDuration = 0.95;
      this.activeTelegraph = this.vfx.createTelegraph('circle', { radius: this.slamRadius });
      this.activeTelegraph.setTransform(this.position.x, this.position.z, 0);
    } else {
      this.windupDuration = 1.2;
      this.activeDuration = 0.25;
      this.recoveryDuration = 0.9;
      this.activeTelegraph = this.vfx.createTelegraph('rect', { width: 1.5, length: 13.0 });
      this.activeTelegraph.setTransform(this.position.x, this.position.z, this.yaw);
    }
  }

  updateWindup(dt, player) {
    this.stateTimer += dt;
    const p = Math.min(1, this.stateTimer / this.windupDuration);
    this._animateHover(dt, 1.5 + p * 4.0);

    if (this.currentPattern === 'slam') {
      // Raise BOTH giant stone arms high overhead
      this.leftArmPivot.rotation.set(-2.65 * p, 0, 0.22 * p);
      this.rightArmPivot.rotation.set(-2.65 * p, 0, -0.22 * p);
      this.bodyPivot.position.y += 0.32 * p;
      this.setRedTelegraphGlow(0.35 + p * 0.9);
      if (this.activeTelegraph) {
        this.activeTelegraph.setTransform(this.position.x, this.position.z, 0);
        this.activeTelegraph.setProgress(p);
      }
    } else {
      // Mid-range orb charge: track lightly for first 45%, then lock firing corridor
      if (p < 0.45) {
        this.faceTarget(player.position.x, player.position.z, dt, 4.0);
      }
      this.leftArmPivot.rotation.set(-1.1 * p, 0.35 * p, 0.45 * p);
      this.rightArmPivot.rotation.set(-1.1 * p, -0.35 * p, -0.45 * p);
      this.coreMat.emissive.setHex(0x9cf7ff);
      this.coreMat.emissiveIntensity = 0.8 + p * 1.9;
      this.setRedTelegraphGlow(0.28 + p * 0.75);
      if (this.activeTelegraph) {
        this.activeTelegraph.setTransform(this.position.x, this.position.z, this.yaw);
        this.activeTelegraph.setProgress(p);
      }
    }

    if (this.stateTimer >= this.windupDuration) {
      this.state = 'ACTIVE';
      this.stateTimer = 0;
    }
  }

  updateActive(dt, player, onPlayerHitResult) {
    this.stateTimer += dt;
    const p = Math.min(1, this.stateTimer / this.activeDuration);
    this._animateHover(dt, 2.5);

    if (this.currentPattern === 'slam') {
      const slamAngle = THREE.MathUtils.lerp(-2.65, 0.32, p);
      this.leftArmPivot.rotation.set(slamAngle, 0, 0.08);
      this.rightArmPivot.rotation.set(slamAngle, 0, -0.08);

      if (p >= 0.45 && !this.hasAppliedAttackHit) {
        this.hasAppliedAttackHit = true;
        this.clearTelegraph();
        this.vfx.spawnShockwaveRing(
          this.position.x,
          this.position.z,
          this.slamRadius,
          0xff7d54,
          0.42
        );
        this.cameraController.addShake(COMBAT_CONFIG.HEAVY_HIT_SHAKE * 0.85);

        if (this.isPlayerInCircle(player, this.position.x, this.position.z, this.slamRadius)) {
          const res = player.takeDamage(this.getScaledAttackDamage(1.12), this.position, 10.0);
          if (onPlayerHitResult) onPlayerHitResult(res, this);
        }
      }
    } else {
      // Launch 1 slow, high-readability glowing energy orb
      if (!this.hasAppliedAttackHit) {
        this.hasAppliedAttackHit = true;
        this.clearTelegraph();

        const orbMesh = new THREE.Mesh(
          new THREE.IcosahedronGeometry(0.48, 0),
          new THREE.MeshBasicMaterial({ color: 0x8ef5ff })
        );
        const sx = this.position.x + Math.sin(this.yaw) * 1.15;
        const sz = this.position.z + Math.cos(this.yaw) * 1.15;
        const sy = this.position.y + 1.65;
        orbMesh.position.set(sx, sy, sz);
        this.scene.add(orbMesh);

        const speed = 11.2;
        this.orbProjectiles.push({
          mesh: orbMesh,
          vx: Math.sin(this.yaw) * speed,
          vz: Math.cos(this.yaw) * speed,
          y: sy,
          life: 2.1,
        });
      }
      this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(-1.1, -0.3, p);
      this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(-1.1, -0.3, p);
    }

    if (this.stateTimer >= this.activeDuration) {
      this.state = 'RECOVERY';
      this.stateTimer = 0;
    }
  }

  updateRecovery(dt) {
    this.stateTimer += dt;
    const p = Math.min(1, this.stateTimer / this.recoveryDuration);
    this._animateHover(dt, 1.0);

    this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, 0, p);
    this.leftArmPivot.rotation.y = THREE.MathUtils.lerp(this.leftArmPivot.rotation.y, 0, p);
    this.leftArmPivot.rotation.z = THREE.MathUtils.lerp(this.leftArmPivot.rotation.z, 0, p);
    this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, 0, p);
    this.rightArmPivot.rotation.y = THREE.MathUtils.lerp(this.rightArmPivot.rotation.y, 0, p);
    this.rightArmPivot.rotation.z = THREE.MathUtils.lerp(this.rightArmPivot.rotation.z, 0, p);

    if (this.stateTimer >= this.recoveryDuration) {
      this.state = 'CHASE';
      this.attackCooldown = 1.25;
    }
  }
}
