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
    this.ponytailTime = 0;
    this.ponytailAngleX = 0.12;
    this.ponytailAngleZ = 0;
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

    // Step 10: Cute 3.2-head Low-Poly Female Adventurer (~1.75u tall, crisp back silhouette)
    const ivoryMat = flatMat(0xf2ede2);
    const navyMat = flatMat(0x2a466b);
    const tightsMat = flatMat(0x2b3140);
    const bootMat = flatMat(0x4d392e);
    const skinMat = flatMat(0xf6d8bf);
    const hairMat = flatMat(0xf0cf74, { roughness: 0.72 });
    const hairShadeMat = flatMat(0xe0bc5c, { roughness: 0.74 });
    const ribbonMat = flatMat(0x315482);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1b263b });
    const goldMat = flatMat(0xdfb85b, { metalness: 0.35, roughness: 0.4 });
    this.bladeMat = flatMat(0xd6e0e8, { metalness: 0.42, roughness: 0.34 });

    this.materials.push(ivoryMat, navyMat, tightsMat, bootMat, skinMat, hairMat, hairShadeMat, ribbonMat, goldMat);

    // 1. Slim Legs + Ankle Boots (hip pivot at y=0.56 so run swing never detaches)
    const buildLeg = (side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.1, 0.56, 0);

      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.34, 6), tightsMat);
      thigh.position.y = -0.17;
      pivot.add(thigh);

      const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.068, 0.24, 6), bootMat);
      boot.position.y = -0.44;
      boot.castShadow = true;
      pivot.add(boot);

      const bootTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.067, 0.065, 0.036, 6), goldMat);
      bootTrim.position.y = -0.325;
      pivot.add(bootTrim);

      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.14), bootMat);
      shoe.position.set(0, -0.52, 0.032);
      pivot.add(shoe);

      this.bodyGroup.add(pivot);
      return pivot;
    };
    this.leftLeg = buildLeg(-1);
    this.rightLeg = buildLeg(1);

    // 2. 8-Sided A-Line Flare Skirt (Deep Blue + Gold Hem Trim)
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.365, 0.42, 8), navyMat);
    skirt.position.y = 0.65;
    skirt.castShadow = true;
    this.bodyGroup.add(skirt);

    const skirtGoldHem = new THREE.Mesh(new THREE.CylinderGeometry(0.352, 0.376, 0.048, 8), goldMat);
    skirtGoldHem.position.y = 0.46;
    this.bodyGroup.add(skirtGoldHem);

    // 3. Slim Waist Belt & Tapered Ivory Tunic + Deep-Blue Capelet Collar
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.165, 0.075, 8), bootMat);
    belt.position.y = 0.87;
    this.bodyGroup.add(belt);

    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.075, 0.04), goldMat);
    buckle.position.set(0, 0.87, 0.16);
    this.bodyGroup.add(buckle);

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.15, 0.34, 8), ivoryMat);
    torso.scale.set(1.06, 1, 0.78);
    torso.position.y = 1.06;
    torso.castShadow = true;
    this.bodyGroup.add(torso);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.23, 0.09, 8), navyMat);
    collar.scale.set(1.05, 1, 0.84);
    collar.position.y = 1.21;
    this.bodyGroup.add(collar);

    const brooch = new THREE.Mesh(new THREE.OctahedronGeometry(0.052, 0), goldMat);
    brooch.position.set(0, 1.19, 0.185);
    this.bodyGroup.add(brooch);

    // Short refined back capelet (pivoted at shoulders, leaves ponytail & skirt silhouette clear!)
    this.cloak = new THREE.Group();
    this.cloak.position.set(0, 1.22, -0.13);
    this.cloak.rotation.x = 0.16;
    const capeBody = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.045), navyMat);
    capeBody.position.set(0, -0.18, -0.02);
    capeBody.castShadow = true;
    this.cloak.add(capeBody);
    const capeTrim = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.036, 0.05), goldMat);
    capeTrim.position.set(0, -0.35, -0.02);
    this.cloak.add(capeTrim);
    this.bodyGroup.add(this.cloak);

    // 4. Neck, Head (SphereGeometry 0.24, 10x8) & Simple Navy Eyes
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.078, 0.12, 6), skinMat);
    neck.position.y = 1.28;
    this.bodyGroup.add(neck);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), skinMat);
    head.position.y = 1.5;
    head.castShadow = true;
    this.bodyGroup.add(head);

    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.066, 0.028), eyeMat);
    eyeL.position.set(-0.082, 1.49, 0.222);
    this.bodyGroup.add(eyeL);

    const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.066, 0.028), eyeMat);
    eyeR.position.set(0.082, 1.49, 0.222);
    this.bodyGroup.add(eyeR);

    // 5. Blonde Hair Silhouette: Top Cap + Back Shell + Bangs + Side Locks + Ribbon + Animated Ponytail
    const hairTop = new THREE.Mesh(
      new THREE.SphereGeometry(0.264, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
      hairMat
    );
    hairTop.position.set(0, 1.525, -0.01);
    this.bodyGroup.add(hairTop);

    const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.254, 10, 8), hairMat);
    hairBack.position.set(0, 1.495, -0.048);
    this.bodyGroup.add(hairBack);

    // Sculpted 3-block front bangs cleanly above eyes (zero eye/skin clipping)
    const bangMid = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.095, 0.07), hairMat);
    bangMid.position.set(0, 1.645, 0.218);
    bangMid.rotation.x = 0.24;
    this.bodyGroup.add(bangMid);

    const bangL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.115, 0.07), hairShadeMat);
    bangL.position.set(-0.132, 1.622, 0.2);
    bangL.rotation.set(0.2, -0.32, 0.14);
    this.bodyGroup.add(bangL);

    const bangR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.115, 0.07), hairShadeMat);
    bangR.position.set(0.132, 1.622, 0.2);
    bangR.rotation.set(0.2, 0.32, -0.14);
    this.bodyGroup.add(bangR);

    // Side locks framing face down to jawline
    const lockGeom = new THREE.CylinderGeometry(0.046, 0.022, 0.28, 5);
    const lockL = new THREE.Mesh(lockGeom, hairShadeMat);
    lockL.position.set(-0.215, 1.39, 0.095);
    lockL.rotation.set(0.1, 0, 0.12);
    this.bodyGroup.add(lockL);

    const lockR = new THREE.Mesh(lockGeom, hairShadeMat);
    lockR.position.set(0.215, 1.39, 0.095);
    lockR.rotation.set(0.1, 0, -0.12);
    this.bodyGroup.add(lockR);

    // Back Ribbon Tie
    const ribbonGroup = new THREE.Group();
    ribbonGroup.position.set(0, 1.5, -0.285);
    const bowWingGeom = new THREE.ConeGeometry(0.068, 0.16, 4);
    const bowL = new THREE.Mesh(bowWingGeom, ribbonMat);
    bowL.rotation.z = -Math.PI / 2;
    bowL.position.set(-0.085, 0, 0);
    ribbonGroup.add(bowL);
    const bowR = new THREE.Mesh(bowWingGeom, ribbonMat);
    bowR.rotation.z = Math.PI / 2;
    bowR.position.set(0.085, 0, 0);
    ribbonGroup.add(bowR);
    const bowKnot = new THREE.Mesh(new THREE.OctahedronGeometry(0.044, 0), goldMat);
    ribbonGroup.add(bowKnot);
    this.bodyGroup.add(ribbonGroup);

    // 3-Segment Tapered Ponytail Pivot (dynamic swing during move / jump / dodge!)
    this.ponytailPivot = new THREE.Group();
    this.ponytailPivot.position.set(0, 1.49, -0.295);
    this.bodyGroup.add(this.ponytailPivot);

    const tailSeg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.115, 0.24, 7), hairMat);
    tailSeg1.position.set(0, -0.105, -0.055);
    tailSeg1.rotation.x = 0.36;
    this.ponytailPivot.add(tailSeg1);

    this.ponytailMidPivot = new THREE.Group();
    this.ponytailMidPivot.position.set(0, -0.21, -0.105);
    this.ponytailPivot.add(this.ponytailMidPivot);

    const tailSeg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.072, 0.27, 7), hairMat);
    tailSeg2.position.set(0, -0.13, -0.025);
    tailSeg2.rotation.x = 0.14;
    this.ponytailMidPivot.add(tailSeg2);

    const tailTip = new THREE.Mesh(new THREE.ConeGeometry(0.072, 0.23, 7), hairShadeMat);
    tailTip.rotation.x = Math.PI - 0.12;
    tailTip.position.set(0, -0.36, -0.05);
    this.ponytailMidPivot.add(tailTip);

    // 6. Narrow Shoulders & Slim Arms (no bulky buckler blocking back silhouette!)
    const buildArm = (pivot) => {
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.23, 6), ivoryMat);
      upper.position.y = -0.115;
      pivot.add(upper);

      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.046, 0.18, 6), navyMat);
      cuff.position.y = -0.3;
      pivot.add(cuff);

      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.052, 6, 5), skinMat);
      hand.position.y = -0.415;
      pivot.add(hand);
    };

    this.leftShoulderPivot = new THREE.Group();
    this.leftShoulderPivot.position.set(-0.255, 1.2, 0);
    buildArm(this.leftShoulderPivot);
    this.bodyGroup.add(this.leftShoulderPivot);

    // Right Shoulder -> Arm -> Weapon Pivot -> Sleek Adventurer Rapier / Light One-Handed Sword
    this.rightShoulderPivot = new THREE.Group();
    this.rightShoulderPivot.position.set(0.255, 1.2, 0);
    buildArm(this.rightShoulderPivot);
    this.bodyGroup.add(this.rightShoulderPivot);

    this.weaponPivot = new THREE.Group();
    this.weaponPivot.position.set(0, -0.42, 0.06);
    this.rightShoulderPivot.add(this.weaponPivot);

    this.swordGroup = new THREE.Group();
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.034, 0.26, 6), bootMat);
    handle.position.y = -0.04;
    this.swordGroup.add(handle);

    const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.046, 0), goldMat);
    pommel.position.y = -0.18;
    this.swordGroup.add(pommel);

    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.055, 0.075), goldMat);
    guard.position.y = 0.1;
    this.swordGroup.add(guard);

    const guardBow = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.016, 4, 8, Math.PI), goldMat);
    guardBow.rotation.z = -Math.PI / 2;
    guardBow.position.set(0, 0.02, 0.055);
    this.swordGroup.add(guardBow);

    this.bladeMesh = new THREE.Mesh(new THREE.BoxGeometry(0.064, 1.18, 0.028), this.bladeMat);
    this.bladeMesh.position.y = 0.71;
    this.bladeMesh.castShadow = true;
    this.swordGroup.add(this.bladeMesh);

    const bladeTip = new THREE.Mesh(new THREE.ConeGeometry(0.044, 0.22, 4), this.bladeMat);
    bladeTip.rotation.y = Math.PI / 4;
    bladeTip.position.y = 1.41;
    this.swordGroup.add(bladeTip);

    // Step 13: Golden Yellow Blade Aura Shell (lights up clearly during Flash Sever enchantment!)
    this.bladeAuraMat = new THREE.MeshBasicMaterial({
      color: 0xffe04a,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.bladeAuraMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.095, 1.38, 6), this.bladeAuraMat);
    this.bladeAuraMesh.position.y = 0.82;
    this.bladeAuraMesh.visible = false;
    this.swordGroup.add(this.bladeAuraMesh);

    this.bladeAuraCore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.135, 1.44, 6, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xffc824,
        transparent: true,
        opacity: 0.26,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    this.bladeAuraCore.position.y = 0.82;
    this.bladeAuraCore.visible = false;
    this.swordGroup.add(this.bladeAuraCore);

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
    this.bladeEnchanted = active;
    if (this.bladeAuraMesh) this.bladeAuraMesh.visible = active;
    if (this.bladeAuraCore) this.bladeAuraCore.visible = active;
    if (this.hitFlashTimer > 0) return;
    if (active) {
      // Vivid golden-yellow Flash Sever aura!
      this.bladeMat.emissive.setHex(0xffcf2e);
      this.bladeMat.emissiveIntensity = 1.15;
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
              ? 0xffe45c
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
        // Step 17: Free climbing everywhere — smooth uphill slowdown >= 35 deg (min 0.55x), no downhill penalty
        let climbSpeedMult = 1.0;
        if (this.isGrounded) {
          const probeDist = 1.2;
          const curH = this.terrain.getHeight(this.position.x, this.position.z);
          const aheadH = this.terrain.getHeight(
            this.position.x + moveDir.x * probeDist,
            this.position.z + moveDir.z * probeDist
          );
          const rise = aheadH - curH;
          if (rise > 0) {
            const uphillDeg = (Math.atan2(rise, probeDist) * 180) / Math.PI;
            if (uphillDeg >= 35) {
              const t = Math.min(1, (uphillDeg - 35) / 30);
              climbSpeedMult = 1 - t * 0.45; // 1.0 at 35 deg -> 0.55 at 65+ deg
            }
          }
        }

        const speedFactor = (0.45 + 0.55 * moveMag) * climbSpeedMult;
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
      PLAYER_CONFIG.RADIUS,
      undefined,
      this.position.y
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

    const groundY = this._sampleSupportGroundY(px, pz);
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
    } else if (groundY < this.position.y - 1.15) {
      // Stepped off a sheer vertical drop -> fall smoothly
      this.isGrounded = false;
      this.vy = 0;
      this.position.set(px, this.position.y, pz);
    } else {
      this.position.set(px, groundY, pz);
    }

    this.root.position.copy(this.position);
    this.root.rotation.y = this.yaw;

    // Secondary Ponytail Swing Animation + Golden Blade Aura Pulse
    this._updatePonytail(dt, moveMag);
    if (this.bladeEnchanted && this.bladeAuraMesh && this.bladeAuraCore) {
      const pulse = 1 + Math.sin(this.ponytailTime * 15) * 0.14;
      this.bladeAuraMesh.scale.set(pulse, 1, pulse);
      this.bladeAuraCore.scale.set(pulse * 1.15, 1, pulse * 1.15);
      this.bladeAuraCore.rotation.y += dt * 7;
      this.bladeAuraMat.opacity = 0.42 + Math.sin(this.ponytailTime * 18) * 0.12;
    }

    this.iframeRing.visible = this.dodgeIFrameTimer > 0;
    if (this.iframeRing.visible) {
      this.iframeRing.rotation.z += dt * 8;
      this.iframeRingMat.opacity = (this.dodgeIFrameTimer / PLAYER_CONFIG.DODGE_IFRAMES) * 0.85;
    }
  }

  /**
   * Step 17: Steep-slope lower-body penetration guard.
   * Compares center (px, pz) against 4 cardinal perimeter probes + facing probe at radius * 0.45,
   * lifting feet smoothly toward the uphill edge on steep slopes so boots & skirt never sink into triangles!
   */
  _sampleSupportGroundY(px, pz) {
    const centerY = this.terrain.getHeight(px, pz);
    const r = PLAYER_CONFIG.RADIUS * 0.45;
    const hE = this.terrain.getHeight(px + r, pz);
    const hW = this.terrain.getHeight(px - r, pz);
    const hS = this.terrain.getHeight(px, pz + r);
    const hN = this.terrain.getHeight(px, pz - r);
    const hFwd = this.terrain.getHeight(
      px + Math.sin(this.yaw) * r,
      pz + Math.cos(this.yaw) * r
    );
    const maxEdgeY = Math.max(hE, hW, hS, hN, hFwd);
    const diff = maxEdgeY - centerY;
    if (diff <= 0.02) return centerY;
    // Smoothly blend toward uphill support height as slope steepens (zero float on flat ground!)
    const blend = Math.min(1.0, diff / 0.14);
    return centerY + diff * (0.35 + 0.65 * blend);
  }

  _updatePonytail(dt, moveMag) {
    if (!this.ponytailPivot || !this.ponytailMidPivot) return;
    this.ponytailTime += dt;

    let targetX = 0.1 + Math.sin(this.ponytailTime * 2.2) * 0.035;
    let targetZ = Math.sin(this.ponytailTime * 1.45) * 0.04;

    if (this.isDodging) {
      targetX = 0.95;
      targetZ = 0;
    } else if (this.isAttacking || this.skillPoseTimer > 0) {
      targetX = 0.48;
      targetZ = Math.sin(this.ponytailTime * 14) * 0.2;
    } else if (moveMag > 0.01) {
      targetX = 0.26 + moveMag * 0.46 + Math.abs(Math.cos(this.runCycle)) * 0.14;
      targetZ = Math.sin(this.runCycle) * 0.24 * moveMag;
    }

    if (!this.isGrounded) {
      const airLift = Math.max(-0.32, Math.min(0.75, -this.vy * 0.07));
      targetX += airLift;
    }

    const follow = 1 - Math.exp(-12 * dt);
    this.ponytailAngleX += (targetX - this.ponytailAngleX) * follow;
    this.ponytailAngleZ += (targetZ - this.ponytailAngleZ) * follow;

    this.ponytailPivot.rotation.set(this.ponytailAngleX, 0, this.ponytailAngleZ);
    this.ponytailMidPivot.rotation.set(
      this.ponytailAngleX * 0.42 + Math.sin(this.ponytailTime * 4.5) * 0.04,
      0,
      this.ponytailAngleZ * 0.65
    );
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
        this.skillSystem.onPlayerAttackHit(this, enemy, enemies, onEnemyHit, 'normal');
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
            ? 0xffe45c
            : 0xfff2cc;
      this._hitPosTmp.set(enemy.position.x, enemy.position.y + enemy.hitHeight, enemy.position.z);
      this.vfx.spawnHitBurst(this._hitPosTmp, sparkColor, dmgInfo.guarded ? 7 : 11, dmgInfo.guarded ? 5.2 : 6.8);

      if (onEnemyHit) onEnemyHit(enemy, killed, 'normal', dmgInfo.damage, dmgInfo);
    }
  }
}
