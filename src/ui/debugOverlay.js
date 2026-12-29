import { worldToChunkCoord } from '../engine/terrain.js';

export class DebugOverlay {
  constructor(onToggleAnchors) {
    this.container = document.getElementById('debug-overlay');
    this.contentEl = document.getElementById('debug-content');
    this.onToggleAnchors = onToggleAnchors;
    this.visible = false;
    this.fpsAccum = 0;
    this.fpsFrames = 0;
    this.fps = 60;
  }

  toggle() {
    this.visible = !this.visible;
    this.container.classList.toggle('hidden', !this.visible);
    if (this.onToggleAnchors) this.onToggleAnchors(this.visible);
  }

  update(dt, info) {
    this.fpsAccum += dt;
    this.fpsFrames += 1;
    if (this.fpsAccum >= 0.4) {
      this.fps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    if (!this.visible) return;
    const {
      playerPos,
      terrain,
      zoneInfo,
      cameraController,
      enemies,
      stats,
      skillSystem,
      renderOrigin,
      activeChunkCount,
      bgmLabel,
    } = info;
    const [cx, cz] = worldToChunkCoord(playerPos.x, playerPos.z);
    const slope = terrain.getSlopeDeg(playerPos.x, playerPos.z);
    const alive = enemies.filter((e) => !e.dead).length;
    const regionLabel = zoneInfo?.region ? `${zoneInfo.region.name}` : '야외';
    const zoneLabel = zoneInfo?.zone ? zoneInfo.zone.name : '광활한 들판';
    const yawDeg = Math.round(((cameraController.yaw * 180) / Math.PI) % 360);

    this.contentEl.textContent = [
      `World  : (${playerPos.x.toFixed(1)}, ${playerPos.y.toFixed(2)}, ${playerPos.z.toFixed(1)})`,
      `Origin : (${renderOrigin.x}, ${renderOrigin.z}) | Chunks: ${activeChunkCount} | Cur (${cx},${cz})`,
      `Area   : ${regionLabel} — ${zoneLabel}`,
      `Slope  : ${slope.toFixed(1)} deg | CamYaw: ${yawDeg} | Lock: ${cameraController.isLocked ? 'ON' : 'OFF'}`,
      `Prog   : Lv.${stats.level} | Rank ${stats.ascensionRank} | WL ${stats.worldLevel} | E ${Math.floor(skillSystem.energy)}/100`,
      `Enemies: ${alive} / ${enemies.length} | BGM: ${bgmLabel}`,
      `FPS    : ${this.fps}`,
    ].join('\n');
  }
}
