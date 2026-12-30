import * as THREE from 'three';

/**
 * Combat VFX & Game Feel Manager:
 * - Hitstop timer (50ms standard / 80ms Ultimate)
 * - Hit particles, heal particles, skill VFX (dash streak, water ring, faultline fissures + rock shards)
 * - Weapon slash arc trail
 * - Ground attack telegraph meshes (circle, sector/cone, rect) with fill progress
 */
export class VFXManager {
  constructor(scene, terrain) {
    this.scene = scene;
    this.terrain = terrain;
    this.hitstopTimer = 0;

    this.particles = [];
    this.temporaryMeshes = [];

    this.particleGeom = new THREE.OctahedronGeometry(0.14, 0);
    this.rockShardGeom = new THREE.ConeGeometry(0.32, 1.35, 5);
  }

  triggerHitstop(duration = 0.05) {
    this.hitstopTimer = Math.max(this.hitstopTimer, duration);
  }

  isHitstopped() {
    return this.hitstopTimer > 0;
  }

  consumeHitstop(dt) {
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return true;
    }
    return false;
  }

  spawnHitBurst(pos, color = 0xfff0cc, count = 10, speed = 6.5) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.95,
      });
      const mesh = new THREE.Mesh(this.particleGeom, mat);
      mesh.position.copy(pos);
      const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      const spd = speed * (0.55 + Math.random() * 0.7);
      const vel = new THREE.Vector3(
        Math.cos(angle) * spd,
        2.2 + Math.random() * 3.8,
        Math.sin(angle) * spd
      );
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel,
        life: 0.28 + Math.random() * 0.16,
        maxLife: 0.44,
        gravity: 16,
      });
    }
  }

  spawnHealBurst(pos, colorA = 0x6cd8f0, colorB = 0xc5f5ff, count = 14) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? colorA : colorB,
        transparent: true,
        opacity: 0.9,
      });
      const mesh = new THREE.Mesh(this.particleGeom, mat);
      const angle = (i / count) * Math.PI * 2;
      const r = 0.55 + (i % 3) * 0.24;
      mesh.position.set(pos.x + Math.cos(angle) * r, pos.y + 0.25, pos.z + Math.sin(angle) * r);
      const vel = new THREE.Vector3(Math.cos(angle) * 0.55, 2.8 + (i % 3) * 0.75, Math.sin(angle) * 0.55);
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel,
        life: 0.58,
        maxLife: 0.58,
        gravity: -1.4,
      });
    }
  }

  spawnDashTrail(fromPos, toPos, color = 0x9cf0ff) {
    const dx = toPos.x - fromPos.x;
    const dy = toPos.y - fromPos.y;
    const dz = toPos.z - fromPos.z;
    const len = Math.hypot(dx, dy, dz);
    if (len < 0.3) return;

    const geom = new THREE.BoxGeometry(0.42, 0.16, len);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.set(
      (fromPos.x + toPos.x) * 0.5,
      (fromPos.y + toPos.y) * 0.5 + 1.05,
      (fromPos.z + toPos.z) * 0.5
    );
    mesh.lookAt(toPos.x, toPos.y + 1.05, toPos.z);
    this.scene.add(mesh);

    this.temporaryMeshes.push({
      mesh,
      life: 0.24,
      maxLife: 0.24,
    });
  }

  spawnSlashArc(origin, yaw, radius, comboIndex = 0, color = 0xe8f6ff) {
    const arcSpan = Math.PI * 0.75;
    const geom = new THREE.RingGeometry(radius * 0.48, radius * 0.98, 18, 1, -arcSpan / 2, arcSpan);
    geom.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.set(origin.x, origin.y + 1.05, origin.z);
    mesh.rotation.y = yaw - Math.PI / 2;
    mesh.rotation.z = comboIndex % 2 === 0 ? 0.16 : -0.16;
    this.scene.add(mesh);

    this.temporaryMeshes.push({
      mesh,
      life: 0.17,
      maxLife: 0.17,
      spinY: comboIndex % 2 === 0 ? -5.0 : 5.0,
    });
  }

  spawnShockwaveRing(x, z, maxRadius, color = 0xff7755, duration = 0.36) {
    const y = this.terrain.getHeight(x, z) + 0.18;
    const geom = new THREE.RingGeometry(0.76, 1.0, 32);
    geom.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(0.5);
    this.scene.add(mesh);

    this.temporaryMeshes.push({
      mesh,
      life: duration,
      maxLife: duration,
      expandTo: maxRadius,
    });
  }

  /**
   * [Q] Faultline Judgment VFX:
   * 5 radial glowing ground fissure meshes following terrain height + erupting low-poly rock shards.
   */
  spawnFaultlineJudgment(cx, cz, radius, isAftershock = false) {
    const numLines = 5;
    const segments = 5;
    const lineColor = isAftershock ? 0xffb35c : 0xffe08a;
    const rockColor = isAftershock ? 0x8a6d58 : 0x6a7076;
    const duration = isAftershock ? 0.85 : 1.15;

    this.spawnShockwaveRing(cx, cz, radius, lineColor, 0.45);

    for (let i = 0; i < numLines; i++) {
      const baseAngle = (i / numLines) * Math.PI * 2 + (isAftershock ? 0.31 : 0.12);
      for (let s = 0; s < segments; s++) {
        const r0 = (s / segments) * radius;
        const r1 = ((s + 1) / segments) * radius;
        const rMid = (r0 + r1) * 0.5;
        const jitter = ((i + s) % 2 === 0 ? 1 : -1) * 0.08;
        const angle = baseAngle + jitter;

        const px = cx + Math.sin(angle) * rMid;
        const pz = cz + Math.cos(angle) * rMid;
        const py = this.terrain.getHeight(px, pz) + 0.16;

        const segLen = (r1 - r0) * 1.12;
        const segWidth = (1 - s / (segments + 1)) * 0.72 + 0.24;
        const crackGeom = new THREE.PlaneGeometry(segWidth, segLen);
        crackGeom.rotateX(-Math.PI / 2);
        const crackMat = new THREE.MeshBasicMaterial({
          color: lineColor,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.92,
          depthWrite: false,
        });
        const crackMesh = new THREE.Mesh(crackGeom, crackMat);
        crackMesh.position.set(px, py, pz);
        crackMesh.rotation.y = angle;
        this.scene.add(crackMesh);

        this.temporaryMeshes.push({
          mesh: crackMesh,
          life: duration,
          maxLife: duration,
        });

        // Erupting rock shards along the fissure
        if (s >= 1) {
          const shardMat = new THREE.MeshStandardMaterial({
            color: rockColor,
            emissive: lineColor,
            emissiveIntensity: 0.25,
            flatShading: true,
            transparent: true,
            opacity: 0.98,
          });
          const shard = new THREE.Mesh(this.rockShardGeom, shardMat);
          const sc = 0.75 + ((i + s) % 3) * 0.35;
          shard.scale.set(sc, sc * 1.2, sc);
          shard.position.set(px, py + 0.2, pz);
          shard.rotation.set((s % 2 ? 0.28 : -0.22), angle, (i % 2 ? 0.25 : -0.25));
          this.scene.add(shard);

          this.particles.push({
            mesh: shard,
            vel: new THREE.Vector3(
              Math.sin(angle) * (2.5 + s * 0.6),
              7.5 + (s % 3) * 2.4,
              Math.cos(angle) * (2.5 + s * 0.6)
            ),
            life: 0.65 + (s % 2) * 0.15,
            maxLife: 0.8,
            gravity: 22,
            keepScale: true,
          });
        }
      }
    }
  }

  /**
   * Creates a ground attack telegraph (outline + growing fill indicator).
   * kind: 'circle' | 'sector' | 'rect'
   */
  createTelegraph(kind, params) {
    const group = new THREE.Group();
    const borderMat = new THREE.MeshBasicMaterial({
      color: 0xff3b30,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    const fillMat = new THREE.MeshBasicMaterial({
      color: 0xff453a,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    });

    let fillMesh;
    if (kind === 'circle') {
      const r = params.radius;
      const borderGeom = new THREE.RingGeometry(Math.max(0.05, r - 0.18), r, 28);
      borderGeom.rotateX(-Math.PI / 2);
      group.add(new THREE.Mesh(borderGeom, borderMat));

      const fillGeom = new THREE.CircleGeometry(r, 28);
      fillGeom.rotateX(-Math.PI / 2);
      fillMesh = new THREE.Mesh(fillGeom, fillMat);
      fillMesh.scale.set(0.05, 1, 0.05);
      group.add(fillMesh);
    } else if (kind === 'sector') {
      const r = params.radius;
      const arc = params.arcRad;
      const borderGeom = new THREE.RingGeometry(Math.max(0.05, r - 0.2), r, 22, 1, -arc / 2, arc);
      borderGeom.rotateX(-Math.PI / 2);
      group.add(new THREE.Mesh(borderGeom, borderMat));

      const fillGeom = new THREE.CircleGeometry(r, 22, -arc / 2, arc);
      fillGeom.rotateX(-Math.PI / 2);
      fillMesh = new THREE.Mesh(fillGeom, fillMat);
      fillMesh.scale.set(0.05, 1, 0.05);
      group.add(fillMesh);
    } else if (kind === 'rect') {
      const w = params.width;
      const l = params.length;
      const borderGeom = new THREE.PlaneGeometry(w, l);
      borderGeom.rotateX(-Math.PI / 2);
      borderGeom.translate(0, 0, l * 0.5);
      const baseMat = new THREE.MeshBasicMaterial({
        color: 0xff3b30,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      });
      group.add(new THREE.Mesh(borderGeom, baseMat));

      const fillGeom = new THREE.PlaneGeometry(w * 0.92, l);
      fillGeom.rotateX(-Math.PI / 2);
      fillGeom.translate(0, 0.02, l * 0.5);
      fillMesh = new THREE.Mesh(fillGeom, fillMat);
      fillMesh.scale.set(1, 1, 0.05);
      group.add(fillMesh);
    } else if (kind === 'ring') {
      const innerR = Math.max(0.2, params.innerRadius ?? 4.5);
      const outerR = Math.max(innerR + 0.5, params.outerRadius ?? 10.0);
      const outerBorderGeom = new THREE.RingGeometry(outerR - 0.22, outerR, 36);
      outerBorderGeom.rotateX(-Math.PI / 2);
      group.add(new THREE.Mesh(outerBorderGeom, borderMat));

      const innerBorderGeom = new THREE.RingGeometry(innerR, innerR + 0.22, 36);
      innerBorderGeom.rotateX(-Math.PI / 2);
      group.add(new THREE.Mesh(innerBorderGeom, borderMat));

      const ringFillGeom = new THREE.RingGeometry(innerR, outerR, 36);
      ringFillGeom.rotateX(-Math.PI / 2);
      fillMesh = new THREE.Mesh(ringFillGeom, fillMat);
      fillMesh.position.y = 0.02;
      group.add(fillMesh);
    } else if (kind === 'cross') {
      const w = params.width ?? 2.2;
      const l = params.length ?? 13.0;
      const baseMat = new THREE.MeshBasicMaterial({
        color: 0xc76bff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      });
      const armAGeom = new THREE.PlaneGeometry(w, l * 2);
      armAGeom.rotateX(-Math.PI / 2);
      group.add(new THREE.Mesh(armAGeom, baseMat));

      const armBGeom = new THREE.PlaneGeometry(l * 2, w);
      armBGeom.rotateX(-Math.PI / 2);
      group.add(new THREE.Mesh(armBGeom, baseMat));

      fillMat.color.setHex(0xd478ff);
      fillMesh = new THREE.Group();
      const fillAGeom = new THREE.PlaneGeometry(w * 0.88, l * 2);
      fillAGeom.rotateX(-Math.PI / 2);
      const fillA = new THREE.Mesh(fillAGeom, fillMat);
      fillA.position.y = 0.02;
      fillMesh.add(fillA);

      const fillBGeom = new THREE.PlaneGeometry(l * 2, w * 0.88);
      fillBGeom.rotateX(-Math.PI / 2);
      const fillB = new THREE.Mesh(fillBGeom, fillMat);
      fillB.position.y = 0.025;
      fillMesh.add(fillB);

      fillMesh.scale.set(0.08, 1, 0.08);
      group.add(fillMesh);
    }

    this.scene.add(group);
    return {
      kind,
      group,
      fillMesh,
      setTransform: (x, z, yaw = 0) => {
        const y = this.terrain.getHeight(x, z) + 0.14;
        group.position.set(x, y, z);
        if (kind === 'sector') {
          group.rotation.y = yaw - Math.PI / 2;
        } else if (kind === 'rect' || kind === 'cross') {
          group.rotation.y = yaw;
        }
      },
      setProgress: (p) => {
        const t = Math.max(0.05, Math.min(1, p));
        if (kind === 'rect') {
          fillMesh.scale.set(1, 1, t);
        } else if (kind === 'ring') {
          // Ring fills by pulsing opacity from 0.16 -> 0.72 so inner safe zone stays crystal clear!
          fillMat.opacity = 0.16 + t * 0.56;
          return;
        } else {
          fillMesh.scale.set(t, 1, t);
        }
        fillMat.opacity = 0.22 + t * 0.42;
      },
      dispose: () => {
        this.scene.remove(group);
        group.traverse((obj) => {
          if (obj.geometry) obj.geometry.dispose();
          if (obj.material) obj.material.dispose();
        });
      },
    };
  }

  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        p.mesh.material.dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += dt * 6;
      p.mesh.rotation.y += dt * 5;
      const ratio = p.life / p.maxLife;
      if (!p.keepScale) {
        p.mesh.scale.setScalar(0.35 + ratio * 0.85);
      }
      p.mesh.material.opacity = Math.min(1, ratio * 1.25);
    }

    for (let i = this.temporaryMeshes.length - 1; i >= 0; i--) {
      const item = this.temporaryMeshes[i];
      item.life -= dt;
      if (item.life <= 0) {
        this.scene.remove(item.mesh);
        item.mesh.geometry.dispose();
        item.mesh.material.dispose();
        this.temporaryMeshes.splice(i, 1);
        continue;
      }
      const ratio = item.life / item.maxLife;
      if (item.spinY) {
        item.mesh.rotation.y += item.spinY * dt;
      }
      if (item.expandTo) {
        const scale = 0.5 + (1 - ratio) * item.expandTo;
        item.mesh.scale.setScalar(scale);
      }
      item.mesh.material.opacity = ratio * 0.85;
    }
  }
}
