import * as THREE from 'three';
import { PLAYER_CONFIG } from '../config/constants.js';
import { AMBIENT_NPC_DEFS, QUEST_DEFS } from '../world/quests.js';
import { DAILY_NPC_DEFS } from '../world/dailyQuests.js';

function flatMat(color, extra = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    flatShading: true,
    roughness: 0.85,
    metalness: 0.06,
    ...extra,
  });
}

function createMarkerTexture(symbol, color, bg) {
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 96, 96);
    ctx.beginPath();
    ctx.arc(48, 48, 36, 0, Math.PI * 2);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = color;
    ctx.stroke();

    ctx.font = '900 50px "Pretendard", "Noto Sans KR", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(symbol, 48, 51);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Lightweight Declarative NPC & Quest Collectible Manager:
 * - Spawns 4 Ambient Vignette NPCs (with custom low-poly props: fishing rod, backpack, easel, spear)
 * - Spawns 5 Quest NPCs with overhead status markers (available yellow !, active grey ?, ready gold ?)
 * - Spawns glowing Quest Retrieve Items only while their owning quest is active
 * - Distance-based visibility sleep (>110u hidden) matching Step 05 performance constraints!
 */
export class NpcManager {
  constructor(scene, terrain, camera, questSystem) {
    this.scene = scene;
    this.terrain = terrain;
    this.camera = camera;
    this.questSystem = questSystem;

    this.npcs = [];
    this.questItems = [];
    this.sleepCheckTimer = 0;

    // Shared marker textures (story gold vs daily cyan -> zero duplicate canvases)
    this.markerTextures = {
      available: createMarkerTexture('!', '#ffd859', 'rgba(20, 24, 30, 0.88)'),
      active: createMarkerTexture('?', '#9aa8b5', 'rgba(20, 24, 30, 0.82)'),
      ready: createMarkerTexture('?', '#ffdd66', 'rgba(46, 36, 12, 0.94)'),
      daily_available: createMarkerTexture('!', '#6be8ff', 'rgba(14, 30, 40, 0.9)'),
      daily_active: createMarkerTexture('?', '#9aa8b5', 'rgba(20, 24, 30, 0.82)'),
      daily_ready: createMarkerTexture('?', '#78f5d2', 'rgba(12, 42, 36, 0.94)'),
    };

    this._buildAllNpcs();
    this._buildAllQuestItems();
    this.refreshQuestVisuals();
  }

