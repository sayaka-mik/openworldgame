import { ECOSYSTEM_META } from '../world/monsterPcg.js';

/**
 * M-key 2D Macro World Map & Discovered Bonfire Fast Travel UI.
 * Pre-renders the 1,600 x 1,600 u Eastern Plains elevation, rivers, pond & roads
 * so the player can visually verify spatial scale, low-density POI spacing, and navigate.
 */
export class WorldMapModal {
  constructor(macro, terrain, callbacks) {
    this.macro = macro;
    this.terrain = terrain;
    this.callbacks = callbacks || {};
    this.isOpen = false;

    this.backdrop = document.getElementById('world-map-modal');
    this.closeBtn = document.getElementById('map-close-btn');
    this.canvas = document.getElementById('world-map-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.coordsEl = document.getElementById('map-player-coords');
    this.bonfireListEl = document.getElementById('map-bonfire-list');
    this.questBoxEl = document.getElementById('map-quest-box');
    this.openGrowthBtn = document.getElementById('map-open-growth-btn');

    this.baseLayer = document.createElement('canvas');
    this.baseLayer.width = this.canvas.width;
    this.baseLayer.height = this.canvas.height;
    this.baseBaked = false;

    this.closeBtn.addEventListener('click', () => this.close());
    this.canvas.addEventListener('click', (e) => this._handleCanvasClick(e));
    if (this.openGrowthBtn) {
      this.openGrowthBtn.addEventListener('click', () => {
        this.close();
        if (this.callbacks.onOpenGrowth) this.callbacks.onOpenGrowth();
      });
    }
  }

  worldToCanvas(wx, wz) {
    const b = this.macro.bounds;
    const u = (wx - b.minX) / (b.maxX - b.minX);
    const v = (wz - b.minZ) / (b.maxZ - b.minZ);
    return [u * this.canvas.width, v * this.canvas.height];
  }

  _bakeBaseMap() {
    const w = this.baseLayer.width;
    const h = this.baseLayer.height;
    const ctx = this.baseLayer.getContext('2d');
    const b = this.macro.bounds;
    const grid = 160;
    const cellW = w / grid;
    const cellH = h / grid;

    // 1. Elevation & terrain shading
    for (let gy = 0; gy < grid; gy++) {
      for (let gx = 0; gx < grid; gx++) {
        const wx = b.minX + ((gx + 0.5) / grid) * (b.maxX - b.minX);
        const wz = b.minZ + ((gy + 0.5) / grid) * (b.maxZ - b.minZ);
        const s = this.terrain.sampleBakedFast(wx, wz);

        let color;
        if (s.hasWater && s.height <= s.waterLevel + 0.15) {
          color = '#4b8296';
        } else if (s.roadWeight > 0.35) {
          color = '#b2a386';
        } else if (s.height > 40) {
          color = '#63686f'; // Tier 2: 40~65u High Cliff Crags
        } else if (s.height > 29) {
          color = '#7c766b'; // Steep cliff rim
        } else if (s.height > 15) {
          color = '#869a74'; // Tier 1: 18~28u Mid Plateaus
        } else if (s.height > 7) {
          color = '#787b69'; // Terrace slope step
        } else {
          color = '#5d7356'; // Tier 0: 0~5u Flat Basin
        }

        ctx.fillStyle = color;
        ctx.fillRect(gx * cellW, gy * cellH, Math.ceil(cellW), Math.ceil(cellH));
      }
    }

    // 2. Subtle 160u chunk grid lines (shows scale clearly!)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    for (let wx = b.minX + 160; wx < b.maxX; wx += 160) {
      const [px] = this.worldToCanvas(wx, b.minZ);
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, h);
      ctx.stroke();
    }
    for (let wz = b.minZ + 160; wz < b.maxZ; wz += 160) {
      const [, py] = this.worldToCanvas(b.minX, wz);
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(w, py);
      ctx.stroke();
    }

