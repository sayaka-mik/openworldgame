import * as THREE from 'three';

/**
 * Third-person adventure camera with Pointer Lock control, terrain clearance,
 * and trauma-based micro camera shake.
 */
export class AdventureCamera {
  constructor(camera, domElement, terrain) {
    this.camera = camera;
    this.domElement = domElement;
    this.terrain = terrain;

    // Closer Genshin-style third-person default zoom
    this.yaw = 0;
    this.pitch = 0.22;
    this.distance = 6.8;
    this.minDistance = 4.6;
    this.maxDistance = 13.5;
    this.sensitivity = 0.0023;

    this.isLocked = false;
    this.modalOpen = false;
    this.shakeTrauma = 0;
    this.shakePhase = 0;

    this.currentLookAt = new THREE.Vector3();
    this.currentPos = new THREE.Vector3();
    this.renderOrigin = new THREE.Vector3();
    this._desiredLookAt = new THREE.Vector3();
    this._desiredPos = new THREE.Vector3();
    this._fwdTmp = new THREE.Vector3();
    this._rightTmp = new THREE.Vector3();
    this.initialized = false;

    this.onLockChange = null;
    this._bindEvents();
  }

  _bindEvents() {
    this.domElement.addEventListener('click', () => {
      if (!this.modalOpen && !this.isLocked) {
        this.requestLock();
      }
    });

    document.addEventListener('pointerlockchange', () => {
      this.isLocked = document.pointerLockElement === this.domElement;
      if (this.onLockChange) this.onLockChange(this.isLocked);
    });

    document.addEventListener('mousemove', (e) => {
      if (!this.isLocked || this.modalOpen) return;
      this.yaw -= e.movementX * this.sensitivity;
      this.pitch += e.movementY * this.sensitivity;
      this.pitch = Math.max(-0.18, Math.min(1.18, this.pitch));
    });

    window.addEventListener(
      'wheel',
      (e) => {
        if (this.modalOpen) return;
        this.distance = Math.max(
          this.minDistance,
          Math.min(this.maxDistance, this.distance + Math.sign(e.deltaY) * 0.75)
        );
      },
      { passive: true }
    );
  }

  requestLock() {
    if (this.domElement.requestPointerLock) {
      try {
        const res = this.domElement.requestPointerLock();
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      } catch {
        // Ignore browser rejection if user gesture expired
      }
    }
  }

  unlockPointer() {
    if (document.pointerLockElement && document.exitPointerLock) {
      document.exitPointerLock();
    }
  }

  setModalOpen(open) {
    this.modalOpen = open;
    if (open) {
      this.unlockPointer();
    }
  }

  addShake(amount) {
    this.shakeTrauma = Math.min(1.0, this.shakeTrauma + amount);
  }

  setRenderOrigin(ox, oz) {
    this.renderOrigin.set(ox, 0, oz);
  }

  /**
   * Forward horizontal direction (XZ) of camera look vector (zero-GC default scratch).
   */
  getForwardXZ(out = this._fwdTmp) {
    return out.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).normalize();
  }

  getRightXZ(out = this._rightTmp) {
    return out.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).normalize();
  }

  update(dt, targetPos) {
    const focusY = targetPos.y + 1.55;
    const desiredLookAt = this._desiredLookAt.set(targetPos.x, focusY, targetPos.z);

    // Camera sits behind player along +sin(yaw), +cos(yaw)
    const horizDist = Math.cos(this.pitch) * this.distance;
    const vertOffset = Math.sin(this.pitch) * this.distance;

    const desiredPos = this._desiredPos.set(
      targetPos.x + Math.sin(this.yaw) * horizDist,
      focusY + vertOffset,
      targetPos.z + Math.cos(this.yaw) * horizDist
    );

    // Keep camera smoothly above terrain
    const groundY = this.terrain.getHeight(desiredPos.x, desiredPos.z);
    if (desiredPos.y < groundY + 0.9) {
      desiredPos.y = groundY + 0.9;
    }

    if (!this.initialized) {
      this.currentPos.copy(desiredPos);
      this.currentLookAt.copy(desiredLookAt);
      this.initialized = true;
    } else {
      const followLerp = 1 - Math.exp(-14 * dt);
      this.currentPos.lerp(desiredPos, followLerp);
      this.currentLookAt.lerp(desiredLookAt, 1 - Math.exp(-18 * dt));
    }

    // Apply Floating Origin render offset + decaying micro camera shake
    this.camera.position.set(
      this.currentPos.x - this.renderOrigin.x,
      this.currentPos.y,
      this.currentPos.z - this.renderOrigin.z
    );
    if (this.shakeTrauma > 0.001) {
      this.shakePhase += dt * 58;
      const mag = this.shakeTrauma * this.shakeTrauma * 0.42;
      this.camera.position.x += Math.sin(this.shakePhase * 1.7) * mag;
      this.camera.position.y += Math.cos(this.shakePhase * 2.3) * mag * 0.75;
      this.camera.position.z += Math.sin(this.shakePhase * 1.3 + 1.1) * mag;
      this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.8);
    }

    this.camera.lookAt(
      this.currentLookAt.x - this.renderOrigin.x,
      this.currentLookAt.y,
      this.currentLookAt.z - this.renderOrigin.z
    );
  }
}
