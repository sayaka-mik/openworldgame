import * as THREE from 'three';

/**
 * Lightweight 3D-to-2D Projected Floating Combat Text Manager (Zero WebGL Draw Calls).
 * Displays crisp damage numbers (normal, enchanted, skill, ultimate), player damage taken,
 * heals, and perfect-dodge callouts anchored smoothly above 3D world positions.
 */
export class FloatingTextManager {
  constructor(containerId = 'floating-text-layer') {
    this.container = document.getElementById(containerId);
    this.items = [];
    this.seq = 0;
    this._projTmp = new THREE.Vector3();
  }

  /**
   * @param {number} wx World X
   * @param {number} wy World Y
   * @param {number} wz World Z
   * @param {string|number} text Display text (e.g. "42", "-14", "+35", "128!")
   * @param {'normal'|'enchant'|'crimson'|'skill'|'ultimate'|'player_hurt'|'heal'|'dodge'} kind
   */
  spawn(wx, wy, wz, text, kind = 'normal') {
    if (!this.container) return;

    // Cap active floating numbers for steady 60 FPS even during huge AoE ults
    if (this.items.length >= 28) {
      const oldest = this.items.shift();
      oldest.el.remove();
    }

    const el = document.createElement('div');
    el.className = `dmg-num dmg-${kind}`;
    el.textContent = String(text);
    this.container.appendChild(el);

    // Deterministic spread pattern so simultaneous hits stay readable & never stack identically
    const idx = this.seq++;
    const spreadPattern = [-22, 22, -10, 12, -30, 30, 0];
    const offsetX = spreadPattern[idx % spreadPattern.length];
    const offsetY = -((idx % 3) * 10);

    const isBig = kind === 'ultimate' || kind === 'skill';
    this.items.push({
      el,
      wx,
      wy,
      wz,
      offsetX,
      offsetY,
      age: 0,
      duration: kind === 'ultimate' ? 1.08 : kind === 'dodge' ? 0.78 : 0.88,
      risePx: isBig ? 64 : 48,
      peakScale: kind === 'ultimate' ? 1.38 : kind === 'skill' ? 1.18 : 1.08,
    });
  }

  update(dt, camera, renderOrigin) {
    if (this.items.length === 0) return;

    const w = window.innerWidth;
    const h = window.innerHeight;
    const ox = renderOrigin ? renderOrigin.x : 0;
    const oz = renderOrigin ? renderOrigin.z : 0;

    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.age += dt;
      if (it.age >= it.duration) {
        it.el.remove();
        this.items.splice(i, 1);
        continue;
      }

      const p = it.age / it.duration;
      this._projTmp.set(it.wx - ox, it.wy, it.wz - oz);
      this._projTmp.project(camera);

      // Behind camera frustum -> hide cleanly
      if (this._projTmp.z > 1 || this._projTmp.z < -1) {
        it.el.style.opacity = '0';
        continue;
      }

      const sx = (this._projTmp.x * 0.5 + 0.5) * w + it.offsetX;
      const easeOut = 1 - (1 - p) * (1 - p);
      const sy = (-this._projTmp.y * 0.5 + 0.5) * h + it.offsetY - easeOut * it.risePx;

      // Punchy pop-in scale in first 16% -> settle to 1.0 -> gentle fade in final 35%
      let scale;
      if (p < 0.14) {
        scale = 0.65 + (p / 0.14) * (it.peakScale - 0.65);
      } else if (p < 0.3) {
        scale = it.peakScale - ((p - 0.14) / 0.16) * (it.peakScale - 1.0);
      } else {
        scale = 1.0;
      }
      const opacity = p > 0.65 ? Math.max(0, 1 - (p - 0.65) / 0.35) : 1;

      it.el.style.opacity = opacity.toFixed(2);
      it.el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%) scale(${scale.toFixed(2)})`;
    }
  }

  clear() {
    for (const it of this.items) it.el.remove();
    this.items = [];
  }
}