  _buildNpcMesh(def) {
    const g = new THREE.Group();
    const y = this.terrain.getGroundHeight(def.x, def.z);
    g.position.set(def.x, y, def.z);
    g.rotation.y = def.yaw || 0;

    const c = def.colors || { cloak: 0x455c70, hat: 0x7a6548, tunic: 0x62707a };
    const tunicMat = flatMat(c.tunic);
    const cloakMat = flatMat(c.cloak);
    const hatMat = flatMat(c.hat);
    const skinMat = flatMat(0xdcb99d);
    const woodMat = flatMat(0x6e5138);
    const ironMat = flatMat(0x8c97a3, { metalness: 0.4 });

    const isSitting = def.pose === 'sitting';
    const bodyY = isSitting ? -0.34 : 0;

    if (isSitting) {
      // Sitting rock stool + bent legs forward
      const rockSeat = new THREE.Mesh(new THREE.DodecahedronGeometry(0.46, 0), flatMat(0x6f777f));
      rockSeat.scale.set(1.25, 0.72, 1.15);
      rockSeat.position.set(0, 0.25, -0.08);
      g.add(rockSeat);

      const legs = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.26, 0.56), flatMat(0x473a32));
      legs.position.set(0, 0.42, 0.3);
      g.add(legs);
    } else {
      const legs = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.7, 0.28), flatMat(0x473a32));
      legs.position.y = 0.35;
      g.add(legs);
    }

    const bodyPivot = new THREE.Group();
    bodyPivot.position.y = bodyY;
    g.add(bodyPivot);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.76, 0.38), tunicMat);
    torso.position.y = 1.06;
    bodyPivot.add(torso);

    const cloak = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.68, 0.16), cloakMat);
    cloak.position.set(0, 1.02, -0.22);
    cloak.rotation.x = 0.12;
    bodyPivot.add(cloak);

    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.25, 0), skinMat);
    head.position.y = 1.66;
    bodyPivot.add(head);

    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.36, 6), hatMat);
    hat.position.set(0, 1.9, -0.02);
    bodyPivot.add(hat);

    // Vignette Props for Ambient NPCs
    if (def.prop === 'fishing_rod') {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, 3.6, 5), woodMat);
      rod.position.set(0.32, 1.48, 1.45);
      rod.rotation.x = Math.PI * 0.37;
      bodyPivot.add(rod);
    } else if (def.prop === 'backpack') {
      const pack = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.56, 0.32), woodMat);
      pack.position.set(0, 1.12, -0.38);
      bodyPivot.add(pack);
    } else if (def.prop === 'easel') {
      // Wooden tripod easel + painted canvas standing in front of painter
      const easelGroup = new THREE.Group();
      easelGroup.position.set(0.15, 0, 1.18);
      easelGroup.rotation.y = Math.PI;
      const legA = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.85, 0.08), woodMat);
      legA.position.set(-0.32, 0.9, 0.06);
      legA.rotation.z = -0.14;
      easelGroup.add(legA);
      const legB = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.85, 0.08), woodMat);
      legB.position.set(0.32, 0.9, 0.06);
      legB.rotation.z = 0.14;
      easelGroup.add(legB);
      const legBack = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.8, 0.08), woodMat);
      legBack.position.set(0, 0.85, -0.45);
      legBack.rotation.x = 0.32;
      easelGroup.add(legBack);
      const canvasBoard = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.78, 0.06), flatMat(0xe8e1cf));
      canvasBoard.position.set(0, 1.28, 0.05);
      canvasBoard.rotation.x = -0.16;
      easelGroup.add(canvasBoard);
      g.add(easelGroup);
    } else if (def.prop === 'spear') {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 2.55, 5), woodMat);
      shaft.position.set(0.46, 1.28, 0.22);
      bodyPivot.add(shaft);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.42, 4), ironMat);
      tip.position.set(0.46, 2.72, 0.22);
      bodyPivot.add(tip);
    }

    // Overhead quest status marker billboard (for story & daily quest NPCs)
    let markerMesh = null;
    if (def.questId || def.isDailyNpc) {
      const mat = new THREE.MeshBasicMaterial({
        map: def.isDailyNpc ? this.markerTextures.daily_available : this.markerTextures.available,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      markerMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.72), mat);
      markerMesh.position.y = 2.68;
      g.add(markerMesh);
    }

    this.scene.add(g);

    return {
      ...def,
      position: new THREE.Vector3(def.x, y, def.z),
      group: g,
      bodyPivot,
      markerMesh,
      baseBodyY: bodyY,
    };
  }

  _buildAllNpcs() {
    for (const amb of AMBIENT_NPC_DEFS) {
      this.npcs.push(this._buildNpcMesh({ ...amb, isAmbient: true }));
    }
    for (const q of QUEST_DEFS) {
      this.npcs.push(this._buildNpcMesh({ ...q.npc, questId: q.id, isAmbient: false }));
    }
    for (const dailyNpc of DAILY_NPC_DEFS) {
      this.npcs.push(
        this._buildNpcMesh({
          id: dailyNpc.id,
          name: dailyNpc.name,
          role: dailyNpc.role,
          x: dailyNpc.x,
          z: dailyNpc.z,
          yaw: dailyNpc.yaw,
          pose: dailyNpc.pose,
          prop: dailyNpc.prop,
          colors: dailyNpc.colors,
          isDailyNpc: true,
          isAmbient: false,
        })
      );
    }
  }

  _buildAllQuestItems() {
    const allQuestEntries = [...QUEST_DEFS];
    for (const dNpc of DAILY_NPC_DEFS) {
      for (const q of dNpc.pool) allQuestEntries.push(q);
    }
    for (const q of allQuestEntries) {
      for (const obj of q.objectives) {
        if (obj.type !== 'RETRIEVE_ITEM') continue;
        const [ix, iz] = obj.itemPos;
        const iy = this.terrain.getGroundHeight(ix, iz);

        const g = new THREE.Group();
        g.position.set(ix, iy, iz);

        const isTablet = obj.itemId.includes('tablet');
        const isCrate = obj.itemId.includes('supply') || obj.itemId.includes('oil');
        const mainMesh = isTablet
          ? new THREE.Mesh(
              new THREE.BoxGeometry(0.75, 0.95, 0.22),
              flatMat(0x9fb5c2, { emissive: 0x5cd2eb, emissiveIntensity: 0.45 })
            )
          : isCrate
            ? new THREE.Mesh(
                new THREE.BoxGeometry(0.78, 0.68, 0.78),
                flatMat(0xa67c52, { emissive: 0xffc864, emissiveIntensity: 0.42 })
              )
            : new THREE.Mesh(
                new THREE.DodecahedronGeometry(0.42, 0),
                flatMat(0x7ac776, { emissive: 0x55d47a, emissiveIntensity: 0.45 })
              );
        mainMesh.position.y = 0.55;
        g.add(mainMesh);

        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.65, 0.88, 16),
          new THREE.MeshBasicMaterial({
            color: 0xffdf78,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.8,
            depthWrite: false,
          })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.14;
        g.add(ring);

        const beacon = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.26, 4.2, 6, 1, true),
          new THREE.MeshBasicMaterial({
            color: 0xffe48a,
            transparent: true,
            opacity: 0.32,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        beacon.position.y = 2.1;
        g.add(beacon);

        g.visible = false;
        this.scene.add(g);

        this.questItems.push({
          type: 'quest_item',
          id: obj.itemId,
          questId: q.id,
          name: obj.itemName || obj.label,
          position: new THREE.Vector3(ix, iy, iz),
          group: g,
          mainMesh,
          ring,
        });
      }
    }
  }

  refreshQuestVisuals() {
    for (const npc of this.npcs) {
      if (!npc.markerMesh) continue;
      const status = this.questSystem.getNpcMarkerStatus(npc.id);
      if (!status) {
        npc.markerMesh.visible = false;
      } else {
        npc.markerMesh.visible = true;
        const texKey = npc.isDailyNpc ? `daily_${status}` : status;
        npc.markerMesh.material.map = this.markerTextures[texKey] || this.markerTextures[status];
        npc.markerMesh.material.needsUpdate = true;
      }
    }

    for (const item of this.questItems) {
      item.group.visible = this.questSystem.isItemNeededForActiveQuest(item.id);
    }
  }

  getNearestTarget(playerPos) {
    let best = null;
    let bestDist = PLAYER_CONFIG.INTERACT_RANGE + 0.6;

    // Prioritize visible quest retrieve items
    for (const item of this.questItems) {
      if (!item.group.visible) continue;
      const d = Math.hypot(playerPos.x - item.position.x, playerPos.z - item.position.z);
      if (d <= bestDist) {
        bestDist = d;
        best = item;
      }
    }
    if (best) return best;

    for (const npc of this.npcs) {
      if (!npc.group.visible) continue;
      const d = Math.hypot(playerPos.x - npc.position.x, playerPos.z - npc.position.z);
      if (d <= bestDist) {
        bestDist = d;
        best = { ...npc, type: 'npc' };
      }
    }
    return best;
  }

  getPromptText(target) {
    if (!target) return null;
    if (target.type === 'quest_item') {
      return `${target.name} 회수하기`;
    }
    if (target.type === 'npc') {
      const status = this.questSystem.getNpcMarkerStatus(target.id);
      const prefix = target.isDailyNpc ? '일일 의뢰' : '의뢰';
      if (status === 'ready') return `${target.name} — ${prefix} 완료 보고`;
      if (status === 'available') return `${target.name} — ${prefix} 확인하기`;
      const lastChar = target.name.charCodeAt(target.name.length - 1);
      const hasBatchim = lastChar >= 0xac00 && lastChar <= 0xd7a3 && (lastChar - 0xac00) % 28 !== 0;
      return `${target.name}${hasBatchim ? '과' : '와'} 대화하기`;
    }
    return null;
  }

  update(time, dt, playerPos) {
    // Distance visibility sleep re-check every 0.35s (>115u hidden for steady 60 FPS!)
    this.sleepCheckTimer -= dt;
    const doSleepCheck = this.sleepCheckTimer <= 0;
    if (doSleepCheck) this.sleepCheckTimer = 0.35;

    for (let i = 0; i < this.npcs.length; i++) {
      const npc = this.npcs[i];
      if (doSleepCheck && playerPos) {
        const dx = playerPos.x - npc.position.x;
        const dz = playerPos.z - npc.position.z;
        npc.group.visible = dx * dx + dz * dz <= 95 * 95;
      }
      if (!npc.group.visible) continue;

      // Subtle breathing idle
      npc.bodyPivot.position.y = npc.baseBodyY + Math.sin(time * 2.1 + i * 1.7) * 0.025;
      if (npc.markerMesh && npc.markerMesh.visible) {
        npc.markerMesh.position.y = 2.68 + Math.sin(time * 3.4 + i) * 0.1;
        npc.markerMesh.lookAt(this.camera.position);
      }
    }

    for (let i = 0; i < this.questItems.length; i++) {
      const it = this.questItems[i];
      if (!it.group.visible) continue;
      it.mainMesh.rotation.y = time * 1.8;
      it.mainMesh.position.y = 0.56 + Math.sin(time * 3.2 + i) * 0.12;
      it.ring.rotation.z = time * 1.4;
    }
  }
}
