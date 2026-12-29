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
    this.avgFrameMs = 16.7;
    this.uiTimer = 0;
  }

  toggle() {
    this.visible = !this.visible;
    this.container.classList.toggle('hidden', !this.visible);
    if (this.onToggleAnchors) this.onToggleAnchors(this.visible);
  }

  update(dt, info) {
    const safeDt = Math.max(0.001, dt);
    this.fpsAccum += safeDt;
    this.fpsFrames += 1;
    if (this.fpsAccum >= 0.35) {
      this.fps = Math.round(this.fpsFrames / this.fpsAccum);
      this.avgFrameMs = (this.fpsAccum / this.fpsFrames) * 1000;
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    if (!this.visible) return;
    this.uiTimer += safeDt;
    if (this.uiTimer < 0.12) return;
    this.uiTimer = 0;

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
      renderer,
      dayNight,
      dynamicSpawner,
    } = info;
    const [cx, cz] = worldToChunkCoord(playerPos.x, playerPos.z);
    const slope = terrain.getSlopeDeg(playerPos.x, playerPos.z);
    const regionLabel = zoneInfo?.region ? `${zoneInfo.region.name}` : '야외';
    const zoneLabel = zoneInfo?.zone ? zoneInfo.zone.name : '광활한 들판';
    const yawDeg = Math.round(((cameraController.yaw * 180) / Math.PI) % 360);

    let aiActive = 0;
    let aiLow = 0;
    let aiSleep = 0;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.dead) continue;
      if (e.aiTier === 'active') aiActive++;
      else if (e.aiTier === 'low') aiLow++;
      else aiSleep++;
    }

    const calls = renderer?.info?.render?.calls ?? 0;
    const tris = renderer?.info?.render?.triangles ?? 0;
    const phaseInfo = dayNight ? dayNight.getPhaseInfo() : null;
    const timeLine = phaseInfo
      ? `Time   : Day ${phaseInfo.day} · ${phaseInfo.clockStr} (${phaseInfo.label}) | Night ${phaseInfo.nightFactor.toFixed(2)}`
      : 'Time   : Day 1';

    const dynStr = dynamicSpawner
      ? ` | DynZones ${dynamicSpawner.activeZoneCount}/${dynamicSpawner.totalZoneCount}`
      : '';

    this.contentEl.textContent = [
      `Perf   : ${this.fps} FPS (${this.avgFrameMs.toFixed(1)} ms) | Calls: ${calls} | Tris: ${tris.toLocaleString()}`,
      `Chunks : ${activeChunkCount} active | Cur (${cx},${cz}) | Bake: ${terrain.bakeTimeMs}ms${dynStr}`,
      `AI Mobs: ${aiActive} active / ${aiLow} low / ${aiSleep} sleep (${enemies.length} loaded)`,
      `World  : (${playerPos.x.toFixed(1)}, ${playerPos.y.toFixed(2)}, ${playerPos.z.toFixed(1)}) | Origin (${renderOrigin.x},${renderOrigin.z})`,
      `Area   : ${regionLabel} — ${zoneLabel} | Slope ${slope.toFixed(1)} deg`,
      `Prog   : Lv.${stats.level} | Rank ${stats.ascensionRank} | WL ${stats.worldLevel} | Cam ${yawDeg} deg`,
      timeLine,
      `BGM    : ${bgmLabel}`,
    ].join('\n');
  }
}