    // 3. Crisp road strokes
    ctx.strokeStyle = 'rgba(222, 206, 174, 0.72)';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const road of this.macro.roads || []) {
      ctx.beginPath();
      road.points.forEach(([x, z], idx) => {
        const [px, py] = this.worldToCanvas(x, z);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
    }

    // 4. Bridges
    ctx.fillStyle = '#d9b584';
    ctx.strokeStyle = '#3d2e20';
    ctx.lineWidth = 1.5;
    for (const br of this.macro.bridges || []) {
      const [px, py] = this.worldToCanvas(br.x, br.z);
      ctx.fillRect(px - 7, py - 3, 14, 6);
      ctx.strokeRect(px - 7, py - 3, 14, 6);
    }

    // 5. Scale Bar (200u = ~26s run)
    const scalePx = (200 / (b.maxX - b.minX)) * w;
    ctx.fillStyle = 'rgba(14, 20, 26, 0.78)';
    ctx.fillRect(14, h - 42, scalePx + 28, 28);
    ctx.strokeStyle = '#eef4f7';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(26, h - 22);
    ctx.lineTo(26 + scalePx, h - 22);
    ctx.moveTo(26, h - 27);
    ctx.lineTo(26, h - 18);
    ctx.moveTo(26 + scalePx, h - 27);
    ctx.lineTo(26 + scalePx, h - 18);
    ctx.stroke();
    ctx.fillStyle = '#eef4f7';
    ctx.font = '600 11px sans-serif';
    ctx.fillText('200 u (약 26초)', 26, h - 29);
  }

  open(state) {
    if (!this.baseBaked) {
      this._bakeBaseMap();
      this.baseBaked = true;
    }
    this.isOpen = true;
    this.backdrop.classList.remove('hidden');
    this.render(state);
    if (this.callbacks.onOpenChange) this.callbacks.onOpenChange(true);
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.backdrop.classList.add('hidden');
    if (this.callbacks.onOpenChange) this.callbacks.onOpenChange(false);
  }

  toggle(state) {
    if (this.isOpen) this.close();
    else this.open(state);
  }

  _handleCanvasClick(e) {
    if (!this.lastState) return;
    const rect = this.canvas.getBoundingClientRect();
    const cx = ((e.clientX - rect.left) / rect.width) * this.canvas.width;
    const cy = ((e.clientY - rect.top) / rect.height) * this.canvas.height;

    const discovered = this.lastState.discoveredBonfires;
    for (const poi of this.macro.pois || []) {
      if (!poi.bonfire || !discovered.has(poi.bonfire.id)) continue;
      const [px, py] = this.worldToCanvas(poi.bonfire.x, poi.bonfire.z);
      if (Math.hypot(cx - px, cy - py) <= 16) {
        if (this.callbacks.onFastTravel) {
          this.callbacks.onFastTravel(poi.bonfire);
        }
        this.close();
        return;
      }
    }
  }

  render(state) {
    this.lastState = state;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.drawImage(this.baseLayer, 0, 0);

    const discovered = state.discoveredBonfires;

    // Draw ecosystem-colored markers for ecological field monster clusters (+ gold ring if reward chest!)
    if (state.fieldMonsterPacks) {
      for (const pack of state.fieldMonsterPacks) {
        const [fx, fy] = this.worldToCanvas(pack.centerX, pack.centerZ);
        const ecoColor = ECOSYSTEM_META[pack.ecosystem]?.mapColor || 'rgba(235, 128, 108, 0.78)';
        ctx.beginPath();
        ctx.arc(fx, fy, pack.rewardChest ? 4.4 : 3.4, 0, Math.PI * 2);
        ctx.fillStyle = ecoColor;
        ctx.fill();
        ctx.lineWidth = pack.rewardChest ? 1.8 : 1;
        ctx.strokeStyle = pack.rewardChest ? '#ffe07d' : 'rgba(20, 24, 30, 0.75)';
        ctx.stroke();
      }
    }

    // Draw POI markers
    for (const poi of this.macro.pois || []) {
      const [px, py] = this.worldToCanvas(poi.x, poi.z);
      let fill = '#e8a264';
      let radius = 6;

      if (poi.mapIcon === 'bonfire') {
        const lit = poi.bonfire && discovered.has(poi.bonfire.id);
        fill = lit ? '#ffbe55' : '#7b8790';
        radius = 7;
      } else if (poi.mapIcon === 'pond') {
        fill = '#7ee4f5';
        radius = 7;
      } else if (poi.mapIcon === 'boss') {
        fill = '#e85a5a';
        radius = 8;
      }

      ctx.beginPath();
      ctx.arc(px, py, radius, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#121820';
      ctx.stroke();

      ctx.font = '700 11.5px "Pretendard", "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(12, 18, 24, 0.88)';
      ctx.strokeText(poi.name, px, py - 12);
      ctx.fillStyle = '#f2f7fa';
      ctx.fillText(poi.name, px, py - 12);

      // Draw dedicated Bonfire status dot for all 7 bonfire shelters (lit=gold, unlit=muted grey)
      if (poi.bonfire) {
        const [bx, by] = this.worldToCanvas(poi.bonfire.x, poi.bonfire.z);
        const lit = discovered.has(poi.bonfire.id);
        ctx.beginPath();
        ctx.arc(bx, by, 5, 0, Math.PI * 2);
        ctx.fillStyle = lit ? '#ffbe55' : '#6f7b85';
        ctx.fill();
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = '#121820';
        ctx.stroke();
      }
    }

    // Draw Gold Quest Objective Star Pin on 2D World Map!
    if (state.trackedQuest && typeof state.trackedQuest.pinX === 'number') {
      const [qx, qy] = this.worldToCanvas(state.trackedQuest.pinX, state.trackedQuest.pinZ);
      ctx.beginPath();
      ctx.arc(qx, qy, 12, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 224, 102, 0.25)';
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = '#ffe066';
      ctx.stroke();

      ctx.font = '900 15px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffe87c';
      ctx.fillText('★', qx, qy + 1);
      ctx.textBaseline = 'alphabetic';
    }

    if (this.questBoxEl) {
      if (state.trackedQuest) {
        this.questBoxEl.classList.remove('hidden');
        this.questBoxEl.innerHTML = `<strong>★ ${state.trackedQuest.title}</strong><br>${state.trackedQuest.lineText}`;
      } else {
        this.questBoxEl.classList.add('hidden');
      }
    }

    // Draw Player Arrow
    const [ppx, ppy] = this.worldToCanvas(state.playerPos.x, state.playerPos.z);
    ctx.save();
    ctx.translate(ppx, ppy);
    // Player yaw=0 faces +Z (down on map); yaw=PI faces -Z (up on map)
    ctx.rotate(-state.playerYaw + Math.PI);
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(7, 8);
    ctx.lineTo(0, 4);
    ctx.lineTo(-7, 8);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#14202b';
    ctx.stroke();
    ctx.restore();

    this.coordsEl.textContent = `현재 위치: (${Math.round(state.playerPos.x)}, ${Math.round(
      state.playerPos.z
    )}) · 동부 들판 1,600×1,600 u`;

    // Render discovered bonfire Fast Travel list
    this.bonfireListEl.innerHTML = '';
    for (const poi of this.macro.pois || []) {
      if (!poi.bonfire) continue;
      const lit = discovered.has(poi.bonfire.id);
      const dist = Math.round(
        Math.hypot(poi.bonfire.x - state.playerPos.x, poi.bonfire.z - state.playerPos.z)
      );

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `map-travel-btn ${lit ? 'lit' : 'unlit'}`;
      btn.disabled = !lit;
      btn.innerHTML = `
        <span>${lit ? '✦' : '○'} ${poi.bonfire.name}</span>
        <strong>${lit ? `${dist}u · 이동` : '미발견'}</strong>
      `;
      if (lit) {
        btn.addEventListener('click', () => {
          if (this.callbacks.onFastTravel) {
            this.callbacks.onFastTravel(poi.bonfire);
          }
          this.close();
        });
      }
      this.bonfireListEl.appendChild(btn);
    }
  }
}
